import test from 'node:test';
import assert from 'node:assert/strict';
import { campaign, join, act, elapse, snapshot } from '../campaign.mjs';
import { ChronicleDisplay } from '../public/diorama-chronicles.mjs';
import { LIMIT, neighbours, idOf } from '../public/rules.mjs';
import { distance } from '../public/league-map.mjs';
import { east, south, nearestTile, SQ } from '../public/midgard-projection.mjs';

const camera = ({ x, y }) => ({ x: (x + (y & 1) / 2) * SQ, y: y * 1.5 });
function view(world) {
  return { world, seen: new Set(world.seen), visible: new Set(world.visible), sites: new Map() };
}

test('archived shared and practice cities and scouts remain co-located, including after an order', () => {
  for (const practice of [false, true]) {
    const game = campaign(1000, practice);
    join(game, 'test');
    const city = game.cities[0], scout = game.units[0];
    const chart = new ChronicleDisplay({ camera: camera(city) });
    const first = snapshot(game, 'test'), raw = JSON.stringify(first);
    chart.update(view(first));
    const tile = chart.data.get(chart.key(city));
    assert.equal(tile.c.name, city.name);
    assert.equal(tile.units[0].id, scout.id);
    assert.equal(tile.units[0].kind, 'scout');
    assert.equal(JSON.stringify(first), raw);
    const target = { x: city.x + 1, y: city.y };
    const at = chart.coordinates(chart.key(target));
    assert.deepEqual(at, target);
    act(game, 'test', { action: 'move', unit: scout.id, at });
    elapse(game, game.time + game.step);
    chart.update(view(snapshot(game, 'test')));
    assert.equal(chart.data.get(chart.key(city)).units.length, 0);
    assert.equal(chart.data.get(chart.key(target)).units[0].id, scout.id);
  }
});

test('panning between signed edges preserves odd rows, neighbours and original coordinates', () => {
  const board = {}, chart = new ChronicleDisplay(board);
  const cells = [{ x: -LIMIT, y: LIMIT }, { x: 99001, y: -99003 }, { x: -1, y: -1 }, { x: LIMIT, y: -LIMIT }];
  const positions = cells.map(idOf);
  const world = { seen: positions, visible: positions, cities: [], villages: [], sites: [], units: [], seed: 123 };
  for (const p of cells) {
    board.camera = camera(p);
    chart.update(view(world));
    const key = chart.key(p);
    assert.ok(key >= 0);
    assert.equal(nearestTile(chart.x / SQ, chart.y / SQ), key);
    assert.deepEqual(chart.coordinates(nearestTile(east(key), south(key))), p);
    assert.ok(chart.data.has(key));
    for (const n of neighbours(p)) assert.equal(distance(key, chart.key(n)), 1);
  }
  assert.equal(chart.coordinates(-1), null);
  assert.equal(chart.coordinates(chart.key({ x: LIMIT + 1, y: -LIMIT })), null);
});

test('remembered settlements never disclose live troops, changes to districts or construction', () => {
  const p = { x: -13, y: -9 }, mine = { x: -14, y: -9 }, queued = { x: -15, y: -9 };
  const positions = [p, mine, queued].map(idOf);
  const chart = new ChronicleDisplay({ camera: camera(p) });
  const world = { seen: positions, visible: [], seed: 2, me: 'A', villages: [], sites: [],
    cities: [{ ...p, name: 'Нордхавн', owner: 'B', districts: [], plots: [{ ...mine, type: 'mine' }],
      queue: [{ type: 'farm', at: queued }] }],
    units: [{ ...p, type: 'guard', id: 'u1', owner: 'B' }] };
  chart.update(view(world));
  assert.equal(chart.data.get(chart.key(p)).c.name, 'Нордхавн');
  assert.equal(chart.data.get(chart.key(p)).rememberedOnly, true);
  assert.deepEqual(chart.data.get(chart.key(p)).units, []);
  assert.equal(chart.data.get(chart.key(mine)).work, undefined);
  assert.equal(chart.data.get(chart.key(queued)).construction, undefined);
  chart.update(view({ ...world, visible: positions }));
  assert.equal(chart.data.get(chart.key(mine)).work.kind, 'mine');
  assert.equal(chart.data.get(chart.key(queued)).construction, true);
});
