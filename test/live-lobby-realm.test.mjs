import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { kingdomService } from '../kingdom-store.mjs';
import { automationOf } from '../public/kingdom-automation.mjs';
import { foundHouse, kingdomOrder, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { marketView, tickTrade } from '../public/kingdom-trade.mjs';
import { col, row, tile } from '../public/league-map.mjs';
import { realmPages } from '../public/live-lobby-realm.mjs';

function marketFixture() {
  const world = newKingdomWorld();
  const seller = foundHouse(world, 'seller', 1, 'Дом Паруса');
  const buyer = foundHouse(world, 'buyer', 2, 'Дом Рыси');
  const tileNearSeller = tile(col(seller.capital) + 3, row(seller.capital));
  const buyerCapital = world.cities[buyer.capital];
  delete world.cities[buyer.capital];
  world.cities[tileNearSeller] = { ...buyerCapital, k: tileNearSeller };
  buyer.capital = tileNearSeller;
  buyer.seen[seller.capital] = true;
  seller.seen[buyer.capital] = true;
  world.cities[buyer.capital].buildings.push('market');
  world.cities[seller.capital].buildings.push('market');
  return { world, seller, buyer };
}

test('buy orders escrow silver, settle once and expose actual price history and private totals', () => {
  const { world, seller, buyer } = marketFixture();
  const action = (house, command) => kingdomOrder(world, house.id, command);
  action(buyer, { action: 'bid', material: 'timber', amount: 10, price: 26 });
  const [bid] = marketView(world, seller.id).bids;
  assert.equal(bid.buyer, 'Дом Рыси');
  assert.equal(bid.own, false);
  assert.equal(buyer.stock.silver, 99);
  assert.throws(() => action(seller, { action: 'withdraw-bid', id: bid.id }), /только свою/);
  assert.throws(() => action(buyer, { action: 'fill-bid', id: bid.id }), /недоступна/);
  action(seller, { action: 'fill-bid', id: bid.id });
  assert.equal(buyer.stock.timber, 190);
  assert.equal(seller.stock.timber, 170);
  assert.equal(seller.stock.silver, 151);
  assert.equal(marketView(world, seller.id).prices.timber, 2.6);
  assert.deepEqual(marketView(world, buyer.id).history.timber, [{ tick: 0, amount: 10, price: 26 }]);
  assert.equal(marketView(world, buyer.id).activity[0].spent, 26);
  assert.equal(marketView(world, seller.id).activity[0].earned, 26);
  assert.equal(seller.tradeTotals.earned, 26);
  assert.throws(() => action(seller, { action: 'fill-bid', id: bid.id }), /закрыта/);
  assert.equal(seller.stock.silver, 151);
  action(buyer, { action: 'bid', material: 'stone', amount: 5, price: 19 });
  const [returned] = marketView(world, buyer.id).bids;
  action(buyer, { action: 'withdraw-bid', id: returned.id });
  assert.equal(buyer.stock.silver, 99);
  assert.equal(marketView(world, buyer.id).bids.length, 0);
});

test('pausing a recurring trade route allows a dispatched cargo to settle and holds the next shipment', () => {
  const { world, seller, buyer } = marketFixture();
  seller.progress.learned.push('treaties');
  const order = (house, command) => kingdomOrder(world, house.id, command);
  order(seller, { action: 'offer-deal', buyer: buyer.id, material: 'timber', amount: 10, wanted: 'silver', receiving: 14, recurring: true });
  const [{ id }] = marketView(world, buyer.id).contracts;
  order(buyer, { action: 'accept-deal', id });
  const cap = () => ({ provisions: 1000, timber: 1000, stone: 1000, iron: 1000, silver: 1000 });
  tickTrade(world, cap);
  assert.ok(world.trade.contracts[id].cargo);
  order(buyer, { action: 'pause-deal', id });
  for (let tick = 1; tick <= 15; tick++) {
    world.tick = tick;
    tickTrade(world, cap);
  }
  assert.equal(world.trade.contracts[id].delivered, 1);
  assert.equal(world.trade.contracts[id].cargo, null);
  assert.equal(seller.tradeTotals.earned, 14);
  order(seller, { action: 'resume-deal', id });
  tickTrade(world, cap);
  assert.ok(world.trade.contracts[id].cargo);
});

test('bulk priorities reject a mixed selection atomically and preserve each settlement automation budget', () => {
  const { world, seller, buyer } = marketFixture();
  const capital = world.cities[seller.capital];
  const village = tile(col(seller.capital), row(seller.capital) + 1);
  world.cities[village] = { ...capital, k: village, kind: 'village', name: 'Фьорды' };
  capital.automation = { ...automationOf(capital), budget: 14, workers: true };
  const apply = (cities) => kingdomOrder(world, seller.id, { action: 'bulk-priority', priority: 'trade', cities });
  assert.throws(() => apply([seller.capital, buyer.capital]), /своих свободных/);
  assert.equal(automationOf(capital).priority, 'balanced');
  apply([seller.capital, village]);
  assert.equal(automationOf(capital).priority, 'trade');
  assert.equal(automationOf(capital).budget, 14);
  assert.equal(automationOf(capital).workers, true);
  assert.equal(automationOf(world.cities[village]).priority, 'trade');
});

test('saving a blessing plan changes neither resources nor active blessings and ritual still obeys cooldown', () => {
  const { world, seller } = marketFixture();
  world.cities[seller.capital].buildings.push('shrine');
  seller.accounts.favour = 12;
  const before = seller.stock.silver;
  const order = (command) => kingdomOrder(world, seller.id, command);
  order({ action: 'plan-blessings', kinds: ['odin', 'njord'] });
  assert.deepEqual(seller.pantheon.plan, ['odin', 'njord']);
  assert.deepEqual(seller.pantheon.active, {});
  assert.equal(seller.stock.silver, before);
  assert.throws(() => order({ action: 'plan-blessings', kinds: ['thor', 'thor'] }), /трёх разных/);
  order({ action: 'ritual', kind: 'odin', k: seller.capital });
  assert.equal(seller.stock.silver, before - 25);
  assert.equal(seller.accounts.favour, 8);
  assert.throws(() => order({ action: 'ritual', kind: 'odin', k: seller.capital }), /Восстановление/);
});

test('the 29 realm tabs render using a real kingdom service snapshot', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const store = kingdomService(db, () => 1_000_000);
    store.enter('realm-player', 'Дом Алого Паруса');
    const data = store.state('realm-player', { hub: true });
    const pages = realmPages();
    const context = { world: 'kingdom-midgard', map(options) { return '/kingdom?mode=shared&tile=' + (options.tile ?? ''); } };
    let checked = 0;
    for (const page of Object.values(pages)) {
      for (const [tab] of page.tabs) {
        const rendered = page.render(tab, data, context);
        assert.ok(rendered.includes('realm-panel'), tab);
        assert.doesNotMatch(rendered, /undefined|NaN|data-demo-message/, tab);
        checked++;
      }
    }
    assert.equal(checked, 29);
    assert.match(pages.realm.render('cities', data, context), /Дом Алого Паруса/);
    assert.match(pages.armies.render('companies', data, context), /Разведчики/);
    assert.match(pages.pantheon.render('rites', data, context), /Постройте святилище/);
  } finally { db.close(); }
});
