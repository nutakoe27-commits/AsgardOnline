import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { parseArgs, promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { CAPACITY, col, row, tile } from '../public/league-map.mjs';
import { expectHTTP, fixture, viewport } from '../test/fixtures/kingdom-http.mjs';

const exec = promisify(execFile);
const { values } = parseArgs({ options: {
  players: { type: 'string', default: String(CAPACITY) },
  seconds: { type: 'string', default: '60' },
  'wave-ms': { type: 'string', default: '2500' },
} });
const players = Number(values.players);
const seconds = Number(values.seconds);
const waveMs = Number(values['wave-ms']);
assert.ok(Number.isInteger(players) && players >= 2 && players <= CAPACITY);
assert.ok(Number.isFinite(seconds) && seconds >= 1);
assert.ok(Number.isInteger(waveMs) && waveMs >= 100);

const host = { os: `${platform()} ${release()}`, arch: arch(), cores: cpus().length, cpu: cpus()[0]?.model,
  ramMiB: Math.round(totalmem() / 1024 ** 2), node: process.version };
const round = (value) => Math.round(value * 10) / 10;

async function rss(pid) {
  const { stdout } = await exec('ps', ['-o', 'rss=', '-p', String(pid)]);
  const kib = Number(stdout.trim());
  assert.ok(kib > 0);
  return round(kib / 1024);
}

async function provision(operation) {
  const people = [];
  let index = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (index < players) {
      const current = index++;
      people[current] = await operation(current);
    }
  }));
  return people;
}

function clientOf(cookie, { house, companies, pulseMilliseconds, tick }) {
  const scout = companies.find((unit) => unit.house === house.id);
  assert.ok(scout);
  assert.ok(pulseMilliseconds > 0);
  const capital = house.capital;
  const mine = tile(col(capital) + 1, row(capital));
  const pan = tile(col(capital) + 4, row(capital));
  return { cookie, capital, scout: scout.id, mine, pan, pulseMilliseconds, tick, orders: 0 };
}

function workload(client, wave, index) {
  if ((index + wave) % 5 === 0) {
    const issued = client.orders++;
    const command = issued === 0 ? { action: 'march', unit: client.scout, k: client.mine }
      : issued === 2 ? { action: 'develop', city: client.capital, kind: 'mine', k: client.mine }
        : { action: 'workers', city: client.capital, job: 'craft', count: issued % 3 };
    return { operation: command.action, path: `/api/kingdom/order${viewport(client.capital)}`,
      body: { season: 1, request: randomUUID(), command } };
  }
  if ((index + wave) % 5 === 1) return { operation: 'map-pan', path: `/api/kingdom/state${viewport(client.pan)}` };
  if ((index + wave) % 5 === 2 && client.homeRevision !== undefined) return { operation: 'map-poll',
    path: `/api/kingdom/state${viewport(client.capital, 8, client.homeRevision)}` };
  return { operation: 'map-home', path: `/api/kingdom/state${viewport(client.capital)}` };
}

function summarize(samples) {
  const times = samples.map(({ ms }) => ms).sort((a, b) => a - b);
  const at = (p) => round(times[Math.ceil(times.length * p) - 1]);
  return { requests: times.length, p50Ms: at(.5), p95Ms: at(.95), p99Ms: at(.99), maxMs: at(1),
    errors: samples.filter(({ error }) => error).length, notModified: samples.filter(({ status }) => status === 304).length,
    averageBodyBytes: Math.round(samples.reduce((sum, { size }) => sum + size, 0) / samples.length) };
}

