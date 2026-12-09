import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { access, provision, resetPassword } from '../crm/access.mjs';
import { trafficStore } from '../crm/traffic.mjs';
import { startCRM } from '../crm/server.mjs';
import { seasonService } from '../league-store.mjs';
import { hallStore } from '../hall-store.mjs';
import { HOUR, PERIOD } from '../public/league-map.mjs';

test('visits keep their entry domain, separate visits from accounts and persist across UTC midnight', () => {
  const db = new DatabaseSync(':memory:');
  let now = Date.UTC(2026, 1, 1, 23, 59);
  const store = trafficStore(db, () => now);
  const cookie = store.cookie(),
    a = store.visitor(cookie),
    b = store.visitor(store.cookie());
  assert.ok(a && b && a !== b);
  assert.equal(
    store.visitor(
      cookie.replace(
        a,
        a.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')),
      ),
    ),
    null,
  );
  store.record(a, 'Search.Example', 'hall', null, 'attackdefence.online');
  store.record(a, 'other.example', 'classic', 'player', 'attackdefence.online');
  store.record(b, 'attackdefence.online', 'classic', 'player', 'attackdefence.online');
  assert.deepEqual({ ...store.report(1).online }, { browsers: 2, players: 1 });
  now += 90000;
  store.record(a, '', 'swift', 'player', 'attackdefence.online');
  let report = store.report(2);
  assert.deepEqual(
    report.series.map((r) => [r.visits, r.unique]),
    [
      [2, 2],
      [0, 1],
    ],
  );
  assert.equal(report.unique, 2);
  assert.deepEqual(
    report.sources.map((r) => r.source),
    ['', 'search.example'],
  );
  assert.equal(report.series[0].peak, 2);
  now += 31 * 60000;
  store.record(a, 'forum.example', 'classic', 'player', 'attackdefence.online');
  report = store.report(2);
  assert.deepEqual({ ...report.online }, { browsers: 1, players: 1 });
  assert.equal(report.series[1].visits, 1);
  assert.equal(report.sources.find((r) => r.source === 'forum.example').visits, 1);
  assert.equal(store.visitor(cookie), trafficStore(db).visitor(cookie));
  now += 91 * 24 * HOUR;
  assert.equal(store.report(90).unique, 0);
  assert.equal(db.prepare('SELECT count(*) n FROM crm_visits').get().n, 0);
  db.close();
});

test('world controls affect live gameplay, preserve scope and replay, and reject stale or partial changes', () => {
  const db = new DatabaseSync(':memory:');
  let now = 0,
    game = seasonService(db, () => now);
  const hall = hallStore(db, game, () => now);
  const join = { action: 'join', season: 1, request: 'join-crm-test', name: 'Ладога' };
  const h = game.order('jarl', join).me;
  const city = game.order('jarl', {
    action: 'found',
    season: 1,
    request: 'found-crm-test',
    id: h.units[0].id,
  }).me.cities[0];
  const view = (type = 'world', id = 0) => game.crmView(type, id, '', 0, 0);
  let i = 0;
  const change = (type, id, field, value, body = {}, audit = () => {}) => {
    const t = view(type, id).selection;
    return game.crmEdit(
      {
        season: 1,
        type,
        id,
        field,
        value,
        owner: t.owner,
        before: t.fields.find((f) => f.key === field).value,
        request: 'check-' + ++i,
        ...body,
      },
      audit,
    );
  };
  change('world', 0, 'admissions', 0);
  assert.throws(() => game.order('second', join), /закрыт/);
  assert.equal(hall.crmRealm('swift').crmView('world', 0, '', 0, 0).selection.fields[0].value, 1);
  change('world', 0, 'orders', 0);
  assert.equal(game.order('jarl', join).me.seat, 1);
  assert.throws(() => game.order('jarl', { ...join, request: 'second-crm-test' }), /приостановлен/);
  change('world', 0, 'orders', 1);
  change('world', 0, 'production', 200);
  assert.equal(game.view('jarl').me.cities[0].yields.production, city.yields.production * 2);
  change('house', h.seat, 'gold', 721);
  change('city', city.k, 'hp', 70);
  change('unit', h.units[1].id, 'xp', 18);
  assert.throws(() => change('house', h.seat, 'gold', 900, { before: 721, owner: 999 }), /владелец/);
  assert.throws(() => change('city', city.k, 'hp', 183), /диапазона/);
  assert.throws(
    () =>
      change('house', h.seat, 'gold', 333, {}, () => {
        throw Error('audit failed');
      }),
    /audit failed/,
  );
  assert.equal(view().counts.orders, 2);
  game = seasonService(db, () => now); // All accepted changes, including those after the last checkpoint, replay.
  assert.equal(game.view('jarl').me.gold, 721);
  assert.equal(game.view('jarl').me.cities[0].hp, 70);
  assert.equal(game.view('jarl').me.units.find((u) => u.id === h.units[1].id).xp, 18);
  assert.equal(view('world', 0).selection.fields[0].value, 0);
  assert.ok(view('city', null).list.rows.some((r) => r.id === city.k));
  now = PERIOD;
  assert.throws(() => change('world', 0, 'admissions', 0, { season: 1 }), /Сезон/);
  assert.equal(view().selection.fields[0].value, 1);
  assert.equal(view().history[0].leader, 'Ладога');
  db.close();
});

