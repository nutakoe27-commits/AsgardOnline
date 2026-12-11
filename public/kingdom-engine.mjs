import { around, col, distance, ground, MAX_WAYPOINTS, neighbours, resource, row, startHex, tile, valid, water } from './league-map.mjs';
import {
  accounts, buildings, canPay, constructionPower, freeWorkers, outposts, payMaterials,
  setWorkers, stockChange, storageCapacity, storeIncome, terrainWork, timeOfYear,
} from './kingdom-economy.mjs';
import {
  commemorate, enact, follows, knows, learn, practise, progressOf, promoteRuler, titles,
} from './kingdom-progress.mjs';
import { battlePreview, battleResult, companies, formations } from './kingdom-war.mjs';
export { companies };

export const settlementTypes = {
  capital: { label: 'Столица', slots: 6, housing: 24, influence: 3, admin: 0 },
  city: { label: 'Город', slots: 6, housing: 24, influence: 3, admin: 5 },
  village: { label: 'Деревня', slots: 4, housing: 15, influence: 2, admin: 2 },
  settlement: { label: 'Поселение', slots: 2, housing: 8, influence: 1, admin: 1 },
};

export const settlementProject = { label: 'Поселение', work: 10, cost: { timber: 150, stone: 60, silver: 80 } };
const promotions = {
  settlement: { type: 'village', population: 8, cost: { timber: 90, stone: 30, provisions: 40 } },
  village: { type: 'city', population: 15, cost: { timber: 150, stone: 100, silver: 90 } },
};
const entry = (catalogue, key) => typeof key === 'string' && Object.hasOwn(catalogue, key) ? catalogue[key] : null;
const requireOrder = (condition, message) => { if (!condition) throw Error(message); };
const citiesOf = (world, house) => Object.values(world.cities).filter((city) => city.house === house.id);
const companiesOf = (world, house) => Object.values(world.companies).filter((unit) => unit.house === house.id);
const holds = (world, k) => world.cities[k] || world.outposts[k];
const companyAt = (world, k) => Object.values(world.companies).find((unit) => unit.k === k);
const land = (world, k) => valid(k) && !water(ground(k, world.seed)) && ground(k, world.seed) !== 'Mountain';
const relationship = (a, b) => [a, b].sort().join('/');
export const enemyOf = (world, a, b) => a !== b && (a === 'raiders' || b === 'raiders' || world.wars?.[relationship(a, b)] === true);

export function newKingdomWorld(seed = 571, ticksPerSeason = 8) {
  if (!Number.isSafeInteger(seed) || !Number.isSafeInteger(ticksPerSeason) || ticksPerSeason < 1)
    throw Error('Некорректные параметры мира.');
  return { version: 1, seed, tick: 0, ticksPerSeason, serial: 0, houses: {}, cities: {}, outposts: {}, companies: {}, wars: {} };
}

function settlement(house, k, name, kind, population, recruited = 0) {
  return { house: house.id, k, name, kind, population, recruited, growth: 0,
    buildings: [], workers: { farming: 1, logging: 0, mining: 0, craft: 0, trade: 0, building: 1 }, queue: [] };
}

function reveal(world, house, k, radius) {
  let newPlots = 0;
  for (const n of around(k, radius)) {
    if (house.seen[n]) continue;
    house.seen[n] = true;
    house.surveyed++;
    newPlots++;
  }
  return newPlots;
}

function event(world, house, kind, text, k) {
  house.events.unshift({ id: ++world.serial, tick: world.tick, kind, text, k });
  if (house.events.length > 100) house.events.pop();
}

function addCompany(world, house, city, kind, reserve) {
  const type = companies[kind];
  if (reserve) city.recruited += type.people;
  const id = 'company-' + ++world.serial;
  world.companies[id] = { id, house: house.id, origin: city.k, k: city.k, kind, people: type.people,
    maximum: type.people, morale: 80, supply: 3, experience: 0, formation: 'line', commander: null, orders: [] };
  return world.companies[id];
}

