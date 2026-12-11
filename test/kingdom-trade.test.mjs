import assert from 'node:assert/strict';
import test from 'node:test';
import { around, col, hash, neighbours, row, tile, water } from '../public/league-map.mjs';
import { enemyOf, foundHouse, kingdomOrder, kingdomTick, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { marketView, tickTrade } from '../public/kingdom-trade.mjs';
import { ground } from '../public/kingdom-map.mjs';
import { warAim } from '../public/kingdom-pacts.mjs';

function tradingWorld() {
  const world = newKingdomWorld();
  const a = foundHouse(world, 'raven', 1, 'Храфнхейм');
  const b = foundHouse(world, 'bear', 2, 'Медвежий берег');
  const original = b.capital;
  const nearby = tile(col(a.capital) + 3, row(a.capital));
  const capital = world.cities[original];
  delete world.cities[original];
  world.cities[nearby] = { ...capital, k: nearby };
  b.capital = nearby;
  a.seen[nearby] = true;
  b.seen[a.capital] = true;
  world.cities[a.capital].buildings.push('market');
  world.cities[b.capital].buildings.push('market');
  return { world, a, b };
}

test('a market listing reserves existing resources and closes at a price paid by a real buyer', () => {
  const { world, a, b } = tradingWorld();
  kingdomOrder(world, a.id, { action: 'sell', material: 'timber', amount: 10, price: 20 });
  assert.equal(a.stock.timber, 170);
  const [{ id }] = marketView(world, b.id).offers;
  assert.throws(() => kingdomOrder(world, a.id, { action: 'buy', id }), /недоступно/);
  kingdomOrder(world, b.id, { action: 'buy', id });
  assert.equal(b.stock.timber, 190);
  assert.equal(a.stock.silver, 145);
  assert.equal(b.stock.silver, 105);
  assert.throws(() => kingdomOrder(world, b.id, { action: 'buy', id }), /закрыто/);
  assert.equal(marketView(world, b.id).prices.timber, 2);
});

test('accepted barter leaves the seller by caravan, pauses on a blocked road and settles upon delivery', () => {
  const { world, a, b } = tradingWorld();
  kingdomOrder(world, a.id, { action: 'offer-deal', buyer: b.id, material: 'timber', amount: 10, wanted: 'stone', receiving: 5 });
  const [{ id }] = marketView(world, b.id).contracts;
  kingdomOrder(world, b.id, { action: 'accept-deal', id });
  assert.equal(a.stock.timber, 180);
  const cap = () => ({ provisions: 1000, timber: 1000, stone: 1000, iron: 500, silver: 5000 });
  tickTrade(world, cap);
  assert.equal(a.stock.timber, 170);
  assert.equal(b.stock.timber, 180);
  const contract = world.trade.contracts[id];
  const blocker = { id: 'enemy', house: 'raiders', k: contract.cargo.path[0] };
  world.companies[blocker.id] = blocker;
  tickTrade(world, cap);
  assert.equal(contract.state, 'blocked');
  assert.equal(b.stock.timber, 180);
  delete world.companies[blocker.id];
  for (let i = 0; i < 8; i++) tickTrade(world, cap);
  assert.equal(marketView(world, a.id).contracts.length, 0);
  assert.equal(a.stock.stone, 105);
  assert.equal(b.stock.stone, 95);
  assert.equal(b.stock.timber, 190);
  assert.ok(a.progress.deeds.some((item) => item.deed === 'trade-route-bear'));
});

test('loot changes hands only after coming home and a truce returns the occupied property', () => {
  const { world, a, b } = tradingWorld();
  const company = Object.values(world.companies).find((unit) => unit.house === b.id);
  const k = tile(col(a.capital) + 1, row(a.capital));
  world.outposts[k] = { k, city: a.capital, kind: 'mine', house: a.id, supply: 0 };
  company.k = k;
  kingdomOrder(world, b.id, { action: 'war', target: a.id });
  kingdomOrder(world, b.id, { action: 'occupy', unit: company.id });
  const stock = { ...b.stock };
  kingdomOrder(world, b.id, { action: 'raid', unit: company.id });
  const [[key, amount]] = Object.entries(company.loot);
  assert.ok(amount > 0);
  assert.equal(b.stock[key], stock[key]);
  assert.throws(() => kingdomOrder(world, b.id, { action: 'raid', unit: company.id }), /восстановления/);
  company.k = b.capital;
  kingdomTick(world);
  assert.equal(company.loot, undefined);
  assert.ok(b.progress.deeds.some((item) => item.deed === 'first-raid'));
  kingdomOrder(world, a.id, { action: 'offer-truce', target: b.id });
  kingdomOrder(world, b.id, { action: 'accept-truce', target: a.id });
  assert.equal(world.outposts[k].occupiedBy, undefined);
});

test('a garrison must hold the declared objective continuously before the outpost transfers and war ends', () => {
  const { world, a, b } = tradingWorld();
  const company = Object.values(world.companies).find((unit) => unit.house === a.id);
  const k = tile(col(a.capital) + 1, row(a.capital));
  world.outposts[k] = { k, city: b.capital, kind: 'mine', house: b.id, supply: 0 };
  kingdomOrder(world, a.id, { action: 'war', target: b.id, goal: k });
  company.k = k;
  kingdomOrder(world, a.id, { action: 'occupy', unit: company.id });
  kingdomTick(world);
  assert.equal(warAim(world, a.id, b.id).held, 1);
  company.k = a.capital;
  kingdomTick(world);
  assert.equal(warAim(world, a.id, b.id).held, 0);
  company.k = k;
  for (let i = 0; i < 6; i++) kingdomTick(world);
  assert.equal(world.outposts[k].house, a.id);
  assert.equal(world.outposts[k].city, a.capital);
  assert.equal(warAim(world, a.id, b.id), null);
  assert.equal(enemyOf(world, a.id, b.id), false);
  assert.ok(a.progress.deeds.some((item) => item.deed === 'war-aim-' + k));
});

test('wandering traders sell one affordable consignment during the fair', () => {
  const { world, a } = tradingWorld();
  assert.equal(marketView(world, a.id).fair, null);
  world.tick = 4;
  const before = { ...a.stock };
  const { day, material, amount, price } = marketView(world, a.id).fair;
  kingdomOrder(world, a.id, { action: 'buy-fair', day });
  assert.equal(a.stock.silver, before.silver - price);
  assert.equal(a.stock[material], before[material] + amount);
  assert.throws(() => kingdomOrder(world, a.id, { action: 'buy-fair', day }), /уже использовано/);
  world.tick = 10;
  assert.equal(marketView(world, a.id).fair, null);
});

test('a sea creature holds a cargo in transit, which a supplied drakkar can help pass', () => {
  const { world, a, b } = tradingWorld();
  const to = around(a.capital, 90).find((k) => water(ground(k, world.seed)) && hash(k, world.seed, 475) % 31 === 0);
  assert.ok(to);
  const from = neighbours(to)[0];
  kingdomOrder(world, a.id, { action: 'offer-deal', buyer: b.id, material: 'timber', amount: 10, wanted: 'stone', receiving: 5 });
  const [{ id }] = marketView(world, b.id).contracts;
  kingdomOrder(world, b.id, { action: 'accept-deal', id });
  const cap = () => ({ provisions: 1000, timber: 1000, stone: 1000, iron: 500, silver: 5000 });
  tickTrade(world, cap);
  const shipment = world.trade.contracts[id];
  shipment.cargo = { k: from, path: [to] };
  tickTrade(world, cap);
  assert.equal(shipment.state, 'sea-danger');
  assert.equal(shipment.cargo.k, from);
  assert.equal(shipment.next, 6);
  assert.match(a.events[0].text, /Морское чудовище/);

  world.companies.escort = { id: 'escort', house: a.id, kind: 'drakkar', supply: 3, k: from };
  world.tick = shipment.next;
  tickTrade(world, cap);
  assert.equal(shipment.cargo.k, to);
  tickTrade(world, cap);
  assert.equal(marketView(world, a.id).contracts.length, 0);
  assert.equal(b.stock.timber, 190);
});

test('a passage toll is paid once per house and allied escorts prevent interception', () => {
  const { world, a, b } = tradingWorld();
  const host = foundHouse(world, 'tollkeeper', 3, 'Дозор');
  const ally = foundHouse(world, 'ally', 4, 'Союзник');
  const foe = foundHouse(world, 'foe', 5, 'Соперник');
  host.law = 'tolls';
  world.wars = { 'foe/raven': true };
  world.pacts = { 'ally/raven': { from: a.id, to: ally.id, type: 'alliance', accepted: true } };
  const cap = () => ({ provisions: 1000, timber: 1000, stone: 1000, iron: 500, silver: 5000 });
  kingdomOrder(world, a.id, { action: 'offer-deal', buyer: b.id, material: 'timber', amount: 10, wanted: 'stone', receiving: 5 });
  const [{ id }] = marketView(world, b.id).contracts;
  kingdomOrder(world, b.id, { action: 'accept-deal', id });
  tickTrade(world, cap);
  const shipment = world.trade.contracts[id];
  for (const k of shipment.cargo.path.slice(0, 2)) {
    world.outposts[k] = { k, city: host.capital, house: host.id, kind: 'tradePost', supply: 100 };
  }
  a.stock.silver = 1;
  tickTrade(world, cap);
  assert.equal(shipment.state, 'awaiting-toll');
  a.stock.silver = 4;
  const before = host.stock.silver;
  tickTrade(world, cap);
  tickTrade(world, cap);
  assert.equal(a.stock.silver, 2);
  assert.equal(host.stock.silver, before + 2);

  const escort = Object.values(world.companies).find((unit) => unit.house === ally.id);
  const raider = Object.values(world.companies).find((unit) => unit.house === foe.id);
  [escort.k, raider.k] = neighbours(shipment.cargo.k);
  kingdomOrder(world, ally.id, { action: 'escort', unit: escort.id, id });
  assert.equal(marketView(world, foe.id, () => true).caravans[0].escorted, true);
  assert.throws(() => kingdomOrder(world, foe.id, { action: 'intercept', unit: raider.id, id }), /под охраной/);
  kingdomOrder(world, ally.id, { action: 'escort', unit: escort.id, id });
  kingdomOrder(world, foe.id, { action: 'intercept', unit: raider.id, id });
  assert.equal(raider.loot.timber, 10);
});
