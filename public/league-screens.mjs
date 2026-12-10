import { deskIndex, indexRow } from './desk-index.mjs';
import { improvementResearch } from './plot-yields.mjs';
import { productionTimes, researchTimes, researchPath, policyPath, cityAttention } from './planning.mjs';
import { timeTag } from './orders-desk.mjs';
import { portraitClass } from './field-desk.mjs';
import { rules as R } from './season-rules.mjs';
import { around, col, row as latitude, ground, resource, river, landmark, hash } from './league-map.mjs';
import { landSlot } from './map-art.mjs';
import { baseForPiece, citySymbol, groundSymbol } from './plot-materials.mjs';
import { colors } from './league-board.mjs';
import {
  button,
  esc,
  fmt,
  group,
  row,
  statName,
  titleOf,
  bar,
  yieldDetails
} from './league-council.mjs';

const ruleAttrs = (type, key) => ' tabindex="0" data-rule="' + type + '" data-key="' + esc(key) + '"';
const pill = (mark, name, val) =>
  '<span class="yield-pill" tabindex="0" data-stat="' +
  name +
  '"><i>' +
  mark +
  '</i> ' +
  fmt(val) +
  '</span>';
function cityNavigation(cities, city, tab) {
  const sections = [['land', 'Обзор'], ['queue', 'Производство'], ['stats', 'Горожане']];
  const tabs = sections.map(([key, label]) =>
    button(label, 'cityTab', {tab:key}, key === tab ? 'active' : '', key === tab)).join('');
  const cycle = cities.length > 1 ? `<div class="city-cycle">
    ${button('‹', 'cycleCity', {d:-1}, 'city-arrow').replace('<button ', '<button aria-label="Предыдущий город" ')}
    <span>${cities.findIndex(c => c.k === city.k) + 1} / ${cities.length}</span>
    ${button('›', 'cycleCity', {d:1}, 'city-arrow').replace('<button ', '<button aria-label="Следующий город" ')}
  </div>` : '';
  return `<div class="city-navigation"><nav class="city-mobile-tabs" aria-label="Разделы города">${tabs}</nav>${cycle}</div>`;
}

