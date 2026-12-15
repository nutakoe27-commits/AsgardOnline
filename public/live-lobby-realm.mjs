import { esc, icon, link, facts, badge, table as baseTable } from './live-lobby-view.mjs';
import { automationOf, priorities } from './kingdom-automation.mjs';
import { buildings, freeWorkers, materials, operating, outposts } from './kingdom-economy.mjs';
import { projectTime, recruitmentIssue, recruitmentProject, settlementTypes } from './kingdom-engine.mjs';
import { heroCollection, sagaTimeline, titleLadder, traditionChoices } from './kingdom-development.mjs';
import { bindKnowledge, chooseKnowledge, newKnowledgeView, renderKnowledge } from './kingdom-knowledge.mjs';
import {
  canSignTradeRoutes, disciplines, knowledge, knowledgeCost, knowledgeLimits, knowledgeStatus, masteryLimit,
  masterySpecializations, masteryStatus, progressOf, titles,
} from './kingdom-progress.mjs';
import { gods, ritualDuration } from './kingdom-season.mjs';
import { companies } from './kingdom-war.mjs';
import { col, row, valid } from './league-map.mjs';

const panel = (title, body) => '<section class="panel realm-panel"><h2>' + esc(title) + '</h2>' + body + '</section>';
const table = (headers, rows, caption) => baseTable(headers, rows, caption, { stack: true });
const columns = (content, aside) => '<div class="realm-columns"><div class="stack">' + content + '</div><aside class="stack">' + aside + '</aside></div>';
const title = (name, subtitle = '') => '<strong>' + esc(name) + '</strong>' + (subtitle ? '<small class="realm-sub">' + esc(subtitle) + '</small>' : '');
const empty = (text) => '<p class="muted">' + esc(text) + '</p>';
const unitName = (unit) => unit.name || companies[unit.kind]?.label || 'Дружина';
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const value = (amount) => amount == null ? '—' : number.format(amount);
const signed = (amount) => (amount > 0 ? '+' : '') + value(amount);
const coords = (k) => valid(k) ? col(k) + ' / ' + row(k) : '—';
const quote = (amounts) => Object.entries(amounts).map(([key, amount]) => materials[key] + ' ' + value(amount)).join(' · ');
const mine = (items, data) => (items ?? []).filter((item) => item.house === data.house.id && !item.foreign);
const cities = (data) => mine(data.cities, data);
const units = (data) => mine(data.companies, data);
const active = (data) => !(data.finished || data.result);
const atTime = (ms, data) => {
  if (!Number.isFinite(ms)) return '—';
  const date = new Date(ms);
  if (!Number.isFinite(date.getTime())) return '—';
  const minutes = Math.max(0, Math.ceil((ms - data.now) / 60_000));
  return '<time datetime="' + date.toISOString() + '">' +
    (minutes < 60 ? minutes + ' мин' : Math.floor(minutes / 60) + ' ч ' + minutes % 60 + ' мин') + '</time>';
};
const tickEta = (tick, data) => !active(data) || !Number.isFinite(data.nextTickAt) ? '—' :
  tick <= data.tick ? 'При выполнении условий' : atTime(data.nextTickAt + (tick - data.tick - 1) * data.step, data);

function mapLink(context, label, options) {
  return '<a class="button" href="' + esc(context.map(options)) + '">' + esc(label) + '</a>';
}

function selected(label, key, options, current = '') {
  return '<label><span>' + esc(label) + '</span><select required aria-label="' + esc(label) + '" name="' + esc(key) + '">' + options.map(([name, text]) =>
    '<option value="' + esc(name) + '"' + (String(name) === String(current) ? ' selected' : '') + '>' + esc(text) + '</option>').join('') +
    '</select></label>';
}

function numeric(label, name, min, max, initial = min) {
  return '<label>' + esc(label) + '<input required type="number" name="' + name + '" min="' + min +
    '" max="' + max + '" value="' + initial + '"></label>';
}

function choice(label, name, value, checked = false) {
  return '<label><input type="checkbox" name="' + name + '" value="' + esc(value) + '"' + (checked ? ' checked' : '') + '> ' +
    esc(label) + '</label>';
}

function order(label, command, options = {}) {
  const { fields = '', confirm = '', primary = false, locked = '', showReason = true } = options;
  return '<form class="' + (fields ? 'realm-order-fields' : 'realm-inline-order') + '" data-kingdom-order data-command="' +
    esc(JSON.stringify(command)) + '"' + (confirm ? ' data-confirm="' + esc(confirm) + '"' : '') + '>' + fields +
    '<button type="submit"' + (primary ? ' class="primary"' : '') + (locked ? ' disabled' : '') + '>' + esc(label) +
    '</button>' + (locked && showReason ? '<p class="realm-sub">' + esc(locked) + '</p>' : '') + '</form>';
}

function locked(data, reason) {
  return active(data) ? reason : 'Сезон завершён.';
}

function arrivalPanel(data) {
  const arrival = data.arrival;
  if (!arrival || !active(data) || !arrival.protectedUntil && !arrival.boostPercent && !arrival.finale) return '';
  return panel(arrival.finale ? 'Участие в финале' : 'Новая высадка',
    '<div class="stack">' +
    (arrival.protectedUntil ? '<p>Защита от нападений · ' + (arrival.finale ? 'до конца сезона' :
      'ещё ' + atTime(arrival.protectedUntil, data)) +
      '. Защищённый клан может развиваться, разведывать и сражаться с нейтральными противниками.</p>' : '') +
    (arrival.boostPercent ? '<p>Догоняющее развитие · +' + arrival.boostPercent +
      '% к базовому хозяйству, ещё до ' + atTime(arrival.boostUntil, data) + '.</p>' : '') +
    (arrival.finale ? '<p>Результаты финальных испытаний не входят в общий рейтинг.</p>' : arrival.protectedUntil ?
      order('Отказаться от защиты', { action: 'renounce-protection' },
        { confirm: 'Отказаться от защиты? Другие кланы смогут атаковать вас. Восстановить защиту нельзя.' }) : '') +
    '</div>');
}

function meter(label, amount, max) {
  return '<div class="realm-meter"><label><span>' + esc(label) + '</span><strong>' +
    value(amount) + ' / ' + value(max) + '</strong><progress value="' + amount + '" max="' + max + '"></progress></label></div>';
}

