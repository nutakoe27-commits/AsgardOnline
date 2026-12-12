import assert from 'node:assert/strict';
import test from 'node:test';
import { col, neighbours, row, tile } from '../public/league-map.mjs';
import {
  enemyOf, foundHouse, kingdomMarch, kingdomOrder, navigable, newKingdomWorld, previewBattle,
} from '../public/kingdom-engine.mjs';
import { collectTribute, pactWith, resolveWarAims } from '../public/kingdom-pacts.mjs';
import { arrivalProtected } from '../public/kingdom-protection.mjs';
import { marketView, tickTrade } from '../public/kingdom-trade.mjs';

const capacity = () => ({ provisions: 1000, timber: 1000, stone: 1000, iron: 500, silver: 5000 });
const arrival = () => ({ day: 15, phase: 'established', protectedUntil: 180, boostUntil: 180 });

function fixture() {
  const world = newKingdomWorld();
  const a = foundHouse(world, 'raven', 1, 'Храфнхейм');
  const b = foundHouse(world, 'bear', 2, 'Медвежий берег');
  const original = b.capital;
  const nearby = tile(col(a.capital) + 3, row(a.capital));
  world.cities[nearby] = { ...world.cities[original], k: nearby };
  delete world.cities[original];
  b.capital = nearby;
  a.seen[nearby] = b.seen[a.capital] = true;
  for (const house of [a, b]) world.cities[house.capital].buildings.push('market');
  const unitA = Object.values(world.companies).find((unit) => unit.house === a.id);
  const unitB = Object.values(world.companies).find((unit) => unit.house === b.id);
  const near = neighbours(unitA.k).find((k) => navigable(world, unitA, k));
  unitB.k = near;
  world.pulse = 48;
  const send = (house, action, details) => kingdomOrder(world, house.id, { action, ...details });
  return { world, a, b, unitA, unitB, near, send };
}

test('arrival protection uses movement pulses, blocks PvP in both directions and permits fighting raiders', () => {
  const { world, a, b, unitA, unitB, send } = fixture();
  b.arrival = arrival();
  assert.throws(() => send(a, 'war', { target: b.id }), /под защитой/);
  assert.throws(() => send(b, 'war', { target: a.id }), /под защитой/);
  world.wars['bear/raven'] = true;
  assert.equal(enemyOf(world, a.id, b.id), false);
  assert.equal(previewBattle(world, a.id, unitA.id, unitB.id), null);
  assert.throws(() => send(a, 'attack', { unit: unitA.id, target: unitB.id }), /под защитой/);

  const raider = { ...unitA, id: 'raiders-900', house: 'raiders', kind: 'raiders', orders: [] };
  world.companies[raider.id] = raider;
  assert.ok(previewBattle(world, b.id, unitB.id, raider.id));
  send(b, 'attack', { unit: unitB.id, target: raider.id });
  assert.equal(unitB.orders[0].target, raider.id);
  kingdomMarch(world);
  assert.ok(b.events.some((event) => event.kind === 'battle'));
  world.pulse = b.arrival.protectedUntil;
  assert.equal(arrivalProtected(world, b), false);
  assert.equal(enemyOf(world, a.id, b.id), true);
});

test('existing attack and siege orders stop safely and cannot occupy or raid protected property', () => {
  const { world, a, b, unitA, unitB, near, send } = fixture();
  send(a, 'war', { target: b.id });
  send(a, 'attack', { unit: unitA.id, target: unitB.id });
  const people = [unitA.people, unitB.people];
  b.arrival = arrival();
  kingdomMarch(world);
  assert.deepEqual([unitA.people, unitB.people], people);
  assert.deepEqual(unitA.orders, []);
  assert.match(a.events[0].text, /под защитой/);

  world.outposts[near] = { k: near, kind: 'mine', supply: 100, city: b.capital, house: b.id };
  unitA.k = near;
  assert.throws(() => send(a, 'occupy', { unit: unitA.id }), /под защитой/);
  world.outposts[near].occupiedBy = a.id;
  assert.throws(() => send(a, 'raid', { unit: unitA.id }), /под защитой/);
  assert.throws(() => send(a, 'raze-outpost', { unit: unitA.id }), /под защитой/);

  unitA.k = b.capital;
  assert.throws(() => send(a, 'siege', { unit: unitA.id }), /под защитой/);
  unitA.orders = [{ action: 'siege', k: b.capital, left: 1 }];
  kingdomMarch(world);
  assert.equal(world.cities[b.capital].occupiedBy, undefined);
  assert.match(a.events[0].text, /под защитой/);
});