function cityWorkshop(s, c) {
  const [current, next] = c.queue;
  const item = R.units[current] || R.buildings[current];
  const progress = item ? `<div class="work-progress"><label for="city-work-progress">Выполнено</label>
    <b>${fmt(c.prod)} / ${fmt(item.cost)}</b></div>
    <progress id="city-work-progress" value="${c.prod}" max="${item.cost}"></progress>` : '';
  const eta = current && !c.productionHold ? productionTimes(s.me, c, s.season.now, [current])[0] : null;
  const automated = current && (c.governorProject === current || c.formerGovernorProject === current);
  const when = c.productionHold ? esc(c.productionHold) : eta != null ? 'Готовность ≈ ' + timeTag(eta) : 'Выберите следующий проект';
  const icon = item ? `<i class="desk-icon work-portrait ${portraitClass(R.units[current] ? 'units' : 'buildings', current)}" aria-hidden="true"></i>` : '';
  return `<section class="workshop-project"><header><h3>Производство</h3><span>Очередь ${c.queue.length} / 6</span></header>
    <div class="work-current">${icon}<div><h4>${current ? esc(titleOf(current)) : 'Очередь свободна'}</h4>
    <p>${when}${automated ? ' · выбран наместником' : ''}</p></div></div>${progress}
    ${button('Выбрать проект', 'cityTab', {tab:'queue'}, 'primary wide')}
    ${next ? '<p>Затем — ' + esc(titleOf(next)) + '</p>' : ''}</section>`;
}
export function cityScreen(s, c, k, tab = 'land', projects = '') {
  const tabs = cityNavigation(s.me.cities, c, tab);
  if (tab === 'queue') return tabs + projects;
  const h = s.me,
    sel = k ?? c.k,
    lookup = new Map([...s.tiles, ...(c.remotePlots || [])].map((t) => [t.k, t])),
    plots = around(c.k, 3);
  const data = (n) => {
    const t = lookup.get(n);
    if (t) return t;
    const good = resource(n, s.season.seed);
    return {
      k: n,
      g: ground(n, s.season.seed),
      river: river(n, s.season.seed),
      landmark: landmark(n, s.season.seed),
      n:
        good && (!R.resources[good]?.revealedBy || h.tech.includes(R.resources[good].revealedBy))
          ? good
          : null
    };
  };
  const hexes = plots
    .map((n) => {
      const t = data(n),
        own = c.land.includes(n),
        worked = c.worked.includes(n),
        locked = c.locks.includes(n),
        x = col(n) - col(c.k) + ((latitude(n) % 2) - (latitude(c.k) % 2)) * 0.5,
        y = latitude(n) - latitude(c.k);
      const a = { k: n, id: c.k };
      const slot = landSlot(t.g, hash(col(n), latitude(n), 1));
      const features = [
        ['resources', t.n],
        ['improvements', t.work?.improvement]
      ].filter(([, name]) => name);
      const mark = n === c.k
        ? ['sites', citySymbol(c.siege, c.capital || c.buildings.includes('Palace'))]
        : groundSymbol(t, false);
      const base = baseForPiece(mark);
      const baseArt = base === null ? '' :
        `<i class="piece-base" aria-hidden="true" style="background-position:${(base % 3) * 50}% ${Math.floor(base / 3) * 100}%"></i>`;
      const markArt = mark
        ? '<i class="desk-icon plot-mark ' + portraitClass(...mark) + '" aria-hidden="true"></i>'
        : '';
      const status = locked ? 'Закреплено' : worked ? 'Обрабатывается' : '';
      return (
        '<button class="city-hex ' +
        (own ? 'owned' : 'outer') +
        (slot >= 0 ? ' painted-land slot-' + slot : '') +
        (t.v || n === c.k ? ' in-view' : '') +
        (worked ? ' worked' : '') +
        (n === sel ? ' chosen' : '') +
        '" style="--x:' +
        x +
        ';--y:' +
        y +
        ';--land:' +
        colors[t.g] +
        '" data-act="cityPlot" data-args="' +
        esc(JSON.stringify(a)) +
        '" aria-label="' +
        esc(
          [
            titleOf(t.g) + ' ' + col(n) + ' / ' + latitude(n),
            ...features.map(([, name]) => titleOf(name)), status
          ].filter(Boolean).join(' · ')
        ) +
        '">' +
        baseArt + markArt +
        (status ? '<span class="plot-status" aria-hidden="true">' + (locked ? '◆' : '●') + '</span>' : '') +
        (n === c.k ? '<small>' + esc(c.name) + '</small>' : '') +
        '</button>'
      );
    })
    .join('');
  const t = data(sel),
    owned = c.land.includes(sel),
    locked = c.locks.includes(sel);
  let landAction = '';
  if (owned && sel !== c.k) {
    const assigned = c.locks.length + Object.values(c.specialists).reduce((sum, n) => sum + n, 0);
    if (t.g === 'Mountain')
      landAction = '<small>Горы нельзя обрабатывать</small>';
    else if (!locked && assigned >= c.pop)
      landAction = '<small>Сначала освободите жителя</small>';
    else landAction = button(locked ? 'Освободить жителя' : 'Закрепить жителя', 'order',
      { action: 'citizen', id: c.k, k: sel });
  } else if (c.buy.includes(sel)) {
    landAction = h.gold < 35 ? '<small>Для покупки нужно 35 золота</small>' :
      button('Купить землю · 35 зол.', 'order', { action: 'buyLand', id: c.k, k: sel });
  }
  const plotsDetail =
    '<div class="plot-detail context-actions"><small>Выбранная земля · ' +
    col(sel) +
    ' / ' +
    latitude(sel) +
    '</small><h3>' +
    esc(sel === c.k ? c.name : titleOf(t.g)) +
    '</h3>' +
    (t.n ? row('Ресурс', titleOf(t.n)) : '') +
    (t.work?.improvement ? row('Улучшение', titleOf(t.work.improvement)) : '') +
    yieldDetails(t, h.tech, sel === c.k) +
    landAction +
    '</div>';
  const council = button(c.governor ? 'Наместник города' : 'Назначить наместника', 'governor', {id:c.k}) +
    (c.pioneers ? button('Получить поселенца', 'order', {action:'pioneers',id:c.k}) : '') +
    (c.outfits ? button('Снарядить экспедицию', 'outfit', {id:c.k}, 'council-next') : '');
  if (tab === 'land') {
    return tabs + `<div class="city-scroll" tabindex="0" aria-label="Обзор города"><div class="workshop">
      ${cityWorkshop(s, c)}
      <section class="workshop-people"><header><h3>Горожане</h3>${button('Управлять', 'cityTab', {tab:'stats'}, 'text-action')}</header>
        <dl class="city-ledger"><div><dt>Жителей</dt><dd>${c.pop}</dd></div>
        <div><dt>Запас пищи</dt><dd>${fmt(c.food)} / ${12 + 8*c.pop}</dd></div>
        <div><dt>Выработка</dt><dd>${fmt(c.yields.production)}/ч</dd></div></dl>
        <p class="city-priority">Приоритет жителей <b>${esc(statName[c.focus] || statName.food)}</b></p>
        <div class="city-offices">${council}</div></section>
      <section class="workshop-map"><header><h3>Земли города</h3><span>Участков во владении · ${c.land.length}</span></header>
        <div class="city-plotbox"><div class="city-hexes" role="group" aria-label="Земли города">${hexes}</div></div>
        <div class="land-choice context-actions"><b>${esc(titleOf(t.g))}</b> <span>${col(sel)} / ${latitude(sel)}</span> ${landAction}</div>
        <div class="city-legend"><span tabindex="0" data-help="Житель получает доходы с этого участка.">● Обрабатывается</span>
        <span tabindex="0" data-help="Житель остаётся на участке при смене приоритета.">◆ Закреплено</span></div>
        <details class="land-record"><summary>Сведения об участке</summary>${plotsDetail}</details></section>
      </div></div>`;
  }
  const right =
    '<aside class="city-stats"><h3>Горожане</h3>' +
    row('Население', c.pop) +
    row('Запасы пищи', fmt(c.food) + ' / ' + (12 + 8 * c.pop)) +
    bar(c.food, 12 + c.pop * 8) +
    '<div class="yields">' +
    Object.entries(c.yields)
      .filter(([, v]) => v)
      .map(([n, v]) =>
        pill(
          {
            food: '♧',
            production: '⚒',
            gold: '◈',
            science: '✧',
            culture: '❖',
            faith: '✦',
            happiness: '☼'
          }[n],
          n,
          v
        )
      )
      .join('') +
    '</div><label>Приоритет жителей</label><div class="tabs">' +
    ['food', 'production', 'gold']
      .map((n) =>
        button(
          statName[n],
          'order',
          { action: 'focus', id: c.k, name: n },
          c.focus === n ? 'active' : ''
        )
      )
      .join('') +
    '</div>' +
    Object.entries(c.slots)
      .map(
        ([n, max]) =>
          row(titleOf(n), (c.specialists[n] || 0) + ' / ' + max) +
          '<div class="tabs">' +
          Array.from({ length: max + 1 }, (_, count) =>
            button(String(count), 'order', { action: 'specialist', id: c.k, name: n, count })
          ).join('') +
          '</div>'
      )
      .join('') +
    group(
      'Строения',
      c.buildings
        .map(
          (n) =>
            '<span class="city-building"' +
            ruleAttrs('buildings', n) +
            '><i aria-hidden="true" class="desk-icon ' +
            portraitClass('buildings', n) +
            '"></i>' +
            esc(titleOf(n)) +
            '</span>'
        )
        .join('')
    ) +
    (Object.keys(c.faithShop).length
      ? group(
          'Покупка за веру',
          Object.entries(c.faithShop)
            .map(([n, price]) =>
              button(
                titleOf(n) + ' · ' + price,
                'order',
                { action: 'faithBuy', id: c.k, name: n },
                'wide'
              )
            )
            .join('')
        )
      : '') +
    (h.tech.includes('Printing Press')
      ? button('Назначить контрразведку', 'order', { action: 'spy', k: c.k }, 'wide')
      : '') +
    plotsDetail +
    '</aside>';
  return tabs + '<div class="city-scroll residents" tabindex="0" aria-label="Управление горожанами">' +
    right + '<div class="city-offices">' + council + '</div></div>';
}
const researchList = Object.values(R.tech);
const techPos = (t) => ({ x: 20 + t.column * 198, y: 48 + (t.row - 1) * 41 });
function researchBenefits(t, h) {
  const options = (entries) => {
    const replaced = new Set(
      Object.values(entries)
        .filter((item) => item.uniqueTo === h.nation)
        .map((item) => item.replaces)
    );
    return Object.values(entries).filter(
      (item) =>
        item.requiredTech === t.name &&
        (!item.uniqueTo || item.uniqueTo === h.nation) &&
        !replaced.has(item.name)
    );
  };
  const stats = (item) =>
    ['food', 'production', 'science', 'gold', 'culture', 'faith', 'happiness']
      .filter((key) => item[key] > 0)
      .map((key) => (key === 'production' ? 'производство' : statName[key].toLowerCase()) + ' +' + item[key])
      .join(', ');
  const label = (item, detail) => esc(item.ru) + (detail ? ' <small>' + esc(detail) + '</small>' : '');
  const buildings = options(R.buildings);
  const effects = {
    Agriculture: 'Дом начинает сезон с этой технологией.',
    Optics: 'Сухопутные отряды могут пересекать прибрежные воды.',
    Astronomy: 'Открывает переход через океан.',
    Education: 'Две державы с этой технологией могут заключить исследовательское соглашение.',
    'Printing Press': 'Можно отправить разведчика-шпиона в известный город.',
    'Future Tech': 'Исследование можно повторять для получения сезонных очков.'
  };
  const improvements = Object.values(R.improvements);
  const yieldChanges = improvements.flatMap((item) =>
    improvementResearch(item.name)
      .filter((clause) => clause.tech === t.name)
      .map((clause) =>
        label(
          item,
          stats(clause.bonus) +
            (clause.water === 'Fresh water'
              ? ' у пресной воды'
              : clause.water
                ? ' вдали от пресной воды'
                : '')
        )
      )
  );
  const groups = [
    ['Действие', effects[t.name] ? [esc(effects[t.name])] : []],
    [
      'Отряды',
      options(R.units).map((item) =>
        label(
          item,
          [
            item.strength ? 'сила ' + item.strength : '',
            item.rangedStrength ? 'обстрел ' + item.rangedStrength : ''
          ]
            .filter(Boolean)
            .join(' · ')
        )
      )
    ],
    [
      'Постройки',
      buildings.filter((item) => !item.isWonder).map((item) => label(item, stats(item) || item.notes?.[0]))
    ],
    [
      'Чудеса',
      buildings.filter((item) => item.isWonder).map((item) => label(item, stats(item) || item.notes?.[0]))
    ],
    [
      'Работы на земле',
      improvements.filter((item) => item.techRequired === t.name).map((item) => label(item, stats(item)))
    ],
    [
      'Ресурсы на карте',
      Object.values(R.resources)
        .filter((item) => item.revealedBy === t.name)
        .map((item) => label(item, item.improvement ? 'Добыча · ' + titleOf(item.improvement) : ''))
    ],
    ['Выработка земель', yieldChanges],
    [
      'Следующие исследования',
      researchList
        .filter((item) => item.prerequisites?.includes(t.name))
        .map((item) => button(item.ru, 'nextResearch', { name: item.name }))
    ]
  ];
  return (
    '<dl class="research-benefits">' +
    groups
      .filter(([, items]) => items.length)
      .map(([title, items]) => '<div><dt>' + title + '</dt><dd>' + items.join(' · ') + '</dd></div>')
      .join('') +
    '</dl>'
  );
}

