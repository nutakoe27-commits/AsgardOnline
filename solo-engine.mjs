// An isolated Living North game. The server owns persistence and the revision.
// This module has no wall clock. One accepted turn is one full economic hour.
import { randomInt } from 'node:crypto';
import { applyKingdomOrder, inspectKingdomTile, kingdomSnapshot, previewKingdomAttack } from './kingdom-store.mjs';
import { HOUR, STEP } from './public/league-map.mjs';
import {
  arrivalLanding, buildingStorage, cityInfluence, foundHouse, kingdomMarch, kingdomTick, newKingdomWorld, plotWork, settlementTypes,
} from './public/kingdom-engine.mjs';
import { arrivalHours, arrivalPackage } from './public/kingdom-arrival.mjs';
import { indexKingdom, ownedCities, ownedCompanies } from './public/kingdom-index.mjs';
import { buildingEffect, outpostEffect } from './public/kingdom-hints.mjs';
import { buildings, materials, outposts, timeOfYear } from './public/kingdom-economy.mjs';
import { chapter, pantheonOf, soloCalendar } from './public/kingdom-season.mjs';
import { initNorth, landNorth, northPulse } from './public/north-server.mjs';
import { afterSoloTurn, canAdvance, initTribute, tributeView } from './public/tribute-rules.mjs';

const pulses = HOUR / STEP;
const player = 'solo';
const seat = 1;

export function createSoloWorld(seed = randomInt(0x1_0000_0000), name = 'Хедебю') {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw Error('Некорректный ключ карты.');
  const world = {
    ...newKingdomWorld(seed, soloCalendar.turns / 4), season: 1, revision: 0, pulse: 0, arrivals: true,
    solo: { version: 1, seed, player },
  };
  initNorth(world, HOUR, 1);
  indexKingdom(world, cityInfluence);
  const landing = arrivalLanding(world, seat, arrivalPackage(1, 0));
  const house = foundHouse(world, player, seat, name, {
    phase: 'opening', day: 1, landing, protectedUntil: arrivalHours * pulses, boostUntil: 0,
  });
  // ritualStatus is also used during read-only projection. Initialise its
  // otherwise lazy container before the first checkpoint.
  pantheonOf(house);
  landNorth(world, house, seat);
  house.lastActiveTick = 0;
  world.chapter = chapter(world);
  initTribute(world);
  return world;
}

function requireOpen(world) {
  if (!canAdvance(world)) throw Error('Сначала завершите расчёт дани или откройте сагу.');
}

export function soloOrder(world, command) {
  requireOpen(world);
  if (!command || typeof command !== 'object' || Array.isArray(command)) throw Error('Некорректный приказ.');
  try { applyKingdomOrder(world, player, command); }
  catch (error) {
    error.message = durations(error.message);
    throw error;
  }
  return world;
}

// This observer belongs to a single write transaction. No replay, read or
// public world installs it, and it is never part of the saved simulation.
export function soloChanges(world, action) {
  const house = world.houses[player];
  const { year, turn, winters, phase } = world.tribute;
  const known = new Set(house.progress?.deeds?.map(item => item.deed));
  const companies = new Set(action === 'turn' ? ownedCompanies(world, player) : []);
  const events = [];
  const first = world.pulse;
  const pulse = () => world.pulse - first;
  return {
    move(unit, from) {
      if (unit.house === player && unit.k !== from)
        events.push({ kind: 'move', unit: unit.id, from, to: unit.k, pulse: pulse() });
    },
    stop(unit, reason = '') {
      if (unit.house === player)
        events.push({ kind: 'stop', unit: unit.id, k: unit.k, pulse: pulse(), reason });
    },
    completion(city, item) {
      if (city.house !== player) return;
      const { action, label } = item;
      const project = action === 'promote' ? city.kind : action === 'road' ? action : item.kind;
      const k = item.plot ?? item.path?.at(-1) ?? city.k;
      const art = (action === 'build' ? buildings : outposts)[project]?.art;
      let effect;
      if (action === 'build') {
        effect = project === 'granary'
          ? 'Вместимость провизии +' + buildingStorage(project, house).provisions
          : buildingEffect(project, house).replaceAll('в игровой час', 'за ход');
      } else if (action === 'road') effect = 'Дорога открыта для марша.';
      else if (action === 'promote' || project === 'settlement')
        effect = 'Радиус влияния · ' + settlementTypes[project].influence;
      else if (outposts[project]?.yield) {
        const plot = plotWork(world, house, city, ownedCities(world, player)).find(plot => plot.k === k);
        if (plot) effect = 'При работе · ' + materials[plot.material].toLowerCase() + ' +' + plot.yield + ' за ход';
      }
      effect ??= outpostEffect(project).replace(' / ч.', ' за ход.');
      events.push({ kind: 'completion', project, action, k, label, art, effect, pulse: pulse() });
    },
    afterPulse() {
      for (const unit of companies) {
        if (world.companies[unit.id]) continue;
        companies.delete(unit);
        events.push({ kind: 'stop', unit: unit.id, k: unit.k, pulse: pulse(), removed: true, reason: 'Дружина выбыла.' });
      }
    },
    finish(t) {
      // commemorate() records exactly the glory credited for this particular
      // deed. Never attribute the sum of several awards to just one of them.
      for (const { deed, text, glory } of house.progress?.deeds ?? []) {
        if (known.has(deed)) continue;
        known.add(deed);
        events.push({ kind: 'deed', id: deed, label: durations(text), glory });
      }
      if (action === 'turn') events.push({ kind: 'month', year, turn: turn + 1,
        season: timeOfYear(turn, world.ticksPerSeason, true).id });
      if (t.winters > winters) {
        const { year, result, god, paid, target } = t.saga.at(-1);
        events.push({ kind: 'winter', year, result, god, paid, target });
      }
      // A deferral can advance the calendar *before* the old winter
      // is settled. A spring payment then changes the bill but not the year.
      if (t.year > year) events.push({ kind: 'year', year: t.year, god: t.bill.god, target: t.bill.target,
        debt: t.bill.year < t.year ? t.bill.remaining : null, remainingTurns: t.remainingTurns });
      if (t.phase !== phase && ['milestone', 'won', 'lost'].includes(t.phase))
        events.push({ kind: 'saga', phase: t.phase });
      return events;
    },
  };
}

