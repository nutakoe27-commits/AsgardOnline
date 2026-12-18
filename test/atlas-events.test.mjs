import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { inflateSync } from 'node:zlib';
import { soloStore } from '../solo-store.mjs';
import { createSoloWorld, soloAdvance, soloChanges, soloOrder } from '../solo-engine.mjs';
import { foundHouse, kingdomOrder, visibleTo } from '../public/kingdom-engine.mjs';
import { moveCompany, ownedCompanies } from '../public/kingdom-index.mjs';
import { tributeCommand, tributeEquivalent, tributeView } from '../public/tribute-rules.mjs';

const unit = 'company-1';
const city = 508400; // Seed 571, normal solo landing.
const march = (...path) => ({action: 'march', unit, path});
const build = {action: 'build', city, kind: 'granary'};
const make = () => createSoloWorld(571);
const turn = w => {
  const changes = soloChanges(w, 'turn');
  soloAdvance(w, changes);
  return changes.finish(tributeView(w));
};
const decide = (w, action, extra = {}) => {
  const changes = soloChanges(w, 'tribute');
  tributeCommand(w, {type: 'tribute', year: w.tribute.bill.year, action, ...extra});
  return changes.finish(tributeView(w));
};
const advance = (w, count) => { for (let i = 0; i < count; ++i) soloAdvance(w); };
const moves = events => events.filter(e => e.kind === 'move').map(e => [e.from, e.to, e.pulse]);

test('solo changes: an accepted turn traces the real bend, the granary and the month exactly once', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const store = soloStore(db);
  const owner = 'local';
  let view = store.post(owner, {requestId: randomUUID(), action: 'new', seed: 571});
  const request = (action, command) => ({
    requestId: randomUUID(), gameId: view.gameId, revision: view.revision, action, command,
  });
  const post = (action, command) => view = store.post(owner, request(action, command));
  assert.equal(view.effects, undefined);
  post('order', build);
  post('turn');
  post('turn');
  post('order', march(508399, 507375, 507376));
  const input = request('turn');
  db.exec("CREATE TRIGGER reject BEFORE INSERT ON solo_log BEGIN SELECT RAISE(ABORT,'rollback'); END");
  assert.throws(() => store.post(owner, input), /rollback/);
  assert.deepEqual(store.get(owner), view);
  db.exec('DROP TRIGGER reject');
  const {effects, ...saved} = store.post(owner, input);
  assert.equal(effects.gameId, saved.gameId);
  assert.equal(effects.revision, saved.revision);
  assert.deepEqual(moves(effects.events), [[city,508399,1],[508399,507375,2],[507375,507376,3]]);
  assert.deepEqual(effects.events.slice(3), [
    {kind:'stop', unit, k:507376, pulse:3, reason:''},
    {kind:'completion', action:'build', project:'granary', label:'Амбар', k:city, art:'Granary',
      effect:'Вместимость провизии +400', pulse:12},
    {kind:'month', year:1, turn:3, season:'spring'},
  ]);
  assert.equal(saved.world.forecast.capacity.provisions - view.world.forecast.capacity.provisions, 400);
  assert.equal(saved.tribute.stock.provisions, view.tribute.forecast.stock.provisions);
  assert.throws(() => store.post(owner, {...input, requestId: randomUUID()}), /изменилась/);
  assert.deepEqual(store.post(owner, input), {...saved, repeated:true});
  assert.deepEqual(soloStore(db).get(owner), saved);
  const state = db.prepare('SELECT state FROM solo_runs WHERE game=?').get(saved.gameId).state;
  assert.deepEqual(JSON.parse(inflateSync(state)), JSON.parse(JSON.stringify(store.replay(owner))));
});

test('two road legs in a pulse and return to the original cell are preserved', () => {
  const w = make();
  w.roads = {508399:'solo', 507375:'solo'};
  soloOrder(w, march(508399, 507375, city));
  assert.deepEqual(moves(turn(w)), [[city,508399,1],[508399,507375,1],[507375,city,2]]);
  assert.equal(w.companies[unit].k, city);
});

test('completing a bridge points to the finished hex instead of the city that commissioned it', () => {
  const w = make();
  w.houses.solo.progress.learned.push('masonry');
  soloOrder(w, {action:'road', city, k:city-2});
  advance(w, 2);
  const road = turn(w).find(e => e.kind === 'completion');
  assert.equal(road.k, city-2);
  assert.equal(road.project, 'road');
  assert.equal(w.roads[road.k].bridge, true);
});