export function navigateResearch(tree) {
  let drag = null,
    suppressClick = false;
  tree.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick = false;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: tree.scrollLeft,
      top: tree.scrollTop,
      moving: false
    };
  });
  tree.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    if (!e.buttons && e.pointerType === 'mouse') {
      drag = null;
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moving && Math.hypot(dx, dy) < 6) return;
    if (!drag.moving) {
      tree.setPointerCapture(e.pointerId);
      drag.moving = true;
    }
    tree.scrollTo(drag.left - dx, drag.top - dy);
  });
  const end = (e) => {
    if (drag?.id === e.pointerId) {
      suppressClick = drag.moving;
      drag = null;
    }
  };
  tree.addEventListener('pointerup', end);
  tree.addEventListener('pointercancel', end);
  tree.addEventListener(
    'click',
    (e) => {
      if (suppressClick) {
        e.stopImmediatePropagation();
        e.preventDefault();
        suppressClick = false;
      }
    },
    true
  );
  tree.addEventListener('keydown', (e) => {
    const delta = { ArrowLeft: [-198, 0], ArrowRight: [198, 0], ArrowUp: [0, -82], ArrowDown: [0, 82] };
    if (delta[e.key]) {
      e.preventDefault();
      tree.scrollBy(...delta[e.key]);
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      tree.scrollLeft = e.key === 'Home' ? 0 : tree.scrollWidth;
    }
  });

}
const studyScopes = [['actionable','Доступные и в плане'], ['','Все'], ['planned','В плане'], ['known','Освоенные']];

