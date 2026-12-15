import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { newKingdomTraining } from '../public/kingdom-engine.mjs';
import { HOUR, PERIOD } from '../public/league-map.mjs';
import { expectHTTP, fixture } from './fixtures/kingdom-http.mjs';

const endpoint = '/api/lobby-account/landing';
const read = async (server, cookie, path = endpoint) => expectHTTP(await server.call(path, undefined, cookie));
const lobby = (server, cookie) => read(server, cookie, '/api/lobby-world/catalogue');

test('landing checkpoint is private, revisioned and independent of real orders and accounts', async (t) => {
  const box = await fixture(t);
  let server = await box.start();
  assert.equal(await read(server), null);
  expectHTTP(await server.call(endpoint, {}), 401);
  const alice = await server.account('FreyaCourse');
  const bob = await server.account('BragiCourse');
  const shared = await server.enter(alice);
  const initial = await read(server, alice);
  assert.equal(initial.legacy, false);
  assert.equal(initial.status, 'not_started');
  const world = newKingdomTraining();
  world.houses.raven.stock.iron = 800;
  world.landing = { camera: world.houses.raven.capital };
  const course = { ...initial, status: 'in_progress', step: 4, done: [1, 3], world, request: randomUUID() };
  const post = (save, status = 200) => server.call(endpoint, save, alice).then((response) => expectHTTP(response, status));
  expectHTTP(await server.call(endpoint, course, bob), 409);
  await post({ ...course, step: 8 }, 400);
  await post({ ...course, done: [1, 1] }, 400);
  await post({ ...course, world: shared }, 400);
  await post({ ...course, world: { ...world, pad: 'x'.repeat(513 * 1024) } }, 413);
  assert.deepEqual(await post(course), { revision: 1 });
  assert.deepEqual(await post(course), { revision: 1 }); // retry after lost acknowledgement
  await post({ ...course, request: randomUUID() }, 409);
  const summary = (await lobby(server, alice)).landing;
  assert.equal('world' in summary, false);
  assert.deepEqual(summary.done, [1, 3]);
  await post({ ...summary, request: randomUUID(), status: 'skipped' });
  assert.equal((await read(server, bob)).world, null);
  assert.deepEqual((await server.state(alice)).house.stock, shared.house.stock);
  await server.stop();

  // Simulate an existing profile created before this migration.
  const db = new DatabaseSync(join(server.data, 'world.sqlite'));
  db.prepare('DELETE FROM landing_courses WHERE player=(SELECT player FROM accounts WHERE name=?)').run('BragiCourse');
  db.close();
  server = await box.start();
  const legacy = await read(server, bob);
  assert.equal(legacy.legacy, true);
  assert.equal(legacy.status, 'skipped');
  expectHTTP(await server.call(endpoint, { ...legacy, request: randomUUID(), status: 'in_progress', world }, bob));
  assert.equal((await read(server, bob)).legacy, true);
  const secondDevice = await server.account('FreyaCourse', 'login');
  const restored = await read(server, secondDevice);
  assert.equal(restored.revision, 2);
  assert.equal(restored.status, 'skipped');
  assert.deepEqual(restored.world, JSON.parse(JSON.stringify(world)));
  assert.deepEqual((await server.state(secondDevice)).house.stock, shared.house.stock);
});

test('last saga is personal and follows a finished kingdom season until a new world is joined', async (t) => {
  const box = await fixture(t);
  let server = await box.start();
  const player = await server.account('FreyaSaga');
  const other = await server.account('NoSagaYet');
  expectHTTP(await server.call('/api/kingdom/session?world=kingdom-north', {}, player));
  await server.stop();
  await box.advance(PERIOD / 10 + HOUR);
  server = await box.start();
  const data = await lobby(server, player);
  assert.equal(data.resume, null);
  assert.equal(data.lastSaga.world, 'kingdom-north');
  assert.equal(data.lastSaga.season, 1);
  assert.equal(data.lastSaga.place, 1);
  assert.equal('map' in data.lastSaga, false);
  assert.equal((await lobby(server, other)).lastSaga, null);
  await server.enter(player);
  assert.equal((await lobby(server, player)).lastSaga, null);
});

