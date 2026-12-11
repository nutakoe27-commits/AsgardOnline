import { around, distance, ground, neighbours, resource, startHex, valid, water } from './league-map.mjs';
import {
  accounts, buildings, canPay, constructionPower, freeWorkers, outposts, payMaterials,
  setWorkers, stockChange, storageCapacity, storeIncome, terrainWork, timeOfYear,
} from './kingdom-economy.mjs';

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
export const companies = {
  scout: { label: 'Разведчики', art: 'Scout', people: 4, upkeep: 1 },
  levy: { label: 'Ополчение', art: 'Warrior', people: 6, upkeep: 2, work: 4, cost: { timber: 15, iron: 5, silver: 10 } },
  spears: { label: 'Копейщики', art: 'Spearman', people: 6, upkeep: 2, work: 5, cost: { timber: 20, iron: 15, silver: 30 }, building: 'barracks' },
  archers: { label: 'Лучники', art: 'Archer', people: 6, upkeep: 2, work: 5, cost: { timber: 35, iron: 5, silver: 25 }, building: 'barracks' },
};

const entry = (catalogue, key) => typeof key === 'string' && Object.hasOwn(catalogue, key) ? catalogue[key] : null;
const requireOrder = (condition, message) => { if (!condition) throw Error(message); };
const citiesOf = (world, house) => Object.values(world.cities).filter((city) => city.house === house.id);
const companiesOf = (world, house) => Object.values(world.companies).filter((unit) => unit.house === house.id);
const holds = (world, k) => world.cities[k] || world.outposts[k];
const companyAt = (world, k) => Object.values(world.companies).find((unit) => unit.k === k);
const land = (world, k) => valid(k) && !water(ground(k, world.seed)) && ground(k, world.seed) !== 'Mountain';

export function newKingdomWorld(seed = 571, ticksPerSeason = 8) {
  if (!Number.isSafeInteger(seed) || !Number.isSafeInteger(ticksPerSeason) || ticksPerSeason < 1)
    throw Error('Некорректные параметры мира.');
  return { version: 1, seed, tick: 0, ticksPerSeason, serial: 0, houses: {}, cities: {}, outposts: {}, companies: {} };
}

function settlement(house, k, name, kind, population, recruited = 0) {
  return { house: house.id, k, name, kind, population, recruited, growth: 0,
    buildings: [], workers: { farming: 1, logging: 0, mining: 0, craft: 0, trade: 0, building: 1 }, queue: [] };
}

function reveal(world, house, k, radius) {
  for (const n of around(k, radius)) {
    if (house.seen[n]) continue;
    house.seen[n] = true;
    house.surveyed++;
  }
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
  requireOrder(typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(id) && !Object.hasOwn(world.houses, id),
    'Дом уже существует или имеет недопустимое имя.');
  requireOrder(Number.isInteger(seat) && seat >= 1 && seat <= 1024, 'Нет свободного места для высадки.');
  requireOrder(typeof name === 'string' && name.trim(), 'Укажите имя столицы.');
  const k = startHex(seat);
  requireOrder(!holds(world, k), 'Место высадки уже занято.');
  const house = { id, capital: k, surveyed: 0, seen: {}, title: 'chieftain',
    stock: { provisions: 180, timber: 180, stone: 100, iron: 15, silver: 125 },
    accounts: Object.fromEntries(Object.keys(accounts).map((key) => [key, 0])), events: [] };
  const capital = settlement(house, k, name.trim().slice(0, 40), 'capital', 18);
  capital.workers = { farming: 5, logging: 2, mining: 2, craft: 0, trade: 1, building: 1 };
  capital.buildings.push('longhouse');
  world.houses[id] = house;
  world.cities[k] = capital;
  addCompany(world, house, capital, 'scout', true);
  reveal(world, house, k, 3);
  event(world, house, 'founding', 'Основана столица ' + capital.name, k);
  return house;
}

export function plotRights(world, k, house) {
  const holder = holds(world, k);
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
    const project = outposts[available.project];
    const yieldAmount = outpost ? project.yield * (outpost.supply ?? 100) / 100 : available.yield;
    work.push({ k, job: project.job, material: project.material, yield: yieldAmount });
  }
  return work;
}

const administrativeCapacity = { chieftain: 12, jarl: 24, highJarl: 36, king: 48, highKing: 60 };
export function administration(world, house) {
  const capacity = administrativeCapacity[house.title];
  const settlements = citiesOf(world, house).reduce((sum, city) => sum + settlementTypes[city.kind].admin, 0);
  const posts = Object.values(world.outposts).filter((post) => post.house === house.id).length;
  const used = settlements + posts;
  return { capacity, used, efficiency: Math.max(35, 100 - 2 * Math.max(0, used - capacity)) };
}

function upkeep(world, house, unit) {
  const rights = plotRights(world, unit.k, house);
  const factor = rights === 'owned' || rights === 'influence' ? 1 : rights === 'foreign' ? 1.5 : 1.25;
  return companies[unit.kind].upkeep * factor;
}

