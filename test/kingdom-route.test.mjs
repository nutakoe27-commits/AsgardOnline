import assert from 'node:assert/strict';
import test from 'node:test';
import { marchOptions, marchPulses } from '../public/kingdom-route.mjs';
import { tile } from '../public/league-map.mjs';

test('march selection previews reachable known hexes and only neighbouring fog', () => {
  const start = tile(10, 10);
  const first = tile(11, 10);
  const second = tile(12, 10);
  const fog = tile(10, 9);
  const deeperFog = tile(10, 8);
  const known = new Set([start, first, second]);
  const paths = marchOptions(start, 3, (k) => known.has(k), () => true);
  assert.deepEqual(paths.get(second), [first, second]);
  assert.deepEqual(paths.get(fog), [fog]);
  assert.equal(paths.has(deeperFog), false);

  const blocked = marchOptions(start, 3, (k) => known.has(k), (k) => k !== first);
  assert.equal(blocked.has(first), false);
  assert.equal(blocked.has(second), false);
});

test('march estimates account for roads and for a crossing, and stop at an indefinite wait', () => {
  const start = tile(10, 10);
  const road = tile(11, 10);
  const bend = tile(12, 10);
  const crossing = tile(13, 10);
  const march = [road, bend, crossing].map((k) => ({ action: 'march', k }));
  const delay = (k) => Number(k === crossing);
  const paved = (from, to) => from === start && to === road || from === road && to === bend;
  assert.equal(marchPulses(start, march, delay, paved), 3);
  assert.equal(marchPulses(start, march, delay, () => false), 4);
  assert.equal(marchPulses(start, [{ action: 'wait' }, ...march], delay, paved), null);
});
