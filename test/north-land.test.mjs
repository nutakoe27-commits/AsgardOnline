import assert from 'node:assert/strict';
import test from 'node:test';
import { around, distance, neighbours, startHex, STEP, tile, water } from '../public/league-map.mjs';
import { atlasRoute, ground, resource, river } from '../public/kingdom-map.mjs';
import { arrivalPackages } from '../public/kingdom-arrival.mjs';
import { arrivalLanding, foundHouse, kingdomMarch, kingdomOrder, newKingdomWorld, visibilityOf } from '../public/kingdom-engine.mjs';
import { generateRegion, neighborSeats, regionSeat } from '../public/north-land.mjs';

test('spatial lookup matches exact atlas hex coverage including corners and odd rows', () => {
  for (let seat = 1; seat <= 1024; seat++) {
    assert.equal(regionSeat(startHex(seat)), seat);
    assert.deepEqual(neighborSeats(startHex(seat), 12), [seat]);
  }
  for (const k of [0, tile(0, 1023), tile(1023, 0), tile(1023, 1023), tile(31, 31), tile(32, 32),
    tile(31, 32), tile(32, 31), tile(501, 513)]) {
    for (const radius of [0, 1, 2, 4, 12, 16, 17, 24, 48, 74]) {
      assert.deepEqual(new Set(neighborSeats(k, radius)), new Set(around(k, radius).map(regionSeat)));
    }
  }
  assert.equal(regionSeat(-1), null);
  assert.deepEqual(neighborSeats(1024 ** 2, 2), []);
  assert.throws(() => generateRegion({ seed: 571 }, 0), RangeError);
});

test('one shared geography per season is independent of players, replay and discovery order', () => {
  const world = newKingdomWorld(571, 180);
  const results = [1, 2, 3, 4].map(seat => generateRegion(world, seat));
  foundHouse(world, 'second', 2, 'Пристань');
  foundHouse(world, 'first', 1, 'Утёс');
  const snapshot = structuredClone(world);
  for (const region of results.reverse()) {
    assert.deepEqual(generateRegion(world, region.seat), region);
    assert.deepEqual(generateRegion({ seed: 571, season: 1 }, region.seat), region);
    assert.notDeepEqual(generateRegion({ seed: 571, season: 2 }, region.seat), region);
  }
  assert.deepEqual(world, snapshot);
  const clans = results.flatMap(region => region.clans);
  assert.equal(new Set(clans.map(c => c.id)).size, 20);
  assert.equal(new Set(clans.map(c => c.name)).size, 20);
  for (const c of clans) {
    assert.ok(c.ruler && c.crest);
    assert.deepEqual(Object.keys(c.traits).sort(), ['aggression', 'ambition', 'caution', 'diplomacy', 'loyalty', 'trade']);
    for (const v of Object.values(c.traits)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 100);
  }
});

test('all districts leave room for late landings, two exits, resources, reachable neighbours and expansion', t => {
  const seeds = [0, 72, 571, 21557, 12345678, -21];
  let coastal = 0, minCandidates = Infinity, total = 0;
  for (let seat = 1; seat <= 1024; seat++) {
    const seed = seeds[seat % seeds.length], world = newKingdomWorld(seed, 180);
    const { center, guide, clans, sites, exits, candidates } = generateRegion(world, seat);
    const hint = 'seed=' + seed + ', seat=' + seat;
    assert.equal(center, startHex(seat), hint);
    assert.equal(sites.length, 10, hint);
    assert.equal(clans.length, 5, hint);
    assert.equal(new Set([...sites.map(p => p.k), ...candidates]).size, sites.length + candidates.length, hint);
    assert.ok(candidates.length >= 5, hint);
    minCandidates = Math.min(minCandidates, candidates.length);
    total += candidates.length;
    const reserve = arrivalLanding(world, seat, arrivalPackages.at(-1));
    const reserved = new Set([...around(center, 3), ...around(reserve.satellite.k, 1)]);
    for (const k of [...sites.map(p => p.k), ...candidates]) {
      assert.equal(regionSeat(k), seat, hint);
      assert.ok(distance(center, k) >= 5 && distance(center, k) <= 12 && !reserved.has(k), hint);
      assert.ok(!water(ground(k, seed)) && ground(k, seed) !== 'Mountain', hint);
    }
    for (const p of sites) {
      assert.ok(distance(center, p.k) <= 10 && atlasRoute(world, center, p.k), hint);
      assert.ok(!p.owner || clans.some(c => c.id === p.owner), hint);
    }
    for (const c of clans) assert.equal(sites.find(p => p.k === c.k)?.owner, c.id, hint);
    assert.ok(distance(center, clans.find(c => c.kind === 'raven').k) >= 7, hint);
    const port = clans.find(c => c.kind === 'port');
    assert.equal(port.coastal, neighbours(port.k).some(k => water(ground(k, seed))), hint);
    if (port.coastal) coastal++;
    assert.equal(distance(...exits), 8, hint);
    for (const k of exits) assert.equal(atlasRoute(world, center, k)?.length, 4, hint);
    for (const [k, item] of [[center + 1, 'Iron'], [center - 1, 'Cattle'], [center + 1026, 'Stone'], [center + 2048, 'Wheat']]) {
      assert.equal(resource(k, seed), item, hint);
      assert.ok(atlasRoute(world, center, k), hint);
    }
    const route = atlasRoute(world, center, guide);
    assert.equal(route.length, 3, hint);
    assert.ok(route.every(k => !river(k, seed)), hint);
    assert.equal(distance(guide, clans.find(c => c.kind === 'farm').k), 2, hint);
    const seams = sites.filter(p => p.kind === 'mine' && p.resource === 'iron');
    assert.equal(seams.length, 2, hint);
    assert.equal(distance(guide, seams[0].k), 2, hint);
  }
  t.diagnostic(JSON.stringify({ seeds, districts: 1024, coastal, minCandidates, meanCandidates: total / 1024,
    firstContactSecondsAt1x: 3 * STEP / 1000 }));
});

test('a standard founding scout sees a friendly town and a disputed mine together on its third pulse', () => {
  for (const [seed, seat] of [[72, 1], [571, 1], [571, 456], [1914, 1024], [9150, 1000]]) {
    const world = newKingdomWorld(seed, 180);
    const { center, guide, clans, sites } = generateRegion(world, seat);
    const house = foundHouse(world, 'test', seat, 'Север');
    const unit = Object.values(world.companies)[0];
    const farm = clans.find(c => c.kind === 'farm').k, mine = sites.find(p => p.kind === 'mine').k;
    kingdomOrder(world, house.id, { action: 'march', unit: unit.id, path: atlasRoute(world, center, guide) });
    for (let i = 0; i < 3; i++) {
      assert.ok(!house.seen[farm] && !house.seen[mine]);
      kingdomMarch(world);
    }
    assert.equal(unit.k, guide);
    assert.ok(unit.supply > 0);
    const visible = visibilityOf(world, house);
    assert.ok(visible.has(farm) && visible.has(mine));
    assert.ok(!visible.has(clans.find(c => c.kind === 'raven').k));
  }
});
