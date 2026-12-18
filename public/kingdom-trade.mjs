import { companiesAt, ownedCities, ownedCompanies, ownedOutposts } from './kingdom-index.mjs';
import { distance, hash, water } from './league-map.mjs';
import { atlasRoute, ground } from './kingdom-map.mjs';
import { canPay, materials, operating, payMaterials } from './kingdom-economy.mjs';
import { aiBook, bazaarOrder, clearBazaar } from './solo-market.mjs';
import { knows, canSignTradeRoutes, commemorate, follows, practise } from './kingdom-progress.mjs';
import { blessing, gainRegard } from './kingdom-season.mjs';
import { pactWith } from './kingdom-pacts.mjs';
import { matchHostile, matchPolicy } from './kingdom-match.mjs';
import { arrivalProtected, arrivalTradeRestriction, pvpProtection, requireUnprotectedPvP } from './kingdom-protection.mjs';

const exchange = (world) => world.trade ??= { offers: {}, contracts: {}, prices: {} };
const historyLimit = 96;
const pair = (a, b) => [a, b].sort().join('/');
const need = (condition, message) => { if (!condition) throw Error(message); };
const tradable = (key) => typeof key === 'string' && key !== 'silver' && Object.hasOwn(materials, key);
const volume = (amount) => Number.isSafeInteger(amount) && amount >= 1 && amount <= 500;
const own = (set, key) => typeof key === 'string' && Object.hasOwn(set, key) ? set[key] : null;
const market = (world, house) => (!world.solo || knows(house,'logistics')) && ownedCities(world, house.id).some((city) =>
  !city.occupiedBy && city.buildings.includes('market'));
const vessels = (world, house) => ownedCities(world, house.id).some((city) =>
  !city.occupiedBy && city.buildings.includes('shipyard')) ||
  ownedOutposts(world, house.id).some((post) => !post.occupiedBy && post.kind === 'harbor' && post.supply > 25);

const fairs = [
  { material: 'provisions', amount: 40, price: 65 },
  { material: 'timber', amount: 30, price: 70 },
  { material: 'stone', amount: 25, price: 80 },
  { material: 'iron', amount: 20, price: 90 },
];

function traders(world, house) {
  const hour = world.tick % 24;
  if (hour < 4 || hour >= 10) return null;
  const day = Math.floor(world.tick / 24);
  const offer = fairs[hash(day, world.seed, 426) % fairs.length];
  return { ...offer, day, until: day * 24 + 10, bought: house.fairDay === day };
}

function hostile(world, a, b) {
  return a !== b && (a === 'raiders' || b === 'raiders' ||
    (!pvpProtection(world, a, b) && (matchHostile(world, a, b) ?? world.wars?.[pair(a, b)] === true)));
}

function allied(world, a, b) {
  const pact = pactWith(world, a, b);
  return a === b || (pact?.type === 'alliance' && pact.accepted);
}

function canEscort(world, deal, actor) {
  return !arrivalProtected(world, actor) && (allied(world, actor, deal.seller) || allied(world, actor, deal.buyer));
}

function activeEscort(world, deal, plot = deal.cargo?.k) {
  const company = world.companies[deal.escort];
  if (plot !== undefined && company?.supply && canEscort(world, deal, company.house) && distance(company.k, plot) <= 1)
    return company;
  return null;
}

function enemyHold(world, k, house) {
  const plot = world.cities[k] || world.outposts[k];
  return plot && hostile(world, house.id, plot.occupiedBy ?? plot.house);
}

function exchangeRoom(house, cap, key, amount) {
  return (house.stock[key] || 0) + amount <= cap[key];
}

function mark(world, house, text, k, kind = 'trade') {
  house.events.unshift({ id: ++world.serial, tick: world.tick, kind, text, k });
  if (house.events.length > 100) house.events.pop();
}

function contact(world, a, b) {
  return a.id !== b.id && a.seen[b.capital] &&
    world.cities[b.capital]?.house === b.id && !hostile(world, a.id, b.id);
}

function filled(world, a, b, scope, keys) {
  const text = 'Доставлена поставка: ' + keys.map((key) => materials[key].toLowerCase()).join(' и ') + '.';
  for (const [house, partner] of [[a, b], [b, a]]) {
    mark(world, house, text, house.capital);
    if (commemorate(house, world.tick, 'trade-' + scope + '-' + partner.id,
      'Первая поставка с домом «' + world.cities[partner.capital].name + '»', 9, house.capital)) {
      practise(house, 'tradeContracts');
      gainRegard(house, 'njord', 2);
    }
  }
}

