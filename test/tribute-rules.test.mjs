import assert from 'node:assert/strict';
import test from 'node:test';
import { col, row, tile } from '../public/league-map.mjs';
import { foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, resourceForecast } from '../public/kingdom-engine.mjs';
import { prepareBazaar } from '../public/solo-market.mjs';
import { collectTribute } from '../public/kingdom-pacts.mjs';
import {
  afterSoloTurn, canAdvance, initTribute, tributeCommand, tributeEquivalent, tributePayment, tributeRequirement, tributeView,
} from '../public/tribute-rules.mjs';
import { createSoloWorld, soloAdvance, soloOrder } from '../solo-engine.mjs';

// Isolate the tax from the world simulation when testing distant deadlines.
// Tests exercising production, marches, repairs and the last chance use real ticks.
function fixture(year = 1, turn = 0, anger = 0) {
  const w = newKingdomWorld(571, 3);
  w.solo = { player: 'self' };
  foundHouse(w, 'self', 1, 'Хедебю');
  initTribute(w);
  const bill = tributeRequirement(year);
  Object.assign(w.tribute.bill, bill, { remaining: bill.target });
  Object.assign(w.tribute, { year, turn, anger, winters: year - 1 });
  w.tick = (year - 1) * 12 + turn;
  return w;
}
function command(w, action, params = {}) {
  tributeCommand(w, { type: 'tribute', year: w.tribute.bill.year, action, ...params });
}
const pay = (w, amounts) => command(w, 'pay', { amounts });
const thread = (w, thread) => command(w, 'thread', { thread });
const refuse = (w) => command(w, 'refuse');
const restored = (w) => JSON.parse(JSON.stringify(w));
function unchanged(w, fn) {
  const original = structuredClone(w);
  assert.throws(fn);
  assert.deepEqual(w, original);
}

function clock(w, n = 1) {
  for (let i = 0; i < n; i++) {
    assert.ok(canAdvance(w));
    w.tick++;
    afterSoloTurn(w);
  }
}

test('two independent calendar cycles with one rational rounding, including year 501 and beyond', () => {
  const totals = [
    24, 60, 96, 132, 180, 46, 114, 182, 251, 342, 87, 217, 347, 477, 650,
    165, 412, 658, 905, 1235, 313, 782, 1251, 1720, 2346, 594, 1486, 2377, 3268, 4457,
  ];
  const gods = ['Фрейр', 'Один', 'Фрейя', 'Ньёрд', 'Тор', 'Локи'];
  const pairs = ['provisions timber', 'silver timber', 'provisions silver', 'stone timber', 'iron timber', 'stone iron'];
  for (const [i, total] of totals.entries()) {
    const bill = tributeRequirement(i + 1);
    assert.equal(bill.god, gods[i % 6]);
    assert.equal(bill.materials.join(' '), pairs[i % 6]);
    assert.equal(bill.target, String(total));
    assert.equal(bill.target, bill.original);
  }
  const target = '180123898075804762664296775647';
  assert.equal(tributeRequirement(501).target, target);
  assert.equal(tributeEquivalent('provisions', target), '360247796151609525328593551294');
  assert.equal(tributeEquivalent('silver', target), '90061949037902381332148387824');
  assert.equal(tributeEquivalent('iron', '1'), '1');
  const w = fixture(501, 11);
  pay(w, { provisions: 2 });
  clock(w);
  const v = tributeView(restored(w));
  assert.equal(v.bill.remaining, '180123898075804762664296775646');
  assert.equal(v.angerAfter, 60);
  assert.equal(v.skuld.target, '90061949037902381332148387824');
  const far = fixture(6001, 11);
  assert.ok(far.tribute.bill.target.length > 308);
  clock(far);
  refuse(far);
  assert.equal(far.tribute.anger, 60);
  assert.doesNotMatch(JSON.stringify(tributeView(far)), /Infinity|NaN/);
});

