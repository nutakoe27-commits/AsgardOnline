import assert from 'node:assert/strict';
import test from 'node:test';
import { around, col, neighbours, row, tile } from '../public/league-map.mjs';
import { foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, resourceForecast } from '../public/kingdom-engine.mjs';
import { ground } from '../public/kingdom-map.mjs';
import { pactWith } from '../public/kingdom-pacts.mjs';

test('road orders, hero appointments and queued knowledge persist through the game clock', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const city = world.cities[house.capital];
  const order = (command) => kingdomOrder(world, house.id, command);
  const adjacent = tile(col(city.k) + 1, row(city.k));
  order({ action: 'queue-study', kind: 'assembly' });
  for (let i = 0; i < 5; i++) kingdomTick(world);
  assert.deepEqual(house.progress.learned, ['assembly']);
  assert.deepEqual(house.progress.studies, []);
  house.progress.learned.push('masonry');
  house.accounts.influence = 9;
  house.title = 'jarl';
  order({ action: 'invite-hero', kind: 'building' });
  order({ action: 'governor-hero', kind: 'building', city: city.k });
  assert.equal(house.accounts.influence, 3);
  assert.equal(city.governor, 'building');
  order({ action: 'road', city: city.k, k: adjacent });
  kingdomTick(world);
  assert.equal(world.roads[adjacent], house.id);
  assert.equal(house.heroes.building.experience, 1);
});

test('accepting a vassal agreement moves tribute under a cap and requires ending it before war', () => {
  const world = newKingdomWorld();
  const lord = foundHouse(world, 'lord', 1, 'Храфнхейм');
  const vassal = foundHouse(world, 'vassal', 2, 'Северный порт');
  lord.seen[vassal.capital] = true;
  lord.title = 'highJarl';
  kingdomOrder(world, lord.id, { action: 'offer-pact', kind: 'vassal', target: vassal.id });
  assert.equal(pactWith(world, lord.id, vassal.id).accepted, false);
  kingdomOrder(world, vassal.id, { action: 'accept-pact', target: lord.id });
  assert.equal(pactWith(world, lord.id, vassal.id).accepted, true);
  kingdomTick(world);
  assert.equal(lord.stock.silver, 132);
  assert.equal(vassal.stock.silver, 120);
  assert.throws(() => kingdomOrder(world, lord.id, { action: 'war', target: vassal.id }), /прекратите/);
  kingdomOrder(world, lord.id, { action: 'end-pact', target: vassal.id });
  kingdomOrder(world, lord.id, { action: 'war', target: vassal.id });
  assert.equal(world.wars['lord/vassal'], true);
});

test('automatic purchases spend no more than the owner’s limit and manual orders remain available', () => {
  const world = newKingdomWorld();
  const a = foundHouse(world, 'a', 1, 'Храфнхейм');
  const b = foundHouse(world, 'b', 2, 'Северный порт');
  for (const house of [a, b]) world.cities[house.capital].buildings.push('market');
  for (let i = 0; i < 3; i++)
    kingdomOrder(world, b.id, { action: 'sell', material: 'provisions', amount: 10, price: 8 });
  kingdomOrder(world, a.id, { action: 'automation', city: a.capital, priority: 'growth', reserve: 250,
    budget: 10, workers: true, repairs: false, garrison: false });
  kingdomTick(world);
  assert.equal(Object.keys(world.trade.offers).length, 2);
  assert.ok(a.stock.silver >= 125 - 10);
  const before = resourceForecast(world, a).production.provisions;
  kingdomOrder(world, a.id, { action: 'workers', city: a.capital, job: 'farming', count: 0 });
  assert.ok(resourceForecast(world, a).production.provisions < before);
});

test('a ship launches at a vacant coastal hex and cannot march on land', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const capital = world.cities[house.capital];
  const coast = around(capital.k, 18).find((k) => ground(k, world.seed) === 'Coast' &&
    neighbours(k).some((n) => ['Plains', 'Grassland'].includes(ground(n, world.seed))));
  assert.notEqual(coast, undefined);
  const site = neighbours(coast).find((n) => ['Plains', 'Grassland'].includes(ground(n, world.seed)));
  const shipyard = { ...capital, k: site, kind: 'city', buildings: ['shipyard'], recruited: 0,
    workers: { farming: 2, logging: 0, mining: 0, craft: 0, trade: 0, building: 4 }, queue: [] };
  world.cities[site] = shipyard;
  for (const k of around(site, 3)) house.seen[k] = true;
  Object.assign(house.stock, { timber: 300, iron: 50, silver: 200 });
  kingdomOrder(world, house.id, { action: 'recruit', city: site, kind: 'drakkar' });
  kingdomTick(world);
  kingdomTick(world);
  const ship = Object.values(world.companies).find((unit) => unit.kind === 'drakkar');
  assert.equal(ground(ship.k, world.seed), 'Coast');
  assert.ok(neighbours(site).includes(ship.k));
  assert.throws(() => kingdomOrder(world, house.id, { action: 'march', unit: ship.id, k: site }), /доступным гексам/);
});

test('a village earns city status through residents and infrastructure before it can host the capital', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const old = world.cities[house.capital];
  const site = tile(col(old.k) + 2, row(old.k) + 2);
  world.cities[site] = { ...old, k: site, kind: 'village', name: 'Берег', recruited: 0, population: 14,
    workers: { farming: 3, logging: 0, mining: 0, craft: 0, trade: 0, building: 3 }, queue: [] };
  const town = world.cities[site];
  const send = (order) => kingdomOrder(world, house.id, { ...order, city: site });
  assert.throws(() => send({ action: 'promote' }), /нужны жители/);
  town.population = 15;
  Object.assign(house.stock, { timber: 300, stone: 200, silver: 250 });
  send({ action: 'promote' });
  kingdomTick(world);
  kingdomTick(world);
  assert.equal(town.kind, 'city');
  assert.throws(() => send({ action: 'move-capital' }), /после её захвата/);
  old.occupiedBy = 'raiders';
  send({ action: 'move-capital' });
  assert.equal(house.capital, town.k);
  assert.equal(town.kind, 'capital');
  assert.equal(old.kind, 'city');
});
