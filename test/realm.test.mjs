import test from 'node:test';
import assert from 'node:assert/strict';
import {world,region,settle,view,advance,scoutCity,regroup,send,train,loadWorld} from '../simulation.mjs';

test('a raven records a private snapshot and a change of owner invalidates it',()=>{
 const w=world(1000),a=settle(w,'a','А'),b=settle(w,'b','Б');settle(w,'c','В');
 const intel=me=>view(w,me,0,0).cities.find(s=>s.id===b.id);
 assert.equal(intel('a').troops,null);
 scoutCity(w,'a',b.id);
 assert.equal(w.players.a.silver,76);b.troops+=25;
 assert.equal(intel('a').troops,120);assert.equal(intel('c').troops,null);
 const distant=region(w,5,0)[0];distant.owner='b';
 assert.throws(()=>scoutCity(w,'a',distant.id));assert.equal(w.players.a.silver,76);
 b.owner='c';assert.equal(intel('a').troops,null);assert.equal(a.owner,'a');
});

test('battle reports survive reload for both houses and each conquest pays renown once',()=>{
 const w=world(1000),a=settle(w,'a','А'),b=settle(w,'b','Б');
 w.nextBot=Infinity;b.troops=20;
 const capture=()=>{send(w,'a',a.id,b.id,60);advance(w,w.marches[0].arrive);};
 capture();
 const report=view(w,'a',0,0).reports[0];
 assert.deepEqual(report,view(w,'b',0,0).reports[0]);assert.equal(report.loss,20);assert.equal(report.survivors,52);
 assert.equal(w.players.a.points,1);train(w,'a','trade');assert.throws(()=>train(w,'a','levy'));
 assert.equal(view(w,'a',0,0).cities.find(c=>c.id===a.id).incomeRate,6.3);
 b.owner='b';b.troops=2;capture();
 const reloaded=loadWorld(JSON.parse(JSON.stringify(w)));assert.equal(view(reloaded,'a',0,0).reports.length,2);
 assert.equal(view(reloaded,'a',0,0).renown,1);assert.equal(view(reloaded,'a',0,0).points,0);
});

test('regroup sends independent reinforcements from eligible holdings only',()=>{
 const w=world(0),home=settle(w,'a','А'),sites=region(w,0,0);
 for(const c of [sites[1],sites[3]]){c.owner='a';c.troops=21;}
 const far=region(w,-3,0)[0];far.owner='a';far.troops=100;
 assert.throws(()=>regroup(w,'b',home.id,50));
 regroup(w,'a',home.id,50);
 assert.deepEqual(w.marches.map(m=>[m.to,m.count]),[[home.id,10],[home.id,10]]);
 assert.equal(far.troops,100);advance(w,Math.max(...w.marches.map(m=>m.arrive)));
 assert.equal(Math.floor(home.troops),140);
});
