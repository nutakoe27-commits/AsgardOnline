import { distance } from './league-map.mjs';
import { atlasRoute } from './kingdom-map.mjs';
import { canPay, materials, payMaterials } from './kingdom-economy.mjs';
import { commemorate, follows, knows, practise } from './kingdom-progress.mjs';
import { blessing } from './kingdom-season.mjs';

const exchange = (world) => world.trade ??= { offers: {}, contracts: {}, prices: {} };
const pair = (a, b) => [a, b].sort().join('/');
const need = (condition, message) => { if (!condition) throw Error(message); };
const tradable = (key) => typeof key === 'string' && key !== 'silver' && Object.hasOwn(materials, key);
const volume = (amount) => Number.isSafeInteger(amount) && amount >= 1 && amount <= 500;
const own = (set, key) => typeof key === 'string' && Object.hasOwn(set, key) ? set[key] : null;
const market = (world, house) => Object.values(world.cities).some((city) =>
  city.house === house.id && !city.occupiedBy && city.buildings.includes('market'));
const vessels = (world, house) => Object.values(world.cities).some((city) =>
  city.house === house.id && !city.occupiedBy && city.buildings.includes('shipyard')) ||
  Object.values(world.outposts).some((post) => post.house === house.id && !post.occupiedBy && post.kind === 'harbor' && post.supply > 25);

function hostile(world, a, b) {
  return a !== b && (a === 'raiders' || b === 'raiders' || world.wars?.[pair(a, b)] === true);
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
      'Первая поставка с домом «' + world.cities[partner.capital].name + '»', 9, house.capital))
      practise(house, 'tradeContracts');
  }
}

export function marketView(world, actor, visible = () => false) {
  const state = world.trade;
  const house = world.houses[actor];
  return {
    open: market(world, house),
    offers: Object.values(state?.offers ?? {}).map(({ seller, ...offer }) => ({
      ...offer, own: seller === actor, seller: world.cities[world.houses[seller].capital]?.name,
    })),
    contracts: Object.values(state?.contracts ?? {}).filter((deal) => deal.seller === actor || deal.buyer === actor)
      .map((deal) => ({ ...deal, mine: deal.seller === actor })),
    caravans: Object.values(state?.contracts ?? {}).filter((deal) => deal.cargo &&
      (deal.seller === actor || deal.buyer === actor || visible(deal.cargo.k)))
      .map((deal) => ({ id: deal.id, k: deal.cargo.k, kind: deal.state, hostile: hostile(world, actor, deal.seller) })),
    prices: { ...state?.prices },
  };
}

export const commerceActions = new Set(['sell', 'buy', 'withdraw-offer', 'offer-deal', 'accept-deal', 'cancel-deal', 'intercept']);

export function commerceOrder(world, house, command, capacity) {
  const state = exchange(world);
  const { action, material, amount, price, id } = command;
  if (action === 'sell') {
    need(market(world, house), 'Для торговли нужен работающий рынок.');
    need(tradable(material) && volume(amount) && Number.isSafeInteger(price) && price >= 1 && price <= 10000,
      'Укажите материал, количество и общую цену в серебре.');
    need(Object.values(state.offers).filter((offer) => offer.seller === house.id).length < 12,
      'У дома уже двенадцать предложений на рынке.');
    payMaterials(house.stock, { [material]: amount });
    const offer = 'offer-' + ++world.serial;
    state.offers[offer] = { id: offer, seller: house.id, material, amount, price };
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
      need(exchangeRoom(seller, capacity(seller), 'silver', offer.price), 'Казна продавца заполнена.');
      payMaterials(house.stock, { silver: offer.price });
      seller.stock.silver += offer.price;
      const previous = state.prices[offer.material];
      const quote = offer.price / offer.amount;
      state.prices[offer.material] = Math.round((previous ? previous * .7 + quote * .3 : quote) * 100) / 100;
      filled(world, seller, house, 'market', [offer.material, 'silver']);
    }
    house.stock[offer.material] += offer.amount;
    delete state.offers[id];
    return;
  }
  if (action === 'offer-deal') {
    const buyer = own(world.houses, command.buyer);
    const wanted = command.wanted;
    const receiving = command.receiving;
    need(buyer && contact(world, house, buyer) && market(world, house), 'Для сделки нужен рынок и мирный контакт.');
    need(tradable(material) && typeof wanted === 'string' && Object.hasOwn(materials, wanted) &&
      wanted !== material && volume(amount) && volume(receiving),
      'Укажите два разных ресурса и объём каждой поставки.');
    need(!command.recurring || knows(house, 'treaties'), 'Для регулярного маршрута нужны торговые договоры.');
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
  if (action === 'intercept') {
    const unit = own(world.companies, command.unit);
    need(deal.cargo && unit?.house === house.id && hostile(world, house.id, deal.seller) &&
      distance(unit.k, deal.cargo.k) <= 1 && !unit.loot, 'Эта дружина не может перехватить караван.');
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
    if (deal.state === 'offered' || deal.next > world.tick) continue;
    const sender = world.houses[deal.seller];
    const receiver = world.houses[deal.buyer];
    const open = !hostile(world, sender.id, receiver.id) &&
      !world.cities[sender.capital]?.occupiedBy && !world.cities[receiver.capital]?.occupiedBy;
    if (!open) { deal.state = 'blocked'; continue; }
    const foes = Object.values(world.companies).filter((unit) => hostile(world, sender.id, unit.house));
    const block = (k) => enemyHold(world, k, sender) || foes.some((unit) => unit.k === k);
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
    filled(world, sender, receiver, 'route', [deal.material, deal.wanted]);
    if (!deal.recurring) delete world.trade.contracts[deal.id];
    else {
      deal.cargo = null;
      deal.next = world.tick + 8;
      deal.state = 'waiting';
    }
  }
}

export function raid(world, house, unit, capacity) {
  const post = world.outposts[unit.k];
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
  commemorate(house, world.tick, 'first-raid', 'Дружина вернулась с первой добычей', 8, home.k);
}
