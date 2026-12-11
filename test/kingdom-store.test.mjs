import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { col, row, tile } from '../public/league-map.mjs';

test('new-world orders are isolated, idempotent and recover across a database reopen', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'kingdom-store-'));
  const dbPath = join(tmp, 'world.sqlite');
  let db = new DatabaseSync(dbPath);
  let now = 0;
  const service = () => kingdomService(db, () => now, 1000);
  try {
    db.exec("CREATE TABLE old_world(state TEXT); INSERT INTO old_world VALUES('old season')");
    const active = service();
    const one = active.enter('one', 'Храфнхейм');
    const two = active.enter('two', 'Северный порт');
    assert.notEqual(one.house.capital, two.house.capital);
    assert.equal(active.state('two').cities.some((city) => city.k === one.house.capital), false);
    const k = one.house.capital;
    const order = { request: 'mine-order-one',
      command: { action: 'develop', city: k, k: tile(col(k) + 1, row(k)), kind: 'mine' } };
    assert.throws(() => active.order('two', order), /только своим поселением/);
    const paid = active.order('one', order);
    assert.equal(paid.house.stock.timber, 80);
    const duplicate = active.order('one', order);
    assert.deepEqual(duplicate, paid);
    assert.throws(() => active.order('one', { ...order, command: { ...order.command, kind: 'quarry' } }), /другому приказу/);
    db.close();
    db = new DatabaseSync(dbPath);
    now = 3000;
    const after = service();
    const saved = after.state('one');
    assert.equal(saved.tick, 3);
    assert.equal(saved.outposts[0].kind, 'mine');
    assert.equal(saved.forecast.production.iron, 5);
    assert.equal(after.order('one', order).cities[0].queue.length, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_orders').get().n, 1);
    assert.equal(db.prepare('SELECT state FROM old_world').get().state, 'old season');
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a finished shared season remains in the saga archive after the next season starts', () => {
  const db = new DatabaseSync(':memory:');
  let now = 0;
  const game = kingdomService(db, () => now, 1000);
  try {
    const first = game.enter('clan', 'Храфнхейм');
    assert.equal(first.season, 1);
    now = 720000;
    const end = game.state('clan');
    assert.equal(end.result.ranking[0].name, 'Храфнхейм');
    assert.deepEqual(end.result, game.state('clan').result);
    now = end.nextSeason;
    const second = game.enter('clan', 'Новый Храфнхейм');
    assert.equal(second.season, 2);
    assert.equal(second.tick, 0);
    const [archive] = game.archive('clan');
    assert.equal(archive.season, 1);
    assert.equal(archive.place, 1);
    assert.ok(archive.deeds[0].text.includes('Храфнхейм'));
    assert.throws(() => game.order('clan', { season: 1, request: 'first-epoch-retry',
      command: { action: 'learn', kind: 'assembly' } }), /новый сезон/);
  } finally { db.close(); }
});