export function foundHouse(world, id, seat, name) {
  requireOrder(typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(id) && id !== 'raiders' && !Object.hasOwn(world.houses, id),
    'Дом уже существует или имеет недопустимое имя.');
  requireOrder(Number.isInteger(seat) && seat >= 1 && seat <= 1024, 'Нет свободного места для высадки.');
  requireOrder(typeof name === 'string' && name.trim(), 'Укажите имя столицы.');
  const k = startHex(seat);
  requireOrder(!holds(world, k), 'Место высадки уже занято.');
  const house = { id, capital: k, surveyed: 0, seen: {}, title: 'chieftain',
    stock: { provisions: 180, timber: 180, stone: 100, iron: 15, silver: 125 },
    accounts: Object.fromEntries(Object.keys(accounts).map((key) => [key, 0])), events: [] };
  progressOf(house);
  const capital = settlement(house, k, name.trim().slice(0, 40), 'capital', 18);
  capital.workers = { farming: 5, logging: 2, mining: 2, craft: 0, trade: 1, building: 1 };
  capital.buildings.push('longhouse');
  world.houses[id] = house;
  world.cities[k] = capital;
  addCompany(world, house, capital, 'scout', true);
  reveal(world, house, k, 3);
  event(world, house, 'founding', 'Основана столица ' + capital.name, k);
  commemorate(house, world.tick, 'founding', 'Основана столица ' + capital.name, 0, k);
  return house;
}

export function newKingdomTraining() {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'raven', 1, 'Храфнхейм');
  const k = tile(col(house.capital) + 3, row(house.capital) - 1);
  const id = 'raiders-' + ++world.serial;
  world.companies[id] = { id, kind: 'raiders', house: 'raiders', k, people: 5, maximum: 5,
    morale: 65, supply: 3, experience: 0, formation: 'line', orders: [] };
  return world;
}

export function visibleTo(world, house, k) {
  return citiesOf(world, house).some((city) => distance(city.k, k) <= settlementTypes[city.kind].influence) ||
    companiesOf(world, house).some((unit) => distance(unit.k, k) <= (unit.kind === 'scout' ? 2 : 1)) ||
    Object.values(world.outposts).some((post) => post.house === house.id && distance(post.k, k) <= 1);
}

export function plotRights(world, k, house) {
  const holder = holds(world, k);
  if (holder?.occupiedBy) return holder.occupiedBy === house.id ? 'occupied' : 'foreign';
  if (holder) return holder.house === house.id ? 'owned' : 'foreign';
  const claims = Object.values(world.cities).filter((city) => distance(city.k, k) <= settlementTypes[city.kind].influence);
  const own = claims.some((city) => city.house === house.id);
  const foreign = claims.some((city) => city.house !== house.id);
  if (own && foreign) return 'contested';
  return own ? 'influence' : foreign ? 'foreign' : 'wild';
}

function outpostInRange(world, city, k) {
  const reach = settlementTypes[city.kind].influence;
  return distance(k, city.k) <= reach && (land(world, k) || ground(k, world.seed) === 'Coast');
}

function plotWork(world, house, city, cities) {
  const work = [];
  for (const k of around(city.k, settlementTypes[city.kind].influence)) {
    if (!house.seen[k] || world.cities[k]) continue;
    const outpost = world.outposts[k];
    if (outpost && (outpost.house !== house.id || outpost.city !== city.k)) continue;
    if (!outpost) {
      if (plotRights(world, k, house) !== 'influence') continue;
      const owner = cities.filter((other) => distance(other.k, k) <= settlementTypes[other.kind].influence)
        .sort((a, b) => distance(a.k, k) - distance(b.k, k) || a.k - b.k)[0];
      if (owner?.k !== city.k) continue;
    }
    const available = terrainWork(ground(k, world.seed), resource(k, world.seed));
    if (!available) continue;
    const project = outposts[outpost?.kind ?? available.project];
    if (!project.job) continue;
    const bonus = outpost?.kind === 'fishery' && knows(house, 'fisheries') ? 1 : 0;
    const yieldAmount = outpost ? (project.yield + bonus) * (outpost.occupiedBy ? 0 : outpost.supply ?? 100) / 100 : available.yield;
    work.push({ k, job: project.job, material: project.material, yield: yieldAmount });
  }
  return work;
}

export function administration(world, house) {
  const capacity = titles[house.title].capacity + (knows(house, 'stewardship') ? 4 : 0) +
    (follows(house, 'elders') ? 4 : 0) - (follows(house, 'brotherhood') ? 2 : 0);
  const settlements = citiesOf(world, house).reduce((sum, city) => sum + settlementTypes[city.kind].admin, 0);
  const posts = Object.values(world.outposts).filter((post) => post.house === house.id)
    .reduce((sum, post) => sum + (outposts[post.kind].admin || 1), 0);
  const used = settlements + posts;
  return { capacity, used, efficiency: Math.max(35, 100 - 2 * Math.max(0, used - capacity)) };
}

