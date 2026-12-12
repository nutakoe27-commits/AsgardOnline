import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { HOUR } from '../public/league-map.mjs';

const start = 1_800_000_000_000;
const config = (id, seed) => ({ id, seed, startsAt: start, title: 'Испытательный мир', mode: 'swift',
  arrival: true, scaledArrival: true, admissions: true });

test('a managed realm uses the same game-day boundaries at ×1, ×10 and ×60', () => {
  for (const speed of [1, 10, 60]) {
    const db = new DatabaseSync(':memory:');
    let now = start - 1;
    const step = HOUR / speed;
    const day = 24 * step;
    const useDay = (number) => { now = start + (number - 1) * day; };
    const id = 'kingdom-managed-fixture';
    const game = kingdomService(db, () => now, step, config(id, 571));
    try {
      assert.equal(game.inspectLobby(null).accessible, false);
      assert.throws(() => game.enter('first', 'Начало'), /Сезон ещё не начался/);
      useDay(1);
      const opening = game.inspectLobby(null);
      assert.equal(opening.day, 1);
      assert.equal(opening.totalDays, 30);
      assert.equal(opening.end - opening.start, 30 * day);
      assert.equal(opening.entry.protectionHours, 72 / speed);
      assert.equal(opening.entry.boostHours, 0);
      const home = game.enter('first', 'Начало');
      assert.equal(home.world, id);
      assert.equal(home.arrival.protectedUntil, start + 72 * step);
      assert.match(home.trade.arrivalTradeRestriction, /стартовой поддержки/);
      assert.doesNotMatch(home.trade.arrivalTradeRestriction, /Первые 72 часа/);
      now += 72 * step - 1;
      assert.ok(game.state('first').arrival.protectedUntil);
      now += 1;
      assert.equal(game.state('first').arrival.protectedUntil, null);
      assert.equal(game.state('first').trade.arrivalTradeRestriction, null);

      useDay(15);
      const late = game.inspectLobby(null);
      assert.equal(late.entry.phase, 'advanced');
      assert.equal(late.entry.day, 15);
      assert.equal(late.entry.protectionHours, 72 / speed);
      assert.equal(late.entry.boostHours, 72 / speed);
      const arrival = game.enter('later', 'Путники');
      assert.equal(arrival.day, 15);
      assert.equal(arrival.arrival.boostUntil, now + 72 * step);
      assert.equal(arrival.cities.reduce((total, city) => total + city.population, 0), late.entry.population);
      assert.equal(arrival.companies.length, late.entry.companies);

      useDay(25);
      const finalist = game.enter('finalist', 'Сага');
      assert.equal(finalist.arrival.finale, true);
      assert.equal(finalist.arrival.protectedUntil, opening.end);
      assert.ok(game.inspectAdmin().players.some(({ id: actor }) => actor === 'finalist'));
      assert.ok(!game.leaders().rows.some(({ name }) => name === 'Сага'));

      useDay(26);
      assert.equal(game.inspectLobby(null).entry.phase, 'registration');
      assert.throws(() => game.enter('newcomer', 'Опоздавшие'), /можно записаться на следующий сезон/i);
      assert.equal(game.enter('first', 'Начало').house.id, 'first');

      now = opening.next;
      const second = game.enter('first', 'Начало');
      assert.equal(second.season, 2);
      assert.equal(second.seed, 572);
      assert.equal(game.archive('first')[0].season, 1);
    } finally { db.close(); }
  }
});

test('managed realm settings preserve resident access, and scope maps and journal entries through restart', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'managed-kingdom-'));
  const file = join(tmp, 'world.sqlite');
  let db = new DatabaseSync(file);
  let now = start;
  const step = HOUR / 10;
  const firstConfig = config('kingdom-managed-one', 571);
  const secondConfig = config('kingdom-managed-two', 1_294);
  const load = (options) => kingdomService(db, () => now, step, options);
  try {
    const first = load(firstConfig);
    const second = load(secondConfig);
    const home = first.enter('same-clan', 'Первый клан');
    const elsewhere = second.enter('same-clan', 'Второй клан');
    assert.notEqual(home.seed, elsewhere.seed);
    assert.equal(home.seed, firstConfig.seed);
    assert.equal(elsewhere.seed, secondConfig.seed);
    assert.notDeepEqual(first.state('same-clan', { center: home.house.capital }).region.tiles,
      second.state('same-clan', { center: elsewhere.house.capital }).region.tiles);
    const request = 'same-scoped-request';
    const command = { action: 'queue-study', kind: 'masonry' };
    first.order('same-clan', { request, command });
    assert.equal(second.state('same-clan').house.progress?.studies?.length ?? 0, 0);
    second.order('same-clan', { request, command: { ...command, kind: 'granaries' } });

    const renamed = { title: 'Новый Аркс', admissions: false };
    first.setWorldSettings(renamed);
    assert.equal(first.inspectAdmin().title, renamed.title);
    assert.equal(first.inspectLobby(null).admissions, false);
    assert.equal(first.inspectLobby('same-clan').accessible, true);
    assert.throws(() => first.enter('second-clan', 'Чужой клан'), /Приём новых кланов/);
    assert.equal(first.enter('same-clan', 'Первый клан').house.id, 'same-clan');
    assert.equal(second.enter('second-clan', 'Чужой клан').house.id, 'second-clan');

    db.close();
    db = new DatabaseSync(file);
    const reopenedFirst = load({ ...firstConfig, ...renamed });
    const reopenedSecond = load(secondConfig);
    const firstState = reopenedFirst.state('same-clan');
    const secondState = reopenedSecond.state('same-clan');
    assert.equal(firstState.seed, home.seed);
    assert.equal(secondState.seed, elsewhere.seed);
    assert.deepEqual(firstState.house.progress.studies, ['masonry']);
    assert.deepEqual(secondState.house.progress.studies, ['granaries']);
    assert.equal(reopenedFirst.inspectAdmin().players.length, 1);
    assert.equal(reopenedSecond.inspectAdmin().players.length, 2);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('managed realm maintenance replays orders and progresses construction, resources and exploration without a player request', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'managed-kingdom-idle-'));
  const file = join(tmp, 'world.sqlite');
  let db = new DatabaseSync(file);
  let now = start;
  const step = HOUR / 60;
  const settings = config('kingdom-managed-offline', 571);
  try {
    let game = kingdomService(db, () => now, step, settings);
    const home = game.enter('scouts', 'Храфнхейм');
    const city = home.house.capital;
    game.order('scouts', { request: 'build-granary-offline', command: { action: 'build', city, kind: 'granary' } });
    game.order('scouts', { request: 'enable-scout-offline', command: { action: 'auto-scout', unit: home.companies[0].id, enabled: true } });
    game.order('scouts', { request: 'study-path-offline', command: { action: 'queue-study-path', kind: 'stewardship' } });

    db.close();
    db = new DatabaseSync(file);
    game = kingdomService(db, () => now, step, settings);
    now += 6 * step;
    assert.deepEqual(game.maintain(), { season: 1, tick: 6, pulse: 72, caughtUp: true });
    const state = game.state('scouts');
    assert.ok(state.cities.find(({ k }) => k === city).buildings.includes('granary'));
    assert.ok(state.house.surveyed > home.house.surveyed);
    assert.ok(state.house.productionTotals.provisions > 0);
    assert.ok(state.house.progress.learned.includes('assembly'));
    assert.deepEqual(state.house.progress.studies, ['stewardship']);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
