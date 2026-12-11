import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { cityInfluence, foundHouse, kingdomMarch, kingdomOrder, kingdomTick, newKingdomTraining, newKingdomWorld, roadPlan, visibleTo, visibilityOf } from '../public/kingdom-engine.mjs';
import { indexKingdom, outpostsFor, ownedOutposts } from '../public/kingdom-index.mjs';
import { col, river, row, tile } from '../public/league-map.mjs';

function installLegacyCheckpoint(db, world) {
  db.exec('CREATE TABLE kingdom_checkpoint (id INTEGER PRIMARY KEY, started INTEGER NOT NULL, state TEXT NOT NULL)');
  db.prepare('INSERT INTO kingdom_checkpoint VALUES(1,0,?)').run(JSON.stringify(world));
}

test('new-world orders are isolated, idempotent and recover across a database reopen', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'kingdom-store-'));
  const dbPath = join(tmp, 'world.sqlite');
  let db = new DatabaseSync(dbPath);
  let now = 0;
  const service = () => kingdomService(db, () => now, 1000);
  try {
    db.exec("CREATE TABLE old_world(state TEXT); INSERT INTO old_world VALUES('old season')");
    const active = service();
    const one = active.enter('one', 'Храфнхейм');
    const two = active.enter('two', 'Северный порт');
    assert.notEqual(one.house.capital, two.house.capital);
    assert.equal(active.state('two').cities.some((city) => city.k === one.house.capital), false);
    const k = one.house.capital;
    const order = { request: 'mine-order-one',
      command: { action: 'develop', city: k, k: tile(col(k) + 1, row(k)), kind: 'mine' } };
    assert.throws(() => active.order('two', order), /только своим поселением/);
    const paid = active.order('one', order);
    assert.equal(paid.house.stock.timber, 80);
    const duplicate = active.order('one', order);
    assert.deepEqual(duplicate, paid);
    assert.throws(() => active.order('one', { ...order, command: { ...order.command, kind: 'quarry' } }), /другому приказу/);
    db.close();
    db = new DatabaseSync(dbPath);
    now = 3000;
    const after = service();
    const saved = after.state('one');
    assert.equal(saved.tick, 3);
    assert.equal(saved.outposts[0].kind, 'mine');
    assert.equal(saved.forecast.production.iron, 5);
    assert.equal(after.order('one', order).cities[0].queue.length, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_orders').get().n, 1);
    assert.equal(db.prepare('SELECT state FROM old_world').get().state, 'old season');
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a finished shared season remains in the saga archive after the next season starts', () => {
  const db = new DatabaseSync(':memory:');
  let now = 0;
  const game = kingdomService(db, () => now, 1000);
  try {
    const first = game.enter('clan', 'Храфнхейм');
    assert.equal(first.season, 1);
    now = 720000;
    const end = game.state('clan');
    assert.equal(end.result.ranking[0].name, 'Храфнхейм');
    assert.deepEqual(end.result, game.state('clan').result);
    now = end.nextSeason;
    const second = game.enter('clan', 'Новый Храфнхейм');
    assert.equal(second.season, 2);
    assert.equal(second.tick, 0);
    const [archive] = game.archive('clan');
    assert.equal(archive.season, 1);
    assert.equal(archive.place, 1);
    assert.ok(archive.deeds[0].text.includes('Храфнхейм'));
    assert.throws(() => game.order('clan', { season: 1, request: 'first-epoch-retry',
      command: { action: 'learn', kind: 'assembly' } }), /новый сезон/);
  } finally { db.close(); }
});


