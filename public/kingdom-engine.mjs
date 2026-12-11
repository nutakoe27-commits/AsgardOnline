import { around, col, distance, MAX_WAYPOINTS, neighbours, row, startHex, tile, valid, water } from './league-map.mjs';
import { atlasRoute, ground, resource } from './kingdom-map.mjs';
import {
  accounts, buildings, canPay, constructionPower, freeWorkers, outposts, payMaterials,
  setWorkers, stockChange, storageCapacity, storeIncome, terrainWork, timeOfYear,
} from './kingdom-economy.mjs';
import {
  commemorate, enact, follows, knows, learn, practise, progressOf, promoteRuler, queuedStudy, queueKnowledge, titles,
} from './kingdom-progress.mjs';
import { battlePreview, battleResult, companies, companyPaths, formations } from './kingdom-war.mjs';
import { commerceActions, commerceOrder, raid, tickTrade, unloadSpoils } from './kingdom-trade.mjs';
import { blessing, divineSight, finalTick, seasonalForecast, seasonalOrder, seasonalTick } from './kingdom-season.mjs';
import { allocateFreeWorkers, automateCity, repairPost, setAutomation } from './kingdom-automation.mjs';
import { heroExperience, heroFrom, heroOrder } from './kingdom-heroes.mjs';
import { collectTribute, diplomaticOrder, pactWith, politics } from './kingdom-pacts.mjs';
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
export const navigable = (world, unit, k) => valid(k) &&
  (companies[unit.kind].naval ? water(ground(k, world.seed)) : land(world, k));
const relationship = (a, b) => [a, b].sort().join('/');
export const enemyOf = (world, a, b) => a !== b && (a === 'raiders' || b === 'raiders' || world.wars?.[relationship(a, b)] === true);
const capacityOf = (world, house) => resourceForecast(world, house).capacity;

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

