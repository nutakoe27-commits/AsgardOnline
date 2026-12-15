import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../public/three.mjs';
import { tile,around } from '../public/league-map.mjs';
import { region,formations,visualTile } from '../public/diorama-region.mjs';
import { east,south,projection,minimumZoom,nearestTile,SQ } from '../public/midgard-projection.mjs';

const home=tile(495,495);
const view={x:east(home),z:south(home),spanX:1.5,spanZ:1.5};
function cell(k,g='Grassland'){return {k,g,v:true,units:[]}}
const data=(...tiles)=>new Map(tiles.map(t=>[t.k,t]));

test('the orthographic view is reversible through heights, screen ratios and borders',()=>{
  for(const [clientWidth,clientHeight] of [[390,844],[1440,900],[2880,1380],[360,780]]){
    const el={clientWidth,clientHeight};
    for(const z of [minimumZoom(el),69,170]){
      const p=projection({el,x:east(home)*SQ,y:south(home)*SQ,z});
      assert.ok(p.radius>=12 && p.radius<=20);
      assert.ok(Math.max(p.spanX+p.spanZ/SQ,2*p.spanZ/SQ)<=17.51);
      for(const k of [...around(home,6),0,tile(1023,1023)])for(const y of [0,.12,.41]){
        const [u,v]=p.screen(east(k),south(k),y);
        const [x,s]=p.ground(u,v,y);
        assert.equal(nearestTile(x,s),k);
        assert.ok(Math.abs(x-east(k))<1e-9 && Math.abs(s-south(k))<1e-9);
      }
    }
  }
});

test('a hidden parcel never generates geometry and a district releases every owned buffer',()=>{
  const scene=new Scene(), land=region(scene);
  const hidden={...cell(home+1,'Mountain'),v:false,c:{name:'hidden'}};
  const city={...cell(home),c:{kind:'capital',buildings:['longhouse']}};
  land.refresh(data(hidden,city),'high','spring');
  const shown=land.display(view,'high','spring');
  assert.deepEqual(shown.visible,[city]);
  assert.equal(land.cell(hidden.k),undefined);
  assert.equal(land.height(east(hidden.k),south(hidden.k)),0);
  assert.equal(land.refresh(data({...city,c:{...city.c,name:'rename',pop:16}}),'high','spring'),false);
  assert.equal(land.display(view,'high','spring').ground[0],shown.ground[0]);
  const buffers=new Set();
  scene.traverse(o=>{
    if(o.isInstancedMesh)buffers.add(o);
    if(o.geometry)buffers.add(o.geometry);
    if(o.material)buffers.add(o.material);
  });
  const disposed=[];
  for(const b of buffers)b.addEventListener('dispose',()=>disposed.push(b));
  land.refresh(data(city),'high','winter');
  assert.deepEqual(new Set(disposed),buffers);
  assert.equal(disposed.length,buffers.size);
  land.display(view,'high','winter');
  land.dispose();
  assert.equal(scene.children.length,0);
});

test('the chosen formation on a shared tile moves only after the snapshot changes',()=>{
  const land=region(new Scene()), models=formations(land);
  const a=cell(home),b=cell(home+1);
  const scout={id:7,kind:'scout',owner:1,itinerary:[{path:[b.k]}]};
  a.c={kind:'capital'};
  a.units=[{id:2,kind:'levy',owner:1},scout];
  land.refresh(data(a,b),'medium','spring');
  models.update([a,b],7,'medium','spring',0,false);
  models.animate(3000,false);
  assert.ok(models.position(7).x>east(home));
  assert.equal(models.group.children.length,1);
  assert.equal(models.moving(),false);
  const next={...b,units:[scout]};
  models.update([{...a,units:[]},next],7,'medium','spring',3000,false);
  models.animate(3260,false);
  assert.ok(models.moving() && models.position(7).x<east(b.k));
  models.animate(3530,false);
  assert.equal(models.position(7).x,east(b.k));
  models.update([],7,'medium','spring',3550,false);
  assert.equal(models.position(7),undefined);
  models.dispose();land.dispose();
});

test('the adapter uses renderer-only height and keeps dynamic properties out of terrain',()=>{
  for(const [g,kind] of Object.entries({Snow:'snow',Mountain:'mountain',Grassland:'meadow',Coast:'shallow',Ocean:'ocean'})){
    const raw=Object.freeze({...cell(home,g),work:{kind:'mine',road:'Road'},bridge:true,owner:1,river:true});
    const result=visualTile(raw);
    assert.equal(result.kind,kind);
    assert.equal(result.site,'mine');
    assert.ok(result.bridge&&result.river&&result.road);
    assert.equal(result.units,undefined);
  }
});
