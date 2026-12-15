import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './north-setup.mjs';
import { generateRegion } from '../public/north-land.mjs';
import { northOrder, northView, inspectNorth, landNorth } from '../public/north-server.mjs';
import { visibilityOf, foundHouse, kingdomOrder } from '../public/kingdom-engine.mjs';
import { collectMines, grantMine } from '../public/north-sites.mjs';

test('a watch is a real service, not a way to loop reputation or extract while absent',()=>{
  const {w,h,n,d,p,site,clan,go,addArmy,view,act}=scenario();
  const mine=site('mine'), owner=clan('iron'), actions=()=>view().sites.find(s=>s.k===mine.k).actions;
  go(owner.k);
  go(mine.k);
  const u=addArmy(mine.k);
  act('watch',actions());
  const first=p.contacts[mine.owner].relation;
  assert.equal(n.sites[mine.k].controller,h.id);
  w.tick++;
  collectMines(w,d);
  const before=h.stock.iron;
  go(h.capital,u);
  w.tick++;
  collectMines(w,d);
  assert.equal(h.stock.iron,before);
  assert.ok(!mine.controller);
  go(mine.k,u);
  act('watch',actions());
  assert.equal(p.contacts[mine.owner].relation,first);
  assert.equal(h.progress.practice.mines,1);
  u.supply=0;
  w.tick++;
  collectMines(w,d);
  assert.ok(!mine.controller);
  grantMine(w,h,mine,50,24,'Обмен участков');
  assert.equal(h.progress.practice.mines,1);
});

test('far contacts have small directory entries, explicit focus is checked against discovery and works on orders',()=>{
  const {w,h,p,clan,go,contact}=scenario();
  const farm=clan('farm');
  assert.equal(inspectNorth(w,h,farm.k),null);
  for (const seat of [1,2,3]) for (const c of generateRegion(w,seat).clans) go(c.k);
  for (const l of Object.values(p.contacts)) l.met=true;
  const snapshot=focus=>northView(w,h,0,visibilityOf(w,h),null,null,focus);
  assert.ok(snapshot().contacts.length>8);
  assert.ok(contact('farm').compact);
  assert.deepEqual(contact('farm').actions,[]);
  assert.equal(snapshot('north-65-iron').focus,null);
  assert.equal(snapshot('__proto__').focus,null);
  const view=snapshot(farm.id);
  assert.equal(view.focus,farm.id);
  const option=view.contacts.find(c=>c.id===farm.id).actions.find(a=>a.id==='gift');
  northOrder(w,h,option.command);
  assert.equal(h.stock.timber,165);
  assert.throws(()=>northOrder(w,h,option.command),/изменились/);
  assert.equal(inspectNorth(w,h,farm.k),null);
  go(farm.k);
  assert.equal(inspectNorth(w,h,farm.k).owner,farm.id);
  assert.ok(!('stock' in inspectNorth(w,h,farm.k)));
});

test('vassalage cannot be chained by accepting an older human pact after gaining a northern subject',()=>{
  const {w,h,p,clan}=scenario();
  const lord=foundHouse(w,'higher',2,'Храфнхейм');
  landNorth(w,lord,2);
  lord.seen[h.capital]=true;
  lord.title='highJarl';
  const ask=()=>kingdomOrder(w,lord.id,{action:'offer-pact',kind:'vassal',target:h.id});
  ask();
  p.subjects.push(clan('farm').id);
  assert.throws(()=>kingdomOrder(w,h.id,{action:'accept-pact',target:lord.id}),/освободите/);
  assert.throws(ask,/освободите/);
});

test('warehouse replenished during a contract keeps the refund without duplicating it or overflowing',()=>{
  const {w,h,p,clan,d,go,act,contact,advance}=scenario();
  go(d.guide);
  act('regular');
  const farm=clan('farm'), l=p.contacts[farm.id], held=l.contract.reserve;
  assert.equal(held,60);
  farm.stock.provisions=990;
  const old=contact('farm').actions.find(a=>a.id==='end-trade').command;
  northOrder(w,h,old);
  assert.equal(farm.stock.provisions,1000);
  assert.equal(farm.returns.provisions,50);
  assert.throws(()=>northOrder(w,h,old),/изменились/);
  farm.stock.provisions=250;
  advance(1);
  assert.ok(farm.stock.provisions>=295 && !farm.returns.provisions);
  assert.ok(!l.contract);
});

test('exchanges with multiple courts cannot mint value, farming credit or duplicate glory',()=>{
  const {h,w,p,go,view}=scenario();
  for (const c of Object.values(w.north.clans)) go(c.k);
  const fair={provisions:1,timber:2,stone:3,iron:5,silver:4};
  const worth=()=>Object.entries(fair).reduce((s,[key,f])=>s+h.stock[key]*f,0);
  const initial=h.accounts.glory;
  let trades=0;
  for (;trades<80;trades++) {
    const offer=view().contacts.flatMap(c=>c.actions).find(a=>a.id==='exchange'&&!a.disabled);
    if (!offer) break;
    const before=worth();
    northOrder(w,h,offer.command);
    assert.ok(worth()<=before);
  }
  assert.ok(trades>=2 && trades<80);
  assert.equal(h.accounts.glory,initial+10);
  assert.ok(h.progress.practice.tradeContracts<=Object.keys(p.contacts).length);
});
