import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { deflateSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { createSoloWorld, soloOrder, soloAdvance, soloView, upgradeSolo } from '../solo-engine.mjs';
import { soloStore } from '../solo-store.mjs';
import { marketView } from '../public/kingdom-trade.mjs';
import { arrivalProtected, arrivalTradeRestriction } from '../public/kingdom-protection.mjs';
import { tributeCommand, tributePayment, tributeView, fitTribute } from '../public/tribute-rules.mjs';
import { knowledge, knowledgePlan, knowledgeCost } from '../public/kingdom-progress.mjs';
import { cityInfluence, capacityOf } from '../public/kingdom-engine.mjs';
import { indexKingdom } from '../public/kingdom-index.mjs';
import { deliveries } from '../public/north-economy.mjs';

const house=w=>w.houses.solo;
const book=w=>marketView(w,'solo');
const reload=w=>{
  const v=structuredClone(w);
  upgradeSolo(v);
  indexKingdom(v,cityInfluence);
  return v;
};
function open(scout=false) {
  const w=createSoloWorld(571);
  soloOrder(w,{action:'queue-study',kind:'logistics'});
  if (scout) soloOrder(w,{action:'auto-scout',unit:'company-1',enabled:true});
  for(let i=0;i<8;i++) {
    if(i===5) soloOrder(w,{action:'build',kind:'market',city:house(w).capital});
    assert.equal(book(w).open,false);
    soloAdvance(w);
  }
  assert.equal(book(w).open,true);
  return w;
}

test('one human, turn 8, 10, 71, 72, 73: both AI sides executable across a reload, no arrival gate',()=>{
  let w=open();
  assert.deepEqual(Object.keys(w.houses),['solo']);
  assert.equal(soloView(w).north.contacts.length,0);
  for(;;) {
    const h=house(w);
    if([8,10,71,72,73].includes(w.tick)) {
      assert.equal(arrivalProtected(w,h),false);
      assert.equal(arrivalTradeRestriction(w,h),null);
      assert.equal(soloView(w).arrival,undefined);
      assert.equal(!!book(w).fair,w.tick%24>=4 && w.tick%24<=9);
      const oldGold=h.stock.silver;
      const s=w.bazaar.merchant.stock;
      for(const buy of [true,false]) {
        const row=(buy?book(w).offers:book(w).bids).find(o=>o.material==='timber');
        assert.ok(row.ai);
        const cmd={action:buy?'buy':'fill-bid',id:row.id};
        const a={...h.stock}, b={...s}, sign=buy?1:-1;
        soloOrder(w,cmd);
        assert.equal(a.timber+sign*row.amount,h.stock.timber);
        assert.equal(a.silver-sign*row.price,h.stock.silver);
        assert.equal(b.silver+sign*row.price,s.silver);
        assert.equal(b.timber-sign*row.amount,s.timber);
        assert.throws(()=>soloOrder(w,cmd));
      }
      assert.ok(h.stock.silver<oldGold);
      const snapshot=book(w);
      w=reload(w);
      assert.deepEqual(book(w),snapshot);
    }
    if(w.tick===73)break;
    const t=tributeView(w);
    if(!t.canAdvance) {
      const amounts=fitTribute(t);
      if(!tributePayment(t,amounts).error) tributeCommand(w,{type:'tribute',year:t.bill.year,action:'pay',amounts});
      if(!tributeView(w).canAdvance) tributeCommand(w,{type:'tribute',year:t.bill.year,action:'refuse'});
    }
    soloAdvance(w);
  }
});

test('old v1 save: arrival fields no longer delay trade, lots retain reserves, clock and receipts are inert',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE accounts(player TEXT PRIMARY KEY,name TEXT)');
  const service=soloStore(db,()=>50);
  const slot=service.post('u',{action:'new',requestId:randomUUID(),seed:571});
  const w=open();
  w.revision=slot.revision;
  delete w.bazaar;
  delete house(w).solo;
  house(w).arrival={phase:'opening',protectedUntil:864,tradeUntil:864,boostUntil:0};
  w.trade={offers:{old:{id:'old',seller:'solo',material:'stone',amount:12,price:655}},prices:{},contracts:{}};
  db.prepare('UPDATE solo_runs SET state=?').run(deflateSync(JSON.stringify(w)));
  const v=service.get('u');
  assert.equal(v.world.trade.arrivalTradeRestriction,null);
  const cmd={action:'order',requestId:randomUUID(),revision:v.revision,gameId:v.gameId,
    command:{action:'buy',id:v.world.trade.offers.find(o=>o.ai).id}};
  const {effects,...after}=service.post('u',cmd);
  const restarted=soloStore(db,()=>1e14);
  assert.deepEqual(restarted.get('u'),after);
  assert.deepEqual(restarted.post('u',cmd),{...after,repeated:true});
  assert.throws(()=>restarted.post('u',{...cmd,requestId:randomUUID()}));
  assert.equal(after.world.trade.offers.find(o=>o.own).until,20);
});

