import { improvementResearch, plotYields, yieldText } from './plot-yields.mjs';
import { researchTimes, researchPath, policyPath, cityAttention } from './planning.mjs';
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
import { productionNavigation } from './production-desk.mjs';

const ruleAttrs = (type, key) => ' tabindex="0" data-rule="' + type + '" data-key="' + esc(key) + '"';
const pill = (mark, name, val) =>
  '<span class="yield-pill" tabindex="0" data-stat="' +
  name +
  '"><i>' +
  mark +
  '</i> ' +
  fmt(val) +
  '</span>';
function cityLandAction(h, c, t, sel) {
  const owned = c.land.includes(sel),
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
  return landAction;
}

export function mapLandDetails(s, c, k, tile) {
  const centre = k === c.k;
  const status = centre ? 'Центр города' : c.locks.includes(k) ? 'Житель закреплён' :
    c.worked.includes(k) ? 'Обрабатывается' : c.land.includes(k) ? 'Свободный участок' : 'Можно купить';
  const action = s.season.management?.orders === 0 ? '<small>Приём приказов приостановлен.</small>' :
    tile ? cityLandAction(s.me, c, tile, k) : '';
  return '<div class="city-land-detail"><label>Участок <select id="work-plot">' +
    [...new Set([c.k,...c.land,...c.buy])].map(n => '<option value="' + n + '"' + (n === k ? ' selected' : '') + '>' +
      col(n) + ' / ' + latitude(n) + (n === c.k ? ' · Центр' : c.locks.includes(n) ? ' · Закреплён' : c.buy.includes(n) ? ' · Купить' : '') +
      '</option>').join('') + '</select></label><strong role="status">' + esc(tile ? titleOf(tile.g) + ' · ' + status : status) + '</strong>' +
    (tile ? '<small>' + esc(yieldText(plotYields(tile, s.me.tech, centre).total) || 'Нет выработки') + ' за час</small>' : '') +
    action + '<p>Город за час · ' + esc(yieldText(c.yields)) + '</p></div>';
}
export function cityScreen(s, c, k, tab = 'land', projects = '') {
  const tabs = '<nav class="city-mobile-tabs" aria-label="Разделы города">' +
    [['land','Земли'],['queue','Производство и найм'],['stats','Горожане']]
      .map(([key,label]) => button(label,'cityTab',{tab:key},key === tab ? 'active' : '',key === tab)).join('') + '</nav>';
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
        '" aria-pressed="' + (n === sel) +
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
  const t = data(sel);
  const landAction = cityLandAction(h, c, t, sel);
  const map =
    '<section class="city-map-area"><div class="city-map-title">' +
    (tab === 'combined' ? '<h3>Земли</h3>' : '<small>Владения города</small><strong>'+esc(c.name)+'</strong>') +
    '</div><div class="city-hexes" aria-label="Земли города">' +
    hexes +
    '</div><div class="land-choice context-actions"><span>' +
    esc(titleOf(data(sel).g)) +
    '</span> ' +
    (sel === c.k ? '♜' : landAction) +
    '</div><div class="city-legend"><span tabindex="0" data-help="С этой земли житель приносит городу пищу, производство и другие доступные доходы.">● Обрабатывается</span><span tabindex="0" data-help="Житель останется на этой земле при смене приоритета. Снять закрепление можно в карточке участка.">◆ Закреплено</span></div><div class="city-cycle">' +
    button('‹', 'cycleCity', { d: -1 }, 'city-arrow') +
    '<strong>' +
    esc(c.name) +
    '</strong>' +
    button('›', 'cycleCity', { d: 1 }, 'city-arrow') +
    '</div></section>';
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
  return (
    '<nav class="city-council" aria-label="Совет города">' +
    (tab === 'combined' ? productionNavigation(s,c) : '') +
    button(c.governor ? 'Наместник · назначен' : 'Назначить наместника', 'governor', {id:c.k}) +
    (c.pioneers ? button('Получить поселенца', 'order', {action:'pioneers',id:c.k}) : '') +
    (c.outfits ? button('Снарядить экспедицию', 'outfit', {id:c.k}, 'council-next') : '') +
    '</nav>' + (tab === 'combined' ? '' : tabs) + '<div class="city-view" data-tab="' +
    tab +
    '">' +
    (tab === 'combined' ? '<section class="city-construction"><h3>Производство и найм</h3>'+projects+'</section>' : '') +
    map +
    right +
    '</div>'
  );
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
  return (
    '<div class="tech-view">' +
    '<div class="study-progress"><strong>' + esc(h.target ? titleOf(h.target) : 'Исследование не выбрано') +
    '</strong>' + (h.target ? '<span>Открытие · ' + timeTag(times[0]) + '</span>' : '') +
    '<label class="study-jump">Найти технологию<select id="study-jump">' + eras.map(era =>
      '<optgroup label="' + esc(R.eras[era.name] || era.name) + '">' + researchList.filter(t => t.era === era.name).map(t =>
        '<option value="' + esc(t.name) + '"' + (t.name === selected.name ? ' selected' : '') + '>' +
        esc(titleOf(t.name)) + '</option>').join('') + '</optgroup>').join('') + '</select></label></div>' +
    '<div class="tree-scroll" tabindex="0" aria-label="Древо технологий. Перемещение клавишами со стрелками"><div class="tree-field">' +
    bg +
    '<canvas id="tech-links" width="3580" height="490"></canvas>' +
    nodes +
    '</div></div><div class="study-inspector">' +
    bottom + (line.includes(selected.name) ? '<div class="research-follow">' +
      button('Снять с плана' + (line.at(-1) === selected.name ? '' : ' вместе с последующими'),'order',
        {action:'trimResearch',name:selected.name}) + '</div>' : '') + nextStudy +
    '</div></div>'
  );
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
      a.strokeStyle = h.tech.includes(n) ? '#92ac8f' : '#506877';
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
  return (
    studyProgress('Следующий институт', h.culture, h.policyCost) +
    (queue.length ? '<div class="council-plan"><strong>План принятия</strong>' +
      queue.map((name,i) => button((i+1) + ' · ' + titleOf(name),'policyPick',{name})).join('') + '</div>' : '') +
    '<div class="policy-branches">' +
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
    '</div><div class="research-detail policy-detail"><div><small>' +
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
    '</div>'
  );
}
export function empireScreen(h, tab, practice) {
  const urgent = h.cities.filter(cityAttention);
  const tabs = [
    ['cities', 'Города', h.cities.length],
    ['attention', 'Решения', urgent.length],
    ['army', 'Войска', h.units.length],
    ['stock', 'Ресурсы', Object.values(h.stock).filter(amount => amount > 0).length],
    ['score', 'Очки', h.score.total]
  ];
  const table = (cols, items) =>
    '<table class="table empire-ledger"><thead><tr>' +
    cols.map(c => '<th scope="col">' + c + '</th>').join('') + '</tr></thead><tbody>' +
    items.map(cells => '<tr>' + cells.map((value, i) =>
      '<td data-label="' + esc(cols[i]) + '">' + value + '</td>').join('') + '</tr>').join('') +
    '</tbody></table>';
  let body;
  if (tab === 'attention') {
    body = urgent.length ? table(['Город','Причина'],urgent.map(c => [button(c.name,'cityDecision',{id:c.k}),esc(cityAttention(c))])) :
      '<p>Все города заняты делом.</p>';
  } else if (tab === 'cities')
    body = table(
      ['Город', 'Жители', 'Производство', 'Наука / ч'],
      h.cities.map((c) => [
        button(c.name, 'city', { id: c.k }),
        c.pop,
        button(c.queue.length ? titleOf(c.queue[0]) : 'Очередь пуста', 'cityQueue', {id:c.k}),
        fmt(c.yields.science)
      ])
    );
  else if (tab === 'army')
    body = table(
      ['Отряд', 'Земля', 'Здоровье', 'Состояние'],
      h.units.map((u) => [
        button(titleOf(u.type), 'unit', { id: u.id }),
        col(u.k) + ' / ' + latitude(u.k),
        u.hp + '%',
        esc(
          u.combat
            ? (u.combat.attacking ? 'Атакует' : 'Обороняется') + ' · раунд ' + u.combat.round
            : u.due
              ? u.job
                ? titleOf(u.job)
                : 'Марш'
              : u.fort
                ? 'Укреплён'
                : 'Ожидает приказ'
        )
      ])
    );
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
    '<nav class="empire-totals" aria-label="Сведения о державе">' +
    tabs.map(([key,label,value]) => '<button type="button" data-act="empireTab" data-args="' +
      esc(JSON.stringify({tab:key})) + '" aria-pressed="' + (key === tab) + '"><span>' + label +
      '</span><strong>' + fmt(value) + '</strong></button>').join('') +
    '</nav><div class="overview-report">' +
    body +
    '</div><div class="line-buttons">' +
    button('Дипломатия', 'ranking') +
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
  if (view === 'trade' && rel?.war)
    return tabs + '<section class="closed-trade"><h3>Торговля закрыта</h3><p>Между домами идёт война. Для торговли нужен мирный договор.</p>' +
      button('Перейти к переговорам', 'diplomacyTab', {tab:'talk'}) + '</section>';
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

    return (
      tabs +
      '<div class="deal-screen"><section><small>Ваши товары</small><h3>' +
      esc(h.name) +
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
        : '<p>Свободных ресурсов пока нет.</p>') +
      '</section><section><small>Другая сторона</small><h3>' +
      esc(name) +
      '</h3>' +
      row('Право на ресурс', '24 часа с прибытия') +
      (good && !shipment
        ? '<label for="trade-price">Цена в золоте</label><input id="trade-price" type="number" min="1" max="50000" value="30">' +
          button('Предложить поставку', 'offerSend', { seat: id }, 'primary wide')
        : '') +
      '</section></div>' +
      group(
        'Предложение на столе',
        offer
          ? row(titleOf(offer.resource), price + ' зол.') +
              (offer.seller !== h.seat
                ? button('Принять сделку', 'order', { action: 'acceptTrade', seat: id }, 'primary')
                : 'Ожидается ответ')
          : '<p>Предложений нет.</p>'
      ) +
      delivery +
      transit
    );
  }
  return (
    tabs +
    '<div class="talk-view"><div class="diplomatic-seal">ᛟ</div><h3>' +
    esc(name) +
    '</h3>' +
    row('Отношения', rel?.war ? 'Война' : rel?.open ? 'Открытые границы' : 'Мир') +
    (rel?.offer ? row('Договор предложил', 'Дом №' + rel.offer.seat) : '') +
    button(
      rel?.war ? 'Предложить или принять мир' : 'Объявить войну',
      'order',
      { action: rel?.war ? 'peace' : 'war', seat: id },
      'wide'
    ) +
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
    a.strokeStyle = '#94a994';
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
