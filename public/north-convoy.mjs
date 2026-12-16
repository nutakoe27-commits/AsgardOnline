import { finalTick } from './kingdom-season.mjs';
// Public caravans are physical consignments. Only the current tile can be
// observed, and no movement, ambush, or payout needs a connected client.
import { distance, hash } from './league-map.mjs';
import { atlasRoute, river } from './kingdom-map.mjs';
import { capacityOf, kingdomOrder, takeLoss } from './kingdom-engine.mjs';
import { companiesAt } from './kingdom-index.mjs';
import { storageCapacity } from './kingdom-economy.mjs';
import { battlePreview, battleResult, companies } from './kingdom-war.mjs';
import { arrivalProtected } from './kingdom-protection.mjs';
import { ceasefire, deed, full, live, missing, near, pay, rate, shift, tell } from './north-core.mjs';

export const convoyRules = {
  convoyVersion:1, convoyLot:30, convoyPrice:10, convoyWage:15, convoyStop:8, convoyOpening:16, convoyInterval:60,
};
const free = (w, c) => c && !c.lord && !c.subject && live(w, c);
const moving = (w, k) => !w.roads?.[k]?.bridge && river(k, w.seed, w.rules) ? 3 : 2;
const closing = w => w.solo ? Number.MAX_SAFE_INTEGER : finalTick(w) * rate;

function route(w, source, guide, destination) {
  const options = { limit: 26, blocked: k => Boolean(w.cities[k]) };
  const out = atlasRoute(w, source.k, guide, options);
  const inward = atlasRoute(w, guide, destination.k, options);
  if (!out?.length || !inward?.length) return null;
  return { path: [source.k, ...out, ...inward], fair: out.length };
}

function launch(w, region) {
  const n = w.north;
  const {convoyLot:lot,convoyPrice:price,convoyWage:wage,convoyStop:stop,convoyOpening,convoyInterval} =
    {...convoyRules,...n.rules};
  const age = w.tick - region.born;
  const jitter = hash(region.seat, region.born, w.seed);
  if (age < convoyOpening + jitter % 6 || (region.nextFair ?? 0) > w.tick) return;
  region.nextFair = w.tick + 6;
  if (region.conflict?.phase === 'blockade') return;
  const traders = region.clans.map(id => n.clans[id]).filter(c => free(w, c) && !c.sortie && !c.pressure && c.kind !== 'raven');
  // Send relief to the most exposed buyer, otherwise supply the port.
  const source = traders.filter(c => c.stock.provisions >= 175 && c.warriors >= 3 && c.supply &&
    c.stock.silver + price*3 <= storageCapacity([c]).silver)
    .sort((a,b) => Number(b.kind === 'farm') - Number(a.kind === 'farm') || b.stock.provisions - a.stock.provisions)[0];
  const demand = c => (region.shortage?.target === c.id && region.shortage.phase === 'hunger' ? 1000 : 0) +
    (c.stock.provisions < 120 ? 300 : 0) + (c.kind === 'port' ? 100 : 0) -
    c.stock.provisions / 4 - (c.balance?.provisions || 0);
  const destination = traders.filter(c => c !== source && c.stock.silver >= wage + price &&
    c.stock.provisions + lot <= storageCapacity([c]).provisions).sort((a,b) => demand(b) - demand(a))[0];
  if (!source || !destination) return;
  const trip = route(w, source, region.guide, destination);
  if (!trip) return;
  const duration = trip.path.slice(1).reduce((sum,k) => sum + moving(w,k), stop * rate);
  if (w.pulse + duration >= closing(w)) return;
  const rations = Math.ceil(duration / rate) * companies.levy.upkeep;
  const count = Math.min(3, Math.floor((source.stock.provisions - 100 - rations) / lot),
    Math.floor((destination.stock.silver - wage) / price),
    Math.floor((storageCapacity([destination]).provisions - destination.stock.provisions) / lot));
  if (count < 1) return;
  pay(destination, source, 'silver', count * price);
  destination.stock.silver -= wage;
  source.stock.provisions -= count * lot + rations;
  // Three soldiers are on the road and cannot simultaneously defend the seat.
  source.population -= 3;
  source.warriors -= 3;
  const spears = Math.max(0, source.heavy - source.warriors);
  source.heavy -= spears;
  region.convoy = {
    ...trip, lot, price, wage, stop, id: 'fair-' + region.seat + '-' + w.pulse, source: source.id, destination: destination.id,
    stock: { provisions: count * lot, silver: wage }, guard: 3, spears, k: source.k,
    index: 0, opened: w.pulse, moveAt: w.pulse + moving(w,trip.path[1]),
    ends: w.pulse + duration, revision: 0, buyers: {},
  };
  region.nextFair = w.tick + convoyInterval + hash(w.tick, region.seat, jitter) % 25;
}

