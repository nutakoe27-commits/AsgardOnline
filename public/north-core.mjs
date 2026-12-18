import { finalTick } from './kingdom-season.mjs';
// Public worlds only. Quantities in hours unless the name contains Pulse.
// Every region, contract and price book is checkpointed with its season.
import { createHash } from 'node:crypto';
import { capacityOf } from './kingdom-engine.mjs';
import { materials } from './kingdom-economy.mjs';
import { commemorate } from './kingdom-progress.mjs';
import { ownedCompanies } from './kingdom-index.mjs';
import { distance, HOUR, STEP } from './league-map.mjs';

export const rate = HOUR / STEP;
export const book = {
  version: 1, regions: 1024, crowns: 1, reserveHours: 24, tradeHours: 12, promiseHours: 24, safeHours: 24,
  warning: 12, realMinutes: 10, truce: 48, ransom: 30, hire: 50, hireHours: 24, levy: 40, raidShare: .1,
  protectedFood: 100, exchange: 30, ration: 60, gift: 15, friendship: 21, allied: 61, revenue: 2,
  purchase: 65, lease: 72, pact: 72, tribute: 5, annex: 5, courtHours: 24, warHours: 72,
  terms: { coins: 20, safe: 30, mine: 60, vassal: 90 }, discovery: 5, glory: 10,
};
export const clip = (value, min = 0, max = 100) => Math.min(max, Math.max(min, Math.round(value))) + 0;
export const due = (w, hours) => Math.min(finalTick(w), w.tick + hours);
export const age = (w, p) => (w.pulse - p.joinedPulse) / rate;
export const hours = (w, tick) => Math.max(0, tick - w.tick);
export const near = (x, k, reach = 1) => x.units.filter(u => u.people && u.supply > 0 && distance(u.k, k) <= reach);
export const ready = (x, k) => near(x, k).find(u => u.kind !== 'scout' && !u.orders.length && !u.autoScout);
export const military = (w, h) => ownedCompanies(w, h.id).reduce((s,u) => s + (u.supply ? u.people : 0), 0);
export const ceasefire = (w, l) => Math.max(l?.peace || 0, l?.pass || 0, l?.alliance || 0, l?.truce || 0) > w.tick;
export const tier = (l) => l.relation < -60 ? 'Вражда' : l.relation < -20 ? 'Недоверие' :
  l.relation < 21 ? 'Нейтралитет' : l.relation < 61 ? 'Дружба' : 'Союзные возможности';
export const live = (w, c) => w.north.sites[c.k]?.owner === c.id;
export function tell(w, h, text, k = h.capital, c = null) {
  h.events.unshift({ id: ++w.serial, tick: w.tick, kind: 'north', text,
    k: h.seen[k] ? k : h.capital, ...(c && { north: c.id }) });
  if (h.events.length > 100) h.events.pop();
}
export function shift(w, h, c, reason, delta, trust = 0, tension = 0) {
  const l = w.north.players[h.id].contacts[c.id];
  if (!l) return;
  const before = l.relation;
  l.relation = clip(before + delta, -100);
  l.trust = clip(l.trust + trust);
  l.tension = clip(l.tension + tension);
  const change = l.relation - before;
  const text = reason + (change ? ' Отношение ' + (change > 0 ? '+' : '') + change + '.' : '');
  l.log.unshift(text);
  if (l.log.length > 8) l.log.pop();
  tell(w, h, c.name + ' · ИИ. ' + text, c.k, c);
}
export function deed(w, h, id, label, k, amount = w.north.rules.glory) {
  return commemorate(h, w.tick, 'north-' + id, label, amount, h.seen[k] ? k : h.capital);
}
export const missing = (stock, key, n) => stock[key] >= n ? null :
  materials[key] + ' · нужно ' + n + ', есть ' + Math.floor(stock[key]) + '. Проверьте доходы в экономике.';
export function full(x, key, n) {
  return x.h.stock[key] + n > x.cap[key] ? 'Не хватает места на складе. Расходуйте часть запасов или расширьте хранилище.' : null;
}
export function pay(a, b, key, n) {
  if (!Number.isFinite(n) || n < 0 || !(a.stock[key] >= n) || !Number.isFinite(b.stock[key]))
    throw Error('Запасы изменились. Проверьте условия ещё раз.');
  a.stock[key] -= n;
  b.stock[key] += n;
}
export function allowed(x, c, l) {
  if (l.war) return 'Идёт война. Обсудите условия мира.';
  if (!live(x.w,c) || (c.lord && c.lord !== x.h.id)) return 'Владелец изменился. Найдите независимый клан.';
  if (x.h.arrival?.phase === 'finale') return 'Финальная высадка. Доступно в следующем сезоне.';
  if (x.p.embargo > x.w.tick) return 'После отсрочки обмен закрыт ещё на ' + hours(x.w,x.p.embargo) + ' ч.';
  return null;
}
export function context(w, h, started = 0) {
  const n = w.north, p = n.players[h.id], r = n.rules;
  const map = new Map(), events = [];
  const time = tick => started + Math.ceil(tick * n.step);
  // One catalogue supplies previews and execution. Resolve an intention against the
  // current actor's catalogue; never interpret prices, rewards or ids from a POST.
  function choice(key, item, apply, revision = '') {
    const { until, ...fields } = item;
    const token = createHash('sha256').update(JSON.stringify([
      w.seed,w.season,n.version,h.id,p.rev,key,until ?? 0,revision,fields.cost,fields.effect,fields.terms,fields.risk,
    ])).digest('base64url');
    const command = { action: 'north', key, token };
    const option = { ...fields, command, ...(until && { deadline: time(until) }) };
    if (map.has(key)) throw Error('Повтор действия ' + key);
    map.set(key, { option, apply });
    return option;
  }
  function notice(id, title, body, k, c, actions, until, consequence = '', urgent = false) {
    events.push({ ...(w.solo && id.startsWith('meet-') && {refresh:true}), id, title, body, k: h.seen[k] ? k : h.capital, clan: c?.id, actions, urgent, consequence,
      ...(until && { deadline: time(until) }) });
  }
  return { w, n, h, p, r, time, choice, map, events, notice, units: ownedCompanies(w,h.id), cap: capacityOf(w,h) };
}
