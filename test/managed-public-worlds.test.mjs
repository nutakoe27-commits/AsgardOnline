import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { midgardWorldSettings } from '../crm/world.mjs';
import { lobbyWorlds } from '../lobby-worlds.mjs';
import { HOUR } from '../public/league-map.mjs';

function legacy(clock) {
  return {
    directory: () => ({ now: clock(), account: null, rooms: [],
      worlds: [{ id: 'league-original', title: 'Старая лига', speed: 1, number: 1,
        start: clock() - 1, end: clock() + HOUR, count: 0, limit: 1000 }] }),
    archive: { browse: () => ({ rows: [] }) },
  };
}

test('managed registry commits the definition and audit together, and reserves existing public names', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const now = 1_800_000_000_000;
    const worlds = lobbyWorlds(db, legacy(() => now), () => now);
    const settings = midgardWorldSettings({ title: ' Новый   Виндхейм ', speed: 5 });
    db.exec('CREATE TABLE launch_audit (world TEXT, launched_at INTEGER)');
    const record = db.prepare('INSERT INTO launch_audit VALUES (?,?)');
    assert.throws(() => worlds.createWorld({ ...settings, startsAt: now - 1 }, () => assert.fail()),
      { status: 400, message: /Дата открытия уже прошла/ });
    assert.throws(() => worlds.createWorld(settings, (id, at) => {
      record.run(id, at);
      throw Error('Проверка отката операции');
    }), /Проверка отката/);
    assert.equal(db.prepare('SELECT count(*) count FROM launch_audit').get().count, 0);
    assert.equal(db.prepare('SELECT count(*) count FROM kingdom_public_worlds').get().count, 0);
    assert.equal(worlds.adminWorlds().length, 2);

    const id = worlds.createWorld(settings, (world, at) => record.run(world, at));
    assert.match(id, /^kingdom-/);
    const row = db.prepare('SELECT * FROM kingdom_public_worlds WHERE id=?').get(id);
    assert.equal(row.title, 'Новый Виндхейм');
    assert.equal(row.starts_at, now);
    assert.equal(row.admissions, 1);
    assert.equal(db.prepare('SELECT world FROM launch_audit').get().world, id);
    assert.equal(worlds.adminWorld(id).end, now + 30 * 24 * HOUR / 5);
    for (const title of ['новый виндхейм', 'Старая лига', 'Мидгард']) {
      assert.throws(() => worlds.createWorld({ ...settings, title }, () => assert.fail()),
        { status: 409 });
    }
  } finally {
    db.close();
  }
});

test('scheduled worlds keep settings, bookings, independent queues and public history across registry restart', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'asgard-public-registry-'));
  const file = join(tmp, 'world.sqlite');
  let db = new DatabaseSync(file);
  let now = 1_800_000_000_000;
  const clock = () => now;
  let worlds = lobbyWorlds(db, legacy(clock), clock);
  try {
    const startsAt = now + 2 * HOUR;
    const first = worlds.createWorld(midgardWorldSettings({ title: 'Альвхейм', speed: 10, startsAt }), () => {});
    const second = worlds.createWorld(midgardWorldSettings({ title: 'Ванахейм', speed: 5 }), () => {});
    const details = worlds.catalogue('konung').upcoming.find((row) => row.id === first);
    assert.equal(details.start, startsAt);
    assert.equal(details.season, 1);
    assert.equal(details.engine, 'kingdom');
    assert.equal(worlds.adminWorld(first).status, 'upcoming');
    assert.throws(() => worlds.enter(worlds.realm(first, 'konung'), first, 'konung', 'Дом Севера'),
      { status: 409 });
    assert.equal(worlds.preregister('konung', { world: first, season: 1 }).booked, true);
    assert.equal(worlds.preregister('cancelled', { world: first, season: 1 }).booked, true);
    assert.throws(() => worlds.lifecycle({ world: first, season: 1, type: 'admissions', before: false, value: false },
      () => assert.fail()), { status: 409 });
    worlds.lifecycle({ world: first, season: 1, type: 'admissions', before: true, value: false }, () => {});
    assert.throws(() => worlds.preregister('novice', { world: first, season: 1 }), { status: 409 });
    assert.equal(worlds.preregister('cancelled', { world: first, season: 1, cancel: true }).booked, false);

    db.close();
    db = new DatabaseSync(file);
    worlds = lobbyWorlds(db, legacy(clock), clock);
    const booked = worlds.catalogue('konung').upcoming.find((row) => row.id === first);
    assert.equal(booked.booked, true);
    assert.equal(booked.admissions, false);
    worlds.lifecycle({ world: first, season: 1, type: 'admissions', before: false, value: true }, () => {});
    now = startsAt;
    const home = worlds.realm(first, 'konung');
    const other = worlds.realm(second, 'konung');
    const homeState = worlds.enter(home, first, 'konung', 'Дом Севера');
    worlds.enter(other, second, 'konung', 'Дом Моря');
    const construction = { action: 'build', city: homeState.house.capital, kind: 'granary' };
    home.order('konung', { request: 'managed-granary-1', season: 1, command: construction });
    worlds.record('konung', first, 1);
    assert.equal(home.state('konung').cities[0].queue[0].kind, 'granary');
    assert.equal(other.state('konung').cities[0].queue.length, 0);
    assert.equal(worlds.catalogue('konung').resume.id, first);
    const player = worlds.adminWorld(first).players.find(({ id }) => id === 'konung');
    assert.equal(player.name, 'Дом Севера');
    assert.equal(player.settlements, 1);

    worlds.lifecycle({ world: first, season: 1, type: 'rename', before: 'Альвхейм', value: 'Новый Альвхейм' }, () => {});
    db.close();
    db = new DatabaseSync(file);
    worlds = lobbyWorlds(db, legacy(clock), clock);
    assert.equal(worlds.adminWorld(first).title, 'Новый Альвхейм');
    assert.equal(worlds.realm(first, 'konung').state('konung').cities[0].queue[0].kind, 'granary');
    assert.equal(worlds.realm(second, 'konung').state('konung').cities[0].queue.length, 0);
    for (const id of [first, second]) {
      const def = db.prepare('SELECT seed FROM kingdom_public_worlds WHERE id=?').get(id);
      assert.equal(worlds.realm(id, 'konung').state('konung').seed, def.seed);
    }

    now += 31 * 24 * HOUR / 10;
    const summary = worlds.adminWorld(first);
    assert.equal(summary.number, 2);
    assert.equal(summary.latestResults[0].world, first);
    assert.equal(summary.latestResults[0].rows[0].name, 'Дом Севера');
    assert.equal(worlds.archive('konung').find((item) => item.world === first).name, 'Дом Севера');
    assert.equal(worlds.rankings({ world: first, season: 1 })[0].name, 'Дом Севера');
    const previous = worlds.catalogue('konung').worlds.find((item) => item.id === 'league-original');
    assert.match(previous.play, /^\/play\?world=league-original$/);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