function returnStock(c, key, amount) {
  const free = Math.max(0, storageCapacity([c])[key] - c.stock[key]);
  c.stock[key] += Math.min(amount, free);
  if (free < amount) {
    c.returning ??= {};
    c.returning[key] = (c.returning[key] || 0) + amount - free;
  }
}

function escort(w, v) {
  const u = w.companies[v.escort?.unit];
  if (!u || !u.people || !u.supply || u.house !== v.escort.actor || u.autoScout ||
      u.orders.some(o => o.id !== v.escort.order)) return null;
  // A ford can take two pulses. The next tile of a verified escort order
  // is the trailing edge of the caravan until the crossing completes.
  if (distance(u.k, v.k) > 1 && u.orders[0]?.k !== v.path[v.index-1]) return null;
  return u;
}

function dismiss(w, v, reason) {
  const h = w.houses[v.escort.actor];
  if (h) tell(w, h, reason, v.k);
  delete v.escort;
  v.revision++;
}

function settle(w, region, reason) {
  const v = region.convoy;
  const source = w.north.clans[v.source], buyer = w.north.clans[v.destination];
  const u = escort(w, v);
  if (!reason && u) {
    const h = w.houses[u.house];
    const room = capacityOf(w, h).silver - h.stock.silver;
    const earned = Math.max(0, Math.min(v.wage, room));
    if (earned) pay(v,h,'silver',earned);
    tell(w,h,'Караван доставлен. За сопровождение получено серебра · ' + earned + '.',v.k);
    shift(w,h,buyer,'Защита каравана.',10,5);
    deed(w,h,'caravan-guard','Караван прошёл под охраной дружины.',v.k,8);
  } else if (v.escort) dismiss(w,v,reason || 'Дружина отстала от каравана.');
  // The buyer purchased the lot before departure. Unsold goods, proceeds
  // and any unspent fee are returned to that buyer on arrival or recall.
  returnStock(buyer, 'provisions', v.stock.provisions);
  returnStock(buyer, 'silver', v.stock.silver);
  source.population += v.guard;
  source.warriors += v.guard;
  source.heavy += Math.min(v.guard,v.spears);
  region.lastFair = { at: w.tick, destination: v.destination, arrived: !reason, delivered: v.stock.provisions,
    trades: Object.keys(v.buyers).length, incident: v.incident || 'quiet' };
  delete region.convoy;
}

function companionStep(w, v, from) {
  if (!v.escort) return;
  const u = w.companies[v.escort.unit];
  if (u && distance(u.k, v.k) <= 1) return;
  // Follow one step behind. A manual order always preempts this duty.
  if (!u || distance(u.k, from) !== 1 || u.orders.length || companiesAt(w,from).length ||
      !w.houses[u.house].seen[from]) return dismiss(w,v,'Проход занят. Сопровождение прервано.');
  kingdomOrder(w, u.house, { action: 'march', unit: u.id, k: from });
  v.escort.order = u.orders.at(-1).id;
}

function thieves(w, region, v) {
  const c = w.north.clans[region.clans.find(id => w.north.clans[id]?.kind === 'raven')];
  if (!free(w,c) || !c.supply || c.warriors < 3 || c.sortie || c.pressure || !v.stock.provisions ||
      !atlasRoute(w,c.k,v.k,{limit:16,blocked:k=>!!w.cities[k]})) return;
  return c;
}