test('maintenance executes pending movement separately from hourly construction and replays its journal', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'kingdom-movement-'));
  const dbPath = join(tmp, 'world.sqlite');
  let db = new DatabaseSync(dbPath);
  let now = 0;
  try {
    let game = kingdomService(db, () => now, 1200);
    const home = game.enter('scouts', 'Храфнхейм');
    const k = home.house.capital;
    const scout = home.companies[0].id;
    const first = tile(col(k) + 1, row(k));
    const second = tile(col(k) + 2, row(k));
    const third = tile(col(k) + 3, row(k));
    const issue = (request, command) => game.order('scouts', { request, command });
    issue('queue-the-mine', { action: 'develop', city: k, k: first, kind: 'mine' });
    issue('queue-scout-route', { action: 'march', unit: scout, path: [first, second, third] });
    assert.throws(() => issue('remove-first-leg', { action: 'remove-order', unit: scout, index: 0 }), /маршрут прерывается/);
    const expected = { action: 'march', k: third };
    const edited = issue('remove-third-leg', { action: 'remove-order', unit: scout, index: 2, expected });
    assert.deepEqual(edited.companies[0].orders.map((order) => order.k), [first, second]);
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_journal').get().n, 4);

    db.close();
    db = new DatabaseSync(dbPath);
    game = kingdomService(db, () => now, 1200);
    now = 100;
    assert.deepEqual(game.maintain(), { season: 1, tick: 0, pulse: 1, caughtUp: true });
    const moved = game.state('scouts', { center: k, radius: 4 });
    assert.equal(moved.companies[0].k, first);
    assert.equal(moved.cities[0].queue.length, 1);
    assert.equal(moved.nextPulseAt, 200);
    assert.equal(moved.nextTickAt, 1200);
    assert.throws(() => issue('remove-stale-leg', { action: 'remove-order', unit: scout, index: 0,
      expected: { action: 'march', k: first } }), /уже изменилась/);

    now = 3600;
    game.maintain();
    const advanced = game.state('scouts');
    assert.equal(advanced.tick, 3);
    assert.equal(advanced.companies[0].k, second);
    assert.equal(advanced.companies[0].orders.length, 0);
    assert.equal(advanced.outposts[0].kind, 'mine');

    game.checkpoint();
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_journal').get().n, 0);
    const reopened = kingdomService(db, () => now, 1200);
    assert.deepEqual(reopened.state('scouts'), advanced);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a failed durable append rolls back both the receipt and in-memory project payment', () => {
  const db = new DatabaseSync(':memory:');
  const game = kingdomService(db, () => 0);
  try {
    const home = game.enter('home', 'Дом');
    const k = home.house.capital;
    const mine = { request: 'mine-with-retry',
      command: { action: 'develop', city: k, k: tile(col(k) + 1, row(k)), kind: 'mine' } };
    db.exec(`CREATE TRIGGER reject_order BEFORE INSERT ON kingdom_journal WHEN NEW.kind = 'order'
      BEGIN SELECT RAISE(ABORT, 'test transaction failure'); END`);
    assert.throws(() => game.order('home', mine), /test transaction failure/);
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_orders').get().n, 0);
    assert.deepEqual(game.state('home'), home);
    db.exec('DROP TRIGGER reject_order');
    assert.equal(game.order('home', mine).house.stock.timber, home.house.stock.timber - 100);
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_orders').get().n, 1);
  } finally { db.close(); }
});

test('a regional snapshot projects previously explored ground but withholds current hidden activity and the seed', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const world = newKingdomWorld(571, 180);
    const scout = foundHouse(world, 'scouts', 1, 'Храфнхейм');
    const rival = foundHouse(world, 'rival', 2, 'Столица соперника');
    const k = rival.capital;
    scout.seen[k] = true;
    world.roads = { [k]: rival.id };
    installLegacyCheckpoint(db, world);
    const game = kingdomService(db, () => 0);
    const region = { center: k, radius: 4 };
    const view = game.state('scouts', region);
    assert.ok(!Object.hasOwn(view, 'seed'));
    assert.equal(view.region.tiles[k].ground, 'Grassland');
    assert.deepEqual(view.region.known, [k]);
    assert.deepEqual(view.region.visible, []);
    assert.deepEqual(view.region.claims, {});
    assert.deepEqual(view.roads, {});
    assert.equal(view.cities.length, 1);
    assert.deepEqual(view.cities.map((city) => city.house), ['scouts']);
    assert.deepEqual(view.companies.map((unit) => unit.house), ['scouts']);
    assert.equal(game.inspect('scouts', k).rights, null);
    assert.throws(() => game.inspect('scouts', tile(col(k) + 1, row(k))), /ещё не исследован/);
    assert.equal(game.state('scouts', { ...region, revision: view.revision }), null);
    view.house.stock.provisions = -100;
    assert.equal(game.state('scouts').house.stock.provisions, 180);
  } finally { db.close(); }
});

