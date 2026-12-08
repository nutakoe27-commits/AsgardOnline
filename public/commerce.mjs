// Seasonal logistics. All times are on the authoritative world clock.
import { STEP, HOUR, neighbours, distance, ground, water, valid, valleyFord } from './league-map.mjs';
import { rules } from './season-rules.mjs';

const GRAIN = 8,
  WAGON_PRICE = 40;
export const DAY = 24 * HOUR;
const BUILD = rules.improvements.Road.turnsToBuild * STEP;
const pair = (a, b) => (a < b ? a + '/' + b : b + '/' + a);
export const road = (w, k) => !!(w.works[k]?.road || w.cities[k]);
const byFord = (w,a,b) => w.valleys && (valleyFord(a) || valleyFord(b));
const travel = (w, a, b) => ((road(w, a) && road(w, b)) || byFord(w,a,b) ? STEP / 2 : STEP);
// A road crew completes the current tile before taking the next step.
const crewTravel = (w,a,b) => road(w,b) || byFord(w,a,b) ? STEP / 2 : STEP;
const day = (w) => Math.floor((w.now - w.start) / DAY);
const need = (condition, message) => {
  if (!condition) throw Error(message);
};
export const logisticsKinds = ['tract', 'caravan', 'freeCaravan'];

export function createCommerce({
  ownerAt,
  neutral,
  isCamp,
  assets,
  citizen,
  engaged,
  freeSlot,
  place,
  leave,
  spawn,
  later,
  stop,
  notice,
  sight,
  checkCouncil
}) {
  function market(w, h, k) {
    const influence = h.minor[k] || 0,
      council = w.councils?.[k];
    const friend = influence >= 30;
    return {
      influence,
      grain: friend ? 12 : GRAIN,
      reward: friend ? 38 : 24,
      gain: friend ? 16 : 12,
      fee: friend ? 2 : 4,
      patron: council?.patron || 0,
      claim: council?.claim,
      defenseDue: council?.defenseDue,
      available: h.marketDays?.[k] !== day(w)
    };
  }
  function passage(w, h, n, j) {
    const seat = ownerAt(w, n);
    if (!seat || seat === h.seat) return { fee: 0 };
    const rel = w.relations[pair(h.seat, seat)];
    if (j.kind === 'tract' || rel?.war) return null;
    if (rel?.open) return { fee: 0 };
    const pass = rel?.passes?.[seat];
    if (seat === j.partner && (!j.escort || pass?.escort)) return { fee: 0 };
    if (pass && (!j.escort || pass.escort)) return { seat, fee: pass.fee };
    return null;
  }
  function open(w, h, u, n, j, visible) {
    if (!h.seen[n]) return false;
    const terrain = ground(n, w.seed);
    if (water(terrain) || terrain === 'Mountain') return false;
    const pass = passage(w, h, n, j);
    if (!pass || (j.free && pass.fee) || isCamp(w, n) || neutral(w, n)) return false;
    if (
      pass.fee &&
      j.escrow != null &&
      !(pass.seat in j.crossed) &&
      (j.returning || pass.fee > (j.fees[pass.seat] || 0))
    )
      return false;
    if (!visible.has(n)) return true;
    if (w.barbs[n] !== undefined) return false;
    return !assets(w, n).some(
      (a) =>
        a.id !== u.id &&
        a.id !== j.escort &&
        !(w.valleys && valleyFord(n) && !j.escort && j.kind !== 'tract' &&
          a.duty?.kind === 'holdFord' && a.owner === ownerAt(w,n) && !engaged(a)) &&
        (a.owner !== h.seat || citizen(a) || (j.escort && !citizen(a)))
    );
  }
  function pathTo(w, h, u, j) {
    const target = j.returning ? j.source : j.goal;
    const gates =
      !j.returning && (neutral(w, target) || (w.cities[target] && w.cities[target].owner !== h.seat));
    const near = (k) => Math.max(0, distance(k, target) - (gates ? 1 : 0));
    need(valid(target) && near(u.k) <= 64, 'Выберите известную цель в пределах 64 переходов.');
    const visible = sight(w, h),
      prev = new Map([[u.k, null]]),
      cost = new Map([[u.k, 0]]);
    // Integer half-steps permit a bucketed A* queue; roads keep their time advantage.
    const buckets = [];
    let first = near(u.k),
      count = 1,
      end;
    buckets[first] = [u.k];
    while (count && prev.size < 14000) {
      while (!buckets[first]?.length) first++;
      const k = buckets[first].pop();
      count--;
      const g = cost.get(k);
      if (g + near(k) !== first) continue;
      if (!near(k)) {
        end = k;
        break;
      }
      for (const n of neighbours(k)) {
        if (!open(w, h, u, n, j, visible)) continue;
        const weight =
          (j.kind === 'tract' ? crewTravel(w,k,n) + (road(w,n) ? 0 : BUILD) : travel(w,k,n)) / (STEP / 2);
        const ng = g + weight;
        if (ng >= (cost.get(n) ?? Infinity)) continue;
        cost.set(n, ng);
        prev.set(n, k);
        const f = ng + near(n);
        (buckets[f] ??= []).push(n);
        count++;
      }
    }
    need(
      end !== undefined,
      'Доступного сухопутного пути нет. Проверьте разведку, проход и занятые клетки.'
    );
    const path = [];
    for (let k = end; k !== u.k; k = prev.get(k)) path.push(k);
    return path.reverse();
  }
  function cargo(w, h, u, k, free, escort) {
    need(w.cities[u.k]?.owner === h.seat, 'Погрузка начинается в центре своего города.');
    need(k !== u.k && valid(k) && h.seen[k], 'Выберите другой известный город.');
    const city = w.cities[k],
      base = { goal: k, source: u.k, free, escort, partner: city?.owner, fees: {}, crossed: {} };
    if (neutral(w, k)) {
      const quote = market(w, h, k);
      need(quote.available, 'Заказ этого рынка уже принят сегодня.');
      return {
        ...base,
        kind: 'market',
        grain: quote.grain,
        reward: quote.reward,
        gain: quote.gain,
        marketFee: quote.fee,
        day: day(w)
      };
    }
    need(city, 'Выберите свой город, вольный рынок или город покупателя.');
    if (city.owner === h.seat) return { ...base, kind: 'food', grain: GRAIN };
    const key = pair(h.seat, city.owner),
      deal = w.relations[key]?.shipment;
    need(deal?.seller === h.seat && !deal.wagon, 'Сначала покупатель должен принять ресурсную сделку.');
    return { ...base, kind: 'deal', key, resource: deal.resource, reward: deal.price };
  }
  function remainingTime(w, at, path, tract, missing) {
    let ms = missing.length * BUILD;
    for (const n of path) {
      ms += tract ? crewTravel(w,at,n) : travel(w,at,n);
      at = n;
    }
    return ms;
  }
  function quote(w, h, u, k, kind, escort = 0) {
    need(Number.isSafeInteger(escort) && escort >= 0, 'Выберите отряд охраны из списка.');
    need(
      h && !h.defeated && u?.owner === h.seat && !u.due && !u.trip && !engaged(u),
      'Выберите свободный отряд.'
    );
    need(valid(k) && h.seen[k] && u.k !== k, 'Выберите другую разведанную землю.');
    const tract = kind === 'tract';
    need(u.type === (tract ? 'Worker' : 'Caravan'), 'Для этого приказа нужен другой отряд.');
    if (tract) need(h.tech.includes('The Wheel'), 'Изучите колесо для строительства тракта.');
    if (escort) {
      const g = w.units[escort];
      need(
        !tract &&
          g?.owner === h.seat &&
          g.k === u.k &&
          !citizen(g) &&
          rules.types[rules.units[g.type].unitType]?.movementType === 'Land' &&
          !g.due &&
          !g.escortFor && !g.duty &&
          !engaged(g),
        'Нужен свободный сухопутный боевой отряд на клетке каравана.'
      );
    }
    const j = tract
      ? { goal: k, source: u.k, kind, fees: {} }
      : cargo(w, h, u, k, kind === 'freeCaravan', escort);
    need(
      !tract || !(ownerAt(w, u.k) && ownerAt(w, u.k) !== h.seat),
      'Начните тракт на своей или нейтральной земле.'
    );
    const path = pathTo(w, h, u, j);
    const missing = tract ? [u.k, ...path].filter((n) => !road(w, n)) : [];
    need(!tract || missing.length, 'На всём пути уже есть дорога.');
    for (const n of path) {
      const pass = passage(w, h, n, j);
      if (pass.fee) j.fees[pass.seat] = pass.fee;
    }
    const toll = Object.values(j.fees).reduce((a, b) => a + b, 0) + (j.marketFee || 0);
    const terms = JSON.stringify([
      j.source,
      j.goal,
      j.kind,
      j.day,
      j.resource,
      j.grain,
      j.reward,
      j.gain,
      j.marketFee
    ]);
    return { j, path, missing, ms: remainingTime(w, u.k, path, tract, missing), toll, terms };
  }
  function preview(w, h, u, k, kind, escort) {
    const { j, path, missing, ms, toll, terms } = quote(w, h, u, k, kind, escort);

    const cargoLabel = j.kind === 'deal' ? rules.resources[j.resource].ru : j.grain + ' пищи';
    const fees = Object.entries(j.fees)
      .map(([s, f]) => 'Дом №' + s + ' · ' + f)
      .join(', ');
    return {
      path,
      ms,
      missing,
      toll,
      terms,
      arrival: w.now + ms,
      from: u.k,
      orderLabel: kind === 'tract' ? 'Начать тракт' : 'Отправить караван',
      message:
        kind === 'tract'
          ? 'Новых участков: ' + missing.length
          : cargoLabel +
            ' · пошлины ' +
            toll +
            (fees ? ' (' + fees + ')' : '') +
            (j.reward ? ' · к получению ' + (j.reward - toll) + ' золота' : '') +
            (escort ? ' · с охраной' : ' · без охраны')
    };
  }
  function endJob(w, u) {
    const j = u.trip;
    if (!j) return;
    const guard = w.units[j.escort];
    if (guard?.escortFor === u.id) delete guard.escortFor;
    delete u.trip;
    stop(u);
  }
  function refund(w, key) {
    const rel = w.relations[key],
      d = rel?.shipment;
    if (!d) return;
    const seller = w.houses[d.seller - 1],
      buyer = w.houses[d.buyer - 1];
    delete rel.shipment;
    seller.reserved[d.resource]--;
    buyer.gold += d.price;
    const u = w.units[d.wagon];
    if (u?.trip?.key === key) abort(w, u);
    notice(buyer, 'Сделка закрыта · оплата возвращена');
    notice(seller, 'Резерв ресурса снят');
  }
  function abort(w, u) {
    const j = u.trip;
    if (!j) return;
    const h = w.houses[u.owner - 1];
    h.gold += j.escrow || 0;
    endJob(w, u);
    if (j.key && !j.returning) refund(w, j.key);
    notice(h, j.kind === 'tract' ? 'Строительство тракта остановлено' : 'Рейс прерван');
  }
  function interrupted(w, u) {
    if (u.trip) abort(w, u);
    if (u.escortFor) {
      const caravan = w.units[u.escortFor];
      delete u.escortFor;
      if (caravan?.trip) {
        caravan.trip.escort = 0;
        notice(w.houses[caravan.owner - 1], 'Караван потерял охрану');
      }
    }
  }
  function book(w, seller, buyer, rel, offer) {
    need(
      seller.cities.length && buyer.cities.length && !rel.shipment,
      'Для поставки нужны два города и свободный договор.'
    );
    const receiving = w.cities[buyer.cities[0]];
    const d = {
      seller: seller.seat,
      buyer: buyer.seat,
      receiving: { k: receiving.k, name: receiving.name },
      resource: offer.resource,
      price: offer.price ?? 30,
      expires: w.now + DAY
    };
    buyer.gold -= d.price;
    (seller.reserved ??= {})[d.resource] = (seller.reserved[d.resource] || 0) + 1;
    rel.shipment = d;
    later(w, d.expires, 'freightExpiry', pair(seller.seat, buyer.seat), d.expires);
    notice(seller, 'Заказ принят · доставьте ' + rules.resources[d.resource].ru + ' в город покупателя');
  }
  function finish(w, h, u) {
    const j = u.trip;
    if (j.returning || j.kind === 'tract') {
      notice(h, j.returning ? 'Караван вернулся в ' + w.cities[u.k].name : 'Тракт завершён');
      endJob(w, u);
      return;
    }
    if (j.kind === 'food') w.cities[j.goal].food += j.grain;
    if (j.kind === 'market') {
      h.minor[j.goal] = (h.minor[j.goal] || 0) + j.gain;
      checkCouncil(w, j.goal);
      const patron = w.houses[(w.councils?.[j.goal]?.patron || 0) - 1];
      if (patron && !patron.defeated) patron.gold += Math.floor(j.marketFee / 2);
    }
    if (j.kind === 'deal') {
      const d = w.relations[j.key]?.shipment;
      if (!d || d.wagon !== u.id) {
        abort(w, u);
        return;
      }
      const buyer = w.houses[d.buyer - 1],
        until = w.now + DAY;
      h.reserved[d.resource]--;
      delete w.relations[j.key].shipment;
      for (const [a, b, quantity] of [
        [h, buyer, -1],
        [buyer, h, 1]
      ])
        a.deals.push({ resource: d.resource, quantity, partner: b.seat, until });
      notice(buyer, 'Поставка получена · ' + rules.resources[d.resource].ru + ' на 24 часа');
    }
    h.gold += (j.reward || 0) + j.escrow - (j.marketFee || 0);
    j.escrow = 0;
    j.returning = true;
    j.path = [];
    notice(
      h,
      'Груз доставлен · ' +
        (j.reward ? 'оплата ' + j.reward + ' золота' : 'город получил ' + j.grain + ' пищи')
    );
    planNext(w, h, u);
  }
  function pause(w, h, u) {
    if (!u.trip.paused) notice(h, 'Путь закрыт · рейс или тракт приостановлен');
    stop(u);
  }
  function destinationValid(w, h, j) {
    if (j.returning) return w.cities[j.source]?.owner === h.seat;
    if (j.kind === 'market') return neutral(w, j.goal) && day(w) === j.day;
    if (j.kind === 'deal') return w.relations[j.key]?.shipment && w.cities[j.goal]?.owner === j.partner;
    return j.kind === 'tract' || w.cities[j.goal]?.owner === h.seat;
  }
  function planNext(w, h, u) {
    const j = u.trip;
    if (!destinationValid(w, h, j)) {
      abort(w, u);
      return;
    }
    if (engaged(u) || (j.escort && engaged(w.units[j.escort]))) {
      pause(w, h, u);
      return;
    }
    const roadwork = j.kind === 'tract';
    let delay;
    if (roadwork && !road(w, u.k)) {
      if (ownerAt(w, u.k) && ownerAt(w, u.k) !== h.seat) {
        pause(w, h, u);
        return;
      }
      j.build = true;
      delay = BUILD;
    } else {
      j.build = false;
      const visible = sight(w, h);
      if (!j.path.length || !open(w, h, u, j.path[0], j, visible)) {
        try {
          j.path = pathTo(w, h, u, j);
        } catch {
          pause(w, h, u);
          return;
        }
      }
      if (!j.path.length) {
        finish(w, h, u);
        return;
      }
      delay = travel(w, u.k, j.path[0]);
    }
    const missing = roadwork ? [u.k, ...j.path].filter((k) => !road(w, k)) : [];
    j.arrival = w.now + remainingTime(w, u.k, j.path, roadwork, missing);
    j.paused = false;
    u.job = 'logistics';
    u.due = w.now + delay;
    j.token = ++w.sequence;
    later(w, u.due, 'logistics', u.id, j.token);
  }
  function step(w, u) {
    const h = w.houses[u.owner - 1],
      j = u.trip;
    if (!j) return;
    if (!destinationValid(w, h, j)) {
      abort(w, u);
      return;
    }
    if (engaged(u) || (j.escort && engaged(w.units[j.escort]))) {
      pause(w, h, u);
      return;
    }
    if (j.build) {
      if (ownerAt(w, u.k) && ownerAt(w, u.k) !== h.seat) {
        pause(w, h, u);
        return;
      }
      (w.works[u.k] ??= {}).road ||= 'Road';
    } else {
      const n = j.path[0],
        pass = passage(w, h, n, j);
      if (open(w, h, u, n, j, new Set([n]))) {
        const g = w.units[j.escort];
        if (g) {
          leave(w, g);
          place(w, g, n);
        }
        leave(w, u);
        place(w, u, n);
        j.path.shift();
        if (!j.returning && pass.fee && !(pass.seat in j.crossed)) {
          j.crossed[pass.seat] = pass.fee;
          j.escrow -= pass.fee;
          w.houses[pass.seat - 1].gold += pass.fee;
        }
      } else j.path = [];
    }
    planNext(w, h, u);
  }
  function dispatch(w, h, u, k, kind, escort, maxToll, expectedTerms) {
    const { j, path, toll, ms, terms } = quote(w, h, u, k, kind, escort);
    if (expectedTerms !== undefined)
      need(terms === expectedTerms, 'Условия поставки изменились. Проверьте груз и оплату ещё раз.');
    if (maxToll !== undefined)
      need(Number.isInteger(maxToll) && toll <= maxToll, 'Пошлина изменилась. Сравните пути ещё раз.');
    if (j.kind !== 'tract') {
      need(h.gold >= toll, 'Недостаточно золота для резерва пошлин.');
      if (j.grain) need(w.cities[j.source].food >= j.grain, 'В городе недостаточно запасов пищи.');
      if (j.kind === 'market')
        need(w.now + ms < w.start + (day(w) + 1) * DAY, 'Караван не успеет до смены заказа.');
      if (j.kind === 'deal')
        need(w.now + ms < w.relations[j.key].shipment.expires, 'Караван не успеет до конца договора.');
      if (j.grain) w.cities[j.source].food -= j.grain;
      if (j.kind === 'market') {
        (h.marketDays ??= {})[k] = j.day;
        later(w, w.start + (j.day + 1) * DAY, 'marketExpiry', u.id, j.day);
      }
      if (j.kind === 'deal') w.relations[j.key].shipment.wagon = u.id;
      h.gold -= toll;
      j.escrow = toll;
      if (escort) {
        w.units[escort].escortFor = u.id;
        w.units[escort].fort = false;
      }
    }
    u.fort = false;
    u.trip = { ...j, path };
    planNext(w, h, u);
  }
  return {
    preview,
    dispatch,
    step,
    abort,
    interrupt: interrupted,
    refund,
    book,
    market,
    resume(w, h, u) {
      need(u?.owner === h.seat && u.trip?.paused, 'Нет приостановленного приказа.');
      planNext(w, h, u);
    },
    hire(w, h, k) {
      need(
        valid(k) &&
          w.cities[k]?.owner === h.seat &&
          h.tech.includes('The Wheel') &&
          h.gold >= WAGON_PRICE &&
          freeSlot(w, h, 'Caravan', k),
        'Нужны колесо, 40 золота и свободное место для гражданского в центре города.'
      );
      h.gold -= WAGON_PRICE;
      spawn(w, h, 'Caravan', k);
    }
  };
}
