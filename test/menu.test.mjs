import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { seasonService } from '../league-store.mjs';
import { hallStore } from '../hall-store.mjs';
import { supplies } from '../supplies.mjs';
import { HOUR, PERIOD } from '../public/league-map.mjs';
import { coursePosition, lessons, startExercise } from './fixtures/legacy-exercises.mjs';
import * as currentEngine from '../public/league-engine.mjs';
const {deliverSupply}=currentEngine;

// Existing worlds can stay pinned to rules released before landing plans.
function fixture(t, legacy = false) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const start = Date.UTC(2026, 11, 6),
    time = { now: start },
    clock = () => time.now;
  const engineFor = legacy ? () => ({...currentEngine,openLandingReserve:undefined}) : undefined;
  const open = () => seasonService(db, clock, new Date(start).toISOString(),{engineFor});
  const classic = open(),
    hall = hallStore(db, classic, clock, legacy ? {engine:engineFor,retainExistingMatches(){}} : null);
  return { db, time, clock, start, open, classic, hall, rewards: supplies(db, clock) };
}
function city(game, player, name = 'Ладога') {
  const joined = game.order(player, { action: 'join', name, request: 'join-home', season: 1 });
  return game.order(player, {
    action: 'found',
    id: joined.me.units[0].id,
    request: 'found-home',
    season: 1
  }).me.cities[0];
}
test('daily stock is capped, follows attended days across gaps, and uses the real UTC clock', (t) => {
  const { time, clock, db, rewards } = fixture(t),
    day = 24 * HOUR;
  rewards.visit('a');
  rewards.visit('a');
  time.now += 3 * day;
  rewards.visit('a');
  time.now += day;
  rewards.visit('a');
  time.now += day;
  rewards.visit('a');
  let s = rewards.status('a');
  assert.equal(s.total, 3);
  assert.equal(s.stock, 3);
  assert.equal(s.received, false);
  assert.deepEqual(s.inventory, { food: 1, tools: 1, citizens: 1 });
  rewards.spend('a', 'swift', 2, 'food', 1);
  rewards.visit('a');
  s = supplies(db, clock).status('a');
  assert.equal(s.stock, 3);
  assert.equal(s.total, 4);
  assert.equal(s.usedToday, true);
  assert.throws(() => rewards.spend('a', 'classic', 1, 'tools', 1), /Сегодня/);
  time.now = s.reset;
  assert.equal(rewards.status('a').usedToday, false);
  assert.equal(rewards.status('b').stock, 0);
});
test('a redeemed supply and its world journal survive retries, rejection and replay together', (t) => {
  const { db, hall, classic, open, rewards } = fixture(t);
  const c = city(classic, 'a');
  hall.visit('a');
  const use = { season: 1, request: 'first-supply', action: 'supply', kind: 'food', id: c.k };
  assert.throws(() => classic.order('a', { ...use, id: -1 }), /город/);
  assert.equal(rewards.status('a').stock, 1);
  db.exec(`CREATE TRIGGER reject_test_receipt BEFORE INSERT ON league_orders WHEN NEW.request='first-supply'
    BEGIN SELECT RAISE(FAIL,'fixture rejection'); END;`);
  assert.throws(() => classic.order('a', use), /fixture rejection/);
  assert.equal(classic.view('a').me.cities[0].food, c.food);
  assert.equal(rewards.status('a').stock, 1);
  db.exec('DROP TRIGGER reject_test_receipt');
  const r = classic.order('a', use);
  assert.equal(r.me.cities[0].food, c.food + 8);
  assert.equal(classic.order('a', use).me.cities[0].food, c.food + 8);
  assert.equal(open().view('a').me.cities[0].food, c.food + 8);
  assert.equal(rewards.status('a').stock, 0);
  assert.equal(
    db.prepare("SELECT count(*) n FROM league_orders WHERE request='first-supply'").get().n,
    1
  );
  const match = seasonService(db, () => Date.UTC(2026, 11, 6), undefined, {
    scope: 'private-match',
    roster: [{ player: 'a', name: 'А' }]
  });
  assert.throws(() => match.order('a', use), /публичных/);
});
test('rare supplies respect city occupancy, siege, local population and season usage', (t) => {
  const { time, rewards } = fixture(t),
    day = 24 * HOUR;
  const { w, h, city: c } = coursePosition(2);
  assert.throws(() => deliverSupply(w, h, c, 'citizens'), /от 1 до 4/);
  c.pop = 2;
  assert.throws(() => deliverSupply(w, h, c, 'settler'), /тремя/);
  const before = c.pop;
  deliverSupply(w, h, c, 'citizens');
  assert.equal(c.pop, before + 1);
  const n = h.units.length;
  deliverSupply(w, h, c, 'settler');
  assert.equal(h.units.length, n + 1);
  assert.equal(w.units[h.units.at(-1)].k, c.k);
  assert.throws(() => deliverSupply(w, h, c, 'settler'), /гражданское/);
  c.siege = {};
  assert.throws(() => deliverSupply(w, h, c, 'food'), /осады/);
  for (let i = 0; i < 10; i++) {
    rewards.visit('a');
    const k = rewards.status('a').issuedToday;
    if (i === 9) assert.throws(() => rewards.spend('a', 'classic', 1, k, 1), /редкое усиление/i);
    rewards.spend('a', i === 9 ? 'swift' : 'classic', 1, k, 1);
    time.now += day;
  }
});
test('honour roll resolves account names, real ties and independent top tens; old seasons are personal', (t) => {
  const { db, hall, classic, time, start } = fixture(t);
  for (let i = 0; i < 12; i++) {
    const player = 'player' + i;
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(player, player, 'Ярл ' + i, '', '');
    classic.order(player, { action: 'join', name: 'Дом ' + i, request: 'join-seat', season: 1 });
  }
  city(classic, 'player11');
  const top = hall.leaders('classic');
  assert.equal(top.rows.length, 10);
  assert.equal(top.rows[0].name, 'Ярл 11');
  assert.equal(top.rows[1].rank, 2);
  assert.equal(top.rows[2].rank, 2);
  assert.equal(hall.leaders('swift').rows.length, 0);
  assert.equal(hall.profile('player11').worlds.classic.population, 1);
  time.now = start + PERIOD;
  const p = hall.profile('player11');
  assert.equal(p.worlds.classic, null);
  assert.equal(p.history.classic[0].rank, 1);
  assert.equal(p.history.classic[0].total, classic.ranking(1, 1).rows[0].total);
});
test('all guided exercises run on isolated maps without a server or real waiting', () => {
  for (const [index, l] of lessons.entries()) {
    if (l.run) assert.ok(l.run(coursePosition(index)).length > 0, l.title);
    else assert.ok(l.options[l.correct] && l.explanation, l.title);
  }
});