test('arrival protection permits alliances but not war transfers, caravan escorts or tribute', () => {
  const { world, a, b, near, unitA, unitB, send } = fixture();
  b.arrival = arrival();
  a.title = 'highJarl';
  send(a, 'offer-pact', { target: b.id, kind: 'alliance' });
  send(b, 'accept-pact', { target: a.id });
  assert.equal(pactWith(world, a.id, b.id).accepted, true);
  world.trade = { contracts: { cargo: { seller: a.id, buyer: a.id, cargo: { k: unitA.k } } } };
  assert.throws(() => send(b, 'escort', { id: 'cargo', unit: unitB.id }), /под защитой/);

  world.pacts['bear/raven'].type = 'vassal';
  const silver = [a.stock.silver, b.stock.silver];
  collectTribute(world, capacity);
  assert.deepEqual([a.stock.silver, b.stock.silver], silver);
  const post = { k: near, house: b.id, city: b.capital, kind: 'mine', supply: 0, occupiedBy: a.id };
  world.outposts[near] = post;
  world.wars['bear/raven'] = true;
  world.warAims = { 'bear/raven': { from: a.id, to: b.id, k: near, held: 5, required: 6 } };
  resolveWarAims(world, () => {});
  assert.equal(post.house, b.id);
  assert.equal(post.occupiedBy, undefined);
  assert.equal(world.warAims['bear/raven'], undefined);
});

test('earnings are not transferable during support, including after early renunciation, while fair trade stays open', () => {
  const { world, a, b, send } = fixture();
  b.arrival = arrival();
  world.tick = 4;
  assert.match(marketView(world, b.id).arrivalTradeRestriction, /72 часа/);
  const { day, price } = marketView(world, b.id).fair;
  const silver = b.stock.silver;
  send(b, 'buy-fair', { day });
  assert.equal(b.stock.silver, silver - price);
  const timber = b.stock.timber;
  assert.throws(() => send(b, 'sell', { material: 'timber', amount: 10, price: 1 }), /Торговля с кланами/);
  assert.throws(() => send(a, 'offer-deal', { buyer: b.id, material: 'timber', amount: 10, wanted: 'stone', receiving: 5 }),
    /Торговля с кланами/);
  assert.equal(b.stock.timber, timber);

  send(b, 'renounce-protection');
  assert.equal(arrivalProtected(world, b), false);
  assert.match(b.events[0].text, /отказался от защиты/);
  assert.throws(() => send(b, 'renounce-protection'), /уже не действует/);
  assert.throws(() => send(b, 'sell', { material: 'timber', amount: 10, price: 1 }), /Торговля с кланами/);
  world.pulse = b.arrival.boostUntil;
  send(b, 'sell', { material: 'timber', amount: 10, price: 60 });
  assert.equal(b.stock.timber, timber - 10);
  assert.equal(marketView(world, b.id).arrivalTradeRestriction, null);
});

test('protection leaves caravan passage through protected posts free of wartime blockades and tolls', () => {
  const { world, a, b, send } = fixture();
  const host = foundHouse(world, 'host', 3, 'Дозор');
  host.arrival = arrival();
  host.law = 'tolls';
  world.wars['host/raven'] = true;
  send(a, 'offer-deal', { buyer: b.id, material: 'timber', amount: 10, wanted: 'stone', receiving: 5 });
  const [{ id }] = marketView(world, b.id).contracts;
  send(b, 'accept-deal', { id });
  tickTrade(world, capacity);
  const shipment = world.trade.contracts[id];
  const k = shipment.cargo.path[0];
  world.outposts[k] = { k, city: host.capital, house: host.id, kind: 'tradePost', supply: 100 };
  a.stock.silver = 0;
  tickTrade(world, capacity);
  assert.equal(shipment.cargo.k, k);
  assert.equal(shipment.state, 'travel');
});

test('marching through a protected outpost does not grant occupation or add blockade delay', () => {
  const { world, a, b, near, unitA, unitB, send } = fixture();
  unitB.k = b.capital;
  b.arrival = arrival();
  world.wars['bear/raven'] = true;
  const post = { k: near, kind: 'fort', specialty: 'rampart', supply: 100, city: b.capital, house: b.id };
  world.outposts[near] = post;
  send(a, 'march', { unit: unitA.id, k: near });
  kingdomMarch(world);
  assert.equal(unitA.k, near);
  assert.deepEqual(unitA.orders, []);
  assert.equal(post.occupiedBy, undefined);
  assert.throws(() => send(a, 'occupy', { unit: unitA.id }), /под защитой/);
});

test('finale participation does not grant an early exit from protection', () => {
  const { world, a, b, send } = fixture();
  b.arrival = { ...arrival(), phase: 'finale', boostUntil: 48, protectedUntil: 300 };
  assert.throws(() => send(b, 'renounce-protection'), /финальные испытания/);
  assert.throws(() => send(b, 'war', { target: a.id }), /под защитой/);
  assert.match(marketView(world, b.id).arrivalTradeRestriction, /до конца сезона/);
});

test('opening trade limit follows its own deadline even when no economic boost was granted', () => {
  const { world, a, send } = fixture();
  a.arrival = { ...arrival(), phase: 'opening', boostUntil: 48, tradeUntil: 144 };
  send(a, 'renounce-protection');
  assert.equal(arrivalProtected(world, a), false);
  assert.throws(() => send(a, 'sell', { material: 'stone', amount: 10, price: 60 }), /Торговля с кланами/);
  world.pulse = 144;
  send(a, 'sell', { material: 'stone', amount: 10, price: 60 });
  assert.equal(marketView(world, a.id).arrivalTradeRestriction, null);
});