function recordActivity(world, house, key, amount) {
  const totals = house.tradeTotals ??= { earned: 0, spent: 0, shipments: 0, deals: 0 };
  totals[key] += amount;
  const activity = house.tradeActivity ??= [];
  let latest = activity.at(-1);
  if (latest?.tick !== world.tick) {
    latest = { tick: world.tick, earned: 0, spent: 0, shipments: 0, deals: 0 };
    activity.push(latest);
    if (activity.length > historyLimit) activity.shift();
  }
  latest[key] += amount;
}

function recordSale(world, state, seller, buyer, material, amount, price) {
  const previous = state.prices[material];
  const quote = price / amount;
  state.prices[material] = Math.round((previous ? previous * .7 + quote * .3 : quote) * 100) / 100;
  const history = (state.history ??= {})[material] ??= [];
  let latest = history.at(-1);
  if (latest?.tick !== world.tick) {
    latest = { tick: world.tick, amount: 0, price: 0 };
    history.push(latest);
    if (history.length > historyLimit) history.shift();
  }
  latest.amount += amount;
  latest.price += price;
  recordActivity(world, seller, 'earned', price);
  recordActivity(world, buyer, 'spent', price);
  for (const party of [seller, buyer]) recordActivity(world, party, 'deals', 1);
  filled(world, seller, buyer, 'market', [material, 'silver']);
}

export function marketView(world, actor, visible = () => false, includeAnalytics = true) {
  const state = world.trade;
  const house = world.houses[actor];
  const ai = world.solo && aiBook(world,house);
  return {
    ...ai,
    open: market(world, house), fair: traders(world, house),
    arrivalTradeRestriction: arrivalTradeRestriction(world, house),
    offers: Object.values(state?.offers ?? {}).map(({ seller, ...offer }) => ({
      ...offer, own: seller === actor, seller: world.cities[world.houses[seller].capital]?.name,
      hostile: hostile(world, actor, seller),
    })).concat(ai?.offers || []),
    bids: Object.values(state?.bids ?? {}).map(({ buyer, ...bid }) => ({
      ...bid, own: buyer === actor, buyer: world.cities[world.houses[buyer].capital]?.name,
      hostile: hostile(world, actor, buyer),
    })).concat(ai?.bids || []),
    contracts: Object.values(state?.contracts ?? {}).filter((deal) => deal.seller === actor || deal.buyer === actor)
      .map((deal) => ({ ...deal, mine: deal.seller === actor })),
    caravans: Object.values(state?.contracts ?? {}).filter((deal) => deal.cargo &&
      (deal.seller === actor || deal.buyer === actor || visible(deal.cargo.k)))
      .map((deal) => ({ id: deal.id, k: deal.cargo.k, kind: deal.state, hostile: hostile(world, actor, deal.seller),
        escortable: canEscort(world, deal, actor), escorted: Boolean(activeEscort(world, deal)),
        escort: world.companies[deal.escort]?.house === actor ? deal.escort : undefined })),
    prices: { ...state?.prices },
    ...(includeAnalytics && { history: state?.history ?? {}, activity: house.tradeActivity ?? [] }),
  };
}

export function affordableOffers(world, house, material, headroom) {
  if (!market(world, house) || arrivalTradeRestriction(world, house)) return [];
  if (world.solo) return aiBook(world,house).offers.filter(o=>o.material===material && o.amount<=headroom)
    .sort((a,b)=>a.price/a.amount-b.price/b.amount);
  return Object.values(world.trade?.offers ?? {}).filter((offer) => offer.seller !== house.id &&
    offer.material === material && offer.amount <= headroom && !hostile(world, house.id, offer.seller) &&
    !arrivalTradeRestriction(world, world.houses[offer.seller]))
    .sort((a, b) => a.price / a.amount - b.price / b.amount);
}

export const commerceActions = new Set(['sell', 'buy', 'buy-fair', 'withdraw-offer', 'bid', 'fill-bid', 'withdraw-bid',
  'offer-deal', 'accept-deal', 'cancel-deal', 'pause-deal', 'resume-deal', 'escort', 'intercept']);
