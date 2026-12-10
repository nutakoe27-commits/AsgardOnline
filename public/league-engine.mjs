import { policyPath, researchPath, taskTimeline, harvestAt, productionRate } from './planning.mjs';
import { expeditionOutfits, expeditionWindow, landingPlans, seasonDayAt } from './booster-rules.mjs';
import { createCommerce, logisticsKinds, road, DAY } from './commerce.mjs';
import {
  plotYields,
  rulesForPlot,
  applyPlotRules,
  harvest,
  addStats as add,
  stats
} from './plot-yields.mjs';
import { ruleYields } from './league-effects.mjs';
import { rules as R } from './season-rules.mjs';
import {
  SIZE,
  CAPACITY,
  MAX_WAYPOINTS,
  HOUR,
  STEP,
  PERIOD,
  valid,
  around,
  neighbours,
  distance,
  travelDistance,
  startHex,
  ground,
  water,
  resource,
  freeTown,
  ruin,
  campHex,
  landmark,
  worldRiver,
  valleyFord,
  col,
  row,
  tile
} from './league-map.mjs';

export { stats };
const objects = Object.values;
const replacements = Object.values(R.units)
  .concat(Object.values(R.buildings))
  .filter((d) => d.uniqueTo && d.replaces);
export const nations = ['Denmark', 'Sweden', 'Celts'];
export const founders = objects(R.beliefs)
  .filter((b) => b.type === 'Founder')
  .map((b) => b.name);
export const followers = objects(R.beliefs)
  .filter((b) => b.type === 'Follower')
  .map((b) => b.name);
export const enhancers = objects(R.beliefs)
  .filter((b) => b.type === 'Enhancer')
  .map((b) => b.name);
const isCamp = (w, k) => campHex(k) === k && !w.settled[k];
const entry = (group, name) =>
  typeof name === 'string' && Object.hasOwn(group, name) ? group[name] : null;
function demand(ok, message) {
  if (!ok) throw Error(message);
}
const has = (arr, name) => !name || arr.includes(name);
const remove = (arr, id) => {
  const at = arr.indexOf(id);
  if (at >= 0) arr.splice(at, 1);
};
const ownCities = (w, h) => h.cities.map((id) => w.cities[id]);
// A surveyed plot stores 1 for terrain alone, or the settlement actually observed there.
function surveyPlot(w, h, k) {
  if (w.cities[k]) h.seen[k] = { kind: 'city', name: w.cities[k].name };
  else if (neutral(w, k)) h.seen[k] = { kind: 'market', name: townName(k) };
  else if (mineVillage(w, k)) h.seen[k] = mineMarker;
  else h.seen[k] = 1;
}
// Derived from explored terrain; rebuilt on first use after loading a checkpoint.
const scoutFrontiers = new WeakMap();
// Older checkpoints use true for persistent scouting with unit-centred routes.
const territorialScouting = 2;
function revealFrontier(seen, fringe, k) {
  fringe.delete(k);
  for (const n of neighbours(k)) if (!seen[n] && !fringe.has(n)) fringe.set(n, null);
}
function markSurveyed(w, h, p) {
  if (!h.seen[p]) {
    h.known++;
    const fringe = scoutFrontiers.get(h.seen)?.gaps;
    if (fringe) revealFrontier(h.seen, fringe, p);
  }
  surveyPlot(w, h, p);
  h.atlas[(row(p) >> 4) * 64 + (col(p) >> 4)] = 1;
}
function chartHighlands(w,h,rim) {
  // A mountain hollow can be charted from its rim once no unknown route leads out.
  const checked = new Set();
  for (const p of rim) {
    if (climate(w, p) !== 'Mountain') continue;
    for (const start of neighbours(p)) {
      if (h.seen[start] || checked.has(start)) continue;
      const pocket = new Set([start]);
      let enclosed = true, hasLowland = false, openRim = false;
      for (const n of pocket) {
        if (checked.has(n) || pocket.size > 512) { enclosed = false; break; }
        hasLowland ||= climate(w,n) !== 'Mountain';
        for (const next of neighbours(n)) {
          if (!h.seen[next]) pocket.add(next);
          else openRim ||= climate(w,next) !== 'Mountain';
        }
        if (hasLowland && openRim) { enclosed = false; break; }
      }
      for (const n of pocket) checked.add(n);
      if (enclosed) for (const n of pocket) markSurveyed(w,h,n);
    }
  }
}
function watch(w,h,k,r) {
  const surveyed = around(k,r), expanded = surveyed.some(n => !h.seen[n]);
  for (const p of surveyed) markSurveyed(w,h,p);
  if (expanded) chartHighlands(w,h,surveyed.filter(n => distance(k,n) === r));
}
function dispatch(w, h, kind, k, text, unit) {
  const id = (h.dispatchId = (h.dispatchId || 0) + 1);
  const entries = (h.dispatches ??= []);
  entries.push({ id, at: w.now, kind, k, text, unit });
  if (entries.length > 80) entries.shift();
}
function notice(h, text) {
  h.log.unshift(text);
  if (h.log.length > 12) h.log.pop();
}
const climate = (w, k) => ground(k, w.seed);
const citizen = (u) => R.units[u.type].unitType.includes('Civilian');
const navy = (t) => R.types[R.units[t].unitType]?.movementType === 'Water';
const sky = (t) => R.types[R.units[t].unitType]?.movementType === 'Air';
const strength = (u) => (R.units[u.type].strength || 0) * (0.6 + 0.004 * u.hp);
const keyPair = (a, b) => [a, b].sort((x, y) => x - y).join('/');
export function league(start, number = 1, seed = number * 571) {
  return {
    start,
    number,
    seed,
    now: start,
    end: start + PERIOD,
    serial: 0,
    sequence: 0,
    settlementMemory: true,
    permanentVision: true,
    valleys: true,
    chartedHighlands: true,
    persistentScouting: territorialScouting,
    combatRules: 1,
    fieldCombat: true,
    siteCombat: true,
    plotRules: 1,
    caravanRules: 1,
    events: [],
    members: {},
    houses: [],
    cities: {},
    units: {},
    stack: {},
    land: {},
    works: {},
    wonders: {},
    raids: {},
    raiders: {},
    barbs: {},
    settled: {},
    relations: {},
    beliefs: {},
    revision: 0
  };
}
// Heap order makes simultaneous finishes and attacks deterministic on replay.
const before = (a, b) => a.at < b.at || (a.at === b.at && a.seq < b.seq);
function later(w, at, type, id, extra = null) {
  const e = { at, type, id, extra, seq: ++w.sequence },
    a = w.events;
  let i = a.length;
  a.push(e);
  while (i) {
    const parent = (i - 1) >> 1;
    if (!before(e, a[parent])) break;
    a[i] = a[parent];
    i = parent;
  }
  a[i] = e;
}
function earliest(w) {
  const a = w.events,
    e = a[0],
    last = a.pop();
  if (!a.length) return e;
  let i = 0;
  while (i * 2 + 1 < a.length) {
    let j = i * 2 + 1;
    if (j + 1 < a.length && before(a[j + 1], a[j])) j++;
    if (!before(a[j], last)) break;
    a[i] = a[j];
    i = j;
  }
  a[i] = last;
  return e;
}
const assets = (w, k) => (w.stack[k] || []).map((id) => w.units[id]);
const ownerAt = (w, k) => w.cities[w.land[k]]?.owner || w.villages?.[k]?.owner || w.fords?.[k];
function takeFord(w, h, k) {
  if (!w.valleys || !valleyFord(k) || w.land[k] !== undefined) return;
  const owner = w.fords?.[k];
  if (owner === h.seat || (owner && !atWar(w, h.seat, owner))) return;
  (w.fords ??= {})[k] = h.seat;
  if (owner) dispatch(w, w.houses[owner - 1], 'loss', k, 'Утрачена переправа');
  notice(h, 'Дом контролирует переправу. Условия транзита задаются в дипломатии.');
}
const mineMarker = Object.freeze({ kind: 'village', name: 'Рудничный посёлок' });
const mineLocation = k => col(k) % 32 === 21 && row(k) % 32 === 17;
const mineVillage = (w, k) =>
  w.combatRules && mineLocation(k) && w.land[k] === undefined && !w.cities[k];
function occupyVillage(w, h, k) {
  const prior = w.villages?.[k];
  if (prior?.owner === h.seat || (prior && !atWar(w, h.seat, prior.owner))) return;
  if (prior) {
    const former = w.houses[prior.owner - 1];
    remove(former.villages, k);
    notice(former, 'Утрачен рудничный посёлок');
  }
  const site = { owner: h.seat, since: w.now, generation: ++w.sequence };
  (w.villages ??= {})[k] = site;
  (h.villages ??= []).push(k);
  watch(w, h, k, 1);
  later(w, w.now + HOUR, 'village', k, site.generation);
  notice(h, 'Занят рудничный посёлок · +1 железо');
  w.revision++;
}
function leave(w, u) {
  const arr = w.stack[u.k];
  remove(arr, u.id);
  if (!arr.length) delete w.stack[u.k];
}
const sightRange = (u) =>
  (u.type === 'Scout' ? 3 : 2) +
  u.promotions.filter((n) => n === 'Scouting I' || n === 'Scouting II').length;
function place(w, u, k) {
  const previous = u.k;
  u.k = k;
  (w.stack[k] ??= []).push(u.id);
  watch(w, w.houses[u.owner - 1], k, sightRange(u));
  if (!citizen(u)) notifyLookouts(w, k, previous);
}
function kill(w, u) {
  clearDuty(w, u);
  commerce.interrupt(w, u);
  disengage(w, u);
  leave(w, u);
  if (!citizen(u)) notifyLookouts(w, u.k);
  const h = w.houses[u.owner - 1];
  if (h.guard?.unit === u.id) delete h.guard;
  remove(h.units, u.id);
  delete w.units[u.id];
  if (w.combatRules) {
    checkSiegesNear(w, u.k);
    if (u.type === 'Settler') checkDefeat(w, h);
  }
}
function spawn(w, h, type, k, xp = 0) {
  const u = {
    id: ++w.serial,
    owner: h.seat,
    k,
    type,
    hp: 100,
    xp,
    promotions: [],
    due: 0,
    path: [],
    job: null,
    fort: false
  };
  if (type === 'Great Prophet' && h.creed) {
    u.faithOf = h.seat;
    u.charges = 4;
  }
  w.units[u.id] = u;
  h.units.push(u.id);
  place(w, u, k);
  return u;
}
function newHouse(w, seat, k, name, nation) {
  return {
    seat,
    nation: nations.includes(nation) ? nation : 'Denmark',
    minor: {},
    contactsAtWar: [],
    deals: [],
    spy: null,
    creed: null,
    name:
      String(name || 'Дом ' + seat)
        .trim()
        .slice(0, 32) || 'Дом ' + seat,
    home: k,
    joined: w.now,
    gold: 50,
    culture: 0,
    faith: 0,
    science: 0,
    tech: ['Agriculture'],
    future: 0,
    target: null,
    policies: [],
    religion: null,
    golden: 0,
    prosperity: 0,
    seen: {},
    known: 0,
    atlas: {},
    units: [],
    cities: [],
    log: []
  };
}
function landing(w, seat) {
  // Each sector has a reserved first landing at its centre. Use the outer land for survivors.
  for (let i = 0; i < 1024; i++) {
    const center = startHex(((seat * 37 + i) % 1024) + 1);
    for (const [dx, dy] of [
      [-8, 6],
      [8, -7],
      [-10, -6],
      [6, 10]
    ]) {
      const k = tile(col(center) + dx, row(center) + dy);
      if (mineVillage(w, k) || water(climate(w, k)) || climate(w, k) === 'Mountain') continue;
      if (
        around(k, 4).some(
          (n) =>
            w.land[n] !== undefined ||
            w.villages?.[n] ||
            w.stack[n] ||
            w.cities[n] ||
            neutral(w, n) ||
            isCamp(w, n) ||
            w.barbs[n] !== undefined
        )
      )
        continue;
      return k;
    }
  }
  throw Error('Сейчас нет свободного берега для высадки.');
}
function checkDefeat(w, h) {
  if (h.defeated || h.cities.length || h.units.some((id) => w.units[id].type === 'Settler')) return;
  h.defeated = true;
  for (const [key, rel] of Object.entries(w.relations))
    if (rel.shipment && [rel.shipment.seller, rel.shipment.buyer].includes(h.seat))
      commerce.refund(w, key);
  for (const council of Object.values(w.councils || {})) {
    if (council.patron === h.seat) {
      delete council.patron;
      delete council.defenseDue;
    }
    if (council.claim?.seat === h.seat) delete council.claim;
  }
  h.finalScore = score(w, h);
  for (const k of h.villages || []) delete w.villages[k];
  h.villages = [];
  for (const k in w.fords) if (w.fords[k] === h.seat) delete w.fords[k];
  for (const id of [...h.units]) kill(w, w.units[id]);
  notice(h, h.relanded ? 'Дом выбыл из сезона' : 'Дом разгромлен. Доступна вторая высадка.');
  w.revision++;
}
export function upgradeCombat(w) {
  w.fieldCombat = true;
  if (!w.combatRules) {
    w.combatRules = 1;
    for (const h of w.houses) checkDefeat(w, h);
  }
  if (w.siteCombat) return;
  // Convert live orders only. A finished shot has no pending objective.
  for (const u of Object.values(w.units)) {
    if (u.job === 'shot' && (!u.aimUnit || aimedUnit(w, u.owner, u.aim) === u.aimUnit))
      u.aimSite = hostileSite(w, u, u.aim);
    const b = u.battle;
    if (!b) continue;
    const site = hostileSite(w, u, b.k);
    if (site) b.site = { k: b.k, site, ranged: b.ranged, round: b.round, last: b.last };
  }
  w.siteCombat = true;
}
function reland(w, h) {
  demand(w.houses[h.seat - 1] === h && h.defeated && !h.relanded, 'Повторная высадка недоступна.');
  const k = landing(w, h.seat);
  const fresh = newHouse(w, h.seat, k, h.name, h.nation);
  fresh.relanded = true;
  if (h.reserve) fresh.reserve=h.reserve;
  // Retain the seat and identity, but sever benefits and obligations of the previous life.
  for (const pair of Object.keys(w.relations)) {
    if (pair.split('/').includes(String(h.seat))) delete w.relations[pair];
  }
  for (const other of w.houses) {
    remove(other.contactsAtWar, h.seat);
    other.deals = other.deals.filter((d) => d.partner !== h.seat);
  }
  for (const c of objects(w.cities))
    if (c.faithOf === h.seat) {
      c.faithOf = 0;
      c.pressure = 0;
    }
  for (const unit of objects(w.units))
    if (unit.faithOf === h.seat) {
      delete unit.faithOf;
      delete unit.charges;
    }
  for (const belief of Object.keys(w.beliefs))
    if (w.beliefs[belief] === h.seat) delete w.beliefs[belief];
  w.houses[h.seat - 1] = fresh;
  spawn(w, fresh, 'Settler', k);
  spawn(w, fresh, 'Warrior', k);
  later(w, w.now + HOUR, 'income', fresh.seat, 2);
  notice(fresh, 'Вторая высадка. Счёт обнулён.');
  w.revision++;
}
export function enlist(w, identity, name, nation = 'Denmark') {
  if (Object.hasOwn(w.members, identity)) return w.houses[w.members[identity] - 1];
  demand(w.now < w.end, 'Сезон завершён.');
  demand(w.houses.length < CAPACITY, 'Все 1000 мест заняты.');
  const seat = w.houses.length + 1,
    preferred = startHex(seat),
    k =
      w.combatRules &&
      (w.land[preferred] !== undefined ||
        w.stack[preferred] ||
        around(preferred, 3).some((n) => w.cities[n]))
        ? landing(w, seat)
        : preferred;
  const h = newHouse(w, seat, k, name, nation);
  w.houses.push(h);
  w.members[identity] = seat;
  spawn(w, h, 'Settler', k);
  spawn(w, h, 'Warrior', k);
  later(w, w.now + HOUR, 'income', seat);
  w.revision++;
  return h;
}
function claim(w, c, k) {
  if (mineVillage(w, k) || w.land[k] !== undefined || (freeTown(k) && !w.cities[k]) || isCamp(w, k))
    return;
  if (w.fords?.[k] && w.fords[k] !== c.owner) return;
  if (w.fords?.[k]) delete w.fords[k];
  w.land[k] = c.k;
  if (!water(climate(w, k))) c.dry = (c.dry || 0) + 1;
  c.land.push(k);
  watch(w, w.houses[c.owner - 1], k, 1);
}
function canFound(w, u) {
  return (
    !water(climate(w, u.k)) &&
    !ownerAt(w, u.k) &&
    !mineVillage(w, u.k) &&
    !around(u.k, 3).some((n) => w.cities[n] || neutral(w, n))
  );
}
function found(w, h, k, name, free = false) {
  const c = {
    k,
    owner: h.seat,
    name,
    pop: free ? 2 : 1,
    dry: 0,
    faithOf: h.creed ? h.seat : 0,
    food: 0,
    prod: 0,
    border: 0,
    hp: 180,
    land: [],
    buildings: h.cities.length ? [] : ['Palace'],
    queue: [],
    focus: 'food',
    locks: [],
    specialists: {},
    great: {},
    lastShot: 0
  };
  if (free && w.councils) delete w.councils[k];
  w.cities[k] = c;
  if (w.combatRules && !h.cities.length) h.home = k;
  h.cities.push(k);
  claim(w, c, k);
  for (const n of neighbours(k)) claim(w, c, n);
  watch(w, h, k, 3);
  // A city can be founded beside a stationary scout between two client polls.
  for (const other of w.houses) {
    if (other !== h && other.seen[k] && sight(w, other).has(k)) surveyPlot(w, other, k);
  }
  w.revision++;
  return c;
}
const resourceAt = (w, h, k) => {
  const n = resource(k, w.seed);
  return n && has(h.tech, R.resources[n].revealedBy) ? n : null;
};
function improvedResources(w, h) {
  const stock = {};
  if (h.villages?.length) stock.Iron = h.villages.length;
  for (const c of ownCities(w, h))
    for (const k of c.land) {
      const n = resourceAt(w, h, k);
      if (n && (k === c.k || harvest(n, w.works[k]?.improvement || '')))
        stock[n] = (stock[n] || 0) + (R.resources[n].resourceType === 'Strategic' ? 3 : 1);
    }
  for (const d of h.deals || []) {
    if (d.until > w.now && !atWar(w, h.seat, d.partner))
      stock[d.resource] = (stock[d.resource] || 0) + d.quantity;
  }
  for (const id of h.units) {
    const r = R.units[w.units[id].type].requiredResource;
    if (r) stock[r] = (stock[r] || 0) - 1;
    for (const line of R.units[w.units[id].type].uniques || []) {
      const m = line.match(/^Consumes \[(\d+)\] \[([^\]]+)\]/);
      if (m) stock[m[2]] = (stock[m[2]] || 0) - Number(m[1]);
    }
  }
  for (const [n, count] of Object.entries(h.reserved || {})) stock[n] = (stock[n] || 0) - count;
  return stock;
}
function cityPlotRules(w, h, c) {
  if (!w.plotRules) return [];
  const names = [
    ...c.buildings,
    ...h.policies,
    h.religion,
    w.houses[(c.faithOf || 0) - 1]?.creed?.follower
  ];
  const rules = names.flatMap(rulesForPlot);
  for (const [n, k] of Object.entries(w.wonders)) {
    if (k !== c.k && w.cities[k].owner === h.seat)
      rules.push(...rulesForPlot(n).filter((rule) => rule.global));
  }
  return rules;
}
function economicTile(w, h, k, modifiers) {
  const t = {
    k,
    v: true,
    g: climate(w, k),
    n: resourceAt(w, h, k),
    river: worldRiver(w, k),
    landmark: landmark(k, w.seed),
    work: w.works[k]
  };
  return applyPlotRules(t, modifiers);
}
function workedTile(w, h, k, modifiers, centre = false) {
  if (centre && !w.plotRules) return { food: 2, production: 1 };
  return plotYields(economicTile(w, h, k, modifiers), w.plotRules ? h.tech : [], centre).total;
}
export const pantheons = objects(R.beliefs)
  .filter((b) => b.type === 'Pantheon')
  .map((b) => b.name);
export const branches = objects(R.policies)
  .filter((p) => p.name === p.branch)
  .map((p) => p.name);
const policyPrice = (h) =>
  h.freePolicies
    ? 0
    : Math.ceil(
        (25 + 10 * h.policies.filter((n) => !n.endsWith(' Complete')).length ** 2) *
          (h.policies.includes('Free Religion') ? 0.9 : 1)
      );
const isCapital = (h, c) => h.cities[0] === c.k;
const hasWonder = (w, h, n) => w.cities[w.wonders[n]]?.owner === h.seat;
function policyGift(w, h, p) {
  const c = w.cities[h.cities[0]];
  if (!c) return;
  const direct = {
    Citizenship: 'Worker',
    'Collective Rule': 'Settler',
    'Warrior Code': 'Great General',
    'Naval Tradition': 'Great Admiral',
    'Liberty Complete': 'Great Scientist'
  };
  if (direct[p]) deploy(w, h, c, direct[p]);
  if (p === 'Legalism' || p === 'Tradition Complete') {
    const n = p === 'Legalism' ? 'Monument' : 'Aqueduct';
    for (const city of ownCities(w, h).slice(0, 4))
      if (!city.buildings.includes(n)) city.buildings.push(n);
  }
  if (p === 'Reformation' || p === 'Representation') h.golden = w.now + 8 * HOUR;
  if (p === 'Rationalism Complete') h.freeTech = (h.freeTech || 0) + 2;
}
export function cityIncome(w, h, c) {
  const modifiers = cityPlotRules(w, h, c);
  const v = add(
      { food: 0, production: 0, gold: 0, science: c.pop, culture: 0, faith: 0, happiness: 0 },
      workedTile(w, h, c.k, modifiers, true)
    ),
    pct = {},
    slots = {},
    great = {};
  for (const n of c.buildings) {
    const b = R.buildings[n];
    add(v, b);
    add(pct, b.percentStatBonus);
    v.gold -= b.maintenance || 0;
    for (const [s, num] of Object.entries(b.specialistSlots || {})) slots[s] = (slots[s] || 0) + num;
    for (const [s, num] of Object.entries(b.greatPersonPoints || {})) great[s] = (great[s] || 0) + num;
  }
  let workers = c.pop;
  for (const [s, limit] of Object.entries(slots)) {
    const count = Math.min(workers, limit, c.specialists[s] || 0);
    workers -= count;
    add(v, R.specialists[s], count);
    for (const [n, num] of Object.entries(R.specialists[s].greatPersonPoints || {}))
      great[n] = (great[n] || 0) + num * count;
  }
  const value = (y) => (y[c.focus] || 0) * 3 + stats.reduce((sum, s) => sum + (y[s] || 0), 0);
  const plots = c.land
    .filter((k) => k !== c.k && climate(w, k) !== 'Mountain')
    .map((k) => ({ k, y: workedTile(w, h, k, modifiers) }))
    .sort(
      (a, b) =>
        Number(c.locks.includes(b.k)) - Number(c.locks.includes(a.k)) ||
        value(b.y) - value(a.y) ||
        a.k - b.k
    )
    .slice(0, workers);
  for (const { y } of plots) add(v, y);
  const item = R.units[c.queue[0]] || R.buildings[c.queue[0]],
    ctx = {
      c,
      h,
      plotRules: w.plotRules,
      capital: isCapital(h, c),
      coastal: neighbours(c.k).some((k) => water(climate(w, k))),
      garrison: assets(w, c.k).some((u) => !citizen(u)),
      wonders: c.buildings.filter((n) => R.buildings[n].isWonder).length,
      specialists: c.pop - workers,
      plots: (w.plotRules ? [{ k: c.k }, ...plots] : plots).map(({ k }) => ({
        k,
        g: climate(w, k),
        n: resourceAt(w, h, k),
        work: w.works[k]?.improvement
      })),
      project: item
        ? {
            name: item.name,
            type: item.unitType,
            era: R.tech[item.requiredTech]?.era,
            military: !!item.strength,
            category: R.units[item.name] ? 'units' : item.isWonder ? 'wonders' : 'buildings'
          }
        : null
    };
  for (const n of [...c.buildings, ...h.policies, h.religion]) {
    const rule = R.buildings[n] || R.policies[n] || R.beliefs[n];
    for (const line of rule?.uniques || []) ruleYields(line, ctx, v, pct);
  }
  for (const [n, k] of Object.entries(w.wonders)) {
    if (k !== c.k && w.cities[k].owner === h.seat) {
      for (const line of R.buildings[n].uniques || [])
        if (line.includes('[in all cities]')) ruleYields(line, ctx, v, pct);
    }
  }
  if (h.policies.includes('Civil Society')) v.food += ctx.specialists;
  if (h.policies.includes('Socialism'))
    v.gold += c.buildings.reduce((g, n) => g + (R.buildings[n].maintenance || 0) * 0.15, 0);
  if (
    h.policies.includes('Freedom') ||
    c.buildings.includes('National Epic') ||
    hasWonder(w, h, 'Leaning Tower of Pisa')
  )
    for (const n of Object.keys(great)) great[n] *= 1.25;
  if (h.religion === 'Sacred Waters' && worldRiver(w, c.k)) v.happiness++;
  if (!w.plotRules && h.religion === 'One with Nature')
    v.faith += ctx.plots.filter((p) => landmark(p.k, w.seed)).length * 4;
  if (h.nation === 'Celts') {
    const trees = neighbours(c.k).filter(
      (k) => climate(w, k) === 'Forest' && !w.works[k]?.improvement
    ).length;
    v.faith += trees >= 3 ? 2 : trees ? 1 : 0;
  }
  const creed = w.houses[(c.faithOf || 0) - 1]?.creed;
  if (creed) {
    for (const line of R.beliefs[creed.follower].uniques || []) ruleYields(line, ctx, v, pct);
    if (creed.follower === 'Swords into Ploughshares' && !h.contactsAtWar?.length) v.food *= 1.15;
    if (creed.follower === 'Religious Community') v.production *= 1 + Math.min(c.pop, 15) / 100;
  }
  if (h.happy < 0) v.food *= 0.75;
  if (h.golden > w.now) {
    v.production *= 1.2;
    v.gold += 2;
  }
  for (const s of stats) v[s] = Math.round(v[s] * (1 + (pct[s] || 0) / 100) * 10) / 10;
  return { yields: v, worked: plots.map((p) => p.k), slots, great };
}
function nextResearch(h) {
  if (!h.researchQueue?.length) return;
  h.researchQueue = h.researchQueue.filter((n) => n === 'Future Tech' || !h.tech.includes(n));
  if (!h.target) h.target = h.researchQueue.shift() || null;
}
function optionsTech(h) {
  return objects(R.tech)
    .filter(
      (t) =>
        (t.name === 'Future Tech' || !h.tech.includes(t.name)) &&
        (t.prerequisites || []).every((n) => h.tech.includes(n))
    )
    .map((t) => t.name);
}
function eraIndex(h) {
  return Math.max(0, ...h.tech.map((n) => Object.keys(R.eras).indexOf(R.tech[n].era)));
}
function optionsPolicy(h) {
  return objects(R.policies)
    .filter(
      (p) =>
        !p.name.endsWith(' Complete') &&
        !h.policies.includes(p.name) &&
        !(p.uniques || []).some((x) => {
          const m = x.match(/before adopting \[([^\]]+)\]/);
          return m && h.policies.includes(m[1]);
        }) &&
        (p.name === p.branch || h.policies.includes(p.branch)) &&
        (p.requires || []).every((n) => h.policies.includes(n)) &&
        Object.keys(R.eras).indexOf(p.era) <= eraIndex(h)
    )
    .map((p) => p.name);
}