test('CRM authenticates staff on its own host, checks roles and origin, and audits retries exactly once', async (t) => {
  const db = new DatabaseSync(':memory:');
  const hall = hallStore(db, seasonService(db));
  const traffic = trafficStore(db);
  const host = 'admin.attackdefence.online';
  const server = startCRM({
    db,
    hall,
    traffic,
    host,
    port: 0,
    bind: '127.0.0.1',
    body: async (req) => {
      let text = '';
      for await (const chunk of req) text += chunk;
      return JSON.parse(text);
    },
  });
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });
  async function call(path, { cookie, input, origin = 'https://' + host, hostname = host } = {}) {
    return new Promise((resolve, reject) => {
      const req = httpRequest(
        {
          hostname: '127.0.0.1',
          port: server.address().port,
          path,
          method: input ? 'POST' : 'GET',
          headers: {
            Host: hostname,
            ...(cookie ? { Cookie: cookie } : {}),
            ...(input ? { Origin: origin, 'Content-Type': 'application/json' } : {}),
          },
        },
        async (res) => {
          let raw = '';
          for await (const chunk of res) raw += chunk;
          resolve({
            code: res.statusCode,
            body: JSON.parse(raw),
            cookie: res.headers['set-cookie']?.[0],
          });
        },
      );
      req.on('error', reject);
      req.end(input ? JSON.stringify(input) : undefined);
    });
  }
  assert.equal((await call('/api/world')).code, 401);
  assert.equal((await call('/api/me', { hostname: 'attackdefence.online' })).code, 404);
  async function signIn(login, password) {
    const result = await call('/api/login', { input: { login, password } });
    assert.equal(result.code, 200);
    assert.match(result.cookie, /^__Host-asgard_crm=.*; Secure; HttpOnly; SameSite=Strict/);
    return result.cookie.split(';')[0];
  }
  const first = await provision(db, 'chief', 'owner');
  const owner = await signIn(first.login, first.password);
  const employee = { login: 'analyst', role: 'viewer', password: 'a long new staff password' };
  const add = (input, cookie, origin) => call('/api/staff', { input, cookie, origin });
  assert.equal((await add(employee)).code, 401);
  assert.equal((await add(employee, owner, 'https://attackdefence.online')).code, 403);
  assert.equal((await add({ ...employee, role: 'other' }, owner)).code, 400);
  assert.equal((await add({ ...employee, password: 'tiny' }, owner)).code, 400);
  assert.equal((await add(employee, owner)).code, 201);
  assert.equal((await add({ ...employee, role: 'owner' }, owner)).code, 409);
  const viewer = await signIn(employee.login, employee.password);
  assert.equal((await add({ ...employee, login: 'other' }, viewer)).code, 403);
  assert.equal((await call('/api/staff', { cookie: viewer })).code, 403);
  assert.deepEqual((await call('/api/staff', { cookie: owner })).body.staff, [
    { login: 'analyst', role: 'viewer' },
    { login: 'chief', role: 'owner' },
  ]);
  const w = await call('/api/world?world=classic', { cookie: viewer });
  assert.equal(w.code, 200);
  const edit = {
    world: 'classic',
    season: w.body.season.number,
    request: 'client-request-1',
    type: 'world',
    id: 0,
    owner: 0,
    field: 'orders',
    before: 1,
    value: 0,
    reason: 'Проверка перед турниром',
  };
  assert.equal((await call('/api/edit', { input: edit, cookie: viewer })).code, 403);
  assert.equal(
    (await call('/api/edit', { input: edit, cookie: owner, origin: 'https://attackdefence.online' }))
      .code,
    403,
  );
  assert.equal((await call('/api/edit', { input: edit, cookie: owner })).code, 200);
  assert.equal((await call('/api/edit', { input: edit, cookie: owner })).code, 200);
  assert.equal(
    (await call('/api/edit', { input: { ...edit, before: 0, value: 1 }, cookie: owner })).code,
    409,
  );
  assert.equal(
    (await call('/api/edit', { input: { ...edit, request: 'client-request-2' }, cookie: owner })).code,
    409,
  );
  const log = await call('/api/audit', { cookie: viewer });
  assert.equal(log.body.rows.length, 1);
  assert.equal(log.body.rows[0].entry, 1);
  assert.equal(log.body.rows[0].actor, 'chief');
  assert.equal(log.body.rows[0].reason, edit.reason);
  assert.equal((await call('/api/overview?days=7', { cookie: owner })).body.worlds.length, 2);
  assert.equal((await call('/api/rooms', { cookie: owner })).code, 200);
  const restart={type:'restart',world:'classic',season:w.body.season.number,confirmed:true,request:'restart-season-test'};
  const manage=(input,cookie=owner)=>call('/api/lifecycle',{input,cookie});
  assert.equal((await manage(restart,viewer)).code,403);
  assert.equal((await manage({...restart,confirmed:false})).code,400);
  assert.equal((await manage(restart)).code,200);
  assert.equal((await manage(restart)).code,200);
  assert.equal((await manage({...restart,request:'already-restarted'})).code,409);
  const archives=await call('/api/archive',{cookie:viewer});
  assert.equal(archives.body.rows[0].season,restart.season);
  const erase={...restart,type:'removeResult',request:'remove-season-result'};
  assert.equal((await manage(erase,viewer)).code,403);
  assert.equal((await manage(erase)).code,200);
  assert.equal((await manage(erase)).code,200);
  assert.equal((await call('/api/archive',{cookie:viewer})).body.rows.length,0);
  assert.equal((await call('/api/users')).code,401);
  assert.equal((await call('/api/users',{cookie:viewer})).code,200);
  const otherDevice = await signIn(first.login, first.password);
  const change = { currentPassword: first.password, newPassword: 'a new long owner password' };
  assert.equal(
    (await call('/api/password', { cookie: owner, input: { ...change, currentPassword: 'wrong' } })).code,
    403,
  );
  assert.equal(
    (await call('/api/password', { cookie: owner, input: change, origin: 'https://example.com' })).code,
    403,
  );
  assert.equal(
    (await call('/api/password', { cookie: owner, input: { ...change, newPassword: first.password } }))
      .code,
    400,
  );
  const changed = await call('/api/password', { cookie: owner, input: change });
  assert.equal(changed.code, 200);
  const rotated = changed.cookie.split(';')[0];
  assert.notEqual(rotated, owner);
  assert.equal((await call('/api/me', { cookie: rotated })).body.login, 'chief');
  assert.equal((await call('/api/me', { cookie: otherDevice })).code, 401);
  assert.equal((await call('/api/me', { cookie: owner })).code, 401);
  assert.equal(
    (await call('/api/login', { input: { login: first.login, password: first.password } })).code,
    401,
  );
  assert.ok(await signIn(first.login, change.newPassword));
  const staffChange = await call('/api/password', {
    cookie: viewer,
    input: {
      login: 'chief',
      currentPassword: employee.password,
      newPassword: 'the analyst new password',
    },
  });
  assert.equal(staffChange.code, 200);
  assert.ok(await signIn('chief', change.newPassword));
  assert.ok(await signIn('analyst', 'the analyst new password'));
  await call('/api/logout', { input: {}, cookie: rotated });
  assert.equal((await call('/api/me', { cookie: rotated })).code, 401);
});

