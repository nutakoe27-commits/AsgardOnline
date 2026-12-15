import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLanding, landingTask, landingWorld } from '../public/landing-course.mjs';
import { kingdomOrder, kingdomTick, newKingdomTraining, plotPlans, resourceForecast } from '../public/kingdom-engine.mjs';

function course() {
  const world = landingWorld({});
  const house = world.houses.raven;
  const town = world.cities[house.capital];
  Object.assign(world.landing, { done: [], step: 1 });
  const order = command => kingdomOrder(world, house.id, { city: town.k, ...command });
  const check = () => checkLanding(world, resourceForecast(world, house));
  const next = () => landingTask(world, check(), { forecast: resourceForecast(world, house) });
  return { world, house, town, order, check, next };
}

test('the first landing accepts earlier actions, actual work and a restored checkpoint', () => {
  const { world, house, town, check, order, next } = course();
  const original = newKingdomTraining().houses.raven.stock;
  assert.equal(next().target.locate, true);
  assert.deepEqual(world.landing.done, []);
  order({ action: 'build', kind: 'well' });
  check();
  assert.equal(world.landing.step, 1);
  assert.deepEqual(world.landing.done, [2]);
  checkLanding(world, resourceForecast(world, house), true);
  assert.equal(world.landing.step, 3);
  assert.equal(landingWorld({ world }), world);
  const k = next().target.k;
  assert.ok(plotPlans(world, house, town, k).includes('mine'));
  order({ action: 'develop', kind: 'mine', k });
  check();
  assert.equal(world.landing.step, 3);
  order({ action: 'workers', job: 'mining', count: 0 });
  for (let hour = 0; hour < 8; hour++) kingdomTick(world);
  assert.equal(next().target.tab, 'economy');
  assert.equal(world.landing.step, 3, 'a mine with no worker does not teach production');
  order({ action: 'workers', job: 'mining', count: 1 });
  assert.equal(next().target.object, 'unit');
  assert.equal(world.landing.step, 4);
  order({ action: 'learn', kind: 'smithcraft' });
  check();
  assert.ok(world.landing.done.includes(5));
  world.landing.skipped.push(4);
  check();
  assert.equal(world.landing.step, 6);
  assert.equal(next().target.object, 'unit', 'a unit blocking recruitment can be moved');
  assert.deepEqual(newKingdomTraining().houses.raven.stock, original);
});

test('missing supplies, a missing scout and the end of training all have a way out', () => {
  const { world, house, next } = course();
  world.landing.skipped.push(1,2);
  house.stock.timber = 0;
  assert.equal(next().target.supplies.timber, 100);
  world.landing.skipped.push(3);
  delete world.companies[next().target.id];
  assert.ok(next().target.restart);
  world.result = { end: true };
  assert.ok(next().target.restart);
  world.landing.skipped.push(4,5,6);
  assert.ok(next().target.final);
  assert.equal(world.landing.step, 7);
});