test('Thor on desktop: previews change no stock, two mixed installments and a winter decision', () => {
  const w = fixture(5, 11, 20);
  const house = w.houses.self;
  Object.assign(house.stock, { iron: 32, timber: 180 });
  pay(w, { iron: 20, timber: 60 });
  clock(w);
  const v = tributeView(w);
  assert.equal(v.phase, 'due');
  assert.equal(v.turn, 12);
  assert.equal(v.angerAfter, 40);
  assert.equal(v.bill.remaining, '60');
  assert.equal(v.available, '156');
  const wood = tributePayment(v, { timber: 60 });
  assert.equal(wood.stock.timber, 60);
  assert.equal(wood.angerAfter, 10);
  const part = tributePayment(v, { iron: 12 });
  assert.equal(part.angerAfter, 28);
  const mixed = tributePayment(v, { iron: 12, timber: 24 });
  assert.equal(mixed.angerAfter, 10);
  assert.equal(house.stock.timber, 120);
  assert.equal(house.stock.iron, 12);
  pay(w, { iron: 12, timber: 24 });
  assert.equal(house.stock.timber, 96);
  assert.equal(house.stock.iron, 0);
  assert.equal(w.tribute.anger, 10);
  assert.equal(w.tribute.turn, 0);
  assert.equal(w.tribute.year, 6);
  assert.equal(w.tribute.bill.target, '46');
  assert.deepEqual(w.tribute.saga[0].spent, { iron: 32, timber: 84 });
  assert.equal(w.tick, 60);
  unchanged(w, () => command(w, 'pay', { year: 5, amounts: { iron: 12, timber: 24 } }));
});

test('Thor on mobile: 48 available, shortage 12, no early thread or refusal', () => {
  const w = fixture(5, 10);
  Object.assign(w.houses.self.stock, { timber: 144, iron: 8 });
  pay(w, { timber: 120 });
  const v = tributeView(w);
  assert.equal(v.remainingTurns, 2);
  assert.equal(v.available, '48');
  assert.equal(v.shortage, '12');
  assert.equal(tributeEquivalent('iron', v.shortage), '4');
  assert.equal(tributeEquivalent('timber', v.shortage), '12');
  pay(w, { timber: 24, iron: 8 });
  assert.equal(w.tribute.bill.paid, '168');
  assert.equal(tributeView(w).available, '0');
  assert.equal(tributeView(w).shortage, '12');
  unchanged(w, () => thread(w, 'urd'));
  unchanged(w, () => refuse(w));
  unchanged(w, () => pay(w, { iron: 1 }));
});

test('strict command shape, free stock, whole packs and no accidental expenditure on any rejection', () => {
  const w = fixture(1, 2, 4);
  const house = w.houses.self;
  Object.assign(house.stock, { provisions: 3.5, timber: 23.75 });
  assert.equal(tributeView(w).available, '24');
  for (const invalid of [null, [], [1, 2], {}, { iron: 1 }, { timber: [2] }, { timber: {} },
    Object.assign(Object.create({ iron: -100 }), { timber: 1 }), { timber: -Infinity }, { timber: '1' }, { timber: null }, { timber: true },
    { timber: 24 }, { timber: -1 }, { timber: .5 }, { timber: NaN }, { timber: Infinity }, { timber: 2 ** 53 },
    { timber: 0, provisions: 0 }, { provisions: 1 }, { provisions: 4 }, { provisions: 2, stone: 0 },
    JSON.parse('{"__proto__": 1, "timber": 1}')]) unchanged(w, () => pay(w, invalid));
  unchanged(w, () => command(w, 'pay', { amounts: { timber: 1 }, house: 'someone' }));
  unchanged(w, () => command(w, 'pay', { year: 2, amounts: { timber: 1 } }));
  unchanged(w, () => command(w, 'pay', { year: '1', amounts: { timber: 1 } }));
  unchanged(w, () => afterSoloTurn(w));
  unchanged(w, () => initTribute(w));
  pay(w, { provisions: 2, timber: 23 });
  assert.equal(house.stock.provisions, 1.5);
  assert.equal(house.stock.timber, .75);
  assert.equal(w.tribute.turn, 2);
  assert.equal(w.tribute.anger, 4);
  unchanged(w, () => pay(w, { timber: 1 }));
  clock(w, 10);
  assert.equal(w.tribute.anger, 0);
  assert.equal(w.tribute.winters, 1);
  assert.equal(w.tribute.saga.length, 1);
  unchanged(w, () => afterSoloTurn(w));
});

