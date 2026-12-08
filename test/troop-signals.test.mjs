import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotLeague, trainingRealm, command } from '../public/league-engine.mjs';
import { troopGroups, troopSide, nearbyAttackers } from '../public/troop-signals.mjs';
import { armyGroups } from '../public/field-desk.mjs';

test('recon tracks troops on explored land across the realm and drops them on entering unknown land', () => {
  const w = trainingRealm(0, 'skirmish'), house = w.houses[0];
  const foe = w.units[w.drill.defender], escort = w.stack[foe.k];
  const view = () => snapshotLeague(w, 'practice', 1001, 3);
  assert.equal(view().tiles.length, 0);
  assert.ok(view().contacts.some(u => u.id === foe.id && u.k === foe.k));
  assert.ok(view().contacts.every(u => u.owner !== house.seat));
  const k = foe.k;
  w.stack[1001] = [foe.id];
  escort.splice(escort.indexOf(foe.id), 1);
  foe.k = 1001;
  assert.ok(!view().contacts.some(u => u.id === foe.id));
  house.seen[1001] = true;
  w.barbs[k] = k;
  w.raiders[k] = { k, camp: k, hp: 65 };
  const s = view();
  assert.ok(s.contacts.some(u => u.id === foe.id && u.k === 1001));
  assert.ok(s.tiles.find(t => t.k === 1001)?.units.some(u => u.id === foe.id));
  assert.ok(snapshotLeague(w, 'practice', house.home, 3).contacts.some(u => u.id === foe.id && u.k === 1001));
  assert.deepEqual(s.contacts.find(u => u.owner === 0), { owner:0, k, id:-k-1, type:'Warrior', hp:65 });
  assert.throws(() => command(w, house, {action:'move', id:w.drill.attacker, k, expectedContact:foe.id}), /больше нет/);
  w.stack[1002] = w.stack[1001];
  delete w.stack[1001];
  foe.k = 1002;
  assert.ok(!view().contacts.some(u => u.id === foe.id));
  assert.equal(view().tiles.find(t => t.k === 1001).units.length, 0);
  assert.ok(!view().tiles.some(t => t.k === 1002));
});

test('standards identify war, peace, stacked escorts and barbarians only while visible', () => {
  const h = { seat:1, contactsAtWar:[2], relations:{'1/3':{war:false}} };
  const troops = [{id:1,owner:2,type:'Settler'}, {id:2,owner:2,type:'Warrior'}, {id:3,owner:3,type:'Scout'}];
  const t = { k:4, v:true, units:troops, raider:65, raiderId:-5 };
  assert.deepEqual(troopGroups(t,h).map(g=>[g.side,g.count,g.lead.id]), [['hostile',3,2],['peaceful',1,3]]);
  assert.equal(troopGroups(t,h,1)[0].lead.id,1);
  assert.deepEqual(troopGroups({...t,v:false},h),[]);
  assert.equal(troopSide(h,1),'own');
  h.relations['1/2'] = {war:false};
  assert.equal(troopSide(h,2),'peaceful');
});

test('recon and muster show individual units, and attack forecast uses ready forces in range', () => {
  const w = trainingRealm(0,'skirmish'), s = snapshotLeague(w,'practice'), h = s.me;
  const foe = s.contacts.find(u=>u.id===w.drill.defender);
  assert.ok(nearbyAttackers(h,foe.k,0).some(u=>u.id===w.drill.attacker));
  assert.ok(!nearbyAttackers(h,foe.k,0).some(u=>u.type==='Worker'));
  const archer = h.units.find(u=>u.type==='Archer');
  archer.k = foe.k; archer.reloadUntil = 100;
  assert.ok(!nearbyAttackers(h,foe.k,0).includes(archer));
  archer.reloadUntil = 0;
  assert.ok(nearbyAttackers(h,foe.k,0).includes(archer));
  const html = armyGroups(h,s.contacts,{page:'recon'});
  assert.match(html,/Противники/);
  assert.equal((html.match(/data-act="rosterPick"/g)||[]).length, s.contacts.length);
  assert.doesNotMatch(armyGroups(h,s.contacts,{filter:'battle'}),/data-act="rosterPick"/);
});
