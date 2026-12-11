import assert from 'node:assert/strict';
import test from 'node:test';
import { col, row, tile } from '../public/league-map.mjs';
import { foundHouse, kingdomOrder, newKingdomWorld, resourceForecast, roadPlan } from '../public/kingdom-engine.mjs';
import { canSignTradeRoutes, hasMastery, knows, practise } from '../public/kingdom-progress.mjs';
import { marketView } from '../public/kingdom-trade.mjs';

const specialize = (world, house, kind) => kingdomOrder(world, house.id, { action: 'mastery', kind });

test('existing houses can specialize from practice and choose at most two separate disciplines', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const city = world.cities[house.capital];
  const destination = tile(col(city.k) + 1, row(city.k));
  assert.equal(house.progress.specializations, undefined);
  assert.equal(hasMastery(house, 'coastalBuilders'), false);
  assert.throws(() => specialize(world, house, '__proto__'), /Неизвестная специализация/);
  practise(house, 'explored', 4);
  assert.throws(() => specialize(world, house, 'coastalBuilders'), /Мастерство 4 \/ 5/);
  practise(house, 'explored', 5);
  specialize(world, house, 'coastalBuilders');
  assert.throws(() => specialize(world, house, 'coastalBuilders'), /уже выбрана/);
  assert.throws(() => specialize(world, house, 'pilots'), /этого направления/);

  assert.equal(roadPlan(world, house, city, destination), null);
  practise(house, 'sites', 5);
  specialize(world, house, 'roadBuilders');
  assert.equal(knows(house, 'masonry'), false);
  assert.deepEqual(roadPlan(world, house, city, destination).path, [destination]);
  kingdomOrder(world, house.id, { action: 'road', city: city.k, k: destination });
  assert.equal(city.queue[0].action, 'road');

  practise(house, 'farms', 3);
  assert.throws(() => specialize(world, house, 'winterStores'), /две специализации/);
  assert.deepEqual(house.progress.specializations, ['coastalBuilders', 'roadBuilders']);
  assert.equal(house.progress.deeds.filter(({ deed }) => deed.startsWith('mastery-')).length, 2);
});

test('a trading guild opens a recurring contract without automatically granting research', () => {
  const world = newKingdomWorld();
  const merchant = foundHouse(world, 'merchant', 1, 'Купец');
  const partner = foundHouse(world, 'partner', 2, 'Партнёр');
  merchant.seen[partner.capital] = true;
  world.cities[merchant.capital].buildings.push('market');
  const offer = { action: 'offer-deal', buyer: partner.id, material: 'timber', amount: 10,
    wanted: 'provisions', receiving: 25, recurring: true };
  assert.throws(() => kingdomOrder(world, merchant.id, offer), /караванная гильдия/);
  practise(merchant, 'markets');
  practise(merchant, 'tradeContracts', 2);
  specialize(world, merchant, 'caravanGuild');
  assert.equal(knows(merchant, 'treaties'), false);
  assert.equal(canSignTradeRoutes(merchant), true);
  kingdomOrder(world, merchant.id, offer);
  assert.ok(marketView(world, partner.id).contracts.some(({ recurring }) => recurring));
});

test('land charters and winter stores are reflected in the kingdom forecast', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  world.cities[house.capital].buildings.push('granary');
  const before = resourceForecast(world, house);
  practise(house, 'settlements', 4);
  practise(house, 'farms', 3);
  specialize(world, house, 'localCharters');
  specialize(world, house, 'winterStores');
  const after = resourceForecast(world, house);
  assert.equal(after.admin.capacity, before.admin.capacity + 3);
  assert.equal(after.capacity.provisions, before.capacity.provisions + 100);
});
