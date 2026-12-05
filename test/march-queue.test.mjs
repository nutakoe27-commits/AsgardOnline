import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import {
  advanceLeague,
  command,
  enlist,
  league,
  previewMove,
  snapshotLeague,
  trainingRealm
} from '../public/league-engine.mjs';
import { MAX_WAYPOINTS, neighbours, STEP } from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';

function landing() {
  const w = league(0),
    h = enlist(w, 'traveller'),
    u = w.units[h.units[1]];
  const [first, second] = neighbours(u.k);
  return { w, h, u, first, second, home: u.k };
}
const viewUnit = (w, id) => snapshotLeague(w, 'traveller').me.units.find((u) => u.id === id);

test('preview and dispatch a route through three stops including a return, with cumulative road ETAs', () => {
  const { w, h, u, first, home } = landing();
  w.works[home] = { road: 'Road' };
  w.works[first] = { road: 'Road' };
  const stops = [first, home, first];
  const preview = previewMove(w, 'traveller', u.id, first, 'move', [first, home]);
  assert.equal(preview.ms, STEP / 2);
  assert.equal(preview.totalMs, 1.5 * STEP);
  assert.equal(u.due, 0);
  assert.throws(() => command(w, h, { action: 'marchRoute', id: u.id, stops: [first, first] }));
  assert.equal(u.due, 0);
  command(w, h, { action: 'marchRoute', id: u.id, stops });
  const times = () => viewUnit(w, u.id).itinerary?.map((leg) => leg.arrival);
  assert.deepEqual(times(), [STEP / 2, STEP, 1.5 * STEP]);
  advanceLeague(w, STEP / 2);
  assert.equal(u.k, first);
  assert.deepEqual(times(), [STEP, 1.5 * STEP]);
  advanceLeague(w, 1.5 * STEP);
  assert.equal(u.k, first);
  assert.equal(times(), undefined);
  assert.equal(u.due, 0);
});

test('append to a legacy active path, remove the tail, and stop before an old event fires', () => {
  const { w, h, u, first, home } = landing();
  command(w, h, { action: 'move', id: u.id, k: first });
  delete u.stepStarted; // A march loaded from the previous version.
  advanceLeague(w, STEP / 3);
  const plan = previewMove(w, 'traveller', u.id, home, 'queueMove');
  assert.equal(plan.from, first);
  assert.equal(plan.arrival, 2 * STEP);
  const append = { action: 'queueMove', id: u.id, k: home, from: first };
  assert.throws(() => command(w, h, { ...append, from: home }));
  const other = enlist(w, 'neighbour');
  assert.throws(() => command(w, other, append));
  command(w, h, append);
  assert.throws(() => command(w, h, { action: 'dropWaypoint', id: u.id, k: first }));
  command(w, h, { action: 'dropWaypoint', id: u.id, k: home });
  assert.equal(u.due, STEP);
  command(w, h, append);
  command(w, h, { action: 'stop', id: u.id });
  advanceLeague(w, 3 * STEP);
  assert.equal(u.k, home);
  assert.equal(viewUnit(w, u.id).itinerary, undefined);
});

test('queue limit applies to the entire route, and a non-march job cannot accept movement orders', () => {
  const { w, h, u, first, home } = landing();
  const stops = Array.from({ length: MAX_WAYPOINTS }, (_, i) => (i % 2 ? home : first));
  assert.throws(() => command(w, h, { action: 'marchRoute', id: u.id, stops: [...stops, first] }));
  command(w, h, { action: 'marchRoute', id: u.id, stops });
  assert.throws(() => command(w, h, { action: 'queueMove', id: u.id, from: home, k: first }));
  assert.equal(viewUnit(w, u.id).itinerary.length, MAX_WAYPOINTS);
  const training = trainingRealm(0, 'skirmish');
  const house = training.houses[0],
    archer = house.units.map((id) => training.units[id]).find((u) => u.type === 'Archer');
  command(training, house, {
    action: 'attack',
    id: archer.id,
    k: training.units[training.drill.defender].k
  });
  assert.throws(() => previewMove(training, 'practice', archer.id, archer.k, 'queueMove'));
});

