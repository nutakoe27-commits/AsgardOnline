import { around, col, distance, hash, neighbours, row, tile, valid, water } from './league-map.mjs';
import { companiesAt } from './kingdom-index.mjs';

const center = tile(500, 500);
const radii = { small: 14, medium: 20, large: 26 };
const arenaCache = new WeakMap();
const holdMs = 20 * 60_000;

function layout(rules) {
  let arena = arenaCache.get(rules);
  if (arena) return arena;
  const radius = radii[rules.size] ?? radii.medium;
  const ringRadius = radius - 4;
  const angle = (k) => Math.atan2(row(k) - row(center), col(k) - col(center) + (row(k) & 1) / 2);
  const ring = around(center, ringRadius).filter((k) => distance(center, k) === ringRadius)
    .sort((a, b) => angle(a) - angle(b) || a - b);
  const players = rules.players ?? 6;
  const homes = Array.from({ length: players }, (_, seat) => ring[Math.floor(ring.length * seat / players)]);
  const ford = Math.floor(radius / 3);
  const objectives = [-ford, 0, ford].map((dy) => tile(col(center), row(center) + dy));
  const passes = new Set();
  for (const home of homes) {
    const goal = objectives.slice().sort((a, b) => distance(home, a) - distance(home, b))[0];
    let k = home;
    while (k !== goal) {
      k = neighbours(k).find((next) => distance(next, goal) < distance(k, goal));
      passes.add(k);
    }
  }
  const guaranteed = new Map();
  for (const home of homes) {
    const x = col(home), y = row(home);
    guaranteed.set(home, ['Grassland', null]);
    guaranteed.set(tile(x + 1, y), ['Hill', 'Iron']);
    guaranteed.set(tile(x - 1, y), ['Grassland', 'Cattle']);
    guaranteed.set(tile(x, y - 1), ['Forest', null]);
    guaranteed.set(tile(x, y + 1), ['Plains', 'Wheat']);
    guaranteed.set(tile(x + (y & 1 ? 1 : -1), y + 1), ['Hill', 'Stone']);
  }
  arena = { radius, homes, objectives, passes, guaranteed };
  arenaCache.set(rules, arena);
  return arena;
}

export function matchTile(rules, k) {
  return valid(k) && (!rules?.mapType || distance(center, k) <= layout(rules).radius);
}

export function matchHome(rules, seat) {
  return rules?.mapType ? layout(rules).homes[seat - 1] : undefined;
}

export function matchBounds(rules) {
  return { center, radius: layout(rules).radius };
}

function rawTerrain(rules, seed, k, arena) {
  if (!matchTile(rules, k)) return 'Mountain';
  const guarantee = arena.guaranteed.get(k);
  if (guarantee) return guarantee[0];
  if (arena.objectives.includes(k)) return 'Hill';
  const dx = col(k) - col(center), dy = row(k) - row(center);
  const value = hash(col(k), row(k), seed);
  if (!arena.passes.has(k)) {
    if (rules.mapType === 'coast' && !arena.objectives.some((ford) => row(ford) === row(k)) &&
        Math.abs(dx - Math.round(Math.sin(dy / 3) * 2)) <= 2) return 'Ocean';
    if (rules.mapType === 'archipelago') {
      const island = arena.homes.some((home) => distance(home, k) <= 3) ||
        arena.objectives.some((ford) => distance(ford, k) <= 2);
      if (!island && (Math.abs(dy % 6) <= 2 || Math.abs(dx) <= 3 || value % 10 < 3)) return 'Ocean';
    }
    if (rules.mapType === 'valleys' && Math.abs(dx) >= 3 &&
        (Math.abs(dy) % 7 === 2 || Math.abs(dy) % 7 === 3)) return 'Mountain';
  }
  if (rules.mapType === 'valleys' && Math.abs(dx + Math.round(Math.sin(dy / 3))) <= 1) return 'Plains';
  return ['Grassland', 'Plains', 'Forest', 'Grassland', 'Hill'][value % 5];
}

export function matchGround(rules, seed, k) {
  const arena = layout(rules);
  const terrain = rawTerrain(rules, seed, k, arena);
  if (terrain !== 'Ocean') return terrain;
  return neighbours(k).some((n) => matchTile(rules, n) && !water(rawTerrain(rules, seed, n, arena))) ? 'Coast' : 'Ocean';
}

export function matchResource(rules, seed, k) {
  const guarantee = layout(rules).guaranteed.get(k);
  if (guarantee) return guarantee[1];
  const terrain = matchGround(rules, seed, k);
  const value = hash(col(k), row(k), seed + 17);
  if (value % 13 !== 0) return null;
  return ({ Coast: 'Fish', Hill: value % 2 ? 'Stone' : 'Iron',
    Grassland: value % 2 ? 'Cattle' : 'Sheep', Plains: 'Wheat' })[terrain] ?? null;
}

export function matchRiver(rules, seed, k) {
  const terrain = matchGround(rules, seed, k);
  if (water(terrain) || terrain === 'Mountain' || layout(rules).objectives.includes(k)) return false;
  if (rules.mapType === 'valleys')
    return col(k) === col(center) - Math.round(Math.sin((row(k) - row(center)) / 3));
  return false;
}

export function matchSide(world, actor) {
  const house = world.houses[actor];
  if (!house) return null;
  return world.rules?.diplomacy === 'teams' && house.matchSeat ? 'alliance-' + ((house.matchSeat - 1) % 2 + 1) : actor;
}

