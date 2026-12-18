import {models} from '../public/hex-assets.mjs';
import assert from 'node:assert/strict';
const totals={models:0,levels:0,triangles:0,degenerate:0,duplicate:0,radius:0,maxTriangles:[0,0,0]};
for(const [key,lods] of Object.entries(models)){
  totals.models++;
  assert.equal(lods.length,3);
  for(const [level,meshes] of lods.entries()){
    totals.levels++;
    let n=0;
    for(const {id,points,pivot,faces} of meshes){
      const seen=new Set();
      const p=i=>points.slice(i*3,i*3+3);
      for(let i=0;i<points.length;i+=3){
        const [x,y,z]=points.slice(i,i+3);
        // Blade and Embers move only along Y. Bound the entire circle of the wheel.
        const floorRadius=Math.hypot(x+pivot[0],id==='Wheel'?Math.hypot(y,z)+Math.abs(pivot[2]):z+pivot[2])/1000;
        totals.radius=Math.max(totals.radius,floorRadius);
        assert(floorRadius<=.42,key);
      }
      for(const [color,indices] of faces){
        assert.match(color,/^[0-9a-f]{6}$/i);
        for(let i=0;i<indices.length;i+=3){
          const tri=indices.slice(i,i+3);
          const [a,b,c]=tri.map(p);
          const v=b.map((j,t)=>j-a[t]),u=c.map((j,t)=>j-a[t]);
          assert.equal(u.length,3);
          if(v.every((x,j)=>x*u[(j+1)%3]===u[j]*v[(j+1)%3]))totals.degenerate++;
          const sig=tri.sort((x,y)=>x-y).join(',');
          if(seen.has(sig))totals.duplicate++;
          seen.add(sig);n++;
        }
      }
    }
    totals.maxTriangles[level]=Math.max(n,totals.maxTriangles[level]);
    assert(n>0&&n<=[2500,650,120][level],key);
    totals.triangles+=n;
  }
}
console.log(JSON.stringify(totals));
assert.equal(totals.models,35);assert.equal(totals.duplicate+totals.degenerate,0);