test('only the last indivisible pack can exceed the balance, including in mixed payments', () => {
  const w = fixture(5, 11);
  pay(w, { timber: 179 });
  clock(w);
  assert.equal(tributeView(w).angerAfter, 1);
  unchanged(w, () => pay(w, { iron: 1, timber: 1 }));
  unchanged(w, () => pay(w, { iron: 2 }));
  const v = tributePayment(tributeView(w), { iron: 1 });
  assert.equal(v.loss, '2');
  assert.equal(v.paid, '180');
  pay(w, { iron: 1 });
  assert.equal(w.tribute.saga[0].lost, '2');
  assert.equal(w.tribute.saga[0].paid, '180');
  assert.equal(w.tribute.bill.paid, '0');
  const loki = fixture(6);
  pay(loki, { stone: 21 }); // 4 left
  unchanged(loki, () => pay(loki, { stone: 2, iron: 1 }));
  pay(loki, { stone: 1, iron: 1 });
  assert.equal(loki.tribute.bill.lost, '1');
  assert.equal(loki.tribute.bill.paid, '46');
});

test('a bill larger than the warehouse can be paid in installments and no payment advances time', () => {
  const w = fixture(25, 0, 50);
  assert.equal(w.tribute.bill.target, '2346');
  for (const n of [1000, 1000, 346]) {
    w.houses.self.stock.timber = n;
    pay(w, { timber: n });
    assert.equal(w.houses.self.stock.timber, 0);
    assert.equal(w.tribute.turn, 0);
  }
  clock(w, 12);
  assert.equal(w.tribute.phase, 'milestone');
  assert.equal(w.tribute.anger, 40);
  assert.equal(w.tribute.saga[0].ragnarok, true);
  assert.equal(w.tribute.saga[0].result, 'paid');
  const done = restored(w);
  command(done, 'win');
  assert.equal(done.tribute.phase, 'won');
  unchanged(done, () => command(done, 'continue'));
  unchanged(done, () => refuse(done));
  unchanged(done, () => pay(done, { timber: 1 }));
  command(w, 'continue');
  assert.equal(w.tribute.year, 26);
  assert.equal(w.tribute.bill.target, '594');
  assert.equal(w.tribute.winters, 25);
  assert.equal(w.tribute.anger, 40);
  assert.equal(w.tick, 300);
});

test('trading removes an offer only once, vassal tribute and rituals never pay the annual bill', () => {
  const w = fixture(2, 4);
  const h = w.houses.self;
  w.cities[h.capital].buildings.push('market', 'shrine');
  assert.throws(() => kingdomOrder(w, h.id, { action:'sell', material:'timber', amount:170, price:20 }), /Купеческое дело/);
  prepareBazaar(w);
  h.progress.learned.push('logistics');
  h.accounts.favour = 10;
  kingdomOrder(w, h.id, { action: 'sell', material: 'timber', amount: 170, price: 20 });
  assert.equal(h.stock.timber, 10);
  unchanged(w, () => pay(w, { timber: 11 }));
  pay(w, { timber: 10 });
  assert.equal(h.stock.timber, 0);
  assert.equal(w.tribute.bill.paid, '10');
  kingdomOrder(w, h.id, { action: 'ritual', kind: 'freyr' });
  assert.equal(h.stock.silver, 100);
  assert.equal(w.tribute.bill.paid, '10');
  const neighbour = foundHouse(w, 'neighbour', 2, 'Рибе');
  w.pacts = { treaty: { accepted: true, type: 'vassal', from: neighbour.id, to: h.id } };
  collectTribute(w, () => ({ silver: 5000 }));
  assert.equal(h.stock.silver, 94);
  assert.equal(neighbour.stock.silver, 131);
  assert.equal(w.tribute.bill.paid, '10');
  const accounts = structuredClone(h.accounts);
  const regard = structuredClone(h.pantheon.regard);
  pay(w, { silver: 25 });
  assert.equal(w.tribute.bill.paid, '60');
  assert.deepEqual(h.accounts, accounts);
  assert.deepEqual(h.pantheon.regard, regard);
  assert.equal(neighbour.stock.silver, 131);
});

