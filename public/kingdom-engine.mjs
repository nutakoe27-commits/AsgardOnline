import { around, col, distance, HOUR, MAX_WAYPOINTS, neighbours, row, startHex, STEP, tile, valid, water } from './league-map.mjs';
import { atlasRoute, ground, resource, river } from './kingdom-map.mjs';
import { matchHome, matchHostile, matchPolicy, matchTile } from './kingdom-match.mjs';
import {
  accounts, buildings, canPay, constructionPower, freeWorkers, operating, outposts, outpostProfiles, payMaterials,
  profileCost, profileKnowledge, setWorkers, stockChange, storageCapacity, storeIncome, terrainWork, timeOfYear,
} from './kingdom-economy.mjs';
import {
  chooseMastery, commemorate, enact, follows, hasMastery, knowledge, knows, learn, practise, progressOf, promoteRuler, queuedStudy,
  queueKnowledge, queueKnowledgePath, titles,
} from './kingdom-progress.mjs';
import { battlePreview, battleResult, companies, companyPaths, formations } from './kingdom-war.mjs';
import { reclaim } from './solo-market.mjs';
import { commerceActions, commerceOrder, raid, tickTrade, unloadSpoils } from './kingdom-trade.mjs';
import { sacredPlace, blessing, divineSight, finalTick, gainRegard, seasonalForecast, seasonalOrder, seasonalTick } from './kingdom-season.mjs';
import { allocateFreeWorkers, automateCity, automationOf, priorities, repairPost, setAutomation } from './kingdom-automation.mjs';
import { heroExperience, heroFrom, heroOrder } from './kingdom-heroes.mjs';
import { collectTribute, declareClaim, diplomaticOrder, endWar, pactWith, politics, resolveWarAims } from './kingdom-pacts.mjs';
import { planScoutRoute, updateScoutFrontier } from './kingdom-scout.mjs';
import { advanceArrivalStudy, expireArrivalEconomy, projectArrivalFactor, updateArrivalEconomy } from './kingdom-arrival.mjs';
import { pvpProtection, renounceArrivalProtection, requireUnprotectedPvP } from './kingdom-protection.mjs';
import {
  changeCityKind, cityClaims, clearCity, clearCompany, clearOutpost, companiesAt, moveCompany, outpostsFor, ownedCities,
  ownedCompanies, ownedOutposts, pendingCompanies, placeCity, placeCompany, placeOutpost, scoutingCompanies, terrainProfile, trackCompanyOrders,
  transferOutpost,
} from './kingdom-index.mjs';
import {book,bestPlace,homes,centre,available,localSites,instance,syncTown,code,reason,districts,occupancy,launch,area,gate} from './hex-town.mjs';
import {townCommands,townOrder,removeSite,teardown,recruitmentTerms} from './hex-orders.mjs';
import {topics,studyOrder,recordResult,collectPractice,faculty,advanceStudy} from './hex-study.mjs';
export { companies, event as kingdomEvent };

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
const citiesOf = (world, house) => ownedCities(world, house.id);
const companiesOf = (world, house) => ownedCompanies(world, house.id);
const holds = (world, k) => world.cities[k] || world.outposts[k];
const companyAt = (world, k) => companiesAt(world, k)[0];
export const cityInfluence = (city) => settlementTypes[city.kind].influence;
function land(world, k) {
  if (!matchTile(world.rules, k)) return false;
  const terrain = ground(k, world.seed, world.rules);
  return terrain !== 'Mountain' && !water(terrain);
}
export const navigable = (world, unit, k) => matchTile(world.rules, k) &&
  (companies[unit.kind].naval ? water(ground(k, world.seed, world.rules)) : land(world, k));
const relationship = (a, b) => [a, b].sort().join('/');
export function enemyOf(world, a, b) {
  if (a === b) return false;
  if (a === 'raiders' || b === 'raiders') return true;
  if (pvpProtection(world, a, b)) return false;
  return matchHostile(world, a, b) ?? world.wars?.[relationship(a, b)] === true;
}
const granaryBonus = (house) => (knows(house, 'granaries') ? 200 : 0) +
  (follows(house, 'agrarian') ? 300 : 0) + (hasMastery(house, 'winterStores') ? 100 : 0);

export function buildingStorage(kind, house) {
  return kind === 'granary' && house ? { provisions: buildings.granary.storage.provisions + granaryBonus(house) } :
    buildings[kind]?.storage;
}

export function capacityOf(world, house, cities = citiesOf(world, house)) {
  const capacity = storageCapacity(house.research?cities.filter(c=>!c.occupiedBy):cities);
  if(world.solo?.schema===2){
    for(const c of cities){
      const sites=localSites(world,c).filter(available);
      if(c.occupiedBy)continue;
      capacity.provisions+=sites.filter(p=>p.kind==='granary').length*granaryBonus(house);
      if(knows(house,'seaStorage'))for(const p of sites)if(p.kind==='storehouse'&&sites.some(s=>
          ['harbor','fishery','tradePost'].includes(s.kind)&&distance(p.k,s.k)===1))capacity.provisions+=150;
    }
    if(house.law==='stores')capacity.provisions+=300;
    return capacity;
  }
  const granaries = cities.filter((city) => city.buildings.includes('granary')).length;
  capacity.provisions += granaries * granaryBonus(house);
  if (house.law === 'stores') capacity.provisions += 300;
  return capacity;
}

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
  if (world.north?.players[house.id]) world.north.dirty[house.id] = true;
  let newPlots = 0;
  for (const n of around(k, radius)) {
    if (house.seen[n] || !matchTile(world.rules, n)) continue;
    house.seen[n] = true;
    updateScoutFrontier(house.seen, n);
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
  placeCompany(world, { id, house: house.id, origin: city.k, k, kind, people: type.people,
    maximum: type.people, morale: 80, supply: 3, experience: 0, formation: 'line', commander: null, orders: [] });
  return world.companies[id];
}

export function eligibleArrivalSeat(world, seat) {
  const k = startHex(seat);
  return land(world, k) && !holds(world, k) && !companyAt(world, k) &&
    !cityClaims(world, k, cityInfluence, distance).length &&
    !Object.values(world.cities).some((city) => city.queue?.some((project) => project.plot === k ||
      (project.kind === 'settlement' && distance(project.plot, k) <= settlementTypes.settlement.influence)));
}

export function arrivalLanding(world, seat, pack) {
  const k = startHex(seat);
  const reserved = new Set([k, ...Object.values(world.cities).flatMap((city) =>
    city.queue.flatMap((project) => project.kind === 'settlement' ? around(project.plot, 1) :
      valid(project.plot) ? [project.plot] : []))]);
  const open = (tile) => !reserved.has(tile) && !holds(world, tile) && !companyAt(world, tile) &&
    !cityClaims(world, tile, cityInfluence, distance).length;
  const nearby = around(k, 3).filter(open);
  const satellite = pack.settlement && nearby.find((tile) => distance(k, tile) === 3 && land(world, tile) &&
    around(tile, 1).every((neighbour) => neighbour === k || open(neighbour)) &&
    !Object.values(world.cities).some((city) => distance(city.k, tile) < 3));
  if (satellite) reserved.add(satellite);
  const posts = [];
  for (const kind of pack.outposts) {
    const tile = nearby.find((plot) => open(plot) &&
      terrainWork(ground(plot, world.seed, world.rules), resource(plot, world.seed, world.rules))?.project === kind);
    if (tile === undefined) continue;
    posts.push({ k: tile, kind });
    reserved.add(tile);
  }
  const scouts = nearby.filter((tile) => open(tile) && land(world, tile) && distance(k, tile) === 1).slice(0, pack.companies - 1);
  return { population: pack.population, buildings: pack.buildings, knowledge: pack.knowledge, posts, scouts,
    ...(satellite && { satellite: { k: satellite, population: pack.settlement } }) };
}

