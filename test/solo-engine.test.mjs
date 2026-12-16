import assert from 'node:assert/strict';
import test from 'node:test';
import { createSoloWorld, soloAdvance, soloInspect, soloOrder, soloPreview, soloView } from '../solo-engine.mjs';
import { HOUR, SIZE, STEP } from '../public/league-map.mjs';
import { arrivalProtected } from '../public/kingdom-protection.mjs';
import { blessing, chapter, finishKingdom } from '../public/kingdom-season.mjs';
import { resourceForecast } from '../public/kingdom-engine.mjs';
import { due } from '../public/north-core.mjs';
import { tributeCommand, tributeEquivalent } from '../public/tribute-rules.mjs';

const restored = world => JSON.parse(JSON.stringify(world));
const house = world => world.houses[world.solo.player];
const capital = world => world.cities[house(world).capital];
const unit = world => Object.values(world.companies)[0];
const decision = (world, action, fields = {}) => tributeCommand(world,
  { type: 'tribute', action, year: world.tribute.bill.year, ...fields });
const advance = (world, count) => { for (let i = 0; i < count; i++) soloAdvance(world); };

test('solo: ordinary protected landing, no training house, hidden northern actors and deterministic seed', () => {
  const w = createSoloWorld(571, 'Рибе');
  assert.equal(SIZE, 1024);
  assert.equal(w.seed, 571);
  assert.equal(w.rules, undefined);
  assert.equal(w.trainingTrader, undefined);
  assert.equal(w.north.rules.crowns, 1);
  assert.equal(Object.values(w.north.clans).filter(c => c.kind === 'crown').length, 1);
  assert.ok(w.north.clans['north-1-farm']);
  assert.deepEqual(Object.keys(w.houses), ['solo']);
  assert.equal(house(w).arrival.boostPercent, 0);
  assert.equal(house(w).arrival.protectedUntil, 72 * HOUR / STEP);
  assert.equal(capital(w).name, 'Рибе');
  assert.deepEqual(restored(w), restored(createSoloWorld(571, 'Рибе')));
  const baseline = JSON.stringify(w);
  const view = soloView(w);
  assert.equal(view.mode, 'solo');
  assert.equal(view.tribute.remainingTurns, 12);
  assert.equal(view.solo.weather, 'spring');
  assert.equal(view.now, 0);
  assert.equal(view.north.contacts.length, 0);
  assert.equal(view.north.clans, undefined);
  assert.throws(() => soloInspect(w, 0), /исследован/);
  assert.throws(() => soloPreview(w, unit(w).id, 'north-1-crown'), /атаковать/);
  assert.throws(() => soloView(w, { radius: 500 }), /область/);
  assert.equal(JSON.stringify(w), baseline);
  assert.throws(() => createSoloWorld(-1));
});

test('solo: one advance is precisely twelve movements and one settlement, mine completes on turn three', () => {
  const w = createSoloWorld(571);
  const city = capital(w).k, k = city + 1, scout = unit(w);
  const mine = soloInspect(w, k);
  assert.equal(mine.resource, 'Iron');
  assert.deepEqual(mine.plans, ['mine']);
  assert.equal(capital(w).workers.building, 1);
  soloOrder(w, { action: 'develop', city, k, kind: 'mine' });
  soloOrder(w, { action: 'queue-task', unit: scout.id, kind: 'wait', pulses: 13 });
  soloOrder(w, { action: 'march', unit: scout.id, k });
  assert.equal(w.tick, 0);
  assert.equal(w.pulse, 0);
  soloAdvance(w);
  assert.equal(w.tick, 1);
  assert.equal(w.pulse, 12);
  assert.equal(scout.orders[0].left, 1);
  assert.equal(scout.k, city);
  assert.deepEqual(house(w).stock, { provisions: 181.5, timber: 86, stone: 53, iron: 17, silver: 96 });
  assert.equal(w.north.regions[1].simulated, 1);
  assert.equal(w.north.clans['north-1-crown'].accounts.knowledge, 2);
  soloAdvance(w);
  assert.equal(scout.k, k);
  assert.equal(w.outposts[k], undefined);
  soloAdvance(w);
  assert.equal(w.outposts[k].kind, 'mine');
  assert.equal(capital(w).queue.length, 0);
  assert.equal(soloView(w).now, 3 * HOUR);
});