test('a conditional forecast agrees with the next harvest, storage limit, seasons and expired blessings', () => {
  const w = fixture(1, 2);
  const house = w.houses.self;
  house.stock.timber = 999;
  w.cities[house.capital].buildings.push('shrine');
  house.accounts.favour = 10;
  kingdomOrder(w, house.id, { action: 'ritual', kind: 'freyr' });
  for (let i = 0; i < 8; i++) {
    const t = tributeView(w);
    const flow = resourceForecast(w, house);
    assert.deepEqual(t.forecast.production, flow.production);
    assert.equal(t.forecast.stock.timber, 1000);
    assert.equal(t.foodNeed, flow.consumption.provisions);
    kingdomTick(w);
    afterSoloTurn(w);
    assert.deepEqual(t.forecast.stock, house.stock);
  }
});

test('anger damages the highest-base active extraction site only on crossings, with ties by hex', () => {
  const w = fixture(5, 11, 59);
  const add = (k, kind, fields = {}) => {
    w.outposts[k] = { k, kind, supply: 100, house: 'self', city: w.houses.self.capital, ...fields };
  };
  add(1, 'farm', { house: 'other' });
  add(2, 'farm', { damaged: true });
  add(3, 'logging', { occupiedBy: 'other' });
  add(4, 'quarry', { supply: 25 });
  add(5, 'fort');
  add(6, 'mine', { specialty: 'industry' });
  add(8, 'quarry');
  add(7, 'farm');
  pay(w, { timber: 179 });
  clock(w);
  const projected = tributeView(w);
  assert.equal(projected.angerAfter, 60);
  assert.equal(projected.damage.k, 7);
  assert.equal(tributePayment(projected, { iron: 1 }).damage, null);
  refuse(w);
  assert.equal(w.tribute.anger, 60);
  assert.equal(w.outposts[7].damaged, true);
  assert.equal(w.outposts[7].house, 'self');
  assert.equal(w.outposts[8].damaged, undefined);
  assert.equal(w.houses.self.events.find(e => e.k === 7).kind, 'tribute');
  assert.match(w.houses.self.events.find(e => e.k === 7).text, /12 древесины, 8 камня, 5 серебра/);
  pay(w, { stone: 20 }); // 6 of 46 missing
  clock(w, 12);
  refuse(w);
  assert.equal(w.tribute.anger, 68);
  assert.equal(w.outposts[8].damaged, undefined);
  w.houses.self.stock.timber = 114;
  pay(w, { timber: 114 });
  clock(w, 12);
  assert.equal(w.tribute.anger, 58);
  assert.equal(w.outposts[7].damaged, true);
  w.houses.self.stock.silver = 90;
  pay(w, { silver: 87 });
  clock(w, 12);
  refuse(w);
  assert.equal(w.tribute.anger, 61);
  assert.equal(w.outposts[8].damaged, true);
});

test('60 to 70 does not damage another post; 0 to 60 with no candidate has no substitute punishment', () => {
  const w = fixture(5, 11, 60);
  w.outposts[7] = { k: 7, kind: 'mine', house: 'self', supply: 100 };
  pay(w, { timber: 150 });
  clock(w);
  assert.equal(tributeView(w).damage, null);
  refuse(w);
  assert.equal(w.tribute.anger, 70);
  assert.equal(w.outposts[7].damaged, undefined);
  const bare = fixture();
  clock(bare, 12);
  const { stock, accounts } = structuredClone(bare.houses.self);
  refuse(bare);
  assert.equal(bare.tribute.anger, 60);
  assert.equal(bare.tribute.saga[0].damage, null);
  assert.deepEqual(bare.houses.self.stock, stock);
  assert.deepEqual(bare.houses.self.accounts, accounts);
  assert.equal(Object.keys(bare.cities).length, 1);
});