test('a signed-out owner cannot finish adding staff and password login limits repeated failures', async () => {
  const db = new DatabaseSync(':memory:');
  const owner = await provision(db, 'owner', 'owner');
  let now = 0;
  const auth = access(db, () => now);
  const token = await auth.login(owner);
  const adding = auth.createStaff(token, {
    login: 'helper',
    role: 'owner',
    password: 'new helper password',
  });
  auth.logout(token);
  await assert.rejects(adding, (e) => e.status === 401);
  assert.equal(db.prepare('SELECT count(*) AS n FROM crm_staff').get().n, 1);
  for (let i = 0; i < 10; i++)
    await assert.rejects(auth.login({ login: 'owner', password: 'wrong' }), (e) => e.status === 401);
  await assert.rejects(auth.login(owner), (e) => e.status === 429);
  now += 60000;
  assert.equal(auth.session(await auth.login(owner)).role, 'owner');
  db.close();
});

test('an installed CRM upgrades to password login and preserves staff, sessions and the owner identity', async () => {
  const db = new DatabaseSync(':memory:');
  const password = 'old installer generated this password';
  const token = 'a'.repeat(64);
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  db.exec(`CREATE TABLE crm_staff(login TEXT PRIMARY KEY,role TEXT NOT NULL,proof TEXT NOT NULL,secret TEXT NOT NULL,used INTEGER NOT NULL DEFAULT -1);
    CREATE TABLE crm_sessions(token TEXT PRIMARY KEY,login TEXT NOT NULL,expires INTEGER NOT NULL);`);
  db.prepare('INSERT INTO crm_staff VALUES(?,?,?,?,?)').run(
    'owner',
    'owner',
    digest(password),
    'old-test-secret',
    42,
  );
  db.prepare('INSERT INTO crm_sessions VALUES(?,?,?)').run(digest(token), 'owner', Date.now() + 60000);
  const auth = access(db);
  assert.deepEqual(
    db
      .prepare('PRAGMA table_info(crm_staff)')
      .all()
      .map((c) => c.name),
    ['login', 'role', 'proof'],
  );
  assert.equal(await provision(db, 'owner', 'owner'), null);
  assert.equal(auth.session(token).login, 'owner');
  const signed = await auth.login({ login: 'owner', password });
  const change = { currentPassword: password, newPassword: 'new personal password' };
  db.exec(
    "CREATE TRIGGER block_session BEFORE INSERT ON crm_sessions BEGIN SELECT RAISE(ABORT,'session unavailable'); END",
  );
  await assert.rejects(auth.changePassword(signed, change), /session unavailable/);
  assert.equal(auth.session(signed).role, 'owner');
  db.exec('DROP TRIGGER block_session');
  const changed = await auth.changePassword(signed, change);
  assert.equal(auth.session(token), undefined);
  assert.match(db.prepare("SELECT proof FROM crm_staff WHERE login='owner'").get().proof, /^scrypt\$/);
  const reopened = access(db);
  assert.equal(reopened.session(changed).login, 'owner');
  await assert.rejects(reopened.login({ login: 'owner', password }), (e) => e.status === 401);
  const reset = await resetPassword(db, 'owner');
  assert.equal(reopened.session(changed), undefined);
  assert.equal(reopened.session(await reopened.login({ login: 'owner', password: reset })).role, 'owner');
  db.close();
});