test('solo: all four harvests, AI season, paused winter, decision and spring forecast', () => {
  const w = createSoloWorld(571);
  const seasons = ['spring', 'summer', 'autumn', 'winter'];
  const production = [16.5, 19.5, 22.5, 7.5];
  for (let i = 0; i < 12; i++) {
    const f = soloView(w).forecast;
    const index = Math.floor(i / 3);
    assert.equal(f.season.id, seasons[index]);
    assert.equal(f.production.provisions, production[index]);
    soloAdvance(w);
    assert.equal(soloView(w).solo.weather, seasons[index]);
    assert.equal(w.tribute.turn, i + 1);
    if (i === 9) assert.equal(soloView(w).tribute.remainingTurns, 2);
    if (i === 2) assert.equal(w.north.clans['north-1-farm'].balance.provisions, 5.8);
    if (i === 3) assert.equal(w.north.clans['north-1-farm'].balance.provisions, 5.5);
  }
  // No Fimbulwinter in year one.
  assert.deepEqual(house(w).stock, { provisions: 187, timber: 252, stone: 136, iron: 39, silver: 137 });
  assert.equal(w.tribute.phase, 'due');
  const saved = restored(w);
  assert.throws(() => soloAdvance(w), /расчёт/);
  assert.throws(() => soloOrder(w, { action: 'renounce-protection' }), /расчёт/);
  assert.equal(soloInspect(w, capital(w).k + 1).resource, 'Iron');
  assert.deepEqual(restored(w), saved);
  decision(w, 'pay', { amounts: { timber: 24 } });
  assert.equal(w.tribute.year, 2);
  assert.equal(w.tribute.turn, 0);
  assert.equal(w.pulse, 144);
  assert.equal(soloView(w).solo.weather, 'spring');
  assert.equal(soloView(w).forecast.season.id, 'spring');
  soloAdvance(w);
  assert.equal(w.tick, 13);
});

test('solo: the scout finds a trading partner, regular deliveries survive two winters and a JSON reload', () => {
  const w = createSoloWorld(571);
  const scouting = soloView(w).north.events.find(e => e.id === 'guide').actions[0];
  soloOrder(w, scouting.command);
  soloAdvance(w);
  const neighbour = soloView(w).north.contacts.find(c => c.kind === 'farm');
  const offer = neighbour.actions.find(a => a.id === 'regular');
  assert.match(offer.cost, /12 ходов/);
  soloOrder(w, offer.command);
  assert.throws(() => soloOrder(w, offer.command), /изменились/);
  const contract = world => world.north.players.solo.contacts[neighbour.id].contract;
  assert.equal(contract(w).due, 13);
  decision(w, 'pay', { amounts: { timber: 24 } });
  advance(w, 10);
  const loaded = restored(w);
  for (const session of [w, loaded]) {
    soloAdvance(session);
    assert.equal(contract(session).left, 2);
    soloAdvance(session);
    assert.equal(contract(session).left, 1);
    assert.equal(contract(session).due, 25);
    decision(session, 'pay', { amounts: { silver: 30 } });
    advance(session, 12);
    assert.equal(contract(session), undefined);
    assert.deepEqual(house(session).events.filter(e => e.text.includes('Доставлено')).map(e => e.tick), [25, 13]);
    assert.equal(session.north.regions[1].simulated, 25);
    assert.equal(session.tribute.winters, 2);
  }
  assert.deepEqual(restored(w), restored(loaded));
});