// Saved journals can temporarily supply historical rules during replay. New play uses the defaults.
// Empty means buildable, null means absent from this city's production catalogue.
function projectLock(w, h, c, n, stock) {
  const u = entry(R.units, n), b = entry(R.buildings, n), d = b || u;
  if (!d?.cost || (d.uniqueTo && d.uniqueTo !== h.nation) || d.uniques?.includes('Unbuildable') ||
      (!d.uniqueTo && replacements.some(v => v.uniqueTo === h.nation && v.replaces === n)))
    return null;
  if (b && (c.buildings.includes(n) || ['Monastery','Cathedral','Mosque','Pagoda'].includes(n) ||
      (b.isWonder && w.wonders[n] !== undefined) ||
      (b.isNationalWonder && ownCities(w, h).some(other => other.buildings.includes(n))))) return null;
  if (u?.obsoleteTech && h.tech.includes(u.obsoleteTech)) return null;
  if (w.balance?.pausedProjects?.includes(n)) return 'Проект временно приостановлен в этом мире';
  if (!has(h.tech, d.requiredTech)) return 'Исследование «' + R.tech[d.requiredTech].ru + '»';
  if (!has(c.buildings, d.requiredBuilding)) return 'В городе нужно здание «' + R.buildings[d.requiredBuilding].ru + '»';
  if (n === 'Utopia Project' && h.policies.filter(p => p.endsWith(' Complete')).length < 5)
    return 'Завершите пять ветвей институтов';
  if (n.startsWith('SS ') && !ownCities(w, h).some(v => v.buildings.includes('Apollo Program')))
    return 'Завершите программу «Аполлон»';
  if (d.requiredResource && !(stock[d.requiredResource] > 0)) return 'Нужен ресурс «' + R.resources[d.requiredResource].ru + '»';
  if (n === 'Settler' && c.pop < 2) return 'Нужны хотя бы два жителя';
  for (const line of d.uniques || []) {
    const requires = line.match(/^Only available <if \[([^\]]+)\] is constructed>/);
    if (requires && !ownCities(w,h).some(v => v.buildings.includes(requires[1])))
      return 'Державе нужно здание «' + (R.buildings[requires[1]]?.ru || requires[1]) + '»';
    const uses = line.match(/^Consumes \[(\d+)\] \[([^\]]+)\]/);
    if (uses && !(stock[uses[2]] >= Number(uses[1])))
      return 'Нужен ресурс «' + (R.resources[uses[2]]?.ru || uses[2]) + '» × ' + uses[1];
    if (!b) continue;
    const every = line.match(/if \[([^\]]+)\] is constructed in all/);
    if (every && !ownCities(w,h).every(v => v.buildings.includes(every[1])))
      return 'Во всех городах нужно здание «' + (R.buildings[every[1]]?.ru || every[1]) + '»';
    if (line.includes('Must be next to [Desert]') && !around(c.k).some(k => climate(w,k) === 'Desert'))
      return 'Рядом нужна пустыня';
    if (line.includes('Can only be built <in [Holy] cities>') && h.creed?.holy !== c.k)
      return 'Строится в священном городе';
    if (line.includes('{Mountain}] within') && !c.land.some(k => distance(k,c.k) <= 2 && climate(w,k) === 'Mountain'))
      return 'В пределах двух переходов нужна своя гора';
    if (line.includes('Must be next to [Coast]') && !neighbours(c.k).some(k => water(climate(w,k))))
      return 'Нужен прибрежный город';
  }
  if (u && navy(n) && !neighbours(c.k).some(k => water(climate(w,k)))) return 'Нужен прибрежный город';
  return '';
}
function allowed(w, h, c, n, stock = improvedResources(w, h)) {
  return projectLock(w, h, c, n, stock) === '';
}

function withCompletedBuilding(city, name) {
  const b = R.buildings[name];
  if (!b) return city;
  const buildings = new Set([...city.buildings, name]);
  let pop = city.pop;
  for (const effect of b.uniques || []) {
    const free = effect.match(/^Gain a free \[([^\]]+)\] \[in (?:this city|all cities)\]/);
    if (free) buildings.add(free[1]);
    if (effect === '[+1] population [in all cities]') pop++;
  }
  return {...city, buildings:[...buildings], pop};
}
function queueRates(w, h, c, queue, currentIncome, aid = catchupRates(w,h)) {
  let city = c;
  return queue.map((name, i) => {
    const income = i === 0 && currentIncome ? currentIncome : cityHarvest(w,h,{...city,queue:[name]},aid);
    const rate = productionRate({pop:city.pop, yields:income.yields}, name);
    city = withCompletedBuilding(city,name);
    return rate;
  });
}
function cityProduction(w, h, c, aid) {
  const income = cityHarvest(w,h,c,aid);
  const name = c.queue[0];
  const waiting = w.balance?.pausedProjects?.includes(name) ? 'Производство приостановлено' :
    (R.units[name] && c.prod >= R.units[name].cost && deploymentTile(w,h,c,name) === undefined)
      ? 'Отряд готов · освободите место для выхода' : null;
  return {...income, queueRates:queueRates(w,h,c,c.queue,income,aid), productionHold:waiting};
}
export function productionPreview(w, identity, id, name) {
  const h = w.houses[w.members[identity] - 1], c = w.cities[id];
  demand(h && !h.defeated && c?.owner === h.seat, 'Выберите свой город.');
  const stock = improvedResources(w, h);
  if (!name) {
    const later = [];
    for (const d of [...objects(R.buildings), ...objects(R.units)]) {
      const reason = projectLock(w, h, c, d.name, stock);
      if (reason && !c.queue.includes(d.name)) later.push({name:d.name, reason});
    }
    return {later};
  }
  const lock = projectLock(w, h, c, name, stock);
  demand(lock !== null, 'Проект недоступен.');
  if (lock) return {reason:lock};
  const rates = queueRates(w,h,c,[...c.queue,name]);
  if (entry(R.units, name)) return {rates,spawn: deploymentTile(w, h, c, name) ?? null};
  const before = cityHarvest(w, h, c).yields;
  const built = withCompletedBuilding(c,name);
  const after = cityHarvest(w, h, built).yields;
  const changes = stats.filter(key => before[key] !== after[key]).map(key => [key, before[key], after[key]]);
  if (cityDefense(c) !== cityDefense(built)) changes.push(['defense',cityDefense(c),cityDefense(built)]);
  return {changes,rates};
}
function openFor(w, h, type, k) {
  const g = climate(w, k);
  if (g === 'Mountain' && !sky(type)) return false;
  if (
    !sky(type) &&
    navy(type) !== water(g) &&
    !(navy(type) && w.cities[k]?.owner === h.seat) &&
    !(water(g) && !navy(type) && has(h.tech, 'Optics'))
  )
    return false;
  if (
    g === 'Ocean' &&
    R.units[type].uniques?.some(
      (x) =>
        x === 'Cannot enter ocean tiles' ||
        (x.startsWith('Cannot enter ocean tiles <before') && !h.tech.includes('Astronomy'))
    )
  )
    return false;
  if (g === 'Ocean' && !navy(type) && !sky(type) && !h.tech.includes('Astronomy')) return false;
  return true;
}
function freeSlot(w, h, type, k, ignoreId) {
  return (
    openFor(w, h, type, k) &&
    (sky(type)
      ? w.cities[k]?.owner === h.seat &&
        assets(w, k).filter((u) => sky(u.type) && u.id !== ignoreId).length < 6
      : !assets(w, k).some(
          (u) =>
            u.id !== ignoreId &&
            (u.owner !== h.seat ||
              (!sky(u.type) && citizen(u) === R.units[type].unitType.includes('Civilian')))
        ))
  );
}
function deploymentTile(w, h, c, type) {
  return [c.k, ...neighbours(c.k)].find(n => freeSlot(w, h, type, n));
}
function deploy(w, h, c, type) {
  const k = deploymentTile(w, h, c, type);
  if (k === undefined) return false;
  const u = spawn(
    w,
    h,
    type,
    k,
    (c.buildings.includes('Barracks') ? 15 : 0) +
      (c.buildings.includes('Armory') ? 15 : 0) +
      (h.policies.includes('Total War') ? 15 : 0)
  );
  if (c.buildings.includes('Heroic Epic') && !sky(type)) u.promotions.push('Morale');
  return true;
}
function canOutfit(w, h, c) {
  return !h.reserve && !h.relanded && !h.outfit && isCapital(h, c) && !c.siege &&
    w.now < Math.min(h.joined + expeditionWindow, w.end);
}
function pioneerOffer(w, h, c) {
  return !h.relanded && !h.reserve && !h.pioneerId && h.cities.length === 1 && h.home === c.k &&
    isCapital(h, c) && !c.siege && w.now < Math.min(h.joined + expeditionWindow, w.end);
}
function landingSlot(w, h, c, type) {
  return [c.k, ...neighbours(c.k)].find((k) =>
    w.land[k] === c.k && !water(climate(w, k)) && w.barbs[k] === undefined &&
    freeSlot(w, h, type, k));
}

