import { inspectNorth, initNorth, landNorth, afterOrder, northPulse, northView, northOrder, northLobby, ratings } from './public/north-server.mjs';
import { randomInt } from 'node:crypto';
import { problem } from './hall-store.mjs';
import { kingdomPersistence } from './kingdom-persistence.mjs';
import {
  arrivalLanding, cityInfluence, cityProjectHold, eligibleArrivalSeat, enemyOf, foundHouse, hasRecruitmentDock, kingdomMarch,
  kingdomOrder, kingdomTick, newKingdomWorld, plotPlans, plotRights, projectTime,
  previewBattle, resourceForecast, roadPlan, visibilityOf,
} from './public/kingdom-engine.mjs';
import { companiesAt, indexKingdom, ownedCities, ownedCompanies, ownedOutposts } from './public/kingdom-index.mjs';
import { around, CAPACITY, col, distance, HOUR, PERIOD, row, startHex, STEP, valid } from './public/league-map.mjs';
import { ground, resource, river } from './public/kingdom-map.mjs';
import { advanceMatchObjectives, matchObjective, matchOverview, matchTile } from './public/kingdom-match.mjs';
import { marketView } from './public/kingdom-trade.mjs';
import { divineSight, finishKingdom, gods, questStatus, ritualStatus, sacredPlace } from './public/kingdom-season.mjs';
import { pactWith, warAim } from './public/kingdom-pacts.mjs';
import { pvpProtection } from './public/kingdom-protection.mjs';
import { knowledge, titles } from './public/kingdom-progress.mjs';
import { buildings, outposts } from './public/kingdom-economy.mjs';
import { arrivalBenchmark, arrivalHours, arrivalPackage, arrivalPhase, expireArrivalEconomy, isArrivalFinalist,
  maxArrivalBoost, updateArrivalEconomy } from './public/kingdom-arrival.mjs';

const pulsesPerTick = HOUR / STEP;
const seasonTicks = PERIOD / HOUR;
const maxSeats = 1024;
const checkpointEvents = 192;
const checkpointPulses = 4 * pulsesPerTick;
const maintenancePulses = 6 * pulsesPerTick;

function houseStats(world, house) {
  const practice = house.progress?.practice ?? {};
  const cities = ownedCities(world, house.id);
  const companies = ownedCompanies(world, house.id);
  return {
    population: cities.reduce((sum, city) => sum + city.population, 0), settlements: cities.length,
    companies: companies.length, outposts: ownedOutposts(world, house.id).length,
    victories: practice.battles ?? 0, voyages: practice.voyages ?? 0, expeditions: practice.voyages ?? 0,
    settlementsFounded: practice.settlements ?? 0, fellowship: practice.fellowship ?? 0, produced: house.productionTotals ?? {},
    trades: practice.tradeContracts ?? 0, buildings: (practice.sites ?? 0) + (practice.settlements ?? 0),
    sacred: practice.honours ?? 0, influence: house.accounts.influence,
    glory: house.accounts.glory, explored: practice.explored ?? 0,
    status: house.title, deeds: house.progress?.deeds.length ?? 0,
  };
}

function rankingRows(world) {
  return Object.values(world.houses).filter((house) => house.id !== world.trainingTrader && !isArrivalFinalist(house)).map((house) => {
    const stats = houseStats(world, house);
    return { id: house.id, name: world.cities[house.capital]?.name ?? house.id, title: titles[house.title].label, deeds: stats.deeds,
      metrics: { glory: stats.glory, war: stats.victories, sea: stats.voyages, trade: stats.trades,
        build: stats.buildings, faith: stats.sacred, diplomacy: stats.influence } };
  });
}

function publicOrder(a, b) {
  return b.metrics.glory - a.metrics.glory || b.deeds - a.deeds || a.id.localeCompare(b.id);
}

function sagaMap(world, house) {
  const cities = ownedCities(world, house.id).map(({ k, name, kind }) => ({ k, name, kind }));
  const posts = ownedOutposts(world, house.id).map(({ k, kind }) => ({ k, kind }));
  const anchors = [...cities, ...posts];
  const sites = new Set(anchors.map(({ k }) => k));
  const seen = new Set(anchors.flatMap(({ k }) => around(k, 4).filter((tile) => house.seen[tile])));
  return { capital: house.capital, cities, posts, tiles: [...seen].sort((a, b) => a - b).map((k) =>
    ({ k, ground: ground(k, world.seed, world.rules), owned: sites.has(k) || plotRights(world, k, house) === 'owned' })) };
}

