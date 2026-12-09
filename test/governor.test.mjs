import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { seasonService } from '../league-store.mjs';
import {
  league,
  enlist,
  command,
  advanceLeague,
  snapshotLeague,
  trainingRealm
} from '../public/league-engine.mjs';
import { HOUR, STEP, neighbours } from '../public/league-map.mjs';

function landing() {
  const w = league(0),
    h = enlist(w, 'me');
  command(w, h, { action: 'found', id: h.units[0] });
  return { w, h, c: w.cities[h.home], warrior: w.units[h.units[0]] };
}

test('expedition opens upon founding, searches owned slots and credits precisely one choice', () => {
  for (const name of ['Worker', 'Scout']) {
    const { w, h, c, warrior } = landing();
    const before = h.gold;
    assert.deepEqual(snapshotLeague(w, 'me').me.cities[0].outfits, ['Worker', 'Scout']);
    command(w, h, { action: 'outfit', name, id: c.k });
    const recruit = w.units[h.units.at(-1)];
    assert.equal(recruit.type, name);
    assert.equal(recruit.k === warrior.k, name === 'Worker');
    assert.equal(w.land[recruit.k], c.k);
    assert.equal(h.gold, before + (name === 'Scout' ? 15 : 0));
    assert.throws(() => command(w, h, { action: 'outfit', name, id: c.k }), /один раз/);
    assert.equal(snapshotLeague(w, 'me').me.cities[0].outfits, undefined);
  }
  const { w, h, c } = landing();
  const order = () => command(w, h, { action: 'outfit', name: 'Scout', id: c.k });
  for (const k of neighbours(c.k)) delete w.land[k];
  assert.throws(order, /Освободите/);
  assert.equal(h.outfit, undefined);
  c.siege = {};
  assert.throws(order, /осады/);
  delete c.siege;
  h.relanded = true;
  assert.throws(order, /один раз/);
  delete h.relanded;
  advanceLeague(w, 48 * HOUR);
  assert.throws(order, /двое/);
});

test('a latecomer can equip immediately and bring the new economy online after server restart', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let now = 12 * 24 * HOUR;
  const open = () => seasonService(db, () => now, new Date(0).toISOString());
  const game = open();
  const order = (actor, body, request) => game.order(actor, { ...body, request, season: 1 });
  const first = order('a', { action: 'join' }, 'join-first');
  const id = order('a', { action: 'found', id: first.me.units[0].id }, 'found-first').me.cities[0].k;
  const kit = { action: 'reserve', id, kind: 'settlers' };
  order('a', kit, 'kit-first');
  assert.equal(order('a', kit, 'kit-first').me.units.length, 3);
  assert.throws(() => order('a', { ...kit, kind: 'masters' }, 'kit-second'), /уже выбран/);
  order('a', { action: 'governor', id, name: 'production' }, 'assign-city');
  order('a', { action: 'garrison', id, unit: first.me.units[1].id }, 'assign-guard');
  order('a', { action: 'research', name: 'Pottery' }, 'choose-science');
  assert.ok(game.citySupplies('a', id).ready.includes('scholars'));
  game.claimTask('a', { task: 'scholars', season: 1 });
  assert.ok(!game.citySupplies('a', id).ready.includes('scholars'));
  now += HOUR;
  const state = open().view('a').me;
  assert.equal(state.reserve.plan, 'settlers');
  assert.equal(state.cities[0].governor, 'production');
  assert.equal(state.guard.unit, first.me.units[1].id);
  assert.ok(state.cities[0].prod > 0);
  assert.deepEqual(game.view('a').me, state);
});