function records(headers, rows, caption, message) {
  return rows.length ? table(headers, rows, caption) : empty(message);
}

function eventRows(context, list, iconName = 'journal') {
  return '<ul class="realm-summary">' + list.map((item) => '<li>' + icon(iconName) + '<div>' +
    title(item.text, 'Игровой час ' + (item.tick + 1)) + '</div>' +
    (item.north ? mapLink(context, 'К соседу', { north: item.north, tile: item.canLocate && valid(item.k) ? item.k : null }) :
      item.canLocate && valid(item.k) ? mapLink(context, 'На карте', { tile: item.k }) : '') + '</li>').join('') + '</ul>';
}

function citySpec(city) {
  const profiles = { military: 'Военный центр', trade: 'Торговый центр', sea: 'Торговый порт',
    faith: 'Священный город', craft: 'Ремесленный центр', building: 'Ремесленный центр' };
  const weights = {};
  for (const kind of city.buildings) {
    const label = profiles[buildings[kind]?.specialty];
    if (label) weights[label] = (weights[label] ?? 0) + 1;
  }
  return Object.entries(weights).sort((a, b) => b[1] - a[1])[0]?.[0] ?? priorities[automationOf(city).priority]?.label;
}

function cityRows(data, city) {
  let total = 0;
  let estimate = city;
  return city.queue.map((item, index) => {
    total += Math.max(1, projectTime(estimate, item, data.house));
    if (item.action === 'build' && item.kind === 'workshop')
      estimate = { ...estimate, buildings: [...estimate.buildings, 'workshop'] };
    const reason = city.occupiedBy ? 'Поселение оккупировано.' : index === 0 ? city.productionHold : null;
    const due = !active(data) || city.productionHold || city.occupiedBy ? null : data.tick + total;
    return { item, city, index, due, state: reason ?? (city.productionHold ? 'Ждёт предыдущий заказ' : index ? 'В очереди' : 'В работе'),
      eta: due === null ? '—' : tickEta(due, data) };
  });
}

function townList(context, places, caption = 'Владения королевства', tab = 'construction', message = 'Здесь появятся поселения после основания.') {
  return records(['Владение', 'Жители', 'Свободно', 'Приоритет', 'Строительная очередь', 'Карта'],
    places.map((city) => [title(city.name, settlementTypes[city.kind]?.label + ' · ' + citySpec(city)), value(city.population),
      value(freeWorkers(city)), esc(priorities[automationOf(city).priority]?.label),
      city.occupiedBy ? 'Оккупировано' : city.queue.length ? esc(city.queue[0].label) : 'Свободна',
      mapLink(context, tab === 'economy' ? 'К работникам' : 'К поселению', { city: city.k, tab })]),
    caption, message);
}

function priorityPanel(data, places) {
  const editable = places.filter((city) => !city.occupiedBy);
  return panel('Экономический приоритет', editable.length ? order('Назначить выбранным', { action: 'bulk-priority' }, {
    primary: true, locked: locked(data),
    fields: '<div class="realm-options">' + editable.map((city) => choice(city.name, 'cities', city.k)).join('') + '</div>' +
      selected('Приоритет', 'priority', Object.entries(priorities).map(([key, item]) => [key, item.label])),
  }) : empty('Выберите свободные поселения, чтобы назначить общий приоритет.'));
}

