import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { seasonService } from '../league-store.mjs';
import { hallStore } from '../hall-store.mjs';
import { supplies } from '../supplies.mjs';
import { HOUR, PERIOD } from '../public/league-map.mjs';
import { coursePosition, lessons } from '../public/menu-course.mjs';
import { deliverSupply } from '../public/league-engine.mjs';

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const start = Date.UTC(2026, 11, 6),
    time = { now: start },
    clock = () => time.now;
  const open = () => seasonService(db, clock, new Date(start).toISOString());
  const classic = open(),
    hall = hallStore(db, classic, clock);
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
    if (i === 9) assert.throws(() => rewards.spend('a', 'classic', 1, k, 1), /редкий/);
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