export function foundHouse(world, id, seat, name, arrival) {
  requireOrder(typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(id) && id !== 'raiders' && !Object.hasOwn(world.houses, id),
    'Дом уже существует или имеет недопустимое имя.');
  requireOrder(Number.isInteger(seat) && seat >= 1 && seat <= 1024, 'Нет свободного места для высадки.');
  requireOrder(typeof name === 'string' && name.trim(), 'Укажите имя столицы.');
  const k = world.rules?.mapType ? matchHome(world.rules, seat) : startHex(seat);
  requireOrder(valid(k), 'Нет свободного места для высадки.');
  requireOrder(!holds(world, k), 'Место высадки уже занято.');
  const house = { id, capital: k, surveyed: 0, seen: {}, title: 'chieftain',
    stock: { provisions: 180, timber: 180, stone: 100, iron: 15, silver: 125 },
    accounts: Object.fromEntries(Object.keys(accounts).map((key) => [key, 0])), events: [],
    ...(world.rules?.mapType && { matchSeat: seat }) };
  progressOf(house);
  const landing = arrival?.landing;
  const capital = settlement(house, k, name.trim().slice(0, 40), 'capital', landing?.population ?? 18);
  capital.workers = { farming: 5, logging: 2, mining: 2, craft: 0, trade: 1, building: 1 };
  capital.buildings.push('longhouse');
  world.houses[id] = house;
  placeCity(world, capital);
  addCompany(world, house, capital, 'scout', true);
  reveal(world, house, k, 3);
  if (landing) {
    const { phase, day, protectedUntil, boostUntil } = arrival;
    if (world.solo) house.solo = true;
    else house.arrival = { phase, day, protectedUntil, boostUntil, tradeUntil: protectedUntil, peak: 0, boostPercent: 0 };
    capital.buildings.push(...landing.buildings);
    progressOf(house).learned.push(...landing.knowledge);
    for (const post of landing.posts) placeOutpost(world, { ...post, house: id, city: k, supply: 100 });
    for (const scout of landing.scouts) addCompany(world, house, capital, 'scout', true, scout);
    if (landing.satellite) {
      const { k: satellite, population } = landing.satellite;
      placeCity(world, settlement(house, satellite, 'Новая пристань', 'settlement', population));
      reveal(world, house, satellite, 2);
    }
    if (!world.solo) event(world, house, 'arrival', phase === 'finale' ? 'Клан прибыл для участия в финале.' :
      'Действует защита «Прибывший клан».', k);
  }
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

function companyVision(world, unit) {
  return (unit.kind === 'scout' ? 2 : 1) + Number(heroFrom(world, unit)?.specialty === 'scout');
}

function postVision(post,house) {
  if (!operating(post)) return 1;
  if (post.kind === 'watchtower') return house?.research&&knows(house,'garrison')?5:4;
  return post.kind === 'fort' && post.specialty === 'watch' ? 3 : 1;
}

export function visibleTo(world, house, k) {
  return matchTile(world.rules, k) && (citiesOf(world, house).some((city) => distance(city.k, k) <= cityInfluence(city)) ||
    companiesOf(world, house).some((unit) => distance(unit.k, k) <= companyVision(world, unit)) ||
    ownedOutposts(world, house.id).some((post) => distance(post.k, k) <= postVision(post,house)) ||
    divineSight(world, house).includes(k));
}

export function visibilityOf(world, house) {
  return new Set([
    ...citiesOf(world, house).flatMap((city) => around(city.k, cityInfluence(city))),
    ...companiesOf(world, house).flatMap((unit) => around(unit.k, companyVision(world, unit))),
    ...ownedOutposts(world, house.id).flatMap((post) => around(post.k, postVision(post,house))),
    ...divineSight(world, house),
  ].filter((k) => matchTile(world.rules, k)));
}

export function plotRights(world, k, house) {
  const territory = world.north?.sites[k];
  if (territory) return territory.controller === house.id ? 'owned' : 'foreign';
  const holder = holds(world, k);
  if (holder?.occupiedBy) return holder.occupiedBy === house.id ? 'occupied' : 'foreign';
  if (holder) return holder.house === house.id ? 'owned' : 'foreign';
  const claims = cityClaims(world, k, cityInfluence, distance);
  const own = claims.some((city) => city.house === house.id);
  const foreign = claims.some((city) => city.house !== house.id);
  if (own && foreign) return 'contested';
  return own ? 'influence' : foreign ? 'foreign' : 'wild';
}

function outpostInRange(world, city, k) {
  const reach = settlementTypes[city.kind].influence;
  return distance(k, city.k) <= reach && (land(world, k) || ground(k, world.seed, world.rules) === 'Coast');
}

export function plotWork(world, house, city, cities) {
  if (city.occupiedBy) return [];
  if(city.sites)return districts(world,house)[city.k].rows.filter(r=>r.material).map(r=>({...r,workers:r.slots}));
  const work = [];
  const plots = new Set([
    ...around(city.k, settlementTypes[city.kind].influence),
    ...outpostsFor(world, city.k).map((post) => post.k),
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
    const available = outpost ? { project: outpost.kind, yield: 0 } :
      terrainProfile(world, k, () => terrainWork(ground(k, world.seed, world.rules), resource(k, world.seed, world.rules)));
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
    (follows(house, 'chieftainRule') ? 3 : 0) + (hasMastery(house, 'localCharters') ? 3 : 0);
  const extra = follows(house, 'settlers') ? .5 : 0;
  const settlements = citiesOf(world, house).reduce((sum, city) =>
    sum + settlementTypes[city.kind].admin + (city.kind === 'capital' ? 0 : extra), 0);
  const posts = ownedOutposts(world, house.id)
    .reduce((sum, post) => sum + (outposts[post.kind].admin || 1), 0);
  const north = world.north;
  const annexe = north?.players[house.id]?.subjects.filter(id => north.clans[id].subject === 'annex').length || 0;
  const used = settlements + posts + (annexe ? annexe * north.rules.annex : 0);
  return { capacity, used, efficiency: Math.max(35, 100 - 2 * Math.max(0, used - capacity)) };
}

function upkeep(world, house, unit) {
  const rights = plotRights(world, unit.k, house);
  const factor = rights === 'owned' || rights === 'influence' ? 1 : rights === 'foreign' ? 1.5 : 1.25;
  const ships = companies[unit.kind].naval && follows(house, 'sailors') ? 1 : 0;
  const distanceCost = factor > 1 && follows(house, 'guardians') ? 1 : 0;
  const winter = timeOfYear(world.tick, world.ticksPerSeason, world.solo).id === 'winter' ? 1 : 0;
  return (companies[unit.kind].upkeep + ships + distanceCost + winter + Number(unit.path === 'veteran')) * factor;
}

const unbridgedFord = (world, k) => !world.roads?.[k]?.bridge && river(k, world.seed, world.rules);

function roadLink(world, a, b) {
  const from = world.roads?.[a], to = world.roads?.[b];
  return Boolean(((from && (to || world.cities[b])) || (to && world.cities[a])) &&
    !unbridgedFord(world, a) && !unbridgedFord(world, b));
}

function crossingDelay(world, house, unit, k) {
  if (companies[unit.kind].naval) return 0;
  const post = world.outposts[k];
  const rampart = post?.kind === 'fort' && post.specialty === 'rampart' && operating(post) &&
    enemyOf(world, house.id, post.house);
  return Number(unbridgedFord(world, k)) + Number(Boolean(rampart));
}

function supplyRoute(world, start, end, actor, blocked, budget = 14) {
  if (start === end) return true;
  if (distance(start, end) > budget) return false;
  const best = new Map([[start, 0]]);
  const frontier = Array.from({ length: budget + 1 }, () => []);
  frontier[0].push(start);
  for (let cost = 0; cost < budget; cost++) for (const k of frontier[cost]) {
    if (best.get(k) !== cost) continue;
    for (const next of neighbours(k)) {
      const travel = cost + (roadLink(world, k, next) ? 1 : 2 + Number(unbridgedFord(world, next)));
      if (travel + distance(next, end) > budget || (best.get(next) ?? Infinity) <= travel || !land(world, next) || blocked.has(next)) continue;
      const owner = holds(world, next)?.house;
      if (owner && enemyOf(world, actor, owner)) continue;
      if (next === end) return true;
      best.set(next, travel);
      frontier[travel].push(next);
    }
  }
  return false;
}

function hostileSupplyZone(world, house) {
  const occupied = { has: (k) => companiesAt(world, k).some((unit) => enemyOf(world, house.id, unit.house)) };
  return { occupied, blocked: { has: (k) => around(k).some(occupied.has) } };
}

export function supplyReserve(world, house, unit) {
  return companies[unit.kind].naval &&
    (heroFrom(world, unit)?.specialty === 'sea' || follows(house, 'sailors') || hasMastery(house, 'pilots')) ? 4 : 3;
}

const townSupplyRadius = 4;

function hasSupply(world, house, unit, towns, posts, blocked) {
  if (blocked.has(unit.k)) return false;
  const nearbyDepot = posts.some((post) => operating(post) &&
    (post.kind === 'camp' || post.kind === 'fort') && distance(unit.k, post.k) <= (post.specialty === 'depot' ? house.research&&knows(house,'fortification')?4:3 :
      house.research&&post.kind==='camp'&&knows(house,'wagons')?3:2) && !blocked.has(post.k));
  if (nearbyDepot) return true;
  if (companies[unit.kind].naval) {
    const linked = (k) => distance(unit.k, k) <= 3 && !blocked.has(k) &&
      atlasRoute(world, unit.k, k, { afloat: true, limit: 3, blocked: (plot) => blocked.has(plot) || !navigable(world, unit, plot) });
    return posts.some((post) => post.kind === 'harbor' && post.specialty === 'navy' && operating(post) && linked(post.k)) ||
      towns.some((city) => dockHexes(world, city).some(linked));
  }
  return towns.some((city) => {
    if (blocked.has(city.k)) return false;
    const direct = distance(city.k, unit.k);
    if (direct <= townSupplyRadius) return supplyRoute(world, unit.k, city.k, house.id, blocked);
    return direct <= 8 && world.roads?.[unit.k] && supplyRoute(world, unit.k, city.k, house.id, blocked, 8);
  });
}

function replenishSupply(world, house, unit) {
  const reserve = supplyReserve(world, house, unit);
  if (unit.supply >= reserve) return null;
  const towns = citiesOf(world, house).filter((city) => !city.occupiedBy);
  const posts = ownedOutposts(world, house.id);
  if (!hasSupply(world, house, unit, towns, posts, hostileSupplyZone(world, house).blocked))
    return 'Нет безопасного пути для снабжения.';
  const provisionCost = upkeep(world, house, unit) - Number(hasMastery(house, 'fieldSupply'));
  const cost = { provisions: Math.max(1, Math.ceil(provisionCost * (reserve - unit.supply))) };
  if (!canPay(house.stock, cost)) return 'В хранилище не хватает провизии.';
  payMaterials(house.stock, cost);
  recordResult(house,'resupply');
  unit.supply = reserve;
  event(world, house, 'supply', 'Дружина пополнила запасы.', unit.k);
  return null;
}

function updateSupply(world) {
  for (const house of Object.values(world.houses)) {
    const towns = citiesOf(world, house).filter((city) => !city.occupiedBy);
    const posts = ownedOutposts(world, house.id);
    const { occupied, blocked } = hostileSupplyZone(world, house);
    const sites=house.research?towns.flatMap(c=>Object.values(c.sites).filter(p=>p.k!==c.k)):[];
    for (const post of [...posts,...sites]) {
      const home = towns.find((city) => city.k === post.city);
      const hasRoute = home && !blocked.has(post.k) && !blocked.has(home.k) && supplyRoute(world, post.k, home.k, house.id, blocked);
      if (hasRoute && !post.occupiedBy) post.supply = 100;
      else if (home && !post.occupiedBy && !occupied.has(post.k) && supplyRoute(world, post.k, home.k, house.id, occupied))
        post.supply = Math.min(post.supply, 75);
      else post.supply = post.supply > 25 ? 25 : 0;
    }
    for(const c of towns)syncTown(c);
    for (const unit of companiesOf(world, house)) {
      const previous=unit.supply;
      const supplied = hasSupply(world, house, unit, towns, posts, blocked);
      unit.supply = supplied && house.stock.provisions >= upkeep(world, house, unit) ?
        supplyReserve(world, house, unit) : Math.max(0, unit.supply - 1);
      if(house.research){
        if(!supplied&&!blocked.has(unit.k)&&unit.kind==='cavalry'&&previous< supplyReserve(world,house,unit)&&
          sites.some(p=>p.kind==='stable'&&p.unit===unit.id&&available(p)&&!blocked.has(p.k)&&
            distance(unit.k,p.k)<=(knows(house,'garrison')?3:2)&&supplyRoute(world,unit.k,p.k,house.id,blocked))){
          const cost={provisions:Math.max(1,Math.ceil(upkeep(world,house,unit)))};
          if(canPay(house.stock,cost)){payMaterials(house.stock,cost);unit.supply=previous+1;}
        }
        if(unit.supply>previous&&unit.travelled){recordResult(house,'resupply');delete unit.travelled;}
        if(supplied&&unit.supply&&unit.lastBattle!==world.tick&&sites.some(p=>p.kind==='hirdHall'&&p.unit===unit.id&&available(p)))
          unit.morale=Math.min(100,unit.morale+3);
      }
      if (!unit.supply) unit.morale = Math.max(30, unit.morale - 5);
      else if (unit.fortified) unit.morale = Math.min(100, unit.morale + (follows(house, 'ancestors') ? 6 : 3));
    }
  }
}

export function resourceForecast(world, house, { detail = false, ledger } = {}) {
  const allCities = citiesOf(world, house);
  const cities = allCities.filter((city) => !city.occupiedBy);
  if(house.research)ledger??=districts(world,house);
  const work = ledger?null:new Map(cities.map((city) => [city.k, plotWork(world, house, city, cities)]));
  const season = timeOfYear(world.tick, world.ticksPerSeason, world.solo);
  const supply = companiesOf(world, house).map((unit) => ({ upkeep: upkeep(world, house, unit) }));
  const { production, consumption } = stockChange(cities, work||new Map(), supply, season);
  if(ledger)for(const key in production)production[key]=cities.reduce((n,c)=>n+ledger[c.k].income[key],0);
  consumption.silver += companiesOf(world, house).reduce((sum, unit) => sum + (companies[unit.kind].silver ?? 0), 0);
  const sources = detail ? Object.fromEntries(Object.keys(production).map((key) => [key, { income: [], expenses: [] }])) : null;
  const record = (key, kind, amount, flow = 'income') => {
    if (sources && amount) sources[key][flow].push({ kind, amount });
  };
  if (sources) {
    for (const [key, amount] of Object.entries(production)) record(key, key === 'silver' ? 'workersTrade' : 'settlements', amount);
    const residents = cities.reduce((total, city) => total + city.population - city.recruited, 0);
    record('provisions', 'residents', residents, 'expenses');
    record('provisions', 'companies', consumption.provisions - residents, 'expenses');
    record('silver', 'mercenaries', consumption.silver, 'expenses');
  }
  const beforeSeason = production.provisions;
  seasonalForecast(world, house, production);
  record('provisions', 'season', production.provisions - beforeSeason);
  const beforeTraditions = production.silver;
  if (follows(house, 'merchants')) production.silver += cities.reduce((sum, city) => sum + city.workers.trade, 0);
  if (follows(house, 'raiders')) production.silver = Math.max(0, production.silver - cities.filter((city) => city.buildings.includes('market')).length);
  record('silver', 'traditions', production.silver - beforeTraditions);
  const governors = cities.filter((city) => city.buildings.includes('market') && heroFrom(world, city)?.specialty === 'trade').length * 2;
  const mint = cities.filter((city) => city.buildings.includes('royalMint')).length * 4;
  production.silver += governors;
  production.silver += mint;
  record('silver', 'governors', governors);
  record('silver', 'mint', mint);
  if (house.law === 'market') {
    const bonus = cities.filter((city) => city.buildings.includes('market')).length * 2;
    production.silver += bonus;
    record('silver', 'laws', bonus);
  }
  const admin = administration(world, house);
  for (const key of Object.keys(production)) {
    const beforeAdministration = production[key];
    production[key] = Math.round(production[key] * admin.efficiency) / 100;
    record(key, 'administration', production[key] - beforeAdministration);
  }
  return { ...(ledger&&{preserve:true}),production, consumption, capacity: capacityOf(world, house, allCities), season, admin, ...(sources && { sources }) };
}

export function plotPlans(world, house, city, k) {
  if (!matchTile(world.rules, k) || !house.seen[k] || holds(world, k) ||
      Object.values(world.cities).some((other) => other.queue?.some((project) => project.plot === k)))
    return [];
  const rights = plotRights(world, k, house);
  const expedition = rights === 'wild' && distance(city.k, k) <= 7 && companyAt(world, k)?.house === house.id && land(world, k);
  if (!(outpostInRange(world, city, k) && rights === 'influence') && !expedition) return [];
  const work = terrainWork(ground(k, world.seed, world.rules), resource(k, world.seed, world.rules));
  const plans = work ? [work.project] : [];
  if (land(world, k) && knows(house, 'fortification')) plans.push('fort');
  if (land(world, k) && knows(house, 'logistics')) plans.push('tradePost');
  if (land(world, k) && knows(house, 'shieldWall')) plans.push('camp');
  if (land(world, k) && knows(house, 'navigation')) plans.push('watchtower');
  if (matchPolicy(world, 'mythology') && land(world, k) && knows(house, 'assembly')) plans.push('shrine');
  if (ground(k, world.seed, world.rules) === 'Coast' && (knows(house, 'navigation') || hasMastery(house, 'coastalBuilders')))
    plans.push('harbor');
  if (land(world, k) && distance(city.k, k) >= 2 &&
      !Object.values(world.cities).some((other) => distance(other.k, k) < 3 ||
        other.queue?.some((project) => project.kind === 'settlement' && distance(project.plot, k) < 3))) plans.push('settlement');
  if(!city.sites)return plans;
  const index=occupancy(world);
  return plans.filter(kind=>kind==='settlement'?!index.has(k)&&!['Iron','Sheep','Cattle'].includes(resource(k,world.seed,world.rules))&&!sacredPlace(world,k):
    !reason(world,house,city,k,'outpost.'+kind,index));
}

const roadAccess = (world, house, k) => {
  if (!matchTile(world.rules, k)) return false;
  const rights = plotRights(world, k, house);
  if (!house.seen[k] || rights === 'occupied') return false;
  if (rights !== 'foreign' && rights !== 'contested') return true;
  const holder = holds(world, k);
  if (world.north?.sites[k]) {
    const l = world.north.players[house.id]?.contacts[world.north.sites[k].owner];
    return !!l && (l.pass > world.tick || l.alliance > world.tick);
  }
  const others = holder ? [holder.occupiedBy ?? holder.house] : Object.values(world.cities)
    .filter((city) => distance(city.k, k) <= settlementTypes[city.kind].influence).map((city) => city.house);
  return others.every((other) => other === house.id || pactWith(world, house.id, other)?.accepted);
};

export function roadPlan(world, house, city, k) {
  if ((!knows(house, 'masonry') && !hasMastery(house, 'roadBuilders')) ||
      !valid(k) || k === city.k || !roadAccess(world, house, k)) return null;
  const path = atlasRoute(world, city.k, k, { limit: 12, blocked: (plot) => !roadAccess(world, house, plot) });
  if (!path) return null;
  const pending = new Set(citiesOf(world, house).flatMap((item) => item.queue.flatMap((project) => project.path || [])));
  const newPlots = path.filter((plot) => (!world.roads?.[plot] || unbridgedFord(world, plot)) && !pending.has(plot));
  if (!newPlots.length) return null;
  const bridges = newPlots.filter((plot) => river(plot, world.seed, world.rules));
  const work = Math.max(1, newPlots.length * 2 + bridges.length - (house.law === 'roads' ? 2 : 0));
  return { path: newPlots, bridges, work,
    label: bridges.length ? 'Дорога с мостами' : 'Дорога',
    cost: { timber: newPlots.length * 8 + bridges.length * 12, stone: newPlots.length * 5 + bridges.length * 8 } };
}

export const mineProfiles = outpostProfiles.mine;

export function foundationProject(house) {
  return follows(house, 'settlers') ? { ...settlementProject, cost: { timber: 120, stone: 50, silver: 80 } } : settlementProject;
}

export function citySlots(city, house) {
  if(city.sites)return {used:Object.keys(city.sites).length-1+city.queue.filter(q=>q.action==='build').length,max:[0,6,18,36][cityInfluence(city)]};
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
  let power = constructionPower(city)+(city.workBonus??0);
  if (project.stonework && knows(house, 'masonry')) power++;
  if (house.heroes?.[city.governor]?.specialty === 'building') power++;
  return Math.max(0, Math.ceil(project.left / (power * projectArrivalFactor(house, project)) - 1e-9));
}

const buildingKnowledge = { smithy: 'smithcraft', shipyard: 'navigation', market: 'logistics', greatTemple: 'assembly', royalMint: 'treaties' };

export function buildingPrerequisite(house, kind, world) {
  if (world && !matchPolicy(world, 'mythology') && ['shrine', 'greatTemple'].includes(kind))
    return { text: 'Мифология выключена правилами матча.' };
  const knowledge = house.research?gate[kind]:buildingKnowledge[kind];
  if (knowledge && !knows(house, knowledge)) return { knowledge };
  if (['greatTemple', 'royalMint'].includes(kind) && titles[house.title].capacity < 36)
    return { text: 'Требуется титул великого ярла.' };
  if (kind === 'greatTemple' && house.accounts.favour < 12)
    return { text: 'Нужно 12 благосклонности. Сейчас ' + house.accounts.favour + '.' };
  return null;
}

export const buildingAccess = (house, kind) => !buildingPrerequisite(house, kind);

function dockHexes(world, city, yard) {
  if(city.sites)return Object.values(city.sites).filter(p=>p.kind==='shipyard'&&available(p)&&
    (yard==null||p.k===yard)).flatMap(p=>launch(world,city,p.k));
  return [
    ...neighbours(city.k).filter((k) => ground(k, world.seed, world.rules) === 'Coast'),
    ...outpostsFor(world, city.k).filter((post) => post.kind === 'harbor' &&
      post.house === city.house && !post.occupiedBy).map((post) => post.k),
  ];
}

export const hasRecruitmentDock = (world, city) => dockHexes(world, city).length > 0;

export function recruitmentProject(house, kind) {
  const project = entry(companies, kind);
  if (!project?.work) return null;
  return { ...project, work: project.work + (follows(house, 'elders') ? 2 : 0) +
    Number(follows(house, 'assemblyRule')) - Number(follows(house, 'brotherhood')),
  cost: { ...project.cost, silver: project.cost.silver + (follows(house, 'merchants') ? 10 : 0) } };
}

export function recruitmentIssue(city, project, dock) {
  if (project.building && !city.buildings.includes(project.building)) return {
    text: 'Требуется здание «' + buildings[project.building].label + '».',
    building: project.building,
  };
  const free = freeWorkers(city);
  if (!project.mercenary && free < project.people) return {
    text: 'Нужно ' + project.people + ' свободных жителей. Сейчас свободны ' + free + '.',
    workers: true,
  };
  return project.naval && !dock ? { text: 'Для спуска корабля нужен берег или порт.' } : null;
}

function buildingPlan(world, house, city, kind, k) {
  if(city.sites){
    if(typeof kind!=='string'||!Object.hasOwn(homes,kind))return {error:'Выберите постройку.'};
    const error=reason(world,house,city,k,'building.'+kind);
    return error?{error:error==='Требуется знание'?error+' «'+topics[gate[kind]].label+'».':error}:{project:homes[kind]};
  }
  const project = entry(buildings, kind);
  if (!project || (project.capitalOnly && city.kind !== 'capital')) return { error: 'Это здание здесь недоступно.' };
  const prerequisite = buildingPrerequisite(house, kind, world);
  if (prerequisite) return { error: prerequisite.text ?? 'Нужно знание «' + knowledge[prerequisite.knowledge].label + '».' };
  if (city.buildings.includes(kind) || city.queue.some((item) => item.action === 'build' && item.kind === kind))
    return { error: 'Такое здание уже построено или стоит в очереди.' };
  const slots = citySlots(city, house);
  if (project.specialty && slots.used >= slots.max) return { error: 'Нет свободного специализированного слота.' };
  return { project };
}

function quoteAutomaticBuilding(world, house, city, kind) {
  if (city.queue.length >= 6) return null;
  if(city.sites&&(city.buildings.includes(kind)||city.queue.some(q=>q.kind===kind)))return null;
  const k=city.sites?bestPlace(world,house,city,'building.'+kind):undefined;
  const { project } = buildingPlan(world, house, city, kind,k);
  return project && { label: project.label, cost: project.cost,
    enqueue: () => queueProject(world, house, city, { action: 'build', kind,k }) };
}

function queueProject(world, house, city, order) {
  let project,terms;
  const {action,kind}=order;
  // Old Solo clients submit city-only commissions. Reserve a valid plot under the same lock.
  const legacy=city.sites&&action==='build'&&order.k===undefined;
  const k=legacy?bestPlace(world,house,city,'building.'+kind):order.k;
  if (action === 'build') {
    const plan = buildingPlan(world, house, city, kind,k);
    requireOrder(plan.project, plan.error);
    project = plan.project;
  } else if (action === 'develop') {
    requireOrder(plotPlans(world, house, city, k).includes(kind), 'Этот объект нельзя строить на выбранной земле.');
    project = kind === 'settlement' ? foundationProject(house) : outposts[kind];
  } else if (action === 'road') {
    project = roadPlan(world, house, city, k);
    requireOrder(project, 'Нужны каменная кладка или дорожные мастера и доступный гекс для дороги.');
  } else if (action === 'promote') {
    project = cityPromotion(city);
    requireOrder(project?.available, 'Для нового статуса нужны жители и длинный дом.');
  } else {
    project = recruitmentProject(house, kind);
    requireOrder(project, 'Такую дружину нельзя собрать здесь.');
    const issue = recruitmentIssue(city, project, !project.naval || hasRecruitmentDock(world, city));
    requireOrder(!issue, issue?.text);
    if(city.sites){
      terms=recruitmentTerms(world,house,city,kind,order.yard);
      requireOrder(!project.naval||terms.yard!=null,'Выберите действующую верфь.');
      project={...project,work:Math.max(1,project.work-terms.discount)};
    }
  }
  requireOrder(city.queue.length < 6, 'Очередь строительства заполнена.');
  requireOrder(canPay(house.stock, project.cost), 'В хранилище не хватает ресурсов.');
  payMaterials(house.stock, project.cost);
  if(city.sites&&['build','develop'].includes(action))for(const owner of citiesOf(world,house))if(owner.pins)delete owner.pins[k];
  if(terms?.annual)(city.yearly??={})[terms.annual]=terms.year;
  if (action === 'recruit' && !project.mercenary) city.recruited += project.people;
  city.queueSequence = (city.queueSequence ?? 0) + 1;
  city.queue.push({ id: city.queueSequence, action, kind, label: project.label, work: project.work, left: project.work, paid: project.cost,
    stonework: project.cost.stone >= 40,...(legacy&&{cityNotice:true}),...(terms?.yard!=null&&{yard:terms.yard}),
    ...(city.sites&&['build','develop'].includes(action)&&{siteId:city.house+'-'+city.k+'-q'+city.queueSequence}),
    ...((action === 'develop'||city.sites&&action==='build') && { plot: k }), ...(action === 'road' && { path: project.path, bridges: project.bridges }) });
}

export function cityProjectRefund(item, index, stock, capacity) {
  if (index === 0 || !item.paid) return {};
  return Object.fromEntries(Object.entries(item.paid).map(([key, amount]) =>
    [key, Math.round(Math.max(0, Math.min(amount, capacity[key] - stock[key])) * 100) / 100])
    .filter(([, amount]) => amount > 0));
}

function reviseCityQueue(world, house, city, order) {
  const { action, index, to, expected } = order;
  requireOrder(Number.isInteger(index) && index >= 0 && index < city.queue.length, 'Этого заказа уже нет.');
  const item = city.queue[index];
  const matches = item.id === undefined ? expected && expected.id === undefined && expected.action === item.action &&
    expected.kind === item.kind && expected.plot === item.plot && expected.left === item.left : expected?.id === item.id;
  requireOrder(matches, 'Очередь уже изменилась.');
  if (action === 'move-project') {
    requireOrder(index > 0 && Number.isInteger(to) && to > 0 && to < city.queue.length && Math.abs(to - index) === 1,
      'Можно перемещать только ожидающие проекты между соседними позициями.');
    city.queue.splice(index, 1);
    city.queue.splice(to, 0, item);
    return;
  }
  const refund = cityProjectRefund(item, index, house.stock, capacityOf(world, house));
  city.queue.splice(index, 1);
  if (item.action === 'recruit' && !companies[item.kind].mercenary)
    city.recruited = Math.max(0, city.recruited - companies[item.kind].people);
  for (const [key, amount] of Object.entries(refund))
    house.stock[key] = Math.round((house.stock[key] + amount) * 100) / 100;
  event(world, house, 'construction', 'Заказ отменён: ' + item.label, item.plot ?? city.k);
}

const destructionCost = { timber: 60, provisions: 60, silver: 80 };
const destructionHours = { settlement: 12, village: 18, city: 24 };

function freeTownFor(world, city) {
  return ownedCities(world, city.house).filter((other) => other !== city && !other.occupiedBy)
    .sort((a, b) => distance(a.k, city.k) - distance(b.k, city.k) || a.k - b.k)[0];
}

function razingTarget(world, house, unit) {
  const city = world.cities[unit.k];
  if (city?.occupiedBy !== house.id || !Object.hasOwn(destructionHours, city.kind) ||
      world.houses[city.house]?.capital === city.k || !enemyOf(world, house.id, city.house) ||
      !unit.supply || unit.people < 5 || companies[unit.kind].naval) return null;
  const refuge = freeTownFor(world, city);
  return refuge && { city, refuge };
}

function finishRazing(world, house, unit, order) {
  const target = razingTarget(world, house, unit);
  if (!target || target.city.k !== order.k) {
    event(world, house, 'blocked', 'Разрушение поселения остановлено.', unit.k);
    return;
  }
  if (--order.left > 0) {
    unit.orders.unshift(order);
    trackCompanyOrders(world, unit);
    return;
  }
  const { city, refuge } = target;
  const owner = world.houses[city.house];
  for (const post of outpostsFor(world, city.k)) {
    transferOutpost(world, post, post.house, refuge.k);
    post.supply = Math.min(post.supply ?? 100, 25);
  }
  for (const stationed of ownedCompanies(world, owner.id)) {
    if (stationed.origin !== city.k) continue;
    stationed.origin = refuge.k;
    if (!companies[stationed.kind].mercenary) {
      refuge.population += stationed.people;
      refuge.recruited += stationed.people;
    }
  }
  clearCity(world, city);
  event(world, house, 'war', 'Разрушено поселение «' + city.name + '».', city.k);
  event(world, owner, 'war', 'Поселение «' + city.name + '» разрушено. Дружины приписаны к городу «' + refuge.name + '».', city.k);
}

const supportTasks = new Set(['supply', 'fortify', 'wait']);
const isHold = (task) => task?.action === 'wait' && task.left === undefined;
const canPlan = (task) => task.action === 'march' || supportTasks.has(task.action);
const queuedTask = (world, task) => ({ id: ++world.serial, ...task });

function openPlan(unit, additions) {
  const tasks = isHold(unit.orders[0]) && unit.orders[0].started ? unit.orders.slice(1) : unit.orders;
  requireOrder(tasks.length + additions <= MAX_WAYPOINTS && tasks.every(canPlan), 'В очереди нет места для приказа.');
  requireOrder(!isHold(tasks.at(-1)), 'Уберите ожидание, чтобы продолжить план.');
  return tasks;
}

export function kingdomOrder(world, actor, order) {
  const house = entry(world.houses, actor);
  requireOrder(house && order && typeof order === 'object', 'Укажите дом и приказ.');
  requireOrder(!world.result, 'Сезон завершён.');
  const hired = entry(world.companies, order.unit);
  if (hired?.house === actor && hired.hired)
    requireOrder(['march','formation','fortify','cancel-orders','remove-order','move-order'].includes(order.action),
      'Временная дружина доступна для похода, обороны и действий на Севере.');
  if (order.action === 'renounce-protection') {
    const text = renounceArrivalProtection(world, house);
    event(world, house, 'arrival', text, house.capital);
    return;
  }
  if(house.research&&townCommands.includes(order.action))return townOrder(world,house,order,capacityOf);
  if(house.research&&['learn','queue-study-path','queue-study','cancel-study','master-study','boost'].includes(order.action))
    return studyOrder(world,house,order);
  if (order.action === 'queue-study-path') {
    queueKnowledgePath(house, order.kind);
    return;
  }
  if (order.action === 'queue-study' || order.action === 'cancel-study') {
    queueKnowledge(house, order.kind, order.action === 'cancel-study');
    return;
  }
  if (order.action === 'mastery') {
    const name = chooseMastery(house, order.kind);
    const text = 'Выбрана специализация «' + name + '».';
    event(world, house, 'progress', text, house.capital);
    commemorate(house, world.tick, 'mastery-' + order.kind, text, 0, house.capital);
    return;
  }
  if (politics.has(order.action)) {
    requireOrder(order.action === 'law' || matchPolicy(world, 'diplomacy'), 'Переговоры недоступны по правилам матча.');
    diplomaticOrder(world, house, order, enemyOf, event);
    return;
  }
  if (['invite-hero', 'command-hero', 'governor-hero'].includes(order.action)) {
    const text = heroOrder(world, house, order);
    if (order.action === 'command-hero' && order.kind === 'scout') survey(world, house, world.companies[order.unit]);
    event(world, house, 'hero', text, house.capital);
    return;
  }
  if (order.action === 'ritual' || order.action === 'sacred-quest' || order.action === 'plan-blessings') {
    const text = seasonalOrder(world, house, order);
    event(world, house, 'myth', text, order.k ?? house.capital);
    return;
  }
  if (commerceActions.has(order.action)) {
    commerceOrder(world, house, order, (owner) => capacityOf(world, owner));
    return;
  }
  if (order.action === 'bulk-priority') {
    requireOrder(typeof order.priority === 'string' && Object.hasOwn(priorities, order.priority),
      'Выберите экономический приоритет.');
    requireOrder(Array.isArray(order.cities) && order.cities.length > 0 && order.cities.length <= 1000 &&
      new Set(order.cities).size === order.cities.length && order.cities.every(valid), 'Выберите свои поселения.');
    const cities = order.cities.map((k) => world.cities[k]);
    requireOrder(cities.every((city) => city?.house === house.id && !city.occupiedBy),
      'Приоритет всего списка можно изменить только для своих свободных поселений.');
    for (const city of cities) city.automation = { ...automationOf(city), priority: order.priority };
    event(world, house, 'construction', 'Экономический приоритет изменён · ' + cities.length + ' посел.', house.capital);
    return;
  }
  if (order.action === 'specialize-mine' || order.action === 'specialize-outpost') {
    const post = valid(order.k) && world.outposts[order.k];
    const profiles = post && entry(outpostProfiles, post.kind);
    requireOrder(post?.house === house.id && !post.occupiedBy && !post.specialty && profiles &&
      (order.action !== 'specialize-mine' || post.kind === 'mine') && knows(house, profileKnowledge[post.kind]) &&
      entry(profiles, order.kind), 'Эта специализация недоступна.');
    payMaterials(house.stock, profileCost);
    post.specialty = order.kind;
    if (postVision(post) > 1) reveal(world, house, post.k, postVision(post));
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
    requireOrder(matchPolicy(world, 'diplomacy'), 'Отношения между домами закреплены правилами матча.');
    const opponent = entry(world.houses, order.target);
    requireOrder(opponent && opponent.id !== house.id &&
      (citiesOf(world, opponent).some((c) => house.seen[c.k]) || enemyOf(world, house.id, opponent.id) ||
        (order.action === 'war' && valid(order.goal) && world.outposts[order.goal]?.house === opponent.id &&
          visibleTo(world, house, order.goal))),
      'Сначала установите контакт с этим домом.');
    const key = relationship(house.id, opponent.id);
    const title = world.cities[opponent.capital].name;
    const activeWar = enemyOf(world, house.id, opponent.id);
    if (order.action === 'war') {
      requireUnprotectedPvP(world, house.id, opponent.id);
      requireOrder(!activeWar, 'Война уже объявлена.');
      requireOrder(!pactWith(world, house.id, opponent.id)?.accepted, 'Сначала прекратите действующее соглашение.');
      if (order.goal !== undefined) {
        requireOrder(valid(order.goal) && visibleTo(world, house, order.goal), 'Для военной цели нужен видимый аванпост.');
        declareClaim(world, house, opponent, order.goal);
      }
      (world.wars ??= {})[key] = true;
      event(world, house, 'diplomacy', 'Объявлена война дому «' + title + '».', opponent.capital);
      event(world, opponent, 'diplomacy', 'Дом «' + world.cities[house.capital].name + '» объявил войну.', order.goal ?? opponent.capital);
    } else if (order.action === 'offer-truce') {
      requireOrder(activeWar, 'Дома уже в мире.');
      (world.truces ??= {})[key] = house.id;
      event(world, opponent, 'diplomacy', 'Противник предлагает перемирие.', opponent.capital);
    } else {
      requireOrder(activeWar && world.truces?.[key] === opponent.id, 'Предложение перемирия отсутствует.');
      endWar(world, house.id, opponent.id);
      event(world, house, 'diplomacy', 'Заключено перемирие с домом «' + title + '».', opponent.capital);
      event(world, opponent, 'diplomacy', 'Перемирие принято.', opponent.capital);
    }
    return;
  }
  if (order.action === 'auto-scout') {
    const unit = entry(world.companies, order.unit);
    requireOrder(unit?.house === house.id && companies[unit.kind].canAutoScout, 'Выберите своего разведчика.');
    requireOrder(typeof order.enabled === 'boolean', 'Укажите, включить или остановить авторазведку.');
    if (order.enabled) {
      requireOrder(!unit.orders.length, 'Сначала освободите разведчика от текущего приказа.');
      if (!unit.autoScout || unit.autoScout.status === 'paused') prepareScout(world, house, unit);
    } else delete unit.autoScout;
    trackCompanyOrders(world, unit);
    return;
  }
  if (['march', 'attack', 'formation', 'fortify', 'cancel-orders', 'occupy', 'raid', 'siege', 'raze-outpost',
    'demobilize', 'expedition', 'company-path', 'remove-order', 'move-order', 'queue-task', 'raze-city'].includes(order.action)) {
    const unit = entry(world.companies, order.unit);
    requireOrder(unit?.house === house.id, 'Управлять можно только своей дружиной.');
    if (order.action === 'march') {
      const path = Array.isArray(order.path) ? order.path : [order.k];
      requireOrder(path.length, 'Укажите хотя бы один гекс маршрута.');
      const tasks = openPlan(unit, path.length);
      let from = tasks.findLast((task) => task.action === 'march')?.k ?? unit.k;
      for (const k of path) {
        requireOrder(matchTile(world.rules, k) && neighbours(from).includes(k) && (!house.seen[k] || navigable(world, unit, k)),
          'Маршрут должен идти по соседним доступным гексам.');
        from = k;
      }
      unit.orders = [...tasks, ...path.map((k) => queuedTask(world, { action: 'march', k }))];
    } else if (order.action === 'queue-task') {
      const { kind, pulses } = order;
      requireOrder(supportTasks.has(kind), 'Неизвестный приказ для очереди.');
      requireOrder(pulses === undefined || (kind === 'wait' && Number.isInteger(pulses) && pulses >= 1 && pulses <= 288),
        'Укажите срок ожидания от 1 до 288 переходов.');
      const tasks = openPlan(unit, 1);
      unit.orders = [...tasks, queuedTask(world, { action: kind, ...(pulses !== undefined && { left: pulses }) })];
    } else if (order.action === 'attack') {
      const defender = entry(world.companies, order.target);
      if (defender && visibleTo(world, house, defender.k)) requireUnprotectedPvP(world, house.id, defender.house);
      const preview = previewBattle(world, house.id, unit.id, defender?.id);
      const waiting = isHold(unit.orders[0]) && unit.orders[0].started;
      requireOrder(preview && (!unit.orders.length || waiting), 'Эту дружину сейчас нельзя атаковать.');
      unit.orders = [queuedTask(world, { action: 'attack', target: defender.id, k: defender.k })];
    } else if (order.action === 'demobilize') {
      const home = world.cities[unit.origin];
      requireOrder(home?.house === house.id && !home.occupiedBy && !unit.orders.length &&
        (unit.k === home.k || (companies[unit.kind].naval && dockHexes(world, home).includes(unit.k))),
      'Распустить дружину можно в её поселении или порту.');
      if (!companies[unit.kind].mercenary) home.recruited -= unit.people;
      clearCompany(world, unit);
      event(world, house, 'war', 'Дружина распущена.', home.k);
    } else if (order.action === 'expedition') {
      const k = order.k;
      const home = world.cities[unit.origin];
      requireOrder(companies[unit.kind].naval && knows(house, 'voyages') && unit.people >= 5 && unit.supply &&
        !unit.orders.length && home?.house === house.id && valid(k) && neighbours(unit.k).includes(k) &&
        (!house.research||!occupancy(world).has(k)&&!sacredPlace(world,k)&&!['Iron','Cattle','Sheep'].includes(resource(k,world.seed,world.rules)))&&house.seen[k] && land(world, k) && plotRights(world, k, house) === 'wild' && !companyAt(world, k) &&
        !Object.values(world.cities).some((city) => distance(city.k, k) < 3 ||
          city.queue.some((project) => project.kind === 'settlement' && distance(project.plot, k) < 3)),
      'Для экспедиции нужны снабжённый корабль, дальние плавания и свободное побережье.');
      const prepared = ownedOutposts(world, actor).some((post) => post.kind === 'harbor' && post.specialty === 'voyage' &&
        operating(post) && distance(post.k, unit.k) <= 2);
      payMaterials(house.stock, { timber: prepared ? 55 : 75, provisions: 65, silver: 35 });
      unit.people -= 3;
      unit.maximum = Math.max(unit.people, unit.maximum - 3);
      home.recruited -= 3;
      home.population -= 3;
      placeCity(world, settlement(house, k, 'Заморское поселение', 'settlement', 3));
      if(house.research){centre(world.cities[k]);recordResult(house,'growth');recordResult(house,'sea');}
      reveal(world, house, k, 3);
      practise(house, 'settlements');
      gainRegard(house, 'njord', 5);
      practise(house, 'voyages');
      commemorate(house, world.tick, 'first-voyage', 'Корабль основал заморское поселение.', 14, k);
      event(world, house, 'expedition', 'Основано заморское поселение.', k);
    } else if (order.action === 'cancel-orders') {
      unit.orders = [];
    } else if (order.action === 'remove-order' || order.action === 'move-order') {
      const { index, to, expected } = order;
      requireOrder(Number.isInteger(index) && index >= 0 && index < unit.orders.length, 'Этого приказа уже нет в очереди.');
      const previous = unit.orders[index];
      requireOrder(expected === undefined || (expected && expected.action === previous.action &&
        expected.k === previous.k && expected.target === previous.target &&
        (expected.id === undefined || expected.id === previous.id)), 'Очередь уже изменилась.');
      const tasks = [...unit.orders];
      const [task] = tasks.splice(index, 1);
      if (order.action === 'move-order') {
        requireOrder(Number.isInteger(to) && to >= 0 && to <= tasks.length, 'Выберите позицию в очереди.');
        tasks.splice(to, 0, task);
      }
      requireOrder(!tasks.slice(0, -1).some(isHold), 'Ожидание дальнейших приказов должно завершать очередь.');
      let from = unit.k;
      for (const next of tasks) {
        if (next.action !== 'march') continue;
        requireOrder(neighbours(from).includes(next.k), 'При таком изменении маршрут прерывается.');
        from = next.k;
      }
      unit.orders = tasks;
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
      if (target) requireUnprotectedPvP(world, house.id, target.house);
      requireOrder(target && !target.occupiedBy && enemyOf(world, house.id, target.house) &&
        unit.supply && unit.people >= 3 && !unit.orders.length && !companies[unit.kind].naval,
      'Для осады нужна снабжённая дружина в городе противника.');
      const required = 2 + Number(target.kind === 'capital') + Number(target.buildings.includes('palisade'));
      unit.orders.push(queuedTask(world, { action: 'siege', k: target.k, left: required }));
    } else if (order.action === 'raze-city') {
      const cityAtUnit = world.cities[unit.k];
      if (cityAtUnit) requireUnprotectedPvP(world, house.id, cityAtUnit.house);
      const target = razingTarget(world, house, unit);
      requireOrder(target && !unit.orders.length,
        'Нужны пять воинов со снабжением, оккупированный город и другое свободное поселение у его владельца.');
      payMaterials(house.stock, destructionCost);
      const { city } = target;
      const hours = destructionHours[city.kind];
      const left = world.pulse === undefined ? hours : hours * (HOUR / STEP);
      unit.orders.push(queuedTask(world, { action: 'raze-city', k: city.k, left }));
      event(world, house, 'war', 'Начато разрушение поселения «' + city.name + '».', city.k);
      event(world, world.houses[city.house], 'war', 'Противник начал разрушать поселение «' + city.name + '».', city.k);
    } else if (order.action === 'raze-outpost') {
      const post = world.outposts[unit.k];
      if (post) requireUnprotectedPvP(world, house.id, post.house);
      requireOrder(post?.occupiedBy === house.id && !unit.orders.length, 'Сначала займите аванпост.');
      payMaterials(house.stock, { timber: 20, silver: 20 });
      clearOutpost(world, post);
      event(world, house, 'war', 'Занятый аванпост разобран.', unit.k);
    } else {
      const post = world.outposts[unit.k]||(house.research&&Object.values(world.cities).find(t=>t.k!==unit.k&&t.sites?.[unit.k])?.sites[unit.k]);
      if (post?.house === house.id && post.occupiedBy && !unit.orders.length) {
        delete post.occupiedBy;
        if(house.research){post.supply=100;syncTown(world.cities[post.city]);}
        delete unit.autoScout;
        trackCompanyOrders(world, unit);
        event(world, house, 'war', 'Свой аванпост освобождён.', unit.k);
        return;
      }
      if (post) requireUnprotectedPvP(world, house.id, post.house);
      requireOrder(post && enemyOf(world, post.house, house.id) && !post.occupiedBy && !unit.orders.length,
        'Оккупация возможна на свободном вражеском аванпосте.');
      post.occupiedBy = house.id;
      post.supply = 0;
      if(house.research)syncTown(world.cities[post.city]);
      const text = 'Оккупирован объект «' + (book[post.key]||outposts[post.kind]).label + '».';
      event(world, house, 'war', text, post.k);
      commemorate(house, world.tick, 'occupation-' + post.k, text, 12, post.k);
    }
    if (order.action !== 'formation' && order.action !== 'company-path') delete unit.autoScout;
    trackCompanyOrders(world, unit);
    return;
  }
  if (order.action === 'move-capital') {
    requireOrder(world.rules?.victory !== 'capitals', 'В матче на захват столиц места столиц закреплены.');
    const old = world.cities[house.capital];
    const next = valid(order.city) && world.cities[order.city];
    requireOrder(old?.occupiedBy && next?.house === house.id && next.kind === 'city' && !next.occupiedBy,
      'Перенести столицу можно в свой свободный город после её захвата.');
    payMaterials(house.stock, { silver: 60, timber: 35 });
    changeCityKind(world, old, 'city');
    changeCityKind(world, next, 'capital');
    house.capital = next.k;
    event(world, house, 'diplomacy', 'Столица перенесена в город «' + next.name + '».', next.k);
    return;
  }
  requireOrder(['workers', 'build', 'develop', 'promote', 'recruit', 'road', 'automation', 'cancel-project', 'move-project'].includes(order.action) && valid(order.city),
    'Неизвестный приказ.');
  const city = world.cities[order.city];
  requireOrder(city?.house === house.id, 'Управлять можно только своим поселением.');
  requireOrder(!city.occupiedBy, 'Поселение оккупировано.');
  if (order.action === 'cancel-project' || order.action === 'move-project') reviseCityQueue(world, house, city, order);
  else if (order.action === 'workers'){
    if(city.sites&&order.count<city.workers[order.job]){
      const pinned=districts(world,house)[city.k].rows.filter(r=>r.job===order.job&&r.pin>0).reduce((s,r)=>s+r.pin,0);
      requireOrder(order.count>=pinned,'Сначала снимите закрепление на выбранном участке.');
    }
    setWorkers(city, order.job, order.count);
  }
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

export function takeLoss(world, unit, count) {
  unit.people -= count;
  unit.morale = Math.max(30, unit.morale - count * 5);
  unit.experience = Math.min(20, unit.experience + (unit.people ? 2 : 0));
  if (unit.people) heroExperience(world, unit, 2);
  const home = world.cities[unit.origin];
  let displaced = 0;
  if (home?.house === unit.house && !companies[unit.kind].mercenary) {
    displaced = Math.min(home.population, count);
    home.population -= displaced;
    home.recruited = Math.max(0, home.recruited - count);
  }
  if (!unit.people) clearCompany(world, unit);
  return displaced ? ' Жители поселения «' + home.name + '»: −' + displaced + '.' : '';
}

function resolveAttack(world, house, unit, order) {
  const defender = world.companies[order.target];
  const protection = defender?.k === order.k && visibleTo(world, house, defender.k) && pvpProtection(world, house.id, defender.house);
  if (protection) {
    event(world, house, 'blocked', protection, unit.k);
    return;
  }
  if (defender?.k !== order.k || !previewBattle(world, house.id, unit.id, order.target)) {
    event(world, house, 'blocked', 'Атака отменена: цель ушла или вне досягаемости.', unit.k);
    return;
  }
  const ranged = distance(unit.k, defender.k) > 1;
  const result = battleResult(world, unit, defender, ranged);
  unit.fortified = false;
  const ourResidents = takeLoss(world, unit, result.attacker);
  const otherResidents = takeLoss(world, defender, result.defender);
  event(world, house, 'battle', 'Потери в бою: свои ' + result.attacker + ', противник ' + result.defender + '.' + ourResidents, defender.k);
  const other = world.houses[defender.house];
  if (other) event(world, other, 'battle', 'Дружина под ударом. Потери: ' + result.defender + '.' + otherResidents, defender.k);
  if (unit.people && !defender.people) {
    if (defender.loot && !unit.loot) unit.loot = defender.loot;
    if (!ranged && navigable(world, unit, defender.k)) {
      moveCompany(world, unit, defender.k);
      survey(world, house, unit);
    }
    practise(house, 'battles');
    if (commemorate(house, world.tick, 'victory-' + defender.id, 'Победа над дружиной «' + companies[defender.kind].label + '»', 9, defender.k))
      gainRegard(house, 'thor', 3);
    if (defender.kind === 'draugr' && defender.lair === undefined &&
        commemorate(house, world.tick, 'first-draugr', 'Клан остановил драугров во время Рагнарёка.', 5, defender.k)) practise(house, 'honours');
  }
}

function wakeDraugr(world) {
  for (const threat of ownedCompanies(world, 'raiders').filter((unit) => unit.kind === 'draugr')) {
    if (threat.lair === undefined && world.chapter !== 'Рагнарёк') continue;
    const target = around(threat.k, 2).flatMap((k) => companiesAt(world, k)).filter((unit) =>
      world.houses[unit.house] && !companies[unit.kind].naval && (threat.lair === undefined || distance(threat.lair, unit.k) <= 2))
      .sort((a, b) => distance(a.k, threat.k) - distance(b.k, threat.k) ||
        Number(a.id.slice(8)) - Number(b.id.slice(8)))[0];
    if (!target) continue;
    if (distance(target.k, threat.k) === 1) {
      if (world.tick % 2 !== 0) continue;
      const { attacker, defender } = battleResult(world, threat, target, false);
      takeLoss(world, threat, attacker);
      takeLoss(world, target, defender);
      const house = world.houses[target.house];
      event(world, house, 'battle', 'Драугры напали на дружину · потери ' + defender + '.', target.k);
      if (target.people && !threat.people && threat.lair === undefined) commemorate(house, world.tick, 'first-draugr',
        'Клан остановил драугров во время Рагнарёка.', 5, target.k);
    } else {
      const next = neighbours(threat.k).find((k) => land(world, k) && !companyAt(world, k) && distance(k, target.k) === 1);
      if (next !== undefined) moveCompany(world, threat, next);
    }
  }
}
function recruitmentSite(world, city, item) {
  if (item.action !== 'recruit') return undefined;
  return companies[item.kind].naval
    ? dockHexes(world, city,item.yard).find((k) => !companyAt(world, k))
    : companyAt(world, city.k) ? undefined : city.k;
}

function completedProjectHold(world, house, project, recruitAt) {
  if (project.action === 'recruit' && recruitAt === undefined)
    return companies[project.kind].naval ? 'Ждёт свободного места для спуска у берега или порта.' : 'Ждёт, пока дружина освободит гекс города.';
  if (project.action === 'road' && project.path.some((k) => !roadAccess(world, house, k)))
    return 'Часть пути дороги закрыта для строительства.';
  if (project.action === 'develop' && holds(world, project.plot))
    return visibleTo(world, house, project.plot) ? 'Гекс уже занят поселением или аванпостом.' :
      'Строительство на выбранном гексе приостановлено.';
  return null;
}

export function cityProjectHold(world, house, city) {
  const project = city.queue[0];
  if (!project) return null;
  if (city.occupiedBy) return 'Город оккупирован.';
  if(city.sites&&project.action==='dismantle'){
    const p=city.sites[project.plot]||world.outposts[project.plot];
    return p?.id===project.target?teardown(world,house,city,p,capacityOf)||null:'Объект больше недоступен.';
  }
  if(city.sites&&project.action==='recruit'&&companies[project.kind].building&&!city.buildings.includes(companies[project.kind].building))
    return 'Восстановите здание для набора.';
  if(city.sites&&['build','develop'].includes(project.action)&&project.kind!=='settlement'){
    const blocked=reason(world,house,city,project.plot,code(project.action,project.kind),occupancy(world,project),project);
    if(blocked)return blocked;
  }
  return project.left > 0 ? null : completedProjectHold(world, house, project, recruitmentSite(world, city, project));
}

function advanceProject(world, house, city, changes, labour) {
  if (city.occupiedBy) return;
  const project = city.queue[0];
  if (!project) return;
  if(city.sites&&cityProjectHold(world,house,city))return;
  const bonus = (labour?.bonus||0)+Number(project.stonework && knows(house, 'masonry')) + Number(heroFrom(world, city)?.specialty === 'building');
  const work = (constructionPower(city) + bonus) * projectArrivalFactor(house, project);
  project.left = Math.max(0, Math.round((project.left - work) * 100) / 100);
  if (project.left) return;
  const recruitAt = recruitmentSite(world, city, project);
  if (completedProjectHold(world, house, project, recruitAt)) return;
  if(project.action==='dismantle')removeSite(world,house,city,project,capacityOf);
  if (project.action === 'build') {
    if(city.sites){
      city.sites[project.plot]=instance(city,project.plot,project.kind,'building',project);
      syncTown(city);
    }else city.buildings.push(project.kind);
    if (project.kind === 'market') {
      practise(house, 'markets');
      commemorate(house, world.tick, 'first-market', 'В королевстве открылся первый рынок', 10, city.k);
    }
    if (project.kind === 'shipyard') practise(house, 'ports');
    if (project.kind === 'shrine') gainRegard(house, 'freyr', 3);
    const feat = homes[project.kind].legend;
    if (feat) {
      commemorate(house, world.tick, 'legend-' + project.kind, 'Возведено сооружение «' + project.label + '».', feat, city.k);
      if (project.kind === 'greatTemple') practise(house, 'honours');
    }
  }
  if (project.action === 'promote') changeCityKind(world, city, promotions[city.kind].type);
  if (project.action === 'road') {
    const bridges = new Set(project.bridges ?? []);
    const roads = world.roads ??= {};
    for (const k of project.path) {
      if (bridges.has(k) && !roads[k]?.bridge) roads[k] = { house: house.id, bridge: true };
      else roads[k] ??= house.id;
    }
  }
  if (project.action === 'recruit') {
    addCompany(world, house, city, project.kind, false, recruitAt);
    practise(house, 'companies');
    commemorate(house, world.tick, 'first-company', 'Клан выставил первую дружину', 8, city.k);
  }
  if (project.action === 'develop') {
    if (project.kind === 'settlement') {
      placeCity(world, settlement(house, project.plot, 'Новое поселение', 'settlement', 3));
      if(city.sites)centre(world.cities[project.plot]);
      reveal(world, house, project.plot, 2);
      practise(house, 'settlements');
      commemorate(house, world.tick, 'first-village', 'Клан основал первое поселение', 12, project.plot);
    } else {
      placeOutpost(world, city.sites?instance(city,project.plot,project.kind,'outpost',project):{ k: project.plot, house: house.id, city: city.k, kind: project.kind, supply: 100 });
      practise(house, 'sites');
      if (project.kind === 'mine') practise(house, 'mines');
      if (project.kind === 'farm') practise(house, 'farms');
      if (project.kind === 'harbor') practise(house, 'ports');
      if (project.kind === 'watchtower') reveal(world, house, project.plot, house.research&&knows(house,'garrison')?5:4);
      commemorate(house, world.tick, 'first-' + project.kind, 'Начала работать постройка «' + project.label + '»', 6, project.plot);
    }
  }
  if(city.sites){
    const r=house.research;
    if(['build','develop'].includes(project.action)&&!r.locations[project.plot]){
      r.locations[project.plot]=true;recordResult(house,'built');
    }
    if(project.action==='promote'||project.kind==='settlement')recordResult(house,'growth');
    if(project.action==='recruit'){recordResult(house,'recruit');if(!companies[project.kind].naval&&project.kind!=='cavalry')recordResult(house,'foot');}
  }
  city.queue.shift();
  heroExperience(world, city, 1);
  event(world, house, 'completion', 'Готово: ' + project.label, project.plot ?? city.k);
  if (project.action !== 'recruit') changes?.completion(city, project);
}

function growCity(city, plentiful, blessed, spring, boostPercent = 0, labour) {
  if (!plentiful) return;
  const housing = labour?.housing??settlementTypes[city.kind].housing + (city.buildings.includes('longhouse') ? buildings.longhouse.housing : 0);
  if (city.population >= housing) return;
  const growth = 1 + (labour?.growth??(city.buildings.includes('well') ? buildings.well.growth : 0)) + Number(blessed) + Number(spring) * .5;
  city.growth = Math.round((city.growth + growth * (1 + boostPercent / 100)) * 100) / 100;
  if (city.growth < 6) return;
  city.growth -= 6;
  city.population++;
}

function advanceCompanyTravel(world, house, unit, k, left, changes) {
  if(house.research)unit.travelled=true;
  const remaining = (left ?? 1 + crossingDelay(world, house, unit, k)) - 1;
  if (remaining > 0) return remaining;
  const from = unit.k;
  moveCompany(world, unit, k);
  changes?.move(unit, from);
  unit.fortified = false;
  survey(world, house, unit);
  return 0;
}

function marchCompany(world, house, unit, order, changes) {
  const { k } = order;
  if (companyAt(world, k) || !navigable(world, unit, k) || !neighbours(unit.k).includes(k)) {
    unit.orders = [];
    trackCompanyOrders(world, unit);
    const reason = 'Переход прерван: гекс занят или недоступен.';
    event(world, house, 'blocked', reason, unit.k);
    changes?.stop(unit, reason);
    return false;
  }
  const remaining = advanceCompanyTravel(world, house, unit, k, order.left, changes);
  if (remaining) {
    order.left = remaining;
    order.started = true;
    unit.orders.unshift(order);
    trackCompanyOrders(world, unit);
    return false;
  }
  if (unit.orders[0]?.action !== 'march') changes?.stop(unit);
  return true;
}

function survey(world, house, unit) {
  const count = reveal(world, house, unit.k, companyVision(world, unit));
  if (!count) return;
  practise(house, 'explored', count);
  for (const minimum of [5, 15, 30, 60]) {
    if (progressOf(house).practice.explored >= minimum &&
        commemorate(house, world.tick, 'surveyed-' + minimum, 'Обследовано новых земель: ' + minimum, 8, unit.k))
      practise(house, 'discoveries');
  }
}

const scoutPulse = (world) => world.pulse ?? world.tick;

// Scouts at home sweep the nearest settlement, including after the first
// guided march. Beyond normal resupply range, use the expedition's starting
// hex instead. Keep it through waits, pauses and checkpoint restoration.
function surveyAnchor(world, house, unit) {
  if (unit.autoScout?.anchor != null) return unit.autoScout.anchor;
  let anchor = unit.k, nearest = townSupplyRadius + 1;
  for (const city of citiesOf(world, house)) {
    const steps = distance(city.k, unit.k);
    if (!city.occupiedBy && steps < nearest) {
      nearest = steps;
      anchor = city.k;
    }
  }
  return anchor;
}

function stopScoutAdvance(world, house, unit, status, reason, retryIn = 0) {
  if (unit.autoScout?.reason !== reason) event(world, house, 'blocked', 'Авторазведка: ' + reason, unit.k);
  unit.autoScout = { status, reason, anchor: surveyAnchor(world, house, unit), ...(retryIn && { retryAt: scoutPulse(world) + retryIn }) };
  trackCompanyOrders(world, unit);
  return false;
}

function scoutReady(world, house, unit) {
  const danger = around(unit.k, companyVision(world, unit)).some((k) => {
    const site = holds(world, k);
    const claim = world.north?.sites[k];
    if (claim && (claim.kind === 'camp' || world.north.players[house.id]?.contacts[claim.owner]?.war)) return true;
    return (site && enemyOf(world, house.id, site.occupiedBy ?? site.house)) ||
      companiesAt(world, k).some((other) => enemyOf(world, house.id, other.house));
  });
  if (danger) return stopScoutAdvance(world, house, unit, 'paused', 'Рядом замечен противник.');
  if (!unit.supply && !world.solo) return stopScoutAdvance(world, house, unit, 'waiting', 'У разведчиков закончилось снабжение.');
  return true;
}

function scoutPassage(world, house, k) {
  const holder = holds(world, k);
  return !companiesAt(world, k).length &&
    (!holder || (holder.occupiedBy ?? holder.house) === house.id);
}

function prepareScout(world, house, unit) {
  if (!scoutReady(world, house, unit)) return false;
  const sight = visibilityOf(world, house);
  const anchor = surveyAnchor(world, house, unit);
  const route = planScoutRoute(house, unit, companiesOf(world, house), (scout) => companyVision(world, scout),
    (k) => navigable(world, unit, k) && (!sight.has(k) || scoutPassage(world, house, k)),
    world.rules?.mapType ? (k) => matchTile(world.rules, k) : undefined, anchor);
  if (!route) {
    const passages = neighbours(unit.k).filter((k) => house.seen[k] && navigable(world, unit, k));
    if (passages.length && passages.every((k) => !scoutPassage(world, house, k)))
      return stopScoutAdvance(world, house, unit, 'waiting', 'Проход занят. Разведчики ждут.', 2);
    return stopScoutAdvance(world, house, unit, 'waiting', 'Нет безопасного пути к новым землям.', 12);
  }
  unit.autoScout = { status: 'moving', anchor, ...route };
  return true;
}

function scoutLeg(world, house, unit, changes) {
  const plan = unit.autoScout;
  const k = plan.path[0];
  if (!house.seen[k] || !neighbours(unit.k).includes(k) || !navigable(world, unit, k) || !scoutPassage(world, house, k))
    return stopScoutAdvance(world, house, unit, 'waiting', 'Путь перекрыт. Разведчики ищут обход.', 2);
  if (companiesOf(world, house).some((other) => other.orders[0]?.action === 'march' && other.orders[0].k === k))
    return stopScoutAdvance(world, house, unit, 'waiting', 'Разведчики уступают проход другой дружине.', 2);
  const remaining = advanceCompanyTravel(world, house, unit, k, plan.left, changes);
  if (remaining) {
    plan.left = remaining;
    return false;
  }
  delete plan.left;
  plan.path.shift();
  return scoutReady(world, house, unit);
}

// Supply runs down once per economic turn, not once per hex. Turn back
// while the observed route still fits the remaining movement pulses.
export function scoutSupplyRoute(world,house,u) {
  const towns=citiesOf(world,house).filter(t=>!t.occupiedBy);
  const posts=ownedOutposts(world,house.id);
  const blocked=hostileSupplyZone(world,house).blocked;
  const supplied=k=>hasSupply(world,house,{...u,k},towns,posts,blocked);
  if (supplied(u.k)) return {path:[],cost:0};
  const bases=[...towns,...posts.filter(p=>operating(p)&&['camp','fort'].includes(p.kind))];
  const candidates=[];
  for (const base of bases) {
    const path=atlasRoute(world,u.k,base.k,{limit:48,blocked:k=>!house.seen[k] || blocked.has(k) ||
      world.north?.sites[k]?.kind==='camp' || world.north?.players[house.id]?.contacts[world.north?.sites[k]?.owner]?.war ||
      !navigable(world,u,k) || k!==base.k && !scoutPassage(world,house,k)});
    if (!path) continue;
    const end=path.findIndex(k=>supplied(k) && scoutPassage(world,house,k));
    if (end<0) continue;
    path.length=end+1;
    candidates.push({path,cost:path.reduce((sum,k)=>sum+1+crossingDelay(world,house,u,k),0)});
  }
  return candidates.sort((a,b)=>a.cost-b.cost)[0];
}

function scoutReturn(world,house,u) {
  const route=scoutSupplyRoute(world,house,u);
  const plan=u.autoScout;
  if (route && !route.cost) {
    if (!plan.resupply && u.supply>1) return false;
    if (u.supply>=supplyReserve(world,house,u)) {
      u.autoScout={status:'moving',anchor:plan.anchor};
      return false;
    }
    const reason=replenishSupply(world,house,u);
    if (reason) {
      stopScoutAdvance(world,house,u,'waiting',reason+' Пополните склад.',12);
      return true;
    }
    u.autoScout={status:'moving',anchor:plan.anchor};
    return false;
  }
  if (route && plan.resupply && plan.path?.length) return false;
  if (!route) {
    stopScoutAdvance(world,house,u,'paused','Нет безопасного известного пути к снабжению. Освободите проход или постройте лагерь.');
    return true;
  }
  const pulses=HOUR/STEP;
  const remaining=u.supply*pulses-(world.pulse-1)%pulses;
  if (remaining>route.cost+4 && u.supply>1) return false;
  u.autoScout={status:'moving',anchor:plan.anchor,resupply:true,goal:route.path.at(-1),path:route.path,
    reason:'Возвращается за снабжением. После пополнения продолжит разведку.'};
  return false;
}

function marchScout(world, house, unit, changes) {
  if (!scoutReady(world, house, unit) || (unit.autoScout.retryAt ?? 0) > scoutPulse(world)) return;
  if (world.solo && scoutReturn(world,house,unit)) return;
  if (!unit.autoScout.path?.length && !prepareScout(world, house, unit)) return;
  const origin = unit.k;
  if (!scoutLeg(world, house, unit, changes)) return;
  const next = unit.autoScout.path[0];
  if (next !== undefined && roadLink(world, origin, unit.k) && roadLink(world, unit.k, next) &&
      !crossingDelay(world, house, unit, next) && !scoutLeg(world, house, unit, changes)) return;
  if (!unit.autoScout.path?.length && !unit.autoScout.resupply) prepareScout(world, house, unit);
}

// An optional, request-local observer sees each actual transition, including
// both legs of a road crossing in a single pulse. It never enters world state.
export function kingdomMarch(world, changes) {
  if (world.result || world.tick >= finalTick(world)) return;
  for (const unit of pendingCompanies(world)) {
    if (!Object.hasOwn(world.companies, unit.id)) continue;
    const order = unit.orders.shift();
    trackCompanyOrders(world, unit);
    if (!order) continue;
    const house = world.houses[unit.house];
    if (order.action === 'supply') {
      const reason = replenishSupply(world, house, unit);
      if (reason) {
        if (order.blocked !== reason) event(world, house, 'blocked', reason, unit.k);
        order.blocked = reason;
        unit.orders.unshift(order);
        trackCompanyOrders(world, unit);
      }
      continue;
    }
    if (order.action === 'fortify' || order.action === 'wait') {
      unit.fortified = true;
      if (isHold(order) || (order.action === 'wait' && --order.left > 0)) {
        order.started = true;
        unit.orders.unshift(order);
        trackCompanyOrders(world, unit);
      }
      continue;
    }
    if (order.action === 'attack') {
      const from = unit.k;
      resolveAttack(world, house, unit, order);
      if (unit.k !== from) {
        changes?.move(unit, from);
        changes?.stop(unit);
      }
      continue;
    }
    if (order.action === 'raze-city') {
      finishRazing(world, house, unit, order);
      continue;
    }
    if (order.action === 'siege') {
      const city = world.cities[order.k];
      if (!city || unit.k !== order.k || city.occupiedBy || !unit.supply || !enemyOf(world, house.id, city.house)) {
        event(world, house, 'blocked', city && pvpProtection(world, house.id, city.house) || 'Осада прервана.', unit.k);
        continue;
      }
      if (--order.left > 0) {
        unit.orders.unshift(order);
        trackCompanyOrders(world, unit);
        continue;
      }
      city.occupiedBy = house.id;
      event(world, house, 'war', 'Город временно занят · ' + city.name, city.k);
      event(world, world.houses[city.house], 'war', 'Город оккупирован · ' + city.name, city.k);
      commemorate(house, world.tick, 'siege-' + city.k, 'Завершена осада города «' + city.name + '».', 18, city.k);
      continue;
    }
    const origin = unit.k;
    if (!marchCompany(world, house, unit, order, changes)) continue;
    const next = unit.orders[0];
    if (next?.action === 'march' && roadLink(world, origin, unit.k) && roadLink(world, unit.k, next.k) &&
        !crossingDelay(world, house, unit, next.k)) {
      unit.orders.shift();
      trackCompanyOrders(world, unit);
      marchCompany(world, house, unit, next, changes);
    }
  }
  for (const unit of scoutingCompanies(world)) {
    if (!Object.hasOwn(world.companies, unit.id) || unit.orders.length) continue;
    const previous = unit.autoScout.reason;
    marchScout(world, world.houses[unit.house], unit, changes);
    if (unit.autoScout.reason && !unit.autoScout.resupply && previous !== unit.autoScout.reason) changes?.stop(unit, unit.autoScout.reason);
  }
}

export function kingdomTick(world, moveCompanies = true, settleHour, changes) {
  if (world.result || world.tick >= finalTick(world)) return world;
  if (moveCompanies) kingdomMarch(world, changes);
  wakeDraugr(world);
  updateSupply(world);
  updateArrivalEconomy(world);
  for (const house of Object.values(world.houses)) {
    expireArrivalEconomy(world, house);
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
    const ledger=house.research?districts(world,house):null;
    const staff=ledger&&faculty(world,house,ledger);
    const forecast = resourceForecast(world, house,{ledger});
    const accepted=ledger&&Object.fromEntries(Object.keys(forecast.production).map(k=>
      [k,Math.min(forecast.production[k],Math.max(0,forecast.capacity[k]-house.stock[k]))]));
    const winter=ledger&&cities.some(c=>c.limitGrowth)?resourceForecast({...world,tick:world.ticksPerSeason*3},house):null;
    const totals = house.productionTotals ??= {};
    for (const [material, amount] of Object.entries(forecast.production)) totals[material] = (totals[material] ?? 0) + amount;
    const unableToPay = house.stock.silver + forecast.production.silver < forecast.consumption.silver;
    if (world.solo) reclaim(world,house,forecast.capacity);
    house.stock = storeIncome(house.stock, forecast.capacity, forecast);
    if (unableToPay) for (const unit of companiesOf(world, house)) {
      if (!companies[unit.kind].mercenary) continue;
      takeLoss(world, unit, 1);
      event(world, house, 'desertion', 'Наёмник ушёл из дружины: не хватило серебра.', unit.k);
    }
    const plentiful = house.stock.provisions >= forecast.consumption.provisions;
    for (const city of cities) {
      if (city.occupiedBy) continue;
      const oldSize=city.population;
      if(!city.limitGrowth||winter.production.provisions>winter.consumption.provisions)
        growCity(city, plentiful, Boolean(blessing(world, house, 'freyja')), forecast.season.id === 'spring', house.arrival?.boostPercent, ledger?.[city.k]);
      if(oldSize!==city.population)recordResult(house,'growth');
      advanceProject(world, house, city, changes,ledger?.[city.k]);
      if(!ledger)house.accounts.knowledge += city.workers.craft;
      if (!ledger&&heroFrom(world, city)?.specialty === 'lore') house.accounts.knowledge++;
      automateCity(world, city, house, (owner) => capacityOf(world, owner), event,
        (kind) => quoteAutomaticBuilding(world, house, city, kind));
    }
    if (world.cities[house.capital]?.house === house.id) {
      if(!ledger)house.accounts.knowledge++;
      if (world.tick % (follows(house, 'chieftainRule') ? 3 : follows(house, 'assemblyRule') ? 1 : 2) === 0) house.accounts.influence++;
    }
    if(ledger){
      advanceStudy(world,house,staff,event);
      if(house.research.last?.tick===world.tick+1&&house.research.last.key==='garrison')
        for(const p of ownedOutposts(world,house.id))if(p.kind==='watchtower'&&available(p))reveal(world,house,p.k,5);
      collectPractice(world,house,staff,accepted);
      continue;
    }
    advanceArrivalStudy(house, knowledge);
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
  resolveWarAims(world, event);
  for (const unit of Object.values(world.companies)) {
    const house = world.houses[unit.house];
    if (house && unit.loot) unloadSpoils(world, house, unit, capacity);
  }
  world.tick++;
  // Include all final-hour deeds before seasonalTick freezes the standings.
  settleHour?.(world);
  seasonalTick(world, event);
  return world;
}