test('an expedition waits separately for founding and recruitment, and can resume between orders', () => {
  const index = lessons.findIndex(l => l.title === 'Снарядить первую экспедицию');
  for (const resume of [false,true]) {
    const position = coursePosition(index);
    const walk = startExercise(lessons[index],position);
    assert.equal(walk.order.action, 'found');
    assert.equal(position.h.cities.length, 0);
    walk.confirm();
    assert.equal(position.h.cities.length, 1);
    assert.equal(walk.order.action, 'outfit');
    assert.equal(position.unit('Scout'), undefined);
    if (resume) {
      const restored = coursePosition(index);
      const replay = startExercise(lessons[index], restored);
      replay.confirm();
      assert.deepEqual(replay.order, walk.order);
      assert.equal(restored.unit('Scout'), undefined);
    }
    walk.confirm();
    assert.equal(walk.done, true);
    const size = position.h.units.length;
    walk.confirm();
    assert.ok(position.unit('Scout'));
    assert.equal(position.h.units.length, size);
  }
});
test('first enlistment determines the cumulative landing kit in season time, including old houses', (t) => {
  const { db, classic, hall, rewards, start, time, open } = fixture(t,true);
  const day = 24 * HOUR;
  for (const [offset, total] of [
    [0, 0],
    [day - 1, 0],
    [day, 1],
    [7 * day, 2],
    [15 * day, 3],
    [22 * day, 4]
  ]) {
    const actor = 'seat-' + offset;
    time.now = start + offset;
    classic.order(actor, { action: 'join', request: 'original-join', season: 1 });
    const plan = classic.supplySummary(actor).supplyPlan;
    assert.equal(plan.landingDay, 1 + Math.floor(offset / day));
    assert.equal(
      Object.values(plan.inventory).reduce((a, b) => a + b, 0),
      total
    );
  }
  const late = 'seat-' + day;
  const w = classic.tick();
  w.houses[w.members[late] - 1].defeated = true;
  classic.order(late, { action: 'reland', request: 'second-landing', season: 1 });
  classic.order(late, { action: 'join', request: 'repeated-join', season: 1 });
  assert.equal(classic.supplySummary(late).supplyPlan.landingDay, 2);
  assert.deepEqual(rewards.reserve(late, 'classic', 1).inventory, { food: 1 });
  classic.checkpoint();
  db.prepare('DELETE FROM season_supplies WHERE player=?').run(late);
  assert.deepEqual(open().supplySummary(late).supplyPlan.inventory, { food: 1 });
  assert.deepEqual(hall.supplyDesk(late).worlds.swift, null);
});