// The shared world owns an independent checkpoint and a replayable event log. A valid
// order and its idempotency receipt commit together before the server replies.
function commonDivisor(first, second) {
  while (second) [first, second] = [second, first % second];
  return first;
}

function resident(world, actor) {
  if (!Object.hasOwn(world.houses, actor)) throw problem(404, 'Сначала займите место в новом мире.');
  return world.houses[actor];
}

function terrain(world, k) {
  return { ground: ground(k, world.seed, world.rules), resource: resource(k, world.seed, world.rules),
    river: river(k, world.seed, world.rules),
    sacred: sacredPlace(world, k), ...(world.rules && { objective: matchObjective(world, k) }) };
}

function regionFor(world, house, options, sight) {
  const center = options.center ?? house.capital;
  const radius = options.radius ?? 12;
  if (!valid(center) || !Number.isInteger(radius) || radius < 4 || radius > 20)
    throw problem(400, 'Некорректная область карты.');
  const area = around(center, radius).filter((k) => matchTile(world.rules, k));
  const visible = area.filter((k) => sight.has(k));
  const known = area.filter((k) => house.seen[k] || sight.has(k));
  return {
    center, radius, known, visible,
    claims: Object.fromEntries(visible.map((k) => [k, plotRights(world, k, house)])),
    tiles: Object.fromEntries(known.map((k) => [k, terrain(world, k)])),
  };
}

// Both the service and the isolated single-player campaign use this fog-filtered
// projection. Reading a snapshot never drives the simulation clock.
export function kingdomSnapshot(state, actor, options, { id, title, mode, room, arrivals, calendar, arrivalOf }) {
  const { world } = state;
  const house = resident(world, actor);
  const arrival = house.arrival && arrivalOf(house);
  const arrivalState = arrival && { ...house.arrival, boostPercent: arrival.boostPercent,
    ...(!arrival.boostUntil && { study: undefined }) };
  const own = (item) => item.house === actor;
  const sight = visibilityOf(world, house);
  const region = options ? regionFor(world, house, options, sight) : null;
  const shown = region?.visible ?? sight;
  const known = region ? Object.fromEntries(region.known.map((k) => [k, true])) : house.seen;
  const city = (item) => ({ k: item.k, kind: item.kind, name: item.name, house: item.house,
    occupiedBy: item.occupiedBy === actor ? actor : null, foreign: true,
    ...(arrivals && { pvpProtection: pvpProtection(world, actor, item.house) }) });
  const post = (item) => ({ k: item.k, kind: item.kind, house: item.house, foreign: true,
    hostile: enemyOf(world, actor, item.house), occupiedBy: item.occupiedBy === actor ? actor : null,
    ...(arrivals && { pvpProtection: pvpProtection(world, actor, item.house) }) });
  const unit = (item) => ({ id: item.id, k: item.k, kind: item.kind, people: item.people,
    foreign: true, hostile: enemyOf(world, actor, item.house),
    ...(arrivals && { pvpProtection: pvpProtection(world, actor, item.house) }) });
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
      ...(arrivals && { pvpProtection: pvpProtection(world, actor, other.id) }),
      truce: world.truces?.[[actor, other.id].sort().join('/')] ?? null,
      occupied: ownedOutposts(world, other.id).filter((post) => post.occupiedBy === actor)
        .map(({ k, kind }) => ({ k, kind })) });
  }
  const forecast = resourceForecast(world, house, { detail: true });
  const locatable = (entry) => ({ ...entry,
    canLocate: valid(entry.k) && (Boolean(house.seen[entry.k]) || sight.has(entry.k)) });
  const snapshot = {
    version: world.version, season: world.season, revision: world.revision, tick: world.tick, pulse: world.pulse,
    ticksPerSeason: world.ticksPerSeason,
    world: id, title, mode, ...(world.rules && { rules: world.rules }),
    ...calendar, chapter: world.chapter, weather: forecast.season.label,
    ...(arrival && { arrival }),
    house: { ...house, ...(arrivalState && { arrival: arrivalState }), seen: known, events: house.events.map(locatable),
      ...(house.progress?.deeds && { progress: { ...house.progress, deeds: house.progress.deeds.map(locatable) } }) }, forecast,
    trade: marketView(world, actor, (k) => sight.has(k) && (!region || distance(k, region.center) <= region.radius), Boolean(options?.hub)),
    divineSight: divineSight(world, house), result: world.result,
    ...(world.north && {north:northView(world,house,state.started,sight,region,forecast,options?.north)}),
    ...(room && { match: matchOverview(world, actor, sight) }),
    rituals: Object.fromEntries(Object.keys(gods).map((kind) => [kind,
      world.rules?.mythology === false ? 'Мифология выключена правилами матча.' : ritualStatus(world, house, kind)])),
    ...(options?.hub && { sacredSites: Object.keys(house.seen).map(Number).map((k) => ({ k, site: sacredPlace(world, k) }))
      .filter(({ site }) => site).map((item) => ({ ...item, reason: questStatus(world, house, item.k) })) }),
    cities, outposts, companies, roads, contacts,
  };
  return structuredClone(region ? { ...snapshot, region } : { ...snapshot, seed: world.seed });
}

