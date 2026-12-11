import assert from 'node:assert/strict';
import test from 'node:test';
import { col, neighbours, row, tile } from '../public/league-map.mjs';
import { freeWorkers, outposts } from '../public/kingdom-economy.mjs';
import {
  foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, plotPlans, resourceForecast,
} from '../public/kingdom-engine.mjs';

function setup() {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'raven', 1, 'Храфнхейм');
  const city = world.cities[house.capital];
  return { world, house, city };
}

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
  assert.equal(Object.keys(world.companies).length, 1);
  const [scouts] = Object.values(world.companies);
  kingdomOrder(world, house.id, { action: 'march', unit: scouts.id, k: neighbours(scouts.k)[0] });
  kingdomTick(world);
  assert.equal(city.queue.length, 0);
  assert.equal(Object.values(world.companies).filter((unit) => unit.k === city.k).length, 1);
  assert.equal(city.recruited, 10);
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
