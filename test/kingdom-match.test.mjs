import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { hallStore } from '../hall-store.mjs';
import { kingdomService } from '../kingdom-store.mjs';
import { seasonService } from '../league-store.mjs';
import { advanceMatchObjectives, matchHome, matchOverview, matchTile } from '../public/kingdom-match.mjs';
import { enemyOf, foundHouse, kingdomOrder, kingdomTick, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { ground, resource, river } from '../public/kingdom-map.mjs';
import { moveCompany, placeCompany } from '../public/kingdom-index.mjs';
import { pactWith } from '../public/kingdom-pacts.mjs';
import { finishKingdom, ritualStatus, sacredPlace } from '../public/kingdom-season.mjs';
import { around, distance, HOUR, neighbours, water } from '../public/league-map.mjs';
import { lobbyDefaults } from '../public/lobby-rules.mjs';

function config(overrides = {}) {
  const { visibility, hours, ...rules } = lobbyDefaults;
  return { ...rules, ...overrides };
}
function match(overrides, actors = ['sven', 'ivar']) {
  const world = { ...newKingdomWorld(571, 16), rules: config(overrides), rosterSize: actors.length };
  for (const [index, actor] of actors.entries()) foundHouse(world, actor, index + 1, actor);
  return world;
}

test('match size, map geography and starting resources define the playable hexes', () => {
  const types = Object.fromEntries(['coast', 'archipelago', 'valleys'].map((type) => [type, match({
    size: 'small', mapType: type, players: 12, victory: type === 'valleys' ? 'fame' : 'straits',
  })]));
  const bounds = matchOverview(types.coast, 'sven', new Set());
  const environment = Object.fromEntries(Object.entries(types).map(([name, world]) => [
    name, around(bounds.center, bounds.radius).map((k) => ground(k, world.seed, world.rules)),
  ]));
  assert.ok(environment.coast.some(water));
  assert.ok(environment.archipelago.filter(water).length > environment.coast.filter(water).length);
  assert.ok(environment.valleys.includes('Mountain'));
  assert.ok(around(bounds.center, bounds.radius).some((k) => river(k, types.valleys.seed, types.valleys.rules)));
  assert.ok(matchOverview(match({ size: 'large' }), 'sven', new Set()).radius > bounds.radius);

  for (const { rules, seed } of Object.values(types)) {
    const homes = Array.from({ length: 12 }, (_, index) => matchHome(rules, index + 1));
    assert.equal(new Set(homes).size, homes.length);
    for (const home of homes) {
      assert.equal(ground(home, seed, rules), 'Grassland');
      const mineral = neighbours(home).map((k) => resource(k, seed, rules));
      assert.ok(mineral.includes('Iron') && mineral.includes('Stone'));
    }
  }
  const edge = around(bounds.center, bounds.radius).find((k) => distance(bounds.center, k) === bounds.radius);
  const outside = neighbours(edge).find((k) => !matchTile(types.coast.rules, k));
  const scout = Object.values(types.coast.companies).find(({ house }) => house === 'sven');
  moveCompany(types.coast, scout, edge);
  assert.throws(() => kingdomOrder(types.coast, 'sven', { action: 'march', unit: scout.id, path: [outside] }), /соседним доступным/);
});

test('match diplomacy controls real relations, pact and combat orders', () => {
  const teams = match({ diplomacy: 'teams', players: 4 }, ['sven', 'ivar', 'helga']);
  assert.equal(enemyOf(teams, 'sven', 'ivar'), true);
  assert.equal(enemyOf(teams, 'sven', 'helga'), false);
  assert.equal(pactWith(teams, 'sven', 'helga').locked, true);
  assert.throws(() => kingdomOrder(teams, 'sven', { action: 'offer-truce', target: 'ivar' }), /закреплены/);
  assert.throws(() => kingdomOrder(teams, 'sven', { action: 'end-pact', target: 'helga' }), /недоступны/);
  const open = match({ diplomacy: 'open' });
  assert.equal(enemyOf(open, 'sven', 'ivar'), false);
  open.houses.sven.seen[open.houses.ivar.capital] = true;
  kingdomOrder(open, 'sven', { action: 'war', target: 'ivar' });
  assert.equal(enemyOf(open, 'sven', 'ivar'), true);
  const off = match({ diplomacy: 'off' });
  assert.equal(enemyOf(off, 'sven', 'ivar'), true);
  assert.throws(() => kingdomOrder(off, 'sven', { action: 'offer-truce', target: 'ivar' }), /закреплены/);
});

test('disabled mythology blocks blessings and sanctuaries and event cadence changes actual incidents', () => {
  const regular = match({ mythology: false, events: 'normal' });
  const quiet = match({ mythology: false, events: 'off' });
  const rare = match({ mythology: false, events: 'rare' });
  const owner = regular.houses.sven;
  const before = { ...owner.stock };
  assert.equal(sacredPlace(regular, owner.capital), null);
  assert.match(ritualStatus(regular, owner, 'thor'), /Мифология выключена/);
  for (const action of ['ritual', 'sacred-quest', 'plan-blessings'])
    assert.throws(() => kingdomOrder(regular, 'sven', { action, kind: 'thor', k: owner.capital, kinds: ['thor'] }), /Мифология выключена/);
  assert.throws(() => kingdomOrder(regular, 'sven', { action: 'build', city: owner.capital, kind: 'shrine' }), /Мифология выключена/);
  assert.deepEqual(owner.stock, before);
  for (const world of [regular, quiet, rare])
    for (let clock = 0; clock < 25; clock++) kingdomTick(world, false);
  const incidents = (world) => world.houses.sven.events.filter(({ kind }) => kind === 'incident').length;
  assert.equal(incidents(quiet), 0);
  assert.ok(incidents(rare) > 0 && incidents(regular) > incidents(rare));
});

test('holding straits resets when interrupted, while capture and fame use their configured scores', () => {
  const straits = match({ victory: 'straits', diplomacy: 'open' });
  const [first, second] = matchOverview(straits, 'sven', new Set()).objectives;
  const scout = Object.values(straits.companies).find(({ house }) => house === 'sven');
  const garrison = { ...scout, id: 'company-' + ++straits.serial, k: second.k };
  moveCompany(straits, scout, first.k);
  placeCompany(straits, garrison);
  advanceMatchObjectives(straits, 0);
  moveCompany(straits, garrison, straits.houses.sven.capital);
  assert.equal(advanceMatchObjectives(straits, 10 * 60_000).winner, null);
  moveCompany(straits, garrison, second.k);
  advanceMatchObjectives(straits, 11 * 60_000);
  assert.equal(advanceMatchObjectives(straits, 30 * 60_000).winner, null);
  assert.equal(advanceMatchObjectives(straits, 31 * 60_000).winner, 'sven');
  finishKingdom(straits, true);
  assert.deepEqual(straits.result.match.players, ['sven']);
  assert.equal(straits.result.ranking[0].matchScore, 2);
  assert.equal(straits.result.match.heldSeconds, 20 * 60);
  const capitals = match({ victory: 'capitals', diplomacy: 'off' });
  capitals.cities[capitals.houses.ivar.capital].occupiedBy = 'sven';
  capitals.houses.ivar.accounts.glory = 99;
  assert.equal(advanceMatchObjectives(capitals, 12).winner, 'sven');
  finishKingdom(capitals, true);
  assert.equal(capitals.result.ranking[0].id, 'sven');
  const fame = match({ victory: 'fame' });
  fame.houses.ivar.accounts.glory = 27;
  finishKingdom(fame, true);
  assert.equal(fame.result.match.winner, 'alliance-2');
  assert.equal(fame.result.ranking[0].matchScore, 27);
  const tie = match({ victory: 'fame' });
  finishKingdom(tie, true);
  assert.equal(tie.result.match.winner, null);
  assert.deepEqual(tie.result.match.players, ['sven', 'ivar']);
  assert.deepEqual(tie.result.ranking.map(({ rank }) => rank), [1, 1]);
});

test('persisted configured match has independent march and economy clocks and freezes at the wall deadline', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let time = Date.UTC(2026, 11, 12);
  const clock = () => time;
  const hall = hallStore(db, seasonService(db, clock, ''), clock);
  for (const id of ['sven', 'ivar', 'helga']) db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(id, id, id, '', '');
  const room = hall.lobby('create', 'sven', { title: 'Вечер', hours: 1, rules: { victory: 'fame', economy: 5, movement: 15, events: 'off' } });
  hall.lobby('join', 'ivar', { invite: room.invite });
  for (const id of ['sven', 'ivar']) hall.lobby('ready', id, { id: room.id, ready: true });
  hall.lobby('start', 'sven', { id: room.id });
  const descriptor = hall.kingdomRoom(room.id);
  const open = () => kingdomService(db, clock, HOUR / descriptor.rules.economy, { id: room.id, title: room.title, mode: 'private', room: descriptor });
  let service = open();
  const sven = service.enter('sven', 'Свен');
  const ivar = service.enter('ivar', 'Ивар');
  assert.notEqual(sven.house.capital, ivar.house.capital);
  assert.equal(sven.pulseMilliseconds, 20_000);
  assert.equal(sven.nextTickAt - sven.started, 12 * 60_000);
  const scout = sven.companies.find(({ house }) => house === 'sven');
  const destination = neighbours(scout.k).find((k) => !water(ground(k, descriptor.seed, descriptor.rules)) && !river(k, descriptor.seed, descriptor.rules));
  service.order('sven', { request: 'match-march-001', season: 1, command: { action: 'march', unit: scout.id, k: destination } });
  time += 20_000;
  assert.equal(service.state('sven').companies.find(({ id }) => id === scout.id).k, destination);
  assert.equal(service.state('sven').tick, 0);
  time = descriptor.ends;
  assert.equal(service.state('sven').tick, 5);
  assert.equal(service.state('sven').finished, true);
  assert.equal(service.archive('ivar').length, 1);
  service = open();
  assert.equal(service.state('sven').result.match.mode, 'fame');
  assert.equal(service.state('sven').companies.find(({ id }) => id === scout.id).k, destination);
  assert.equal(hall.roomDetails('ivar', room.id).state, 'finished');
});

