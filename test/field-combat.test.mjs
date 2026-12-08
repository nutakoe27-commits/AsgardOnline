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
import { STEP, neighbours, ground, campHex } from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';

function formation() {
  const w = trainingRealm(0, 'skirmish');
  const [attacker, defender] = w.houses,
    a = w.units[w.drill.attacker],
    d = w.units[w.drill.defender];
  const captive = w.stack[d.k].map((id) => w.units[id]).find((u) => u.type === 'Settler');
  const worker = defender.units.map((id) => w.units[id]).find((u) => u.type === 'Worker');
  return { w, attacker, defender, a, d, captive, worker };
}
function clash({ w, attacker, a, d }) {
  command(w, attacker, { action: 'move', id: a.id, k: d.k });
  advanceLeague(w, w.now + STEP);
  assert.equal(a.battle.target, d.id);
}

test('escort fights automatically until one dies; melee occupies the hex with the captured settler', () => {
  const f = formation(),
    { w, a, d, captive, attacker, defender } = f;
  assert.equal(previewMove(w, 'practice', a.id, d.k, 'move').battle.defend > 0, true);
  clash(f);
  assert.equal(captive.owner, defender.seat);
  assert.ok(a.hp < 100 && d.hp < 100);
  const firstHp = d.hp,
    next = a.battle.next;
  advanceLeague(w, next - 1);
  assert.equal(d.hp, firstHp);
  advanceLeague(w, next);
  assert.ok(d.hp < firstHp);
  advanceLeague(w, w.now + 10 * STEP);
  assert.equal(w.units[d.id], undefined);
  assert.equal(w.units[a.id], a);
  assert.deepEqual(
    w.stack[captive.k].slice().sort((x, y) => x - y),
    [a.id, captive.id].sort((x, y) => x - y)
  );
  assert.equal(captive.type, 'Settler');
  assert.equal(captive.owner, attacker.seat);
  assert.equal(a.battle, undefined);
  assert.ok(!defender.units.includes(captive.id));
  assert.throws(() => command(w, defender, { action: 'fort', id: captive.id }));
  command(w, attacker, { action: 'fort', id: captive.id });
});

test('stopping and making peace both cancel further rounds', () => {
  const f = formation(),
    { w, attacker, defender, a, d } = f;
  clash(f);
  const hp = d.hp;
  assert.throws(() => command(w, defender, { action: 'stop', id: d.id }));
  assert.throws(() => command(w, defender, { action: 'move', id: d.id, k: neighbours(d.k)[0] }));
  command(w, attacker, { action: 'stop', id: a.id });
  assert.equal(d.pursuers, undefined);
  advanceLeague(w, w.now + 3 * STEP);
  assert.equal(d.hp, hp);
  command(w, attacker, { action: 'move', id: a.id, k: d.k });
  advanceLeague(w, w.now + STEP);
  const second = d.hp;
  assert.ok(second < hp);
  assert.ok(a.battle);
  command(w, attacker, { action: 'peace', seat: defender.seat });
  command(w, defender, { action: 'peace', seat: attacker.seat });
  assert.equal(a.battle, undefined);
  assert.equal(d.pursuers, undefined);
  advanceLeague(w, w.now + 3 * STEP);
  assert.equal(d.hp, second);
});

test('retreat checks ownership, destination and cost; the melee winner takes the exposed civilian', () => {
  const f = formation(),
    { w, attacker, defender, a, d, captive } = f;
  clash(f);
  const origin = d.k,
    hp = d.hp;
  const combat = snapshotLeague(w, 'training-rival').me.units.find((u) => u.id === d.id).combat;
  const k = combat.exits[0];
  assert.equal(combat.retreatLoss, Math.ceil(hp * 0.2));
  assert.throws(() => command(w, attacker, { action: 'retreat', id: d.id, k }));
  assert.throws(() => command(w, defender, { action: 'retreat', id: d.id, k: a.k }));
  assert.equal(d.hp, hp);
  assert.equal(previewMove(w, 'training-rival', d.id, k, 'retreat').orderLabel, 'Отступить');
  command(w, defender, { action: 'retreat', id: d.id, k });
  assert.equal(d.hp, hp - combat.retreatLoss);
  assert.equal(d.k, k);
  assert.equal(a.k, origin);
  assert.equal(captive.owner, attacker.seat);
  assert.equal(d.pursuers, undefined);
  assert.equal(a.battle, undefined);
  assert.throws(() => command(w, defender, { action: 'retreat', id: d.id, k: origin }));
  const after = d.hp;
  advanceLeague(w, w.now + 2 * STEP);
  assert.equal(d.hp, after);
});