test('annexing an indexed outpost transfers both ownership and production and releases occupied towns', () => {
  const world = newKingdomTraining();
  const winner = world.houses.raven;
  const loser = world.houses[world.trainingTrader];
  const k = tile(col(winner.capital) + 1, row(winner.capital));
  const otherTown = tile(col(winner.capital) - 2, row(winner.capital));
  world.cities[otherTown] = { ...world.cities[winner.capital], k: otherTown, kind: 'village', occupiedBy: loser.id };
  world.cities[loser.capital].occupiedBy = winner.id;
  world.outposts[k] = { k, house: loser.id, kind: 'mine', supply: 0, city: loser.capital, occupiedBy: winner.id };
  const war = [winner.id, loser.id].sort().join('/');
  world.wars[war] = true;
  indexKingdom(world, cityInfluence);

  kingdomOrder(world, winner.id, { action: 'offer-pact', kind: 'annex', target: loser.id, k });
  kingdomOrder(world, loser.id, { action: 'accept-pact', target: winner.id });
  assert.equal(world.wars[war], undefined);
  assert.equal(world.cities[otherTown].occupiedBy, undefined);
  assert.equal(world.cities[loser.capital].occupiedBy, undefined);
  assert.deepEqual(ownedOutposts(world, loser.id), []);
  assert.deepEqual(outpostsFor(world, loser.capital), []);
  assert.deepEqual(ownedOutposts(world, winner.id), [world.outposts[k]]);
  assert.deepEqual(outpostsFor(world, winner.capital), [world.outposts[k]]);
});


test('an offline company completes a mixed plan, retries blocked resupply and defends while awaiting a new march', () => {
  const db = new DatabaseSync(':memory:');
  let now = 0;
  try {
    const world = newKingdomWorld(571, 180);
    const house = foundHouse(world, 'scouts', 1, 'Храфнхейм');
    const k = house.capital;
    const scout = Object.values(world.companies)[0];
    const next = tile(col(k) + 1, row(k));
    scout.supply = 0;
    house.stock.provisions = 0;
    world.cities[k].population = 13;
    installLegacyCheckpoint(db, world);
    const service = () => kingdomService(db, () => now, 1200);
    let game = service();
    const order = (request, command) => game.order('scouts', { request, command: { unit: scout.id, ...command } });
    order('mixed-route-start', { action: 'march', k: next });
    order('mixed-route-supply', { action: 'queue-task', kind: 'supply' });
    order('mixed-route-defense', { action: 'queue-task', kind: 'fortify' });
    const planned = order('mixed-route-wait', { action: 'queue-task', kind: 'wait' });
    assert.deepEqual(planned.companies[0].orders.map(({ action }) => action), ['march', 'supply', 'fortify', 'wait']);
    assert.throws(() => order('mixed-invalid-wait', { action: 'move-order', index: 3, to: 0 }), /должно завершать очередь/);

    game = service();
    now = 300;
    game.maintain();
    const stalled = game.state('scouts');
    assert.equal(stalled.companies[0].k, next);
    assert.equal(stalled.companies[0].supply, 0);
    assert.equal(stalled.companies[0].orders[0].action, 'supply');
    assert.match(stalled.companies[0].orders[0].blocked, /не хватает провизии/);
    assert.equal(stalled.house.events.filter((event) => event.kind === 'blocked').length, 1);
    assert.equal(stalled.companies[0].fortified, false);

    now = 1500;
    game.maintain();
    const waiting = game.state('scouts');
    assert.equal(waiting.companies[0].supply, 3);
    assert.equal(waiting.companies[0].fortified, true);
    assert.equal(waiting.companies[0].orders[0].started, true);
    assert.ok(waiting.house.events.some((event) => event.kind === 'supply'));
    assert.equal(waiting.companies[0].orders.length, 1);
    assert.equal(waiting.companies[0].orders[0].action, 'wait');

    order('mixed-route-home', { action: 'march', k });
    now = 1600;
    game.maintain();
    const home = game.state('scouts');
    assert.equal(home.companies[0].k, k);
    assert.equal(home.companies[0].fortified, false);
    assert.equal(home.companies[0].orders.length, 0);
  } finally { db.close(); }
});


