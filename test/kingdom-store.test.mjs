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
