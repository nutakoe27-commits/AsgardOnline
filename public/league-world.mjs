import { fieldLabels } from './troop-signals.mjs';
import { cityAttention, followingOrder } from './planning.mjs';
import { rules as R } from './season-rules.mjs';
import { esc, button, fmt, group, row, titleOf, yieldDetails, yieldIcon, statName } from './league-council.mjs';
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
export function houseDecisions(h) {
  const results = [];
  const add = (priority, kind, id, text) => results.push({ priority, kind, id, key: kind + '/' + (id ?? ''), text });
  for (const c of h.cities) {
    const reason = cityAttention(c);
    if (!reason) continue;
    if (c.siege) add(0, 'front', c.k, c.name + ' под осадой');
    else if (c.threat) add(2, 'threat', c.k, c.name + ' · ' + reason);
    else add(5, c.outfits?.length && !c.governor ? 'outfit' : 'city', c.k, c.name + ' · ' + reason);
  }
  for (const u of h.units) {
    const name = titleOf(u.type);
    if (u.hold) add(3, 'taskDesk', u.id, name + ' · ' + u.hold.reason);
    else if (u.orderIssue && h.guard?.unit !== u.id) add(3, 'unit', u.id, name + ' · ' + u.orderIssue);
    else if (u.trip?.paused) add(3, 'unit', u.id, name + ' · рейс приостановлен');
    else if (u.combat && !u.combat.attacking) add(1, 'unit', u.id, name + ' под атакой');
    else if (!u.duty && !u.due && !u.fort && !u.combat && !u.trip && !u.assault && !u.escortFor && h.guard?.unit !== u.id) {
      if (u.type === 'Settler') add(4, 'settler', u.id, name + ' · выбрать место для города');
      else add(8, 'unit', u.id, name + ' · ожидает приказа');
    }
  }
  if (!h.target && h.research.length) add(6, 'science', null, 'Выбрать исследование');
  if (h.policiesAvailable.length && h.culture >= h.policyCost) add(7, 'policy', null, 'Принять институт');
  if (!h.religion && h.faith >= 10) add(7, 'faith', null, 'Основать пантеон');
  return results.sort((a, b) => a.priority - b.priority);
}

