import {
  RIVAL,
  prepare,
  cityMods,
  relation,
  friends,
  battleDiplomacy,
  boost,
  yields,
  deadline as empireDeadline,
  accrue,
  learn,
  winners,
  restriction,
  finishProject,
  empireOrder,
  council,
  score,
  carbonRate,
  climateDeadline,
  updateClimate,
  resolveMissions
} from './empire.mjs';
import { TREES, canStudy } from './public/chronicles.mjs';
import { hexDistance } from './public/terrain.mjs';
import {
  ITEMS,
  STEP,
  FAST_STEP,
  FREE,
  biome,
  passable,
  canTraverse,
  landmarkAt,
  coastal,
  valid,
  same,
  idOf,
  disc,
  routeFor,
  economy,
  clash,
  canWork,
  neighbours,
  districtBonus,
  districtLimit,
  foodThreshold,
  siteReason
} from './public/rules.mjs';

const NAMES = [
  'Храфнвик',
  'Вестхольм',
  'Эйдфьорд',
  'Скархейм',
  'Рундал',
  'Хольмгард',
  'Нордхавн',
  'Аскхольт'
];
const check = (ok, message) => {
  if (!ok) throw Error(message);
};
export function campaign(now = Date.now(), practice = false) {
  return {
    seed: 2783,
    time: now,
    step: practice ? FAST_STEP : STEP,
    next: 1,
    chronicle: { start: now, results: [], earlier: [], number: 1 },
    players: {},
    cities: [],
    units: [],
    villages: []
  };
}
function log(w, owner, text) {
  const house = w.players[owner];
  if (!house) return;
  house.log.unshift({ at: w.time, text });
  house.log.length = Math.min(24, house.log.length);
}
function addCity(w, owner, p, name) {
  const c = {
    id: 'c' + w.next++,
    name,
    charter: owner === FREE,
    owner,
    x: p.x,
    y: p.y,
    pop: 2,
    food: 0,
    focus: 'food',
    pins: [],
    districts: [],
    queue: []
  };
  w.cities.push(c);
  revealCityToObservers(w, c);
  return c;
}
function addUnit(w, owner, p, type) {
  const u = {
    id: 'u' + w.next++,
    owner,
    x: p.x,
    y: p.y,
    type,
    hp: ITEMS[type].hp,
    route: [],
    due: null,
    rest: false
  };
  if (ITEMS[type].charges) u.charges = ITEMS[type].charges;
  if (
    w.players[owner]?.empire?.known.includes('sail') ||
    (w.players[owner]?.empire?.origin === 'coast' && ['scout', 'settler'].includes(type))
  )
    u.embark = true;
  w.units.push(u);
  return u;
}
function owned(w, owner) {
  return w.cities.filter((c) => c.owner === owner);
}
function vision(w, owner) {
  const visible = new Set();
  for (const c of owned(w, owner))
    for (const p of [...disc(c, 3), ...(c.claims ?? [])]) visible.add(idOf(p));
  for (const u of w.units)
    if (u.owner === owner) for (const p of disc(u, ITEMS[u.type].sight)) visible.add(idOf(p));
  for (const v of w.villages) if (v.owner === owner) for (const p of disc(v, 1)) visible.add(idOf(p));
  return visible;
}
function reveal(w, owner) {
  const house = w.players[owner];
  if (!house) return;
  const sight = vision(w, owner);
  for (const key of sight) {
    const fresh = !house.seen[key];
    house.seen[key] = 1;
    if (fresh && house.empire) {
      const [x, y] = key.split(',').map(Number),
        feature = landmarkAt({ x, y }, w.seed);
      if (feature) {
        (house.empire.landmarks ??= []).push({ x, y, feature });
        house.empire.patronage = Math.min(500, house.empire.patronage + 6);
        log(w, owner, 'Открыто чудо природы на ' + key + '. Покровительство +6.');
      }
    }
  }
  for (const v of w.villages) if (sight.has(idOf(v))) house.villages[v.id] = { ...v };
  for (const c of w.cities)
    if (sight.has(idOf(c)))
      house.atlas[c.id] = { id: c.id, name: c.name, x: c.x, y: c.y, owner: c.owner };
}
function revealCityToObservers(w, c) {
  for (const player of Object.keys(w.players)) {
    if (vision(w, player).has(idOf(c)))
      w.players[player].atlas[c.id] = { id: c.id, name: c.name, x: c.x, y: c.y, owner: c.owner };
  }
}
function vacantSite(w, p) {
  return (
    valid(p) &&
    passable(biome(p, w.seed)) &&
    !w.villages.some((v) => same(v, p)) &&
    w.cities.every((c) => hexDistance(c, p) >= 7)
  );
}
function settleHouse(w, owner) {
  const index = Object.keys(w.players).length - 1;
  const anchor = { x: (index % 20) * 19, y: Math.floor(index / 20) * 21 };
  const open = (p) => vacantSite(w, p) && !w.units.some((t) => same(t, p));
  let home, fort;
  // Search nearby first to keep houses within marching distance of each other.
  const candidates = disc(anchor, 24).sort((a, b) => hexDistance(anchor, a) - hexDistance(anchor, b));
  for (const mixedTerrain of [true, false]) {
    for (const p of candidates) {
      if (!open(p)) continue;
      if (mixedTerrain) {
        if (hexDistance(p, anchor) > 11) break;
        const kinds = disc(p, 2).map((t) => biome(t, w.seed));
        if (!kinds.includes('hill') || !kinds.includes('plain')) continue;
      }
      const terrainKnown = new Set(disc(p, 12).map(idOf));
      fort = disc(p, 9).find(
        (t) =>
          hexDistance(t, p) >= 7 &&
          open(t) &&
          routeFor({ owner, type: 'guard', ...p }, t, w, terrainKnown, new Set())?.length <= 12
      );
      if (fort) {
        home = p;
        break;
      }
    }
    if (home) break;
  }
  check(home, 'Нет места для нового дома у этой границы.');
  const name =
    NAMES[index % NAMES.length] +
    (index >= NAMES.length ? ' ' + (1 + Math.floor(index / NAMES.length)) : '');
  const c = addCity(w, owner, home, name);
  addUnit(w, owner, home, 'scout');
  if (fort) {
    const f = addCity(w, FREE, fort, 'Вольный борг');
    addUnit(w, FREE, fort, 'guard').hp = 4;
    w.players[owner].atlas[f.id] = { id: f.id, x: f.x, y: f.y, name: f.name, owner: FREE };
    w.players[owner].seen[idOf(f)] = 1;
    log(w, owner, 'Купцы отметили на карте вольный борг у ' + idOf(f) + '.');
  }
  const nearby = new Set(disc(home, 4).map(idOf));
  const site = disc(home, 4).find(
    (p) =>
      hexDistance(home, p) === 4 &&
      passable(biome(p, w.seed)) &&
      !w.villages.some((v) => same(v, p)) &&
      w.cities.every((c) => hexDistance(p, c) >= 3) &&
      routeFor({ type: 'scout', owner, ...home }, p, w, nearby, new Set())?.length === 4
  );
  if (site) {
    const village = { id: 'v' + w.next++, name: 'Селение у тракта', owner: FREE, ...site };
    w.villages.push(village);
    for (const player of Object.keys(w.players))
      if (vision(w, player).has(idOf(site))) reveal(w, player);
  }
  reveal(w, owner);
  log(w, owner, 'Основан ' + c.name + '. Следопыты ждут приказа в центре города.');
  return c;
}
function addHouse(w, me) {
  if (w.players[me]) return;
  w.players[me] = {
    name: 'Дом ' + (Object.keys(w.players).length + 1),
    seen: {},
    atlas: {},
    villages: {},
    log: []
  };
  settleHouse(w, me);
  prepare(w);
}
export function join(w, me) {
  prepare(w);
  addHouse(w, me);
  if (w.step === FAST_STEP && !w.players[RIVAL]) {
    addHouse(w, RIVAL);
    w.players[RIVAL].name = 'Союз Лося';
    w.players[RIVAL].empire.origin = 'anvil';
    w.chronicle.botAt = w.time + 6 * w.step;
    // Traders introduce both capitals and the independent delegations.
    for (const observer of [me, RIVAL])
      for (const c of w.cities) {
        w.players[observer].atlas[c.id] = { id: c.id, name: c.name, owner: c.owner, x: c.x, y: c.y };
        w.players[observer].seen[idOf(c)] = 1;
      }
  }
  if (!w.chronicle.assemblies) {
    const center = owned(w, me)[0];
    if (center) {
      for (const [dx, name] of [
        [-8, 'Тинг Соснового мыса'],
        [8, 'Тинг Белой реки']
      ]) {
        const anchor = { x: center.x + dx, y: center.y + 13 };
        const point = disc(anchor, 10)
          .sort((a, b) => hexDistance(a, anchor) - hexDistance(b, anchor))
          .find((p) => vacantSite(w, p) && !w.units.some((u) => same(u, p)));
        if (!point) continue;
        const state = addCity(w, FREE, point, name);
        state.assembly = true;
        addUnit(w, FREE, state, 'guard');
      }
      w.chronicle.assemblies = true;
    }
  }
  const envoys = w.step === FAST_STEP ? [w.players[me], w.players[RIVAL]] : [w.players[me]];
  for (const h of envoys)
    for (const c of w.cities.filter((c) => c.assembly))
      if (!h.atlas[c.id]) {
        h.atlas[c.id] = { id: c.id, name: c.name, owner: c.owner, x: c.x, y: c.y };
        h.seen[idOf(c)] = 1;
      }
}
function halt(u) {
  u.route = [];
  u.due = null;
  u.rest = false;
}
function encounter(w, u) {
  if (u.rest) {
    u.hp = Math.min(ITEMS[u.type].hp, u.hp + 3);
    halt(u);
    log(w, u.owner, 'Отряд отдохнул. Здоровье ' + u.hp + '.');
    return;
  }
  const dest = u.route[0],
    city = w.cities.find((c) => same(c, dest)),
    other = w.units.find((t) => same(t, dest));
  if (
    !dest ||
    !canTraverse(u, biome(dest, w.seed)) ||
    other?.owner === u.owner ||
    (other && relation(w, u.owner, other.owner) === 'peace') ||
    (city &&
      city.owner !== u.owner &&
      (!ITEMS[u.type].capture || relation(w, u.owner, city.owner) === 'peace'))
  ) {
    halt(u);
    log(w, u.owner, 'Отряд остановился: дорога преграждена. Выберите другой маршрут.');
    return;
  }
  if (other || (city && city.owner !== u.owner)) battleDiplomacy(w, u.owner, other?.owner ?? city.owner);
  if (city && city.owner !== u.owner && city.structures?.includes('walls') && (city.wall ?? 12) > 0) {
    city.wall = Math.max(0, (city.wall ?? 12) - ITEMS[u.type].hit);
    city.lastSiege = w.time;
    u.hp -= 2;
    if (u.hp <= 0) w.units = w.units.filter((t) => t !== u);
    halt(u);
    for (const id of [u.owner, city.owner])
      log(w, id, 'Штурм города ' + city.name + '. Прочность стен ' + city.wall + ' / 12.');
    return;
  }
  if (other) {
    w.sites[idOf(dest)] ??= { x: dest.x, y: dest.y, excavated: false };
    u.xp = (u.xp ?? 0) + 1;
    other.xp = (other.xp ?? 0) + 1;
    const defenders = other.owner,
      result = clash(
        u,
        other,
        biome(dest, w.seed),
        city?.structures?.includes('walls') && (city.wall ?? 12) > 0,
        coastal(dest, w.seed) || biome(u, w.seed) === 'water'
      );
    other.hp = result.defenderHP;
    u.hp = result.attackerHP;
    for (const who of new Set([u.owner, defenders]))
      log(
        w,
        who,
        'Бой на ' +
          idOf(dest) +
          '. ' +
          (other.hp <= 0 ? 'Защитник разбит.' : 'Защитник удержал позицию.') +
          (u.hp <= 0 ? ' Атакующий отряд потерян.' : '')
      );
    w.units = w.units.filter((t) => t.hp > 0);
    if (u.hp <= 0 || other.hp > 0) {
      halt(u);
      reveal(w, defenders);
      reveal(w, u.owner);
      return;
    }
    reveal(w, defenders);
  }
  u.x = dest.x;
  u.y = dest.y;
  u.route.shift();
  if (city && city.owner !== u.owner) {
    const old = city.owner;
    city.owner = u.owner;
    city.loyalty = 55;
    city.occupied = true;
    city.queue = [];
    city.food = 0;
    log(w, old, city.name + ' захвачен соперником.');
    log(w, u.owner, city.name + ' теперь принадлежит вашему дому.');
    if (w.players[old])
      w.players[old].atlas[city.id] = {
        id: city.id,
        x: city.x,
        y: city.y,
        name: city.name,
        owner: u.owner
      };
  }
  const village = w.villages.find((v) => same(v, dest));
  if (
    village &&
    village.owner !== u.owner &&
    ITEMS[u.type].hit &&
    relation(w, u.owner, village.owner) !== 'peace'
  ) {
    const old = village.owner;
    village.owner = u.owner;
    boost(w, u.owner, 'village');
    log(w, u.owner, 'Взято селение у ' + idOf(village) + '.');
    log(w, old, 'Утрачено селение у ' + idOf(village) + '.');
    if (w.players[old]) w.players[old].villages[village.id] = { ...village };
    for (const player of Object.keys(w.players))
      if (vision(w, player).has(idOf(village))) reveal(w, player);
  }
  reveal(w, u.owner);
  if (city) revealCityToObservers(w, city);
  if (u.route.length && !other) u.due = w.time + w.step;
  else {
    halt(u);
    log(w, u.owner, ITEMS[u.type].name + ' прибыли на ' + idOf(u) + '.');
  }
}
function cityRates(w, c) {
  const cities = owned(w, c.owner);
  const supply = w.villages.filter((v) => {
    if (v.owner !== c.owner || hexDistance(v, c) > 6) return false;
    const closest = cities.reduce((best, other) =>
      hexDistance(v, other) < hexDistance(v, best) ? other : best
    );
    return closest === c;
  }).length;
  return economy(c, w.seed, supply, cityMods(w, c));
}
function complete(w, c) {
  const job = c.queue[0],
    item = ITEMS[job.type];
  if (item.group === 'unit') {
    if (w.units.some((u) => same(u, c))) return;
    addUnit(w, c.owner, c, job.type);
    reveal(w, c.owner);
  } else if (item.group === 'project') finishProject(w, c, job.type, log);
  else if (item.group === 'district') {
    c.districts.push({ type: job.type, ...job.at, building: null });
    c.plots = (c.plots ?? []).filter((p) => !same(p, job.at));
    c.pins = (c.pins ?? []).filter((p) => !same(p, job.at));
  } else c.districts.find((d) => d.type === item.requires).building = job.type;
  boost(w, c.owner, job.type);
  c.queue.shift();
  log(w, c.owner, c.name + ' · готово: ' + item.name + '.');
}
function finishReady(w) {
  for (const c of w.cities) {
    if (c.queue[0] && c.queue[0].done >= ITEMS[c.queue[0].type].cost) complete(w, c);
  }
}
// Integrate only until the next actual event. Offline catch-up is bounded by
// scheduled steps, finite queues and the city's housing limit.
export function elapse(w, now) {
  const legacy = !w.chronicle;
  prepare(w);
  if (legacy) w.chronicle.start = now;
  while (w.time < now) {
    let next = now;
    const cities = w.cities.filter((c) => c.owner !== FREE);
    const emission = carbonRate(w);
    next = Math.min(next, climateDeadline(w, emission));
    const economies = legacy ? [] : Object.keys(w.players).map((me) => [me, yields(w, me)]);
    for (const [me, r] of economies) next = Math.min(next, empireDeadline(w, me, r));
    const solo = w.step === FAST_STEP && w.players[RIVAL] && !w.chronicle.results.length;
    const end = w.chronicle.start + 240 * w.step;
    if (solo)
      next = Math.min(
        next,
        Math.max(w.time + 1, end),
        Math.max(w.time + 1, w.chronicle.botAt ?? Infinity)
      );
    const rates = cities.map((c) => cityRates(w, c));
    for (const u of w.units) if (u.due !== null) next = Math.min(next, u.due);
    const deadline = (left, rate) => w.time + Math.max(1, Math.ceil((left * w.step) / rate));
    cities.forEach((c, i) => {
      const r = rates[i],
        job = c.queue[0];
      const life = r.mods.life;
      if (life?.pressure < 0) next = Math.min(next, deadline(life.loyalty, -life.pressure));
      if (c.pop < r.housing && r.food)
        next = Math.min(next, deadline(foodThreshold(c.pop) - c.food, r.food));
      if (job && job.done < ITEMS[job.type].cost)
        next = Math.min(next, deadline(ITEMS[job.type].cost - job.done, r.work));
    });
    const ticks = (next - w.time) / w.step;
    cities.forEach((c, i) => {
      const r = rates[i],
        job = c.queue[0];
      if (r.mods.life?.pressure)
        c.loyalty = Math.max(0, Math.min(100, r.mods.life.loyalty + r.mods.life.pressure * ticks));
      if (c.pop < r.housing) c.food = Math.min(foodThreshold(c.pop), c.food + r.food * ticks);
      if (job) job.done = Math.min(ITEMS[job.type].cost, job.done + r.work * ticks);
    });
    for (const [me, r] of economies) accrue(w, me, r, ticks);
    w.time = next;
    updateClimate(w, emission, ticks, log);
    resolveMissions(w, log);
    for (const c of cities)
      if (c.occupied && c.loyalty <= 0) {
        const old = c.owner;
        c.owner = FREE;
        c.queue = [];
        c.occupied = false;
        c.loyalty = 100;
        c.food = 0;
        log(w, old, c.name + ' провозгласил независимость.');
        w.players[old].atlas[c.id].owner = FREE;
        revealCityToObservers(w, c);
      }
    for (const u of [...w.units])
      if (u.due !== null && u.due <= next && w.units.includes(u)) encounter(w, u);
    for (const c of cities)
      if (c.food >= foodThreshold(c.pop)) {
        c.food = 0;
        c.pop++;
        log(w, c.owner, c.name + ' вырос до ' + c.pop + ' жителей.');
      }
    finishReady(w);
    for (const [me] of economies) learn(w, me, log);
    winners(w, log);
    if (solo && !w.chronicle.results.length) {
      if (w.time >= end) score(w, log);
      else if (w.time >= w.chronicle.botAt) {
        w.chronicle.botAt = w.time + 10 * w.step;
        rivalTurn(w);
      }
    }
  }
}
function queueJob(w, c, type, at) {
  check(Object.hasOwn(ITEMS, type), 'Неизвестный проект.');
  const def = ITEMS[type];
  const why = restriction(w, c, type);
  check(!why, why);
  check(c.queue.length < 4, 'Очередь заполнена.');
  if (def.group === 'district') {
    const planned = c.queue.filter((j) => ITEMS[j.type].group === 'district');
    check(
      ![...planned, ...c.districts].some((j) => j.type === type),
      'Такой район уже есть или запланирован.'
    );
    check(
      c.districts.length + planned.length < districtLimit(c.pop),
      'Для следующего района нужно больше жителей.'
    );
    const reason = siteReason(c, type, at, w.seed, w.cities, w.villages);
    check(!reason, reason);
  }
  if (def.group === 'building') {
    const d = c.districts.find((d) => d.type === def.requires);
    check(d, 'Сначала завершите нужный район.');
    check(!d.building && !c.queue.some((j) => j.type === type), 'Здание уже есть или запланировано.');
  }
  c.queue.push({
    id: 'j' + w.next++,
    type,
    done: 0,
    ...(def.group === 'district' ? { at: { x: at.x, y: at.y } } : {})
  });
}
export function act(w, me, o) {
  check(w.players[me] && o && typeof o === 'object', 'Неизвестный приказ.');
  prepare(w);
  if (o.action === 'scoring') {
    check(
      w.step === FAST_STEP &&
        w.time - w.chronicle.start < 6 * w.step &&
        !w.chronicle.results.length &&
        ['all', 'points'].includes(o.key),
      'Регламент выбирают в первые шесть шагов личной партии.'
    );
    w.chronicle.rules = o.key;
    return;
  }
  if (o.action === 'nextChronicle') {
    check(
      w.step === FAST_STEP && me !== RIVAL && w.chronicle.results.length,
      'Новая летопись доступна после завершения личной партии.'
    );
    const past = [
      ...w.chronicle.earlier,
      { number: w.chronicle.number, ...w.chronicle.results[0] }
    ].slice(-20);
    const number = w.chronicle.number + 1,
      seed = w.seed + 193;
    Object.assign(w, campaign(w.time, true));
    w.seed = seed;
    w.chronicle.number = number;
    w.chronicle.earlier = past;
    join(w, me);
    return;
  }
  if (empireOrder(w, me, o, log, () => vision(w, me))) {
    if (o.action === 'annex') reveal(w, me);
    if (o.action === 'liberate')
      revealCityToObservers(
        w,
        w.cities.find((c) => c.id === o.city)
      );
    finishReady(w);
    learn(w, me, log);
    winners(w, log);
    return;
  }
  if (o.action === 'purchase') {
    const c = owned(w, me).find((t) => t.id === o.city),
      e = w.players[me].empire;
    check(
      c && Object.hasOwn(ITEMS, o.type) && ITEMS[o.type].group === 'unit',
      'Выберите город и отряд.'
    );
    const why = restriction(w, c, o.type);
    check(!why, why);
    check(!w.units.some((u) => same(u, c)), 'Освободите центр города для покупки отряда.');
    const currency = o.type === 'speaker' ? 'faith' : 'gold',
      cost = o.type === 'speaker' ? 24 : ITEMS[o.type].cost * 4;
    check(e[currency] >= cost, currency === 'gold' ? 'Недостаточно серебра.' : 'Недостаточно веры.');
    e[currency] -= cost;
    addUnit(w, me, c, o.type);
    reveal(w, me);
    log(w, me, c.name + ' · наняты ' + ITEMS[o.type].name + '.');
    return;
  }
  if (o.action === 'resettle') {
    check(
      !owned(w, me).length && !w.units.some((u) => u.owner === me),
      'У дома ещё есть владения или отряды.'
    );
    settleHouse(w, me);
    return;
  }
  if (['queue', 'cancel', 'focus', 'assign'].includes(o.action)) {
    const c = w.cities.find((c) => c.id === o.city && c.owner === me);
    check(c, 'Выберите свой город.');
    if (o.action === 'queue') queueJob(w, c, o.type, o.at);
    if (o.action === 'cancel') {
      check(
        c.queue.some((j) => j.id === o.job),
        'Проект уже завершён.'
      );
      c.queue = c.queue.filter((j) => j.id !== o.job);
    }
    if (o.action === 'assign') {
      check(canWork(c, o.at, w.seed), 'Выберите свободную рабочую землю в пределах двух переходов от города.');
      const pins = (c.pins ??= []);
      if (pins.some((p) => same(p, o.at))) c.pins = pins.filter((p) => !same(p, o.at));
      else {
        check(pins.length < c.pop, 'Сначала освободите одного жителя.');
        pins.push({ x: o.at.x, y: o.at.y });
      }
    }
    if (o.action === 'focus') {
      check(['food', 'work'].includes(o.focus), 'Неизвестный приоритет.');
      c.focus = o.focus;
    }
    return;
  }
  const u = w.units.find((u) => u.id === o.unit && u.owner === me);
  check(u, 'Выберите свой отряд.');
  if (o.action === 'move') {
    const house = w.players[me],
      visible = vision(w, me);
    const towns = new Map(Object.entries(house.atlas));
    for (const c of w.cities) if (visible.has(idOf(c))) towns.set(c.id, c);
    const route = routeFor(
      u,
      o.at,
      { seed: w.seed, cities: [...towns.values()], units: w.units, friends: friends(w, me) },
      new Set(Object.keys(house.seen)),
      visible
    );
    check(route, 'Нет доступного маршрута в пределах 32 шагов.');
    u.due = (!u.rest && u.due) || Math.max(w.time, u.ready ?? 0) + w.step;
    u.route = route;
    u.rest = false;
  } else if (o.action === 'stop') {
    halt(u);
  } else if (o.action === 'rest') {
    check(u.hp < ITEMS[u.type].hp, 'Отряд полностью здоров.');
    u.route = [];
    u.rest = true;
    u.due = w.time + w.step;
  } else if (o.action === 'found') {
    check(
      u.type === 'settler' && !u.due && vacantSite(w, u),
      'Поселенцам нужна свободная суша в семи переходах от других городов.'
    );
    const c = addCity(w, me, u, NAMES[(w.next + 2) % NAMES.length]);
    w.units = w.units.filter((t) => t !== u);
    reveal(w, me);
    log(w, me, 'Основан город ' + c.name + '.');
  } else throw Error('Неизвестный приказ.');
}
export function snapshot(w, me) {
  prepare(w);
  const house = w.players[me],
    visible = vision(w, me);
  const cities = w.cities
    .filter((c) => c.owner === me || visible.has(idOf(c)))
    .map((c) => {
      if (c.owner === me) return { ...c, rates: cityRates(w, c) };
      return {
        id: c.id,
        owner: c.owner,
        name: c.name,
        x: c.x,
        y: c.y,
        pop: c.pop,
        districts: c.districts,
        wall: c.wall,
        claims: c.claims ?? [],
        park: c.park ?? [],
        structures: c.structures ?? [],
        creed: c.creed ?? null,
        plots: c.plots ?? [],
        queue: []
      };
    });
  for (const c of Object.values(house.atlas))
    if (!cities.some((t) => t.id === c.id))
      cities.push({ ...c, memory: true, districts: [], queue: [] });
  return {
    me,
    sites: Object.values(w.sites).filter((p) => visible.has(idOf(p))),
    name: house.name,
    council: council(w, me),
    friends: friends(w, me),
    seed: w.seed,
    time: w.time,
    step: w.step,
    cities,
    units: w.units
      .filter((u) => u.owner === me || visible.has(idOf(u)))
      .map((u) =>
        u.owner === me
          ? u
          : { id: u.id, owner: u.owner, type: u.type, hp: u.hp, x: u.x, y: u.y, veteran: !!u.veteran }
      ),
    villages: Object.values(house.villages).map((v) => ({ ...v, memory: !visible.has(idOf(v)) })),
    seen: Object.keys(house.seen),
    visible: [...visible],
    log: house.log
  };
}

