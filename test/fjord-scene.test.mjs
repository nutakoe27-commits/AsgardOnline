import assert from 'node:assert/strict';
import test from 'node:test';
import { fjordCell, newFjordScene } from '../public/fjord-scene.mjs';
import { freeWorkers } from '../public/kingdom-economy.mjs';
import {
  kingdomMarch, kingdomOrder, kingdomTick, navigable, newKingdomTraining, plotPlans, visibilityOf,
} from '../public/kingdom-engine.mjs';
import { ground, resource, river } from '../public/kingdom-map.mjs';
import { around, tile, water } from '../public/league-map.mjs';

test('the 10 × 10 terrain fixture is local to the pilot and survives a save round-trip', () => {
  const training = newKingdomTraining();
  const world = JSON.parse(JSON.stringify(newFjordScene()));
  const cells = world.rules.trainingTiles;
  assert.equal(Object.keys(cells).length, 100);
  assert.equal(world.houses.raven.capital, fjordCell(4, 4));
  for (let x = 0; x < 10; x++) for (let y = 0; y < 10; y++) {
    const k = tile(492 + x, 492 + y);
    assert.equal(fjordCell(x, y), k);
    assert.equal(ground(k, world.seed, world.rules), cells[k].ground);
    assert.equal(resource(k, world.seed, world.rules), cells[k].resource);
    assert.equal(river(k, world.seed, world.rules), cells[k].river);
  }
  for (const k of around(world.houses.raven.capital, 16)) {
    if (Object.hasOwn(cells, k)) continue;
    for (const lookup of [ground, resource, river])
      assert.equal(lookup(k, world.seed, world.rules), lookup(k, training.seed, training.rules));
  }
  assert.equal(world.roads[fjordCell(3, 4)].bridge, true);
  assert.equal(river(fjordCell(3, 4), world.seed, world.rules), true);
  assert.deepEqual(newKingdomTraining(), training);
});

for (const dense of [false, true]) {
  const label = dense ? 'dense' : 'normal';
  test(label + ' scene has legal sites, troops, worker allocations and visibility', () => {
    const world = newFjordScene(dense);
    const house = world.houses.raven;
    const visible = visibilityOf(world, house);
    const units = Object.values(world.companies);
    for (const k of visible) assert.ok(house.seen[k]);
    assert.ok(Object.keys(house.seen).length > visible.size);
    assert.ok(Object.keys(world.rules.trainingTiles).some((k) => !house.seen[k]));
    assert.equal(units.some((u) => u.house === 'raiders' && visible.has(u.k)), dense);
    assert.equal(units.filter((u) => u.k === house.capital).length, dense ? 2 : 0);
    for (const city of Object.values(world.cities)) {
      assert.ok(freeWorkers(city) >= 0);
      assert.equal(city.recruited, units.filter((u) => u.origin === city.k).reduce((n, u) => n + u.people, 0));
    }
    for (const post of Object.values(world.outposts)) {
      delete world.outposts[post.k];
      assert.ok(plotPlans(world, house, world.cities[post.city], post.k).includes(post.kind));
      world.outposts[post.k] = post;
    }
    for (const unit of units) {
      assert.ok(navigable(world, unit, unit.k));
      for (const order of unit.orders) {
        assert.ok(house.seen[order.k]);
        assert.ok(navigable(world, unit, order.k));
      }
    }
    const ship = units.find((u) => u.kind === 'drakkar');
    assert.ok(water(ground(ship.k, world.seed, world.rules)));
    if (dense) {
      const marching = units.find((u) => u.kind === 'spears');
      assert.equal(marching.orders.length, 7);
      for (let step = 0; step < 7; step++) kingdomMarch(world);
      assert.equal(marching.k, fjordCell(8, 6));
    }
  });

  test(label + ' scene supports mining, building a granary and automated exploration', () => {
    const world = JSON.parse(JSON.stringify(newFjordScene(dense)));
    const house = world.houses.raven;
    const city = world.cities[house.capital];
    const scout = Object.values(world.companies).find((u) => u.house === house.id && u.kind === 'scout');
    const k = fjordCell(5, 4);
    assert.equal(resource(k, world.seed, world.rules), 'Iron');
    assert.equal(world.outposts[fjordCell(3, 2)].kind, 'mine');
    kingdomOrder(world, house.id, { action: 'develop', city: city.k, k, kind: 'mine' });
    kingdomOrder(world, house.id, { action: 'build', city: city.k, kind: 'granary' });
    assert.equal(city.queue[0].plot, k);
    const before = house.surveyed;
    kingdomOrder(world, house.id, { action: 'auto-scout', unit: scout.id, enabled: true });
    for (let step = 0; step < 7; step++) kingdomMarch(world);
    assert.ok(house.surveyed > before);
    for (let tick = 0; tick < 8; tick++) kingdomTick(world);
    assert.equal(world.outposts[k].kind, 'mine');
    assert.ok(city.buildings.includes('granary'));
  });
}
