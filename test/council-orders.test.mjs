import test from 'node:test';
import assert from 'node:assert/strict';
import { league, enlist, command, advanceLeague, trainingRealm, previewMove, snapshotLeague,
  founders, followers, enhancers } from '../public/league-engine.mjs';
import { HOUR, neighbours, distance } from '../public/league-map.mjs';

function capital() {
  const w = league(0,1);
  const h = enlist(w,'jarl');
  command(w,h,{action:'found',id:h.units[0]});
  return {w,h,id:h.cities[0]};
}

test('a policy plan includes prerequisites, supports trimming and pays the current price once', () => {
  const {w,h} = capital();
  command(w,h,{action:'planPolicy',name:'Legalism'});
  assert.equal(h.policyQueue[0],'Tradition');
  assert.equal(h.policyQueue.at(-1),'Legalism');
  assert.throws(() => command(w,h,{action:'planPolicy',name:'Legalism'}));
  command(w,h,{action:'trimPolicy',name:'Legalism'});
  assert.ok(!h.policyQueue.includes('Legalism'));
  h.culture = 25;
  advanceLeague(w,HOUR);
  assert.deepEqual(h.policies,['Tradition']);
  assert.ok(h.culture < 25);
});

test('a house can plan all three faith milestones before its first ten faith', () => {
  const {w,h,id} = capital();
  const plan = () => {
    command(w,h,{action:'planPantheon',name:'Sacred Waters'});
    command(w,h,{action:'planReligion',id,name:founders[0],follower:followers[0],label:'У истока'});
    command(w,h,{action:'planEnhancer',name:enhancers[0]});
  };
  plan();
  command(w,h,{action:'cancelPantheon'});
  assert.ok(!h.plannedReligion && !h.plannedEnhancer);
  plan();
  advanceLeague(w,HOUR);
  assert.ok(!h.creed && h.plannedReligion);
  h.faith = 109;
  advanceLeague(w,2*HOUR);
  assert.equal(h.religion,'Sacred Waters');
  assert.equal(h.faith,99);
  assert.ok(!h.creed);
  h.faith = 250;
  advanceLeague(w,3*HOUR);
  assert.equal(h.creed.name,'У истока');
  assert.equal(h.creed.enhancer,enhancers[0]);
  assert.equal(h.faith,0);
});

function skirmish() {
  const w = trainingRealm(0,'skirmish'), u = w.units[w.drill.attacker], foe = w.units[w.drill.defender];
  const h = w.houses[u.owner-1], rival = w.houses[foe.owner-1];
  return {w,u,foe,h,rival};
}

test('pursuit follows a departing defender, ignoring the civilian left on its original plot', () => {
  const {w,u,foe,h,rival} = skirmish();
  const k = neighbours(foe.k).find(k => distance(k,u.k) === 2 && h.seen[k] && (() => {
    try { return previewMove(w,'training-rival',foe.id,k,'move').path.length === 1; } catch { return false; }
  })());
  assert.ok(k);
  command(w,rival,{action:'move',id:foe.id,k});
  const preview = previewMove(w,'practice',u.id,foe.k,'pursue');
  assert.equal(preview.expectedContact,foe.id);
  const order = {action:'pursue',id:u.id,k:foe.k,expectedContact:foe.id};
  assert.throws(()=>command(w,h,{...order,expectedContact:0}));
  command(w,h,order);
  for (let i=0;i<8 && !u.battle;i++) advanceLeague(w,u.due);
  assert.equal(u.battle.target,foe.id);
  assert.equal(u.battle.k,k);
});

test('ranged pursuit closes to firing range and cancels when the target disappears', () => {
  const {w,h,foe} = skirmish(), u = h.units.map(id => w.units[id]).find(v => v.type === 'Archer');
  while (distance(u.k,foe.k) <= 2) {
    const move = neighbours(u.k).find(k => distance(k,foe.k)>distance(u.k,foe.k) && (() => {
      try { return previewMove(w,'practice',u.id,k,'move').path.length === 1; } catch { return false; }
    })());
    assert.ok(move);
    command(w,h,{action:'move',id:u.id,k:move});
    advanceLeague(w,u.due);
  }
  const p = previewMove(w,'practice',u.id,foe.k,'pursue');
  assert.ok(p.path.length>1);
  command(w,h,{action:'pursue',id:u.id,k:foe.k,expectedContact:p.expectedContact});
  const resumed = structuredClone(w);
  for (let i=0;i<8 && !u.battle;i++) advanceLeague(w,u.due);
  assert.equal(u.battle.target,foe.id);
  assert.ok(u.battle.ranged);
  const copy = resumed.units[u.id];
  delete resumed.houses[h.seat-1].seen[foe.k];
  resumed.permanentVision = true;
  advanceLeague(resumed,copy.due);
  assert.ok(!copy.chase && !copy.due);
  assert.match(copy.orderIssue,/цель потеряна/);
  assert.ok(snapshotLeague(resumed,'practice').me.pursuitOrders);
});
