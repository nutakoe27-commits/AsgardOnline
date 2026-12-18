import { operating, outposts, payMaterials, storeIncome } from './kingdom-economy.mjs';
import { ownedOutposts } from './kingdom-index.mjs';
import { gods, soloCalendar } from './kingdom-season.mjs';
import { repairQuote } from './kingdom-automation.mjs';
import { releaseReturns } from './solo-market.mjs';
import { capacityOf, kingdomEvent, resourceForecast } from './kingdom-engine.mjs';

// All amounts of *credit* cross the JSON boundary as decimal strings. Physical
// stocks, costs and fractions keep the same representation as Midgard itself.
const balance = {
  version: 1,
  targets: [24, 60, 96, 132, 180], numerator: 19n, denominator: 10n,
  cycle: [
    ['freyr', 'provisions', 'timber'], ['odin', 'silver', 'timber'],
    ['freyja', 'provisions', 'silver'], ['njord', 'stone', 'timber'],
    ['thor', 'iron', 'timber'], ['loki', 'stone', 'iron'],
  ],
  // Units of material per indivisible pack, then credit per pack.
  rates: { provisions: [2, 1], timber: [1, 1], stone: [1, 2], silver: [1, 2], iron: [1, 3] },
  ...soloCalendar, extension: 3, anger: 60, relief: 10, cap: 100, damage: 60,
};

export function tributeRate(material) {
  const [pack, credit] = balance.rates[material];
  return { pack, credit };
}

const minimum = (a, b) => a < b ? a : b;
const ceil = (n, d) => (n + d - 1n) / d;
const need = (ok, reason) => { if (!ok) throw Error(reason); };
const record = (input) => input !== null && typeof input === 'object' && !Array.isArray(input) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(input));
const player = (world) => world.houses[world.solo.player];
const closed = (phase) => ['lost', 'won', 'milestone'].includes(phase);
const saving = (phase) => phase === 'last' || phase === 'rescue';

export function tributeRequirement(year) {
  need(Number.isSafeInteger(year) && year > 0, 'Некорректный год дани.');
  const { targets, numerator, denominator, cycle } = balance;
  const step = BigInt(Math.floor((year - 1) / targets.length));
  const price = BigInt(targets[(year - 1) % targets.length]) * numerator ** step;
  const scale = denominator ** step;
  const target = String((price + scale / 2n) / scale);
  const [deity, ...materials] = cycle[(year - 1) % cycle.length];
  return { year, deity, god: gods[deity].label, materials, original: target, target };
}

export function tributeEquivalent(material, points) {
  const [pack, credit] = balance.rates[material];
  return String(ceil(BigInt(points), BigInt(credit)) * BigInt(pack));
}

function newBill(year) {
  const requirement = tributeRequirement(year);
  return { ...requirement, paid: '0', remaining: requirement.target, thread: null, spent: {}, lost: '0' };
}

export function initTribute(world) {
  need(world.solo?.player && player(world) && !world.tribute, 'Нельзя открыть новый счёт дани.');
  world.tribute = {
    version: 1, balance: balance.version, year: 1, turn: 0, phase: 'playing', bill: newBill(1),
    anger: 0, winters: 0, threads: ['verdandi', 'skuld', 'urd'], saga: [],
  };
}

function state(world) {
  const t = world.tribute;
  need(t?.version === 1 && t.balance === balance.version, 'Неизвестная версия правил дани.');
  return t;
}

export function canAdvance(world) {
  return ['playing', 'deferred', 'rescue'].includes(state(world).phase);
}

// Trade already takes its reserves out of the shared warehouse. Use just the
// free balance, rounded down to a whole number of packs for each material.
function coverage(bill, stock) {
  let available = 0n;
  for (const key of bill.materials) {
    const [pack, credit] = balance.rates[key];
    available += BigInt(Math.floor(stock[key] / pack)) * BigInt(credit);
  }
  const rest = BigInt(bill.remaining);
  return { available: String(available), shortage: String(rest - minimum(rest, available)) };
}

