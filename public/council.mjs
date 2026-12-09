import {
  ERAS,
  TREES,
  TECH,
  CIVICS,
  POLICIES,
  GREAT,
  VICTORIES,
  GOVERNORS,
  GOVERNMENTS,
  BELIEFS,
  HOUSES,
  LANDMARKS,
  researchPath,
  eraOf,
  canStudy,
  targetCost
} from './chronicles.mjs';
import { FAST_STEP, FREE, ITEMS, same } from './rules.mjs';
import { hexDistance } from './terrain.mjs';

const nav = {
  science: 'Наука',
  culture: 'Общество',
  state: 'Правление',
  world: 'Дипломатия',
  victory: 'Победа'
};
const button = (action, value, label, disabled = false, active = false) =>
  `<button data-strategy="${action}" data-key="${value}" ${disabled ? 'disabled' : ''} class="${active ? 'active' : ''}" ${action === 'view' ? 'aria-pressed="' + active + '"' : ''}>${label}</button>`;
const row = (name, desc, control = '') =>
  `<article class="council-row"><div><b>${name}</b><p>${desc}</p></div>${control}</article>`;
const meter = (value, max) => `<progress value="${Math.min(value, max)}" max="${max}"></progress>`;
const nice = (n) => Number(n.toFixed(1));
const cityName = (w, id) => w.cities.find((c) => c.id === id)?.name ?? 'Далёкий город';
export function realmBar(w) {
  const { e } = w.council;
  return (
    `<div class="era-line"><b>${w.name}</b><span>${ERAS[eraOf(e)]}</span></div><div class="realm-actions">` +
    button(
      'view',
      'science',
      e.active.science ? 'Наука · ' + TECH[e.active.science].name : 'Выбрать технологию'
    ) +
    button(
      'view',
      w.council.results.length ? 'victory' : 'state',
      w.council.results.length ? 'Итог летописи' : 'Совет державы'
    ) +
    '</div>'
  );
}
function treeView(c, track, showAll) {
  const { e, rates } = c,
    tree = TREES[track],
    active = e.active[track];
  let html = active
    ? row(
        tree[active].name,
        `Исследовано ${Math.floor(e.progress[active] ?? 0)} из ${targetCost(e, active)} · +${nice(rates[track])} за шаг` +
          meter(e.progress[active] ?? 0, targetCost(e, active))
      )
    : '<p class="callout">Выберите новое направление. Вложенные очки сохраняются при переключении.</p>';
  if (e.plans[track].length)
    html +=
      '<p class="hint">В очереди · ' + e.plans[track].map((k) => tree[k].name).join(' → ') + '</p>';
  html +=
    '<div class="group">' +
    button('filter', '', showAll ? 'Доступные открытия' : 'Показать всё дерево', false, showAll) +
    '</div>';
  for (const [i, era] of ERAS.entries()) {
    const list = Object.entries(tree).filter(([id, n]) => n.era === i && (showAll || canStudy(e, id)));
    if (!list.length) continue;
    html +=
      '<h3>' +
      era +
      '</h3>' +
      list
        .map(([id, n]) => {
          const known = e.known.includes(id),
            available = canStudy(e, id),
            boost = e.boosts.includes(n.boost);
          const needs = n.needs.filter((k) => !e.known.includes(k)).map((k) => tree[k].name);
          return row(
            n.name,
            n.effect +
              '<br><small>' +
              (needs.length ? 'Требуется ' + needs.join(', ') + ' · ' : '') +
              (boost ? 'Озарение получено · цена −35%' : 'Озарение −35% · ' + n.task) +
              '</small>',
            !known && !available
              ? button('plan', id, 'Путь сюда · ' + researchPath(e, track, id).length)
              : button(
                  'study',
                  id,
                  known ? 'Открыто' : active === id ? 'Изучается' : targetCost(e, id) + ' очк.',
                  known || active === id || !available,
                  active === id
                )
          );
        })
        .join('');
  }
  return html;
}
function cityPicker(w, city) {
  const own = w.cities.filter((c) => c.owner === w.me);
  return (
    '<div class="seat"><span>Город</span><div class="group">' +
    own.map((c) => button('seat', c.id, c.name, false, c.id === city?.id)).join('') +
    '</div></div>'
  );
}
function stateView(w, c) {
  const { e, rates } = w.council;
  const top =
    '<div class="ledger">' +
    [
      ['gold', 'Серебро'],
      ['faith', 'Вера'],
      ['patronage', 'Покровительство']
    ]
      .map(
        ([k, n]) =>
          `<div><small>${n}</small><strong>${Math.floor(e[k])}</strong><span>+${nice(rates[k])} за шаг</span></div>`
      )
      .join('') +
    '</div>';
  const policies = Object.entries(POLICIES)
    .map(([id, p]) =>
      row(
        p.name,
        p.desc,
        button(
          'policy',
          id,
          e.policies.includes(id) ? 'Снять' : e.known.includes(p.need) ? 'Принять' : CIVICS[p.need].name,
          !e.known.includes(p.need),
          e.policies.includes(id)
        )
      )
    )
    .join('');
  const faith = row(
    e.religion ? 'Вера вашего дома основана' : 'Основать веру',
    e.religion
      ? 'Обучайте проповедников. Их приказ обращает соседний город.'
      : 'Выберите город со святилищем. Основание стоит 20 веры.',
    button(
      'foundFaith',
      '',
      e.religion ? 'Основана' : 'Основать',
      e.religion || e.faith < 20 || !c?.districts.some((d) => d.type === 'shrine')
    )
  );
  const cost = 15 + 5 * e.people;
  const life = c?.rates.mods.life;
  const cityState = !life
    ? ''
    : row(
        'Жители и лояльность',
        `Блага ${life.amenities} · довольство ${nice(life.satisfaction)} · лояльность ${Math.round(life.loyalty)} / 100 (${nice(life.pressure)} за шаг). Праздник даёт два блага на 12 шагов.`,
        button('festival', '', 'Праздник · 18', e.gold < 18 || c.festivalUntil > w.time)
      );
  const climate = w.council.climate;
  const environment = row(
    'Климат и энергия',
    `Уровень моря ${climate.stage} / 3 · выбросы фабрик ${climate.rate} за шаг. ${climate.next ? 'До следующего порога ' + Math.ceil(climate.next - climate.carbon) + ' выбросов.' : 'Достигнут последний порог.'} Потери пищи этого города: ${life?.flood ?? 0}. Ветровая станция заменяет уголь, дамба защищает побережье.`
  );
  const offices =
    '<h3>Губернаторы</h3><p class="hint">Назначение вступает в силу через два шага. Свод законов даёт одно назначение, городские вольности — второе.</p>' +
    Object.entries(GOVERNORS)
      .map(([id, g]) => {
        const assigned = e.governors[id];
        return row(
          g.name,
          g.desc +
            (assigned
              ? ' Назначен в ' +
                cityName(w, assigned.city) +
                (assigned.starts > w.time ? ' · в пути.' : '.')
              : ''),
          button('appoint', id, 'Назначить', !c || !e.known.includes('law') || assigned?.city === c.id)
        );
      })
      .join('');
  const religion = e.religion
    ? '<h3>Учение веры</h3>' +
      Object.entries(BELIEFS)
        .filter(([id]) => !e.belief || e.belief === id)
        .map(([id, b]) =>
          row(
            b.name,
            b.desc,
            button('belief', id, e.belief ? 'Принято' : 'Избрать навсегда', !!e.belief)
          )
        )
        .join('')
    : '';
  const government =
    '<h3>Форма правления</h3><p class="hint">После Свода законов можно провести реформу один раз за восемь шагов.</p>' +
    Object.entries(GOVERNMENTS)
      .map(([id, g]) =>
        row(
          g.name,
          g.desc,
          button(
            'government',
            id,
            e.government === id ? 'Действует' : 'Принять',
            !e.known.includes('law') || e.government === id || e.reformAfter > w.time
          )
        )
      )
      .join('');
  const heritage =
    '<h3>Традиция дома</h3>' +
    Object.entries(HOUSES)
      .filter(([id]) => !e.origin || e.origin === id)
      .map(([id, b]) =>
        row(
          b.name,
          b.desc,
          button('heritage', id, e.origin ? 'Избрана' : 'Избрать навсегда', !!e.origin)
        )
      )
      .join('');
  const discoveries = (e.landmarks ?? [])
    .map((p) => row(LANDMARKS[p.feature], p.x + ' / ' + p.y + ' · открыто вашим домом'))
    .join('');
  return (
    top +
    heritage +
    cityPicker(w, c) +
    cityState +
    environment +
    faith +
    religion +
    government +
    '<h3>Государственный курс · ' +
    e.policies.length +
    ' / ' +
    (e.known.includes('law') ? 2 : 1) +
    '</h3>' +
    policies +
    offices +
    (discoveries ? '<h3>Чудеса природы</h3>' + discoveries : '') +
    '<h3>Великие люди</h3><p class="hint">Искусство скальдов открывает приглашения. Каждое следующее стоит на 5 очков больше.</p>' +
    Object.entries(GREAT)
      .map(([id, p]) =>
        row(
          p.name,
          p.desc,
          button(
            'patron',
            id,
            cost + ' покр.',
            !e.known.includes('saga') ||
              e.patronage < cost ||
              (id === 'sage' && !e.active.science) ||
              (id === 'mason' && !c?.queue.length)
          )
        )
      )
      .join('')
  );
}
function worldView(w, c) {
  const { e, states, contacts, routes, capacity } = w.council;
  let html =
    cityPicker(w, c) +
    '<h3>Торговые пути · ' +
    routes.length +
    ' / ' +
    capacity +
    '</h3><p class="hint">Отправка стоит 8 серебра. Городу отправления поступает пища, казне — серебро. Гавань открывает ещё один путь.</p>';
  for (const route of routes)
    html += row(
      cityName(w, route.from) + ' → ' + cityName(w, route.to),
      route.arrives > w.time
        ? 'Караван в пути · до поставок ' + Math.ceil((route.arrives - w.time) / w.step) + ' шаг.'
        : 'Путь действует.',
      button('recall', route.from + '|' + route.to, 'Отозвать')
    );
  if (c)
    for (const t of w.cities.filter((t) => t.id !== c.id && hexDistance(t, c) <= 32)) {
      if (routes.some((r) => r.from === c.id && r.to === t.id)) continue;
      const foreign = t.owner !== FREE && t.owner !== w.me;
      html += row(
        t.name,
        'Земля ' + t.x + ' / ' + t.y + ' · ' + (t.owner === w.me ? 'внутренний путь' : 'внешний путь'),
        button(
          'trade',
          t.id,
          foreign && !e.known.includes('guild') ? 'Нужны гильдии' : 'Проложить',
          (foreign && !e.known.includes('guild')) ||
            routes.length >= capacity ||
            e.gold < 8 ||
            e.relations[t.owner] === 'war'
        )
      );
    }
  html +=
    '<h3>Вольные борги</h3><p class="hint">Поддержку получает дом с тремя послами и единоличным большинством. После Свода законов послов можно отправлять за серебро.</p>';
  for (const t of states)
    html += row(
      t.name + ' · ' + t.x + ' / ' + t.y,
      'Послов ' + t.envoys + (t.support ? ' · вас поддерживают' : ''),
      button(
        'envoy',
        t.id,
        'Посол · ' + (18 + t.envoys * 5),
        !e.known.includes('law') || e.gold < 18 + t.envoys * 5
      )
    );
  html += '<h3>Другие державы</h3>';
  if (!contacts.length) html += '<p class="hint">Разведайте чужой город, чтобы установить контакт.</p>';
  for (const t of contacts)
    html += row(
      t.name,
      {
        peace: 'Мир. Отряды соблюдают договор.',
        neutral: 'Первый контакт',
        war: 'Война. Торговые связи прерваны.'
      }[t.relation],
      '<div class="group">' +
        (t.relation !== 'peace'
          ? button(
              t.offer ? 'accept' : 'offer',
              t.id,
              t.offer
                ? 'Принять мир'
                : t.id === 'house-of-the-elk'
                  ? 'Мир · 10 серебра'
                  : 'Предложить мир'
            )
          : '') +
        (t.relation !== 'war' ? button('war', t.id, 'Объявить войну') : '') +
        '</div>'
    );
  html +=
    '<h3>Ресурсные договоры</h3><p class="hint">Гильдии позволяют передать партнёру месторождение на 20 шагов за 24 серебра. Предложение действует восемь шагов.</p>';
  const partner = (id) => contacts.find((t) => t.id === id)?.name ?? 'Ваш дом';
  for (const d of w.council.deals)
    html += row(
      SUPPLIES[d.resource] + ' · ' + partner(d.seller) + ' → ' + partner(d.buyer),
      d.status === 'active'
        ? 'Поставки · осталось ' + Math.ceil((d.expires - w.time) / w.step) + ' шаг.'
        : 'Ожидает ответа',
      d.status === 'offer'
        ? '<div class="group">' +
            (d.buyer === w.me ? button('acceptDeal', d.id, 'Купить · 24', e.gold < 24) : '') +
            button('declineDeal', d.id, 'Отменить') +
            '</div>'
        : ''
    );
  for (const t of contacts.filter((t) => t.relation !== 'war')) {
    for (const [key, n] of Object.entries(w.council.deposits)) {
      if (n <= w.council.deals.filter((d) => d.seller === w.me && d.resource === key).length) continue;
      html += row(
        SUPPLIES[key] + ' → ' + t.name,
        'Месторождений ' + n,
        button('sell', t.id + '|' + key, 'Предложить', !e.known.includes('guild'))
      );
    }
  }
  html += '<h3>Разведывательное ведомство</h3>';
  if (e.mission)
    html += row(
      'Агент в пути',
      cityName(w, e.mission.city) +
        ' · до возвращения ' +
        Math.max(0, Math.ceil((e.mission.due - w.time) / w.step)) +
        ' шаг.'
    );
  else {
    html +=
      '<p class="hint">После открытия печатного станка можно отправить агента в известный чужой город. Операция длится четыре шага и стоит 14 серебра. Воевода обнаруживает агента.</p>';
    for (const t of w.cities.filter((t) => t.owner !== FREE && t.owner !== w.me))
      html += row(
        t.name,
        'Цель операции',
        '<div class="group">' +
          ['steal', 'sabotage']
            .map((k, i) =>
              button(
                k,
                t.id,
                i ? 'Диверсия' : 'Похитить серебро',
                !e.known.includes('press') || e.gold < 14
              )
            )
            .join('') +
          '</div>'
      );
  }
  return html;
}
function victoryView(w) {
  const { e, goals: g, results, earlier } = w.council,
    solo = w.step === FAST_STEP;
  let s = results
    .map((r) => '<div class="callout"><b>' + r.name + ' · ' + VICTORIES[r.kind] + ' победа</b></div>')
    .join('');
  if (solo && results.length) s += button('newConfirm', '', 'Начать следующую летопись');
  if (solo && !results.length)
    s += row(
      'Регламент летописи',
      w.council.rules === 'points'
        ? 'Победителя определят по очкам после 240 шагов.'
        : 'Первенство получает дом, первым выполнивший условие победы. При равной гонке исход определят очки через 240 шагов.',
      w.council.turn < 6
        ? '<div class="group">' +
            button('scoring', 'all', 'Все победы', false, w.council.rules === 'all') +
            button('scoring', 'points', 'Только очки', false, w.council.rules === 'points') +
            '</div>'
        : ''
    );
  const lines = [
    [
      'science',
      'Научная',
      'Исследуйте ракетную технику, постройте космодром, запустите спутник и завершите пилотируемую экспедицию.',
      Number(e.milestones.includes('satellite')) + Number(e.milestones.includes('expedition')),
      2
    ],
    [
      'culture',
      'Культурная',
      'Пригласите трёх скальдов, откройте всемирное вещание и накопите 120 туризма. Произведений ' +
        g.works +
        ' / 3.',
      g.tourism,
      120
    ],
    [
      'faith',
      'Религиозная',
      'Обратите большинство городов каждого живого дома. Для победы нужны хотя бы два дома.',
      g.converted,
      Math.max(2, g.living)
    ],
    [
      'domination',
      'Военная',
      'Удерживайте все первоначальные столицы, включая свою. Нужны хотя бы две столицы.',
      g.capitals,
      Math.max(2, g.totalCapitals)
    ],
    [
      'diplomacy',
      'Дипломатическая',
      'Добейтесь поддержки двух вольных боргов и завершите городской проект «Созыв конгресса».',
      g.allies,
      2
    ]
  ];
  for (const [, name, desc, n, max] of solo && w.council.rules === 'points' ? [] : lines)
    s += row(name, desc + meter(n, max), '<b class="count">' + n + ' / ' + max + '</b>');
  if (solo)
    s += row(
      'По очкам',
      'После 240 шагов побеждает дом с лучшей суммой городов, населения, открытий, построек и произведений. Текущий шаг ' +
        w.council.turn +
        ' / 240.'
    );
  if (earlier.length)
    s +=
      '<h3>Прошлые летописи</h3>' +
      earlier.map((r) => row('Летопись ' + r.number, r.name + ' · ' + VICTORIES[r.kind])).join('');
  return s;
}
export function councilBody(w, tab, selected, all) {
  const c =
    w.cities.find((t) => t.owner === w.me && t.id === selected) ??
    w.cities.find((t) => t.owner === w.me);
  const content = Object.hasOwn(TREES, tab)
    ? treeView(w.council, tab, all)
    : tab === 'state'
      ? stateView(w, c)
      : tab === 'world'
        ? worldView(w, c)
        : victoryView(w);
  return {
    nav: Object.entries(nav)
      .map(([k, n]) => button('view', k, n, false, k === tab))
      .join(''),
    content,
    city: c?.id
  };
}
export function specialOrders(w, u, city) {
  const e = w.council.e,
    busy = u.due || u.ready > w.time;
  let h = '';
  if (u.charges) h += '<p class="hint">Осталось действий · ' + u.charges + '</p>';
  if (u.ready > w.time)
    h += '<p class="hint">Подготовка · ' + Math.ceil((u.ready - w.time) / 1000) + ' с</p>';
  if (u.type === 'builder') h += button('improve', u.id, 'Улучшить эту землю', busy || !city);
  if (u.type === 'builder' && w.sites.some((p) => same(p, u) && !p.excavated))
    h += button('excavate', u.id, 'Отправить реликвию в музей', busy);
  if (u.type === 'guard' && e.known.includes('steel'))
    h += button('refit', u.id, 'Перевооружить в латников', busy || !city);
  if ((u.xp ?? 0) >= 2 && !u.veteran) h += button('promote', u.id, 'Повысить до ветерана', busy);
  if (ITEMS[u.type].range)
    for (const t of w.units.filter(
      (t) => t.owner !== w.me && !w.friends.includes(t.owner) && hexDistance(u, t) <= ITEMS[u.type].range
    ))
      h += button(
        'shoot',
        u.id + '|' + t.id,
        (u.type === 'wing' ? 'Вылет · 8 серебра · ' : 'Обстрел · ') +
          ITEMS[t.type].name +
          ' · ' +
          t.x +
          ' / ' +
          t.y,
        busy
      );
  if (ITEMS[u.type].range)
    for (const c of w.cities.filter(
      (t) =>
        !t.memory &&
        t.owner !== w.me &&
        !w.friends.includes(t.owner) &&
        t.structures?.includes('walls') &&
        (t.wall ?? 12) > 0 &&
        hexDistance(t, u) <= ITEMS[u.type].range
    ))
      h += button('shootCity', u.id + '|' + c.id, 'Обстрелять стены · ' + c.name, busy);
  if (u.type === 'speaker')
    for (const c of w.cities.filter((t) => !t.memory && t.creed !== w.me && hexDistance(u, t) <= 2))
      h += button('spread', u.id + '|' + c.id, 'Обратить · ' + c.name, busy);
  return h;
}
