import { problem } from './hall-store.mjs';
import {
  enemyOf, foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, previewBattle, resourceForecast, visibleTo,
} from './public/kingdom-engine.mjs';
import { CAPACITY, HOUR, PERIOD } from './public/league-map.mjs';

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
  `);
  const load = db.prepare('SELECT started,state FROM kingdom_checkpoint WHERE id=1');
  const save = db.prepare('INSERT OR REPLACE INTO kingdom_checkpoint(id,started,state) VALUES(1,?,?)');
  const previous = db.prepare('SELECT command FROM kingdom_orders WHERE actor=? AND request=?');
  const record = db.prepare('INSERT INTO kingdom_orders(actor,request,command,tick) VALUES(?,?,?,?)');
  const maxTicks = PERIOD / HOUR;

  function run(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const current = load.get();
      const started = current?.started ?? clock();
      const world = current ? JSON.parse(current.state) : newKingdomWorld(571, maxTicks / 4);
      const initialTick = world.tick;
      const now = Math.max(initialTick, Math.min(maxTicks, Math.floor((clock() - started) / step)));
      while (world.tick < now) kingdomTick(world);
      const { result, changed } = work(world, { started, finished: world.tick >= maxTicks });
      if (!current || changed || world.tick !== initialTick) save.run(started, JSON.stringify(world));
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
    const city = (item) => own(item) ? item : { k: item.k, kind: item.kind, name: item.name, house: item.house, foreign: true };
    const post = (item) => own(item) ? item : { k: item.k, kind: item.kind, foreign: true,
      hostile: enemyOf(world, actor, item.house), occupiedBy: item.occupiedBy === actor ? actor : null };
    const unit = (item) => own(item) ? item : { id: item.id, k: item.k, kind: item.kind, people: item.people,
      foreign: true, hostile: enemyOf(world, actor, item.house) };
    return {
      version: world.version, tick: world.tick, seed: world.seed, ...calendar, step,
      house, forecast: resourceForecast(world, house),
      cities: Object.values(world.cities).filter(observed).map(city),
      outposts: Object.values(world.outposts).filter(observed).map(post),
      companies: Object.values(world.companies).filter(observed).map(unit),
      contacts: Object.values(world.houses).filter((other) => other.id !== actor && house.seen[other.capital])
        .map((other) => ({ id: other.id, name: world.cities[other.capital].name, atWar: enemyOf(world, actor, other.id) })),
    };
  }

  function enter(actor, name) {
    return run((world, calendar) => {
      if (Object.hasOwn(world.houses, actor)) return { result: overview(world, actor, calendar), changed: false };
      if (calendar.finished) throw problem(409, 'Первый сезон завершён.');
      const seat = Object.keys(world.houses).length + 1;
      if (seat > CAPACITY) throw problem(409, 'В мире пока нет свободных мест.');
      foundHouse(world, actor, seat, name);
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
      const prior = previous.get(actor, request);
      if (prior) {
        if (prior.command !== encoded) throw problem(409, 'Номер уже относится к другому приказу.');
        return { result: overview(world, actor, calendar), changed: false };
      }
      if (!Object.hasOwn(world.houses, actor)) throw problem(404, 'Сначала займите место в новом мире.');
      if (calendar.finished) throw problem(409, 'Первый сезон завершён.');
      kingdomOrder(world, actor, command);
      record.run(actor, request, encoded, world.tick);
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

  return { enter, state, order, preview };
}