export function convoyPulse(w, region) {
  const v = region.convoy;
  if (!v) {
    if (w.pulse % rate === 0 && !w.result) launch(w, region);
    return;
  }
  if (w.result || w.pulse >= closing(w) || !free(w,w.north.clans[v.source]) || !free(w,w.north.clans[v.destination]))
    return settle(w,region,'Торговцы отозвали караван. Сопровождение завершено.');
  if (v.escort && (w.north.players[v.escort.actor]?.contacts[v.source]?.war ||
      w.north.players[v.escort.actor]?.contacts[v.destination]?.war)) dismiss(w,v,'Из-за войны сопровождение отменено.');
  if (v.escort && !escort(w,v)) dismiss(w,v,'Дружина оставила караван. Новый приказ имеет приоритет.');
  if (w.pulse < v.moveAt) return;
  if (v.index === v.fair && !v.departed) {
    if (!v.incident && v.ambush) {
      const c = thieves(w, region, v);
      if (c) {
        const amount = Math.min(v.lot, v.stock.provisions, storageCapacity([c]).provisions - c.stock.provisions);
        if (amount > 0) pay(v,c,'provisions',amount);
        v.incident = 'robbed';
        if (v.escort) dismiss(w,v,'Налётчики забрали часть груза. Охрану каравана сняли.');
      }
    }
    v.departed = true;
    v.moveAt = w.pulse + moving(w,v.path[v.index+1]);
    v.revision++;
    return;
  }
  const from = v.k;
  const next = v.path[v.index+1];
  if (w.cities[next]) return settle(w,region,'Путь перекрыт. Караван вернулся с дороги.');
  v.k = next;
  v.index++;
  v.revision++;
  companionStep(w,v,from);
  if (v.index === v.path.length - 1) return settle(w,region);
  if (v.index === v.fair) {
    v.moveAt = w.pulse + v.stop * rate;
    v.ambush = Boolean(thieves(w,region,v));
  } else v.moveAt = w.pulse + moving(w,v.path[v.index+1]);
}

function enemy(c, k, people) {
  return { id:'caravan-watch', kind:'levy', house:c.id, k, people, morale:80, supply:3, formation:'line' };
}

function fight(x, v, u, opponent, onGuard) {
  const { w,h } = x;
  const {lot} = v;
  const losses = battleResult(w,u,opponent,false);
  const changes = takeLoss(w,u,losses.attacker);
  const won = u.people > opponent.people - losses.defender;
  let result;
  if (onGuard) {
    const thieves = w.north.clans[opponent.house];
    thieves.population -= losses.defender;
    thieves.warriors -= losses.defender;
    thieves.heavy = Math.min(thieves.heavy,thieves.warriors);
    if (won) {
      v.incident = 'defended';
      result = 'Налёт отбит.';
      deed(w,h,'fair-defence','Дружина спасла караван от налётчиков.',v.k,6);
      shift(w,h,w.north.clans[v.source],result,10,5);
    } else {
      v.incident = 'robbed';
      const n = Math.min(v.lot, v.stock.provisions, storageCapacity([thieves]).provisions - thieves.stock.provisions);
      if (n > 0) pay(v,thieves,'provisions',n);
      result = 'Часть груза потеряна.';
      if (v.escort) dismiss(w,v,'Сопровождение прервано после налёта.');
    }
  } else {
    v.guard -= losses.defender;
    v.incident = 'attacked';
    result = won ? 'Захвачено провизии · ' + lot + '.' : 'Караван отбил нападение.';
    if (won) pay(v,h,'provisions',lot);
    for (const id of [v.source,v.destination]) shift(w,h,w.north.clans[id],'Нападение на караван.',-35,-15,25);
  }
  tell(w,h,result + ' Потери дружины · ' + losses.attacker + '. Потери противника · ' + losses.defender + '.' + changes,v.k);
}

function estimate(w, u, foe) {
  if (!u || !foe) return '';
  const losses = battlePreview(w,u,foe,false);
  return 'Возможные потери дружины · ' + losses.attacker.join('–') + '.';
}