test('best price, FIFO, no self-dealing, high ask expires, bid releases silver, full returns never disappear',()=>{
  const w=open(), h=house(w);
  const sell=(amount,price)=>soloOrder(w,{action:'sell',amount,material:'timber',price});
  sell(30,1);sell(30,1);sell(1,900);
  const first=book(w).offers.filter(o=>o.own);
  assert.throws(()=>soloOrder(w,{action:'buy',id:first[0].id}));
  soloAdvance(w);
  assert.deepEqual(book(w).offers.filter(o=>o.own).map(o=>o.id),first.slice(1).map(o=>o.id));
  const cap=capacityOf(w,h);
  h.stock.timber=cap.timber;
  soloOrder(w,{action:'withdraw-offer',id:first[1].id});
  assert.equal(h.stock.timber,cap.timber);
  assert.equal(w.bazaar.returns.timber,30);
  assert.throws(()=>sell(1,1));
  h.stock.timber-=30;
  soloAdvance(w);
  assert.equal(w.bazaar.returns.timber,undefined);
  const cash=h.stock.silver;
  soloOrder(w,{action:'bid',material:'iron',amount:4,price:15});
  const bid=book(w).bids.find(o=>o.own);
  assert.equal(h.stock.silver,cash-15);
  soloOrder(w,{action:'withdraw-bid',id:bid.id});
  assert.equal(h.stock.silver,cash);
  soloOrder(w,{action:'bid',material:'iron',amount:4,price:12});
  soloAdvance(w);
  assert.ok(!book(w).bids.some(o=>o.own));
  assert.ok(book(w).offers.some(o=>o.own && o.wait));
  for(let i=w.tick;i<20;i++){
    const t=tributeView(w);
    if(!t.canAdvance)tributeCommand(w,{type:'tribute',action:'pay',amounts:fitTribute(t),year:t.bill.year});
    soloAdvance(w);
  }
  assert.ok(!book(w).offers.some(o=>o.own));
  assert.ok(w.bazaar.receipts.some(o=>o.text.includes('Срок')));
});

test('automation pays real silver, one shipment period cannot be farmed for profit or mastery',()=>{
  const w=open(), h=house(w), funds=h.stock.silver, p=structuredClone(h.progress), supply=w.bazaar.merchant.stock;
  let count=0;
  while(true){
    const o=book(w).offers.find(a=>a.material==='timber');
    const b=book(w).bids.find(a=>a.material==='timber');
    if(!o||!b)break;
    soloOrder(w,{action:'buy',id:o.id});
    soloOrder(w,{action:'fill-bid',id:b.id});
    assert.ok(++count<=3);
  }
  assert.ok(count>0 && h.stock.silver<funds);
  assert.deepEqual(h.progress,p);
  const old=supply.provisions;
  h.stock.provisions=5;
  soloOrder(w,{action:'automation',city:h.capital,priority:'balanced',reserve:60,budget:10,workers:false,repairs:false,garrison:false});
  soloAdvance(w);
  assert.ok(supply.provisions<old);
  assert.ok(w.bazaar.receipts[0].price<=10);
});

