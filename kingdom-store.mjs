import { randomInt } from 'node:crypto';
import { problem } from './hall-store.mjs';
import {
  cityInfluence, cityProjectHold, enemyOf, foundHouse, hasRecruitmentDock, kingdomMarch, kingdomOrder, kingdomTick, newKingdomWorld, plotPlans, plotRights,
  previewBattle, resourceForecast, roadPlan, visibilityOf,
} from './public/kingdom-engine.mjs';
import { companiesAt, indexKingdom, ownedCities, ownedCompanies, ownedOutposts } from './public/kingdom-index.mjs';
import { around, CAPACITY, distance, HOUR, PERIOD, river, startHex, STEP, valid } from './public/league-map.mjs';
import { ground, resource } from './public/kingdom-map.mjs';
import { marketView } from './public/kingdom-trade.mjs';
import { divineSight, questStatus, sacredPlace } from './public/kingdom-season.mjs';
import { pactWith, warAim } from './public/kingdom-pacts.mjs';
import { titles } from './public/kingdom-progress.mjs';

const pulsesPerTick = HOUR / STEP;
const maxTicks = PERIOD / HOUR;
const maxPulses = maxTicks * pulsesPerTick;
const maxSeats = 1024;
const checkpointEvents = 192;
const checkpointPulses = 4 * pulsesPerTick;
const maintenancePulses = 6 * pulsesPerTick;