const governorPlans = {
  food: ['Granary', 'Water Mill', 'Aqueduct', 'Hospital', 'Medical Lab', 'Lighthouse', 'Garden',
    'Monument', 'Library', 'University', 'Public School', 'Research Lab'],
  production: ['Workshop', 'Windmill', 'Factory', 'Hydro Plant', 'Solar Plant', 'Water Mill',
    'Forge', 'Seaport', 'Monument', 'Library', 'Granary', 'Market', 'Bank', 'Stock Exchange']
};
function canGarrison(u) {
  return !u.militiaUntil && R.types[R.units[u.type].unitType]?.movementType === 'Land' &&
    R.units[u.type].strength > 0 && !citizen(u) && !u.due && !engaged(u) && !u.trip && !u.escortFor && !u.hold;
}
function standDown(w, h, city) {
  if (h.guard?.city !== city) return;
  const u = w.units[h.guard.unit];
  clearDuty(w, u);
  if (u) u.fort = h.guard.wasFortified;
  if (u?.job === 'shot' && u.aimUnit < 0) stop(u);
  if (u?.battle?.ranged && u.battle.target < 0) cancelAttack(w, u);
  delete h.guard;
}
const fieldOrders = ['observe', 'holdFord', 'fallBack', 'coverSettler'];
function clearDuty(w, u) {
  if (!u?.duty) return;
  const posts = w.lookouts?.[u.duty.k];
  if (posts?.[u.owner] === u.id) {
    delete posts[u.owner];
    if (!Object.keys(posts).length) delete w.lookouts[u.duty.k];
    if (!Object.keys(w.lookouts).length) delete w.lookouts;
  }
  delete u.duty;
}
function borderThreat(w, h, k) {
  return around(k, 2).find(
    (n) =>
      h.seen[n] &&
      (w.barbs[n] !== undefined || assets(w, n).some((v) => atWar(w, h.seat, v.owner) && !citizen(v)))
  );
}
function reportBorder(w, scout) {
  const d = scout?.duty;
  if (d?.kind !== 'observe' || scout.k !== d.k) return;
  const h = w.houses[scout.owner - 1],
    threat = borderThreat(w, h, d.k);
  const contact =
    threat ??
    around(d.k, 2).find((n) => h.seen[n] && assets(w, n).some((v) => v.owner !== h.seat && !citizen(v)));
  const level = contact === undefined ? 0 : threat === undefined ? 1 : 2;
  if (level > (d.alert || 0)) {
    const text =
      (level === 2 ? 'Дозор заметил противника' : 'Дозор заметил войска мирного дома') +
      ' · ' +
      col(contact) +
      ' / ' +
      row(contact);
    if (!h.dispatches?.some((e) => e.at === w.now && e.kind === 'sighting' && e.text === text)) {
      dispatch(w, h, 'sighting', contact, text, scout.id);
      notice(h, text);
    }
  }
  d.alert = level;
}
function notifyLookouts(w, k, previous) {
  if (!w.lookouts) return;
  const posts = new Set(around(k, 2));
  if (valid(previous) && previous !== k) for (const n of around(previous, 2)) posts.add(n);
  for (const n of posts) {
    if (w.lookouts[n]) for (const id of Object.values(w.lookouts[n])) reportBorder(w, w.units[id]);
  }
}
function dutyPassage(w, h, u, k) {
  const owner = ownerAt(w, k);
  return (
    h.seen[k] &&
    !water(climate(w, k)) &&
    freeSlot(w, h, u.type, k, u.id) &&
    !neutral(w, k) &&
    !isCamp(w, k) &&
    w.barbs[k] === undefined &&
    (!w.cities[k] || w.cities[k].owner === h.seat) &&
    (!owner || owner === h.seat || w.relations[keyPair(h.seat, owner)]?.open)
  );
}
// Defensive orders use explored, passable land only and never enter combat to clear a path.
function dutyPath(w, h, u, goal) {
  if (u.k === goal) return [];
  if (distance(u.k, goal) > 18 || !dutyPassage(w, h, u, goal)) return null;
  const parent = new Map([[u.k, -1]]),
    queue = [u.k];
  for (let i = 0; i < queue.length; i++) {
    for (const n of neighbours(queue[i]).sort((a, b) => distance(a, goal) - distance(b, goal))) {
      if (parent.has(n) || distance(u.k, n) > 18 || !dutyPassage(w, h, u, n)) continue;
      parent.set(n, queue[i]);
      if (n === goal) {
        const path = [];
        for (let k = n; k !== u.k; k = parent.get(k)) path.push(k);
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return null;
}
function fieldPlan(w, h, u, kind, k) {
  demand(
    h && !h.defeated && u?.owner === h.seat && valid(k) && h.seen[k],
    'Выберите разведанную землю и свой отряд.'
  );
  demand(
    !u.militiaUntil && !u.autoExplore && !u.due && !engaged(u) && !u.escortFor && !u.trip && !u.hold && !u.agenda?.length,
    'Для этого поручения нужен свободный отряд.'
  );
  if (kind === 'observe') {
    demand(u.type === 'Scout' && h.guard?.unit !== u.id, 'Для дозора нужен свободный разведчик.');
    demand(!w.lookouts?.[k]?.[h.seat] || w.lookouts[k][h.seat] === u.id, 'На этом рубеже уже есть дозор.');
  } else
    demand(h.guard?.unit === u.id && w.cities[h.guard.city]?.governor, 'Назначьте этот отряд наместнику.');
  if (kind === 'holdFord') demand(w.valleys && valleyFord(k), 'Выберите открытую переправу.');
  const ward =
    kind === 'coverSettler' && assets(w, k).find((v) => v.type === 'Settler' && v.owner === h.seat);
  if (kind === 'coverSettler') demand(ward, 'Выберите землю со своим поселенцем.');
  const path = dutyPath(w, h, u, k);
  demand(path, 'Нет свободного пути по разведанной суше в пределах 18 переходов.');
  let at = u.k,
    ms = 0;
  for (const n of path) {
    ms += duration(w, u, n, at);
    at = n;
  }
  const descriptions = {
    observe: 'Дозор сообщит о чужих войсках в двух переходах и предупредит, если они станут враждебными.',
    holdFord: 'Отряд займёт переправу и укрепится.',
    fallBack: 'Отряд встанет на пост. При угрозе в двух переходах он отойдёт в город наместника.',
    coverSettler: 'Отряд будет следовать за этим поселенцем и защищать его на общей земле.'
  };
  return {
    path,
    ms,
    arrival: w.now + ms,
    ward: ward?.id,
    message: descriptions[kind],
    orderLabel: 'Назначить'
  };
}
function scheduleDuty(w, u) {
  const d = u.duty;
  if (d.path.length) u.fort = false;
  const delay = d.path.length ? duration(w, u, d.path[0]) : STEP;
  later(w, w.now + delay, 'fieldDuty', u.id, d.token);
}
function dutyStep(w, u, arriving) {
  const d = u.duty,
    h = w.houses[u.owner - 1];
  if (d.kind !== 'observe' && h.guard?.unit !== u.id) return clearDuty(w, u);
  const ward = w.units[d.ward];
  if (d.kind === 'coverSettler' && (!ward || ward.owner !== h.seat || ward.type !== 'Settler'))
    d.returning = true;
  if (d.kind === 'fallBack' && borderThreat(w, h, u.k) !== undefined) d.returning = true;
  const goal = d.returning ? h.guard.city : d.kind === 'coverSettler' ? ward.k : d.k;
  const changed = goal !== d.goal;
  d.goal = goal;
  if (engaged(u) && d.returning && u.pursuers?.length && u.hp > 1 && u.k !== goal) {
    const exit = neighbours(u.k)
      .filter(
        (k) => canRetreat(w, u, k) && dutyPassage(w, h, u, k) && distance(k, goal) < distance(u.k, goal)
      )
      .sort((a, b) => distance(a, goal) - distance(b, goal))[0];
    if (exit !== undefined) {
      retreat(w, u, exit);
      d.path = [];
      arriving = false;
    }
  }
  if (engaged(u) || u.due || u.trip || u.escortFor) {
    d.path = [];
    return scheduleDuty(w, u);
  }
  if (arriving && !changed && d.path.length && dutyPassage(w, h, u, d.path[0])) {
    u.fort = false;
    occupyHex(w, u, d.path.shift());
  }
  if (u.k === goal) {
    d.path = [];
    d.blocked = false;
    u.fort = true;
    if (d.kind === 'holdFord' && melee(u)) takeFord(w, h, u.k);
    if (d.kind === 'observe') {
      reportBorder(w, u);
      return;
    }
    if (d.kind === 'holdFord' || d.returning) return;
  } else if (changed || !d.path.length || !dutyPassage(w, h, u, d.path[0])) {
    d.path = dutyPath(w, h, u, goal) || [];
    if (!d.path.length && !d.blocked)
      dispatch(w, h, 'blocked', u.k, 'Путь к посту закрыт. Отряд ждёт прохода.', u.id);
    d.blocked = !d.path.length;
  }
  scheduleDuty(w, u);
}
function watchRaid(w, c, band) {
  const h = w.houses[c.owner - 1];
  if (!w.fieldCombat || h.guard?.city !== c.k) return;
  const u = w.units[h.guard.unit];
  if (!u || u.k !== c.k || !canGarrison(u) || u.reloadUntil > w.now) return;
  const weapon = R.units[u.type];
  if (!weapon.rangedStrength || distance(c.k, band.k) > (weapon.range || 2) ||
      aimedUnit(w, h.seat, band.k) !== -band.camp - 1) return;
  u.job = 'shot';
  u.aim = band.k;
  u.aimUnit = -band.camp - 1;
  scheduleUnit(w, u, STEP);
}
function govern(w, h, c, stock) {
  if (!c.queue.length) {
    const project = governorPlans[c.governor].find((n) => !c.skippedProjects?.includes(n) && allowed(w, h, c, n, stock));
    if (project) {
      c.queue.push(project);
      c.governorProject = project;
    }
  }
  if (h.guard?.city === c.k) {
    const u = w.units[h.guard.unit];
    if (u?.duty) return;
    if (!u || u.k !== c.k || u.owner !== h.seat || u.trip || u.escortFor) delete h.guard;
    else if (canGarrison(u)) u.fort = true;
  }
}
export function openLandingReserve(w, h, joined) {
  const day = seasonDayAt(w.start, joined);
  if (day >= 4 && !h.reserve)
    h.reserve = { day, plan: null, charges: day >= 20 ? 3 : day >= 10 ? 2 : 0, projects: [] };
}

function activePeers(w,h) {
  return w.houses.filter(
    (p) => p !== h && !p.defeated && p.cities.length && w.now - (p.lastOrder ?? p.joined) <= 7 * DAY
  );
}
function catchupRates(w, h) {
  if (!h.reserve) return { production: 0, science: 0 };
  const peers = activePeers(w,h);
  const population = (p) => p.cities.reduce((sum, k) => sum + (w.cities[k]?.pop || 0), 0);
  const gap = (value, list) => {
    if (!list.length) return 0;
    list.sort((a, b) => a - b);
    const middle = (list[Math.floor(list.length / 2)] + list[Math.floor((list.length - 1) / 2)]) / 2;
    return Math.min(1, Math.max(0, (middle - value) / Math.max(1, value)));
  };
  return {
    production: gap(population(h), peers.map(population)),
    science:
      h.target && peers.length && peers.filter((p) => p.tech.includes(h.target)).length * 2 >= peers.length
        ? gap(
            h.tech.length,
            peers.map((p) => p.tech.length)
          )
        : 0
  };
}
function reserveWeapons(w, h) {
  const peers = activePeers(w,h);
  const choose = (list) =>
    list.find((type) => {
      const tech = R.units[type].requiredTech;
      return (
        h.tech.includes(tech) ||
        (peers.length && peers.filter((p) => p.tech.includes(tech)).length * 2 >= peers.length)
      );
    }) || list.at(-1);
  return [
    choose([
      'Mechanized Infantry',
      'Infantry',
      'Rifleman',
      'Musketman',
      'Longswordsman',
      'Swordsman',
      'Warrior'
    ]),
    choose(['Machine Gun', 'Gatling Gun', 'Crossbowman', 'Composite Bowman', 'Archer'])
  ];
}
function reserveSpots(w, h, c, types) {
  const used = new Set();
  return types.map((type) => {
    const k = [c.k, ...neighbours(c.k)].find(
      (n) =>
        !used.has(n) &&
        ownerAt(w, n) === h.seat &&
        !water(climate(w, n)) &&
        freeSlot(w, h, type, n) &&
        !raiderAt(w, n)
    );
    used.add(k);
    return k;
  });
}
const reserveIdle = (u) =>
  !u.due &&
  !engaged(u) &&
  !u.trip &&
  !u.duty &&
  !u.assault &&
  !u.autoExplore &&
  !u.escortFor &&
  !u.militiaUntil &&
  !u.hold &&
  !u.agenda?.length;
function reserveThreat(w, h, c) {
  return c.siege || cityThreat(w, h, c, sight(w, h));
}
export function landingChoices(w, h, c) {
  const r = h.reserve;
  if (!r || h.defeated) return null;
  const fighters = h.units
    .map((id) => w.units[id])
    .filter((u) => !citizen(u) && !sky(u.type) && !navy(u.type) && reserveIdle(u));
  const threat = Boolean(reserveThreat(w, h, c));
  const weapons = reserveWeapons(w, h);
  return {
    ...r,
    rates: catchupRates(w, h),
    threat,
    weapons: weapons.map((n) => R.units[n].ru),
    project: c.queue[0] || null,
    heal: fighters
      .filter((u) => u.hp < 100 && distance(c.k, u.k) <= 1)
      .map((u) => ({ id: u.id, name: R.units[u.type].ru, hp: u.hp })),
    reinforce: fighters
      .filter((u) => distance(u.k, c.k) > 0 && distance(u.k, c.k) <= 18)
      .map((u) => ({ id: u.id, name: R.units[u.type].ru }))
  };
}
function activateReserve(w, h, c, order) {
  demand(!h.defeated && c?.owner === h.seat && h.reserve, 'Для этого города резерв недоступен.');
  const r = h.reserve,
    kind = order.kind;
  if (Object.hasOwn(landingPlans, kind)) {
    demand(!r.plan, 'Набор для этой высадки уже выбран.');
    if (kind !== 'masters') {
      const types = kind === 'settlers' ? ['Settler', 'Worker'] : reserveWeapons(w, h);
      const spots = reserveSpots(w, h, c, types);
      demand(spots.every(valid), 'Освободите два подходящих места в городе или на соседней земле.');
      types.forEach((type, i) => spawn(w, h, type, spots[i]));
      if (kind === 'settlers') c.food += 20;
    }
    r.plan = kind;
  } else if (kind === 'project') {
    const name = c.queue[0],
      project = R.units[name] || R.buildings[name];
    demand(
      r.plan === 'masters' &&
        r.projects.length < 2 &&
        project &&
        order.project === name &&
        !r.projects.includes(name) &&
        c.prod < project.cost,
      'Выберите другой незавершённый проект в начале очереди.'
    );
    c.prod = Math.min(project.cost, c.prod + Math.ceil(project.cost / 2));
    r.projects.push(name);
  } else {
    demand(
      r.charges > 0 && reserveThreat(w, h, c),
      'Боевой резерв доступен при угрозе городу и наличии зарядов.'
    );
    if (kind === 'militia') {
      const type = reserveWeapons(w, h)[0],
        [k] = reserveSpots(w, h, c, [type]);
      demand(valid(k), 'Освободите военное место у города.');
      const unit = spawn(w, h, type, k);
      unit.fort = true;
      unit.militiaUntil = w.now + 6 * HOUR;
      later(w, unit.militiaUntil, 'militiaEnd', unit.id);
    } else {
      const u = w.units[order.unit];
      demand(
        u?.owner === h.seat && !citizen(u) && !sky(u.type) && !navy(u.type) && reserveIdle(u),
        'Выберите свободный сухопутный отряд вне боя.'
      );
      if (kind === 'heal') {
        demand(u.hp < 100 && distance(c.k, u.k) <= 1, 'Выберите раненый отряд у города.');
        u.hp = Math.min(100, u.hp + 40);
      } else if (kind === 'reinforce') {
        demand(freeSlot(w, h, u.type, c.k), 'Освободите место в гарнизоне города.');
        const path = route(w, h, u, c.k);
        demand(
          path.every(
            (k) =>
              h.seen[k] &&
              !hostileSite(w, u, k) &&
              !assets(w, k).some((v) => v.owner !== h.seat) &&
              !raiderAt(w, k)
          ),
          'Нужен разведанный безопасный путь в город.'
        );
        u.reinforcing = c.k;
        startMarch(w, u, path);
      } else throw Error('Неизвестное усиление.');
    }
    r.charges--;
  }
  w.revision++;
}
export function supplyRestriction(w, h, c, kind) {
  if (!c || c.owner !== h.seat || h.defeated) return 'Выберите действующий город своего дома.';
  if (c.siege) return 'Во время осады снабжение закрыто.';
  if (kind === 'settler' && c.pop < 3) return 'Поселенцу нужен город с тремя жителями.';
  if (kind === 'settler' && !freeSlot(w, h, 'Settler', c.k)) return 'Освободите гражданское место в городе.';
  if (kind === 'citizens' && c.pop >= 5) return 'Новые семьи принимают города с населением от 1 до 4.';
  if (kind === 'tools') {
    const project = R.units[c.queue[0]] || R.buildings[c.queue[0]];
    if (!project || c.prod >= project.cost) return 'Поставьте незавершённый проект в очередь.';
  }
  return null;
}
export function deliverSupply(w, h, c, kind) {
  const reason = supplyRestriction(w, h, c, kind);
  if (reason) throw Error(reason);
  switch (kind) {
    case 'food': c.food += 8; break;
    case 'tools': {
      const project = R.units[c.queue[0]] || R.buildings[c.queue[0]];
      c.prod = Math.min(project.cost, c.prod + 8);
      break;
    }
    case 'citizens': c.pop++; break;
    case 'settler': spawn(w, h, 'Settler', c.k); break;
    default: throw Error('Неизвестное усиление.');
  }
  w.revision++;
}

export function checkBuildQueue(c, expected) {
  demand(Array.isArray(expected) && expected.length === c.queue.length &&
    expected.every((name, i) => name === c.queue[i]), 'Очередь уже изменилась. Выберите проект снова.');
}
function complete(w, h, c) {
  const n = c.queue[0];
  if (!n) return;
  if (w.balance?.pausedProjects?.includes(n)) return;
  if (!allowed(w, h, c, n)) {
    c.queue.shift();
    delete c.governorProject;
    delete c.formerGovernorProject;
    notice(h, 'Очередь пересмотрена: ' + (R.units[n] || R.buildings[n]).ru);
    return;
  }
  const d = R.units[n] || R.buildings[n];
  if (c.prod < d.cost) return;
  if (R.units[n]) {
    if (!deploy(w, h, c, n)) return;
  } else {
    c.buildings.push(n);
    if (d.isWonder) w.wonders[n] = c.k;
    for (const line of d.uniques || []) {
      const free = line.match(/^Gain a free \[([^\]]+)\] \[in (this city|all cities)\]/);
      if (free) {
        for (const dest of free[2] === 'this city' ? [c] : ownCities(w, h))
          if (!dest.buildings.includes(free[1])) dest.buildings.push(free[1]);
      }
      const unit = line.match(/^(?:\[(\d+)\] free|Free) \[([^\]]+)\] (?:units appear|appears)/);
      if (unit) for (let i = 0; i < Number(unit[1] || 1); i++) deploy(w, h, c, unit[2]);
      if (line === 'Free Technology') h.freeTech = (h.freeTech || 0) + 1;
      if (line === 'Free Social Policy') h.freePolicies = (h.freePolicies || 0) + 1;
      if (line === 'Empire enters golden age') h.golden = w.now + 8 * HOUR;
      if (line === 'Free Great Person') deploy(w, h, c, 'Great Engineer');
      if (line === '[+1] population [in all cities]') ownCities(w, h).forEach((c) => c.pop++);
    }
  }
  c.prod -= d.cost;
  c.queue.shift();
  delete c.governorProject;
  delete c.formerGovernorProject;
  h.finishedProjects = (h.finishedProjects || 0) + 1;
  dispatch(w, h, 'build', c.k, c.name + ' · завершено производство «' + d.ru + '»');
  notice(h, c.name + ' · готово: ' + d.ru);
  w.revision++;
}
function expand(w, c) {
  const places = new Set(
    c.land
      .flatMap(neighbours)
      .filter(
        (k) =>
          !mineVillage(w, k) &&
          !neutral(w, k) &&
          !isCamp(w, k) &&
          w.land[k] === undefined && (!w.fords?.[k] || w.fords[k] === c.owner) &&
          distance(c.k, k) <= 3
      )
  );
  return [...places].sort(
    (a, b) =>
      distance(c.k, a) - distance(c.k, b) ||
      Number(water(climate(w, a))) - Number(water(climate(w, b))) ||
      a - b
  );
}
function connected(w, h, c) {
  if (c.k === h.cities[0]) return false;
  const capital = h.cities[0],
    visited = new Set([c.k]),
    queue = [c.k];
  for (let i = 0; i < queue.length; i++)
    for (const n of neighbours(queue[i])) {
      if (n === capital) return true;
      if (!visited.has(n) && ownerAt(w, n) === h.seat && w.works[n]?.road) {
        visited.add(n);
        queue.push(n);
      }
    }
  return false;
}
function faithShop(w, h, c) {
  const creed = w.houses[(c.faithOf || 0) - 1]?.creed;
  if (!creed) return {};
  const discount = h.policies.includes('Piety Complete') ? 0.8 : 1,
    missionCost = Math.ceil(100 * discount * (creed.enhancer === 'Holy Order' ? 0.7 : 1));
  const items = {
    Missionary: missionCost,
    Inquisitor: missionCost,
    'Great Prophet': Math.ceil(200 * discount * (creed.enhancer === 'Messiah' ? 0.75 : 1))
  };
  const b = { Pagodas: 'Pagoda', Cathedrals: 'Cathedral', Mosques: 'Mosque', Monasteries: 'Monastery' }[
    creed.follower
  ];
  if (b && !c.buildings.includes(b)) items[b] = Math.ceil(150 * discount);
  if (creed.follower === 'Holy Warriors')
    for (const u of objects(R.units))
      if (
        u.strength &&
        !navy(u.name) &&
        !sky(u.name) &&
        u.cost &&
        eraIndex({ tech: [u.requiredTech || 'Agriculture'] }) <
          Object.keys(R.eras).indexOf('Industrial era') &&
        allowed(w, h, c, u.name)
      )
        items[u.name] = u.cost * 2;
  return items;
}
function cityHarvest(w, h, c, rates = catchupRates(w,h)) {
  const income = cityIncome(w, h, c);
  if (connected(w, h, c)) {
    income.yields.gold += Math.max(1, c.pop);
    if (h.policies.includes('Meritocracy')) income.yields.happiness++;
    if (h.religion === 'Messenger of the Gods') income.yields.science += 2;
  }
  if (w.crmRules) {
    for (const stat of ['food', 'production', 'science']) {
      if (w.crmRules[stat] != null)
        income.yields[stat] = Math.round(income.yields[stat] * w.crmRules[stat] / 10) / 10;
    }
  }
  income.yields.production*=1+rates.production;
  if (rates.science) income.yields.science+=Math.min(income.yields.science*rates.science,
    Math.max(0,R.tech[h.target].cost-h.science-income.yields.science));
  return income;
}
const alliedScience = (h, influence) => influence >= 60 && h.policies.includes('Scholasticism') ? 2 : 0;

function foundCreed(h, c, plan) {
  h.faith -= 100;
  h.creed = {...plan, cities:[c.k]};
  c.faithOf = h.seat;
  delete h.plannedReligion;
}
function adoptPolicy(w, h, name) {
  const price = policyPrice(h);
  h.culture -= price;
  if (h.freePolicies) h.freePolicies--;
  h.policies.push(name);
  policyGift(w, h, name);
  const branch = R.policies[name].branch,
    full = branch + ' Complete';
  if (
    objects(R.policies)
      .filter((p) => p.branch === branch && p.name !== full)
      .every((p) => h.policies.includes(p.name))
  ) {
    h.policies.push(full);
    policyGift(w, h, full);
  }
}
function advancePolicies(w, h) {
  while (h.policyQueue?.length) {
    const name = h.policyQueue[0];
    if (h.policies.includes(name)) { h.policyQueue.shift(); continue; }
    if (!optionsPolicy(h).includes(name)) {
      h.policyQueue = [];
      notice(h, 'План институтов остановлен · условия изменились');
      return;
    }
    if (h.culture < policyPrice(h)) return;
    h.policyQueue.shift();
    adoptPolicy(w, h, name);
    notice(h, 'Принят институт · ' + R.policies[name].ru);
  }
}
function adoptPantheon(w, h, name) {
  h.faith -= 10;
  h.religion = name;
  w.beliefs[name] = h.seat;
  delete h.plannedPantheon;
}
function economy(w, h) {
  const balances = {gold:h.gold, culture:h.culture, faith:h.faith, science:h.science};
  const cityIncome = {gold:0, culture:0, faith:0, science:0};
  const rates = catchupRates(w,h);
  const cityRates = {production:rates.production,science:0};
  let researchAid = 0;
  const stock = improvedResources(w, h);
  let happy =
    9 +
    Object.keys(stock).filter((n) => stock[n] > 0 && R.resources[n].resourceType === 'Luxury').length *
      4;
  const welfare = {base:9, luxuries:happy-9, cities:0, residents:0, buildings:0, beliefs:0};
  for (const c of ownCities(w, h)) {
    if (c.governor) govern(w, h, c, stock);
    const { yields: v, great } = cityHarvest(w, h, c, cityRates);
    if (!c.faithOf) {
      const neighbour = around(c.k, 8)
        .map((k) => w.cities[k])
        .find(
          (other) =>
            other?.faithOf &&
            distance(c.k, other.k) <=
              (w.houses[other.faithOf - 1].creed?.enhancer === 'Itinerant Preachers' ? 8 : 5)
        );
      if (neighbour) {
        const enhancer = w.houses[neighbour.faithOf - 1].creed?.enhancer;
        c.pressure = (c.pressure || 0) + (enhancer === 'Religious Texts' ? 1.34 : 1);
        if (c.pressure >= 12) {
          c.faithOf = neighbour.faithOf;
          w.houses[c.faithOf - 1].creed.cities.push(c.k);
        }
      }
    }
    const net = v.food - 2 * c.pop;
    welfare.buildings += v.happiness;
    welfare.cities -= 2;
    welfare.residents -= c.pop;
    for (const key of Object.keys(cityIncome)) cityIncome[key] += v[key] || 0;
    happy += v.happiness - 2 - c.pop;
    h.gold += v.gold;
    h.faith += v.faith;
    h.culture += v.culture;
    h.science += v.science;
    researchAid += v.science * rates.science;
    if (c.queue[0] !== 'Settler')
      c.food +=
        net > 0
          ? net *
            (1 +
              (h.policies.includes('Tradition Complete') ? 0.15 : 0) +
              (isCapital(h, c) && h.policies.includes('Landed Elite') ? 0.1 : 0) +
              (h.religion === 'Fertility Rites' ? 0.1 : 0))
          : net;
    const threshold = 12 + 8 * c.pop;
    if (c.food >= threshold) {
      c.food -= threshold;
      c.pop++;
      w.revision++;
    }
    while (c.locks.length > c.pop) c.locks.pop();
    if (c.food < 0) {
      if (c.pop > 1) {
        c.pop--;
        if (c.locks.length > c.pop) c.locks.pop();
        w.revision++;
      }
      c.food = 0;
    }
    if (c.queue.length) {
      c.prod += v.production + (c.queue[0] === 'Settler' ? Math.max(0, net) : 0);
      complete(w, h, c);
    }
    if (!c.siege) c.hp = Math.min(180, c.hp + 12);
    c.border +=
      v.culture /
      (1 -
        (h.policies.includes('Tradition') ? 0.25 : 0) -
        (h.religion === 'Religious Settlements' ? 0.15 : 0));
    if (c.border >= 12 + c.land.length * 3) {
      const k = expand(w, c)[0];
      if (k !== undefined) {
        c.border -= 12 + c.land.length * 3;
        claim(w, c, k);
        w.revision++;
      }
    }
    for (const [n, points] of Object.entries(great)) {
      c.great[n] = (c.great[n] || 0) + points;
      if (c.great[n] >= 100 && deploy(w, h, c, n)) {
        c.great[n] -= 100;
        notice(h, 'В городе появился ' + R.units[n].ru);
      }
    }
  }
  for (const k of Object.keys(h.minor || {})) {
    if (!neutral(w, Number(k))) continue;
    const influence = h.minor[k];
    if (influence >= 30) {
      h.culture += influence >= 60 ? 4 : 2;
      if (influence >= 60) h.gold += 3;
    }
    if (influence > (h.policies.includes('Aesthetics') ? 20 : 0))
      h.minor[k] -= h.policies.includes('Patronage') ? 0.75 : 1;
    if (w.councils?.[k]?.claim?.seat === h.seat && h.minor[k] < 60) checkCouncil(w, k);
    h.science += alliedScience(h, influence);
  }
  const creed = h.creed;
  if (creed) {
    const cities = [...new Set(creed.cities)]
      .map((k) => w.cities[k])
      .filter((c) => c?.faithOf === h.seat);
    if (creed.founder === 'Ceremonial Burial') happy += cities.length;
    if (creed.founder === 'Peace Loving')
      happy += Math.floor(
        cities
          .filter((c) => c.owner !== h.seat && !atWar(w, h.seat, c.owner))
          .reduce((s, c) => s + c.pop, 0) / 5
      );
    if (creed.founder === 'Church Property') h.gold += cities.length * 2;
    if (creed.founder === 'Pilgrimage') h.faith += cities.length * 2;
    if (creed.founder === 'Tithe') h.gold += Math.floor(cities.reduce((sum, c) => sum + c.pop, 0) / 4);
    if (creed.founder === 'World Church')
      h.culture += Math.floor(cities.reduce((sum, c) => sum + (c.owner !== h.seat ? c.pop : 0), 0) / 5);
  }
  if (h.spy && h.spy.due <= w.now) {
    const dest = w.cities[h.spy.k],
      other = w.houses[(dest?.owner || 0) - 1];
    if (other && other !== h) {
      const n = optionsTech(h).find((n) => other.tech.includes(n));
      if (n && other.spy?.k !== dest.k) {
        h.tech.push(n);
        if (h.target === n) h.target = null;
        w.revision++;
        notice(h, 'Разведка добыла знание: ' + R.tech[n].ru);
      } else notice(h, 'Разведка вернулась без открытия');
    }
    h.spy = null;
  }
  if (h.deals.length) h.deals = h.deals.filter((d) => d.until > w.now);
  const freeUnits =
    3 +
    (h.policies.includes('Free Speech') ? 8 : 0) +
    (h.policies.includes('Oligarchy')
      ? h.units.filter((id) => w.cities[w.units[id].k]?.owner === h.seat).length
      : 0);
  h.gold = Math.max(
    0,
    h.gold - Math.max(0, h.units.length - freeUnits) * (h.policies.includes('Autocracy') ? 0.67 : 1)
  );
  welfare.beliefs = happy - (welfare.base + welfare.luxuries + welfare.cities + welfare.residents + welfare.buildings);
  h.happinessSources = welfare;
  h.happy = happy;
  if (h.policies.includes('Mandate Of Heaven')) h.culture += Math.max(0, happy) * 0.5;
  if (w.now >= h.golden) {
    h.prosperity = Math.max(0, h.prosperity + happy);
    if (h.prosperity >= 100) {
      h.golden = w.now + 8 * HOUR;
      h.prosperity = 0;
      notice(h, 'Начался золотой век');
    }
  }
  if (h.target && researchAid>0 && !h.freeTech)
    h.science += Math.min(researchAid,Math.max(0,R.tech[h.target].cost-h.science));
  h.hourlyIncome = Object.fromEntries(Object.keys(balances).map(key =>
    [key, {cities:cityIncome[key], net:h[key] - balances[key]}]));
  advancePolicies(w, h);
  if (h.plannedPantheon && !h.religion && h.faith >= 10)
    adoptPantheon(w, h, h.plannedPantheon);
  if (h.plannedReligion) {
    const holy = w.cities[h.plannedReligion.holy];
    if (holy?.owner !== h.seat || (!h.religion && !h.plannedPantheon) || h.creed) {
      delete h.plannedReligion;
      delete h.plannedEnhancer;
      notice(h, 'План основания религии отменён: условия изменились.');
    } else if (h.religion && h.faith >= 100) {
      foundCreed(h, holy, h.plannedReligion);
      notice(h, 'Основана религия · ' + h.creed.name);
      w.revision++;
    }
  }
  if (h.plannedEnhancer && h.creed && !h.creed.enhancer && h.faith >= 150) {
    h.faith -= 150;
    h.creed.enhancer = h.plannedEnhancer;
    delete h.plannedEnhancer;
    notice(h, 'Усилена религия · ' + h.creed.name);
  }
  nextResearch(h);
  if (h.target && (h.freeTech || h.science >= R.tech[h.target].cost)) {
    if (h.freeTech) h.freeTech--;
    else h.science -= R.tech[h.target].cost;
    if (h.target === 'Future Tech') h.future++;
    if (!h.tech.includes(h.target)) h.tech.push(h.target);
    h.finishedStudies = (h.finishedStudies || 0) + 1;
    dispatch(w, h, 'research', h.home, 'Изучено · ' + R.tech[h.target].ru);
    notice(h, 'Открыта технология: ' + R.tech[h.target].ru);
    h.target = null;
    nextResearch(h);
    w.revision++;
  }
  for (const id of h.units) {
    const u = w.units[id];
    if ((!u.due || u.job === 'recover') && !engaged(u) && u.hp < 100)
      u.hp = Math.min(100,u.hp + healRate(w,h,u,u.k,u.fort));
  }
}
function healRate(w, h, u, k, fort) {
  const medic = neighbours(k).some((n) =>
    assets(w, n).some((a) => a.owner === u.owner && a.promotions.includes('Medic'))
  );
  const faith = h.religion === 'Faith Healers' && around(k).some((n) => w.cities[n]?.owner === u.owner);
  return (fort ? 20 : 10) + (medic ? 5 : 0) + (faith ? 30 : 0);
}
const atWar = (w, a, b) => w.relations[keyPair(a, b)]?.war === true;
function stop(u, preservePlan = false) {
  delete u.autoExplore;
  delete u.surveyGap;
  delete u.surveyPatrol;
  delete u.surveyTrail;
  if (!preservePlan) delete u.agenda;
  delete u.runningTask;
  delete u.hold;
  delete u.orderIssue;
  delete u.plannedMarch;
  delete u.reinforcing;
  delete u.chase;
  if (u.trip) u.trip.paused = true;
  u.path = [];
  delete u.marches;
  delete u.stepStarted;
  u.job = null;
  u.due = 0;
  delete u.aimUnit;
  delete u.aimSite;
  delete u.assault;
}
function neutral(w, k) {
  return freeTown(k) && !w.settled[k] && !w.cities[k];
}
const townName = (k) =>
  ['Хольм', 'Бирка', 'Хедебю', 'Рибе', 'Сигтуна', 'Каупанг'][
    (Math.floor(col(k) / 32) + Math.floor(row(k) / 32) * 3) % 6
  ];
function damage(w, a, b) {
  return Math.max(8, Math.min(80, Math.round(30 * ((w.crmRules?.damage ?? w.balance?.damage ?? 100) / 100) * (Math.max(1, a) / Math.max(1, b)) ** 0.8)));
}
function power(w, u, attack, target) {
  const h = w.houses[u.owner - 1];
  let base =
    attack && R.units[u.type].rangedStrength
      ? R.units[u.type].rangedStrength * (0.6 + 0.004 * u.hp)
      : strength(u);
  const rough = ['Forest', 'Hill'].includes(climate(w, target));
  let bonus = !attack ? (rough ? 0.25 : 0) + (u.fort ? 0.25 : 0) : 0;
  for (const p of u.promotions) {
    if (
      (/^(Drill|Barrage)/.test(p) && rough) ||
      (/^(Shock|Accuracy)/.test(p) && !rough) ||
      p === 'Morale' ||
      (p.startsWith('Boarding Party') && water(climate(w, target)))
    )
      bonus += 0.15;
  }
  if (
    u.promotions.includes('Charge') &&
    assets(w, target).some((enemy) => enemy.owner !== u.owner && enemy.hp < 100)
  )
    bonus += 0.33;
  if (u.promotions.includes('Besiege') && (w.cities[target] || neutral(w, target))) bonus += 0.5;
  if (!attack && u.promotions.includes('Survivalism I')) bonus += 0.25;
  if (h.policies.includes('Honor') && isCamp(w, target)) bonus += 0.33;
  if (h.creed?.enhancer === 'Just War' && ownerAt(w, target) && ownerAt(w, target) !== h.seat)
    bonus += 0.2;
  if (h.creed?.enhancer === 'Defender of the Faith' && ownerAt(w, target) === h.seat) bonus += 0.2;
  if (h.policies.includes('Populism') && u.hp < 100) bonus += 0.25;
  if (h.policies.includes('Nationalism') && ownerAt(w, target) === h.seat) bonus += 0.15;
  if (
    h.policies.includes('Discipline') &&
    neighbours(u.k).some((k) =>
      assets(w, k).some((a) => a.id !== u.id && a.owner === u.owner && !citizen(a))
    )
  )
    bonus += 0.15;
  if (
    around(u.k, 2).some((k) =>
      assets(w, k).some((a) => a.owner === h.seat && a.type === 'Great General')
    )
  )
    bonus += 0.15;
  if (attack && R.units[u.type].unitType === 'Siege' && (w.cities[target] || neutral(w, target)))
    bonus += 2;
  return base * (1 + bonus);
}
const melee = (u) => !citizen(u) && !R.units[u.type].rangedStrength;
const reloadTime = (w, u) => Math.round((R.units[u.type].unitType === 'Siege' ? 3 * STEP : STEP) * (w.crmRules?.reload ?? w.balance?.reload ?? 100) / 100);
const cityDefense = (c) =>
  8 +
  (c?.pop || 2) +
  (c?.buildings.reduce((sum, n) => sum + (R.buildings[n].cityStrength || 0), 0) || 0);
function checkSiege(w, c) {
  const siege = c?.siege;
  if (!siege) return;
  if (
    atWar(w, siege.attacker, c.owner) &&
    neighbours(c.k).some((k) => assets(w, k).some((u) => u.owner === siege.attacker && melee(u)))
  )
    return;
  delete c.siege;
  notice(w.houses[c.owner - 1], 'Осада снята · ' + c.name);
  notice(w.houses[siege.attacker - 1], 'Осада прервана · ' + c.name);
}
function checkSiegesNear(w, k) {
  for (const n of neighbours(k)) if (w.cities[n]?.siege) checkSiege(w, w.cities[n]);
}
function beginSiege(w, u, c) {
  if (c.siege) return;
  const defender = w.houses[c.owner - 1];
  c.siege = { attacker: u.owner, start: w.now, ready: w.now + (isCapital(defender, c) ? 8 : 2) * HOUR };
  dispatch(w, defender, 'siege', c.k, 'Началась осада · ' + c.name);
  notice(defender, w.houses[u.owner - 1].name + ' осаждает ' + c.name);
  notice(w.houses[u.owner - 1], 'Началась осада · ' + c.name);
}
function seize(w, h, c) {
  const old = w.houses[c.owner - 1];
  if (w.combatRules) old.scoreFloor = score(w, old);
  delete c.siege;
  delete c.governor;
  delete c.governorProject;
  delete c.skippedProjects;
  standDown(w, old, c.k);
  remove(old.cities, c.k);
  remove(c.buildings, 'Palace');
  c.owner = h.seat;
  c.pop = Math.max(1, c.pop - 1);
  c.hp = 90;
  c.prod = 0;
  c.queue = [];
  delete c.formerGovernorProject;
  h.cities.push(c.k);
  if (h.cities.length === 1) {
    c.buildings.push('Palace');
    if (w.combatRules) h.home = c.k;
  }
  if (w.combatRules && old.cities.length) old.home = old.cities[0];
  if (old.cities.length && !old.cities.some((k) => w.cities[k].buildings.includes('Palace')))
    w.cities[old.cities[0]].buildings.push('Palace');
  c.land.forEach((k) => watch(w, h, k, 1));
  watch(w, h, c.k, 3);
  dispatch(w, old, 'loss', c.k, 'Утрачен город ' + c.name);
  notice(old, 'Утрачен город ' + c.name);
  notice(h, 'Взят город ' + c.name);
  if (w.combatRules) checkDefeat(w, old);
  w.revision++;
}
function bombardTarget(w, h, k) {
  if (!w.fieldCombat) return assets(w, k).find((v) => atWar(w, h.seat, v.owner));
  const enemy = defendingUnit(w, h.seat, k);
  return enemy && atWar(w, h.seat, enemy.owner) ? enemy : null;
}
function defendingUnit(w, attacker, k) {
  const enemies = assets(w, k).filter((v) => v.owner !== attacker);
  const guard = enemies.find((v) => !citizen(v));
  if (guard) return guard;
  if (w.fieldCombat && w.cities[k] && w.cities[k].owner !== attacker)
    return enemies.find((v) => !prisoner(v));
  return enemies[0];
}
function raiderAt(w, k) {
  return w.raiders[w.barbs[k]];
}
function aimedUnit(w, owner, k) {
  const guard = defendingUnit(w, owner, k);
  if (guard) return guard.id;
  const band = raiderAt(w, k);
  return band && -band.camp - 1;
}
function combatant(w, id) {
  return id < 0 ? w.raiders[-id - 1] : w.units[id];
}
function identifyRaider(band) {
  // Negative ids refer to a camp and never collide with a house unit's serial.
  band.id = -band.camp - 1;
  band.owner = 0;
  band.type = 'Warrior';
  return band;
}
const prisoner = (u) => ['Settler', 'Worker', 'Caravan'].includes(u.type);
function canTakePrisoner(w, u, v) {
  return (
    w.fieldCombat &&
    v &&
    prisoner(v) &&
    !citizen(u) &&
    !sky(u.type) &&
    atWar(w, u.owner, v.owner) &&
    (!w.cities[v.k] || w.cities[v.k].owner === u.owner) &&
    !neutral(w, v.k) &&
    !isCamp(w, v.k) &&
    w.barbs[v.k] === undefined
  );
}
const engaged = (u) => !!(u.battle || u.pursuers?.length);
const retreatLoss = (u) => Math.ceil(u.hp * 0.2);
function cancelAttack(w, u) {
  if (!u.battle) return;
  const defender = combatant(w, u.battle.target);
  if (defender?.pursuers) {
    remove(defender.pursuers, u.id);
    if (!defender.pursuers.length) delete defender.pursuers;
  }
  delete u.battle;
}
function disengage(w, u) {
  cancelAttack(w, u);
  for (const id of [...(u.pursuers || [])]) {
    const attacker = combatant(w, id),
      order = attacker.battle.site;
    cancelAttack(w, attacker);
    if (order && !engaged(attacker)) queueSiteRound(w, attacker, order);
  }
}
function takePrisoner(w, h, v) {
  const former = w.houses[v.owner - 1];
  commerce.interrupt(w, v);
  disengage(w, v);
  stop(v);
  delete v.impact;
  delete v.aim;
  v.fort = false;
  remove(former.units, v.id);
  v.owner = h.seat;
  h.units.push(v.id);
  watch(w, h, v.k, sightRange(v));
  notice(h, 'Захват · ' + R.units[v.type].ru);
  notice(former, R.units[v.type].ru + ' попал в плен');
  if (v.type === 'Settler') checkDefeat(w, former);
  w.revision++;
}
function recordImpact(w, source, target, from, to, ranged, hit, loss) {
  const impact = { seq: ++w.sequence, at: w.now, from, to, ranged, hit, loss };
  source.impact = impact;
  if (target) target.impact = impact;
}
function fieldRound(w, u) {
  const b = u.battle,
    v = combatant(w, b.target),
    h = w.houses[u.owner - 1];
  if (
    !v ||
    (u.owner && v.owner && !atWar(w, u.owner, v.owner)) ||
    v.k !== b.k ||
    (prisoner(v) && defendingUnit(w, u.owner, v.k)?.id !== v.id) ||
    (b.ranged && !sight(w, h).has(v.k))
  ) {
    cancelAttack(w, u);
    return;
  }
  const attack = u.owner ? power(w, u, true, v.k) : 7,
    defense = v.owner ? power(w, v, false, v.k) : 7;
  const hit = Math.min(v.hp, damage(w, attack, defense));
  v.hp -= hit;
  const loss =
    b.ranged || !v.hp || citizen(v) ? 0 : Math.min(u.hp, Math.floor(damage(w, defense, attack) * 0.65));
  u.hp -= loss;
  if (v.owner) v.xp += 2;
  if (h) u.xp += h.policies.includes('Military Tradition') ? 6 : 4;
  if (b.ranged) {
    u.reloadStart = w.now;
    u.reloadUntil = w.now + reloadTime(w, u);
  }
  recordImpact(w, u, v, u.k, v.k, b.ranged, hit, loss);
  b.round++;
  if (b.site) {
    b.site.round++;
    b.site.last = w.now;
  }
  if (!v.hp) {
    removeFallen(w, v, u);
    if (h && !b.ranged && !engaged(u)) occupyHex(w, u, b.k);
  } else if (!u.hp) {
    removeFallen(w, u, v);
  } else {
    b.last = w.now;
    b.next = (b.ranged ? u.reloadUntil : w.now) + STEP;
    later(w, b.next, 'fieldRound', u.id, b.token);
  }
}
function removeFallen(w, fallen, winner) {
  if (fallen.owner) {
    notice(w.houses[fallen.owner - 1], 'Потерян отряд · ' + R.units[fallen.type].ru);
    if (winner.owner) notice(w.houses[winner.owner - 1], 'Победа в поле · ' + R.units[fallen.type].ru);
    kill(w, fallen);
  } else {
    disperse(w, fallen);
    w.houses[winner.owner - 1].gold += 10;
    notice(w.houses[winner.owner - 1], 'Налёт отражён');
  }
}
function startBattle(w, u, v, ranged) {
  stop(u);
  // A unit under attack defends its hex. Other attackers may join the same fight.
  if (v.autoExplore && w.persistentScouting) waitForSurvey(w, v);
  else stop(v);
  u.battle = { target: v.id, k: v.k, ranged, token: ++w.sequence, round: 0 };
  (v.pursuers ??= []).push(u.id);
  if (v.owner) dispatch(w, w.houses[v.owner - 1], 'combat', v.k, R.units[v.type].ru + ' под атакой', v.id);
  if (v.owner) notice(w.houses[v.owner - 1], R.units[v.type].ru + ' под атакой');
  fieldRound(w, u);
}
function canRetreat(w, u, k) {
  if (
    !valid(k) ||
    distance(u.k, k) !== 1 ||
    !freeSlot(w, w.houses[u.owner - 1], u.type, k) ||
    neutral(w, k) ||
    isCamp(w, k) ||
    w.barbs[k] !== undefined ||
    (w.cities[k] && w.cities[k].owner !== u.owner)
  )
    return false;
  const owner = ownerAt(w, k);
  return (
    !owner || owner === u.owner || atWar(w, u.owner, owner) || w.relations[keyPair(u.owner, owner)]?.open
  );
}
function retreat(w, u, k) {
  demand(
    u.pursuers?.length && u.hp > 1 && canRetreat(w, u, k),
    'Выберите доступную соседнюю землю для отхода.'
  );
  const origin = u.k,
    attackers = [...u.pursuers].map((id) => combatant(w, id)).filter((a) => a.owner && !a.battle.ranged);
  const loss = retreatLoss(u);
  disengage(w, u);
  commerce.interrupt(w, u);
  if (u.autoExplore && w.persistentScouting) waitForSurvey(w, u);
  else stop(u);
  u.fort = false;
  u.hp -= loss;
  leave(w, u);
  place(w, u, k);
  checkSiegesNear(w, origin);
  for (const a of attackers) if (!engaged(a)) occupyHex(w, a, origin);
  notice(w.houses[u.owner - 1], 'Отход · −' + loss + ' ОЗ');
}
function fight(w, u, k, ranged) {
  const h = w.houses[u.owner - 1],
    enemy = defendingUnit(w, u.owner, k),
    c = w.cities[k];
  const camp = isCamp(w, k),
    band = w.raiders[w.barbs[k]];
  const opponent = enemy?.owner || (c?.owner !== u.owner ? c?.owner : 0);
  if (
    citizen(u) ||
    (!enemy && !neutral(w, k) && !camp && !band && !opponent) ||
    (opponent && !atWar(w, u.owner, opponent))
  )
    return false;
  if (w.combatRules && !ranged) {
    if (canTakePrisoner(w, u, enemy)) return true;
    if (!melee(u)) {
      notice(h, 'Для дальнего боя выберите обстрел');
      return false;
    }
    if (c && c.owner !== u.owner && atWar(w, u.owner, c.owner)) {
      beginSiege(w, u, c);
      if (!enemy && (c.siege.attacker !== u.owner || w.now < c.siege.ready)) return true;
    }
  }
  if (w.fieldCombat && band && !enemy) {
    startBattle(w, u, identifyRaider(band), ranged);
    return true;
  }
  if (w.fieldCombat && enemy && (!citizen(enemy) || prisoner(enemy))) {
    startBattle(w, u, enemy, ranged);
    return true;
  }
  const atk = power(w, u, true, k),
    def = enemy ? power(w, enemy, false, k) : cityDefense(c);
  u.xp += h.policies.includes('Military Tradition') ? 6 : 4;
  const hit = damage(w, atk, def);
  if (w.fieldCombat)
    recordImpact(
      w,
      u,
      enemy || c,
      u.k,
      k,
      ranged,
      Math.max(0, Math.min(hit, enemy?.hp ?? band?.hp ?? (c?.hp ?? w.raids[k] ?? (camp ? 55 : 85)) - 1)),
      ranged ? 0 : Math.min(u.hp, Math.floor(damage(w, def, atk) * 0.65))
    );
  if (!ranged && (!enemy || !citizen(enemy))) u.hp -= Math.floor(damage(w, def, atk) * 0.65);
  if (enemy) {
    if (w.combatRules) {
      const lost = Math.min(enemy.hp, citizen(enemy) ? 100 : hit);
      notice(w.houses[enemy.owner - 1], R.units[enemy.type].ru + ' под атакой · −' + lost + ' ОЗ');
      notice(h, R.units[u.type].ru + ' атакует · урон ' + lost + ' ОЗ');
    }
    enemy.hp -= citizen(enemy) ? 100 : hit;
    enemy.xp += 2;
    if (enemy.hp <= 0) {
      const captured =
        !ranged && citizen(enemy) && !R.units[enemy.type].uniques?.includes('Uncapturable');
      kill(w, enemy);
      if (captured && u.hp > 0 && freeSlot(w, h, 'Worker', k)) spawn(w, h, 'Worker', k);
      notice(h, captured ? 'Захвачен рабочий' : 'Победа в поле');
    }
  } else if (band) {
    band.hp -= hit;
    if (band.hp <= 0) {
      disperse(w, band);
      h.gold += 10;
      notice(h, 'Налёт отражён');
    }
  } else if (c) {
    const prior = c.hp;
    c.hp = Math.max(1, c.hp - hit);
    if (w.combatRules && c.hp < prior) {
      const report = c.name + ' · стены ' + c.hp + '/180 (−' + (prior - c.hp) + ')';
      notice(h, report);
      notice(w.houses[c.owner - 1], report);
    }
    if (c.hp === 1 && !ranged && u.hp > 0 && atWar(w, u.owner, c.owner)) seize(w, h, c);
  } else if (camp) {
    w.raids[k] = Math.max(1, (w.raids[k] ?? 55) - hit);
    if (w.raids[k] === 1 && !ranged && u.hp > 0) {
      w.settled[k] = 1;
      h.gold += 40;
      u.xp += 8;
      notice(h, 'Лагерь варваров рассеян · 40 золота');
      const town = tile((col(k) >> 5) * 32 + 23, (row(k) >> 5) * 32 + 18);
      if (neutral(w, town)) {
        h.minor[town] = (h.minor[town] || 0) + 50;
        checkCouncil(w, town);
        if (w.councils?.[town]) delete w.councils[town].defenseDue;
        notice(h, 'Поручение вольного города выполнено · 50 влияния');
      }
    }
  } else {
    const hp = Math.max(1, (w.raids[k] ?? 85) - hit);
    w.raids[k] = hp;
    if (hp === 1 && !ranged && u.hp > 0) {
      w.settled[k] = 1;
      found(w, h, k, townName(k), true);
      notice(h, 'Присоединён вольный город ' + townName(k));
    }
  }
  if (u.hp <= 0) {
    notice(h, 'Потерян отряд: ' + R.units[u.type].ru);
    kill(w, u);
  }
  return true;
}
// A site order stays tied to the original camp, town, or enemy owner. A new
// occupant must never inherit an attack intended for a conquered site.
function hostileSite(w, u, k) {
  if (isCamp(w, k)) return 'camp';
  if (neutral(w, k)) return 'town';
  const owner = w.cities[k]?.owner;
  return owner && atWar(w, u.owner, owner) ? owner : null;
}
function queueSiteRound(w, u, order, at = Math.max(w.now + STEP, (u.reloadUntil || 0) + STEP)) {
  if (hostileSite(w, u, order.k) !== order.site) return;
  u.assault = order;
  u.job = 'assault';
  u.due = at;
  order.token = ++w.sequence;
  later(w, at, 'siteRound', u.id, order.token);
}
function strikeSite(w, u, order) {
  const { k, ranged, site } = order,
    city = w.cities[k],
    h = w.houses[u.owner - 1];
  stop(u);
  if (hostileSite(w, u, k) !== site || engaged(u) || (ranged && !sight(w, h).has(k))) return;
  const reach = ranged
    ? (R.units[u.type].range || 2) + Number(u.promotions.includes('Extended Range'))
    : 1;
  if (distance(u.k, k) > reach) return;
  const guard = defendingUnit(w, u.owner, k) || raiderAt(w, k);
  if (city && !ranged) {
    beginSiege(w, u, city);
    if (city.siege.attacker !== u.owner) return;
    if (!guard && w.now < city.siege.ready) {
      order.waiting = true;
      queueSiteRound(w, u, order, city.siege.ready);
      return;
    }
  }
  order.waiting = false;
  if (ranged && !guard && (city?.hp ?? w.raids[k]) === 1) return;
  if (!fight(w, u, k, ranged) || !w.units[u.id]) return;
  order.round++;
  order.last = w.now;
  if (ranged) {
    u.reloadStart = w.now;
    u.reloadUntil = w.now + reloadTime(w, u);
    if (['Missile', 'Atomic Bomber'].includes(R.units[u.type].unitType)) {
      kill(w, u);
      return;
    }
  }
  if (u.battle) {
    // Normal field combat owns the timer while a garrison defends this site.
    u.battle.site = order;
  } else if (hostileSite(w, u, k) !== site) {
    if (!ranged && u.k !== k) occupyHex(w, u, k);
  } else if (!ranged || (city?.hp ?? w.raids[k]) !== 1) {
    queueSiteRound(w, u, order);
  } else notice(h, 'Обстрел завершён · для захвата нужен отряд ближнего боя');
}
function movement(w, u, n) {
  if (u.reinforcing!=null && (w.cities[u.reinforcing]?.owner!==u.owner || hostileSite(w,u,n) ||
      assets(w,n).some(v=>v.owner!==u.owner) || raiderAt(w,n)))
    return interruptOrder(w,u,'Путь подкрепления перекрыт');
  const h = w.houses[u.owner - 1],
    enemy = assets(w, n).find((v) => v.owner !== h.seat);
  if (
    enemy ||
    w.barbs[n] !== undefined ||
    isCamp(w, n) ||
    neutral(w, n) ||
    (w.cities[n] && w.cities[n].owner !== h.seat)
  ) {
    const site = w.siteCombat && w.combatRules && melee(u) && hostileSite(w, u, n);
    if (site) {
      strikeSite(w, u, { k: n, site, ranged: false, round: 0, last: w.now });
      return;
    }
    fight(w, u, n, false);
    stop(u);
    if (!w.units[u.id] || engaged(u) || u.k === n) return;
  }
  occupyHex(w, u, n);
}
function interruptOrder(w, u, reason) {
  stop(u);
  u.orderIssue = reason;
  const h = w.houses[u.owner - 1];
  const text = R.units[u.type].ru + ' · ' + reason;
  notice(h, text);
  dispatch(w, h, 'blocked', u.k, text, u.id);
}
function occupyHex(w, u, n) {
  const h = w.houses[u.owner - 1];
  if (
    w.barbs[n] !== undefined ||
    isCamp(w, n) ||
    neutral(w, n) ||
    (w.cities[n] && w.cities[n].owner !== h.seat)
  )
    return;
  const foreign = assets(w, n).filter((v) => v.owner !== u.owner);
  if (
    foreign.length &&
    (!openFor(w, h, u.type, n) ||
      !foreign.every((v) => canTakePrisoner(w, u, v)) ||
      assets(w, n).some((v) => v.owner === u.owner))
  )
    return;
  const owner = ownerAt(w, n);
  if (
    owner &&
    owner !== h.seat &&
    !atWar(w, h.seat, owner) &&
    !w.relations[keyPair(h.seat, owner)]?.open
  ) {
    if (u.plannedMarch || u.agenda?.length) stop(u);
    else interruptOrder(w, u, 'Граница закрыта');
    return;
  }
  for (const v of foreign) {
    takePrisoner(w, h, v);
    if (u.impact?.at !== w.now || u.impact.to !== n) recordImpact(w, u, v, u.k, n, false, 0, 0);
    u.impact.captured = v.type;
    v.impact = u.impact;
  }
  if (!freeSlot(w, h, u.type, n)) {
    if (u.plannedMarch || u.agenda?.length) stop(u);
    else interruptOrder(w, u, 'Путь занят или непроходим');
    return;
  }
  const previous = u.k;
  const escort = accompanyingGuard(w,h,u,previous);
  leave(w, u);
  place(w, u, n);
  if (escort && dutyPassage(w,h,escort,n)) {
    leave(w,escort);
    place(w,escort,n);
    escort.fort = true;
    escort.duty.goal = n;
    escort.duty.path = [];
  }
  if (melee(u)) takeFord(w,h,n);
  if (mineVillage(w, n) && melee(u)) occupyVillage(w, h, n);
  if (w.combatRules) checkSiegesNear(w, previous);
  if (ruin(n, w.seed) && !w.raids[n]) {
    w.raids[n] = 1;
    h.gold += 25;
    u.xp += 5;
    notice(h, 'Исследованы руины: 25 золота и 5 опыта');
  }
}
function route(w, h, u, target, visible = sight(w, h)) {
  demand(
    valid(target) && distance(u.k, target) <= 18 && target !== u.k,
    'Выберите цель в пределах 18 переходов.'
  );
  const seen = new Map([[u.k, -1]]),
    queue = [u.k];
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i];
    if (k === target) break;
    for (const n of neighbours(k).sort((a, b) => distance(a, target) - distance(b, target))) {
      if (seen.has(n) || distance(u.k, n) > 20) continue;
      if (h.seen[n] && !openFor(w, h, u.type, n)) continue;
      if (h.seen[n] && n !== target && (isCamp(w, n) || neutral(w, n))) continue;
      if (n !== target && visible.has(n)) {
        const owner = ownerAt(w, n);
        if (
          !freeSlot(w, h, u.type, n) ||
          (owner &&
            owner !== h.seat &&
            !atWar(w, h.seat, owner) &&
            !w.relations[keyPair(owner, h.seat)]?.open)
        )
          continue;
      }
      seen.set(n, k);
      queue.push(n);
    }
  }
  demand(seen.has(target), 'Для этого отряда нет пути к цели.');
  const path = [];
  for (let k = target; k !== u.k; k = seen.get(k)) path.unshift(k);
  return path;
}
// Search for the quickest firing position. Edge costs include roads and unit movement bonuses.
function attackApproach(w, h, u, goal) {
  const weapon = R.units[u.type], ranged = !!weapon.rangedStrength, air = sky(u.type);
  const reach = ranged ? (weapon.range || 2) + Number(u.promotions.includes('Extended Range')) : 1;
  if (!ranged && !openFor(w, h, u.type, goal)) return null;
  const visible = sight(w, h);
  const parent = new Map([[u.k, null]]), cost = new Map([[u.k, 0]]);
  const pending = new Set([u.k]);
  // Even a Danish Woodsman on a road takes at least one fifth of a normal step.
  const estimate = k => air ? 0 : Math.max(0, distance(k, goal) - reach) * STEP / 5;
  let finish, bestTotal = Infinity;
  while (pending.size) {
    let from, best = Infinity;
    for (const k of pending) {
      const weight = cost.get(k) + estimate(k);
      if (weight < best) { from = k; best = weight; }
    }
    if (best >= bestTotal) break;
    pending.delete(from);
    if (distance(from, goal) <= reach) {
      const total = cost.get(from) + (ranged ? STEP : duration(w, u, goal, from));
      if (total < bestTotal) { finish = from; bestTotal = total; }
      if (ranged) break;
    }
    const next = air ? h.cities.filter(k => distance(from,k) <= (weapon.range || 6)*2) : neighbours(from);
    for (const k of next) {
      if (!h.seen[k] || distance(u.k,k) > 36 || k === goal || !openFor(w,h,u.type,k)) continue;
      if (visible.has(k)) {
        const owner = ownerAt(w,k);
        if (!freeSlot(w,h,u.type,k,u.id) || hostileSite(w,u,k) || raiderAt(w,k) ||
            (w.cities[k] && w.cities[k].owner !== h.seat) || (owner && owner !== h.seat &&
            !atWar(w,h.seat,owner) && !w.relations[keyPair(h.seat,owner)]?.open)) continue;
      }
      const ms = cost.get(from) + (air ? STEP : duration(w,u,k,from));
      if (ms >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k,ms);
      parent.set(k,from);
      pending.add(k);
    }
  }
  if (finish === undefined) return null;
  const path = [];
  for (let k = finish; k !== u.k; k = parent.get(k)) path.push(k);
  return {path:path.reverse(), travel:cost.get(finish), windup:bestTotal-cost.get(finish)};
}
function attackMark(w,h,u,k) {
  demand(valid(k) && sight(w,h).has(k),'Цель вне поля зрения.');
  const id = aimedUnit(w,h.seat,k);
  if (id != null) {
    const foe = combatant(w,id);
    demand(!foe.owner || atWar(w,h.seat,foe.owner),'Сначала объявите войну.');
    return {id,owner:foe.owner || 0,k};
  }
  const site = hostileSite(w,u,k);
  demand(site,'Выберите противника или вражеское укрепление.');
  demand(!R.units[u.type].rangedStrength || (w.cities[k]?.hp ?? w.raids[k]) !== 1,
    'Защита уже сломлена. Для захвата нужен отряд ближнего боя.');
  return {site,k};
}
function pursuitPreview(w,h,u,k) {
  demand(h && !h.defeated && u?.owner === h.seat && !citizen(u) && !u.militiaUntil &&
    !u.due && !u.autoExplore && !u.trip && !u.escortFor && !engaged(u),'Выберите свободный боевой отряд.');
  demand(valid(k) && distance(k,u.k) <= 18,'Выберите цель в пределах 18 переходов.');
  const mark = attackMark(w,h,u,k), plan = attackApproach(w,h,u,k);
  demand(plan,'Нет пути к позиции для атаки.');
  const ranged = !!R.units[u.type].rangedStrength;
  const ms = Math.max(plan.travel,ranged ? (u.reloadUntil || 0)-w.now : 0) + plan.windup;
  return {mark,plan,ms};
}
function scheduleChase(w,u,plan) {
  u.job = 'pursue';
  u.fort = false;
  u.path = plan.path;
  const first = plan.path[0];
  const delay = first == null ? plan.windup + (R.units[u.type].rangedStrength ? Math.max(0,(u.reloadUntil || 0)-w.now) : 0) :
    sky(u.type) ? STEP : duration(w,u,first);
  scheduleUnit(w,u,delay);
}
function advanceChase(w,u) {
  const h = w.houses[u.owner-1], mark = u.chase;
  const foe = mark.id != null ? combatant(w,mark.id) : null;
  const goal = foe?.k ?? mark.k;
  if (!sight(w,h).has(goal) || (mark.id != null && (!foe || (foe.owner || 0) !== mark.owner ||
      (foe.owner && !atWar(w,h.seat,foe.owner)))) ||
      (mark.site && hostileSite(w,u,goal) !== mark.site))
    return interruptOrder(w,u,'Преследование завершено · цель потеряна');
  let plan = attackApproach(w,h,u,goal);
  if (!plan) return interruptOrder(w,u,'Путь к цели перекрыт');
  const next = u.path[0];
  if (next === undefined && !plan.path.length) {
    if (mark.id != null && aimedUnit(w,h.seat,goal) !== mark.id)
      return interruptOrder(w,u,'Цель прикрыта другим отрядом');
    stop(u);
    const ranged = !!R.units[u.type].rangedStrength;
    if (mark.site) return strikeSite(w,u,{k:goal,site:mark.site,ranged,round:0,last:w.now});
    if (!ranged) return movement(w,u,goal);
    if (fight(w,u,goal,true) && w.units[u.id]) {
      u.reloadStart = w.now;
      u.reloadUntil = w.now + reloadTime(w,u);
      if (['Missile','Atomic Bomber'].includes(R.units[u.type].unitType)) kill(w,u);
    }
    return;
  }
  if (next !== undefined && next === plan.path[0]) {
    occupyHex(w,u,next);
    if (u.k !== next) return interruptOrder(w,u,'Путь к цели перекрыт');
    plan = attackApproach(w,h,u,goal);
    if (!plan) return interruptOrder(w,u,'Путь к цели перекрыт');
  }
  mark.k = goal;
  scheduleChase(w,u,plan);
}
function accompanyingGuard(w, h, u, from) {
  if (u.type !== 'Settler' || !h.guard) return null;
  const g = w.units[h.guard.unit];
  return g?.duty?.kind === 'coverSettler' &&
    g.duty.ward === u.id &&
    g.k === from &&
    !g.due &&
    !engaged(g) &&
    !g.trip &&
    !g.escortFor
    ? g
    : null;
}
function duration(w, u, n, from = u.k) {
  const ms = soloDuration(w, u, n, from);
  const escort = accompanyingGuard(w, w.houses[u.owner - 1], u, from);
  const base=escort ? Math.max(ms, soloDuration(w, escort, n, from)) : ms;
  return u.reinforcing!=null && u.path.at(-1)===u.reinforcing ? base/2 : base;
}
const soloDuration = (w, u, n, from) =>
  STEP *
  (u.promotions.includes('Woodsman') && climate(w, n) === 'Forest' ? 0.5 : 1) *
  (w.houses[u.owner - 1].nation === 'Denmark' && water(climate(w, n)) && !navy(u.type) ? 0.8 : 1) *
  ((w.caravanRules ? road(w, from) && road(w, n) : w.works[from]?.road && w.works[n]?.road) ? 0.5 : 1);