for (const auto of [false, true]) {
  test('a real mine breaks after winter and is repaired ' + (auto ? 'on the next turn' : 'manually'), () => {
    const w = createSoloWorld(571);
    const house = w.houses.solo;
    const city = house.capital;
    const k = tile(col(city) + 1, row(city));
    soloOrder(w, { action: 'develop', kind: 'mine', k, city });
    if (auto) soloOrder(w, { action: 'automation', city, priority: 'balanced',
      workers: false, reserve: 0, budget: 5, repairs: true, garrison: false });
    for (let i = 0; i < 12; i++) soloAdvance(w);
    const before = { ...house.stock };
    const income = resourceForecast(w, house).production.iron;
    assert.equal(tributeView(w).damage.k, k);
    refuse(w);
    assert.deepEqual(house.stock, before);
    assert.equal(w.outposts[k].damaged, true);
    assert.equal(resourceForecast(w, house).production.iron, income - 2.5);
    const projected = tributeView(w).forecast.stock;
    soloAdvance(w);
    if (!auto) {
      assert.equal(w.outposts[k].damaged, true);
      soloOrder(w, { action: 'repair-post', k });
    }
    assert.equal(w.outposts[k].damaged, false);
    assert.equal(house.stock.timber, projected.timber - 12);
    assert.equal(house.stock.stone, projected.stone - 8);
    assert.equal(house.stock.silver, projected.silver - 5);
    assert.equal(resourceForecast(w, house).production.iron, income);
  });
}

test('one use of each Norn for the whole saga, one thread per bill and no refunds', () => {
  const w = fixture(5, 11, 20);
  pay(w, { timber: 120 });
  clock(w);
  const stock = { ...w.houses.self.stock };
  assert.equal(tributeView(w).skuld.angerAfter, 10);
  for (const invalid of ['unknown', null, ['skuld'], { thread: 'skuld' }]) {
    unchanged(w, () => thread(w, invalid));
  }
  thread(w, 'skuld');
  const first = w.tribute.saga[0];
  assert.equal(first.original, '180');
  assert.equal(first.target, '90');
  assert.equal(first.paid, '90');
  assert.equal(first.spent.timber, 120);
  assert.deepEqual(w.houses.self.stock, stock);
  assert.deepEqual(first.next.map(r => r.target), ['46', '114', '182']);
  assert.equal(w.tribute.anger, 10);
  clock(w, 12);
  unchanged(w, () => thread(w, 'skuld'));
  pay(w, { stone: 1 });
  thread(w, 'urd');
  assert.equal(w.tribute.anger, 10);
  assert.equal(w.houses.self.stock.stone, 99);
  assert.equal(w.tribute.saga[1].result, 'pardoned');
  clock(w, 12);
  unchanged(w, () => thread(w, 'urd'));
  thread(w, 'verdandi');
  assert.deepEqual(w.tribute.threads, []);
  clock(w, 3);
  unchanged(w, () => thread(w, 'verdandi'));
  refuse(w);
  assert.deepEqual(w.tribute.threads, []);
  assert.equal(w.tribute.turn, 3);
  assert.equal(w.tribute.anger, 70);
});

test('Skuld keeps partial payment, rounds half upwards and uses the new denominator for anger', () => {
  const w = fixture(11, 11);
  pay(w, { timber: 22 });
  clock(w);
  thread(w, 'skuld');
  assert.equal(w.tribute.bill.target, '44');
  assert.equal(w.tribute.bill.remaining, '22');
  assert.equal(tributeView(w).angerAfter, 30);
  unchanged(w, () => thread(w, 'verdandi'));
  const alternative = restored(w);
  pay(alternative, { timber: 22 });
  assert.equal(alternative.tribute.year, 12);
  assert.equal(alternative.tribute.saga[0].paid, '44');
  refuse(w);
  assert.equal(w.tribute.anger, 30);
  assert.equal(w.tribute.saga[0].next.length, 3);
});