test('staff manage the same private simulation as participants, with immutable finished results', () => {
  const db = new DatabaseSync(':memory:');
  let now = Date.UTC(2026, 11, 7);
  const clock = () => now;
  const hall = hallStore(db, seasonService(db, clock, ''), clock);
  for (const name of ['sven', 'ivar'])
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(name, name, name, '', '');
  const room = hall.lobby('create', 'sven', { title: 'Вечерний матч', hours: 1 });
  assert.throws(() => hall.crmRealm(room.id), /не начал/);
  hall.lobby('join', 'ivar', { invite: room.invite });
  hall.lobby('start', 'sven', { id: room.id });
  assert.throws(() => hall.realm(room.id, 'guest'));
  const game = hall.crmRealm(room.id);
  const original = game.view('sven').me;
  const edit = {
    season: 1,
    type: 'house',
    id: original.seat,
    owner: original.seat,
    field: 'gold',
    before: original.gold,
    value: 512,
    request: 'private-world-check',
  };
  game.crmEdit(edit, () => {});
  assert.equal(hall.realm(room.id, 'sven').view('sven').me.gold, 512);
  assert.equal(hall.crmRealm('swift').view('sven').me, null);
  const details = game.crmView('world', 0, '', 0, 0);
  assert.equal(details.season.realEnd - details.season.realStart, HOUR);
  now += HOUR;
  assert.equal(game.crmView('world', 0, '', 0, 0).season.finished, true);
  assert.throws(() => game.crmEdit({ ...edit, before: 512, value: 1 }, () => {}), /завершён/);
  db.close();
});