test('solo: rituals, construction, queued waits and marching carry over the decision', () => {
  const w = createSoloWorld(571);
  advance(w, 11);
  const city = capital(w).k, target = city + 1, scout = unit(w).id;
  // Established shrine fixture, all orders and their deadlines use normal mechanics.
  capital(w).buildings.push('shrine');
  house(w).accounts.favour = 10;
  soloOrder(w, { action: 'ritual', kind: 'freyr' });
  soloOrder(w, { action: 'develop', kind: 'mine', city, k: target });
  soloOrder(w, { action: 'queue-task', unit: scout, kind: 'wait', pulses: 13 });
  soloOrder(w, { action: 'march', unit: scout, k: target });
  soloAdvance(w);
  assert.equal(blessing(w, house(w), 'freyr').until, 15);
  assert.match(soloView(w).rituals.freyr, /9 ходов/);
  assert.equal(capital(w).queue[0].left, 4);
  assert.equal(unit(w).orders[0].left, 1);
  const next = restored(w);
  decision(next, 'pay', { amounts: { timber: 24 } });
  soloAdvance(next);
  assert.equal(unit(next).k, target);
  assert.equal(capital(next).queue[0].left, 2);
  soloAdvance(next);
  assert.equal(next.outposts[target].kind, 'mine');
  assert.ok(blessing(next, house(next), 'freyr'));
  soloAdvance(next);
  assert.equal(blessing(next, house(next), 'freyr'), null);
  assert.match(soloView(next).rituals.freyr, /6 ходов/);
});

test('solo: 61 continuous years, two Ragnaröks, one winter deed, no season cap on North or on protection', () => {
  const w = createSoloWorld(571);
  const ai = w.north.clans['north-1-crown'];
  const milestones = [];
  const spawns = [];
  const fimbul = [];
  for (let i = 1; i <= 732; i++) {
    const { bill } = w.tribute;
    // Synthetic solvency fixture only for long-duration calendar verification.
    if (i % 12 === 0) {
      const key = bill.materials[1];
      const amount = Number(tributeEquivalent(key, bill.target));
      house(w).stock[key] += amount;
      decision(w, 'pay', { amounts: { [key]: amount } });
    }
    if (i % 300 === 299) house(w).stock.provisions = 300;
    if (chapter(w) === 'Фимбулвинтер') {
      fimbul.push(i);
      const normal = resourceForecast({ ...w, solo: null }, house(w));
      const actual = resourceForecast(w, house(w));
      assert.equal(actual.production.provisions, Math.round(normal.production.provisions * 85) / 100);
    }
    if (chapter(w) === 'Рагнарёк') {
      assert.equal(i % 300, 0);
      const normal = resourceForecast({ ...w, solo: null }, house(w));
      assert.equal(resourceForecast(w, house(w)).production.provisions, normal.production.provisions);
    }
    const count = house(w).events.filter(e => e.kind === 'myth').length;
    soloAdvance(w);
    if (house(w).events.filter(e => e.kind === 'myth').length > count) spawns.push(i);
    assert.equal(w.tick, i);
    assert.equal(w.pulse, i * 12);
    assert.equal(w.north.regions[1].simulated, i);
    assert.equal(arrivalProtected(w, house(w)), i < 72);
    assert.equal(due(w, 72), i + 72);
    assert.equal(w.result, undefined);
    if (w.tribute.phase === 'milestone') {
      milestones.push(w.tribute.year);
      assert.throws(() => soloAdvance(w));
      decision(w, 'continue');
    }
    assert.equal(w.tribute.year, 1 + Math.floor(i / 12));
    assert.equal(w.tribute.turn, i % 12);
    assert.equal(w.north.clans['north-1-crown'], ai);
  }
  finishKingdom(w, true);
  assert.equal(w.result, undefined);
  assert.deepEqual(fimbul, [298, 299, 598, 599]);
  assert.deepEqual(spawns, [299, 599]);
  assert.deepEqual(milestones, [25, 50]);
  assert.equal(house(w).progress.deeds.filter(d => d.deed === 'winter-stores').length, 1);
  assert.equal(w.tribute.saga.filter(r => r.ragnarok).length, 2);
  assert.equal(w.tribute.winters, 61);
});
