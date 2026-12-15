import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { cityInfluence, foundHouse, kingdomMarch, kingdomOrder, kingdomTick, newKingdomWorld, visibleTo } from '../public/kingdom-engine.mjs';
import { clearCompany, indexKingdom, ownedCompanies, placeCompany, scoutingCompanies } from '../public/kingdom-index.mjs';
import { planScoutRoute } from '../public/kingdom-scout.mjs';
import { initNorth, landNorth, northPulse } from '../public/north-server.mjs';
import { around, col, distance, HOUR, neighbours, row, STEP, tile } from '../public/league-map.mjs';

function kingdom() {
  const world = newKingdomWorld(571, 180);
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  indexKingdom(world, cityInfluence);
  const [scout] = ownedCompanies(world, house.id);
  const order = (command) => kingdomOrder(world, house.id, command);
  const toggle = (unit = scout, enabled = true) => order({ action: 'auto-scout', unit: unit.id, enabled });
  const pulse = () => {
    world.pulse = (world.pulse ?? 0) + 1;
    kingdomMarch(world);
  };
  return { world, house, scout, order, toggle, pulse };
}

test('one scout surveys all sides of a northern landing before striking out into distant fog', () => {
  for (const seed of [571, 1, 200, 401, 619, 1024]) {
    const world = Object.assign(newKingdomWorld(seed, 180), { season: 1, pulse: 0 });
    indexKingdom(world, cityInfluence);
    initNorth(world, HOUR);
    const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
    landNorth(world, house, 1);
    const [scout] = ownedCompanies(world, house.id);
    kingdomOrder(world, house.id, { action: 'auto-scout', unit: scout.id, enabled: true });
    while (world.pulse < 24) {
      assert.ok(scout.autoScout.path?.every((k) => house.seen[k]));
      world.pulse++;
      kingdomMarch(world);
      if (world.pulse % (HOUR / STEP) === 0) kingdomTick(world, false, northPulse);
      else northPulse(world);
    }
    assert.ok(around(house.capital, 4).every((k) => house.seen[k]), 'inner gaps on seed ' + seed);
    assert.ok(around(house.capital, 5).filter((k) => house.seen[k]).length >= 83, 'outer gaps on seed ' + seed);
    assert.ok(distance(house.capital, scout.k) <= 8, 'long straight route on seed ' + seed);
  }
});

test('a nearby pocket takes priority over an outward march unless a companion is covering it', () => {
  const anchor = tile(100, 100), gap = tile(102, 100);
  const scout = { k: tile(105, 100), orders: [] };
  const seen = Object.fromEntries(around(anchor, 7).filter((k) => k !== gap).map((k) => [k, true]));
  const passable = (k) => {
    assert.ok(seen[k], 'never inspect terrain in the fog');
    return true;
  };
  const route = (others) => planScoutRoute({ seen }, scout, others, () => 2, passable, undefined, anchor);
  const first = route([]);
  assert.ok(distance(first.goal, gap) <= 2);
  const second = route([{ orders: [], autoScout: first }]);
  assert.ok(distance(second.goal, anchor) >= 6);
});

test('two recruited scouts share territory and survey different directions without adding manual orders', () => {
  const { world, house, scout, order, toggle, pulse } = kingdom();
  const beside = tile(col(house.capital) + 1, row(house.capital));
  order({ action: 'march', unit: scout.id, k: beside });
  pulse();
  assert.equal(scout.k, beside);
  order({ action: 'workers', city: house.capital, job: 'trade', count: 0 });
  order({ action: 'recruit', city: house.capital, kind: 'scout' });
  for (let i = 0; i < 4; i++) kingdomTick(world);
  const [, second] = ownedCompanies(world, house.id);
  assert.equal(second.kind, 'scout');
  const surveyed = house.surveyed;
  for (const explorer of [scout, second]) toggle(explorer);
  assert.equal(scout.autoScout.status, 'moving');
  assert.equal(second.autoScout.status, 'moving');
  assert.equal(scout.autoScout.anchor, house.capital);
  assert.equal(second.autoScout.anchor, house.capital);
  assert.notEqual(scout.autoScout.goal, second.autoScout.goal);
  assert.ok([scout, second].every((unit) => unit.autoScout.path.every((k) => house.seen[k])));
  for (let i = 0; i < 7; i++) pulse();
  assert.ok(distance(scout.k, second.k) >= 3);
  assert.ok(house.surveyed > surveyed);
  assert.equal(scout.orders.length + second.orders.length, 0);
});