function activeMarch(u) {
  if (u.job === 'rebase') return [u.aim];
  return u.path;
}
function marchLegs(u) {
  const path = activeMarch(u);
  return path.length ? [path, ...(u.marches || [])] : [];
}
function estimatedStep(w, h, u, from, to) {
  if (sky(u.type) || !h.seen[to] || !h.seen[from]) return STEP;
  return duration(w, u, to, from);
}
function marchTimeline(w, h, u) {
  let from = u.k,
    arrival = w.now;
  return marchLegs(u).map((path, leg) => {
    for (const [i, to] of path.entries()) {
      arrival = leg === 0 && i === 0 ? u.due : arrival + estimatedStep(w, h, u, from, to);
      from = to;
    }
    return { path, arrival };
  });
}
function startMarch(w, u, path) {
  if (sky(u.type)) {
    u.job = 'rebase';
    u.aim = path[0];
    scheduleUnit(w, u, STEP);
  } else {
    u.fort = false;
    u.path = path;
    scheduleUnit(w, u, duration(w, u, path[0]));
  }
}
function nextMarch(w, u, arrived = true) {
  delete u.reinforcing;
  if (u.marches?.length) startMarch(w, u, u.marches.shift());
  else {
    const h = w.houses[u.owner - 1];
    if (arrived) dispatch(w, h, 'march', u.k, R.units[u.type].ru + ' прибыл', u.id);
    finishUnitOrder(w, u);
  }
}
function scheduleUnit(w, u, delay) {
  if (u.path.length || u.job === 'rebase') u.stepStarted = w.now;
  u.due = w.now + delay;
  later(w, u.due, 'unit', u.id, u.due);
}
export const basicWorks = [
  'Farm',
  'Mine',
  'Pasture',
  'Plantation',
  'Quarry',
  'Camp',
  'Lumber mill',
  'Trading post',
  'Road',
  'Railroad',
  'Oil well',
  'Offshore Platform',
  'Fishing Boats'
];
function projects(w, h, u) {
  const k = u.k,
    t = climate(w, k),
    res = resourceAt(w, h, k);
  if (w.cities[k] || !['Worker', 'Work Boats'].includes(u.type)) return [];
  return basicWorks.filter((n) => {
    const d = R.improvements[n],
      road = ['Road', 'Railroad'].includes(n);
    return (
      d &&
      has(h.tech, d.techRequired) &&
      ['Fishing Boats', 'Offshore Platform'].includes(n) === (u.type === 'Work Boats') &&
      (ownerAt(w, k) === h.seat || (road && !ownerAt(w, k))) &&
      (road ? w.works[k]?.road !== n : w.works[k]?.improvement !== n) &&
      ((res && harvest(res, n)) ||
        (!d.uniques?.includes('Can only be built to improve a resource') &&
          (d.terrainsCanBeBuiltOn?.includes(t) ||
            (!water(t) && d.terrainsCanBeBuiltOn?.includes('Land')))))
    );
  });
}
function promotions(u) {
  return Object.keys(R.promotions)
    .filter(
      (n) =>
        /^(Drill|Shock|Accuracy|Barrage|Boarding Party) [IV]+$/.test(n) ||
        [
          'Charge',
          'Besiege',
          'Heal Instantly',
          'Survivalism I',
          'Scouting I',
          'Scouting II',
          'Extended Range',
          'Medic',
          'Woodsman'
        ].includes(n)
    )
    .filter((n) => {
      const p = R.promotions[n];
      return (
        p?.unitTypes?.includes(R.units[u.type].unitType) &&
        !u.promotions.includes(n) &&
        (!p.prerequisites?.length || p.prerequisites.some((t) => u.promotions.includes(t)))
      );
    });
}
const finalTask = new Set(['fort', 'attack', 'assault', 'found']);
function workTime(name) {
  return (R.improvements[name].turnsToBuild || 3) * STEP;
}
function workGain(w, h, k, name) {
  const c = w.cities[w.land[k]];
  const mods = c?.owner === h.seat ? cityPlotRules(w, h, c) : [];
  const tile = economicTile(w, h, k, []);
  const yields = (t) => plotYields(applyPlotRules(t, mods), h.tech).total;
  const before = yields({ ...tile });
  const road = name === 'Road' || name === 'Railroad';
  const after = yields({ ...tile, work: { ...tile.work, [road ? 'road' : 'improvement']: name } });
  return Object.fromEntries(
    stats.map((key) => [key, (after[key] || 0) - (before[key] || 0)]).filter(([, n]) => n)
  );
}

