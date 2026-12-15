import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { provision } from '../crm/access.mjs';
import { HOUR } from '../public/league-map.mjs';
import { expectHTTP, fixture, project } from './fixtures/kingdom-http.mjs';

const publicWorld = 'kingdom-midgard';
const game = (server, verb, world, cookie, body, extra = '') =>
  server.call('/api/kingdom/' + verb + '?world=' + world + extra, body, cookie);
const catalogue = async (server, cookie) => expectHTTP(await server.call('/api/lobby-world/catalogue', undefined, cookie));
const findWorld = (catalogue, id) => catalogue.worlds.find((item) => item.id === id);
const state = async (server, world, cookie) => expectHTTP(await game(server, 'state', world, cookie));
const enter = async (server, world, cookie) => expectHTTP(await game(server, 'session', world, cookie, {}));
const city = (data) => data.cities.find((item) => item.k === data.house.capital);
const scout = (data) => data.companies.find(({ kind, house }) => kind === 'scout' && house === data.house.id);
const order = (server, world, cookie, command, request = randomUUID()) =>
  game(server, 'order', world, cookie, { command, request, season: 1 });
const launch = (title, settings = {}) => ({ title, speed: 1, startsAt: null, admissions: true, request: randomUUID(), ...settings });

function mapSeeds(server, ...worlds) {
  const db = new DatabaseSync(join(server.data, 'world.sqlite'), { readOnly: true });
  try {
    const load = db.prepare('SELECT seed FROM kingdom_public_worlds WHERE id=?');
    return worlds.map((id) => load.get(id).seed);
  } finally {
    db.close();
  }
}

async function staff(server, login, role) {
  const db = new DatabaseSync(join(server.data, 'world.sqlite'));
  try {
    const credentials = await provision(db, login, role);
    const response = await server.crm('/api/login', credentials);
    expectHTTP(response);
    return response.cookie;
  } finally {
    db.close();
  }
}

async function create(server, owner, settings) {
  return expectHTTP(await server.crm('/api/worlds', settings, owner), 201).id;
}

test('online counts follow joined Midgard worlds, deduplicate accounts and expire after two minutes', async (t) => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const owner = await staff(server, 'owner', 'owner');
  const account = await server.account('Фьорд');
  const second = expectHTTP(await server.crm('/api/worlds', launch('Утёс'), owner), 201).id;
  const visitor = (await server.call('/')).cookie;
  const firstBrowser = visitor + '; ' + account;
  const otherBrowser = (await server.call('/lobby')).cookie + '; ' + account;
  const beat = async (area, cookie = firstBrowser) => expectHTTP(await server.call('/api/visit', { area }, cookie), 204);
  const online = async (world) => expectHTTP(await server.crm('/api/world?world=' + world, undefined, owner)).online;
  const summary = async () => expectHTTP(await server.crm('/api/overview', undefined, owner));
  await beat(publicWorld, visitor);
  assert.deepEqual((await summary()).online, { browsers: 1, players: 0 });
  await beat(publicWorld);
  assert.equal((await online(publicWorld)).players, 0, 'not a member');
  await enter(server, publicWorld, account);
  await beat(publicWorld);
  await beat(publicWorld);
  assert.deepEqual(await online(publicWorld), { browsers: 1, players: 1 });
  await enter(server, second, account);
  await beat(second);
  await beat(second, otherBrowser);
  assert.equal((await online(publicWorld)).players, 0);
  assert.deepEqual(await online(second), { browsers: 2, players: 1 });
  assert.deepEqual((await summary()).areas, expectHTTP(await server.crm('/api/online', undefined, owner)));
  expectHTTP(await server.crm('/api/online'), 401);
  await local.advance(119000);
  assert.equal((await online(second)).players, 1);
  await local.advance(1001);
  assert.deepEqual((await summary()).online, { browsers: 0, players: 0 });
  assert.equal((await online(second)).players, 0);
});