// The shared world owns an independent checkpoint and a replayable event log. A valid
// order and its idempotency receipt commit together before the server replies.
export function kingdomService(db, clock = Date.now, step = HOUR) {
  if (!Number.isSafeInteger(step) || step <= 0) throw Error('Некорректный шаг игрового времени.');
  db.exec(`
    CREATE TABLE IF NOT EXISTS kingdom_checkpoint (
      id INTEGER PRIMARY KEY CHECK(id = 1), started INTEGER NOT NULL, state TEXT NOT NULL, sequence INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS kingdom_orders (
      actor TEXT NOT NULL, request TEXT NOT NULL, command TEXT NOT NULL, tick INTEGER NOT NULL,
      PRIMARY KEY(actor, request)
    );
    CREATE TABLE IF NOT EXISTS kingdom_journal (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT, season INTEGER NOT NULL, pulse INTEGER NOT NULL,
      actor TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('enter','order')), payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kingdom_history (
      season INTEGER PRIMARY KEY, started INTEGER NOT NULL, finished INTEGER NOT NULL, result TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kingdom_sagas (
      season INTEGER NOT NULL, actor TEXT NOT NULL, deeds TEXT NOT NULL, PRIMARY KEY(season, actor)
    );
  `);
  if (!db.prepare('PRAGMA table_info(kingdom_checkpoint)').all().some(({ name }) => name === 'sequence'))
    db.exec('ALTER TABLE kingdom_checkpoint ADD COLUMN sequence INTEGER NOT NULL DEFAULT 0');
  const load = db.prepare('SELECT started,state,sequence FROM kingdom_checkpoint WHERE id=1');
  const save = db.prepare('INSERT OR REPLACE INTO kingdom_checkpoint(id,started,state,sequence) VALUES(1,?,?,?)');
  const pending = db.prepare('SELECT * FROM kingdom_journal WHERE sequence>? ORDER BY sequence');
  const trimJournal = db.prepare('DELETE FROM kingdom_journal WHERE sequence<=?');
  const append = db.prepare('INSERT INTO kingdom_journal(season,pulse,actor,kind,payload) VALUES(?,?,?,?,?)');
  const previous = db.prepare('SELECT command FROM kingdom_orders WHERE actor=? AND request=?');
  const record = db.prepare('INSERT INTO kingdom_orders(actor,request,command,tick) VALUES(?,?,?,?)');
  const completed = db.prepare('INSERT OR IGNORE INTO kingdom_history(season,started,finished,result) VALUES(?,?,?,?)');
  const saveSaga = db.prepare('INSERT OR IGNORE INTO kingdom_sagas(season,actor,deeds) VALUES(?,?,?)');
  const sagas = db.prepare(`SELECT kingdom_sagas.season,started,finished,result,deeds FROM kingdom_sagas
    JOIN kingdom_history USING(season) WHERE actor=? ORDER BY season DESC`);
  const seasonLength = (maxTicks + 6) * step;
  let active;

  function atomic(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      active = undefined;
      throw error;
    }
  }

  function buildWorld(season, revision = 0) {
    return { ...newKingdomWorld(randomInt(0x1_0000_0000), maxTicks / 4), season, revision, pulse: 0 };
  }

  function openWorld(stamp) {
    if (active) return active;
    const saved = load.get();
    const world = saved ? JSON.parse(saved.state) : buildWorld(1);
    world.pulse ??= world.tick * pulsesPerTick;
    world.season ??= 1;
    world.revision ??= 0;
    indexKingdom(world, cityInfluence);
    const state = { started: saved?.started ?? stamp, sequence: saved?.sequence ?? 0, events: 0,
      savedPulse: world.pulse, world };
    for (const entry of pending.all(state.sequence)) {
      if (entry.season !== world.season || entry.pulse < world.pulse || entry.pulse > maxPulses)
        throw Error('Некорректная последовательность событий общего мира.');
      advanceWorld(world, entry.pulse);
      const payload = JSON.parse(entry.payload);
      if (entry.kind === 'enter') settle(world, entry.actor, payload);
      else kingdomOrder(world, entry.actor, payload);
      state.sequence = entry.sequence;
      state.events++;
      world.revision++;
    }
    active = state;
    if (!saved) atomic(() => saveCheckpoint(state));
    return state;
  }

  function saveCheckpoint(state) {
    save.run(state.started, JSON.stringify(state.world), state.sequence);
    trimJournal.run(state.sequence);
    state.savedPulse = state.world.pulse;
    state.events = 0;
  }

  function archiveSeason(state) {
    const { world, started } = state;
    if (!world.result) return;
    if (!completed.run(world.season, started, started + maxTicks * step, JSON.stringify(world.result)).changes) return;
    const standings = new Map(world.result.ranking.map((row, index) => [row.id, { ...row, place: index + 1 }]));
    for (const house of Object.values(world.houses)) {
      const { name, title, glory, place } = standings.get(house.id);
      const saga = { name, title, glory, place, deeds: house.progress?.deeds ?? [], relics: Object.values(house.relics ?? {}),
        victories: house.progress?.practice.battles ?? 0 };
      saveSaga.run(world.season, house.id, JSON.stringify(saga));
    }
  }

  function advanceWorld(world, pulse) {
    while (world.pulse < pulse) {
      world.pulse++;
      kingdomMarch(world);
      if (world.pulse % pulsesPerTick === 0) kingdomTick(world, false);
      world.revision++;
    }
  }

  function synchronize(limit = Infinity) {
    const stamp = clock();
    const state = openWorld(stamp);
    let { world } = state;
    try {
      let target = Math.min(maxPulses, Math.floor((stamp - state.started) * pulsesPerTick / step));
      const hadResult = Boolean(world.result);
      const before = world.pulse;
      advanceWorld(world, Math.min(target, before + limit));
      const passed = Math.max(0, Math.floor((stamp - state.started) / seasonLength));
      if (passed && world.pulse === maxPulses) {
        atomic(() => {
          archiveSeason(state);
          state.started += passed * seasonLength;
          world = state.world = buildWorld(world.season + passed, world.revision + 1);
          indexKingdom(world, cityInfluence);
          target = Math.min(maxPulses, Math.floor((stamp - state.started) * pulsesPerTick / step));
          advanceWorld(world, Math.min(target, limit - (maxPulses - before)));
          saveCheckpoint(state);
          archiveSeason(state);
        });
      } else if ((!hadResult && world.result) || world.pulse - state.savedPulse >= checkpointPulses) {
        atomic(() => {
          if (!hadResult) archiveSeason(state);
          saveCheckpoint(state);
        });
      }
      return { state, stamp, caughtUp: world.pulse >= target };
    } catch (error) {
      // The persisted journal is the rollback boundary for partially applied simulation.
      active = undefined;
      throw error;
    }
  }

  function calendar(state, stamp) {
    const { world, started } = state;
    const finished = world.pulse >= maxPulses;
    return {
      started, finished, nextSeason: started + seasonLength, step, now: stamp,
      pulseMilliseconds: step / pulsesPerTick,
      nextPulseAt: finished ? null : started + Math.ceil((world.pulse + 1) * step / pulsesPerTick),
      nextTickAt: finished ? null : started + (world.tick + 1) * step,
    };
  }

  function resident(world, actor) {
    if (!Object.hasOwn(world.houses, actor)) throw problem(404, 'Сначала займите место в новом мире.');
    return world.houses[actor];
  }

  function terrain(world, k) {
    return { ground: ground(k, world.seed), resource: resource(k, world.seed), river: river(k, world.seed),
      sacred: sacredPlace(world, k) };
  }

  function regionFor(world, house, options, sight) {
    const center = options.center ?? house.capital;
    const radius = options.radius ?? 12;
    if (!valid(center) || !Number.isInteger(radius) || radius < 4 || radius > 20)
      throw problem(400, 'Некорректная область карты.');
    const area = around(center, radius);
    const visible = area.filter((k) => sight.has(k));
    const known = area.filter((k) => house.seen[k] || sight.has(k));
    return {
      center, radius, known, visible,
      claims: Object.fromEntries(visible.map((k) => [k, plotRights(world, k, house)])),
      tiles: Object.fromEntries(known.map((k) => [k, terrain(world, k)])),
    };
  }

  function overview(state, actor, stamp, options) {
    const { world } = state;
    const house = resident(world, actor);
    const own = (item) => item.house === actor;
    const sight = visibilityOf(world, house);
    const region = options ? regionFor(world, house, options, sight) : null;
    const shown = region?.visible ?? sight;
    const known = region ? Object.fromEntries(region.known.map((k) => [k, true])) : house.seen;
    const city = (item) => ({ k: item.k, kind: item.kind, name: item.name, house: item.house,
      occupiedBy: item.occupiedBy === actor ? actor : null, foreign: true });
    const post = (item) => ({ k: item.k, kind: item.kind, house: item.house, foreign: true,
      hostile: enemyOf(world, actor, item.house), occupiedBy: item.occupiedBy === actor ? actor : null });
    const unit = (item) => ({ id: item.id, k: item.k, kind: item.kind, people: item.people,
      foreign: true, hostile: enemyOf(world, actor, item.house) });
    const cities = ownedCities(world, actor).map((item) => ({
      ...item, productionHold: cityProjectHold(world, house, item),
      ...(item.buildings.includes('shipyard') && { hasDock: hasRecruitmentDock(world, item) }),
    }));
    const outposts = ownedOutposts(world, actor);
    const companies = ownedCompanies(world, actor);
    const roads = {};
    for (const k of shown) {
      if (world.cities[k] && !own(world.cities[k])) cities.push(city(world.cities[k]));
      if (world.outposts[k] && !own(world.outposts[k])) outposts.push(post(world.outposts[k]));
      for (const company of companiesAt(world, k)) if (!own(company)) companies.push(unit(company));
      if (world.roads?.[k]) roads[k] = world.roads[k];
    }
    const contacts = [];
    for (const other of Object.values(world.houses)) {
      if (other.id === actor) continue;
      const atWar = enemyOf(world, actor, other.id);
      const pact = pactWith(world, actor, other.id);
      if (!house.seen[other.capital] && !sight.has(other.capital) && !atWar && !pact) continue;
      contacts.push({ id: other.id, name: world.cities[other.capital].name, atWar, pact, aim: warAim(world, actor, other.id),
        truce: world.truces?.[[actor, other.id].sort().join('/')] ?? null,
        occupied: ownedOutposts(world, other.id).filter((post) => post.occupiedBy === actor)
          .map(({ k, kind }) => ({ k, kind })) });
    }
    const forecast = resourceForecast(world, house);
    const snapshot = {
      version: world.version, season: world.season, revision: world.revision, tick: world.tick, pulse: world.pulse,
      ticksPerSeason: world.ticksPerSeason,
      ...calendar(state, stamp), chapter: world.chapter, weather: forecast.season.label,
      house: { ...house, seen: known, events: house.events.map((event) => ({ ...event,
        canLocate: valid(event.k) && (Boolean(house.seen[event.k]) || sight.has(event.k)),
      })) }, forecast,
      trade: marketView(world, actor, (k) => sight.has(k) && (!region || distance(k, region.center) <= region.radius)),
      divineSight: divineSight(world, house), result: world.result,
      cities, outposts, companies, roads, contacts,
    };
    return structuredClone(region ? { ...snapshot, region } : { ...snapshot, seed: world.seed });
  }

  function commitEvent(state, actor, kind, payload, mutate, request) {
    atomic(() => {
      const { world } = state;
      mutate();
      if (request) record.run(actor, request, payload, world.tick);
      state.sequence = append.run(world.season, world.pulse, actor, kind, payload).lastInsertRowid;
      state.events++;
      world.revision++;
      if (state.events >= checkpointEvents) saveCheckpoint(state);
    });
  }

  function settle(world, actor, { seat, name }) {
    foundHouse(world, actor, seat, name);
    world.nextSeat = seat + 1;
  }

  function enter(actor, name, options) {
    const { state, stamp } = synchronize();
    const { world } = state;
    if (!Object.hasOwn(world.houses, actor)) {
      if (calendar(state, stamp).finished) throw problem(409, 'Первый сезон завершён.');
      const residents = Object.keys(world.houses).length;
      if (residents >= CAPACITY) throw problem(409, 'В мире пока нет свободных мест.');
      let seat = world.nextSeat ?? residents + 1;
      while (seat <= maxSeats && (world.cities[startHex(seat)] || world.outposts[startHex(seat)])) seat++;
      if (seat > maxSeats) throw problem(409, 'В мире пока нет свободных мест для высадки.');
      const payload = { seat, name };
      commitEvent(state, actor, 'enter', JSON.stringify(payload), () => settle(world, actor, payload));
    }
    return overview(state, actor, stamp, options);
  }

  function state(actor, options) {
    const { state, stamp } = synchronize();
    resident(state.world, actor);
    if (options?.revision === state.world.revision) return null;
    return overview(state, actor, stamp, options);
  }

  function order(actor, input, options) {
    const request = input?.request;
    const command = input?.command;
    if (typeof request !== 'string' || !/^[a-z0-9-]{12,64}$/i.test(request) ||
        !command || typeof command !== 'object' || Array.isArray(command)) throw problem(400, 'Не удалось прочитать приказ.');
    const encoded = JSON.stringify(command);
    const { state, stamp } = synchronize();
    const { world } = state;
    if (input.season !== undefined && input.season !== world.season)
      throw problem(409, 'Наступил новый сезон. Обновите карту.');
    const prior = previous.get(actor, request);
    if (prior) {
      if (prior.command !== encoded) throw problem(409, 'Номер уже относится к другому приказу.');
      return overview(state, actor, stamp, options);
    }
    resident(world, actor);
    if (calendar(state, stamp).finished) throw problem(409, 'Первый сезон завершён.');
    commitEvent(state, actor, 'order', encoded, () => kingdomOrder(world, actor, command), request);
    return overview(state, actor, stamp, options);
  }

  function inspect(actor, k) {
    const { state: { world } } = synchronize();
    const house = resident(world, actor);
    if (!valid(k)) throw problem(400, 'Некорректный гекс.');
    const seenNow = visibilityOf(world, house).has(k);
    if (!seenNow && !house.seen[k]) throw problem(404, 'Гекс ещё не исследован.');
    const facts = terrain(world, k);
    if (!seenNow) return { ...facts, rights: null, cityId: null, plans: [], roadCityId: null, roads: null,
      questAvailable: false };
    const nearbyCities = ownedCities(world, actor).filter((city) => distance(city.k, k) <= 7 && !city.occupiedBy)
      .sort((a, b) => distance(a.k, k) - distance(b.k, k) || a.k - b.k);
    let cityId = null, plans = [];
    for (const city of nearbyCities) {
      plans = plotPlans(world, house, city, k);
      if (!plans.length) continue;
      cityId = city.k;
      break;
    }
    const post = world.outposts[k];
    const roadCity = world.cities[post?.house === actor ? post.city : house.capital];
    const questReason = facts.sacred && questStatus(world, house, k);
    return { ...facts, rights: plotRights(world, k, house), cityId, plans, roadCityId: roadCity?.k ?? null,
      roads: roadCity && !roadCity.occupiedBy ? roadPlan(world, house, roadCity, k) : null,
      questAvailable: Boolean(facts.sacred) && !questReason, questReason };
  }

  function preview(actor, unit, target) {
    const { state: { world } } = synchronize();
    const forecast = previewBattle(world, actor, unit, target);
    if (!forecast) throw problem(400, 'Эту дружину сейчас нельзя атаковать.');
    return forecast;
  }

  function archive(actor) {
    synchronize();
    return sagas.all(actor).map((row) => {
      const recorded = JSON.parse(row.deeds);
      const calendar = { season: row.season, started: row.started, finished: row.finished };
      if (!Array.isArray(recorded)) return { ...calendar, ...recorded };
      const result = JSON.parse(row.result);
      const place = result.ranking.findIndex(({ id }) => id === actor) + 1;
      const standing = result.ranking[place - 1];
      return { ...calendar, place, name: standing?.name, title: standing?.title, glory: standing?.glory ?? 0, deeds: recorded };
    });
  }

  function leaders() {
    const { state, stamp } = synchronize();
    const { world } = state;
    const ranked = Object.values(world.houses).map((house) => ({
      name: world.cities[house.capital]?.name ?? house.id,
      glory: house.accounts.glory, title: titles[house.title].label, deeds: house.progress?.deeds.length ?? 0,
    })).sort((a, b) => b.glory - a.glory || b.deeds - a.deeds || a.name.localeCompare(b.name, 'ru'));
    return { season: world.season, finished: calendar(state, stamp).finished,
      rows: ranked.slice(0, 10), awards: structuredClone(world.result?.awards ?? []) };
  }

  function maintain() {
    const { state, caughtUp } = synchronize(maintenancePulses);
    return { season: state.world.season, tick: state.world.tick, pulse: state.world.pulse, caughtUp };
  }

  function checkpoint() {
    if (active) atomic(() => saveCheckpoint(active));
  }

  return { enter, state, order, inspect, preview, archive, leaders, maintain, checkpoint };
}
