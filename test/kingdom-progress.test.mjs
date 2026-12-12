import assert from 'node:assert/strict';
import test from 'node:test';
import { col, row, tile } from '../public/league-map.mjs';
import {
  foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, resourceForecast,
} from '../public/kingdom-engine.mjs';
import { knowledgePlan, knows, nextTitle } from '../public/kingdom-progress.mjs';

test('knowledge and traditions unlock distinct choices through practice and alter the economy', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const at = house.capital;
  const order = (command) => kingdomOrder(world, house.id, command);
  assert.throws(() => order({ action: 'learn', kind: 'smithcraft' }), /Шахты/);
  assert.throws(() => order({ action: 'build', city: at, kind: 'smithy' }), /Нужно знание «Кузнечное дело»/);
  order({ action: 'develop', city: at, k: tile(col(at) + 1, row(at)), kind: 'mine' });
  for (let i = 0; i < 10; i++) kingdomTick(world);
  order({ action: 'learn', kind: 'smithcraft' });
  order({ action: 'learn', kind: 'logistics' });
  assert.equal(house.accounts.knowledge, 0);
  assert.ok(knows(house, 'smithcraft'));
  const before = resourceForecast(world, house).production.silver;
  order({ action: 'tradition', kind: 'merchants' });
  assert.equal(resourceForecast(world, house).production.silver, before + 1);
  assert.equal(house.accounts.influence, 0);
  assert.throws(() => order({ action: 'tradition', kind: 'merchants' }), /уже выбрана/);
  assert.equal(house.progress.deeds.filter((item) => item.deed === 'first-mine').length, 1);
  assert.equal(nextTitle(house).available, false);
});

test('a planned knowledge path adds prerequisites in order without dropping other orders or bypassing practice', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const order = (action, kind) => kingdomOrder(world, house.id, { action, kind });
  house.accounts.knowledge = 5;
  order('queue-study', 'logistics');
  order('queue-study', 'fortification');
  order('queue-study', 'smithcraft');
  const plan = knowledgePlan(house, 'fortification');
  assert.deepEqual(plan.path, ['shieldWall', 'fortification']);
  assert.equal(plan.total, 15);
  assert.equal(plan.shortfall, 10);
  assert.equal(plan.before, 1);
  assert.deepEqual(plan.steps[0].practice, { kind: 'companies', required: 1, count: 0 });
  order('queue-study-path', 'fortification');
  assert.deepEqual(house.progress.studies, ['logistics', 'shieldWall', 'fortification', 'smithcraft']);
  assert.throws(() => order('queue-study-path', 'fortification'), /уже в очереди/);
  assert.throws(() => order('queue-study-path', 'voyages'), /мало свободных мест/);
  assert.throws(() => order('queue-study-path', '__proto__'), /Неизвестное знание/);
  assert.deepEqual(house.progress.studies, ['logistics', 'shieldWall', 'fortification', 'smithcraft']);
  kingdomTick(world);
  assert.ok(knows(house, 'logistics'));
  assert.equal(house.progress.studies[0], 'shieldWall');
  house.accounts.knowledge = 20;
  kingdomTick(world);
  assert.equal(knows(house, 'shieldWall'), false);
});

test('a planned study displays and consumes targeted arrival credit only for that knowledge', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  house.accounts.knowledge = 3;
  house.arrival = { study: { kind: 'logistics', credit: 2.8 } };
  assert.equal(knowledgePlan(house, 'treaties').total, 11);
  assert.equal(knowledgePlan(house, 'assembly').total, 5);
  kingdomOrder(world, house.id, { action: 'learn', kind: 'logistics' });
  assert.ok(knows(house, 'logistics'));
  assert.equal(house.accounts.knowledge, 0);
  assert.equal(house.arrival.study, undefined);
});
