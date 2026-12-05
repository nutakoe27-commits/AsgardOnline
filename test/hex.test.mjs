import assert from 'node:assert/strict';
import test from 'node:test';
import {hexCenter, hexDistance, marchCell, travel} from '../public/terrain.mjs';
import {advance, region, send, settle, world} from '../simulation.mjs';

test('each cell has six equally spaced neighbours, including across region boundaries', () => {
  for (const x of [-129, -1, 0, 127]) {
    for (const y of [-97, -96, -1, 0, 95, 96]) {
      const center = hexCenter(x, y);
      let count = 0;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const neighbour = {x:x+dx, y:y+dy};
          const separation = hexDistance({x, y}, neighbour);
          if (separation !== 1) continue;
          const next = hexCenter(neighbour.x, neighbour.y);
          const length = Math.hypot(next.x-center.x, (next.y-center.y)*Math.sqrt(3)/2);
          assert.ok(Math.abs(length-1) < 1e-10);
          count++;
        }
      }
      assert.equal(count, 6);
    }
  }
});

test('march markers follow adjacent cells for cross-region routes', () => {
  for (const m of [{ax:127,ay:95,bx:142,by:108}, {ax:-14,ay:-1,bx:17,by:-97}]) {
    const start = {x:m.ax,y:m.ay}, end = {x:m.bx,y:m.by};
    const steps = hexDistance(start, end);
    let last = marchCell(m, 0);
    assert.deepEqual(last, start);
    for (let i = 1; i <= steps; i++) {
      const cell = marchCell(m, i / steps);
      assert.equal(hexDistance(last, cell), 1);
      last = cell;
    }
    assert.deepEqual(last, end);
    assert.equal(travel(start, end), Math.max(6, Math.ceil(steps/5)));
  }
});

test('saved marches keep their arrival time and new orders use hex distance', () => {
  const w = world(0);
  const a = settle(w,'player','Дом');
  const b = region(w,-1,-1)[0];
  send(w,'player',a.id,b.id,80);
  assert.equal(w.marches[0].arrive, travel(a,b,w.marches[0].count)*1000);
  w.marches[0].arrive = 13000;
  const saved = JSON.parse(JSON.stringify(w));
  advance(saved,12999);
  assert.equal(saved.marches.length,1);
  advance(saved,13000);
  assert.equal(saved.regions['-1,-1'][0].owner,'player');
});

test('large forces take longer on the same route',()=>{
 const a={x:10,y:10},b={x:35,y:90};
 assert.ok(travel(a,b,120)>travel(a,b,20));
});