test('fast league uses the same tiers ten times faster and unused reserves expire with its season', (t) => {
  const { hall, time, start } = fixture(t,true);
  const swift = hall.realm('swift', 'a');
  time.now = start + (7 * 24 * HOUR) / 10;
  swift.order('a', { action: 'join', request: 'swift-enlist', season: 1 });
  assert.deepEqual(swift.supplySummary('a').supplyPlan.inventory, { food: 1, tools: 1 });
  time.now = start + PERIOD / 10;
  assert.equal(swift.supplySummary('a'), null);
  swift.order('a', { action: 'join', request: 'next-enlist', season: 2 });
  assert.deepEqual(swift.supplySummary('a').supplyPlan.inventory, {});
  assert.throws(() => swift.claimTask('a', { task: 'homestead', season: 1 }), /сменился/);
});

test('quest rewards are based on accepted orders, claimable once per world and season', (t) => {
  const { hall, classic, rewards, db } = fixture(t);
  const claim = { season: 1, task: 'homestead' };
  classic.order('a', { action: 'join', request: 'initial-join', season: 1 });
  assert.throws(() => classic.claimTask('a', { ...claim, count: 7 }), /не выполнено/);
  const c = city(classic, 'a');
  for (let i = 0; i < 2; i++) classic.claimTask('a', claim);
  assert.deepEqual(rewards.reserve('a', 'classic', 1).inventory, { tools: 1 });
  const get = (key) => classic.supplySummary('a').supplyPlan.tasks.find((t) => t.id === key);
  assert.equal(get('homestead').claimed, true);
  classic.tick().houses[0].gold = 100;
  for (let i = 0; i < 2; i++) {
    const k = classic.view('a').me.cities[0].buy[0];
    const order = { action: 'buyLand', id: c.k, k, request: 'expand-plot-' + i, season: 1 };
    classic.order('a', order);
    classic.order('a', order);
    assert.equal(get('frontier').count, i + 1);
  }
  classic.claimTask('a', { ...claim, task: 'frontier' });
  assert.deepEqual(rewards.reserve('a', 'classic', 1).inventory, { tools: 1, food: 1 });
  assert.equal(get('council').count, 0);
  classic.tick().houses[0].culture = 100;
  classic.order('a', { action: 'policy', name: 'Tradition', request: 'first-policy', season: 1 });
  assert.equal(get('council').count, 1);
  classic.claimTask('a', { ...claim, task: 'council' });
  assert.equal(rewards.reserve('a', 'classic', 1).inventory.tools, 2);
  assert.throws(() => classic.claimTask('b', claim), /участникам/);
  assert.throws(() => classic.claimTask('a', { ...claim, task: 'fake' }), /Неизвестное/);
  assert.throws(() => hall.realm('swift', 'a').claimTask('a', claim), /участникам/);
  assert.throws(
    () =>
      seasonService(db, Date.now, undefined, {
        scope: 'friends',
        roster: [{ player: 'a', name: 'А' }]
      }).claimTask('a', claim),
    /публичной/
  );
});

