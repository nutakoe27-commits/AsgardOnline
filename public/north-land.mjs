import { SIZE, around, col, distance, edgeNeighbour, hash, row, startHex, tile, valid, water } from './league-map.mjs';
import { ground, resource } from './kingdom-map.mjs';
import { sacredPlace } from './kingdom-season.mjs';

// Each start is the centre of one district. The atlas numbers the starts in
// order of settlement, NOT scanline order. Invert that table once.
const side = 32, axis = SIZE / side;
const seatAt = new Uint16Array(axis ** 2);
const district = (k) => Math.floor(col(k) / side) + axis * Math.floor(row(k) / side);
for (let seat = 1; seat <= seatAt.length; seat++) seatAt[district(startHex(seat))] = seat;

export function regionSeat(k) {
  return valid(k) ? seatAt[district(k)] : null;
}

// Clip to actual district rectangles, including the staggered odd rows.
// This query is used for discovery and must not enumerate the whole atlas.
export function neighborSeats(k, radius = 0) {
  if (!valid(k) || !Number.isInteger(radius) || radius < 0) return [];
  const x = col(k), y = row(k), seats = [];
  for (let j = Math.floor(Math.max(0, y - radius) / side); j * side <= Math.min(y + radius, SIZE - 1); j++) {
    for (let i = Math.floor(Math.max(0, x - radius) / side); i * side <= Math.min(x + radius, SIZE - 1); i++) {
      const px = Math.max(i * side, Math.min(x, (i + 1) * side - 1));
      const py = Math.max(j * side, Math.min(y, (j + 1) * side - 1));
      if (distance(k, tile(px, py)) <= radius) seats.push(seatAt[j * axis + i]);
    }
  }
  return seats;
}

export const NORTH_LAND_VERSION = 1;
const crests = { farm: 'oak', port: 'ship', iron: 'axe', faith: 'tree', raven: 'raven' };
const names = {
  farm: ['Зелёная долина', 'Медовые луга', 'Льняной холм', 'Бережки', 'Ивовые поля', 'Тёплый лог'],
  port: ['Серебряный берег', 'Янтарный торг', 'Семь весов', 'Купцы Рейна', 'Соляной двор', 'Ладейный путь'],
  iron: ['Железный топор', 'Ястребы', 'Стальная гора', 'Красные щиты', 'Медвежья лапа', 'Сыны грома'],
  faith: ['Хранители Иггдрасиля', 'Огни Вальхаллы', 'Белый ясень', 'Стражи рун', 'Песнь скальдов', 'Сёстры Фрейи'],
  raven: ['Чёрный ворон', 'Серые волки', 'Медные клыки', 'Когти Севера', 'Псы зимы', 'Братство топора'],
};
const rulers = ['Хальвдан', 'Ингрид', 'Харальд', 'Сигрид', 'Торстейн', 'Астрид', 'Эрик', 'Фрейдис',
  'Бьёрн', 'Рагна', 'Ивар', 'Гуннхильд', 'Эйнар', 'Тора', 'Эгиль', 'Хельга'];
const attributes = ['aggression', 'trade', 'loyalty', 'ambition', 'diplomacy', 'caution'];

function clanAt(seat, kind, site, salt, index, seasonSalt) {
  const personal = hash(site.k, index, salt);
  // Adjacent districts cannot repeat a clan name, even on a diagonal.
  const region = district(site.k);
  const titleIndex = region % axis + 2 * Math.floor(region / axis) + hash(index, 0, seasonSalt);
  const title = names[kind][seat === 1 ? 0 : 1 + titleIndex % (names[kind].length - 1)];
  return {
    id: 'north-' + seat + '-' + kind, name: title, kind, k: site.k, crest: crests[kind],
    ruler: rulers[(salt + index * 3) % rulers.length],
    traits: Object.fromEntries(attributes.map((key, j) => [key, hash(j, personal, salt) % 101])),
    ...(kind === 'port' && { coastal: site.coastal }),
  };
}

// A tile can only host a site if a foot party can reach it. Ring 4 remains
// free even for late arrivals that receive a second settlement on ring 3.
// Two guaranteed dry corridors in league-map keep this true on islands.
function reachable(world, center, salt) {
  const seen = new Set([center]), queue = [{ k: center, depth: 0 }], plots = [];
  for (let i = 0; i < queue.length; i++) {
    const { k, depth } = queue[i], x = col(k), y = row(k), d = distance(k, center);
    const plot = d >= 4 ? { k, d, coastal: false, value: hash(k, d, salt) / 4294967296 } : null;
    if (plot) {
      plot.terrain = ground(k, world.seed);
      plot.goods = resource(k, world.seed);
      plot.sacred = Boolean(sacredPlace({ seed: world.seed }, k));
      plots.push(plot);
    }
    for (let dir = 0; dir < 6; dir++) {
      const n = edgeNeighbour(x, y, dir);
      if (seen.has(n)) continue;
      const terrain = ground(n, world.seed);
      if (water(terrain)) {
        if (plot) plot.coastal = true;
        continue;
      }
      seen.add(n);
      if (terrain === 'Mountain' || depth >= 12 || depth + 1 > distance(n, center) + 4) continue;
      queue.push({ k: n, depth: depth + 1 });
    }
  }
  return plots;
}