test('an unseen hostile never changes planning, then visible danger pauses without combat', () => {
  const { world, house, scout, toggle, pulse } = kingdom();
  for (const k of around(house.capital, 8)) house.seen[k] = true;
  toggle();
  const plan = structuredClone(scout.autoScout);
  const danger = plan.path.find((k) => !visibleTo(world, house, k));
  assert.ok(danger);
  toggle(scout, false);
  const raiders = { ...scout, id: 'raiders-9000', k: danger, kind: 'raiders', house: 'raiders', orders: [] };
  placeCompany(world, raiders);
  toggle();
  assert.deepEqual(scout.autoScout, plan);
  for (let i = 0; i < plan.path.length; i++) pulse();
  assert.equal(scout.autoScout.status, 'paused');
  assert.match(scout.autoScout.reason, /противник/);
  assert.equal(scout.people, 4);
  assert.notEqual(scout.k, raiders.k);
  assert.equal(house.events.filter((item) => item.text.includes('замечен противник')).length, 1);
  clearCompany(world, raiders);
  const safe = scout.k;
  pulse();
  assert.equal(scout.k, safe);
  toggle();
  assert.equal(scout.autoScout.status, 'moving');
});

test('mounted scouts accept autoexploration and ordinary infantry must take manual orders', () => {
  const { world, scout, toggle } = kingdom();
  scout.kind = 'levy';
  assert.throws(() => toggle(), /своего разведчика/);
  scout.kind = 'cavalry';
  toggle();
  assert.equal(scout.autoScout.status, 'moving');
});

test('a blocked route and lack of supply are explained, and a valid manual order takes control', () => {
  const { world, house, scout, order, toggle, pulse } = kingdom();
  const blockers = neighbours(scout.k).map((k, index) => ({ ...scout, id: 'company-' + (100 + index), k, kind: 'levy', orders: [] }));
  for (const blocker of blockers) placeCompany(world, blocker);
  toggle();
  assert.equal(scout.autoScout.status, 'waiting');
  assert.match(scout.autoScout.reason, /проход занят/i);
  for (const blocker of blockers) clearCompany(world, blocker);
  pulse();
  pulse();
  assert.equal(scout.autoScout.status, 'moving');
  scout.supply = 0;
  const stalled = scout.k;
  pulse();
  assert.equal(scout.k, stalled);
  assert.match(scout.autoScout.reason, /снабжение/);
  scout.supply = 3;
  assert.throws(() => order({ action: 'march', unit: scout.id, k: -1 }), /соседним доступным гексам/);
  assert.ok(scout.autoScout);
  order({ action: 'fortify', unit: scout.id });
  assert.equal(scout.autoScout, undefined);
  assert.equal(scout.fortified, true);
  toggle();
  clearCompany(world, scout);
  pulse();
  assert.deepEqual(scoutingCompanies(world), []);
});

test('autoexploration yields a crossing reserved by a manual route', () => {
  const { world, scout, order, toggle, pulse } = kingdom();
  toggle();
  const crossing = scout.autoScout.path[0];
  const k = neighbours(crossing).find((plot) => plot !== scout.k);
  const company = { ...scout, autoScout: undefined, id: 'company-500', k, orders: [] };
  placeCompany(world, company);
  order({ action: 'march', unit: company.id, k: crossing });
  company.orders[0].left = 2;
  pulse();
  assert.equal(company.k, k);
  assert.match(scout.autoScout.reason, /уступают проход/);
  pulse();
  assert.equal(company.k, crossing);
  assert.notEqual(scout.k, crossing);
});

test('the SQLite journal restores offline autoexploration across restart and ignores a retried request', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'kingdom-auto-scout-'));
  const dbPath = join(tmp, 'world.sqlite');
  let now = 0;
  let db = new DatabaseSync(dbPath);
  const home = newKingdomWorld(571, 180);
  db.exec('CREATE TABLE kingdom_checkpoint (id INTEGER PRIMARY KEY CHECK(id = 1), started INTEGER NOT NULL, state TEXT NOT NULL)');
  db.prepare('INSERT INTO kingdom_checkpoint VALUES(1,0,?)').run(JSON.stringify(home));
  try {
    let game = kingdomService(db, () => now, 1200);
    const entered = game.enter('clan', 'Храфнхейм');
    const [scout] = entered.companies;
    const input = { request: 'auto-scout-one', command: { action: 'auto-scout', unit: scout.id, enabled: true } };
    const started = game.order('clan', input);
    assert.deepEqual(game.order('clan', input), started);
    now = 400;
    assert.equal(game.maintain().pulse, 4);
    const moved = game.state('clan');
    assert.notEqual(moved.companies[0].k, scout.k);
    assert.ok(moved.house.surveyed > entered.house.surveyed);
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_orders').get().n, 1);
    db.close();
    db = new DatabaseSync(dbPath);
    game = kingdomService(db, () => now, 1200);
    assert.deepEqual(game.state('clan'), moved);
    game.checkpoint();
    db.close();
    db = new DatabaseSync(dbPath);
    now = 700;
    game = kingdomService(db, () => now, 1200);
    assert.equal(game.maintain().pulse, 7);
    assert.ok(game.state('clan').house.surveyed > moved.house.surveyed);
    assert.equal(game.order('clan', input).companies[0].autoScout.status, 'moving');
    assert.equal(db.prepare('SELECT count(*) AS n FROM kingdom_orders').get().n, 1);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