// The solo rival spends the same yields and issues the same orders as a human.
function rivalTurn(w) {
  const me = RIVAL,
    h = w.players[me],
    e = h.empire,
    cities = owned(w, me);
  if (!cities.length) return;
  const attempt = (o) => {
    try {
      act(w, me, o);
      return true;
    } catch {
      return false;
    }
  };
  const doctrine = ['science', 'culture', 'diplomacy', 'faith'][(w.chronicle.number - 1) % 4];
  const preferred = { culture: 'broadcast', diplomacy: 'congress', faith: 'rites' }[doctrine];
  if (
    preferred &&
    !e.known.includes(preferred) &&
    e.active.culture !== preferred &&
    !e.plans.culture.includes(preferred)
  )
    attempt({ action: 'plan', track: 'culture', key: preferred });
  for (const [track, tree] of Object.entries(TREES))
    if (!e.active[track]) {
      const key = Object.keys(tree).find((k) => canStudy(e, k));
      if (key) attempt({ action: 'study', track, key });
    }
  if (e.known.includes('moot') && !e.policies.length) attempt({ action: 'policy', key: 'craft' });
  if (doctrine === 'culture' && e.works < 3 && e.patronage >= 15 + 5 * e.people)
    attempt({ action: 'patron', key: 'poet' });
  if (doctrine === 'diplomacy' && e.known.includes('law')) {
    const assemblies = Object.values(h.atlas).filter(
      (t) => t.owner === FREE && w.cities.find((c) => c.id === t.id)?.assembly
    );
    const next = assemblies.sort((a, b) => (e.envoys[a.id] ?? 0) - (e.envoys[b.id] ?? 0))[0];
    if (next && (e.envoys[next.id] ?? 0) < 4) attempt({ action: 'envoy', to: next.id });
  }
  for (const c of cities) {
    if (doctrine === 'faith' && c.districts.some((d) => d.type === 'shrine') && !e.religion)
      attempt({ action: 'foundFaith', city: c.id });
    if (!e.routes.length) {
      const target = Object.values(h.atlas).find((t) => t.owner === FREE && hexDistance(c, t) <= 32);
      if (target) attempt({ action: 'trade', city: c.id, to: target.id });
    }
    if (c.queue.length) continue;
    const opening = {
      science: ['academy', 'library'],
      culture: ['theater', 'stage', 'exhibit'],
      faith: ['shrine', 'altar', 'speaker'],
      diplomacy: ['market', 'congress']
    }[doctrine];
    const order = [
      ...opening,
      'academy',
      'library',
      'guard',
      'settler',
      'market',
      'inn',
      'observatory',
      'factory',
      'spaceport',
      'satellite',
      'expedition'
    ];
    for (const type of order) {
      if (
        type === 'speaker' &&
        (!e.religion || w.units.some((t) => t.owner === me && t.type === 'speaker'))
      )
        continue;
      if (
        type === 'settler' &&
        (cities.length > 1 || w.units.some((u) => u.type === 'settler' && u.owner === me))
      )
        continue;
      if (type === 'guard' && w.units.some((u) => u.type === 'guard' && u.owner === me)) continue;
      const it = ITEMS[type];
      let at;
      if (it.group === 'district') {
        if (c.districts.some((d) => d.type === type)) continue;
        at = disc(c, 3)
          .filter((p) => !siteReason(c, type, p, w.seed, w.cities, w.villages))
          .sort(
            (a, b) =>
              districtBonus(type, b, w.seed, c.districts) - districtBonus(type, a, w.seed, c.districts)
          )[0];
      }
      if (attempt({ action: 'queue', city: c.id, type, at })) break;
    }
  }
  for (const u of w.units.filter((t) => t.owner === me && !t.due)) {
    if (u.type === 'scout') {
      const village = Object.values(h.villages).find((v) => v.owner !== me);
      if (village) attempt({ action: 'move', unit: u.id, at: village });
      else {
        const frontier = disc(u, 4).filter(
          (p) =>
            h.seen[idOf(p)] &&
            canTraverse(u, biome(p, w.seed)) &&
            neighbours(p).some((n) => !h.seen[idOf(n)])
        );
        if (frontier.length) attempt({ action: 'move', unit: u.id, at: frontier[0] });
      }
    }
    if (u.type === 'speaker') {
      const towns = Object.values(h.atlas)
        .filter(
          (c) =>
            c.owner !== FREE &&
            (vision(w, me).has(idOf(c))
              ? w.cities.find((t) => t.id === c.id)?.creed !== me
              : !h.preached?.includes(c.id))
        )
        .sort((a, b) => hexDistance(a, u) - hexDistance(b, u));
      const target = towns[0];
      if (target && hexDistance(u, target) <= 2) {
        if (attempt({ action: 'spread', unit: u.id, to: target.id }))
          (h.preached ??= []).push(target.id);
      } else if (target) {
        const p = neighbours(target).find((t) => !h.seen[idOf(t)] || canTraverse(u, biome(t, w.seed)));
        if (p) attempt({ action: 'move', unit: u.id, at: p });
      }
    }
    if (u.type === 'settler') {
      if (vacantSite(w, u)) {
        attempt({ action: 'found', unit: u.id });
        continue;
      }
      const site = disc(u, 11).find(
        (t) =>
          h.seen[idOf(t)] &&
          passable(biome(t, w.seed)) &&
          Object.values(h.atlas).every((c) => hexDistance(c, t) >= 7) &&
          !Object.values(h.villages).some((v) => same(v, t))
      );
      if (site) attempt({ action: 'move', unit: u.id, at: site });
    }
    if (u.type === 'guard') {
      const targets = Object.values(h.atlas)
        .filter(
          (c) =>
            (c.owner === FREE && !w.cities.find((t) => t.id === c.id)?.assembly) ||
            relation(w, me, c.owner) === 'war'
        )
        .sort((a, b) => hexDistance(a, u) - hexDistance(b, u));
      if (u.hp < ITEMS.guard.hp) attempt({ action: 'rest', unit: u.id });
      else if (targets.length) attempt({ action: 'move', unit: u.id, at: targets[0] });
    }
  }
}
