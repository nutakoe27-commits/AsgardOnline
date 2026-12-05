import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  trainingRealm,
  previewMove,
  command,
  advanceLeague,
  snapshotLeague
} from '../public/league-engine.mjs';
import { STEP, HOUR, campHex, neighbours } from '../public/league-map.mjs';
import { seasonService } from '../league-store.mjs';

function exercise() {
  const w = trainingRealm(0, 'trade'),
    [seller, buyer] = w.houses;
  const unit = (type) => Object.values(w.units).find((u) => u.owner === seller.seat && u.type === type);
  const wagon = unit('Caravan'),
    guard = unit('Warrior'),
    worker = unit('Worker');
  const { home, market } = w.tradeLesson;
  const preview = (kind, k, escort = 0) =>
    previewMove(w, 'practice', kind === 'tract' ? worker.id : wagon.id, k, kind, [], escort);
  const dispatch = (kind, k, extra = {}) =>
    command(w, seller, { action: kind, id: kind === 'tract' ? worker.id : wagon.id, k, ...extra });
  function book() {
    command(w, seller, { action: 'trade', seat: buyer.seat, name: 'Cattle', price: 24 });
    command(w, buyer, { action: 'acceptTrade', seat: seller.seat });
  }
  return { w, seller, buyer, wagon, guard, worker, home, market, preview, dispatch, book };
}

test('two market paths quote different time and toll; escorted arrival settles once and the wagon returns', () => {
  const { w, seller, buyer, wagon, guard, home, market, preview, dispatch } = exercise();
  const quick = preview('caravan', market, guard.id),
    cheap = preview('freeCaravan', market, guard.id);
  assert.equal(quick.toll, 9);
  assert.equal(cheap.toll, 4);
  assert.equal(quick.ms, 4.5 * STEP);
  assert.equal(cheap.ms, 5 * STEP);
  const treasury = seller.gold,
    foreign = buyer.gold,
    stock = w.cities[home].food;
  assert.throws(() => dispatch('caravan', market, { maxToll: 4 }), /Пошлина/);
  assert.equal(w.cities[home].food, stock);
  dispatch('caravan', market, { escort: guard.id, maxToll: 9 });
  assert.equal(w.cities[home].food, stock - 8);
  assert.equal(seller.gold, treasury - 9);
  assert.throws(() => command(w, seller, { action: 'move', id: guard.id, k: quick.path[0] }), /занят/);
  advanceLeague(w, quick.ms - 1);
  assert.equal(guard.k, wagon.k);
  assert.equal(buyer.gold, foreign + 5);
  assert.equal(seller.minor[market], undefined);
  advanceLeague(w, quick.ms);
  assert.ok(wagon.trip.returning);
  assert.equal(seller.minor[market], 12);
  assert.equal(seller.gold, treasury + 15);
  advanceLeague(w, quick.ms * 2);
  assert.equal(wagon.k, home);
  assert.equal(wagon.trip, undefined);
  assert.equal(guard.k, home);
  assert.equal(guard.escortFor, undefined);
  assert.throws(() => dispatch('freeCaravan', market), /сегодня/);
});

test('a revoked right of transit reroutes in flight; no toll is charged for the avoided land', () => {
  const { w, buyer, seller, market, wagon, preview, dispatch } = exercise();
  const fee = buyer.gold,
    start = seller.gold;
  const quick = preview('caravan', market);
  dispatch('caravan', market);
  advanceLeague(w, STEP / 2);
  command(w, buyer, { action: 'closeTransit', seat: seller.seat });
  advanceLeague(w, quick.ms);
  assert.ok(wagon.trip && !wagon.trip.returning);
  advanceLeague(w, 7 * STEP);
  assert.ok(wagon.trip.returning);
  assert.equal(buyer.gold, fee);
  assert.equal(seller.gold, start + 20);
});

test('continuous road work survives stop and restart, preserves existing improvements and matches its ETA', () => {
  const { w, seller, worker, market, preview, dispatch } = exercise();
  const plan = preview('tract', market),
    k = worker.k,
    original = w.works[k].improvement;
  assert.ok(plan.missing.includes(k));
  dispatch('tract', market);
  advanceLeague(w, worker.due);
  assert.equal(w.works[k].improvement, original);
  assert.equal(w.works[k].road, 'Road');
  command(w, seller, { action: 'stop', id: worker.id });
  const stopped = worker.k;
  advanceLeague(w, w.now + STEP);
  assert.equal(worker.k, stopped);
  assert.equal(worker.trip, undefined);
  const next = preview('tract', market);
  assert.ok(!next.missing.includes(k));
  dispatch('tract', market);
  advanceLeague(w, w.now + next.ms);
  assert.equal(worker.trip, undefined);
  assert.ok(plan.missing.every((n) => w.works[n].road));
});