function addCompany(world, house, city, kind, reserve, k = city.k) {
  const type = companies[kind];
  if (reserve) city.recruited += type.people;
  const id = 'company-' + ++world.serial;
  world.companies[id] = { id, house: house.id, origin: city.k, k, kind, people: type.people,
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
  const trader = foundHouse(world, 'silver-shore', 2, 'Серебряный берег');
  const original = trader.capital;
  const site = around(house.capital, 6).filter((plot) => distance(plot, house.capital) === 6 && land(world, plot))
    .sort((a, b) => distance(a, tile(col(house.capital) + 6, row(house.capital))) -
      distance(b, tile(col(house.capital) + 6, row(house.capital))) || a - b)[0];
  if (site !== undefined) {
    world.cities[site] = { ...world.cities[original], k: site };
    delete world.cities[original];
    trader.capital = site;
    trader.seen = {};
    trader.surveyed = 0;
    reveal(world, trader, site, 3);
    world.cities[site].buildings.push('market');
    for (const unit of companiesOf(world, trader)) { unit.k = site; unit.origin = site; }
    world.trainingTrader = trader.id;
    commerceOrder(world, trader, { action: 'sell', material: 'stone', amount: 25, price: 20 },
      (owner) => capacityOf(world, owner));
  }
  const k = tile(col(house.capital) + 3, row(house.capital) - 1);
  const id = 'raiders-' + ++world.serial;
  world.companies[id] = { id, kind: 'raiders', house: 'raiders', k, people: 5, maximum: 5,
    morale: 65, supply: 3, experience: 0, formation: 'line', orders: [] };
  return world;
}

export function visibleTo(world, house, k) {
  return citiesOf(world, house).some((city) => distance(city.k, k) <= settlementTypes[city.kind].influence) ||
    companiesOf(world, house).some((unit) => distance(unit.k, k) <= (unit.kind === 'scout' ? 2 : 1)) ||
    Object.values(world.outposts).some((post) => post.house === house.id && distance(post.k, k) <= 1) ||
    divineSight(world, house).includes(k);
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
  if (city.occupiedBy) return [];
  const work = [];
  const plots = new Set([
    ...around(city.k, settlementTypes[city.kind].influence),
    ...Object.values(world.outposts).filter((post) => post.city === city.k).map((post) => post.k),
  ]);
  for (const k of plots) {
    if (!house.seen[k] || world.cities[k]) continue;
    const outpost = world.outposts[k];
    if (outpost && (outpost.house !== house.id || outpost.city !== city.k)) continue;
    if (!outpost) {
      if (plotRights(world, k, house) !== 'influence') continue;
      const owner = cities.filter((other) => distance(other.k, k) <= settlementTypes[other.kind].influence)
        .sort((a, b) => distance(a.k, k) - distance(b.k, k) || a.k - b.k)[0];
      if (owner?.k !== city.k) continue;
    }
    const available = outpost ? { project: outpost.kind, yield: 0 } : terrainWork(ground(k, world.seed), resource(k, world.seed));
    if (!available) continue;
    const project = outposts[outpost?.kind ?? available.project];
    if (!project.job) continue;
    const bonus = outpost?.kind === 'fishery' && knows(house, 'fisheries') ? 1 : 0;
    const specialized = outpost?.specialty === 'industry' ? 3 : outpost?.specialty === 'guard' ? -1 : 0;
    const yieldAmount = outpost ? (project.yield + bonus + specialized) *
      (outpost.occupiedBy ? 0 : outpost.supply ?? 100) / 100 * (outpost.damaged ? .5 : 1) : available.yield;
    const material = outpost?.specialty === 'export' ? 'silver' : project.material;
    work.push({ k, job: project.job, material, yield: yieldAmount, workers: outpost?.specialty === 'industry' ? 2 : 1 });
  }
  return work;
}

export function administration(world, house) {
  const capacity = titles[house.title].capacity + (knows(house, 'stewardship') ? 4 : 0) +
    (follows(house, 'elders') ? 4 : 0) - (follows(house, 'brotherhood') ? 2 : 0) +
    (follows(house, 'chieftainRule') ? 3 : 0);
  const extra = follows(house, 'settlers') ? .5 : 0;
  const settlements = citiesOf(world, house).reduce((sum, city) =>
    sum + settlementTypes[city.kind].admin + (city.kind === 'capital' ? 0 : extra), 0);
  const posts = Object.values(world.outposts).filter((post) => post.house === house.id)
    .reduce((sum, post) => sum + (outposts[post.kind].admin || 1), 0);
  const used = settlements + posts;
  return { capacity, used, efficiency: Math.max(35, 100 - 2 * Math.max(0, used - capacity)) };
}

function upkeep(world, house, unit) {
  const rights = plotRights(world, unit.k, house);
  const factor = rights === 'owned' || rights === 'influence' ? 1 : rights === 'foreign' ? 1.5 : 1.25;
  const ships = companies[unit.kind].naval && follows(house, 'sailors') ? 1 : 0;
  const distanceCost = factor > 1 && follows(house, 'guardians') ? 1 : 0;
  return (companies[unit.kind].upkeep + ships + distanceCost + Number(unit.path === 'veteran')) * factor;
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
      const nearbyCamp = Object.values(world.outposts).some((post) => post.house === house.id && !post.occupiedBy &&
        post.kind === 'camp' && post.supply > 25 && distance(unit.k, post.k) <= 2);
      const naval = companies[unit.kind].naval;
      const port = naval && towns.some((city) => dockHexes(world, city).some((k) =>
        distance(unit.k, k) <= 3 && !blocked.has(k) &&
        atlasRoute(world, unit.k, k, { afloat: true, limit: 3, blocked: (plot) => blocked.has(plot) || !navigable(world, unit, plot) })));
      const supplied = !blocked.has(unit.k) && (port || nearbyCamp || (!naval && towns.some((city) => distance(city.k, unit.k) <= 4 &&
        !blocked.has(city.k) && supplyRoute(world, unit.k, city.k, house.id, blocked))));
      const reserve = naval && (heroFrom(world, unit)?.specialty === 'sea' || follows(house, 'sailors')) ? 4 : 3;
      unit.supply = supplied && house.stock.provisions >= upkeep(world, house, unit) ? reserve : Math.max(0, unit.supply - 1);
      if (!unit.supply) unit.morale = Math.max(30, unit.morale - 5);
      else if (unit.fortified) unit.morale = Math.min(100, unit.morale + (follows(house, 'ancestors') ? 6 : 3));
    }
  }
}

