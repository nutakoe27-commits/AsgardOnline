import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/three.mjs';
import { around, col, row, edgeNeighbour, tile, startHex, ground, water, river } from '../public/league-map.mjs';
import { terrain, heightAt } from '../public/diorama-ground.mjs';

const S=Math.sqrt(3)/2;
const create=(k,kind='meadow',extra={})=>({
  col:col(k),row:row(k),k,x:col(k)+.5*(row(k)&1),z:row(k)*S,
  kind,water:kind==='shallow'||kind==='ocean',...extra
});
const entries=cells=>new Map(cells.map(t=>[t.k,t]));
function assertFinite(group) {
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite),mesh.name);
    if(mesh.isInstancedMesh)assert.ok(mesh.instanceMatrix.array.every(Number.isFinite),mesh.name);
  });
}
function vertices(mesh) {
  const {position,normal,color}=mesh.geometry.attributes;
  return Array.from({length:position.count},(_,i)=>[
    position.getX(i),position.getZ(i),position.getY(i),
    normal?.getX(i),normal?.getY(i),normal?.getZ(i),
    color.getX(i),color.getY(i),color.getZ(i)
  ]);
}
function seam(mesh,t,n) {
  return vertices(mesh).filter(([x,z])=>Math.abs((x-t.x)*(n.x-t.x)+(z-t.z)*(n.z-t.z)-.5)<.0001)
    .sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
}

test('chunk edges share coordinates, colours and normals across all six sides and odd/even rows',()=>{
  for(const r of [515,516])for(let i=0;i<6;i++) {
    const t=create(tile(503,r),'hill');
    const n=create(edgeNeighbour(t.col,t.row,i),i%2?'shallow':'forest');
    const lookup=entries([t,n]);
    const a=terrain([t],{lookup}),b=terrain([n],{lookup});
    const edge=seam(a.surfaces[0],t,n);
    assert.equal(edge.length,6);
    assert.deepEqual(edge,seam(b.surfaces[0],t,n));
    assert.equal(a.heightAt(n.x,n.z),heightAt(n.x,n.z,lookup));
  }
});

test('only requested hexes have pickable surfaces, even on map boundaries',()=>{
  for(const k of [0,tile(1023,1023),startHex(1)]) {
    const t=create(k);
    const lookup=entries(around(k,2).map(key=>create(key)));
    const region=terrain([t],{lookup});
    const ray=new T.Raycaster(new T.Vector3(t.x,2,t.z),new T.Vector3(0,-1,0));
    const hit=ray.intersectObjects(region.surfaces)[0];
    assert.equal(hit.object.userData.keys[hit.faceIndex],k);
    assert.ok(Math.abs(hit.point.y-region.heightAt(t.x,t.z))<.0001);
    for(const n of lookup.values())if(n.k!==k){
      ray.ray.origin.set(n.x,2,n.z);
      assert.equal(ray.intersectObjects(region.surfaces).length,0);
    }
    const mesh=region.surfaces[0];
    assert.equal(mesh.geometry.index.count,6*5*5*3);
    for(const [x,z] of vertices(mesh)){
      assert.ok(Math.abs(x-t.x)<=.5001 && Math.abs(x-t.x)+Math.sqrt(3)*Math.abs(z-t.z)<=1.0002);
    }
  }
  assert.equal(terrain([]).surfaces.length,0);
  assert.equal(heightAt(0,0,new Map()),0);
});

test('river and road halves meet on the shared side, bridges require the flag',()=>{
  for(let i=0;i<6;i++){
    const t=create(tile(501,499),'meadow',{river:true,road:true,bridge:true});
    const n=create(edgeNeighbour(t.col,t.row,i),'plain',{river:true,road:true});
    const lookup=entries([t,n]);
    const a=terrain([t],{lookup}),b=terrain([n],{lookup});
    for(const name of ['Rivers','Roads']){
      const points=m=>new Set(seam(m.group.getObjectByName(name),t,n).map(p=>p.slice(0,3).join(',')));
      assert.equal(points(a).size,4);
      assert.deepEqual(points(a),points(b));
    }
    assert.ok(a.group.getObjectByName('Bridges'));
    assert.equal(b.group.getObjectByName('Bridges'),undefined);
    assert.equal(seam(terrain([n]).group.getObjectByName('Rivers'),t,n).length,0);
  }
  const sea=create(tile(502,499),'shallow');
  const shore=create(tile(501,499),'meadow',{river:true});
  const lookup=entries([sea,shore]);
  assert.ok(terrain([sea],{lookup}).group.getObjectByName('Rivers'));
  assert.ok(!terrain([sea]).group.getObjectByName('Rivers'));
});

