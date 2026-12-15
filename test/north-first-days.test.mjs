import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR } from '../public/league-map.mjs';
import { kingdomOrder } from '../public/kingdom-engine.mjs';
import { collectMines } from '../public/north-sites.mjs';
import { threatTick } from '../public/north-raids.mjs';
import { taskTick } from '../public/north-tasks.mjs';
import { northOrder } from '../public/north-server.mjs';
import { scenario } from './north-setup.mjs';

test('the first bargain builds a granary and unlocks a jointly operated mine with a single yield',()=>{
  const {w,h,n,d,act,go,site,advance,view,clan} = scenario();
  go(d.guide);
  const mine=site('mine'), owner=n.clans[mine.owner];
  assert.ok(!view().events.find(e=>e.id.startsWith('mine-')));
  act('exchange');
  assert.equal(clan('farm').stock.timber,70);
  advance(6);
  assert.ok(clan('farm').firstBuild<=6);
  act('split');
  const before = [h.stock.iron,owner.stock.iron];
  assert.equal(mine.owner,owner.id);
  assert.equal(mine.controller,h.id);
  w.tick++;
  collectMines(w,d);
  assert.deepEqual([h.stock.iron,owner.stock.iron],before.map(v=>v+1));
  assert.equal(view().sites.find(s=>s.k===mine.k).controller,'self');
  assert.ok(!view().events.some(e=>e.id==='mine-'+mine.k));
  w.tick=mine.expires;
  collectMines(w,d);
  assert.equal(mine.controller,undefined);
});

test('partial deliveries, one reserved reward, cancellation and expiration',()=>{
  const {w,h,go,clan,contact,act} = scenario();
  const c=clan('iron');
  go(c.k);
  c.stock.iron=0;
  c.stock.provisions=200;
  h.stock.iron=3;
  const before=c.stock.silver;
  act('take',contact('iron').actions);
  assert.equal(c.stock.silver,before-w.north.rules.bounty);
  act('deliver');
  assert.equal(c.task.sent,3);
  assert.equal(h.stock.silver,125);
  h.stock.iron+=3;
  act('deliver');
  assert.equal(c.stock.iron,6);
  assert.equal(h.stock.silver,137);
  assert.equal(c.task,undefined);
  w.tick+=49;
  act('take',contact('iron').actions);
  act('cancel-task');
  assert.equal(c.stock.silver,before-12);
  w.tick+=49;
  act('take',contact('iron').actions);
  w.tick+=24;
  taskTick(w,c);
  assert.equal(c.task,undefined);
  assert.equal(c.stock.silver,before-12);
});

function trial(speed=1) {
  const g=scenario(571,HOUR/speed),{w,h,p,clan,go}=g;
  const c=clan('raven');
  go(c.k);
  c.supply=3;
  c.traits.aggression=90;
  c.stock.provisions=180;
  p.contacts[c.id].tracks=1;
  h.arrival={phase:'opening',protectedUntil:72*12,tradeUntil:72*12};
  function at(tick) {w.pulse=Math.round(tick*12);w.tick=Math.floor(tick);threatTick(w,h,p);}
  return {...g,c,at};
}

test('protection at 24/72 hours, a waiver never accelerates a raid; offline policy is safe even on swift worlds',()=>{
  for (const speed of [1,10,60]) {
    const {w,h,p,c,at,view}=trial(speed);
    at(23+11/12);
    assert.ok(!p.threat);
    kingdomOrder(w,h.id,{action:'renounce-protection'});
    at(24);
    assert.equal(p.threat.deadline,36);
    assert.ok(view().events.find(e=>e.urgent).deadline-24*w.north.step>=600000);
    const before={...h.stock};
    at(35+11/12);
    assert.ok(p.threat);
    at(36);
    assert.deepEqual(h.stock,before);
    assert.equal(p.truce,84);
    assert.equal(p.embargo,48);
    assert.equal(c.pressure,undefined);
    at(72);
    assert.ok(!p.threat);
  }
  const {w,h,p,c,at}=trial();
  p.contacts[c.id].peace=72;
  p.contacts[c.id].relation=-100;
  at(24);
  at(71+11/12);
  assert.ok(!p.threat);
  at(72);
  assert.ok(p.threat);
  h.arrival.phase='finale';
  at(84);
  assert.equal(h.stock.silver,125);
  assert.ok(!p.threat);
  assert.equal(w.pulse,84*12);
});

test('no money, no army: a route out, escrowed food, 48 h ceasefire and aggregate ceiling',()=>{
  for(const key of ['defer','guard','hire','ransom','dues','parley','food']) {
    const {w,h,p,c,at,act,view}=trial();
    h.stock.provisions=300;
    if(key==='defer') { h.stock.silver=0; w.companies={}; }
    h.accounts.influence=4;
    at(24);
    if(key==='guard') {
      act(key,view().policies);
      at(36);
      assert.ok(h.stock.provisions>=280 && h.stock.provisions<300);
      assert.equal(p.truce,84);
      const after=h.stock.provisions;
      at(50);
      assert.equal(h.stock.provisions,after);
    } else {
      act(key);
      assert.ok(!p.threat);
      assert.ok(!c.pressure);
      if (key==='dues') {
        at(36);at(48);
        assert.equal(h.stock.provisions,240);
        assert.ok(!p.contacts[c.id].dues);
      }
      if (key==='hire') {
        const unit = Object.values(w.companies).find(u=>u.hired);
        assert.ok(unit);
        assert.throws(()=>kingdomOrder(w,h.id,{action:'attack',unit:unit.id}),/Временная/);
        at(48);
        assert.ok(!w.companies[unit.id]);
      }
    }
  }
});

test('a personal discovery and a shared relic have distinct receipts',()=>{
  const {w,h,site,go,act,view,select}=scenario();
  const s=site('barrow');
  go(s.k);
  act('scout');
  assert.equal(h.accounts.knowledge,5);
  const old=select('ritual');
  act('ritual');
  assert.equal(h.stock.silver,110);
  assert.equal(Object.keys(h.relics).length,1);
  assert.equal(s.looted,true);
  assert.throws(()=>northOrder(w,h,old),/изменились/);
  assert.ok(!view().events.some(e=>e.id.startsWith('barrow-')));
})