const playerTransfers = new Set(['sell', 'buy', 'bid', 'fill-bid', 'offer-deal', 'accept-deal', 'resume-deal']);

function requirePlayerTrade(world, house) {
  const reason = arrivalTradeRestriction(world, house);
  if (reason) throw Error(reason);
}

export function commerceOrder(world, house, command, capacity) {
  const { action, material, amount, price, id } = command;
  if (playerTransfers.has(action)) requirePlayerTrade(world, house);
  const state = exchange(world);
  if (world.solo && bazaarOrder(world,house,command,capacity(house),recordActivity,market(world,house))) return;
  if (action === 'buy-fair') {
    const offer = traders(world, house);
    need(offer && market(world, house) && !offer.bought && command.day === offer.day,
      'Предложение странников закончилось или уже использовано.');
    need(exchangeRoom(house, capacity(house), offer.material, offer.amount), 'В хранилище нет места для этого объёма.');
    payMaterials(house.stock, { silver: offer.price });
    house.stock[offer.material] += offer.amount;
    house.fairDay = offer.day;
    recordActivity(world, house, 'spent', offer.price);
    recordActivity(world, house, 'deals', 1);
    mark(world, house, 'Странствующие торговцы доставили припасы на рынок.', house.capital);
    return;
  }
  if (action === 'sell') {
    need(market(world, house), 'Для торговли нужен работающий рынок.');
    need(tradable(material) && volume(amount) && Number.isSafeInteger(price) && price >= 1 && price <= 10000,
      'Укажите материал, количество и общую цену в серебре.');
    need(Object.values(state.offers).filter((offer) => offer.seller === house.id).length < 12,
      'У дома уже двенадцать предложений на рынке.');
    payMaterials(house.stock, { [material]: amount });
    const offer = 'offer-' + ++world.serial;
    state.offers[offer] = { id: offer, seller: house.id, material, amount, price, ...(world.solo && {until:world.tick+12}) };
    return;
  }
  if (action === 'buy' || action === 'withdraw-offer') {
    const offer = own(state.offers, id);
    need(offer, 'Предложение уже закрыто.');
    const seller = world.houses[offer.seller];
    const cap = capacity(house);
    need(exchangeRoom(house, cap, offer.material, offer.amount), 'В хранилище нет места для этого объёма.');
    if (action === 'withdraw-offer') need(offer.seller === house.id, 'Снять можно только своё предложение.');
    else {
      need(offer.seller !== house.id && market(world, house) && !hostile(world, seller.id, house.id),
        'Это предложение недоступно для покупки.');
      requirePlayerTrade(world, seller);
      need(exchangeRoom(seller, capacity(seller), 'silver', offer.price), 'Казна продавца заполнена.');
      payMaterials(house.stock, { silver: offer.price });
      seller.stock.silver += offer.price;
      recordSale(world, state, seller, house, offer.material, offer.amount, offer.price);
    }
    house.stock[offer.material] += offer.amount;
    delete state.offers[id];
    return;
  }
  if (action === 'bid') {
    need(market(world, house), 'Для торговли нужен работающий рынок.');
    need(tradable(material) && volume(amount) && Number.isSafeInteger(price) && price >= 1 && price <= 10000,
      'Укажите материал, количество и общую цену в серебре.');
    const bids = state.bids ??= {};
    need(Object.values(bids).filter((bid) => bid.buyer === house.id).length < 12,
      'У дома уже двенадцать заявок на покупку.');
    need(exchangeRoom(house, capacity(house), material, amount), 'В хранилище нет места для этого объёма.');
    payMaterials(house.stock, { silver: price });
    const bid = 'bid-' + ++world.serial;
    bids[bid] = { id: bid, buyer: house.id, material, amount, price, ...(world.solo && {until:world.tick+12}) };
    return;
  }
  if (action === 'fill-bid' || action === 'withdraw-bid') {
    const bid = own(state.bids ?? {}, id);
    need(bid, 'Заявка уже закрыта.');
    const buyer = world.houses[bid.buyer];
    need(exchangeRoom(house, capacity(house), 'silver', bid.price), 'В казне нет места для серебра.');
    if (action === 'withdraw-bid') need(bid.buyer === house.id, 'Снять можно только свою заявку.');
    else {
      need(bid.buyer !== house.id && market(world, house) && !hostile(world, buyer.id, house.id),
        'Эта заявка недоступна для продажи.');
      requirePlayerTrade(world, buyer);
      need(exchangeRoom(buyer, capacity(buyer), bid.material, bid.amount), 'Хранилище покупателя заполнено.');
      payMaterials(house.stock, { [bid.material]: bid.amount });
      buyer.stock[bid.material] += bid.amount;
      recordSale(world, state, house, buyer, bid.material, bid.amount, bid.price);
    }
    house.stock.silver += bid.price;
    delete state.bids[id];
    return;
  }
  if (action === 'offer-deal') {
    const buyer = own(world.houses, command.buyer);
    const wanted = command.wanted;
    const receiving = command.receiving;
    need(buyer && contact(world, house, buyer) && market(world, house), 'Для сделки нужен рынок и мирный контакт.');
    requirePlayerTrade(world, buyer);
    need(tradable(material) && typeof wanted === 'string' && Object.hasOwn(materials, wanted) &&
      wanted !== material && volume(amount) && volume(receiving),
      'Укажите два разных ресурса и объём каждой поставки.');
    need(!command.recurring || canSignTradeRoutes(house), 'Для регулярного маршрута нужны торговые договоры или караванная гильдия.');
    need(Object.values(state.contracts).filter((deal) => deal.seller === house.id).length < 8,
      'У дома уже восемь незакрытых договоров.');
    const key = 'deal-' + ++world.serial;
    state.contracts[key] = { id: key, seller: house.id, buyer: buyer.id, material, amount, wanted, receiving,
      recurring: command.recurring === true, state: 'offered', next: world.tick, delivered: 0 };
    return;
  }
  const deal = own(state.contracts, id);
  need(deal, 'Договор уже закрыт.');
  const sender = world.houses[deal.seller];
  const receiver = world.houses[deal.buyer];
  if (action === 'pause-deal' || action === 'resume-deal') {
    need(deal.seller === house.id || deal.buyer === house.id, 'Маршрутом управляют только его участники.');
    need(deal.recurring && deal.state !== 'offered', 'Приостановка доступна для принятого регулярного маршрута.');
    if (action === 'pause-deal') deal.paused = true;
    else {
      requirePlayerTrade(world, sender);
      requirePlayerTrade(world, receiver);
      delete deal.paused;
    }
    return;
  }
  if (action === 'escort') {
    const unit = own(world.companies, command.unit);
    need(unit?.house === house.id, 'Выберите свою дружину для сопровождения.');
    if (deal.escort === unit.id) { delete deal.escort; return; }
    if (arrivalProtected(world, house)) throw Error('Клан под защитой. Дождитесь её окончания, чтобы сопровождать караваны.');
    need(deal.cargo && unit.supply && distance(unit.k, deal.cargo.k) <= 1 && canEscort(world, deal, house.id),
      'Для сопровождения нужна снабжённая дружина рядом со своим или союзным караваном.');
    need(!activeEscort(world, deal), 'Караван уже сопровождает другая дружина.');
    deal.escort = unit.id;
    return;
  }
  if (action === 'intercept') {
    const unit = own(world.companies, command.unit);
    if (deal.cargo && unit?.house === house.id && distance(unit.k, deal.cargo.k) <= 1) {
      requireUnprotectedPvP(world, house.id, deal.seller);
      requireUnprotectedPvP(world, house.id, deal.buyer);
    }
    need(deal.cargo && unit?.house === house.id && hostile(world, house.id, deal.seller) &&
      distance(unit.k, deal.cargo.k) <= 1 && !unit.loot, 'Эта дружина не может перехватить караван.');
    need(!activeEscort(world, deal), 'Караван под охраной. Сначала оттесните его сопровождение.');
    unit.loot = { [deal.material]: deal.amount };
    deal.cargo = null;
    deal.next = world.tick + 6;
    deal.state = 'intercepted';
    mark(world, sender, 'Караван перехвачен.', sender.capital);
    mark(world, house, 'Караван перехвачен. Верните добычу на свою землю.', unit.k);
    if (!deal.recurring) delete state.contracts[id];
    return;
  }
  if (action === 'accept-deal') {
    need(house.id === receiver.id && deal.state === 'offered' && !hostile(world, sender.id, receiver.id),
      'Принять может только адресат мирного договора.');
    requirePlayerTrade(world, sender);
    deal.state = 'waiting';
    return;
  }
  need(house.id === sender.id || house.id === receiver.id, 'Прекратить договор могут только его участники.');
  if (deal.cargo) {
    need(exchangeRoom(sender, capacity(sender), deal.material, deal.amount), 'Освободите место в хранилище отправителя.');
    sender.stock[deal.material] += deal.amount;
  }
  delete state.contracts[id];
}