function upkeep(world, house, unit) {
  const rights = plotRights(world, unit.k, house);
  const factor = rights === 'owned' || rights === 'influence' ? 1 : rights === 'foreign' ? 1.5 : 1.25;
  return companies[unit.kind].upkeep * factor;
}

function supplyRoute(world, start, end, actor, blocked) {
  const seen = new Set([start]);
  const reach = 7;
  let frontier = [start];
  for (let step = 0; step <= reach && frontier.length; step++) {
    if (frontier.includes(end)) return true;
    const next = [];
    for (const k of frontier) for (const n of neighbours(k)) {
      if (seen.has(n) || !land(world, n) || blocked.has(n)) continue;
      const owner = holds(world, n)?.house;
      if (owner && enemyOf(world, actor, owner)) continue;
      seen.add(n);
      next.push(n);
    }
    frontier = next;
  }
  return false;
}

function updateSupply(world) {
  const units = Object.values(world.companies);
  for (const house of Object.values(world.houses)) {
    const towns = citiesOf(world, house).filter((city) => !city.occupiedBy);
    const hostile = units.filter((unit) => enemyOf(world, house.id, unit.house));
    const blocked = new Set(hostile.flatMap((unit) => around(unit.k)));
    const occupied = new Set(hostile.map((unit) => unit.k));
    for (const post of Object.values(world.outposts).filter((item) => item.house === house.id)) {
      const home = towns.find((city) => city.k === post.city);
      const hasRoute = home && !blocked.has(post.k) && !blocked.has(home.k) && supplyRoute(world, post.k, home.k, house.id, blocked);
      if (hasRoute && !post.occupiedBy) post.supply = 100;
      else if (home && !post.occupiedBy && !occupied.has(post.k) && supplyRoute(world, post.k, home.k, house.id, occupied))
        post.supply = Math.min(post.supply, 75);
      else post.supply = post.supply > 25 ? 25 : 0;
    }
    for (const unit of units.filter((item) => item.house === house.id)) {
      const supplied = !blocked.has(unit.k) && towns.some((city) => distance(city.k, unit.k) <= 4 &&
        !blocked.has(city.k) && supplyRoute(world, unit.k, city.k, house.id, blocked));
      unit.supply = supplied && house.stock.provisions >= upkeep(world, house, unit) ? 3 : Math.max(0, unit.supply - 1);
      if (!unit.supply) unit.morale = Math.max(30, unit.morale - 5);
      else if (unit.fortified) unit.morale = Math.min(100, unit.morale + 3);
    }
  }
}

export function resourceForecast(world, house) {
  const cities = citiesOf(world, house);
  const work = new Map(cities.map((city) => [city.k, plotWork(world, house, city, cities)]));
  const season = timeOfYear(world.tick, world.ticksPerSeason);
  const supply = companiesOf(world, house).map((unit) => ({ upkeep: upkeep(world, house, unit) }));
  const { production, consumption } = stockChange(cities, work, supply, season);
  if (follows(house, 'merchants')) production.silver += cities.reduce((sum, city) => sum + city.workers.trade, 0);
  const admin = administration(world, house);
  for (const key of Object.keys(production)) production[key] = Math.round(production[key] * admin.efficiency) / 100;
  const capacity = storageCapacity(cities);
  const granaries = cities.filter((city) => city.buildings.includes('granary')).length;
  capacity.provisions += granaries * ((knows(house, 'granaries') ? 200 : 0) + (follows(house, 'agrarian') ? 300 : 0));
  return { production, consumption, capacity, season, admin };
}

export function plotPlans(world, house, city, k) {
  if (!valid(k) || !house.seen[k] || holds(world, k) || !outpostInRange(world, city, k) ||
      plotRights(world, k, house) !== 'influence' ||
      Object.values(world.cities).some((other) => other.queue?.some((project) => project.plot === k)))
    return [];
  const work = terrainWork(ground(k, world.seed), resource(k, world.seed));
  const plans = work ? [work.project] : [];
  if (land(world, k) && knows(house, 'fortification')) plans.push('fort');
  if (land(world, k) && distance(city.k, k) >= 2 &&
      !Object.values(world.cities).some((other) => distance(other.k, k) < 3 ||
        other.queue?.some((project) => project.kind === 'settlement' && distance(project.plot, k) < 3))) plans.push('settlement');
  return plans;
}

