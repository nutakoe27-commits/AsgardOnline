import { NEW_ITEMS, UPGRADES } from './chronicles.mjs';
import { hexDistance, relief } from './terrain.mjs';

export const STEP = 300_000;
export const FAST_STEP = 5_000;
export const LIMIT = 100_000;
export const MAX_ROUTE = 32;
export const FREE = 'free';
export const BIOMES = {
  plain: { name: 'Луг', food: 2, work: 1 },
  woods: { name: 'Лес', food: 1, work: 2 },
  hill: { name: 'Холмы', food: 0, work: 3 },
  peak: { name: 'Горы', food: 0, work: 0 },
  water: { name: 'Фьорд', food: 0, work: 0 }
};
export const ITEMS = {
  ...NEW_ITEMS,
  scout: {
    name: 'Следопыты',
    group: 'unit',
    cost: 8,
    hp: 5,
    hit: 2,
    sight: 4,
    mark: 'С',
    desc: 'Разведка на четыре клетки вокруг отряда.'
  },
  guard: {
    name: 'Хирд',
    capture: true,
    group: 'unit',
    cost: 14,
    hp: 10,
    hit: 5,
    sight: 2,
    mark: 'Х',
    desc: 'Боевой отряд. Может занять чужой город.'
  },
  settler: {
    name: 'Поселенцы',
    group: 'unit',
    cost: 20,
    hp: 4,
    hit: 0,
    sight: 2,
    mark: 'П',
    desc: 'Основывают город в семи переходах от других городов.'
  },
  forge: {
    name: 'Кузнечная слобода',
    group: 'district',
    cost: 12,
    stat: 'work',
    near: 'hill',
    mark: 'К',
    desc: 'Производство. +1 за каждый соседний холм и +1 за каждый соседний район.'
  },
  farm: {
    name: 'Общинные поля',
    group: 'district',
    cost: 10,
    stat: 'food',
    near: 'plain',
    mark: 'З',
    desc: 'Пища. +1 за каждый соседний луг и +1 за каждый соседний район.'
  },
  market: {
    name: 'Торжище',
    group: 'district',
    cost: 16,
    stat: 'work',
    near: 'water',
    housing: 2,
    mark: 'Т',
    desc: 'Даёт два места для жителей и производство. +1 за соседний фьорд и за каждый соседний район.'
  },
  inn: {
    name: 'Гостиный двор',
    group: 'building',
    cost: 16,
    requires: 'market',
    stat: 'work',
    amount: 2,
    housing: 1,
    desc: '+2 производства и одно место для жителя в торжище.'
  },
  smith: {
    name: 'Кузница',
    group: 'building',
    cost: 14,
    requires: 'forge',
    stat: 'work',
    amount: 3,
    desc: '+3 производства внутри кузнечной слободы.'
  },
  granary: {
    name: 'Амбар',
    group: 'building',
    cost: 12,
    requires: 'farm',
    stat: 'food',
    amount: 2,
    housing: 3,
    desc: '+2 пищи и +3 места для жителей внутри общинных полей.'
  }
};
export const idOf = (p) => p.x + ',' + p.y;
export const same = (a, b) => Boolean(a && b && a.x === b.x && a.y === b.y);
export function valid(p) {
  return (
    p &&
    Number.isSafeInteger(p.x) &&
    Number.isSafeInteger(p.y) &&
    Math.abs(p.x) <= LIMIT &&
    Math.abs(p.y) <= LIMIT
  );
}
export function neighbours({ x, y }) {
  const d = y & 1;
  return [
    [1, 0],
    [d, 1],
    [d - 1, 1],
    [-1, 0],
    [d - 1, -1],
    [d, -1]
  ]
    .map(([a, b]) => ({ x: x + a, y: y + b }))
    .filter(valid);
}
export function disc(at, r) {
  const result = [];
  for (let y = at.y - r; y <= at.y + r; y++)
    for (let x = at.x - r; x <= at.x + r; x++) {
      const p = { x, y };
      if (valid(p) && hexDistance(at, p) <= r) result.push(p);
    }
  return result;
}
export function biome(p, seed) {
  const h = relief(p.x * 4 + 57, p.y * 4 - 72, seed);
  if (h < 8.3) return 'water';
  if (h > 21.7) return 'peak';
  if (h > 16.6) return 'hill';
  if (h > 12.7) return 'woods';
  return 'plain';
}
export const passable = (kind) => kind !== 'water' && kind !== 'peak';
// A wooded or elevated defensive tile strengthens the defender's counterattack.
export function clash(attacker, defender, terrain, walls = false, coast = false) {
  const cover = ['woods', 'hill'].includes(terrain) && ITEMS[defender.type].hit > 0 ? 2 : 0;
  return {
    cover,
    attackerHP: Math.max(
      0,
      attacker.hp - ITEMS[defender.type].hit - cover - (walls ? 3 : 0) - (defender.veteran ? 2 : 0)
    ),
    defenderHP: Math.max(
      0,
      defender.hp -
        ITEMS[attacker.type].hit -
        (attacker.veteran ? 2 : 0) -
        (attacker.type === 'longship' && coast ? 3 : 0)
    )
  };
}
export const districtLimit = (population) => 1 + Math.floor((population - 1) / 3);
export const foodThreshold = (population) => 7 + population * 4;
export function districtBonus(type, at, seed, districts) {
  const wanted = ITEMS[type].near;
  const adjacent = neighbours(at);
  return (
    adjacent.filter((p) => biome(p, seed) === wanted).length +
    adjacent.filter((p) => districts.some((d) => same(d, p))).length
  );
}
export function siteReason(city, type, at, seed, cities, villages = []) {
  if (
    !valid(at) ||
    same(city, at) ||
    (hexDistance(city, at) > 3 && !city.claims?.some((p) => same(p, at)))
  )
    return 'Выберите клетку в пределах трёх переходов от города.';
  if (
    cities.some(
      (c) => c.park?.some((p) => same(p, at)) || (c.id !== city.id && c.claims?.some((p) => same(p, at)))
    )
  )
    return 'Клетка заповедная или принадлежит другому городу.';
  const kind = biome(at, seed);
  if (!passable(kind)) return 'Строить можно только на суше.';
  if (type === 'harbor' && !neighbours(at).some((p) => biome(p, seed) === 'water'))
    return 'Для гавани нужен берег фьорда.';
  if (type === 'farm' && kind === 'hill') return 'Для полей нужен луг или лес.';
  if (villages.some((v) => same(v, at))) return 'Здесь уже стоит селение.';
  if (
    cities.some(
      (c) =>
        same(c, at) ||
        [...c.districts, ...(c.queue ?? []).filter((j) => j.at).map((j) => j.at)].some((d) =>
          same(d, at)
        )
    )
  )
    return 'Клетка уже занята.';
  return '';
}
export function canWork(c, p, seed) {
  return (
    valid(p) &&
    !same(c, p) &&
    (hexDistance(c, p) <= 2 || c.claims?.some((t) => same(t, p))) &&
    !c.park?.some((t) => same(t, p)) &&
    passable(biome(p, seed)) &&
    !c.districts.some((d) => same(d, p))
  );
}
export function landmarkAt(p, seed) {
  const hash = (Math.imul(p.x + seed, 1597334677) ^ Math.imul(p.y - 271, 3812015801)) >>> 0;
  if (hash % 167 !== 0) return null;
  return { hill: 'spring', woods: 'wood', peak: 'summit' }[biome(p, seed)] ?? null;
}
export function resourceAt(p, seed) {
  const terrain = biome(p, seed);
  const n = (Math.imul(p.x + seed, 73856093) ^ Math.imul(p.y, 19349663)) >>> 0;
  if (n % 4 > 1) return null;
  return { hill: 'iron', plain: n % 3 ? 'grain' : 'amber', woods: 'fur' }[terrain] ?? null;
}
export const improvementFor = (p, seed) =>
  ({ hill: 'mine', woods: 'mill', plain: 'field' })[biome(p, seed)];
