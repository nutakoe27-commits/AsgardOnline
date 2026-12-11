import assert from 'node:assert/strict';
import test from 'node:test';
import { col, row, tile } from '../public/league-map.mjs';
import {
  foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, resourceForecast,
} from '../public/kingdom-engine.mjs';
import { knows, nextTitle } from '../public/kingdom-progress.mjs';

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
