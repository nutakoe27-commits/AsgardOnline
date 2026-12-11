import assert from 'node:assert/strict';
import test from 'node:test';
import { foundHouse, kingdomMarch, kingdomOrder, kingdomTick, newKingdomWorld, resourceForecast } from '../public/kingdom-engine.mjs';
import { blessing, pantheonOf, questStatus, ritualStatus, sacredPlace } from '../public/kingdom-season.mjs';
import { around, neighbours } from '../public/league-map.mjs';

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

test('mythical places require different expeditions and the barrow yields its relic after a battle', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const company = Object.values(world.companies)[0];
  const visit = (name) => {
    const plot = around(house.capital, 30).find((k) => sacredPlace(world, k) === name);
    assert.ok(plot);
    company.k = plot;
    house.seen[plot] = true;
    return { action: 'sacred-quest', k: plot };
  };
  const well = visit('Источник Мимира');
  assert.throws(() => kingdomOrder(world, house.id, well), /пятью очками знаний/);
  house.accounts.knowledge = 5;
  kingdomOrder(world, house.id, well);
  assert.equal(house.accounts.knowledge, 13);
  assert.equal(house.relics.odin.name, 'Руна Мимира');
  assert.throws(() => kingdomOrder(world, house.id, well), /уже пройдено/);

  const barrow = visit('Древний курган');
  kingdomOrder(world, house.id, barrow);
  const guardian = world.companies[world.barrows[barrow.k]];
  assert.equal(guardian.kind, 'draugr');
  assert.match(questStatus(world, house, barrow.k), /победите защитника/);
  company.people = 12;
  company.kind = 'archers';
  kingdomOrder(world, house.id, { action: 'attack', unit: company.id, target: guardian.id });
  kingdomMarch(world);
  assert.equal(world.companies[guardian.id], undefined);
  company.k = barrow.k;
  kingdomOrder(world, house.id, barrow);
  assert.equal(house.relics.freyja.name, 'Брошь древнего ярла');

  const gate = visit('Врата Биврёста');
  assert.throws(() => kingdomOrder(world, house.id, gate), /во время Рагнарёка/);
  world.tick = 30;
  const seen = Object.keys(house.seen).length;
  kingdomOrder(world, house.id, gate);
  assert.ok(Object.keys(house.seen).length > seen);
});

test('a supplied sanctuary dedicated to one god deepens that relationship and extends the ritual', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const k = neighbours(house.capital)[0];
  world.outposts[k] = { k, city: house.capital, kind: 'shrine', house: house.id, supply: 100 };
  house.progress.learned.push('assembly');
  kingdomOrder(world, house.id, { action: 'specialize-outpost', k, kind: 'freyr' });
  pantheonOf(house).regard.freyr = 24;
  for (let i = 0; i < 3; i++) kingdomTick(world);
  assert.ok(pantheonOf(house).regard.freyr >= 25);
  assert.equal(pantheonOf(house).regard.odin, undefined);
  kingdomOrder(world, house.id, { action: 'ritual', kind: 'freyr' });
  assert.equal(blessing(world, house, 'freyr').until - world.tick, 6);
});
