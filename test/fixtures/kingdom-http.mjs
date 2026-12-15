import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { Agent, request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const project = fileURLToPath(new URL('../..', import.meta.url));
const testPassword = 'temporary local account 73';
const adminHost = 'admin.test';

export function expectHTTP(response, status = 200) {
  assert.equal(response.status, status, `${response.status} ${response.path} ${response.data?.error ?? ''}`);
  return response.data;
}

export function viewport(center, radius = 8, revision) {
  const search = new URLSearchParams({ center, radius });
  if (revision !== undefined) search.set('revision', revision);
  return `?${search}`;
}

export async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'asgard-kingdom-test-'));
  const clockPath = join(dir, 'clock');
  const epoch = Date.now();
  let time = epoch;
  const servers = [];

  async function setTime(next) {
    assert.ok(Number.isSafeInteger(next) && next >= time);
    const staged = `${clockPath}.next`;
    await writeFile(staged, String(next));
    await rename(staged, clockPath);
    time = next;
  }

  async function start({ source = project, data = join(dir, 'data'), admin = false } = {}) {
    await mkdir(data, { recursive: true });
    let adminPort;
    if (admin) {
      const reserved = createServer().listen(0, '127.0.0.1');
      await once(reserved, 'listening');
      adminPort = reserved.address().port;
      await new Promise((resolve) => reserved.close(resolve));
    }
    const clockModule = fileURLToPath(new URL('./kingdom-clock.mjs', import.meta.url));
    const child = spawn(process.execPath, ['--import', clockModule, join(source, 'server.mjs')], {
      cwd: source,
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0', ASGARD_DATA: data,
        ASGARD_CRM_HOST: admin ? adminHost : '', ASGARD_CRM_PORT: adminPort ? String(adminPort) : '',
        ASGARD_SECURE_COOKIE: '', ASGARD_TEST_CLOCK_FILE: clockPath, NODE_OPTIONS: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-6000); });
    const exit = once(child, 'exit');
    const output = createInterface({ input: child.stdout });
    const agent = new Agent({ keepAlive: true, maxSockets: 1100, maxFreeSockets: 1100 });
    const server = {
      pid: child.pid,
      data,
      disconnect() { agent.destroy(); },
      async stop(signal = 'SIGTERM') {
        agent.destroy();
        if (child.exitCode === null && child.signalCode === null) child.kill(signal);
        await exit;
      },
    };
    servers.push(server);
    let port;
    try {
      port = await Promise.race([
        (async () => {
          for await (const line of output) {
            const listening = /^Asgard Online on port (\d+)$/.exec(line);
            if (listening) return Number(listening[1]);
          }
          throw Error('Local server closed stdout before opening its port.');
        })(),
        exit.then(() => { throw Error('Local server exited before opening its port.'); }),
      ]);
    } catch (error) {
      throw Error(`${error.message}\n${stderr}`, { cause: error });
    }

    const call = (path, body, cookie, crm = false) => new Promise((resolve, reject) => {
      assert.match(path, /^\//);
      const method = body === undefined ? 'GET' : 'POST';
      const headers = { ...(cookie && { cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(path === '/api/visit' && { Origin: 'http://127.0.0.1:' + port }),
        ...(crm && { Host: adminHost, Origin: 'https://' + adminHost }) };
      const req = request({ host: '127.0.0.1', port: crm ? adminPort : port, agent, path, method, headers }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => {
          const bytes = Buffer.concat(chunks);
          try {
            const type = res.headers['content-type'];
            resolve({ path, status: res.statusCode, data: bytes.length ?
              (type?.includes('application/json') ? JSON.parse(bytes.toString()) : bytes.toString()) : null,
              headers: res.headers, size: bytes.length, serverTime: Number(res.headers['x-asgard-time']),
              cookie: res.headers['set-cookie']?.[0]?.split(';')[0] });
          } catch (error) {
            reject(Error(`Invalid response from ${path} (${res.statusCode})`, { cause: error }));
          }
        });
      });
      req.setTimeout(60_000, () => req.destroy(Error(`Timed out while calling ${path}`)));
      req.on('error', reject);
      req.end(body === undefined ? undefined : JSON.stringify(body));
    });
    server.call = (path, body, cookie) => call(path, body, cookie);
    if (admin) server.crm = (path, body, cookie) => call(path, body, cookie, true);

    server.account = async (name, action = 'register') => {
      const response = await server.call(`/api/account/${action}`, { name, password: testPassword });
      expectHTTP(response);
      assert.match(response.cookie, /^asgard=[a-f0-9]{64}$/);
      return response.cookie;
    };
    server.enter = async (cookie) => expectHTTP(await server.call('/api/kingdom/session', {}, cookie));
    server.state = async (cookie, region = '') => expectHTTP(await server.call(`/api/kingdom/state${region}`, undefined, cookie));
    server.order = async (cookie, command, { season = 1, request = randomUUID(), region = '' } = {}) =>
      expectHTTP(await server.call(`/api/kingdom/order${region}`, { season, request, command }, cookie));
    return server;
  }

  async function close() {
    await Promise.allSettled(servers.map((server) => server.stop()));
    await rm(dir, { recursive: true, force: true });
  }

  await setTime(epoch);
  t?.after(close);
  return { dir, epoch, start, close, advance: (milliseconds) => setTime(time + milliseconds) };
}
