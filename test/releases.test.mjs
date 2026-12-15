import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { mkdtempSync, rmSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { provision } from '../crm/access.mjs';
import { displayReleaseName } from '../crm/release-names.mjs';
import { stageBuild } from '../crm/release-builds.mjs';
import { releaseStore } from '../crm/releases.mjs';
import { seasonService } from '../league-store.mjs';
import { PERIOD } from '../public/league-map.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
test('old release labels resolve to feature names and keep custom titles', () => {
  const prior = { id: 'be3c89cc22b9c454b0f57feeca979441', created: Date.UTC(2026, 11, 7, 23) };
  for (const label of ['eb3b9f4', 'eb3b9f4 Replace plain game actions']) {
    assert.equal(displayReleaseName({ ...prior, label }), 'Кнопки действий и навигация в Совете дома');
  }
  assert.equal(
    displayReleaseName({ ...prior, label: 'Проверка кнопок на телефоне' }),
    'Проверка кнопок на телефоне',
  );
  assert.match(displayReleaseName({ ...prior, id: 'unknown', label: '' }), /^Выпуск от 8 декабря 2026/);
});

test('two releases deliver complete separate clients, stable cohorts and durable match rules', async (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'asgard-release-'));
  const reserved = createServer().listen(0, '127.0.0.1');
  await once(reserved, 'listening');
  const adminPort = reserved.address().port;
  await new Promise((resolve) => reserved.close(resolve));
  let child, closed, port, db;
  async function start() {
    child = spawn(process.execPath, [join(root, 'server.mjs')], {
      env: {
        ...process.env,
        PORT: '0',
        HOST: '127.0.0.1',
        ASGARD_DATA: temp,
        ASGARD_SEASON_START: '',
        ASGARD_CRM_HOST: 'admin.test',
        ASGARD_CRM_PORT: String(adminPort),
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    closed = once(child, 'close');
    const [line] = await Promise.race([
      once(createInterface({ input: child.stdout }), 'line'),
      closed.then(() => {
        throw Error('server exited');
      }),
    ]);
    port = Number(line.match(/port (\d+)/)[1]);
  }
  async function stop() {
    if (child) {
      child.kill();
      await closed;
      child = null;
    }
  }
  t.after(async () => {
    await stop();
    db?.close();
    rmSync(temp, { recursive: true, force: true });
  });
  await start();
  db = new DatabaseSync(join(temp, 'world.sqlite'));
  const source = join(root, 'public'),
    lib = join(temp, 'releases');
  const releases = releaseStore(db, lib, source);
  function call(admin, path, cookie, input) {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: '127.0.0.1',
          port: admin ? adminPort : port,
          path,
          method: input ? 'POST' : 'GET',
          headers: {
            Host: admin ? 'admin.test' : 'game.test',
            Origin: admin ? 'https://admin.test' : 'https://game.test',
            Cookie: cookie || '',
            'Content-Type': 'application/json',
          },
        },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (part) => (body += part));
          res.on('end', () =>
            resolve({
              code: res.statusCode,
              headers: res.headers,
              body: res.headers['content-type']?.includes('application/json') ? JSON.parse(body) : body,
            }),
          );
        },
      );
      req.on('error', reject);
      req.end(input ? JSON.stringify(input) : undefined);
    });
  }
  const game = (...args) => call(false, ...args),
    crm = (...args) => call(true, ...args);
  async function cookie(response) {
    const r = await response;
    assert.equal(r.code, 200, JSON.stringify(r.body));
    return r.headers['set-cookie'][0].split(';')[0];
  }
  const owner = await cookie(crm('/api/login', null, await provision(db, 'owner', 'owner')));
  const viewer = await cookie(crm('/api/login', null, await provision(db, 'viewer', 'viewer')));
  const account = (name) => game('/api/account/register', null, { name, password: 'a-local-password' });
  const first = await cookie(account('Ворон')),
    second = await cookie(account('Медведь'));
  const [a, b] = ['ворон', 'медведь'].map(
    (login) => db.prepare('SELECT player FROM accounts WHERE login=?').get(login).player,
  );
  const state = async () => (await crm('/api/releases', owner)).body;
  const stable = (await state()).stable;
  const shippedName = readFileSync(join(root, 'RELEASE_NAME'), 'utf8').trim();
  assert.equal((await state()).builds[0].label, shippedName);
  // An installed volume can still have the abbreviated commit saved by the old installer.
  db.prepare('UPDATE release_builds SET label=? WHERE id=?').run('2d71a66', stable);
  assert.equal(stageBuild(db, lib, source, '2d71a66'), stable);
  assert.equal(db.prepare('SELECT label FROM release_builds WHERE id=?').get(stable).label, shippedName);
  const candidateDir = join(temp, 'candidate');
  cpSync(source, candidateDir, { recursive: true });
  const edit = (file, find, replace) => {
    const dest = join(candidateDir, file),
      value = readFileSync(dest, 'utf8');
    assert.ok(value.includes(find));
    writeFileSync(dest, value.replace(find, replace));
  };
  edit('menu.html', '<title>', '<title>TEST RELEASE ');
  edit('live-lobby.mjs', 'export async function api', '// candidate javascript\nexport async function api');
  edit(
    'league-engine.mjs',
    'export function overview(w) {\n  return {',
    'export function overview(w) {\n  return { releaseProbe:true,',
  );
  writeFileSync(join(temp, 'RELEASE_NAME'), 'Проверка маршрута разведчика\n');
  const candidate = stageBuild(db, lib, candidateDir);
  assert.equal(stageBuild(db, lib, candidateDir, 'Same contents'), candidate);
  const { builds } = await state();
  assert.deepEqual(
    builds.map((b) => [b.number, b.label]),
    [
      [2, 'Проверка маршрута разведчика'],
      [1, shippedName],
    ],
  );
  assert.equal(builds.length, 2);
  assert.equal((await state()).stable, stable);
  assert.equal((await crm('/api/releases')).code, 401);
  const launch = {
    engine: 'league',
    title: 'Альвхейм',
    speed: 12,
    rules: { production: 175, damage: 120 },
    rulesBuild: candidate,
    request: randomUUID(),
  };
  assert.equal((await crm('/api/worlds', viewer, launch)).code, 403);
  assert.equal((await crm('/api/worlds', owner, { ...launch, speed: 0 })).code, 400);
  assert.equal((await crm('/api/worlds', owner, { ...launch, rules: { food: 1000 } })).code, 400);
  assert.equal((await crm('/api/worlds', owner, { ...launch, rulesBuild: 'f'.repeat(32) })).code, 400);
  const started = await crm('/api/worlds', owner, launch);
  assert.equal(started.code, 201, JSON.stringify(started.body));
  const newWorld = started.body.id;
  assert.equal((await crm('/api/worlds', owner, launch)).body.id, newWorld);
  assert.equal((await crm('/api/worlds', owner, { ...launch, speed: 15 })).code, 409);
  assert.equal(
    (await crm('/api/worlds', owner, { ...launch, request: randomUUID(), title: 'АЛЬВХЕЙМ' })).code,
    409,
  );
  const freshWorld = (await game('/api/hall')).body.worlds.find((w) => w.id === newWorld);
  assert.equal(freshWorld.end - freshWorld.start, PERIOD / 12);
  assert.equal(freshWorld.rules.production, 175);
  const landed = await game('/api/season/order?world=' + newWorld, first, {
    action: 'join',
    name: 'Новый дом',
    season: 1,
    request: 'land-in-new-world',
  });
  assert.equal(landed.code, 200, JSON.stringify(landed.body.error));
  assert.equal(landed.body.season.releaseProbe, true);
  assert.equal((await game('/api/hall/leaders?world=' + newWorld)).body.count, 1);
  assert.equal((await game('/api/season/ranking?world=' + newWorld)).code, 200);
  assert.equal((await game('/api/account/supplies', first)).body.worlds[newWorld].season, 1);
  assert.equal(
    (await crm('/api/audit', owner)).body.rows.filter((r) => r.world === newWorld && r.type === 'launch')
      .length,
    1,
  );
  const editRelease = async (action, options = {}) => ({
    action,
    revision: (await state()).rev,
    request: randomUUID(),
    reason: 'Тест раздачи',
    ...options,
  });
  const pin = await editRelease('pin', { players: [a], build: candidate });
  assert.equal((await crm('/api/releases', viewer, pin)).code, 403);
  assert.equal((await crm('/api/releases', owner, { ...pin, players: ['unknown'] })).code, 400);
  const publish = async (spec) => {
    const r = await crm('/api/releases', owner, spec);
    assert.equal(r.code, 200, JSON.stringify(r.body));
    return r.body.revision;
  };
  const rev = await publish(pin);
  assert.equal(await publish(pin), rev);
  assert.equal((await crm('/api/releases', owner, { ...pin, build: stable })).code, 409);
  assert.equal((await crm('/api/releases', owner, { ...pin, request: randomUUID() })).code, 409);
  const lookup = (await crm('/api/releases/accounts?q=' + encodeURIComponent('ВоР'), viewer)).body.accounts;
  assert.deepEqual(lookup, [{ player: a, name: 'Ворон', id: candidate, via: 'pin' }]);
  const page = await game('/', first);
  assert.match(page.body, /<title>TEST RELEASE/);
  assert.equal(page.headers['vary'], 'Cookie');
  assert.equal(page.headers['x-asgard-release'], candidate);
  const asset = page.body.match(/src="([^"]+\/live-lobby\.mjs)"/)[1];
  assert.ok(asset.includes(candidate));
  assert.match(
    (await game('/_build/' + candidate + '/menu.css')).body,
    new RegExp('/_build/' + candidate + '/fjord.webp'),
  );
  assert.equal((await game('/_build/' + candidate + '/menu.html', second)).code, 404);
  assert.doesNotMatch((await game('/', second)).body, /TEST RELEASE/);
  assert.equal((await game('/api/release')).body.build, stable);
  // A second device with the same account receives exactly the same build.
  const secondDevice = await cookie(
    game('/api/account/login', null, { name: 'Ворон', password: 'a-local-password' }),
  );
  assert.equal((await game('/api/release', secondDevice)).body.build, candidate);

  const room = (await game('/api/lobby/create', first, { title: 'Проверка', hours: 2 })).body;
  await game('/api/lobby/join', second, { invite: room.invite });
  assert.equal((await game('/api/lobby/start', first, { id: room.id })).code, 200);
  const privateState = () => game('/api/season/state?world=' + room.id, second);
  assert.equal((await privateState()).body.season.releaseProbe, true);

  await publish(await editRelease('rollout', { build: candidate, percent: 10 }));
  const ids = Array.from({ length: 350 }, (_, i) => 'cohort-' + i);
  const subset = ids.filter((id) => releases.forPlayer(id).id === candidate);
  assert.ok(subset.length > 5 && subset.length < 65);
  const split = await publish(await editRelease('rollout', { build: candidate, percent: 40 }));
  assert.ok(subset.every((id) => releases.forPlayer(id).id === candidate));
  await publish(await editRelease('stop'));
  assert.equal(releases.forPlayer(a).via, 'pin');
  assert.equal(releases.forPlayer(b).id, stable);
  await publish(await editRelease('unpin', { players: [a] }));
  assert.equal((await game('/api/release', first)).body.build, stable);
  const oldAsset = await game(asset, first);
  assert.match(oldAsset.body, /candidate javascript/);
  assert.match(oldAsset.headers['cache-control'], /immutable/);
  const all = await publish(await editRelease('publish', { build: candidate }));
  assert.equal((await game('/api/release')).body.build, candidate);
  assert.equal((await game('/api/season/state?world=classic', first)).body.season.releaseProbe, undefined);
  let now = 0;
  const rotating = seasonService(db, () => now, undefined, {
    scope: 'season-release-test',
    engineFor: releases.engine,
  });
  assert.equal(rotating.view(b).season.releaseProbe, true);
  await publish(await editRelease('restore', { target: rev }));
  assert.equal(rotating.view(b).season.releaseProbe, true);
  now = PERIOD;
  assert.equal(rotating.view(b).season.number, 2);
  assert.equal(rotating.view(b).season.releaseProbe, undefined);
  await stop();
  await start();
  const restoredWorld=(await game('/api/season/state?world='+newWorld,first)).body;
  assert.equal(restoredWorld.season.management.damage,120);
  assert.equal(restoredWorld.season.releaseProbe,true);
  assert.equal(restoredWorld.me.name,'Новый дом');
  assert.equal((await state()).rev, all + 1);
  assert.equal((await state()).stable, stable);
  assert.equal((await game('/api/release', first)).body.build, candidate);
  assert.equal((await game('/api/release', second)).body.build, stable);
  assert.equal((await privateState()).body.season.releaseProbe, true);
  assert.equal((await crm('/api/releases/state?revision=' + rev, owner)).body.pins[0].player, a);
  assert.equal((await state()).history[0].actor, 'owner');
  await publish(await editRelease('restore', { target: split }));
  assert.deepEqual((await state()).rollout, { build: candidate, percent: 40 });
  assert.equal((await state()).pins[0].player, a);
  // Deploying another container image on the existing volume only installs its client.
  assert.equal(releaseStore(db, lib, candidateDir).forPlayer(null).id, stable);
});

