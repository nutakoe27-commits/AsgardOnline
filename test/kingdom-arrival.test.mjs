import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { arrivalBenchmark, arrivalPhase, arrivalPackage, projectArrivalFactor, updateArrivalEconomy } from '../public/kingdom-arrival.mjs';
import { cityInfluence, foundHouse, kingdomOrder, kingdomTick, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { indexKingdom, placeCity, placeOutpost } from '../public/kingdom-index.mjs';
import { col, HOUR, row, startHex, tile } from '../public/league-map.mjs';

const DAY = 24 * HOUR;
const seasonDay = (day) => (day - 1) * DAY;
const openArrivalGame = (db, clock) => kingdomService(db, clock, HOUR, { startsAt: 0, arrival: true });

function establishedSeason() {
  const world = newKingdomWorld(571, 180);
  const house = foundHouse(world, 'established', 1, 'Старый клан');
  const city = world.cities[house.capital];
  city.population = 30;
  city.buildings.push('granary', 'well', 'storehouse', 'workshop', 'market');
  house.progress.learned.push('logistics', 'masonry', 'granaries', 'assembly');
  house.accounts.glory = 134;
  placeCity(world, { ...structuredClone(city), k: tile(col(city.k) + 6, row(city.k)), kind: 'city', population: 24 });
  world.nextSeat = 2;
  return world;
}

function saveLegacyWorld(db, world) {
  db.exec('CREATE TABLE kingdom_checkpoint (id INTEGER PRIMARY KEY, started INTEGER NOT NULL, state TEXT NOT NULL)');
  db.prepare('INSERT INTO kingdom_checkpoint VALUES(1,0,?)').run(JSON.stringify(world));
}

test('season stage changes on the calendar boundary and only fills a package below the median economy', () => {
  const phaseAt = (day) => arrivalPhase(seasonDay(day), 0, 30 * DAY).phase;
  assert.deepEqual([1, 7, 8, 14, 15, 21, 22, 25, 26, 30].map(phaseAt),
    ['opening', 'opening', 'adaptive', 'adaptive', 'advanced', 'advanced', 'finale', 'finale', 'registration', 'registration']);
  assert.equal(arrivalPackage(20, 0).population, 18);
  assert.equal(arrivalPackage(20, 74).population, 20);
  assert.equal(arrivalPackage(20, 200).population, 23);
});

test('the entry quote matches a safe developed landing and the journal grants it only once', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const world = establishedSeason();
    placeOutpost(world, { k: startHex(2), house: 'established', city: world.houses.established.capital, kind: 'watchtower', supply: 100 });
    saveLegacyWorld(db, world);
    let now = seasonDay(20);
    let game = openArrivalGame(db, () => now);
    const incumbent = game.state('established');
    assert.equal(incumbent.arrival, undefined);
    const quote = game.inspectLobby('newcomer').entry;
    assert.equal(quote.day, 20);
    assert.equal(quote.eligible, true);
    const newcomer = game.enter('newcomer', 'Новый клан');
    assert.equal(newcomer.house.capital, startHex(3));
    assert.equal(newcomer.cities.reduce((total, city) => total + city.population, 0), quote.population);
    assert.equal(newcomer.cities.length, quote.settlements);
    assert.equal(newcomer.outposts.length, quote.outposts.length);
    assert.equal(newcomer.companies.length, quote.companies);
    assert.equal(newcomer.house.progress.learned.length, quote.knowledge.length);
    assert.equal(newcomer.house.stock.timber, 180);
    assert.equal(newcomer.house.accounts.glory, 0);
    assert.deepEqual(newcomer.house.progress.practice, {});
    assert.ok(newcomer.companies.every((company) => company.kind === 'scout' && company.experience === 0));
    assert.equal(newcomer.arrival.protectedUntil, now + 3 * DAY);
    assert.equal(newcomer.arrival.boostUntil, now + 3 * DAY);
    assert.ok(newcomer.arrival.boostPercent > 0);

    game = openArrivalGame(db, () => now);
    assert.deepEqual(game.enter('newcomer', 'Дубликат'), newcomer);
    const order = { request: 'waive-protection-once', command: { action: 'renounce-protection' } };
    const released = game.order('newcomer', order);
    assert.equal(released.arrival.protectedUntil, null);
    assert.equal(released.arrival.tradeUntil, now + 3 * DAY);
    game = openArrivalGame(db, () => now);
    assert.deepEqual(game.order('newcomer', order), released);
    now += 3 * DAY;
    const expired = game.state('newcomer');
    assert.equal(expired.arrival.boostUntil, null);
    assert.equal(expired.arrival.boostPercent, 0);
    assert.equal(expired.arrival.tradeUntil, null);
  } finally { db.close(); }
});

