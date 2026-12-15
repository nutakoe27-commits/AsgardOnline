import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { provision } from '../crm/access.mjs';
import { col, HOUR, row, tile } from '../public/league-map.mjs';
import { expectHTTP, fixture } from './fixtures/kingdom-http.mjs';

const midgard = 'kingdom-midgard';
const north = 'kingdom-north';
const database = (server) => new DatabaseSync(join(server.data, 'world.sqlite'));
const catalogue = async (server, player) => expectHTTP(await server.call('/api/lobby-world/catalogue', undefined, player));
const game = (server, player, world, action, body) => server.call('/api/kingdom/' + action + '?world=' + world, body, player);
const enter = async (server, player, world) => expectHTTP(await game(server, player, world, 'session', {}));
const remove = (world, before, season = 1) =>
  ({ type: 'removeWorld', world, season, before, confirmed: true, request: randomUUID() });
const launch = async (server, owner, title) => expectHTTP(await server.crm('/api/worlds',
  { title, speed: 1, startsAt: null, admissions: true, request: randomUUID() }, owner), 201).id;

async function staff(server, role = 'owner') {
  const db = database(server);
  try {
    const response = await server.crm('/api/login', await provision(db, role, role));
    expectHTTP(response);
    return response.cookie;
  } finally { db.close(); }
}

function assertGone(data, world) {
  for (const list of ['worlds', 'active', 'upcoming', 'rooms'])
    assert.ok(!data[list].some(({ id }) => id === world), world + ' remains in ' + list);
  assert.notEqual(data.resume?.id, world);
}

test('only an owner can retire built-in worlds, with durable confirmation and an independent remaining game', async (t) => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const owner = await staff(server);
  const viewer = await staff(server, 'viewer');
  const player = await server.account('Фьорд-Страж');
  const other = await enter(server, player, north);
  const home = await enter(server, player, midgard);
  const order = { season: 1, request: randomUUID(), command: { action: 'build', city: home.house.capital, kind: 'granary' } };
  expectHTTP(await game(server, player, midgard, 'order', order));
  const booking = { world: midgard, season: 2 };
  expectHTTP(await server.call('/api/lobby-world/preregister', booking, player));
  assert.equal((await catalogue(server, player)).resume.id, midgard);

  const action = remove(midgard, 'Мидгард');
  const change = (input, cookie = owner) => server.crm('/api/lifecycle', input, cookie);
  expectHTTP(await change(action, viewer), 403);
  expectHTTP(await change({ ...action, confirmed: false }), 400);
  expectHTTP(await change({ ...action, season: 2 }), 409);
  expectHTTP(await change({ ...action, before: 'Другое название' }), 409);
  expectHTTP(await game(server, player, midgard, 'state'));
  expectHTTP(await change(action));
  expectHTTP(await change(action));
  expectHTTP(await change({ ...action, world: north }), 409);
  const audit = expectHTTP(await server.crm('/api/audit', undefined, viewer));
  assert.equal(audit.rows.filter((row) => row.type === 'removeWorld' && row.world === midgard).length, 1);
  for (const [verb, body] of [['session', {}], ['state'], ['order', order], ['leaders'], ['inspect'], ['preview']])
    expectHTTP(await game(server, player, midgard, verb, body), 410);
  expectHTTP(await server.call('/api/kingdom/session', {}, player), 410);
  assert.deepEqual(expectHTTP(await game(server, player, midgard, 'archive')), []);
  expectHTTP(await server.call('/api/lobby-world/preregister', booking, player), 404);
  const left = await catalogue(server, player);
  assertGone(left, midgard);
  assert.equal(left.resume.id, north);
  assert.deepEqual(expectHTTP(await game(server, player, north, 'state')).house.stock, other.house.stock);
  expectHTTP(await change(remove(north, 'Северный поход')));
  await server.stop();

  const db = database(server);
  try {
    for (const table of ['kingdom_checkpoint', 'kingdom_orders', 'kingdom_journal', 'kingdom_world_checkpoints',
      'kingdom_world_orders', 'kingdom_world_journal', 'lobby_preorders', 'lobby_world_visits'])
      assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get().n, 0, table);
  } finally { db.close(); }
  const reopened = await local.start({ admin: true });
  for (const cookie of [undefined, player]) {
    const data = await catalogue(reopened, cookie);
    assertGone(data, midgard);
    assertGone(data, north);
    assert.equal(data.resume, null);
  }
  expectHTTP(await game(reopened, player, midgard, 'session', {}), 410);
  expectHTTP(await game(reopened, player, north, 'state'), 410);
  // The legacy classic league still owns the name «Мидгард».
  const replacement = await launch(reopened, owner, 'Северный поход');
  assert.notEqual(replacement, north);
  assert.equal((await enter(reopened, player, replacement)).world, replacement);
});