test('Verdandi holds the previous account and uses only the calendar turns actually played', () => {
  for (const elapsed of [0, 1, 2, 3]) {
    const w = fixture(5, 11, 20);
    pay(w, { timber: 168 });
    clock(w);
    thread(w, 'verdandi');
    assert.equal(w.tribute.year, 6);
    assert.equal(w.tribute.winters, 4);
    assert.equal(tributeView(w).next.year, 6);
    assert.equal(tributeView(w).remainingTurns, 3);
    assert.equal(w.tribute.anger, 20);
    unchanged(w, () => command(w, 'pay', { year: 6, amounts: { iron: 1 } }));
    clock(w, elapsed);
    assert.equal(w.tribute.phase, elapsed === 3 ? 'due' : 'deferred');
    unchanged(w, () => thread(w, 'urd'));
    if (elapsed < 3) unchanged(w, () => refuse(w));
    pay(w, { iron: 4 });
    assert.equal(w.tribute.anger, 10);
    assert.equal(w.tribute.bill.year, 6);
    assert.equal(w.tribute.turn, elapsed);
    assert.equal(w.tribute.winters, 5);
    assert.equal(tributeView(w).remainingTurns, 12 - elapsed);
    clock(w, 12 - elapsed);
    assert.equal(w.tick, 72);
    assert.equal(w.tribute.phase, 'due');
  }
});

test('99→100; no extra time for a rescue after Verdandi, and no second penalty on rescue', () => {
  for (const extension of ['none', 'verdandi', 'skuld']) {
    for (const elapsed of [0, 1, 2, 3]) {
      const w = fixture(5, 11, 99);
      pay(w, { timber: extension === 'skuld' ? 89 : 179 });
      clock(w);
      if (extension !== 'none') thread(w, extension);
      if (extension === 'verdandi') clock(w, 3);
      assert.equal(tributeView(w).angerAfter, 100);
      refuse(w);
      assert.equal(w.tribute.phase, 'rescue');
      assert.equal(w.tribute.anger, 100);
      assert.equal(w.tribute.winters, 4);
      unchanged(w, () => refuse(w));
      unchanged(w, () => thread(w, 'urd'));
      clock(w, elapsed);
      assert.equal(w.tribute.phase, elapsed === 3 ? 'last' : 'rescue');
      assert.equal(tributeView(w).remainingTurns, 3 - elapsed);
      unchanged(w, () => thread(w, 'urd'));
      if (elapsed === 3) unchanged(w, () => afterSoloTurn(w));
      const reload = restored(w);
      pay(reload, { timber: 1 });
      assert.equal(reload.tribute.winters, 5);
      assert.equal(reload.tribute.anger, 60);
      assert.equal(reload.tribute.saga[0].result, 'rescued');
      const used = elapsed + (extension === 'verdandi' ? 3 : 0);
      assert.equal(tributeView(reload).remainingTurns, 12 - used);
      clock(reload, 12 - used);
      assert.equal(reload.tick, 72);
    }
  }
});

test('Ragnarök can end by pardon, accepted penalty, deferred rescue, or loss; victory waits for settlement', () => {
  const w = fixture(25, 11);
  clock(w);
  const pardon = restored(w);
  thread(pardon, 'urd');
  assert.equal(pardon.tribute.phase, 'milestone');
  assert.equal(pardon.tribute.saga[0].result, 'pardoned');
  const penalty = restored(w);
  refuse(penalty);
  assert.equal(penalty.tribute.phase, 'milestone');
  assert.equal(penalty.tribute.saga[0].result, 'refused');
  assert.equal(penalty.tribute.anger, 60);
  w.tribute.anger = 70;
  thread(w, 'verdandi');
  clock(w, 3);
  refuse(w);
  assert.equal(w.tribute.winters, 24);
  unchanged(w, () => command(w, 'win'));
  clock(w, 3);
  const defeat = restored(w);
  refuse(defeat);
  assert.equal(defeat.tribute.phase, 'lost');
  assert.equal(defeat.tribute.saga[0].ragnarok, false);
  for (const n of [1000, 1000, 346]) {
    w.houses.self.stock.timber = n;
    pay(w, { timber: n });
  }
  assert.equal(w.tribute.saga[0].result, 'rescued');
  assert.equal(w.tribute.winters, 25);
  assert.equal(w.tribute.phase, 'milestone');
  command(w, 'continue');
  assert.equal(w.tribute.turn, 6);
  assert.equal(w.tribute.bill.year, 26);
  assert.equal(tributeView(w).remainingTurns, 6);
  const repeat = fixture(50, 11);
  clock(repeat);
  thread(repeat, 'urd');
  assert.equal(repeat.tribute.phase, 'milestone');
  command(repeat, 'continue');
  assert.equal(repeat.tribute.year, 51);
  assert.equal(repeat.tribute.bill.target, tributeRequirement(51).target);
});

