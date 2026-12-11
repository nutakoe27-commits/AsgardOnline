import { problem } from './hall-store.mjs';
import {
  enemyOf, foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, previewBattle, resourceForecast, visibleTo,
} from './public/kingdom-engine.mjs';
import { CAPACITY, HOUR, PERIOD } from './public/league-map.mjs';
import { marketView } from './public/kingdom-trade.mjs';
import { divineSight } from './public/kingdom-season.mjs';
import { pactWith } from './public/kingdom-pacts.mjs';
import { titles } from './public/kingdom-progress.mjs';

// The new world has its own checkpoint and request journal. Existing leagues
// retain their rules and tables and can still be opened from their release.
export function kingdomService(db, clock = Date.now, step = HOUR) {
  if (!Number.isSafeInteger(step) || step <= 0) throw Error('Некорректный шаг игрового времени.');
  db.exec(`
    CREATE TABLE IF NOT EXISTS kingdom_checkpoint (
      id INTEGER PRIMARY KEY CHECK(id = 1), started INTEGER NOT NULL, state TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kingdom_orders (
      actor TEXT NOT NULL, request TEXT NOT NULL, command TEXT NOT NULL, tick INTEGER NOT NULL,
      PRIMARY KEY(actor, request)
    );
    CREATE TABLE IF NOT EXISTS kingdom_history (
      season INTEGER PRIMARY KEY, started INTEGER NOT NULL, finished INTEGER NOT NULL, result TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kingdom_sagas (
      season INTEGER NOT NULL, actor TEXT NOT NULL, deeds TEXT NOT NULL, PRIMARY KEY(season, actor)
    );
  `);
  const load = db.prepare('SELECT started,state FROM kingdom_checkpoint WHERE id=1');
  const save = db.prepare('INSERT OR REPLACE INTO kingdom_checkpoint(id,started,state) VALUES(1,?,?)');
  const previous = db.prepare('SELECT command FROM kingdom_orders WHERE actor=? AND request=?');
  const record = db.prepare('INSERT INTO kingdom_orders(actor,request,command,tick) VALUES(?,?,?,?)');
  const completed = db.prepare('INSERT OR IGNORE INTO kingdom_history(season,started,finished,result) VALUES(?,?,?,?)');
  const saveSaga = db.prepare('INSERT OR IGNORE INTO kingdom_sagas(season,actor,deeds) VALUES(?,?,?)');
  const sagas = db.prepare(`SELECT kingdom_sagas.season,started,finished,result,deeds FROM kingdom_sagas
    JOIN kingdom_history USING(season) WHERE actor=? ORDER BY season DESC LIMIT 20`);
  const maxTicks = PERIOD / HOUR;
  const seasonLength = (maxTicks + 6) * step;

  function recoverSeason(world, start) {
    if (!world.result) return;
    const season = world.season ?? 1;
    if (!completed.run(season, start, start + maxTicks * step, JSON.stringify(world.result)).changes) return;
    for (const house of Object.values(world.houses)) {
      saveSaga.run(season, house.id, JSON.stringify(house.progress?.deeds ?? []));
    }
  }

  function run(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const current = load.get();
      let started = current?.started ?? clock();
      let world = current ? JSON.parse(current.state) : newKingdomWorld(571, maxTicks / 4);
      const stamp = clock();
      const initialTick = world.tick;
      const now = Math.max(initialTick, Math.min(maxTicks, Math.floor((stamp - started) / step)));
      while (world.tick < now) kingdomTick(world);
      if (world.tick !== initialTick) world.revision = (world.revision ?? 0) + 1;
      recoverSeason(world, started);
      const passed = Math.max(0, Math.floor((stamp - started) / seasonLength));
      if (passed > 0) {
        started += passed * seasonLength;
        const season = (world.season ?? 1) + passed;
        const revision = (world.revision ?? 0) + 1;
        world = newKingdomWorld(571 * season, maxTicks / 4);
        world.season = season;
        world.revision = revision;
        const elapsed = Math.min(maxTicks, Math.floor((stamp - started) / step));
        while (world.tick < elapsed) kingdomTick(world);
        recoverSeason(world, started);
      }
      const { result, changed } = work(world, { started, finished: world.tick >= maxTicks });
      if (!current || changed || passed || world.tick !== initialTick) save.run(started, JSON.stringify(world));
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function overview(world, actor, calendar) {
    const house = Object.hasOwn(world.houses, actor) ? world.houses[actor] : null;
    if (!house) throw problem(404, 'Сначала займите место в новом мире.');
    const own = (item) => item.house === actor;
    const observed = (item) => own(item) || visibleTo(world, house, item.k);
    const city = (item) => own(item) ? item : { k: item.k, kind: item.kind, name: item.name, house: item.house,
      occupiedBy: item.occupiedBy === actor ? actor : null, foreign: true };
    const post = (item) => own(item) ? item : { k: item.k, kind: item.kind, foreign: true,
      hostile: enemyOf(world, actor, item.house), occupiedBy: item.occupiedBy === actor ? actor : null };
    const unit = (item) => own(item) ? item : { id: item.id, k: item.k, kind: item.kind, people: item.people,
      foreign: true, hostile: enemyOf(world, actor, item.house) };
    return {
      version: world.version, season: world.season ?? 1, revision: world.revision ?? 0, tick: world.tick, seed: world.seed,
      ...calendar, nextSeason: calendar.started + seasonLength, step, chapter: world.chapter,
      house, forecast: resourceForecast(world, house),
      trade: marketView(world, actor, (k) => visibleTo(world, house, k)), result: world.result,
      divineSight: divineSight(world, house),
      cities: Object.values(world.cities).filter(observed).map(city),
      outposts: Object.values(world.outposts).filter(observed).map(post),
      companies: Object.values(world.companies).filter(observed).map(unit),
      roads: Object.fromEntries(Object.entries(world.roads ?? {}).filter(([k]) => house.seen[k])),
      contacts: Object.values(world.houses).filter((other) =>
        other.id !== actor && (house.seen[other.capital] || enemyOf(world, actor, other.id) || pactWith(world, actor, other.id)))
        .map((other) => ({ id: other.id, name: world.cities[other.capital].name, atWar: enemyOf(world, actor, other.id),
          truce: world.truces?.[[actor, other.id].sort().join('/')] ?? null, pact: pactWith(world, actor, other.id),
          occupied: Object.values(world.outposts).filter((post) => post.house === other.id && post.occupiedBy === actor)
            .map((post) => ({ k: post.k, kind: post.kind })) })),
    };
  }

  function enter(actor, name) {
    return run((world, calendar) => {
      if (Object.hasOwn(world.houses, actor)) return { result: overview(world, actor, calendar), changed: false };
      if (calendar.finished) throw problem(409, 'Первый сезон завершён.');
      const seat = Object.keys(world.houses).length + 1;
      if (seat > CAPACITY) throw problem(409, 'В мире пока нет свободных мест.');
      foundHouse(world, actor, seat, name);
      world.revision = (world.revision ?? 0) + 1;
      return { result: overview(world, actor, calendar), changed: true };
    });
  }

  function state(actor) {
    return run((world, calendar) => ({ result: overview(world, actor, calendar), changed: false }));
  }

  function order(actor, input) {
    const request = input?.request;
    const command = input?.command;
    if (typeof request !== 'string' || !/^[a-z0-9-]{12,64}$/i.test(request) ||
        !command || typeof command !== 'object' || Array.isArray(command)) throw problem(400, 'Не удалось прочитать приказ.');
    const encoded = JSON.stringify(command);
    return run((world, calendar) => {
      if (input.season !== undefined && input.season !== (world.season ?? 1))
        throw problem(409, 'Наступил новый сезон. Обновите карту.');
      const prior = previous.get(actor, request);
      if (prior) {
        if (prior.command !== encoded) throw problem(409, 'Номер уже относится к другому приказу.');
        return { result: overview(world, actor, calendar), changed: false };
      }
      if (!Object.hasOwn(world.houses, actor)) throw problem(404, 'Сначала займите место в новом мире.');
      if (calendar.finished) throw problem(409, 'Первый сезон завершён.');
      kingdomOrder(world, actor, command);
      record.run(actor, request, encoded, world.tick);
      world.revision = (world.revision ?? 0) + 1;
      return { result: overview(world, actor, calendar), changed: true };
    });
  }

  function preview(actor, unit, target) {
    return run((world) => {
      const forecast = previewBattle(world, actor, unit, target);
      if (!forecast) throw problem(400, 'Эту дружину сейчас нельзя атаковать.');
      return { result: forecast, changed: false };
    });
  }

  function archive(actor) {
    return run(() => ({ changed: false, result: sagas.all(actor).map((row) => {
      const result = JSON.parse(row.result);
      return { season: row.season, started: row.started, finished: row.finished,
        place: result.ranking.findIndex(({ id }) => id === actor) + 1,
        glory: result.ranking.find(({ id }) => id === actor)?.glory ?? 0,
        deeds: JSON.parse(row.deeds) };
    }) }));
  }

  function leaders() {
    return run((world, calendar) => {
      const ranked = Object.values(world.houses).map((house) => ({
        name: world.cities[house.capital]?.name ?? house.id,
        glory: house.accounts.glory, title: titles[house.title].label, deeds: house.progress?.deeds.length ?? 0,
      })).sort((a, b) => b.glory - a.glory || b.deeds - a.deeds || a.name.localeCompare(b.name, 'ru'));
      return { changed: false, result: { season: world.season ?? 1, finished: calendar.finished,
        rows: ranked.slice(0, 10), awards: world.result?.awards ?? [] } };
    });
  }

  return { enter, state, order, preview, archive, leaders };
}
