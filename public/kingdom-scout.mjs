import { around, distance, MAX_WAYPOINTS, neighbours } from './league-map.mjs';

const localRange = 32;
const searchLimit = 2048;
const ringDetour = 4;
const surveyFrontiers = new WeakMap();

function updateFrontier(seen, fringe, k) {
  fringe.delete(k);
  for (const n of neighbours(k)) if (!seen[n]) fringe.add(n);
}

export function updateScoutFrontier(seen, k) {
  const fringe = surveyFrontiers.get(seen);
  if (fringe) updateFrontier(seen, fringe, k);
}

function frontiers(seen) {
  let fringe = surveyFrontiers.get(seen);
  if (!fringe) {
    fringe = new Set();
    for (const k of Object.keys(seen)) updateFrontier(seen, fringe, Number(k));
    surveyFrontiers.set(seen, fringe);
  }
  return fringe;
}

function scoutTraffic(unit, companions, range) {
  const lanes = new Set(), coverage = new Set();
  for (const scout of companions) {
    if (scout === unit) continue;
    const manual = scout.orders[0];
    if (manual?.action === 'march') lanes.add(manual.k);
    const path = scout.autoScout?.path;
    if (!path?.length) continue;
    lanes.add(path[0]);
    for (const k of path) for (const n of around(k, range(scout))) coverage.add(n);
    for (const n of around(scout.autoScout.goal, range(scout))) coverage.add(n);
  }
  return { lanes, coverage };
}

function pathTo(parents, goal) {
  const path = [];
  for (let k = goal; parents.get(k) !== null; k = parents.get(k)) path.push(k);
  return { goal, path: path.reverse().slice(0, MAX_WAYPOINTS) };
}

// Score missing tiles, not the distance of the observation point. Looking
// back into a gap from the edge of a lake can be better than moving inland.
// Four extra steps are worth taking to finish a closer ring. Limit the
// detour and prefer views revealing several tiles when costs are similar.
function nearbyScoutRoute(from, anchor, range, enter, newLand) {
  const parents = new Map([[from, null]]);
  let frontier = [from], best, bestScore = Infinity, horizon = localRange;
  for (let depth = 1; depth <= horizon && frontier.length && parents.size < searchLimit; depth++) {
    const next = [];
    for (const previous of frontier) {
      for (const k of neighbours(previous)) {
        if (parents.has(k) || !enter(k)) continue;
        parents.set(k, previous);
        next.push(k);
        let ring = Infinity, gain = 0;
        for (const n of around(k, range)) {
          if (!newLand(n)) continue;
          ring = Math.min(ring, distance(anchor, n));
          gain++;
        }
        const score = ringDetour * ring + depth - Math.min(6, gain) / 3;
        if (score < bestScore) {
          best = k;
          bestScore = score;
          horizon = Math.min(horizon, depth + ringDetour);
        }
      }
    }
    frontier = next;
  }
  return best === undefined ? null : pathTo(parents, best);
}

// The old territorial survey also crossed large mapped interiors. Take a short
// leg toward an actual observation point without using the terrain in the gap.
function routeToGap(from, gap, range, enter) {
  const remaining = (k) => Math.max(0, distance(k, gap) - range);
  const parents = new Map([[from, null]]), costs = new Map([[from, 0]]), buckets = [];
  let priority = remaining(from), pending = 1;
  buckets[priority] = [from];
  while (pending && parents.size < searchLimit) {
    while (!buckets[priority]?.length) priority++;
    const k = buckets[priority].pop(), cost = costs.get(k);
    pending--;
    if (cost + remaining(k) !== priority) continue;
    if (!remaining(k) && k !== from) return pathTo(parents, k);
    for (const n of neighbours(k)) {
      if (cost + 1 >= (costs.get(n) ?? Infinity) || !enter(n)) continue;
      costs.set(n, cost + 1);
      parents.set(n, k);
      (buckets[cost + 1 + remaining(n)] ??= []).push(n);
      pending++;
    }
  }
  return null;
}

export function planScoutRoute(house, unit, companions, range, passable, inWorld = () => true, anchor = unit.k) {
  const traffic = scoutTraffic(unit, companions, range);
  const sight = range(unit);
  const newLand = (k) => !house.seen[k] && !traffic.coverage.has(k) && inWorld(k);
  const passability = new Map();
  const enter = (k) => {
    if (!passability.has(k))
      passability.set(k, Boolean(house.seen[k]) && !traffic.lanes.has(k) && passable(k));
    return passability.get(k);
  };
  const local = nearbyScoutRoute(unit.k, anchor, sight, enter, newLand);
  if (local) return local;
  const far = [];
  for (const k of frontiers(house.seen)) {
    if (!newLand(k)) continue;
    const steps = distance(unit.k, k);
    if (steps <= sight || (far.length === 4 && steps > far.at(-1).steps)) continue;
    if (!around(k, sight).some(enter)) continue;
    far.push({ k, steps });
    far.sort((a, b) => a.steps - b.steps || a.k - b.k);
    if (far.length > 4) far.pop();
  }
  for (const { k } of far) {
    const route = routeToGap(unit.k, k, sight, enter);
    if (route) return route;
  }
  return null;
}
