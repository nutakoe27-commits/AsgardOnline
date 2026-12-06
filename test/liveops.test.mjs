import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { hallStore } from '../hall-store.mjs';
import { seasonService } from '../league-store.mjs';
import { adminApi, adminServer } from '../ops/admin.mjs';
import { initOps } from '../ops/store.mjs';
import { playerApi } from '../ops/player.mjs';
import { otp, setRole, transaction, networkList } from '../ops/security.mjs';
import { providerEvent } from '../ops/delivery.mjs';

function fixture() {
  const db = new DatabaseSync(':memory:');
  const start = Date.UTC(2026, 11, 6);
  let time = start;
  const clock = () => time;
  const ops = initOps(db, clock),
    service = () => seasonService(db, clock, new Date(start).toISOString(), { live: ops });
  const world = service(),
    hall = hallStore(db, world, clock, ops),
    admin = adminApi(db, ops, hall, clock),
    live = playerApi(db, ops, hall, { enabled: false });
  for (const id of ['alice', 'boris', 'cara', 'dora'])
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(id, id, id, '', '');
  const owner = { player: 'alice', role: 'owner' },
    reason = 'Проверка операции';
  const write = (a, b, staff = owner) =>
    a === 'house'
      ? admin.write(staff, a, { reason, ...b })
      : transaction(db, () => admin.write(staff, a, { reason, ...b }));
  return {
    db,
    ops,
    world,
    service,
    hall,
    admin,
    live,
    write,
    start,
    clock,
    time: (v) => {
      time = v;
    }
  };
}
test('staff permissions, journalled house progress and versioned live rules survive replay', () => {
  const f = fixture(),
    { db, world, admin, write, ops, start } = f;
  const join = world.order('boris', { action: 'join', season: 1, request: 'join-house' });
  const h = join.me,
    base = h.gold;
  assert.throws(
    () =>
      write(
        'adjust',
        { player: 'boris', asset: 'marks', delta: 10 },
        { role: 'moderator', player: 'alice' }
      ),
    /Роль/
  );
  assert.throws(() => admin.read({ role: 'designer' }, 'players', new URLSearchParams()), /Роль/);
  assert.throws(() =>
    write('house', { player: 'boris', world: 'classic', season: 1, asset: 'gold', delta: -9999 })
  );
  write('house', { player: 'boris', world: 'classic', season: 1, asset: 'gold', delta: 57 });
  assert.equal(world.view('boris').me.gold, base + 57);
  assert.equal(f.service().view('boris').me.gold, base + 57);
  const unit = h.units[0];
  write('house', {
    player: 'boris',
    world: 'classic',
    season: 1,
    asset: 'xp',
    unit: unit.id,
    delta: 15
  });
  assert.equal(world.view('boris').me.units[0].xp, 15);
  assert.throws(() =>
    world.order('boris', {
      action: '!adjust',
      delta: 100,
      asset: 'gold',
      season: 1,
      request: 'manual-test'
    })
  );
  const original = ops.policy();
  f.time(start + 1000);
  write('policy', {
    expected: 1,
    body: {
      balance: { damage: 50, reload: 150, hurry: 75 },
      flags: { ...original.flags, shop: 0 },
      pausedProjects: ['Archer']
    }
  });
  assert.equal(ops.flag('shop', 'boris'), false);
  assert.equal(world.view('boris').season.balance.reload, 150);
  assert.deepEqual(f.service().view('boris').season.balance.pausedProjects, ['Archer']);
  assert.throws(() => write('rollback', { expected: 1, version: 1 }), /изменилась/);
  write('rollback', { expected: 2, version: 1 });
  assert.equal(world.view('boris').season.balance.damage, 100);
  assert.equal(ops.get("SELECT count(*) n FROM ops_audit WHERE action='house.adjust'").n, 2);
  assert.equal(ops.get("SELECT count(*) n FROM ops_actions WHERE player='boris' AND kind='join'").n, 1);
  db.close();
});
test('mail claim and shop order are atomic, idempotent and visible in the ledger', () => {
  const { write, ops, live, start, db } = fixture();
  assert.throws(
    () =>
      write(
        'mail',
        { title: 'Выдача', body: 'Монеты', segment: 'list', ids: ['boris'], gift: { marks: 1 } },
        { role: 'editor', player: 'cara' }
      ),
    /Роль/
  );
  write('mail', {
    title: 'Подарок',
    body: 'За участие',
    segment: 'list',
    ids: ['boris'],
    gift: { marks: 40 },
    push: true
  });
  const letter = live.read('boris', 'menu').messages[0].id;
  assert.throws(() => live.write('claim', 'cara', 'menu', { id: letter }));
  live.write('claim', 'boris', 'menu', { id: letter });
  live.write('claim', 'boris', 'menu', { id: letter });
  write('offer', {
    title: 'Набор',
    bundle: { 'item:щит': 1, xp: 5 },
    price: 40,
    discount: 25,
    start: start - 1,
    end: start + 100000,
    enabled: true
  });
  const offer = live.read('boris', 'menu').offers[0];
  assert.equal(offer.cost, 30);
  const purchase = { id: offer.id, cost: 30, request: 'test-purchase-01' };
  live.write('buy', 'boris', 'menu', purchase);
  live.write('buy', 'boris', 'menu', purchase);
  assert.throws(
    () => live.write('buy', 'boris', 'menu', { ...purchase, request: 'test-purchase-02' }),
    /остаток/
  );
  assert.equal(
    ops.get("SELECT amount FROM ops_assets WHERE player='boris' AND asset='marks'").amount,
    10
  );
  assert.equal(ops.get('SELECT count(*) n FROM ops_ledger').n, 4);
  assert.equal(ops.get('SELECT count(*) n FROM ops_push').n, 1);
  db.close();
});
test('account restrictions enforce chat, device blocks and isolated games without locking ordinary opponents out', () => {
  const { write, ops, hall, db, live } = fixture();
  const id = 'a'.repeat(64);
  ops.run(
    'INSERT INTO ops_login(player,at,ip,device,agent) VALUES(?,?,?,?,?)',
    'boris',
    ops.now(),
    '127.0.0.1',
    id,
    'Chromium'
  );
  write('sanction', { kind: 'device', device: id, player: 'boris' });
  assert.throws(() => ops.blocked('cara', id));
  write('sanction', { kind: 'mute', player: 'boris' });
  assert.throws(() => live.write('chat', 'boris', 'menu', { text: 'Привет' }));
  write('revoke', { id: ops.sanction('boris', 'mute').id });
  live.write('chat', 'boris', 'menu', { text: 'Привет' });
  live.write('report', 'cara', 'menu', { target: 'boris', text: 'Разобрать переписку' });
  assert.equal(ops.get("SELECT count(*) n FROM ops_report WHERE target='boris'").n, 1);
  const normal = hall.lobby('create', 'alice', { title: 'Обычный', hours: 1 });
  hall.lobby('join', 'boris', { invite: normal.invite });
  hall.lobby('start', 'alice', { id: normal.id });
  write('sanction', { kind: 'shadow', player: 'boris' });
  assert.throws(() => hall.realm(normal.id, 'boris'));
  assert.ok(hall.realm(normal.id, 'alice').view('alice').me);
  const iso = hall.lobby('create', 'boris', { title: 'Комната', hours: 1 });
  assert.throws(() => hall.lobby('join', 'alice', { invite: iso.invite }));
  write('sanction', { kind: 'shadow', player: 'dora' });
  hall.lobby('join', 'dora', { invite: iso.invite });
  hall.lobby('start', 'boris', { id: iso.id });
  assert.equal(hall.realm(iso.id, 'dora').view('dora').season.count, 2);
  hall
    .realm('classic', 'boris')
    .order('boris', { action: 'join', name: 'Тень', season: 1, request: 'join-iso' });
  assert.equal(hall.realm('classic', 'alice').ranking().count, 0);
  assert.equal(hall.realm('classic', 'dora').ranking().count, 1);
  write('sanction', { kind: 'ban', player: 'cara' });
  assert.throws(() => ops.blocked('cara'));
  db.close();
});
test('maintenance warning, timed discount, seasonal start/end and scheduled pushes respect the same clock', () => {
  const f = fixture(),
    { write, ops, start, hall, live, db } = f,
    h = 3600000;
  const e = {
    scope: 'all',
    title: 'Событие',
    body: 'Сообщение игрокам',
    zone: 'Europe/Moscow',
    start: start + h,
    end: start + 2 * h
  };
  write('event', { ...e, kind: 'maintenance', scope: 'swift', notice: 20 });
  write('event', { ...e, kind: 'season' });
  write('event', { ...e, kind: 'push' });
  f.time(start + h - 20 * 60000);
  assert.equal(live.read('boris', 'swift').banners.length, 1);
  assert.equal(live.read('boris', 'classic').banners.length, 0);
  ops.restriction('swift', 'boris');
  f.time(start + h);
  assert.throws(() => ops.restriction('swift', 'boris'));
  ops.restriction('classic', 'boris');
  const realm = hall.directory('boris').worlds.find((w) => w.id.startsWith('event-'));
  assert.equal(realm.speed, 720);
  const game = hall.realm(realm.id, 'boris');
  game.order('boris', { season: 1, action: 'join', request: 'join-festival' });
  ops.run('INSERT INTO ops_receivers VALUES(?,?)', 'boris', 'test-endpoint');
  live.schedule();
  live.schedule();
  assert.equal(ops.get('SELECT count(*) n FROM ops_delivery').n, 1);
  f.time(start + 2 * h);
  ops.restriction('swift', 'boris');
  assert.equal(game.ranking().final, true);
  assert.ok(hall.directory('boris').worlds.some((w) => w.id === realm.id));
  db.close();
});
test('provider signatures, replay protection, chargebacks and native hardware apply to verified identities', () => {
  const { ops, db, write } = fixture(),
    secret = 'x'.repeat(36);
  const base = {
    event: '1',
    player: 'boris',
    provider: 'test',
    ref: 'order',
    cents: 350,
    currency: 'RUB',
    status: 'paid'
  };
  function receive(data, valid = true) {
    const raw = JSON.stringify(data),
      stamp = String(Math.floor(Date.now() / 1000));
    const signed = createHmac('sha256', valid ? secret : 'invalid')
      .update(stamp + '.' + raw)
      .digest('hex');
    return providerEvent(
      db,
      ops,
      { headers: { 'x-asgard-time': stamp, 'x-asgard-signature': signed } },
      raw,
      secret
    );
  }
  assert.throws(() => receive(base, false));
  receive(base);
  receive(base);
  assert.throws(() => receive({ ...base, cents: 950 }));
  receive({ ...base, event: '2', status: 'chargeback' });
  assert.equal(ops.get('SELECT risk FROM ops_payments').risk, 100);
  assert.equal(ops.get('SELECT count(*) n FROM ops_payment_events').n, 2);
  for (const p of ['boris', 'dora'])
    receive({ ...base, kind: 'hardware', event: 'hw-' + p, player: p, ref: 'a'.repeat(64) });
  receive({ ...base, kind: 'push.device', event: 'device-1', ref: 'test-phone' });
  ops.push('boris', 'Событие', 'Скоро открытие', 'season/one');
  const jobs = receive({ ...base, kind: 'push.pull' }).jobs;
  assert.equal(jobs.length, 1);
  assert.equal(receive({ ...base, kind: 'push.pull' }).jobs.length, 0);
  receive({ ...base, kind: 'push.ack', ...jobs[0] });
  assert.equal(ops.get('SELECT count(*) n FROM ops_native_jobs').n, 0);
  write('sanction', {
    player: 'boris',
    kind: 'hardware',
    device: ops.get('SELECT hardware FROM ops_hardware').hardware
  });
  assert.throws(() => ops.blocked('dora'));
  db.close();
});
test('separate admin listener requires socket allowlist, password, single-use TOTP and role on each call', async (t) => {
  const { db, ops, hall } = fixture();
  const identity = await hall.credentials('register', {
    name: 'Operator',
    password: 'example-test-password'
  });
  ops.run(
    'INSERT INTO accounts VALUES(?,?,?,?,?)',
    'operator',
    identity.login,
    identity.name,
    identity.salt,
    identity.proof
  );
  const key = setRole(db, 'console', 'operator', 'moderator', 'Тестовая регистрация');
  const body = async (req) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return JSON.parse(Buffer.concat(chunks));
  };
  const json = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  const srv = adminServer(db, ops, hall, body, json, {});
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  t.after(() => {
    srv.closeAllConnections();
    srv.close();
    db.close();
  });
  const base = 'http://127.0.0.1:' + srv.address().port + '/admin/api/';
  const call = (path, input, cookie = '', headers = {}) =>
    fetch(base + path, {
      method: input ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers },
      body: input ? JSON.stringify(input) : undefined
    });
  const auth = {
    name: 'Operator',
    password: 'example-test-password',
    code: otp(key, Math.floor(Date.now() / 30000))
  };
  assert.equal((await call('players')).status, 401);
  assert.equal((await call('login', auth, '', { Origin: 'https://unrelated.example' })).status, 403);
  const signed = await call('login', auth);
  assert.equal(signed.status, 200);
  const cookie = signed.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('login', auth)).status, 401);
  assert.equal((await call('players', null, cookie)).status, 200);
  assert.equal(
    (
      await call(
        'adjust',
        { player: 'boris', delta: 20, asset: 'marks', reason: 'test inventory' },
        cookie
      )
    ).status,
    403
  );
  assert.equal((await call('staff', null, cookie)).status, 403);
  const mute = { player: 'boris', kind: 'mute', until: null, reason: 'Проверка повтора' };
  const keyHeader = { 'Idempotency-Key': 'operation-123456' };
  assert.equal((await call('sanction', mute, cookie, keyHeader)).status, 200);
  assert.equal((await call('sanction', mute, cookie, keyHeader)).status, 200);
  assert.equal(ops.get("SELECT count(*) n FROM ops_sanction WHERE kind='mute'").n, 1);
  assert.equal((await call('sanction', { ...mute, kind: 'ban' }, cookie, keyHeader)).status, 409);
  setRole(db, 'console', 'operator', 'remove', 'Снят доступ');
  assert.equal((await call('me', null, cookie)).status, 401);
  assert.equal(networkList('192.0.2.0/24')('::ffff:192.0.2.1'), true);
  assert.equal(networkList('192.0.2.0/24')('127.0.0.1'), false);
});

test('domain admin accepts a trusted proxy and an allowed visitor, and fails closed without either', async (t) => {
  const { db, ops, hall } = fixture();
  t.after(() => db.close());
  async function request(proxyNetwork, headers) {
    const server = adminServer(db, ops, hall, null, (res, status) => {
      res.writeHead(status).end();
    }, {
      ASGARD_ADMIN_NETWORKS: proxyNetwork,
      ASGARD_ADMIN_CLIENT_NETWORKS: '192.0.2.0/24',
      ASGARD_ADMIN_HOSTS: '127.0.0.1',
      ASGARD_ADMIN_HTTPS: '1'
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      return (await fetch('http://127.0.0.1:' + server.address().port + '/admin/api/me', { headers })).status;
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }
  assert.equal(await request('127.0.0.1', { 'X-Forwarded-For': '192.0.2.7' }), 403);
  assert.equal(await request('127.0.0.1', { 'X-Asgard-Admin-Client': '203.0.113.7' }), 403);
  assert.equal(await request('203.0.113.0/24', { 'X-Asgard-Admin-Client': '192.0.2.7' }), 403);
  assert.equal(await request('127.0.0.1', { 'X-Asgard-Admin-Client': '192.0.2.7' }), 401);
});
