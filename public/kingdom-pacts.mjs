import { companiesAt, ownedCities, ownedOutposts, transferOutpost } from './kingdom-index.mjs';
import { distance, valid } from './league-map.mjs';
import { canPay, payMaterials } from './kingdom-economy.mjs';
import { commemorate, practise, titles } from './kingdom-progress.mjs';
import { matchSide } from './kingdom-match.mjs';
import { arrivalTradeRestriction, pvpProtection, requireUnprotectedPvP } from './kingdom-protection.mjs';

const keyOf = (a, b) => [a, b].sort().join('/');
const need = (condition, message) => { if (!condition) throw Error(message); };
const activePacts = (world) => world.pacts ??= {};
export const politics = new Set(['offer-pact', 'accept-pact', 'end-pact', 'law']);
export const laws = {
  market: { label: 'Торговый сбор', effect: 'Каждый действующий городской рынок даёт +2 серебра.' },
  roads: { label: 'Дорожная повинность', effect: 'Новые дороги строятся на один ход быстрее.' },
  stores: { label: 'Общий резерв', effect: 'Общее хранилище вмещает ещё 300 провизии.' },
  tolls: { label: 'Пошлина за проход', effect: 'Чужой караван платит 2 серебра за проход через действующий порт или торговый пост.' },
};

function cityName(world, house) {
  return world.cities[house.capital]?.name ?? house.id;
}

export function pactWith(world, a, b) {
  if (a !== b && world.rules?.diplomacy === 'teams' && matchSide(world, a) && matchSide(world, a) === matchSide(world, b))
    return { from: a, to: b, type: 'alliance', accepted: true, locked: true };
  return world.pacts?.[keyOf(a, b)] ?? null;
}

const claimHours = 6;

// Northern claims are personal objectives. Reuse the same hold clock without
// inserting an AI identifier into human wars, transfer tables or PvP truces.
export function claimClock(from,to,k) {
  return { from,to,k,held:0,required:claimHours };
}
export function advanceClaim(aim,holding) {
  aim.held = holding ? Math.min(aim.required,aim.held+1) : 0;
  return aim.held >= aim.required;
}
export const warAim = (world, a, b) => world.warAims?.[keyOf(a, b)] ?? null;

function closestTown(world, actor, k) {
  return ownedCities(world, actor).filter((city) => !city.occupiedBy && distance(city.k, k) <= 7)
    .sort((a, b) => distance(a.k, k) - distance(b.k, k) || a.k - b.k)[0];
}

export function declareClaim(world, attacker, defender, k) {
  const post = valid(k) && world.outposts[k];
  need(post?.house === defender.id && !post.occupiedBy && closestTown(world, attacker.id, k),
    'Для спора о владении выберите свободный аванпост у своего поселения.');
  requireUnprotectedPvP(world, attacker.id, defender.id);
  (world.warAims ??= {})[keyOf(attacker.id, defender.id)] = claimClock(attacker.id,defender.id,k);
}

export function endWar(world, a, b, contact) {
  if (contact?.war) {
    const target = world.north.sites[contact.war.k];
    if (world.north.occupations?.[contact.war.k]?.actor === a)
      delete world.north.occupations[contact.war.k];
    if (target?.occupiedBy === a) delete target.occupiedBy;
    if (target?.blockedBy === a) {
      delete target.blockedBy;
      delete target.blockedUntil;
    }
    const rival = world.north.clans[b];
    if (rival?.counterpart === a) delete rival.counterpart;
    delete contact.war;
    delete contact.dispute;
    return;
  }
  const key = keyOf(a, b);
  delete world.wars?.[key];
  delete world.truces?.[key];
  delete world.warAims?.[key];
  for (const [owner, rival] of [[a, b], [b, a]]) {
    for (const item of [...ownedCities(world, owner), ...ownedOutposts(world, owner)])
      if (item.occupiedBy === rival) delete item.occupiedBy;
  }
}

