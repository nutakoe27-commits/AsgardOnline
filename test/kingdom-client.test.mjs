import assert from 'node:assert/strict';
import test from 'node:test';
import { KingdomClient } from '../public/kingdom-client.mjs';

const snapshot = (center, revision) => ({ revision, season: 2, house: { capital: 100 }, region: { center, radius: 12 } });
const response = (data) => Response.json(data);

test('a late poll is discarded when the camera moves, even at the same revision', async () => {
  let release;
  const late = new Promise((resolve) => { release = resolve; });
  const paths = [];
  const client = new KingdomClient({ fetch: (path) => {
    paths.push(path);
    if (path.includes('/session')) return response(snapshot(100, 10));
    if (path.includes('center=100')) return late;
    return response(snapshot(200, 10));
  } });
  await client.enter();
  const drawn = [];
  client.start({ onSnapshot: (state) => drawn.push(state.region.center) });
  try {
    const poll = client.refresh();
    client.setViewport(200);
    release(response(snapshot(100, 10)));
    await poll;
    await client.refresh();
    assert.deepEqual(drawn, [200]);
    assert.match(paths[1], /center=100&radius=12&revision=10/);
    assert.equal(paths[2], '/api/kingdom/state?center=200&radius=12');
  } finally { client.stop(); }
});

test('an order retried after a network error retains its request ID and season', async () => {
  const posted = [];
  const client = new KingdomClient({ requestId: () => 'test-order-001', fetch: async (path, options) => {
    if (path.includes('/session')) return response(snapshot(100, 10));
    posted.push(options.body);
    if (posted.length === 1) throw TypeError('Network interrupted after submission');
    return response(snapshot(100, 11));
  } });
  await client.enter();
  const command = { action: 'fortify', unit: 'scout' };
  await client.order(command);
  assert.equal(posted.length, 2);
  assert.equal(posted[0], posted[1]);
  assert.deepEqual(JSON.parse(posted[0]), { request: 'test-order-001', season: 2, command });
  assert.equal(client.snapshot.revision, 11);
});

test('a 304 updates the clock without re-rendering the viewport', async () => {
  const client = new KingdomClient({ clock: () => 1_000, fetch: async (path) => path.includes('/session')
    ? response(snapshot(100, 10))
    : new Response(null, { status: 304, headers: { 'X-Asgard-Time': '2000' } }) });
  const initial = await client.enter();
  client.start({ onSnapshot() { assert.fail('The viewport did not change'); } });
  try {
    await client.refresh();
    assert.equal(client.snapshot, initial);
    assert.equal(client.serverNow(), 2_000);
  } finally { client.stop(); }
});

const northern = (focus, revision = 10, season = 2, world = 'public') =>
  ({ ...snapshot(100, revision), season, world, north: { focus } });
const queryOf = path => new URL(path, 'https://test.local').searchParams;

test('opening a distant contact gets an unconditional snapshot and pins the same contact across the map and orders', async () => {
  const calls = [];
  const client = new KingdomClient({ world: 'public', fetch: async path => {
    const query = queryOf(path);
    calls.push(query);
    const data = northern(query.get('north'), path.includes('/order') ? 11 : 10);
    data.region.center = Number(query.get('center') || 100);
    return response(data);
  } });
  await client.enter();
  const drawn = [];
  client.start({ onSnapshot: s => drawn.push(s.north.focus) });
  try {
    client.setNorth('north-1-port');
    await client.refresh();
    assert.equal(calls[1].get('north'), 'north-1-port');
    assert.equal(calls[1].has('revision'), false);
    await client.refresh();
    assert.equal(calls[2].get('revision'), '10');
    client.setViewport(140);
    await client.refresh();
    assert.equal(calls[3].get('north'), 'north-1-port');
    assert.equal(calls[3].has('revision'), false);
    client.setNorth(undefined);
    await client.refresh();
    assert.equal(calls[4].has('north'), false);
    assert.equal(calls[4].has('revision'), false);
    client.setNorth('north-1-iron');
    await client.order({ action: 'north', key: 'north-1-iron/gift' });
    assert.equal(calls[5].get('north'), 'north-1-iron');
    assert.deepEqual(drawn, ['north-1-port', 'north-1-port', null, 'north-1-iron']);
  } finally { client.stop(); }
});

test('out-of-order replies never restore a previous contact, world or season', async () => {
  const stale = Promise.withResolvers();
  let next;
  const client = new KingdomClient({ world: 'public', clock: () => 10_000, fetch: async path => {
    if (path.includes('/session')) {
      assert.equal(queryOf(path).get('north'), 'north-1-iron');
      return response(northern('north-1-iron'));
    }
    return next ?? stale.promise;
  } });
  client.setNorth('north-1-iron');
  await client.enter();
  const errors = [], drawn = [];
  client.start({ onSnapshot: s => drawn.push([s.season, s.north.focus]), onError: e => errors.push(e) });
  try {
    const old = client.refresh();
    client.setNorth('north-1-port');
    stale.resolve(Response.json(northern('north-1-iron', 16), { headers: { 'X-Asgard-Time': '10000000' } }));
    await old;
    assert.equal(client.serverNow(), 10_000);
    for (const data of [northern('north-1-port', 9), northern('north-1-port', 60, 1),
      northern('north-1-iron', 12), northern('north-1-port', 40, 2, 'other')]) {
      next = response(data);
      await client.refresh();
    }
    assert.equal(errors.length, 1);
    assert.deepEqual(drawn, []);
    next = response(northern('north-1-port', 10));
    await client.refresh();
    next = response(northern(null, 1, 3));
    await client.refresh();
    assert.deepEqual(drawn, [[2, 'north-1-port'], [3, null]]);
  } finally { client.stop(); }
});

test('changing worlds while a request is pending does not retry the same order in the next world', async () => {
  const late = Promise.withResolvers();
  const calls = [];
  const client = new KingdomClient({ world: 'public', fetch: async path => {
    calls.push(path);
    return path.includes('/session') ? response(northern(null)) : late.promise;
  } });
  await client.enter();
  const pending = client.order({ action: 'north', key: 'north-1-port/gift' });
  client.stop();
  client.world = 'other';
  late.reject(new TypeError('Connection lost'));
  await assert.rejects(pending, /Connection lost/);
  assert.equal(calls.length, 2);
});
