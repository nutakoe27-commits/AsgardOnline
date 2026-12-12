import assert from 'node:assert/strict';
import test from 'node:test';
import { col, neighbours, row, tile } from '../public/league-map.mjs';
import { freeWorkers, outposts } from '../public/kingdom-economy.mjs';
import {
  cityProjectHold, foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, plotPlans, resourceForecast,
} from '../public/kingdom-engine.mjs';

function setup() {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'raven', 1, 'Храфнхейм');
  const city = world.cities[house.capital];
  return { world, house, city };
}

test('resource details account for the same forecast the economy applies', () => {
  const { world, house, city } = setup();
  city.buildings.push('market', 'royalMint');
  house.law = 'market';
  const { sources, ...forecast } = resourceForecast(world, house, { detail: true });
  assert.deepEqual(forecast, resourceForecast(world, house));
  assert.ok(sources.provisions.expenses.some(({ kind, amount }) => kind === 'companies' && amount > 0));
  assert.ok(sources.provisions.expenses.some(({ kind, amount }) => kind === 'residents' && amount > 0));
  assert.deepEqual(sources.silver.income.filter(({ kind }) => ['mint', 'laws'].includes(kind)),
    [{ kind: 'mint', amount: 4 }, { kind: 'laws', amount: 2 }]);
  const sum = (rows) => rows.reduce((total, { amount }) => total + amount, 0);
  for (const [material, { income, expenses }] of Object.entries(sources)) {
    assert.ok(Math.abs(sum(income) - forecast.production[material]) < 1e-8, material + ' income');
    assert.ok(Math.abs(sum(expenses) - forecast.consumption[material]) < 1e-8, material + ' spending');
  }
});

test('a worked iron tile becomes an independent mine and contributes to the common stock', () => {
  const { world, house, city } = setup();
  const iron = tile(col(city.k) + 1, row(city.k));
  const initial = resourceForecast(world, house);
  assert.ok(plotPlans(world, house, city, iron).includes('mine'));
  kingdomOrder(world, house.id, { action: 'develop', city: city.k, k: iron, kind: 'mine' });
  assert.equal(house.stock.timber, 180 - outposts.mine.cost.timber);
  assert.throws(() => kingdomOrder(world, house.id, { action: 'develop', city: city.k, k: iron, kind: 'mine' }));
  kingdomTick(world);
  kingdomTick(world);
  assert.equal(world.outposts[iron], undefined);
  kingdomTick(world);
  assert.equal(world.cities[iron], undefined);
  assert.equal(world.outposts[iron].city, city.k);
  assert.equal(resourceForecast(world, house).production.iron, initial.production.iron + 3);
  const reserve = house.stock.iron;
  kingdomTick(world);
  assert.equal(house.stock.iron, reserve + 5);
  kingdomOrder(world, house.id, { action: 'workers', city: city.k, job: 'mining', count: 0 });
  assert.equal(resourceForecast(world, house).production.iron, 0);
});

test('recruitment reserves workers and resources while a garrison waits for a vacant hex', () => {
  const { world, house, city } = setup();
  assert.throws(() => kingdomOrder(world, house.id, { action: 'recruit', city: city.k, kind: 'levy' }));
  assert.equal(house.stock.iron, 15);
  kingdomOrder(world, house.id, { action: 'workers', city: city.k, job: 'farming', count: 1 });
  const available = freeWorkers(city);
  kingdomOrder(world, house.id, { action: 'recruit', city: city.k, kind: 'levy' });
  assert.equal(freeWorkers(city), available - 6);
  assert.equal(house.stock.iron, 10);
  kingdomTick(world);
  kingdomTick(world);
  assert.equal(city.queue[0].left, 0);
  assert.match(cityProjectHold(world, house, city), /освободит гекс города/);
  assert.equal(Object.keys(world.companies).length, 1);
  const [scouts] = Object.values(world.companies);
  kingdomOrder(world, house.id, { action: 'march', unit: scouts.id, k: neighbours(scouts.k)[0] });
  kingdomTick(world);
  assert.equal(city.queue.length, 0);
  assert.equal(Object.values(world.companies).filter((unit) => unit.k === city.k).length, 1);
  assert.equal(city.recruited, 10);
});