export const canTraverse = (unit, terrain) => passable(terrain) || (unit.embark && terrain === 'water');
export function economy(c, seed, supply = 0, mods = c.rates?.mods ?? {}) {
  const land = [...disc(c, 2), ...(c.claims ?? []).filter((p) => hexDistance(c, p) > 2)]
    .filter(
      (p) => !same(c, p) && !c.park?.some((t) => same(t, p)) && !c.districts.some((d) => same(d, p))
    )
    .map((p) => {
      const terrain = BIOMES[biome(p, seed)],
        used = c.plots?.find((t) => same(t, p)),
        upgrade = UPGRADES[used?.type];
      return {
        ...p,
        food: terrain.food + (upgrade?.food ?? 0) + (used?.resource === 'grain' ? 1 : 0),
        work: terrain.work + (upgrade?.work ?? 0) + (used?.resource === 'iron' ? 1 : 0)
      };
    })
    .filter((p) => p.food + p.work > 0);
  const weight = (p) => (c.focus === 'work' ? p.work * 3 + p.food : p.food * 3 + p.work);
  const pinned = new Set((c.pins ?? []).map(idOf));
  const worked = land
    .sort(
      (a, b) =>
        Number(pinned.has(idOf(b))) - Number(pinned.has(idOf(a))) ||
        weight(b) - weight(a) ||
        hexDistance(c, a) - hexDistance(c, b)
    )
    .slice(0, c.pop);
  let work = 3,
    food = 3 + supply - c.pop,
    housing = 4;
  for (const p of worked) {
    work += p.work;
    food += p.food;
  }
  for (const d of c.districts) {
    const extra = 1 + districtBonus(d.type, d, seed, c.districts);
    const district = ITEMS[d.type];
    housing += district.housing ?? 0;
    if (district.stat === 'work') work += extra;
    if (district.stat === 'food') food += extra;
    if (d.building) {
      const b = ITEMS[d.building];
      housing += b.housing ?? 0;
      if (b.stat === 'work') work += b.amount;
      if (b.stat === 'food') food += b.amount;
    }
  }
  return {
    work: work + (mods.work ?? 0),
    supply,
    food: Math.max(0, food + (mods.food ?? 0)),
    worked,
    housing,
    mods
  };
}
// Only discovered terrain and visible occupants may influence a proposed route.
export function pathTo(from, to, canEnter) {
  if (!valid(to) || same(from, to) || hexDistance(from, to) > MAX_ROUTE) return null;
  const before = new Map([[idOf(from), null]]),
    step = [{ p: from, cost: 0 }];
  for (let i = 0; i < step.length; i++) {
    const { p, cost } = step[i];
    if (cost >= MAX_ROUTE) continue;
    for (const next of neighbours(p)) {
      const key = idOf(next);
      if (
        before.has(key) ||
        cost + 1 + hexDistance(next, to) > MAX_ROUTE ||
        !canEnter(next, same(next, to))
      )
        continue;
      before.set(key, p);
      if (same(next, to)) {
        const route = [];
        for (let at = next; !same(at, from); at = before.get(idOf(at))) route.push(at);
        return route.reverse();
      }
      step.push({ p: next, cost: cost + 1 });
    }
  }
  return null;
}
export function routeFor(unit, to, world, seen, visible) {
  const occupied = new Map(world.units.filter((u) => visible.has(idOf(u))).map((u) => [idOf(u), u]));
  const towns = new Map(
    world.cities.filter((c) => visible.has(idOf(c)) || seen.has(idOf(c))).map((c) => [idOf(c), c])
  );
  return pathTo(unit, to, (p, last) => {
    const k = idOf(p),
      other = occupied.get(k),
      town = towns.get(k);
    if (seen.has(k) && !canTraverse(unit, biome(p, world.seed))) return false;
    if (
      other &&
      (other.owner === unit.owner ||
        world.friends?.includes(other.owner) ||
        !last ||
        !ITEMS[unit.type].hit)
    )
      return false;
    return (
      !town ||
      town.owner === unit.owner ||
      (last && ITEMS[unit.type].capture && !world.friends?.includes(town.owner))
    );
  });
}

