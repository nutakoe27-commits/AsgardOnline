import test from 'node:test';
import assert from 'node:assert/strict';
import {world,loadWorld,region,settle,advance,send,foundVillage,improveVillage,upgrade,view} from '../simulation.mjs';
import {hexDistance, district,settlements} from '../public/terrain.mjs';

function setup() {
  const w=world(0);
  const city=settle(w,'jarl','Дом Совы');
  w.nextBot=Infinity;
  return {w,city};
}

test('hall levels unlock neighbouring plots; ownership, costs and occupied plots are enforced',()=>{
  const {w,city}=setup();
  assert.throws(()=>foundVillage(w,'wolves',city.id,0));
  assert.throws(()=>foundVillage(w,'jarl',city.id,2));
  const v=foundVillage(w,'jarl',city.id,0);
  assert.equal(hexDistance(city,v),1);
  assert.equal(v.id,district(city,0).id);
  assert.throws(()=>foundVillage(w,'jarl',city.id,0));
  assert.equal(w.players.jarl.silver,50);
  upgrade(w,'jarl',city.id);
  assert.throws(()=>foundVillage(w,'jarl',city.id,2),/серебра/);
  advance(w,600000);
  assert.equal(foundVillage(w,'jarl',city.id,2).parent,city.id);
});

test('realm-wide bonuses apply at the correct time before and after an independent conquest',()=>{
  const {w,city}=setup(), bot=region(w,0,0)[6];
  const village=foundVillage(w,'jarl',city.id,0);
  improveVillage(w,'jarl',village.id,'market');
  assert.throws(()=>improveVillage(w,'jarl',village.id,'camp'));
  const start=w.players.jarl.silver;
  advance(w,60000);
  assert.ok(Math.abs(w.players.jarl.silver-start-8.8)<1e-9);
  // Stronghold ownership and village specialisation survive a conquest of the neighbouring hex.
  send(w,'wolves',bot.id,village.id,50);
  const arrival=w.marches[0].arrive;
  advance(w,arrival+60000);
  assert.equal(village.owner,'wolves');assert.equal(city.owner,'jarl');
  assert.equal(view(w,'wolves',0,0).bonus.market,10);
  assert.equal(view(w,'jarl',0,0).bonus.market,0);
  assert.ok(Math.abs(w.players.jarl.silver-start-(arrival/60000)*8.8-6)<1e-9);
  assert.throws(()=>upgrade(w,'jarl',village.id));
});

test('captured standalone villages can be developed; training improvements stack, level and transfer',()=>{
  const {w,city}=setup();
  const neutral=region(w,1,0).find(s=>s.kind==='village');
  send(w,'jarl',city.id,neutral.id,60);
  advance(w,w.marches[0].arrive);
  assert.equal(neutral.owner,'jarl');assert.equal(neutral.parent,undefined);
  improveVillage(w,'jarl',neutral.id,'camp');
  upgrade(w,'jarl',neutral.id);
  const before=city.troops;
  advance(w,w.time+60000);
  assert.ok(Math.abs(city.troops-before-3.6)<1e-9);
  assert.equal(view(w,'jarl',1,0).bonus.camp,20);
  w.players.jarl.silver+=55;
  const v=foundVillage(w,'jarl',city.id,1);
  improveVillage(w,'jarl',v.id,'camp');
  assert.equal(view(w,'jarl',0,0).bonus.camp,30);
  const bot=region(w,0,0)[6];bot.troops=1000;
  send(w,'wolves',bot.id,city.id,80);advance(w,w.marches[0].arrive);
  assert.equal(city.owner,'wolves');assert.equal(v.owner,'jarl');
});

test('world migration preserves old cities, owners and marches and adds neutral villages exactly once',()=>{
  const {w,city}=setup();
  send(w,'jarl',city.id,region(w,0,0)[1].id,60);
  delete w.version;
  w.regions['0,0']=w.regions['0,0'].filter(c=>c.kind==='city');
  for(const c of w.regions['0,0'])delete c.kind;
  const old=structuredClone(w);
  loadWorld(w);loadWorld(w);
  assert.deepEqual(w.marches,old.marches);
  assert.deepEqual(w.players,old.players);
  for(const [i,c] of old.regions['0,0'].entries())assert.deepEqual(w.regions['0,0'][i],{...c,kind:'city'});
  assert.deepEqual(w.regions['0,0'].slice(7),settlements(0,0,w.seed).slice(7));
  advance(w,w.marches[0].arrive);
  assert.equal(w.regions['0,0'][1].owner,'jarl');
});