test('connected roads accelerate consecutive marches and extend the range of friendly supply', () => {
  const db = new DatabaseSync(':memory:');
  let now = 0;
  try {
    const world = newKingdomWorld(571, 180);
    const house = foundHouse(world, 'roaders', 1, 'Храфнхейм');
    const k = house.capital;
    const scout = Object.values(world.companies)[0];
    const path = Array.from({ length: 5 }, (_, i) => tile(col(k) + i + 1, row(k)));
    world.roads = Object.fromEntries(path.map((cell) => [cell, house.id]));

    installLegacyCheckpoint(db, world);
    const game = kingdomService(db, () => now, 1200);
    game.order('roaders', { request: 'roadway-scout-march', command: { action: 'march', unit: scout.id, path } });
    now = 100;
    game.maintain();
    assert.equal(game.state('roaders').companies[0].k, path[1]);
    now = 300;
    game.maintain();
    assert.equal(game.state('roaders').companies[0].k, path.at(-1));

    scout.k = path.at(-1);
    scout.supply = 0;
    const unpaved = structuredClone(world);
    delete unpaved.roads;
    kingdomTick(world);
    kingdomTick(unpaved);
    assert.equal(scout.supply, 3);
    assert.equal(unpaved.companies[scout.id].supply, 0);
  } finally { db.close(); }
});


test('the governor buys missing materials and queues the selected building within a shared silver limit', () => {
  const db = new DatabaseSync(':memory:');
  let now = 0;
  try {
    const world = newKingdomTraining();
    const buyer = world.houses.raven;
    const seller = world.houses[world.trainingTrader];
    const capital = world.cities[buyer.capital];
    capital.buildings.push('market');
    buyer.stock.timber = 44;
    kingdomOrder(world, seller.id, { action: 'sell', material: 'timber', amount: 25, price: 7 });
    kingdomOrder(world, seller.id, { action: 'sell', material: 'provisions', amount: 10, price: 5 });

    installLegacyCheckpoint(db, world);
    const build = { action: 'automation', city: capital.k, priority: 'balanced', workers: false, reserve: 200,
      budget: 10, repairs: false, garrison: false, project: 'granary', buyMissing: true };
    const game = kingdomService(db, () => now, 1200);
    game.order(buyer.id, { request: 'granary-budget-low', command: build });

    now = 1200;
    game.maintain();
    const waiting = game.state(buyer.id);
    assert.deepEqual(waiting.cities[0].queue, []);
    assert.ok(waiting.trade.offers.some((offer) => offer.material === 'timber'));
    assert.ok(!waiting.trade.offers.some((offer) => offer.material === 'provisions'));
    assert.ok(!waiting.house.events.some((event) => event.kind === 'construction'));

    const enabled = game.order(buyer.id, { request: 'granary-budget-raise', command: { ...build, budget: 12 } });
    assert.equal(enabled.cities[0].automation.project, 'granary');
    now = 2400;
    game.maintain();
    const queued = game.state(buyer.id);
    assert.equal(queued.cities[0].queue[0].kind, 'granary');
    assert.ok(!queued.trade.offers.some((offer) => offer.material === 'timber'));
    assert.ok(queued.house.events.some((event) => event.kind === 'construction'));
    assert.equal(queued.house.events.filter((event) => event.kind === 'trade').length, 2);

    now = 12000;
    game.maintain();
    const completed = game.state(buyer.id);
    assert.ok(completed.cities[0].buildings.includes('granary'));
    assert.equal(completed.house.events.filter((event) => event.kind === 'construction').length, 1);
  } finally { db.close(); }
});