export function soloAdvance(world, changes) {
  requireOpen(world);
  for (let i = 1; i <= pulses; i++) {
    world.pulse++;
    kingdomMarch(world, changes);
    // The last pulse settles North once, after trade and before seasonal events.
    if (i === pulses) kingdomTick(world, false, northPulse, changes);
    else northPulse(world);
    changes?.afterPulse();
  }
  afterSoloTurn(world);
  return world;
}

// Adapt human-readable durations on the projection, never in signed offers or
// the world journal. Do not rewrite player-provided names, command IDs or keys.
const plurals = new Intl.PluralRules('ru');
const turns = n => n + ' ' + ({ one: 'ход', few: 'хода', many: 'ходов' }[plurals.select(n)] || 'хода');
const display = new Set(['text', 'body', 'terms', 'label', 'risk', 'detail', 'disabled', 'effect', 'cost',
  'consequence', 'status', 'papers', 'log', 'reason', 'description', 'title', 'message', 'productionHold']);
function durations(text) {
  return text.replace(/(\d+) игр\. ч/gu, (_, n) => turns(Number(n)))
    .replace(/(\d+) (?:игровых )?(?:часов|часа|час|ч\.)(?![а-я])/gu,
      (raw, count) => turns(Number(count)) + (raw.endsWith('.') ? '.' : ''))
    .replaceAll('суток службы', '24 ходов службы')
    .replaceAll('Мир ещё на три дня.', 'Мир ещё на 72 хода.')
    .replaceAll('Один раз за сезон.', 'Один раз за партию.')
    .replaceAll('до конца сезона.', 'до конца партии.')
    .replaceAll('Глава сезона ·', 'Глава саги ·')
    .replaceAll('Каждые сутки', 'Каждые 24 хода')
    .replaceAll('в сутки', 'каждые 24 хода')
    .replaceAll('пять суток', '120 ходов')
    .replace(/(\d+) суток/gu, (_, count) => turns(Number(count) * 24))
    .replace(/в час(?![а-я])/gu, 'за ход').replaceAll('на час.', 'на ход.')
    .replaceAll('следующего игрового часа', 'следующего хода')
    .replaceAll('После часа блокады', 'После хода блокады')
    .replaceAll('со следующего часа', 'со следующего хода')
    .replaceAll('шесть часов', '6 ходов');
}
function localise(record, key = '') {
  if (typeof record === 'string' && display.has(key)) return durations(record);
  if (record && typeof record === 'object' && key !== 'command') {
    for (const field of Object.keys(record)) record[field] = localise(record[field], Array.isArray(record) ? key : field);
  }
  return record;
}

export function soloView(world, options = {}) {
  const now = world.tick * HOUR;
  const finished = ['lost', 'won'].includes(world.tribute.phase);
  const until = pulse => pulse > world.pulse ? pulse * STEP : null;
  const snapshot = kingdomSnapshot({ world, started: 0 }, player, options, {
    id: 'solo', title: 'Мидгард · Дань богам', mode: 'solo', arrivals: true,
    calendar: {
      now, started: 0, finished, end: null, nextSeason: null, step: HOUR, pulseMilliseconds: STEP,
      nextTickAt: finished ? null : now + HOUR, nextPulseAt: finished ? null : now + STEP,
    },
    arrivalOf: ({ arrival }) => ({
      phase: arrival.phase, day: arrival.day, protectedUntil: until(arrival.protectedUntil),
      boostUntil: null, tradeUntil: until(arrival.tradeUntil), boostPercent: 0, finale: false,
    }),
  });
  localise(snapshot.north);
  localise(snapshot.house.events);
  localise(snapshot.house.progress?.deeds);
  // The scene shows the completed turn, while forecast previews the next one.
  // In particular, remain in winter while the twelfth turn awaits a decision.
  const weather = timeOfYear(Math.max(0, world.tribute.turn - 1), world.ticksPerSeason, true);
  snapshot.solo = { ...world.solo, weather: weather.id };
  snapshot.weather = weather.label;
  for (const key in snapshot.rituals) snapshot.rituals[key] = durations(snapshot.rituals[key]);
  snapshot.tribute = structuredClone(tributeView(world));
  return snapshot;
}

export const soloInspect = (world, tile) => localise(inspectKingdomTile(world, player, tile));
export const soloPreview = (world, unit, target) => previewKingdomAttack(world, player, unit, target);
