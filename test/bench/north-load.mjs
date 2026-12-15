// Run from the repository root with Node 24:
// node test/bench/north-load.mjs > north.json
// node test/bench/north-load.mjs --ref=6e35a13 > before.json
// Optional --source=<repository> --houses=0,1,10,1000 --speeds=1,10,60 --hours=12
// Each case gets a fresh Node process, WAL file and managed public kingdomService.
// Calls are sequential and include JSON encoding. No simulated HTTP concurrency.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const options = Object.fromEntries(process.argv.slice(2).map(s => s.slice(2).split('=')));
const source = resolve(options.source || fileURLToPath(new URL('../..', import.meta.url)));
const script = fileURLToPath(import.meta.url);
const seed = 571;
const id = 'kingdom-benchmark';
const epoch = Date.UTC(2026, 10, 1);
const round = ms => Math.round(ms * 1000) / 1000;
const hours = Number(options.hours || 12);
const samples = 100;
function summary(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = p => round(sorted[Math.ceil(sorted.length * p) - 1]);
  return { samples: values.length, p50: percentile(.5), p95: percentile(.95), max: percentile(1) };
}

async function caseRun(count, speed, directory) {
  assert.ok(Number.isInteger(count) && count >= 0 && count <= 1000);
  assert.ok([1, 2, 5, 10, 20, 60].includes(speed));
  assert.ok(Number.isInteger(hours) && hours >= 1 && hours <= 720);
  const { kingdomService } = await import(pathToFileURL(join(source, 'kingdom-store.mjs')));
  const { HOUR, STEP } = await import(pathToFileURL(join(source, 'public/league-map.mjs')));
  const path = join(directory, 'world.sqlite');
  let db, game, now = epoch;
  function open() {
    db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode=WAL');
    game = kingdomService(db, () => now, HOUR / speed, {
      id, seed, startsAt: epoch, mode: speed > 1 ? 'swift' : 'classic',
      admissions: true, arrival: true, scaledArrival: true, crowns: 1,
    });
    return game.maintain();
  }
  const timed = fn => {
    const start = performance.now();
    const result = fn();
    return { ms: performance.now() - start, result };
  };
  const cleanHeap = () => {
    global.gc();
    return process.memoryUsage().heapUsed;
  };
  const actor = i => 'test-' + i;
  const view = { radius: 12 };
  const entry = [], orders = [], march = [], hourly = [], all = [];
  const initialHeap = cleanHeap(), start = timed(open);
  const scouts = [];
  for (let i = 0; i < count; i++) {
    const { ms, result } = timed(() => {
      const response = game.enter(actor(i), 'Дом ' + i, view);
      JSON.stringify(response);
      return { unit: response.companies[0].id, k: response.house.capital };
    });
    entry.push(ms);
    scouts.push(result);
  }
  // Same valid dry route, no privileged access to the region generator.
  for (const [i, { unit, k }] of scouts.entries()) {
    const command = { action: 'march', unit, path: [k + 1, k + 2, k + 3] };
    const order = { request: 'benchmark-march-' + i, season: 1, command };
    orders.push(timed(() => JSON.stringify(game.order(actor(i), order, view))).ms);
  }
  const admin = game.inspectAdmin();
  assert.equal(admin.count, count);
  assert.equal(admin.limit, 1000);
  const before = cleanHeap();
  for (let pulse = 1; pulse <= hours * HOUR / STEP; pulse++) {
    now = epoch + Math.ceil(pulse * STEP / speed);
    const { ms, result } = timed(() => game.maintain());
    assert.equal(result.pulse, pulse);
    assert.ok(result.caughtUp);
    all.push(ms);
    if (pulse % (HOUR / STEP)) march.push(ms);
    else hourly.push(ms);
  }
  const after = cleanHeap();
  function api(fn) {
    const latencies = [], bytes = [];
    for (let i = 0; i < samples; i++) {
      const { ms, result } = timed(() => JSON.stringify(fn(count ? actor((i * 43) % count) : null)));
      latencies.push(ms);
      bytes.push(Buffer.byteLength(result));
    }
    return { ms: summary(latencies), bytes: summary(bytes) };
  }
  const lobby = api(a => game.inspectLobby(a));
  const state = count ? api(a => game.state(a, view)) : null;
  const hub = count ? api(a => game.state(a, { ...view, hub: true })) : null;
  const revision = count && game.state(actor(0), view).revision;
  const unchanged = count ? api(a => game.state(a, { ...view, revision })) : null;
  const checkpointMs = timed(() => game.checkpoint()).ms;
  const saveBytes = db.prepare('SELECT length(CAST(state AS BLOB)) n FROM kingdom_world_checkpoints WHERE world=?').get(id).n;
  db.close();
  db = game = null;
  cleanHeap();
  const fileBytes = statSync(path).size;
  const restart = timed(open);
  assert.equal(restart.result.tick, hours);
  assert.equal(game.inspectAdmin().count, count);
  if (count) assert.equal(game.state(actor(0), view).revision, revision);
  const restored = cleanHeap();
  const region = admin.north || null;
  db.close();
  return {
    houses: count, speed, region, stepMs: STEP / speed, startMs: round(start.ms),
    joinMs: summary(entry), orderMs: summary(orders), pulseMs: summary(march), fullHourMs: summary(hourly),
    hourTraceMs: hourly.map(round), firstMarchMs: round(all[0]), peakPulseMs: round(Math.max(...all)),
    timeBudgetFraction: Math.round(Math.max(...all) / (STEP / speed) * 100000) / 100000,
    simulatedMs: round(all.reduce((a, b) => a + b, 0)),
    api: { state, hub, lobby, unchanged }, checkpointMs: round(checkpointMs), restartMs: round(restart.ms),
    saveBytes, fileBytes, heapBytes: { initial: initialHeap, populated: before, played: after, restored },
  };
}

function suite(directory) {
  const cases = [];
  const houses = (options.houses || '0,1,10,1000').split(',').map(Number);
  const speeds = (options.speeds || '1,10,60').split(',').map(Number);
  let target = source;
  if (options.ref) {
    assert.match(options.ref, /^[a-f0-9]{7,40}$/);
    const archive = join(directory, 'source.tar');
    execFileSync('git', ['-C', source, 'archive', '-o', archive, options.ref]);
    execFileSync('tar', ['-xf', archive, '-C', directory]);
    target = directory;
  }
  for (const count of houses) for (const speed of speeds) {
    const raw = execFileSync(process.execPath, ['--expose-gc', script, '--source=' + target,
      '--case=' + count, '--speed=' + speed, '--hours=' + hours], { encoding: 'utf8' });
    const data = JSON.parse(raw);
    cases.push(data);
    console.error('houses=%d speed=%d peakMs=%d checkpointMs=%d', count, speed, data.peakPulseMs, data.checkpointMs);
  }
  return {
    source: options.ref || 'working tree', node: process.version, platform: process.platform, arch: process.arch,
    seed, hours, apiSamples: samples,
    method: 'kingdomService, SQLite WAL, synthetic clock, one 3-step scout order per house, sequential calls including JSON, no HTTP connections. Restart reopens DB and loads service in a warm process.',
    cases,
  };
}

if (!process.env.NODE_TEST_CONTEXT) {
  const dir = mkdtempSync(join(tmpdir(), 'asgard-north-bench-'));
  try {
    const single = options.case !== undefined;
    const result = single ? await caseRun(Number(options.case), Number(options.speed), dir) : suite(dir);
    console.log(JSON.stringify(result, null, single ? 0 : 2));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