test('city supply uses scoped reserves first, preserves daily stock and rolls back a failed delivery', (t) => {
  const { db, time, start, rewards, classic, open } = fixture(t,true);
  for (let i = 0; i < 3; i++) {
    time.now = start + i * 24 * HOUR;
    rewards.visit('a');
  }
  time.now = start + 22 * 24 * HOUR;
  const c = city(classic, 'a');
  assert.throws(() => classic.citySupplies('b', c.k), /свой город/);
  const choices = () => classic.citySupplies('a', c.k).items;
  const food = () => choices().find((item) => item.kind === 'food');
  assert.equal(food().local, 2);
  assert.equal(food().source, 'season');
  assert.ok(choices().find((item) => item.kind === 'tools').blocked);
  const pack = {
    action: 'supply',
    id: c.k,
    kind: 'food',
    source: 'season',
    season: 1,
    request: 'supply-first'
  };
  db.exec(`CREATE TRIGGER fail_supply BEFORE INSERT ON league_orders WHEN NEW.request='supply-first'
    BEGIN SELECT RAISE(FAIL,'stop receipt'); END`);
  assert.throws(() => classic.order('a', pack), /stop receipt/);
  assert.equal(food().local, 2);
  db.exec('DROP TRIGGER fail_supply');
  assert.throws(() => classic.order('a', { ...pack, id: -1 }), /город/);
  assert.throws(() => classic.order('a', { ...pack, kind: 'tools' }), /очередь/);
  classic.order('a', pack);
  classic.order('a', pack);
  classic.order('a', { ...pack, request: 'supply-second' });
  assert.equal(food().source, 'daily');
  assert.equal(rewards.status('a').stock, 3);
  assert.throws(() => classic.order('a', { ...pack, request: 'supply-third' }), /резерве/);
  classic.order('a', { ...pack, source: 'daily', request: 'daily-supply' });
  assert.equal(rewards.status('a').stock, 2);
  const restored = open();
  assert.equal(restored.view('a').me.cities[0].food, c.food + 24);
  assert.deepEqual(restored.supplySummary('a').supplyPlan.inventory, { tools: 2 });
});

test('supplies follow current ownership and only affect the selected non-capital city', (t) => {
  const { classic, rewards } = fixture(t);
  const capital = city(classic, 'a');
  const captured = city(classic, 'b');
  const w = classic.tick(),
    house = w.houses[0];
  w.houses[1].cities = [];
  house.cities.push(captured.k);
  w.cities[captured.k].owner = house.seat;
  rewards.visit('a');
  assert.throws(() => classic.citySupplies('b', captured.k), /свой город/);
  assert.equal(classic.citySupplies('a', captured.k).items.find((r) => r.kind === 'food').blocked, null);
  const result = classic.order('a', {
    action: 'supply',
    kind: 'food',
    source: 'daily',
    season: 1,
    id: captured.k,
    request: 'send-to-outpost'
  });
  assert.equal(result.me.cities.find((c) => c.k === capital.k).food, capital.food);
  assert.equal(result.me.cities.find((c) => c.k === captured.k).food, captured.food + 8);
});