test('a straits victory archives both players and closes the room at the hold deadline', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let time = Date.UTC(2026, 11, 12);
  const clock = () => time;
  const hall = hallStore(db, seasonService(db, clock, ''), clock);
  for (const id of ['sven', 'ivar']) db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(id, id, id, '', '');
  const room = hall.lobby('create', 'sven', { title: 'Два пролива', hours: 2, rules: { victory: 'straits', events: 'off' } });
  hall.lobby('join', 'ivar', { invite: room.invite });
  for (const id of ['sven', 'ivar']) hall.lobby('ready', id, { id: room.id, ready: true });
  hall.lobby('start', 'sven', { id: room.id });
  const descriptor = hall.kingdomRoom(room.id);
  const open = () => kingdomService(db, clock, HOUR / descriptor.rules.economy, { id: room.id, title: room.title, mode: 'private', room: descriptor });
  let service = open();
  service.enter('sven', 'Свен');
  service.enter('ivar', 'Ивар');
  service.checkpoint();
  const persisted = db.prepare('SELECT state FROM kingdom_world_checkpoints WHERE world=?').get(room.id);
  const snapshot = JSON.parse(persisted.state);
  const [first, second] = matchOverview(snapshot, 'sven', new Set()).objectives;
  const scout = Object.values(snapshot.companies).find(({ house }) => house === 'sven');
  Object.assign(scout, { k: first.k, supply: 25 });
  const id = 'company-' + ++snapshot.serial;
  snapshot.companies[id] = { ...scout, id, k: second.k };
  advanceMatchObjectives(snapshot, 0);
  db.prepare('UPDATE kingdom_world_checkpoints SET state=? WHERE world=?').run(JSON.stringify(snapshot), room.id);
  service = open();

  time = descriptor.started + 20 * 60_000 - 1;
  assert.equal(service.state('sven').finished, false);
  time++;
  const result = service.state('sven');
  assert.equal(result.finished, true);
  assert.equal(result.end, time);
  assert.equal(result.result.match.winner, 'alliance-1');
  assert.equal(result.result.match.heldSeconds, 20 * 60);
  assert.equal(hall.roomDetails('sven', room.id).state, 'finished');
  assert.equal(hall.roomDetails('ivar', room.id).end, time);
  assert.ok(time < descriptor.ends);
  assert.equal(service.archive('ivar')[0].finished, time);
  assert.deepEqual(open().state('sven').result, result.result);
});
