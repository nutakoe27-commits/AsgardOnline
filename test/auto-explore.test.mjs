import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { advanceLeague, command, previewMove, snapshotLeague, trainingRealm } from '../public/league-engine.mjs';
import { around, distance, STEP } from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';

function patrol() {
  const w = trainingRealm(0), h = w.houses[0];
  const scout = h.units.map(id => w.units[id]).find(u => u.type === 'Scout');
  command(w, h, { action: 'outfit', name: 'Scout', id: h.home });
  const reserve = w.units[h.expeditionUnit];
  const order = (u, action) => command(w, h, { action, id: u.id });
  return { w, h, scout, reserve, order };
}

test('scouts split a shared frontier, reveal land and keep selecting new goals at normal march speed', () => {
  const { w, h, scout, reserve, order } = patrol();
  const known = h.known;
  for (const u of [scout, reserve]) order(u, 'autoExplore');
  const goals = [scout, reserve].map(u => u.path.at(-1));
  assert.notEqual(...goals);
  const firstStep = Math.min(scout.due, reserve.due);
  const starts = [scout.k, reserve.k];
  advanceLeague(w, firstStep - 1);
  assert.deepEqual([scout.k, reserve.k], starts);
  const reached = [false, false];
  for (let i = 0; i < 20; i++) {
    assert.ok(!scout.path.some(k => reserve.path.includes(k) || k === reserve.k));
    assert.ok(!reserve.path.includes(scout.k));
    advanceLeague(w, Math.min(scout.due, reserve.due));
    for (const [j, u] of [scout, reserve].entries()) {
      assert.equal(u.autoExplore, true);
      assert.ok(u.due > w.now);
      if (u.k === goals[j]) reached[j] = true;
    }
    assert.notEqual(scout.k, reserve.k);
  }
  assert.deepEqual(reached, [true, true]);
  assert.ok(h.known > known);
});

test('a scout waits for the only remaining frontier, then uses it when another scout releases its route', () => {
  const { w, h, scout, reserve, order } = patrol();
  for (const k of around(h.home, 60)) h.seen[k] ??= 1;
  const gap = h.home - 12;
  delete h.seen[gap];
  order(scout, 'autoExplore');
  assert.ok(distance(scout.path.at(-1), gap) <= 3);
  order(reserve, 'autoExplore');
  assert.deepEqual(reserve.path, []);
  assert.ok(reserve.due > w.now);
  order(scout, 'stopExplore');
  const stopped = scout.k;
  advanceLeague(w, reserve.due);
  assert.ok(reserve.path.length && distance(reserve.path.at(-1), gap) <= 3);
  for (let i = 0; i < 30 && reserve.autoExplore; i++) advanceLeague(w, reserve.due);
  assert.ok(h.seen[gap]);
  assert.equal(scout.k, stopped);
  assert.equal(reserve.due, 0);
  assert.match(reserve.orderIssue, /нет безопасного пути/);
  assert.throws(() => order(reserve, 'autoExplore'), /нет безопасного пути/);
});

test('scouting does not track unseen enemies and checks for new danger before each step', () => {
  const { w, h, scout, order } = patrol();
  const untouched = structuredClone(w);
  order(scout, 'autoExplore');
  const goal = scout.path.at(-1), route = [...scout.path];
  const rival = w.houses[1];
  const warrior = w.units[rival.units[0]];
  function reinforce(world, k) {
    const guard = { ...structuredClone(warrior), id: ++world.serial, k };
    world.units[guard.id] = guard;
    world.houses[1].units.push(guard.id);
    (world.stack[k] ??= []).push(guard.id);
    return guard;
  }
  const surveyed = snapshotLeague(w, 'practice', goal, 2).tiles.find(t => t.k === goal);
  assert.ok(!surveyed.v && h.seen[goal]);
  reinforce(untouched, goal);
  command(untouched, untouched.houses[0], { action: 'autoExplore', id: scout.id });
  assert.deepEqual(untouched.units[scout.id].path, route);
  const from = scout.k, next = route[0];
  const threat = reinforce(w, next);
  advanceLeague(w, scout.due);
  assert.equal(scout.k, from);
  assert.ok(scout.autoExplore && scout.path.length);
  assert.ok(!scout.path.includes(next));
  assert.equal(scout.battle, undefined);
  assert.equal(threat.hp, warrior.hp);
});

