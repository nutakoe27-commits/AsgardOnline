// Reproducible play policies. No fixture edits, transfers or synthetic income.
import { createSoloWorld, soloOrder, soloAdvance, soloView } from '../solo-engine.mjs';
import { canAdvance, tributeCommand, tributeRate, tributeView } from '../public/tribute-rules.mjs';
import { plotPlans, settlementProject } from '../public/kingdom-engine.mjs';
import { outposts, buildings, canPay, freeWorkers, storageCapacity } from '../public/kingdom-economy.mjs';
import { around } from '../public/league-map.mjs';
import { ownedCities } from '../public/kingdom-index.mjs';

import { marketView } from '../public/kingdom-trade.mjs';
const maps = [571,...Array.from({length:19},(_,i)=>i+1)];
const plans = ['idle','mine','merchant','expand','market'];
const materials = ['provisions','timber','stone','iron','silver'];

function play(seed,plan,norns) {
  const w=createSoloWorld(seed,'Храфнхейм'), h=w.houses.solo, cap=w.cities[h.capital], t=w.tribute;
  const r={seed,plan,norns,firstShort:'',damage:'',recovered:'',lostYear:'',winters:0,ragnaroks:0,
    verdandi:'',skuld:'',urd:'',turns:0,empty:0,orders:0,northActions:0,payments:0,settlements:0,posts:0};
  Object.assign(r,{marketTurns:0,firstOpen:'',firstTrade:'',noBid:0,noOffer:0,trades:0,northDeals:0,shortWinters:0,rescues:0,saved:0});
  const shortages=new Set();
  function trade() {
    if(!cap.buildings.includes('market')) return;
    r.marketTurns++;
    const v=marketView(w,h.id), open=v.open && !v.arrivalTradeRestriction;
    const bids=open?v.bids.filter(o=>!o.own):[], offers=open?v.offers.filter(o=>!o.own):[];
    if (!bids.length) r.noBid++;
    if (!offers.length) r.noOffer++;
    if (bids.length && offers.length) r.firstOpen ||= w.tick;
    if(plan!=='market') return;
    const keys=t.bill.materials;
    const capStock=storageCapacity([cap]);
    const sell=bids.find(b=>!keys.includes(b.material) && h.stock[b.material]>capStock[b.material]*.75 &&
      h.stock.silver+b.price<=capStock.silver);
    const buy=offers.filter(b=>keys.includes(b.material) && h.stock[b.material]<capStock[b.material]*.75 &&
      h.stock.silver>=b.price+80).sort((a,b)=>a.price/a.amount-b.price/b.amount)[0];
    if(!buy && !sell) return;
    send(buy?{action:'buy',id:buy.id}:{action:'fill-bid',id:sell.id});
    r.trades++; r.firstTrade ||= w.tick;
  }
  let actions=0, peak=false;
  const send=command=>{soloOrder(w,command);actions++;r.orders++;};
  const decide=(action,options={})=>{
    tributeCommand(w,{type:'tribute',year:t.bill.year,action,...options});
    actions++;
  };
  const build=plan==='expand' ? ['logging','farm','mine','quarry','logging','settlement','farm','settlement','farm','storehouse','settlement'] :
    plan==='mine'?['mine']:['market','merchant'].includes(plan)?['market']:[];
  const scheduled=new Set();
  function invest() {
    if(plan==='idle') return;
    if(plan==='market' && !w.tick)send({action:'queue-study',kind:'logistics'});
    if(plan==='merchant') {
      if([0,1,6,19,30].includes(w.tick)){
        const north=soloView(w).north, [prefix,key]=({0:['guide','guide'],1:['','regular'],6:['mine-','split'],19:['fair-','buy'],30:['thing-','trade']})[w.tick];
        const event=prefix?north.events.find(e=>e.id.startsWith(prefix)):north.contacts.find(e=>e.kind==='farm');
        const offer=event?.actions.find(o=>o.id===key && !o.disabled);
        if(offer){
          send(offer.command);
          if(w.tick)r.northActions++;
          if (key==='regular'||key==='exchange') r.northDeals++;
        }
      }
      if(h.accounts.knowledge>=5 && !scheduled.has('learn')){
        send({action:'learn',kind:'logistics'});scheduled.add('learn');
      }
    }
    if(['market','merchant','expand'].includes(plan)&&w.tick%6===0){
      for(const c of ownedCities(w,h.id)){
        const goals=c===cap? (plan!=='expand'?{trade:6,farming:12,tradeExtra:12}:
          {farming:8,logging:4,mining:3,trade:4,farmExtra:14,tradeExtra:7}):{farming:4,logging:2,trade:4};
        for(const [key,value] of Object.entries(goals)){
          const job=key==='farmExtra'?'farming':key==='tradeExtra'?'trade':key;
          const count=Math.min(value,c.workers[job]+freeWorkers(c));
          if(count>c.workers[job])send({action:'workers',city:c.k,job,count});
        }
      }
    }
    if(!build.length||cap.queue.length)return;
    const kind=build[0], project=buildings[kind]??outposts[kind]??settlementProject;
    if(!canPay(h.stock,project.cost))return;
    if(kind==='market'&&!h.progress.learned.includes('logistics'))return;
    if(buildings[kind])send({action:'build',kind,city:cap.k});
    else {
      const k=around(cap.k,3).find(tile=>plotPlans(w,h,cap,tile).includes(kind));
      if(k!==undefined)send({action:'develop',kind,city:cap.k,k});
    }
    build.shift();
  }
  function offer(atCapacity=false){
    const capacity=storageCapacity(ownedCities(w,h.id));
    for(const key of t.bill.materials){
      if(atCapacity && h.stock[key]<capacity[key]*.95) continue;
      const b=t.bill;
      if(!Number(b.remaining)) break;
      const {pack:unit,credit:score}=tributeRate(key);
      const packs=Math.min(Math.floor(h.stock[key]/unit), Math.ceil(Number(b.remaining)/score));
      if(packs) {
        decide('pay',{amounts:{[key]:packs*unit}});r.payments++;
        if(t.bill!==b)break;
      }
    }
  }
  for(;;){
    if(t.phase==='lost')break;
    if(t.phase==='milestone'){decide('continue');continue;}
    if(canAdvance(w)){
      invest(); trade();
      if(t.bill.remaining!=='0')offer(true);
      if(!actions)r.empty++;
      actions=0;
      soloAdvance(w);
      if(w.tick>3000)throw Error('Review simulation horizon');
      continue;
    }
    offer();
    if(t.phase==='milestone'||canAdvance(w))continue;
    const v=tributeView(w);
    shortages.add(t.bill.year);
    r.firstShort ||= t.bill.year;
    let thread;
    if(norns&&t.phase==='due'&&!t.bill.thread){
      const income=Number(v.forecast?.available??0)-Number(v.available);
      if(Number(t.bill.remaining)<=income*3&&t.threads.includes('verdandi'))thread='verdandi';
      else if(v.skuld?.remaining==='0'&&t.threads.includes('skuld'))thread='skuld';
      else if(v.angerAfter>=60&&t.threads.includes('urd'))thread='urd';
      else if(v.angerAfter===100&&t.threads.includes('skuld'))thread='skuld';
    }
    if(thread){r[thread]=t.bill.year;decide('thread',{thread});}
    else decide('refuse');
  }
  r.shortWinters=shortages.size;
  for(const entry of t.saga){
    if(['lost','declined','rescued'].includes(entry.result))r.rescues++;
    if(entry.result==='rescued')r.saved++;
    if(entry.damage)r.damage ||= entry.year;
    if(peak && entry.anger<60)r.recovered ||= entry.year;
    peak=entry.anger>=60;
  }
  Object.assign(r,{lostYear:t.bill.year,winters:t.winters,ragnaroks:Math.floor(t.winters/25),turns:w.tick,
    settlements:ownedCities(w,h.id).length,posts:Object.values(w.outposts).filter(p=>p.house===h.id).length});
  for(const key of materials) r[key]=Math.floor(h.stock[key]*100)/100;
  return r;
}
let first=true;
for(const seed of maps.slice(0,Number(process.argv[2]??20)))for(const plan of plans)for(const norns of [0,1]){
  const result=play(seed,plan,norns);
  if(first)console.log(Object.keys(result).join(','));
  first=false;
  console.log(Object.values(result).join(','));
}