// Calculate a hypothetical harvest with the same citizen allocation and modifiers as the server.
function forecastWork(w, h, k, choices) {
  const c = w.cities[w.land[k]];
  const work = choices.filter((choice) => choice.kind === 'work');
  if (!work.length || c?.owner !== h.seat) return;
  const before = cityHarvest(w, h, c).yields;
  for (const choice of work) {
    const road = ['Road', 'Railroad'].includes(choice.name);
    const future = Object.create(w);
    future.works = Object.create(w.works);
    future.works[k] = { ...w.works[k], [road ? 'road' : 'improvement']: choice.name };
    const after = cityHarvest(future, h, c);
    const delta = {};
    for (const stat of stats) {
      const change = Math.round((after.yields[stat] - before[stat]) * 10) / 10;
      if (change) delta[stat] = change;
    }
    choice.city = { name: c.name, worked: after.worked.includes(k), delta };
  }
}

function availableTasks(w, h, u, from, k, visible = sight(w, h), continuingRecovery = false) {
  demand(valid(k) && distance(from, k) <= 18, 'Выберите землю в пределах 18 переходов от конца плана.');
  const seen = visible.has(k);
  const foe = seen && defendingUnit(w, h.seat, k);
  const site = seen && hostileSite(w, u, k);
  const band = seen && raiderAt(w, k);
  const choices = [];
  const weapon = R.units[u.type];
  if (foe || site || band || (seen && w.cities[k] && w.cities[k].owner !== h.seat)) {
    demand(
      (!foe || atWar(w, h.seat, foe.owner)) && (foe || site || band),
      'На этой земле находится мирный дом.'
    );
    const mark = foe ? 'unit/' + foe.id : band ? 'raid/' + band.camp : 'site/' + site;
    if (!citizen(u) && melee(u) && distance(from, k) === 1)
      choices.push({ kind: 'assault', mark, ms: STEP });
    if (
      weapon.rangedStrength &&
      distance(from, k) <= (weapon.range || 2) + Number(u.promotions.includes('Extended Range'))
    )
      choices.push({ kind: 'attack', mark, ms: STEP });
    demand(choices.length, 'Для этого отряда цель вне досягаемости.');
    return { from, k, path: [k], choices };
  }
  if (seen) {
    const owner = ownerAt(w, k);
    demand(
      !owner ||
        owner === h.seat ||
        atWar(w, h.seat, owner) ||
        w.relations[keyPair(h.seat, owner)]?.open,
      'Граница для этого отряда закрыта.'
    );
    demand(freeSlot(w, h, u.type, k, u.id), 'Путь занят или непроходим.');
  }
  const moving = from !== k;
  let path = [];
  if (moving) {
    if (sky(u.type)) {
      demand(
        seen && w.cities[k]?.owner === h.seat && distance(from, k) <= (weapon.range || 6) * 2,
        'Выберите свой аэродром.'
      );
      path = [k];
    } else path = route(w, h, { ...u, k: from }, k, visible);
  }
  const travel = path.reduce((ms, n, i) => ms + estimatedStep(w, h, u, i ? path[i - 1] : from, n), 0);
  if (moving) choices.push({ kind: 'move', ms: travel });
  if (seen)
    for (const name of projects(w, h, { ...u, k })) {
      choices.push({ kind: 'work', name, ms: travel + workTime(name), gain: workGain(w, h, k, name) });
    }
  if (!citizen(u)) {
    choices.push({ kind: 'fort', ms: travel });
    if ((u.hp < 100 || continuingRecovery) && seen) {
      const finish = harvestAt(h, w.now + travel, 100 - u.hp, healRate(w, h, u, k, true));
      choices.push({ kind: 'recover', ms: finish - w.now + 1 });
    }
  }
  if (
    seen &&
    u.type === 'Settler' &&
    !water(climate(w, k)) &&
    !ownerAt(w, k) &&
    !mineVillage(w, k) &&
    !around(k, 3).some((n) => w.cities[n] || neutral(w, n))
  )
    choices.push({ kind: 'found', ms: travel });
  demand(choices.length, 'На этой земле нет доступного поручения.');
  return { from, k, path, choices, ms: travel };
}

function taskOrigin(w, h, u) {
  demand(!u.autoExplore, 'Для ручного приказа остановите авторазведку.');
  demand(!u.hold, 'Сначала возобновите или снимите приостановленный план.');
  const line = u.agenda || [],
    last = line.at(-1);
  demand(
    !engaged(u) && !u.assault && !u.trip && !u.escortFor && u.job !== 'shot',
    'Дождитесь окончания боя или рейса.'
  );
  demand(
    !finalTask.has(last?.kind) &&
      !(u.type === 'Work Boats' && (last?.kind === 'work' || R.improvements[u.job])),
    'Это завершающий приказ. Уберите его, чтобы изменить план.'
  );
  demand(line.length < MAX_WAYPOINTS, 'В плане уже 12 поручений.');
  const legs = marchTimeline(w, h, u);
  const ready =
    u.job === 'recover' ? harvestAt(h, w.now, 100 - u.hp, healRate(w, h, u, u.k, true)) + 1 : u.due;
  const tail = taskTimeline({ ...u, ready }, w.now, legs).at(-1);
  const departure = Math.max(w.now, tail?.at || legs.at(-1)?.arrival || ready || 0);
  return { from:last?.k ?? legs.at(-1)?.path.at(-1) ?? u.k, departure };
}
function taskPreview(w, h, u, k, visible, origin = taskOrigin(w, h, u)) {
  const { from, departure } = origin;
  const plan = availableTasks(w, h, u, from, k, visible);
  const workSlot = (n) => n === 'Road' || n === 'Railroad' ? 'road' : 'improvement';
  const planned = {};
  if (u.k === k && R.improvements[u.job]) planned[workSlot(u.job)] = u.job;
  for (const task of u.agenda || [])
    if (task.kind === 'work' && task.k === k) planned[workSlot(task.name)] = task.name;
  plan.choices = plan.choices.filter((t) => t.kind !== 'work' || planned[workSlot(t.name)] !== t.name);
  demand(plan.choices.length, 'Все доступные поручения на этой земле уже запланированы.');
  for (const choice of plan.choices)
    if (choice.kind === 'attack') choice.ms += Math.max(0, (u.reloadUntil || 0) - departure);
  return { ...plan, departure };
}

function planFailure(w, u, reason, steps = remainingTasks(u)) {
  const h = w.houses[u.owner - 1];
  stop(u);
  if (steps.length) u.hold = { reason, steps };
  const text = R.units[u.type].ru + ' · план остановлен. ' + reason;
  notice(h, text);
  dispatch(w, h, 'blocked', u.k, text, u.id);
}
function remainingTasks(u) {
  return u.runningTask ? [u.runningTask, ...(u.agenda || [])] : [...(u.agenda || [])];
}
function finishUnitOrder(w, u) {
  stop(u, true);
  if (u.agenda?.length) runAgenda(w, w.houses[u.owner - 1], u);
}
function runAgenda(w, h, u) {
  const step = u.agenda[0];
  try {
    if (step.kind === 'recover' && u.k === step.k && u.hp >= 100) {
      u.agenda.shift();
      return finishUnitOrder(w, u);
    }
    const plan = availableTasks(w, h, u, u.k, step.k, sight(w, h), step.kind === 'recover');
    const choice = plan.choices.find(
      (v) => v.kind === step.kind && v.name === step.name && v.mark === step.mark
    );
    demand(choice, 'Условия поручения изменились.');
    const hostile = step.kind === 'attack' || step.kind === 'assault';
    if (plan.path.length && !hostile) {
      if (step.kind === 'move') u.runningTask = u.agenda.shift();
      startMarch(w, u, plan.path);
      u.plannedMarch = true;
      return;
    }
    u.runningTask = u.agenda.shift();
    if (step.kind === 'recover') {
      u.fort = true;
      u.job = 'recover';
      scheduleUnit(w, u, harvestAt(h, w.now, 0, 1) - w.now + 1);
    } else if (step.kind === 'fort') {
      u.fort = true;
      delete u.runningTask;
    } else if (step.kind === 'attack' && u.reloadUntil > w.now) {
      u.runningTask = null;
      u.agenda.unshift(step);
      u.job = 'reload';
      scheduleUnit(w, u, u.reloadUntil - w.now);
    } else
      command(w, h, {
        action: step.kind === 'assault' ? 'move' : step.kind,
        id: u.id,
        k: step.k,
        name: step.name
      });
  } catch (error) {
    planFailure(w, u, error.message);
  }
}

function firstTargets(w, h, u) {
  demand(
    !u.hold && !engaged(u) && !u.trip && !u.escortFor && ['Worker', 'Work Boats', 'Scout'].includes(u.type),
    'Выберите рабочего, рыбацкие лодки или разведчика с доступным планом.'
  );
  const visible = sight(w, h),
    worker = u.type !== 'Scout',
    origin = taskOrigin(w, h, u),
    from = origin.from;
  const fringe = (k) => neighbours(k).filter((n) => !h.seen[n]).length;
  const candidates = around(from, worker ? 5 : 18).filter(
    (k) =>
      (k !== from || worker) &&
      (worker
        ? visible.has(k) && ownerAt(w, k) === h.seat && !w.works[k]?.improvement
        : h.seen[k] && fringe(k) > 0)
  );
  candidates.sort(
    (a, b) => (worker ? 0 : fringe(b) - fringe(a)) || distance(a, from) - distance(b, from) || a - b
  );
  const options = [];
  const benefit = (v) => Object.values(v.city?.delta || {}).reduce((total, n) => total + n, 0);
  for (const k of candidates) {
    try {
      const p = taskPreview(w, h, u, k, visible, origin);
      if (worker) forecastWork(w, h, k, p.choices);
      const moves = p.choices.filter((v) =>
        worker ? v.kind === 'work' && Object.values(v.gain).some((n) => n > 0) : v.kind === 'move'
      );
      moves.sort((a, b) => benefit(b) - benefit(a) || a.ms - b.ms);
      if (moves.length) options.push({ ...moves[0], k, from });
    } catch {
      /* Another unit or a border can block a suggested destination. */
    }
    if (!worker && options.length === 2) break;
  }
  if (worker) options.sort((a, b) => benefit(b) - benefit(a) || a.ms - b.ms || a.k - b.k);
  return { options: options.slice(0, 2) };
}

// Reservations belong to the remaining routes, so stopping or losing a scout releases them.
function scoutTraffic(w, h, u, forecast) {
  const lanes = new Set(), coverage = new Set(), goals = [];
  for (const id of h.units) {
    const other = w.units[id];
    if (other === u || other.type !== 'Scout' || !other.path.length) continue;
    lanes.add(other.k);
    if (forecast) {
      goals.push(other.surveyGap ?? other.path.at(-1));
      if (other.surveyGap !== undefined) coverage.add(other.surveyGap);
    }
    for (const leg of [other.path, ...(other.marches || [])]) {
      for (const k of leg) {
        if (forecast) {
          for (const n of around(k, sightRange(other))) if (!h.seen[n]) coverage.add(n);
        }
        lanes.add(k);
      }
    }
  }
  return { lanes, coverage, goals };
}

function scoutPassage(w, h, u, k, visible, ignoreTraffic = false) {
  if (!h.seen[k]) return false;
  // Beyond current sight, plan from the house's last survey, never from live occupants.
  if (visible && !visible.has(k)) return !h.seen[k].kind && openFor(w, h, u.type, k);
  const owner = ownerAt(w, k);
  if (owner && owner !== h.seat &&
      (atWar(w, h.seat, owner) || !w.relations[keyPair(h.seat, owner)]?.open)) return false;
  if (isCamp(w, k) || neutral(w, k) || (w.cities[k] && w.cities[k].owner !== h.seat) ||
      (mineVillage(w, k) && owner !== h.seat)) return false;
  const passing = ignoreTraffic && assets(w, k).find(v => v.owner === h.seat && v.type === 'Scout' && v.path.length);
  if (!freeSlot(w, h, u.type, k, passing?.id ?? u.id)) return false;
  return !around(k).some(n => (!visible || visible.has(n)) && (w.barbs[n] !== undefined ||
    assets(w, n).some(v => atWar(w, h.seat, v.owner) && !citizen(v))));
}

const scoutHorizon = 32;
const oldSurveyStop = 'В пределах 32 переходов нет безопасного пути к новым землям.';

function surveyLands(w, h) {
  const lands = [...(h.villages || [])];
  for (const c of ownCities(w, h)) lands.push(...c.land);
  return lands.length ? lands : [h.home];
}

function borderDistance(lands, k) {
  let nearest = Infinity;
  for (const p of lands) nearest = Math.min(nearest, distance(p, k));
  return nearest;
}

function territoryFrontier(w, h, u, traffic) {
  const lands = surveyLands(w, h);
  let frontier = scoutFrontiers.get(h.seen);
  if (!frontier) {
    frontier = { lands, gaps: new Map() };
    for (const key of Object.keys(h.seen)) revealFrontier(h.seen, frontier.gaps, Number(key));
    scoutFrontiers.set(h.seen, frontier);
  } else if (lands.length !== frontier.lands.length || lands.some((k, i) => k !== frontier.lands[i])) {
    frontier.lands = lands;
    for (const k of frontier.gaps.keys()) frontier.gaps.set(k, null);
  }
  const gaps = [];
  for (const [k, cached] of frontier.gaps) {
    if (traffic.coverage.has(k)) continue;
    const border = cached ?? borderDistance(lands, k);
    if (cached === null) frontier.gaps.set(k, border);
    let separation = 10;
    for (const p of traffic.goals) separation = Math.min(separation, distance(p, k));
    // Work a three-land belt around the whole realm before starting the next belt.
    // Within it prefer short approaches, spreading nearby scouts along separate arcs.
    gaps.push({ k, belt: Math.floor((border - 1) / 3), cost: distance(u.k, k) + 3 * (10 - separation) });
  }
  return gaps.sort((a, b) => a.belt - b.belt || a.cost - b.cost || a.k - b.k);
}

function territorySurvey(w, h, u, visible, traffic) {
  const gaps = territoryFrontier(w, h, u, traffic), range = sightRange(u);
  const passable = new Map();
  function canEnter(k) {
    if (!passable.has(k)) passable.set(k, !traffic.lanes.has(k) && scoutPassage(w, h, u, k, visible));
    return passable.get(k);
  }
  const first = gaps.find(gap => around(gap.k, range).some(canEnter));
  if (!first) return null;

  // A* over previously surveyed land. The target only needs to come within sight.
  const remaining = k => Math.max(0, distance(k, first.k) - range);
  const parent = new Map([[u.k, u.k]]), steps = new Map([[u.k, 0]]), buckets = [];
  let priority = remaining(u.k), pending = 1, end, gap = first.k;
  buckets[priority] = [u.k];
  while (pending && parent.size < 8192) {
    while (!buckets[priority]?.length) priority++;
    const k = buckets[priority].pop(), depth = steps.get(k), left = remaining(k);
    pending--;
    if (depth + left !== priority) continue;
    if (!left && k !== u.k) {
      end = k;
      break;
    }
    for (const n of neighbours(k)) {
      if (depth + 1 >= (steps.get(n) ?? Infinity) || !canEnter(n)) continue;
      steps.set(n, depth + 1);
      parent.set(n, k);
      (buckets[depth + 1 + remaining(n)] ??= []).push(n);
      pending++;
    }
  }
  if (end === undefined) {
    // An isolated coast or a blocked crossing must not hold up the other flanks.
    // Reuse the same reachable component when choosing an alternate observation point.
    for (const { k } of gaps) {
      let shortest = Infinity;
      for (const n of around(k, range)) {
        const depth = steps.get(n);
        if (depth > 0 && depth < shortest) {
          shortest = depth;
          end = n;
        }
      }
      if (end !== undefined) {
        gap = k;
        break;
      }
    }
  }
  if (end === undefined) return null;
  const path = [];
  for (let k = end; k !== u.k; k = parent.get(k)) path.push(k);
  path.reverse();
  // Reserve only a short transfer leg across a large, already mapped interior.
  if (path.length > scoutHorizon) return { path: path.slice(0, 12), patrol: true, gap };
  return { path, patrol: false, gap };
}

// Sample the house's own atlas to pick a direction when the frontier is beyond a local march.
// On an explored island, spacing patrol stops apart keeps the scout circulating.
function patrolGoal(w, h, u, candidates) {
  const lands = w.persistentScouting === territorialScouting ? surveyLands(w, h) : null;
  let fog, nearest = Infinity;
  for (let y = 8; !lands && y < SIZE; y += 16) {
    for (let x = 8; x < SIZE; x += 16) {
      const k = tile(x, y);
      if (h.seen[k]) continue;
      const d = distance(u.k, k);
      if (d < nearest) {
        nearest = d;
        fog = k;
      }
    }
  }
  const recent = [u.k, ...(u.surveyTrail || [])];
  let best, bestScore = -Infinity;
  for (const k of candidates) {
    const spacing = Math.min(8, ...recent.map(p => distance(p, k)));
    const progress = fog === undefined ? 0 : nearest - distance(k, fog);
    const border = lands ? Math.abs(borderDistance(lands, k) - sightRange(u)) : 0;
    const score = spacing * 2 + distance(u.k, k) + progress - 3 * border;
    if (score > bestScore) {
      best = k;
      bestScore = score;
    }
  }
  return best;
}

function scoutRoute(w, h, u, visible, traffic) {
  const parents = new Map([[u.k, null]]), range = sightRange(u);
  const patrolStops = [];
  let frontier = [u.k], best, bestScore = 0, limit = scoutHorizon;
  for (let depth = 1; depth <= limit && frontier.length; depth++) {
    const next = [];
    for (const from of frontier) {
      for (const k of neighbours(from)) {
        if (parents.has(k)) continue;
        parents.set(k, from);
        if (traffic?.lanes.has(k) || !scoutPassage(w, h, u, k, visible, !traffic)) continue;
        next.push(k);
        if (w.persistentScouting && depth <= 12) patrolStops.push(k);
        let gain = 0;
        for (const n of around(k, range)) if (!h.seen[n] && !traffic?.coverage.has(n)) gain++;
        const score = gain / depth;
        if (score > bestScore) {
          best = k;
          bestScore = score;
          // Compare nearby vantage points without traversing the entire explored empire.
          limit = Math.min(limit, depth + 2);
        }
      }
    }
    frontier = next;
  }
  const patrol = best === undefined;
  if (patrol) {
    if (!patrolStops.length) return null;
    best = patrolGoal(w, h, u, patrolStops);
  }
  const path = [];
  for (let k = best; k !== u.k; k = parents.get(k)) path.push(k);
  return { path: path.reverse(), patrol };
}

function waitForSurvey(w, u) {
  u.path = [];
  u.fort = false;
  delete u.stepStarted;
  delete u.surveyPatrol;
  delete u.surveyGap;
  scheduleUnit(w, u, STEP);
}

export function upgradeScouting(w) {
  const needsSurvey = !w.chartedHighlands;
  if (needsSurvey) {
    for (const h of w.houses) chartHighlands(w,h,Object.keys(h.seen).map(Number));
    w.chartedHighlands = true;
  }
  if (w.persistentScouting === territorialScouting) return needsSurvey;
  w.persistentScouting = territorialScouting;
  for (const u of objects(w.units)) {
    if (u.autoExplore && u.due) {
      u.path = [];
      delete u.surveyPatrol;
      delete u.stepStarted;
    } else if (u.type === 'Scout' && u.orderIssue === oldSurveyStop && !u.due && !engaged(u) &&
        !u.escortFor && w.houses[u.owner - 1].guard?.unit !== u.id) {
      delete u.orderIssue;
      u.autoExplore = true;
      waitForSurvey(w, u);
    }
  }
  return true;
}

function planSurvey(w, h, u) {
  const visible = sight(w, h), traffic = scoutTraffic(w, h, u, true);
  const territory = w.persistentScouting === territorialScouting && territorySurvey(w, h, u, visible, traffic);
  const route = territory || scoutRoute(w, h, u, visible, traffic);
  if (route) {
    u.autoExplore = true;
    if (route.gap !== undefined) u.surveyGap = route.gap;
    else delete u.surveyGap;
    if (route.patrol) {
      u.surveyPatrol = true;
      const trail = u.surveyTrail ??= [];
      if (trail.at(-1) !== u.k) trail.push(u.k);
      if (trail.length > 16) trail.shift();
    } else delete u.surveyPatrol;
    startMarch(w, u, route.path);
  } else if (w.persistentScouting || (traffic.lanes.size && scoutRoute(w, h, u, visible, null))) {
    u.autoExplore = true;
    waitForSurvey(w, u);
  } else if (u.autoExplore) interruptOrder(w, u, oldSurveyStop);
  else throw Error(oldSurveyStop);
}

