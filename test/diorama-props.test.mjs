import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/three.mjs';
import { props } from '../public/diorama-props.mjs';

const caravan={marker:['units','Caravan']};
const cells=['Cattle','Sheep','Fish','Wheat','Iron','Stone'].map(deposit=>({deposit}))
    .concat({marker:['sites','Ancient sacred standing stones']},caravan,{construction:'mine'});
const tiles=cells.map((data,k)=>({k,x:501+k,z:430.25,...data}));

test('one visible prop batch provides a cell key for every triangle and each ray hit',()=>{
    const [mesh]=props(tiles,{quality:'high',heightAt:()=>.1}).children;
    const {keys}=mesh.userData;
    assert.equal(keys.length*3,mesh.geometry.attributes.position.count);
    assert.deepEqual([...new Set(keys)],tiles.map(t=>t.k));
    const ray=new T.Raycaster();
    for(const t of tiles){
        // Sample real surfaces instead of presuming there is geometry at the
        // centre of a stone arch, a scaffolding frame or between two sheep.
        let hitCount=0;
        for(let i=-2;i<=2;++i)for(let j=-2;j<=2;++j){
            ray.set(new T.Vector3(t.x+.07*i,1,t.z+.07*j),new T.Vector3(0,-1,0));
            const hit=ray.intersectObject(mesh)[0];
            if(!hit)continue;
            hitCount++;
            assert.equal(keys[hit.faceIndex],t.k);
        }
        assert.ok(hitCount>0,JSON.stringify(t));
    }
});

test('each prop stays on the terrain, within the hex and clear of formations',()=>{
    for(const quality of ['low','medium','high'])for(const stacked of [false,true]){
        const inputs=tiles.concat({k:9,x:510,z:430.25,site:'city',...caravan}).map(t=>({...t,stacked}));
        const options={quality,season:'winter'};
        const group=props(inputs,{...options,heightAt:(x,z)=>.3+.02*Math.sin(x+z)});
        const flat=props(inputs,options).children[0].geometry.attributes.position;
        assert.equal(group.children.length,1);
        const mesh=group.children[0],p=mesh.geometry.attributes.position;
        for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
        for(let i=0;i<p.count;++i){
            const t=inputs[mesh.userData.keys[Math.floor(i/3)]];
            const dx=p.getX(i)-t.x,dz=p.getZ(i)-t.z;
            assert.ok(Math.hypot(dx,dz)<.5,t.k+' crosses the edge');
            assert.ok(Math.abs((p.getY(i)-flat.getY(i))-.3)<.020001);
            if(stacked)assert.ok(dx<.02,t.k+' overlaps troops');
        }
    }
});

test('hidden and occupied deposits stay absent, including a hidden caravan',()=>{
    const ignored=tiles.flatMap(t=>[{...t,v:false},{...t,marker:null,site:'mine'}]);
    assert.equal(props(ignored).children.length,0);
    assert.equal(props([{x:0,z:0,k:0,site:'city',...caravan}]).children.length,1);
});
