// node test/hex-balance.mjs [number-of-seeds] [path-to-e47d289] >years.csv
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {districts,opening,bestPlace,reason,occupancy} from '../public/hex-town.mjs';
import {studyView} from '../public/hex-study.mjs';
const policies={
 food:[['farm','farm','logging','granary','farm','market','settlement'],['granaries','logistics','assembly']],
 craft:[['logging','quarry','workshop','logging','farm','settlement','market'],['masonry','logistics','assembly','smithcraft']],
 trade:[['market','logging','farm','market','settlement','farm'],['logistics','treaties','assembly']],
 study:[['logging','settlement','farm','market','settlement','granary'],['assembly','stewardship','logistics','granaries']]
};
const list=Object.values;
let header;
async function series(version,src) {
 const get=path=>import(new URL(path+'.mjs',src));
 const modern=version==='Hex';
 const {createSoloWorld,createTownWorld,soloOrder,soloAdvance}=await get('solo-engine');
 const {canAdvance,tributeCommand,tributeRate}=await get('public/tribute-rules');
 const {marketView}=await get('public/kingdom-trade');
 const {plotPlans,plotWork,resourceForecast,settlementProject}=await get('public/kingdom-engine');
 const {outposts,buildings,freeWorkers,canPay}=await get('public/kingdom-economy');
 const {ownedCities}=await get('public/kingdom-index');
 const {around}=await get('public/league-map');
 for(const seed of [571,...Array.from({length:19},(_,i)=>i+1)].slice(0,+(process.argv[2]||20)))for(const [policy,[queue,study]] of Object.entries(policies)){
  const w=(modern?createTownWorld:createSoloWorld)(seed,'Хедебю'),h=w.houses.solo,t=w.tribute,c=w.cities[h.capital],plan=queue.slice();
  const cities=()=>ownedCities(w,h.id),keys=around(c.k,3);
  const start=keys.some(k=>plotPlans(w,h,c,k).some(x=>['logging','mine','quarry'].includes(x)));
  const first={version,seed,policy,startIndustry:+start,changedLanding:+!!w.solo.requestedSeed,firstStudy:'',firstExtra:'',firstTrade:'',secondTown:''};
  const measures=()=>({turns:0,decisions:0,orders:0,idle:0,unemployed:0,builders:0,unfilled:0,residents:0,winter:0,cancel:0});
  let m=measures();
  const decide=(action,params)=>{tributeCommand(w,{type:'tribute',year:t.bill.year,action,...params});m.decisions++;};
  const send=cmd=>{soloOrder(w,cmd);m.orders++;m.decisions++;};
  function pay(cap){
   for(const key of t.bill.materials){
    const b=t.bill;
    if(cap&&h.stock[key]<cap[key]*.95||!Number(b.remaining))continue;
    const {pack,credit}=tributeRate(key),lots=Math.min(Math.floor(h.stock[key]/pack),Math.ceil(+b.remaining/credit));
    if(lots){decide('pay',{amounts:{[key]:lots*pack}});if(t.bill!==b)break;}
   }
  }
  function invest(){
   if(!h.progress.studies.length){
    const v=modern&&studyView(w,h);
    for(const kind of study)if(!h.progress.learned.includes(kind)&&(!v||!v.entries[kind].reason)){
      try{send({action:'queue-study',kind});break;}catch(e){if(modern)throw e;}
    }
   }
   if(w.tick%6===0)for(const town of cities()){
    const goals=town!==c?{farming:5,logging:2,trade:5}:policy==='food'?{farming:10,logging:4,trade:6}:policy==='trade'?{trade:5,farming:10,logging:4}:
     policy==='craft'?{logging:4,building:2,craft:1,farming:9,trade:6}:{craft:1,logging:4,farming:9,trade:6};
    for(const [job,target] of Object.entries(goals)){
     const count=Math.min(target,town.workers[job]+freeWorkers(town));
     if(count>town.workers[job])send({action:'workers',job,count,city:town.k});
    }
   }
   if(!c.queue.length&&plan.length){
    const kind=plan[0],d=buildings[kind]||outposts[kind]||settlementProject;
    if(kind==='market'&&!h.progress.learned.includes('logistics'))return;
    if(!canPay(h.stock,d.cost))return;
    if(buildings[kind]){
     const k=modern?bestPlace(w,h,c,'building.'+kind):undefined;
     if(modern?k!=null:!c.buildings.includes(kind))send({action:'build',city:c.k,kind,k});
    }else{
     const k=keys.find(k=>plotPlans(w,h,c,k).includes(kind));
     if(k!=null)send({action:'develop',city:c.k,kind,k});
    }
    plan.shift();
   }
  }
  function year(){
    const counts={};
    for(const town of cities())for(const key of town.buildings)counts[key]=(counts[key]||0)+1;
    for(const p of list(w.outposts))if(p.house===h.id)counts[p.kind]=(counts[p.kind]||0)+1;
    const repeated=Object.entries(counts).filter(([,n])=>n>1).map(([k,n])=>k+'='+n).join('|');
    const row={...first,year:Math.ceil(w.tick/12),winters:t.winters,ragnarok:+t.saga.some(b=>b.ragnarok),skills:h.progress.learned.length,...m,winter:+m.winter.toFixed(2),repeated,final:+(t.phase==='lost')};
    if(!header){header=Object.keys(row);console.log(header.join(','));}
    console.log(header.map(k=>row[k]).join(','));m=measures();
  }
  while(t.phase!=='lost'){
   if(w.tick>1500)throw Error('Review horizon');
   if(t.phase==='milestone'){decide('continue');continue;}
   if(!canAdvance(w)){
     pay();
     if(!canAdvance(w)&&!['milestone','lost'].includes(t.phase))decide('refuse');
     if(t.phase==='lost')break;
     continue;
   }
   if(m.turns>=12)year();
   invest();
   const ledger=modern?districts(w,h):undefined;
   const {production,consumption,capacity}=resourceForecast(w,h,{ledger});
   if(c.buildings.includes('market')){
    const market=marketView(w,h.id);
    const bid=market.bids.find(o=>!o.own&&!t.bill.materials.includes(o.material)&&h.stock[o.material]>=o.amount&&h.stock.silver+o.price<=capacity.silver);
    const buy=market.offers.find(o=>!o.own&&t.bill.materials.includes(o.material)&&h.stock.silver>=o.price+60&&h.stock[o.material]+o.amount<=capacity[o.material]);
    if(market.open&&(buy||bid)&&(!first.firstTrade||policy==='trade')){
      send(buy?{action:'buy',id:buy.id}:{action:'fill-bid',id:bid.id});first.firstTrade||=w.tick;
    }
   }
   pay(capacity);
   if(w.tick%12>=9)m.winter+=production.provisions-consumption.provisions;
   const addresses=new Set();
   for(const town of cities()){
    assert(freeWorkers(town)>=0&&list(town.workers).every(n=>n>=0));
    let idle=modern?{...ledger[town.k].idle}:{...town.workers};
    if(modern){
     const rows=ledger[town.k].rows;
     for(const k of [...rows.map(p=>p.k), ...town.queue.map(q=>q.plot).filter(k=>k!=null)]){
      assert(!addresses.has(k),'Overlap '+k);addresses.add(k);
     }
     for(const job of Object.keys(idle))assert(rows.filter(r=>r.job===job).reduce((n,r)=>n+r.assigned,0)<=town.workers[job]);
    }else{
     for(const r of plotWork(w,h,town,cities()).sort((a,b)=>b.yield-a.yield||a.k-b.k))if(r.yield&&idle[r.job]>=r.workers)idle[r.job]-=r.workers;
     idle.trade=idle.craft=0;
     if(town.queue.length)idle.building=0;
    }
    m.unemployed+=freeWorkers(town);m.builders+=idle.building;m.unfilled+=list(idle).reduce((a,b)=>a+b,0)-idle.building;
    m.residents+=town.population;m.idle+=freeWorkers(town)+list(idle).reduce((a,b)=>a+b,0);
   }
   soloAdvance(w);m.turns++;
   if(h.progress.learned.length)first.firstStudy||=w.tick;
   if(c.buildings.length>1||list(w.outposts).some(p=>p.house===h.id))first.firstExtra||=w.tick;
   if(cities().length>1)first.secondTown||=w.tick;
  }
  year();
 }
}
if(process.argv[3])await series('363',pathToFileURL(resolve(process.argv[3])+'/'));
await series('Hex',new URL('../',import.meta.url));
