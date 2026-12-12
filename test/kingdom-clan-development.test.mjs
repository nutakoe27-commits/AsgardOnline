import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { heroCollection, sagaTimeline, titleLadder, traditionChoices } from '../public/kingdom-development.mjs';
import { foundHouse, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { heroInvitationStatus, heroOrder } from '../public/kingdom-heroes.mjs';
import { around, distance } from '../public/league-map.mjs';

test('hero previews explain the live requirements and preserve existing recruitment and assignment', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  const command = { action: 'invite-hero', kind: 'guard' };
  const order = (label, _, { locked = '', fields = '' }) =>
    fields + '<button>' + label + '</button>' + (locked ? '<p>' + locked + '</p>' : '');
  const roster = () => heroCollection(house, {
    selected: 'guard', cities: Object.values(world.cities), units: Object.values(world.companies), order,
  });
  assert.match(roster(), /Нужен титул ярла или выше/);
  assert.match(roster(), /Влияние · 0 \/ 6/);
  assert.throws(() => heroOrder(world, house, command), /Для приглашения нужны титул ярла/);
  house.title = 'jarl';
  house.accounts.influence = 30;
  assert.equal(heroInvitationStatus(house, 'guard').available, true);
  heroOrder(world, house, command);
  assert.equal(house.accounts.influence, 24);
  assert.match(roster(), /name="unit"/);
  assert.match(roster(), /name="city"/);
  heroOrder(world, house, { action: 'governor-hero', kind: 'guard', city: house.capital });
  assert.match(roster(), /Наместник · Храфнхейм/);
  heroOrder(world, house, { action: 'invite-hero', kind: 'sea' });
  heroOrder(world, house, { action: 'invite-hero', kind: 'scout' });
  assert.match(heroInvitationStatus(house, 'lore').requirements.join(' '), /Все места для героев заняты/);
  assert.throws(() => heroOrder(world, house, { action: 'invite-hero', kind: 'lore' }), /свободное место/);
});

test('the title requirements remain separate from the full ladder and tradition previews use real prices', () => {
  const world = newKingdomWorld();
  const house = foundHouse(world, 'clan', 1, 'Храфнхейм');
  house.accounts.influence = 11;
  const ladder = titleLadder(house, () => '<button>Принять титул</button>', 'jarl');
  const [list, detail] = ladder.split('</ol>');
  assert.equal((list.match(/data-development-title=/g) ?? []).length, 5);
  assert.doesNotMatch(list, /Требования/);
  assert.match(detail, /Слава.*0 \/ 20/);
  assert.match(detail, /И хотя бы одно из условий ниже/);
  assert.match(titleLadder(house, () => 'Принять титул', 'highJarl'), /Сначала получите титул «Ярл»/);
  const options = traditionChoices(house, (_, status) => status.reason ?? '');
  assert.match(options, /Совет старейшин.*Воинское братство/);
  assert.match(options, /Останется.*6 влияния/);
  assert.match(options, /Мобилизация занимает больше времени/);
  assert.match(options, /Нужно знание «Тинг»/);
});

test('the saga locates previously explored tiles outside the viewport without showing links to unknown land', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const now = 1_800_000_000_000;
    const initial = kingdomService(db, () => now);
    const { house } = initial.enter('clan', 'Храфнхейм');
    initial.checkpoint();
    const saved = db.prepare('SELECT state FROM kingdom_checkpoint WHERE id=1').get();
    const world = JSON.parse(saved.state);
    const [known, hidden] = around(house.capital, 12).filter((k) => distance(k, house.capital) === 12);
    world.houses.clan.seen[known] = true;
    world.houses.clan.progress.deeds.push({ deed: 'outside', tick: 2, text: 'Известная земля', glory: 4, k: known },
      { deed: 'hidden', tick: 1, text: 'Неизвестная земля', glory: 2, k: hidden });
    db.prepare('UPDATE kingdom_checkpoint SET state=? WHERE id=1').run(JSON.stringify(world));
    const restored = kingdomService(db, () => now).state('clan', { center: house.capital, radius: 5 });
    assert.equal(restored.house.seen[known], undefined);
    assert.equal(restored.house.progress.deeds.find(({ deed }) => deed === 'outside').canLocate, true);
    assert.equal(restored.house.progress.deeds.find(({ deed }) => deed === 'hidden').canLocate, false);
    const timeline = sagaTimeline(restored.house, ({ k }) => '<a href="?tile=' + k + '">На карте</a>');
    assert.match(timeline, /Игровой час 2.*Неизвестная земля.*Игровой час 3.*\+4 славы.*Известная земля/);
    assert.ok(timeline.includes('tile=' + known) && !timeline.includes('tile=' + hidden));
  } finally {
    db.close();
  }
});