test('defeat on the 15th bill records exactly 14 winters and subtracts usable stock once', () => {
  const w = fixture(15, 11, 99);
  clock(w);
  refuse(w);
  clock(w, 3);
  Object.assign(w.houses.self.stock, { provisions: 5.99, silver: 4.99 });
  pay(w, { silver: 1 });
  refuse(w);
  const t = tributeView(restored(w));
  assert.equal(t.year, 16);
  assert.equal(t.bill.year, 15);
  assert.equal(t.winters, 14);
  assert.equal(t.phase, 'lost');
  assert.equal(t.saga[0].result, 'lost');
  assert.equal(t.saga[0].shortage, '640');
  assert.equal(t.shortage, '640');
  assert.equal(t.anger, 100);
  unchanged(w, () => pay(w, { silver: 1 }));
  unchanged(w, () => refuse(w));
  unchanged(w, () => thread(w, 'urd'));
});

test('no payments: a real 27-turn game and explicit refusal despite having enough stock', () => {
  let w = createSoloWorld(571);
  for (let i = 1; i <= 27; i++) {
    w = restored(w);
    assert.equal(canAdvance(w), true);
    soloAdvance(w);
    assert.equal(w.tick, i);
    assert.equal(w.pulse, i * 12);
    if (i === 12 || i === 24) {
      assert.equal(w.tribute.phase, 'due');
      unchanged(w, () => soloAdvance(w));
      refuse(w);
      assert.equal(w.tribute.anger, i === 12 ? 60 : 100);
    }
  }
  assert.equal(w.tribute.phase, 'last');
  assert.equal(w.tribute.winters, 1);
  unchanged(w, () => soloAdvance(w));
  const saved = restored(w);
  pay(saved, { silver: 30 });
  assert.equal(saved.tribute.anger, 60);
  assert.equal(saved.tribute.turn, 3);
  assert.equal(saved.tribute.bill.year, 3);
  assert.equal(tributeView(saved).remainingTurns, 9);
  refuse(w);
  const final = tributeView(restored(w));
  assert.equal(final.anger, 100);
  assert.equal(final.winters, 1);
  assert.equal(final.phase, 'lost');
  assert.equal(final.saga[1].result, 'declined');
  assert.equal(final.saga[1].shortage, '0');
  unchanged(w, () => soloAdvance(w));
  unchanged(w, () => refuse(w));
});

test('income of the very last turn is available before defeat, even after a restart', () => {
  const w = fixture(5, 11, 99);
  pay(w, { timber: 168 });
  clock(w);
  refuse(w);
  clock(w, 2);
  Object.assign(w.houses.self.stock, { timber: 0, iron: 0 });
  assert.equal(tributeView(w).shortage, '12');
  kingdomTick(w);
  afterSoloTurn(w);
  assert.equal(w.tribute.phase, 'last');
  assert.equal(tributeView(w).shortage, '0');
  const saved = restored(w);
  pay(saved, { timber: 6, iron: 2 });
  assert.equal(saved.tribute.winters, 5);
  assert.equal(saved.tribute.anger, 60);
  assert.equal(tributeView(saved).remainingTurns, 9);
});