test('a manual scout has priority in a one-land passage between closed borders', () => {
  const { w, h, scout, reserve, order } = patrol();
  const probe = structuredClone(w);
  command(probe, probe.houses[0], { action: 'autoExplore', id: reserve.id });
  const [gate, exit] = probe.units[reserve.id].path;
  assert.ok(exit !== undefined);
  const rival = w.houses[1];
  for (const k of around(reserve.k)) {
    if (k !== gate && k !== reserve.k) w.land[k] = rival.home;
  }
  // Place the manually controlled scout in the pass before issuing either order.
  w.stack[scout.k] = w.stack[scout.k].filter(id => id !== scout.id);
  scout.k = gate;
  (w.stack[gate] ??= []).push(scout.id);
  command(w, h, { action: 'move', id: scout.id, k: exit });
  order(reserve, 'autoExplore');
  assert.deepEqual(reserve.path, []);
  const start = reserve.k;
  advanceLeague(w, Math.max(scout.due, reserve.due));
  assert.equal(scout.k, exit);
  assert.equal(reserve.k, start);
  assert.equal(reserve.path[0], gate);
  advanceLeague(w, reserve.due);
  assert.equal(reserve.k, gate);
  assert.equal(scout.k, exit);
});

test('manual orders require taking back control, and only the owner can start or stop a free scout', () => {
  const { w, h, scout, order } = patrol();
  assert.throws(() => order(w.units[h.units[0]], 'autoExplore'), /выберите разведчика/);
  const rival = w.houses[1];
  assert.throws(() => command(w, rival, { action: 'autoExplore', id: scout.id }), /свой отряд/);
  h.guard = { unit: scout.id };
  assert.throws(() => order(scout, 'autoExplore'), /освободите/);
  assert.ok(h.guard);
  delete h.guard;
  order(scout, 'autoExplore');
  const next = scout.path[0];
  assert.throws(() => command(w, rival, { action: 'stopExplore', id: scout.id }), /свой отряд/);
  for (const action of ['queueMove', 'queueTask', 'move'])
    assert.throws(() => command(w, h, { action, id: scout.id, k: next }), /остановите авторазведку/);
  assert.throws(() => previewMove(w, 'practice', scout.id, next, 'task'), /остановите авторазведку/);
  order(scout, 'stopExplore');
  command(w, h, { action: 'move', id: scout.id, k: next });
  assert.throws(() => order(scout, 'stopExplore'), /уже остановлена/);
  advanceLeague(w, scout.due + STEP);
  assert.equal(scout.k, next);
  assert.equal(scout.due, 0);
});

test('journal replay, repeated requests and offline catch-up preserve the same coordinated survey', () => {
  const db = new DatabaseSync(':memory:');
  try {
    let time = 0;
    const clock = () => time;
    const { w, scout, reserve, order } = patrol();
    seasonService(db, clock);
    db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
    const service = seasonService(db, clock);
    for (const u of [scout, reserve]) {
      const request = { request: 'scout-order-' + u.id, season: 1, action: 'autoExplore', id: u.id };
      service.order('practice', request);
      service.order('practice', request);
      order(u, 'autoExplore');
    }
    for (let i = 0; i < 36; i++) advanceLeague(w, w.now + STEP);
    time = w.now;
    const resumed = seasonService(db, clock).tick();
    assert.deepEqual(resumed.houses[0].seen, w.houses[0].seen);
    for (const u of [scout, reserve]) {
      const restored = resumed.units[u.id];
      assert.equal(restored.k, u.k);
      assert.equal(restored.due, u.due);
      assert.equal(restored.autoExplore, true);
      assert.deepEqual(restored.path, u.path);
    }
  } finally { db.close(); }
});