const local = await fixture();
try {
  const preparedAt = performance.now();
  let server = await local.start();
  const clients = await provision(async (index) => {
    const cookie = await server.account(`Load_House_${index + 1}`);
    return clientOf(cookie, await server.enter(cookie));
  });
  assert.equal(new Set(clients.map(({ capital }) => capital)).size, players);
  if (players === CAPACITY) {
    const newcomer = await server.account('Beyond_Capacity');
    expectHTTP(await server.call('/api/kingdom/session', {}, newcomer), 409);
  }
  const provisioningSeconds = round((performance.now() - preparedAt) / 1000);
  const beforeMiB = await rss(server.pid);
  process.stderr.write(`Provisioned ${players} authenticated houses in ${provisioningSeconds}s.\n`);

  const samples = new Map();
  const errorExamples = [];
  const waveLatencyMs = [];
  const rssMiB = [beforeMiB];
  const advancingWaveP95Ms = [];
  let highestTick = 0;
  let wave = 0;
  let inFlight = 0;
  let peakInFlight = 0;
  const started = performance.now();
  const initialTick = clients[0].tick;
  const pulseMs = clients[0].pulseMilliseconds;
  while (performance.now() - started < seconds * 1000 || wave < 5) {
    const waveAt = performance.now();
    const beforeTick = highestTick;
    const pending = clients.map(async (client, index) => {
      const { operation, path, body } = workload(client, wave, index);
      const samplesFor = samples.get(operation) ?? [];
      samples.set(operation, samplesFor);
      const requested = performance.now();
      peakInFlight = Math.max(peakInFlight, ++inFlight);
      let status;
      let size = 0;
      let error;
      try {
        const response = await server.call(path, body, client.cookie);
        ({ status, size } = response);
        if (status === 200) {
          const state = response.data;
          assert.ok(state.region && state.house.capital === client.capital);
          if (state.region.center === client.capital) client.homeRevision = state.revision;
          highestTick = Math.max(highestTick, state.tick);
        } else if (status !== 304 || operation !== 'map-poll') {
          expectHTTP(response);
        }
      } catch (failure) {
        error = failure.message;
        if (errorExamples.length < 10) errorExamples.push({ operation, status, error });
      } finally {
        inFlight--;
      }
      const sample = { ms: performance.now() - requested, status, size, error };
      samplesFor.push(sample);
      return sample;
    });
    const [measurement] = await Promise.all([Promise.all(pending), local.advance(pulseMs * 3)]);
    waveLatencyMs.push(round(performance.now() - waveAt));
    if (highestTick > beforeTick) advancingWaveP95Ms.push(summarize(measurement).p95Ms);
    rssMiB.push(await rss(server.pid));
    wave++;
    const pause = waveMs - (performance.now() - waveAt);
    if (pause > 0 && performance.now() - started < seconds * 1000) await sleep(pause);
  }
  const elapsed = (performance.now() - started) / 1000;

  const probe = clients[0];
  const region = viewport(probe.capital);
  const command = { action: 'workers', city: probe.capital, job: 'craft', count: 2 };
  const request = randomUUID();
  const acknowledged = await server.order(probe.cookie, command, { request, region });
  const recovering = performance.now();
  await server.stop('SIGKILL');
  server = await local.start();
  const recovered = await server.state(probe.cookie, region);
  const recoveryMs = round(performance.now() - recovering);
  const replayed = await server.order(probe.cookie, command, { request, region });
  const replayMs = round(performance.now() - recovering);
  const freshOrder = await server.order(probe.cookie, { ...command, count: 1 }, { region });
  const firstNewOrderMs = round(performance.now() - recovering);
  const reconnected = await Promise.all(clients.map(async (client) => {
    const snapshot = await server.state(client.cookie, viewport(client.capital));
    return snapshot.house.capital === client.capital;
  }));
  const recovery = { abruptTerminationToMapMs: recoveryMs, abruptTerminationToReplayMs: replayMs,
    abruptTerminationToNewOrderMs: firstNewOrderMs, abruptTerminationToReconnectAllMs: round(performance.now() - recovering),
    reconnectedHouses: reconnected.filter(Boolean).length, rssMiB: await rss(server.pid),
    preserved: recovered.house.id === acknowledged.house.id
      && recovered.revision === acknowledged.revision && replayed.revision === recovered.revision
      && recovered.cities.find(({ k }) => k === probe.capital).workers.craft === 2
      && freshOrder.revision > replayed.revision && freshOrder.cities.find(({ k }) => k === probe.capital).workers.craft === 1 };

  const operations = Object.fromEntries([...samples.entries()].sort().map(([op, timings]) => [op, summarize(timings)]));
  const requests = Object.values(operations).reduce((sum, data) => sum + data.requests, 0);
  const errors = Object.values(operations).reduce((sum, data) => sum + data.errors, 0);
  console.log(JSON.stringify({ host, authenticatedHouses: clients.length, distinctCapitals: clients.length,
    peakParallelRequests: peakInFlight, seconds: round(elapsed), provisioningSeconds, waves: wave, waveIntervalMs: waveMs,
    traffic: '80% home/panned/conditional viewport reads, 20% valid march, worker assignment and mine orders',
    clock: { initialTick, lastObservedTick: highestTick, pulsesPerWave: 3, advancingWaveP95Ms },
    requests, requestsPerSecond: round(requests / elapsed), operations, errors, errorExamples, waveLatencyMs,
    serverRssMiB: { before: beforeMiB, peakSampled: Math.max(...rssMiB), after: rssMiB.at(-1), samples: rssMiB.length },
    recovery }, null, 2));
  assert.equal(errors, 0);
  assert.equal(peakInFlight, players);
  assert.ok(highestTick > initialTick);
  assert.ok(recovery.preserved);
  assert.equal(recovery.reconnectedHouses, players);
} finally {
  await local.close();
}
