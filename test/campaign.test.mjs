import test from 'node:test';
import assert from 'node:assert/strict';
import { campaign, join, elapse, act, snapshot } from '../campaign.mjs';
import {
  STEP,
  FAST_STEP,
  FREE,
  ITEMS,
  disc,
  idOf,
  biome,
  same,
  neighbours,
  passable,
  siteReason,
  districtBonus,
  districtLimit,
  routeFor
} from '../public/rules.mjs';
import { hexDistance } from '../public/terrain.mjs';

function realm(practice = false) {
  const w = campaign(1000, practice);
  join(w, 'a');
  return { w, c: w.cities[0], u: w.units[0], order: (o) => act(w, 'a', o) };
}
const walkable = (w, p) => passable(biome(p, w.seed));
const tick = (w, n = 1) => elapse(w, w.time + w.step * n);
function project(w, c, type, at) {
  act(w, 'a', { action: 'queue', city: c.id, type, at });
}
function move(w, u, at) {
  act(w, u.owner, { action: 'move', unit: u.id, at });
}
test('one real hex per five minutes, no early motion, private practice runs 60× faster', () => {
  for (const practice of [false, true]) {
    const { w, c, u } = realm(practice);
    assert.equal(w.step, practice ? FAST_STEP : STEP);
    assert(same(u, c));
    const v = w.villages[0];
    move(w, u, v);
    const route = [...u.route];
    assert.equal(route.length, 4);
    const start = w.time;
    elapse(w, start + w.step - 1);
    assert(same(u, c));
    elapse(w, start + w.step);
    assert(same(u, route[0]));
    assert.equal(u.route.length, 3);
    const saved = JSON.parse(JSON.stringify(w));
    elapse(saved, start + w.step * 4);
    tick(w, 3);
    assert.deepEqual(w, saved);
    assert(same(u, v));
    assert.equal(u.due, null);
    assert.equal(snapshot(w, 'a').cities[0].rates.supply, 1);
    assert.equal(v.owner, 'a');
  }
});
test('production waits on a blocked city tile and deploys there as soon as the scout vacates', () => {
  const { w, c, u } = realm();
  project(w, c, 'guard');
  project(w, c, 'settler');
  tick(w, 20);
  assert.equal(c.queue[0].done, ITEMS.guard.cost);
  assert.equal(c.queue[1].done, 0);
  const at = neighbours(c).find((p) => walkable(w, p));
  move(w, u, at);
  tick(w);
  const guard = w.units.find((g) => g.owner === 'a' && g.type === 'guard');
  assert(same(guard, c));
  assert(same(u, at));
  assert.equal(c.queue[0].type, 'settler');
  assert.throws(() => move(w, guard, at));
  act(w, 'a', { action: 'cancel', city: c.id, job: c.queue[0].id });
  assert.equal(c.queue.length, 0);
});
test('district sites, production, housing, population cap and follow-up buildings constrain the city', () => {
  const { w, c, order } = realm();
  const sites = disc(c, 3).filter((p) => !siteReason(c, 'farm', p, w.seed, w.cities, w.villages));
  const site = sites.sort(
    (a, b) => districtBonus('farm', b, w.seed, []) - districtBonus('farm', a, w.seed, [])
  )[0];
  assert.throws(() => project(w, c, 'granary'));
  assert.throws(() => project(w, c, 'farm', c));
  project(w, c, 'farm', site);
  assert.throws(() => project(w, c, 'forge', sites[1]));
  tick(w, 4);
  assert.equal(c.districts[0].type, 'farm');
  assert(same(c.districts[0], site));
  const base = snapshot(w, 'a').cities[0].rates;
  assert.equal(base.housing, 4);
  assert(!base.worked.some((p) => same(p, site)));
  project(w, c, 'granary');
  tick(w, 1000);
  assert.equal(c.districts[0].building, 'granary');
  assert.equal(c.pop, 7);
  assert.equal(districtLimit(c.pop), 3);
  assert.throws(() => project(w, c, 'granary'));
  assert.throws(() => project(w, c, 'forge', site));
  order({ action: 'focus', city: c.id, focus: 'work' });
  const work = snapshot(w, 'a').cities[0].rates;
  order({ action: 'focus', city: c.id, focus: 'food' });
  const food = snapshot(w, 'a').cities[0].rates;
  assert(work.work >= food.work);
  assert(food.food >= work.food);
});
test('a scout reveals a neutral force and a guard can take its city; snapshots hide other houses', () => {
  const { w, c, u } = realm();
  join(w, 'b');
  const fort = w.cities.find((x) => x.owner === FREE);
  let state = snapshot(w, 'a');
  assert(state.cities.find((x) => x.id === fort.id).memory);
  assert(!state.units.some((x) => x.owner === FREE));
  assert(!state.units.some((x) => x.owner === 'b'));
  assert.throws(() => act(w, 'b', { action: 'move', unit: u.id, at: fort }));
  assert.throws(() => move(w, u, fort));
  move(w, u, { x: -2, y: 0 });
  project(w, c, 'guard');
  tick(w, 15);
  state = snapshot(w, 'a');
  const defender = state.units.find((x) => same(x, fort));
  assert.equal(defender.hp, 4);
  assert.equal(defender.route, undefined);
  const guard = w.units.find((g) => g.type === 'guard' && g.owner === 'a');
  move(w, guard, fort);
  tick(w, guard.route.length);
  assert.equal(fort.owner, 'a');
  assert(same(guard, fort));
  assert(guard.hp > 0 && guard.hp < 10);
  act(w, 'a', { action: 'rest', unit: guard.id });
  const before = guard.hp;
  tick(w);
  assert.equal(guard.hp, Math.min(10, before + 3));
  assert(snapshot(w, 'a').log.some((e) => e.text.includes('теперь принадлежит')));
});
test('settlers establish a second producing city and cannot found beside the first', () => {
  const { w, c, u } = realm();
  move(w, u, w.villages[0]);
  project(w, c, 'settler');
  tick(w, 8);
  const settler = w.units.find((x) => x.type === 'settler');
  assert(same(settler, c));
  assert.throws(() => act(w, 'a', { action: 'found', unit: settler.id }));
  const known = new Set(disc(c, 12).map(idOf));
  const at = disc(c, 10).find(
    (p) =>
      w.cities.every((v) => hexDistance(v, p) >= 7) &&
      walkable(w, p) &&
      routeFor(settler, p, w, known, known)?.length &&
      routeFor(settler, p, w, new Set(Object.keys(w.players.a.seen)), known)?.every((t) =>
        walkable(w, t)
      )
  );
  assert(at);
  move(w, settler, at);
  tick(w, settler.route.length);
  act(w, 'a', { action: 'found', unit: settler.id });
  assert(!w.units.includes(settler));
  const newCity = w.cities.find((t) => same(t, at));
  project(w, newCity, 'scout');
  tick(w, 4);
  assert(w.units.some((t) => same(t, newCity) && t.type === 'scout'));
});
test('simultaneous arrivals never stack; changing an order during rest starts a full travel interval', () => {
  const { w, c, u } = realm();
  const dest = neighbours(c).find((p) => walkable(w, p));
  move(w, u, dest);
  const free = neighbours(dest).find((p) => !same(c, p) && walkable(w, p));
  const second = { ...u, id: 'test', ...free, route: [], due: null };
  w.units.push(second);
  move(w, second, dest);
  tick(w);
  assert.equal(w.units.filter((t) => same(t, dest)).length, 1);
  assert(same(u, dest));
  assert(same(second, free));
  assert.equal(second.due, null);
  u.hp = 2;
  act(w, 'a', { action: 'rest', unit: u.id });
  elapse(w, w.time + w.step - 1);
  move(w, u, c);
  elapse(w, w.time + 1);
  assert(same(u, dest));
  assert.equal(u.hp, 2);
});
test('citizens stay on manually chosen tiles across focus changes and leave an urbanized tile', () => {
  const { w, c, order } = realm();
  const p = disc(c, 2).find(
    (t) =>
      !same(c, t) && walkable(w, t) && !snapshot(w, 'a').cities[0].rates.worked.some((k) => same(k, t))
  );
  assert(p);
  const assign = () => order({ action: 'assign', city: c.id, at: p });
  assign();
  for (const focus of ['work', 'food']) {
    order({ action: 'focus', city: c.id, focus });
    assert(snapshot(w, 'a').cities[0].rates.worked.some((k) => same(k, p)));
  }
  assign();
  assert.equal(c.pins.length, 0);
  assign();
  project(w, c, 'forge', p);
  tick(w, 5);
  assert.equal(c.pins.length, 0);
  assert.throws(assign);
  assert(!snapshot(w, 'a').cities[0].rates.worked.some((k) => same(k, p)));
});
test('one player can capture a rival city, preserve its district and interrupt its production', () => {
  const { w, c } = realm();
  join(w, 'b');
  const rival = w.cities.find((t) => t.owner === 'b');
  const adj = neighbours(rival).find((t) => walkable(w, t));
  const guard = {
    id: 'veteran',
    owner: 'a',
    ...adj,
    type: 'guard',
    hp: 10,
    route: [],
    due: null,
    rest: false
  };
  w.units.push(guard);
  w.units.find((t) => same(t, rival)).hp = 2;
  const plot = neighbours(rival).find(
    (t) => !siteReason(rival, 'forge', t, w.seed, w.cities, w.villages)
  );
  project(w, c, 'guard');
  act(w, 'b', { action: 'queue', city: rival.id, type: 'forge', at: plot });
  tick(w, 5);
  act(w, 'b', { action: 'queue', city: rival.id, type: 'settler' });
  move(w, guard, rival);
  tick(w);
  assert.equal(rival.owner, 'a');
  assert.equal(rival.queue.length, 0);
  assert.equal(rival.districts[0].type, 'forge');
  assert(snapshot(w, 'b').log.some((e) => e.text.includes('захвачен соперником')));
});
test('a trading district unlocks housing and adjacency benefits both neighbouring districts', () => {
  const { w, c } = realm();
  const market = neighbours(c).find((p) => !siteReason(c, 'market', p, w.seed, w.cities, w.villages));
  project(w, c, 'market', market);
  tick(w, 20);
  const base = snapshot(w, 'a').cities[0].rates;
  assert.equal(base.housing, 6);
  project(w, c, 'inn');
  tick(w, 15);
  assert.equal(c.pop, 7);
  assert.equal(snapshot(w, 'a').cities[0].rates.housing, 7);
  const forge = neighbours(market).find((p) => !siteReason(c, 'forge', p, w.seed, w.cities, w.villages));
  const before = districtBonus('market', market, w.seed, c.districts);
  project(w, c, 'forge', forge);
  tick(w, 10);
  assert.equal(districtBonus('market', market, w.seed, c.districts), before + 1);
});