export function resourceForecast(world, house) {
  const allCities = citiesOf(world, house);
  const cities = allCities.filter((city) => !city.occupiedBy);
  const work = new Map(cities.map((city) => [city.k, plotWork(world, house, city, cities)]));
  const season = timeOfYear(world.tick, world.ticksPerSeason);
  const supply = companiesOf(world, house).map((unit) => ({ upkeep: upkeep(world, house, unit) }));
  const { production, consumption } = stockChange(cities, work, supply, season);
  consumption.silver += companiesOf(world, house).reduce((sum, unit) => sum + (companies[unit.kind].silver ?? 0), 0);
  seasonalForecast(world, house, production);
  if (follows(house, 'merchants')) production.silver += cities.reduce((sum, city) => sum + city.workers.trade, 0);
  if (follows(house, 'raiders')) production.silver = Math.max(0, production.silver - cities.filter((city) => city.buildings.includes('market')).length);
  production.silver += cities.filter((city) => city.buildings.includes('market') && heroFrom(world, city)?.specialty === 'trade').length * 2;
  production.silver += cities.filter((city) => city.buildings.includes('royalMint')).length * 4;
  if (house.law === 'market') production.silver += cities.filter((city) => city.buildings.includes('market')).length * 2;
  const admin = administration(world, house);
  for (const key of Object.keys(production)) production[key] = Math.round(production[key] * admin.efficiency) / 100;
  const capacity = storageCapacity(allCities);
  const granaries = allCities.filter((city) => city.buildings.includes('granary')).length;
  capacity.provisions += granaries * ((knows(house, 'granaries') ? 200 : 0) + (follows(house, 'agrarian') ? 300 : 0));
  if (house.law === 'stores') capacity.provisions += 300;
  return { production, consumption, capacity, season, admin };
}

export function plotPlans(world, house, city, k) {
  if (!valid(k) || !house.seen[k] || holds(world, k) ||
      Object.values(world.cities).some((other) => other.queue?.some((project) => project.plot === k)))
    return [];
  const rights = plotRights(world, k, house);
  const expedition = rights === 'wild' && distance(city.k, k) <= 7 && companyAt(world, k)?.house === house.id && land(world, k);
  if (!(outpostInRange(world, city, k) && rights === 'influence') && !expedition) return [];
  const work = terrainWork(ground(k, world.seed), resource(k, world.seed));
  const plans = work ? [work.project] : [];
  if (land(world, k) && knows(house, 'fortification')) plans.push('fort');
  if (land(world, k) && knows(house, 'logistics')) plans.push('tradePost');
  if (land(world, k) && knows(house, 'shieldWall')) plans.push('camp');
  if (land(world, k) && knows(house, 'navigation')) plans.push('watchtower');
  if (land(world, k) && knows(house, 'assembly')) plans.push('shrine');
  if (ground(k, world.seed) === 'Coast' && knows(house, 'navigation')) plans.push('harbor');
  if (land(world, k) && distance(city.k, k) >= 2 &&
      !Object.values(world.cities).some((other) => distance(other.k, k) < 3 ||
        other.queue?.some((project) => project.kind === 'settlement' && distance(project.plot, k) < 3))) plans.push('settlement');
  return plans;
}

const roadAccess = (world, house, k) => {
  const rights = plotRights(world, k, house);
  if (!house.seen[k] || rights === 'occupied') return false;
  if (rights !== 'foreign' && rights !== 'contested') return true;
  const holder = holds(world, k);
  const others = holder ? [holder.occupiedBy ?? holder.house] : Object.values(world.cities)
    .filter((city) => distance(city.k, k) <= settlementTypes[city.kind].influence).map((city) => city.house);
  return others.every((other) => other === house.id || pactWith(world, house.id, other)?.accepted);
};

export function roadPlan(world, house, city, k) {
  if (!knows(house, 'masonry') || !valid(k) || k === city.k || !roadAccess(world, house, k)) return null;
  const path = atlasRoute(world, city.k, k, { limit: 12, blocked: (plot) => !roadAccess(world, house, plot) });
  if (!path) return null;
  const pending = new Set(citiesOf(world, house).flatMap((item) => item.queue.flatMap((project) => project.path || [])));
  const newPlots = path.filter((plot) => !world.roads?.[plot] && !pending.has(plot));
  if (!newPlots.length) return null;
  return { path: newPlots, work: Math.max(1, newPlots.length * 2 - (house.law === 'roads' ? 2 : 0)),
    label: 'Дорога', cost: { timber: newPlots.length * 8, stone: newPlots.length * 5 } };
}

export const mineProfiles = {
  industry: { label: 'Промышленная', effect: 'Добыча больше на 3. Требуются два работника.' },
  guard: { label: 'Укреплённая', effect: 'Запас лучше защищён от набега. Добыча меньше на 1.' },
  export: { label: 'Торговая', effect: 'Доход поступает в серебре. Шахта больше не пополняет запас железа.' },
};