function seaDanger(world, deal, house, from, to) {
  if (world.rules?.events === 'off' || !matchPolicy(world, 'mythology')) return false;
  if (!water(ground(to, world.seed, world.rules)) || blessing(world, house, 'njord')) return false;
  const phase = Math.floor(world.tick / 6);
  if (hash(to, world.seed, phase + 475) % (world.rules?.events === 'rare' ? 63 : 31) !== 0) return false;
  if (activeEscort(world, deal, to)?.kind === 'drakkar') return false;
  return !ownedCompanies(world, house.id).some((unit) => unit.kind === 'drakkar' && unit.supply &&
    distance(unit.k, from) <= 2 && distance(unit.k, to) <= 2);
}

function passage(world, deal, k, sender, capacity) {
  const post = world.outposts[k];
  if (!post || !['harbor', 'tradePost'].includes(post.kind) || !operating(post)) return true;
  const owner = world.houses[post.house];
  if (owner?.law !== 'tolls' || owner.id === deal.buyer || allied(world, owner.id, sender.id) ||
      deal.cargo.tolls?.includes(owner.id) || arrivalTradeRestriction(world, owner)) return true;
  if (!exchangeRoom(owner, capacity(owner), 'silver', 2)) return true;
  if (!canPay(sender.stock, { silver: 2 })) return false;
  payMaterials(sender.stock, { silver: 2 });
  owner.stock.silver += 2;
  (deal.cargo.tolls ??= []).push(owner.id);
  mark(world, sender, 'Оплачено право прохода каравана · 2 серебра.', k);
  mark(world, owner, 'С каравана получена пошлина · 2 серебра.', k);
  return true;
}

