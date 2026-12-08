import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { league, enlist, command, advanceLeague, snapshotLeague, trainingRealm, previewMove } from '../public/league-engine.mjs';
import { col, row, tile, STEP } from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';
import { landFacts } from '../public/league-help.mjs';
import { tilePanel } from '../public/league-world.mjs';

const plot = (w, id, k) => snapshotLeague(w, id, k, 3).tiles.find(t => t.k === k);
const offset = (k, x, y) => tile(col(k) + x, row(k) + y);

test('surveyed settlements, armies and improvements stay live after the scout leaves and after reload', () => {
  let w = trainingRealm(0);
  const h = w.houses[0], k = h.home;
  const scout = h.units.map(id => w.units[id]).find(u => u.type === 'Scout');
  const town = w.houses[1].home, village = offset(k, 5, 1), market = offset(k, 7, 2);
  assert.ok(plot(w, 'practice', town).units.length);
  assert.ok(plot(w, 'practice', village).village);
  command(w, h, {action:'move', id:scout.id, k:offset(k,-1,-1)});
  advanceLeague(w, 5 * STEP);
  w = JSON.parse(JSON.stringify(w));
  w.cities[town].hp = 72;
  const owner = w.cities[town].owner, guard = w.units[w.stack[town][0]];
  guard.hp = 63;
  w.works[town] = {road:'Road'};
  (w.villages ??= {})[village] = {owner};
  for (const site of [town, village, market]) {
    const t = plot(w,'practice',site);
    assert.equal(t.v, true);
    assert.equal(t.remembered, undefined);
    assert.doesNotMatch(tilePanel(snapshotLeague(w,'practice',site,3).me,t),/вне обзора/);
  }
  const visible = plot(w,'practice',town);
  assert.equal(landFacts(visible).name,'Воронья застава');
  assert.equal(visible.c.hp,72);
  assert.equal(visible.units.find(u => u.id === guard.id)?.hp,63);
  assert.equal(visible.work.road,'Road');
  assert.equal(plot(w,'practice',village).owner,owner);
  assert.ok(plot(w,'practice',market).market);
  const archer = h.units.map(id => w.units[id]).find(u => u.type === 'Archer');
  assert.throws(() => previewMove(w,'practice',archer.id,town,'shot'), /вне дальности/);
});

test('a newly founded city is visible to every house that surveyed the land, regardless of distance', () => {
  const w = league(0), observer = enlist(w,'watcher'), founder = enlist(w,'founder'), distant = enlist(w,'afar');
  const settler = w.units[founder.units[0]], k = offset(observer.home,1,0);
  w.stack[settler.k] = w.stack[settler.k].filter(id => id !== settler.id);
  settler.k = k;
  (w.stack[k] ??= []).push(settler.id);
  // One observer explored the empty land before the city existed.
  distant.seen[k] = 1;
  command(w,founder,{action:'found', id:settler.id, name:'Новый Гард'});
  assert.deepEqual(observer.seen[k],{kind:'city',name:'Новый Гард'});
  assert.equal(plot(w,'afar',k).c.name,'Новый Гард');
  assert.equal(plot(w,'afar',k).owner,founder.seat);
  const stranger = enlist(w,'stranger');
  assert.equal(stranger.seen[k],undefined);
  assert.equal(plot(w,'stranger',k),undefined);
});

test('existing exploration from legacy checkpoints becomes live and survives another restart', () => {
  const db = new DatabaseSync(':memory:');
  const clock = () => 0;
  let service = seasonService(db,clock);
  const w = trainingRealm(0), h = w.houses[0], k = h.home, town = w.houses[1].home;
  const market = offset(k,7,2), farHouse = w.houses[1], lost = h.cities[0];
  delete w.settlementMemory;
  delete w.permanentVision;
  for (const house of w.houses) for (const key in house.seen) house.seen[key] = 1;
  farHouse.seen[lost] = 1;
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  for (let i=0; i<2; i++) {
    service = seasonService(db,clock);
    const restored = service.tick();
    assert.deepEqual(restored.houses[0].seen[town],{kind:'city',name:'Воронья застава'});
    assert.equal(plot(restored,'practice',market).c.name,'Хольм');
    assert.equal(plot(restored,'training-rival',lost).c.name,w.cities[lost].name);
    assert.ok(plot(restored,'practice',market).market);
    const saved = JSON.parse(db.prepare('SELECT state FROM league_checkpoint WHERE season=1').get().state);
    assert.ok(saved.settlementMemory && saved.permanentVision);
  }
  db.close();
});

test('orders accepted under local sight replay before existing worlds switch to permanent vision', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const w = trainingRealm(0), h = w.houses[0], town = w.houses[1].home;
    delete w.permanentVision;
    const units = h.units.map(id => w.units[id]);
    command(w, h, {action:'move', id:units.find(u => u.type === 'Scout').id, k:h.home});
    advanceLeague(w, 8 * STEP);
    assert.equal(plot(w,'practice',town).v,false);
    const worker = units.find(u => u.type === 'Worker'), clock = () => w.now;
    seasonService(db, () => 0);
    db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
    // At the time this march was issued the city was outside the worker's house's sight.
    const march = {action:'move', id:worker.id, k:town};
    db.prepare('INSERT INTO league_orders(season,actor,request,at,payload) VALUES(1,?,?,?,?)')
      .run('practice', 'old-march-into-fog', w.now, JSON.stringify(march));
    for (let reload = 0; reload < 2; reload++) {
      const restored = seasonService(db, clock).tick();
      assert.equal(restored.units[worker.id].path.at(-1), town);
      assert.equal(plot(restored,'practice',town).v,true);
      command(restored,restored.houses[0],{action:'stop', id:worker.id});
      assert.throws(() => command(restored,restored.houses[0],march),/Мирный отряд/);
    }
  } finally { db.close(); }
});
