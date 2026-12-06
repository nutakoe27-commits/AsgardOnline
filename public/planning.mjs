import { rules as R } from './season-rules.mjs';
import { HOUR } from './league-map.mjs';

// A technology is inserted once, after all its missing prerequisites.
export function researchPath(h, name) {
  if (typeof name !== 'string' || !Object.hasOwn(R.tech, name)) return [];
  const scheduled = new Set([...h.tech, h.target, ...(h.researchQueue || [])]);
  const path = [];
  function visit(n) {
    if (scheduled.has(n)) return;
    scheduled.add(n);
    for (const parent of R.tech[n].prerequisites || []) visit(parent);
    path.push(n);
  }
  if (name === 'Future Tech' && h.target !== name && !h.researchQueue?.includes(name))
    scheduled.delete(name);
  visit(name);
  return path;
}

export function harvestAt(h, now, amount, perHour) {
  if (amount > 0 && !(perHour > 0)) return null;
  const next = h.joined + (1 + Math.floor((now - h.joined) / HOUR)) * HOUR;
  return next + Math.max(0, Math.ceil(amount / (perHour || 1)) - 1) * HOUR;
}
export function researchTimes(h, now, line) {
  const income = h.cities.reduce((n, c) => n + c.yields.science, h.alliedScience || 0);
  let bank = h.science, free = h.freeTech || 0, turns = 0;
  return line.map((name) => {
    const cost = R.tech[name].cost;
    if (!free && bank < cost && income <= 0) turns = Infinity;
    if (!Number.isFinite(turns)) return null;
    const ticks = free ? 1 : Math.max(1, Math.ceil((cost - bank) / (income || 1)));
    turns += ticks;
    bank += ticks * income;
    if (free) free--;
    else bank -= cost;
    return harvestAt(h, now, turns, 1);
  });
}
export function productionRate(c, project) {
  const surplus = project === 'Settler' ? Math.max(0, c.yields.food - 2 * c.pop) : 0;
  return c.yields.production + surplus;
}
export function cityAttention(c) {
  if (c.siege) return 'Под осадой';
  if (c.threat) return c.threat.label;
  if (c.queue.length) return '';
  if (c.outfits?.length && !c.governor) return 'Доступна первая экспедиция';
  if (!c.governor || !c.governorHasProject)
    return c.governor ? 'Наместнику нечего строить' : 'Свободная очередь';
  return '';
}

export function taskTimeline(unit, now, itinerary = unit.itinerary || []) {
  const end = itinerary.at(-1);
  let at = Math.max(now, end?.arrival || unit.ready || unit.due || now);
  return (unit.agenda || []).map((step, i) => {
    const alreadyTravelling = !i && unit.plannedMarch && end?.path.at(-1) === step.k;
    at += step.ms - (alreadyTravelling ? step.travel : 0);
    return { ...step, at };
  });
}

export function projectAt(h, c, now, name, append) {
  const queue = append && !c.governorProject ? [...c.queue, name] : [name];
  return productionTimes(h, c, now, queue).at(-1);
}

export function productionTimes(h, c, now, queue = c.queue) {
  let bank = c.prod,
    turns = 0;
  return queue.map((n) => {
    const item = R.units[n] || R.buildings[n],
      rate = productionRate(c, n);
    if (!item || (rate <= 0 && item.cost > bank)) turns = Infinity;
    if (!Number.isFinite(turns)) return null;
    const ticks = Math.max(1, Math.ceil((item.cost - bank) / (rate || 1)));
    bank += ticks * rate - item.cost;
    turns += ticks;
    return harvestAt(h, now, turns, 1);
  });
}