function firstContact(center, plots) {
  const ring = plots.filter(p => p.d === 5);
  let best;
  // A scout sees two hexes from a known, reachable plot on ring 3.
  // Exclude the starter river to make the three moves cost three pulses.
  for (const guide of around(center, 3)) {
    if (distance(guide, center) !== 3 || col(guide) < col(center) - 1) continue;
    const visible = ring.filter(p => distance(p.k, guide) === 2);
    for (const farm of visible) for (const mine of visible) {
      if (mine === farm) continue;
      const score = (mine.goods === 'Iron' ? 8 : mine.terrain === 'Hill' ? 3 : 0) +
        Number(farm.terrain === 'Grassland' || farm.terrain === 'Plains') +
        distance(farm.k, mine.k) + farm.value + mine.value -
        10 * (Number(!!farm.goods) + Number(!!mine.goods && mine.goods !== 'Iron')) -
        25 * (Number(mine.sacred) + Number(farm.sacred));
      if (!best || score > best.score) best = { guide, farm, mine, score };
    }
  }
  return best;
}

function bestPlot(plots, value) {
  let best, max = -Infinity;
  for (const p of plots) {
    const weight = value(p) + p.value;
    if (weight > max) {
      best = p;
      max = weight;
    }
  }
  return best;
}

// No occupants, exploration state or global RNG enter the layout. Live claims
// and queue reservations are checked separately when a candidate is used.
export function generateRegion(world, seat) {
  if (!Number.isInteger(seat) || seat < 1 || seat > seatAt.length) throw RangeError('Неизвестный регион.');
  const center = startHex(seat), salt = hash(seat, world.season ?? 1, world.seed + NORTH_LAND_VERSION);
  const plots = reachable(world, center, salt);
  const { guide, farm, mine } = firstContact(center, plots);
  const border = plots.filter(p => p.d === 4);
  const east = bestPlot(border, p => col(p.k) - col(center));
  const west = bestPlot(border, p => distance(p.k, east.k));
  const exits = [east.k, west.k];
  const empty = new Set(plots.filter(p => p.d >= 5));
  const occupied = [];
  function reserve(p) {
    empty.delete(p);
    occupied.push(p.k);
    return p;
  }
  reserve(farm);
  reserve(mine);
  const space = (p) => Math.min(...occupied.map(k => distance(k, p.k)));
  const quality = (p) => (p.sacred ? -50 : 0) - Number(Boolean(p.goods)) * 25;
  const choose = (score, low = 5, high = 10) => reserve(bestPlot(empty, p =>
    p.d < low || p.d > high ? -Infinity : score(p) + quality(p) + Math.min(4, space(p)) * 2));
  const raven = choose(p => p.d, 7);
  const port = choose(p => Number(p.coastal) * 6 - Math.abs(p.d - 6), 5, 8);
  const iron = choose(p => Number(p.terrain === 'Hill') * 2 - distance(p.k, mine.k), 6);
  const faith = choose(p => Number(p.terrain === 'Forest') * 2, 5);
  const clans = Object.entries({ farm, port, iron, faith, raven })
    .map(([kind, site], i) => clanAt(seat, kind, site, salt, i, hash(0, world.season ?? 1, world.seed)));
  const id = Object.fromEntries(clans.map(c => [c.kind, c.id]));
  const sites = clans.map(c => ({ k: c.k, kind: c.kind === 'raven' ? 'camp' : 'town', owner: c.id }));
  const second = choose(p => (p.goods === 'Iron' ? 48 : p.terrain === 'Hill' ? 5 : 0) -
    distance(port.k, p.k) + Math.min(distance(p.k, mine.k), 5));
  sites.push(
    { k: mine.k, kind: 'mine', owner: id.iron, resource: 'iron' },
    { k: second.k, kind: 'mine', owner: id.port, resource: 'iron' },
    { k: choose(p => -Math.abs(p.d - 6)).k, kind: 'barrow', owner: null },
    { k: choose(p => p.d).k, kind: 'ruin', owner: null },
    { k: choose(p => -distance(p.k, faith.k)).k, kind: 'shrine', owner: id.faith },
  );
  // The first candidate can host a larger kingdom beyond the easy frontier.
  const court = reserve(bestPlot(empty, p => p.d + quality(p) + space(p) + Number(p.d >= 7) * 4));
  const candidates = [court.k];
  for (const p of empty) {
    p.score = quality(p) + p.value + Math.min(3, space(p)) + Number(p.d >= 7);
  }
  const ranked = [...empty].sort((a, b) => b.score - a.score || a.k - b.k);
  // Round-robin to leave each expanding power at least one nearby option.
  const available = new Set(ranked);
  for (let pass = 0; pass < 8; pass++) {
    for (const c of [...clans, court]) {
      const next = ranked.find(p => available.has(p) && distance(c.k, p.k) <= 6);
      if (next) {
        candidates.push(next.k);
        available.delete(next);
      }
    }
  }
  return { seat, center, guide, clans, sites, exits, candidates };
}
