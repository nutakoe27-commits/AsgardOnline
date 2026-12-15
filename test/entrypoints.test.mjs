import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('the hall opens the kingdom client and classic bookmarks keep their own URLs', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'asgard-entry-'));
  const server = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], {
    env: { ...process.env, ASGARD_DATA: dir, ASGARD_SEASON_START: '', HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const closed = once(server, 'close');
  t.after(async () => {
    server.kill();
    await closed;
    await rm(dir, { recursive: true, force: true });
  });
  const lines = createInterface({ input: server.stdout });
  const [line] = await Promise.race([
    once(lines, 'line'),
    closed.then(() => { throw Error('Server exited before listening'); })
  ]);
  const port = line.match(/^Asgard Online on port (\d+)$/)?.[1];
  assert.ok(port);
  const origin = 'http://127.0.0.1:' + port;
  const lobby = await (await fetch(origin + '/')).text();
  assert.match(lobby, /id="hall-nav"/);
  assert.match(lobby, /id="phone-nav"/);
  assert.match(lobby, /id="identity"/);
  assert.doesNotMatch(lobby, /id="rail-nav"/);
  assert.match(lobby, /src="[^"]+\/live-lobby\.mjs"/);
  assert.match(await (await fetch(origin + '/lobby')).text(), /id="hall-nav"/);
  const menu = await (await fetch(origin + '/?legacy=1')).text();
  const launchers = menu.match(/<nav id="sections"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...launchers.matchAll(/href="([^"]+)"/g)].map(match => match[1]),
    ['/kingdom', '/#worlds', '/#honour', '/#profile', '/#settings']);
  const kingdom = await fetch(origin + '/kingdom');
  assert.equal(kingdom.status, 200);
  assert.match(await kingdom.text(), /data-interface="kingdom"/);
  assert.equal((await fetch(origin + '/api/kingdom/state')).status, 401);
  const training = await (await fetch(origin + '/?training=guide')).text();
  assert.match(training, /name="asgard-edition" content="season"/);
  assert.match(training, /id="landing-guide"/);
  const course = await (await fetch(origin + '/?training=course')).text();
  assert.match(course, /name="asgard-edition" content="season"/);
  assert.match(course, /id="map"/);
  assert.doesNotMatch(course, /class="lesson-board"|id="section-view"/);
  assert.match(menu, /id="section-view" hidden/);
  for (const [bookmark, target] of [
    ['/?mode=practice', '/?training=1'],
    ['/?mode=shared', '/'],
    ['/?mode=practice&training=realm', '/?training=realm'],
    ['/?mode=shared&lang=ru', '/?lang=ru']
  ]) {
    const redirect = await fetch(origin + bookmark, { redirect: 'manual' });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('location'), target);
    assert.equal(redirect.headers.get('cache-control'), 'no-store');
    const page = await fetch(origin + target);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('cache-control'), 'private, no-store');
    assert.match(page.headers.get('set-cookie'), /^asgard_visit=/);
    assert.match(await page.text(), target.includes('training=') ? /name="asgard-edition" content="season"/ : /name="asgard-edition" content="hall"/);
  }
  assert.match(await (await fetch(origin + '/play?world=swift')).text(), /name="asgard-edition" content="season"/);
  for (const mode of ['practice', 'shared']) {
    const page = await fetch(origin + '/chronicles?mode=' + mode);
    assert.match(await page.text(), /name="asgard-edition" content="chronicles"/);
  }
  const saga = await fetch(origin + '/saga');
  assert.match(await saga.text(), /<title>Asgard Online/);
  for (const asset of ['/menu.css', '/actions.css', '/menu.mjs', '/settings.mjs', '/settings.css', '/visit.mjs', '/menu-atlas.webp', '/menu-atlas-coast.webp', '/menu-seals.webp', '/menu-grain.webp', '/league.css', '/league.mjs', '/plot-materials.mjs', '/map-wildlife.mjs', '/art/land.webp', '/art/materials.webp', '/hover-help.css', '/hover-help.mjs', '/league-help.mjs', '/archive-help.mjs', '/season-rules.mjs', '/field-desk.mjs', '/encyclopedia.mjs', '/hall.css', '/fjord.webp', '/company.webp', '/workshops.webp']) {
    const response = await fetch(origin + asset);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    await response.arrayBuffer();
  }
});