export function citySlots(city, house) {
  const completed = city.buildings.filter((kind) => buildings[kind].specialty).length;
  const pending = city.queue.filter((project) => project.action === 'build' && buildings[project.kind].specialty).length;
  return { used: completed + pending, max: settlementTypes[city.kind].slots - (house && follows(house, 'agrarian') ? 1 : 0) };
}

export function cityPromotion(city) {
  const project = promotions[city.kind];
  if (!project) return null;
  return { ...project, label: settlementTypes[project.type].label, work: 6,
    available: city.population >= project.population && city.buildings.includes('longhouse') &&
      !city.queue.some((item) => item.action === 'promote') };
}

export function projectTime(city, project, house) {
  let power = constructionPower(city);
  if (project.stonework && knows(house, 'masonry')) power++;
  return Math.ceil(project.left / power);
}

export function buildingAccess(house, kind) {
  const requirement = { smithy: 'smithcraft', shipyard: 'navigation', market: 'logistics' }[kind];
  return !requirement || knows(house, requirement);
}

function queueProject(world, house, city, order) {
  let project;
  const { action, kind, k } = order;
  if (action === 'build') {
    project = entry(buildings, kind);
    requireOrder(project && (!project.capitalOnly || city.kind === 'capital'), 'Это здание здесь недоступно.');
    requireOrder(buildingAccess(house, kind), 'Откройте нужное знание в разделе развития.');
    requireOrder(!city.buildings.includes(kind) && !city.queue.some((p) => p.action === 'build' && p.kind === kind),
      'Такое здание уже построено или стоит в очереди.');
    const slots = citySlots(city, house);
    requireOrder(!project.specialty || slots.used < slots.max, 'Нет свободного специализированного слота.');
  } else if (action === 'develop') {
    requireOrder(plotPlans(world, house, city, k).includes(kind), 'Этот объект нельзя строить на выбранной земле.');
    project = kind === 'settlement' ? settlementProject : outposts[kind];
  } else if (action === 'promote') {
    project = cityPromotion(city);
    requireOrder(project?.available, 'Для нового статуса нужны жители и длинный дом.');
  } else {
    project = entry(companies, kind);
    requireOrder(project?.work && (!project.building || city.buildings.includes(project.building)), 'Такую дружину нельзя собрать здесь.');
    requireOrder(freeWorkers(city) >= project.people, 'Нужны свободные жители для мобилизации.');
    project = { ...project, work: project.work + (follows(house, 'elders') ? 2 : 0) -
      (follows(house, 'brotherhood') ? 1 : 0), cost: { ...project.cost,
      silver: project.cost.silver + (follows(house, 'merchants') ? 10 : 0) } };
  }
  requireOrder(city.queue.length < 6, 'Очередь строительства заполнена.');
  requireOrder(canPay(house.stock, project.cost), 'В хранилище не хватает ресурсов.');
  payMaterials(house.stock, project.cost);
  if (action === 'recruit') city.recruited += project.people;
  city.queue.push({ action, kind, label: project.label, left: project.work, stonework: project.cost.stone >= 40,
    ...(action === 'develop' && { plot: k }) });
}

