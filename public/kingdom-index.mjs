import { around } from './league-map.mjs';

const indexes = new WeakMap();

function add(table, key, value) {
  let bucket = table.get(key);
  if (!bucket) table.set(key, bucket = new Set());
  bucket.add(value);
}

function remove(table, key, value) {
  const bucket = table.get(key);
  if (bucket?.delete(value) && !bucket.size) table.delete(key);
}

function bucket(table, key) {
  const values = table.get(key);
  return values?.size ? [...values] : [];
}

function owned(world, index, collection, house) {
  const current = indexes.get(world);
  return current ? bucket(current[index], house) : Object.values(world[collection]).filter((item) => item.house === house);
}

const byHex = (a, b) => a.k - b.k;
const bySerial = (a, b) => Number(a.id.split('-').at(-1)) - Number(b.id.split('-').at(-1));
export const ownedCities = (world, house) => owned(world, 'cities', 'cities', house).sort(byHex);
export const ownedOutposts = (world, house) => owned(world, 'outposts', 'outposts', house).sort(byHex);
export const ownedCompanies = (world, house) => owned(world, 'companies', 'companies', house);
export const outpostsFor = (world, city) => indexes.has(world) ? bucket(indexes.get(world).projects, city).sort(byHex) :
  Object.values(world.outposts).filter((post) => post.city === city);
export const companiesAt = (world, k) => indexes.has(world) ? bucket(indexes.get(world).positions, k).sort(bySerial) :
  Object.values(world.companies).filter((unit) => unit.k === k);
function hasPendingOrder(unit) {
  const task = unit.orders[0];
  return task && !(task.action === 'wait' && task.left === undefined && task.started);
}

export const pendingCompanies = (world) => indexes.has(world) ? [...indexes.get(world).pending].sort(bySerial) :
  Object.values(world.companies).filter(hasPendingOrder);
const scouting = (unit) => unit.autoScout && unit.autoScout.status !== 'paused';
export const scoutingCompanies = (world) => indexes.has(world) ? [...indexes.get(world).scouts].sort(bySerial) :
  Object.values(world.companies).filter(scouting);

// The shared world's entities are indexed in memory. Derived data never enters the checkpoint.
export function indexKingdom(world, influence) {
  const index = {
    influence, cities: new Map(), claims: new Map(), outposts: new Map(), projects: new Map(),
    companies: new Map(), positions: new Map(), pending: new Set(), scouts: new Set(), work: new Map(),
  };
  indexes.set(world, index);
  for (const city of Object.values(world.cities)) placeCity(world, city);
  for (const post of Object.values(world.outposts)) placeOutpost(world, post);
  for (const unit of Object.values(world.companies)) placeCompany(world, unit);
}

export function cityClaims(world, k, influence, distance) {
  const index = indexes.get(world);
  return index ? bucket(index.claims, k) :
    Object.values(world.cities).filter((city) => distance(city.k, k) <= influence(city));
}

export function placeCity(world, city) {
  world.cities[city.k] = city;
  const index = indexes.get(world);
  if (!index) return;
  add(index.cities, city.house, city);
  for (const k of around(city.k, index.influence(city))) add(index.claims, k, city);
}

export function changeCityKind(world, city, kind) {
  const index = indexes.get(world);
  if (index) for (const k of around(city.k, index.influence(city))) remove(index.claims, k, city);
  city.kind = kind;
  if (index) for (const k of around(city.k, index.influence(city))) add(index.claims, k, city);
}

export function clearCity(world, city) {
  delete world.cities[city.k];
  const index = indexes.get(world);
  if (!index) return;
  remove(index.cities, city.house, city);
  for (const k of around(city.k, index.influence(city))) remove(index.claims, k, city);
}

export function placeOutpost(world, post) {
  world.outposts[post.k] = post;
  const index = indexes.get(world);
  if (!index) return;
  add(index.outposts, post.house, post);
  add(index.projects, post.city, post);
}

export function clearOutpost(world, post) {
  delete world.outposts[post.k];
  const index = indexes.get(world);
  if (!index) return;
  remove(index.outposts, post.house, post);
  remove(index.projects, post.city, post);
}

export function transferOutpost(world, post, house, city) {
  clearOutpost(world, post);
  post.house = house;
  post.city = city;
  placeOutpost(world, post);
}

export function placeCompany(world, unit) {
  world.companies[unit.id] = unit;
  const index = indexes.get(world);
  if (!index) return;
  add(index.companies, unit.house, unit);
  add(index.positions, unit.k, unit);
  trackCompanyOrders(world, unit);
}

export function clearCompany(world, unit) {
  delete world.companies[unit.id];
  const index = indexes.get(world);
  if (!index) return;
  remove(index.companies, unit.house, unit);
  remove(index.positions, unit.k, unit);
  index.pending.delete(unit);
  index.scouts.delete(unit);
}

export function moveCompany(world, unit, k) {
  const index = indexes.get(world);
  if (index) {
    remove(index.positions, unit.k, unit);
    add(index.positions, k, unit);
  }
  unit.k = k;
}

export function trackCompanyOrders(world, unit) {
  const index = indexes.get(world);
  if (!index) return;
  const present = Object.hasOwn(world.companies, unit.id);
  if (present && hasPendingOrder(unit)) index.pending.add(unit);
  else index.pending.delete(unit);
  if (present && scouting(unit)) index.scouts.add(unit);
  else index.scouts.delete(unit);
}

export function terrainProfile(world, k, compute) {
  const work = indexes.get(world)?.work;
  if (!work) return compute();
  if (!work.has(k)) work.set(k, compute());
  return work.get(k);
}