function advanceSurvey(w, u) {
  if (engaged(u)) return waitForSurvey(w, u);
  const h = w.houses[u.owner - 1], next = u.path[0], goal = u.path.at(-1);
  const known = h.known;
  function useful() {
    if (u.surveyGap !== undefined) return !h.seen[u.surveyGap];
    return u.surveyPatrol ? h.known === known : around(goal, sightRange(u)).some(k => !h.seen[k]);
  }
  if (next !== undefined && scoutPassage(w, h, u, next) &&
      !scoutTraffic(w, h, u, false).lanes.has(next) && useful()) {
    u.path.shift();
    occupyHex(w, u, next);
    if (!u.autoExplore) return;
    if (u.k === next && u.path.length && useful()) {
      scheduleUnit(w, u, duration(w, u, u.path[0]));
      return;
    }
  }
  planSurvey(w, h, u);
}

function unitEvent(w, u) {
  if (u.chase) return advanceChase(w,u);
  if (u.autoExplore) return advanceSurvey(w, u);
  if (u.job) {
    const j = u.job;
    if (j === 'reload' || j === 'rest') {
      finishUnitOrder(w, u);
      return;
    }
    if (j === 'recover') {
      const h = w.houses[u.owner-1];
      if (u.hp >= 100) finishUnitOrder(w,u);
      else scheduleUnit(w,u,harvestAt(h,w.now,0,1)-w.now+1);
      return;
    }
    if (j === 'rebase') {
      if (freeSlot(w, w.houses[u.owner - 1], u.type, u.aim)) {
        leave(w, u);
        place(w, u, u.aim);
        u.job = null;
        nextMarch(w, u);
      } else if (u.plannedMarch || u.agenda?.length) {
        planFailure(w, u, 'Аэродром недоступен');
      } else {
        interruptOrder(w, u, 'Аэродром недоступен');
      }
      return;
    } else if (j === 'shot') {
      if (u.aimSite) {
        strikeSite(w, u, { k: u.aim, site: u.aimSite, ranged: true, round: 0, last: w.now });
        return;
      }
      const stillThere = !u.aimUnit || aimedUnit(w, u.owner, u.aim) === u.aimUnit;
      if (stillThere && fight(w, u, u.aim, true) && w.combatRules) {
        u.reloadStart = w.now;
        u.reloadUntil = w.now + reloadTime(w, u);
      }
      if (w.units[u.id] && ['Missile', 'Atomic Bomber'].includes(R.units[u.type].unitType)) kill(w, u);
    } else if (projects(w, w.houses[u.owner - 1], u).includes(j)) {
      const work = (w.works[u.k] ??= {});
      if (j === 'Road' || j === 'Railroad') work.road = j;
      else work.improvement = j;
      dispatch(w, w.houses[u.owner - 1], 'work', u.k, 'Готово · ' + R.improvements[j].ru, u.id);
      notice(w.houses[u.owner - 1], 'Завершено улучшение: ' + R.improvements[j].ru);
      if (u.type === 'Work Boats') kill(w, u);
      else finishUnitOrder(w, u);
      return;
    }
    if (u.runningTask || u.agenda?.length) planFailure(w, u, 'Текущий приказ прерван');
    else if (R.improvements[j]) interruptOrder(w, u, 'Строительство больше недоступно');
    else stop(u);
    return;
  }
  const dest = u.path[0];
  if (u.plannedMarch && dest !== undefined && (hostileSite(w, u, dest) || raiderAt(w, dest) ||
      assets(w, dest).some(other => other.owner !== u.owner))) {
    planFailure(w, u, 'На маршруте появился противник');
    return;
  }
  const planned = u.plannedMarch || u.agenda?.length;
  const remaining = planned ? remainingTasks(u) : null;
  if (u.path.length) movement(w, u, u.path.shift());
  if (u.orderIssue) return;
  if (planned && w.units[u.id] && u.k !== dest) {
    if (!engaged(u) && !u.assault) planFailure(w, u, 'Маршрут прерван',remaining);
    return;
  }
  if (!w.units[u.id] || u.assault || u.battle?.site) return;
  if (u.path.length) scheduleUnit(w, u, duration(w, u, u.path[0]));
  else nextMarch(w, u, u.k === dest);
}
function startRaid(w, h) {
  const camp = campHex(h.home),
    k = h.cities[0];
  if (
    k === undefined ||
    !isCamp(w, camp) ||
    w.raiders[camp] ||
    w.barbs[camp] !== undefined ||
    distance(camp, k) > 12
  )
    return;
  w.raiders[camp] = { camp, k: camp, goal: k, hp: 65, steps: 0 };
  w.barbs[camp] = camp;
  notifyLookouts(w, camp);
  notice(h, 'Из лагеря выступили варвары. Защитите город или разбейте лагерь.');
  later(w, w.now + STEP, 'raid', camp);
}
function disperse(w, raider) {
  disengage(w, raider);
  delete w.barbs[raider.k];
  delete w.raiders[raider.camp];
  notifyLookouts(w, raider.k);
}
function raidStep(w, camp) {
  const band = w.raiders[camp];
  if (!band) return;
  const c = w.cities[band.goal];
  if (!c || !isCamp(w, camp) || band.steps > 16) {
    disperse(w, band);
    return;
  }
  const near = neighbours(band.k),
    defender = near.flatMap((k) => assets(w, k)).find((u) => !citizen(u));
  if (w.fieldCombat && engaged(band)) {
    later(w, w.now + STEP, 'raid', camp);
    return;
  }
  band.steps++;
  if (w.fieldCombat && defender) {
    startBattle(w, identifyRaider(band), defender, false);
    if (w.raiders[camp]) later(w, w.now + STEP, 'raid', camp);
    return;
  }
  if (defender) {
    const atk = power(w, defender, false, defender.k);
    defender.hp -= damage(w, 7, atk);
    band.hp -= damage(w, atk, 7);
    defender.xp += 3;
    if (defender.hp <= 0) kill(w, defender);
    if (band.hp <= 0) {
      disperse(w, band);
      return;
    }
  } else if (distance(c.k, band.k) <= 1) {
    const h = w.houses[c.owner - 1];
    h.gold = Math.max(0, h.gold - 15);
    c.hp = Math.max(1, c.hp - 20);
    notice(h, 'Налёт на ' + c.name + ' · утрачено до 15 золота');
    disperse(w, band);
    return;
  } else {
    const n = near
      .filter(
        (k) =>
          !water(climate(w, k)) &&
          climate(w, k) !== 'Mountain' &&
          !assets(w, k).length &&
          !w.cities[k] &&
          w.barbs[k] === undefined &&
          distance(k, band.goal) < distance(band.k, band.goal)
      )
      .sort((a, b) => distance(a, band.goal) - distance(b, band.goal) || a - b)[0];
    if (n === undefined) {
      disperse(w, band);
      return;
    }
    const previous = band.k;
    delete w.barbs[previous];
    band.k = n;
    w.barbs[n] = camp;
    notifyLookouts(w, n, previous);
    watchRaid(w, c, band);
  }
  later(w, w.now + STEP, 'raid', camp);
}