function kingdom(tab, data, context) {
  const places = cities(data);
  const city = places.filter((place) => ['capital', 'city'].includes(place.kind));
  const villages = places.filter((place) => !['capital', 'city'].includes(place.kind));
  const posts = mine(data.outposts, data);
  const projects = places.flatMap((place) => cityRows(data, place));
  const free = places.filter((place) => !place.occupiedBy && !place.queue.length);
  const workers = places.reduce((sum, place) => sum + freeWorkers(place), 0);
  const population = places.reduce((sum, place) => sum + place.population, 0);
  const { admin } = data.forecast;
  const adminPanel = panel('Административная нагрузка', meter('Использовано', admin.used, admin.capacity) +
    '<p>Эффективность производства · ' + value(admin.efficiency) + '%.</p>' + link('Управление', 'realm/government'));
  const structures = projects.filter(({ item }) => item.action !== 'recruit');
  const jobs = () => records(['Заказ', 'Владение', 'Состояние', 'До завершения', 'Действие'], structures.map(({ item, city, state, eta }) =>
    [esc(item.label), esc(city.name), esc(state), eta, mapLink(context, 'К заказу', { city: city.k, tab: 'construction' })]),
  'Строительные очереди', 'Текущих заказов нет. Откройте город, чтобы начать стройку.');
  if (tab === 'cities' || tab === 'villages') {
    const group = tab === 'cities' ? city : villages;
    return columns(panel(tab === 'cities' ? 'Города' : 'Деревни и поселения', townList(context, group)),
      priorityPanel(data, group) + panel('Свободное строительство', link('Смотреть очереди', 'realm/construction')));
  }
  if (tab === 'outposts') return columns(panel('Аванпосты', records(['Объект', 'Поселение', 'Снабжение', 'Состояние', 'Карта'],
    posts.map((post) => [esc(outposts[post.kind]?.label), esc(places.find((place) => place.k === post.city)?.name ?? '—'),
      value(post.supply) + '%', post.occupiedBy ? 'Оккупирован' : post.damaged ? 'Требует ремонта' : operating(post) ? 'Действует' : 'Мало снабжения',
      mapLink(context, 'На карте', { tile: post.k })]), 'Аванпосты и снабжение',
    'Освойте доступный гекс на карте, чтобы построить аванпост.')), panel('Справка о добыче', link('Железная шахта', 'book/iron')));
  if (tab === 'construction') return columns(panel('Строительство', jobs()) +
    panel('Свободные очереди', townList(context, free, 'Поселения без заказов', 'construction',
      'Свободных очередей сейчас нет. Сроки и причины ожидания указаны рядом с заказами.')),
  panel('Столица', mapLink(context, 'К строительству', { city: data.house.capital, tab: 'construction' })));
  if (tab === 'population') return columns(panel('Распределение жителей', facts([['Всего жителей', value(population)],
    ['Свободны', value(workers)], ['Работники', value(places.reduce((sum, place) =>
      sum + Object.values(place.workers).reduce((total, count) => total + count, 0), 0))],
    ['В дружинах и наборе', value(places.reduce((sum, place) => sum + place.recruited, 0))]]) +
    townList(context, places, 'Жители и земля поселений', 'economy')), priorityPanel(data, places));
  if (tab === 'government') return columns(adminPanel + panel('Приоритеты владений', records(['Владение', 'Приоритет', 'Действие'],
    places.map((place) => [esc(place.name), esc(priorities[automationOf(place).priority]?.label),
      mapLink(context, 'К настройке', { city: place.k, tab: 'automation' })]), 'Текущие приоритеты', 'Поселений пока нет.')),
  panel('Правитель', '<p>' + esc(titles[data.house.title]?.label) + '</p>' + link('Титулы', 'development/titles', 'primary')) +
    priorityPanel(data, places));
  const calls = data.north?.events?.filter(e => e.urgent && (!e.deadline || e.deadline > data.now)) ?? [];
  const warnings = calls.length ? '<ul class="realm-summary">' + calls.map(e =>
    '<li data-warning>' + icon('alert') + '<div>' + title(e.title, e.body) +
    (e.deadline ? `<small data-until="${e.deadline}">${atTime(e.deadline, data)}</small>` : '') + '</div>' +
    mapLink(context, 'К решению', { north: e.id, tile: e.k }) + '</li>').join('') + '</ul>' : '';
  const urgent = data.house.events.filter((event) => ['battle', 'war', 'raid', 'siege', 'blocked'].includes(event.kind)).slice(0, 3);
  const issues = projects.filter(({ city: place, index }) => index === 0 && (place.productionHold || place.occupiedBy));
  const next = projects.filter(({ due }) => due !== null).sort((a, b) => a.due - b.due).slice(0, 4);
  return '<div class="stack">' + arrivalPanel(data) + facts([['Города', city.length], ['Деревни', villages.length], ['Аванпосты', posts.length],
    ['Жители', value(population)], ['Управление', value(admin.used) + ' / ' + value(admin.capacity)]]) +
    columns(panel('Требуют решения', warnings + (urgent.length ? eventRows(context, urgent, 'alert') : '') +
      (issues.length ? table(['Заказ', 'Причина', 'Карта'], issues.map(({ city: place, item, state }) =>
        [esc(item.label), esc(state), mapLink(context, 'К заказу', { city: place.k })]), 'Остановленные заказы') : '') +
      (!calls.length && !urgent.length && !issues.length ? empty('Срочных дел нет.') : '') +
      (free.length ? '<p>' + free.length + ' без текущей стройки.</p>' + link('Свободные очереди', 'realm/construction') : '')) +
      (data.north ? panel('Живой Север', '<div class="toolbar">' +
        mapLink(context, 'Соседи · ' + data.north.contacts.length, { pane: 'diplomacy' }) +
        mapLink(context, 'Рейтинги', { pane: 'kingdom', tab: 'ratings' }) + '</div>') : '') +
      panel('Поселения', townList(context, places.slice(0, 4)) + '<div class="toolbar">' +
        link('Все города', 'realm/cities') + link('Деревни', 'realm/villages') + '</div>'),
    adminPanel + panel('Ближайшие завершения', (next.length ? '<ul class="realm-flat">' + next.map(({ item, city, eta }) =>
      '<li><div>' + title(item.label, city.name) + '</div><span>' + eta + '</span></li>').join('') + '</ul>' :
      empty('Завершения появятся, когда начнутся строительство или набор.')) + '<div class="toolbar">' +
      link('К очередям', 'realm/construction', 'primary') + '</div>')) + '</div>';
}

const armyTabs = [
  ['companies', 'Все дружины', () => true],
  ['idle', 'Без приказов', (unit) => !unit.orders.length && !unit.autoScout],
  ['wounded', 'Раненые', (unit) => unit.people < (unit.maximum ?? companies[unit.kind].people)],
  ['supply', 'Мало снабжения', (unit) => unit.supply < 2],
  ['combat', 'В бою', (unit) => ['attack', 'siege', 'raze-city'].includes(unit.orders[0]?.action)],
];
const orders = { march: 'Переход', wait: 'Ожидание', attack: 'Атака', siege: 'Осада',
  supply: 'Пополнение снабжения', fortify: 'Укрепление', 'raze-city': 'Разрушение укреплений' };
const unitOrder = (unit) => unit.autoScout ? 'Авторазведка' :
  unit.orders.length ? orders[unit.orders[0].action] ?? 'Приказ в очереди' : 'Без приказа';
const unitFacts = (unit) => facts([['Численность', value(unit.people) + ' / ' + value(unit.maximum ?? companies[unit.kind].people)],
  ['Мораль', value(unit.morale) + '%'], ['Снабжение', value(unit.supply) + ' / 3'], ['Опыт', value(unit.experience)]]);

function roster(context, data, group) {
  return group.length ? '<div class="realm-roster">' + group.map((unit) =>
    '<article><div class="realm-roster-title">' + icon(companies[unit.kind]?.naval ? 'ship' : 'army') +
      '<div>' + title(unitName(unit), (cities(data).find((city) => city.k === unit.k)?.name ?? 'Гекс ' + coords(unit.k))) + '</div>' +
      badge(unitOrder(unit), ['attack', 'siege'].includes(unit.orders[0]?.action) ? 'danger' : unit.autoScout ? 'good' : '') +
      '</div>' + unitFacts(unit) + '<div class="toolbar">' +
      link('Карточка дружины', 'armies/unit-' + unit.id) + mapLink(context, 'На карте', { tile: unit.k, unit: unit.id }) + '</div></article>'
    ).join('') + '</div>' : empty('Дружин с таким состоянием сейчас нет.');
}

