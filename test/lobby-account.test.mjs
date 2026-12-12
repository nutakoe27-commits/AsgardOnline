import test from 'node:test';
import assert from 'node:assert/strict';
import { around, HOUR, PERIOD } from '../public/league-map.mjs';
import { kingdomOrder, kingdomTick, kingdomMarch } from '../public/kingdom-engine.mjs';
import { kingdomLessons, lessonObjective, newKingdomLesson } from '../public/live-lobby-training.mjs';
import { expectHTTP, fixture } from './fixtures/kingdom-http.mjs';

const endpoint = '/api/lobby-account/';

test('live archive, rankings, privacy and cosmetics survive a server restart', async (t) => {
  const box = await fixture(t);
  let server = await box.start();
  const alice = await server.account('SagaPlayer');
  const bob = await server.account('SagaObserver');
  const start = await server.enter(alice);
  const own = async (kind = 'profile') => expectHTTP(await server.call(endpoint + kind, undefined, alice));
  const other = async (kind) => server.call(endpoint + kind, undefined, bob);
  const send = async (kind, body, code = 200) => expectHTTP(await server.call(endpoint + kind, body, alice), code);

  const first = await own();
  assert.equal(first.name, 'SagaPlayer');
  assert.equal(first.achievements.find(({ id }) => id === 'first-village').earned, false);
  assert.equal(first.archive.length, 0);
  assert.ok((await own('cosmetics')).some((item) => item.id === 'raven-crest' && item.owned));
  await send('cosmetics', { action: 'claim', item: 'season-seal' }, 409);
  await send('cosmetics', { action: 'equip', item: 'raven-crest' });

  const mine = around(start.house.capital, 3).find((k) => start.region.tiles[k]?.resource === 'Iron');
  assert.ok(mine);
  await server.order(alice, { action: 'develop', kind: 'mine', city: start.house.capital, k: mine });
  await box.advance(8 * HOUR);
  const portfolio = await own();
  assert.ok(portfolio.stats.produced?.iron > 0);
  const ranks = expectHTTP(await other('rankings?world=kingdom-midgard&season=1&metric=glory&period=30'));
  assert.ok(ranks.rows.some((rank) => rank.profile === first.player && rank.score > 0));
  const warrior = expectHTTP(await other('rankings?world=kingdom-midgard&season=1&metric=war&period=30'));
  assert.equal(warrior.rows.length, 0);
  const publicCard = expectHTTP(await other('public?id=' + first.player));
  assert.equal(publicCard.cosmetics.emblems.id, 'raven-crest');
  assert.equal(publicCard.archive, undefined);
  assert.equal(publicCard.preferences, undefined);

  await send('settings', { visibility: 'private', locale: 'en-GB', construction: 'false' });
  assert.equal((await own('settings')).construction, false);
  expectHTTP(await other('public?id=' + first.player), 404);
  assert.ok(expectHTTP(await other('rankings?metric=glory')).rows.some(({ name, profile }) => name === start.cities[0].name && profile === null));
  await box.advance(PERIOD);
  const closed = await own();
  assert.ok(closed.archive.some(({ world, season, place, map, stats, events }) =>
    world === 'kingdom-midgard' && season === 1 && place === 1 && map.capital === start.house.capital &&
    map.tiles.some((tile) => tile.k === mine) && stats.produced.iron > 0 && events.some((event) => event.kind === 'completion')));
  await send('cosmetics', { action: 'claim', item: 'season-seal' });
  await send('cosmetics', { action: 'claim', item: 'season-seal' });
  await send('cosmetics', { action: 'equip', item: 'season-seal' });
  await server.stop();
  server = await box.start();
  const reopened = await own();
  assert.equal(reopened.archive.length, closed.archive.length);
  assert.equal(reopened.preferences.visibility, 'private');
  assert.equal(reopened.cosmetics.seasonal.id, 'season-seal');
  assert.equal(reopened.collection.filter(({ id }) => id === 'season-seal').length, 1);
});

test('password change and finishing other sessions keep only the current authenticated session', async (t) => {
  const box = await fixture(t);
  const server = await box.start();
  const original = await server.account('DrakkarPlayer');
  const second = await server.account('DrakkarPlayer', 'login');
  const endpoint = '/api/lobby-account/security';
  assert.equal(expectHTTP(await server.call(endpoint, undefined, second)).sessions, 2);
  assert.equal(expectHTTP(await server.call(endpoint, { action: 'revoke' }, second)).sessions, 1);
  expectHTTP(await server.call(endpoint, undefined, original), 401);
  expectHTTP(await server.call(endpoint, { action: 'password', previous: 'wrong-password', next: 'new passphrase 482' }, second), 401);
  expectHTTP(await server.call(endpoint, { action: 'password', previous: 'temporary local account 73', next: 'new passphrase 482' }, second));
  assert.equal(expectHTTP(await server.call(endpoint, undefined, second)).sessions, 1);
  expectHTTP(await server.call('/api/account/login', { name: 'DrakkarPlayer', password: 'temporary local account 73' }), 401);
  expectHTTP(await server.call('/api/account/login', { name: 'DrakkarPlayer', password: 'new passphrase 482' }));
});

test('all eight training scenes complete using the same game orders as Midgard', () => {
  const step = (world, hours = 1) => {
    for (let i = 0; i < hours; i++) kingdomTick(world);
  };
  for (const id of Object.keys(kingdomLessons)) {
    const world = newKingdomLesson(id);
    const house = world.houses.raven;
    const { unit, target } = world.lesson;
    const city = house.capital;
    const order = (command) => kingdomOrder(world, house.id, command);
    assert.ok(!lessonObjective(world, house).done, id);
    switch (id) {
    case 'settlement': order({ action:'develop', city, kind:'settlement', k: target }); step(world, 8); break;
    case 'economy': order({ action:'develop', city, kind:'mine', k: target }); step(world, 6); break;
    case 'territory':
      order({ action:'auto-scout', unit, enabled:true });
      for (let pulse = 0; pulse < 20; pulse++) { world.pulse = pulse; kingdomMarch(world); }
      break;
    case 'army': order({ action:'recruit', city, kind:'levy' }); step(world, 5); break;
    case 'battle':
      order({ action:'attack', unit, target:Object.values(world.companies).find(({ kind }) => kind === 'raiders').id });
      kingdomMarch(world);
      break;
    case 'sailing': order({ action:'expedition', unit, k:target }); break;
    case 'trade':
      order({ action:'buy', id:Object.keys(world.trade.offers)[0] });
      order({ action:'offer-deal', buyer:world.trainingTrader, material:'timber', amount:12, wanted:'stone', receiving:5 });
      step(world, 4);
      break;
    case 'faith': order({ action:'ritual', kind:'freyr' }); break;
    }
    assert.ok(lessonObjective(world, house).done, id);
  }
});
