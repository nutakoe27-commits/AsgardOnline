import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { HOUR, MAX_WAYPOINTS, PERIOD, col, distance, river, row, tile } from '../public/league-map.mjs';
import { newKingdomWorld } from '../public/kingdom-engine.mjs';
import { atlasRoute } from '../public/kingdom-map.mjs';
import { expectHTTP, fixture, project, viewport } from './fixtures/kingdom-http.mjs';

const ownCompany = (state) => state.companies.find((unit) => unit.house === state.house.id);
const hometown = (state) => state.cities.find((city) => city.k === state.house.capital);
const classic = '?world=classic';
const atlasSeed = 571;

async function fixedAtlas(local) {
  const data = join(local.dir, 'data');
  await mkdir(data);
  // Only geography is seeded. Accounts, houses, assets and orders enter via HTTP.
  const db = new DatabaseSync(join(data, 'world.sqlite'));
  try {
    db.exec('CREATE TABLE kingdom_checkpoint (id INTEGER PRIMARY KEY CHECK(id=1), started INTEGER NOT NULL, state TEXT NOT NULL)');
    db.prepare('INSERT INTO kingdom_checkpoint VALUES(1,?,?)')
      .run(local.epoch, JSON.stringify(newKingdomWorld(atlasSeed, PERIOD / HOUR / 4)));
  } finally {
    db.close();
  }
  return local.start({ data });
}

async function marchAlong(server, local, cookie, unit, path, pulse) {
  assert.ok(path.length);
  for (let cursor = 0; cursor < path.length; cursor += MAX_WAYPOINTS) {
    const legs = path.slice(cursor, cursor + MAX_WAYPOINTS);
    await server.order(cookie, { action: 'march', unit, path: legs }, { region: viewport(legs[0]) });
    // Neither house has constructed roads or hostile fortifications along these routes.
    const fords = legs.filter((k) => river(k, atlasSeed));
    await local.advance(pulse * (legs.length + fords.length));
    const moved = await server.state(cookie, viewport(legs.at(-1)));
    assert.equal(ownCompany(moved).k, legs.at(-1));
    assert.equal(ownCompany(moved).orders.length, 0);
  }
}

async function archiveSource(revision, dir) {
  const source = join(dir, revision);
  const archive = join(dir, `${revision}.tar`);
  await mkdir(source);
  execFileSync('git', ['archive', '-o', archive, revision], { cwd: project });
  execFileSync('tar', ['-xf', archive, '-C', source]);
  return source;
}

