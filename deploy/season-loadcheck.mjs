// Exercises independent browser sessions against a disposable loopback server and database.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'asgard-load-'));
const server = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], {
  env: { ...process.env, ASGARD_DATA: dir, ASGARD_SEASON_START: '', HOST: '127.0.0.1', PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit']
});
const done = once(server, 'exit');
try {
  const [line] = await Promise.race([
    once(createInterface({ input: server.stdout }), 'line'),
    done.then(() => {
      throw Error('The test server exited before it opened its port.');
    })
  ]);
  const port = line.match(/^Asgard Online on port (\d+)$/)?.[1];
  assert.ok(port);
  const base = 'http://127.0.0.1:' + port + '/api/season/',
    headers = { 'content-type': 'application/json' };
  const people = [];
  const durations = [];
  async function call(url, body, cookie, record = false) {
    const start = performance.now();
    const res = await fetch(base + url, {
      method: body ? 'POST' : 'GET',
      headers: { ...headers, ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json();
    if (record) durations.push(performance.now() - start);
    return { res, data, cookie: res.headers.get('set-cookie')?.split(';')[0] };
  }
  async function batch(count, workers, op) {
    let i = 0;
    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (i < count) {
          const j = i++;
          await op(j);
        }
      })
    );
  }
  await batch(1000, 12, async (i) => {
    const { cookie, data } = await call('session', {}),
      season = data.season.number;
    assert.equal(data.me, null);
    const join = await call(
      'order',
      { season, request: 'join-seat', action: 'join', name: 'Проверка ' + i },
      cookie
    );
    assert.equal(join.res.status, 200);
    const found = await call(
      'order',
      { season, request: 'found-city', action: 'found', id: join.data.me.units[0].id },
      cookie
    );
    assert.equal(found.res.status, 200);
    people[i] = { cookie, season, seat: found.data.me.seat };
  });
  assert.equal(new Set(people.map((p) => p.seat)).size, 1000);
  const late = await call('session', {});
  assert.equal(late.data.season.count, 1000);
  assert.equal(
    (
      await call(
        'order',
        { season: late.data.season.number, request: 'join-full', action: 'join' },
        late.cookie
      )
    ).res.status,
    400
  );
  const began = performance.now();
  await batch(3000, 16, async (i) => {
    const { cookie, season } = people[i % 1000];
    const op =
      i % 10 === 0
        ? await call(
            'order',
            { season, request: 'research-' + i, action: 'research', name: 'Mining' },
            cookie,
            true
          )
        : await call('state', null, cookie, true);
    assert.equal(op.res.status, 200);
  });
  durations.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      players: people.length,
      requests: durations.length,
      throughput: ((3000 * 1000) / (performance.now() - began)).toFixed(1),
      p95: durations[2850].toFixed(1),
      p99: durations[2970].toFixed(1)
    })
  );
} finally {
  server.kill('SIGTERM');
  await done;
  await rm(dir, { recursive: true, force: true });
}