test('worker changes sides in place; a prior owner’s pending job cannot finish after capture', () => {
  const { w, a, d, attacker, worker, defender } = formation();
  // Worker starts on neutral land. Both houses know the technology for a road.
  defender.tech.push('The Wheel');
  command(w, defender, { action: 'work', id: worker.id, name: 'Road' });
  const due = worker.due;
  const plan = previewMove(w, 'practice', a.id, worker.k, 'move');
  assert.equal(plan.orderLabel, 'Взять в плен');
  command(w, attacker, { action: 'move', id: a.id, k: worker.k });
  advanceLeague(w, plan.ms);
  assert.equal(worker.owner, attacker.seat);
  assert.equal(worker.type, 'Worker');
  assert.equal(worker.due, 0);
  assert.equal(worker.job, null);
  assert.equal(a.k, worker.k);
  advanceLeague(w, Math.max(due, w.now) + STEP);
  assert.ok(!w.works[worker.k]?.road);
  assert.equal(d.owner, defender.seat);
  assert.throws(() => command(w, defender, { action: 'work', id: worker.id, name: 'Road' }));
  command(w, attacker, { action: 'work', id: worker.id, name: 'Road' });
});

test('ranged unit repeats against the same defender, respecting reload; a retreat ends fire without pursuit', () => {
  const { w, attacker, defender, d, captive } = formation();
  const archer = attacker.units.map((id) => w.units[id]).find((u) => u.type === 'Archer');
  const origin = archer.k;
  command(w, attacker, { action: 'attack', id: archer.id, k: d.k });
  advanceLeague(w, STEP);
  const after = d.hp;
  assert.equal(archer.battle.target, d.id);
  assert.equal(archer.reloadUntil, 2 * STEP);
  advanceLeague(w, 3 * STEP - 1);
  assert.equal(d.hp, after);
  advanceLeague(w, 3 * STEP);
  assert.ok(d.hp < after);
  const k = snapshotLeague(w, 'training-rival').me.units.find((u) => u.id === d.id).combat.exits[0];
  command(w, defender, { action: 'retreat', id: d.id, k });
  advanceLeague(w, 6 * STEP);
  assert.equal(archer.k, origin);
  assert.equal(captive.owner, defender.seat);
  assert.equal(archer.battle, undefined);
});

test('active fight survives checkpoint and journal replay; effects only show where both tiles are visible', () => {
  const f = formation(),
    { w, attacker, defender, a, d } = f;
  enlist(w, 'observer');
  const witness = enlist(w, 'cartographer');
  witness.seen[a.k] = witness.seen[d.k] = 1;
  let now = 0;
  const db = new DatabaseSync(':memory:');
  seasonService(db, () => now);
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  let svc = seasonService(db, () => now);
  const march = { season: 1, request: 'start-combat', action: 'move', id: a.id, k: d.k };
  svc.order('practice', march);
  now = STEP;
  const own = svc.view('practice'),
    remote = svc.view('observer', d.k);
  assert.equal(own.impacts.length, 1);
  assert.deepEqual(remote.impacts, []);
  assert.deepEqual(remote.engagements, []);
  assert.equal(own.engagements.length, 1);
  const report = svc.view('cartographer', d.k);
  assert.deepEqual(report.impacts, own.impacts);
  assert.deepEqual(report.engagements, own.engagements);
  assert.deepEqual(remote.tiles, []);
  svc.checkpoint();
  const exit = svc.view('training-rival').me.units.find((u) => u.id === d.id).combat.exits[0];
  const retreat = { season: 1, request: 'defender-retreat', action: 'retreat', id: d.id, k: exit };
  const hp = svc.order('training-rival', retreat).me.units.find((u) => u.id === d.id).hp;
  svc = seasonService(db, () => now);
  assert.equal(svc.order('training-rival', retreat).me.units.find((u) => u.id === d.id).hp, hp);
  now += STEP;
  assert.equal(svc.view('practice').me.units.find((u) => u.id === a.id).combat, undefined);
  assert.equal(svc.view('training-rival').me.units.find((u) => u.id === d.id).hp, hp);
});

