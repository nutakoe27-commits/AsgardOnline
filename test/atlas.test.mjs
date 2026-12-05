import test from 'node:test';
import assert from 'node:assert/strict';
import {world,settle,view,region,send} from '../simulation.mjs';

test('scouting serves adjoining regions and a distant selected city without settling new land',()=>{
  const w=world(0),home=settle(w,'me','Дом');
  const saved=JSON.stringify(w);
  const near=view(w,'me',-1,-1,1,[home.rx,home.ry]);
  assert.equal(near.cities.length,81);
  assert.equal(new Set(near.cities.map(c=>c.id)).size,81);
  assert.ok(near.cities.some(c=>c.id===home.id && c.owner==='me'));
  const far=view(w,'me',5,4,1,[0,0]);
  assert.equal(far.cities.length,90);
  assert.deepEqual(far.cities.filter(c=>c.rx===5 && c.ry===4),view(w,'me',5,4).cities);
  assert.equal(JSON.stringify(w),saved);
});

test('a march crossing the visible area is visible to a third house during travel',()=>{
  const w=world(0),home=settle(w,'me','Дом');
  const source=region(w,-2,0)[1],target=region(w,2,0)[1];
  source.owner='wolves';source.troops=100;
  send(w,'wolves',source.id,target.id,50);
  assert.equal(view(w,'me',0,0,1).marches.length,1);
  assert.equal(view(w,'me',0,5,1,[home.rx,home.ry]).marches.length,0);
});