export function settleSoloMarket(w,h,cap) {
  clearBazaar(w,h,cap,recordActivity,market(w,h));
}

export function tickTrade(world, capacity) {
  for (const deal of Object.values(world.trade?.contracts ?? {})) {
    if (deal.state === 'offered' && deal.buyer === world.trainingTrader) {
      const partner = world.houses[deal.buyer];
      const rates = { provisions: 1, timber: 2, stone: 3, iron: 5, silver: 1 };
      if (deal.amount * rates[deal.material] >= deal.receiving * rates[deal.wanted] &&
          partner.stock[deal.wanted] >= deal.receiving && !hostile(world, deal.seller, deal.buyer)) {
        deal.state = 'waiting';
      }
    }
    if (deal.state === 'offered' || (deal.paused && !deal.cargo) || deal.next > world.tick) continue;
    const sender = world.houses[deal.seller];
    const receiver = world.houses[deal.buyer];
    if (arrivalTradeRestriction(world, sender) || arrivalTradeRestriction(world, receiver)) {
      deal.state = 'awaiting-arrival';
      continue;
    }
    const open = !hostile(world, sender.id, receiver.id) &&
      !world.cities[sender.capital]?.occupiedBy && !world.cities[receiver.capital]?.occupiedBy;
    if (!open) { deal.state = 'blocked'; continue; }
    const block = (k) => enemyHold(world, k, sender) ||
      companiesAt(world, k).some((unit) => hostile(world, sender.id, unit.house));
    if (!deal.cargo) {
      if (sender.stock[deal.material] < deal.amount) { deal.state = 'waiting'; continue; }
      const path = atlasRoute(world, sender.capital, receiver.capital, {
        afloat: vessels(world, sender) && vessels(world, receiver), blocked: block,
      });
      if (!path) { deal.state = 'blocked'; continue; }
      payMaterials(sender.stock, { [deal.material]: deal.amount });
      deal.cargo = { k: sender.capital, path };
      deal.state = 'travel';
      continue;
    }
    const cargo = deal.cargo;
    if (cargo.path.length) {
      const speed = blessing(world, sender, 'njord') || (world.roads?.[cargo.k] && world.roads?.[cargo.path[0]]) ? 2 : 1;
      for (let i = 0; i < speed && cargo.path.length; i++) {
        if (block(cargo.path[0])) { deal.state = 'blocked'; break; }
        if (seaDanger(world, deal, sender, cargo.k, cargo.path[0])) {
          deal.state = 'sea-danger';
          deal.next = (Math.floor(world.tick / 6) + 1) * 6;
          mark(world, sender, 'Морское чудовище задержало караван. Груз ждёт безопасного прохода.', cargo.k, 'myth');
          mark(world, receiver, 'Поставка задержалась из-за морского чудовища.', receiver.capital, 'myth');
          break;
        }
        if (!passage(world, deal, cargo.path[0], sender, capacity)) { deal.state = 'awaiting-toll'; break; }
        cargo.k = cargo.path.shift();
        deal.state = 'travel';
      }
      continue;
    }
    if (!canPay(receiver.stock, { [deal.wanted]: deal.receiving }) ||
        !exchangeRoom(receiver, capacity(receiver), deal.material, deal.amount) ||
        !exchangeRoom(sender, capacity(sender), deal.wanted, deal.receiving)) {
      deal.state = 'waiting';
      continue;
    }
    payMaterials(receiver.stock, { [deal.wanted]: deal.receiving });
    receiver.stock[deal.material] += deal.amount;
    sender.stock[deal.wanted] += deal.receiving;
    deal.delivered++;
    for (const party of [sender, receiver]) recordActivity(world, party, 'shipments', 1);
    if (deal.wanted === 'silver') {
      recordActivity(world, sender, 'earned', deal.receiving);
      recordActivity(world, receiver, 'spent', deal.receiving);
    }
    filled(world, sender, receiver, 'route', [deal.material, deal.wanted]);
    if (!deal.recurring) delete world.trade.contracts[deal.id];
    else {
      deal.cargo = null;
      const merchantHarbor = ownedOutposts(world, sender.id).some((post) =>
        post.kind === 'harbor' && post.specialty === 'merchant' && operating(post));
      deal.next = world.tick + (merchantHarbor ? 6 : 8);
      deal.state = 'waiting';
    }
  }
}