export function unitOrders(h, u, t, now, speed = 1) {
  if (u.militiaUntil)
    return ['<span>Ополчение держит позицию ещё '+marchTime(u.militiaUntil-now,speed)+'</span>'];
  const orders = [],
    add = (label, act, args, primary = false) =>
      orders.push(button(label, act, args, primary ? 'primary' : ''));
  if (u.combat) {
    if (u.combat.attacking) add('Прекратить атаку', 'order', { action: 'stop', id: u.id }, true);
    if (u.combat.exits?.length)
      add('Отступить · −' + u.combat.retreatLoss + ' ОЗ', 'target', { kind: 'retreat', id: u.id }, true);
    if (u.autoExplore) add('Остановить авторазведку', 'order', { action: 'stopExplore', id: u.id });
    return orders;
  }
  if (u.duty) {
    add('Снять поручение · ' + fieldLabels[u.duty.kind], 'order', {action:'endDuty',id:u.id}, true);
    return orders;
  }
  if (u.chase || u.assault) {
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
  if (u.hold) {
    add('Разобрать остановку', 'taskDesk', { id:u.id }, true);
    return orders;
  }
  const taskButton = (label, primary = true) => add(label, 'target', { kind:'task', id:u.id }, primary);
  if (u.autoExplore) {
    add('Остановить авторазведку', 'order', { action: 'stopExplore', id: u.id });
    return orders;
  }
  if (u.due) {
    const follow = followingOrder(u);
    if (follow) taskButton(follow);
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
  if (u.type === 'Worker' || u.type === 'Work Boats') taskButton(u.type === 'Work Boats' ? 'Освоить акваторию' : 'Улучшить землю');
  if (u.type === 'Scout') {
    if (h.guard?.unit !== u.id) add('Авторазведка', 'order', { action: 'autoExplore', id: u.id }, true);
    if (h.guard?.unit !== u.id) add(fieldLabels.observe, 'target', {kind:'observe', id:u.id});
    taskButton('Разведать вручную', h.guard?.unit === u.id);
  }
  if (u.type === 'Caravan' && h.cities.some((c) => c.k === u.k))
    add('Отправить груз', 'freight', { id: u.id }, true);
  if (u.type === 'Worker' && h.tech.includes('The Wheel'))
    add('Проложить тракт', 'target', { kind: 'tract', id: u.id }, true);
  if (u.type === 'Settler') add('Основать город', 'found', { id: u.id }, true);
  const weapon = R.units[u.type];
  if (h.pursuitOrders && !weapon.unitType.includes('Civilian') && (weapon.strength || weapon.rangedStrength))
    add('Атаковать', 'target', {kind:'pursue', combatOnly:true, id:u.id}, !orders.length);
  else if (weapon.rangedStrength && !(u.reloadUntil > now))
    add('Выбрать цель обстрела', 'target', { kind:'shot', id:u.id }, !orders.length);
  else if (!weapon.rangedStrength && weapon.strength && !weapon.unitType.includes('Civilian'))
    add('Атаковать', 'target', { kind:'move', combatOnly:true, id:u.id }, !orders.length);
  const upgrade = R.units[R.units[u.type].upgradesTo];
  if (u.promotionsAvailable.length || (upgrade && (!upgrade.requiredTech || h.tech.includes(upgrade.requiredTech))))
    add('Улучшить', 'promotions', {id:u.id});
  add('Проложить маршрут', 'target', { kind: 'move', id: u.id }, !orders.length);
  add('План поручений', 'taskDesk', {id:u.id});
  for (const n of u.projects)
    add(titleOf(n) + ' · ' + marchTime((R.improvements[n].turnsToBuild || 3) * 300000, speed), 'order', {
      action: 'work',
      id: u.id,
      name: n
    });
  add(u.fort ? 'Снять укрепление' : 'Укрепиться и лечиться', 'order', { action: 'fort', id: u.id });
  if (u.faithOf && u.charges > 0) add('Распространить веру', 'target', { kind: 'spread', id: u.id });
  if (R.units[u.type].uniques?.includes('Spaceship part'))
    add('Собрать часть корабля', 'order', { action: 'assemble', id: u.id });
  if (u.type.startsWith('Great ')) {
    if (u.type !== 'Great Admiral') add('Великое улучшение', 'order', { action: 'greatWork', id: u.id });
    add('Покровительство', 'target', { kind: 'patron', id: u.id });
    if (['Great Scientist', 'Great Merchant', 'Great Engineer', 'Great Artist'].includes(u.type))
      add('Использовать способность', 'order', { action: 'great', id: u.id });
  }
  if (t?.work && t.owner !== h.seat)
    add('Разграбить улучшение', 'order', { action: 'pillage', id: u.id });
  return orders;
}
export function landSummary({ incomeTitle, income, features, notice }) {
  const sections = [];
  if (income) {
    const amounts = income.map(([label, value]) =>
      '<div><dt aria-label="' + esc(label) + '">' + yieldIcon(Object.keys(statName).find(key => (key === 'production' ? 'производство' : statName[key].toLowerCase()) === label)) + '<span class="yield-label">' + esc(label) + '</span></dt><dd>' + (value > 0 ? '+' : '') + esc(value) + '</dd></div>');
    sections.push('<section><h4>' + esc(incomeTitle) + '</h4>' + (amounts.length
      ? '<dl class="land-income">' + amounts.join('') + '</dl>'
      : '<span>Нет выработки</span>') + '</section>');
  }
  if (features.length) sections.push('<section><h4>Особенности</h4><ul class="land-features">' +
    features.map(([name, detail]) => '<li><b>' + esc(name) + '</b>' +
      (detail ? '<span>' + esc(detail) + '</span>' : '') + '</li>').join('') + '</ul></section>');
  return '<div class="land-summary" role="region" aria-label="Сведения о земле" tabindex="0">' + (notice ? '<p>' + esc(notice) + '</p>' : '') +
    (sections.length ? '<div class="land-columns">' + sections.join('') + '</div>' : '') + '</div>';
}

export function tilePanel(h, t, wallDate = at => at) {
  if (!t) return '<p>Эта земля скрыта туманом. Отправьте отряд на разведку.</p>';
  let body = row('Местность', titleOf(t.g));
  if (t.work?.road) body += row('Сообщение', titleOf(t.work.road));
  if (t.ford) body += row('Переправа', 'Караван входит и выходит за половину обычного перехода. Свободную переправу занимает отряд ближнего боя. Владелец определяет условия транзита.');
  if (t.river) body += row('Вода', 'Река');
  if (t.landmark) body += row('Чудо природы', titleOf(t.landmark));
  if (t.n) body += row('Ресурс', titleOf(t.n));
  if (t.work?.improvement) body += row('Улучшение', titleOf(t.work.improvement));
  if (!t.v && t.remembered)
    body += row('Отметка разведки', t.remembered.name) +
      '<p>Поселение вне обзора. Подведите отряд, чтобы узнать, кто им владеет и какие войска там стоят.</p>';
  if (t.v) {
    body += '<details class="tile-yields"><summary>Доход и обработка участка</summary>' + yieldDetails(t, h.tech);
    const city = h.cities?.find((c) => c.land.includes(t.k));
    if (city)
      body += row(
        'Работа участка',
        city.k === t.k ? 'Городской центр' : city.worked.includes(t.k) ? 'Обрабатывается' : 'Свободен'
      );
    body += '</details>';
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
  const actions = [];
  if (t.c?.owner === h.seat) actions.push(button('Управление городом','city',{id:t.k},'primary'));
  if (foreign && foreign !== h.seat) actions.push(button('Переговоры с домом','diplo',{id:foreign}));
  if (t.v && t.c?.owner === 0) actions.push(button('Совет вольного города','minorDiplomacy',{id:t.k}));

  if (t.c?.owner > 0 && h.tech.includes('Printing Press'))
    actions.push(button('Отправить разведчика', 'order', { action: 'spy', k: t.k }));
  return (actions.length ? '<div class="tile-contacts">'+actions.join('')+'</div>' : '') + body;
}
export function minorDiplomacy(h,t,wallDate) {
  return group(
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
            '<details><summary>Как получить покровительство</summary><p>При 30 влияния рынок улучшает условия. Для покровительства удерживайте первое место и 60 влияния в течение 6 часов.</p></details>'
          : '') +
        button('Посольство · 50 золота', 'order', { action: 'envoy', k: t.k }, 'wide') +
        '<p>Уничтожьте лагерь в этих землях, чтобы получить 50 влияния. Город можно захватить отрядом ближнего боя.</p>'
    );
}
export function stockBar(h) {
  const sign = n => (n >= 0 ? '+' : '') + fmt(n);
  return ['gold','science','culture','faith','happiness','production','food'].map(key => {
    const name = key === 'production' ? 'Производство' : statName[key];
    const total = h.cities.reduce((sum,c) => sum + (c.yields[key] || 0),0);
    const local = key === 'food' || key === 'production';
    const value = local ? sign(total) : fmt(key === 'happiness' ? h.happy ?? 9 : h[key]);
    const gain = h.hourlyIncome?.[key]?.net ?? total;
    return '<span tabindex="0" role="button" data-click-help data-stat="'+key+'" aria-label="'+esc(name+' '+value+(local?' за игровой час':''))+'"><em>'+
      yieldIcon(key)+'</em><small>'+name+'</small><b>'+value+'</b>'+
      (!local && key !== 'happiness' && gain ? '<i>('+sign(gain)+')</i>' : '')+'</span>';
  }).join('');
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