export function resourceForecast(world, house) {
  const cities = citiesOf(world, house);
  const work = new Map(cities.map((city) => [city.k, plotWork(world, house, city, cities)]));
  const season = timeOfYear(world.tick, world.ticksPerSeason);
  const supply = companiesOf(world, house).map((unit) => ({ upkeep: upkeep(world, house, unit) }));
  const { production, consumption } = stockChange(cities, work, supply, season);
  const admin = administration(world, house);
  for (const key of Object.keys(production)) production[key] = Math.round(production[key] * admin.efficiency) / 100;
  return { production, consumption, capacity: storageCapacity(cities), season, admin };
}

export function plotPlans(world, house, city, k) {
  if (!valid(k) || !house.seen[k] || holds(world, k) || !outpostInRange(world, city, k) ||
      plotRights(world, k, house) !== 'influence' ||
      Object.values(world.cities).some((other) => other.queue?.some((project) => project.plot === k)))
    return [];
  const work = terrainWork(ground(k, world.seed), resource(k, world.seed));
  const plans = work ? [work.project] : [];
  if (land(world, k) && distance(city.k, k) >= 2 &&
      !Object.values(world.cities).some((other) => distance(other.k, k) < 3 ||
        other.queue?.some((project) => project.kind === 'settlement' && distance(project.plot, k) < 3))) plans.push('settlement');
  return plans;
}

export function citySlots(city) {
  const completed = city.buildings.filter((kind) => buildings[kind].specialty).length;
  const pending = city.queue.filter((project) => project.action === 'build' && buildings[project.kind].specialty).length;
  return { used: completed + pending, max: settlementTypes[city.kind].slots };
}

export function cityPromotion(city) {
  const project = promotions[city.kind];
  if (!project) return null;
  return { ...project, label: settlementTypes[project.type].label, work: 6,
    available: city.population >= project.population && city.buildings.includes('longhouse') &&
      !city.queue.some((item) => item.action === 'promote') };
}

function queueProject(world, house, city, order) {
  let project;
  const { action, kind, k } = order;
  if (action === 'build') {
    project = entry(buildings, kind);
    requireOrder(project && (!project.capitalOnly || city.kind === 'capital'), 'Это здание здесь недоступно.');
    requireOrder(!city.buildings.includes(kind) && !city.queue.some((p) => p.action === 'build' && p.kind === kind),
      'Такое здание уже построено или стоит в очереди.');
    const slots = citySlots(city);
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
  }
  requireOrder(city.queue.length < 6, 'Очередь строительства заполнена.');
  requireOrder(canPay(house.stock, project.cost), 'В хранилище не хватает ресурсов.');
  payMaterials(house.stock, project.cost);
  if (action === 'recruit') city.recruited += project.people;
  city.queue.push({ action, kind, label: project.label, left: project.work, ...(action === 'develop' && { plot: k }) });
}

export function kingdomOrder(world, actor, order) {
  const house = entry(world.houses, actor);
  requireOrder(house && order && typeof order === 'object', 'Укажите дом и приказ.');
  if (order.action === 'march') {
    const unit = entry(world.companies, order.unit);
    requireOrder(unit?.house === house.id && !unit.orders.length && valid(order.k) &&
      neighbours(unit.k).includes(order.k) && land(world, order.k) && !companyAt(world, order.k),
      'Дружина может перейти на один свободный соседний гекс.');
    unit.orders.push({ action: 'march', k: order.k });
    return;
  }
  requireOrder(['workers', 'build', 'develop', 'promote', 'recruit'].includes(order.action) && valid(order.city),
    'Неизвестный приказ.');
  const city = world.cities[order.city];
  requireOrder(city?.house === house.id, 'Управлять можно только своим поселением.');
  if (order.action === 'workers') setWorkers(city, order.job, order.count);
  else queueProject(world, house, city, order);
}

function advanceProject(world, house, city) {
  const project = city.queue[0];
  if (!project) return;
  project.left = Math.max(0, project.left - constructionPower(city));
  if (project.left || (project.action === 'recruit' && companyAt(world, city.k))) return;
  if (project.action === 'build') city.buildings.push(project.kind);
  if (project.action === 'promote') city.kind = promotions[city.kind].type;
  if (project.action === 'recruit') addCompany(world, house, city, project.kind, false);
  if (project.action === 'develop') {
    if (project.kind === 'settlement') {
      world.cities[project.plot] = settlement(house, project.plot, 'Новое поселение', 'settlement', 3);
      reveal(world, house, project.plot, 2);
    } else {
      world.outposts[project.plot] = { k: project.plot, house: house.id, city: city.k, kind: project.kind, supply: 100 };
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
    const order = unit.orders.shift();
    if (!order) continue;
    const house = world.houses[unit.house];
    if (companyAt(world, order.k)) {
      event(world, house, 'blocked', 'Переход прерван: гекс занят.', unit.k);
      continue;
    }
    unit.k = order.k;
    reveal(world, house, unit.k, unit.kind === 'scout' ? 2 : 1);
  }
  for (const house of Object.values(world.houses)) {
    const forecast = resourceForecast(world, house);
    house.stock = storeIncome(house.stock, forecast.capacity, forecast);
    const plentiful = house.stock.provisions >= forecast.consumption.provisions;
    for (const city of citiesOf(world, house)) {
      growCity(city, plentiful);
      advanceProject(world, house, city);
    }
  }
  world.tick++;
  return world;
}