function studyCatalogue(kind, items, selected, known, ready, plan) {
  const action = kind === 'science' ? 'techPick' : 'policyPick';
  const ordinal = name => plan.includes(name) ? 0 : ready.includes(name) ? 1 : known.includes(name) ? 3 : 2;
  const rows = [...items].sort((a,b) => ordinal(a.name) - ordinal(b.name)).map(item => {
    const n = item.name, stage = ordinal(n), name = titleOf(n);
    const status = ['В плане · ' + (plan.indexOf(n) + 1), 'Доступно', 'Нужны условия', 'Освоено'][stage];
    const meta = kind === 'science' ? item.cost + ' науки' : titleOf(item.branch);
    const args = esc(JSON.stringify({name:n}));
    const entry = `<button type="button" class="study-entry" data-act="${action}" data-args="${args}"
      aria-pressed="${n === selected}"><span><strong>${esc(name)}</strong><small>${esc(meta)}</small></span><small>${esc(status)}</small></button>`;
    return indexRow(entry, [name, meta, R.eras[item.era]].join(' '), ['planned actionable','actionable','locked','known'][stage]);
  });
  return deskIndex(kind, kind === 'science' ? 'Найти технологию' : 'Найти институт', rows.join(''), studyScopes,
    plan.length || ready.length ? 'actionable' : '');
}