export function kingdomOrder(world, actor, order) {
  const house = entry(world.houses, actor);
  requireOrder(house && order && typeof order === 'object', 'Укажите дом и приказ.');
  if (order.action === 'learn' || order.action === 'tradition' || order.action === 'title') {
    const title = order.action === 'learn' ? learn(house, order.kind) :
      order.action === 'tradition' ? enact(house, order.kind) : promoteRuler(house);
    const text = order.action === 'learn' ? 'Изучено: ' + title :
      order.action === 'tradition' ? 'Принята традиция: ' + title : 'Получен титул: ' + title;
    event(world, house, 'progress', text, house.capital);
    commemorate(house, world.tick, 'progress-' + order.action + '-' + title, text, 0, house.capital);
    return;
  }
  if (order.action === 'war') {
    const opponent = entry(world.houses, order.target);
    requireOrder(opponent && opponent.id !== house.id && citiesOf(world, opponent).some((c) => house.seen[c.k]),
      'Сначала установите контакт с этим домом.');
    (world.wars ??= {})[relationship(house.id, opponent.id)] = true;
    event(world, house, 'diplomacy', 'Объявлена война дому «' + world.cities[opponent.capital].name + '».', opponent.capital);
    return;
  }
  if (['march', 'attack', 'formation', 'fortify', 'cancel-orders', 'occupy'].includes(order.action)) {
    const unit = entry(world.companies, order.unit);
    requireOrder(unit?.house === house.id, 'Управлять можно только своей дружиной.');
    if (order.action === 'march') {
      const path = Array.isArray(order.path) ? order.path : [order.k];
      requireOrder(path.length && path.length + unit.orders.length <= MAX_WAYPOINTS &&
        unit.orders.every((task) => task.action === 'march'), 'В очереди нет места для маршрута.');
      let from = unit.orders.at(-1)?.k ?? unit.k;
      for (const k of path) {
        requireOrder(land(world, k) && neighbours(from).includes(k), 'Маршрут должен идти по соседним сухопутным гексам.');
        from = k;
      }
      unit.orders.push(...path.map((k) => ({ action: 'march', k })));
    } else if (order.action === 'attack') {
      const defender = entry(world.companies, order.target);
      const preview = previewBattle(world, house.id, unit.id, defender?.id);
      requireOrder(preview && !unit.orders.length, 'Эту дружину сейчас нельзя атаковать.');
      unit.orders.push({ action: 'attack', target: defender.id, k: defender.k });
    } else if (order.action === 'cancel-orders') {
      unit.orders = [];
    } else if (order.action === 'formation') {
      const next = entry(formations, order.kind);
      requireOrder(next && (!next.knowledge || knows(house, next.knowledge)), 'Этот строй пока недоступен.');
      unit.formation = order.kind;
    } else if (order.action === 'fortify') {
      requireOrder(!unit.orders.length, 'Сначала завершите или отмените приказ.');
      unit.fortified = true;
    } else {
      const post = world.outposts[unit.k];
      requireOrder(post && enemyOf(world, post.house, house.id) && !post.occupiedBy && !unit.orders.length,
        'Оккупация возможна на свободном вражеском аванпосте.');
      post.occupiedBy = house.id;
      post.supply = 0;
      const text = 'Оккупирован аванпост «' + outposts[post.kind].label + '».';
      event(world, house, 'war', text, post.k);
      commemorate(house, world.tick, 'occupation-' + post.k, text, 12, post.k);
    }
    return;
  }
  requireOrder(['workers', 'build', 'develop', 'promote', 'recruit'].includes(order.action) && valid(order.city),
    'Неизвестный приказ.');
  const city = world.cities[order.city];
  requireOrder(city?.house === house.id, 'Управлять можно только своим поселением.');
  if (order.action === 'workers') setWorkers(city, order.job, order.count);
  else queueProject(world, house, city, order);
}

export function previewBattle(world, actor, attacking, target) {
  const attacker = entry(world.companies, attacking);
  const defender = entry(world.companies, target);
  const house = entry(world.houses, actor);
  if (!house || attacker?.house !== actor || !defender || !enemyOf(world, actor, defender.house) ||
      !visibleTo(world, house, defender.k)) return null;
  const hexes = distance(attacker.k, defender.k);
  if (!hexes || hexes > (companies[attacker.kind].range || 1)) return null;
  return battlePreview(world, attacker, defender, hexes > 1);
}

function takeLoss(world, unit, count) {
  unit.people -= count;
  unit.morale = Math.max(30, unit.morale - count * 5);
  unit.experience = Math.min(20, unit.experience + (unit.people ? 2 : 0));
  const home = world.cities[unit.origin];
  if (home?.house === unit.house) {
    home.population = Math.max(0, home.population - count);
    home.recruited = Math.max(0, home.recruited - count);
  }
  if (!unit.people) delete world.companies[unit.id];
}

function resolveAttack(world, house, unit, order) {
  const defender = world.companies[order.target];
  if (defender?.k !== order.k || !previewBattle(world, house.id, unit.id, order.target)) {
    event(world, house, 'blocked', 'Атака отменена: цель ушла или вне досягаемости.', unit.k);
    return;
  }
  const ranged = distance(unit.k, defender.k) > 1;
  const result = battleResult(world, unit, defender, ranged);
  unit.fortified = false;
  takeLoss(world, unit, result.attacker);
  takeLoss(world, defender, result.defender);
  event(world, house, 'battle', 'Потери в бою: свои ' + result.attacker + ', противник ' + result.defender + '.', defender.k);
  const other = world.houses[defender.house];
  if (other) event(world, other, 'battle', 'Дружина под ударом. Потери: ' + result.defender + '.', defender.k);
  if (unit.people && !defender.people) {
    if (!ranged) unit.k = defender.k;
    practise(house, 'battles');
    commemorate(house, world.tick, 'victory-' + defender.id, 'Победа над дружиной «' + companies[defender.kind].label + '»', 9, defender.k);
  }
}

