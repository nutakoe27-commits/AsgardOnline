// An isolated Living North game. The server owns persistence and the revision.
// This module has no wall clock. One accepted turn is one full economic hour.
import { randomInt } from 'node:crypto';
import { applyKingdomOrder, inspectKingdomTile, kingdomSnapshot, previewKingdomAttack } from './kingdom-store.mjs';
import { HOUR, STEP } from './public/league-map.mjs';
import {
  arrivalLanding, cityInfluence, foundHouse, kingdomMarch, kingdomTick, newKingdomWorld,
} from './public/kingdom-engine.mjs';
import { arrivalHours, arrivalPackage } from './public/kingdom-arrival.mjs';
import { indexKingdom } from './public/kingdom-index.mjs';
import { timeOfYear } from './public/kingdom-economy.mjs';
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

export function soloAdvance(world) {
  requireOpen(world);
  for (let i = 1; i <= pulses; i++) {
    world.pulse++;
    kingdomMarch(world);
    // The last pulse settles North once, after trade and before seasonal events.
    if (i === pulses) kingdomTick(world, false, northPulse);
    else northPulse(world);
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