test('finale-only entry can play the season events and leaves the public ranking unchanged', () => {
  const db = new DatabaseSync(':memory:');
  try {
    saveLegacyWorld(db, establishedSeason());
    let now = seasonDay(22);
    const game = openArrivalGame(db, () => now);
    const finale = game.enter('finalist', 'Гость Рагнарёка');
    assert.equal(finale.arrival.finale, true);
    assert.equal(finale.arrival.protectedUntil, 30 * DAY);
    assert.equal(game.inspectLobby('finalist').player.rank, null);
    assert.throws(() => game.order('finalist', { request: 'waive-final-protection', command: { action: 'renounce-protection' } }), /финальные испытания/);
    now = seasonDay(26);
    assert.equal(game.inspectLobby('nobody').accessible, false);
    assert.equal(game.inspectLobby('finalist').accessible, true);
    assert.throws(() => game.enter('nobody', 'Слишком поздно'), /следующий сезон/);
    now = seasonDay(29);
    assert.equal(game.state('finalist').chapter, 'Рагнарёк');
    now = 30 * DAY;
    const result = game.state('finalist').result;
    assert.deepEqual(result.ranking.map(({ id }) => id), ['established']);
    assert.equal(game.archive('finalist')[0].finale, true);
    assert.equal(game.archive('finalist')[0].place, null);
  } finally { db.close(); }
});

test('catchup only affects basic construction, and an economic setback cannot reactivate it', () => {
  const world = establishedSeason();
  world.pulse = 600;
  world.arrivals = true;
  indexKingdom(world, cityInfluence);
  const beginner = foundHouse(world, 'newcomer', 2, 'Новый клан');
  beginner.arrival = { phase: 'adaptive', boostUntil: 1000, boostPercent: 0, peak: 0 };
  updateArrivalEconomy(world);
  const boost = beginner.arrival.boostPercent;
  assert.ok(boost > 0);
  assert.equal(projectArrivalFactor(beginner, { action: 'build', kind: 'granary' }), 1 + boost / 100);
  assert.equal(projectArrivalFactor(beginner, { action: 'build', kind: 'barracks' }), 1);
  assert.equal(projectArrivalFactor(beginner, { action: 'develop', kind: 'mine' }), 1);
  const city = world.cities[beginner.capital];
  city.population = 100;
  updateArrivalEconomy(world);
  assert.equal(beginner.arrival.boostPercent, 0);
  city.population = 4;
  updateArrivalEconomy(world);
  assert.equal(beginner.arrival.boostPercent, 0);

  world.houses.established.lastActiveTick = 0;
  world.tick = 8 * 24;
  assert.equal(arrivalBenchmark(world), beginner.arrival.peak);
});

test('basic construction and population advance faster, and study acceleration still requires practice', () => {
  const world = establishedSeason();
  world.arrivals = true;
  const beginner = foundHouse(world, 'newcomer', 2, 'Новый клан');
  beginner.arrival = { phase: 'adaptive', boostUntil: 100, boostPercent: 0, peak: 0 };
  const city = world.cities[beginner.capital];
  kingdomOrder(world, beginner.id, { action: 'build', city: city.k, kind: 'granary' });
  kingdomOrder(world, beginner.id, { action: 'queue-study', kind: 'granaries' });
  const normal = structuredClone(world);
  normal.houses[beginner.id].arrival.boostUntil = 0;
  indexKingdom(world, cityInfluence);
  indexKingdom(normal, cityInfluence);
  kingdomTick(world, false);
  kingdomTick(normal, false);
  assert.ok(city.queue[0].left < normal.cities[city.k].queue[0].left);
  assert.ok(city.growth > normal.cities[city.k].growth);
  for (let tick = 0; tick < 3; tick++) kingdomTick(world, false);
  assert.equal(beginner.accounts.knowledge, 4);
  assert.deepEqual(beginner.progress.learned, []);
  assert.ok(beginner.arrival.study.credit >= 1);
  assert.throws(() => kingdomOrder(world, beginner.id, { action: 'learn', kind: 'granaries' }), /Фермы/);
  assert.throws(() => kingdomOrder(world, beginner.id, { action: 'learn', kind: 'logistics' }), /Недостаточно/);
  beginner.progress.practice.farms = 1;
  kingdomOrder(world, beginner.id, { action: 'learn', kind: 'granaries' });
  assert.deepEqual(beginner.progress.learned, ['granaries']);
  assert.equal(beginner.arrival.study, undefined);
  assert.equal(beginner.accounts.knowledge, 0);
});