function armies(tab, data, context) {
  const company = units(data);
  if (tab.startsWith('unit-')) {
    const unit = company.find((item) => item.id === tab.slice(5));
    return unit ? columns(panel(unitName(unit), unitFacts(unit) + '<p>' + esc(unitOrder(unit)) + ' · ' + coords(unit.k) + '</p>' +
      (unit.autoScout?.reason ? '<p>' + esc(unit.autoScout.reason) + '</p>' : '') +
      (unit.orders[0]?.blocked ? '<p>' + esc(unit.orders[0].blocked) + '</p>' : '') +
      '<div class="toolbar">' + mapLink(context, 'К дружине на карте', { tile: unit.k, unit: unit.id }) +
      (unit.kind === 'scout' ? link('Справка о разведчиках', 'book/scout') : '') + '</div>'),
    panel('Военный штаб', link('Ко всем дружинам', 'armies/companies'))) :
      panel('Дружина выбыла', empty('Выберите действующую дружину в списке.') + link('К дружинам', 'armies/companies'));
  }
  if (tab === 'fleet') return columns(panel('Флот', roster(context, data, company.filter((unit) => companies[unit.kind]?.naval))),
    panel('Строительство корабля', '<p>Для спуска драккара нужна верфь и свободный морской гекс.</p>' +
      link('К мобилизации', 'armies/mobilization')));
  if (tab === 'garrisons') return panel('Городские гарнизоны', table(['Владение', 'Дружина', 'Численность', 'Действие'],
    cities(data).map((city) => {
      const troops = company.filter((unit) => unit.k === city.k && !companies[unit.kind]?.naval);
      return [esc(city.name), troops.length ? troops.map((unit) => esc(unitName(unit))).join(', ') : 'Без гарнизона',
        troops.length ? value(troops.reduce((sum, unit) => sum + unit.people, 0)) : '—',
        mapLink(context, 'На карте', { city: city.k, tab: 'army' })];
    }), 'Защита городов'));
  if (tab === 'commanders') {
    return panel('Командиры и наместники', clanChoices('heroes', data, context));
  }
  if (tab === 'mobilization') {
    const citiesWithQueue = cities(data).flatMap((city) => cityRows(data, city)).filter(({ item }) => item.action === 'recruit');
    return columns(panel('Очередь набора', records(['Дружина', 'Поселение', 'Срок', 'Состояние', 'Действие'],
      citiesWithQueue.map(({ city, item, eta, state }) => [esc(item.label), esc(city.name), eta, esc(state),
        mapLink(context, 'К заказу', { city: city.k, tab: 'army' })]), 'Набор дружин', 'Очереди набора свободны.')) +
      panel('Требования к набору', table(['Дружина', 'Стоимость', 'Требования'], Object.keys(companies)
        .map((kind) => recruitmentProject(data.house, kind)).filter(Boolean)
        .map((project) => [esc(project.label), esc(quote(project.cost)),
          esc((project.mercenary ? 'Наём' : value(project.people) + ' жителей') +
            (project.building ? ' · ' + buildings[project.building].label : ''))]), 'Состав и стоимость')),
    panel('Поселения', '<div class="realm-options">' + cities(data).filter((city) => !city.occupiedBy).map((city) => {
      const scout = recruitmentIssue(city, recruitmentProject(data.house, 'scout'), city.hasDock);
      return mapLink(context, city.name + ' · ' + freeWorkers(city) + ' своб.', { city: city.k, tab: 'army' }) +
        (scout?.text ? '<small>' + esc(scout.text) + '</small>' : '');
    }).join('') + '</div>'));
  }
  if (tab === 'reports') {
    const events = data.house.events.filter((event) => ['battle', 'war', 'raid', 'occupation', 'siege'].includes(event.kind));
    return panel('Военные отчёты', events.length ? eventRows(context, events, 'army') : empty('Военных событий пока нет.'));
  }
  const [picked, label, filter] = armyTabs.find(([key]) => key === tab) ?? armyTabs[0];
  return columns(panel(label, '<nav class="toolbar" aria-label="Фильтры дружин">' + armyTabs.map(([key, name]) =>
    link(name, 'armies/' + key, key === picked ? 'selected' : '')).join('') + '</nav>' +
    roster(context, data, company.filter(filter))), panel('Сводка', facts([
      ['Всего дружин', company.length], ['Без приказов', company.filter(armyTabs[1][2]).length],
      ['Мало снабжения', company.filter(armyTabs[3][2]).length],
    ]) + '<div class="toolbar">' + link('К мобилизации', 'armies/mobilization', 'primary') + '</div>'));
}

const dealLabels = { offered: 'Предложение', waiting: 'Ожидает ресурсов или доставки', travel: 'Караван в пути',
  blocked: 'Маршрут заблокирован', intercepted: 'Караван перехвачен', 'sea-danger': 'Морское чудовище',
  'awaiting-toll': 'Ожидает серебра для пошлины', 'awaiting-arrival': 'Ждёт окончания стартовой поддержки' };
const gatherable = Object.entries(materials).filter(([key]) => key !== 'silver');

function tradeRules(data) {
  const restriction = data.trade.arrivalTradeRestriction;
  return panel(data.trade.open ? 'Казна и заявки' : 'Доступ к рынку', (restriction ? '<p>' + esc(restriction) + '</p>' : '') +
    (data.trade.open ? facts([['Серебро', value(data.house.stock.silver)],
    ['Открытые заявки', data.trade.offers.filter((offer) => offer.own).length + (data.trade.bids ?? []).filter((bid) => bid.own).length],
    ['Караваны в пути', data.trade.contracts.filter((deal) => deal.cargo).length]]) :
    '<p>Для заявки нужен работающий рынок. Рынок открывает «Купеческое дело».</p><div class="toolbar">' +
    link('К знаниям', 'development/commerce') + link('К стройке', 'realm/construction') + '</div>'));
}

function priceChart(history, material) {
  const values = history.slice(-8).filter(({ amount }) => amount > 0).map(({ tick, amount, price }) => [tick, price / amount]);
  if (!values.length) return empty('История появится после рыночных сделок с этим ресурсом.');
  const max = Math.max(...values.map((entry) => entry[1]));
  return '<figure class="realm-chart"><figcaption>' + esc(materials[material]) +
    ' <span>Серебро за единицу по игровым часам</span></figcaption><ol style="--columns:' + values.length + '">' + values.map(([tick, rate]) =>
    '<li><div class="realm-bar" style="--level:' + Math.max(12, Math.round(100 * rate / max)) + '%">' +
    '<strong>' + value(rate) + '</strong></div><small>' + (tick + 1) + '</small></li>').join('') + '</ol></figure>';
}

