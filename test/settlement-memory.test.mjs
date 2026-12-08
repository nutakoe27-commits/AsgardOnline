import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { league, enlist, command, advanceLeague, snapshotLeague, trainingRealm } from '../public/league-engine.mjs';
import { col, row, tile, STEP } from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';
import { landFacts } from '../public/league-help.mjs';
import { tilePanel } from '../public/league-world.mjs';

const plot = (w, id, k) => snapshotLeague(w, id, k, 3).tiles.find(t => t.k === k);
const offset = (k, x, y) => tile(col(k) + x, row(k) + y);

test('a march remembers settlements across fog and reload, without live troops, ownership or city stats', () => {
  let w = trainingRealm(0);
  const h = w.houses[0], k = h.home;
  const scout = h.units.map(id => w.units[id]).find(u => u.type === 'Scout');
  const origin = scout.k, town = w.houses[1].home, village = offset(k, 5, 1), market = offset(k, 7, 2);
  assert.ok(plot(w, 'practice', town).units.length);
  assert.ok(plot(w, 'practice', village).village);
  command(w, h, {action:'move', id:scout.id, k:offset(k,-1,-1)});
  advanceLeague(w, 5 * STEP);
  w = JSON.parse(JSON.stringify(w));
  w.cities[town].hp = 72;
  for (const [site, kind, name] of [[town,'city','Воронья застава'],[village,'village','Рудничный посёлок'],[market,'market','Хольм']]) {
    const t = plot(w,'practice',site);
    assert.equal(t.v, false);
    assert.deepEqual(t.remembered,{kind,name});
    for (const key of ['owner','c','units','village','raider','market']) assert.equal(t[key],undefined);
    assert.equal(landFacts(t).name,name);
    assert.match(tilePanel(w.houses[0],t),/Поселение вне обзора/);
    assert.doesNotMatch(tilePanel(w.houses[0],t),/data-act="order"|72 защиты/);
  }
  command(w, w.houses[0], {action:'move', id:scout.id, k:origin});
  advanceLeague(w, 10 * STEP);
  const visible = plot(w,'practice',town);
  assert.equal(visible.c.hp,72);
  assert.equal(visible.remembered,undefined);
  assert.ok(visible.units.length);
});

test('founding beside a stationary observer updates their map without a poll and does not alert a distant house', () => {
  const w = league(0), observer = enlist(w,'watcher'), founder = enlist(w,'founder'), distant = enlist(w,'afar');
  const settler = w.units[founder.units[0]], k = offset(observer.home,1,0);
  w.stack[settler.k] = w.stack[settler.k].filter(id => id !== settler.id);
  settler.k = k;
  (w.stack[k] ??= []).push(settler.id);
  // One observer explored the empty land before the city existed.
  distant.seen[k] = 1;
  command(w,founder,{action:'found', id:settler.id, name:'Новый Гард'});
  assert.deepEqual(observer.seen[k],{kind:'city',name:'Новый Гард'});
  assert.equal(plot(w,'afar',k).remembered,undefined);
  const stranger = enlist(w,'stranger');
  assert.equal(stranger.seen[k],undefined);
  assert.equal(plot(w,'stranger',k),undefined);
});

test('legacy checkpoint restores known natural sites and current sightings without guessing old foreign cities', () => {
  const db = new DatabaseSync(':memory:');
  const clock = () => 0;
  let service = seasonService(db,clock);
  const w = trainingRealm(0), h = w.houses[0], k = h.home, town = w.houses[1].home;
  const market = offset(k,7,2), farHouse = w.houses[1], lost = h.cities[0];
  delete w.settlementMemory;
  for (const house of w.houses) for (const key in house.seen) house.seen[key] = 1;
  farHouse.seen[lost] = 1;
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  for (let i=0; i<2; i++) {
    service = seasonService(db,clock);
    const restored = service.tick();
    assert.deepEqual(restored.houses[0].seen[town],{kind:'city',name:'Воронья застава'});
    assert.deepEqual(plot(restored,'practice',market).remembered,{kind:'market',name:'Хольм'});
    assert.equal(plot(restored,'training-rival',lost).remembered,undefined);
    assert.ok(JSON.parse(db.prepare('SELECT state FROM league_checkpoint WHERE season=1').get().state).settlementMemory);
  }
  db.close();
});