function hasRevision(revision) {
  try {
    execFileSync('git', ['cat-file', '-e', `${revision}^{commit}`], { cwd: project, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

test('classic installations retain accounts, existing characters and classic cities; kingdom can coexist', {
  skip: !hasRevision('be28394') && 'The legacy project revision is required from the Git history.',
}, async (t) => {
  const local = await fixture(t);
  const legacySource = await archiveSource('be28394', local.dir);
  const legacy = await local.start({ source: legacySource, data: join(local.dir, 'legacy-db') });
  const cookie = await legacy.account('Old_House');
  const request = (prefix) => `${prefix}-${randomUUID()}`;
  const joined = expectHTTP(await legacy.call(`/api/season/order${classic}`,
    { season: 1, action: 'join', request: request('join'), name: 'Old capital' }, cookie));
  expectHTTP(await legacy.call(`/api/season/order${classic}`,
    { season: 1, action: 'found', request: request('found'), id: joined.me.units[0].id }, cookie));
  const saved = expectHTTP(await legacy.call(`/api/season/state${classic}`, undefined, cookie));
  const profile = expectHTTP(await legacy.call('/api/account/profile', undefined, cookie));
  assert.ok(saved.me.cities.length);
  await legacy.stop();

  const data = join(local.dir, 'migrated-db');
  await cp(legacy.data, data, { recursive: true });
  const current = await local.start({ data });
  const preserved = expectHTTP(await current.call(`/api/season/state${classic}`, undefined, cookie));
  assert.equal(preserved.me.home, saved.me.home);
  assert.deepEqual(preserved.me.cities, saved.me.cities);
  const login = await current.account('Old_House', 'login');
  const migratedProfile = expectHTTP(await current.call('/api/account/profile', undefined, login));
  assert.ok(profile.worlds.classic);
  assert.deepEqual(migratedProfile.worlds.classic, profile.worlds.classic);
  assert.equal((await current.enter(login)).cities[0].name, 'Old_House');
  const afterEntry = expectHTTP(await current.call(`/api/season/state${classic}`, undefined, login));
  assert.deepEqual(afterEntry.me.cities, saved.me.cities);
});

test('existing kingdom checkpoints preserve orders and reject conflicting replays after abrupt restart', {
  skip: !hasRevision('903aafa') && 'The previous kingdom project revision is required from the Git history.',
}, async (t) => {
  const local = await fixture(t);
  const source = await archiveSource('903aafa', local.dir);
  const legacy = await local.start({ source, data: join(local.dir, 'legacy-kingdom-db') });
  const cookie = await legacy.account('Legacy_Kingdom');
  const first = await legacy.enter(cookie);
  const command = { action: 'workers', city: first.house.capital, job: 'craft', count: 2 };
  const request = randomUUID();
  await legacy.order(cookie, command, { request });
  const mine = tile(col(first.house.capital) + 1, row(first.house.capital));
  const scout = ownCompany(first);
  const saved = await legacy.order(cookie, { action: 'march', unit: scout.id, k: mine });
  assert.equal(ownCompany(saved).orders.length, 1);
  await legacy.stop();

  const data = join(local.dir, 'migrated-kingdom-db');
  await cp(legacy.data, data, { recursive: true });
  let server = await local.start({ data });
  const region = viewport(saved.house.capital);
  const migrated = await server.state(cookie, region);
  assert.equal(migrated.house.id, first.house.id);
  assert.deepEqual(migrated.house.stock, saved.house.stock);
  assert.equal(hometown(migrated).workers.craft, 2);
  assert.deepEqual(ownCompany(migrated).orders, ownCompany(saved).orders);
  assert.equal((await server.order(cookie, command, { request, region })).revision, migrated.revision);
  const rival = { action: 'workers', city: first.house.capital, job: 'craft', count: 3 };
  expectHTTP(await server.call(`/api/kingdom/order${region}`, { season: 1, request, command: rival }, cookie), 409);

  const projectOrder = { action: 'develop', city: first.house.capital, k: mine, kind: 'mine' };
  const projectId = randomUUID();
  const once = await server.order(cookie, projectOrder, { request: projectId, region });
  assert.equal(hometown(once).queue.length, 1);
  await server.stop('SIGKILL');
  server = await local.start({ data });
  const replays = await Promise.all(Array.from({ length: 10 }, () =>
    server.order(cookie, projectOrder, { request: projectId, region })));
  for (const replay of replays) {
    assert.equal(hometown(replay).queue.length, 1);
    assert.deepEqual(replay.house.stock, once.house.stock);
    assert.equal(replay.revision, once.revision);
  }
  const afterRestart = await server.state(cookie, region);
  assert.equal(afterRestart.pulse, migrated.pulse);
  assert.deepEqual(ownCompany(afterRestart).orders, ownCompany(saved).orders);
  await local.advance(migrated.pulseMilliseconds);
  assert.equal(ownCompany(await server.state(cookie, region)).k, mine);
});

test('real accounts produce, sell, purchase once and pay both sides of the exchange', async (t) => {
  const local = await fixture(t);
  let server = await fixedAtlas(local);
  const sellers = await Promise.all(['Timber_Trader', 'Trading_Partner', 'Rival_Buyer'].map((name) => server.account(name)));
  const capitals = [];
  for (const cookie of sellers) capitals.push(await server.enter(cookie));
  const [seller, buyer, rival] = sellers;
  const [first, second, third] = capitals;
  const city = first.house.capital;
  const iron = tile(col(city) + 1, row(city));
  const initialIron = first.house.stock.iron;
  await server.order(seller, { action: 'develop', city, k: iron, kind: 'mine' });
  await Promise.all(sellers.map((cookie, index) => server.order(cookie,
    { action: 'workers', city: capitals[index].house.capital, job: 'craft', count: 3 })));
  await local.advance(HOUR * 4);
  await Promise.all(sellers.map((cookie) => server.order(cookie, { action: 'learn', kind: 'logistics' })));
  await Promise.all(sellers.map((cookie, index) => server.order(cookie,
    { action: 'build', city: capitals[index].house.capital, kind: 'market' })));
  await local.advance(HOUR * 68); // The first four hours have already elapsed.
  const regional = (capital) => viewport(capital.house.capital);
  const [beforeSale, beforeBuy, beforeRivalBuy] = await Promise.all([
    server.state(seller, regional(first)), server.state(buyer, regional(second)), server.state(rival, regional(third)),
  ]);
  assert.ok(beforeSale.outposts.some((plot) => plot.k === iron && plot.kind === 'mine'));
  assert.ok(beforeSale.house.stock.iron > initialIron);
  for (const state of [beforeSale, beforeBuy, beforeRivalBuy]) {
    assert.ok(hometown(state).buildings.includes('market'));
    assert.ok(state.house.progress.deeds.some(({ deed }) => deed === 'first-market'));
  }

  const listed = await server.order(seller, { action: 'sell', material: 'timber', amount: 10, price: 20 });
  assert.equal(listed.house.stock.timber, beforeSale.house.stock.timber - 10);
  const offer = listed.trade.offers.find((item) => item.own);
  assert.ok(offer);
  const purchases = await Promise.all([buyer, rival].map((cookie) => server.call('/api/kingdom/order', {
    season: 1, request: randomUUID(), command: { action: 'buy', id: offer.id },
  }, cookie)));
  assert.equal(purchases.filter((response) => response.status === 200).length, 1);
  assert.equal(purchases.filter((response) => response.status === 400 && /закрыто/.test(response.data.error)).length, 1);
  const after = await server.state(seller, regional(first));
  assert.equal(after.house.stock.silver, beforeSale.house.stock.silver + 20);
  assert.ok(!after.trade.offers.some((item) => item.id === offer.id));
  const winner = purchases.findIndex((response) => response.status === 200);
  const buyerBefore = [beforeBuy, beforeRivalBuy][winner];
  assert.equal(purchases[winner].data.house.stock.timber, buyerBefore.house.stock.timber + 10);
  assert.equal(purchases[winner].data.house.stock.silver, buyerBefore.house.stock.silver - 20);

  const scout = ownCompany(second);
  const path = atlasRoute({ seed: atlasSeed }, scout.k, city).slice(0, -2);
  const pulse = second.pulseMilliseconds;
  const fordIndex = path.findIndex((k) => river(k, atlasSeed));
  assert.ok(fordIndex > 0);
  await marchAlong(server, local, buyer, scout.id, path.slice(0, fordIndex), pulse);
  const ford = path[fordIndex];
  const region = viewport(ford);
  await server.order(buyer, { action: 'march', unit: scout.id, k: ford }, { region });
  await local.advance(pulse);
  const crossing = ownCompany(await server.state(buyer, region));
  assert.equal(crossing.k, path[fordIndex - 1]);
  assert.equal(crossing.orders[0].left, 1);
  await local.advance(pulse);
  const crossed = ownCompany(await server.state(buyer, region));
  assert.equal(crossed.k, ford);
  assert.equal(crossed.orders.length, 0);
  await marchAlong(server, local, buyer, scout.id, path.slice(fordIndex + 1), pulse);
  const outbound = await server.order(buyer, { action: 'offer-deal', buyer: first.house.id,
    material: 'timber', amount: 25, wanted: 'stone', receiving: 10 });
  const id = outbound.trade.contracts[0].id;
  const agreed = await server.order(seller, { action: 'accept-deal', id });
  assert.equal(agreed.trade.contracts[0].state, 'waiting');
  await local.advance(HOUR);
  const underway = await server.state(buyer);
  const caravan = underway.trade.contracts[0];
  assert.equal(caravan.state, 'travel');
  assert.ok(caravan.cargo.path.length > 10);
  const data = server.data;
  await server.stop('SIGKILL');
  server = await local.start({ data });
  assert.deepEqual((await server.state(buyer)).trade.contracts[0], caravan);
  await local.advance(HOUR * (caravan.cargo.path.length + 1));
  const delivered = await Promise.all([server.state(buyer), server.state(seller)]);
  for (const state of delivered) {
    assert.ok(!state.trade.contracts.some((item) => item.id === id));
    assert.ok(state.house.progress.deeds.some(({ deed }) => deed.startsWith('trade-route-')));
    assert.ok(state.house.events.some(({ kind, text }) => kind === 'trade' && text.includes('Доставлена поставка')));
  }
});

test('construction and march commit with disconnected players and a new house can enter the active season', async (t) => {
  const local = await fixture(t);
  const server = await local.start();
  const cookie = await server.account('Offline_Capital');
  const state = await server.enter(cookie);
  const city = state.house.capital;
  const scout = ownCompany(state);
  const mine = tile(col(city) + 1, row(city));
  await server.order(cookie, { action: 'develop', city, k: mine, kind: 'mine' });
  await server.order(cookie, { action: 'march', unit: scout.id, k: mine });
  await server.order(cookie, { action: 'queue-task', unit: scout.id, kind: 'supply' });
  await server.order(cookie, { action: 'queue-task', unit: scout.id, kind: 'fortify' });
  const plan = await server.order(cookie, { action: 'queue-task', unit: scout.id, kind: 'wait', pulses: 2 });
  assert.deepEqual(ownCompany(plan).orders.map(({ action }) => action), ['march', 'supply', 'fortify', 'wait']);
  server.disconnect();
  await local.advance(HOUR * 4);

  // Read SQLite independently, while every HTTP client is disconnected, so a
  // later HTTP read cannot mask a missing maintenance timer on the server.
  const db = new DatabaseSync(join(server.data, 'world.sqlite'), { readOnly: true });
  let saved;
  try {
    const checkpoint = db.prepare('SELECT state FROM kingdom_checkpoint WHERE id=1');
    const deadline = performance.now() + 8500;
    do {
      saved = JSON.parse(checkpoint.get().state);
      if (saved.tick >= 4) break;
      await sleep(100);
    } while (performance.now() < deadline);
  } finally {
    db.close();
  }
  assert.equal(saved.tick, 4);
  assert.equal(saved.outposts[mine].kind, 'mine');
  assert.equal(saved.companies[scout.id].k, mine);
  assert.equal(saved.companies[scout.id].fortified, true);
  assert.equal(saved.companies[scout.id].orders.length, 0);
  assert.equal(saved.cities[city].queue.length, 0);

  const lateCookie = await server.account('Late_Landing');
  const late = await server.enter(lateCookie);
  assert.equal(late.season, state.season);
  assert.equal(late.tick, 4);
  assert.notEqual(late.house.capital, city);
  const returned = await server.state(cookie, viewport(city));
  assert.equal(ownCompany(returned).k, mine);
  assert.ok(returned.outposts.some(({ k, kind }) => k === mine && kind === 'mine'));
});

test('regional fog protects rival movements; simultaneous scouts, mine occupation, battle and truce use normal orders', async (t) => {
  const local = await fixture(t);
  const server = await fixedAtlas(local);
  const homeCookie = await server.account('Northern_Keep');
  const rivalCookie = await server.account('Iron_Fleet');
  const home = await server.enter(homeCookie);
  const rival = await server.enter(rivalCookie);
  const capital = home.house.capital;
  const mine = tile(col(capital) + 1, row(capital));
  const ownScout = ownCompany(home);
  const rivalScout = ownCompany(rival);
  assert.equal(distance(mine, capital), 1);
  const homeRegion = viewport(capital);
  const concealed = await server.state(rivalCookie, homeRegion);
  assert.ok(!concealed.region.known.includes(capital));
  assert.ok(!concealed.region.visible.includes(capital));
  assert.ok(!concealed.cities.some((city) => city.k === capital));
  assert.ok(concealed.cities.some((city) => city.k === rival.house.capital));
  assert.ok(!concealed.companies.some((unit) => unit.id === ownScout.id));
  assert.ok(!Object.hasOwn(concealed.region.claims, capital));
  assert.ok(!Object.hasOwn(concealed.region.tiles, capital));
  assert.ok(!Object.hasOwn(concealed, 'seed'));
  expectHTTP(await server.call(`/api/kingdom/state${homeRegion}`), 401);
  const cached = await server.call(`/api/kingdom/state${viewport(capital, 8, concealed.revision)}`, undefined, rivalCookie);
  expectHTTP(cached, 304);
  assert.equal(cached.serverTime, local.epoch);
  expectHTTP(await server.call(`/api/kingdom/state${viewport(capital, 99)}`, undefined, rivalCookie), 400);
  const inspectCapital = () => server.call(`/api/kingdom/inspect?tile=${capital}`, undefined, rivalCookie);
  expectHTTP(await inspectCapital(), 404);

  await server.order(homeCookie, { action: 'develop', city: capital, k: mine, kind: 'mine' });
  await local.advance(HOUR * 3);
  const developed = await server.state(homeCookie, homeRegion);
  assert.ok(developed.forecast.production.iron > 0);
  assert.ok(developed.outposts.some((post) => post.k === mine));
  const pulse = developed.pulseMilliseconds;
  assert.ok(pulse > 0 && pulse < HOUR);

  const route = atlasRoute({ seed: atlasSeed }, rivalScout.k, mine, { blocked: (k) => k === capital });
  assert.ok(route.length > MAX_WAYPOINTS);
  const approach = route.slice(0, -1);
  await marchAlong(server, local, rivalCookie, rivalScout.id, approach, pulse);
  const contact = await server.state(rivalCookie, homeRegion);
  assert.ok(contact.region.visible.includes(capital));
  assert.ok(contact.cities.some((city) => city.k === capital && city.foreign && !city.queue && !city.workers));
  assert.ok(contact.contacts.some(({ id }) => id === home.house.id));
  assert.ok(contact.house.progress.mastery.sailing >= 7);
  const specialized = await server.order(rivalCookie, { action: 'mastery', kind: 'pilots' });
  assert.deepEqual(specialized.house.progress.specializations, ['pilots']);
  const seen = expectHTTP(await inspectCapital());
  assert.equal(seen.rights, 'foreign');

  const retreat = approach.slice(-5, -1).reverse();
  await marchAlong(server, local, rivalCookie, rivalScout.id, retreat, pulse);
  const remembered = await server.state(rivalCookie, homeRegion);
  assert.ok(remembered.region.known.includes(capital));
  assert.ok(!remembered.region.visible.includes(capital));
  assert.ok(!remembered.cities.some((city) => city.k === capital));
  assert.equal(remembered.region.tiles[capital].ground, seen.ground);
  assert.equal(expectHTTP(await inspectCapital()).rights, null);
  const returnPath = approach.slice(-4);
  await marchAlong(server, local, rivalCookie, rivalScout.id, returnPath, pulse);

  const march = (cookie, unit, k) => server.order(cookie, { action: 'march', unit, k }, { region: homeRegion });
  await Promise.all([march(homeCookie, ownScout.id, mine), march(rivalCookie, rivalScout.id, mine)]);
  await local.advance(pulse);
  let [homeAfterRace, rivalAfterRace] = await Promise.all([
    server.state(homeCookie, homeRegion), server.state(rivalCookie, homeRegion),
  ]);
  const contenders = [ownCompany(homeAfterRace), ownCompany(rivalAfterRace)];
  assert.equal(contenders.filter((unit) => unit.k === mine).length, 1);
  const loser = contenders[0].k === mine ? rivalAfterRace : homeAfterRace;
  assert.ok(loser.house.events.some((event) => event.kind === 'blocked'));
  if (contenders[0].k === mine) {
    await march(homeCookie, ownScout.id, capital);
    await local.advance(pulse);
    await server.state(homeCookie, homeRegion);
    await march(rivalCookie, rivalScout.id, mine);
    await local.advance(pulse);
    rivalAfterRace = await server.state(rivalCookie, homeRegion);
  }
  assert.equal(ownCompany(rivalAfterRace).k, mine);

  const protectedWar = await server.call('/api/kingdom/order', {
    season: contact.season, request: randomUUID(), command: { action: 'war', target: home.house.id },
  }, rivalCookie);
  assert.match(expectHTTP(protectedWar, 400).error, /под защитой/);
  await server.order(rivalCookie, { action: 'renounce-protection' });
  await server.order(homeCookie, { action: 'renounce-protection' });
  const wartime = await server.order(rivalCookie, { action: 'war', target: home.house.id });
  assert.ok(wartime.contacts.some(({ id, atWar }) => id === home.house.id && atWar));
  await server.order(rivalCookie, { action: 'occupy', unit: rivalScout.id });
  const occupied = await server.state(homeCookie, homeRegion);
  assert.equal(occupied.outposts.find((post) => post.k === mine).occupiedBy, rival.house.id);
  assert.equal(occupied.forecast.production.iron, 0);
  await server.order(rivalCookie, { action: 'fortify', unit: rivalScout.id });
  const preview = expectHTTP(await server.call(`/api/kingdom/preview?unit=${ownScout.id}&target=${rivalScout.id}`, undefined, homeCookie));
  assert.ok(preview.factors.some(({ label }) => label === 'Укреплённая позиция'));
  await server.order(homeCookie, { action: 'attack', unit: ownScout.id, target: rivalScout.id });
  await local.advance(pulse);
  const [battle, defence] = await Promise.all([server.state(homeCookie, homeRegion), server.state(rivalCookie, homeRegion)]);
  assert.ok(battle.house.events.some((event) => event.kind === 'battle'));
  const losses = rivalScout.people - (ownCompany(defence)?.people ?? 0);
  assert.ok(losses >= preview.defender[0] && losses <= preview.defender[1]);

  await server.order(homeCookie, { action: 'offer-truce', target: rival.house.id });
  await server.order(rivalCookie, { action: 'accept-truce', target: home.house.id });
  const peace = await server.state(homeCookie, homeRegion);
  assert.ok(peace.contacts.every(({ atWar }) => !atWar));
  assert.equal(peace.outposts.find((post) => post.k === mine).occupiedBy, undefined);
});
