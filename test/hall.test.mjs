import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { seasonService } from '../league-store.mjs';
import { hallStore } from '../hall-store.mjs';
import { HOUR, PERIOD, STEP, neighbours } from '../public/league-map.mjs';

test('worlds advance independently, private clocks start together and scores stay final across restart', () => {
  const db = new DatabaseSync(':memory:');
  let time = Date.UTC(2026, 11, 6);
  const clock = () => time;
  const init = () => hallStore(db, seasonService(db, clock, ''), clock);
  let hall = init();
  for (const id of ['sven', 'ivar', 'helga'])
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(id, id, id, '', '');
  const waiting = hall.lobby('create', 'sven', { title: 'Сбор', hours: 1 });
  hall.lobby('join', 'ivar', { invite: waiting.invite });
  hall.lobby('leave', 'sven', { id: waiting.id });
  assert.equal(hall.directory('ivar').rooms[0].host, true);
  hall.lobby('leave', 'ivar', { id: waiting.id });
  assert.throws(() => hall.lobby('join', 'sven', { invite: waiting.invite }), /не найдено/);
  const joinWorld = (name) => ({ action: 'join', name, season: 1, request: 'join-world' });
  hall.realm('classic', 'sven').order('sven', joinWorld('Зал'));
  const swift = hall.realm('swift', 'sven');
  assert.equal(swift.view('sven').me, null);
  const fast = swift.order('sven', joinWorld('Другой зал'));
  const u = fast.me.units[1],
    k = neighbours(u.k)[0];
  swift.order('sven', { action: 'move', season: 1, request: 'fast-march', id: u.id, k });
  time += STEP / 10 - 1;
  assert.equal(swift.view('sven').me.units[1].k, u.k);
  time++;
  assert.equal(swift.view('sven').me.units[1].k, k);
  assert.equal(hall.realm('classic', 'sven').view('sven').me.units[1].k, u.k);
  assert.equal(fast.season.realEnd - fast.season.realStart, PERIOD / 10);
  for (const hours of [1, 2, 3]) {
    const room = hall.lobby('create', 'sven', { title: 'Собрание', hours });
    assert.throws(() => hall.lobby('start', 'sven', { id: room.id }), /одного друга/);
    hall.lobby('join', 'ivar', { invite: room.invite });
    assert.equal(hall.lobby('join', 'ivar', { invite: room.invite }).members.length, 2);
    assert.throws(() => hall.realm(room.id, 'ivar'), /не начал/);
    assert.throws(() => hall.lobby('start', 'ivar', { id: room.id }), /хозяин/);
    const begun = hall.lobby('start', 'sven', { id: room.id });
    assert.equal(begun.end - time, hours * HOUR);
    assert.throws(() => hall.realm(room.id, 'helga'), /не найден/);
    assert.throws(() => hall.lobby('join', 'helga', { invite: room.invite }), /уже начался/);
    const match = hall.realm(room.id, 'ivar');
    assert.equal(match.view('ivar').season.speed, 720 / hours);
    const home = match.view('sven').me.units[0];
    match.order('sven', {
      action: 'found',
      id: home.id,
      name: 'Столица',
      season: 1,
      request: 'found-home'
    });
    assert.equal(match.view('ivar').me.cities.length, 0);
    time = begun.end - 1;
    assert.equal(match.ranking().final, false);
    time++;
    const board = match.ranking();
    assert.equal(board.final, true);
    assert.equal(board.count, 2);
    assert.ok(board.winners.some((v) => v.name === 'sven'));
    assert.equal(match.view('sven').season.finished, true);
    assert.throws(() => match.order('ivar', joinWorld('Поздний')), /завершён/);
    hall = init();
    assert.deepEqual(hall.realm(room.id, 'sven').ranking(), board);
    assert.equal(hall.directory('ivar').rooms[0].state, 'finished');
    assert.equal(hall.directory('helga').rooms.length, 0);
  }
  time = fast.season.realEnd;
  const next = hall.realm('swift', 'sven').view('sven');
  assert.equal(next.season.number, 2);
  assert.equal(next.me, null);
  assert.equal(hall.realm('classic', 'sven').view('sven').me.name, 'Зал');
  db.close();
});

test('public server defaults return each season and failed launches leave no world', () => {
  const db = new DatabaseSync(':memory:');
  let now = Date.UTC(2026, 11, 8);
  const hall = hallStore(
    db,
    seasonService(db, () => now, ''),
    () => now,
  );
  const settings = { title: 'Ванахейм', speed: 8, rules: { food: 200, admissions: 0 } };
  assert.throws(
    () =>
      hall.createWorld(settings, () => {
        throw Error('audit failed');
      }),
    /audit failed/,
  );
  assert.equal(db.prepare('SELECT count(*) n FROM managed_worlds').get().n, 0);
  const id = hall.createWorld(settings, () => {});
  const world = hall.realm(id);
  const admit = { season: 1, action: 'join', name: 'Дом', request: 'fresh-landing' };
  assert.throws(() => world.order('a', admit), /приём новых домов/);
  world.crmEdit(
    {
      season: 1,
      type: 'world',
      id: 0,
      owner: 0,
      field: 'admissions',
      before: 0,
      value: 1,
      request: 'open-public-world',
    },
    () => {},
  );
  assert.equal(world.order('a', admit).me.name, 'Дом');
  now = world.view('a').season.realEnd;
  const next = world.view('a');
  assert.equal(next.season.number, 2);
  assert.equal(next.season.management.food, 200);
  assert.equal(next.season.management.admissions, 0);
  assert.equal(hall.realm('classic').view('a').season.management, undefined);
  db.close();
});