export function raid(world, house, unit, capacity) {
  const post = world.outposts[unit.k];
  if (post) requireUnprotectedPvP(world, house.id, post.house);
  need(post?.occupiedBy === house.id && hostile(world, house.id, post.house) && !unit.loot &&
    (post.raidedAt === undefined || world.tick - post.raidedAt >= 12), 'Набег возможен на занятом аванпосте после восстановления запасов.');
  const victim = world.houses[post.house];
  const cap = capacity(victim);
  const limits = Object.entries(victim.stock)
    .map(([key, amount]) => [key, Math.floor(Math.min(amount * 0.20, Math.max(0, amount - cap[key] * .10)))])
    .sort((a, b) => b[1] - a[1]);
  const [key, available] = limits[0];
  const take = Math.min(post.specialty === 'guard' ? Math.floor(available / 2) : available,
    unit.people * (follows(house, 'raiders') ? 8 : 6));
  need(take > 0, 'У владельца остался только защищённый запас.');
  payMaterials(victim.stock, { [key]: take });
  unit.loot = { [key]: take };
  post.raidedAt = world.tick;
  post.supply = 0;
  post.damaged = true;
  mark(world, victim, 'Набег на аванпост. Часть запасов вывезена.', post.k, 'raid');
  mark(world, house, 'Добыча у дружины. Верните её в своё поселение.', post.k, 'raid');
}

export function unloadSpoils(world, house, unit, capacity) {
  const home = world.cities[unit.k];
  if (!unit.loot || home?.house !== house.id || home.occupiedBy) return;
  const cap = capacity(house);
  for (const [key, amount] of Object.entries(unit.loot)) {
    const accepted = Math.min(amount, Math.max(0, cap[key] - house.stock[key]));
    house.stock[key] += accepted;
    unit.loot[key] -= accepted;
    if (!unit.loot[key]) delete unit.loot[key];
  }
  if (Object.keys(unit.loot).length) return;
  delete unit.loot;
  mark(world, house, 'Дружина доставила добычу.', home.k, 'raid');
  if (commemorate(house, world.tick, 'first-raid', 'Дружина вернулась с первой добычей', 8, home.k)) gainRegard(house, 'loki', 3);
}
