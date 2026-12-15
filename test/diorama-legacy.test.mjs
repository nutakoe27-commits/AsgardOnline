import test from 'node:test';
import assert from 'node:assert/strict';
import {legacyData} from '../public/diorama-legacy.mjs';
import {trainingRealm, snapshotLeague} from '../public/league-engine.mjs';

test('Northern Atlas player, cities and occupied hexes survive display conversion',()=>{
  const s=snapshotLeague(trainingRealm(1000,'realm'),'practice');
  const data=new Map(s.tiles.map(t=>[t.k,t]));
  const before=JSON.stringify(s);
  const result=legacyData({s,data});
  const capital=s.me.cities.find(c=>c.buildings.includes('Palace'));
  assert.equal(result.get(capital.k).c.kind,'capital');
  assert.ok(result.get(capital.k).c.buildings.includes('granary'));
  assert.equal(result.get(capital.k).owner,1);
  const scout=s.me.units.find(u=>u.type==='Scout');
  const figure=result.get(scout.k).units.find(u=>u.id===scout.id);
  assert.equal(figure.kind,'scout');
  assert.equal(figure.label,'Разведчик');
  assert.ok(!('people' in figure));
  assert.equal(JSON.stringify(s),before);
});

test('secondary seat, diplomacy, raiders and co-located companies retain identity',()=>{
  const me={seat:7,cities:[],relations:{'2/7':{war:true}}};
  const t={k:77930,g:'Coast',v:true,owner:7,units:[
    {id:54,owner:2,type:'Trireme'}, {id:1,owner:7,type:'Work Boats'}, {id:3,owner:1,type:'Galley'}
  ],raider:77,raiderId:-9,work:{improvement:'Fishing Boats'}};
  const data=new Map([[t.k,t]]);
  const converted=legacyData({s:{me},data,unit:1}).get(t.k);
  assert.equal(converted.owner,1);
  assert.equal(converted.work.kind,'fishery');
  assert.deepEqual(converted.units.map(u=>[u.id,u.owner,u.kind]),[
    [1,1,'drakkar'],[54,0,'drakkar'],[3,2,'drakkar'],[-9,0,'raiders']
  ]);
  assert.deepEqual(t.units.map(u=>u.id),[54,1,3]);
});

test('unseen hexes and remembered terrain do not expose live troops or works',()=>{
  const me={seat:1,cities:[]};
  const t={k:4010,g:'Hill',v:false,owner:2,units:[{id:99,owner:2,type:'Warrior'}],
    work:{improvement:'Quarry'},c:{owner:2,name:'Новое имя'},remembered:{kind:'market',name:'Рынок'}};
  const data=new Map([[4010,t],[4011,{...t,k:4011,g:'Fog'}]]);
  const result=legacyData({s:{me},data});
  assert.equal(result.has(4011),false);
  const memory=result.get(4010);
  assert.equal(memory.rememberedOnly,true);
  assert.deepEqual(memory.units,[]);
  assert.equal(memory.outpost,'Рынок');
  assert.equal(memory.c,undefined);
  assert.equal(memory.owner,undefined);
  assert.equal(memory.work.kind,'tradePost');
  assert.equal(legacyData({s:{me:null},data}).size,0);
});
