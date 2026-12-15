import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/three.mjs';
import { companies } from '../public/kingdom-war.mjs';
import { company } from '../public/diorama-companies.mjs';

const kinds=Object.keys(companies);

function inspect(group) {
    group.updateMatrixWorld(true);
    let radius=0, calls=0, triangles=0;
    const p=new T.Vector3(), m=new T.Matrix4();
    group.traverse(o=>{
        if(!o.isMesh)return;
        calls++;
        const {geometry:g}=o;
        const verts=g.attributes.position;
        for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
        const count=o.isInstancedMesh?o.count:1;
        triangles+=count*(g.index?.count??verts.count)/3;
        for(let i=0;i<count;i++){
            m.identity();
            if(o.isInstancedMesh)o.getMatrixAt(i,m);
            m.premultiply(o.matrixWorld);
            for(let j=0;j<verts.count;j++){
                p.fromBufferAttribute(verts,j).applyMatrix4(m);
                radius=Math.max(radius,p.x*p.x+p.z*p.z);
            }
        }
    });
    assert.ok(calls>0&&calls<=5);
    assert.ok(radius<=.4**2,group.name+' exceeds hex footprint '+Math.sqrt(radius));
    return triangles;
}

test('every Midgard company stays in its own hex at rest and in motion',()=>{
    for(const kind of kinds) {
        const density=[];
        for(const quality of ['low','medium','high']) {
            const {group,animate}=company({kind,quality});
            density.push(inspect(group));
            for(const t of [.1,.536,1.08]){
                animate(t,true);
                inspect(group);
            }
            animate(0,false);
            assert.equal(inspect(group),density.at(-1));
        }
        assert.ok(density[0]<density[2],kind+' has no low detail model');
    }
});

test('selection resolves to the correct company after a parent transform',()=>{
    const origin=new T.Vector3(2,.14,4);
    const eye=new T.Vector3(0,1.45,1);
    const ray=new T.Raycaster(origin.clone().add(eye),eye.normalize().negate());
    for(const kind of kinds) {
        const {group}=company({kind,owner:2});
        group.position.copy(origin);
        group.updateMatrixWorld(true);
        const hit=ray.intersectObject(group,true)[0];
        assert.ok(hit,kind+' not picked');
        let obj=hit.object;
        while(obj.parent)obj=obj.parent;
        assert.equal(obj,group);
        assert.deepEqual(obj.userData,{kind,owner:2});
    }
});

test('each role has its own look and the banner reflects allegiance, including owner zero',()=>{
    const styles=new Set();
    function colors(kind,owner){
        const {group}=company({kind,owner,season:'winter'});
        const palette=new Set();
        group.traverse(o=>{
            if(!o.isMesh)return;
            const a=o.geometry.attributes.color;
            if(a)for(let i=0;i<a.count;i++)palette.add([a.getX(i),a.getY(i),a.getZ(i)].join(','));
        });
        return [...palette].sort().join('|');
    }
    for(const kind of kinds){
        const factions=[0,1,2].map(owner=>colors(kind,owner));
        assert.equal(new Set(factions).size,3,kind);
        styles.add(factions[1]);
    }
    assert.equal(styles.size,kinds.length);
});