function occupiedSettlement() {
  const world = newKingdomWorld(571, 180);
  const attacker = foundHouse(world, 'warriors', 1, 'Храфнхейм');
  const defender = foundHouse(world, 'defenders', 2, 'Серебряный берег');
  const city = tile(col(attacker.capital) + 1, row(attacker.capital));
  const post = tile(col(attacker.capital) + 2, row(attacker.capital));
  const force = Object.values(world.companies).find((unit) => unit.house === attacker.id);
  const evacuees = Object.values(world.companies).find((unit) => unit.house === defender.id);
  force.k = city;
  force.people = 5;
  force.maximum = 5;
  evacuees.origin = city;
  world.cities[city] = { ...world.cities[defender.capital], k: city, kind: 'settlement', name: 'Пограничная слобода',
    occupiedBy: attacker.id };
  world.outposts[post] = { k: post, house: defender.id, kind: 'farm', supply: 100, city };
  world.wars[[attacker.id, defender.id].sort().join('/')] = true;
  return { world, attacker, defender, city, post, force, evacuees };
}

test('destroying a settlement takes hours, keeps surviving forces and reassigns dependent properties', () => {
  const db = new DatabaseSync(':memory:');
  let now = 0;
  try {
    const { world, attacker, defender, city, post, force, evacuees } = occupiedSettlement();
    installLegacyCheckpoint(db, world);
    const game = kingdomService(db, () => now, 1200);
    const command = { action: 'raze-city', unit: force.id };
    const begun = game.order(attacker.id, { request: 'destroy-occupied-settlement', command });
    const task = begun.companies.find((unit) => unit.id === force.id).orders[0];
    assert.equal(task.left, 144);
    assert.equal(begun.house.stock.timber, attacker.stock.timber - 60);
    assert.equal(begun.house.stock.silver, attacker.stock.silver - 80);

    now = 14300;
    const threatened = game.state(defender.id);
    assert.ok(threatened.cities.some((item) => item.k === city));
    assert.deepEqual(threatened.outposts.map((item) => item.city), [city]);

    now = 14400;
    const survivor = game.state(defender.id);
    assert.deepEqual(survivor.cities.map((item) => item.k), [defender.capital]);
    assert.deepEqual(survivor.outposts.map((item) => [item.k, item.city]), [[post, defender.capital]]);
    const remnant = survivor.companies.find((unit) => unit.id === evacuees.id);
    assert.equal(remnant.origin, defender.capital);
    assert.equal(remnant.people, evacuees.people);
    assert.ok(survivor.house.events.some((event) => event.text.includes('разрушено')));
    assert.equal(game.inspect(attacker.id, city).rights, 'influence');
  } finally { db.close(); }
});

test('making peace lifts occupation and prevents a pending settlement destruction', () => {
  const { world, attacker, defender, city, force } = occupiedSettlement();
  indexKingdom(world, cityInfluence);
  kingdomOrder(world, attacker.id, { action: 'raze-city', unit: force.id });
  kingdomOrder(world, defender.id, { action: 'offer-truce', target: attacker.id });
  kingdomOrder(world, attacker.id, { action: 'accept-truce', target: defender.id });
  assert.equal(world.cities[city].occupiedBy, undefined);
  kingdomTick(world);
  assert.ok(world.cities[city]);
  assert.deepEqual(force.orders, []);
  assert.ok(attacker.events.some((event) => event.text.includes('остановлено')));
});


