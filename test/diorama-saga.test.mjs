import test from 'node:test';
import assert from 'node:assert/strict';
import { localFrame, localTiles } from '../public/diorama-saga.mjs';
import { east, south } from '../public/midgard-projection.mjs';
import { hexCenter } from '../public/terrain.mjs';

test('Saga centres survive signed region crossings and preserve staggered rows',()=>{
  for(const [x,y] of [[-128000000,95999999],[0,0],[127,-97],[-1,-1],[384,383]]){
    const f=localFrame(x,y);
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const c=hexCenter(x+i,y+j),k=f.key(x+i,y+j);
      assert.ok(k>=0);
      assert.equal(east(k)+f.x0+.5,c.x);
      assert.ok(Math.abs(south(k)*2/Math.sqrt(3)+f.y0+.5-c.y)<1e-7);
    }
  }
});

test('Saga supplies only visible site types, never hidden garrison numbers or distant markers',()=>{
  const f=localFrame(-2,3);
  const a=Object.freeze({id:'town',x:-2,y:3,kind:'city',owner:'self',level:2,troops:63});
  const b=Object.freeze({id:'neighbour',x:-3,y:3,kind:'village',owner:'other',level:1,troops:null});
  const c={id:'abroad',x:2000,y:3000,kind:'city',owner:'other'};
  const world={seed:43,me:'self',cities:[a,b,c]};
  const bounds={left:-4,right:0,top:2,bottom:4};
  const cells=localTiles(f,bounds,world);
  assert.equal(cells.size,15);
  assert.equal(cells.get(f.key(-2,3)).c.owner,1);
  assert.equal(cells.get(f.key(-3,3)).c.owner,2);
  assert.equal(cells.get(f.key(-3,3)).c.kind,'village');
  assert.equal(cells.get(f.key(-2,3)).c.troops,undefined);
  assert.equal(cells.get(f.key(-3,3)).c.troops,undefined);
  assert.equal(cells.has(-1),false);
  assert.deepEqual(cells,localTiles(f,bounds,world));
  assert.equal(a.troops,63);
});
