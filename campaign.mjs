import { hexDistance } from './public/terrain.mjs';
import {
  ITEMS,
  STEP,
  FAST_STEP,
  FREE,
  biome,
  passable,
  valid,
  same,
  idOf,
  disc,
  routeFor,
  economy,
  clash,
  canWork,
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
  w.units.push(u);
  return u;
}
function owned(w, owner) {
  return w.cities.filter((c) => c.owner === owner);
}
function vision(w, owner) {
  const visible = new Set();
  for (const c of owned(w, owner)) for (const p of disc(c, 3)) visible.add(idOf(p));
  for (const u of w.units)
    if (u.owner === owner) for (const p of disc(u, ITEMS[u.type].sight)) visible.add(idOf(p));
  for (const v of w.villages) if (v.owner === owner) for (const p of disc(v, 1)) visible.add(idOf(p));
  return visible;
}
function reveal(w, owner) {
  const house = w.players[owner];
  if (!house) return;
  const sight = vision(w, owner);
  for (const key of sight) house.seen[key] = 1;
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
export function join(w, me) {
  if (w.players[me]) return;
  w.players[me] = {
    name: 'Дом ' + (Object.keys(w.players).length + 1),
    seen: {},
    atlas: {},
    villages: {},
    log: []
  };
  settleHouse(w, me);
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
    !passable(biome(dest, w.seed)) ||
    other?.owner === u.owner ||
    (city && city.owner !== u.owner && u.type !== 'guard')
  ) {
    halt(u);
    log(w, u.owner, 'Отряд остановился: дорога преграждена. Выберите другой маршрут.');
    return;
  }
  if (other) {
    const defenders = other.owner,
      result = clash(u, other, biome(dest, w.seed));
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
  if (village && village.owner !== u.owner && u.type !== 'settler') {
    const old = village.owner;
    village.owner = u.owner;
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
  return economy(c, w.seed, supply);
}
function complete(w, c) {
  const job = c.queue[0],
    item = ITEMS[job.type];
  if (item.group === 'unit') {
    if (w.units.some((u) => same(u, c))) return;
    addUnit(w, c.owner, c, job.type);
    reveal(w, c.owner);
  } else if (item.group === 'district') {
    c.districts.push({ type: job.type, ...job.at, building: null });
    c.pins = (c.pins ?? []).filter((p) => !same(p, job.at));
  } else c.districts.find((d) => d.type === item.requires).building = job.type;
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
  while (w.time < now) {
    let next = now;
    const cities = w.cities.filter((c) => c.owner !== FREE);
    const rates = cities.map((c) => cityRates(w, c));
    for (const u of w.units) if (u.due !== null) next = Math.min(next, u.due);
    const deadline = (left, rate) => w.time + Math.max(1, Math.ceil((left * w.step) / rate));
    cities.forEach((c, i) => {
      const r = rates[i],
        job = c.queue[0];
      if (c.pop < r.housing && r.food)
        next = Math.min(next, deadline(foodThreshold(c.pop) - c.food, r.food));
      if (job && job.done < ITEMS[job.type].cost)
        next = Math.min(next, deadline(ITEMS[job.type].cost - job.done, r.work));
    });
    const ticks = (next - w.time) / w.step;
    cities.forEach((c, i) => {
      const r = rates[i],
        job = c.queue[0];
      if (c.pop < r.housing) c.food = Math.min(foodThreshold(c.pop), c.food + r.food * ticks);
      if (job) job.done = Math.min(ITEMS[job.type].cost, job.done + r.work * ticks);
    });
    w.time = next;
    for (const u of [...w.units])
      if (u.due !== null && u.due <= next && w.units.includes(u)) encounter(w, u);
    for (const c of cities)
      if (c.food >= foodThreshold(c.pop)) {
        c.food = 0;
        c.pop++;
        log(w, c.owner, c.name + ' вырос до ' + c.pop + ' жителей.');
      }
    finishReady(w);
  }
}
function queueJob(w, c, type, at) {
  check(Object.hasOwn(ITEMS, type), 'Неизвестный проект.');
  const def = ITEMS[type];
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
      check(canWork(c, o.at, w.seed), 'Выберите свободную рабочую клетку в двух гексах от города.');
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
      { seed: w.seed, cities: [...towns.values()], units: w.units },
      new Set(Object.keys(house.seen)),
      visible
    );
    check(route, 'Нет доступного маршрута в пределах 32 шагов.');
    u.due = (!u.rest && u.due) || w.time + w.step;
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
      'Поселенцам нужна свободная суша в семи гексах от других городов.'
    );
    const c = addCity(w, me, u, NAMES[(w.next + 2) % NAMES.length]);
    w.units = w.units.filter((t) => t !== u);
    reveal(w, me);
    log(w, me, 'Основан город ' + c.name + '.');
  } else throw Error('Неизвестный приказ.');
}
export function snapshot(w, me) {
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
        queue: []
      };
    });
  for (const c of Object.values(house.atlas))
    if (!cities.some((t) => t.id === c.id))
      cities.push({ ...c, memory: true, districts: [], queue: [] });
  return {
    me,
    name: house.name,
    seed: w.seed,
    time: w.time,
    step: w.step,
    cities,
    units: w.units
      .filter((u) => u.owner === me || visible.has(idOf(u)))
      .map((u) =>
        u.owner === me ? u : { id: u.id, owner: u.owner, type: u.type, hp: u.hp, x: u.x, y: u.y }
      ),
    villages: Object.values(house.villages).map((v) => ({ ...v, memory: !visible.has(idOf(v)) })),
    seen: Object.keys(house.seen),
    visible: [...visible],
    log: house.log
  };
}
