import assert from 'node:assert/strict';
import test from 'node:test';
import { foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, resourceForecast } from '../public/kingdom-engine.mjs';
import { blessing, ritualStatus } from '../public/kingdom-season.mjs';

test('rituals spend real resources, respect the three-slot limit and expire within a season', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  world.cities[house.capital].buildings.push('shrine');
  for (let i = 0; i < 10; i++) kingdomTick(world);
  const normal = resourceForecast(world, house).production.provisions;
  const before = house.stock.silver;
  kingdomOrder(world, house.id, { action: 'ritual', kind: 'freyr' });
  assert.equal(house.stock.silver, before - 25);
  assert.ok(resourceForecast(world, house).production.provisions > normal);
  kingdomOrder(world, house.id, { action: 'ritual', kind: 'odin', k: house.capital });
  kingdomOrder(world, house.id, { action: 'ritual', kind: 'freyja' });
  assert.match(ritualStatus(world, house, 'njord'), /три благословения/);
  assert.throws(() => kingdomOrder(world, house.id, { action: 'ritual', kind: 'freyr' }), /Восстановление/);
  for (let i = 0; i < 4; i++) kingdomTick(world);
  assert.equal(blessing(world, house, 'freyr'), null);
});

test('the 30-day calendar analogue resolves once, freezes rankings and prevents further orders', () => {
  const world = newKingdomWorld();
  const a = foundHouse(world, 'raven', 1, 'Храфнхейм');
  const b = foundHouse(world, 'bear', 2, 'Медвежий берег');
  a.accounts.glory = 30;
  b.accounts.glory = 13;
  for (let i = 0; i < 41; i++) kingdomTick(world);
  assert.equal(world.tick, 32);
  assert.equal(world.result.tick, 32);
  assert.equal(world.result.ranking[0].name, 'Храфнхейм');
  assert.ok(a.events.some((event) => event.text.includes('Рагнарёк')));
  assert.equal(a.events.filter((event) => event.text.startsWith('Сезон завершён')).length, 1);
  assert.throws(() => kingdomOrder(world, a.id, { action: 'learn', kind: 'logistics' }), /Сезон завершён/);
});