test('CRM publishes scheduled and open Midgard worlds, with durable independent RTS orders', async (t) => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const owner = await staff(server, 'owner', 'owner');
  const viewer = await staff(server, 'viewer', 'viewer');
  const firstSettings = launch('Гавань испытаний', { speed: 10 });
  const secondStarts = local.epoch + HOUR;
  const secondSettings = launch('Полярный Берег', { startsAt: secondStarts, admissions: false });
  expectHTTP(await server.crm('/api/worlds', firstSettings), 401);
  expectHTTP(await server.crm('/api/worlds', firstSettings, viewer), 403);
  expectHTTP(await server.crm('/api/worlds', { ...firstSettings, speed: 7 }, owner), 400);
  expectHTTP(await server.crm('/api/worlds', { ...firstSettings, startsAt: local.epoch - HOUR }, owner), 400);
  const first = await create(server, owner, firstSettings);
  const second = await create(server, owner, secondSettings);
  assert.notEqual(first, second);
  const seeds = mapSeeds(server, first, second);
  assert.notEqual(...seeds);
  assert.equal(expectHTTP(await server.crm('/api/worlds', firstSettings, owner)).id, first);
  expectHTTP(await server.crm('/api/worlds', { ...firstSettings, speed: 20 }, owner), 409);
  expectHTTP(await server.crm('/api/worlds', launch('ГАВАНЬ ИСПЫТАНИЙ'), owner), 409);
  const logged = expectHTTP(await server.crm('/api/audit', undefined, viewer));
  assert.equal(logged.rows.filter((row) => row.world === first && row.type === 'launch').length, 1);

  const a = await server.account('Северный-Рубеж');
  const b = await server.account('Белая-Гавань');
  const initial = await catalogue(server, a);
  const firstCard = findWorld(initial, first);
  const secondCard = findWorld(initial, second);
  assert.equal(firstCard.engine, 'kingdom');
  assert.equal(firstCard.play, '/kingdom?mode=shared&world=' + first);
  assert.equal(firstCard.end - firstCard.start, 30 * 24 * HOUR / 10);
  assert.equal(firstCard.accessible, true);
  assert.equal(secondCard.start, secondStarts);
  assert.equal(secondCard.accessible, false);
  assert.ok(initial.upcoming.some(({ id, start, season }) => id === second && start === secondStarts && season === 1));
  const html = expectHTTP(await server.call(firstCard.play, undefined, a));
  assert.match(html, /data-interface="kingdom"/);
  assert.match(html, /id="map-zone"/);
  expectHTTP(await game(server, 'session', second, b, {}), 409);

  const joined = await enter(server, first, a);
  assert.equal(joined.world, first);
  assert.equal(joined.house.id, city(joined).house);
  assert.equal(joined.arrival.protectedUntil - local.epoch, 72 * HOUR / 10);
  const request = randomUUID();
  const build = { action: 'build', city: joined.house.capital, kind: 'granary' };
  const withGranary = expectHTTP(await order(server, first, a, build, request));
  assert.equal(city(withGranary).queue[0].kind, 'granary');
  expectHTTP(await order(server, first, a, { action: 'auto-scout', unit: scout(joined).id, enabled: true }));
  const planned = expectHTTP(await order(server, first, a, { action: 'queue-study-path', kind: 'fortification' }));
  assert.deepEqual(planned.house.progress.studies, ['shieldWall', 'fortification']);
  assert.ok(scout(planned).autoScout);
  assert.equal(planned.house.progress.practice.companies ?? 0, 0);
  const admin = expectHTTP(await server.crm('/api/world?world=' + first, undefined, viewer));
  assert.equal(admin.engine, 'kingdom');
  assert.equal(admin.number, 1);
  assert.ok(admin.players.some(({ name }) => name === 'Северный-Рубеж'));
  assert.equal((await catalogue(server, a)).resume.id, first);
  expectHTTP(await game(server, 'state', first, b), 404);
  expectHTTP(await game(server, 'state', second, a), 404);

  await server.stop('SIGKILL');
  await local.advance(HOUR);
  const current = await local.start({ data: server.data, admin: true });
  const restored = await state(current, first, a);
  assert.deepEqual(mapSeeds(current, first, second), seeds);
  assert.deepEqual(restored.region.tiles[joined.house.capital], joined.region.tiles[joined.house.capital]);
  assert.ok(city(restored).buildings.includes('granary'));
  assert.notEqual(scout(restored).k, scout(joined).k);
  assert.deepEqual(restored.house.progress.studies, ['shieldWall', 'fortification']);
  assert.equal(expectHTTP(await current.crm('/api/worlds', firstSettings, owner)).id, first);
  const replayed = expectHTTP(await order(current, first, a, build, request));
  assert.equal(city(replayed).queue.length, 0);
  assert.deepEqual(replayed.house.stock, restored.house.stock);
  expectHTTP(await game(current, 'session', second, b, {}), 409);
  const action = { world: second, season: 1, confirmed: true, type: 'admissions', before: false, value: true,
    request: randomUUID() };
  expectHTTP(await current.crm('/api/lifecycle', action, viewer), 403);
  expectHTTP(await current.crm('/api/lifecycle', action, owner));
  expectHTTP(await current.crm('/api/lifecycle', action, owner));
  expectHTTP(await current.crm('/api/lifecycle', { ...action, request: randomUUID() }, owner), 409);
  const renamed = { ...action, request: randomUUID(), type: 'rename', before: secondSettings.title, value: 'Полярная гавань' };
  expectHTTP(await current.crm('/api/lifecycle', renamed, owner));
  const other = await enter(current, second, b);
  assert.equal(other.title, renamed.value);
  assert.equal(other.world, second);
  assert.ok(!city(other).buildings.includes('granary'));
  const leaders = async (world) => expectHTTP(await game(current, 'leaders', world));
  assert.deepEqual((await leaders(first)).rows.map(({ name }) => name), ['Северный-Рубеж']);
  assert.deepEqual((await leaders(second)).rows.map(({ name }) => name), ['Белая-Гавань']);
  const unsafe = { ...action, type: 'removeWorld', request: randomUUID() };
  assert.ok((await current.crm('/api/lifecycle', unsafe, owner)).status >= 400);
  assert.equal((await state(current, second, b)).house.id, other.house.id);
  await current.stop();
  const reopened = await local.start({ data: server.data, admin: true });
  assert.equal(findWorld(await catalogue(reopened, b), second).title, renamed.value);
  assert.equal((await state(reopened, second, b)).house.id, other.house.id);
});

