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
  trainingRealm,
  previewMove,
  ranks
} from '../public/league-engine.mjs';
import {
  HOUR,
  STEP,
  PERIOD,
  neighbours,
  distance,
  startHex,
  around,
  ground,
  col,
  row,
  tile
} from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';
import { rules } from '../public/season-rules.mjs';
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
  // Scout the route first so a newly discovered coast cannot interrupt the approach.
  for (const k of around(c.k, 10)) h.seen[k] = 1;
  for (const target of [camp, town]) {
    if (target === town) {
      command(w, h, { action: 'fort', id: u.id });
      advanceLeague(w, w.now + 5 * HOUR);
      assert.equal(u.hp, 100);
      // A swordsman can survive the town's counterattacks over the full assault.
      u.type = 'Swordsman';
    }
    command(w, h, { action: 'move', id: u.id, k: target });
    advanceLeague(w, w.now + 2 * HOUR);
    assert.ok(w.units[u.id]);
    assert.ok(w.settled[target]);
    if (target === camp) assert.ok(h.minor[town] >= 30);
  }
  assert.equal(w.cities[town].owner, h.seat);
  assert.equal(h.cities.length, 2);
});
test('legacy orders replay two-sided treaties, instant resource contracts and peace after war', () => {
  const { w, h, c } = setup(),
    b = enlist(w, 'second', 'Сосед');
  w.caravanRules = 0;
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
  command(w, h, { action: 'move', id: u.id, k: dest });
  advanceLeague(w, w.now + STEP);
  const siege = enemyCity.siege;
  assert.equal(siege.ready - siege.start, 8 * HOUR);
  assert.equal(snapshotLeague(w, 'enemy').me.fronts[0].siege.attacker, h.seat);
  assert.equal(u.assault.waiting, true);
  advanceLeague(w, siege.ready - 1);
  assert.equal(enemyCity.hp, 180);
  const previous = score(w, r).total;
  advanceLeague(w, siege.ready);
  assert.ok(enemyCity.hp < 180);
  advanceLeague(w, siege.ready + 4 * STEP);
  assert.equal(enemyCity.owner, h.seat);
  assert.equal(u.k, dest);
  assert.equal(r.cities.length, 0);
  assert.equal(r.defeated, true);
  assert.ok(score(w, r).total >= previous);
  assert.throws(() => command(w, r, { action: 'research', name: 'Mining' }), /разгромлен/);
  command(w, r, { action: 'reland' });
  const fresh = enlist(w, 'enemy');
  assert.equal(fresh.seat, r.seat);
  assert.equal(w.houses.length, 2);
  assert.equal(score(w, fresh).total, 0);
  assert.equal(fresh.relanded, true);
  assert.notEqual(fresh.home, dest);
  command(w, fresh, { action: 'found', id: fresh.units[0] });
  assert.ok(score(w, fresh).total > 0);
  assert.throws(() => command(w, fresh, { action: 'reland' }), /недоступна/);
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

test('shots use separate aim and reload timers; peace and withdrawal break an ongoing siege', () => {
  const w = trainingRealm(0, 'siege'),
    h = w.houses[0],
    rival = w.houses[1],
    c = w.cities[rival.cities[0]];
  const archers = h.units
    .map((id) => w.units[id])
    .filter((u) => u.type === 'Archer' && distance(u.k, c.k) <= 2);
  const cat = h.units.map((id) => w.units[id]).find((u) => u.type === 'Catapult');
  const guard = w.units[rival.units[0]];
  const first = archers[0];
  assert.equal(previewMove(w, 'practice', cat.id, c.k, 'shot').battle.defend > 0, true);
  for (const u of [first, cat]) command(w, h, { action: 'attack', id: u.id, k: c.k });
  advanceLeague(w, STEP - 1);
  assert.equal(guard.hp, 100);
  advanceLeague(w, STEP);
  assert.equal(first.reloadUntil, 2 * STEP);
  assert.equal(cat.reloadUntil, 4 * STEP);
  assert.ok(guard.hp < 100);
  command(w, h, { action: 'stop', id: cat.id });
  assert.throws(() => command(w, h, { action: 'attack', id: cat.id, k: c.k }), /перезарядка/);
  assert.throws(() => previewMove(w, 'practice', cat.id, c.k, 'shot'), /перезарядка/);
  assert.throws(() => previewMove(w, 'practice', cat.id, c.k, 'move'), /Выбрать цель обстрела/);
  const foot = h.units.map((id) => w.units[id]).find((u) => u.type === 'Swordsman');
  const away = neighbours(foot.k).find(
    (k) =>
      distance(k, c.k) > 1 &&
      !w.stack[k] &&
      !w.cities[k] &&
      !['Ocean', 'Coast', 'Mountain'].includes(ground(k, w.seed))
  );
  command(w, h, { action: 'move', id: foot.id, k: away });
  advanceLeague(w, 2 * STEP);
  assert.equal(c.siege, undefined);
  assert.ok(first.assault || first.battle);
  command(w, h, { action: 'stop', id: first.id });
  assert.doesNotThrow(() => previewMove(w, 'practice', first.id, c.k, 'shot'));
  advanceLeague(w, 4 * STEP);
  assert.doesNotThrow(() => previewMove(w, 'practice', cat.id, c.k, 'shot'));
  command(w, h, { action: 'move', id: foot.id, k: c.k });
  advanceLeague(w, 7 * STEP);
  assert.ok(c.siege);
  command(w, h, { action: 'peace', seat: rival.seat });
  command(w, rival, { action: 'peace', seat: h.seat });
  assert.equal(c.siege, undefined);
});

test('surviving settler preserves the house, second landing survives replay, second defeat is final', () => {
  let now = 0;
  const db = new DatabaseSync(':memory:');
  let svc = seasonService(db, () => now),
    w = svc.tick();
  const attacker = enlist(w, 'attacker'),
    defender = enlist(w, 'defender');
  command(w, attacker, { action: 'found', id: attacker.units[0] });
  const city = w.cities[attacker.cities[0]];
  const relocate = (world, u, k) => {
    world.stack[u.k] = world.stack[u.k].filter((id) => id !== u.id);
    u.k = k;
    (world.stack[k] ??= []).push(u.id);
  };
  function lastSettler(h) {
    const settler = w.units[h.units[0]];
    relocate(w, settler, neighbours(city.k)[0]);
    settler.hp = 1;
    command(w, w.houses[0], { action: 'war', seat: h.seat });
    const preview = previewMove(w, 'attacker', city.k, settler.k, 'bombard');
    assert.equal(preview.battle.hit, 1);
    command(w, w.houses[0], { action: 'bombard', id: city.k, k: settler.k });
  }
  assert.equal(defender.cities.length, 0);
  assert.throws(() => command(w, defender, { action: 'reland' }));
  lastSettler(defender);
  svc.checkpoint();
  const request = { action: 'reland', season: 1, request: 'second-landing' };
  const result = svc.order('defender', request);
  assert.equal(result.me.score.total, 0);
  const ids = result.me.units.map((u) => u.id);
  svc = seasonService(db, () => now);
  assert.deepEqual(
    svc.order('defender', request).me.units.map((u) => u.id),
    ids
  );
  assert.equal(svc.ranking(1, 1).rows.find((r) => r.seat === 2).total, 0);
  assert.throws(() => svc.order('defender', { ...request, request: 'another-landing' }));
  now += HOUR;
  w = svc.tick();
  lastSettler(w.houses[1]);
  assert.equal(svc.view('defender').me.defeated, true);
  assert.equal(svc.view('defender').me.units.length, 0);
  assert.throws(() => svc.order('defender', { ...request, request: 'third-landing' }));
  assert.equal(
    svc.order('defender', { action: 'join', season: 1, request: 'attempt-rejoin' }).me.defeated,
    true
  );
});

test('existing season migrates only after replay of previously accepted instant conquests', () => {
  let now = 0;
  const db = new DatabaseSync(':memory:');
  const svc = seasonService(db, () => now);
  let w = trainingRealm(0);
  delete w.combatRules;
  const rival = w.houses[1],
    attacker = w.houses[0],
    c = w.cities[rival.cities[0]];
  const foot = w.units[attacker.units[0]],
    guard = w.units[rival.units[0]];
  w.stack[foot.k] = w.stack[foot.k].filter((id) => id !== foot.id);
  foot.k = neighbours(c.k)[0];
  foot.type = 'Mechanized Infantry';
  w.stack[foot.k] = [foot.id];
  delete w.units[guard.id];
  rival.units = [];
  delete w.stack[c.k];
  c.hp = 1;
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  const add = db.prepare('INSERT INTO league_orders(season,actor,request,at,payload) VALUES(1,?,?,?,?)');
  add.run('practice', 'legacy-march', 0, JSON.stringify({ action: 'move', id: foot.id, k: c.k }));
  add.run(
    'practice',
    'legacy-queue',
    STEP,
    JSON.stringify({ action: 'queue', id: c.k, name: 'Worker' })
  );
  now = STEP;
  w = seasonService(db, () => now).tick();
  assert.equal(w.cities[c.k].owner, attacker.seat);
  assert.equal(w.houses[1].defeated, true);
  assert.equal(w.combatRules, 1);
  assert.deepEqual(w.cities[c.k].queue, ['Worker']);
});

test('defense drill can be relieved by city fire or lost offline, followed by a new landing', () => {
  const w = trainingRealm(0, 'defense'),
    defender = w.houses[1],
    c = w.cities[defender.home];
  const besieger = w.houses[0].units.map((id) => w.units[id]).find((u) => u.type === 'Swordsman');
  assert.equal(snapshotLeague(w, 'practice').me.seat, defender.seat);
  for (let hour = 0; hour < 8 && c.siege; hour++) {
    advanceLeague(w, hour * HOUR);
    command(w, defender, { action: 'bombard', id: c.k, k: besieger.k });
    assert.throws(() => command(w, defender, { action: 'bombard', id: c.k, k: besieger.k }));
  }
  assert.equal(c.siege, undefined);
  advanceLeague(w, 9 * HOUR);
  assert.equal(c.owner, defender.seat);
  const lost = trainingRealm(0, 'defense');
  advanceLeague(lost, 9 * HOUR);
  const defeated = snapshotLeague(lost, 'practice').me;
  assert.equal(defeated.defeated, true);
  assert.ok(defeated.score.total > 0);
  command(lost, lost.houses[1], { action: 'reland' });
  assert.equal(snapshotLeague(lost, 'practice').me.score.total, 0);
});

test('secondary city has a two-hour siege; losing a capital promotes the surviving city', () => {
  const w = trainingRealm(0),
    h = w.houses[0],
    rival = w.houses[1];
  const capital = w.cities[h.cities[0]],
    port = w.cities[h.cities[1]];
  const u = w.units[rival.units[0]];
  function stage(c) {
    w.stack[u.k] = w.stack[u.k].filter((id) => id !== u.id);
    const k = neighbours(c.k).find(
      (n) => !w.stack[n]?.length && !['Ocean', 'Coast', 'Mountain'].includes(ground(n, w.seed))
    );
    u.k = k;
    u.type = 'Mechanized Infantry';
    (w.stack[k] ??= []).push(u.id);
    command(w, rival, { action: 'move', id: u.id, k: c.k });
    advanceLeague(w, w.now + STEP);
  }
  stage(port);
  assert.equal(port.siege.ready - port.siege.start, 2 * HOUR);
  command(w, rival, { action: 'peace', seat: h.seat });
  command(w, h, { action: 'peace', seat: rival.seat });
  assert.equal(port.siege, undefined);
  command(w, rival, { action: 'war', seat: h.seat });
  stage(capital);
  advanceLeague(w, capital.siege.ready + 8 * STEP);
  assert.equal(capital.owner, rival.seat);
  assert.equal(port.buildings.includes('Palace'), true);
  assert.equal(h.home, port.k);
  assert.equal(h.defeated, undefined);
  assert.throws(() => command(w, h, { action: 'reland' }));
});

test('mine villages change hands on arrival and pay each completed uninterrupted hour once', () => {
  const { w, h, c } = setup(),
    other = enlist(w, 'other');
  const mine = tile(col(c.k) + 5, row(c.k) + 1),
    scout = w.units[h.units[0]],
    foe = w.units[other.units[1]];
  command(w, h, { action: 'move', id: scout.id, k: mine });
  advanceLeague(w, 6 * STEP);
  assert.equal(w.villages[mine].owner, h.seat);
  const first = w.villages[mine].since;
  assert.equal(snapshotLeague(w, 'me').me.stock.Iron, 1);
  const away = neighbours(mine).find((k) => k !== foe.k && ground(k, w.seed) === 'Plains');
  command(w, h, { action: 'move', id: scout.id, k: away });
  advanceLeague(w, first + HOUR);
  assert.equal(score(w, h).breakdown.villages, 1);
  const adjacent = neighbours(mine).find(
    (k) =>
      k !== away && !w.stack[k]?.length && !['Mountain', 'Ocean', 'Coast'].includes(ground(k, w.seed))
  );
  w.stack[foe.k] = w.stack[foe.k].filter((id) => id !== foe.id);
  foe.k = adjacent;
  w.stack[adjacent] = [foe.id];
  command(w, other, { action: 'move', id: foe.id, k: mine });
  advanceLeague(w, w.now + STEP);
  assert.equal(w.villages[mine].owner, h.seat);
  command(w, other, { action: 'war', seat: h.seat });
  command(w, other, { action: 'move', id: foe.id, k: mine });
  advanceLeague(w, w.now + STEP);
  const second = w.villages[mine].since;
  assert.equal(w.villages[mine].owner, other.seat);
  assert.equal(snapshotLeague(w, 'me').me.stock.Iron || 0, 0);
  const restored = JSON.parse(JSON.stringify(w));
  advanceLeague(restored, second + HOUR - 1);
  assert.equal(restored.houses[0].villagePoints, 1);
  assert.equal(restored.houses[1].villagePoints || 0, 0);
  advanceLeague(restored, second + HOUR);
  assert.equal(restored.houses[1].villagePoints, 1);
});

test('a settler outside the lost capital can rebuild without spending the second landing', () => {
  const w = trainingRealm(0, 'defense'),
    h = w.houses[1],
    c = w.cities[h.cities[0]];
  const escape = w.units[h.units[0]];
  const safe = startHex(8);
  w.stack[c.k] = w.stack[c.k].filter((id) => id !== escape.id);
  escape.type = 'Settler';
  escape.k = safe;
  w.stack[safe] = [escape.id];
  const observer = enlist(w, 'distant');
  assert.deepEqual(snapshotLeague(w, 'distant', c.k).tiles, []);
  assert.deepEqual(snapshotLeague(w, 'distant').me.fronts, []);
  advanceLeague(w, 9 * HOUR);
  assert.equal(h.cities.length, 0);
  assert.notEqual(h.defeated, true);
  assert.throws(() => command(w, h, { action: 'reland' }));
  command(w, h, { action: 'found', id: escape.id, name: 'Новый берег' });
  assert.equal(h.home, safe);
  assert.deepEqual(w.cities[safe].buildings, ['Palace']);
  assert.equal(h.relanded, undefined);
});

test('an existing world replays retired balance changes and grants once before resuming ordinary play', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const start = Date.UTC(2026, 11, 1);
    const open = () => seasonService(db, () => start, new Date(start).toISOString());
    const game = open();
    const join = game.order('jarl', { action: 'join', name: 'Бирка', season: 1, request: 'join-jarl' });
    const settler = join.me.units.find(u => u.type === 'Settler');
    const city = game.order('jarl', { action: 'found', id: settler.id, season: 1, request: 'found-city' }).me.cities[0].k;
    game.checkpoint();
    const append = db.prepare('INSERT INTO league_orders(season,actor,request,at,payload) VALUES(1,?,?,?,?)');
    const record = (actor, request, body) => append.run(actor, request, start, JSON.stringify(body));
    record('!balance', 'policy-2', { version: 2, hurry: 25 });
    record('!adjust', 'grant-gold', { player: 'jarl', asset: 'gold', delta: 100 });
    record('jarl', 'queue-worker', { action: 'queue', id: city, name: 'Worker' });
    record('jarl', 'buy-worker', { action: 'hurry', id: city });
    const restored = open(), state = restored.view('jarl');
    assert.ok(state.me.units.some(u => u.type === 'Worker'));
    assert.equal(state.me.gold, join.me.gold + 100 - Math.ceil(rules.units.Worker.cost * 2 * 0.25));
    assert.equal(open().view('jarl').me.gold, state.me.gold);
    assert.equal(Object.hasOwn(restored.tick(), 'balance'), false);
    assert.equal(Object.hasOwn(restored.tick(), 'goldFlow'), false);
  } finally {
    db.close();
  }
});
