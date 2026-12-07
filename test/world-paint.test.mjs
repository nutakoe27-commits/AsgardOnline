import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseWildlifeSite } from '../public/map-wildlife.mjs';
import { readFile } from 'node:fs/promises';
import { rules } from '../public/season-rules.mjs';
import { artCell, sheetNames, sheetColumns, sheetRows, unitStandards } from '../public/map-art.mjs';
import { collectFrontier, edgeNeighbour, houseInk } from '../public/world-paint.mjs';
import {
  citySymbol,
  groundSymbol,
  inlayColour,
  materialSlot,
  reliefFor
} from '../public/plot-materials.mjs';
import { neighbours, tile, col, row } from '../public/league-map.mjs';

test('each unit, building, improvement and resource has a distinct atlas cell', async () => {
  const occupied = new Set();
  for (const group of ['units', 'buildings', 'improvements', 'resources']) {
    for (const name of Object.keys(rules[group])) {
      const cell = artCell(group, name);
      assert.ok(cell, group + ': ' + name);
      assert.ok(cell.slot >= 0 && cell.slot < sheetRows(cell.sheet) * sheetColumns(cell.sheet));
      const key = cell.sheet + '/' + cell.slot;
      assert.ok(!occupied.has(key), key);
      occupied.add(key);
    }
  }
  for (const name of ['land', 'materials', ...sheetNames]) {
    const bytes = await readFile(new URL('../public/art/' + name + '.webp', import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name);
  }
});

test('each research era has a distinct named unit outline and every unit has its own role mark', async () => {
  assert.equal(unitStandards.length, Object.keys(rules.eras).length);
  for (const key of ['outline', 'name']) {
    assert.equal(new Set(unitStandards.map((standard) => standard[key])).size, unitStandards.length);
  }
  const source = await readFile(new URL('../deploy/emblem-glyphs.txt', import.meta.url), 'utf8');
  const units = source
    .trim()
    .split('\n')
    .map((line) => line.split(' | '))
    .filter(([group]) => group === 'units');
  assert.deepEqual(new Set(units.map(([, name]) => name)), new Set(Object.keys(rules.units)));
  assert.equal(new Set(units.map(([, , mark]) => mark)).size, units.length);
});

test('border edges meet the opposite edge on both offsets and at the world limits', () => {
  for (const k of [tile(14, 15), tile(10, 8), tile(0, 0), tile(1023, 1023)]) {
    const near = [];
    for (let i = 0; i < 6; i++) {
      const next = edgeNeighbour(col(k), row(k), i);
      if (next < 0) continue;
      near.push(next);
      assert.equal(edgeNeighbour(col(next), row(next), (i + 3) % 6), k);
    }
    assert.deepEqual(
      near.sort((a, b) => a - b),
      neighbours(k).sort((a, b) => a - b)
    );
  }
  assert.notEqual(houseInk(1, 1), houseInk(2, 1));
  assert.notEqual(houseInk(2, 1), houseInk(3, 1));
});

test('the frontier follows visible holdings and omits shared internal edges', () => {
  const centre = tile(41, 32);
  const own = { v: true, owner: 3 };
  const ring = neighbours(centre);
  const land = new Map(ring.map((k) => [k, own]));
  let edges = 0;
  const paths = new Map([
    [
      3,
      {
        moveTo() {},
        lineTo() {
          edges++;
        }
      }
    ]
  ]);
  const draw = (t) => collectFrontier(paths, land, t, col(centre), row(centre), 60, 60, 30);
  draw(own);
  assert.equal(edges, 0);
  land.set(ring[0], { v: true, owner: 1 });
  draw(own);
  assert.equal(edges, 1);
  draw({ v: false, owner: 3 });
  assert.equal(edges, 1);
});

test('plot materials distinguish resources and respect visible changes and fog', () => {
  const material = (data) => reliefFor({ v: true, ...data });
  for (const n of Object.keys(rules.resources))
    assert.match(inlayColour(material({ n })), /^#[0-9a-f]{6}$/);
  const samples = ['Wheat', 'Cattle', 'Copper', 'Iron', 'Gold Ore', 'Gems', 'Fish'];
  assert.equal(new Set(samples.map((n) => inlayColour(material({ n })))).size, samples.length);
  assert.equal(material({ c: {}, n: 'Wheat' }), 'timber');
  assert.equal(material({ c: { siege: {} }, n: 'Iron' }), 'palisade');
  assert.equal(material({ work: { improvement: 'Farm' } }), 'grain');
  assert.equal(material({ work: { road: 'Road' }, units: [{}] }), null);
  assert.equal(material({ v: false, c: {}, camp: true, work: { improvement: 'Mine' } }), null);
  assert.equal(material({ v: false, n: 'Fish' }), 'tide');
  assert.equal(reliefFor(null), null);
});

test('resource, improvement and city layers use one readable mark and the matching surface', () => {
  const pasture = { v: true, n: 'Cattle', work: { improvement: 'Pasture' } };
  assert.deepEqual(groundSymbol(pasture, false), ['resources', 'Cattle']);
  assert.equal(groundSymbol(pasture, true), null);
  assert.deepEqual(groundSymbol({ v: true, work: { improvement: 'Mine' } }, false), [
    'improvements',
    'Mine'
  ]);
  assert.equal(groundSymbol({ v: false, work: { improvement: 'Mine' }, ruin: true }, false), null);
  assert.deepEqual(groundSymbol({ v: false, n: 'Fish' }, false), ['resources', 'Fish']);
  const timber = { ...pasture, v: true, c: {} };
  const wheat = { v: true, n: 'Wheat', work: { improvement: 'Farm' } };
  const copper = { v: true, n: 'Copper', work: { improvement: 'Mine' } };
  const plots = [timber, wheat, pasture, copper];
  assert.equal(new Set(plots.map((t) => materialSlot(reliefFor(t)))).size, plots.length);
  for (const name of [citySymbol(false, true), citySymbol(false, false), citySymbol(true, true)]) {
    assert.ok(artCell('sites', name));
  }
});

test('wildlife needs the right visible habitat and a connected three-hex flight path', () => {
  const habitat = new Map();
  for (const [x, g] of [[3, 'Forest'], [4, 'Plains'], [5, 'Coast']]) {
    const k = tile(x, 3);
    habitat.set(k, { k, sx: x * 40, sy: 80, g, grain: x });
  }
  const site = (kind) => chooseWildlifeSite(kind, 0, habitat, 320, 180);
  assert.equal(site('leaves').k, tile(3, 3));
  assert.equal(site('fish').k, tile(5, 3));
  const flock = site('flock');
  assert.equal(flock.k, tile(4, 3));
  assert.deepEqual(new Set(Object.values(flock.path)), new Set([tile(3, 3), tile(5, 3)]));
  habitat.delete(tile(5, 3));
  assert.equal(site('flock'), null);
  assert.equal(site('fish'), null);
  assert.equal(chooseWildlifeSite('leaves', 0, habitat, 80, 80), null);
});