function damageTarget(world) {
  let best;
  for (const post of ownedOutposts(world, world.solo.player)) {
    const base = outposts[post.kind];
    if (!base?.yield || post.damaged || !operating(post)) continue;
    // ownedOutposts is ordered by ascending hex, including after a reload.
    if (!best || base.yield > outposts[best.kind].yield) best = post;
  }
  return best ? { k: best.k, label: outposts[best.kind].label, cost: repairQuote() } : null;
}

function consequences(t, bill, candidate) {
  const { anger, phase } = t;
  const rest = BigInt(bill.remaining);
  const increase = Number(ceil(BigInt(balance.anger) * rest, BigInt(bill.target)));
  let angerAfter;
  if (closed(phase)) angerAfter = anger;
  else if (saving(phase)) angerAfter = rest ? balance.cap : balance.damage;
  else angerAfter = rest ? Math.min(balance.cap, anger + increase) : Math.max(0, anger - balance.relief);
  return { angerAfter, damage: anger < balance.damage && angerAfter >= balance.damage ? candidate : null };
}

function cutBill(bill) {
  const target = ceil(BigInt(bill.original), 2n);
  const paid = minimum(target, BigInt(bill.paid));
  return { ...bill, target: String(target), paid: String(paid), remaining: String(target - paid), thread: 'skuld' };
}
const visions = (year) => [1, 2, 3].map((delta) => tributeRequirement(year + delta));

export function tributeView(world) {
  const t = state(world);
  const { bill } = t;
  const house = player(world);
  const stock = { ...house.stock };
  const remainingTurns = canAdvance(world) ? (t.deadline ?? balance.turns) - t.turn : 0;
  const damage = consequences(t, bill, damageTarget(world));
  const cut = cutBill(bill);
  const { capacity, production, consumption } = resourceForecast(world, house);
  // Conditional next harvest only. No assumptions about future worker changes,
  // offers, conflicts or arrivals that can still be interrupted.
  const after = storeIncome(stock, capacity, { production, consumption,preserve:!!house.research });
  const extended = t.phase==='due' && !bill.thread && t.threads.includes('verdandi');
  const horizon = remainingTurns || (extended || (t.phase==='due' && damage.angerAfter===100) ? balance.extension : 0);
  let projected = stock;
  for (let step=0; step<horizon; step++) {
    const flow = step ? resourceForecast({...world,tick:world.tick+step},house) : {production,consumption,preserve:!!house.research};
    projected = storeIncome(projected,flow.capacity || capacity,flow);
  }
  const incoming=[];
  for (const [id,l] of Object.entries(world.north?.players?.[house.id]?.contacts || {})) {
    const d=l.contract || l.route;
    if (d && d.due<=world.tick+horizon && d.reserve) incoming.push({partner:world.north.clans[id].name,
      due:d.due,give:d.give,take:d.take,qty:l.route?0:d.qty,back:d.back});
  }
  return {
    ...(world.bazaar && {returns:{...world.bazaar.returns}}),
    outlook:{extended,horizon,projected,incoming,...coverage(bill,projected)},
    ...t, remainingTurns, canAdvance: canAdvance(world), stock, glory: house.accounts.glory,
    next: tributeRequirement(bill.year + 1), ...coverage(bill, stock), ...damage,
    foodNeed: consumption.provisions,
    forecast: { capacity, production, consumption, stock: after, ...coverage(bill, after) },
    skuld: { ...cut, ...consequences(t, cut, damage.damage), next: visions(bill.year) },
  };
}