test('CRM world deletion rolls back with its audit and releases the title only after a successful retry', async (t) => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const owner = await staff(server);
  const player = await server.account('Гавань-Ветров');
  const title = 'Морская гавань';
  const world = await launch(server, owner, title);
  const home = await enter(server, player, world);
  const action = remove(world, title);
  const db = database(server);
  try {
    db.exec("CREATE TRIGGER reject_audit BEFORE INSERT ON crm_audit BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END");
    expectHTTP(await server.crm('/api/lifecycle', action, owner), 503);
    db.exec('DROP TRIGGER reject_audit');
    assert.equal(db.prepare('SELECT title FROM kingdom_public_worlds WHERE id=?').get(world).title, title);
    assert.equal((await catalogue(server, player)).resume.id, world);
    assert.equal(expectHTTP(await game(server, player, world, 'state')).house.id, home.house.id);
    expectHTTP(await server.crm('/api/lifecycle', action, owner));
    for (const [table, column] of [['kingdom_public_worlds', 'id'], ['kingdom_public_north', 'world'],
      ['kingdom_world_checkpoints', 'world'], ['kingdom_world_journal', 'world'], ['lobby_world_visits', 'world']])
      assert.equal(db.prepare('SELECT 1 FROM ' + table + ' WHERE ' + column + '=?').get(world), undefined, table);
  } finally { db.close(); }
  const replacement = await launch(server, owner, title);
  assert.notEqual(replacement, world);
  await server.stop();
  const reopened = await local.start();
  assertGone(await catalogue(reopened, player), world);
  expectHTTP(await game(reopened, player, world, 'state'), 410);
  assert.equal((await enter(reopened, player, replacement)).world, replacement);
});

test('retirement preserves completed seasons, personal sagas and rankings without publishing the unfinished one', async (t) => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const player = await server.account('Северный-Путь');
  const home = await enter(server, player, north);
  const city = home.house.capital;
  expectHTTP(await game(server, player, north, 'order', { season: 1, request: randomUUID(),
    command: { action: 'develop', city, k: tile(col(city) + 1, row(city)), kind: 'mine' } }));
  const next = (await catalogue(server, player)).upcoming.find((item) => item.id === north);
  await local.advance(next.start - local.epoch);
  assert.equal((await enter(server, player, north)).season, 2);
  const profile = async (srv) => expectHTTP(await srv.call('/api/lobby-account/profile', undefined, player));
  const ranking = async (srv) => expectHTTP(await srv.call('/api/lobby-account/rankings?world=' + north + '&metric=build')).rows;
  const results = (data) => data.archive.filter(({ world }) => world === north);
  const seasons = results(await catalogue(server, player));
  const sagas = results(await profile(server));
  const scores = await ranking(server);
  assert.deepEqual(seasons.map((item) => item.season), [1]);
  assert.equal(sagas[0].map.capital, city);
  assert.ok(scores.some(({ season, score }) => season === 1 && score > 0));
  expectHTTP(await server.crm('/api/lifecycle', remove(north, 'Северный поход', 2), await staff(server)));
  async function check(srv) {
    const data = await catalogue(srv, player);
    assertGone(data, north);
    assert.deepEqual(results(data), seasons);
    const account = await profile(srv);
    assert.deepEqual(results(account), sagas);
    assert.deepEqual(expectHTTP(await game(srv, player, north, 'archive')), sagas);
    assert.ok(!account.active.some(({ world }) => world === north));
    assert.deepEqual(await ranking(srv), scores);
  }
  await check(server);
  await server.stop();
  await check(await local.start());
});

test('deleting a running private Midgard match invalidates invitations and evicts the cached service before shutdown', async (t) => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const owner = await staff(server);
  const a = await server.account('Синий-Берег');
  const b = await server.account('Серый-Берег');
  const room = expectHTTP(await server.call('/api/lobby/create', { title: 'Снежный перевал', hours: 2, configured: true }, a));
  expectHTTP(await server.call('/api/lobby/join', { invite: room.invite }, b));
  for (const player of [a, b]) expectHTTP(await server.call('/api/lobby/ready', { id: room.id, ready: true }, player));
  expectHTTP(await server.call('/api/lobby/start', { id: room.id }, a));
  const home = await enter(server, a, room.id);
  await enter(server, b, room.id);
  expectHTTP(await server.crm('/api/lifecycle', remove(room.id, room.title, home.season), owner));
  async function check(srv) {
    for (const player of [a, b]) {
      assertGone(await catalogue(srv, player), room.id);
      assert.ok([404, 410].includes((await game(srv, player, room.id, 'state')).status));
    }
    expectHTTP(await srv.call('/api/lobby/join', { invite: room.invite }, b), 404);
  }
  await check(server);
  await server.stop();
  await local.advance(3 * HOUR);
  const reopened = await local.start();
  await check(reopened);
  const db = database(reopened);
  try {
    for (const table of ['kingdom_world_checkpoints', 'kingdom_world_journal', 'kingdom_world_history'])
      assert.equal(db.prepare('SELECT 1 FROM ' + table + ' WHERE world=?').get(room.id), undefined, table);
  } finally { db.close(); }
});
