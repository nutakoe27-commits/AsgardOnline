import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLeague,
  command,
  enlist,
  league,
  previewMove,
  score,
  snapshotLeague,
  trainingRealm
} from '../public/league-engine.mjs';
import { STEP } from '../public/league-map.mjs';

function exercise() {
  const w = trainingRealm(0, 'valley');
  const [house, rival] = w.houses;
  const unit = (type) => house.units.map((id) => w.units[id]).find((u) => u.type === type);
  const issue = (action, parts) => command(w, house, { action, ...parts });
  const guard = unit('Warrior');
  const ford = house.home + 4;
  function appoint() {
    issue('governor', { id: house.home, name: 'food' });
    issue('garrison', { id: house.home, unit: guard.id });
  }
  return { w, house, rival, unit, issue, guard, appoint, ford };
}

test('the watch reports a peaceful contact once, escalates on war, and clears on recall', () => {
  const { w, house, rival, unit, issue } = exercise();
  const scout = unit('Scout');
  const reports = () => house.dispatches.filter((e) => e.kind === 'sighting');
  assert.throws(() => issue('observe', { id: rival.units[0], k: scout.k }));
  assert.throws(() => issue('observe', { id: scout.id, k: 0 }));
  issue('observe', { id: scout.id, k: scout.k });
  assert.match(reports()[0].text, /мирного/);
  command(w, rival, { action: 'war', seat: house.seat });
  advanceLeague(w, 4 * STEP);
  assert.equal(reports().length, 2);
  assert.equal(reports()[1].k, w.units[rival.units[0]].k);
  assert.match(reports()[1].text, /противника/);
  issue('endDuty', { id: scout.id });
  assert.equal(w.lookouts, undefined);
  assert.equal(scout.duty, undefined);
});

test('a saved guard order reaches the ford on schedule and preserves control after recall', () => {
  const { w, house, guard, appoint, ford, issue } = exercise();
  assert.throws(() => issue('holdFord', { id: guard.id, k: ford }), /наместнику/);
  appoint();
  const p = previewMove(w, 'practice', guard.id, ford, 'holdFord');
  issue('holdFord', { id: guard.id, k: ford });
  advanceLeague(w, p.arrival - 1);
  assert.notEqual(guard.k, ford);
  const restored = JSON.parse(JSON.stringify(w));
  advanceLeague(restored, p.arrival);
  assert.equal(restored.units[guard.id].k, ford);
  assert.equal(restored.fords[ford], house.seat);
  const visible = snapshotLeague(restored, 'practice', ford).tiles.find((t) => t.k === ford);
  assert.ok(visible.ford && visible.river && visible.owner === house.seat);
  command(restored, restored.houses[0], { action: 'garrison', id: house.home, unit: null });
  assert.equal(restored.units[guard.id].duty, undefined);
  assert.equal(restored.fords[ford], house.seat);
});

test('changing and cancelling a field order invalidates pending steps', () => {
  const { w, guard, appoint, ford, issue, unit } = exercise();
  appoint();
  issue('holdFord', { id: guard.id, k: ford });
  const settler = unit('Settler');
  assert.throws(() => issue('coverSettler', { id: guard.id, k: settler.k, ward: guard.id }), /сменил/);
  issue('coverSettler', { id: guard.id, k: settler.k, ward: settler.id });
  advanceLeague(w, STEP);
  assert.equal(guard.k, settler.k);
  issue('move', { id: settler.id, k: settler.k - 1 });
  advanceLeague(w, settler.due);
  assert.equal(guard.k, settler.k);
  issue('endDuty', { id: guard.id });
  advanceLeague(w, 15 * STEP);
  assert.equal(guard.k, settler.k);
  assert.equal(w.fords?.[ford], undefined);
});

test('a threatened forward guard falls back to its own city offline', () => {
  const { w, house, rival, guard, appoint, ford, issue } = exercise();
  appoint();
  issue('fallBack', { id: guard.id, k: ford });
  advanceLeague(w, 6 * STEP);
  assert.equal(guard.k, ford);
  command(w, rival, { action: 'war', seat: house.seat });
  command(w, rival, { action: 'move', id: rival.units[0], k: house.home + 6 });
  advanceLeague(w, 14 * STEP);
  assert.equal(guard.k, house.home);
  assert.equal(guard.duty.returning, true);
  assert.ok(guard.fort);
});

test('score advice forecasts actual founding, shared rank, and the retained score floor', () => {
  const w = league(0);
  const h = enlist(w, 'practice', 'Первый');
  enlist(w, 'other', 'Второй');
  const view = () => snapshotLeague(w, 'practice').me;
  const before = view();
  assert.equal(before.valley.length, 0);
  assert.equal(before.rankGoal.gap, 1);
  const goal = before.rankGoal.goals.find((g) => g.action === 'settler');
  command(w, h, { action: 'found', id: goal.id });
  assert.equal(score(w, h).total - before.score.total, goal.gain);
  assert.equal(view().rankGoal.rival, undefined);
  h.scoreFloor = { total: 100, breakdown: {} };
  w.revision++;
  assert.equal(view().rankGoal.goals.find((g) => g.action === 'science').gain, 0);
});
