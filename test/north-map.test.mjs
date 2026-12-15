import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/three.mjs';
import { drawNorthInk, houseInfo, northPiece } from '../public/north-map.mjs';
import { visualTile } from '../public/diorama-region.mjs';
import { props } from '../public/diorama-props.mjs';
import { tile } from '../public/league-map.mjs';

const home = tile(495, 495);
function cell(kind, k = home) {
  return { k, v: true, g: 'Grassland', units: [],
    north: { k, kind, visible: true, name: 'Фьорд', crest: 'ship', owner: 'north-1-port' } };
}

test('map markers keep observed sites separate from old sightings and never disclose a hidden caravan', () => {
  const town = cell('town');
  assert.equal(visualTile(town).site, 'tradePost');
  assert.equal(visualTile({ ...town, rememberedOnly: true }).site, 'village');
  assert.equal(visualTile({ ...town, north: { ...town.north, crest: 'crown' } }).site, 'capital');
  assert.equal(visualTile({ ...town, n: 'Iron' }).deposit, 'Iron');
  assert.equal(visualTile({ ...town, work: { kind: 'mine' } }).site, 'mine');
  assert.equal(visualTile({ ...town, c: { capital: true } }).site, 'capital');
  const wagon = cell('caravan');
  assert.deepEqual(visualTile(wagon).marker, ['units', 'Caravan']);
  for (const t of [{ ...town, v: false }, { ...town, g: 'Fog' }, { ...town, k: home + 1 },
    { ...town, construction: 'mine' }, { ...wagon, rememberedOnly: true },
    { ...wagon, north: { ...wagon.north, visible: false } }, cell('unknown')]) {
    assert.equal(northPiece(t), undefined);
    assert.equal(visualTile(t).marker, undefined);
  }
  const arms = ['farm', 'port', 'iron', 'faith', 'raven', 'crown'].map(kind => houseInfo({ kind }));
  assert.equal(new Set(arms.map(([, , d]) => d)).size, 6);
});

test('three-dimensional barrows, ruins and wagons are pickable and stay clear of a troop stack', () => {
  const kinds = ['barrow', 'ruin', 'caravan'];
  const ray = new T.Raycaster();
  for (const quality of ['low', 'high']) {
    const cells = kinds.map((kind, i) => visualTile({ ...cell(kind, home + i), units: [{ id: 27 }] }));
    const [mesh] = props(cells, { quality }).children;
    const pos = mesh.geometry.attributes.position;
    const { keys } = mesh.userData;
    assert.deepEqual([...new Set(keys)], cells.map(c => c.k));
    for (let i = 0; i < pos.count; i++) {
      const t = cells[keys[Math.floor(i / 3)] - home];
      assert.ok(pos.getX(i) - t.x < .03);
      assert.ok(Math.hypot(pos.getX(i) - t.x, pos.getZ(i) - t.z) < .5);
    }
    for (const t of cells) {
      let picked = false;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        ray.set(new T.Vector3(t.x - .18 + .05 * i, 1, t.z + .05 * j), new T.Vector3(0, -1, 0));
        const hit = ray.intersectObject(mesh)[0];
        if (!hit) continue;
        picked = true;
        assert.equal(keys[hit.faceIndex], t.k);
      }
      assert.ok(picked);
    }
  }
});

test('captions share the map hit list and give way to existing banners, targets and troop labels', t => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
  t.after(() => old ? Object.defineProperty(globalThis, 'Path2D', old) : delete globalThis.Path2D);
  globalThis.Path2D = class {};
  const labels = [];
  const noop = () => {};
  const a = { save: noop, restore: noop, translate: noop, scale: noop, stroke: noop, fill: noop,
    beginPath: noop, roundRect: noop, measureText: text => ({ width: text.length * 5 }), fillText: l => labels.push(l) };
  const entry = { t: cell('town'), sx: 100, sy: 100 };
  const chart = { standards: [], banners: [], focus: home, targeting: true };
  drawNorthInk(a, chart, [entry], 90);
  assert.deepEqual(chart.banners, []);
  chart.targeting = false;
  drawNorthInk(a, chart, [entry], 90);
  assert.deepEqual(labels, ['Фьорд · ИИ']);
  assert.ok(chart.banners.length === 2 && chart.banners.every(b => b.k === home));
  chart.banners = [];
  chart.standards = [{ x: 100, y: 100, w: 200, h: 200 }];
  drawNorthInk(a, chart, [entry], 90);
  assert.deepEqual(chart.banners, []);
  chart.standards = [];
  entry.t.units.push({ id: 27 });
  drawNorthInk(a, chart, [entry], 90);
  assert.equal(chart.banners.length, 1);
  entry.t.units = [];
  entry.t.rememberedOnly = true;
  drawNorthInk(a, chart, [entry], 90);
  assert.deepEqual(labels, ['Фьорд · ИИ']);
});