test('guest adoption, queued saves, offline retry, stale tabs and a confirmed reset', async (t) => {
  const box = await fixture(t);
  const server = await box.start();
  let cookie, offline = false, calls = 0;
  const store = new Map();
  const env = {
    window: new EventTarget(),
    localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key) },
    location: { protocol: 'https:' },
    async fetch(path, { body }) {
      calls++;
      if (offline) throw Error('offline');
      const reply = await server.call(path, body && JSON.parse(body), cookie);
      return Response.json(reply.data, { status: reply.status });
    },
  };
  for (const [name, value] of Object.entries(env)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  const client = await import('../public/landing-save.mjs');
  await client.loadLanding({ landing: null });
  const world = newKingdomTraining();
  await client.saveLanding({ world, status: 'in_progress', done: [1], step: 2 });
  assert.equal(calls, 0);
  const registered = await server.call('/api/account/register', { name: 'FjordPilot', password: 'testing checkpoint' });
  cookie = registered.cookie;
  await client.importGuestLanding(expectHTTP(registered));
  assert.equal(calls, 1);
  assert.equal((await read(server, cookie)).step, 2);
  const old = await import('../public/landing-save.mjs?old');
  assert.equal((await old.loadLanding()).step, 2);
  const third = client.saveLanding({ done: [1, 2], step: 3, world });
  world.landing = { destination: 3 };
  const fourth = client.saveLanding({ done: [1, 2, 3], step: 4, world });
  world.landing.destination = 7;
  await Promise.all([third, fourth]);
  assert.equal((await read(server, cookie)).world.landing.destination, 3);
  let conflicts = 0;
  window.addEventListener('asgard:landing-conflict', () => conflicts++);
  await old.saveLanding({ status: 'skipped' });
  assert.equal(conflicts, 1);
  assert.equal((await read(server, cookie)).step, 4);
  offline = true;
  await client.saveLanding({ step: 5, done: [1, 2, 3, 4] });
  offline = false;
  const reloaded = await import('../public/landing-save.mjs?retry');
  assert.equal((await reloaded.loadLanding()).step, 5);
  await reloaded.saveLanding({ status: 'completed', step: 7 });
  assert.equal((await read(server, cookie)).status, 'completed');
  await reloaded.resetLanding();
  assert.equal((await read(server, cookie)).world, null);
  assert.equal((await read(server, cookie)).status, 'not_started');
  cookie = undefined;
  assert.equal((await client.loadLanding()).status, 'not_started');
});

test('actual entry determines resume, even when timestamps tie; background reads do not mark events seen', async (t) => {
  const box = await fixture(t);
  let server = await box.start();
  const player = await server.account('HrafnVisit');
  const actor = (await server.enter(player)).house.id;
  const north = '/api/kingdom/session?world=kingdom-north';
  expectHTTP(await server.call(north, {}, player));
  assert.equal((await lobby(server, player)).resume.id, 'kingdom-north');
  await server.enter(player);
  assert.equal((await lobby(server, player)).resume.id, 'kingdom-midgard');
  await server.stop();

  // Exercise an event older than the ordinary 25-row journal preview.
  const db = new DatabaseSync(join(server.data, 'world.sqlite'));
  const world = JSON.parse(db.prepare('SELECT state FROM kingdom_checkpoint WHERE id=1').get().state);
  const house = world.houses[actor];
  for (let i = 0; i < 30; i++) house.events.unshift({ id: ++world.serial, tick: 0, k: house.capital,
    kind: i ? 'completion' : 'battle', text: i ? 'Готово: Амбар' : 'Дружина под ударом' });
  db.prepare('UPDATE kingdom_checkpoint SET state=? WHERE id=1').run(JSON.stringify(world));
  db.close();
  server = await box.start();
  const first = (await lobby(server, player)).resume.player;
  assert.equal(first.newEvents, 30);
  assert.ok(first.events.find((event) => first.recent.includes(event.id) && event.kind === 'battle' && event.canLocate));
  assert.equal((await lobby(server, player)).resume.player.newEvents, 30);
  expectHTTP(await server.call(north, {}, player));
  await server.state(player, '?visit=1');
  const after = await lobby(server, player);
  assert.equal(after.resume.id, 'kingdom-north');
  assert.equal(after.active.find((row) => row.id === 'kingdom-midgard').player.newEvents, 0);
});

test('first-day reservations use the same capacity rule in the catalogue and when founding a kingdom', async (t) => {
  const box = await fixture(t);
  const server = await box.start();
  const resident = await server.account('ResidentSaga');
  const owner = await server.account('ReservedSaga');
  const other = await server.account('NoReservation');
  await server.enter(resident);
  const limit = (await lobby(server, resident)).resume.limit;
  const db = new DatabaseSync(join(server.data, 'world.sqlite'));
  const insert = db.prepare("INSERT INTO lobby_preorders VALUES(?,'kingdom-midgard',1,1)");
  const actor = db.prepare("SELECT player FROM accounts WHERE name='ReservedSaga'").get().player;
  db.exec('BEGIN');
  insert.run(actor);
  for (let i = 0; i < limit - 2; i++) insert.run('reserved-' + i);
  db.exec('COMMIT');
  db.close();
  const midgard = async (cookie) => (await lobby(server, cookie)).worlds.find((row) => row.id === 'kingdom-midgard');
  assert.equal((await midgard(other)).reservedFull, true);
  assert.equal((await midgard(other)).accessible, false);
  assert.equal((await midgard(other)).entry.eligible, false);
  expectHTTP(await server.call('/api/kingdom/session', {}, other), 409);
  assert.equal((await midgard(resident)).accessible, true);
  assert.equal((await midgard(owner)).accessible, true);
  await server.enter(owner);
  assert.equal((await midgard(other)).accessible, false);
  await box.advance(25 * HOUR);
  assert.equal((await midgard(other)).accessible, true);
  await server.enter(other);
});