test('clan orders share stock with barter; regular agreement and physical caravan settle once and cancel on war',()=>{
  let w=open(true);
  function choice(id,owner) {
    const c=soloView(w).north.contacts.find(c=>(!owner || c.id===owner) && c.actions.some(a=>a.id===id&&!a.disabled));
    assert.ok(c,id);
    soloOrder(w,c.actions.find(a=>a.id===id).command);
    return c.id;
  }
  const row=book(w).offers.find(o=>!o.id.includes('/guest.'));
  const clan=w.north.clans[row.id.split('/')[1].split('.')[0]];
  const before=clan.stock[row.material],cash=clan.stock.silver;
  soloOrder(w,{action:'buy',id:row.id});
  assert.equal(clan.stock[row.material],before-row.amount);
  assert.equal(clan.stock.silver,cash+row.price);
  const id=choice('regular');
  w=reload(w);
  const p=w.north.players.solo,c=w.north.clans[id],l=p.contacts[id],d=l.contract,h=house(w);
  assert.equal(d.id,soloView(w).north.contacts.find(o=>o.id===id).agreement.id);
  w.tick=d.due;
  const original=h.stock[d.give];
  deliveries(w,h,p,c,l);deliveries(w,h,p,c,l);
  assert.equal(d.left,1);
  assert.equal(h.stock[d.give],original+d.back);
  h.stock[d.take]=0;
  w.tick=d.due;
  deliveries(w,h,p,c,l);
  assert.ok(!l.contract);
  h.stock[d.take]=200;
  h.accounts.knowledge=20;
  soloOrder(w,{action:'learn',kind:'treaties'});
  const partner=choice('route');
  w=reload(w);
  const player=house(w), n=w.north.players.solo, other=w.north.clans[partner], link=n.contacts[partner];
  const route=link.route, start=player.stock[route.give], cargo=route.cargo.k;
  const wind=reload(w), captain=house(wind), contacts=wind.north.players.solo;
  const fast=contacts.contacts[partner], oldLength=fast.route.cargo.path.length;
  captain.pantheon.active.njord={until:w.tick+5};
  wind.tick++;
  deliveries(wind,captain,contacts,wind.north.clans[partner],fast);
  assert.equal(fast.route.cargo?.path.length??0,Math.max(oldLength-2,0));
  const next=()=>{w.tick++;deliveries(w,player,n,other,link);};
  next();
  assert.notEqual(route.cargo?.k,cargo);
  while(w.tick<route.due && !route.delivered) next();
  assert.equal(route.delivered,1);
  assert.equal(player.stock[route.give],start+route.back);
  player.stock[route.take]=0;
  next();next();next();
  assert.match(route.wait,/Нужно/);
  player.stock[route.take]=50;
  next();
  assert.ok(route.cargo);
  link.war=true;
  next();
  assert.equal(player.stock[route.take],50);
  assert.ok(!link.route);
  assert.ok(!book(w).bids.concat(book(w).offers).some(b=>b.id.includes(partner)));
});

test('solo progression past eight respects practice, queued costs and network cap',()=>{
  const w=open(),h=house(w);
  h.progress.learned=Object.keys(knowledge).filter(k=>!['navigation','voyages','smithcraft','masonry'].includes(k));
  assert.equal(h.progress.learned.length,8);
  assert.throws(()=>soloOrder(w,{action:'learn',kind:'navigation'}),/5/);
  h.progress.practice.explored=6;
  h.progress.practice.ports=1;
  const plan=knowledgePlan(h,'voyages');
  assert.deepEqual(plan.steps.map(a=>a.cost),[11,20]);
  assert.equal(knowledgeCost({...h,solo:false},'navigation'),6);
  h.accounts.knowledge=31;
  soloOrder(w,{action:'queue-study',kind:'navigation'});
  soloAdvance(w);
  assert.equal(h.accounts.knowledge,21);
  soloOrder(w,{action:'learn',kind:'voyages'});
  assert.equal(h.accounts.knowledge,1);
});
test('mixed payments: indivisible packs, either order, last credit, fractional stores, rescue, enormous debts',()=>{
  const pairs=[['provisions','timber'],['silver','timber'],['provisions','silver'],['stone','timber'],['iron','timber'],['stone','iron']];
  for(const materials of pairs)for(const key of materials)for(const phase of ['due','last','rescue'])
    for(const remaining of ['1','2','3','4','313','1486','90071992547409931234']){
      const t={phase,anger:0,bill:{target:String(BigInt(remaining)+15n),remaining,paid:'15',materials},
        stock:{timber:313,iron:30,stone:233,provisions:377.1,silver:876}};
      const chosen=fitTribute(t,key);
      const result=tributePayment(t,chosen);
      assert.equal(result.error,null);
      assert.deepEqual(fitTribute(t,key,chosen[key]),chosen);
      assert.equal(BigInt(result.paid)+BigInt(result.remaining),BigInt(t.bill.target));
      assert.ok(!chosen.provisions || chosen.provisions%2===0);
      if (remaining==='313' && key==='provisions' && materials[1]==='silver') {
        assert.deepEqual(chosen,{provisions:374,silver:63});
        assert.ok(tributePayment(t,{provisions:376,silver:63}).error);
      }
      if (BigInt(remaining)>1e9) assert.ok(Object.entries(chosen).every(([k,n])=>t.stock[k]-n<2));
    }
  const w=createSoloWorld(571),h=house(w);
  for(let i=0;i<12;i++)soloAdvance(w);
  const apply=(action,data={})=>tributeCommand(w,{type:'tribute',year:1,action,...data});
  apply('pay',{amounts:{timber:3}});
  apply('thread',{thread:'skuld'});
  const t=tributeView(w),amounts=fitTribute(t);
  const quote=tributePayment(t,amounts);
  apply('pay',{amounts});
  assert.deepEqual(quote.stock,h.stock);
  assert.equal(quote.paid,w.tribute.saga[0].paid);
  const empty={...t,stock:{...t.stock,timber:0,provisions:1.99}};
  assert.deepEqual(fitTribute(empty),{provisions:0,timber:0});
});