test('loss of the last settler by capture defeats its original house and the captive can found a city', () => {
  const w = league(0),
    h = enlist(w, 'a'),
    r = enlist(w, 'b'),
    a = w.units[h.units[1]],
    guard = w.units[r.units[1]],
    settler = w.units[r.units[0]];
  command(w, h, { action: 'found', id: h.units[0] });
  const point = neighbours(settler.k)[0];
  w.stack[a.k] = w.stack[a.k].filter((id) => id !== a.id);
  a.k = point;
  w.stack[point] = [a.id];
  command(w, r, { action: 'move', id: guard.id, k: neighbours(settler.k).at(-1) });
  advanceLeague(w, STEP);
  command(w, h, { action: 'war', seat: r.seat });
  command(w, h, { action: 'move', id: a.id, k: settler.k });
  advanceLeague(w, 2 * STEP);
  assert.equal(r.defeated, true);
  assert.equal(w.units[settler.id].owner, h.seat);
  assert.equal(w.units[guard.id], undefined);
  command(w, h, { action: 'found', id: settler.id, name: 'Новый город' });
  assert.equal(w.cities[point]?.name, undefined);
  assert.equal(w.cities[settler.k].name, 'Новый город');
  command(w, r, { action: 'reland' });
  assert.equal(snapshotLeague(w, 'b').me.score.total, 0);
});

test('a ranged attack cannot capture an unescorted worker or change targets when a defender retreats', () => {
  const { w, attacker, defender, a, d, captive, worker } = formation();
  const archer = attacker.units.map((id) => w.units[id]).find((u) => u.type === 'Archer');
  command(w, attacker, { action: 'attack', id: archer.id, k: d.k });
  command(w, attacker, { action: 'move', id: a.id, k: d.k });
  advanceLeague(w, STEP);
  const before = snapshotLeague(w, 'training-rival').me.units.find((u) => u.id === d.id);
  assert.equal(d.pursuers.length, 2);
  command(w, defender, { action: 'retreat', id: d.id, k: before.combat.exits[0] });
  assert.equal(archer.battle, undefined);
  assert.equal(a.battle, undefined);
  assert.equal(captive.owner, attacker.seat);
  advanceLeague(w, 2 * STEP);
  command(w, attacker, { action: 'attack', id: archer.id, k: worker.k });
  advanceLeague(w, 3 * STEP);
  assert.equal(worker.owner, defender.seat);
  assert.ok(worker.hp > 0 && worker.hp < 100);
  assert.equal(archer.battle.target, worker.id);
  advanceLeague(w, 6 * STEP);
  assert.equal(w.units[worker.id], undefined);
  assert.ok(!attacker.units.includes(worker.id));
});

test('a reinforcing escort shields a worker between volleys', () => {
  const { w, attacker, defender, d, worker } = formation();
  const archer = attacker.units.map((id) => w.units[id]).find((u) => u.type === 'Archer');
  command(w, attacker, { action: 'attack', id: archer.id, k: worker.k });
  advanceLeague(w, STEP);
  const hp = worker.hp;
  assert.ok(hp < 100);
  command(w, defender, { action: 'move', id: d.id, k: worker.k });
  advanceLeague(w, 3 * STEP);
  assert.equal(d.k, worker.k);
  assert.equal(archer.battle, undefined);
  assert.equal(worker.hp, hp);
  assert.equal(d.hp, 100);
});

test('archers may march to take a lone civilian prisoner; an escort still requires a field attack', () => {
  const { w, attacker, d, worker } = formation();
  const archers = attacker.units.map((id) => w.units[id]).find((u) => u.type === 'Archer');
  assert.throws(() => command(w, attacker, { action: 'move', id: archers.id, k: d.k }));
  const plan = previewMove(w, 'practice', archers.id, worker.k, 'move');
  assert.equal(plan.orderLabel, 'Взять в плен');
  command(w, attacker, { action: 'move', id: archers.id, k: worker.k });
  advanceLeague(w, plan.ms);
  assert.equal(worker.owner, attacker.seat);
  assert.equal(archers.k, worker.k);
  assert.equal(worker.hp, 100);
});