export function advanceLeague(w, until) {
  until = Math.max(w.now, Math.min(until, w.end));
  while (w.events.length && w.events[0].at <= until) {
    const e = earliest(w);
    w.now = e.at;
    if (e.type === 'income') {
      const h = w.houses[e.id - 1];
      if (h.defeated || !!h.relanded !== (e.extra === 2)) continue;
      economy(w, h);
      if ((e.at - h.joined) % (24 * HOUR) === 0) startRaid(w, h);
      if (e.at + HOUR <= w.end) later(w, e.at + HOUR, 'income', e.id, e.extra);
    } else if (e.type === 'militiaEnd') {
      const u=w.units[e.id];
      if(u?.militiaUntil===e.at) { kill(w,u); w.revision++; }
    } else if (e.type === 'fieldDuty') {
      const u = w.units[e.id];
      if (u?.duty?.token === e.extra) dutyStep(w,u,true);
    } else if (e.type === 'siteRound') {
      const u = w.units[e.id];
      if (u?.assault?.token === e.extra && u.due === e.at) strikeSite(w, u, u.assault);
    } else if (e.type === 'logistics') {
      const u = w.units[e.id];
      if (u?.trip?.token === e.extra && u.due === e.at) commerce.step(w, u);
    } else if (e.type === 'marketExpiry') {
      const u = w.units[e.id];
      if (u?.trip?.kind === 'market' && !u.trip.returning && u.trip.day === e.extra)
        commerce.abort(w, u);
    } else if (e.type === 'freightExpiry') {
      if (w.relations[e.id]?.shipment?.expires === e.extra) commerce.refund(w, e.id);
    } else if (e.type === 'council') councilEvent(w, e);
    else if (e.type === 'fieldRound') {
      const u = combatant(w, e.id);
      if (u?.battle?.token === e.extra && u.battle.next === e.at) fieldRound(w, u);
    } else if (e.type === 'village') {
      const site = w.villages?.[e.id];
      if (site?.generation === e.extra) {
        const h = w.houses[site.owner - 1];
        h.villagePoints = (h.villagePoints || 0) + 1;
        w.revision++;
        later(w, e.at + HOUR, 'village', e.id, e.extra);
      }
    } else if (e.type === 'trainingAssault') {
      // Only the defensive exercise schedules this scripted opponent.
      const foot = w.units[e.id],
        c = w.cities[e.extra];
      if (w.now < w.end && foot && c?.siege?.attacker === foot.owner && distance(foot.k, c.k) === 1) {
        const house = w.houses[foot.owner - 1];
        for (const id of house.units) {
          const shooter = w.units[id],
            weapon = R.units[shooter.type];
          if (
            weapon.rangedStrength &&
            !shooter.due &&
            !engaged(shooter) &&
            !(shooter.reloadUntil > w.now) &&
            distance(shooter.k, c.k) <= (weapon.range || 2) &&
            (assets(w, c.k).length || c.hp > 1)
          )
            command(w, house, { action: 'attack', id, k: c.k });
        }
        if (w.now >= c.siege.ready && !foot.due && !engaged(foot))
          command(w, house, { action: 'move', id: foot.id, k: c.k });
        later(w, w.now + STEP, 'trainingAssault', e.id, e.extra);
      }
    } else if (e.type === 'raid') raidStep(w, e.id);
    else if (e.type === 'agreement') {
      const rel = w.relations[e.id];
      if (!rel?.war && rel?.researchDue === e.at) {
        for (const seat of e.id.split('/').map(Number)) {
          const h = w.houses[seat - 1];
          h.science += Math.round(
            100 *
              (1 +
                (h.policies.includes('Scientific Revolution') ? 0.5 : 0) +
                (hasWonder(w, h, 'Porcelain Tower') ? 0.5 : 0))
          );
          notice(h, 'Совместное исследование завершено');
        }
        delete rel.researchDue;
      }
    } else {
      const u = w.units[e.id];
      if (u && !u.trip && !u.assault && u.due === e.extra) unitEvent(w, u);
    }
  }
  w.now = until;
}
function sight(w, h) {
  // Orders and map reads can check even a million explored lands without copying the atlas.
  if (w.permanentVision) return { has: k => !!h.seen[k] };
  return localSight(w, h);
}
function localSight(w, h) {
  const visible = new Set();
  for (const k of h.villages || []) for (const n of around(k)) visible.add(n);
  for (const id of h.units) {
    const u = w.units[id];
    for (const k of around(u.k, sightRange(u))) visible.add(k);
  }
  for (const c of ownCities(w, h)) {
    for (const k of c.land) for (const n of around(k)) visible.add(n);
    for (const n of around(c.k, 3)) visible.add(n);
  }
  return visible;
}
// Old checkpoints recorded exploration but no date or discovery history for player-built cities.
export function restoreSettlementMemory(w) {
  if (w.settlementMemory) return false;
  for (const h of w.houses) {
    for (const key of Object.keys(h.seen)) {
      const k = Number(key);
      if (freeTown(k)) h.seen[k] = { kind: 'market', name: townName(k) };
      else if (w.combatRules && mineLocation(k)) h.seen[k] = mineMarker;
    }
    for (const event of h.dispatches || []) {
      if (event.kind === 'loss' && h.seen[event.k] && event.text.startsWith('Утрачен город '))
        h.seen[event.k] = { kind: 'city', name: event.text.slice('Утрачен город '.length) };
    }
    for (const k of localSight(w, h)) if (h.seen[k]) surveyPlot(w, h, k);
  }
  w.settlementMemory = true;
  return true;
}
export function command(w, h, order) {
  demand(w.now < w.end, 'Сезон завершён.');
  const { action, id, k, name } = order,
    c = w.cities[id],
    u = w.units[id];
  if (action === 'reserve') return activateReserve(w,h,c,order);
  if (action === 'reland') return reland(w, h);
  demand(!h.defeated, 'Дом разгромлен.');
  if (order.expectedContact !== undefined && (action === 'attack' || action === 'move')) {
    const foe = Number.isSafeInteger(order.expectedContact) && combatant(w, order.expectedContact);
    demand(valid(k) && sight(w, h).has(k) &&
      foe?.k === k && (!foe.owner || atWar(w, h.seat, foe.owner)), 'Противника больше нет на этой земле.');
  }
  const needCity = () => demand(c?.owner === h.seat, 'Выберите свой город.');
  let givenUnitOrder = false;
  const needUnit = () => {
    demand(u?.owner === h.seat, 'Выберите свой отряд.');
    demand(!u.militiaUntil, 'Ополчение остаётся на обороне города.');
    demand(!u.autoExplore || ['stop', 'stopExplore', 'retreat'].includes(action), 'Для ручного приказа остановите авторазведку.');
    givenUnitOrder = true;
  };
  const idle = () => {
    needUnit();
    demand(!u.due && !u.trip && !u.escortFor && !engaged(u), 'Отряд занят.');
  };
  switch (action) {
    case 'observe':
    case 'holdFord':
    case 'fallBack':
    case 'coverSettler': {
      const plan = fieldPlan(w,h,u,action,k);
      demand(order.ward === undefined || order.ward === plan.ward, 'Поселенец сменил позицию.');
      clearDuty(w,u);
      u.duty = {kind:action, k, goal:k, ward:plan.ward, path:plan.path, token:++w.sequence};
      if (action === 'observe') {
        w.lookouts ??= {};
        (w.lookouts[k] ??= {})[h.seat] = u.id;
      }
      dutyStep(w,u,false);
      break;
    }
    case 'endDuty':
      demand(u?.owner === h.seat && u.duty, 'Пост уже снят.');
      clearDuty(w,u);
      if (h.guard?.unit === u.id) standDown(w,h,h.guard.city);
      else u.fort = false;
      break;
    case 'pioneers': {
      needCity();
      demand(pioneerOffer(w,h,c), 'Обоз доступен один раз в первой столице в первые 48 игровых часов, вне осады.');
      const spot = landingSlot(w,h,c,'Settler');
      demand(spot !== undefined, 'Освободите городскую землю для поселенца.');
      h.pioneerId = spawn(w,h,'Settler',spot).id;
      c.prod += 12;
      w.revision++;
      break;
    }
    case 'outfit': {
      needCity();
      demand(canOutfit(w, h, c), 'Экспедицию можно снарядить один раз в столице в первые двое игровых суток после высадки, вне осады.');
      demand(typeof name === 'string' && Object.hasOwn(expeditionOutfits, name), 'Выберите состав экспедиции.');
      const slot = landingSlot(w, h, c, name);
      demand(slot !== undefined, 'Освободите место для отряда в столице или на соседней городской земле.');
      h.expeditionUnit = spawn(w, h, name, slot).id;
      if (name === 'Scout') h.gold += 15;
      h.outfit = name;
      notice(h, 'Снаряжена экспедиция · ' + R.units[name].ru);
      w.revision++;
      break;
    }
    case 'governor':
      needCity();
      demand(name === 'off' || (typeof name === 'string' && Object.hasOwn(governorPlans, name)), 'Выберите поручение наместнику.');
      delete c.skippedProjects;
      if (name === 'off') {
        delete c.governor;
        if (c.governorProject) c.formerGovernorProject = c.governorProject;
        delete c.governorProject;
        standDown(w, h, c.k);
      } else {
        c.governor = c.focus = name;
        govern(w, h, c, improvedResources(w, h));
      }
      break;
    case 'garrison': {
      needCity();
      demand(c.governor, 'Сначала назначьте наместника.');
      if (order.unit === null) {
        demand(h.guard?.city === c.k, 'В этом городе нет подчинённого отряда.');
        standDown(w, h, c.k);
        break;
      }
      const guard = w.units[order.unit];
      demand(Number.isInteger(order.unit) && guard?.owner === h.seat && guard.k === c.k &&
        canGarrison(guard) && !guard.duty, 'Нужен свободный сухопутный боевой отряд в центре города.');
      demand(!h.guard, 'Сначала освободите гарнизонный отряд в другом назначении.');
      delete guard.orderIssue;
      h.guard = { city: c.k, unit: guard.id, wasFortified: guard.fort };
      guard.fort = true;
      break;
    }
    case 'hireCaravan':
      commerce.hire(w, h, id);
      break;
    case 'tract':
    case 'caravan':
    case 'freeCaravan':
      commerce.dispatch(w, h, u, k, action, order.escort ?? 0, order.maxToll, order.terms);
      if (h.guard && (h.guard.unit === order.escort || h.guard.unit === u.id)) delete h.guard;
      break;
    case 'resumeLogistics':
      commerce.resume(w, h, u);
      break;
    case 'transit':
    case 'acceptTransit':
    case 'closeTransit':
    case 'cancelShipment': {
      const other = w.houses[order.seat - 1];
      demand(
        Number.isInteger(order.seat) &&
          other &&
          other !== h &&
          !other.defeated &&
          !atWar(w, h.seat, other.seat),
        'Выберите действующий мирный дом.'
      );
      const key = keyPair(h.seat, other.seat),
        rel = w.relations[key] || { war: false, open: false };
      if (action === 'transit') {
        demand(
          Number.isInteger(order.fee) &&
            order.fee >= 0 &&
            order.fee <= 50 &&
            typeof order.guard === 'boolean',
          'Пошлина должна быть от 0 до 50.'
        );
        (rel.permits ??= {})[h.seat] = { fee: order.fee, escort: order.guard };
      } else if (action === 'acceptTransit') {
        demand(rel.permits?.[other.seat], 'Предложение уже снято.');
        (rel.passes ??= {})[other.seat] = rel.permits[other.seat];
        delete rel.permits[other.seat];
      } else if (action === 'closeTransit') {
        if (rel.permits) delete rel.permits[h.seat];
        if (rel.passes) delete rel.passes[h.seat];
      } else {
        demand(rel.shipment && !rel.shipment.wagon, 'Отмена доступна до отправки груза.');
        commerce.refund(w, key);
      }
      w.relations[key] = rel;
      notice(other, 'Изменены торговые условия с домом ' + h.name);
      break;
    }
    case 'claimCouncil': {
      demand(
        valid(k) && h.seen[k] && neutral(w, k) && (h.minor[k] || 0) >= 60,
        'Для покровительства нужно 60 влияния.'
      );
      const prior = w.councils?.[k];
      demand(
        prior?.patron !== h.seat && prior?.claim?.seat !== h.seat && councilLead(w, k, h),
        'Нужно единоличное первенство и свободная заявка от вашего дома.'
      );
      const c = ((w.councils ??= {})[k] ??= {});
      c.claim = { seat: h.seat, due: w.now + 6 * HOUR };
      later(w, c.claim.due, 'council', k, 'claim');
      break;
    }
    case 'found': {
      idle();
      demand(
        u.type === 'Settler' && canFound(w,u),
        'Для основания нужен поселенец на свободной суше в четырёх переходах от другого города.'
      );
      found(
        w,
        h,
        u.k,
        String(name || 'Гард ' + (h.cities.length + 1))
          .trim()
          .slice(0, 26) || 'Гард'
      );
      kill(w, u);
      break;
    }
    case 'researchPlan': {
      const path = researchPath(h, name);
      demand(path.length, 'Это исследование уже изучено или запланировано.');
      (h.researchQueue ??= []).push(...path);
      nextResearch(h);
      break;
    }
    case 'trimResearch': {
      const line = [h.target, ...(h.researchQueue || [])].filter(Boolean);
      demand(line.includes(name), 'Очередь исследований изменилась.');
      const keep = line.slice(0, line.indexOf(name));
      h.target = keep.shift() || null;
      h.researchQueue = keep;
      break;
    }
    case 'research':
      demand(optionsTech(h).includes(name), 'Сначала изучите предшествующие технологии.');
      h.target = name;
      delete h.researchQueue;
      break;
    case 'moveBuild': {
      needCity();
      checkBuildQueue(c, order.expected);
      const {slot, to} = order;
      demand(Number.isInteger(slot) && Number.isInteger(to) && slot > 0 && to > 0 &&
        slot < c.queue.length && to < c.queue.length && Math.abs(slot - to) === 1,
        'Можно перемещать только ожидающие проекты.');
      [c.queue[slot], c.queue[to]] = [c.queue[to], c.queue[slot]];
      break;
    }
    case 'queue':
      needCity();
      if (order.expected !== undefined) checkBuildQueue(c, order.expected);
      demand(
        c.queue.length < 6 && allowed(w, h, c, name) && (!R.buildings[name] || !c.queue.includes(name)),
        'Проект недоступен.'
      );
      if (!order.append && c.governorProject && c.queue[0] === c.governorProject) {
        c.queue.shift();
        delete c.governorProject;
      }
      c.queue.push(name);
      break;
    case 'cancelBuild':
      needCity();
      if (order.expected !== undefined) checkBuildQueue(c, order.expected);
      demand(
        Number.isInteger(order.slot) && order.slot >= 0 && order.slot < c.queue.length,
        'Проект отсутствует.'
      );
      if (order.slot === 0) delete c.formerGovernorProject;
      if (order.slot === 0 && c.governorProject) {
        (c.skippedProjects ??= []).push(c.governorProject);
        delete c.governorProject;
      }
      c.queue.splice(order.slot, 1);
      break;
    case 'focus':
      needCity();
      demand(['food', 'production', 'gold'].includes(name), 'Неизвестный приоритет.');
      c.focus = name;
      break;
    case 'citizen':
      needCity();
      demand(
        valid(k) && c.land.includes(k) && k !== c.k && climate(w, k) !== 'Mountain',
        'Выберите землю, которую могут обрабатывать жители.'
      );
      if (c.locks.includes(k)) remove(c.locks, k);
      else {
        demand(
          c.locks.length + Object.values(c.specialists).reduce((a, b) => a + b, 0) < c.pop,
          'Сначала освободите другого жителя.'
        );
        c.locks.push(k);
      }
      break;
    case 'specialist': {
      needCity();
      const slots = cityIncome(w, h, c).slots;
      demand(
        Object.hasOwn(slots, name) &&
          Number.isInteger(order.count) &&
          order.count >= 0 &&
          order.count <= slots[name] &&
          Object.entries(c.specialists).reduce(
            (s, [n, v]) => s + (n === name ? 0 : v),
            order.count + c.locks.length
          ) <= c.pop,
        'Нет свободного специалиста.'
      );
      c.specialists[name] = order.count;
      break;
    }
    case 'buyLand':
      needCity();
      demand(
        valid(k) && expand(w, c).includes(k) && h.gold >= 35,
        'Нужны 35 золота и земля у границы, в пределах трёх переходов от города.'
      );
      h.gold -= 35;
      claim(w, c, k);
      w.revision++;
      break;
    case 'hurry': {
      needCity();
      if (order.expected !== undefined) checkBuildQueue(c, order.expected);
      const n = c.queue[0],
        d = R.units[n] || R.buildings[n];
      demand(d && allowed(w, h, c, n) && !d.isWonder && !d.isNationalWonder, 'Выберите обычный проект.');
      const cost = Math.ceil(Math.max(0, d.cost - c.prod) * 2 * (w.crmRules?.hurry ?? w.balance?.hurry ?? 100) / 100);
      demand(h.gold >= cost, 'Недостаточно золота.');
      if (R.units[n])
        demand(
          [c.k, ...neighbours(c.k)].some((k) => freeSlot(w, h, n, k)),
          'Нет места для отряда.'
        );
      h.gold -= cost;
      c.prod = Math.max(c.prod, d.cost);
      complete(w, h, c);
      break;
    }
    case 'autoExplore':
      idle();
      demand(u.type === 'Scout', 'Для авторазведки выберите разведчика.');
      demand(!u.hold && !u.agenda?.length && h.guard?.unit !== u.id, 'Сначала освободите разведчика от текущего поручения.');
      planSurvey(w, h, u);
      break;
    case 'stopExplore':
      needUnit();
      demand(u.autoExplore, 'Авторазведка уже остановлена.');
      stop(u);
      break;
    case 'queueTask': {
      needUnit();
      const p = taskPreview(w, h, u, k);
      demand(order.from === p.from, 'План изменился. Выберите землю заново.');
      const choice = p.choices.find((v) => v.kind === order.kind && v.name === (name ?? undefined));
      demand(choice, 'Приказ недоступен для этой земли.');
      demand(choice.mark === order.mark, 'Цель изменилась. Подтвердите новый приказ.');
      const step = {
        kind: choice.kind,
        k,
        name: choice.name,
        mark: choice.mark,
        ms: choice.ms,
        travel: p.ms || 0,
        from: p.from,
        path: p.path,
        serial: (u.taskSerial || 0) + 1
      };
      u.taskSerial = step.serial;
      (u.agenda ??= []).push(step);
      if (!u.due) runAgenda(w, h, u);
      break;
    }
    case 'resumeTasks': {
      idle();
      demand(u.hold?.steps.length && u.hold.steps[0].serial === order.serial, 'План уже изменён.');
      const steps = u.hold.steps.slice(order.skip ? 1 : 0);
      delete u.hold;
      u.agenda = steps;
      if (steps.length) runAgenda(w, h, u);
      break;
    }
    case 'trimTasks': {
      needUnit();
      const i = u.agenda?.findIndex((v) => v.serial === order.serial) ?? -1;
      demand(i >= 0, 'Приказ уже исполняется или снят.');
      u.agenda.splice(i);
      break;
    }
    case 'move': {
      idle();
      if (sky(u.type)) {
        demand(
          valid(k) &&
            k !== u.k &&
            distance(u.k, k) <= (R.units[u.type].range || 6) * 2 &&
            freeSlot(w, h, u.type, k),
          'Перебазирование возможно на свой аэродром в пределах дальности.'
        );
        startMarch(w, u, [k]);
        break;
      }
      if (w.combatRules && !melee(u) && valid(k) && sight(w, h).has(k)) {
        const enemy = defendingUnit(w, h.seat, k);
        const hostile =
          (enemy && !canTakePrisoner(w, u, enemy)) || (w.cities[k] && w.cities[k].owner !== h.seat);
        demand(
          !hostile && !neutral(w, k) && !isCamp(w, k) && w.barbs[k] === undefined,
          citizen(u) ? 'Мирный отряд не может атаковать.' : 'Для атаки выберите «Выбрать цель обстрела».'
        );
      }
      startMarch(w, u, route(w, h, u, k));
      break;
    }
    case 'marchRoute': {
      idle();
      const legs = planWaypoints(w, h, id, order.stops);
      startMarch(w, u, legs[0].path);
      u.marches = legs.slice(1).map((leg) => leg.path);
      break;
    }
    case 'queueMove': {
      needUnit();
      demand(!u.agenda?.length, 'Добавьте переход через план приказов.');
      const plan = previewOrder(w, h, id, k, 'queueMove');
      demand(plan.from === order.from, 'Маршрут изменился. Выберите точку ещё раз.');
      (u.marches ??= []).push(plan.path);
      break;
    }
    case 'dropWaypoint': {
      needUnit();
      demand(
        u.marches?.length && u.marches.at(-1).at(-1) === k,
        'Эта точка уже отсутствует в конце очереди.'
      );
      u.marches.pop();
      break;
    }
    case 'retreat':
      needUnit();
      retreat(w, u, k);
      break;
    case 'stop':
      needUnit();
      demand(u.battle || !u.pursuers?.length, 'Для выхода из боя используйте отход.');
      commerce.interrupt(w, u);
      if (u.battle) {
        const target = combatant(w, u.battle.target);
        if (target.owner) notice(w.houses[target.owner - 1], 'Противник прекратил атаку');
        cancelAttack(w, u);
      }
      stop(u);
      break;
    case 'fort':
      idle();
      u.fort = !u.fort;
      break;
    case 'pursue': {
      idle();
      const {mark,plan} = pursuitPreview(w,h,u,k);
      demand((mark.id ?? null) === (order.expectedContact ?? null) && (mark.site ?? null) === (order.site ?? null),
        'Цель изменилась. Выберите её снова.');
      u.chase = mark;
      scheduleChase(w,u,plan);
      break;
    }
    case 'attack': {
      idle();
      demand(!u.reloadUntil || w.now >= u.reloadUntil, 'Идёт перезарядка.');
      demand(
        valid(k) &&
          R.units[u.type].rangedStrength &&
          distance(u.k, k) <=
            (R.units[u.type].range || 2) + (u.promotions.includes('Extended Range') ? 1 : 0) &&
          sight(w, h).has(k),
        'Цель вне дальности обстрела.'
      );
      const enemy = assets(w, k).find((v) => v.owner !== h.seat)?.owner || w.cities[k]?.owner;
      demand(
        w.barbs[k] !== undefined || isCamp(w, k) || neutral(w, k) || (enemy && atWar(w, h.seat, enemy)),
        'Выберите противника в состоянии войны.'
      );
      if (w.siteCombat && hostileSite(w, u, k) && !aimedUnit(w, u.owner, k))
        demand(
          (w.cities[k]?.hp ?? w.raids[k]) !== 1,
          'Защита уже сломлена. Для захвата нужен отряд ближнего боя.'
        );
      u.job = 'shot';
      u.aim = k;
      if (w.fieldCombat) u.aimUnit = aimedUnit(w, u.owner, k);
      if (w.siteCombat && w.combatRules) u.aimSite = hostileSite(w, u, k);
      scheduleUnit(w, u, STEP);
      break;
    }
    case 'bombard': {
      needCity();
      const enemy = valid(k) && bombardTarget(w, h, k);
      demand(enemy && distance(c.k, k) <= 2 && c.lastShot <= w.now, 'Обстрел недоступен.');
      const hit = Math.min(enemy.hp, damage(w, 12 + c.pop, power(w, enemy, false, k)));
      if (w.fieldCombat) recordImpact(w, c, enemy, c.k, k, true, hit, 0);
      enemy.hp -= hit;
      if (w.combatRules) {
        const report = c.name + ' обстреливает ' + R.units[enemy.type].ru + ' · урон ' + hit + ' ОЗ';
        notice(h, report);
        notice(w.houses[enemy.owner - 1], report);
      }
      if (enemy.hp <= 0) kill(w, enemy);
      c.lastShot = w.now + HOUR;
      break;
    }
    case 'work':
      idle();
      demand(projects(w, h, u).includes(name), 'Здесь это улучшение недоступно.');
      u.job = name;
      scheduleUnit(w, u, (R.improvements[name].turnsToBuild || 3) * STEP);
      break;
    case 'promote':
      idle();
      demand(u.xp >= 10 && promotions(u).includes(name), 'Повышение недоступно.');
      u.xp -= 10;
      if (name === 'Heal Instantly') u.hp = Math.min(100, u.hp + 50);
      else u.promotions.push(name);
      watch(w, h, u.k, sightRange(u));
      break;
    case 'upgrade': {
      idle();
      const next = R.units[u.type].upgradesTo,
        from = R.units[u.type];
      demand(
        next &&
          ownerAt(w, u.k) === h.seat &&
          has(h.tech, R.units[next].requiredTech) &&
          (!R.units[next].requiredResource ||
            improvedResources(w, h)[R.units[next].requiredResource] > 0),
        'Для перевооружения нужны своя территория, технология и ресурс.'
      );
      const cost = Math.max(10, 2 * (R.units[next].cost - from.cost));
      demand(h.gold >= cost, 'Недостаточно золота.');
      h.gold -= cost;
      u.type = next;
      if (w.combatRules) checkSiegesNear(w, u.k);
      break;
    }
    case 'great': {
      idle();
      const effects = {
        'Great Scientist': ['science', 160],
        'Great Merchant': ['gold', 180],
        'Great Artist': ['culture', 100]
      };
      if (u.type === 'Great Engineer') {
        const city = w.cities[u.k];
        demand(city?.owner === h.seat && city.queue.length, 'Встаньте в свой город с проектом.');
        city.prod += 150;
        complete(w, h, city);
      } else {
        const reward = effects[u.type];
        demand(reward, 'У отряда нет такого действия.');
        h[reward[0]] += reward[1];
      }
      kill(w, u);
      break;
    }
    case 'planPolicy': {
      const path = policyPath(h, name);
      demand(path.length, 'Институт уже выбран или его условия недоступны.');
      (h.policyQueue ??= []).push(...path);
      advancePolicies(w, h);
      break;
    }
    case 'trimPolicy': {
      const index = h.policyQueue?.indexOf(name) ?? -1;
      demand(index >= 0, 'План институтов изменился.');
      h.policyQueue.splice(index);
      break;
    }
    case 'policy': {
      demand(
        optionsPolicy(h).includes(name) && h.culture >= policyPrice(h),
        'Недостаточно культуры или не выполнены условия.'
      );
      adoptPolicy(w, h, name);
      break;
    }
    case 'cancelPantheon':
      demand(h.plannedPantheon, 'Пантеон не запланирован.');
      delete h.plannedPantheon;
      delete h.plannedReligion;
      delete h.plannedEnhancer;
      break;
    case 'planPantheon':
      demand(!h.religion && !h.plannedPantheon && pantheons.includes(name), 'Пантеон недоступен.');
      if (h.faith >= 10) adoptPantheon(w, h, name);
      else h.plannedPantheon = name;
      break;
    case 'pantheon':
      demand(!h.religion && pantheons.includes(name) && h.faith >= 10, 'Пантеон недоступен.');
      adoptPantheon(w, h, name);
      break;
    case 'greatWork': {
      idle();
      const n = {
        'Great Scientist': 'Academy',
        'Great Engineer': 'Manufactory',
        'Great Merchant': 'Customs house',
        'Great Artist': 'Landmark',
        'Great General': 'Citadel',
        'Great Prophet': 'Holy site'
      }[u.type];
      demand(
        n && ownerAt(w, u.k) === h.seat && !w.cities[u.k] && !water(climate(w, u.k)),
        'Для великого улучшения нужен свой участок суши вне города.'
      );
      (w.works[u.k] ??= {}).improvement = n;
      kill(w, u);
      break;
    }
    case 'assemble': {
      idle();
      demand(
        R.units[u.type].uniques?.includes('Spaceship part') && u.k === h.cities[0],
        'Доставьте часть корабля в столицу.'
      );
      h.ship ??= {};
      const limit = u.type === 'SS Booster' ? 3 : 1;
      demand((h.ship[u.type] || 0) < limit, 'Эта часть уже собрана.');
      h.ship[u.type] = (h.ship[u.type] || 0) + 1;
      kill(w, u);
      if (Object.values(h.ship).reduce((a, b) => a + b, 0) === 6) {
        h.future++;
        w.revision++;
        notice(h, 'Космическая экспедиция · 10 очков будущего');
      }
      break;
    }
    case 'cancelReligion':
      if (h.plannedReligion) delete h.plannedEnhancer;
      delete h.plannedReligion;
      break;
    case 'planReligion':
    case 'religion': {
      needCity();
      demand((h.religion || action === 'planReligion' && h.plannedPantheon) && !h.creed && founders.includes(name) && followers.includes(order.follower),
        'Нужен пантеон, свой город и два верования.');
      demand(!h.plannedReligion, 'Основание религии уже запланировано.');
      const plan = {holy:c.k, name:String(order.label || h.name).slice(0,32),
        founder:name, follower:order.follower};
      if (h.religion && h.faith >= 100) foundCreed(h, c, plan);
      else {
        demand(action === 'planReligion', 'Для основания нужно 100 веры.');
        h.plannedReligion = plan;
      }
      break;
    }
    case 'cancelEnhancer':
      delete h.plannedEnhancer;
      break;
    case 'planEnhancer':
      demand((h.creed || h.plannedReligion) && !h.creed?.enhancer && !h.plannedEnhancer &&
        enhancers.includes(name), 'Усиление недоступно.');
      if (h.creed && h.faith >= 150) {
        h.creed.enhancer = name;
        h.faith -= 150;
      } else h.plannedEnhancer = name;
      break;
    case 'enhance':
      demand(
        h.creed && !h.creed.enhancer && enhancers.includes(name) && h.faith >= 150,
        'Для усиления религии нужно 150 веры.'
      );
      h.creed.enhancer = name;
      delete h.plannedEnhancer;
      h.faith -= 150;
      break;
    case 'faithBuy': {
      needCity();
      const price = entry(faithShop(w, h, c), name);
      demand(price && h.faith >= price, 'Покупка за веру недоступна.');
      if (R.buildings[name]) c.buildings.push(name);
      else {
        const before = h.units.length;
        demand(deploy(w, h, c, name), 'Нет места для отряда.');
        const u = w.units[h.units[before]],
          creed = w.houses[c.faithOf - 1].creed;
        if (['Missionary', 'Inquisitor', 'Great Prophet'].includes(name)) {
          u.faithOf = c.faithOf;
          u.charges = name === 'Inquisitor' ? 1 : name === 'Great Prophet' ? 4 : 2;
          if (creed.enhancer === 'Missionary Zeal' && name === 'Missionary') u.charges++;
        }
      }
      h.faith -= price;
      break;
    }
    case 'spread': {
      idle();
      const dest = w.cities[k];
      demand(
        dest &&
          distance(u.k, k) <= 1 &&
          u.faithOf &&
          u.charges > 0 &&
          (['Missionary', 'Great Prophet'].includes(u.type) ||
            (u.type === 'Inquisitor' && dest.owner === h.seat)),
        'Подведите проповедника к городу.'
      );
      demand(dest.faithOf !== u.faithOf, 'Город уже следует этой вере.');
      const previous = dest.faithOf;
      dest.faithOf = u.faithOf;
      const creed = w.houses[u.faithOf - 1].creed;
      if (!creed.cities.includes(k)) {
        creed.cities.push(k);
        if (creed.founder === 'Initiation Rites') w.houses[u.faithOf - 1].gold += 100;
      }
      if (previous && creed.founder === 'Interfaith Dialogue')
        w.houses[u.faithOf - 1].science += 10 * dest.pop;
      if (--u.charges === 0) kill(w, u);
      break;
    }
    case 'envoy': {
      demand(
        valid(k) && h.seen[k] && neutral(w, k) && h.gold >= 50,
        'Нужен известный вольный город и 50 золота.'
      );
      h.gold -= 50;
      h.minor[k] = (h.minor[k] || 0) + (h.policies.includes('Philantropy') ? 25 : 20);
      checkCouncil(w, k);
      notice(h, 'Вольный город принял посольство');
      break;
    }
    case 'patron': {
      idle();
      demand(
        u.type.startsWith('Great ') && valid(k) && neutral(w, k) && distance(k, u.k) <= 1,
        'Подведите великого человека к вольному городу.'
      );
      h.minor[k] = (h.minor[k] || 0) + (h.nation === 'Sweden' ? 90 : 45);
      checkCouncil(w, k);
      kill(w, u);
      break;
    }
    case 'spy': {
      demand(
        h.tech.includes('Printing Press') && valid(k) && h.seen[k] && w.cities[k] && !h.spy,
        'Нужна технология «Печатный пресс», известный город и свободный разведчик.'
      );
      h.spy = { k, due: w.now + 12 * HOUR };
      break;
    }
    case 'pillage': {
      idle();
      const plot = w.works[u.k],
        owner = ownerAt(w, u.k);
      demand(
        !citizen(u) && owner && atWar(w, h.seat, owner) && plot && (plot.improvement || plot.road),
        'Здесь нет вражеского улучшения.'
      );
      delete w.works[u.k];
      h.gold += 15;
      u.hp = Math.min(100, u.hp + 15);
      break;
    }
    case 'trade':
    case 'acceptTrade': {
      const other = w.houses[order.seat - 1];
      demand(
        Number.isInteger(order.seat) &&
          other &&
          !other.defeated &&
          other !== h &&
          !atWar(w, h.seat, other.seat),
        'Выберите дом, с которым заключён мир.'
      );
      const key = keyPair(h.seat, other.seat),
        rel = w.relations[key] || { war: false, open: false };
      if (action === 'trade') {
        demand(!rel.shipment, 'Предыдущий заказ ещё открыт.');
        demand(entry(R.resources, name) && improvedResources(w, h)[name] > 0, 'Нет излишка ресурса.');
        const price = order.price ?? 30;
        demand(
          Number.isInteger(price) && price > 0 && price <= 50000,
          'Введите цену от 1 до 50 000 золота.'
        );
        rel.trade = { seller: h.seat, resource: name, price };
      } else {
        const offer = rel.trade;
        demand(
          offer?.seller === other.seat &&
            h.gold >= (offer.price ?? 30) &&
            improvedResources(w, other)[offer.resource] > 0,
          'Сделка недоступна.'
        );
        if (w.caravanRules) commerce.book(w, other, h, rel, offer);
        else {
          h.gold -= offer.price ?? 30;
          other.gold += offer.price ?? 30;
          const until = w.now + 24 * HOUR;
          for (const [a, b, quantity] of [
            [h, other, 1],
            [other, h, -1]
          ])
            a.deals.push({ resource: offer.resource, quantity, partner: b.seat, until });
        }
        delete rel.trade;
        notice(other, 'Заключена сделка с домом ' + h.name);
      }
      w.relations[key] = rel;
      break;
    }
    case 'agreement': {
      const other = w.houses[order.seat - 1];
      demand(
        Number.isInteger(order.seat) &&
          other &&
          !other.defeated &&
          other !== h &&
          !atWar(w, h.seat, other.seat) &&
          h.tech.includes('Education') &&
          other.tech.includes('Education'),
        'Обоим домам нужны мир и технология «Образование».'
      );
      const key = keyPair(h.seat, other.seat),
        rel = (w.relations[key] ??= { war: false, open: false });
      demand(!rel.researchDue && h.gold >= 50, 'Для договора нужно 50 золота и свободное соглашение.');
      if (rel.researchOffer === other.seat) {
        demand(other.gold >= 50, 'У другого дома недостаточно золота.');
        h.gold -= 50;
        other.gold -= 50;
        delete rel.researchOffer;
        rel.researchDue = w.now + 24 * HOUR;
        later(w, rel.researchDue, 'agreement', key);
      } else {
        rel.researchOffer = h.seat;
        notice(other, 'Научное соглашение от дома ' + h.name);
      }
      break;
    }
    case 'war':
    case 'peace':
    case 'borders':
    case 'gift': {
      const other = w.houses[order.seat - 1];
      demand(
        Number.isInteger(order.seat) && other && !other.defeated && other !== h,
        'Выберите действующий дом.'
      );
      const key = keyPair(h.seat, other.seat),
        rel = w.relations[key] || { war: false, open: false };
      if (action === 'war') {
        for (const [a, b] of [
          [h, other],
          [other, h]
        ])
          if (!a.contactsAtWar.includes(b.seat)) a.contactsAtWar.push(b.seat);
        commerce.refund(w, key);
        delete rel.passes;
        delete rel.permits;
        rel.war = true;
        rel.open = false;
        delete rel.offer;
        delete rel.trade;
        delete rel.researchOffer;
        delete rel.researchDue;
        for (const [a, b] of [
          [h, other],
          [other, h]
        ])
          a.deals = a.deals.filter((d) => d.partner !== b.seat);
        notice(other, h.name + ' объявляет войну');
      } else if (action === 'gift') {
        demand(h.gold >= 25, 'Нужно 25 золота.');
        h.gold -= 25;
        other.gold += 25;
        notice(other, h.name + ' прислал 25 золота');
      } else {
        demand(action === 'peace' ? rel.war : !rel.war, 'Предложение недоступно.');
        if (rel.offer?.seat === other.seat && rel.offer.type === action) {
          if (action === 'peace') {
            rel.war = false;
            for (const id of [...h.units, ...other.units]) {
              const unit = w.units[id];
              const partner = unit.owner === h.seat ? other.seat : h.seat;
              if (unit.assault?.site === partner || unit.aimSite === partner) stop(unit);
              if (unit.battle && [h.seat, other.seat].includes(combatant(w, unit.battle.target).owner))
                cancelAttack(w, unit);
            }
            for (const k of [...h.cities, ...other.cities]) checkSiege(w, w.cities[k]);
            remove(h.contactsAtWar, other.seat);
            remove(other.contactsAtWar, h.seat);
          } else rel.open = true;
          delete rel.offer;
          notice(other, 'Договор принят: ' + h.name);
        } else {
          rel.offer = { seat: h.seat, type: action };
          notice(other, 'Предложение от ' + h.name);
        }
      }
      w.relations[key] = rel;
      for (const side of [h, other]) for (const id of side.units) reportBorder(w, w.units[id]);
      break;
    }
    default:
      throw Error('Неизвестный приказ.');
  }
  if (givenUnitOrder) clearDuty(w,u);
  if (givenUnitOrder && !u.hold) delete u.orderIssue;
  if (givenUnitOrder && !['resumeTasks','queueTask'].includes(action)) delete u.hold;
  if (givenUnitOrder && h.guard?.unit === u.id) delete h.guard;
}
const scoreValues = { city: 10, citizen: 3, technology: 4, wonder: 40, future: 10 };
export function score(w, h) {
  if (h.finalScore) return h.finalScore;
  const cities = ownCities(w, h);
  const breakdown = {
    cities: cities.length * scoreValues.city,
    population: 0,
    land: 0,
    wonders: 0,
    technology: (h.tech.length - (h.relanded ? 1 : 0)) * scoreValues.technology,
    future: h.future * scoreValues.future
  };
  for (const c of cities) {
    breakdown.population += c.pop * scoreValues.citizen;
    breakdown.land += c.dry ?? c.land.filter((k) => !water(climate(w, k))).length;
    breakdown.wonders += c.buildings.filter((n) => R.buildings[n].isWonder).length * scoreValues.wonder;
  }
  const holdings = objects(breakdown).reduce((a, b) => a + b, 0);
  const floor = h.scoreFloor ? h.scoreFloor.total - (h.scoreFloor.breakdown.villages || 0) : 0;
  if (floor > holdings) breakdown.retained = floor - holdings;
  if (h.villagePoints) breakdown.villages = h.villagePoints;
  return { total: Math.max(holdings, floor) + (h.villagePoints || 0), breakdown };
}
const leaderboardCache = new WeakMap();
export function ranks(w) {
  const cached = leaderboardCache.get(w);
  if (cached?.rev === w.revision) return cached.rows;
  const rows = w.houses
    .map((h) => ({ seat: h.seat, name: h.name, ...score(w, h) }))
    .sort((a, b) => b.total - a.total || a.seat - b.seat);
  for (let i = 0; i < rows.length; i++)
    rows[i].rank = i && rows[i - 1].total === rows[i].total ? rows[i - 1].rank : i + 1;
  leaderboardCache.set(w, { rev: w.revision, rows });
  return rows;
}
function rankGoal(w, h, own) {
  if (h.defeated || w.now >= w.end) return null;
  const rows = ranks(w),
    index = rows.findIndex((v) => v.seat === h.seat);
  const ahead = rows.findLast((v) => v.total > own.total);
  const rival = ahead || rows.find((v) => v.total === own.total && v.seat !== h.seat);
  const goals = [];
  const add = (title, raw, action, id) => {
    const gain = Math.max(0, raw - (own.breakdown.retained || 0));
    goals.push({ title, gain, recovery: raw - gain, action, id });
  };
  for (const id of h.units) {
    const u = w.units[id];
    if (u.type !== 'Settler' || u.due || engaged(u) || !canFound(w, u)) continue;
    const dry = around(u.k).filter(
      (k) =>
        w.land[k] === undefined &&
        (!w.fords?.[k] || w.fords[k] === h.seat) &&
        !mineVillage(w, k) &&
        !neutral(w, k) &&
        !isCamp(w, k) &&
        !water(climate(w, k))
    ).length;
    add('Основать город на текущей земле', scoreValues.city + scoreValues.citizen + dry, 'settler', id);
    break;
  }
  if (h.cities.length) {
    const tech = h.target || optionsTech(h)[0];
    if (tech)
      add(
        'Изучить «' + R.tech[tech].ru + '»',
        (h.tech.includes(tech) ? 0 : scoreValues.technology) +
          (tech === 'Future Tech' ? scoreValues.future : 0),
        'science',
        tech
      );
    const c = w.cities[h.cities[0]];
    add('Вырастить жителя в городе ' + c.name, scoreValues.citizen, 'city', c.k);
  }
  if (h.villages?.length)
    goals.push({
      title: 'Удержать рудничный посёлок один игровой час',
      gain: 1,
      action: 'land',
      id: h.villages[0]
    });
  return {
    rank: rows[index]?.rank,
    total: own.total,
    rival: rival && { seat: rival.seat, name: rival.name, total: rival.total },
    gap: rival ? rival.total - own.total + 1 : 0,
    goals
  };
}
function valleySites(w, h) {
  const x = col(h.home) & ~31,
    y = row(h.home) & ~31;
  return [
    [20, 16, 'Переправа', 'Быстрый проход для караванов'],
    [23, 18, 'Вольный рынок', 'Принимает зерно за золото и влияние'],
    [21, 17, 'Рудничный посёлок', 'Железо и очки за удержание']
  ].flatMap(([dx, dy, name, detail]) => {
    const k = tile(x + dx, y + dy);
    return h.seen[k] && (dx !== 23 || neutral(w, k)) && (dx !== 21 || mineVillage(w, k))
      ? [{ k, name, detail }]
      : [];
  });
}
export function overview(w) {
  return {
    number: w.number,
    start: w.start,
    end: w.end,
    now: w.now,
    seed: w.seed,
    count: w.houses.length,
    limit: CAPACITY,
    size: SIZE
  };
}
function cityThreat(w, h, city, visible) {
  for (const k of around(city.k, 3)) {
    if (!visible.has(k)) continue;
    const range = distance(k, city.k);
    if (range <= 2 && raiderAt(w, k)) return { k, label: 'Варвары у города' };
    if (
      assets(w, k).some((u) => {
        const weapon = R.units[u.type];
        return (
          u.owner !== h.seat &&
          !citizen(u) &&
          atWar(w, h.seat, u.owner) &&
          range <=
            (weapon.rangedStrength
              ? (weapon.range || 2) + Number(u.promotions.includes('Extended Range'))
              : 1)
        );
      })
    )
      return { k, label: 'Противник у города' };
  }
  return null;
}

