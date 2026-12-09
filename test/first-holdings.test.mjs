import test from 'node:test';
import assert from 'node:assert/strict';
import { league, enlist, command, advanceLeague, upgradeScouting, snapshotLeague, founders, followers } from '../public/league-engine.mjs';
import { HOUR, ground, neighbours, tile, water } from '../public/league-map.mjs';

function landing() {
  const w = league(0,1,481);
  const h = enlist(w,'test','Гавань');
  command(w,h,{action:'found',id:h.units[0]});
  return {w,h,c:w.cities[h.home]};
}

test('a first capital can outfit scouts and settlers independently, once per landing', () => {
  let {w,h,c} = landing();
  command(w,h,{action:'outfit',id:c.k,name:'Scout'});
  const previous = c.prod;
  command(w,h,{action:'pioneers',id:c.k});
  assert.equal(w.units[h.pioneerId].type,'Settler');
  assert.equal(c.prod,previous+12);
  w = JSON.parse(JSON.stringify(w));
  h = w.houses[0];
  assert.throws(()=>command(w,h,{action:'pioneers',id:c.k}),/один раз/);
  assert.ok(!snapshotLeague(w,'test').me.cities[0].pioneers);
  for (const reason of ['late','reland','reserve']) {
    const {w,h,c} = landing();
    if (reason === 'late') w.now += 48*HOUR;
    if (reason === 'reland') h.relanded = true;
    if (reason === 'reserve') h.reserve = {day:4};
    assert.throws(()=>command(w,h,{action:'pioneers',id:c.k}));
  }
});

test('planned religion survives a restart, can be cancelled and spends exactly 100 at harvest', () => {
  let {w,h,c} = landing();
  h.religion = 'Sacred Waters';
  c.buildings.push('Shrine');
  h.faith = 98;
  const plan = {action:'planReligion',id:c.k,label:'Вера Севера',name:founders[0],follower:followers[0]};
  command(w,h,plan);
  assert.throws(()=>command(w,h,plan));
  command(w,h,{action:'cancelReligion'});
  assert.equal(h.plannedReligion,undefined);
  command(w,h,plan);
  w = JSON.parse(JSON.stringify(w));
  h = w.houses[0];
  advanceLeague(w,HOUR);
  assert.equal(h.faith,99);
  assert.equal(h.creed,null);
  advanceLeague(w,2*HOUR);
  assert.equal(h.faith,0);
  assert.equal(h.creed.name,plan.label);
  assert.equal(w.cities[c.k].faithOf,h.seat);
  assert.equal(h.plannedReligion,undefined);
  advanceLeague(w,3*HOUR);
  assert.ok(h.faith>=1);
  assert.equal(Object.values(h.happinessSources).reduce((sum,v)=>sum+v,0),h.happy);
});

test('losing the planned holy city cancels the order before taking any faith', () => {
  const {w,h,c} = landing();
  h.religion = 'Sacred Waters';
  h.faith = 99;
  command(w,h,{action:'planReligion',id:c.k,name:founders[0],follower:followers[0]});
  h.cities = [];
  c.owner = 2;
  advanceLeague(w,HOUR);
  assert.equal(h.plannedReligion,undefined);
  assert.equal(h.faith,99);
  assert.equal(h.creed,null);
});

test('all water next to dry land is coast, including the seeded landing corridors', () => {
  let deep = 0, shore = 0;
  for (const seed of [33,481,571]) {
    for (let y=478;y<542;y++) for (let x=478;x<542;x++) {
      const k = tile(x,y), g = ground(k,seed);
      if (g === 'Ocean') { deep++; assert.ok(neighbours(k).every(n=>water(ground(n,seed)))); }
      if (g === 'Coast') shore++;
    }
  }
  assert.ok(deep>0 && shore>0);
});

test('existing atlases chart isolated mountain pockets without disclosing open fog', () => {
  const {w,h} = landing();
  const peak = tile(492,456);
  assert.equal(ground(peak,w.seed),'Mountain');
  assert.equal(h.seen[peak],undefined);
  for (const k of neighbours(peak)) h.seen[k] = 1;
  h.known = Object.keys(h.seen).length;
  const previous = h.known;
  delete w.chartedHighlands;
  assert.ok(upgradeScouting(w));
  assert.equal(h.seen[peak],1);
  assert.equal(h.known,previous+1);
  assert.equal(upgradeScouting(w),false);
});
