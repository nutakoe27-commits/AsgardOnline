import assert from 'node:assert/strict';
import test from 'node:test';
import { col, row, tile } from '../public/league-map.mjs';
import { foundHouse, kingdomOrder, kingdomTick, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { marketView, tickTrade } from '../public/kingdom-trade.mjs';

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