export function resolveWarAims(world, notify) {
  for (const [key, aim] of Object.entries(world.warAims ?? {})) {
    const attacker = world.houses[aim.from], defender = world.houses[aim.to];
    const post = world.outposts[aim.k];
    if (pvpProtection(world, aim.from, aim.to)) {
      endWar(world, aim.from, aim.to);
      notify(world, attacker, 'war', 'Пограничная война завершена: один из кланов под защитой.', aim.k);
      notify(world, defender, 'war', 'Пограничная война завершена: один из кланов под защитой.', aim.k);
      continue;
    }
    if (post?.house !== defender.id) {
      endWar(world, attacker.id, defender.id);
      notify(world, attacker, 'war', 'Цель войны утрачена. Дома заключили мир.', aim.k);
      notify(world, defender, 'war', 'Цель войны утрачена. Дома заключили мир.', aim.k);
      continue;
    }
    const garrison = companiesAt(world, aim.k).some((unit) => unit.house === aim.from && unit.supply);
    const town = closestTown(world, attacker.id, aim.k);
    if (!advanceClaim(aim,post.occupiedBy === aim.from && garrison && town)) continue;
    transferOutpost(world, post, attacker.id, town.k);
    delete post.occupiedBy;
    endWar(world, attacker.id, defender.id);
    if (world.pacts?.[key]?.type === 'annex') delete world.pacts[key];
    const text = 'Аванпост удержан и присоединён. Пограничная война завершена.';
    notify(world, attacker, 'war', text, aim.k);
    notify(world, defender, 'war', 'Утрачен аванпост. Пограничная война завершена.', aim.k);
    commemorate(attacker, world.tick, 'war-aim-' + aim.k, text, 12, aim.k);
  }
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
      need(!world.north?.players[opponent.id]?.subjects.length, 'Сначала освободите подчинённые кланы Севера.');
      need(titles[house.title].capacity > titles[opponent.title].capacity &&
        !Object.values(pacts).some((item) => item.type === 'vassal' && item.accepted && item.to === opponent.id),
      'Предложить подчинение можно дому с меньшим титулом, у которого нет сюзерена.');
    }
    if (type === 'annex') {
      const post = valid(order.k) ? world.outposts[order.k] : null;
      need(post?.house === opponent.id && post.occupiedBy === house.id,
        'Передача возможна для занятого аванпоста.');
      requireUnprotectedPvP(world, house.id, opponent.id);
    }
    pacts[key] = { from: house.id, to: opponent.id, type, accepted: false, ...(type === 'annex' && { k: order.k }) };
    notify(world, opponent, 'diplomacy', 'Получено дипломатическое предложение.', opponent.capital);
    return;
  }
  need(present && !present.accepted && present.to === house.id, 'Предложение ожидает решения другого дома.');
  if (present.type === 'annex') {
    requireUnprotectedPvP(world, house.id, opponent.id);
    const post = world.outposts[present.k];
    const town = closestTown(world, opponent.id, present.k);
    need(post?.house === house.id && post.occupiedBy === opponent.id && town,
      'Передача недоступна: аванпост больше не занят или нет связанного поселения.');
    transferOutpost(world, post, opponent.id, town.k);
    delete post.occupiedBy;
    endWar(world, house.id, opponent.id);
    delete pacts[key];
    notify(world, opponent, 'diplomacy', 'Аванпост присоединён по мирному договору.', post.k);
    return;
  }
  need(!atWar(world, house.id, opponent.id), 'Прекратите войну перед подписанием.');
  if (present.type === 'vassal') {
    need(!world.north?.players[house.id]?.subjects.length, 'Сначала освободите подчинённые кланы Севера.');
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
    if (arrivalTradeRestriction(world, lord) || arrivalTradeRestriction(world, vassal)) continue;
    const amount = Math.floor(Math.min(6, vassal.stock.silver * .10, capacity(lord).silver - lord.stock.silver));
    if (amount <= 0 || !canPay(vassal.stock, { silver: amount })) continue;
    payMaterials(vassal.stock, { silver: amount });
    lord.stock.silver += amount;
  }
}
