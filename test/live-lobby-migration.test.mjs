import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { neighbours, valid } from '../public/league-map.mjs';
import { expectHTTP, fixture, project, viewport } from './fixtures/kingdom-http.mjs';

const revision = '21a3c02';
const scope = '?hub=1&world=kingdom-midgard';
const capitalOf = (snapshot) => snapshot.cities.find((city) => city.k === snapshot.house.capital);
const scoutOf = (snapshot) => snapshot.companies.find((unit) => unit.house === snapshot.house.id && unit.kind === 'scout');

test('existing Midgard accounts, stocks, construction and field orders reopen from the pre-lobby database', async (t) => {
  const local = await fixture(t);
  const oldSource = join(local.dir, 'pre-lobby');
  const archive = join(local.dir, 'pre-lobby.tar');
  const data = join(local.dir, 'same-world-data');
  await mkdir(oldSource);
  execFileSync('git', ['archive', '-o', archive, revision], { cwd: project });
  execFileSync('tar', ['-xf', archive, '-C', oldSource]);

  const old = await local.start({ source: oldSource, data });
  const account = 'Старая-Пристань';
  const cookie = await old.account(account);
  const joined = await old.enter(cookie);
  const capital = joined.house.capital;
  const scout = scoutOf(joined);
  const nearby = await old.state(cookie, viewport(capital, 4));
  const destination = neighbours(capital).find((k) =>
    ['Grassland', 'Plains', 'Forest', 'Hill', 'Desert'].includes(nearby.region.tiles[k]?.ground));
  assert.ok(valid(destination), 'Expected at least one reachable neighbouring hex for the initial capital');

  const granary = { action: 'build', city: capital, kind: 'granary' };
  const buildingRequest = randomUUID();
  await old.order(cookie, granary, { request: buildingRequest });
  const saved = await old.order(cookie, { action: 'march', unit: scout.id, k: destination });
  assert.equal(capitalOf(saved).queue[0].kind, 'granary');
  assert.equal(scoutOf(saved).orders[0].k, destination);
  assert.equal(saved.house.stock.timber, joined.house.stock.timber - 70);
  assert.equal(saved.house.stock.stone, joined.house.stock.stone - 20);
  await old.stop();

  {
    const database = new DatabaseSync(join(data, 'world.sqlite'), { readOnly: true });
    try {
      assert.equal(database.prepare("SELECT name FROM sqlite_schema WHERE name='kingdom_world_checkpoints'").get(), undefined);
      assert.ok(database.prepare('SELECT state FROM kingdom_checkpoint WHERE id=1').get()?.state);
    } finally { database.close(); }
  }

  const current = await local.start({ data });
  const login = await current.account(account, 'login');
  const catalogue = expectHTTP(await current.call('/api/lobby-world/catalogue', undefined, login));
  assert.equal(catalogue.account.name, account);
  assert.equal(catalogue.resume.id, 'kingdom-midgard');
  assert.equal(catalogue.resume.season, saved.season);
  assert.equal(catalogue.resume.player.name, account);
  assert.match(catalogue.resume.play, /^\/kingdom\?mode=shared&world=kingdom-midgard$/);
  assert.ok(catalogue.active.some(({ id }) => id === 'kingdom-midgard'));
  assert.ok(catalogue.resume.player.orders.some(({ label }) => label === 'Амбар'));

  const migrated = await current.state(login, scope);
  assert.equal(migrated.world, 'kingdom-midgard');
  assert.equal(migrated.house.id, saved.house.id);
  assert.equal(migrated.house.capital, capital);
  assert.equal(capitalOf(migrated).name, account);
  assert.deepEqual(migrated.house.stock, saved.house.stock);
  assert.deepEqual(capitalOf(migrated).queue, capitalOf(saved).queue);
  assert.deepEqual(scoutOf(migrated).orders, scoutOf(saved).orders);
  assert.deepEqual((await current.state(cookie, viewport(capital))).house.stock, saved.house.stock);

  const repeated = await current.order(login, granary, { request: buildingRequest, region: scope });
  assert.deepEqual(repeated.house.stock, saved.house.stock);
  assert.equal(capitalOf(repeated).queue.length, 1);
  assert.equal(repeated.revision, migrated.revision);

  await local.advance(migrated.pulseMilliseconds * 3);
  const progressed = await current.state(login, scope);
  assert.equal(scoutOf(progressed).k, destination);
  assert.deepEqual(scoutOf(progressed).orders, []);
  assert.equal(capitalOf(progressed).queue[0].kind, 'granary');

  await local.advance(migrated.step * 4);
  const completed = await current.state(login, scope);
  assert.ok(capitalOf(completed).buildings.includes('granary'));
  assert.equal(capitalOf(completed).queue.length, 0);
  await current.stop();

  const database = new DatabaseSync(join(data, 'world.sqlite'), { readOnly: true });
  try {
    assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally { database.close(); }
});