test('migration replays an old capture and a worker order under the original season rules', () => {
  const { w, attacker, defender, a, d, captive } = formation();
  delete w.fieldCombat;
  const dest = captive.k;
  // In the earlier season a settler captured on this hex was replaced by a new Worker.
  const other = neighbours(dest).find((k) => !w.stack[k]?.length);
  w.stack[dest] = [captive.id];
  d.k = other;
  w.stack[other] = [d.id];
  const workerId = w.serial + 1;
  const db = new DatabaseSync(':memory:');
  seasonService(db, () => 0);
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  const insert = db.prepare(
    'INSERT INTO league_orders(season,actor,request,at,payload) VALUES(1,?,?,?,?)'
  );
  insert.run('practice', 'old-march', 0, JSON.stringify({ action: 'move', id: a.id, k: dest }));
  insert.run('practice', 'old-worker', STEP, JSON.stringify({ action: 'fort', id: workerId }));
  const restored = seasonService(db, () => STEP).tick();
  assert.equal(restored.fieldCombat, true);
  assert.equal(restored.units[captive.id], undefined);
  assert.equal(restored.units[workerId].type, 'Worker');
  assert.equal(restored.units[workerId].fort, true);
});

test('a roaming raider engages a defender in rounds and releases it on retreat', () => {
  const w = league(0),
    h = enlist(w, 'me'),
    u = w.units[h.units[1]];
  command(w, h, { action: 'found', id: h.units[0] });
  const k = neighbours(campHex(h.home)).find(n => ground(n, w.seed) === 'Grassland');
  command(w, h, { action: 'move', id: u.id, k });
  advanceLeague(w, 24 * 60 * 60 * 1000);
  const band = Object.values(w.raiders)[0];
  assert.equal(u.k, k);
  assert.ok(h.seen[band.k]);
  advanceLeague(w, w.now + STEP);
  const combat = snapshotLeague(w, 'me').me.units.find((v) => v.id === u.id).combat;
  assert.equal(combat.foe.raider, true);
  assert.equal(combat.attacking, false);
  command(w, h, { action: 'retreat', id: u.id, k: combat.exits[0] });
  assert.equal(u.pursuers, undefined);
  assert.equal(band.battle, undefined);
});

test('one ranged order clears the garrison, then breaches the walls without taking the city', () => {
  const w = trainingRealm(0, 'siege'),
    [attacker, defender] = w.houses;
  const c = w.cities[defender.home],
    guard = w.units[defender.units[0]];
  const catapult = attacker.units.map((id) => w.units[id]).find((u) => u.type === 'Catapult');
  command(w, attacker, { action: 'attack', id: catapult.id, k: c.k });
  advanceLeague(w, STEP);
  assert.ok(guard.hp < 100 && c.hp === 180);
  const second = catapult.battle.next;
  assert.equal(second, 5 * STEP);
  advanceLeague(w, second);
  assert.equal(w.units[guard.id], undefined);
  assert.equal(catapult.due, second + 4 * STEP);
  const firstWallShot = catapult.due;
  advanceLeague(w, firstWallShot - 1);
  assert.equal(c.hp, 180);
  advanceLeague(w, firstWallShot);
  assert.ok(c.hp < 180 && c.hp > 1);
  const due = catapult.due,
    xp = catapult.xp;
  advanceLeague(w, due - 1);
  assert.equal(catapult.xp, xp);
  advanceLeague(w, due + 12 * STEP);
  assert.equal(c.hp, 1);
  assert.equal(c.owner, defender.seat);
  assert.equal(catapult.due, 0);
  assert.equal(catapult.assault, undefined);
  const endXp = catapult.xp;
  advanceLeague(w, w.now + 5 * STEP);
  assert.equal(catapult.xp, endXp);
});