export function inspectKingdomTile(world, actor, k) {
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
  return { ...facts, ...(world.north && {north:inspectNorth(world,house,k)}), rights: plotRights(world, k, house), cityId, plans, roadCityId: roadCity?.k ?? null,
    roads: roadCity && !roadCity.occupiedBy ? roadPlan(world, house, roadCity, k) : null,
    questAvailable: Boolean(facts.sacred) && !questReason, questReason };
}

export function previewKingdomAttack(world, actor, unit, target) {
  const forecast = previewBattle(world, actor, unit, target);
  if (!forecast) throw problem(400, 'Эту дружину сейчас нельзя атаковать.');
  return forecast;
}

export function applyKingdomOrder(world, actor, command) {
  const house = world.houses[actor];
  expireArrivalEconomy(world, house);
  if (command.action === 'north') northOrder(world,house,command);
  else kingdomOrder(world, actor, command);
  afterOrder(world,house);
  if (world.arrivals) house.lastActiveTick = world.tick;
}

export function kingdomService(db, clock = Date.now, step = HOUR, options = {}) {
  if (!Number.isSafeInteger(step) || step <= 0) throw Error('Некорректный шаг игрового времени.');
  const { id = 'kingdom-midgard', mode = 'classic', room, seed } = options;
  let { title = 'Мидгард', admissions = true } = options;
  if (seed !== undefined && (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff))
    throw Error('Некорректный ключ карты.');
  const arrivals = !room && options.arrival === true;
  const scaledArrival = arrivals && options.scaledArrival === true;
  const arrivalDuration = arrivalHours * (scaledArrival ? step : HOUR);
  const pulseMs = room ? commonDivisor(step, STEP / room.rules.movement) : step / pulsesPerTick;
  const marchStride = room ? STEP / room.rules.movement / pulseMs : 1;
  const tickStride = room ? step / pulseMs : pulsesPerTick;
  const duration = room ? room.ends - room.started : seasonTicks * step;
  const maxTicks = room ? Math.ceil(duration / step / 4) * 4 : seasonTicks;
  const maxPulses = Math.ceil(duration / pulseMs);
  const seasonLength = room ? duration : (seasonTicks + 6) * step;
  const startsAt = options.startsAt ?? room?.started;
  const persistence = kingdomPersistence(db, id);
  const { load, save, pending, trimJournal, append, previous, record, completed, saveSaga, sagas, history } = persistence;
  let retired = Boolean(options.retired);
  let active;
  let cachedArrival;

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
    const mapSeed = room?.seed ?? (seed === undefined ? randomInt(0x1_0000_0000) : (seed + season - 1) >>> 0);
    const world = { ...newKingdomWorld(mapSeed, maxTicks / 4), season, revision, pulse: 0,
      ...(room && { rules: room.rules, rosterSize: room.memberIds.length }), ...(arrivals && { arrivals }),
      ...(scaledArrival && { scaledArrival }) };
    if (!room) initNorth(world,step,options.crowns);
    for (const [index, member] of (room?.members ?? []).entries())
      foundHouse(world, member.player, index + 1, member.name);
    return world;
  }

  function openWorld(stamp) {
    if (active) return active;
    const saved = load();
    const world = saved ? JSON.parse(saved.state) : buildWorld(1);
    if (arrivals) world.arrivals = true;
    if (scaledArrival) world.scaledArrival = true;
    world.pulse ??= world.tick * tickStride;
    world.season ??= 1;
    world.revision ??= 0;
    indexKingdom(world, cityInfluence);
    const state = { started: saved?.started ?? startsAt ?? stamp, sequence: saved?.sequence ?? 0, events: 0,
      savedPulse: world.pulse, world };
    for (const entry of pending(state.sequence)) {
      if (entry.season !== world.season || entry.pulse < world.pulse || entry.pulse > maxPulses)
        throw Error('Некорректная последовательность событий общего мира.');
      advanceWorld(world, entry.pulse);
      const payload = JSON.parse(entry.payload);
      if (entry.kind === 'enter') settle(world, entry.actor, payload);
      else applyKingdomOrder(world, entry.actor, payload);
      state.sequence = entry.sequence;
      state.events++;
      world.revision++;
    }
    active = state;
    if (!saved) atomic(() => saveCheckpoint(state));
    return state;
  }

  function saveCheckpoint(state) {
    save(state.started, JSON.stringify(state.world), state.sequence);
    trimJournal(state.sequence);
    state.savedPulse = state.world.pulse;
    state.events = 0;
  }

  function archiveSeason(state) {
    const { world, started } = state;
    if (!world.result) return;
    const finished = started + (room && world.matchProgress?.winner ? world.matchProgress.elapsed : duration);
    const hall = rankingRows(world);
    if (!completed(world.season, started, finished, JSON.stringify({ ...world.result, hall })).changes) return;
    persistence.sample(world.season, finished, JSON.stringify(hall));
    const standings = new Map(world.result.ranking.map((row, index) => [row.id, { ...row, place: row.rank ?? index + 1 }]));
    for (const house of Object.values(world.houses)) {
      const standing = standings.get(house.id);
      const finale = isArrivalFinalist(house);
      if (!standing && !finale) continue;
      const { name, title, glory, place } = standing ?? { name: world.cities[house.capital]?.name ?? house.id,
        title: titles[house.title].label, glory: house.accounts.glory, place: null };
      const saga = { name, title, glory, place, ...(finale && { finale }),
        deeds: house.progress?.deeds ?? [], relics: Object.values(house.relics ?? {}),
        victories: house.progress?.practice.battles ?? 0, stats: houseStats(world, house),
        ...(world.north && {north:ratings(world,house)}),
        events: house.events, map: sagaMap(world, house) };
      saveSaga(world.season, house.id, JSON.stringify(saga));
    }
  }

  function advanceWorld(world, pulse) {
    while (world.pulse < pulse && !(room && world.result)) {
      world.pulse++;
      if (world.pulse % marchStride === 0 && world.pulse * pulseMs <= duration) kingdomMarch(world);
      if (world.pulse % tickStride === 0 && world.pulse * pulseMs <= duration) kingdomTick(world, false, world.north ? northPulse : undefined);
      else if (world.north) northPulse(world);
      if (room) {
        const objectives = advanceMatchObjectives(world, Math.min(duration, world.pulse * pulseMs));
        if (objectives?.winner || world.pulse === maxPulses) finishKingdom(world, true);
      }
      world.revision++;
    }
  }

  function retire() {
    retired = true;
    active = cachedArrival = undefined;
  }

  function synchronize(limit = Infinity) {
    if (retired) throw problem(410, 'Мир удалён. Выберите другой мир в лобби.');
    const stamp = clock();
    const state = openWorld(stamp);
    let { world } = state;
    try {
      let target = targetPulse(stamp, state.started);
      const hadResult = Boolean(world.result);
      const before = world.pulse;
      advanceWorld(world, Math.min(target, before + limit));
      const passed = Math.max(0, Math.floor((stamp - state.started) / seasonLength));
      if (!room && passed && world.pulse === maxPulses) {
        atomic(() => {
          archiveSeason(state);
          state.started += passed * seasonLength;
          world = state.world = buildWorld(world.season + passed, world.revision + 1);
          indexKingdom(world, cityInfluence);
          target = targetPulse(stamp, state.started);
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
      if (world.pulse > before && !world.result && (before === 0 ||
          Math.floor((state.started + before * pulseMs) / (24 * HOUR)) !== Math.floor((state.started + world.pulse * pulseMs) / (24 * HOUR))))
        persistence.sample(world.season, state.started + Math.ceil(world.pulse * pulseMs), JSON.stringify(rankingRows(world)));
      return { state, stamp, caughtUp: Boolean(room && world.result) || world.pulse >= target };
    } catch (error) {
      // The persisted journal is the rollback boundary for partially applied simulation.
      active = undefined;
      throw error;
    }
  }

  function targetPulse(stamp, started) {
    if (stamp >= started + duration) return maxPulses;
    return Math.max(0, Math.min(maxPulses, Math.floor((stamp - started) / pulseMs + 1e-10)));
  }

  function calendar(state, stamp) {
    const { world, started } = state;
    const finished = Boolean(world.result) || world.pulse >= maxPulses;
    const nextMarch = (Math.floor(world.pulse / marchStride) + 1) * marchStride;
    const end = started + (room && world.matchProgress?.winner ? world.matchProgress.elapsed : duration);
    const timing = !room && arrivalPhase(stamp, started, end);
    return {
      started, finished, end, ...(!room && { day: timing.day, totalDays: timing.totalDays }),
      nextSeason: room ? null : started + seasonLength, step, now: stamp,
      pulseMilliseconds: pulseMs * marchStride,
      nextPulseAt: finished || nextMarch > maxPulses ? null : started + Math.ceil(nextMarch * pulseMs),
      nextTickAt: finished ? null : started + (world.tick + 1) * step,
    };
  }

  function overview(state, actor, stamp, options) {
    return kingdomSnapshot(state, actor, options, { id, title, mode, room, arrivals,
      calendar: calendar(state, stamp), arrivalOf: house => describeArrival(state, stamp, house) });
  }

  function commitEvent(state, actor, kind, payload, mutate, request) {
    atomic(() => {
      const { world } = state;
      mutate();
      if (request) record(actor, request, payload, world.tick);
      state.sequence = append(world.season, world.pulse, actor, kind, payload).lastInsertRowid;
      state.events++;
      world.revision++;
      if (state.events >= checkpointEvents) saveCheckpoint(state);
    });
  }

  function settle(world, actor, { seat, name, arrival }) {
    const house = foundHouse(world, actor, seat, name, arrival);
    landNorth(world,house,seat);
    world.nextSeat = seat + 1;
    if (world.arrivals) {
      house.lastActiveTick = world.tick;
      if (arrival) updateArrivalEconomy(world);
    }
  }

  function describeArrival(state, stamp, house) {
    const { day, phase, protectedUntil, boostUntil, tradeUntil, boostPercent } = house.arrival;
    const until = (pulse) => {
      const deadline = state.started + Math.ceil(pulse * pulseMs);
      return deadline > stamp ? deadline : null;
    };
    return { day, phase, protectedUntil: until(protectedUntil), boostUntil: until(boostUntil), tradeUntil: until(tradeUntil),
      boostPercent: until(boostUntil) ? boostPercent : 0, finale: phase === 'finale' };
  }

  function availableSeat(world) {
    let seat = world.nextSeat ?? Object.keys(world.houses).length + 1;
    while (seat <= maxSeats && (world.arrivals ? !eligibleArrivalSeat(world, seat) :
      world.cities[startHex(seat)] || world.outposts[startHex(seat)])) seat++;
    if (world.arrivals && seat > maxSeats) {
      for (let skipped = 1; skipped < Math.min(world.nextSeat ?? 1, maxSeats + 1); skipped++) {
        if (eligibleArrivalSeat(world, skipped)) return skipped;
      }
    }
    return seat;
  }

  function arrivalOffer(state, stamp) {
    const { world, started } = state;
    const end = started + duration;
    const timing = arrivalPhase(stamp, started, end);
    const { day, phase } = timing;
    let reason;
    if (stamp < started) reason = 'Сезон ещё не начался.';
    else if (!admissions) reason = 'Приём новых кланов в этот мир закрыт.';
    else if (stamp >= end || world.result || phase === 'registration')
      reason = 'Высадка закрыта. Можно записаться на следующий сезон.';
    else if (Object.keys(world.houses).length >= CAPACITY) reason = 'В мире пока нет свободных мест.';
    if (reason) return { entry: { ...timing, eligible: false, reason } };
    const seat = availableSeat(world);
    if (seat > maxSeats) return { entry: { ...timing, eligible: false, reason: 'В мире пока нет свободных мест для высадки.' } };
    const catchup = phase === 'adaptive' || phase === 'advanced';
    const grace = Math.min(maxPulses, Math.ceil((stamp - started + arrivalDuration) / pulseMs));
    const protectedUntil = phase === 'finale' ? maxPulses : grace;
    const boostUntil = catchup ? grace : world.pulse;
    if (cachedArrival?.world === world && cachedArrival.revision === world.revision &&
        cachedArrival.day === day && cachedArrival.grace === grace) return cachedArrival.offer;
    const pack = arrivalPackage(day, catchup ? arrivalBenchmark(world) : 0);
    const landing = arrivalLanding(world, seat, pack);
    const offer = { seat, arrival: { day, phase, landing, protectedUntil, boostUntil }, entry: { ...timing, eligible: true,
      population: landing.population + (landing.satellite?.population ?? 0), settlements: landing.satellite ? 2 : 1,
      buildings: landing.buildings.map((kind) => buildings[kind].label), companies: 1 + landing.scouts.length,
      outposts: landing.posts.map(({ kind }) => outposts[kind].label), knowledge: landing.knowledge.map((kind) => knowledge[kind].label),
      protectionHours: Math.min(end - stamp, phase === 'finale' ? Infinity : arrivalDuration) / HOUR,
      boostHours: catchup ? Math.min(end - stamp, arrivalDuration) / HOUR : 0,
      boostMaxPercent: catchup ? maxArrivalBoost * 100 : 0,
      supply: 'Обычные стартовые запасы' } };
    cachedArrival = { world, revision: world.revision, day, grace, offer };
    return offer;
  }

  function enter(actor, name, viewport) {
    const { state, stamp } = synchronize();
    const { world } = state;
    if (!Object.hasOwn(world.houses, actor)) {
      if (stamp < state.started) throw problem(409, 'Сезон ещё не начался.');
      if (!room && !admissions) throw problem(409, 'Приём новых кланов в этот мир закрыт.');
      const memberIndex = room?.memberIds.indexOf(actor);
      if (memberIndex === -1) throw problem(404, 'Матч не найден среди ваших игр.');
      if (calendar(state, stamp).finished) throw problem(409, 'Первый сезон завершён.');
      const residents = Object.keys(world.houses).length;
      if (residents >= (room?.rules.players ?? CAPACITY)) throw problem(409, 'В мире пока нет свободных мест.');
      const offer = arrivals && arrivalOffer(state, stamp);
      if (offer && !offer.entry.eligible) throw problem(409, offer.entry.reason);
      const seat = room ? (options.seats?.[memberIndex] ?? memberIndex + 1) : offer ? offer.seat : availableSeat(world);
      if (seat > maxSeats) throw problem(409, 'В мире пока нет свободных мест для высадки.');
      const payload = { seat, name, ...(offer && { arrival: offer.arrival }) };
      commitEvent(state, actor, 'enter', JSON.stringify(payload), () => settle(world, actor, payload));
    }
    return overview(state, actor, stamp, viewport);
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
    const prior = previous(actor, request);
    if (prior) {
      if (prior.command !== encoded) throw problem(409, 'Номер уже относится к другому приказу.');
      return overview(state, actor, stamp, options);
    }
    resident(world, actor);
    if (calendar(state, stamp).finished) throw problem(409, 'Первый сезон завершён.');
    commitEvent(state, actor, 'order', encoded, () => applyKingdomOrder(world, actor, command), request);
    return overview(state, actor, stamp, options);
  }

  function inspect(actor, k) {
    return inspectKingdomTile(synchronize().state.world, actor, k);
  }

  function preview(actor, unit, target) {
    return previewKingdomAttack(synchronize().state.world, actor, unit, target);
  }

  function archive(actor) {
    if (!retired) synchronize();
    return sagas(actor).map((row) => {
      const recorded = JSON.parse(row.deeds);
      const calendar = { world: id, worldName: title, worldTitle: title, mode, season: row.season, started: row.started, finished: row.finished };
      if (!Array.isArray(recorded)) return { ...calendar, ...recorded };
      const result = JSON.parse(row.result);
      const place = result.ranking.findIndex(({ id }) => id === actor) + 1;
      const standing = result.ranking[place - 1];
      return { ...calendar, place, name: standing?.name, title: standing?.title, glory: standing?.glory ?? 0, deeds: recorded };
    });
  }

  function archives() {
    if (!retired) synchronize();
    return history().map(({ season, started, finished, result }) => {
      const { ranking, awards } = JSON.parse(result);
      return { world: id, title, mode, season, started, finished, count: ranking.length,
        rows: ranking.slice(0, 100).map(({ name, glory, title, score }) => ({ name, glory, title, score })), awards };
    });
  }

  function rankings({ season, since, until } = {}) {
    const { state, stamp } = retired ? { stamp: clock() } : synchronize();
    const current = state && { season: state.world.season, started: state.started,
      finished: state.started + duration, rows: rankingRows(state.world) };
    const archive = history().filter((entry) => entry.season !== current?.season).map((entry) => {
      const result = JSON.parse(entry.result);
      return { ...entry, rows: result.hall ?? result.ranking.map(({ id, name, title, glory, deeds }) =>
        ({ id, name, title, deeds, metrics: { glory } })) };
    });
    const metricsFor = (entry, boundary) => {
      const sample = persistence.before(entry.season, boundary);
      return new Map((sample ? JSON.parse(sample.ranking) : []).map((row) => [row.id, row.metrics]));
    };
    return (current ? [current, ...archive] : archive).filter((entry) =>
      (!season || entry.season === season) && (!since || entry.finished >= since) && (!until || entry.started <= until))
      .flatMap((entry) => {
        const from = since > entry.started ? metricsFor(entry, since) : null;
        const to = until < Math.min(entry.finished, stamp) ? metricsFor(entry, until) : null;
        const rows = to ? entry.rows.filter((row) => to.has(row.id)) : entry.rows;
        return rows.map(({ id: actor, name, title: rankTitle, metrics }) => {
          const end = to?.get(actor) ?? metrics;
          const before = from?.get(actor);
          const result = !from ? end : Object.fromEntries(Object.entries(end).map(([field, value]) =>
            [field, Math.max(0, value - (before?.[field] ?? 0))]));
          return { id: actor, name, title: rankTitle, world: id, worldName: title, worldTitle: title, mode, season: entry.season,
            started: entry.started, finished: entry.finished, metrics: result };
        });
      });
  }

  function lobbyView(state, stamp, actor, acknowledged) {
    const { world } = state;
    const house = world.houses[actor];
    const dates = calendar(state, stamp);
    const offer = arrivals && arrivalOffer(state, stamp).entry;
    const details = {
      id, title, mode, season: world.season, start: state.started, end: dates.end, next: dates.nextSeason,
      day: dates.day, totalDays: dates.totalDays, admissions,
      finished: dates.finished, count: Object.keys(world.houses).length, limit: room?.rules.players ?? CAPACITY,
      speed: HOUR / step, movement: STEP / dates.pulseMilliseconds, ...(room && { rules: room.rules }),
      accessible: !dates.finished && stamp >= state.started && (Boolean(house) || admissions && (!offer || offer.eligible)),
      ...(offer && { entry: structuredClone(offer) }),
    };
    if (!house) return details;
    const cities = ownedCities(world, actor);
    const units = ownedCompanies(world, actor);
    const rank = rankingRows(world).sort(publicOrder).findIndex(({ id }) => id === actor) + 1;
    const events = house.events;
    const since = acknowledged == null ? [] : events.filter((event) => event.id > acknowledged);
    const locate = (event) => ({ ...event, canLocate: valid(event.k) && Boolean(house.seen[event.k]) });
    const preview = around(house.capital, 4).filter((k) => house.seen[k] && matchTile(world.rules, k)).map((k) => ({
      x: col(k) - col(house.capital) + (row(k) & 1) / 2, y: row(k) - row(house.capital),
      ground: ground(k, world.seed, world.rules),
    }));
    return { ...details, player: { name: world.cities[house.capital]?.name, title: titles[house.title].label,
      rank: rank || null, capital: house.capital, stats: houseStats(world, house), preview: { tiles: preview },
      ...(house.arrival && { arrival: describeArrival(state, stamp, house) }),
      ...(world.north && {north:northLobby(world,house,state.started)}),
      politics: (world.wars ? Object.keys(world.wars) : []).filter((pair) => pair.split('/').includes(actor)).length,
      freeUnits: units.filter((unit) => !unit.orders.length && !unit.autoScout).map(({ id, kind, k, name }) => ({ id, kind, k, name })),
      freeQueues: cities.filter((city) => !city.occupiedBy && !city.queue.length).map(({ k, name }) => ({ k, name })),
      orders: cities.flatMap((city) => city.queue.slice(0, 1).map((order) => {
        const blocked = cityProjectHold(world, house, city);
        return { city: city.k, name: city.name, tab: order.action === 'recruit' ? 'army' : 'construction',
          label: order.label, blocked, eta: !world.result && !blocked ? dates.nextTickAt + (projectTime(city, order, house) - 1) * step : null };
      })),
      newEvents: since.length, recent: since.map(({ id }) => id), events: events.slice(0, Math.max(25, since.length)).map(locate),
      completions: since.filter((item) => item.kind === 'completion').map(locate),
      threats: events.filter((item) => ['war', 'battle', 'blocked'].includes(item.kind)).slice(0, 4).map(locate),
    } };
  }

  function inspectLobby(actor, acknowledged) {
    const { state, stamp } = synchronize();
    return lobbyView(state, stamp, actor, acknowledged);
  }

  function inspectAdmin() {
    const { state, stamp } = synchronize();
    const { world } = state;
    const players = Object.values(world.houses).map((house) => {
      const { companies, glory, population, settlements } = houseStats(world, house);
      return { id: house.id, name: world.cities[house.capital]?.name ?? house.id, title: titles[house.title].label,
        companies, glory, population, settlements };
    });
    return { ...lobbyView(state, stamp), players, ...(world.north && {north:{version:world.north.version,
      crowns:world.north.rules.crowns, regions:Object.keys(world.north.regions).length, clans:Object.keys(world.north.clans).length}}) };
  }

  function setWorldSettings(settings) {
    ({ title, admissions } = settings);
  }

  function leaders() {
    const { state, stamp } = synchronize();
    const { world } = state;
    const ranked = Object.values(world.houses).filter((house) => !isArrivalFinalist(house)).map((house) => ({
      name: world.cities[house.capital]?.name ?? house.id,
      glory: house.accounts.glory, title: titles[house.title].label, deeds: house.progress?.deeds.length ?? 0,
      id: house.id,
    })).sort((a, b) => b.glory - a.glory || b.deeds - a.deeds || a.id.localeCompare(b.id));
    return { season: world.season, finished: calendar(state, stamp).finished,
      rows: ranked.slice(0, 10).map(({id,...entry})=>entry), awards: structuredClone(world.result?.awards ?? []) };
  }

  function maintain() {
    const { state, caughtUp } = synchronize(maintenancePulses);
    return { season: state.world.season, tick: state.world.tick, pulse: state.world.pulse, caughtUp };
  }

  function checkpoint() {
    if (active) atomic(() => saveCheckpoint(active));
  }

  return { enter, state, order, inspect, preview, archive, archives, rankings, inspectLobby, inspectAdmin,
    // A visit must not start a world or advance its simulation.
    hasPlayer: (actor) => Boolean(active && Object.hasOwn(active.world.houses, actor)),
    setWorldSettings, leaders, maintain, checkpoint, retire };
}
