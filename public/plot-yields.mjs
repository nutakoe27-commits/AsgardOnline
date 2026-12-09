import { rules as R } from './season-rules.mjs';

// Small filled marks remain legible on a phone without relying on an emoji font.
export const yieldMarks = [
  [
    'food',
    '#d5efa0',
    'M5 11V5H6V11Z M5.5 5Q2 2 5.5 0Q9 2 5.5 5Z M5 8Q1 8 1 4Q5 4 5 8Z M6 8Q6 4 10 4Q10 8 6 8Z'
  ],
  ['production', '#ffd099', 'M1 9L6 4L8 6L3 11Z M3 2L5 0L10 4L11 7L9 8L6 5L5 6Z'],
  ['gold', '#ffe479', 'M5.5 0A5.5 5.5 0 1 1 5.49 0Z M5.5 2L3.5 5.5L5.5 9L7.5 5.5Z'],
  ['science', '#92dced', 'M4 0H8V1H7V4L11 9Q12 11 10 11H2Q0 11 1 9L5 4V1H4Z M5.5 5L4 7H8L6.5 5Z'],
  [
    'culture',
    '#dec1ec',
    'M0 3L5.5 0L11 3V4H0Z M1 5H3V9H1Z M4.5 5H6.5V9H4.5Z M8 5H10V9H8Z M0 10H11V11H0Z'
  ],
  ['faith', '#efdcbd', 'M5.5 0L7 4L11 5.5L7 7L5.5 11L4 7L0 5.5L4 4Z'],
  ['happiness', '#ffd3a8', 'M5.5 0A5.5 5.5 0 1 1 5.49 0Z M2 5.5Q5.5 12 9 5.5Q5.5 8 2 5.5Z']
];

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
