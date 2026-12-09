import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { hallStore } from '../hall-store.mjs';
import { seasonService } from '../league-store.mjs';
import { HOUR, PERIOD, STEP } from '../public/league-map.mjs';
import { advanceLeague, command, landingChoices } from '../public/league-engine.mjs';

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const start = Date.UTC(2026, 11, 1);
  let now = start;
  const clock = () => now;
  const open = () => hallStore(db, () => seasonService(db, clock, new Date(start).toISOString()), clock);
  return { db, start, open, hall: open(), advance: (ms) => (now += ms) };
}
const change = (hall, world, type, season, extra = {}) =>
  hall.lifecycle({ world, season, type, ...extra }, () => {});
function land(game, actor, name) {
  const order = (body) =>
    game.order(actor, { season: game.tick().number, request: 'order-' + crypto.randomUUID(), ...body });
  const state = order({ action: 'join', name });
  return { order, city: order({ action: 'found', id: state.me.units[0].id }).me.cities[0].k };
}

test('live speed, restart and retirement preserve real dates, scope and final standings across boot', (t) => {
  const { hall, open, start, advance } = setup(t);
  let game = hall.realm('swift');
  land(game, 'p', 'Поздний снег');
  advance(HOUR);
  const at = game.tick().now;
  change(hall, 'swift', 'speed', 1, { before: 10, speed: 2 });
  assert.equal(game.tick().now, at);
  assert.equal(game.summary(null).season.realStart, start);
  advance(HOUR);
  assert.equal(open().realm('swift').tick().now, at + 2 * HOUR);
  assert.throws(() => change(hall, 'swift', 'speed', 1, { before: 10, speed: 3 }), /скорость/);
  change(hall, 'swift', 'restart', 1);
  assert.equal(game.tick().number, 2);
  assert.equal(game.view('p').me, null);
  let archive = hall.archive.browse('swift', 1);
  assert.equal(archive.closed, start + 2 * HOUR);
  assert.equal(archive.rows[0].name, 'Поздний снег');
  change(hall, 'swift', 'removeWorld', 2);
  change(hall, 'classic', 'removeWorld', 1);
  const reboot = open();
  assert.deepEqual(reboot.directory().worlds, []);
  assert.throws(() => reboot.crmRealm('classic'), /не найден/);
  assert.equal(reboot.archive.browse('swift', 1).rows[0].total, archive.rows[0].total);
  reboot.archive.remove('swift', 1);
  assert.throws(() => open().archive.browse('swift', 1), /архив/);
  assert.ok(reboot.archive.browse().rows.some((r) => r.world === 'swift' && r.season === 2));
});

test('a private restart retains the roster and stays out of public season results', (t) => {
  const { db, hall, open, advance } = setup(t);
  for (const n of ['alf', 'thor'])
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(n, n, n, 'privateSalt', 'privateProof');
  const room = hall.lobby('create', 'alf', { title: 'Тайный совет', hours: 2 });
  hall.lobby('join', 'thor', { invite: room.invite });
  hall.lobby('start', 'alf', { id: room.id });
  advance(HOUR / 2);
  change(hall, room.id, 'restart', 1);
  assert.equal(open().realm(room.id, 'thor').view('thor').season.count, 2);
  assert.equal(hall.archive.browse().rows.length, 0);
  assert.throws(() => hall.archive.browse(room.id, 1), /архив/);
  change(hall, room.id, 'removeWorld', 2);
  assert.equal(open().directory('alf').rooms.length, 0);
  const listed = hall.users('ALF');
  assert.equal(listed.rows[0].name, 'alf');
  assert.equal(hall.userProfile('alf').user.registered, null);
  assert.doesNotMatch(
    JSON.stringify(listed) + JSON.stringify(hall.userProfile('alf')),
    /privateProof|privateSalt/
  );
});

test('late landing choices are scoped, replay-safe, diminish with progress and survive a second landing', (t) => {
  const { hall, open, advance } = setup(t),
    game = hall.realm('classic');
  advance((PERIOD * 19) / 30);
  const { city, order } = land(game, 'jar', 'Ярл');
  const plan = () => game.citySupplies('jar', city).assistance;
  assert.equal(plan().charges, 3);
  const input = { action: 'reserve', kind: 'settlers', id: city, request: 'choose-settlers', season: 1 };
  order(input);
  order(input);
  assert.equal(game.view('jar').me.units.length, 3);
  assert.throws(() => order({ ...input, request: 'second-choice', kind: 'masters' }), /уже выбран/);
  assert.equal(open().realm('classic').citySupplies('jar', city).assistance.plan, 'settlers');
  const { city: other } = land(game, 'rival', 'Сосед');
  const w = game.tick(),
    h = w.houses[0],
    c = w.cities[city];
  w.cities[other].pop = 3;
  w.houses[1].tech.push('Pottery', 'Mining', 'Archery');
  h.target = 'Mining';
  assert.deepEqual(landingChoices(w, h, c).rates, { production: 1, science: 1 });
  h.target = 'Astronomy';
  assert.equal(landingChoices(w, h, c).rates.science, 0);
  c.pop = 3;
  assert.equal(landingChoices(w, h, c).rates.production, 0);
  assert.throws(() => order({ action: 'reserve', kind: 'militia', id: city }), /угрозе/);
  c.siege = { attacker: 2, ready: w.now + 24 * HOUR };
  command(w, h, { action: 'reserve', kind: 'militia', id: city });
  const militia = h.units.find((id) => w.units[id].militiaUntil);
  assert.ok(militia);
  advanceLeague(w, w.units[militia].militiaUntil);
  assert.equal(w.units[militia], undefined);
  h.defeated = true;
  command(w, h, { action: 'reland' });
  assert.equal(w.houses[0].reserve.charges, 2);
  assert.equal(w.houses[0].reserve.plan, 'settlers');
});

