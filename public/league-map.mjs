// Odd-row offset coordinates. A tile number is also its compact persistence key.
export const SIZE = 1024,
  CAPACITY = 1000,
  MAX_WAYPOINTS = 12,
  STEP = 300000,
  HOUR = 3600000,
  PERIOD = 720 * HOUR;
export const tile = (x, y) =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < SIZE && y < SIZE
    ? y * SIZE + x
    : -1;
export const valid = (k) => Number.isInteger(k) && k >= 0 && k < SIZE * SIZE;
export const col = (k) => k % SIZE,
  row = (k) => Math.floor(k / SIZE);
export function edgeNeighbour(x, y, i) {
  const stagger = y & 1;
  return tile(x + [stagger, 1, stagger, stagger - 1, -1, stagger - 1][i], y + [-1, 0, 1, 1, 0, -1][i]);
}
const distanceForms = new Intl.PluralRules('ru');
const crossing = { one: 'переход', few: 'перехода', many: 'переходов', other: 'перехода' };
export function travelDistance(steps) {
  return steps + ' ' + crossing[distanceForms.select(steps)];
}
export function distance(a, b) {
  const y = row(a),
    v = row(b),
    q = col(a) - (y >> 1) - col(b) + (v >> 1);
  return Math.max(Math.abs(q), Math.abs(y - v), Math.abs(q + y - v));
}
export function around(k, radius = 1) {
  const out = [],
    x = col(k),
    y = row(k);
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) {
      const n = tile(x + dx, y + dy);
      if (n >= 0 && distance(n, k) <= radius) out.push(n);
    }
  return out;
}
export const neighbours = (k) => around(k).filter((n) => n !== k);
export function hash(x, y, seed) {
  let h =
    Math.imul(x + 203, 0x1f1f1f1f) ^ Math.imul(y + 997, 0x45d9f3b) ^ Math.imul(seed + 733, 0x119de1f3);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}
const starts = Array.from({ length: 1024 }, (_, i) => [i % 32, i >> 5]).sort(
  ([x, y], [u, v]) => (x - 15) ** 2 + (y - 15) ** 2 - (u - 15) ** 2 - (v - 15) ** 2 || y - v || x - u
);
export const startHex = (seat) => tile(starts[seat - 1][0] * 32 + 16, starts[seat - 1][1] * 32 + 16);
function noise(x, y, scale, seed) {
  const i = Math.floor(x / scale),
    j = Math.floor(y / scale),
    u = x / scale - i,
    v = y / scale - j;
  const n = (dx, dy) => hash(i + dx, j + dy, seed) / 4294967296;
  return (n(0, 0) * (1 - u) + n(1, 0) * u) * (1 - v) + (n(0, 1) * (1 - u) + n(1, 1) * u) * v;
}
function rawGround(k, seed) {
  const x = col(k),
    y = row(k),
    dx = (x % 32) - 16,
    dy = (y % 32) - 16;
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 3) {
    if (dy === 0) return dx === 1 ? 'Hill' : 'Grassland';
    return dx === 0 ? 'Plains' : dx === dy ? 'Forest' : 'Grassland';
  }
  // Two short dry corridors keep a coastal start connected to its local town and camp.
  if (dx >= 1 && dx <= 7 && Math.abs(dy - Math.round((dx * 2) / 7)) <= 1)
    return dx % 3 === 0 ? 'Forest' : 'Plains';
  if (dx >= 1 && dx <= 4 && Math.abs(dy + Math.round((dx * 3) / 4)) <= 1)
    return dx % 2 === 0 ? 'Hill' : 'Grassland';
  if ((x % 32 === 23 && y % 32 === 18) || (x % 32 === 20 && y % 32 === 13)) return 'Plains';
  const height = noise(x, y, 17, seed) * 0.68 + noise(x, y, 6, seed + 1) * 0.32;
  if (height < 0.24) return 'Ocean';
  if (height < 0.34) return 'Coast';
  if (height > 0.81) return 'Mountain';
  if (height > 0.68) return 'Hill';
  const wet = noise(x, y, 9, seed + 3);
  return wet > 0.61 ? 'Forest' : wet < 0.24 ? 'Desert' : wet < 0.48 ? 'Plains' : 'Grassland';
}
export const water = (g) => g === 'Coast' || g === 'Ocean';
export function ground(k, seed) {
  const terrain = rawGround(k, seed);
  if (terrain !== 'Ocean') return terrain;
  for (let i = 0; i < 6; i++) {
    const n = edgeNeighbour(col(k), row(k), i);
    if (n >= 0 && !water(rawGround(n, seed))) return 'Coast';
  }
  return terrain;
}
export function landmark(k, seed) {
  const x = col(k),
    y = row(k);
  if (x % 64 !== 36 || y % 64 !== 41) return null;
  return [
    'Old Faithful',
    'Mount Fuji',
    'Cerro de Potosi',
    'Krakatoa',
    'Great Barrier Reef',
    'El Dorado'
  ][hash(x, y, seed + 553) % 6];
}
export const valleyFord = k => col(k) % 32 === 20 && row(k) % 32 === 16;
export function worldRiver(w, k) {
  const y = row(k) % 32;
  return river(k, w.seed) || !!(w.valleys && col(k) % 32 === 20 && y >= 12 && y <= 21 && !water(ground(k, w.seed)));
}
export function river(k, seed) {
  if (water(ground(k, seed))) return false;
  const x = col(k),
    y = row(k);
  if (Math.abs((x % 32) - 16) <= 3 && Math.abs((y % 32) - 16) <= 3) return x % 32 === 14;
  return Math.abs((y % 80) - (37 + Math.sin(x / 12 + seed) * 6 + Math.sin(x / 29) * 3)) < 0.8;
}
const goods = {
  Grassland: ['Cattle', 'Horses', 'Cotton', 'Wine', 'Sugar', 'Sheep'],
  Plains: ['Wheat', 'Ivory', 'Stone', 'Incense', 'Horses', 'Oil'],
  Hill: ['Iron', 'Coal', 'Gold Ore', 'Silver', 'Gems', 'Aluminum', 'Uranium'],
  Forest: ['Deer', 'Furs', 'Dyes', 'Silk', 'Truffles'],
  Coast: ['Fish', 'Pearls', 'Whales', 'Crab'],
  Desert: ['Oil', 'Salt', 'Stone', 'Incense']
};
export function resource(k, seed) {
  const x = col(k),
    y = row(k);
  if (x % 32 === 15 && y % 32 === 16) return 'Cattle';
  if (x % 32 === 17 && y % 32 === 16) return 'Iron';
  if (Math.abs((x % 32) - 16) <= 3 && Math.abs((y % 32) - 16) <= 3)
    return y % 32 === 18 && x % 32 === 16 ? 'Wheat' : null;
  const types = goods[ground(k, seed)],
    h = hash(x, y, seed + 91);
  return types && h % 9 === 0 ? types[(h >>> 8) % types.length] : null;
}
export const freeTown = (k) => col(k) % 32 === 23 && row(k) % 32 === 18;
export const ruin = (k, seed) =>
  hash(col(k), row(k), seed + 78) % 149 === 0 &&
  !water(ground(k, seed)) &&
  ground(k, seed) !== 'Mountain' &&
  !freeTown(k);

export const campHex = (k) => tile(Math.floor(col(k) / 32) * 32 + 20, Math.floor(row(k) / 32) * 32 + 13);
