import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {seasonService} from '../league-store.mjs';
import {command, productionPreview, trainingRealm, snapshotLeague} from '../public/league-engine.mjs';
import {productionTimes} from '../public/planning.mjs';
import {mapProductionList, nextEmptyCity} from '../public/production-desk.mjs';

test('a capital can queue a granary while its scout continues surveying', () => {
  const world = trainingRealm(0, 'scout-city');
  const initial = snapshotLeague(world, 'practice');
  const city = initial.me.cities[0];
  const scout = initial.me.units.find(u => u.autoExplore);
  assert.ok(scout && scout.k !== city.k);
  assert.deepEqual(city.queue, []);
  assert.match(mapProductionList(initial, city, null), /aria-label="Амбар"/);
  const survey = structuredClone(world.units[scout.id]);
  const order = {action:'queue', id:city.k, name:'Granary', append:true, expected:[]};
  command(world, world.houses[0], order);
  const state = snapshotLeague(world, 'practice');
  assert.deepEqual(state.me.cities[0].queue, ['Granary']);
  assert.deepEqual(world.units[scout.id], survey);
  assert.match(mapProductionList(state, state.me.cities[0], 'Granary'), /В производстве/);
  assert.doesNotMatch(mapProductionList(state, state.me.cities[0], null), /aria-label="Амбар"/);
  assert.throws(() => command(world, world.houses[0], order), /Очередь уже изменилась/);
});

test('city estimates use the same yields as a completed building and preserve the world', () => {
  const w = trainingRealm(0,'realm'), h = w.houses[0], c = w.cities[h.home];
  const snapshot = () => snapshotLeague(w,'practice').me.cities.find(v=>v.k===c.k);
  const old = snapshot().yields;
  const before = JSON.stringify(c);
  const preview = productionPreview(w,'practice',c.k,'Shrine');
  assert.equal(JSON.stringify(c),before);
  c.buildings.push('Shrine');
  const actual = snapshot().yields;
  assert.ok(preview.changes.some(([stat])=>stat==='faith'));
  for (const [stat,from,to] of preview.changes) assert.deepEqual([from,to],[old[stat],actual[stat]]);
  assert.throws(()=>productionPreview(w,'practice',w.houses[1].home,'Worker'),/свой город/);
  const locked = productionPreview(w,'practice',c.k,null).later;
  assert.ok(locked.some(v=>v.reason.includes('Исследование')));
  assert.ok(!locked.some(v=>v.name==='Shrine'));
  const next = productionPreview(w,'practice',c.k,'Scout');
  assert.equal(typeof next.spawn,'number');
  const withScout = [...c.queue,'Scout'];
  const projected = productionTimes(h,snapshot(),w.now,withScout,next.rates);
  c.queue.push('Scout');
  assert.deepEqual(projected,productionTimes(h,snapshot(),w.now));
});

test('appending, reordering and removing waiting projects keep accrued production and survive replay', t => {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const open = () => seasonService(db,()=>0,new Date(0).toISOString());
  const service = open();
  let request=0;
  const issue = body => service.order('player',{...body,season:1,request:'production-'+(++request)});
  const house=issue({action:'join'}).me;
  const id=issue({action:'found',id:house.units[0].id}).me.cities[0].k;
  const current=issue({action:'governor',id,name:'production'}).me.cities[0];
  const head=current.governorProject;
  assert.ok(head);
  const append = (name,expected) => issue({action:'queue',id,name,expected,append:true}).me.cities[0];
  const first=append('Scout',[head]), second=append('Warrior',first.queue);
  assert.deepEqual(second.queue,[head,'Scout','Warrior']);
  const move={action:'moveBuild',id,expected:second.queue,slot:2,to:1};
  const moved=issue(move).me.cities[0];
  assert.deepEqual(moved.queue,[head,'Warrior','Scout']);
  assert.equal(moved.prod,current.prod);
  assert.equal(moved.governorProject,head);
  assert.throws(()=>issue(move),/уже изменилась/);
  assert.throws(()=>issue({...move,expected:moved.queue,to:0}),/ожидающие проекты/);
  assert.throws(()=>issue({action:'cancelBuild',id,expected:second.queue,slot:1}),/уже изменилась/);
  issue({action:'cancelBuild',id,expected:moved.queue,slot:1});
  issue({action:'governor',id,name:'off'});
  const restored=open().view('player').me.cities[0];
  assert.deepEqual(restored.queue,[head,'Scout']);
  assert.equal(restored.formerGovernorProject,head);
});

test('empty city navigation wraps and skips work a governor can do', () => {
  const cities=[{k:1,queue:[]},{k:2,queue:['Worker']},{k:3,queue:[],governor:'food',governorHasProject:true},
    {k:4,queue:[],governor:'food',governorHasProject:false}];
  assert.equal(nextEmptyCity(cities,1).k,4);
  assert.equal(nextEmptyCity(cities,4).k,1);
  assert.equal(nextEmptyCity(cities.slice(0,3),1),undefined);
});