test('waiting orders can move or refund their original costs and release recruited residents', () => {
  const { world, house, city } = setup();
  const order = (command) => kingdomOrder(world, house.id, { city: city.k, ...command });
  assert.throws(() => order({ action: 'recruit', kind: 'levy' }), /Нужно 6 свободных жителей. Сейчас свободны 3/);
  assert.throws(() => order({ action: 'build', kind: 'market' }), /Купеческое дело/);
  order({ action: 'workers', job: 'farming', count: 2 });
  order({ action: 'build', kind: 'granary' });
  order({ action: 'recruit', kind: 'levy' });
  order({ action: 'build', kind: 'storehouse' });
  const [granary, levy, storehouse] = city.queue;
  assert.equal(city.recruited, 10);
  assert.throws(() => order({ action: 'move-project', index: 1, to: 0, expected: { id: levy.id } }), /ожидающие проекты/);
  order({ action: 'move-project', index: 1, to: 2, expected: { id: levy.id } });
  assert.deepEqual(city.queue.map(({ id }) => id), [granary.id, storehouse.id, levy.id]);
  assert.throws(() => order({ action: 'cancel-project', index: 1, expected: { id: levy.id } }), /Очередь уже изменилась/);
  // Storage overflow is never minted into resources the house cannot hold.
  house.stock.timber = 998;
  order({ action: 'cancel-project', index: 2, expected: { id: levy.id } });
  assert.equal(city.recruited, 4);
  assert.equal(house.stock.iron, 15);
  assert.equal(house.stock.silver, 125);
  assert.equal(house.stock.timber, 1000);
  const stone = house.stock.stone;
  order({ action: 'cancel-project', index: 0, expected: { id: granary.id } });
  assert.equal(house.stock.stone, stone);
  assert.deepEqual(city.queue.map(({ id }) => id), [storehouse.id]);
});

test('a second scout is recruitable and older queue entries can be cleared', () => {
  const { world, house, city } = setup();
  const order = (command) => kingdomOrder(world, house.id, { city: city.k, ...command });
  const old = { action: 'build', kind: 'granary', label: 'Амбар', left: 3 };
  city.queue.push(old);
  order({ action: 'cancel-project', index: 0, expected: { action: old.action, kind: old.kind, left: old.left } });
  assert.equal(house.stock.timber, 180);
  assert.deepEqual(city.queue, []);
  const [scout] = Object.values(world.companies);
  order({ action: 'march', unit: scout.id, k: neighbours(scout.k)[0] });
  order({ action: 'workers', job: 'mining', count: 1 });
  order({ action: 'recruit', kind: 'scout' });
  kingdomTick(world);
  kingdomTick(world);
  assert.equal(Object.values(world.companies).filter((company) => company.kind === 'scout').length, 2);
});

test('warehouse capacity and winter projections survive saving and loading the world', () => {
  const { world, house, city } = setup();
  kingdomOrder(world, house.id, { action: 'build', city: city.k, kind: 'granary' });
  for (let i = 0; i < 24; i++) kingdomTick(world);
  const winter = resourceForecast(world, house);
  assert.equal(winter.season.id, 'winter');
  assert.equal(winter.capacity.provisions, 1400);
  const restored = JSON.parse(JSON.stringify(world));
  assert.deepEqual(resourceForecast(restored, restored.houses[house.id]), winter);
  world.tick -= 8;
  const autumn = resourceForecast(world, house);
  assert.equal(autumn.season.id, 'autumn');
  assert.equal(autumn.production.provisions, winter.production.provisions * 3);
});