function listingTable(data, mineOnly = false) {
  const listings = [...data.trade.offers.map((offer) => ({ ...offer, party: offer.seller })),
    ...(data.trade.bids ?? []).map((bid) => ({ ...bid, party: bid.buyer, want: true }))];
  const rows = listings.filter((item) => !mineOnly || item.own).map((item) => {
    const action = item.want ? (item.own ? 'withdraw-bid' : 'fill-bid') : (item.own ? 'withdraw-offer' : 'buy');
    const label = item.own ? 'Снять заявку' : item.want ? 'Продать' : 'Купить';
    const materialRoom = data.forecast.capacity[item.material] - data.house.stock[item.material];
    const silverRoom = data.forecast.capacity.silver - data.house.stock.silver;
    const needsRoom = item.want ? silverRoom < item.price : materialRoom < item.amount;
    const noRoom = item.want ? 'В казне нет места для серебра.' : 'В хранилище нет места для этого объёма.';
    const reason = item.own ? needsRoom ? noRoom : '' :
      data.trade.arrivalTradeRestriction || (!data.trade.open ? 'Требуется работающий рынок.' : item.hostile ? 'Торговля с враждебным домом недоступна.' :
        needsRoom ? noRoom : item.want && data.house.stock[item.material] < item.amount ? 'Не хватает ресурсов для продажи.' :
          !item.want && data.house.stock.silver < item.price ? 'Не хватает серебра.' : '');
    return [title(materials[item.material], (item.want ? 'Покупка' : 'Продажа') + ' · ' + (item.party ?? 'Дом')),
      value(item.amount), value(item.price / item.amount), value(item.price),
      order(label, { action, id: item.id }, { locked: locked(data, reason), confirm: !item.own ?
        (item.want ? 'Продать ' + item.amount + ' ед. за ' + item.price + ' серебра?' :
          'Купить ' + item.amount + ' ед. за ' + item.price + ' серебра?') : '' })];
  });
  return records(['Ресурс', 'Единиц', 'За единицу', 'Серебро', 'Действие'], rows, mineOnly ? 'Мои заявки' : 'Рыночные заявки',
    mineOnly ? 'Своих заявок пока нет. Создайте заявку справа.' : 'На рынке пока нет заявок.');
}

function dealPanel(data, context, recurring) {
  const deals = data.trade.contracts.filter((deal) => !recurring || deal.recurring);
  return records(['Партнёр', 'Условия', 'Следующая поставка', 'Состояние', 'Действие'], deals.map((deal) => {
    const partner = data.contacts.find((house) => house.id === (deal.mine ? deal.buyer : deal.seller));
    const condition = deal.paused ? deal.cargo ? 'В пути · новые рейсы приостановлены' : 'Приостановлен' : dealLabels[deal.state] ?? 'Ожидает';
    const action = deal.recurring && deal.state !== 'offered' ?
      order(deal.paused ? 'Возобновить' : 'Приостановить', { action: deal.paused ? 'resume-deal' : 'pause-deal', id: deal.id },
        { locked: locked(data), confirm: deal.paused ? '' : 'Приостановить новые рейсы? Груз в пути продолжит движение.' }) : '';
    const clock = deal.cargo ? deal.state === 'travel' ? 'Около ' +
      tickEta(Math.max(data.tick + 1, deal.next) + deal.cargo.path.length, data) : 'Ожидает прохода' :
      deal.paused ? '—' : deal.state === 'offered' ? 'После принятия' : tickEta(deal.next, data);
    return [title(partner?.name ?? 'Другой дом', deal.recurring ? 'Регулярный маршрут' : 'Разовая сделка'),
      esc(value(deal.amount) + ' ' + materials[deal.material] + ' ↔ ' + value(deal.receiving) + ' ' + materials[deal.wanted]),
      clock, esc(condition), '<div class="toolbar">' +
      (deal.state === 'offered' && !deal.mine ? order('Принять', { action: 'accept-deal', id: deal.id }, { locked: locked(data) }) : '') +
      (deal.cargo && valid(deal.cargo.k) ? mapLink(context, 'К каравану', { tile: deal.cargo.k }) : '') +
      action + order('Закрыть договор', { action: 'cancel-deal', id: deal.id }, {
        locked: locked(data), confirm: deal.cargo ? 'Закрыть договор и вернуть груз отправителю?' : 'Закрыть договор?',
      }) + '</div>'];
  }), recurring ? 'Принятые и предложенные маршруты' : 'Торговые договоры',
  recurring ? 'Регулярных маршрутов пока нет. Предложите договор с регулярной поставкой.' : 'Текущих договоров пока нет.');
}

function tradingLimits(data, context) {
  const places = cities(data).filter((city) => !city.occupiedBy);
  return panel('Лимиты автоторговли', (places.length ? places.map((city) => {
    const automation = automationOf(city);
    return '<details><summary>' + esc(city.name) + ' · ' + value(automation.budget) + ' серебра за игровой час</summary>' +
      order('Сохранить лимиты', { action: 'automation', city: city.k, priority: automation.priority, workers: automation.workers,
        repairs: automation.repairs, garrison: automation.garrison, project: automation.project },
      { locked: locked(data), fields: numeric('Резерв провизии', 'reserve', 0, 10000, automation.reserve) +
        numeric('Бюджет в серебре за игровой час', 'budget', 0, 1000, automation.budget) +
        choice('Докупать материалы для проекта', 'buyMissing', '1', automation.buyMissing) }) + '</details>';
  }).join('') : empty('Откройте свободное поселение для настройки лимитов.')) +
    mapLink(context, 'Приоритет столицы', { city: data.house.capital, tab: 'automation' }));
}

