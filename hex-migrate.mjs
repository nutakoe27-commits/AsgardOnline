// Pure conversion of the owner's Solo-363 state. Never serialize the candidate world to the client.
import {cityInfluence,plotWork,resourceForecast} from './public/kingdom-engine.mjs';
import {indexKingdom,ownedCities,ownedOutposts} from './public/kingdom-index.mjs';
import {distance} from './public/league-map.mjs';
import {companies} from './public/kingdom-war.mjs';
import {academy} from './public/hex-study.mjs';
import {centre,instance,area,available,launch,occupancy,reason,syncTown,waterway,book,unique} from './public/hex-town.mjs';

const buckets={husbandry:['farms'],craft:['mines','sites'],sailing:['ports','explored'],
 commerce:['tradeContracts','markets'],warfare:['companies','battles'],government:['settlements','honours','fellowship']};
function net(w){
 const {production,consumption}=resourceForecast(w,w.houses.solo);
 return Object.fromEntries(Object.keys(production).map(k=>[k,+(production[k]-consumption[k]).toFixed(2)]));
}
export function convert363(source,pins={}){
 if(source.solo.schema===2||['won','lost'].includes(source.tribute.phase))return {world:source};
 const w=structuredClone(source),h=w.houses.solo;
 indexKingdom(w,cityInfluence);
 const cities=ownedCities(w,h.id),rows=[],used=new Set(),oldWork=new Set(),rare=new Set();
 const report={before:net(w),rows,complete:false};
 const fail=message=>({report:{...report,message}});
 for(const c of cities){
   const left={...c.workers};
   for(const p of plotWork(w,h,c,cities).sort((a,b)=>b.yield-a.yield||a.k-b.k)){
     if(p.yield&&left[p.job]>=p.workers){oldWork.add(p.k);left[p.job]-=p.workers;}
   }
 }
 const fixed=k=>{
   if(!Number.isSafeInteger(k)||used.has(k)||w.north?.sites?.[k])return false;
   used.add(k);return true;
 };
 for(const c of cities){
   if(!fixed(c.k))return fail('Центр пересекается с существующим объектом.');
   centre(c);
 }
 for(const p of ownedOutposts(w,h.id)){
   const c=w.cities[p.city];
   if(!c?.sites||!fixed(p.k)||!book['outpost.'+p.kind])return fail('Проверьте принадлежность полевых участков.');
   Object.assign(p,{...instance(c,p.k,p.kind,'outpost',null,'import'),...p});
 }
 for(const c of cities)for(const q of c.queue)if(q.action==='develop'){
   if(!fixed(q.plot)||w.outposts[q.plot]||w.cities[q.plot])return fail('Строящийся промысел занимает спорный участок.');
   q.siteId=h.id+'-'+c.k+'-q'+q.id;
 }
 const index=occupancy(w);
 for(const c of cities){
   const land=area(w,h,c);
   const add=(kind,id,q)=>{
     const key='building.'+kind;
     const options=land.filter(k=>!reason(w,h,c,k,key,index,null,true));
     const rank=k=>Number(oldWork.has(k))*100+Number(kind!=='shipyard'&&waterway(w,k).length>0)*10+distance(c.k,k);
     options.sort((a,b)=>rank(a)-rank(b)||a-b);
     rows.push({id,city:c.k,key,options,queue:q?.id??null});
   };
   c.buildings.forEach((kind,i)=>add(kind,c.k+'-b'+i));
   for(const q of c.queue)if(q.action==='build')add(q.kind,c.k+'-q'+q.id,q);
 }
 if(!pins||typeof pins!=='object'||Array.isArray(pins)||Object.entries(pins).some(([id,k])=>!rows.find(t=>t.id===id)?.options.includes(k)))
   return fail('Участок стал недоступен. Обновите план.');
 for(const t of rows)if(unique.includes(t.key.slice(9))){
   if(rare.has(t.key))return fail('Уникальные здания повторяются. Сохранён прежний режим.');
   rare.add(t.key);
 }
 // Try a lossless matching first, then relax the worked-land constraint.
 const tasks=[...rows].sort((a,b)=>a.options.length-b.options.length||a.id.localeCompare(b.id,'en'));
 const taken=new Map();
 function assign(t,seen,strict){
   const dest=pins[t.id]==null?t.options:[pins[t.id]];
   for(const k of dest){
     if(seen.has(k)||strict&&oldWork.has(k)&&pins[t.id]==null)continue;
     seen.add(k);
     if(!taken.has(k)||assign(taken.get(k),seen,strict)){
       taken.set(k,t);return true;
     }
   }
   return false;
 }
 for(const strict of [true,false]){
   taken.clear();
   for(const t of tasks)assign(t,new Set(),strict);
   if(taken.size===tasks.length)break;
 }
 for(const [k,t] of taken){t.k=k;t.loss=oldWork.has(k);}
 if(taken.size!==rows.length)return fail('Не хватает пригодных участков. Смените назначения, расширьте город или продолжайте по прежним правилам.');
 academy(h);
 for(const [path,sources] of Object.entries(buckets))h.research.practice[path]=Math.min(12,sources.reduce((n,key)=>n+(h.progress.practice[key]||0),0));
 // Locked-in subjects from the old queue do not acquire new practice gates.
 for(const key of h.progress.studies)h.research.nodes[key]={paid:0,waived:true,legacy:true};
 for(const p of ownedOutposts(w,h.id))h.research.locations[p.k]=true;
 for(const t of rows){
   const c=w.cities[t.city],k=t.k;
   if(t.queue!=null){
     Object.assign(c.queue.find(q=>q.id===t.queue),{plot:k,siteId:h.id+'-'+t.id});
   }else{
     c.sites[k]=instance(c,k,t.key.slice(9),'building',null,'import');
     h.research.locations[k]=true;
   }
 }
 for(const c of cities){
   syncTown(c);
   for(const q of c.queue)if(q.action==='recruit'&&companies[q.kind]?.naval){
     const dock=Object.values(c.sites).find(p=>p.kind==='shipyard'&&available(p)&&launch(w,c,p.k).length);
     if(!dock)return fail('Для текущего заказа нужен свободный спуск у верфи.');
     q.yard=dock.k;
   }
 }
 w.solo.schema=2;
 report.after=net(w);
 report.complete=true;
 return {world:w,report};
}