function studyDesk(kind, progress, catalogue, chart, detail) {
  const graph = kind === 'science' ? 'Древо технологий' : 'Ветви институтов';
  return `<div class="study-desk" data-mode="list">${progress}
    <nav class="study-modes" aria-label="Вид каталога"><button type="button" data-study-mode="list" aria-pressed="true">Список</button>
    <button type="button" data-study-mode="tree" aria-pressed="false">${graph}</button></nav>
    <div class="study-layout"><div class="study-options">${catalogue}</div><div class="study-graph" hidden>${chart}</div>
    <section class="study-inspector" tabindex="-1" aria-label="Выбранное решение">
    <button type="button" class="study-back" data-study-back>← К выбору</button>${detail}</section></div></div>`;
}
export function scienceScreen(h, choice, now = h.joined) {
  const selected = R.tech[choice] || R.tech[h.target] || R.tech[h.research[0]] || R.tech.Agriculture;
  const line = [h.target, ...(h.researchQueue || [])].filter(Boolean);
  const path = researchPath(h, selected.name);
  const times = researchTimes(h, now, [...line, ...path]);
  const knownOrQueued = new Set([...h.tech, ...line]);
  const nextChoices = researchList.filter(t => !knownOrQueued.has(t.name) &&
    (t.prerequisites || []).every(n => knownOrQueued.has(n))).sort((a,b) => a.cost - b.cost);
  const nextStudy = line.includes(selected.name) && nextChoices.length
    ? '<div class="research-follow"><small>Следующее исследование</small>' +
      nextChoices.slice(0, 3).map(t => button(titleOf(t.name), 'nextResearch', {name:t.name})).join('') + '</div>' : '';
  const eras = [];
  for (const t of researchList) {
    const last = eras.at(-1);
    if (last?.name !== t.era) eras.push({ name: t.era, first: t.column, last: t.column });
    else last.last = t.column;
  }
  const bg = eras
    .map(
      (e, i) =>
        '<div class="era-band band-' +
        (i % 2) +
        '" style="left:' +
        e.first * 198 +
        'px;width:' +
        (e.last - e.first + 1) * 198 +
        'px"><strong>' +
        esc(R.eras[e.name]) +
        '</strong></div>'
    )
    .join('');
  const nodes = researchList
    .map((t) => {
      const p = techPos(t),
        known = h.tech.includes(t.name),
        avail = h.research.includes(t.name),
        active = h.target === t.name;
      return (
        '<button data-act="techPick" data-args="' +
        esc(JSON.stringify({ name: t.name })) +
        '" class="tree-node ' +
        (active ? 'current' : known ? 'known' : avail ? 'ready' : 'locked') +
        (selected === t ? ' selected' : '') +
        '" style="left:' +
        p.x +
        'px;top:' +
        p.y +
        'px"><i>' +
        (known ? '✓' : active ? '◷' : line.includes(t.name) ? line.indexOf(t.name)+1 : avail ? '✧' : '·') +
        '</i><span>' +
        esc(t.ru) +
        '<small>' +
        t.cost +
        ' науки</small></span></button>'
      );
    })
    .join('');
  const bottom =
    '<div class="research-detail"><div><small>' +
    esc(R.eras[selected.era]) +
    '</small><h3>' +
    esc(selected.ru) +
    '</h3><small>Стоимость · '+selected.cost+' науки</small>'+researchBenefits(selected,h)+
    ((selected.prerequisites||[]).length ? '<small>Требуется · '+selected.prerequisites.map(n=>button(titleOf(n),'nextResearch',{name:n})).join(' ')+'</small>' : '')+
    '</div>' +
    (h.target === selected.name
      ? '<span tabindex="0" data-help="Чтобы открыть следующую технологию, изучите её предшественников и накопите указанную стоимость в науке." class="research-state">Исследуется · ' +
        fmt(h.science) +
        ' / ' +
        selected.cost + '<small>Открытие ≈ ' + timeTag(times[0]) + '</small></span>'
      : line.includes(selected.name) ? '<span>В очереди · ' + (line.indexOf(selected.name)+1) +
        '<small>Открытие ≈ ' + timeTag(times[line.indexOf(selected.name)]) + '</small></span>'
      : path.length ? '<div class="science-plan-action">' +
        (path.length > 1 ? '<small>Путь · ' + esc(path.map(titleOf).join(' → ')) + '</small>' : '') +
        '<small>Открытие ≈ ' + timeTag(times.at(-1)) + '</small>' +
        button(h.target ? 'Добавить в очередь' : path.length > 1 ? 'Начать этот путь' : 'Исследовать · '+selected.cost,
          'order', {action:'researchPlan',name:selected.name},'primary') + '</div>'
      : '<span class="research-state">Изучено</span>') +
    '</div>';
  const progress = '<div class="study-progress"><strong>' + esc(h.target ? titleOf(h.target) : 'Исследование не выбрано') +
    '</strong>' + (h.target ? '<span>Открытие · ' + timeTag(times[0]) + '</span>' : '') + '</div>';
  const chart = '<div class="tree-scroll" tabindex="0" aria-label="Древо технологий"><div class="tree-field">' + bg +
    '<canvas id="tech-links" width="3580" height="490"></canvas>' + nodes + '</div></div>';
  const cancel = line.includes(selected.name) ? '<div class="research-follow">' +
    button('Снять с плана' + (line.at(-1) === selected.name ? '' : ' вместе с последующими'),
      'order',{action:'trimResearch',name:selected.name}) + '</div>' : '';
  return studyDesk('science', progress, studyCatalogue('science', researchList, selected.name, h.tech, h.research, line),
    chart, bottom + cancel + nextStudy);
}
export function drawTechLinks(canvas, h) {
  const a = canvas.getContext('2d');
  a.clearRect(0, 0, canvas.width, canvas.height);
  a.lineWidth = 1.4;
  for (const t of researchList) {
    const to = techPos(t);
    for (const n of t.prerequisites || []) {
      const from = techPos(R.tech[n]),
        x = from.x + 158,
        y = from.y + 18,
        mid = to.x - 15;
      a.strokeStyle = h.tech.includes(n) ? '#adcdf5' : '#506877';
      a.beginPath();
      a.moveTo(x, y);
      a.lineTo(mid - 4, y);
      a.lineTo(mid, to.y + 18);
      a.lineTo(to.x, to.y + 18);
      a.stroke();
    }
  }
}
function studyProgress(label, current, cost) {
  return (
    '<div class="study-progress"><strong>' +
    esc(label) +
    '</strong>' +
    (cost
      ? '<progress value="' +
        current +
        '" max="' +
        cost +
        '" aria-label="' +
        esc(label) +
        '"></progress>'
      : '') +
    '<span>' +
    fmt(current) +
    (cost ? ' / ' + fmt(cost) : '') +
    '</span></div>'
  );
}
export function institutions(h, choice) {
  const chosen = R.policies[choice] || R.policies[h.policiesAvailable[0]] || R.policies.Tradition;
  const path = h.councilPlans ? policyPath(h,chosen.name) : [];
  const queue = h.policyQueue || [];
  const branches = Object.values(R.policies).filter((p) => p.name === p.branch);
  const progress = studyProgress('Следующий институт', h.culture, h.policyCost) +
    (queue.length ? '<div class="council-plan"><strong>План принятия</strong>' +
      queue.map((name,i) => button((i+1) + ' · ' + titleOf(name),'policyPick',{name})).join('') + '</div>' : '');
  const chart = '<div class="policy-branches">' +
    branches
      .map((p) => {
        const members = Object.values(R.policies).filter((n) => n.branch === p.name && n.row);
        const node = (t) =>
          button(
            titleOf(t.name),
            'policyPick',
            { name: t.name },
            'policy-node ' +
              (h.policies.includes(t.name)
                ? 'known'
                : h.policiesAvailable.includes(t.name)
                  ? 'ready'
                  : 'locked') +
              (chosen === t ? ' active' : '')
          );
        return (
          '<section class="policy-branch"><small>' +
          esc(R.eras[p.era]) +
          '</small>' +
          node(p) +
          '<div class="policy-net"><canvas class="policy-links" aria-hidden="true"></canvas>' +
          members
            .map(
              (t) =>
                '<div style="grid-column:' +
                t.column +
                ' / span 2;grid-row:' +
                t.row +
                '">' +
                node(t) +
                '</div>'
            )
            .join('') +
          '</div></section>'
        );
      })
      .join('') +
    '</div>';
  const detail = '<div class="research-detail policy-detail"><div><small>' +
    esc(titleOf(chosen.branch)) +
    '</small><h3>' +
    esc(chosen.ru) +
    '</h3><p>' +
    esc(chosen.notes?.join(' · ') || '') +
    '</p>' +
    row('Требуется', (chosen.requires || []).map(titleOf).join(', ') || R.eras[chosen.era]) +
    '</div>' +
    (h.policies.includes(chosen.name)
      ? '<span>Принято</span>'
      : queue.includes(chosen.name) ? button('Снять с плана вместе с последующими','order',{action:'trimPolicy',name:chosen.name})
      : h.councilPlans && path.length ? '<div class="science-plan-action">' + (path.length > 1 ? '<small>' +
        esc(path.map(titleOf).join(' → ')) + '</small>' : '') +
        button(!queue.length && path.length === 1 && h.culture >= h.policyCost ? 'Принять · '+h.policyCost+' культуры' : 'Добавить в очередь',
          'order',{action:'planPolicy',name:chosen.name},'primary') + '</div>'
      : h.policiesAvailable.includes(chosen.name)
        ? button(
            'Принять · ' + h.policyCost + ' культуры',
            'order',
            { action: 'policy', name: chosen.name },
            'primary'
          )
        : '<span>Пока недоступно</span>') +
    '</div>';
  return studyDesk('policy', progress, studyCatalogue('policy', Object.values(R.policies), chosen.name,
    h.policies, h.policiesAvailable, queue), chart, detail);
}
export function empireScreen(h, tab, practice) {
  const tabs = { cities: 'Города', attention: 'Требуют решения', army: 'Войска', stock: 'Ресурсы', score: 'Очки' };
  const table = (cols, items) =>
    '<table class="table"><thead><tr>' +
    cols.map((c) => '<th>' + c + '</th>').join('') +
    '</tr></thead><tbody>' +
    items.map((r) => '<tr>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') +
    '</tbody></table>';
  let body;
  if (tab === 'attention') {
    const urgent = h.cities.filter(cityAttention);
    body = urgent.length ? table(['Город','Причина'],urgent.map(c => [button(c.name,'cityDecision',{id:c.k}),esc(cityAttention(c))])) :
      '<p>Все города заняты делом.</p>';
  } else if (tab === 'cities')
    body = table(
      ['Город', 'Жители', 'Производство', 'Наука / ч'],
      h.cities.map((c) => [
        button(c.name, 'city', { id: c.k }),
        c.pop,
        esc(c.queue.length ? titleOf(c.queue[0]) : 'Свободно'),
        fmt(c.yields.science)
      ])
    );
  else if (tab === 'army') {
    const rows = h.units.map(u => {
      const status = u.combat ? (u.combat.attacking ? 'Атакует' : 'Обороняется') :
        u.due ? (u.job ? titleOf(u.job) : 'Марш') : u.fort ? 'Укреплён' : 'Ожидает приказ';
      const place = col(u.k) + ' / ' + latitude(u.k);
      return indexRow('<article class="realm-record"><div><strong>' + esc(titleOf(u.type)) +
        '</strong><small>' + esc(status) + ' · ' + place + ' · ' + u.hp + '% здоровья</small></div>' +
        button('На карте','unit',{id:u.id}) + '</article>', [titleOf(u.type),status,place].join(' '),
        u.combat ? 'combat' : u.due || u.fort ? 'busy' : 'idle');
    }).join('');
    body = h.units.length ? deskIndex('empire-army','Найти отряд',rows,
      [['','Все отряды'],['idle','Ожидают приказ'],['busy','Заняты'],['combat','В бою']]) : '<p>У дома пока нет войск.</p>';
  }
  else if (tab === 'stock')
    body = Object.keys(h.stock).length
      ? table(
          ['Ресурс', 'В наличии'],
          Object.entries(h.stock).map(([k, v]) => [esc(titleOf(k)), v])
        )
      : '<p>Обустройте землю с ресурсом в городских владениях.</p>';
  else
    body =
      '<div class="metric" tabindex="0" data-help="Суммарный счёт определяет позицию дома в рейтинге. Ниже показан вклад каждого источника.">' +
      fmt(h.score.total) +
      ' очк.</div>' +
      Object.entries(h.score.breakdown)
        .map(([k, v]) =>
          row(
            {
              cities: 'Города',
              population: 'Жители',
              land: 'Сухопутные владения',
              wonders: 'Мировые чудеса',
              technology: 'Технологии',
              retained: 'Сохранено при утрате города',
              villages: 'Удержание поселений',
              future: 'Будущее'
            }[k],
            v
          )
        )
        .join('');
  return (
    '<div class="realm-overview">' +
    [[h.cities.length,'Города','cities'],[h.units.length,'Отряды','army'],[h.cities.filter(cityAttention).length,'Требуют решения','attention']].map(([value,label,key]) =>
      '<button data-act="empireTab" data-args="' + esc(JSON.stringify({tab:key})) + '"><strong>' + value + '</strong><span>' + label + '</span></button>').join('') +
    '</div><div class="index-tabs">' +
    Object.entries(tabs)
      .map(([k, n]) => button(n, 'empireTab', { tab: k }, tab === k ? 'active' : ''))
      .join('') +
    '</div><div class="overview-report">' +
    body +
    '</div><div class="line-buttons">' +
    button('Найти дом для переговоров', 'ranking') +
    (practice ? '' : button('Главное меню и миры', 'hall')) +
    '</div>'
  );
}
export function diplomacyScreen(h, id, name, view, good, wallDate = at => at) {
  const rel = h.relations[[h.seat, id].sort((a, b) => a - b).join('/')],
    goods = Object.keys(h.stock).filter((n) => h.stock[n] > 0);
  const tabs =
    '<div class="index-tabs">' +
    button('Отношения', 'diplomacyTab', { tab: 'talk' }, view === 'talk' ? 'active' : '') +
    button('Торговля', 'diplomacyTab', { tab: 'trade' }, view === 'trade' ? 'active' : '') +
    '</div>';
  if (view === 'trade' && rel?.war) return tabs + group('Торговля приостановлена',
    '<p>Чтобы обмениваться ресурсами, домам нужно заключить мир.</p>' +
    button('К переговорам','diplomacyTab',{tab:'talk'},'primary'));
  if (view === 'trade') {
    const offer = rel?.trade,
      price = offer?.price ?? 30,
      shipment = rel?.shipment;
    const passLabel = (p) => p.fee + ' зол. · ' + (p.escort ? 'охрана разрешена' : 'только караваны');
    const transit = group(
      'Торговый проход',
      (rel?.open ? row('Общие границы', 'Свободный проход') : '') +
        (rel?.passes?.[id] ? row('Через их земли', passLabel(rel.passes[id])) : '') +
        (rel?.permits?.[id]
          ? row('Входящее предложение', passLabel(rel.permits[id])) +
            button('Принять проход', 'order', { action: 'acceptTransit', seat: id })
          : '') +
        (rel?.passes?.[h.seat] ? row('Через ваши земли', passLabel(rel.passes[h.seat])) : '') +
        (rel?.permits?.[h.seat] ? row('Ваше предложение', passLabel(rel.permits[h.seat])) : '') +
        '<label for="transit-fee">Плата за пересечение ваших земель</label><input id="transit-fee" type="number" min="0" max="50" value="0">' +
        '<label><input type="checkbox" id="transit-escort"> Разрешить вооружённую охрану</label>' +
        button('Предложить проход', 'transitOffer', { seat: id }, 'wide') +
        (rel?.passes?.[h.seat] || rel?.permits?.[h.seat]
          ? button('Отозвать свой проход', 'order', { action: 'closeTransit', seat: id }, 'wide')
          : '')
    );
    const delivery = shipment
      ? group(
          'Ожидается доставка',
          row(titleOf(shipment.resource), shipment.price + ' зол. в резерве') +
            row(
              'Доставить до',
              new Date(wallDate(shipment.expires)).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
            ) +
            '<p>' +
            (shipment.wagon
              ? 'Караван в пути.'
              : shipment.seller === h.seat
                ? 'Отправьте караван из своего города в город покупателя.'
                : 'Продавец готовит караван.') +
            '</p>' +
            (!shipment.wagon
              ? button('Отменить заказ', 'order', { action: 'cancelShipment', seat: id })
              : '')
        )
      : '';

    const proposal = offer ? group('Предложение на столе', row(titleOf(offer.resource), price + ' зол.') +
              (offer.seller !== h.seat
                ? button('Принять сделку', 'order', { action: 'acceptTrade', seat: id }, 'primary')
                : '<p>Ожидается ответ другого дома.</p>')) : '';
    return (
      tabs + delivery + proposal +
      '<div class="deal-screen"><section><small>' + esc(h.name) + '</small><h3>Товар для поставки' +
      '</h3>' +
      (goods.length
        ? goods
            .map((n) =>
              button(
                titleOf(n) + ' · ' + h.stock[n],
                'offerGood',
                { name: n },
                good === n ? 'active wide' : 'wide'
              )
            )
            .join('')
        : '<p>Обустройте участок с ресурсом в своих владениях, чтобы выставить товар.</p>') +
      '</section><section><small>Другая сторона</small><h3>' +
      esc(name) +
      '</h3>' +
      row('Право на ресурс', '24 часа с прибытия') +
      (good && !shipment
        ? '<label for="trade-price">Цена в золоте</label><input id="trade-price" type="number" min="1" max="50000" value="30">' +
          button('Предложить поставку', 'offerSend', { seat: id }, 'primary wide')
        : '') +
      '</section></div>' +
      (!shipment ? '<details class="trade-permit"><summary>Условия прохода через границу</summary>' + transit + '</details>' : transit)
    );
  }
  const warAction = button(
      rel?.war ? 'Предложить или принять мир' : 'Объявить войну',
      'order',
      { action: rel?.war ? 'peace' : 'war', seat: id },
      'wide'
    );
  return (
    tabs +
    '<div class="talk-view"><h3>' +
    esc(name) +
    '</h3>' +
    row('Отношения', rel?.war ? 'Война' : rel?.open ? 'Открытые границы' : 'Мир') +
    (rel?.offer ? row('Договор предложил', 'Дом №' + rel.offer.seat) : '') +
    (!rel?.war
      ? button(
          'Предложить или принять открытые границы',
          'order',
          { action: 'borders', seat: id },
          'wide'
        )
      : '') +
    button('Преподнести 25 золота', 'order', { action: 'gift', seat: id }, 'wide') +
    (!rel?.war && h.tech.includes('Education')
      ? button('Научное соглашение · 50 золота', 'order', { action: 'agreement', seat: id }, 'wide')
      : '') +
    (rel?.war ? warAction : '<details class="war-declaration"><summary>Военные действия</summary>' + warAction + '</details>') +
    '</div>'
  );
}

export function drawPolicyLinks() {
  for (const box of document.querySelectorAll('.policy-net')) {
    const canvas = box.querySelector('canvas'),
      rect = box.getBoundingClientRect(),
      scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = rect.width * scale;
    canvas.height = rect.height * scale;
    const a = canvas.getContext('2d');
    a.scale(scale, scale);
    a.strokeStyle = '#91b3da';
    a.lineWidth = 1.4;
    const nodes = new Map(
      [...box.querySelectorAll('button')].map((b) => [
        JSON.parse(b.dataset.args).name,
        b.getBoundingClientRect()
      ])
    );
    for (const [n, to] of nodes)
      for (const key of R.policies[n].requires || []) {
        const from = nodes.get(key);
        if (!from) continue;
        const x = from.x + from.width / 2 - rect.x,
          y = from.bottom - rect.y,
          tx = to.x + to.width / 2 - rect.x,
          ty = to.top - rect.y;
        a.beginPath();
        a.moveTo(x, y);
        a.lineTo(x, (y + ty) / 2);
        a.lineTo(tx, (y + ty) / 2);
        a.lineTo(tx, ty);
        a.stroke();
      }
  }
}