test('scout commanders and supplied watchtowers expose the same live vision to map and battle validation', () => {
  const world = newKingdomWorld(571, 180);
  const house = foundHouse(world, 'scouts', 1, 'Храфнхейм');
  const k = house.capital;
  const scout = Object.values(world.companies)[0];
  const tower = tile(col(k) - 5, row(k));
  const easternView = tile(col(k) + 8, row(k));
  const westernView = tile(col(k) - 9, row(k));
  scout.k = tile(col(k) + 5, row(k));
  world.outposts[tower] = { k: tower, house: house.id, kind: 'watchtower', supply: 100, city: k };
  indexKingdom(world, cityInfluence);

  assert.equal(visibleTo(world, house, easternView), false);
  assert.equal(visibleTo(world, house, westernView), true);
  assert.equal(visibilityOf(world, house).has(westernView), true);
  world.outposts[tower].supply = 0;
  assert.equal(visibleTo(world, house, westernView), false);
  assert.equal(visibilityOf(world, house).has(westernView), false);

  house.heroes = { scout: { name: 'Сигне Зоркая', specialty: 'scout', experience: 0 } };
  kingdomOrder(world, house.id, { action: 'command-hero', kind: 'scout', unit: scout.id });
  assert.equal(visibleTo(world, house, easternView), true);
  assert.equal(visibilityOf(world, house).has(easternView), true);
  assert.equal(house.seen[easternView], true);
});


test('a road project quotes and constructs a bridge that removes an extra ford crossing pulse', () => {
  const world = newKingdomWorld(571, 180);
  const house = foundHouse(world, 'roaders', 1, 'Храфнхейм');
  const k = house.capital;
  const scout = Object.values(world.companies)[0];
  const before = tile(col(k) - 1, row(k));
  const ford = tile(col(k) - 2, row(k));
  assert.equal(river(before, world.seed), false);
  assert.equal(river(ford, world.seed), true);
  house.progress.learned.push('masonry');
  const unpaved = structuredClone(world);
  const plan = roadPlan(world, house, world.cities[k], ford);
  assert.deepEqual(plan.path, [before, ford]);
  assert.deepEqual(plan.bridges, [ford]);
  assert.deepEqual(plan.cost, { timber: 28, stone: 18 });

  kingdomOrder(world, house.id, { action: 'road', city: k, k: ford });
  for (let i = 0; i < 5; i++) kingdomTick(world);
  assert.deepEqual(world.roads[ford], { house: house.id, bridge: true });

  const march = { action: 'march', unit: scout.id, path: [before, ford] };
  kingdomOrder(world, house.id, march);
  kingdomOrder(unpaved, house.id, march);
  kingdomMarch(world);
  kingdomMarch(unpaved);
  assert.equal(scout.k, ford);
  assert.equal(unpaved.companies[scout.id].k, before);
  kingdomMarch(unpaved);
  assert.equal(unpaved.companies[scout.id].k, before);
  assert.equal(unpaved.companies[scout.id].orders[0].left, 1);
  kingdomMarch(unpaved);
  assert.equal(unpaved.companies[scout.id].k, ford);
});

test('a supplied enemy rampart delays entering its hex while peaceful passage stays immediate', () => {
  const world = newKingdomWorld(571, 180);
  const house = foundHouse(world, 'roaders', 1, 'Храфнхейм');
  const rival = foundHouse(world, 'rivals', 2, 'Серебряный берег');
  const k = house.capital;
  const scout = Object.values(world.companies)[0];
  const fort = tile(col(k) + 1, row(k));
  world.outposts[fort] = { k: fort, house: rival.id, kind: 'fort', specialty: 'rampart', supply: 100, city: rival.capital };
  const neutral = structuredClone(world);
  world.wars[[house.id, rival.id].sort().join('/')] = true;

  const march = { action: 'march', unit: scout.id, k: fort };
  kingdomOrder(world, house.id, march);
  kingdomOrder(neutral, house.id, march);
  kingdomMarch(world);
  kingdomMarch(neutral);
  assert.equal(scout.k, k);
  assert.equal(neutral.companies[scout.id].k, fort);
  kingdomMarch(world);
  assert.equal(scout.k, fort);
});