test('recruitment is not a building, parallel marches are ordered, blocked destinations never become steps', () => {
  const w = make();
  soloOrder(w, {action:'workers',city,job:'logging',count:1});
  soloOrder(w, march(508399));
  soloOrder(w, {action:'recruit', city, kind:'scout'});
  advance(w, 1);
  const recruited = turn(w);
  assert.ok(recruited.some(e => e.id === 'first-company'));
  assert.ok(!recruited.some(e => e.kind === 'completion'));
  const other = ownedCompanies(w, 'solo').find(u => u.id !== unit);
  soloOrder(w, march(507375, 507376, city));
  soloOrder(w, {...march(509424, city), unit:other.id});
  const events = turn(w);
  assert.deepEqual(moves(events), [[508399,507375,1],[city,509424,1],[507375,507376,2],[509424,city,2]]);
  const stop = events.find(e => e.unit === unit && e.kind === 'stop');
  assert.equal(stop.pulse, 3);
  assert.equal(stop.k, 507376);
  assert.match(stop.reason, /занят/);
});

test('auto-scout reports every transition but only one halt when out of supply', () => {
  const w = make();
  soloOrder(w, {action:'auto-scout', unit, enabled:true});
  const noPlayback = structuredClone(w);
  const legs = moves(turn(w));
  soloAdvance(noPlayback);
  assert.deepEqual(w, noPlayback);
  assert.equal(legs.length, 12);
  assert.equal(legs[0][0], city);
  for (let i = 1; i < legs.length; ++i) assert.equal(legs[i][0], legs[i-1][1]);
  const scout = w.companies[unit];
  assert.equal(legs.at(-1)[1], scout.k);
  // An empty pack alone now triggers a return. Exhaust the depot too.
  moveCompany(w, scout, city);
  w.houses.solo.stock.provisions = 0;
  scout.supply = 0;
  const stops = turn(w).filter(e => e.kind === 'stop');
  assert.deepEqual(stops, [{kind:'stop', unit, k:scout.k, pulse:1, reason:scout.autoScout.reason}]);
  assert.match(stops[0].reason, /провизии/);
});

test('a rival leaving sight, building in fog and collecting deeds leaks no event', () => {
  const w = make();
  const rival = foundHouse(w, 'rivals', 2, 'Север');
  const [scout] = ownedCompanies(w, rival.id);
  moveCompany(w, scout, 508403);
  assert.ok(visibleTo(w, w.houses.solo, scout.k));
  kingdomOrder(w, rival.id, {...march(508404,508405), unit:scout.id});
  kingdomOrder(w, rival.id, {...build, city:rival.capital});
  w.cities[rival.capital].queue[0].left = 1;
  assert.deepEqual(turn(w), [{kind:'month',year:1,turn:1,season:'spring'}]);
  assert.equal(scout.k, 508405);
  assert.ok(!visibleTo(w, w.houses.solo, scout.k));
  assert.ok(w.cities[rival.capital].buildings.includes('granary'));
  assert.ok(rival.progress.deeds.length > 1);
});

test('the last mercenary leaves after a march with no silver, with no phantom steps next turn', () => {
  const w = make();
  w.houses.solo.stock.silver = 0;
  Object.assign(w.companies[unit], {kind:'mercenaries', people:1});
  soloOrder(w, march(508399,507375));
  const events = turn(w);
  assert.equal(w.companies[unit], undefined);
  assert.deepEqual(moves(events), [[city,508399,1],[508399,507375,2]]);
  const gone = events.find(e => e.removed);
  assert.equal(gone.unit, unit);
  assert.equal(gone.k, 507375);
  assert.equal(gone.pulse, 12);
  assert.ok(!turn(w).some(e => e.unit));
});

