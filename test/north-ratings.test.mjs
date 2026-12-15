import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { HOUR, PERIOD } from '../public/league-map.mjs';
import { ratings } from '../public/north-ratings.mjs';

function fixture() {
  const w = { revision: 1, season: 1, houses: {}, cities: {}, trainingTrader: 'actor15',
    north: { rules: { crowns: 2 }, players: {}, clans: {
      'north-1-crown': { name: 'Двор Севера', kind: 'crown', earned: 80, k: 777 },
      'north-2-crown': { name: 'Локальный клан', kind: 'farm', earned: 900 },
      'north-3-crown': { name: 'Чужой двор', kind: 'crown', earned: 600 },
    } } };
  for (let i = 1; i <= 15; i++) {
    const id = 'actor' + i;
    w.houses[id] = { id, capital: i, accounts: { glory: i }, arrivals: false };
    w.cities[i] = { name: 'Дом ' + i };
    w.north.players[id] = { pve: 100 - i };
  }
  w.houses.actor14.arrival = { phase: 'finale' };
  return w;
}
const personal = rows => rows.filter(row => row.self);
const own = rows => personal(rows)[0];

test('one sorted public ranking serves different viewers, including players outside the top ten', () => {
  const w = fixture();
  const before = JSON.stringify(w);
  let reads = 0;
  Object.defineProperty(w.houses.actor1.accounts, 'glory', { enumerable: true, get() { ++reads; return 1; } });
  const a = ratings(w, w.houses.actor1);
  assert.equal(a.human.length, 11);
  assert.equal(own(a.human).rank, 13);
  assert.equal(own(a.mixed).rank, 14);
  assert.equal(own(a.pve).rank, 1);
  assert.equal(own(a.pve).score, 99);
  assert.deepEqual(a.mixed.filter(r => r.npc), [{ name: 'Двор Севера', npc: true, score: 80, rank: 1 }]);
  assert.ok(a.human.concat(a.pve).every(r => !r.npc));
  assert.doesNotMatch(JSON.stringify(a), /actor|777|Локальный|Чужой|Дом 14|Дом 15/);
  const c = ratings(w, w.houses.actor13);
  assert.equal(c.human.length, 10);
  assert.equal(own(c.human).rank, 1);
  assert.equal(own(c.pve).rank, 13);
  assert.equal(own(a.human).name, 'Дом 1');
  for (const board of Object.values(c)) assert.equal(personal(board).length, 1);
  for (const board of Object.values(ratings(w, w.houses.actor14))) assert.equal(personal(board).length, 0);
  c.human[0].name = 'Test';
  c.mixed[0].score = 0;
  assert.deepEqual(ratings(w, w.houses.actor1), a);
  assert.equal(reads, 1);
  assert.equal(JSON.stringify(w), before);
});

test('scores, archive formation, new seasons and world reload invalidate only their own cache', () => {
  const w = fixture();
  const read = () => ratings(w, w.houses.actor1);
  const initial = read();
  w.houses.actor1.accounts.glory = 90;
  w.north.players.actor1.pve = 0;
  ++w.revision;
  const second = read();
  assert.equal(own(second.mixed).rank, 1);
  assert.equal(own(second.pve).rank, 13);
  assert.equal(own(initial.human).score, 1);
  w.result = { final: true };
  w.north.clans['north-1-crown'].earned = 91;
  const archived = read();
  assert.equal(own(archived.mixed).rank, 2);
  ++w.season;
  w.north.rules.crowns = 0;
  const next = read();
  assert.deepEqual(next.human, next.mixed);
  assert.equal(archived.mixed[0].score, 91);
  const restored = structuredClone(w);
  restored.cities[1].name = 'Другая столица';
  assert.equal(own(ratings(restored, restored.houses.actor1).mixed).name, 'Другая столица');
  assert.equal(own(read().mixed).name, 'Дом 1');
  delete w.revision;
  read();
  w.houses.actor1.accounts.glory++;
  assert.equal(own(read().human).score, 91);
});

test('equal scores are resolved by deeds and then actor id, without publishing either', () => {
  const w = fixture();
  for (const h of Object.values(w.houses)) {
    h.accounts.glory = 10;
    h.progress = { deeds: [] };
    w.north.players[h.id].pve = 1;
  }
  w.houses.actor2.progress.deeds.push({ deed: 'scout' });
  w.cities[2].name = 'Ясень';
  w.cities[1].name = 'Юг';
  const crown = w.north.clans['north-1-crown'];
  crown.earned = 10;
  crown.deeds = [{}, {}];
  const view = ratings(w, w.houses.actor1);
  for (const rows of [view.human, view.pve]) {
    assert.equal(rows[0].name, 'Ясень');
    assert.equal(own(rows).rank, 2);
  }
  assert.equal(view.mixed[0].npc, true);
  assert.equal(own(view.mixed).rank, 3);
  assert.doesNotMatch(JSON.stringify(view), /actor|deeds|north-1-crown/);
});

test('the season archive records each viewer once and stays separate across a restart and relaunch', () => {
  const db = new DatabaseSync(':memory:');
  try {
    let now = 0;
    const service = () => kingdomService(db, () => now, HOUR, { startsAt: 0, seed: 571, crowns: 1 });
    const first = service();
    const players = { a: 'Ярл', b: 'Аск' };
    for (const [id, name] of Object.entries(players)) first.enter(id, name);
    for (const id of Object.keys(players))
      assert.equal(own(first.state(id).north.ratings.human).rank, first.inspectLobby(id).player.rank);
    now = PERIOD;
    first.maintain();
    const archived = first.archive('a')[0].north;
    for (const [id, name] of Object.entries(players)) {
      const boards = first.archive(id)[0].north;
      assert.equal(own(boards.human).rank, first.archive(id)[0].place);
      for (const board of Object.values(boards)) {
        assert.equal(personal(board).length, 1);
        assert.equal(own(board).name, name);
      }
      assert.equal(boards.mixed.filter(r => r.npc).length, 1);
      assert.equal(boards.human.length, 2);
    }
    first.checkpoint();
    now += 6 * HOUR;
    const second = service();
    const next = second.enter('a', 'Новое имя');
    assert.equal(next.season, 2);
    assert.equal(own(next.north.ratings.mixed).name, 'Новое имя');
    assert.equal(next.north.ratings.human.length, 1);
    assert.deepEqual(second.archive('a')[0].north, archived);
  } finally { db.close(); }
});