test('fast managed seasons keep phase, protection and registration on the same game clock', async (t) => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const owner = await staff(server, 'owner', 'owner');
  const world = await create(server, owner, launch('Сутки в походе', { speed: 60 }));
  const veteran = await server.account('Клан-Сага');
  const newcomer = await server.account('Клан-Олень');
  const finalist = await server.account('Клан-Финал');
  const visitor = await server.account('Клан-Север');
  const joined = await enter(server, world, veteran);
  expectHTTP(await order(server, world, veteran, { action: 'build', city: joined.house.capital, kind: 'granary' }));
  await local.advance(14 * 24 * HOUR / 60);
  const day15 = findWorld(await catalogue(server, newcomer), world).entry;
  assert.equal(day15.day, 15);
  assert.equal(day15.phase, 'advanced');
  const arrival = await enter(server, world, newcomer);
  assert.equal(arrival.cities.length, day15.settlements);
  assert.equal(arrival.companies.length, day15.companies);
  assert.equal(arrival.cities.reduce((sum, item) => sum + item.population, 0), day15.population);
  assert.equal(arrival.house.progress.learned.length, day15.knowledge.length);
  assert.equal(arrival.arrival.protectedUntil - arrival.now, 72 * HOUR / 60);
  assert.equal(arrival.arrival.tradeUntil, arrival.arrival.protectedUntil);
  const trading = await order(server, world, newcomer, { action: 'offer-deal' });
  assert.match(expectHTTP(trading, 400).error, /стартов|защит|клан/iu);
  await local.advance(72 * HOUR / 60);
  const expired = await state(server, world, newcomer);
  assert.equal(expired.arrival.protectedUntil, null);
  assert.equal(expired.arrival.tradeUntil, null);
  await local.advance(4 * 24 * HOUR / 60);
  const day22 = await enter(server, world, finalist);
  assert.equal(day22.arrival.finale, true);
  assert.equal(day22.arrival.protectedUntil, day22.end);
  const ranking = expectHTTP(await game(server, 'leaders', world));
  assert.ok(!ranking.rows.some(({ name }) => name === 'Клан-Финал'));
  await local.advance(4 * 24 * HOUR / 60);
  const day26 = await catalogue(server, visitor);
  const closed = findWorld(day26, world).entry;
  assert.equal(closed.day, 26);
  assert.equal(closed.phase, 'registration');
  expectHTTP(await game(server, 'session', world, visitor, {}), 409);
  assert.equal((await enter(server, world, veteran)).house.id, joined.house.id);
  const upcoming = day26.upcoming.find(({ id }) => id === world);
  assert.equal(upcoming.season, 2);
  const reserved = expectHTTP(await server.call('/api/lobby-world/preregister', { world, season: 2 }, visitor));
  assert.equal(reserved.booked, true);
  await server.stop();
  const restarted = await local.start({ data: server.data });
  assert.ok((await catalogue(restarted, visitor)).upcoming.find(({ id }) => id === world).booked);
  await local.advance(upcoming.start - day26.now);
  const nextSeason = await enter(restarted, world, visitor);
  assert.equal(nextSeason.season, 2);
  assert.equal(nextSeason.started, upcoming.start);
  const postRollover = await catalogue(restarted, visitor);
  const archived = postRollover.archive.find((row) => row.world === world && row.season === 1);
  assert.ok(archived?.rows.some(({ name }) => name === 'Клан-Сага'));
  assert.equal(postRollover.upcoming.find(({ id }) => id === world).booked, false);
});