test('actual storage bonuses, outpost hex, unique glory credits and no repeated ford cells', () => {
  const w = make();
  const house = w.houses.solo;
  house.progress.learned.push('granaries');
  soloOrder(w, build);
  advance(w, 2);
  soloOrder(w, march(508399,507374,507373));
  const before = house.accounts.glory;
  const events = turn(w);
  assert.equal(events.find(e => e.kind === 'completion').effect, 'Вместимость провизии +600');
  assert.deepEqual(moves(events), [[city,508399,1],[508399,507374,3],[507374,507373,4]]);
  const earned = events.filter(e => e.kind === 'deed');
  assert.deepEqual(earned.map(e => e.id), ['surveyed-5','north-first']);
  assert.equal(earned.reduce((a,e) => a+e.glory,0), house.accounts.glory - before);
  assert.ok(!turn(w).some(e => e.kind === 'deed'));
  soloOrder(w, {action:'develop', kind:'mine', city, k:city+1});
  advance(w, 2);
  const mine = turn(w).find(e => e.kind === 'completion');
  assert.equal(mine.k, city+1);
  assert.equal(mine.project, 'mine');
  assert.equal(mine.art, 'Mine');
  assert.match(mine.effect, /железо \+5 за ход/);
});

test('a sacred quest credits its deed on the order response, with no artificial turn', () => {
  const w = createSoloWorld(35);
  soloOrder(w, march(508399));
  soloAdvance(w);
  const changes = soloChanges(w, 'order');
  const quest = {action:'sacred-quest', k:508399};
  soloOrder(w, quest);
  assert.deepEqual(changes.finish(tributeView(w)), [
    {kind:'deed', id:'sacred-508399', label:'Пройдено испытание «Корни Иггдрасиля».', glory:14},
  ]);
  assert.equal(w.tribute.turn, 1);
  assert.throws(() => soloOrder(w, quest), /уже пройдено/);
  assert.equal(w.houses.solo.accounts.glory, 14);
  assert.ok(!turn(w).some(e => e.id === 'sacred-508399'));
});

test('an unpaid winter pauses, Verdandi advances the calendar, payment in spring credits only winter', () => {
  const w = make();
  advance(w, 11);
  assert.deepEqual(turn(w), [{kind:'month', year:1, turn:12, season:'winter'}]);
  assert.equal(w.tribute.phase, 'due');
  assert.deepEqual(decide(w,'thread',{thread:'verdandi'}), [
    {kind:'year', year:2, god:'Фрейр', target:'24', debt:'24', remainingTurns:3},
  ]);
  advance(w, 1);
  assert.deepEqual(decide(w,'pay',{amounts:{timber:24}}), [
    {kind:'winter', year:1, god:'Фрейр', result:'paid', paid:'24', target:'24'},
  ]);
  assert.equal(tributeView(w).remainingTurns, 11);
  assert.equal(w.tribute.year, 2);
});

test('prepaid winter, rescue deadline and defeat do not announce premature winter or year', () => {
  const w = make();
  assert.deepEqual(decide(w,'pay',{amounts:{timber:24}}), []);
  advance(w, 11);
  assert.deepEqual(turn(w), [
    {kind:'month', year:1, turn:12, season:'winter'},
    {kind:'winter', year:1, god:'Фрейр', result:'paid', paid:'24', target:'24'},
    {kind:'year', year:2, god:'Один', target:'60', debt:null, remainingTurns:12},
  ]);
  advance(w, 12);
  decide(w,'refuse');
  advance(w, 12);
  const rescue = decide(w,'refuse');
  assert.deepEqual(rescue.map(e => e.kind), ['year']);
  assert.equal(rescue[0].remainingTurns, 3);
  advance(w, 3);
  assert.deepEqual(decide(w,'refuse'), [{kind:'saga', phase:'lost'}]);
  assert.equal(w.tribute.winters, 2);
});

test('Ragnarök and final victory are separate transitions, no new year before the decision', () => {
  const w = make();
  for (let i = 1; i <= 25; i++) {
    advance(w, 11);
    const {materials, target} = w.tribute.bill;
    const key = materials[1], amount = Number(tributeEquivalent(key, target));
    w.houses.solo.stock[key] += amount; // Solvency fixture only, real calendar and decisions.
    decide(w,'pay',{amounts:{[key]:amount}});
    if (i < 25) soloAdvance(w);
  }
  const events = turn(w);
  assert.deepEqual(events.filter(e => e.kind !== 'deed').map(e => e.kind), ['month','winter','saga']);
  assert.equal(events.at(-1).phase, 'milestone');
  assert.deepEqual(decide(structuredClone(w),'continue').map(e => e.kind), ['year']);
  assert.deepEqual(decide(w,'win'), [{kind:'saga', phase:'won'}]);
});
