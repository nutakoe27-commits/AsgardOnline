import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motionFrame, motionPlan, watchFrameBudget, withoutMarchers } from '../public/atlas-motion.mjs';
import { region, formations } from '../public/diorama-region.mjs';
import { east, south } from '../public/midgard-projection.mjs';
import { seasonalGround } from '../public/kingdom-cartography.mjs';
import { Scene } from '../public/three.mjs';

const a=508400, b=508399, c=507375;
const step=(from,to,pulse,unit=1)=>({kind:'move',unit,from,to,pulse});
const home={id:1,k:a,kind:'scout',owner:1};
const city={kind:'completion',k:a,action:'build',project:'granary'};
const loop=[step(a,b,1),step(b,c,2),step(c,a,3)];
const tiles=(units=[home])=>new Map([a,b,c].map(k=>[k,{k,g:k===b?'Hill':'Grassland',v:true,units:units.filter(u=>u.k===k)}]));

test('a complete loop and a granary survive the same turn; the snapshot never changes',()=>{
  const plan=motionPlan([...loop,city],0), data=tiles(), before=structuredClone(data);
  assert.equal(plan.duration,840);
  const frame=motionFrame(plan,140,data,[home]);
  assert.deepEqual(frame.moving.get(1).remaining,[b,c,a]);
  assert.equal(frame.moving.get(1).x,(east(a)+east(b))/2);
  assert.ok(frame.builds.has(a));
  const mid=motionFrame(plan,470,data,[home]);
  assert.equal(mid.builds.size,0);
  assert.deepEqual(mid.moving.get(1).remaining,[c,a]);
  assert.equal(motionFrame(plan,840,data,[home]),undefined);
  assert.deepEqual(data,before);
});

test('simultaneous formations, road double steps and a long march preserve every leg',()=>{
  const other={...home,id:2,k:b},units=[home,other],data=tiles(units);
  const plan=motionPlan([step(a,b,1),step(b,a,1),step(c,b,1,2)],0);
  assert.equal(plan.duration,560);
  assert.equal(motionFrame(plan,100,data,units).moving.size,2);
  assert.equal(motionFrame(plan,300,data,units).moving.size,1);
  assert.equal(motionPlan(Array.from({length:12},(_,i)=>step(i%2?b:a,i%2?a:b,i+1)),0).duration,1200);
  const stack={units:[home,other]};
  assert.deepEqual(withoutMarchers(stack,motionFrame(plan,300,data,units)).units,[other]);
  assert.equal(stack.units.length,2);
});

test('no travel over gaps, through lost visibility, by removed companies or on recruitment',()=>{
  const data=tiles(),plan=motionPlan(loop,0);
  assert.equal(motionPlan([step(a,a+2,1),step(a+2,a+1,2)],0).duration,0);
  assert.equal(motionPlan([...loop,{kind:'stop',unit:1,removed:true}],0).duration,0);
  assert.equal(motionPlan([{...city,action:'recruit'}],0).duration,0);
  assert.equal(motionFrame(plan,100,data,[]),undefined);
  data.get(c).v=false;
  assert.equal(motionFrame(plan,100,data,[home]),undefined);
});

test('3D follows elevation, rotates around the corner, then stops immediately on skip',()=>{
  const data=tiles(), plan=motionPlan(loop,0);
  const land=region(new Scene()), models=formations(land);
  land.refresh(data,'medium','spring');
  function show(time,motion) {
    models.update([...data.values()],1,'medium','spring',time,false,motion,true);
    models.animate(time,false);
    const {x,y,z}=models.position(1);
    assert.equal(y,land.height(x,z)+.008);
    return models.group.children[0].rotation.y;
  }
  const first=show(170,motionFrame(plan,170,data,[home]));
  const second=show(470,motionFrame(plan,470,data,[home]));
  assert.notEqual(first,second);
  assert.ok(models.moving());
  show(480);
  assert.equal(models.moving(),false);
  assert.equal(models.position(1).x,east(a));
  assert.equal(models.position(1).z,south(a));
  models.dispose();land.dispose();
});

test('winter and a single mine blend in place without fading the adjacent mine',()=>{
  const data=tiles(),land=region(new Scene());
  for(const k of [a,b])data.get(k).work={improvement:'Mine',kind:'mine',owner:1};
  const view={x:east(a),z:south(a),spanX:3,spanZ:3};
  const plan=motionPlan([{kind:'month',season:'winter'},{...city,k:b,action:'develop'}],0,'autumn');
  assert.equal(plan.duration,500);
  const frame=motionFrame(plan,220,data,[home]);
  assert.equal(frame.builds.get(b),.5);
  const colour=seasonalGround('Grassland','#d3d5a5','winter',frame.season);
  assert.notEqual(colour,seasonalGround('Grassland','#d3d5a5','winter'));
  land.refresh(data,'low','winter');
  const shown=land.display(view,'low','winter',frame);
  const paints=[];
  for(const root of shown.targets)root.traverse(node=>{
    if(node.material && node.userData.key!=null)paints.push(node);
  });
  assert.ok(paints.some(o=>o.userData.key===b && o.material.opacity===.5));
  assert.ok(paints.some(o=>o.userData.key===a && o.material.opacity===1));
  const attr=shown.ground[0].geometry.attributes.color;
  const before=attr.array.slice();
  land.display(view,'low','winter');
  assert.ok(paints.every(o=>o.material.opacity===1));
  assert.notDeepEqual(before,attr.array);
  land.dispose();
});

test('slow frames only drop decorations for the rest of this march',()=>{
  const plan=motionPlan(loop,0);
  for (const t of [0,50,100,115,165,215]) watchFrameBudget(plan,t,33.3);
  assert.equal(plan.lightweight,false);
  for (const t of [265,280]) watchFrameBudget(plan,t,33.3);
  assert.equal(plan.lightweight,true);
  const fresh=motionPlan(loop,0);
  watchFrameBudget(fresh,280,33.3);
  assert.equal(fresh.lightweight,false);
  assert.deepEqual(motionFrame(plan,280,tiles(),[home]),motionFrame(fresh,280,tiles(),[home]));
});