test('upgrading a real pre-change database preserves League, Midgard and private matches', async (t) => {
  const local = await fixture(t);
  const source = join(local.dir, 'prior');
  const archive = join(local.dir, 'prior.tar');
  const originalData = join(local.dir, 'original');
  const restoredData = join(local.dir, 'restored');
  await mkdir(source);
  execFileSync('git', ['archive', '-o', archive, '8d99237'], { cwd: project });
  execFileSync('tar', ['-xf', archive, '-C', source]);
  const old = await local.start({ source, data: originalData, admin: true });
  const owner = await staff(old, 'owner', 'owner');
  const oldLaunch = { title: 'Старая лига', speed: 1, request: randomUUID() };
  const managedLeague = await create(old, owner, oldLaunch);
  assert.match(managedLeague, /^league-/);
  const a = await old.account('Старая-Пристань');
  const b = await old.account('Старая-Дружина');
  const previousLeague = findWorld(await catalogue(old, a), managedLeague);
  assert.equal(previousLeague.engine, 'league');
  assert.equal(previousLeague.play, '/play?world=' + managedLeague);
  assert.match(expectHTTP(await old.call(previousLeague.play, undefined, a)), /name="asgard-edition" content="season"/);
  const leagueOrder = '/api/season/order?world=' + managedLeague;
  const previousJoin = expectHTTP(await old.call(leagueOrder,
    { season: 1, action: 'join', name: 'Уцелевший дом', request: randomUUID() }, a));
  const previousCity = expectHTTP(await old.call(leagueOrder,
    { season: 1, action: 'found', id: previousJoin.me.units[0].id, request: randomUUID() }, a));
  assert.ok(previousCity.me.cities.length);
  expectHTTP(await game(old, 'session', managedLeague, a, {}), 404);

  const player = await enter(old, publicWorld, a);
  const previousOrder = expectHTTP(await order(old, publicWorld, a, { action: 'build', city: player.house.capital, kind: 'granary' }));
  const room = expectHTTP(await old.call('/api/lobby/create',
    { title: 'Старая арена', hours: 2, rules: { victory: 'fame', economy: 5, events: 'off' } }, a));
  expectHTTP(await old.call('/api/lobby/join', { invite: room.invite }, b));
  for (const playerCookie of [a, b]) expectHTTP(await old.call('/api/lobby/ready', { id: room.id, ready: true }, playerCookie));
  expectHTTP(await old.call('/api/lobby/start', { id: room.id }, a));
  const privateSnapshot = await enter(old, room.id, a);
  await old.stop();

  await mkdir(restoredData);
  await cp(join(originalData, 'releases'), join(restoredData, 'releases'), { recursive: true });
  const backup = new DatabaseSync(join(originalData, 'world.sqlite'));
  try {
    backup.prepare('VACUUM INTO ?').run(join(restoredData, 'world.sqlite'));
  } finally { backup.close(); }
  const current = await local.start({ data: restoredData, admin: true });
  assert.equal(expectHTTP(await current.crm('/api/worlds', oldLaunch, owner)).id, managedLeague);
  const available = await catalogue(current, a);
  assert.equal(available.account.name, 'Старая-Пристань');
  assert.ok(available.active.some(({ id, engine }) => id === managedLeague && engine === 'league'));
  assert.match(expectHTTP(await current.call(previousLeague.play, undefined, a)), /asgard-edition" content="season"/);
  const league = expectHTTP(await current.call('/api/season/state?world=' + managedLeague, undefined, a));
  assert.deepEqual(league.me.cities.map(({ k }) => k), previousCity.me.cities.map(({ k }) => k));
  const midgard = await state(current, publicWorld, a);
  assert.equal(midgard.house.id, previousOrder.house.id);
  assert.deepEqual(city(midgard).queue, city(previousOrder).queue);
  const privateGame = await state(current, room.id, a);
  assert.equal(privateGame.match.mode, privateSnapshot.match.mode);
  assert.equal(privateGame.house.capital, privateSnapshot.house.capital);
  const fresh = await create(current, owner, launch('Мир после обновления'));
  assert.equal((await enter(current, fresh, a)).world, fresh);
  await current.stop();
  const repeated = await local.start({ data: restoredData, admin: true });
  assert.equal((await state(repeated, fresh, a)).world, fresh);
  assert.equal((await state(repeated, publicWorld, a)).house.id, midgard.house.id);
  const db = new DatabaseSync(join(restoredData, 'world.sqlite'), { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally { db.close(); }
});
