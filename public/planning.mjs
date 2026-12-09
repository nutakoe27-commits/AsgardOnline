import { rules as R } from './season-rules.mjs';
import { HOUR, MAX_WAYPOINTS } from './league-map.mjs';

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

// Build the same prerequisite chain for the catalogue and the authoritative order.
export function policyPath(h, name) {
  if (typeof name !== 'string' || !Object.hasOwn(R.policies, name) || name.endsWith(' Complete')) return [];
  const path = [], known = new Set([...h.policies, ...(h.policyQueue || [])]);
  const eras = Object.keys(R.eras);
  const era = Math.max(0, ...h.tech.map(n => eras.indexOf(R.tech[n].era)));
  function visit(n) {
    if (known.has(n)) return true;
    const p = R.policies[n];
    if (eras.indexOf(p.era) > era || (p.uniques || []).some(line => {
      const conflict = line.match(/before adopting \[([^\]]+)\]/);
      return conflict && known.has(conflict[1]);
    })) return false;
    if (p.branch !== n && !visit(p.branch)) return false;
    if (!(p.requires || []).every(visit)) return false;
    known.add(n);
    path.push(n);
    return true;
  }
  return visit(name) ? path : [];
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

export function followingOrder(u) {
  const tail = u.agenda?.at(-1) || u.runningTask;
  if (['fort', 'attack', 'assault', 'found'].includes(tail?.kind) || u.job === 'shot' ||
      (u.type === 'Work Boats' && (tail?.kind === 'work' || R.improvements[u.job])) ||
      u.agenda?.length >= MAX_WAYPOINTS) return null;
  const project = tail?.kind === 'work' ? tail.name : !tail && u.job;
  if (project === 'Farm') return 'После фермы…';
  if (project === 'Mine') return 'После рудника…';
  if (project && R.improvements[project]) return 'После строительства…';
  if (tail?.kind === 'move' || u.itinerary?.length) return u.type === 'Scout' ? 'После разведки…' : 'После перехода…';
  return 'Следующее поручение…';
}

// Group a journey to a work site and the work itself under one order number.
export function unitSchedule(unit, now) {
  if (!unit || unit.combat || unit.assault || unit.trip) return [];
  const legs = unit.itinerary || [];
  const upcoming = taskTimeline(unit, now, legs);
  if (unit.plannedMarch && !unit.runningTask && upcoming[0]?.k === legs.at(-1)?.path.at(-1))
    return upcoming;
  const current = unit.runningTask ||
    (R.improvements[unit.job] && { kind:'work', name:unit.job, k:unit.k }) ||
    (unit.job === 'recover' && { kind:'recover', k:unit.k });
  if (current) return [{ ...current, at:legs.at(-1)?.arrival ?? unit.ready ?? unit.due, active:true }, ...upcoming];
  return [...legs.map(leg => ({kind:'move', k:leg.path.at(-1), at:leg.arrival, active:true})), ...upcoming];
}

export function projectAt(h, c, now, name, append) {
  const queue = append && !c.governorProject ? [...c.queue, name] : [name];
  return productionTimes(h, c, now, queue).at(-1);
}

export function productionTimes(h, c, now, queue = c.queue, rates) {
  let bank = c.prod,
    turns = 0;
  let matchesQueue = true;
  return queue.map((n, i) => {
    matchesQueue &&= n === c.queue?.[i];
    if (!i && matchesQueue && c.productionHold) turns = Infinity;
    const item = R.units[n] || R.buildings[n],
      rate = rates?.[i] ?? (matchesQueue ? c.queueRates?.[i] : undefined) ?? productionRate(c, n);
    if (!item || (rate <= 0 && item.cost > bank)) turns = Infinity;
    if (!Number.isFinite(turns)) return null;
    const ticks = Math.max(1, Math.ceil((item.cost - bank) / (rate || 1)));
    bank += ticks * rate - item.cost;
    turns += ticks;
    return harvestAt(h, now, turns, 1);
  });
}