function trade(tab, data, context) {
  const activity = data.trade.activity ?? [];
  const history = data.trade.history ?? {};
  const picked = tab.startsWith('price-') && Object.hasOwn(materials, tab.slice(6)) ? tab.slice(6) :
    Object.keys(history).find((key) => history[key].length) ?? 'iron';
  const analytics = tab === 'analytics' || tab.startsWith('price-');
  const materialLinks = '<nav class="toolbar" aria-label="Ресурсы графика">' + gatherable.map(([key, label]) =>
    link(label, 'trade/price-' + key, key === picked ? 'selected' : '')).join('') + '</nav>';
  if (tab === 'orders') {
    const fields = selected('Ресурс', 'material', gatherable) + numeric('Количество', 'amount', 1, 500, 10) +
      numeric('Общая цена в серебре', 'price', 1, 10000, 25);
    return columns(panel('Мои заявки', listingTable(data, true)), tradeRules(data) +
      (data.trade.open ? panel('Новая заявка', order('Разместить заявку', {}, { fields:
        selected('Тип заявки', 'action', [['sell', 'Продать ресурсы'], ['bid', 'Купить ресурсы']]) + fields,
        primary: true, locked: locked(data, data.trade.arrivalTradeRestriction) })) : ''));
  }
  if (tab === 'routes') return columns(panel('Торговые маршруты', dealPanel(data, context, true)),
    panel('Создать маршрут', '<p>Регулярный караван отправляется по принятому договору.</p>' + link('К договорам', 'trade/contracts', 'primary')));
  if (tab === 'contracts') {
    const partners = data.contacts.filter((house) => !house.atWar);
    return columns(panel('Договоры', dealPanel(data, context, false)), tradeRules(data) +
      panel('Новое предложение', data.trade.open && partners.length ? order('Предложить обмен', { action: 'offer-deal' },
        { primary: true, locked: locked(data, data.trade.arrivalTradeRestriction), fields: selected('Партнёр', 'buyer', partners.map((house) => [house.id, house.name])) +
          selected('Предлагаем', 'material', gatherable) + numeric('Количество для отправки', 'amount', 1, 500, 10) +
          selected('Получаем', 'wanted', Object.entries(materials), 'silver') + numeric('Количество для получения', 'receiving', 1, 500, 20) +
          (canSignTradeRoutes(data.house) ? choice('Регулярная поставка', 'recurring', '1') :
          '<small>Регулярные поставки открывают торговые договоры или караванная гильдия.</small>') }) :
        empty('Для прямого обмена нужны рынок и контакт с мирным домом.')));
  }
  if (tab === 'storage') return columns(panel('Склады', table(['Ресурс', 'Запас', 'Изменение за час', 'Прогноз через 6 игр. ч'],
    Object.entries(materials).map(([key, name]) => {
      const rate = data.forecast.production[key] - data.forecast.consumption[key];
      const available = data.house.stock[key]; const cap = data.forecast.capacity[key];
      return [esc(name), value(available) + ' / ' + value(cap), signed(rate), value(Math.max(0, Math.min(cap, available + 6 * rate)))];
    }), 'Прогноз при текущем расходе')), tradingLimits(data, context));
  if (analytics) {
    const recent = activity.filter(({ tick }) => tick > data.tick - 24);
    const historyRows = gatherable.filter(([key]) => data.trade.prices[key] !== undefined || history[key]?.length).map(([key, name]) => [
      esc(name), value(data.trade.prices[key]), value((history[key] ?? []).filter(({ tick }) => tick > data.tick - 24)
        .reduce((sum, item) => sum + item.amount, 0)),
    ]);
    return columns(panel('Динамика цен', materialLinks + priceChart(history[picked] ?? [], picked)) +
      panel('Рынок за последние сутки', records(['Ресурс', 'Текущая цена', 'Объём за 24 игр. ч'], historyRows,
        'Торговля по ресурсам', 'Сделок за этот период пока нет.')),
    panel('Торговля вашего королевства', facts([['Получено серебра', value(recent.reduce((sum, item) => sum + item.earned, 0))],
      ['Потрачено серебра', value(recent.reduce((sum, item) => sum + item.spent, 0))],
      ['Сделок', value(recent.reduce((sum, item) => sum + item.deals, 0))],
      ['Поставок', value(recent.reduce((sum, item) => sum + item.shipments, 0))]]) +
      '<p>Последние 24 игровых часа.</p>'));
  }
  const fair = data.trade.fair;
  const wandering = fair && data.trade.open ? panel('Странствующие торговцы',
    '<p>' + esc(materials[fair.material]) + ' · ' + value(fair.amount) + ' за ' + value(fair.price) + ' серебра</p>' +
    order('Купить припасы', { action: 'buy-fair', day: fair.day }, { locked: locked(data, fair.bought ? 'Предложение уже использовано.' :
      data.house.stock.silver < fair.price ? 'Не хватает серебра.' : '') })) : '';
  return columns(panel('Рынок', priceChart(history[picked] ?? [], picked) +
    link('К аналитике', 'trade/analytics') + listingTable(data)), tradeRules(data) + wandering +
    panel('Управление торговлей', '<div class="toolbar">' + link('Купить или продать', 'trade/orders', 'primary') +
      link('Смотреть склады', 'trade/storage') + link('К маршрутам', 'trade/routes') + '</div>'));
}

const knowledgeViews = new Map();
const clanSelections = new Map();
const developmentKey = (data, { world, season }) => [world, season, data.house.id].join('/');
const knowledgeOptions = (data) => ({ order, enabled: active(data) });

function knowledgeView(data, context) {
  const { tab, query } = context;
  const key = developmentKey(data, context);
  if (!knowledgeViews.has(key)) knowledgeViews.set(key, newKnowledgeView());
  const view = knowledgeViews.get(key);
  const kind = query?.get('knowledge');
  if (kind && kind !== view.linkedKnowledge && Object.hasOwn(knowledge, kind)) chooseKnowledge(view, kind);
  else if (tab !== view.tab && Object.hasOwn(disciplines, tab)) {
    const first = Object.keys(knowledge).find((kind) => knowledge[kind].path === tab);
    chooseKnowledge(view, first);
  }
  view.tab = tab;
  view.linkedKnowledge = kind;
  return view;
}

function renderClanChoices(tab, data, context) {
  const { house } = data;
  const current = clanSelections.get(developmentKey(data, context));
  if (tab === 'heroes') return heroCollection(house, { selected: current?.hero,
    cities: cities(data), units: units(data), order, enabled: active(data) });
  return titleLadder(house, (next) => order('Принять титул', { action: 'title' }, { primary: true,
    locked: locked(data, next.available ? '' : 'Требования к титулу ещё не выполнены.') }), current?.title);
}

function clanChoices(tab, data, context) {
  return '<div data-realm-clan-choice="' + tab + '">' + renderClanChoices(tab, data, context) + '</div>';
}

