import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  league,
  enlist,
  command,
  advanceLeague,
  score,
  snapshotLeague,
  ranks
} from '../public/league-engine.mjs';
import {
  HOUR,
  STEP,
  PERIOD,
  neighbours,
  distance,
  startHex,
  ground,
  col,
  row,
  tile
} from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';
const setup = () => {
  const w = league(0),
    h = enlist(w, 'me', 'Бирка');
  command(w, h, { action: 'found', id: h.units[0], name: 'Гард' });
  return { w, h, c: w.cities[h.cities[0]] };
};
test('city production, citizen growth, technology, improvements and border expansion share the season clock', () => {
  const { w, h, c } = setup();
  assert.deepEqual(c.buildings, ['Palace']);
  assert.equal(score(w, h).total, 24);
  command(w, h, { action: 'queue', id: c.k, name: 'Worker' });
  command(w, h, { action: 'research', name: 'Mining' });
  advanceLeague(w, 24 * HOUR);
  assert.ok(h.tech.includes('Mining'));
  assert.ok(c.pop > 1);
  const u = h.units.map((id) => w.units[id]).find((u) => u.type === 'Worker');
  assert.ok(u);
  const plot = neighbours(c.k).find((k) => ground(k, w.seed) === 'Grassland');
  command(w, h, { action: 'move', id: u.id, k: plot });
  advanceLeague(w, w.now + STEP);
  command(w, h, { action: 'work', id: u.id, name: 'Farm' });
  advanceLeague(w, w.now + 6 * STEP);
  assert.equal(w.works[u.k], undefined);
  advanceLeague(w, w.now + STEP);
  assert.equal(w.works[u.k].improvement, 'Farm');
  const k = snapshotLeague(w, 'me').me.cities[0].buy[0];
  command(w, h, { action: 'buyLand', id: c.k, k });
  assert.equal(w.land[k], c.k);
  assert.throws(() => command(w, h, { action: 'buyLand', id: c.k, k }));
});
test('one hex per five minutes, individual fog and friendly unit stacking', () => {
  const { w, h, c } = setup(),
    other = enlist(w, 'other', 'Соседи'),
    u = w.units[h.units[0]],
    n = neighbours(c.k)[0];
  command(w, h, { action: 'move', id: u.id, k: n });
  advanceLeague(w, STEP - 1);
  assert.equal(u.k, c.k);
  advanceLeague(w, STEP);
  assert.equal(u.k, n);
  assert.equal(snapshotLeague(w, 'other', c.k).tiles.length, 0);
  assert.equal(snapshotLeague(w, 'visitor').me, null);
  assert.throws(() => command(w, other, { action: 'move', id: u.id, k: c.k }));
});
test('repeatable orders, persisted identity, exact cutoff and joint first place across restarts', () => {
  let now = 0;
  const db = new DatabaseSync(':memory:');
  let service = seasonService(db, () => now);
  const input = { action: 'join', season: 1, name: 'Ульф', request: 'join-00001' };
  const first = service.order('u', input);
  assert.equal(first.me.seat, 1);
  assert.equal(service.order('u', input).season.count, 1);
  assert.throws(() => service.order('u', { ...input, name: 'Другой' }));
  service.order('v', { ...input, name: 'Равный' });
  const id = first.me.units[0].id;
  const build = { action: 'found', season: 1, id, request: 'settle-0001' };
  service.order('u', build);
  service.order('v', { ...build, id: service.view('v').me.units[0].id });
  now = PERIOD - HOUR;
  service.order('late', { ...input, name: 'Поздний' });
  assert.equal(service.view('late').me.culture, 0);
  service.checkpoint();
  service = seasonService(db, () => now);
  assert.equal(service.order('u', build).me.cities.length, 1);
  now = PERIOD;
  assert.equal(service.view('u').season.number, 2);
  assert.equal(service.view('u').me, null);
  const final = service.ranking(1, 1);
  assert.equal(final.final, true);
  assert.equal(final.rows[0].rank, 1);
  assert.equal(final.rows[2].seat, 3);
  assert.throws(() => service.order('u', build));
  now += 2 * PERIOD;
  service = seasonService(db, () => now);
  assert.deepEqual(service.ranking(1, 1), final);
  assert.equal(service.ranking(3, 1).count, 0);
});
test('1000 unique homes in one map and returning member retains a full-season seat', () => {
  const w = league(0),
    unique = new Set();
  for (let i = 0; i < 1000; i++) {
    const h = enlist(w, 'id' + i, 'Дом ' + i);
    unique.add(h.home);
  }
  assert.equal(unique.size, 1000);
  assert.equal(Object.keys(w.units).length, 2000);
  assert.throws(() => enlist(w, 'overflow', 'Лишний'));
  assert.equal(enlist(w, 'id0', 'Другой').seat, 1);
  assert.equal(ranks(w).at(-1).rank, 1);
  assert.ok(distance(startHex(1), startHex(2)) <= 32);
});
test('one global wonder can be completed only once, including simultaneous finishes', () => {
  const { w, h, c } = setup(),
    b = enlist(w, 'rival', 'Соперник');
  command(w, b, { action: 'found', id: b.units[0] });
  const rival = w.cities[b.cities[0]];
  for (const [house, city] of [
    [h, c],
    [b, rival]
  ]) {
    house.tech.push('Calendar');
    command(w, house, { action: 'queue', id: city.k, name: 'Stonehenge' });
    city.prod = 184;
  }
  advanceLeague(w, HOUR);
  assert.equal(w.wonders.Stonehenge, c.k);
  assert.equal(score(w, h).breakdown.wonders, 40);
  assert.equal(score(w, b).breakdown.wonders, 0);
  assert.throws(() => command(w, b, { action: 'queue', id: rival.k, name: 'Stonehenge' }));
});
test('late house sees its own fog and cannot collect missed income at the common hourly boundary', () => {
  const { w } = setup();
  advanceLeague(w, 10 * HOUR - 1);
  const late = enlist(w, 'late', 'Поздний');
  command(w, late, { action: 'found', id: late.units[0] });
  advanceLeague(w, 10 * HOUR);
  assert.equal(late.gold, 50);
  advanceLeague(w, 11 * HOUR - 1);
  assert.equal(late.gold, 53);
});
test('friendly units reach a barbarian camp, clear a city-state quest and fight a neutral city', () => {
  const { w, h, c } = setup(),
    u = w.units[h.units[0]],
    camp = tile(col(c.k) + 4, row(c.k) - 3),
    town = tile(col(c.k) + 7, row(c.k) + 2);
  // A continuous discovered route is ordered through the same command as the browser.
  for (const target of [camp, town]) {
    let attempts = 0;
    while (!w.settled[target] && attempts++ < 10) {
      command(w, h, { action: 'move', id: u.id, k: target });
      advanceLeague(w, w.now + HOUR);
      if (u.hp < 80) {
        command(w, h, { action: 'fort', id: u.id });
        advanceLeague(w, w.now + 3 * HOUR);
      }
      assert.ok(w.units[u.id]);
    }
    assert.ok(w.settled[target]);
    if (target === camp) assert.ok(h.minor[town] >= 30);
  }
  assert.equal(w.cities[town].owner, h.seat);
  assert.equal(h.cities.length, 2);
});
test('two-sided treaties, finite resource contract and peace after war', () => {
  const { w, h, c } = setup(),
    b = enlist(w, 'second', 'Сосед');
  const pasture = tile(col(c.k) - 1, row(c.k));
  w.works[pasture] = { improvement: 'Pasture' };
  command(w, h, { action: 'trade', seat: b.seat, name: 'Cattle' });
  command(w, b, { action: 'acceptTrade', seat: h.seat });
  assert.equal(b.gold, 20);
  assert.equal(h.gold, 80);
  assert.equal(snapshotLeague(w, 'second').me.stock.Cattle, 1);
  assert.throws(() => command(w, b, { action: 'acceptTrade', seat: h.seat }));
  command(w, h, { action: 'borders', seat: b.seat });
  assert.equal(w.relations['1/2'].open, false);
  command(w, b, { action: 'borders', seat: h.seat });
  assert.equal(w.relations['1/2'].open, true);
  command(w, h, { action: 'war', seat: b.seat });
  assert.equal(w.relations['1/2'].open, false);
  assert.equal(b.deals.length, 0);
  command(w, h, { action: 'peace', seat: b.seat });
  assert.ok(w.relations['1/2'].war);
  command(w, b, { action: 'peace', seat: h.seat });
  assert.equal(w.relations['1/2'].war, false);
});
test('faith purchases, branch completion, queues and city state survive deterministic replay', () => {
  const { w, h, c } = setup();
  h.faith = 250;
  h.culture = 10000;
  command(w, h, { action: 'pantheon', name: 'Ancestor Worship' });
  command(w, h, { action: 'religion', id: c.k, name: 'Tithe', follower: 'Pagodas', label: 'Вера асов' });
  command(w, h, { action: 'faithBuy', id: c.k, name: 'Missionary' });
  assert.equal(h.faith, 40);
  assert.ok(h.units.some((id) => w.units[id].charges === 2));
  assert.equal(c.faithOf, 1);
  for (const name of ['Tradition', 'Aristocracy', 'Legalism', 'Oligarchy', 'Landed Elite', 'Monarchy'])
    command(w, h, { action: 'policy', name });
  assert.ok(h.policies.includes('Tradition Complete'));
  assert.ok(c.buildings.includes('Aqueduct'));
  const db = new DatabaseSync(':memory:');
  let now = 0,
    service = seasonService(db, () => now);
  service.order('s', { season: 1, request: 'join-0000', action: 'join' });
  const u = service.view('s').me.units[0];
  service.order('s', { season: 1, request: 'city-0000', action: 'found', id: u.id });
  service.order('s', { season: 1, request: 'tech-0000', action: 'research', name: 'Mining' });
  now = 12 * HOUR;
  const state = service.view('s');
  service = seasonService(db, () => now);
  assert.deepEqual(service.view('s'), state);
});
test('tied first place is retained for all winners in archived standings', () => {
  let now = 0;
  const db = new DatabaseSync(':memory:'),
    svc = seasonService(db, () => now);
  for (const who of ['a', 'b']) svc.order(who, { season: 1, action: 'join', request: 'join-tie1' });
  now = PERIOD;
  const archive = svc.ranking(1, 1);
  assert.equal(archive.final, true);
  assert.deepEqual(
    archive.rows.map((r) => r.rank),
    [1, 1]
  );
});
test('a configured future start opens on schedule even without entrants, then repeats every thirty days', () => {
  const start = Date.parse('2026-12-20T16:00:00Z');
  let now = start - 1000;
  const db = new DatabaseSync(':memory:');
  let svc = seasonService(db, () => now, '2026-12-20T16:00:00Z');
  assert.equal(svc.view('a').season.waiting, true);
  assert.throws(() => svc.order('a', { action: 'join', request: 'join-0000', season: 1 }));
  now = start;
  svc = seasonService(db, () => now, '2027-01-01T00:00:00Z');
  assert.equal(svc.view('a').season.start, start);
  now = start + PERIOD;
  assert.equal(svc.view('a').season.count, 0);
  assert.equal(svc.ranking(1, 1).count, 0);
  assert.equal(svc.order('a', { action: 'join', request: 'join-0000', season: 2 }).me.joined, now);
});
test('PvP siege requires war and a surviving melee unit to hold the city and its surrounding land', () => {
  const { w, h, c } = setup(),
    r = enlist(w, 'enemy', 'Соперник'),
    dest = startHex(2);
  command(w, r, { action: 'found', id: r.units[0] });
  const enemyCity = w.cities[dest];
  // Place a veteran legion in a siege scenario reached after the land campaign.
  const u = w.units[h.units[0]],
    def = w.units[r.units[0]],
    from = neighbours(dest)[0],
    escape = neighbours(dest).at(-1);
  command(w, r, { action: 'move', id: def.id, k: escape });
  advanceLeague(w, STEP);
  w.stack[u.k] = w.stack[u.k].filter((id) => id !== u.id);
  u.k = from;
  u.type = 'Mechanized Infantry';
  w.stack[from] = [u.id];
  command(w, h, { action: 'move', id: u.id, k: dest });
  advanceLeague(w, w.now + STEP);
  assert.equal(enemyCity.hp, 180);
  command(w, h, { action: 'war', seat: r.seat });
  for (let i = 0; i < 4 && enemyCity.owner !== h.seat; i++) {
    command(w, h, { action: 'move', id: u.id, k: dest });
    advanceLeague(w, w.now + STEP);
  }
  assert.equal(enemyCity.owner, h.seat);
  assert.equal(u.k, dest);
  assert.equal(r.cities.length, 0);
  assert.equal(w.cities[w.land[dest]].owner, h.seat);
  assert.equal(score(w, h).breakdown.cities, 20);
});
test('scheduled barbarian raids move while players are offline, and peace treaties settle joint research once', () => {
  const { w, h, c } = setup();
  advanceLeague(w, 24 * HOUR);
  assert.equal(Object.keys(w.raiders).length, 1);
  advanceLeague(w, w.now + 2 * HOUR);
  assert.equal(Object.keys(w.raiders).length, 0);
  const b = enlist(w, 'b', 'Другой');
  for (const p of [b, h]) {
    p.tech.push('Education');
    p.gold = 500;
  }
  command(w, h, { action: 'agreement', seat: b.seat });
  command(w, b, { action: 'agreement', seat: h.seat });
  assert.equal(b.gold, 450);
  advanceLeague(w, w.now + 24 * HOUR);
  assert.equal(b.science, 100);
  assert.equal(w.relations['1/2'].researchDue, undefined);
});
test('route preview estimates the actual first step without moving the unit or changing the journal', () => {
  let time = 0;
  const db = new DatabaseSync(':memory:'),
    svc = seasonService(db, () => time);
  const state = svc.order('a', { season: 1, action: 'join', request: 'join-preview' });
  const u = state.me.units[1],
    k = neighbours(u.k)[0],
    plan = svc.preview('a', u.id, k, 'move');
  assert.deepEqual(plan.path, [k]);
  assert.equal(plan.ms, STEP);
  assert.equal(svc.view('a').me.units[1].k, u.k);
  assert.throws(() => svc.preview('unknown', u.id, k, 'move'));
  assert.equal(db.prepare('select count(*) as n from league_orders').get().n, 1);
  svc.order('a', { season: 1, request: 'march-preview', action: 'move', id: u.id, k });
  time = STEP;
  assert.equal(svc.view('a').me.units[1].k, k);
});