test('a blocking unit or combat at a waypoint stops all later moves', () => {
  const { w, h, u, first, home } = landing();
  command(w, h, { action: 'marchRoute', id: u.id, stops: [first, home] });
  const blocker = w.units[h.units[0]];
  blocker.type = 'Warrior';
  w.stack[home] = w.stack[home].filter((id) => id !== blocker.id);
  w.stack[first] = [blocker.id];
  blocker.k = first;
  advanceLeague(w, 3 * STEP);
  assert.equal(u.k, home);
  assert.equal(u.due, 0);
  assert.equal(u.marches, undefined);
  const skirmish = trainingRealm(0, 'skirmish'),
    fighter = skirmish.units[skirmish.drill.attacker],
    guard = skirmish.units[skirmish.drill.defender];
  const house = skirmish.houses[0];
  command(skirmish, house, { action: 'move', id: fighter.id, k: guard.k });
  command(skirmish, house, { action: 'queueMove', id: fighter.id, k: fighter.k, from: guard.k });
  advanceLeague(skirmish, STEP);
  assert.ok(fighter.battle);
  assert.equal(fighter.marches, undefined);
  assert.equal(
    snapshotLeague(skirmish, 'practice').me.units.find((u) => u.id === fighter.id).itinerary,
    undefined
  );
});

test('a loaded march accepts queued rebases between friendly airfields', () => {
  const w = trainingRealm(0),
    h = w.houses[0],
    [home, dest] = h.cities;
  const fighter = h.units.map((id) => w.units[id]).find((u) => u.k === home);
  fighter.type = 'Fighter';
  command(w, h, { action: 'move', id: fighter.id, k: dest });
  const plan = previewMove(w, 'practice', fighter.id, home, 'queueMove');
  assert.equal(plan.from, dest);
  assert.equal(plan.arrival, 2 * STEP);
  command(w, h, { action: 'queueMove', id: fighter.id, from: dest, k: home });
  advanceLeague(w, STEP);
  assert.equal(fighter.k, dest);
  advanceLeague(w, 2 * STEP);
  assert.equal(fighter.k, home);
  assert.equal(fighter.job, null);
});

test('another player cannot see a friendly itinerary on a visible tile', () => {
  const w = trainingRealm(0, 'skirmish'),
    h = w.houses[0],
    u = w.units[w.drill.attacker];
  command(w, h, { action: 'move', id: u.id, k: w.units[w.drill.defender].k });
  const tile = snapshotLeague(w, 'training-rival', u.k).tiles.find((t) => t.k === u.k);
  const visible = tile.units.find((v) => v.id === u.id);
  assert.ok(visible);
  assert.ok(!('path' in visible) && !('itinerary' in visible) && !('marches' in visible));
});

test('queue order retries and restart preserve a partially marched route exactly once', () => {
  let now = 0;
  const db = new DatabaseSync(':memory:');
  let svc = seasonService(db, () => now);
  const player = svc.order('t', { season: 1, request: 'join-traveller', action: 'join' }).me;
  const u = player.units[1],
    a = neighbours(u.k)[0],
    home = u.k;
  svc.order('t', {
    season: 1,
    request: 'staged-route',
    action: 'marchRoute',
    id: u.id,
    stops: [a, home]
  });
  now = STEP;
  svc.checkpoint();
  const append = { season: 1, request: 'extend-route', action: 'queueMove', id: u.id, from: home, k: a };
  svc.order('t', append);
  svc = seasonService(db, () => now);
  const route = svc.order('t', append).me.units[1].itinerary;
  assert.deepEqual(
    route.map((leg) => leg.arrival),
    [2 * STEP, 3 * STEP]
  );
  now = 3 * STEP;
  assert.equal(svc.view('t').me.units[1].k, a);
  assert.equal(svc.view('t').me.units[1].itinerary, undefined);
  db.close();
});