export function foundationProject(house) {
  return follows(house, 'settlers') ? { ...settlementProject, cost: { timber: 120, stone: 50, silver: 80 } } : settlementProject;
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
  if (house.heroes?.[city.governor]?.specialty === 'building') power++;
  return Math.ceil(project.left / power);
}

export function buildingAccess(house, kind) {
  if (kind === 'greatTemple') return titles[house.title].capacity >= 36 && knows(house, 'assembly') && house.accounts.favour >= 12;
  if (kind === 'royalMint') return titles[house.title].capacity >= 36 && knows(house, 'treaties');
  const requirement = { smithy: 'smithcraft', shipyard: 'navigation', market: 'logistics' }[kind];
  return !requirement || knows(house, requirement);
}

function dockHexes(world, city) {
  return [
    ...neighbours(city.k).filter((k) => ground(k, world.seed) === 'Coast'),
    ...Object.values(world.outposts).filter((post) => post.city === city.k && post.kind === 'harbor' &&
      post.house === city.house && !post.occupiedBy).map((post) => post.k),
  ];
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
    project = kind === 'settlement' ? foundationProject(house) : outposts[kind];
  } else if (action === 'road') {
    project = roadPlan(world, house, city, k);
    requireOrder(project, 'Откройте каменную кладку и выберите доступный гекс для дороги.');
  } else if (action === 'promote') {
    project = cityPromotion(city);
    requireOrder(project?.available, 'Для нового статуса нужны жители и длинный дом.');
  } else {
    project = entry(companies, kind);
    requireOrder(project?.work && (!project.building || city.buildings.includes(project.building)), 'Такую дружину нельзя собрать здесь.');
    requireOrder(project.mercenary || freeWorkers(city) >= project.people, 'Нужны свободные жители для мобилизации.');
    requireOrder(!project.naval || dockHexes(world, city).length, 'Для спуска корабля нужен берег или порт.');
    project = { ...project, work: project.work + (follows(house, 'elders') ? 2 : 0) + (follows(house, 'assemblyRule') ? 1 : 0) -
      (follows(house, 'brotherhood') ? 1 : 0), cost: { ...project.cost,
      silver: project.cost.silver + (follows(house, 'merchants') ? 10 : 0) } };
  }
  requireOrder(city.queue.length < 6, 'Очередь строительства заполнена.');
  requireOrder(canPay(house.stock, project.cost), 'В хранилище не хватает ресурсов.');
  payMaterials(house.stock, project.cost);
  if (action === 'recruit' && !project.mercenary) city.recruited += project.people;
  city.queue.push({ action, kind, label: project.label, left: project.work, stonework: project.cost.stone >= 40,
    ...(action === 'develop' && { plot: k }), ...(action === 'road' && { path: project.path }) });
}