test('stopping an ongoing assault invalidates its timer even when a new one is scheduled', () => {
  const w = trainingRealm(0, 'siege'),
    [h, d] = w.houses,
    c = w.cities[d.home];
  const cat = h.units.map((id) => w.units[id]).find((u) => u.type === 'Catapult');
  command(w, d, {
    action: 'move',
    id: d.units[0],
    k: neighbours(c.k).find((k) => !w.stack[k] && ground(k, w.seed) === 'Grassland')
  });
  advanceLeague(w, STEP);
  command(w, h, { action: 'attack', id: cat.id, k: c.k });
  advanceLeague(w, 2 * STEP);
  const before = c.hp,
    due = cat.due;
  assert.ok(cat.assault);
  command(w, h, { action: 'stop', id: cat.id });
  advanceLeague(w, cat.reloadUntil);
  command(w, h, { action: 'attack', id: cat.id, k: c.k });
  assert.equal(cat.due, due);
  advanceLeague(w, due);
  assert.equal(cat.xp, 8);
  assert.ok(c.hp < before);
  const after = c.hp;
  command(w, h, { action: 'peace', seat: d.seat });
  command(w, d, { action: 'peace', seat: h.seat });
  advanceLeague(w, due + 5 * STEP);
  assert.equal(c.hp, after);
  assert.equal(cat.assault, undefined);
});

test('server restores an ongoing bombardment and a retried order never adds a second volley', () => {
  const w = trainingRealm(0, 'siege'),
    [h, d] = w.houses,
    c = w.cities[d.home];
  const cat = h.units.map((id) => w.units[id]).find((u) => u.type === 'Catapult');
  w.units[d.units[0]].hp = 1;
  let now = 0;
  const db = new DatabaseSync(':memory:');
  seasonService(db, () => now);
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  const service = seasonService(db, () => now);
  const order = { season: 1, request: 'keep-attacking', action: 'attack', id: cat.id, k: c.k };
  service.order('practice', order);
  now = STEP;
  service.checkpoint();
  const restored = seasonService(db, () => now);
  assert.ok(restored.order('practice', order).me.units.find((u) => u.id === cat.id).assault);
  now = 9 * STEP;
  assert.deepEqual(restored.view('practice').me, service.view('practice').me);
  assert.ok(restored.tick().cities[c.k].hp < 180);
  assert.equal(restored.tick().units[cat.id].xp, 12);
  db.close();
});

test('legacy single strikes are replayed before the new standing orders become available', () => {
  const w = trainingRealm(0, 'siege'),
    [h, d] = w.houses,
    c = w.cities[d.home];
  const cat = h.units.map((id) => w.units[id]).find((u) => u.type === 'Catapult');
  delete w.siteCombat;
  command(w, d, {
    action: 'move',
    id: d.units[0],
    k: neighbours(c.k).find((k) => !w.stack[k] && ground(k, w.seed) === 'Grassland')
  });
  advanceLeague(w, STEP);
  const db = new DatabaseSync(':memory:');
  let now = STEP;
  seasonService(db, () => now);
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  const add = db.prepare('INSERT INTO league_orders(season,actor,request,at,payload) VALUES(1,?,?,?,?)');
  for (const [request, at] of [
    ['old-first', STEP],
    ['old-second', 5 * STEP]
  ]) {
    add.run('practice', request, at, JSON.stringify({ action: 'attack', id: cat.id, k: c.k }));
  }
  now = 12 * STEP;
  const svc = seasonService(db, () => now);
  assert.equal(svc.tick().siteCombat, true);
  assert.equal(svc.tick().units[cat.id].xp, 8);
  assert.equal(svc.tick().units[cat.id].assault, undefined);
  db.close();
});

test('upgrading a live season keeps a shot already being aimed at a garrison', () => {
  const w = trainingRealm(0, 'siege'),
    [h, d] = w.houses;
  const cat = h.units.map((id) => w.units[id]).find((u) => u.type === 'Catapult');
  const c = w.cities[d.home];
  delete w.siteCombat;
  command(w, h, { action: 'attack', id: cat.id, k: c.k });
  let now = STEP / 2;
  const db = new DatabaseSync(':memory:');
  seasonService(db, () => now);
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  const service = seasonService(db, () => now);
  assert.equal(service.tick().units[cat.id].aimSite, d.seat);
  now = 10 * STEP;
  assert.ok(service.tick().cities[c.k].hp < 180);
  db.close();
});