function* contactPlots(w, h) {
  // Early houses have a small map. For large atlases scan occupied positions instead.
  if (h.known <= w.serial) {
    for (const key in h.seen) if (h.seen[key] && (w.stack[key] || w.barbs[key] !== undefined)) yield Number(key);
  } else {
    for (const key in w.stack) if (h.seen[key]) yield Number(key);
    for (const key in w.barbs) if (!w.stack[key] && h.seen[key]) yield Number(key);
  }
}

export function snapshotLeague(w, identity, center, radius = 11) {
  const h = w.houses[w.members[identity] - 1],
    season = overview(w);
  if (!h) return { season, me: null };
  const visible = sight(w, h),
    hex = valid(center) ? center : (h.cities[0] ?? w.units[h.units[0]]?.k ?? h.home);
  const units = h.units.map((id) => {
    const u = w.units[id];
    const { impact, pursuers, battle, marches, surveyTrail, ...data } = u;
    const incoming = pursuers
      ?.map((id) => combatant(w, id))
      .sort((a, b) => a.battle.next - b.battle.next);
    const active = battle || incoming?.[0]?.battle;
    const foe = battle ? combatant(w, battle.target) : incoming?.[0];
    return {
      ...data,
      ...(u.due && activeMarch(u).length ? { itinerary: marchTimeline(w, h, u) } : {}),
      ...(active
        ? {
            combat: {
              attacking: !!battle,
              k: active.k,
              ranged: active.ranged,
              round: active.round,
              last: active.last,
              next: active.next,
              foe: visible.has(foe.k) ? { type: foe.type, hp: foe.hp, raider: !foe.owner } : null,
              ...(incoming
                ? {
                    retreatLoss: retreatLoss(u),
                    exits: u.hp > 1 ? neighbours(u.k).filter((k) => canRetreat(w, u, k)) : []
                  }
                : {})
            }
          }
        : {}),
      ...(u.job === 'recover' ? {ready:harvestAt(h,w.now,100-u.hp,healRate(w,h,u,u.k,true))+1} : {}),
      canGarrison: canGarrison(u) && !u.duty,
      attack: Math.round(power(w, u, true, u.k)),
      defense: Math.round(power(w, u, false, u.k)),
      projects: projects(w, h, u),
      promotionsAvailable: u.xp >= 10 ? promotions(u) : []
    };
  });
  const eras = {};
  const observeEra = (seat) => {
    if (seat && eras[seat] == null) eras[seat] = eraIndex(w.houses[seat - 1]);
    return seat;
  };
  observeEra(h.seat);
  const tiles = [],
    engagements = [],
    impacts = new Map();
  radius = Number.isInteger(radius) ? Math.min(54, Math.max(3, radius)) : 11;
  const nearby =
    h.known < 3 * radius * radius
      ? Object.keys(h.seen)
          .map(Number)
          .filter((k) => distance(k, hex) <= radius)
      : around(hex, radius);
  const plotRules = new Map(ownCities(w, h).map((c) => [c.k, cityPlotRules(w, h, c)]));
  for (const k of nearby) {
    if (!h.seen[k]) continue;
    const n = resourceAt(w, h, k),
      base = {
        k,
        g: climate(w, k),
        n,
        river: worldRiver(w, k),
        ...(w.valleys && valleyFord(k) ? {ford:true} : {}),
        landmark: landmark(k, w.seed),
        v: visible.has(k)
      };
    if (base.v) {
      const c = w.cities[k], band = raiderAt(w, k);
      for (const v of [...assets(w, k), c, band]) {
        const attack = v?.battle || (v?.assault?.waiting ? null : v?.assault);
        if (attack && visible.has(attack.k))
          engagements.push({ from: k, to: attack.k, ranged: attack.ranged });
        const impact = v?.impact;
        if (impact && w.now - impact.at <= STEP && visible.has(impact.from) && visible.has(impact.to))
          impacts.set(impact.seq, impact);
      }
      Object.assign(base, {
        owner: observeEra(ownerAt(w, k)),
        ...(mineVillage(w, k) ? { village: true } : {}),
        c: c
          ? {
              name: c.name,
              hp: c.hp,
              pop: c.pop,
              owner: c.owner,
              defense: cityDefense(c),
              siege: c.siege
            }
          : neutral(w, k)
            ? { name: townName(k), hp: w.raids[k] ?? 85, pop: 2, owner: 0 }
            : null,
        units: assets(w, k).map((u) => ({
          id: u.id,
          owner: observeEra(u.owner),
          type: u.type,
          hp: u.hp,
          ...(u.owner === h.seat && u.reloadUntil > w.now
            ? { reloadStart: u.reloadStart, reloadUntil: u.reloadUntil }
            : {})
        })),
        work: w.works[k],
        ...(band ? { raider: band.hp, raiderId: -band.camp - 1 } : {}),
        camp: isCamp(w, k) ? (w.raids[k] ?? 55) : null,
        ruin: ruin(k, w.seed) && !w.raids[k]
      });
    }
    const rules = plotRules.get(w.land[k]);
    if (base.v && rules?.length) applyPlotRules(base, rules);
    if (!base.v && typeof h.seen[k] === 'object') {
      base.remembered = h.seen[k];
      if (base.remembered.kind === 'market') base.townSite = true;
    }
    if (base.v && neutral(w, k)) base.market = commerce.market(w, h, k);
    tiles.push(base);
  }
  // The reconnaissance roster covers the house's map, independently of the camera.
  const contacts = [], contactHouses = {};
  for (const k of w.permanentVision ? contactPlots(w, h) : visible) {
    for (const id of w.stack[k] || []) {
      const u = w.units[id];
      if (u.owner === h.seat) continue;
      contacts.push({ id, k, owner: u.owner, type: u.type, hp: u.hp });
      contactHouses[u.owner] = w.houses[u.owner - 1].name;
    }
    const band = raiderAt(w, k);
    if (band) contacts.push({ id: -band.camp - 1, k, owner: 0, type: 'Warrior', hp: band.hp });
  }
  const stock = improvedResources(w, h);
  const currentPlots = new Set(tiles.filter((t) => t.v).map((t) => t.k));
  const aid = catchupRates(w,h);
  const cities = ownCities(w, h).map(({ impact, ...c }) => ({
    ...c,
    queue: [...c.queue],
    defense: cityDefense(c),
    threat: cityThreat(w, h, c, visible),
    remotePlots: c.land
      .filter((k) => !currentPlots.has(k))
      .map((k) => economicTile(w, h, k, plotRules.get(c.k))),
    ...(pioneerOffer(w,h,c) ? {pioneers:true} : {}),
    ...(canOutfit(w, h, c) ? { outfits: Object.keys(expeditionOutfits).filter((type) =>
      landingSlot(w, h, c, type) !== undefined) } : {}),
    ...(c.governor && !c.queue.length ? {governorHasProject: governorPlans[c.governor].some(n =>
      !c.skippedProjects?.includes(n) && allowed(w, h, c, n, stock))} : {}),
    ...cityProduction(w, h, c, aid),
    buy: expand(w, c),
    faithShop: faithShop(w, h, c),
    options: [...objects(R.units), ...objects(R.buildings)]
      .filter((d) => allowed(w, h, c, d.name, stock))
      .map((d) => d.name)
  }));
  const fronts = new Set(h.cities.filter((k) => w.cities[k].siege));
  for (const u of units)
    if (melee(u))
      for (const k of neighbours(u.k)) if (w.cities[k]?.siege?.attacker === h.seat) fronts.add(k);
  const { seen, ...info } = h;
  const ownScore = score(w,h);
  return {
    season,
    eras,
    tradeLesson: w.tradeLesson,
    contacts,
    contactHouses,
    me: {
      ...info,
      cities,
      units,
      fronts: [...fronts].map((k) => {
        const c = w.cities[k];
        return { k, name: c.name, owner: c.owner, hp: c.hp, defense: cityDefense(c), siege: c.siege };
      }),
      score: ownScore,
      rankGoal: rankGoal(w,h,ownScore),
      valley: w.valleys ? valleySites(w,h) : [],
      stock,
      rank: ranks(w).find((r) => r.seat === h.seat)?.rank,
      pursuitOrders: true,
      councilPlans: true,
      canPlanReligion: true,
      alliedScience: Object.entries(h.minor || {}).reduce((sum, [k, influence]) =>
        sum + (neutral(w, Number(k)) ? alliedScience(h, influence) : 0), 0),
      research: optionsTech(h),
      policiesAvailable: optionsPolicy(h),
      policyCost: policyPrice(h),
      pantheons: pantheons,
      relations: Object.fromEntries(
        Object.entries(w.relations).filter(([key]) => key.split('/').includes(String(h.seat)))
      )
    },
    tiles,
    impacts: [...impacts.values()],
    engagements,
    center: hex
  };
}

// Produce the same route as the order handler without reserving a tile or changing the clock.
export function previewMove(w, identity, id, k, kind, via = [], escort = 0) {
  const h = w.houses[w.members[identity] - 1];
  if (kind === 'pursue') {
    const u = w.units[id], {mark,plan,ms} = pursuitPreview(w,h,u,k);
    // Use the normal battle forecast from the eventual attack position.
    const from = plan.path.at(-1) ?? u.k;
    const shot = !!R.units[u.type].rangedStrength;
    const forecast = previewOrder(w,h,id,k,shot ? 'shot' : 'move',null,{...u,k:from,reloadUntil:0});
    return {...forecast,path:[...plan.path,k],from:u.k,ms,totalMs:ms,arrival:w.now+ms,combat:true,
      expectedContact:mark.id,site:mark.site,orderLabel:forecast.orderLabel || 'Атаковать',
      message:mark.site ? 'Отряд подойдёт и атакует укрепление.' :
        'Отряд будет следовать за целью, пока она в поле зрения.'};
  }
  if (fieldOrders.includes(kind)) return fieldPlan(w,h,w.units[id],kind,k);
  if (kind === 'task' || kind === 'suggest') {
    const u = w.units[id];
    demand(h && !h.defeated && u?.owner === h.seat, 'Выберите свой отряд.');
    if (kind === 'suggest') return firstTargets(w, h, u);
    const plan = taskPreview(w, h, u, k);
    forecastWork(w, h, k, plan.choices);
    if (plan.choices.some(v => v.mark)) {
      const foe = defendingUnit(w, h.seat, k);
      plan.opponent = foe ? R.units[foe.type].ru : raiderAt(w, k) ? 'Варвары' : w.cities[k]?.name || (neutral(w,k) ? 'Вольный город' : 'Лагерь варваров');
      plan.prisoner = canTakePrisoner(w, u, foe);
    }
    return plan;
  }
  if (logisticsKinds.includes(kind)) return commerce.preview(w, h, w.units[id], k, kind, escort);
  if (via.length) {
    demand(kind === 'move', 'Промежуточные точки доступны для марша.');
    return planWaypoints(w, h, id, [...via, k]).at(-1);
  }
  return previewOrder(w, h, id, k, kind);
}
function planWaypoints(w, h, id, stops) {
  demand(
    Array.isArray(stops) && stops.length > 0 && stops.length <= MAX_WAYPOINTS && stops.every(valid),
    'Выберите от 1 до ' + MAX_WAYPOINTS + ' точек маршрута.'
  );
  const plans = [];
  for (const k of stops) {
    const plan = previewOrder(w, h, id, k, 'move', plans.at(-1));
    plans.push(plan);
  }
  return plans;
}
function previewOrder(w, h, id, k, kind, previousLeg, actor = w.units[id]) {
  let u = actor;
  if (kind === 'retreat') {
    demand(
      u && h && u.owner === h.seat && u.pursuers?.length && u.hp > 1 && canRetreat(w, u, k),
      'Отход на эту землю невозможен.'
    );
    return {
      path: [k],
      ms: 0,
      combat: false,
      orderLabel: 'Отступить',
      message: 'Потери при отходе · ' + retreatLoss(u) + ' ОЗ'
    };
  }
  if (kind === 'bombard') {
    const c = w.cities[id];
    demand(
      h &&
        !h.defeated &&
        c?.owner === h.seat &&
        valid(k) &&
        distance(c.k, k) <= 2 &&
        c.lastShot <= w.now &&
        sight(w, h).has(k),
      'Городской обстрел недоступен.'
    );
    const enemy = bombardTarget(w, h, k);
    demand(enemy, 'Выберите вражеский отряд.');
    const attack = 12 + c.pop,
      defend = power(w, enemy, false, k);
    return {
      path: [k],
      ms: 0,
      combat: true,
      message: R.units[enemy.type].ru,
      battle: {
        attack,
        defend: Math.round(defend),
        hit: Math.min(enemy.hp, damage(w, attack, defend)),
        loss: 0
      }
    };
  }
  demand(
    h &&
      !h.defeated &&
      u?.owner === h.seat &&
      !engaged(u) &&
      valid(k) &&
      (kind === 'queueMove' || !u.due),
    'Выберите свободный отряд и место назначения.'
  );
  demand(!u.autoExplore, 'Для ручного приказа остановите авторазведку.');
  let departure = previousLeg?.arrival ?? w.now;
  if (previousLeg) u = { ...u, k: previousLeg.path.at(-1) };
  const append = kind === 'queueMove';
  if (append) {
    const legs = marchTimeline(w, h, u);
    demand(legs.length, 'Отряд уже завершил марш. Задайте новый маршрут.');
    demand(legs.length < MAX_WAYPOINTS, 'В очереди уже ' + MAX_WAYPOINTS + ' точек.');
    const last = legs.at(-1);
    departure = last.arrival;
    u = { ...u, k: last.path.at(-1) };
    kind = 'move';
  }
  const visible = sight(w, h).has(k),
    enemy = visible && defendingUnit(w, h.seat, k),
    city = visible && w.cities[k],
    wild = visible && (neutral(w, k) || isCamp(w, k) || w.barbs[k] !== undefined),
    hostile = enemy?.owner || (city && city.owner !== h.seat ? city.owner : null),
    combat = !!(wild || hostile);
  if (hostile) demand(atWar(w, h.seat, hostile), 'Для атаки сначала объявите войну в дипломатии.');
  if (combat) demand(!citizen(u), 'Мирный отряд не может атаковать.');
  let path, ms;
  if (kind === 'shot') {
    demand(!u.reloadUntil || w.now >= u.reloadUntil, 'Идёт перезарядка.');
    demand(
      combat &&
        R.units[u.type].rangedStrength &&
        distance(u.k, k) <=
          (R.units[u.type].range || 2) + (u.promotions.includes('Extended Range') ? 1 : 0),
      'Цель вне дальности обстрела.'
    );
    if (w.siteCombat && hostileSite(w, u, k) && !aimedUnit(w, u.owner, k))
      demand(
        (city?.hp ?? w.raids[k]) !== 1,
        'Защита уже сломлена. Для захвата нужен отряд ближнего боя.'
      );
    path = [k];
    ms = STEP;
  } else if (sky(u.type)) {
    demand(
      freeSlot(w, h, u.type, k, u.id) &&
        k !== u.k &&
        distance(u.k, k) <= (R.units[u.type].range || 6) * 2,
      'Выберите свой аэродром в пределах дальности.'
    );
    path = [k];
    ms = STEP;
  } else {
    if (w.combatRules && combat)
      demand(melee(u) || canTakePrisoner(w, u, enemy), 'Для атаки выберите «Выбрать цель обстрела».');
    if (visible && !combat)
      demand(freeSlot(w, h, u.type, k, u.id), 'На этой земле нет места для отряда.');
    path = route(w, h, u, k);
    let at = u.k;
    ms = 0;
    for (const n of path) {
      ms += estimatedStep(w, h, u, at, n);
      at = n;
    }
  }
  const occupying =
    kind === 'move' &&
    melee(u) &&
    visible &&
    mineVillage(w, k) &&
    (!ownerAt(w, k) || atWar(w, h.seat, ownerAt(w, k)));
  const note = combat
    ? ' · ' +
      (enemy
        ? R.units[enemy.type].ru + ' · ' + enemy.hp + ' здоровья'
        : city
          ? city.name + ' · ' + city.hp + ' защиты'
          : neutral(w, k)
            ? 'Вольный город'
            : 'Варвары')
    : '';
  const capture = kind === 'move' && canTakePrisoner(w, u, enemy);
  let battle = null;
  if (combat && !capture) {
    const attack = power(w, u, true, k),
      defend = enemy
        ? power(w, enemy, false, k)
        : w.fieldCombat && raiderAt(w, k)
          ? 7
          : cityDefense(city);
    const waiting =
      city &&
      !enemy &&
      kind !== 'shot' &&
      (!city.siege || city.siege.attacker !== h.seat || departure + ms < city.siege.ready);
    const targetHp =
      enemy?.hp ?? city?.hp ?? w.raiders[w.barbs[k]]?.hp ?? w.raids[k] ?? (isCamp(w, k) ? 55 : 85);
    battle = {
      attack: Math.round(attack),
      defend: Math.round(defend),
      hit: waiting
        ? 0
        : Math.min(
            enemy || w.barbs[k] !== undefined ? targetHp : targetHp - 1,
            enemy && citizen(enemy) && !(w.fieldCombat && prisoner(enemy)) ? 100 : damage(w, attack, defend)
          ),
      loss:
        waiting ||
        kind === 'shot' ||
        (enemy && (citizen(enemy) || (w.fieldCombat && damage(w, attack, defend) >= enemy.hp)))
          ? 0
          : Math.min(u.hp, Math.floor(damage(w, defend, attack) * 0.65))
    };
  }
  return {
    path,
    ms,
    from: u.k,
    arrival: departure + ms,
    totalMs: departure + ms - w.now,
    combat,
    battle,
    fieldDuel: !!(combat && w.fieldCombat && (enemy && !citizen(enemy) || raiderAt(w, k)) && !capture),
    orderLabel: capture
      ? 'Взять в плен'
      : occupying && !enemy
        ? 'Занять поселение'
        : kind === 'move' && city && !enemy && hostile
          ? !city.siege
            ? 'Начать осаду'
            : city.siege.attacker === h.seat && departure + ms >= city.siege.ready
              ? 'Штурмовать'
              : 'Подойти к стенам'
          : null,
    message:
      travelDistance(path.length) + ' · ' +
      Math.ceil(ms / 60000) +
      ' мин' +
      note +
      (w.siteCombat && visible && (kind === 'shot' || melee(u)) && hostileSite(w, u, k)
        ? ' · атака продолжится автоматически'
        : w.fieldCombat && enemy && !citizen(enemy)
          ? ' · бой по раундам'
          : '') +
      (occupying ? ' · рудничный посёлок' : '') +
      (city && hostile && kind !== 'shot' && (!city.siege || departure + ms < city.siege.ready)
        ? ' · ' +
          (city.siege
            ? 'осада продолжается'
            : 'начнётся осада на ' + (isCapital(w.houses[city.owner - 1], city) ? 8 : 2) + ' ч')
        : '')
  };
}

// Authored mid-game position for the local training client. It never takes a seasonal seat.
export function trainingRealm(now, scenario = 'realm') {
  const w = league(now, 1, 33),
    h = enlist(w, 'practice', 'Дом Ясеня', 'Denmark'),
    rival = enlist(w, 'training-rival', 'Дом Ворона', 'Sweden');
  const k = h.home,
    at = (x, y) => tile(col(k) + x, row(k) + y);
  command(w, h, { action: 'found', id: h.units[0], name: 'Хедебю' });
  const capital = w.cities[k];
  capital.pop = 5;
  capital.food = 19;
  capital.buildings.push('Monument');
  if (scenario !== 'scout-city') {
    capital.buildings.push('Granary');
    capital.queue.push('Worker');
    capital.prod = 28;
  }
  capital.buildings.push('Library');
  for (const n of around(k, 2)) claim(w, capital, n);
  Object.assign(h, {
    gold: 142,
    science: 32,
    culture: 36,
    faith: 12,
    happy: 5,
    target: 'Bronze Working'
  });
  h.tech.push('Pottery', 'Mining', 'Archery', 'Animal Husbandry', 'The Wheel', 'Writing');
  h.policies.push('Tradition');
  const port = found(w, h, at(-5, 2), 'Рибе');
  port.pop = 2;
  port.buildings.push('Monument');
  port.queue.push('Scout');
  for (const pos of [
    [-1, 0],
    [-2, 1],
    [-3, 1],
    [-4, 2]
  ])
    w.works[at(...pos)] = { road: 'Road' };
  w.works[at(-1, 0)].improvement = 'Pasture';
  w.works[at(0, 1)] = { improvement: 'Farm' };
  w.works[at(1, 0)] = { improvement: 'Mine' };
  spawn(w, h, 'Worker', at(0, 1));
  spawn(w, h, 'Archer', at(2, 1));
  const scout = spawn(
    w,
    h,
    'Scout',
    around(at(6, -2), 2)
      .filter((n) => distance(n, at(6, -2)) === 2 && openFor(w, h, 'Scout', n))
      .sort((a, b) => distance(a, k) - distance(b, k))[0]
  );
  const other = found(w, rival, at(6, -2), 'Воронья застава');
  for (const id of [...rival.units]) kill(w, w.units[id]);
  other.pop = 3;
  other.buildings.push('Walls');
  spawn(w, rival, 'Warrior', other.k);
  rival.home = other.k;
  watch(w, h, k, 10);
  watch(w, rival, other.k, 4);
  w.relations[keyPair(h.seat, rival.seat)] = { war: true, open: false };
  h.contactsAtWar.push(rival.seat);
  rival.contactsAtWar.push(h.seat);
  if (scenario === 'trade' || scenario === 'valley') {
    w.relations[keyPair(h.seat, rival.seat)] = {
      war: false,
      open: false,
      passes: { [rival.seat]: { fee: 5, escort: true } }
    };
    h.contactsAtWar = [];
    rival.contactsAtWar = [];
    capital.food = 36;
    const market = at(7, 2);
    // A neighbouring house maintains the fast post road. The southern trail is free.
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 1],
      [6, 1],
      [7, 2]
    ]) {
      const road = at(x, y);
      (w.works[road] ??= {}).road = 'Road';
    }
    claim(w, other, scenario === 'valley' ? at(6, 1) : at(4, 0));
    spawn(w, h, 'Caravan', k);
    w.tradeLesson = { market, home: k };
    if (scenario === 'valley') {
      spawn(w,h,'Settler',at(-1,1));
      // Leave this crossing open to a trading agreement or a military decision.
      // Both banks can reach the neutral ford. A toll applies beyond it on the rival bank.
      // Give the exercise a nearby score target as well as a territorial rival.
      other.pop += Math.ceil((score(w,h).total + 2 - score(w,rival).total) / scoreValues.citizen);
    }
  }
  if (['siege', 'defense'].includes(scenario)) {
    const staging = (type, radius) =>
      around(other.k, radius).find(
        (n) =>
          distance(n, other.k) === radius && !w.cities[n] && !isCamp(w, n) && freeSlot(w, h, type, n)
      );
    const infantry = spawn(w, h, 'Swordsman', staging('Swordsman', 1));
    spawn(w, h, 'Catapult', staging('Catapult', 2));
    spawn(w, h, 'Archer', staging('Archer', 2));
    beginSiege(w, infantry, other);
    if (scenario === 'defense') {
      w.members.practice = rival.seat;
      w.members['training-rival'] = h.seat;
      later(w, w.now + STEP, 'trainingAssault', infantry.id, other.k);
    }
  }
  if (scenario === 'skirmish' || scenario === 'withdrawal') {
    const fighter = spawn(w, h, 'Warrior', at(1, 0));
    const escort = spawn(w, rival, 'Warrior', at(2, 0));
    spawn(w, rival, 'Settler', escort.k);
    spawn(w, rival, 'Worker', at(3, 0));
    w.drill = { attacker: fighter.id, defender: escort.id };
    if (scenario === 'withdrawal') {
      w.members.practice = rival.seat;
      w.members['training-rival'] = h.seat;
    }
  }
  notice(h, 'Разведчики нанесли на атлас земли вокруг Хедебю');
  if (scenario === 'scout-city') command(w, h, {action:'autoExplore', id:scout.id});
  w.revision++;
  return w;
}

function councilLead(w, k, h) {
  return (
    !h.defeated &&
    h.minor[k] >= 60 &&
    w.houses.every((other) => other === h || other.defeated || (other.minor[k] || 0) < h.minor[k])
  );
}
function checkCouncil(w, k) {
  const c = w.councils?.[k];
  if (c?.claim && !councilLead(w, k, w.houses[c.claim.seat - 1])) {
    notice(w.houses[c.claim.seat - 1], 'Совет отозвал заявку: первенство утрачено');
    delete c.claim;
  }
}
function councilEvent(w, e) {
  const c = w.councils?.[e.id];
  if (!c) return;
  if (!neutral(w, e.id)) {
    delete w.councils[e.id];
    return;
  }
  if (e.extra === 'claim' && c.claim?.due === e.at) {
    const h = w.houses[c.claim.seat - 1];
    delete c.claim;
    if (!councilLead(w, e.id, h)) return;
    c.patron = h.seat;
    notice(h, 'Совет признал покровительство: ' + townName(e.id));
    if (isCamp(w, campHex(e.id))) {
      c.defenseDue = w.now + 12 * HOUR;
      later(w, c.defenseDue, 'council', e.id, 'defense');
      notice(h, 'Совет просит разгромить ближайший лагерь за 12 часов');
    } else delete c.defenseDue;
  } else if (e.extra === 'defense' && c.defenseDue === e.at) {
    delete c.defenseDue;
    if (c.patron && isCamp(w, campHex(e.id))) {
      const h = w.houses[c.patron - 1];
      h.minor[e.id] = Math.max(0, (h.minor[e.id] || 0) - 20);
      delete c.patron;
      notice(h, 'Совет снял покровительство: лагерь у тракта уцелел');
    }
  }
}
const commerce = createCommerce({
  ownerAt,
  neutral,
  isCamp,
  assets,
  citizen,
  engaged,
  freeSlot,
  place,
  leave,
  spawn,
  later,
  stop,
  notice,
  sight,
  checkCouncil
});