test('landing day gates assistance and the master package only pays two distinct projects', (t) => {
  const { hall, advance } = setup(t),
    game = hall.realm('classic');
  advance(2 * 24 * HOUR);
  const early = land(game, 'early', 'Ранняя весна');
  assert.equal(game.citySupplies('early', early.city).assistance, null);
  assert.deepEqual(game.supplySummary('early').supplyPlan.inventory, {});
  advance(24 * HOUR);
  const { order, city } = land(game, 'late', 'Новая гавань');
  const plan = () => game.citySupplies('late', city).assistance;
  assert.equal(plan().charges, 0);
  order({ action: 'reserve', kind: 'masters', id: city });
  const c = game.tick().cities[city];
  for (const name of ['Monument', 'Worker']) {
    c.queue = [name];
    c.prod = 0;
    order({ action: 'reserve', kind: 'project', id: city, project: name });
    assert.ok(c.prod >= 20);
    assert.throws(() => order({ action: 'reserve', kind: 'project', id: city, project: name }), /проект/);
  }
  assert.equal(plan().projects.length, 2);
  c.queue = ['Scout'];
  c.prod = 0;
  assert.throws(() => order({ action: 'reserve', kind: 'project', id: city, project: 'Scout' }), /проект/);
});

test('defenders can rally to their threatened city and heal between fights for one charge each', (t) => {
  const { hall, advance } = setup(t),
    game = hall.realm('classic');
  advance(9 * 24 * HOUR);
  const { city, order } = land(game, 'camp', 'Дозор');
  land(game, 'opponent', 'Соперник');
  const w = game.tick(),
    h = w.houses[0],
    c = w.cities[city];
  order({ action: 'reserve', id: city, kind: 'defenders' });
  assert.equal(h.units.length, 3);
  const archer = h.units.map((id) => w.units[id]).find((u) => u.type === 'Archer');
  const guard = h.units.map((id) => w.units[id]).find((u) => u.k === city);
  const occupied = new Set(h.units.map((id) => w.units[id].k));
  const dest = c.land.find((k) => !occupied.has(k));
  order({ action: 'move', id: guard.id, k: dest });
  advance(STEP);
  game.tick();
  c.siege = { attacker: 2, ready: w.now + 24 * HOUR };
  archer.hp = 40;
  order({ action: 'reserve', id: city, unit: archer.id, kind: 'heal' });
  assert.equal(archer.hp, 80);
  order({ action: 'reserve', id: city, unit: archer.id, kind: 'reinforce' });
  assert.equal(archer.due - w.now, STEP / 2);
  advance(STEP / 2);
  game.tick();
  assert.equal(archer.k, city);
  assert.equal(archer.reinforcing, undefined);
  assert.equal(h.reserve.charges, 0);
});

test('renaming a running league preserves closed-season titles and survives a rejected audit write', (t) => {
  const { hall, open } = setup(t),
    game = hall.realm('swift');
  change(hall, 'swift', 'rename', 1, { value: 'Дом Севера', before: 'Биврёст' });
  assert.equal(open().realm('swift').title(), 'Дом Севера');
  assert.throws(
    () => change(hall, 'swift', 'rename', 1, { value: 'Мидгард', before: 'Дом Севера' }),
    /занято/
  );
  assert.throws(
    () =>
      hall.lifecycle({ world: 'swift', type: 'restart', season: 1 }, () => {
        throw Error('audit unavailable');
      }),
    /audit/
  );
  assert.equal(game.tick().number, 1);
  assert.equal(hall.archive.browse().rows.length, 0);
  change(hall, 'swift', 'restart', 1);
  change(hall, 'swift', 'rename', 2, { value: 'Зимний путь', before: 'Дом Севера' });
  assert.equal(hall.archive.browse('swift', 1).title, 'Дом Севера');
  assert.equal(open().realm('swift').summary(null).season.title, 'Зимний путь');
});
