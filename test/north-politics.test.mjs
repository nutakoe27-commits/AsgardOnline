import assert from 'node:assert/strict';
import test from 'node:test';
import { administration, cityInfluence } from '../public/kingdom-engine.mjs';
import { indexKingdom } from '../public/kingdom-index.mjs';
import { atlasRoute } from '../public/kingdom-map.mjs';
import { domainTick } from '../public/north-authority.mjs';
import { northOrder } from '../public/north-server.mjs';
import { scenario, bind } from './north-setup.mjs';

function diplomatic() {
  const x=scenario();
  const c=x.clan('farm');
  x.go(c.k);
  const l=x.p.contacts[c.id];
  l.relation=80;
  l.trust=90;
  x.h.accounts.influence=25;
  return {...x,c,l,sign:id=>x.act(id,x.contact('farm').actions)};
}
test('the passage, defensive pact and scheduled contract coexist; strong dislike cannot bypass a peace treaty',()=>{
  const g=diplomatic();
  g.sign('regular');
  g.sign('pass');
  g.sign('alliance');
  assert.ok(g.l.contract && g.l.pass && g.l.alliance);
  g.l.relation=-100;
  const claim=g.contact('farm').actions.find(a=>a.id==='claim-conquest');
  assert.match(claim.disabled,/мире/);
  assert.throws(()=>northOrder(g.w,g.h,claim.command),/мире/);
  assert.ok(!g.l.war);
  g.advance(24);
  assert.ok(!g.l.contract);
  assert.ok(g.l.alliance);
});
test('a single tribute, no cascading lord, protector can default and release gives respect once',()=>{
  const g=diplomatic();
  const {w,h,p,c,l,sign}=g;
  const silver=h.stock.silver;
  sign('vassal');
  assert.equal(p.subjects.length,1);
  assert.equal(c.lord,h.id);
  w.tick=24;
  domainTick(w,h,c,l);
  const paid=h.stock.silver-silver;
  assert.equal(paid,5);
  domainTick(w,h,c,l);
  assert.equal(h.stock.silver,silver+paid);
  sign('release');
  assert.equal(p.subjects.length,0);
  assert.ok(l.released);
  assert.ok(g.contact('farm').actions.find(a=>a.id==='protector').disabled);
  w.tick=l.truce;
  sign('protector');
  assert.equal(c.subject,'protector');
  g.go(h.capital);
  w.tick+=24;
  domainTick(w,h,c,l);
  assert.ok(!c.lord && !p.subjects.length);
  assert.equal(h.stock.silver,silver+paid);
  w.pacts={ ab:{from:'higher',to:h.id,type:'vassal',accepted:true} };
  assert.ok(g.contact('farm').actions.find(a=>a.id==='vassal').disabled);
});

function mobilise(goal) {
  const g=scenario();
  const {w,p,h,clan,go,addArmy,contact,act,site,advance}=g;
  const kind=goal==='trade'?'port':'iron', c=clan(kind);
  go(c.k);
  const target=goal==='border'?site('mine'):w.north.sites[c.k];
  go(target.k);
  const u=addArmy(target.k);
  const path=atlasRoute(w,h.capital,target.k);
  w.roads=Object.fromEntries(path.map(k=>[k,{bridge:true,house:h.id}]));
  const l=p.contacts[c.id];
  const decide=(id)=>act(id,contact(kind).actions);
  decide('claim-'+goal);
  assert.ok(contact(kind).actions.find(a=>a.id==='escalate').disabled);
  advance(1);
  decide('escalate');
  advance(2);
  decide('escalate');
  advance(4);
  c.warriors=3;
  c.supply=3;
  u.supply=3;
  decide('declare');
  decide('strike');
  assert.equal(l.war.points.battle,20);
  assert.equal(p.pve,1);
  assert.equal(h.progress.practice.battles??0,0);
  assert.ok(!contact(kind).actions.find(a=>a.id==='strike'));
  decide('hold');
  decide('blockade');
  return {...g,target,l,u,c,decide};
}
test('border war: one supplied objective, a 65-point budget and the same settlement after restart',()=>{
  const {w,h,p,l,target,advance,decide,contact}=mobilise('border');
  const first=structuredClone(w);
  advance(10);
  assert.deepEqual(l.war.points,{battle:20,hold:35,blockade:10,occupation:0});
  assert.match(contact('iron').score,/65/);
  const proposal=id=>contact('iron').actions.find(a=>a.id===id);
  assert.ok(!proposal('peace-coins').disabled && !proposal('peace-safe').disabled);
  assert.ok(proposal('peace-mine-coins').disabled);
  assert.match(proposal('peace-vassal').disabled,/90/);
  assert.throws(()=>northOrder(w,h,proposal('peace-mine-coins').command),/80/);
  decide('peace-mine');
  assert.ok(!l.war && !target.occupiedBy && !target.blockedBy);
  assert.equal(target.controller,h.id);
  assert.equal(p.disputes[target.k],'settled');
  indexKingdom(first,cityInfluence);
  const restart=bind(first);
  restart.advance(10);
  restart.act('peace-mine',restart.contact('iron').actions);
  assert.deepEqual(first,w);
});
test('losing supply resets the hold, peace gives no repeated payouts, every type has its own end',()=>{
  const g=mobilise('border');
  g.w.roads={};
  g.advance(10);
  assert.equal(g.l.war.points.hold,0);
  assert.ok(!g.target.occupiedBy);
  g.decide('white');
  assert.equal(g.target.controller,undefined);
  for(const [goal,term] of [['trade','route'],['raid','loot'],['tribute','vassal'],['conquest','annex']]){
    const x=mobilise(goal);
    const {w,h,c,decide,advance,l,u,contact}=x;
    const before=administration(w,h).used;
    // Outlying courts need a depot. This fixture isolates settlement from the
    // separate road/resupply checks above.
    for(let i=5;i<=10;i++) {u.supply=3; advance(i);}
    const old=contact(c.kind).actions.find(a=>a.id==='peace-'+term);
    decide('peace-'+term);
    assert.ok(!l.war && l.truce);
    assert.throws(()=>northOrder(w,h,old.command),/изменились/);
    if(goal==='trade') assert.ok(l.trade);
    if(goal==='tribute') assert.equal(c.subject,'vassal');
    if(goal==='conquest') assert.equal(administration(w,h).used,before+5);
  }
})

test('leaving for a single pulse voids control even if the same garrison returns',()=>{
  const {w,h,l,target,advance,go,u,contact}=mobilise('border');
  advance(10);
  const old=contact('iron').actions.find(a=>a.id==='peace-mine').command;
  go(h.capital,u);
  advance(10.1);
  go(target.k,u);
  assert.equal(l.war.held,0);
  assert.equal(l.war.points.hold,0);
  assert.ok(!target.occupiedBy && !target.blockedBy);
  assert.throws(()=>northOrder(w,h,old),/изменились|удерживайте/);
  assert.ok(!target.controller);
});