function advanceProject(world, house, city) {
  const project = city.queue[0];
  if (!project) return;
  const bonus = project.stonework && knows(house, 'masonry') ? 1 : 0;
  project.left = Math.max(0, project.left - constructionPower(city) - bonus);
  if (project.left || (project.action === 'recruit' && companyAt(world, city.k))) return;
  if (project.action === 'build') {
    city.buildings.push(project.kind);
    if (project.kind === 'market') {
      practise(house, 'markets');
      commemorate(house, world.tick, 'first-market', 'В королевстве открылся первый рынок', 10, city.k);
    }
    if (project.kind === 'shipyard') practise(house, 'ports');
  }
  if (project.action === 'promote') city.kind = promotions[city.kind].type;
  if (project.action === 'recruit') {
    addCompany(world, house, city, project.kind, false);
    practise(house, 'companies');
    commemorate(house, world.tick, 'first-company', 'Клан выставил первую дружину', 8, city.k);
  }
  if (project.action === 'develop') {
    if (project.kind === 'settlement') {
      world.cities[project.plot] = settlement(house, project.plot, 'Новое поселение', 'settlement', 3);
      reveal(world, house, project.plot, 2);
      practise(house, 'settlements');
      commemorate(house, world.tick, 'first-village', 'Клан основал первое поселение', 12, project.plot);
    } else {
      world.outposts[project.plot] = { k: project.plot, house: house.id, city: city.k, kind: project.kind, supply: 100 };
      practise(house, 'sites');
      if (project.kind === 'mine') practise(house, 'mines');
      if (project.kind === 'farm') practise(house, 'farms');
      commemorate(house, world.tick, 'first-' + project.kind, 'Начала работать постройка «' + project.label + '»', 6, project.plot);
    }
  }
  city.queue.shift();
  event(world, house, 'completion', 'Готово: ' + project.label, project.plot ?? city.k);
}

function growCity(city, plentiful) {
  if (!plentiful) return;
  const housing = settlementTypes[city.kind].housing + (city.buildings.includes('longhouse') ? buildings.longhouse.housing : 0);
  if (city.population >= housing) return;
  city.growth += 1 + (city.buildings.includes('well') ? buildings.well.growth : 0);
  if (city.growth < 6) return;
  city.growth -= 6;
  city.population++;
}

export function kingdomTick(world) {
  for (const unit of Object.values(world.companies)) {
    if (!Object.hasOwn(world.companies, unit.id)) continue;
    const order = unit.orders.shift();
    if (!order) continue;
    const house = world.houses[unit.house];
    if (order.action === 'attack') {
      resolveAttack(world, house, unit, order);
      continue;
    }
    if (companyAt(world, order.k) || !neighbours(unit.k).includes(order.k)) {
      unit.orders = [];
      event(world, house, 'blocked', 'Переход прерван: гекс занят.', unit.k);
      continue;
    }
    unit.k = order.k;
    unit.fortified = false;
    const count = reveal(world, house, unit.k, unit.kind === 'scout' ? 2 : 1);
    if (count) {
      practise(house, 'explored', count);
      for (const minimum of [5, 15, 30, 60]) {
        if (progressOf(house).practice.explored >= minimum &&
            commemorate(house, world.tick, 'surveyed-' + minimum, 'Обследовано новых земель: ' + minimum, 8, unit.k))
          practise(house, 'discoveries');
      }
    }
  }
  updateSupply(world);
  for (const house of Object.values(world.houses)) {
    const forecast = resourceForecast(world, house);
    house.stock = storeIncome(house.stock, forecast.capacity, forecast);
    const plentiful = house.stock.provisions >= forecast.consumption.provisions;
    for (const city of citiesOf(world, house)) {
      growCity(city, plentiful);
      advanceProject(world, house, city);
      house.accounts.knowledge += city.workers.craft;
    }
    if (world.cities[house.capital]?.house === house.id) {
      house.accounts.knowledge++;
      if (world.tick % 2 === 0) house.accounts.influence++;
    }
  }
  world.tick++;
  return world;
}
