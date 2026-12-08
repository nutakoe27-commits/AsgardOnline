import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { advanceLeague, command, previewMove, snapshotLeague, trainingRealm } from '../public/league-engine.mjs';
import { around, col, distance, row, tile, STEP } from '../public/league-map.mjs';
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
  const firstLegDeadline = (Math.max(scout.path.length, reserve.path.length) + 2) * STEP;
  const starts = [scout.k, reserve.k];
  advanceLeague(w, firstStep - 1);
  assert.deepEqual([scout.k, reserve.k], starts);
  const reached = [false, false];
  while (w.now < firstLegDeadline) {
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

test('one scout surveys the last nearby frontier while another patrols on a separate route', () => {
  const { w, h, scout, reserve, order } = patrol();
  for (const k of around(h.home, 60)) h.seen[k] ??= 1;
  const gap = h.home - 12;
  delete h.seen[gap];
  order(scout, 'autoExplore');
  assert.ok(distance(scout.path.at(-1), gap) <= 3);
  order(reserve, 'autoExplore');
  assert.ok(reserve.surveyPatrol && reserve.path.length);
  assert.ok(!scout.path.some(k => reserve.path.includes(k)));
  const first = reserve.k;
  for (let i = 0; i < 30 && !h.seen[gap]; i++) advanceLeague(w, Math.min(reserve.due, scout.due));
  assert.ok(h.seen[gap]);
  assert.notEqual(reserve.k, first);
  assert.ok(reserve.autoExplore && scout.autoExplore);
});

test('a single order crosses a fully surveyed region and returns to opening distant fog after a save', () => {
  let { w, h, scout, order } = patrol();
  for (const k of around(h.home, 60)) h.seen[k] ??= 1;
  const known = h.known = Object.keys(h.seen).length, start = scout.k;
  order(scout, 'autoExplore');
  assert.equal(scout.surveyPatrol, true);
  w = JSON.parse(JSON.stringify(w));
  h = w.houses[0];
  scout = w.units[scout.id];
  for (let i = 0; i < 100 && h.known === known; i++) advanceLeague(w, scout.due);
  assert.ok(distance(start, scout.k) > 32);
  assert.ok(h.known > known);
  assert.equal(scout.autoExplore, true);
  assert.ok(scout.due > w.now && !scout.surveyPatrol);
});

test('even a surrounded scout accepts the order and resumes when the borders reopen', () => {
  const { w, h, scout, order } = patrol();
  const original = Object.assign({}, w.land), start = scout.k;
  for (const k of around(start)) if (k !== start) w.land[k] = w.houses[1].home;
  order(scout, 'autoExplore');
  advanceLeague(w, w.now + STEP * 4);
  assert.equal(scout.k, start);
  assert.deepEqual(scout.path, []);
  assert.equal(scout.autoExplore, true);
  assert.equal(scout.orderIssue, undefined);
  w.land = original;
  advanceLeague(w, scout.due);
  assert.ok(scout.path.length);
  advanceLeague(w, scout.due);
  assert.notEqual(scout.k, start);
});

function ambush() {
  const w = trainingRealm(0, 'skirmish'), [enemy, house] = w.houses;
  const attacker = w.units[w.drill.attacker], scout = w.units[w.drill.defender];
  scout.type = 'Scout';
  command(w, enemy, { action: 'move', id: attacker.id, k: scout.k });
  command(w, house, { action: 'autoExplore', id: scout.id });
  advanceLeague(w, attacker.due);
  assert.equal(attacker.battle.target, scout.id);
  assert.equal(scout.autoExplore, true);
  assert.deepEqual(scout.path, []);
  return { w, enemy, house, attacker, scout };
}

test('surviving a fight or retreat resumes the same order, but death or manual cancellation ends it', () => {
  for (const outcome of ['survive', 'retreat', 'fall', 'cancel']) {
    const { w, enemy, house, attacker, scout } = ambush();
    if (outcome === 'cancel') command(w, house, { action: 'stopExplore', id: scout.id });
    if (outcome === 'survive' || outcome === 'cancel') command(w, enemy, { action: 'stop', id: attacker.id });
    if (outcome === 'retreat') {
      const { combat } = snapshotLeague(w, 'training-rival').me.units.find(u => u.id === scout.id);
      command(w, house, { action: 'retreat', id: scout.id, k: combat.exits[0] });
    }
    const k = scout.k;
    advanceLeague(w, w.now + 8 * STEP);
    if (outcome === 'fall') assert.equal(w.units[scout.id], undefined);
    else if (outcome === 'cancel') {
      assert.equal(scout.k, k);
      assert.ok(!scout.due && !scout.autoExplore);
    } else {
      assert.notEqual(scout.k, k);
      assert.ok(scout.autoExplore && scout.due > w.now);
    }
  }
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
  assert.ok(surveyed.v && h.seen[goal]);
  assert.ok(!h.seen[scout.surveyGap]);
  reinforce(untouched, scout.surveyGap);
  command(untouched, untouched.houses[0], { action: 'autoExplore', id: scout.id });
  assert.deepEqual(untouched.units[scout.id].path, route);
  // Test rerouting where the scout has a second exit, past the narrow starting coast.
  for (let i = 0; i < 3; i++) advanceLeague(w, scout.due);
  const from = scout.k, next = scout.path[0];
  const threat = reinforce(w, next);
  advanceLeague(w, scout.due);
  assert.equal(scout.k, from);
  assert.ok(scout.autoExplore && scout.path.length);
  assert.ok(!scout.path.includes(next));
  assert.equal(scout.battle, undefined);
  assert.equal(threat.hp, warrior.hp);
});

test('one scout fills reachable gaps on all six flanks around the house', () => {
  const { w, h, scout, order } = patrol();
  order(scout, 'autoExplore');
  advanceLeague(w, 130 * STEP);
  const sectors = Array.from({ length: 6 }, () => ({ mapped: 0, total: 0 }));
  const area = around(h.home, 12);
  for (const k of area) {
    if (distance(h.home, k) <= 10) continue; // Already known in this scenario.
    const angle = Math.atan2(row(k) - row(h.home), col(k) - col(h.home));
    const sector = sectors[(Math.round(angle * 3 / Math.PI) + 6) % 6];
    sector.total++;
    if (h.seen[k]) sector.mapped++;
  }
  for (const { mapped, total } of sectors) assert.ok(mapped >= total * 0.6);
  assert.ok(area.filter(k => h.seen[k]).length >= area.length * 0.95);
});

test('gaining and losing a village changes which gaps are closest to the territory', () => {
  const { w, h, scout, order } = patrol();
  for (const k of around(h.home, 60)) h.seen[k] ??= 1;
  const westernGap = h.home - 13;
  const village = tile(col(h.home) + 37, row(h.home) + 1);
  const easternGap = tile(col(village), row(village) + 3);
  delete h.seen[westernGap];
  delete h.seen[easternGap];
  order(scout, 'autoExplore');
  assert.equal(scout.surveyGap, westernGap);
  order(scout, 'stopExplore');
  (w.villages ??= {})[village] = { owner: h.seat };
  (h.villages ??= []).push(village);
  order(scout, 'autoExplore');
  assert.equal(scout.surveyGap, easternGap);
  order(scout, 'stopExplore');
  delete w.villages[village];
  h.villages.pop();
  order(scout, 'autoExplore');
  assert.equal(scout.surveyGap, westernGap);
});

test('a disconnected outpost with closer fog does not prevent scouting the accessible border', () => {
  const { w, h, scout, order } = patrol();
  const village = tile(col(h.home) + 261, row(h.home) + 1);
  (w.villages ??= {})[village] = { owner: h.seat };
  (h.villages ??= []).push(village);
  for (const k of around(village)) h.seen[k] = 1;
  order(scout, 'autoExplore');
  assert.ok(distance(h.home, scout.surveyGap) < 20);
  const known = h.known;
  advanceLeague(w, 25 * STEP);
  assert.ok(scout.autoExplore && h.known > known);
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

test('upgrading an old league restores an exhausted scout and honours a later manual order in its journal', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const { w, h, scout, reserve, order } = patrol();
    delete w.persistentScouting;
    order(scout, 'autoExplore');
    order(reserve, 'autoExplore');
    for (const k of around(h.home, 60)) h.seen[k] ??= 1;
    seasonService(db, () => 0);
    db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
    const time = Math.max(scout.due, reserve.due);
    db.prepare('INSERT INTO league_orders(season,actor,request,at,payload) VALUES(1,?,?,?,?)')
      .run('practice', 'old-fort-order', time, JSON.stringify({ action: 'fort', id: scout.id }));
    for (let reload = 0; reload < 2; reload++) {
      const restored = seasonService(db, () => time).tick();
      const free = restored.units[scout.id], resumed = restored.units[reserve.id];
      assert.ok(free.fort && !free.autoExplore);
      assert.ok(resumed.autoExplore && resumed.due > time && !resumed.orderIssue);
      assert.equal(restored.events.filter(e => e.id === resumed.id && e.at === resumed.due && e.type === 'unit').length, 1);
    }
  } finally { db.close(); }
});

test('active patrols from the previous release switch to the territorial frontier at their next tick', () => {
  const db = new DatabaseSync(':memory:');
  try {
    let time = 0;
    const { w, scout, reserve, order } = patrol();
    w.persistentScouting = true;
    order(scout, 'autoExplore');
    order(reserve, 'fort');
    const k = scout.k, due = scout.due;
    seasonService(db, () => time);
    db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
    const service = seasonService(db, () => time);
    const restored = service.tick().units[scout.id];
    assert.ok(restored.autoExplore && restored.k === k && restored.due === due);
    time = due;
    const updated = service.tick();
    assert.ok(updated.units[scout.id].path.length);
    assert.ok(Number.isInteger(updated.units[scout.id].surveyGap));
    assert.ok(updated.units[reserve.id].fort && !updated.units[reserve.id].autoExplore);
  } finally { db.close(); }
});
