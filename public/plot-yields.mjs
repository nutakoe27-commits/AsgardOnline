import { rules as R } from './season-rules.mjs';

export const stats = ['food', 'production', 'gold', 'science', 'culture', 'faith', 'happiness'];
export function addStats(total, source, multiplier = 1) {
  if (source)
    for (const key of stats)
      if (Number.isFinite(source[key])) total[key] = (total[key] || 0) + source[key] * multiplier;
  return total;
}
export const harvest = (n, work) =>
  !!work && (R.resources[n]?.improvement === work || !!R.resources[n]?.improvedBy?.includes(work));

// Decode the tile improvement's research clauses once, outside the simulation loop.
const research = new Map();
for (const [name, improvement] of Object.entries(R.improvements)) {
  const clauses = [];
  for (const line of improvement.uniques || []) {
    const match = line.match(
      /^\[([^\]]+)\](?: from \[(Fresh water|non-fresh water)\] tiles)? <after discovering \[([^\]]+)\]>$/
    );
    if (!match) continue;
    const bonus = {};
    for (const [, value, stat] of match[1].matchAll(
      /([+-]\d+) (Food|Production|Gold|Science|Culture|Faith)/g
    ))
      bonus[stat.toLowerCase()] = Number(value);
    clauses.push({ bonus, water: match[2], tech: match[3] });
  }
  research.set(name, clauses);
}

export const improvementResearch = name => research.get(name) || [];

const plotClauses = new Map();
const bySource = new Map();
for (const rule of [
  ...Object.values(R.buildings),
  ...Object.values(R.beliefs),
  ...Object.values(R.policies)
]) {
  for (const line of rule.uniques || []) {
    const m = line.match(
      /^\[([^\]]+)\] from (?:\[([^\]]+)\] tiles(?: without \[([^\]]+)\])?|every \[([^\]]+)\])(?: \[in (this city|all cities)\])?$/
    );
    if (!m) continue;
    const target = m[2] || m[4];
    if (
      !(
        R.terrain[target] ||
        R.resources[target] ||
        R.improvements[target] ||
        ['Water', 'Land', 'Water resource', 'Natural Wonder'].includes(target)
      )
    )
      continue;
    const amount = {};
    for (const [, value, key] of m[1].matchAll(
      /([+-]\d+) (Food|Production|Gold|Science|Culture|Faith|Happiness)/g
    ))
      amount[key.toLowerCase()] = Number(value);
    if (!Object.keys(amount).length) continue;
    const spec = { name: rule.name, target, without: m[3], amount, global: m[5] === 'all cities' };
    plotClauses.set(line, spec);
    if (!bySource.has(rule.name)) bySource.set(rule.name, []);
    bySource.get(rule.name).push(spec);
  }
}
export const isPlotClause = (line) => plotClauses.has(line);
export const rulesForPlot = (name) => bySource.get(name) || [];
export function applyPlotRules(tile, rules) {
  const wet = tile.g === 'Coast' || tile.g === 'Ocean';
  for (const spec of rules) {
    const n = spec.target;
    const match =
      n === tile.n ||
      n === tile.g ||
      n === tile.work?.improvement ||
      n === tile.landmark ||
      (n === 'River' && tile.river) ||
      (n === 'Water' && wet) ||
      (n === 'Land' && !wet) ||
      (n === 'Water resource' && wet && tile.n) ||
      (n === 'Natural Wonder' && tile.landmark);
    if (!match || (spec.without && spec.without === tile.g)) continue;
    tile.localBonuses ||= {};
    addStats((tile.localBonuses[spec.name] ||= {}), spec.amount);
    if (tile.n && (n === tile.n || n === 'Water resource'))
      addStats((tile.resourceModifiers ||= {}), spec.amount);
  }
  return tile;
}
// Input is also the public tile shape; undiscovered deposits are already absent.
export function plotYields(tile, technologies = [], cityCentre = !!tile.c?.owner) {
  const resource = R.resources[tile.n],
    work = tile.work?.improvement;
  const deposit = addStats({}, resource);
  const extraction = harvest(tile.n, work) ? addStats({}, resource?.improvementStats) : {};
  const improvement = addStats({}, R.improvements[work]);
  for (const rule of research.get(work) || []) {
    if (!technologies.includes(rule.tech)) continue;
    if (rule.water && (rule.water === 'Fresh water') !== !!tile.river) continue;
    addStats(improvement, rule.bonus);
  }
  const total = addStats({}, R.terrain[tile.g]);
  if (tile.river) total.gold = (total.gold || 0) + 1;
  for (const source of [R.terrain[tile.landmark], deposit, improvement, extraction])
    addStats(total, source);
  for (const key of Object.keys(total)) total[key] = Math.max(0, total[key]);
  if (cityCentre) {
    total.food = Math.max(2, total.food || 0);
    total.production = Math.max(1, total.production || 0);
  }
  for (const bonus of Object.values(tile.localBonuses || {})) addStats(total, bonus);
  return { total, deposit, improvement, extraction };
}
const labels = {
  food: 'пища',
  production: 'производство',
  gold: 'золото',
  science: 'наука',
  culture: 'культура',
  faith: 'вера',
  happiness: 'счастье'
};
export function yieldText(values, signed = false) {
  return stats
    .filter((k) => values[k])
    .map((k) => labels[k] + ' ' + (signed && values[k] > 0 ? '+' : '') + values[k])
    .join(' · ');
}