test('internal food shipment transfers only on arrival and releases its civilian slot on return', () => {
  const { w, seller, home, wagon, preview, dispatch } = exercise();
  const dest = seller.cities[1],
    food = w.cities[dest].food,
    origin = w.cities[home].food;
  const plan = preview('caravan', dest);
  dispatch('caravan', dest);
  assert.equal(w.cities[home].food, origin - 8);
  advanceLeague(w, plan.ms - 1);
  assert.equal(w.cities[dest].food, food);
  advanceLeague(w, plan.ms);
  assert.equal(w.cities[dest].food, food + 8);
  advanceLeague(w, 2 * plan.ms);
  assert.equal(wagon.k, home);
  assert.equal(wagon.trip, undefined);
});

test('resource contracts escrow gold and a single resource until the physical delivery starts the 24-hour lease', () => {
  const { w, seller, buyer, wagon, book, preview, dispatch } = exercise();
  const funds = buyer.gold,
    till = seller.gold;
  book();
  assert.equal(buyer.gold, funds - 24);
  assert.equal(seller.gold, till);
  assert.equal(snapshotLeague(w, 'practice').me.stock.Cattle, 0);
  assert.equal(snapshotLeague(w, 'training-rival').me.stock.Cattle, undefined);
  assert.throws(() => command(w, seller, { action: 'trade', seat: buyer.seat, name: 'Cattle' }));
  const plan = preview('caravan', buyer.home);
  dispatch('caravan', buyer.home);
  assert.equal(w.relations['1/2'].shipment.wagon, wagon.id);
  advanceLeague(w, plan.ms - 1);
  assert.equal(buyer.deals.length, 0);
  advanceLeague(w, plan.ms);
  assert.equal(w.relations['1/2'].shipment, undefined);
  assert.equal(seller.gold, till + 24);
  assert.equal(seller.reserved.Cattle, 0);
  assert.equal(buyer.deals[0].until, w.now + 24 * HOUR);
  assert.equal(snapshotLeague(w, 'training-rival').me.stock.Cattle, 1);
});

test('transit requires agreement; cancellation, war and a timed-out contract release escrow once', () => {
  for (const end of ['cancelShipment', 'war', 'expiry']) {
    const { w, seller, buyer, book, preview, dispatch } = exercise(),
      money = buyer.gold;
    command(w, buyer, { action: 'closeTransit', seat: 1 });
    command(w, buyer, { action: 'transit', seat: 1, fee: 6, guard: false });
    assert.equal(w.relations['1/2'].passes[2], undefined);
    command(w, seller, { action: 'acceptTransit', seat: 2 });
    assert.deepEqual(w.relations['1/2'].passes[2], { fee: 6, escort: false });
    book();
    if (end === 'expiry') {
      const control = structuredClone(w);
      command(control, control.houses[1], { action: 'cancelShipment', seat: 1 });
      advanceLeague(w, 24 * HOUR);
      advanceLeague(control, 24 * HOUR);
      assert.equal(buyer.gold, control.houses[1].gold);
    } else {
      if (end === 'war') {
        preview('caravan', buyer.home);
        dispatch('caravan', buyer.home);
      }
      command(w, buyer, { action: end, seat: 1 });
      assert.equal(buyer.gold, money);
    }
    assert.equal(w.relations['1/2'].shipment, undefined);
    assert.equal(seller.reserved.Cattle, 0);
    assert.deepEqual(buyer.deals, []);
  }
});