test('native accounts claim a legacy house, rotate sessions and guard the lobby and match APIs', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'asgard-hall-'));
  const fixture = new DatabaseSync(join(dir, 'world.sqlite'));
  const digest = (v) => createHash('sha256').update(v).digest('hex');
  const token = '2'.repeat(64),
    stale = '3'.repeat(64),
    key = 'A'.repeat(32);
  fixture.exec(
    'CREATE TABLE sessions (token TEXT PRIMARY KEY, player TEXT NOT NULL); CREATE TABLE league_recovery (player TEXT PRIMARY KEY, proof TEXT UNIQUE NOT NULL);',
  );
  for (const v of [token, stale])
    fixture.prepare('INSERT INTO sessions VALUES(?,?)').run(digest(v), 'viking');
  fixture.prepare('INSERT INTO league_recovery VALUES(?,?)').run('viking', digest(key));
  const transferKey = 'B'.repeat(32);
  fixture.prepare('INSERT INTO league_recovery VALUES(?,?)').run('traveller', digest(transferKey));
  const existing = seasonService(fixture, Date.now, '');
  existing.order('traveller', { action: 'join', request: 'old-road', season: 1, name: 'Дом путника' });
  existing.order('viking', { action: 'join', request: 'old-join', season: 1, name: 'Старый дом' });
  fixture.close();
  const server = spawn(process.execPath, [new URL('../server.mjs', import.meta.url).pathname], {
    env: { ...process.env, ASGARD_DATA: dir, ASGARD_SEASON_START: '', HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(server, 'close');
  t.after(async () => {
    server.kill();
    await closed;
    await rm(dir, { recursive: true, force: true });
  });
  const [line] = await Promise.race([
    once(createInterface({ input: server.stdout }), 'line'),
    closed.then(() => {
      throw Error('server exited');
    }),
  ]);
  const origin = 'http://127.0.0.1:' + line.match(/\d+$/)[0];
  const req = async (path, body, cookie, extra = {}) => {
    const r = await fetch(origin + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...extra,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { code: r.status, body: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  const old = 'asgard=' + token,
    password = 'пароль_для_теста';
  assert.equal((await req('season/session', {})).code, 401);
  assert.equal(
    (await req('account/register', { name: 'Ивар', password }, old, { 'sec-fetch-site': 'cross-site' })).code,
    403,
  );
  const a = await req('account/register', { name: 'Ивар', password }, old);
  assert.equal(a.code, 200);
  assert.notEqual(a.cookie, old);
  assert.equal((await req('season/state', null, a.cookie)).body.me.name, 'Старый дом');
  assert.equal((await req('season/state', null, 'asgard=' + stale)).code, 401);
  assert.equal((await req('account/register', { name: 'Свен', password, key })).code, 400);
  const transfer = await req('account/register', { name: 'Странник', password, key: transferKey });
  assert.equal(transfer.code, 200);
  assert.equal((await req('season/state', null, transfer.cookie)).body.me.name, 'Дом путника');
  const b = await req('account/register', { name: 'Свен', password });
  assert.equal(b.code, 200);
  assert.equal((await req('season/state', null, b.cookie)).body.me, null);
  const c = await req('lobby/create', { title: 'Вечер', hours: 2 }, a.cookie);
  const room = c.body;
  assert.equal(c.code, 200);
  assert.equal((await req('lobby/join', { invite: room.invite })).code, 401);
  const hidden = 'season/ranking?world=' + room.id;
  assert.equal((await req(hidden, null, b.cookie)).code, 404);
  assert.equal((await req('lobby/join', { invite: room.invite }, b.cookie)).code, 200);
  assert.equal((await req('lobby/start', { id: room.id }, b.cookie)).code, 403);
  assert.equal((await req('lobby/start', { id: room.id }, a.cookie)).code, 200);
  assert.equal((await req(hidden, null, b.cookie)).body.count, 2);
  assert.equal((await req('season/state?world=' + room.id, null, b.cookie)).body.me.name, 'Свен');
  assert.equal((await req('account/logout', {}, a.cookie)).code, 200);
  assert.equal((await req('season/state', null, a.cookie)).code, 401);
  assert.equal((await req('account/login', { name: 'Ивар', password: 'неверный пароль' })).code, 401);
  const login = await req('account/login', { name: 'ИВАР', password });
  assert.equal(login.code, 200);
  assert.equal((await req('hall', null, login.cookie)).body.rooms[0].id, room.id);
  assert.equal((await req('season/state', null, login.cookie)).body.me.name, 'Старый дом');
});