// Shared by the live preview and the authoritative check. No mutation until
// the entire combination and the current bill have been checked.
function quote(t, amounts) {
  const { bill, stock } = t;
  need(!closed(t.phase) && bill.remaining !== '0', 'Дань за этот год уже закрыта.');
  need(record(amounts), 'Выберите материалы.');
  const cost = Object.create(null);
  let value = 0n;
  let smallest;
  for (const [material, n] of Object.entries(amounts)) {
    need(bill.materials.includes(material), 'Этот материал сейчас не принимается.');
    const [pack, credit] = balance.rates[material];
    need(Number.isSafeInteger(n) && n >= 0, 'Выберите целое количество материалов.');
    need(n % pack === 0, 'Провизию принимают парами.');
    if (!n) continue;
    cost[material] = n;
    value += BigInt(n / pack) * BigInt(credit);
    smallest = minimum(smallest ?? credit, credit);
  }
  need(value > 0n, 'Укажите размер взноса.');
  const rest = BigInt(bill.remaining);
  need(value - BigInt(smallest) < rest, 'Уменьшите взнос. Хватит меньшего количества.');
  const credited = minimum(rest, value);
  const paid = String(BigInt(bill.paid) + credited);
  const remaining = String(rest - credited);
  const after = { ...stock };
  payMaterials(after, cost);
  if (t.returns) releaseReturns(after,{...t.returns},t.forecast.capacity);
  const updated = { ...bill, paid, remaining };
  return { stock: after, paid, remaining, loss: String(value - credited), error: null,
    ...coverage(updated, after), ...consequences(t, updated, t.damage) };
}

export function tributePayment(t, amounts) {
  try { return quote(t, amounts); }
  catch (error) { return { error: error.message }; }
}

// At most three residues per resource. Prices and outstanding debts can
// outgrow safe integers, while quantities spent must remain safe integers.
export function fitTribute(t, first = t.bill.materials[0], limit = Infinity) {
  const second = t.bill.materials.find(k => k !== first);
  const [p,a] = balance.rates[first], [q,b] = balance.rates[second];
  const rest = BigInt(t.bill.remaining);
  const packs = (qty,size) => BigInt(Math.floor(Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,qty))/size));
  const xMax = minimum(packs(Math.min(limit,t.stock[first]),p), ceil(rest,BigInt(a)));
  const yMax = packs(t.stock[second],q);
  let best = { [first]:0, [second]:0 }, error = rest*4n + 10n;
  for (let x=xMax; x>=0n && xMax-x<=BigInt(b); x--) {
    const left = rest - x*BigInt(a);
    const y = left<=0n ? 0n : minimum(yMax, ceil(left,BigInt(b)));
    const candidate = { [first]:Number(x)*p, [second]:Number(y)*q };
    const result = tributePayment(t,candidate);
    if (result.error) continue;
    const score = BigInt(result.remaining)*4n + BigInt(result.loss);
    if (score<error) { best=candidate; error=score; }
  }
  return best;
}

function announce(world, text, k = player(world).capital) {
  kingdomEvent(world, player(world), 'tribute', text, k);
}

// A deferred bill runs on the following year's calendar. It never grants
// extra turns, even when a last chance follows a Verdandi extension.
function nextCalendar(t) {
  if (t.year === t.bill.year) {
    t.year++;
    t.turn = 0;
  }
}

function openYear(t) {
  nextCalendar(t);
  t.phase = 'playing';
  t.bill = newBill(t.year);
}

function grant(world, phase) {
  const t = world.tribute;
  nextCalendar(t);
  t.deadline = t.turn + balance.extension;
  t.phase = phase;
  announce(world, phase === 'deferred' ? 'Верданди дала ещё три хода на уплату дани.' :
    'Гнев достиг 100. Погасите долг за три хода, иначе сага завершится.');
}

function settle(world, result) {
  const t = world.tribute;
  const { bill } = t;
  const died = result === 'lost' || result === 'declined';
  const milestone = !died && bill.year % balance.milestone === 0;
  const { shortage } = coverage(bill, player(world).stock);
  const next = bill.thread === 'skuld' ? visions(bill.year) : [];
  t.saga.push({ ...bill, result, damage: bill.damage ?? null, next, shortage, anger: t.anger,
    ragnarok: milestone, glory: player(world).accounts.glory, tick: world.tick });
  delete t.deadline;
  const outcomes = {
    paid: 'Дань внесена', rescued: 'Долг погашен в последний срок', refused: 'Кара принята',
    pardoned: 'Урд простила остаток', lost: 'Не хватило дани · ' + shortage,
    declined: 'Отказ от выплаты при достаточном запасе',
  };
  announce(world, 'Год ' + bill.year + ' · ' + outcomes[result] + '. Гнев ' + t.anger + '.' +
    (milestone ? ' Рагнарёк пережит.' : ''));
  if (died) {
    t.phase = 'lost';
    return;
  }
  t.winters++;
  if (milestone) t.phase = 'milestone';
  else openYear(t);
}

