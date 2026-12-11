import { neighbours } from './league-map.mjs';

export function marchOptions(start, limit, known, enter) {
  const paths = new Map([[start, []]]);
  for (const [k, steps] of paths) {
    if (steps.length >= limit || (k !== start && !known(k))) continue;
    for (const next of neighbours(k)) {
      if (paths.has(next) || (!known(next) && k !== start) || !enter(next)) continue;
      paths.set(next, [...steps, next]);
    }
  }
  paths.delete(start);
  return paths;
}

// Forecast using the same two-leg road rule, limited to information on the player's map.
export function marchPulses(start, orders, delay, paved) {
  let pulses = 0;
  for (let index = 0; index < orders.length; index++) {
    const task = orders[index];
    if (task.blocked || (task.action === 'wait' && task.left === undefined)) return null;
    pulses += task.left ?? (task.action === 'march' ? 1 + delay(task.k) : 1);
    if (task.action !== 'march') continue;
    const next = orders[index + 1];
    if (next?.action === 'march' && paved(start, task.k) && paved(task.k, next.k) && !delay(next.k)) {
      start = next.k;
      index++;
    } else start = task.k;
  }
  return pulses;
}
