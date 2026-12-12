import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { hallStore } from '../hall-store.mjs';
import { seasonService } from '../league-store.mjs';
import { HOUR } from '../public/league-map.mjs';

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let time = Date.UTC(2026, 11, 12);
  const clock = () => time;
  const initialize = () => hallStore(db, seasonService(db, clock, ''), clock);
  const hall = initialize();
  for (const id of ['sven', 'ivar', 'helga'])
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(id, id, id, '', '');
  return { hall, initialize, advance: (delta) => { time += delta; }, clock };
}

test('configured private lobby validates the owner, readiness and frozen Midgard rules', (t) => {
  const { hall, initialize, advance, clock } = setup(t);
  const create = { title: 'Побережье', configured: true, request: 'create-room-repeat', hours: 2,
    rules: { players: 2, economy: 20, movement: 5, mythology: false, diplomacy: 'off', events: 'off' } };
  const room = hall.lobby('create', 'sven', create);
  assert.equal(hall.lobby('create', 'sven', create).id, room.id);
  assert.equal(hall.roomDirectory('sven').rooms.length, 1);
  assert.throws(() => hall.lobby('create', 'sven', { ...create, title: 'Другая игра' }), { status: 409 });
  assert.equal(hall.roomDirectory('ivar').open.length, 0);
  assert.throws(() => hall.roomDetails('ivar', room.id), { status: 404 });
  assert.throws(() => hall.lobby('join', 'ivar', { id: room.id }), { status: 404 });
  assert.equal(hall.lobby('join', 'ivar', { invite: room.invite.toUpperCase() }).count, 2);
  assert.throws(() => hall.lobby('join', 'helga', { invite: room.invite }), { status: 409 });
  assert.throws(() => hall.lobby('start', 'ivar', { id: room.id }), { status: 403 });
  assert.throws(() => hall.lobby('update', 'ivar', { id: room.id, movement: 15 }), { status: 403 });
  assert.throws(() => hall.lobby('start', 'sven', { id: room.id }), /готовности/);
  for (const id of ['ivar', 'sven']) hall.lobby('ready', id, { id: room.id, ready: true });
  assert.equal(hall.roomDetails('sven', room.id).canStart, true);

  hall.lobby('update', 'sven', { id: room.id, movement: 15 });
  assert.equal(hall.roomDetails('sven', room.id).canStart, false);
  assert.equal(hall.roomDetails('sven', room.id).rules.mythology, false);
  assert.equal(hall.roomDetails('sven', room.id).hours, 2);
  for (const id of ['ivar', 'sven']) hall.lobby('ready', id, { id: room.id, ready: 'true' });
  const launched = hall.lobby('start', 'sven', { id: room.id });
  assert.equal(launched.end - clock(), 2 * HOUR);
  assert.equal(launched.invite, undefined);
  assert.equal(launched.play, '/kingdom?mode=shared&world=' + room.id);
  assert.throws(() => hall.lobby('update', 'sven', { id: room.id, movement: 10 }), /закреплены/);
  assert.throws(() => hall.lobby('leave', 'ivar', { id: room.id }), /закреплён/);
  assert.throws(() => hall.realm(room.id, 'ivar'), /Мидгарде/);
  const descriptor = initialize().kingdomRoom(room.id);
  assert.equal(descriptor.rules.movement, 15);
  assert.equal(descriptor.rules.players, 2);
  assert.deepEqual(descriptor.memberIds, ['sven', 'ivar']);
  assert.deepEqual(initialize().kingdomRooms(), [room.id]);
  advance(2 * HOUR);
  assert.equal(initialize().roomDetails('ivar', room.id).state, 'finished');
  assert.equal(hall.profile('ivar').matches.finished, 1);
});

test('public room discovery hides the invite and preset storage is account scoped', (t) => {
  const { hall, initialize } = setup(t);
  const params = { title: 'Горы', mapType: 'valleys', size: 'small', victory: 'capitals', players: '4', visibility: 'public' };
  const preset = hall.lobby('preset-save', 'sven', { ...params, request: 'first-configuration' });
  assert.equal(hall.lobby('preset-save', 'sven', { ...params, request: 'first-configuration' }).id, preset.id);
  assert.equal(initialize().lobbyPresets('sven').length, 1);
  assert.deepEqual(hall.lobbyPresets('ivar'), []);
  assert.throws(() => hall.lobby('create', 'ivar', { title: 'Игра', preset: preset.id }), { status: 404 });
  assert.throws(() => hall.lobby('create', 'sven', { title: 'Игра', rules: false }), { status: 400 });
  assert.throws(() => hall.lobby('create', 'sven', { title: 'Игра', mapType: 'valleys', victory: 'straits' }), /проливов/);

  const room = hall.lobby('create', 'sven', { title: 'Горный матч', preset: preset.id });
  const [discovered] = hall.roomDirectory('ivar').open;
  assert.equal(discovered.id, room.id);
  assert.equal(discovered.count, 1);
  assert.equal(discovered.invite, undefined);
  assert.deepEqual(discovered.members, []);
  assert.equal(hall.roomDetails('ivar', room.id).rules.players, 4);
  assert.equal(hall.lobby('join', 'ivar', { id: room.id }).count, 2);
  assert.deepEqual(hall.roomDirectory('ivar').open, []);
  assert.equal(hall.roomDirectory('ivar').rooms[0].id, room.id);
  hall.lobby('preset-delete', 'ivar', { id: preset.id });
  assert.equal(hall.lobbyPresets('sven').length, 1);
  hall.lobby('preset-delete', 'sven', { id: preset.id });
  assert.deepEqual(initialize().lobbyPresets('sven'), []);
  assert.equal(hall.kingdomRoom(room.id).rules.mapType, 'valleys');
});
