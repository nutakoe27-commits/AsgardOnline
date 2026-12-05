import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { HOUR, STEP } from '../public/league-map.mjs';
import {
  advanceLeague,
  cityIncome,
  command,
  enlist,
  league,
  snapshotLeague,
  trainingRealm
} from '../public/league-engine.mjs';
import { plotYields } from '../public/plot-yields.mjs';
import { seasonService } from '../league-store.mjs';
import { artCell } from '../public/map-art.mjs';
import { reliefFor } from '../public/world-paint.mjs';

test('base resource, matched improvement and research give distinct yields', () => {
  const cows = { g: 'Grassland', n: 'Cattle' };
  assert.deepEqual(plotYields(cows).total, { food: 3 });
  assert.deepEqual(plotYields({ ...cows, work: { improvement: 'Farm' } }).extraction, {});
  const pasture = { ...cows, work: { improvement: 'Pasture' } };
  assert.deepEqual(plotYields(pasture).total, { food: 3, production: 1 });
  assert.deepEqual(plotYields(pasture, ['Fertilizer']).total, { food: 4, production: 1 });
  const riverside = { g: 'Plains', n: 'Wheat', river: true, work: { improvement: 'Farm' } };
  assert.equal(plotYields(riverside, ['Civil Service', 'Fertilizer']).improvement.food, 2);
  assert.equal(plotYields({ ...riverside, river: false }, ['Civil Service']).improvement.food, 1);
  for (const work of ['Offshore Platform', 'Oil well']) {
    assert.deepEqual(plotYields({ g: 'Coast', n: 'Oil', work: { improvement: work } }).extraction, {
      production: 3
    });
  }
});

test('worked cattle, pasture and stable reach the city once per hour, and stop when citizens switch plots', () => {
  const w = trainingRealm(0),
    h = w.houses[0],
    c = w.cities[h.home];
  const cows = c.k - 1,
    iron = c.k + 1;
  c.pop = 1;
  c.food = 0;
  c.prod = 0;
  c.land = [c.k, cows, iron];
  c.locks = [cows];
  const before = cityIncome(w, h, c);
  c.buildings.push('Stable');
  const rate = cityIncome(w, h, c);
  assert.deepEqual(rate.worked, [cows]);
  assert.equal(rate.yields.production, before.yields.production + 1);
  const s = snapshotLeague(w, 'practice'),
    t = s.tiles.find((t) => t.k === cows);
  assert.deepEqual(t.localBonuses, { Stable: { production: 1 } });
  assert.deepEqual(t.resourceModifiers, { production: 1 });
  assert.deepEqual(plotYields(t, h.tech).total, { food: 3, production: 2 });
  assert.deepEqual(s.me.cities[0].yields, rate.yields);
  const far = snapshotLeague(w, 'practice', 0, 3).me.cities[0].remotePlots.find((t) => t.k === cows);
  assert.deepEqual(plotYields(far, h.tech).total, plotYields(t, h.tech).total);
  advanceLeague(w, HOUR);
  assert.equal(c.prod, rate.yields.production);
  assert.equal(c.food, rate.yields.food - 2);
  c.locks = [iron];
  const away = cityIncome(w, h, c);
  c.buildings.pop();
  assert.equal(cityIncome(w, h, c).yields.production, away.yields.production);
  assert.equal(s.tiles.find((t) => t.k === iron).n, null);
  h.tech.push('Iron Working');
  const ironTile = snapshotLeague(w, 'practice').tiles.find((t) => t.k === iron);
  assert.equal(ironTile.n, 'Iron');
  assert.equal(cityIncome(w, h, c).yields.production, away.yields.production + 1);
});

test('a city founded on cattle collects the resource without spending a citizen on its centre', () => {
  const w = league(0),
    h = enlist(w, 'me', 'Бирка'),
    settler = h.units[0],
    k = h.home - 1;
  command(w, h, { action: 'move', id: settler, k });
  advanceLeague(w, STEP);
  command(w, h, { action: 'found', id: settler, name: 'Вейле' });
  const c = w.cities[k];
  c.land = [k];
  c.food = 0;
  c.prod = 0;
  const t = snapshotLeague(w, 'me').tiles.find((t) => t.k === k);
  assert.deepEqual(plotYields(t, h.tech).total, { food: 3, production: 1 });
  assert.deepEqual(cityIncome(w, h, c).worked, []);
  assert.equal(cityIncome(w, h, c).yields.food, 3);
  advanceLeague(w, HOUR);
  assert.equal(c.food, 1);
});

test('an old checkpoint retains its past harvests and converts once across restarts', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const w = trainingRealm(0),
      h = w.houses[0],
      c = w.cities[h.home];
    delete w.plotRules;
    h.tech.push('Fertilizer');
    c.pop = 1;
    c.locks = [c.k - 1];
    c.food = 0;
    c.prod = 0;
    seasonService(db, () => 0);
    db.prepare('INSERT OR REPLACE INTO league_checkpoint VALUES(1,0,?)').run(JSON.stringify(w));
    advanceLeague(w, HOUR);
    let service = seasonService(db, () => HOUR);
    const migrated = service.tick();
    assert.equal(migrated.plotRules, 1);
    assert.equal(migrated.cities[h.home].food, c.food);
    assert.equal(migrated.cities[h.home].prod, c.prod);
    assert.equal(
      cityIncome(migrated, migrated.houses[0], migrated.cities[h.home]).yields.food,
      cityIncome(w, h, c).yields.food + 1
    );
    service = seasonService(db, () => HOUR);
    assert.deepEqual(service.tick(), migrated);
  } finally {
    db.close();
  }
});

test('visible rivals wear their own era; only developed or resource hexes rise', () => {
  const w = trainingRealm(0),
    [self, rival] = w.houses;
  self.tech.push('Future Tech');
  rival.tech.push('Chivalry');
  enlist(w, 'far', 'Дальний дом');
  const { eras } = snapshotLeague(w, 'practice');
  assert.deepEqual(eras, { 1: 8, 2: 2 });
  for (const [group, name] of [
    ['units', 'Archer'],
    ['buildings', 'Library'],
    ['resources', 'Iron'],
    ['improvements', 'Farm']
  ]) {
    assert.equal(
      new Set(Array.from({ length: 9 }, (_, era) => artCell(group, name, era).sheet)).size,
      9
    );
  }
  for (const t of [
    { v: true },
    { v: true, units: [{ type: 'Warrior' }] },
    { v: true, work: { road: 'Road' } },
    { v: false, work: { improvement: 'Mine' } }
  ])
    assert.equal(reliefFor(t), null);
  for (const t of [
    { v: true, c: { owner: 1 } },
    { v: true, work: { improvement: 'Farm' } },
    { v: false, n: 'Iron' }
  ])
    assert.ok(reliefFor(t));
});
