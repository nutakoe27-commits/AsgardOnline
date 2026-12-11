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
