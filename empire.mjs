import { hexDistance } from './public/terrain.mjs';
import {
  ITEMS,
  FREE,
  FAST_STEP,
  biome,
  idOf,
  same,
  canWork,
  resourceAt,
  improvementFor,
  districtBonus,
  pathTo,
  canTraverse,
  disc,
  annexReason,
  parkCells
} from './public/rules.mjs';
import {
  TECH,
  CIVICS,
  TREES,
  POLICIES,
  GREAT,
  VICTORIES,
  GOVERNORS,
  GOVERNMENTS,
  BELIEFS,
  HOUSES,
  researchPath,
  canStudy,
  targetCost
} from './public/chronicles.mjs';

export const RIVAL = 'house-of-the-elk';
const demand = (ok, message) => {
  if (!ok) throw Error(message);
};
const owned = (w, me) => w.cities.filter((c) => c.owner === me);
const knows = (e, id) => e.known.includes(id);
export const boost = (w, me, key) => {
  const e = w.players[me]?.empire;
  if (e && !e.boosts.includes(key)) e.boosts.push(key);
};
export function prepare(w) {
  if (!w.chronicle)
    for (const c of w.cities) c.charter ??= c.owner === FREE || c.name === 'Вольный борг';
  w.climate ??= { carbon: 0, stage: 0 };
  w.deals ??= [];
  w.sites ??= {};
  w.chronicle ??= { start: w.time, results: [], earlier: [], number: 1 };
  for (const [me, h] of Object.entries(w.players)) {
    if (h.empire) {
      h.empire.governors ??= {};
      h.empire.plans ??= { science: [], culture: [] };
      continue;
    }
    const cities = owned(w, me);
    h.empire = {
      capital: cities[0]?.id ?? null,
      known: [],
      plans: { science: [], culture: [] },
      active: { science: 'writing', culture: 'moot' },
      progress: {},
      boosts: [],
      gold: 12,
      faith: 0,
      patronage: 0,
      tourism: 0,
      works: 0,
      people: 0,
      policies: [],
      routes: [],
      envoys: {},
      relations: {},
      offers: [],
      religion: false,
      milestones: [],
      governors: {},
      mission: null
    };
    for (const c of cities)
      for (const d of c.districts) {
        boost(w, me, d.type);
        if (d.building) boost(w, me, d.building);
      }
    if (w.villages.some((v) => v.owner === me)) boost(w, me, 'village');
  }
}
const syms = (c) => c.structures ?? [];
export const relation = (w, a, b) => w.players[a]?.empire.relations[b] ?? 'neutral';
function inContact(w, me, other) {
  const h = w.players[me];
  return (
    Object.values(h.atlas).some((c) => c.owner === other) ||
    h.empire.offers.includes(other) ||
    Object.hasOwn(h.empire.relations, other) ||
    w.deals.some((d) => (d.buyer === me && d.seller === other) || (d.seller === me && d.buyer === other))
  );
}
export const friends = (w, me) => Object.keys(w.players).filter((k) => relation(w, me, k) === 'peace');
function setRelation(w, a, b, value) {
  if (value === 'war')
    w.deals = w.deals.filter(
      (d) => !((d.seller === a && d.buyer === b) || (d.seller === b && d.buyer === a))
    );
  w.players[a].empire.relations[b] = value;
  w.players[b].empire.relations[a] = value;
  for (const [me, other] of [
    [a, b],
    [b, a]
  ]) {
    const e = w.players[me].empire;
    e.offers = e.offers.filter((k) => k !== other);
    if (value === 'war')
      e.routes = e.routes.filter((r) => w.cities.find((c) => c.id === r.to)?.owner !== other);
  }
}
export function battleDiplomacy(w, a, b) {
  if (a !== b && w.players[a] && w.players[b]) setRelation(w, a, b, 'war');
}
function deposits(w, me) {
  const counts = {};
  for (const c of owned(w, me))
    for (const p of c.plots ?? []) if (p.resource) counts[p.resource] = (counts[p.resource] ?? 0) + 1;
  return counts;
}
function holdings(w, me) {
  const counts = deposits(w, me);
  for (const d of w.deals)
    if (d.status === 'active' && d.expires > w.time) {
      if (d.seller === me) counts[d.resource] = (counts[d.resource] ?? 0) - 1;
      if (d.buyer === me) counts[d.resource] = (counts[d.resource] ?? 0) + 1;
    }
  return counts;
}
const THRESHOLDS = [35, 90, 180];
export function carbonRate(w) {
  return w.cities.filter(
    (c) =>
      w.players[c.owner]?.empire?.known.includes('power') &&
      syms(c).includes('factory') &&
      !syms(c).includes('wind')
  ).length;
}
export function climateDeadline(w, rate) {
  const target = THRESHOLDS[w.climate.stage];
  if (!target || !rate) return Infinity;
  return w.time + Math.max(1, Math.ceil(((target - w.climate.carbon) * w.step) / rate));
}
export function updateClimate(w, rate, ticks, log) {
  w.climate.carbon = Math.min(180, w.climate.carbon + ticks * rate);
  while (w.climate.stage < 3 && w.climate.carbon + 1e-8 >= THRESHOLDS[w.climate.stage]) {
    w.climate.stage++;
    for (const id of Object.keys(w.players))
      log(
        w,
        id,
        'Уровень моря повысился. Потери пищи в незащищённых прибрежных городах: ' +
          w.climate.stage +
          ' за шаг.'
      );
  }
}
function governor(w, c) {
  return Object.entries(w.players[c.owner]?.empire?.governors ?? {}).find(
    ([, g]) => g.city === c.id && g.starts <= w.time
  )?.[0];
}
export function civicLife(w, c) {
  const stock = holdings(w, c.owner),
    luxuries = new Set(['amber', 'fur'].filter((k) => stock[k] > 0));
  const amenities = luxuries.size + (c.park?.length ? 1 : 0) + ((c.festivalUntil ?? 0) > w.time ? 2 : 0);
  const satisfaction = amenities - Math.max(0, Math.floor((c.pop - 3) / 3));
  const g = governor(w, c),
    loyalty = c.loyalty ?? 100;
  // A captured town needs a garrison or a political appointment to hold out against nearby populations.
  let pressure = 0;
  if (c.occupied) {
    const rivals = w.cities.filter(
      (t) => t.owner !== c.owner && t.owner !== FREE && hexDistance(t, c) <= 12
    );
    pressure =
      1 -
      Math.min(
        4,
        rivals.reduce((n, t) => n + t.pop / 2, 0)
      ) +
      (w.units.some((u) => same(u, c) && u.owner === c.owner && ITEMS[u.type].hit) ? 3 : 0);
    pressure += g === 'marshal' ? 5 : g ? 2 : 0;
    pressure += Math.max(-1, Math.min(2, satisfaction));
  }
  const flood =
    w.climate.stage &&
    !syms(c).includes('barrier') &&
    disc(c, 2).some((p) => biome(p, w.seed) === 'water')
      ? w.climate.stage
      : 0;
  return { amenities, satisfaction, governor: g, loyalty, pressure, flood };
}
function liveRoute(w, me, r) {
  const from = w.cities.find((c) => c.id === r.from),
    to = w.cities.find((c) => c.id === r.to);
  return from?.owner === me && to && relation(w, me, to.owner) !== 'war';
}
export function tradeLimit(w, me) {
  return 1 + owned(w, me).filter((c) => c.districts.some((d) => d.type === 'harbor')).length;
}
const assignedRoutes = (w, me) =>
  w.players[me].empire.routes.filter((r) => liveRoute(w, me, r)).slice(0, tradeLimit(w, me));