export function annexReason(city, p, w) {
  if (!valid(p) || !w.seen.includes(idOf(p))) return 'Сначала разведайте клетку.';
  const d = hexDistance(city, p);
  if (d < 3 || d > 5 || !passable(biome(p, w.seed))) return 'Нужна суша в трёх–пяти переходах от города.';
  if (
    d > 3 &&
    !neighbours(p).some((n) => hexDistance(n, city) <= 3 || city.claims?.some((t) => same(t, n)))
  )
    return 'Земля должна граничить с владением.';
  if (
    w.cities.some(
      (c) =>
        c.claims?.some((t) => same(t, p)) ||
        (c.id !== city.id && hexDistance(c, p) <= 3) ||
        c.districts.some((t) => same(t, p)) ||
        c.queue?.some((j) => same(j.at, p))
    ) ||
    w.villages.some((v) => same(v, p))
  )
    return 'На землю уже есть права.';
  return '';
}
export function parkCells(c, at, seed) {
  if (!valid(at) || c.park?.length) return [];
  const natural = (p) =>
    (hexDistance(c, p) <= 3 || c.claims?.some((t) => same(t, p))) &&
    !same(c, p) &&
    ['woods', 'hill', 'peak'].includes(biome(p, seed)) &&
    ![...c.districts, ...(c.plots ?? []), ...c.queue.map((j) => j.at)].some((t) => same(t, p));
  if (!natural(at)) return [];
  const cells = [at, ...neighbours(at).filter((n) => natural(n))];
  return cells.length >= 3 ? cells.slice(0, 3) : [];
}

export const coastal = (p, seed) =>
  biome(p, seed) === 'water' || neighbours(p).some((t) => biome(t, seed) === 'water');
