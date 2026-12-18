import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {soloStore} from '../solo-store.mjs';
import {convert363} from '../hex-migrate.mjs';
import {createTownWorld,createSoloWorld,soloOrder,soloAdvance,soloView,townPreview} from '../solo-engine.mjs';
import {districts,instance,housing,available,syncTown,centre,occupancy,connect,book,reason} from '../public/hex-town.mjs';
import {topics,studyView,advanceStudy,faculty,collectPractice} from '../public/hex-study.mjs';
import {placeCity,placeOutpost,indexKingdom} from '../public/kingdom-index.mjs';
import {cityInfluence,resourceForecast,capacityOf} from '../public/kingdom-engine.mjs';
import {freeWorkers,outposts,buildings} from '../public/kingdom-economy.mjs';
import {marketView} from '../public/kingdom-trade.mjs';
import {tributeCommand} from '../public/tribute-rules.mjs';
import {models} from '../public/hex-assets.mjs';

const city=508400, farm=507373;
function game(){
 const w=createTownWorld(571),h=w.houses.solo,c=w.cities[city];
 function site(k,kind){
  const field=Object.hasOwn(outposts,kind);
  const p=instance(c,k,kind,field?'outpost':'building');
  if(field)placeOutpost(w,p);else {c.sites[k]=p;syncTown(c);}
  return p;
 }
 const send=(action,args)=>soloOrder(w,{action,city,...args});
 const run=n=>{for(let i=0;i<n;i++)soloAdvance(w);};
 const report=()=>districts(w,h)[city];
 const row=k=>report().rows.find(p=>p.k===k);
 return {w,h,c,site,send,run,report,row};
}
test('571 · separate centre and longhouse, original economy, deterministic landing',()=>{
 const {w,h,c,report}=game();
 assert.equal(c.population,18);assert.equal(freeWorkers(c),3);
 assert.deepEqual(Object.values(c.sites).map(p=>p.kind),['longhouse','townHall']);
 assert.equal(report().housing,30);assert.equal(report().income.provisions,16.5);
 assert.deepEqual(createTownWorld(571),w);
 assert(!reason(w,h,c,508401,'outpost.mine'));
 assert.equal(Object.keys(book).length,32);
 for(const key of Object.keys(book)){
  const id=key==='outpost.shrine'?'fieldShrine':key.split('.').at(-1);
  assert.equal(models[id].length,3,id);
 }
});
test('two commissions, two debits, one reservation each, cancellation frees land',()=>{
 const {w,c,h,send,run}=game();const cost=outposts.farm.cost,before={...h.stock};
 const add=k=>send('develop',{kind:'farm',k});
 add(farm);add(farm+1);assert.throws(()=>add(farm));
 assert.deepEqual(c.queue.map(q=>q.plot),[farm,farm+1]);
 for(const [m,n] of Object.entries(cost))assert.equal(h.stock[m],before[m]-2*n);
 assert.equal(occupancy(w).get(farm),c.queue[0]);const id=c.queue[0].siteId;
 send('cancel-project',{index:1,expected:{id:c.queue[1].id}});
 assert(!occupancy(w).has(farm+1));run(2);assert.equal(w.outposts[farm].id,id);
});
test('parallel requests and retry after SQLite reopen',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());const s=soloStore(db);
 const v=s.post('one',{action:'new',seed:571,requestId:randomUUID()});
 const msg={action:'order',gameId:v.gameId,revision:v.revision,requestId:randomUUID(),command:{action:'develop',city,k:farm,kind:'farm'}};
 const first=s.post('one',msg);assert.throws(()=>s.post('one',{...msg,requestId:randomUUID()}));
 const s2=soloStore(db);assert.deepEqual(s2.post('one',msg),{...first,repeated:true});
 assert.throws(()=>s2.post('one',{...msg,revision:first.revision,requestId:randomUUID()}));
 assert.deepEqual(s2.get('one'),first);assert.equal(s2.replay('one').cities[city].queue.length,1);
});
test('shared district · single assignment and single reservation',()=>{
 const {w,h,c,send}=game(),other=structuredClone(c);
 other.k=508403;centre(other);syncTown(other);placeCity(w,other);
 const rows=()=>Object.values(districts(w,h)).flatMap(t=>t.rows);
 assert.equal(rows().filter(r=>r.k===508402).length,1);
 send('build',{kind:'well',k:508402,city:other.k});
 assert.throws(()=>send('build',{kind:'well',k:508402}));
 assert.equal(rows().filter(r=>r.k===508402).length,0);
});
test('previews do not charge or change fog · standing field replaced, not stacked',()=>{
 const {w,h,send,run,row}=game();const before=JSON.stringify(w);
 const preview=townPreview(w,city,farm,'outpost.farm');
 assert.equal(JSON.stringify(w),before);
 assert.equal(preview.row.yield,6*1.1);
 assert.throws(()=>townPreview(w,city,10,'building.well'));
 send('develop',{kind:'farm',k:farm});run(2);
 assert.equal(row(farm).work,6);assert.equal(h.research.counts.harvest,undefined);
 run(1);assert.equal(h.research.counts.harvest,1);
});
test('three farms, two workers · changing pins gives no extra harvest',()=>{
 const {w,h,c,site,send,report,run}=game();
 for(const k of [507376,507377,508402])site(k,'farm');
 c.workers.farming=2;const before={...h.stock};
 for(const n of [1,0,1])send('assign',{k:508402,n});
 assert.deepEqual(h.stock,before);
 assert.equal(report().rows.filter(r=>r.kind==='farm'&&r.work).length,2);
 const v=resourceForecast(w,h);
 run(1);assert.equal(h.stock.provisions,before.provisions+v.production.provisions-v.consumption.provisions);
 assert.equal(c.pins[508402],1);
});
test('two mills, third link, no fourth credit · 18, 24, 27',()=>{
 const {w,h,c,site,report}=game();c.workers.farming=4;
 site(507376,'farm');site(507377,'farm');site(508401,'waterMill');
 const data=()=>report().rows.filter(r=>r.kind==='farm');
 const base=()=>data().reduce((n,r)=>n+r.work,0);
 assert.equal(base(),18);
 for(const [tick,total] of [[0,19.8],[3,23.4],[6,27],[9,9]]){
  w.tick=tick;assert(Math.abs(data().reduce((n,r)=>n+r.yield,0)-total)<.001);
 }
 site(508402,'farm');assert.equal(base(),24);
 h.progress.learned.push('millGears');assert.equal(base(),27);
 site(509424,'waterMill');c.workers.farming++;assert.equal(base(),27);
 assert(data().every(r=>r.links.filter(l=>l.source).length===1));
});
test('maximum matching, pins break equal ties',()=>{
 const a={k:508401},b={k:509424};
 const x={k:509425,prefer:b.k},y={k:508402};
 const match=connect([a,b],[x,y],1);
 assert.equal(match.length,2);assert.equal(match.find(([,p])=>p===x)[0],b);
 assert.equal(connect([a,b],[x],1)[0][0],b);
});
test('three houses, two wells · no double growth',()=>{
 const {c,h,site}=game();
 site(507376,'longhouse');site(508402,'longhouse');site(508401,'well');site(508399,'well');
 const v=housing(c,h);assert.equal(v.max,42);assert.equal(v.growth,1.5);
 h.progress.learned.push('homesteads');assert.equal(housing(c,h).max,48);
});
test('two granaries store 2200, overflow prevents demolition',()=>{
 const {w,c,h,site,send}=game();const p=site(507376,'granary');
 site(508402,'granary');h.progress.learned.push('granaries');
 assert.equal(capacityOf(w,h).provisions,2200);h.stock.provisions=1800;
 assert.throws(()=>send('dismantle',{k:p.k,confirm:p.id}));
 assert.throws(()=>send('dismantle',{k:c.k,confirm:c.sites[c.k].id}));
});
test('local market places, no duplicate lots, exchange with zero traders',()=>{
 const {w,h,c,site,report}=game();h.progress.learned.push('logistics');
 site(507376,'market');c.workers.trade=4;assert.equal(report().income.silver,10);
 const a=marketView(w,h.id);site(508402,'market');assert.equal(report().income.silver,12);
 c.workers.trade=0;assert.equal(report().income.silver,0);
 const b=marketView(w,h.id);assert(b.open&&b.bids.length&&b.offers.length);
 assert.deepEqual(b.offers.map(p=>p.id),a.offers.map(p=>p.id));
});
test('repair is local, supply and teardown grant no completion credit',()=>{
 const {h,c,site,row,send,run}=game();const p=site(507376,'farm');site(507377,'farm');
 site(508401,'waterMill');assert.equal(row(p.k).work,9);
 p.supply=0;assert.equal(row(p.k).work,0);assert.equal(row(507377).work,9);
 p.supply=100;p.damaged=true;assert(row(p.k).work<6);
 const stock={...h.stock};send('repair-site',{k:p.k});assert.notDeepEqual(stock,h.stock);
 assert.throws(()=>send('repair-site',{k:p.k}));assert.equal(row(p.k).work,9);
 send('assign',{k:p.k,n:1});send('dismantle',{k:p.k,confirm:p.id});run(1);
 assert(!row(p.k)?.kind);assert(!c.pins[p.k]);assert(!h.research.locations[p.k]);
});
test('T1 completes on turns 5 and 3, queued market opens for trade',()=>{
 for(const mentors of [0,1]){
  const {w,h,send,run,c}=game();
  if(mentors)send('workers',{job:'craft',count:1});
  const eta=studyView(w,h).entries.logistics.eta;assert.equal(eta,mentors?3:5);
  send('learn',{kind:'logistics'});run(eta-1);assert(!h.progress.learned.length);run(1);
  assert.deepEqual(h.progress.learned,['logistics']);
  send('build',{kind:'market',k:507376});while(c.queue.length)run(1);
  assert(marketView(w,h.id).open);
  assert.throws(()=>send('build',{kind:'shipyard',k:507377}));
 }
});
test('H3 · frozen discount, switching, 6 of 7 practice, 4 points per turn',()=>{
 const {w,h,c,send,run,site}=game();
 h.progress.learned.push('granaries','waterPower');h.research.counts.mill=3;
 h.research.practice.husbandry=7;site(507376,'farm');site(508401,'loreHall').profile='husbandry';c.workers.craft=2;
 const e=studyView(w,h).entries.millGears;assert.equal(e.eta,3);assert.equal(e.discount,6);
 send('learn',{kind:'millGears'});send('learn',{kind:'logistics'});send('learn',{kind:'millGears'});
 assert.equal(h.research.practice.husbandry,7);run(1);
 assert.equal(h.research.nodes.millGears.paid,4);assert.equal(h.research.nodes.millGears.discount,6);
 run(2);assert(h.progress.learned.includes('millGears'));
});
test('all 24 topics · ordinal surcharge once, credit cap, late focus',()=>{
 const {w,h,send}=game();h.accounts.knowledge=5000;
 const f={...faculty(w,h),rate:1};
 for(const [i,key] of Object.keys(topics).entries()){
  h.research.nodes[key]={paid:0,waived:true};
  const view=studyView(w,h,f).entries[key];
  assert.equal(view.extra,3*Math.max(0,i-7));send('learn',{kind:key});
  for(let n=0;n<25&&h.progress.studies.length;n++){advanceStudy(w,h,f,()=>{});w.tick++;}
  assert.equal(h.progress.learned.length,i+1);
 }
 const stock=h.accounts.knowledge;send('boost',{k:city});assert.equal(h.accounts.knowledge,stock-25);
 assert.throws(()=>send('boost',{k:city}));assert.equal(districts(w,h)[city].bonus,0);
 w.tick+=3;assert.equal(districts(w,h)[city].bonus,1);
 w.tick+=12;assert.equal(districts(w,h)[city].bonus,0);
});
test('mentor bypass for landlocked map · no bypass of story or terrain',()=>{
 const {w,h,send,run}=game();send('workers',{job:'craft',count:1});
 send('master-study',{kind:'navigation'});run(6);assert(h.research.nodes.navigation.waived);
 assert.throws(()=>send('build',{kind:'shipyard',k:507377}));
 assert.throws(()=>send('master-study',{kind:'winterGrain'}));
});
test('no manufacturing practice by click or full stock',()=>{
 const {w,h,site}=game();site(507376,'farm');const f=faculty(w,h);
 collectPractice(w,h,f,{provisions:0});assert(!h.research.practice.husbandry);
 collectPractice(w,h,f,{provisions:1});assert.equal(h.research.practice.husbandry,1);
});
test('missing space returns old slot; migration is pure, idempotent, keeps accepted work',()=>{
 const old=createSoloWorld(571);soloOrder(old,{action:'build',city,kind:'granary'});
 const saved=structuredClone(old),q=old.cities[city].queue[0];const {world,report}=convert363(old);
 assert.deepEqual(old,saved);assert(report.complete);assert.equal(convert363(world).world,world);
 const next=world.cities[city].queue[0];
 assert.deepEqual(next.paid,q.paid);assert.equal(next.left,q.left);assert.equal(next.work,q.work);
 assert.deepEqual(world.tribute,old.tribute);assert.deepEqual(world.houses.solo.stock,old.houses.solo.stock);
 assert.deepEqual(world.houses.solo.progress,old.houses.solo.progress);
 assert.deepEqual(world.cities[city].workers,old.cities[city].workers);
 assert(!convert363(old,Object.fromEntries(report.rows.map(t=>[t.id,507376]))).world);
 old.houses.solo.seen={[city]:true};assert(!convert363(old).world);assert(!old.cities[city].sites);
});
test('backup and restore are owner scoped and transactional, no tribute step',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());const s=soloStore(db);
 const old=createSoloWorld(571);for(let i=0;i<12;i++)soloAdvance(old);old.revision=1;
 const id=randomUUID(),data=deflateSync(JSON.stringify(old));
 db.prepare("INSERT INTO solo_runs VALUES(?,?,NULL,0,0,1,'due','{}','[]',?)").run(id,'p',data);
 const v=s.get('p');assert(v.world.transfer.complete);assert(!s.get('other').gameId);
 assert.deepEqual(Buffer.from(db.prepare('SELECT state FROM solo_runs').get().state),data);
 const submit=(revision,action,command)=>s.post('p',{requestId:randomUUID(),gameId:id,revision,action,command});
 const migrated=submit(1,'migrate',{});assert.equal(migrated.tribute.phase,'due');
 assert.equal(migrated.world.solo.schema,2);assert.equal(migrated.world.copyRevision,1);
 assert.throws(()=>submit(2,'restore',{revision:9}));
 const restored=submit(2,'restore',{revision:1});assert.equal(restored.world.solo.schema,undefined);
 assert.deepEqual(restored.tribute,v.tribute);
 old.tribute.phase='lost';assert.equal(convert363(old).world,old);
});
test('mentor limit · automatic assignments leave room for a pin in another town',()=>{
 const {w,h,c,site}=game(),other=structuredClone(c);
 c.workers.craft=5;
 site(507373,'loreHall');site(507374,'loreHall');
 c.pins[507373]=2;
 other.k=508403;centre(other);
 const k=508402;
 other.sites[k]=instance(other,k,'loreHall','building');
 other.pins[k]=1;other.workers.craft=1;
 syncTown(other);placeCity(w,other);
 const ledger=districts(w,h);
 assert.equal(ledger[c.k].mentors,3);
 assert.equal(ledger[other.k].mentors,1);
});
test('river bonus belongs to one real link, preferences accept adjacent producers only',()=>{
 const {c,site,send,row}=game();
 c.workers.farming=3;
 site(507373,'farm');site(507374,'farm');site(508398,'waterMill');
 send('prefer',{k:507373,source:508398});
 assert.equal(row(507373).prefer,508398);
 assert.equal(row(508398).links.reduce((n,p)=>n+p.bonus,0),7);
 assert.equal(row(507373).work+row(507374).work,19);
 assert.throws(()=>send('prefer',{k:507373,source:507374}));
 send('prefer',{k:507373,source:null});
 assert.equal(row(507373).prefer,undefined);
});
test('equal people and land · monoculture and mixed production',()=>{
 for(const [raw,assist,job] of [['farm','waterMill','farming'],['logging','sawmill','logging']]){
  for(const mixed of [false,true]){
   const {c,site,report}=game();
   const craft=Number(mixed&&assist==='sawmill');
   c.workers[job]=3-craft;c.workers.craft=craft;
   site(507376,raw);site(507377,raw);site(508401,mixed?assist:raw);
   assert.equal(report().rows.filter(r=>r.kind===raw).reduce((n,r)=>n+r.work,0),18);
  }
 }
});
test('migration during winter choice preserves scouts, AI market, accepted lot and clock',()=>{
 const old=createSoloWorld(571);
 soloOrder(old,{action:'queue-study',kind:'logistics'});
 soloOrder(old,{action:'auto-scout',unit:'company-1',enabled:true});
 for(let i=0;i<12;i++){
  if(i===5)soloOrder(old,{action:'build',kind:'market',city});
  if(i===8)soloOrder(old,{action:'buy',id:marketView(old,'solo').offers.find(o=>o.ai).id});
  soloAdvance(old);
 }
 assert.equal(old.tribute.phase,'due');
 const {world,report}=convert363(old);
 assert(report.complete);
 for(const name of ['tick','ticksPerSeason','companies','pulse','north','trade','season','tribute','bazaar','wars','arrivals'])
   assert.deepEqual(world[name],old[name],name);
 for(const name of ['stock','accounts','progress','pantheon'])
   assert.deepEqual(world.houses.solo[name],old.houses.solo[name],name);
 assert.deepEqual(marketView(world,'solo').offers,marketView(old,'solo').offers);
 assert(marketView(world,'solo').open);
});