const activeRoutes = (w, me) => assignedRoutes(w, me).filter((r) => !r.arrives || r.arrives <= w.time);
export function cityMods(w, c) {
  const e = w.players[c.owner]?.empire;
  if (!e) return {};
  const routes = activeRoutes(w, c.owner).filter((r) => r.from === c.id).length,
    structures = syms(c),
    life = civicLife(w, c);
  const grain =
    c.id === e.capital
      ? w.deals
          .filter((d) => d.status === 'active' && d.resource === 'grain' && d.expires > w.time)
          .reduce((n, d) => n + Number(d.buyer === c.owner) - Number(d.seller === c.owner), 0)
      : 0;
  return {
    life,
    food:
      grain -
      life.flood +
      (e.belief === 'hearth' && c.creed === c.owner ? 2 : 0) +
      (e.policies.includes('harvest') ? 2 : 0) +
      routes +
      (life.governor === 'steward' ? 2 : 0) +
      Math.max(-1, Math.min(2, life.satisfaction)),
    work:
      (e.origin === 'anvil' ? 2 * (c.plots ?? []).filter((p) => p.type === 'mine').length : 0) +
      (e.government === 'crown' &&
      w.units.some((u) => same(u, c) && u.owner === c.owner && ITEMS[u.type].hit)
        ? 2
        : 0) +
      (e.policies.includes('craft') ? 2 : 0) +
      (life.governor === 'steward' ? 2 : 0) +
      (structures.includes('factory') ? (knows(e, 'power') ? 8 : 4) : 0) +
      (structures.includes('rail') && routes ? 3 : 0)
  };
}
export function yields(w, me) {
  const e = w.players[me].empire,
    cities = owned(w, me),
    routes = activeRoutes(w, me);
  const rates = { science: 0, culture: 0, faith: 0, gold: 0, patronage: 0, tourism: 0 };
  for (const c of cities) {
    rates.science += 1 + c.pop + (e.policies.includes('scholars') ? 2 : 0);
    rates.culture +=
      (e.origin === 'song' ? 1 : 0) + 1 + Math.floor(c.pop / 2) + (e.government === 'council' ? 1 : 0);
    rates.gold += 1 + c.pop / 2;
    if (governor(w, c) === 'sage') {
      rates.science += 4;
      rates.culture += 2;
    }
    rates.faith += e.policies.includes('pilgrimage') ? 2 : 0;
    for (const d of c.districts) {
      const def = ITEMS[d.type],
        b = ITEMS[d.building];
      if (def.stat in rates) rates[def.stat] += 1 + districtBonus(d.type, d, w.seed, c.districts);
      if (b && b.stat in rates) {
        rates[b.stat] += b.amount;
        rates.patronage++;
      }
      if (d.type === 'market' || d.type === 'harbor') rates.gold += 2;
      if (d.building === 'library' && knows(e, 'press')) {
        rates.science += 3;
        rates.culture += 2;
      }
    }
    for (const p of c.plots ?? []) if (p.resource === 'amber' || p.resource === 'fur') rates.gold += 2;
    if (c.park?.length) {
      rates.culture += 2;
      rates.tourism += 3;
    }
    rates.tourism += 2 * (c.relics ?? 0);
    rates.culture += c.relics ?? 0;
    for (const id of syms(c)) {
      if (id === 'stones') {
        rates.faith += 4;
        rates.culture += 2;
      }
      if (id === 'observatory') {
        rates.science += 7;
        rates.patronage += 2;
      }
      if (id === 'longhall') {
        rates.culture += 5;
        rates.tourism += 3;
      }
      if (id === 'radio') {
        rates.culture += 3;
        rates.tourism += 2;
      }
    }
  }
  for (const route of routes) {
    const to = w.cities.find((c) => c.id === route.to);
    if (e.government === 'republic') {
      rates.gold += 2;
      rates.science++;
    }
    rates.gold += (to.owner === me ? 2 : 4) + (e.policies.includes('caravan') ? 3 : 0);
    if (to.owner !== me) {
      if (e.origin === 'coast') rates.gold += 2;
      rates.culture++;
      rates.tourism += e.works ? 1 : 0;
    }
  }
  if (cities.length) {
    const believers = w.cities.filter((c) => c.creed === me).length;
    if (e.belief === 'tithe') rates.gold += 2 * believers;
    if (e.belief === 'script') rates.science += 2 * believers;
    if (knows(e, 'saga')) rates.patronage += 1 + (e.policies.includes('patron') ? 2 : 0);
    rates.tourism += e.works * ((knows(e, 'broadcast') ? 2 : 1) + (e.origin === 'song' ? 1 : 0));
  }
  return rates;
}
export function deadline(w, me, r) {
  const e = w.players[me].empire;
  let next = Infinity;
  for (const g of Object.values(e.governors)) if (g.starts > w.time) next = Math.min(next, g.starts);
  for (const d of w.deals) if (d.seller === me && d.expires > w.time) next = Math.min(next, d.expires);
  for (const r of assignedRoutes(w, me)) if (r.arrives > w.time) next = Math.min(next, r.arrives);
  if (e.mission) next = Math.min(next, Math.max(w.time + 1, e.mission.due));
  for (const c of owned(w, me)) if (c.festivalUntil > w.time) next = Math.min(next, c.festivalUntil);
  const until = (remaining, rate) => w.time + Math.max(1, Math.ceil((remaining * w.step) / rate));
  for (const track of Object.keys(TREES)) {
    const id = e.active[track];
    if (id && r[track])
      next = Math.min(next, until(targetCost(e, id) - (e.progress[id] ?? 0), r[track]));
  }
  if (knows(e, 'broadcast') && e.works >= 3 && e.tourism < 120 && r.tourism)
    next = Math.min(next, until(120 - e.tourism, r.tourism));
  return next;
}
export function accrue(w, me, r, ticks) {
  const e = w.players[me].empire;
  for (const track of Object.keys(TREES)) {
    const id = e.active[track];
    if (id) e.progress[id] = Math.min(targetCost(e, id), (e.progress[id] ?? 0) + ticks * r[track]);
  }
  for (const [kind, cap] of Object.entries({ gold: 1000, faith: 600, patronage: 500, tourism: 10000 }))
    e[kind] = Math.min(cap, e[kind] + r[kind] * ticks);
}
export function learn(w, me, log) {
  const e = w.players[me].empire;
  for (const [track, tree] of Object.entries(TREES)) {
    const id = e.active[track];
    if (!id || (e.progress[id] ?? 0) + 1e-8 < targetCost(e, id)) continue;
    e.known.push(id);
    e.active[track] = e.plans[track].shift() ?? null;
    delete e.progress[id];
    if (id === 'sail') for (const u of w.units) if (u.owner === me) u.embark = true;
    log(
      w,
      me,
      'Завершено открытие «' +
        tree[id].name +
        '». ' +
        (e.active[track]
          ? 'Следом изучается «' + tree[e.active[track]].name + '».'
          : 'Выберите следующее направление.')
    );
  }
}
function suzerain(w, c) {
  if (c.owner !== FREE) return null;
  const ranking = Object.entries(w.players)
    .map(([id, h]) => [id, h.empire.envoys[c.id] ?? 0])
    .sort((a, b) => b[1] - a[1]);
  return ranking[0]?.[1] >= 3 && ranking[0][1] > (ranking[1]?.[1] ?? 0) ? ranking[0][0] : null;
}
function goals(w, me) {
  const e = w.players[me].empire,
    homes = Object.values(w.players)
      .map((h) => h.empire.capital)
      .filter(Boolean);
  const capitals = homes.filter((id) => w.cities.some((c) => c.id === id && c.owner === me)).length;
  const living = Object.keys(w.players).filter((id) => owned(w, id).length),
    converted = living.filter((id) => {
      const cities = owned(w, id);
      return cities.filter((c) => c.creed === me).length > cities.length / 2;
    }).length;
  return {
    capitals,
    totalCapitals: homes.length,
    converted,
    living: living.length,
    allies: w.cities.filter((c) => suzerain(w, c) === me).length,
    works: e.works,
    tourism: Math.floor(e.tourism)
  };
}
function addResult(w, me, kind, log) {
  if (
    w.chronicle.results.some((r) => r.me === me) ||
    (w.step === FAST_STEP && w.chronicle.results.length)
  )
    return;
  const row = { me, name: w.players[me].name, kind, time: w.time };
  w.chronicle.results.push(row);
  for (const id of Object.keys(w.players))
    log(w, id, 'Летопись: ' + row.name + ' одержал победу («' + VICTORIES[kind] + '»).');
}
export function score(w, log) {
  const points = ([id, h]) =>
    owned(w, id).reduce((n, c) => n + 8 + c.pop + c.districts.length * 2 + syms(c).length * 3, 0) +
    h.empire.known.length * 4 +
    h.empire.works * 4 +
    (h.empire.religion ? 5 : 0);
  const ranked = Object.entries(w.players).sort(
    (a, b) => points(b) - points(a) || a[0].localeCompare(b[0])
  );
  addResult(w, ranked[0][0], 'score', log);
}
export function winners(w, log) {
  if (w.chronicle.rules === 'points') return;
  for (const [me, h] of Object.entries(w.players)) {
    if (w.chronicle.results.some((r) => r.me === me)) continue;
    const e = h.empire,
      g = goals(w, me);
    let kind;
    if (e.milestones.includes('expedition')) kind = 'science';
    else if (e.milestones.includes('mandate')) kind = 'diplomacy';
    else if (g.totalCapitals >= 2 && g.capitals === g.totalCapitals) kind = 'domination';
    else if (e.religion && g.living >= 2 && g.converted === g.living) kind = 'faith';
    else if (knows(e, 'broadcast') && g.works >= 3 && e.tourism + 1e-8 >= 120) kind = 'culture';
    if (kind) addResult(w, me, kind, log);
  }
}
export function restriction(w, c, type) {
  const it = ITEMS[type],
    e = w.players[c.owner].empire;
  if (it.need && !knows(e, it.need))
    return 'Нужно открытие «' + (TECH[it.need] ?? CIVICS[it.need]).name + '».';
  if (type === 'speaker' && !e.religion) return 'Сначала основайте веру.';
  if (it.baseDistrict && !c.districts.some((d) => d.type === it.baseDistrict))
    return 'Нужен ' + ITEMS[it.baseDistrict].name.toLowerCase() + '.';
  if (
    type === 'repairs' &&
    ((c.wall ?? 12) >= 12 || c.lastSiege + 2 * w.step > w.time || c.queue.some((j) => j.type === type))
  )
    return 'Стены целы, уже ремонтируются или ещё под обстрелом.';
  if (it.facility && !syms(c).includes(it.facility))
    return 'Нужен ' + ITEMS[it.facility].name.toLowerCase() + '.';
  if (type === 'expedition' && !e.milestones.includes('satellite')) return 'Сначала запустите спутник.';
  if (type === 'exhibit' && !e.works) return 'Сначала пригласите скальда.';
  if (type === 'congress' && goals(w, c.owner).allies < 2) return 'Нужна поддержка двух вольных боргов.';
  if (it.wonder && w.cities.some((t) => syms(t).includes(type))) return 'Чудо света уже построено.';
  if (
    it.national &&
    (e.milestones.includes(type) || owned(w, c.owner).some((t) => t.queue.some((j) => j.type === type)))
  )
    return 'Проект уже начат или завершён.';
  if ((it.wonder || it.structure) && (syms(c).includes(type) || c.queue.some((j) => j.type === type)))
    return 'Проект уже заложен.';
  return '';
}
export function finishProject(w, c, type, log) {
  const e = w.players[c.owner].empire,
    it = ITEMS[type];
  if (type === 'walls' || type === 'repairs') c.wall = 12;
  if (it.structure || it.wonder) (c.structures ??= []).push(type);
  if (it.wonder) {
    for (const other of w.cities) {
      if (other === c) continue;
      for (const j of other.queue.filter((j) => j.type === type)) {
        const rival = w.players[other.owner].empire;
        rival.gold = Math.min(1000, rival.gold + j.done);
        log(
          w,
          other.owner,
          'Другой город завершил чудо «' + it.name + '». Вложенный труд переведён в серебро.'
        );
      }
      other.queue = other.queue.filter((j) => j.type !== type);
    }
  }
  if (it.national) e.milestones.push(type);
  if (type === 'exhibit') e.tourism += 18;
  if (type === 'congress') {
    if (goals(w, c.owner).allies >= 2) e.milestones.push('mandate');
    else log(w, c.owner, 'Конгресс отклонил кандидатуру. Верните большинство послов в двух боргах.');
  }
  boost(w, c.owner, type);
}
const knownCity = (w, me, id) => w.players[me].atlas[id] && w.cities.find((c) => c.id === id);
const pay = (e, key, amount) => {
  demand(
    e[key] + 1e-8 >= amount,
    'Недостаточно ' + { gold: 'серебра', faith: 'веры', patronage: 'покровительства' }[key] + '.'
  );
  e[key] = Math.max(0, e[key] - amount);
};
export function empireOrder(w, me, o, log, visible) {
  const e = w.players[me].empire,
    c = w.cities.find((t) => t.id === o.city && t.owner === me);
  switch (o.action) {
    case 'sell': {
      demand(
        knows(e, 'guild') &&
          w.players[o.to] &&
          o.to !== me &&
          inContact(w, me, o.to) &&
          relation(w, me, o.to) !== 'war',
        'Нужен контакт с торговым партнёром и купеческие гильдии.'
      );
      const stock = deposits(w, me);
      demand(
        (stock[o.key] ?? 0) >
          w.deals.filter((d) => d.seller === me && d.resource === o.key && d.expires > w.time).length,
        'Свободного месторождения нет.'
      );
      const deal = {
        id: 'd' + w.next++,
        seller: me,
        buyer: o.to,
        resource: o.key,
        price: 24,
        status: 'offer',
        expires: w.time + 8 * w.step
      };
      w.deals.push(deal);
      if (o.to === RIVAL && w.step === FAST_STEP && w.players[RIVAL].empire.gold >= 24)
        empireOrder(w, RIVAL, { action: 'acceptDeal', key: deal.id }, log, visible);
      break;
    }
    case 'declineDeal':
    case 'acceptDeal': {
      const d = w.deals.find(
        (d) =>
          d.id === o.key &&
          d.status === 'offer' &&
          d.expires > w.time &&
          (d.buyer === me || d.seller === me)
      );
      demand(d, 'Предложение уже закрыто.');
      if (o.action === 'declineDeal') {
        w.deals = w.deals.filter((t) => t !== d);
        break;
      }
      demand(
        d.buyer === me &&
          relation(w, me, d.seller) !== 'war' &&
          (deposits(w, d.seller)[d.resource] ?? 0) >
            w.deals.filter(
              (t) => t.seller === d.seller && t.status === 'active' && t.resource === d.resource
            ).length,
        'Поставки недоступны.'
      );
      pay(e, 'gold', d.price);
      w.players[d.seller].empire.gold = Math.min(1000, w.players[d.seller].empire.gold + d.price);
      d.status = 'active';
      d.expires = w.time + 20 * w.step;
      log(w, d.seller, 'Договор поставок принят. Получено 24 серебра.');
      break;
    }
    case 'annex': {
      demand(c && knows(e, 'moot'), 'Нужен Народный тинг.');
      const why = annexReason(c, o.at, { ...w, seen: Object.keys(w.players[me].seen) });
      demand(!why, why);
      pay(e, 'gold', 15 + 7 * (c.claims?.length ?? 0));
      (c.claims ??= []).push({ x: o.at.x, y: o.at.y });
      break;
    }
    case 'park': {
      demand(c && knows(e, 'charter'), 'Нужны Городские вольности.');
      const land = parkCells(c, o.at, w.seed);
      demand(land.length === 3, 'Выберите три соседних свободных природных гекса в пределах города.');
      pay(e, 'faith', 40);
      c.park = land.map((p) => ({ x: p.x, y: p.y }));
      c.pins = c.pins.filter((t) => !land.some((p) => same(p, t)));
      break;
    }
    case 'excavate': {
      const u = w.units.find((t) => t.id === o.unit && t.owner === me),
        museum = owned(w, me).find((c) => syms(c).includes('museum') && (c.relics ?? 0) < 3);
      demand(
        u?.type === 'builder' &&
          !u.due &&
          !(u.ready > w.time) &&
          w.sites[idOf(u)] &&
          !w.sites[idOf(u)].excavated &&
          museum,
        'Нужен строитель на месте сражения и свободное место в музее.'
      );
      w.sites[idOf(u)].excavated = true;
      museum.relics = (museum.relics ?? 0) + 1;
      u.charges--;
      u.ready = w.time + w.step;
      if (!u.charges) w.units = w.units.filter((t) => t !== u);
      log(w, me, 'Реликвия доставлена в город ' + museum.name + '.');
      break;
    }
    case 'shootCity': {
      const u = w.units.find((t) => t.id === o.unit && t.owner === me),
        city = w.cities.find((t) => t.id === o.to);
      demand(
        u &&
          ITEMS[u.type].range &&
          !u.due &&
          !(u.ready > w.time) &&
          city &&
          city.owner !== me &&
          visible().has(idOf(city)) &&
          hexDistance(u, city) <= ITEMS[u.type].range &&
          relation(w, me, city.owner) !== 'peace' &&
          syms(city).includes('walls') &&
          (city.wall ?? 12) > 0,
        'Нужны видимые вражеские стены в радиусе огня.'
      );
      if (u.type === 'wing') {
        demand(
          owned(w, me).some((c) => same(c, u)),
          'Для вылета нужна база.'
        );
        pay(e, 'gold', 8);
      }
      battleDiplomacy(w, me, city.owner);
      city.wall = Math.max(0, (city.wall ?? 12) - ITEMS[u.type].shot);
      city.lastSiege = w.time;
      u.ready = w.time + w.step * (u.type === 'wing' ? 2 : 1);
      log(
        w,
        city.owner,
        'Обстрел стен города ' + city.name + '. Осталось прочности: ' + city.wall + '.'
      );
      break;
    }
    case 'appoint': {
      demand(
        c && Object.hasOwn(GOVERNORS, o.key) && knows(e, 'law'),
        'Для назначения нужен свой город и Свод законов.'
      );
      const seats = knows(e, 'charter') ? 2 : 1;
      demand(!e.governors[o.key] || e.governors[o.key].city !== c.id, 'Губернатор уже назначен.');
      const next = Object.fromEntries(
        Object.entries(e.governors).filter(
          ([k, g]) => k !== o.key && g.city !== c.id && owned(w, me).some((t) => t.id === g.city)
        )
      );
      demand(
        Object.keys(next).length < seats,
        'Все назначения заняты. Выберите действующего губернатора или город с губернатором.'
      );
      e.governors = { ...next, [o.key]: { city: c.id, starts: w.time + 2 * w.step } };
      break;
    }
    case 'festival': {
      demand(c && !(c.festivalUntil > w.time), 'В городе уже идёт праздник.');
      pay(e, 'gold', 18);
      c.festivalUntil = w.time + 12 * w.step;
      break;
    }
    case 'spy': {
      const to = knownCity(w, me, o.to);
      demand(
        knows(e, 'press') &&
          !e.mission &&
          to &&
          w.players[to.owner] &&
          to.owner !== me &&
          ['steal', 'sabotage'].includes(o.key),
        'Нужны печатный станок, свободный агент и известный чужой город.'
      );
      pay(e, 'gold', 14);
      e.mission = { city: to.id, target: to.owner, kind: o.key, due: w.time + 4 * w.step };
      break;
    }
    case 'liberate': {
      demand(c?.charter && c.owner === me, 'Освободить можно ранее захваченный вольный борг.');
      c.owner = FREE;
      c.queue = [];
      c.food = 0;
      c.occupied = false;
      c.loyalty = 100;
      e.envoys[c.id] = Math.max(3, e.envoys[c.id] ?? 0);
      for (const h of Object.values(w.players))
        if (h.atlas[c.id] && h === w.players[me]) h.atlas[c.id].owner = FREE;
      log(w, me, c.name + ' снова стал вольным боргом.');
      break;
    }
    case 'heritage': {
      demand(!e.origin && Object.hasOwn(HOUSES, o.key), 'Традиция уже избрана.');
      e.origin = o.key;
      if (o.key === 'coast')
        for (const u of w.units)
          if (u.owner === me && ['scout', 'settler'].includes(u.type)) u.embark = true;
      break;
    }
    case 'government': {
      demand(
        knows(e, 'law') && Object.hasOwn(GOVERNMENTS, o.key) && e.government !== o.key,
        'Форма правления пока недоступна.'
      );
      demand(!(e.reformAfter > w.time), 'После реформы должно пройти восемь шагов.');
      e.government = o.key;
      e.reformAfter = w.time + 8 * w.step;
      break;
    }
    case 'belief': {
      demand(
        e.religion && !e.belief && Object.hasOwn(BELIEFS, o.key),
        'Учение выбирают один раз после основания веры.'
      );
      e.belief = o.key;
      break;
    }
    case 'plan': {
      demand(Object.hasOwn(TREES, o.track), 'Неизвестная область исследований.');
      const path = researchPath(e, o.track, o.key);
      demand(path.length, 'Цель уже изучена или недоступна.');
      e.active[o.track] = path.shift();
      e.plans[o.track] = path;
      break;
    }
    case 'study': {
      const tree = TREES[o.track];
      demand(
        Object.hasOwn(TREES, o.track) && Object.hasOwn(tree, o.key) && canStudy(e, o.key),
        'Открытие пока недоступно.'
      );
      e.active[o.track] = o.key;
      e.plans[o.track] = [];
      break;
    }
    case 'policy': {
      demand(Object.hasOwn(POLICIES, o.key) && knows(e, POLICIES[o.key].need), 'Курс пока закрыт.');
      if (e.policies.includes(o.key)) e.policies = e.policies.filter((k) => k !== o.key);
      else {
        demand(e.policies.length < (knows(e, 'law') ? 2 : 1), 'Освободите ячейку курса.');
        e.policies.push(o.key);
      }
      break;
    }
    case 'trade': {
      const to = knownCity(w, me, o.to);
      demand(
        c && to && to !== c && hexDistance(c, to) <= 32,
        'Нужен известный город в пределах 32 гексов.'
      );
      demand(to.owner === FREE || to.owner === me || knows(e, 'guild'), 'Нужны купеческие гильдии.');
      demand(relation(w, me, to.owner) !== 'war', 'Торговля во время войны закрыта.');
      const routes = assignedRoutes(w, me);
      demand(
        routes.length < tradeLimit(w, me) && !routes.some((r) => r.from === c.id && r.to === to.id),
        'Нет свободного торгового пути.'
      );
      const path = pathTo(c, to, (p) => canTraverse({ embark: knows(e, 'sail') }, biome(p, w.seed)));
      demand(path, 'Дорога для каравана не найдена. Морской путь открывает кораблестроение.');
      pay(e, 'gold', 8);
      e.routes = [
        ...routes,
        { from: c.id, to: to.id, arrives: w.time + path.length * w.step, length: path.length }
      ];
      boost(w, me, 'trade');
      break;
    }
    case 'recall':
      e.routes = e.routes.filter((r) => r.from !== o.city || r.to !== o.to);
      break;
    case 'envoy': {
      const to = knownCity(w, me, o.to);
      demand(
        to?.owner === FREE && knows(e, 'law'),
        'Послы доступны в вольных боргах после Свода законов.'
      );
      const count = e.envoys[to.id] ?? 0;
      pay(e, 'gold', 18 + count * 5);
      e.envoys[to.id] = count + 1;
      boost(w, me, 'envoy');
      break;
    }
    case 'relation': {
      const other = o.to;
      demand(other !== me && w.players[other] && inContact(w, me, other), 'Нет контакта с этим домом.');
      demand(['war', 'offer', 'accept'].includes(o.key), 'Неизвестное предложение.');
      if (o.key === 'war') setRelation(w, me, other, 'war');
      else if (o.key === 'accept') {
        demand(e.offers.includes(other), 'Предложения мира нет.');
        setRelation(w, me, other, 'peace');
      } else if (other === RIVAL && w.step === FAST_STEP) {
        pay(e, 'gold', 10);
        setRelation(w, me, other, 'peace');
      } else {
        const offers = w.players[other].empire.offers;
        if (!offers.includes(me)) offers.push(me);
      }
      log(
        w,
        other,
        w.players[me].name +
          ' · ' +
          { war: 'объявлена война', offer: 'предложен мир', accept: 'заключён мир' }[o.key] +
          '.'
      );
      break;
    }
    case 'foundFaith': {
      demand(
        !e.religion && c?.districts.some((d) => d.type === 'shrine'),
        'Для основания веры выберите свой город со святилищем.'
      );
      pay(e, 'faith', 20);
      e.religion = true;
      c.creed = me;
      break;
    }
    case 'patron': {
      demand(knows(e, 'saga') && Object.hasOwn(GREAT, o.key), 'Приглашение пока недоступно.');
      if (o.key === 'sage') demand(e.active.science, 'Назначьте технологию.');
      if (o.key === 'mason') demand(c?.queue.length, 'В городе нет проекта.');
      pay(e, 'patronage', 15 + e.people * 5);
      e.people++;
      if (o.key === 'poet') {
        e.works++;
        boost(w, me, 'work');
      }
      if (o.key === 'sage') {
        const id = e.active.science;
        e.progress[id] = (e.progress[id] ?? 0) + 25;
      }
      if (o.key === 'mason') {
        const j = c.queue[0];
        j.done = Math.min(ITEMS[j.type].cost, j.done + 30);
      }
      break;
    }
    case 'rush': {
      const j = c?.queue[0];
      demand(j && j.done < ITEMS[j.type].cost, 'Нужен незавершённый проект.');
      const work = Math.min(10, ITEMS[j.type].cost - j.done);
      pay(e, 'gold', Math.ceil(work * 3));
      j.done += work;
      break;
    }
    case 'improve':
    case 'spread':
    case 'shoot':
    case 'refit':
    case 'promote': {
      const u = w.units.find((t) => t.id === o.unit && t.owner === me);
      demand(u && !u.due && !(u.ready > w.time), 'Отряд занят.');
      if (o.action === 'improve') {
        const city = owned(w, me).find((t) => canWork(t, u, w.seed));
        demand(
          u.type === 'builder' &&
            city &&
            !city.plots?.some((p) => same(u, p)) &&
            !city.queue.some((j) => same(j.at, u)) &&
            !w.villages.some((v) => same(v, u)),
          'Строителю нужен свободный рабочий гекс своего города.'
        );
        const type = improvementFor(u, w.seed);
        demand(type !== 'mine' || knows(e, 'tools'), 'Для рудника нужна обработка металла.');
        (city.plots ??= []).push({ x: u.x, y: u.y, type, resource: resourceAt(u, w.seed) });
        boost(w, me, 'improve');
        boost(w, me, type);
      } else if (o.action === 'spread') {
        const to = w.cities.find((t) => t.id === o.to);
        demand(
          u.type === 'speaker' && e.religion && to && hexDistance(u, to) <= 2 && to.creed !== me,
          'Нужен город другой веры в двух гексах.'
        );
        to.creed = me;
        if (w.players[to.owner])
          log(w, to.owner, to.name + ' принял веру дома ' + w.players[me].name + '.');
      } else if (o.action === 'shoot') {
        const target = w.units.find((t) => t.id === o.to);
        const weapon = ITEMS[u.type];
        demand(
          weapon.range &&
            target &&
            target.owner !== me &&
            relation(w, me, target.owner) !== 'peace' &&
            hexDistance(u, target) <= weapon.range &&
            visible().has(idOf(target)),
          'Цель должна быть видна в радиусе действия отряда.'
        );
        if (u.type === 'wing') {
          demand(
            owned(w, me).some((c) => same(c, u)),
            'Для вылета нужна база в своём городе.'
          );
          pay(e, 'gold', 8);
        }
        const wall = w.cities.some(
          (c) => same(c, target) && c.structures?.includes('walls') && (c.wall ?? 12) > 0
        );
        battleDiplomacy(w, me, target.owner);
        target.hp -= Math.max(1, weapon.shot + (u.veteran ? 2 : 0) - (wall ? 2 : 0));
        if (target.hp <= 0) w.units = w.units.filter((t) => t !== target);
        u.xp = (u.xp ?? 0) + 1;
        u.ready = w.time + w.step * (u.type === 'wing' ? 2 : 1);
        log(w, target.owner, 'Обстрел лучников на ' + idOf(target) + '.');
        break;
      } else if (o.action === 'refit') {
        demand(
          u.type === 'guard' && knows(e, 'steel') && owned(w, me).some((t) => hexDistance(t, u) <= 2),
          'Нужен хирд рядом со своим городом и закалённая сталь.'
        );
        const iron = (holdings(w, me).iron ?? 0) > 0;
        pay(e, 'gold', iron ? 12 : 30);
        u.type = 'heavy';
        u.hp = Math.min(ITEMS.heavy.hp, u.hp + 5);
        break;
      } else {
        demand((u.xp ?? 0) >= 2 && !u.veteran, 'Нужен опыт двух боёв.');
        u.veteran = true;
        u.hp = ITEMS[u.type].hp;
        break;
      }
      u.charges--;
      u.ready = w.time + w.step;
      if (!u.charges) w.units = w.units.filter((t) => t !== u);
      break;
    }
    default:
      return false;
  }
  return true;
}
export function resolveMissions(w, log) {
  const reserved = new Map();
  // A lost deposit ends excess contracts, honouring older active deliveries before offers.
  w.deals = w.deals
    .filter((d) => d.expires > w.time)
    .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'))
    .filter((d) => {
      const key = d.seller + '/' + d.resource,
        count = reserved.get(key) ?? 0;
      if (count >= (deposits(w, d.seller)[d.resource] ?? 0)) return false;
      reserved.set(key, count + 1);
      return true;
    });
  for (const [id, h] of Object.entries(w.players)) {
    const e = h.empire,
      m = e.mission;
    if (!m || m.due > w.time) continue;
    e.mission = null;
    const c = w.cities.find((t) => t.id === m.city);
    if (!c || c.owner !== m.target) {
      log(w, id, 'Агент вернулся. Цель сменила владельца.');
      continue;
    }
    if (governor(w, c) === 'marshal') {
      log(w, id, 'Воевода раскрыл операцию в городе ' + c.name + '.');
      log(w, c.owner, 'Воевода перехватил агента державы ' + h.name + '.');
      continue;
    }
    if (m.kind === 'steal') {
      const target = w.players[c.owner].empire,
        amount = Math.min(40, Math.floor(target.gold));
      target.gold -= amount;
      e.gold = Math.min(1000, e.gold + amount);
      log(w, id, 'Агент доставил серебро: ' + amount + '.');
      log(w, c.owner, 'Казна потеряла серебро: ' + amount + '.');
    } else {
      const job = c.queue[0];
      if (job) job.done = Math.max(0, job.done - 24);
      log(
        w,
        id,
        job ? 'Производство в городе ' + c.name + ' замедлено.' : 'Цеха пустовали, агент вернулся.'
      );
      if (job) log(w, c.owner, 'Диверсия в городе ' + c.name + '.');
    }
  }
}
export function council(w, me) {
  const e = w.players[me].empire,
    cities = owned(w, me);
  const blocked = {};
  for (const c of cities) {
    blocked[c.id] = {};
    for (const k of Object.keys(ITEMS)) {
      const why = restriction(w, c, k);
      if (why) blocked[c.id][k] = why;
    }
  }
  return {
    e,
    climate: { ...w.climate, rate: carbonRate(w), next: THRESHOLDS[w.climate.stage] ?? null },
    resources: holdings(w, me),
    deposits: deposits(w, me),
    deals: w.deals.filter((d) => d.buyer === me || d.seller === me),
    rates: yields(w, me),
    goals: goals(w, me),
    routes: assignedRoutes(w, me),
    capacity: tradeLimit(w, me),
    blocked,
    contacts: Object.entries(w.players)
      .filter(([k]) => k !== me && inContact(w, me, k))
      .map(([id, h]) => ({
        id,
        name: h.name,
        relation: relation(w, me, id),
        offer: e.offers.includes(id)
      })),
    states: w.cities
      .filter((c) => c.owner === FREE && w.players[me].atlas[c.id])
      .map((c) => ({
        id: c.id,
        name: c.name,
        x: c.x,
        y: c.y,
        envoys: e.envoys[c.id] ?? 0,
        support: suzerain(w, c) === me
      })),
    rules: w.chronicle.rules ?? 'all',
    turn: Math.max(0, Math.floor((w.time - w.chronicle.start) / w.step)),
    results: w.chronicle.results,
    earlier: w.chronicle.earlier,
    number: w.chronicle.number
  };
}
