import { rules as R } from './season-rules.mjs';
import { esc, button, fmt, group, row, titleOf, yieldDetails } from './league-council.mjs';
import { col, row as latitude, MAX_WAYPOINTS } from './league-map.mjs';
export function marchTime(ms, speed = 1) {
  const seconds = Math.max(0, Math.ceil(ms / (1000 * speed)));
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return Math.floor(minutes / 60) + ' ч' + (minutes % 60 ? ' ' + minutes % 60 + ' мин' : '');
  if (minutes) return minutes + ' мин' + (seconds % 60 ? ' ' + seconds % 60 + ' с' : '');
  return seconds + ' с';
}
export const unitMark = (t) =>
  ({
    Settler: '⚑',
    Worker: '⚒',
    Scout: '⌖',
    Caravan: '⛟',
    Archer: '➶',
    Catapult: '◩',
    Missionary: '✦',
    Inquisitor: '✧'
  })[t] || (R.units[t]?.unitType.includes('Water') ? '⚓' : '⚔');
export function nextDecision(h, last) {
  const siege = h.cities.find(c=>c.siege);
  if (siege) return {text:'Оборона · '+siege.name,kind:'front',id:siege.k};
  const defender = h.units.find((u) => u.combat && !u.combat.attacking);
  const fighter = defender || h.units.find((u) => u.combat);
  if (fighter)
    return {
      text: (defender ? 'Под атакой · ' : 'В бою · ') + titleOf(fighter.type),
      kind: 'unit',
      id: fighter.id
    };
  const blocked = h.units.find(u=>u.hold);
  if (blocked) return {text:'План остановлен · '+titleOf(blocked.type),kind:'taskDesk',id:blocked.id};
  const settler = h.units.find((u) => u.type === 'Settler' && !u.due && !u.fort && !u.combat);
  if (settler) return { text: 'Основать город', kind: 'settler', id: settler.id };
  const landing = h.cities.find(c => c.outfits?.length);
  if (landing) return { text: 'Снарядить экспедицию', kind: 'outfit', id: landing.k };
  const city = h.cities.find((c) => !c.queue.length && (!c.governor || c.governorHasProject === false));
  if (city) return { text: 'Выбрать производство', kind: 'city', id: city.k };
  if (!h.target && h.research.length) return { text: 'Выбрать технологию', kind: 'science' };
  if (h.policiesAvailable.length && h.culture >= h.policyCost)
    return { text: 'Принять институт', kind: 'policy' };
  if (!h.religion && h.faith >= 10) return { text: 'Основать пантеон', kind: 'faith' };
  const idle = h.units.filter((u) => !u.due && !u.fort && !u.combat);
  if (idle.length)
    return {
      text: 'Приказы отряду',
      kind: 'unit',
      id: idle[(idle.findIndex((u) => u.id === last) + 1) % idle.length].id
    };
  return { text: 'Приказы назначены', kind: 'events' };
}
export function unitOrders(h, u, t, now, speed = 1) {
  const orders = [],
    add = (label, act, args, primary = false) =>
      orders.push(button(label, act, args, primary ? 'primary' : ''));
  if (u.combat) {
    if (u.combat.attacking) add('Прекратить атаку', 'order', { action: 'stop', id: u.id }, true);
    if (u.combat.exits?.length)
      add('Отступить · −' + u.combat.retreatLoss + ' ОЗ', 'target', { kind: 'retreat', id: u.id }, true);
    return orders;
  }
  if (u.assault) {
    add('Прекратить атаку', 'order', { action: 'stop', id: u.id }, true);
    return orders;
  }
  if (u.trip) {
    if (u.trip.paused) add('Продолжить путь', 'order', { action: 'resumeLogistics', id: u.id }, true);
    add(u.trip.kind === 'tract' ? 'Прекратить строительство' : 'Прекратить рейс', 'order', {
      action: 'stop',
      id: u.id
    });
    return orders;
  }
  if (u.escortFor) {
    add('Отозвать охрану', 'order', { action: 'stop', id: u.id });
    return orders;
  }
  if (u.due) {
    if (u.job !== 'shot') add('План поручений', 'taskDesk', {id:u.id});
    if (u.itinerary?.length) {
      if (!u.agenda?.length && u.itinerary.length < MAX_WAYPOINTS)
        add('Добавить точку', 'target', { kind: 'queueMove', id: u.id }, true);
      if (u.itinerary.length > 1)
        add('Убрать последнюю точку', 'order', {
          action: 'dropWaypoint',
          id: u.id,
          k: u.itinerary.at(-1).path.at(-1)
        });
      add('Остановить марш', 'order', { action: 'stop', id: u.id });
    } else add('Отменить приказ', 'order', { action: 'stop', id: u.id });
    return orders;
  }
  if (u.type === 'Caravan' && h.cities.some((c) => c.k === u.k))
    add('Отправить груз', 'freight', { id: u.id }, true);
  if (u.type === 'Worker' && h.tech.includes('The Wheel'))
    add('Проложить тракт', 'target', { kind: 'tract', id: u.id }, true);
  if (u.type === 'Settler') add('Основать город', 'found', { id: u.id }, true);
  add('Проложить маршрут', 'target', { kind: 'move', id: u.id }, u.type !== 'Settler');
  add('План поручений', 'taskDesk', {id:u.id});
  if (R.units[u.type].rangedStrength && !(u.reloadUntil > now))
    add('Обстрелять гекс', 'target', { kind: 'shot', id: u.id });
  for (const n of u.projects)
    add(titleOf(n) + ' · ' + marchTime((R.improvements[n].turnsToBuild || 3) * 300000, speed), 'order', {
      action: 'work',
      id: u.id,
      name: n
    });
  add(u.fort ? 'Снять укрепление' : 'Укрепиться и лечиться', 'order', { action: 'fort', id: u.id });
  for (const n of u.promotionsAvailable)
    add(titleOf(n), 'order', { action: 'promote', id: u.id, name: n });
  if (u.faithOf && u.charges > 0) add('Распространить веру', 'target', { kind: 'spread', id: u.id });
  if (R.units[u.type].uniques?.includes('Spaceship part'))
    add('Собрать часть корабля', 'order', { action: 'assemble', id: u.id });
  if (u.type.startsWith('Great ')) {
    if (u.type !== 'Great Admiral') add('Великое улучшение', 'order', { action: 'greatWork', id: u.id });
    add('Покровительство', 'target', { kind: 'patron', id: u.id });
    if (['Great Scientist', 'Great Merchant', 'Great Engineer', 'Great Artist'].includes(u.type))
      add('Использовать способность', 'order', { action: 'great', id: u.id });
  }
  const next = R.units[u.type].upgradesTo;
  if (next && h.tech.includes(R.units[next].requiredTech))
    add('Перевооружить · ' + titleOf(next), 'order', { action: 'upgrade', id: u.id });
  if (t?.work && t.owner !== h.seat)
    add('Разграбить улучшение', 'order', { action: 'pillage', id: u.id });
  return orders;
}
export function tilePanel(h, t, wallDate = at => at) {
  if (!t) return '<p>Эта земля скрыта туманом. Отправьте отряд на разведку.</p>';
  let body = row('Координаты', col(t.k) + ' / ' + latitude(t.k)) + row('Местность', titleOf(t.g));
  if (t.work?.road) body += row('Сообщение', titleOf(t.work.road));
  if (t.river) body += row('Вода', 'Река');
  if (t.landmark) body += row('Чудо природы', titleOf(t.landmark));
  if (t.n) body += row('Ресурс', titleOf(t.n));
  if (t.work?.improvement) body += row('Улучшение', titleOf(t.work.improvement));
  if (t.v) {
    body += yieldDetails(t, h.tech);
    const city = h.cities?.find((c) => c.land.includes(t.k));
    if (city)
      body += row(
        'Работа участка',
        city.k === t.k ? 'Городской центр' : city.worked.includes(t.k) ? 'Обрабатывается' : 'Свободен'
      );
  }
  if (t.owner) body += row('Владение', 'Дом №' + t.owner);
  if (t.ruin) body += row('Разведка', 'Древние руины');
  if (t.c) body += row(t.c.owner ? 'Город' : 'Вольный город', t.c.name + ' · ' + t.c.hp + ' защиты');
  if (t.c?.siege)
    body += group(
      'Осада города',
      row('Осаждает', 'Дом №' + t.c.siege.attacker) +
        wallMeter(t.c) +
        combatTimer('До штурма', t.c.siege.start, t.c.siege.ready, 'Штурм открыт')
    );
  if (t.village)
    body += group(
      'Рудничный посёлок',
      row('Владелец', t.owner ? 'Дом №' + t.owner : 'Нейтральный') +
        row('Доход', '1 железо · 1 очко за полный час') +
        '<p>Введите отряд ближнего боя, чтобы занять посёлок. Для захвата у другого дома нужна война.</p>'
    );
  if (t.raider) body += row('Отряд варваров', t.raider + ' здоровья');
  if (t.camp) body += row('Лагерь варваров', t.camp + ' защиты');
  for (const v of t.units || []) body += row(titleOf(v.type), 'Дом №' + v.owner + ' · ' + v.hp + '%');
  const foreign = t.c?.owner || t.units?.find((u) => u.owner !== h.seat)?.owner || t.owner;
  if (foreign && foreign !== h.seat)
    body += button('Открыть дипломатию', 'diplo', { id: foreign }, 'wide');
  if (t.c?.owner === 0)
    body += group(
      'Вольный город',
      row('Влияние', fmt(h.minor?.[t.k] || 0)) +
        (t.market
          ? row(
              'Заказ рынка',
              t.market.available
                ? t.market.grain +
                    ' пищи → ' +
                    t.market.reward +
                    ' зол. · +' +
                    t.market.gain +
                    ' влияния'
                : 'Сегодня заказ уже принят'
            ) +
            row('Рыночный сбор', t.market.fee + ' зол.') +
            row('Покровитель', t.market.patron ? 'Дом №' + t.market.patron : 'Место свободно') +
            (t.market.claim
              ? row('Слово совета', 'Дом №' + t.market.claim.seat + ' · удержать первенство 6 часов')
              : '') +
            (t.market.defenseDue
              ? row(
                  'Поручение покровителю',
                  'Уничтожить лагерь до ' +
                    new Date(wallDate(t.market.defenseDue)).toISOString().slice(0, 16).replace('T', ' ') +
                    ' UTC'
                )
              : '') +
            (t.market.influence >= 60 && t.market.patron !== h.seat && t.market.claim?.seat !== h.seat
              ? button('Заявить покровительство', 'order', { action: 'claimCouncil', k: t.k }, 'wide')
              : '') +
            '<p>При 30 влияния рынок улучшает условия. Для покровительства удерживайте первое место и 60 влияния в течение 6 часов.</p>'
          : '') +
        button('Посольство · 50 золота', 'order', { action: 'envoy', k: t.k }, 'wide') +
        '<p>Уничтожьте лагерь в этих землях, чтобы получить 50 влияния. Город можно захватить отрядом ближнего боя.</p>'
    );
  if (t.c?.owner > 0 && h.tech.includes('Printing Press'))
    body += button('Отправить разведчика', 'order', { action: 'spy', k: t.k }, 'wide');
  return body;
}
export function stockBar(h) {
  const items = [
    ['◈', 'Золото', 'gold'],
    ['✧', 'Наука', 'science'],
    ['❖', 'Культура', 'culture'],
    ['✦', 'Вера', 'faith'],
    ['☼', 'Счастье', 'happiness']
  ];
  return items
    .map(([mark, name, k]) => {
      const gain = h.cities.reduce((sum, c) => sum + (c.yields[k] || 0), 0);
      const stock = k === 'happiness' ? (h.happy ?? 9) : h[k];
      return (
        '<span tabindex="0" data-stat="' +
        k +
        '" aria-label="' +
        esc(name + ' ' + fmt(stock)) +
        '"><em>' +
        mark +
        '</em><small>' +
        name +
        '</small><b>' +
        fmt(stock) +
        '</b>' +
        (k !== 'happiness' && gain ? '<i>(' + (gain >= 0 ? '+' : '') + fmt(gain) + ')</i>' : '') +
        '</span>'
      );
    })
    .join('');
}

export function combatTimer(label, start, end, done) {
  return (
    '<div tabindex="0" class="combat-meter" data-start="' +
    start +
    '" data-end="' +
    end +
    '" data-done="' +
    esc(done) +
    '"><div><b>' +
    esc(label) +
    '</b><output aria-live="off"></output></div><progress max="1" value="0" aria-label="' +
    esc(label) +
    '"></progress></div>'
  );
}
export function wallMeter(c) {
  return (
    '<div tabindex="0" class="combat-meter walls"><div><b>Прочность стен</b><span>' +
    c.hp +
    ' / 180</span></div><progress max="180" value="' +
    c.hp +
    '" aria-label="Прочность стен"></progress></div>'
  );
}
