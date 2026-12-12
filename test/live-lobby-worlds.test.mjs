import assert from 'node:assert/strict';
import test from 'node:test';
import { HOUR, PERIOD, col, row, tile } from '../public/league-map.mjs';
import { expectHTTP, fixture } from './fixtures/kingdom-http.mjs';

const north = 'kingdom-north';
const midgard = 'kingdom-midgard';
const endpoint = (kind, world) => '/api/kingdom/' + kind + '?world=' + world;
const catalogue = async (server, cookie) => expectHTTP(await server.call('/api/lobby-world/catalogue', undefined, cookie));

test('last visited world, construction orders and resources stay independent across accounts and restart', async (t) => {
  const local = await fixture(t);
  let server = await local.start();
  let cookie = await server.account('Вестник-Торгов');
  const visitor = await server.account('Второй-Вестник');
  const guest = await catalogue(server);
  assert.equal(guest.account, null);
  assert.equal(guest.worlds.filter(({ engine }) => engine === 'kingdom').length, 2);
  assert.equal((await catalogue(server, cookie)).resume, null);

  const first = await server.enter(cookie);
  await local.advance(1);
  const second = expectHTTP(await server.call(endpoint('session', north), {}, cookie));
  const secondStart = await catalogue(server, cookie);
  assert.deepEqual(secondStart.active.map(({ id }) => id), [north, midgard]);
  assert.match(secondStart.resume.play, /world=kingdom-north/);
  assert.equal(secondStart.resume.player.title, 'Хёвдинг');
  assert.equal(secondStart.upcoming[1].end - secondStart.upcoming[1].start, PERIOD / 10);
  expectHTTP(await server.call(endpoint('state', north), undefined, visitor), 404);

  const k = first.house.capital;
  const command = { action: 'develop', city: k, k: tile(col(k) + 1, row(k)), kind: 'mine' };
  const token = 'same-order-per-world';
  const paid = expectHTTP(await server.call(endpoint('order', midgard), { request: token, season: 1, command }, cookie));
  assert.equal(paid.house.stock.timber, 80);
  const currentNorth = expectHTTP(await server.call(endpoint('state', north), undefined, cookie));
  assert.deepEqual(currentNorth.house.stock, second.house.stock);
  assert.deepEqual(currentNorth.cities[0].queue, []);
  const paidNorth = expectHTTP(await server.call(endpoint('order', north), { request: token, season: 1, command }, cookie));
  assert.equal(paidNorth.house.stock.timber, 80);
  assert.equal(paidNorth.cities[0].queue.length, 1);
  assert.equal((await catalogue(server, cookie)).resume.player.orders[0].label, 'Железная шахта');

  await server.stop();
  await local.advance(HOUR / 2);
  server = await local.start();
  cookie = await server.account('Вестник-Торгов', 'login');
  const after = await catalogue(server, cookie);
  assert.equal(after.resume.id,north);
  assert.ok(after.resume.player.completions.some(({ text, canLocate }) => canLocate && text.includes('Железная шахта')));
  assert.equal((await server.state(cookie)).cities[0].queue[0].label, 'Железная шахта');
});

test('server preregistration survives restart and the accelerated season publishes the actual saga', async (t) => {
  const local = await fixture(t);
  let server = await local.start();
  const cookie = await server.account('Ярл-из-Пристани');
  const data = await catalogue(server, cookie);
  const coming = data.upcoming.find(({ id }) => id === north);
  assert.equal(coming.season, 2);
  const reserve = '/api/lobby-world/preregister';
  const input = { world: north, season: coming.season };
  expectHTTP(await server.call(reserve, input, cookie));
  expectHTTP(await server.call(reserve, input, cookie));
  assert.equal((await catalogue(server, cookie)).upcoming.find(({ id }) => id === north).count, 1);
  expectHTTP(await server.call(reserve, { ...input, season: 1 }, cookie), 409);
  expectHTTP(await server.call(reserve, input), 401);
  expectHTTP(await server.call(endpoint('session', north), {}, cookie));

  await server.stop();
  await local.advance(PERIOD / 10 + HOUR);
  server = await local.start();
  const next = expectHTTP(await server.call(endpoint('session', north), {}, cookie));
  assert.equal(next.season, 2);
  const archived = (await catalogue(server, cookie)).archive.find(({ world, season }) => world === north && season === 1);
  assert.equal(archived.rows[0].name, 'Ярл-из-Пристани');
  assert.equal(archived.count, 1);
  const [saga] = expectHTTP(await server.call(endpoint('archive', north), undefined, cookie));
  assert.equal(saga.place, 1);
  assert.equal(saga.map.cities[0].name, 'Ярл-из-Пристани');
  assert.ok(saga.map.tiles.length > 10);
  assert.equal(saga.world, north);
  expectHTTP(await server.call(endpoint('order', north), { request: 'obsolete-season-order', season: 1,
    command: { action: 'learn', kind: 'assembly' } }, cookie), 409);
});