export function bindRealmDevelopment(host, data, context) {
  if (!data?.house) return;
  if (context.id === 'development' && host.querySelector('[data-knowledge-ui]'))
    bindKnowledge(host, data.house, knowledgeView(data, context), knowledgeOptions(data));
  const choices = host.querySelector('[data-realm-clan-choice]');
  if (!choices) return;
  choices.onclick = ({ target }) => {
    const button = target.closest('[data-development-title], [data-development-hero]');
    if (!button) return;
    const key = developmentKey(data, context);
    const field = button.hasAttribute('data-development-title') ? 'title' : 'hero';
    const selected = button.getAttribute('data-development-' + field);
    clanSelections.set(key, { ...clanSelections.get(key), [field]: selected });
    choices.innerHTML = renderClanChoices(choices.dataset.realmClanChoice, data, context);
    if (matchMedia('(max-width: 700px)').matches) choices.querySelector('[data-' + field + '-detail]')?.focus();
    else choices.querySelector('[data-development-' + field + '][aria-pressed="true"]')?.focus({ preventScroll: true });
  };
}

function development(tab, data, context) {
  const { house } = data;
  const progress = progressOf(house);
  const queued = progress.studies ?? [];
  const stock = panel('Прогресс сезона', facts([['Очки знаний', value(house.accounts.knowledge)],
    ['Открыто знаний', progress.learned.length + ' / ' + knowledgeLimits.studied], ['Очередь', queued.length + ' / ' + knowledgeLimits.queued]]) +
    link('К древу знаний', 'development/knowledge'));
  if (tab === 'titles') return panel('Титулы правителя', clanChoices('titles', data, context));
  if (tab === 'heroes') return panel('Герои клана', clanChoices('heroes', data, context));
  if (tab === 'saga') return panel('Личная сага', sagaTimeline(house, ({ k }) => mapLink(context, 'На карте', { tile: k })));
  if (tab === 'queue') return columns(panel('Очередь изучения', records(['Знание', 'Стоимость', 'Следующий шаг', 'Действие'],
    queued.map((kind, index) => {
      const item = knowledge[kind];
      if (!item) return null;
      const status = knowledgeStatus(house, kind);
      return [esc(item.label), value(knowledgeCost(house, kind)), index ? 'Ждёт предыдущего знания' :
        status.available ? 'Проверка в следующий игровой час' : esc(status.reason),
      order('Снять', { action: 'cancel-study', kind }, { locked: locked(data) })];
    }).filter(Boolean), 'Очередь открытий', 'Очередь пуста. Добавьте знание из выбранного направления.')), stock);
  if (tab === 'traditions') return panel('Традиции клана',
    '<p>Влияние · ' + value(house.accounts.influence) + '</p>' + traditionChoices(house, (kind, status) =>
      order('Принять традицию', { action: 'tradition', kind }, { locked: locked(data, status.reason) })));
  if (tab === 'mastery') return columns(panel('Мастерство', table(['Направление', 'Опыт', 'Специализация', 'Действие'],
    Object.entries(masterySpecializations).map(([kind, item]) => {
      const status = masteryStatus(house, kind);
      return [esc(disciplines[item.path]), value(progress.mastery[item.path] ?? 0) + ' / 20',
        title(item.label, item.effect), (progress.specializations ?? []).includes(kind) ? badge('Выбрана', 'good') :
          order('Выбрать', { action: 'mastery', kind }, { locked: locked(data, status.reason) })];
    }), 'Мастерство по направлениям')),
    panel('Слоты сезона', meter('Использовано', (progress.specializations ?? []).length, masteryLimit) +
      '<p>Опыт растёт от практики в соответствующем направлении.</p>'));
  const selected = knowledgeView(data, { ...context, tab });
  return panel('Древо знаний', renderKnowledge(house, selected, knowledgeOptions(data)) +
    '<div class="toolbar">' + link('Книга знаний', 'book/encyclopedia') + '</div>');
}

function ritualReason(data, kind) {
  if (data.rules?.mythology === false) return 'Мифология отключена правилами этого мира.';
  return typeof data.rituals?.[kind] === 'string' ? data.rituals[kind] :
    data.rituals?.[kind]?.reason ?? 'Дождитесь получения условий ритуала.';
}