test('installed build promotion checks the reviewed revision and build before clearing assignments', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'asgard-promotion-'));
  const db = new DatabaseSync(join(temp, 'world.sqlite'));
  t.after(() => {
    db.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const source = join(root, 'public');
  const library = join(temp, 'releases');
  db.exec('CREATE TABLE accounts(player TEXT PRIMARY KEY, name TEXT NOT NULL)');
  const store = releaseStore(db, library, source);
  const old = join(temp, 'old');
  cpSync(source, old, { recursive: true });
  writeFileSync(join(old, 'menu.html'), '<p>Previous client</p>');
  const previous = stageBuild(db, library, old, 'Исходная сборка');
  store.change('admin', { action: 'publish', build: previous, request: randomUUID(), revision: 1, reason: 'Исходная раздача' });
  const promote = (revision, id) => spawnSync(process.execPath, [join(root, 'crm/publish-installed.mjs'), String(revision), id],
    { encoding: 'utf8', env: { ...process.env, ASGARD_DATA: temp } });
  for (const [rev, id] of [[1, store.installed], [2, previous]]) {
    const result = promote(rev, id);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Публикация отменена/);
    assert.equal(store.settings().stable, previous);
  }
  const ok = promote(2, store.installed);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout.trim(), store.installed);
  assert.equal(store.settings().stable, store.installed);
  assert.equal(store.settings().rev, 3);
});
