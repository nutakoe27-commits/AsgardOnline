// Full campaign. All changes below are ordinary orders, payments or explicit turns.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTownWorld,soloOrder,soloAdvance,soloView} from '../solo-engine.mjs';
import {canAdvance,tributeCommand,tributeRate} from '../public/tribute-rules.mjs';
import {plotPlans} from '../public/kingdom-engine.mjs';
import {area,book,bestPlace,districts} from '../public/hex-town.mjs';
import {studyView,topics} from '../public/hex-study.mjs';
import {canPay,freeWorkers} from '../public/kingdom-economy.mjs';

test('571 · all 24 via gameplay and mentors, late workshop, Ragnarök and real defeat',t=>{
 const w=createTownWorld(571),h=w.houses.solo,city=h.capital,c=w.cities[city],a=w.tribute;
 const plan=['farm','logging','loreHall','farm','quarry','mine','market','farm','loreHall','granary','storehouse','logging','workshop','well','palisade'];
 const send=(action,args)=>soloOrder(w,{action,city,...args});
 const tribute=(action,args)=>tributeCommand(w,{type:'tribute',year:a.bill.year,action,...args});
 let boost,high=0,last=0;
 while(a.phase!=='lost'){
  assert(w.tick<800);
  if(a.phase==='milestone'){tribute('continue');continue;}
  if(!canAdvance(w)){
   const bill=a.bill;
   for(const key of bill.materials){
    const {pack,credit}=tributeRate(key);
    const n=Math.min(Math.floor(h.stock[key]/pack),Math.ceil(+bill.remaining/credit));
    if(n>0)tribute('pay',{amounts:{[key]:n*pack}});
    if(a.bill!==bill||canAdvance(w))break;
   }
   if(!canAdvance(w)&&!['milestone','lost'].includes(a.phase))tribute('refuse');
   continue;
  }
  for(const [job,target] of [['craft',1],['logging',3],['farming',7],['craft',1+2*c.buildings.filter(k=>k==='loreHall').length],['farming',9],['trade',4],['mining',4],['logging',7],['trade',10]]){
   const count=Math.min(target,c.workers[job]+freeWorkers(c));
   if(count>c.workers[job])send('workers',{job,count});
  }
  if(!h.progress.studies.length){
   const entries=studyView(w,h).entries,need=Object.keys(topics).filter(k=>!h.progress.learned.includes(k));
   const free=need.find(k=>!entries[k].reason),master=need.find(k=>entries[k].master);
   if(free)send('learn',{kind:free});
   else if(master)send('master-study',{kind:master});
   else if(!need.length&&!boost&&h.accounts.knowledge>=25){
     send('boost',{k:city});boost=w.tick;
   }
  }
  const kind=plan[0];
  if(!c.queue.length&&kind){
   const key=book['building.'+kind]?'building.'+kind:'outpost.'+kind;
   if(canPay(h.stock,book[key].cost)){
    const k=key.startsWith('building')?bestPlace(w,h,c,key):area(w,h,c).find(k=>plotPlans(w,h,c,k).includes(kind));
    if(k!=null)send(key.startsWith('building')?'build':'develop',{kind,k});
    plan.shift();
   }
  }
  soloAdvance(w);
  assert(h.progress.learned.length-high<=1);high=h.progress.learned.length;
  if(high===24&&!last)last=w.tick;
  if(w.tick===boost+3)assert(districts(w,h)[city].bonus>0);
 }
 t.diagnostic(JSON.stringify({studied:high,last,boost,winters:a.winters,turns:w.tick}));
 assert.equal(high,24);assert(boost&&boost+15<=w.tick);assert(a.winters>=25);assert(a.saga.some(b=>b.ragnarok));
 assert.equal(soloView(w).tribute.phase,'lost');assert.throws(()=>send('workers',{job:'trade',count:0}));assert.throws(()=>soloAdvance(w));
});