export function convoyView(x, region, sites) {
  const { w,h,p,n,choice,notice } = x;
  const v = region.convoy;
  if (!v || !x.sight.has(v.k) || !h.seen[v.k]) return;
  const {lot,price,wage} = v;
  const home = n.clans[v.source], buyer = n.clans[v.destination];
  if (!free(w,home) || !free(w,buyer)) return;
  const paused = v.index === v.fair && !v.departed;
  const threat = paused && v.ambush && !v.incident && thieves(w,region,v);
  const actions = [];
  const u = near(x,v.k).find(u => u.kind !== 'scout' && !companies[u.kind]?.naval && !u.orders.length &&
    !u.autoScout && !u.hired && !u.mercenary);
  const absent = !u && 'Подведите свободную боевую дружину с припасами на соседнюю землю.';
  const mine = v.escort?.actor === h.id;
  const hostile = [home,buyer].some(c => p.contacts[c.id]?.war);
  const trading = h.arrival?.phase === 'finale' ? 'Поставки кланов закрыты для финальной высадки.' : hostile ? 'Война с участником торговли.' :
    p.embargo > w.tick ? 'Торговля временно закрыта.' : null;
  const through = (paused ? v.moveAt : v.ends) / rate;
  function add(id,label,fields,apply) {
    actions.push(choice(v.id+'/'+id,{ id,group:'tasks',label,until:through,...fields },() => {
      apply();
      v.revision++;
    },[v.revision,v.index,u?.id,u?.people].join('-')));
  }
  const visibleLot = v.stock.provisions >= lot;
  if (visibleLot && !Object.hasOwn(v.buyers,h.id)) {
    add('buy','Купить провизию',{primary:!threat, cost:price + ' серебра',
      detail:'Одна покупка у этого каравана.', effect:'Получите ' + lot + ' провизии.',
      disabled:trading || missing(h.stock,'silver',price) || full(x,'provisions',lot) },() => {
      pay(h,v,'silver',price);
      pay(v,h,'provisions',lot);
      v.buyers[h.id] = true;
      deed(w,h,'travelling-merchant','Куплена провизия у странствующих торговцев.',v.k,4);
      tell(w,h,'Караван доставил провизию · ' + lot + '.',v.k);
    });
  }
  if (mine) {
    add('leave','Прекратить сопровождение',{ effect:'Дружина останется здесь без платы за караван.' },
      () => dismiss(w,v,'Сопровождение прекращено.'));
  } else if (!v.escort && !v.departed && v.index <= v.fair && !['attacked','robbed'].includes(v.incident)) {
    add('escort','Сопровождать',{ cost:'Свободная дружина',
      detail:'Дружина следует за караваном до конца пути. Новый приказ отменяет сопровождение.',
      effect:'За доставку до ' + wage + ' серебра. Оставьте место в казне.',
      risk:'При угрозе отдельно отдайте приказ отбить налёт.',
      disabled:trading || absent || full(x,'silver',wage) || null },() => {
      v.escort = { unit:u.id, actor:h.id };
      tell(w,h,'Дружина сопровождает караван.',v.k);
    });
  }
  if (threat) {
    const raiders = enemy(threat,v.k,3);
    add('defend','Отбить налёт',{primary:true,
      effect:'Сохранить груз и путь к пристани.',
      risk:estimate(w,u,raiders), disabled:absent || (ceasefire(w,p.contacts[threat.id]) &&
        'С налётчиками действует перемирие.') || null },() => fight(x,v,u,raiders,true));
  }
  if (visibleLot && !v.escort && !v.incident) {
    const guard = enemy(home,v.k,v.guard);
    const treaty = [home,buyer].some(c => ceasefire(w,p.contacts[c.id]) || p.contacts[c.id]?.contract ||
      p.contacts[c.id]?.trade > w.tick);
    const unknown = !p.contacts[home.id] || !p.contacts[buyer.id];
    add('raid','Напасть на караван',{detail:'При победе захватите ' + lot + ' провизии.',
      risk:'У обеих сторон сделки отношение −35. ' + estimate(w,u,guard),
      disabled:absent || (h.arrival?.phase === 'finale' && 'Финальная высадка.') || (arrivalProtected(w,h) && 'Дождитесь окончания защиты прибывших.') ||
        (unknown && 'Сначала установите контакт с отправителем и получателем груза.') ||
        (treaty && 'У вас есть договор с участником сделки.') || full(x,'provisions',lot) || null },
    () => fight(x,v,u,guard,false));
  }
  const title = 'Великий торговый караван';
  const detail = (paused ? 'Стоянка на ярмарке.' : 'Обоз в пути.') +
    (threat ? ' На дороге засада.' : '') + (mine ? ' Ваша дружина сопровождает обоз.' : '') +
    (visibleLot ? '' : ' Припасы распроданы.');
  if (!sites.some(s => s.k === v.k) && !w.cities[v.k] && !w.outposts[v.k]) {
    sites.push({k:v.k, kind:'caravan', visible:true, owner:null, name:title, detail, actions});
  }
  notice(v.id,title,detail,v.k,null,actions,through,
    threat ? 'Без защиты торговцы рискуют частью груза.' : 'Караван продолжит путь.', Boolean(threat && mine));
}
