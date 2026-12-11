import { col, distance, ground as atlasGround, neighbours, resource as atlasResource, row, water } from './league-map.mjs';

// Keep the inherited atlas coordinates and terrain outside the founding areas.
// Each home district has accessible stone and nearby regional resources.
const startingQuarry = (k) => col(k) % 32 === 18 && row(k) % 32 === 17;

export function ground(k, seed) {
  return startingQuarry(k) ? 'Hill' : atlasGround(k, seed);
}

export function resource(k, seed) {
  return startingQuarry(k) ? 'Stone' : atlasResource(k, seed);
}

// Bound detours and traversal so a distant request cannot scan the full atlas.
export function atlasRoute(world, from, to, { afloat = false, blocked = () => false, limit = 64 } = {}) {
  const length = distance(from, to);
  if (length > limit) return null;
  const seen = new Map([[from, null]]);
  const queue = [[from, 0]];
  for (let i = 0; i < queue.length; i++) {
    const [k, steps] = queue[i];
    if (k === to) {
      const path = [];
      for (let p = to; p !== from; p = seen.get(p)) path.push(p);
      return path.reverse();
    }
    for (const n of neighbours(k)) {
      if (seen.has(n) || steps + 1 + distance(n, to) > length + 4 || blocked(n)) continue;
      const terrain = ground(n, world.seed);
      if (terrain === 'Mountain' || (water(terrain) && !afloat)) continue;
      seen.set(n, k);
      queue.push([n, steps + 1]);
    }
  }
  return null;
}