test('scouting resupplies on known land; explicit retreat after danger; legacy empty unit can recover',()=>{
  const w=open(true), u=w.companies['company-1'];
  assert.ok(house(w).events.some(e=>e.kind==='supply'));
  assert.match(u.autoScout.reason,/противник/);
  const v=soloView(w).companies.find(c=>c.id===u.id);
  assert.ok(v.returnPath.length);
  assert.ok(v.returnPath.every(k=>house(w).seen[k]));
  soloOrder(w,{action:'march',unit:u.id,path:v.returnPath});
  assert.equal(u.autoScout,undefined);
  soloAdvance(w);
  assert.equal(u.k,v.returnPath.at(-1));
  assert.ok(u.supply>0);
  const old=createSoloWorld(571);
  const s=old.companies[u.id];
  soloOrder(old,{action:'auto-scout',unit:u.id,enabled:true});
  soloAdvance(old); soloAdvance(old);
  s.supply=0;
  s.autoScout={status:'waiting',reason:'У разведчиков закончилось снабжение.',anchor:house(old).capital};
  const restored=reload(old);
  const pos=s.k;
  soloAdvance(restored);
  const scout=restored.companies[u.id];
  assert.notEqual(pos,scout.k);
  assert.ok(scout.supply>0);
  assert.ok(house(restored).events.some(e=>e.kind==='supply'));
});

test('saturated inventory and final phase are not a promise of further growth or an active market',()=>{
  const w=open(),h=house(w);
  h.stock.timber=1000;
  const v=soloView(w);
  assert.ok(v.forecast.production.timber>0);
  soloAdvance(w);
  assert.deepEqual(h.stock,v.tribute.forecast.stock);
  for(const phase of ['lost','won','milestone']) {
    w.tribute.phase=phase;
    const state=JSON.stringify(w);
    assert.throws(()=>soloAdvance(w));
    for(const cmd of [{action:'buy',id:book(w).offers[0].id},{action:'sell',material:'timber',amount:1,price:1},
      {action:'auto-scout',unit:'company-1',enabled:true},{action:'learn',kind:'treaties'}])assert.throws(()=>soloOrder(w,cmd));
    assert.equal(JSON.stringify(w),state);
  }
});

test('a full warehouse releases withdrawn timber exactly once after a partial tribute, including the live preview',()=>{
  const w=open(), h=house(w);
  soloOrder(w,{action:'sell',material:'timber',amount:20,price:99});
  const id=book(w).offers.find(o=>o.own).id;
  const full=capacityOf(w,h).timber;
  h.stock.timber=full;
  soloOrder(w,{action:'withdraw-offer',id});
  const preview=tributePayment(tributeView(w),{timber:14});
  assert.equal(preview.stock.timber,full);
  assert.deepEqual(w.bazaar.returns,{timber:20});
  tributeCommand(w,{type:'tribute',action:'pay',year:1,amounts:{timber:14}});
  assert.deepEqual(h.stock,preview.stock);
  assert.deepEqual(w.bazaar.returns,{timber:6});
  assert.throws(()=>soloOrder(w,{action:'withdraw-offer',id}));
  tributeCommand(w,{type:'tribute',action:'pay',year:1,amounts:{timber:10}});
  assert.deepEqual(w.bazaar.returns,{});
  assert.equal(h.stock.timber,full-4);
});

test('an introduction can be deferred and embargo hides clan quotes without disabling neutral trade',()=>{
  const w=open(true), p=w.north.players.solo;
  const snapshot=soloView(w).north;
  const event=snapshot.events.find(e=>e.id.startsWith('meet-'));
  assert.ok(event.refresh && !event.urgent);
  soloOrder(w,event.actions.find(a=>a.id==='pass').command);
  assert.ok(!soloView(reload(w)).north.events.some(e=>e.id===event.id));
  const current=book(w).offers.find(o=>!o.id.includes('guest.'));
  assert.ok(current);
  p.embargo=w.tick+12;
  assert.ok([...book(w).offers,...book(w).bids].every(o=>o.id.includes('guest.')));
  assert.throws(()=>soloOrder(w,{action:'buy',id:current.id}));
  soloOrder(w,{action:'buy',id:book(w).offers[0].id});
  assert.equal(w.bazaar.receipts[0].partner,'guest');
});

test('scarcity changes the actual lot price, another market visit cannot refresh it',()=>{
  const w=open(), s=w.bazaar.merchant.stock;
  const price=()=>book(w).offers.find(o=>o.material==='iron').price;
  const before=price();
  assert.equal(price(),before);
  s.iron=6;
  assert.ok(price()>before);
  assert.equal(price(),book(reload(w)).offers.find(o=>o.material==='iron').price);
  s.silver=0;
  assert.deepEqual(book(w).bids,[]);
  const next=book(w).shipment;
  while(w.tick<next)soloAdvance(w);
  assert.ok(book(w).bids.length);
});