test('sites stay clear, trees are stable during streaming, deposits and formations keep their centre',()=>{
  const t=create(tile(401,521),'forest');
  const n=create(tile(402,521),'forest',{site:'capital'});
  const m=create(tile(403,521),'forest',{stacked:true,deposit:'iron'});
  const marker=create(tile(404,521),'forest',{marker:'sacred'});
  const construction=create(tile(405,521),'forest',{construction:{kind:'farm'}});
  const lookup=entries([t,n,m,marker,construction]);
  const matrices=tiles=>{
    const out=[];
    terrain(tiles,{lookup}).group.traverse(mesh=>{
      if(!mesh.isInstancedMesh)return;
      for(let j=0;j<mesh.count;j++){
        const key=mesh.userData.keys[j],matrix=new T.Matrix4();
        mesh.getMatrixAt(j,matrix);
        assert.notEqual(key,n.k);
        const cell=lookup.get(key);
        if(cell!==t)assert.ok(Math.hypot(cell.x-matrix.elements[12],cell.z-matrix.elements[14])>.26);
        if(key===t.k)out.push(matrix.elements.join(','));
      }
    });
    return out.sort();
  };
  assert.deepEqual(matrices([t,n,m,marker,construction]),matrices([t]));
  assert.ok(matrices([t]).length>4);
});

test('real starting terrain, all detail levels and seasons produce finite, indexed geometry',()=>{
  const kinds={Mountain:'mountain',Hill:'hill',Forest:'forest',Grassland:'meadow',Plains:'plain',Desert:'desert',Coast:'shallow',Ocean:'ocean'};
  const cells=around(startHex(1),5).map(k=>create(k,kinds[ground(k,17)],{river:river(k,17),water:water(ground(k,17))}));
  for(const [i,kind] of ['mountain','snow','desert','ocean','shallow'].entries())cells.push(create(tile(300+i,400),kind));
  for(const quality of ['low','medium','high'])for(const season of ['spring','summer','autumn','winter']){
    const region=terrain(cells,{quality,season});
    region.animate(1.7);
    assertFinite(region.group);
    const g=region.surfaces[0].geometry;
    assert.ok(g.index.count>g.attributes.position.count*2);
    assert.ok(region.group.getObjectByName('Peaks'));
    for(const cell of cells)assert.equal(region.heightAt(cell.x,cell.z)===0,cell.water);
  }
});

test('ridge and river decorations stay inside the revealed hex and leave picking intact',()=>{
  const t=create(tile(514,513),'mountain');
  const lookup=entries(around(t.k).map(k=>create(k,'mountain')));
  function check(cell,known,parts){
    const land=terrain([cell],{lookup:known});
    const ray=new T.Raycaster(new T.Vector3(cell.x,3,cell.z),new T.Vector3(0,-1,0));
    const hit=ray.intersectObjects(land.surfaces)[0];
    assert.equal(hit.object.userData.keys[hit.faceIndex],cell.k);
    for(const name of parts){
      const shape=land.group.getObjectByName(name);
      assert.ok(shape);
      for(const [x,z] of vertices(shape)){
        const dx=Math.abs(x-cell.x),dz=Math.abs(z-cell.z);
        assert.ok(dx<=.5001 && dx+Math.sqrt(3)*dz<=1.0002,name);
      }
    }
    return land;
  }
  const ridge=check(t,lookup,['Peaks']);
  const apart=check(t,entries([t]),['Peaks']);
  assert.ok(vertices(ridge.group.getObjectByName('Peaks')).length>vertices(apart.group.getObjectByName('Peaks')).length);
  t.kind='meadow';t.river=true;
  for(let i=0;i<6;i++) {
    const n=create(edgeNeighbour(t.col,t.row,i),'plain',{river:true});
    const stream=check(t,entries([t,n]),['Rivers','Spring stones']);
    const end=vertices(stream.group.getObjectByName('Spring stones'));
    assert.ok(end.every(([x,z])=>Math.hypot(x-t.x,z-t.z)<.47));
  }
});