export function kingdomOrder(world, actor, order) {
  const house = entry(world.houses, actor);
  requireOrder(house && order && typeof order === 'object', 'Укажите дом и приказ.');
  requireOrder(!world.result, 'Сезон завершён.');
  if (order.action === 'queue-study' || order.action === 'cancel-study') {
    queueKnowledge(house, order.kind, order.action === 'cancel-study');
    return;
  }
  if (politics.has(order.action)) {
    diplomaticOrder(world, house, order, enemyOf, event);
    return;
  }
  if (['invite-hero', 'command-hero', 'governor-hero'].includes(order.action)) {
    event(world, house, 'hero', heroOrder(world, house, order), house.capital);
    return;
  }
  if (order.action === 'ritual' || order.action === 'sacred-quest') {
    const text = seasonalOrder(world, house, order);
    event(world, house, 'myth', text, order.k ?? house.capital);
    return;
  }
  if (commerceActions.has(order.action)) {
    commerceOrder(world, house, order, (owner) => capacityOf(world, owner));
    return;
  }
  if (order.action === 'specialize-mine') {
    const post = valid(order.k) && world.outposts[order.k];
    requireOrder(post?.house === house.id && post.kind === 'mine' && !post.occupiedBy &&
      !post.specialty && knows(house, 'smithcraft') && entry(mineProfiles, order.kind), 'Эта специализация недоступна.');
    payMaterials(house.stock, { timber: 20, stone: 15, silver: 20 });
    post.specialty = order.kind;
    return;
  }
  if (order.action === 'repair-post') {
    repairPost(valid(order.k) ? world.outposts[order.k] : null, house);
    event(world, house, 'repair', 'Аванпост отремонтирован.', order.k);
    return;
  }
  if (order.action === 'learn' || order.action === 'tradition' || order.action === 'title') {
    const title = order.action === 'learn' ? learn(house, order.kind) :
      order.action === 'tradition' ? enact(house, order.kind) : promoteRuler(house);
    const text = order.action === 'learn' ? 'Изучено: ' + title :
      order.action === 'tradition' ? 'Принята традиция: ' + title : 'Получен титул: ' + title;
    event(world, house, 'progress', text, house.capital);
    commemorate(house, world.tick, 'progress-' + order.action + '-' + title, text, 0, house.capital);
    return;
  }
  if (order.action === 'war' || order.action === 'offer-truce' || order.action === 'accept-truce') {
    const opponent = entry(world.houses, order.target);
    requireOrder(opponent && opponent.id !== house.id &&
      (citiesOf(world, opponent).some((c) => house.seen[c.k]) || enemyOf(world, house.id, opponent.id)),
      'Сначала установите контакт с этим домом.');
    const key = relationship(house.id, opponent.id);
    const title = world.cities[opponent.capital].name;
    const activeWar = enemyOf(world, house.id, opponent.id);
    if (order.action === 'war') {
      requireOrder(!activeWar, 'Война уже объявлена.');
      requireOrder(!pactWith(world, house.id, opponent.id)?.accepted, 'Сначала прекратите действующее соглашение.');
      (world.wars ??= {})[key] = true;
      event(world, house, 'diplomacy', 'Объявлена война дому «' + title + '».', opponent.capital);
    } else if (order.action === 'offer-truce') {
      requireOrder(activeWar, 'Дома уже в мире.');
      (world.truces ??= {})[key] = house.id;
      event(world, opponent, 'diplomacy', 'Противник предлагает перемирие.', opponent.capital);
    } else {
      requireOrder(activeWar && world.truces?.[key] === opponent.id, 'Предложение перемирия отсутствует.');
      delete world.wars[key];
      delete world.truces[key];
      for (const post of Object.values(world.outposts))
        if ([post.house, post.occupiedBy].includes(house.id) && [post.house, post.occupiedBy].includes(opponent.id))
          delete post.occupiedBy;
      for (const city of Object.values(world.cities))
        if ([city.house, city.occupiedBy].includes(house.id) && [city.house, city.occupiedBy].includes(opponent.id))
          delete city.occupiedBy;
      event(world, house, 'diplomacy', 'Заключено перемирие с домом «' + title + '».', opponent.capital);
      event(world, opponent, 'diplomacy', 'Перемирие принято.', opponent.capital);
    }
    return;
  }
  if (['march', 'attack', 'formation', 'fortify', 'cancel-orders', 'occupy', 'raid', 'siege', 'raze-outpost',
    'demobilize', 'expedition', 'company-path'].includes(order.action)) {
    const unit = entry(world.companies, order.unit);
    requireOrder(unit?.house === house.id, 'Управлять можно только своей дружиной.');
    if (order.action === 'march') {
      const path = Array.isArray(order.path) ? order.path : [order.k];
      requireOrder(path.length && path.length + unit.orders.length <= MAX_WAYPOINTS &&
        unit.orders.every((task) => task.action === 'march'), 'В очереди нет места для маршрута.');
      let from = unit.orders.at(-1)?.k ?? unit.k;
      for (const k of path) {
        requireOrder(navigable(world, unit, k) && neighbours(from).includes(k), 'Маршрут должен идти по соседним доступным гексам.');
        from = k;
      }
      unit.orders.push(...path.map((k) => ({ action: 'march', k })));
    } else if (order.action === 'attack') {
      const defender = entry(world.companies, order.target);
      const preview = previewBattle(world, house.id, unit.id, defender?.id);
      requireOrder(preview && !unit.orders.length, 'Эту дружину сейчас нельзя атаковать.');
      unit.orders.push({ action: 'attack', target: defender.id, k: defender.k });
    } else if (order.action === 'demobilize') {
      const home = world.cities[unit.origin];
      requireOrder(home?.house === house.id && !home.occupiedBy && !unit.orders.length &&
        (unit.k === home.k || (companies[unit.kind].naval && dockHexes(world, home).includes(unit.k))),
      'Распустить дружину можно в её поселении или порту.');
      if (!companies[unit.kind].mercenary) home.recruited -= unit.people;
      delete world.companies[unit.id];
      event(world, house, 'war', 'Дружина распущена.', home.k);
    } else if (order.action === 'expedition') {
      const k = order.k;
      const home = world.cities[unit.origin];
      requireOrder(companies[unit.kind].naval && knows(house, 'voyages') && unit.people >= 5 && unit.supply &&
        !unit.orders.length && home?.house === house.id && valid(k) && neighbours(unit.k).includes(k) &&
        house.seen[k] && land(world, k) && plotRights(world, k, house) === 'wild' && !companyAt(world, k) &&
        !Object.values(world.cities).some((city) => distance(city.k, k) < 3 ||
          city.queue.some((project) => project.kind === 'settlement' && distance(project.plot, k) < 3)),
      'Для экспедиции нужны снабжённый корабль, дальние плавания и свободное побережье.');
      payMaterials(house.stock, { timber: 75, provisions: 65, silver: 35 });
      unit.people -= 3;
      unit.maximum = Math.max(unit.people, unit.maximum - 3);
      home.recruited -= 3;
      home.population -= 3;
      world.cities[k] = settlement(house, k, 'Заморское поселение', 'settlement', 3);
      reveal(world, house, k, 3);
      practise(house, 'settlements');
      commemorate(house, world.tick, 'first-voyage', 'Корабль основал заморское поселение.', 14, k);
      event(world, house, 'expedition', 'Основано заморское поселение.', k);
    } else if (order.action === 'cancel-orders') {
      unit.orders = [];
    } else if (order.action === 'formation') {
      const next = entry(formations, order.kind);
      requireOrder(next && (!next.knowledge || knows(house, next.knowledge)), 'Этот строй пока недоступен.');
      unit.formation = order.kind;
    } else if (order.action === 'company-path') {
      requireOrder(unit.experience >= 4 && !unit.path && entry(companyPaths, order.kind), 'Специализация доступна дружине с опытом 4.');
      unit.path = order.kind;
    } else if (order.action === 'fortify') {
      requireOrder(!unit.orders.length, 'Сначала завершите или отмените приказ.');
      unit.fortified = true;
    } else if (order.action === 'raid') {
      requireOrder(!unit.orders.length, 'Сначала завершите приказ.');
      raid(world, house, unit, (owner) => capacityOf(world, owner));
    } else if (order.action === 'siege') {
      const target = world.cities[unit.k];
      requireOrder(target && !target.occupiedBy && enemyOf(world, house.id, target.house) &&
        unit.supply && unit.people >= 3 && !unit.orders.length && !companies[unit.kind].naval,
      'Для осады нужна снабжённая дружина в городе противника.');
      const required = 2 + Number(target.kind === 'capital') + Number(target.buildings.includes('palisade'));
      unit.orders.push({ action: 'siege', k: target.k, left: required });
    } else if (order.action === 'raze-outpost') {
      const post = world.outposts[unit.k];
      requireOrder(post?.occupiedBy === house.id && !unit.orders.length, 'Сначала займите аванпост.');
      payMaterials(house.stock, { timber: 20, silver: 20 });
      delete world.outposts[unit.k];
      event(world, house, 'war', 'Занятый аванпост разобран.', unit.k);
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
  if (order.action === 'move-capital') {
    const old = world.cities[house.capital];
    const next = valid(order.city) && world.cities[order.city];
    requireOrder(old?.occupiedBy && next?.house === house.id && next.kind === 'city' && !next.occupiedBy,
      'Перенести столицу можно в свой свободный город после её захвата.');
    payMaterials(house.stock, { silver: 60, timber: 35 });
    old.kind = 'city';
    next.kind = 'capital';
    house.capital = next.k;
    event(world, house, 'diplomacy', 'Столица перенесена в город «' + next.name + '».', next.k);
    return;
  }
  requireOrder(['workers', 'build', 'develop', 'promote', 'recruit', 'road', 'automation'].includes(order.action) && valid(order.city),
    'Неизвестный приказ.');
  const city = world.cities[order.city];
  requireOrder(city?.house === house.id, 'Управлять можно только своим поселением.');
  requireOrder(!city.occupiedBy, 'Поселение оккупировано.');
  if (order.action === 'workers') setWorkers(city, order.job, order.count);
  else if (order.action === 'automation') setAutomation(city, order);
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
  if (unit.people) heroExperience(world, unit, 2);
  const home = world.cities[unit.origin];
  if (home?.house === unit.house && !companies[unit.kind].mercenary) {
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
    if (defender.loot && !unit.loot) unit.loot = defender.loot;
    if (!ranged && navigable(world, unit, defender.k)) unit.k = defender.k;
    practise(house, 'battles');
    commemorate(house, world.tick, 'victory-' + defender.id, 'Победа над дружиной «' + companies[defender.kind].label + '»', 9, defender.k);
    if (defender.kind === 'draugr' &&
        commemorate(house, world.tick, 'first-draugr', 'Клан остановил драугров во время Рагнарёка.', 5, defender.k)) practise(house, 'honours');
  }
}

function wakeDraugr(world) {
  if (world.chapter !== 'Рагнарёк') return;
  for (const threat of Object.values(world.companies).filter((unit) => unit.kind === 'draugr')) {
    const target = Object.values(world.companies).filter((unit) => world.houses[unit.house] && !companies[unit.kind].naval &&
      distance(unit.k, threat.k) <= 2).sort((a, b) => distance(a.k, threat.k) - distance(b.k, threat.k))[0];
    if (!target) continue;
    if (distance(target.k, threat.k) === 1) {
      if (world.tick % 2 !== 0) continue;
      const { attacker, defender } = battleResult(world, threat, target, false);
      takeLoss(world, threat, attacker);
      takeLoss(world, target, defender);
      const house = world.houses[target.house];
      event(world, house, 'battle', 'Драугры напали на дружину · потери ' + defender + '.', target.k);
      if (target.people && !threat.people) commemorate(house, world.tick, 'first-draugr',
        'Клан остановил драугров во время Рагнарёка.', 5, target.k);
    } else {
      const next = neighbours(threat.k).find((k) => land(world, k) && !companyAt(world, k) && distance(k, target.k) === 1);
      if (next !== undefined) threat.k = next;
    }
  }
}
function advanceProject(world, house, city) {
  if (city.occupiedBy) return;
  const project = city.queue[0];
  if (!project) return;
  const bonus = Number(project.stonework && knows(house, 'masonry')) + Number(heroFrom(world, city)?.specialty === 'building');
  project.left = Math.max(0, project.left - constructionPower(city) - bonus);
  const recruitAt = project.action === 'recruit' && companies[project.kind].naval
    ? dockHexes(world, city).find((k) => !companyAt(world, k)) : companyAt(world, city.k) ? undefined : city.k;
  if (project.left || (project.action === 'recruit' && recruitAt === undefined) ||
      (project.action === 'road' && project.path.some((k) => !roadAccess(world, house, k)))) return;
  if (project.action === 'build') {
    city.buildings.push(project.kind);
    if (project.kind === 'market') {
      practise(house, 'markets');
      commemorate(house, world.tick, 'first-market', 'В королевстве открылся первый рынок', 10, city.k);
    }
    if (project.kind === 'shipyard') practise(house, 'ports');
    const feat = buildings[project.kind].legend;
    if (feat) {
      commemorate(house, world.tick, 'legend-' + project.kind, 'Возведено сооружение «' + project.label + '».', feat, city.k);
      if (project.kind === 'greatTemple') practise(house, 'honours');
    }
  }
  if (project.action === 'promote') city.kind = promotions[city.kind].type;
  if (project.action === 'road') for (const k of project.path) (world.roads ??= {})[k] = house.id;
  if (project.action === 'recruit') {
    addCompany(world, house, city, project.kind, false, recruitAt);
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
      if (project.kind === 'harbor') practise(house, 'ports');
      if (project.kind === 'watchtower') reveal(world, house, project.plot, 4);
      commemorate(house, world.tick, 'first-' + project.kind, 'Начала работать постройка «' + project.label + '»', 6, project.plot);
    }
  }
  city.queue.shift();
  heroExperience(world, city, 1);
  event(world, house, 'completion', 'Готово: ' + project.label, project.plot ?? city.k);
}

function growCity(city, plentiful, blessed) {
  if (!plentiful) return;
  const housing = settlementTypes[city.kind].housing + (city.buildings.includes('longhouse') ? buildings.longhouse.housing : 0);
  if (city.population >= housing) return;
  city.growth += 1 + (city.buildings.includes('well') ? buildings.well.growth : 0) + (blessed ? 1 : 0);
  if (city.growth < 6) return;
  city.growth -= 6;
  city.population++;
}

export function kingdomTick(world) {
  if (world.tick >= finalTick(world)) return world;
  for (const unit of Object.values(world.companies)) {
    if (!Object.hasOwn(world.companies, unit.id)) continue;
    const order = unit.orders.shift();
    if (!order) continue;
    const house = world.houses[unit.house];
    if (order.action === 'attack') {
      resolveAttack(world, house, unit, order);
      continue;
    }
    if (order.action === 'siege') {
      const city = world.cities[order.k];
      if (!city || unit.k !== order.k || city.occupiedBy || !unit.supply || !enemyOf(world, house.id, city.house)) {
        event(world, house, 'blocked', 'Осада прервана.', unit.k);
        continue;
      }
      if (--order.left > 0) {
        unit.orders.unshift(order);
        continue;
      }
      city.occupiedBy = house.id;
      event(world, house, 'war', 'Город временно занят · ' + city.name, city.k);
      event(world, world.houses[city.house], 'war', 'Город оккупирован · ' + city.name, city.k);
      commemorate(house, world.tick, 'siege-' + city.k, 'Завершена осада города «' + city.name + '».', 18, city.k);
      continue;
    }
    if (companyAt(world, order.k) || !neighbours(unit.k).includes(order.k)) {
      unit.orders = [];
      event(world, house, 'blocked', 'Переход прерван: гекс занят.', unit.k);
      continue;
    }
    unit.k = order.k;
    unit.fortified = false;
    const count = reveal(world, house, unit.k, (unit.kind === 'scout' ? 2 : 1) + Number(heroFrom(world, unit)?.specialty === 'scout'));
    if (count) {
      practise(house, 'explored', count);
      for (const minimum of [5, 15, 30, 60]) {
        if (progressOf(house).practice.explored >= minimum &&
            commemorate(house, world.tick, 'surveyed-' + minimum, 'Обследовано новых земель: ' + minimum, 8, unit.k))
          practise(house, 'discoveries');
      }
    }
  }
  wakeDraugr(world);
  updateSupply(world);
  for (const house of Object.values(world.houses)) {
    const cities = citiesOf(world, house);
    for (const city of cities) {
      if (!city.automation?.workers) continue;
      const work = plotWork(world, house, city, cities);
      const need = work.reduce((counts, plot) => {
        counts[plot.job] = (counts[plot.job] || 0) + (plot.workers ?? 1);
        return counts;
      }, {});
      allocateFreeWorkers(city, need);
    }
    const forecast = resourceForecast(world, house);
    const unableToPay = house.stock.silver + forecast.production.silver < forecast.consumption.silver;
    house.stock = storeIncome(house.stock, forecast.capacity, forecast);
    if (unableToPay) for (const unit of companiesOf(world, house)) {
      if (!companies[unit.kind].mercenary) continue;
      takeLoss(world, unit, 1);
      event(world, house, 'desertion', 'Наёмник ушёл из дружины: не хватило серебра.', unit.k);
    }
    const plentiful = house.stock.provisions >= forecast.consumption.provisions;
    for (const city of cities) {
      if (city.occupiedBy) continue;
      growCity(city, plentiful, blessing(world, house, 'freyja'));
      advanceProject(world, house, city);
      house.accounts.knowledge += city.workers.craft;
      if (heroFrom(world, city)?.specialty === 'lore') house.accounts.knowledge++;
      automateCity(world, city, house, (owner) => capacityOf(world, owner), event);
    }
    if (world.cities[house.capital]?.house === house.id) {
      house.accounts.knowledge++;
      if (world.tick % (follows(house, 'chieftainRule') ? 3 : follows(house, 'assemblyRule') ? 1 : 2) === 0) house.accounts.influence++;
    }
    const discovered = queuedStudy(house);
    if (discovered) {
      const text = 'Изучено из очереди: ' + discovered;
      event(world, house, 'progress', text, house.capital);
      commemorate(house, world.tick, 'planned-knowledge-' + discovered, text, 0, house.capital);
    }
  }
  const capacity = (house) => capacityOf(world, house);
  tickTrade(world, capacity);
  collectTribute(world, capacity);
  for (const unit of Object.values(world.companies)) {
    const house = world.houses[unit.house];
    if (house && unit.loot) unloadSpoils(world, house, unit, capacity);
  }
  world.tick++;
  seasonalTick(world, event);
  return world;
}