test('an unguarded loaded wagon can be taken in war; its grain stays lost and unpaid tolls return', () => {
  const { w, seller, buyer, home, market, preview, wagon, dispatch } = exercise();
  const plan = preview('freeCaravan', market),
    food = w.cities[home].food,
    till = seller.gold;
  dispatch('freeCaravan', market);
  advanceLeague(w, STEP / 2);
  // A rival patrol takes position next to the wagon. Block the trail for the next step so it halts.
  const warrior = w.units[buyer.units[0]];
  const ambush = neighbours(wagon.k).find((k) => !w.stack[k] && k !== plan.path[1] && !w.cities[k]);
  w.stack[warrior.k] = w.stack[warrior.k].filter((id) => id !== warrior.id);
  warrior.k = ambush;
  w.stack[ambush] = [warrior.id];
  buyer.seen[wagon.k] = 1;
  command(w, buyer, { action: 'war', seat: seller.seat });
  const destination = wagon.k;
  const actor = w.units[buyer.units[0]];
  for (const n of neighbours(destination)) if (n !== ambush) delete seller.seen[n];
  command(w, buyer, { action: 'move', id: actor.id, k: destination });
  advanceLeague(w, actor.due);
  assert.equal(wagon.owner, buyer.seat);
  assert.equal(wagon.trip, undefined);
  assert.equal(seller.gold, till);
  assert.equal(w.cities[home].food, food - 8);
  assert.ok(buyer.units.includes(wagon.id));
});

test('a free town awards only the leading claimant, pays the patron, and revokes patronage on a missed defense', () => {
  const { w, market, seller, buyer, wagon, home, dispatch, preview } = exercise();
  seller.minor[market] = 74;
  buyer.minor[market] = 60;
  command(w, seller, { action: 'claimCouncil', k: market });
  buyer.gold = 300;
  buyer.seen[market] = 1;
  command(w, buyer, { action: 'envoy', k: market });
  assert.equal(w.councils[market].claim, undefined);
  command(w, buyer, { action: 'claimCouncil', k: market });
  advanceLeague(w, 6 * HOUR);
  assert.equal(w.councils[market].patron, buyer.seat);
  assert.equal(w.councils[market].defenseDue, 18 * HOUR);
  w.cities[home].food = 36;
  const quote = preview('freeCaravan', market),
    purse = buyer.gold;
  assert.match(quote.message, /12 пищи/);
  dispatch('freeCaravan', market);
  advanceLeague(w, w.now + quote.ms);
  assert.equal(buyer.gold, purse + 1);
  assert.ok(wagon.trip.returning);
  assert.ok(!w.settled[campHex(market)]);
  advanceLeague(w, 18 * HOUR);
  assert.equal(w.councils[market].patron, undefined);
});

test('journal retry, checkpoint and restart preserve a caravan in flight and settle once offline', () => {
  const { w, market, home, wagon } = exercise(),
    db = new DatabaseSync(':memory:');
  let now = 0;
  let service = seasonService(db, () => now);
  db.prepare('UPDATE league_checkpoint SET state=? WHERE season=1').run(JSON.stringify(w));
  service = seasonService(db, () => now);
  const body = { action: 'caravan', id: wagon.id, k: market, season: 1, request: 'convoy-0001' };
  service.order('practice', body);
  service.order('practice', body);
  now = 2 * STEP;
  service.checkpoint();
  const restored = seasonService(db, () => now);
  now = 10 * STEP;
  assert.deepEqual(service.view('practice').me, restored.view('practice').me);
  assert.equal(restored.view('practice').me.units.find((u) => u.id === wagon.id).k, home);
  assert.equal(restored.view('practice').me.gold, 157);
  db.close();
});

test('market terms shown before confirmation cannot silently change the cargo or debit', () => {
  const { w, seller, wagon, home, market, dispatch, preview } = exercise();
  const shown = preview('caravan', market);
  seller.minor[market] = 31;
  assert.throws(
    () => dispatch('caravan', market, { maxToll: shown.toll, terms: shown.terms }),
    /Условия поставки изменились/
  );
  assert.equal(w.cities[home].food, 36);
  assert.equal(wagon.trip, undefined);
});

test('a halted convoy can continue after a passage is reopened', () => {
  const { w, seller, buyer, wagon, market, dispatch } = exercise();
  // Every approach to this market crosses the neighbouring house's border.
  const c = w.cities[buyer.home];
  for (const k of neighbours(market)) {
    w.land[k] = c.k;
    if (!c.land.includes(k)) c.land.push(k);
  }
  dispatch('caravan', market);
  command(w, buyer, { action: 'closeTransit', seat: 1 });
  advanceLeague(w, 6 * STEP);
  assert.ok(wagon.trip?.paused);
  assert.equal(wagon.due, 0);
  command(w, buyer, { action: 'transit', seat: 1, fee: 5, guard: false });
  command(w, seller, { action: 'acceptTransit', seat: 2 });
  command(w, seller, { action: 'resumeLogistics', id: wagon.id });
  assert.ok(wagon.due > w.now);
  advanceLeague(w, wagon.trip.arrival);
  assert.equal(seller.minor[market], 12);
});
