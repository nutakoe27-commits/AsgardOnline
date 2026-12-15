import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { provision } from '../crm/access.mjs';
import { midgardWorldSettings } from '../crm/world.mjs';
import { lobbyWorlds } from '../lobby-worlds.mjs';
import { foundHouse, kingdomOrder, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { HOUR } from '../public/league-map.mjs';
import { expectHTTP, fixture } from './fixtures/kingdom-http.mjs';

const hall = { directory: () => ({ worlds: [] }) };

test('only integer AI kingdom counts are accepted and zero survives registry restart and season change', () => {
  const title = 'Северная река';
  for (const crowns of [-1, 17, 1.1, null, false, '2', NaN])
    assert.throws(() => midgardWorldSettings({ title, crowns }), /ИИ-королевств/);
  assert.equal(midgardWorldSettings({ title }).crowns, 1);
  const db = new DatabaseSync(':memory:');
  try {
    let now = 0;
    const registry = lobbyWorlds(db, hall, () => now);
    const settings = midgardWorldSettings({ title, crowns: 0 });
    assert.throws(() => registry.createWorld(settings, () => { throw Error('abort'); }), /abort/);
    assert.equal(db.prepare('SELECT count(*) n FROM kingdom_public_north').get().n, 0);
    const id = registry.createWorld(settings, () => {});
    const empty = registry.adminWorld(id);
    assert.equal(empty.north.crowns, 0);
    assert.equal(empty.count, 0);
    registry.enter(registry.realm(id, 'guest'), id, 'guest', 'Север');
    const active = registry.adminWorld(id);
    assert.equal(active.players.length, 1);
    assert.equal(active.north.crowns, 0);
    assert.ok(active.north.clans > 0);
    registry.checkpoint();
    const restarted = lobbyWorlds(db, hall, () => now);
    assert.deepEqual(restarted.adminWorld(id).north, active.north);
    now = active.next;
    const next = restarted.adminWorld(id);
    assert.equal(next.number, 2);
    assert.equal(next.north.crowns, 0);
    assert.equal(next.count, 0);
  } finally { db.close(); }
});

test('legacy registry and active checkpoint keep the old season and accepted orders through upgrade', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const id = 'kingdom-before-north';
    db.exec(`CREATE TABLE kingdom_public_worlds (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
      speed INTEGER NOT NULL, starts_at INTEGER NOT NULL, seed INTEGER NOT NULL, admissions INTEGER NOT NULL);
      CREATE TABLE kingdom_world_checkpoints (
        world TEXT PRIMARY KEY, started INTEGER NOT NULL, state TEXT NOT NULL, sequence INTEGER NOT NULL);`);
    db.prepare('INSERT INTO kingdom_public_worlds VALUES(?,?,?,?,?,?,?)').run(id, 'Вик', 'вик', 1, 0, 571, 1);
    const world = { ...newKingdomWorld(571, 180), season: 1, pulse: 0, revision: 1 };
    const house = foundHouse(world, 'old', 1, 'Норд');
    kingdomOrder(world, house.id, { action: 'build', kind: 'granary', city: house.capital });
    const data = JSON.stringify(world);
    db.prepare('INSERT INTO kingdom_world_checkpoints VALUES(?,?,?,?)').run(id, 0, data, 0);
    let now = 0;
    const registry = lobbyWorlds(db, hall, () => now);
    const current = registry.adminWorld(id);
    assert.equal(current.north, undefined);
    assert.equal(current.count, 1);
    assert.equal(db.prepare('SELECT state FROM kingdom_world_checkpoints WHERE world=?').get(id).state, data);
    // Previous releases use positional INSERTs. A code rollback must still be able to launch a world.
    db.prepare('INSERT INTO kingdom_public_worlds VALUES(?,?,?,?,?,?,?)').run('kingdom-after', 'Лунд', 'лунд', 1, 0, 572, 1);
    const restarted = lobbyWorlds(db, hall, () => now);
    const home = restarted.realm(id, house.id);
    assert.equal(home.state(house.id).cities[0].queue[0].kind, 'granary');
    now = HOUR * 24;
    assert.ok(home.state(house.id).cities[0].buildings.includes('granary'));
    assert.equal(restarted.adminWorld(id).north, undefined);
    now = current.next;
    const upgraded = restarted.adminWorld(id);
    assert.equal(upgraded.number, 2);
    assert.equal(upgraded.north.crowns, 1);
    assert.equal(upgraded.latestResults[0].count, 1);
    assert.equal(home.archive(house.id)[0].name, 'Норд');
  } finally { db.close(); }
});

test('CRM launch stores the requested AI count once, reports it and retains previous launch receipts', async t => {
  const local = await fixture(t);
  const server = await local.start({ admin: true });
  const db = new DatabaseSync(join(server.data, 'world.sqlite'));
  try {
    const owner = await provision(db, 'northadmin', 'owner');
    const { cookie } = await server.crm('/api/login', owner);
    const request = (url, body) => server.crm(url, body, cookie);
    const options = expectHTTP(await request('/api/worlds/options'));
    assert.deepEqual(options.crowns, { min: 0, max: 16, value: 1 });
    const config = { title: 'Край мира', speed: 10, crowns: 16, request: randomUUID() };
    expectHTTP(await request('/api/worlds', { ...config, crowns: 17 }), 400);
    const { id } = expectHTTP(await request('/api/worlds', config), 201);
    assert.equal(expectHTTP(await request('/api/worlds', config)).id, id);
    expectHTTP(await request('/api/worlds', { ...config, crowns: 0 }), 409);
    const admin = expectHTTP(await request('/api/world?world=' + id));
    assert.equal(admin.north.crowns, 16);
    assert.equal(admin.north.regions, 16);
    assert.ok(admin.north.clans >= admin.north.crowns);
    assert.equal(admin.count, 0);
    assert.equal(admin.limit, 1000);
    assert.equal(admin.online.players, 0);
    const audit = expectHTTP(await request('/api/audit'));
    assert.deepEqual(audit.rows.filter(r => r.world === id).map(r => r.crowns), [16]);

    const previous = { title: 'Восток', speed: 1, request: randomUUID() };
    const created = expectHTTP(await request('/api/worlds', previous), 201);
    db.prepare("UPDATE crm_audit SET change=json_remove(change,'$.crowns') WHERE request=?").run(previous.request);
    assert.equal(expectHTTP(await request('/api/worlds', previous)).id, created.id);
    expectHTTP(await request('/api/worlds', { ...previous, crowns: 4 }), 409);
    await server.stop();
    const again = await local.start({ data: server.data, admin: true });
    const details = expectHTTP(await again.crm('/api/world?world=' + id, undefined, cookie));
    assert.deepEqual(details.north, admin.north);
  } finally { db.close(); }
});