export function matchPolicy(world, key) {
  if (key === 'mythology') return world.rules?.mythology !== false;
  if (key === 'diplomacy') return !world.rules?.diplomacy || world.rules.diplomacy === 'open';
  return true;
}

export function matchHostile(world, a, b) {
  if (matchPolicy(world, 'diplomacy')) return null;
  const side = matchSide(world, a), rival = matchSide(world, b);
  return Boolean(side && rival && side !== rival);
}

function straitControl(world) {
  return layout(world.rules).objectives.map((k) => {
    const sides = new Set(companiesAt(world, k).filter((unit) => unit.people && unit.supply)
      .map((unit) => matchSide(world, unit.house)).filter(Boolean));
    return { k, side: sides.size === 1 ? [...sides][0] : null, contested: sides.size > 1 };
  });
}

function capturedCapitals(world) {
  const scores = new Map();
  for (const house of Object.values(world.houses)) {
    const home = matchHome(world.rules, house.matchSeat) ?? house.capital;
    const claimant = matchSide(world, world.cities[home]?.occupiedBy);
    if (claimant && claimant !== matchSide(world, house.id))
      scores.set(claimant, (scores.get(claimant) ?? 0) + 1);
  }
  return scores;
}

export function advanceMatchObjectives(world, elapsed) {
  if (!world.rules?.mapType || world.result || world.rules.victory === 'fame') return null;
  const progress = world.matchProgress ??= { elapsed: 0, holding: {}, winner: null };
  if (elapsed < progress.elapsed || progress.winner) return progress;
  progress.elapsed = elapsed;
  const houses = Object.values(world.houses);
  if (houses.length < Math.max(2, world.rosterSize ?? 2)) return progress;
  if (world.rules.victory === 'capitals') {
    for (const [side, score] of capturedCapitals(world)) {
      const opposition = houses.filter(({ id }) => matchSide(world, id) !== side).length;
      if (opposition > 0 && score === opposition) progress.winner = side;
    }
  } else {
    for (const [side, since] of Object.entries(progress.holding)) {
      if (elapsed - since >= holdMs) {
        progress.winner = side;
        return progress;
      }
    }
    const controlled = straitControl(world).map(({ side }) => side);
    const strong = controlled.find((side) => side && controlled.filter((other) => other === side).length >= 2);
    progress.holding = strong ? { [strong]: progress.holding[strong] ?? elapsed } : {};
  }
  return progress;
}

export function matchScore(world) {
  if (!world.rules?.mapType) return null;
  const mode = world.rules.victory;
  const houses = Object.values(world.houses), scores = new Map();
  const glory = new Map(), elapsed = world.matchProgress?.elapsed ?? 0;
  for (const house of houses) {
    const side = matchSide(world, house.id);
    scores.set(side, 0);
    glory.set(side, (glory.get(side) ?? 0) + house.accounts.glory);
  }
  if (mode === 'straits') for (const { side } of straitControl(world)) {
    if (side) scores.set(side, (scores.get(side) ?? 0) + 1);
  }
  if (mode === 'capitals') for (const [side, score] of capturedCapitals(world)) scores.set(side, score);
  if (mode === 'fame') for (const [side, amount] of glory) scores.set(side, amount);
  const held = (side) => Math.max(0, elapsed - (world.matchProgress?.holding?.[side] ?? elapsed));
  const decisive = world.matchProgress?.winner ?? null;
  const compare = (a, b) => Number(b === decisive) - Number(a === decisive) || scores.get(b) - scores.get(a) ||
    held(b) - held(a) || glory.get(b) - glory.get(a);
  const rows = [...scores.keys()].sort((a, b) => compare(a, b) || a.localeCompare(b));
  const rank = new Map();
  for (const [index, side] of rows.entries()) {
    const previous = rows[index - 1];
    rank.set(side, previous && compare(previous, side) === 0 ? rank.get(previous) : index + 1);
  }
  const winners = rows.filter((side) => rank.get(side) === 1);
  return { mode, winner: winners.length === 1 ? winners[0] : null, winners, rank: Object.fromEntries(rank),
    score: Object.fromEntries(scores), glory: Object.fromEntries(glory), heldSeconds: Math.floor(held(winners[0]) / 1000),
    players: houses.filter(({ id }) => winners.includes(matchSide(world, id))).map(({ id }) => id) };
}

const straitNames = ['Северный пролив', 'Средний пролив', 'Южный пролив'];

export function matchObjective(world, k) {
  if (world.rules?.victory !== 'straits') return null;
  return straitNames[layout(world.rules).objectives.indexOf(k)] ?? null;
}

export function matchOverview(world, actor, sight) {
  if (!world.rules?.mapType) return null;
  const bounds = matchBounds(world.rules), side = matchSide(world, actor);
  const elapsed = world.matchProgress?.elapsed ?? 0;
  const held = Math.max(0, elapsed - (world.matchProgress?.holding?.[side] ?? elapsed));
  return {
    ...bounds, side, heldSeconds: Math.floor(held / 1000),
    ...(world.rules.victory === 'straits' && { holdSeconds: holdMs / 1000,
      objectives: straitControl(world).map(({ k, side: holder, contested }, index) => ({
        k, name: straitNames[index], control: !sight.has(k) ? 'unknown' :
          contested ? 'contested' : holder === side ? 'own' : holder ? 'opponent' : 'neutral',
      })),
    }),
  };
}