test('governors respect ownership, civilian slots, hand-crafted queues and a single imperial garrison', () => {
  const w = trainingRealm(0),
    [h, rival] = w.houses,
    [city, port] = h.cities.map((k) => w.cities[k]);
  const warrior = w.units[h.units.find((id) => w.units[id].type === 'Warrior')];
  const worker = w.units[h.units.find((id) => w.units[id].type === 'Worker')];
  const governor = (c) => command(w, h, { action: 'governor', id: c.k, name: 'food' });
  const guard = (c, unit) => command(w, h, { action: 'garrison', id: c.k, unit });
  assert.throws(() => governor(w.cities[rival.home]), /свой город/);
  assert.throws(() => guard(city, warrior.id), /наместника/);
  const old = city.queue.slice();
  governor(city);
  governor(port);
  assert.deepEqual(city.queue, old);
  assert.throws(() => guard(city, worker.id), /боевой отряд/);
  guard(city, warrior.id);
  const second = port.k;
  const scout = w.units[h.units.find((id) => w.units[id].type === 'Scout')];
  w.stack[scout.k] = w.stack[scout.k].filter((id) => id !== scout.id);
  scout.k = second;
  (w.stack[second] ??= []).push(scout.id);
  assert.throws(() => guard(port, scout.id), /Сначала освободите/);
  assert.throws(() => command(w, h, { action: 'move', id: warrior.id, k: -1 }));
  assert.equal(h.guard.unit, warrior.id);
  command(w, h, { action: 'fort', id: warrior.id });
  assert.equal(h.guard, undefined);
  guard(port, scout.id);
  command(w, h, { action: 'governor', name: 'off', id: port.k });
  assert.equal(h.guard, undefined);
  assert.equal(scout.fort, false);
});

test('delegated cities build offline but always give a new player order the accumulated production', () => {
  const { w, h, c } = landing();
  h.tech.push('Pottery', 'Writing');
  const initialUnits = h.units.length;
  command(w, h, { action: 'governor', id: c.k, name: 'food' });
  assert.equal(c.queue[0], 'Granary');
  advanceLeague(w, HOUR);
  const prod = c.prod;
  command(w, h, { action: 'queue', id: c.k, name: 'Library' });
  assert.deepEqual(c.queue, ['Library']);
  assert.equal(c.prod, prod);
  h.gold = 1000;
  command(w, h, { action: 'hurry', id: c.k });
  advanceLeague(w, 2 * HOUR);
  assert.equal(c.queue[0], 'Granary');
  command(w, h, { action: 'cancelBuild', id: c.k, slot: 0 });
  advanceLeague(w, 3 * HOUR);
  assert.notEqual(c.queue[0], 'Granary');
  assert.equal(h.units.length, initialUnits);
  command(w, h, { action: 'focus', id: c.k, name: 'gold' });
  assert.equal(c.governor, 'food');
  advanceLeague(w, 4 * HOUR);
  assert.equal(c.focus, 'gold');
});

test('delegated archers intercept a barbarian raid using ordinary wind-up and reload, and stand down', () => {
  for (const recall of [false, true]) {
    const { w, h, c, warrior: u } = landing();
    u.type = 'Archer';
    command(w, h, { action: 'governor', id: c.k, name: 'production' });
    command(w, h, { action: 'garrison', id: c.k, unit: u.id });
    advanceLeague(w, 24 * HOUR + 4 * STEP);
    assert.equal(u.job, 'shot');
    const band = Object.values(w.raiders)[0];
    advanceLeague(w, u.due);
    assert.equal(u.battle.target, -band.camp - 1);
    assert.ok(u.battle.ranged && u.reloadUntil > w.now);
    if (recall) {
      command(w, h, { action: 'garrison', id: c.k, unit: null });
      assert.equal(u.battle, undefined);
      assert.equal(h.guard, undefined);
    } else {
      advanceLeague(w, w.now + 5 * STEP);
      assert.equal(Object.keys(w.raiders).length, 0);
      assert.equal(u.k, c.k);
      assert.equal(h.units.length, 1);
    }
  }
});

test('a siege transfers neither governor nor guard and a second landing cannot claim a new expedition', () => {
  const w = trainingRealm(0, 'defense');
  const h = w.houses[1],
    c = w.cities[h.home];
  command(w, h, { action: 'governor', id: c.k, name: 'production' });
  command(w, h, { action: 'garrison', id: c.k, unit: h.units[0] });
  advanceLeague(w, 10 * HOUR);
  assert.notEqual(c.owner, h.seat);
  assert.equal(c.governor, undefined);
  assert.equal(h.guard, undefined);
  command(w, h, { action: 'reland' });
  const fresh = w.houses[h.seat - 1];
  command(w, fresh, { action: 'found', id: fresh.units[0] });
  assert.throws(
    () => command(w, fresh, { action: 'outfit', name: 'Scout', id: fresh.home }),
    /один раз/
  );
});