function paid(world) {
  const t = world.tribute;
  const rescued = saving(t.phase);
  t.anger = consequences(t, t.bill, null).angerAfter;
  settle(world, rescued ? 'rescued' : 'paid');
}

export function afterSoloTurn(world) {
  const t = state(world);
  need(canAdvance(world), 'Сначала завершите расчёт дани.');
  need(world.tick === (t.year - 1) * balance.turns + t.turn + 1, 'Ход уже учтён или ещё не исполнен.');
  t.turn++;
  if (t.turn !== (t.deadline ?? balance.turns)) return;
  if (t.bill.remaining === '0') return paid(world);
  t.phase = saving(t.phase) ? 'last' : 'due';
  delete t.deadline;
  announce(world, t.phase === 'last' ? 'Последний срок истёк. Погасите долг или завершите сагу.' :
    'Время расчёта. Осталось внести ' + t.bill.remaining + ' к дани.');
}

function pay(world, amounts) {
  const t = world.tribute;
  const { bill } = t;
  const house = player(world);
  const payment = quote({ ...t, stock: house.stock }, amounts);
  if (world.bazaar) releaseReturns(payment.stock,world.bazaar.returns,capacityOf(world,house));
  house.stock = payment.stock;
  for (const [material, n] of Object.entries(amounts)) {
    if (n) bill.spent[material] = (bill.spent[material] ?? 0) + n;
  }
  bill.paid = payment.paid;
  bill.remaining = payment.remaining;
  bill.lost = payment.loss;
  if (bill.remaining === '0' && t.phase !== 'playing') paid(world);
}

function thread(world, key) {
  const t = world.tribute;
  const { bill } = t;
  need(t.phase === 'due' && !bill.thread && t.threads.includes(key),
    'Эту нить судьбы сейчас нельзя использовать.');
  bill.thread = key;
  t.threads = t.threads.filter((other) => other !== key);
  if (key === 'verdandi') return grant(world, 'deferred');
  if (key === 'urd') return settle(world, 'pardoned');
  t.bill = cutBill(bill);
  const future = visions(bill.year).map((r) => r.god + ' · ' + r.target).join(', ');
  announce(world, 'Скульд уменьшила дань до ' + t.bill.target + '. Следующие три требования — ' + future + '.');
  if (t.bill.remaining === '0') paid(world);
}

function refuse(world) {
  const t = world.tribute;
  const { bill, phase } = t;
  if (phase === 'last') {
    const { shortage } = coverage(bill, player(world).stock);
    return settle(world, shortage === '0' ? 'declined' : 'lost');
  }
  need(phase === 'due', 'Отказ возможен только в срок расчёта.');
  const { angerAfter, damage } = consequences(t, bill, damageTarget(world));
  t.anger = angerAfter;
  if (damage) {
    const { k, label, cost } = damage;
    world.outposts[k].damaged = true;
    bill.damage = damage;
    announce(world, 'Повреждён аванпост «' + label + '». Ремонт — ' + cost.timber +
      ' древесины, ' + cost.stone + ' камня, ' + cost.silver + ' серебра.', k);
  }
  if (t.anger === balance.cap) return grant(world, 'rescue');
  settle(world, 'refused');
}

export function tributeCommand(world, command) {
  const t = state(world);
  need(record(command) && command.type === 'tribute' && command.year === t.bill.year, 'Требование изменилось. Проверьте год дани.');
  const { action } = command;
  const allowed = ['year', 'action', 'type'];
  if (action === 'pay') allowed.push('amounts');
  if (action === 'thread') allowed.push('thread');
  need(Object.keys(command).every((key) => allowed.includes(key)), 'Лишние параметры дани.');
  if (action === 'pay') return pay(world, command.amounts);
  if (action === 'refuse') return refuse(world);
  if (action === 'thread') return thread(world, command.thread);
  need(t.phase === 'milestone' && (action === 'continue' || action === 'win'), 'Такое решение сейчас недоступно.');
  if (action === 'continue') openYear(t);
  else t.phase = 'won';
}