function pantheon(tab, data, context) {
  const { house } = data;
  if (data.rules?.mythology === false) return panel('Мифология отключена', empty('Мифология отключена правилами этого мира.'));
  const p = house.pantheon ?? {};
  const supernatural = Object.entries(gods);
  const blessings = supernatural.filter(([kind]) => p.active?.[kind]?.until > data.tick);
  const places = cities(data);
  const companies = units(data);
  const posts = mine(data.outposts, data);
  const sites = (data.sacredSites ?? []).filter(({ k }) => valid(k));
  const events = house.events.filter((event) => event.kind === 'myth');
  const reports = panel('События пантеона', events.length ? eventRows(context, events, 'gods') :
    empty('События появятся после обряда или испытания.'));
  const blessingsPanel = panel('Благословения', facts([['Действуют', blessings.length + ' / 3'],
    ['Благосклонность', value(house.accounts.favour)]]) +
    records(['Эффект', 'Осталось', 'На карте'], blessings.map(([kind, god]) => {
      const blessing = p.active[kind];
      const unit = god.target === 'company' ? companies.find((unit) => unit.id === blessing.target) : null;
      return [title(god.rite, god.effect), tickEta(blessing.until, data), god.target === 'plot' && valid(blessing.target) ?
        mapLink(context, 'К гексу', { tile: blessing.target }) :
        unit ? mapLink(context, 'К дружине', { tile: unit.k, unit: unit.id }) : '—'];
    }), 'Активные эффекты', 'Активных благословений пока нет.') + link('К ритуалам', 'pantheon/rites', 'primary'));
  if (tab === 'blessings') {
    const plan = p.plan ?? [];
    return columns(blessingsPanel + panel('План благословений', '<p>Отметьте до трёх ритуалов. Обряды проводятся отдельно.</p>' +
      order('Сохранить набор', { action: 'plan-blessings', kinds: [] }, { primary: true, locked: locked(data),
        fields: '<div class="realm-options">' + supernatural.map(([kind, god]) =>
          choice(god.rite, 'kinds', kind, plan.includes(kind))).join('') + '</div>' })), reports);
  }
  if (tab === 'shrines') {
    const rows = [...places.filter((city) => city.buildings.includes('shrine') || city.buildings.includes('greatTemple')).map((city) =>
      [title(city.name, city.buildings.includes('shrine') ? 'Святилище' : 'Большой храм'),
        city.occupiedBy ? 'Оккупировано' : 'Действует', '—', mapLink(context, 'К поселению', { city: city.k })]),
    ...posts.filter((post) => post.kind === 'shrine').map((post) =>
      [title('Святилище', 'Гекс ' + coords(post.k)), operating(post) ? 'Действует' : 'Недоступно',
        value(post.supply) + '%', mapLink(context, 'На карте', { tile: post.k })])];
    return columns(panel('Святилища', records(['Место', 'Состояние', 'Снабжение', 'Действие'], rows, 'Святилища королевства',
      'Постройте святилище в городе или на снабжённом аванпосте, чтобы проводить ритуалы.')),
    panel('Столица', mapLink(context, 'К строительству', { city: house.capital, tab: 'construction' })) + reports);
  }
  if (tab === 'trials') {
    const completed = new Set((house.progress?.deeds ?? []).map((item) => item.deed));
    const relics = Object.values(house.relics ?? {});
    return columns(panel('Испытания', records(['Место', 'Состояние', 'Действие'], sites.map(({ k, site, reason }) => [
      title(typeof site === 'string' ? site : site.name, 'Гекс ' + coords(k)),
      esc(completed.has('sacred-' + k) ? 'Пройдено' : reason || 'Условия на гексе'),
      mapLink(context, 'К священной земле', { tile: k }) + (reason === '' && !completed.has('sacred-' + k) ?
        order('Пройти испытание', { action: 'sacred-quest', k }, { locked: locked(data) }) : ''),
    ]), 'Разведанные священные земли', 'Исследуйте карту, чтобы найти священные земли.')) +
    panel('Реликвии', relics.length ? '<ul>' + relics.map((item) =>
      '<li>' + title(item.name, item.description) + '</li>').join('') + '</ul>' : empty('Пройдите испытание, чтобы получить реликвию.')),
    reports);
  }
  const placesByTile = new Map([
    ...places.map((city) => [city.k, city.name]), ...posts.map((post) => [post.k, outposts[post.kind]?.label]),
    ...sites.map(({ k, site }) => [k, typeof site === 'string' ? site : site.name]),
  ]);
  const targets = Array.from(placesByTile, ([k, label]) => [k, label + ' · ' + coords(k)]);
  const lore = '<div class="realm-rites">' + supernatural.map(([kind, god]) => {
    const blessing = p.active?.[kind];
    const reason = ritualReason(data, kind);
    const status = blessing?.until > data.tick ? badge('Действует', 'good') : reason ? badge('Недоступен') : badge('Доступен', 'good');
    const fields = god.target === 'plot' && targets.length ? selected('Известный гекс', 'k', targets) :
      god.target === 'company' && companies.length ? selected('Своя дружина', 'unit', companies.map((unit) => [unit.id, unitName(unit)])) : '';
    const needsTarget = god.target && !fields ? 'Выберите цель ритуала на карте.' : '';
    return '<article><div class="realm-rite-head">' + icon('gods') + '<div>' + title(god.label, god.rite) + '</div>' + status +
      '</div><p>' + esc(god.effect) + '</p>' + meter('Благосклонность', p.regard?.[kind] ?? 0, 100) +
      '<p>' + esc(materials[god.material]) + ' ' + god.amount + ' · благосклонность ' + god.favour +
      ' · ' + ritualDuration(house, kind) + ' игр. ч.</p>' +
      order('Провести ритуал', { action: 'ritual', kind }, { fields, locked: locked(data, reason || needsTarget),
        confirm: 'Провести ритуал «' + god.rite + '» и потратить ресурсы?' }) +
      (god.target === 'plot' ? mapLink(context, 'Другой гекс на карте', { tile: house.capital, pane: 'pantheon' }) : '') + '</article>';
  }).join('') + '</div>';
  return columns(panel(tab === 'rites' ? 'Ритуалы' : 'Боги мира', lore), blessingsPanel + reports);
}

async function loadRealm(api, tab, context) {
  if (!context.world) return null;
  try {
    return await api('/api/kingdom/state?hub=1&world=' + encodeURIComponent(context.world));
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

function page(title, tabs, view) {
  return { title, scope: 'realm', tabs, load: loadRealm, poll: () => 10_000, render(tab, data, context) {
    if (!data?.house) return panel('Войти в мир', '<p>Эти сведения появятся после высадки в активном мире.</p>' +
      (context.world ? mapLink(context, 'Карта мира', {}) : link('Мои миры', 'worlds/mine', 'primary')));
    return view(tab, data, context);
  } };
}

export function realmPages() {
  return {
    realm: page('Моё королевство', [['overview', 'Обзор'], ['cities', 'Города'], ['villages', 'Деревни'],
      ['outposts', 'Аванпосты'], ['construction', 'Строительство'], ['population', 'Население'],
      ['government', 'Управление']], kingdom),
    armies: page('Армии', [['companies', 'Дружины'], ['fleet', 'Флот'], ['garrisons', 'Гарнизоны'],
      ['commanders', 'Командиры'], ['mobilization', 'Мобилизация'], ['reports', 'Военные отчёты']], armies),
    trade: page('Торговля', [['market', 'Рынок'], ['orders', 'Мои заявки'], ['routes', 'Торговые маршруты'],
      ['contracts', 'Договоры'], ['storage', 'Склады'], ['analytics', 'Аналитика']], trade),
    development: page('Знания и традиции', [['knowledge', 'Знания'], ['traditions', 'Традиции'], ['titles', 'Титулы'],
      ['heroes', 'Герои'], ['saga', 'Сага'], ['mastery', 'Мастерство'], ['queue', 'Очередь изучения']], development),
    pantheon: page('Пантеон', [['gods', 'Боги'], ['blessings', 'Благословения'], ['rites', 'Ритуалы'],
      ['shrines', 'Святилища'], ['trials', 'Испытания']], pantheon),
  };
}
