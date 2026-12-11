import { distance, valid } from './league-map.mjs';
import { canPay, payMaterials } from './kingdom-economy.mjs';
import { commemorate, practise, titles } from './kingdom-progress.mjs';

const keyOf = (a, b) => [a, b].sort().join('/');
const need = (condition, message) => { if (!condition) throw Error(message); };
const activePacts = (world) => world.pacts ??= {};
export const politics = new Set(['offer-pact', 'accept-pact', 'end-pact', 'law']);
export const laws = {
  market: { label: 'Торговый сбор', effect: 'Каждый действующий городской рынок даёт +2 серебра.' },
  roads: { label: 'Дорожная повинность', effect: 'Новые дороги строятся на один ход быстрее.' },
  stores: { label: 'Общий резерв', effect: 'Общее хранилище вмещает ещё 300 провизии.' },
};

function cityName(world, house) {
  return world.cities[house.capital]?.name ?? house.id;
}

export function pactWith(world, a, b) {
  return world.pacts?.[keyOf(a, b)] ?? null;
}

export function diplomaticOrder(world, house, order, atWar, notify) {
  if (order.action === 'law') {
    need(titles[house.title].capacity >= 48 && typeof order.kind === 'string' &&
      Object.hasOwn(laws, order.kind) && house.law !== order.kind && house.accounts.influence >= 10,
    'Для нового закона нужны титул конунга и 10 влияния.');
    house.accounts.influence -= 10;
    house.law = order.kind;
    notify(world, house, 'diplomacy', 'Принят закон «' + laws[order.kind].label + '».', house.capital);
    return;
  }
  const opponent = typeof order.target === 'string' && Object.hasOwn(world.houses, order.target) ? world.houses[order.target] : null;
  need(opponent && opponent.id !== house.id &&
    (house.seen[opponent.capital] || atWar(world, house.id, opponent.id) || pactWith(world, house.id, opponent.id)),
    'Сначала установите контакт с этим домом.');
  const key = keyOf(house.id, opponent.id), pacts = activePacts(world);
  const present = pacts[key];
  if (order.action === 'end-pact') {
    need(present, 'У этих домов нет соглашения.');
    delete pacts[key];
    notify(world, opponent, 'diplomacy', 'Соглашение прекращено.', opponent.capital);
    return;
  }
  if (order.action === 'offer-pact') {
    need(!present?.accepted, 'Сначала завершите действующее соглашение.');
    const type = order.kind;
    need(['alliance', 'vassal', 'annex'].includes(type), 'Неизвестный тип договора.');
    if (type !== 'annex') {
      need(titles[house.title].capacity >= 36 && !atWar(world, house.id, opponent.id),
        'Нужны мир и титул великого ярла.');
    }
    if (type === 'vassal') {
      need(titles[house.title].capacity > titles[opponent.title].capacity &&
        !Object.values(pacts).some((item) => item.type === 'vassal' && item.accepted && item.to === opponent.id),
      'Предложить подчинение можно дому с меньшим титулом, у которого нет сюзерена.');
    }
    if (type === 'annex') {
      const post = valid(order.k) ? world.outposts[order.k] : null;
      need(post?.house === opponent.id && post.occupiedBy === house.id,
        'Передача возможна для занятого аванпоста.');
    }
    pacts[key] = { from: house.id, to: opponent.id, type, accepted: false, ...(type === 'annex' && { k: order.k }) };
    notify(world, opponent, 'diplomacy', 'Получено дипломатическое предложение.', opponent.capital);
    return;
  }
  need(present && !present.accepted && present.to === house.id, 'Предложение ожидает решения другого дома.');
  if (present.type === 'annex') {
    const post = world.outposts[present.k];
    const cities = Object.values(world.cities).filter((city) => city.house === opponent.id && !city.occupiedBy && distance(city.k, present.k) <= 7)
      .sort((a, b) => distance(a.k, present.k) - distance(b.k, present.k) || a.k - b.k);
    need(post?.house === house.id && post.occupiedBy === opponent.id && cities.length > 0,
      'Передача недоступна: аванпост больше не занят или нет связанного поселения.');
    post.house = opponent.id;
    post.city = cities[0].k;
    delete post.occupiedBy;
    delete world.wars?.[key];
    delete world.truces?.[key];
    for (const other of Object.values(world.outposts))
      if ((other.house === house.id && other.occupiedBy === opponent.id) ||
          (other.house === opponent.id && other.occupiedBy === house.id)) delete other.occupiedBy;
    delete pacts[key];
    notify(world, opponent, 'diplomacy', 'Аванпост присоединён по мирному договору.', post.k);
    return;
  }
  need(!atWar(world, house.id, opponent.id), 'Прекратите войну перед подписанием.');
  if (present.type === 'vassal') {
    need(!Object.values(pacts).some((item) => item.type === 'vassal' && item.accepted && item.to === house.id) &&
      titles[opponent.title].capacity > titles[house.title].capacity,
    'Для вассального договора больше не выполнены условия.');
  }
  present.accepted = true;
  for (const [member, partner] of [[house, opponent], [opponent, house]]) {
    const text = 'Соглашение с домом «' + cityName(world, partner) + '».';
    notify(world, member, 'diplomacy', text, member.capital);
    if (commemorate(member, world.tick, 'pact-' + partner.id, text, 9, member.capital)) practise(member, 'fellowship');
  }
}

export function collectTribute(world, capacity) {
  if (world.tick % 8) return;
  for (const pact of Object.values(world.pacts ?? {})) {
    if (!pact.accepted || pact.type !== 'vassal') continue;
    const lord = world.houses[pact.from], vassal = world.houses[pact.to];
    const amount = Math.floor(Math.min(6, vassal.stock.silver * .10, capacity(lord).silver - lord.stock.silver));
    if (amount <= 0 || !canPay(vassal.stock, { silver: amount })) continue;
    payMaterials(vassal.stock, { silver: amount });
    lord.stock.silver += amount;
  }
}
