import { orderCue } from './action-sounds.mjs';
import { beginSoundAction, sound } from './game-audio.mjs';
import { installArchiveHelp } from './archive-help.mjs';
import { realmBar, councilBody, specialOrders } from './council.mjs';
import { ERAS, eraOf, SUPPLIES, UPGRADES, LANDMARKS } from './chronicles.mjs';
import { resourceAt, landmarkAt, annexReason, parkCells, coastal } from './rules.mjs';
import { requestData, offline } from './transport.mjs';
import { Board } from './board.mjs';
import { hexDistance } from './terrain.mjs';
import {
  ITEMS,
  BIOMES,
  FREE,
  idOf,
  same,
  disc,
  biome,
  siteReason,
  districtBonus,
  districtLimit,
  foodThreshold,
  routeFor,
  economy,
  clash,
  canWork
} from './rules.mjs';

const $ = (s) => document.querySelector(s);
const ui = {
  panel: $('#panel'),
  realm: $('#realm'),
  mode: $('#mode'),
  notice: $('#notice'),
  roster: $('#roster-list'),
  legend: $('#legend-list')
};
let futureProjects = false;
let councilTab = 'science',
  seat = null,
  wholeTree = false,
  confirmNext = false;
const board = new Board($('#board'), pick);
const params = new URLSearchParams(location.search);
let mode =
  offline || (params.get('mode') ?? localStorage.asgardMode) === 'practice' ? 'practice' : 'shared';
let world,
  seen,
  visible,
  selection,
  tab = 'city',
  intent,
  category = 'district',
  cityView = 'projects';
let epoch = 0,
  requestId = 0,
  lastApplied = 0,
  posting = false,
  loading = false,
  delta = 0;
const coords = (p) => p.x + ' / ' + p.y;
const townAt = (p) => world.cities.find((c) => same(c, p));
const villageAt = (p) => world.villages.find((v) => same(v, p));
const unitAt = (p) => world.units.find((u) => same(u, p));
const cityBy = (id) => world.cities.find((c) => c.id === id);
const unitBy = (id) => world.units.find((u) => u.id === id);
const mine = (o) => o?.owner === world.me;
const affiliation = (o) => (mine(o) ? world.name : o.owner === FREE ? 'Вольный город' : 'Чужой дом');
const here = () => Date.now() + delta;
function duration(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return s + ' с';
  return Math.floor(s / 60) + ' мин' + (s % 60 ? ' ' + (s % 60) + ' с' : '');
}
const eta = (t) => '<time data-until="' + Math.round(t) + '">' + duration(t - here()) + '</time>';
const btn = (action, title, value = '', cls = '', disabled = false) =>
  '<button type="button" data-action="' +
  action +
  '" data-value="' +
  value +
  '" class="' +
  cls +
  '"' +
  (disabled ? ' disabled' : '') +
  '>' +
  title +
  '</button>';
const heading = (kind, title, summary = '') =>
  '<p class="kicker">' +
  kind +
  '</p><h2>' +
  title +
  '</h2>' +
  (summary ? '<p class="sub">' + summary + '</p>' : '');
const info = (text, warn = false) =>
  '<div class="callout' + (warn ? ' warn' : '') + '">' + text + '</div>';
const stat = (v, k) => '<div class="stat"><strong>' + v + '</strong><span>' + k + '</span></div>';
function setHtml(el, value) {
  if (el._markup !== value) {
    el.innerHTML = value;
    el._markup = value;
  }
}
function feedback(message = '') {
  ui.notice.textContent = message;
  $('#council-feedback').textContent = message;
}
function choose(p, t, look = false) {
  intent = null;
  selection = { x: p.x, y: p.y };
  tab = t ?? (townAt(p) ? 'city' : villageAt(p) ? 'village' : unitAt(p) ? 'unit' : 'tile');
  if (tab === 'unit') selection.unit = unitAt(p)?.id;
  if (look) board.look(p);
  feedback();
  render();
}
function pick(p) {
  if (!p || !world || posting) return;
  beginSoundAction();
  sound(unitAt(p) ? 'unit' : 'land');
  if (intent) {
    intent.at = p;
    feedback();
    render();
    return;
  }
  choose(p);
}
function ownedHome() {
  return world.cities.find(mine) ?? world.units.find(mine);
}
function receive(data, id) {
  if (id < lastApplied) return false;
  lastApplied = id;
  world = data;
  seen = new Set(data.seen);
  visible = new Set(data.visible);
  delta = data.time - Date.now();
  if (selection?.unit) {
    const u = unitBy(selection.unit);
    if (u) {
      selection.x = u.x;
      selection.y = u.y;
    } else {
      tab = 'tile';
      delete selection.unit;
    }
  }
  if ((intent?.unit && !mine(unitBy(intent.unit))) || (intent?.city && !mine(cityBy(intent.city))))
    intent = null;
  return true;
}
async function enter() {
  const run = ++epoch,
    id = ++requestId;
  world = null;
  selection = null;
  intent = null;
  posting = false;
  loading = true;
  ui.mode.value = mode;
  ui.mode.disabled = true;
  board.keyAt = null;
  board.view = null;
  board.draw();
  ui.roster.hidden = true;
  ui.legend.hidden = true;
  setHtml(ui.panel, '');
  ui.realm._markup = null;
  ui.realm.textContent = 'Соединяемся с миром…';
  $('#reports ol').textContent = '';
  feedback();
  try {
    const data = await requestData(mode, 'session');
    if (run !== epoch) return;
    receive(data, id);
    const home = ownedHome() ?? world.cities[0] ?? { x: 0, y: 0 };
    choose(home, null, true);
  } catch (e) {
    if (run === epoch) {
      feedback(e.message);
      setHtml(ui.panel, btn('retry', 'Повторить вход'));
    }
  } finally {
    if (run === epoch) {
      loading = false;
      ui.mode.disabled = offline;
    }
  }
}
async function refresh() {
  if (!world || posting || loading || document.hidden) return;
  const run = epoch,
    id = ++requestId;
  loading = true;
  try {
    const data = await requestData(mode, 'state');
    if (run === epoch && receive(data, id)) {
      render();
      if (ui.notice.dataset.offline) {
        feedback();
        delete ui.notice.dataset.offline;
      }
    }
  } catch {
    if (run === epoch) {
      feedback('Связь прервалась. Повторяем подключение…');
      ui.notice.dataset.offline = '1';
    }
  } finally {
    if (run === epoch) loading = false;
  }
}
async function order(o, done) {
  if (posting) return;
  const run = epoch,
    id = ++requestId;
  beginSoundAction();
  posting = true;
  ui.panel.setAttribute('aria-busy', 'true');
  try {
    const data = await requestData(mode, 'order', o);
    if (run !== epoch) return;
    receive(data, id);
    sound(orderCue(o));
    feedback();
    intent = null;
    done?.();
    render();
  } catch (e) {
    if (run === epoch) { sound('error'); feedback(e.message); }
  } finally {
    if (run === epoch) {
      posting = false;
      ui.panel.removeAttribute('aria-busy');
    }
  }
}
function sitesFor(c, type) {
  const sites = new Map();
  for (const p of [...disc(c, 3), ...(c.claims ?? [])])
    if (!siteReason(c, type, p, world.seed, world.cities, world.villages))
      sites.set(idOf(p), districtBonus(type, p, world.seed, c.districts));
  return sites;
}
function projectReason(c, type) {
  const locked = world.council.blocked[c.id]?.[type];
  if (locked) return locked;
  if (c.queue.length >= 4) return 'Очередь заполнена';
  const item = ITEMS[type],
    planned = c.queue.filter((j) => ITEMS[j.type].group === 'district');
  if (item.group === 'district') {
    if ([...c.districts, ...planned].some((d) => d.type === type)) return 'Уже заложен';
    if (c.districts.length + planned.length >= districtLimit(c.pop))
      return 'Нужно ' + (3 * (c.districts.length + planned.length) + 1) + ' жит.';
  }
  if (item.group === 'building') {
    const district = c.districts.find((d) => d.type === item.requires);
    if (!district) return 'Требуется район';
    if (district.building || c.queue.some((j) => j.type === type)) return 'Уже заложено';
  }
  return '';
}
function queueHTML(c) {
  if (!c.queue.length) return '<p class="hint">Город свободен. Выберите следующий проект.</p>';
  return c.queue
    .map((j, i) => {
      const item = ITEMS[j.type],
        ready = j.done >= item.cost,
        progress = Math.min(100, (100 * j.done) / item.cost);
      return (
        '<div class="queue-row"><span>' +
        (i + 1) +
        '. <b>' +
        item.name +
        '</b></span>' +
        '<button data-action="cancel" data-value="' +
        j.id +
        '" aria-label="Снять ' +
        item.name +
        ' из очереди" title="Снять проект. Вложенный труд будет потерян.">×</button>' +
        '</div>' +
        (!i
          ? '<div class="meter"><i style="width:' +
            progress.toFixed(1) +
            '%"></i></div><div class="mini">' +
            (ready
              ? 'Отряд готов. Освободите центр города.'
              : 'До завершения ' +
                eta(world.time + ((item.cost - j.done) * world.step) / c.rates.work)) +
            '</div>'
          : '')
      );
    })
    .join('');
}
function cityPanel(c) {
  if (!mine(c))
    return (
      heading(
        c.memory ? 'Донесение купцов и разведчиков' : affiliation(c),
        c.name,
        'Земля ' + coords(c)
      ) +
      info(
        c.memory
          ? 'Здесь отмечен город. Разведка уточнит гарнизон и владельца.'
          : 'Занять город может хирд. Направьте его на эту землю.'
      ) +
      (c.structures?.includes('walls') ? info('Городские стены · ' + (c.wall ?? 12) + ' / 12') : '') +
      (unitAt(c)
        ? tabs(c) +
          '<p class="hint">Гарнизон · ' +
          ITEMS[unitAt(c).type].name +
          ' · здоровье ' +
          unitAt(c).hp +
          '</p>'
        : '')
    );
  const rates = c.rates;
  let h =
    heading('Город · ' + coords(c), c.name) +
    tabs(c) +
    '<div class="stats">' +
    stat(c.pop + ' / ' + rates.housing, 'жители / жильё') +
    stat('+' + rates.food, 'пища за шаг') +
    stat('+' + rates.work, 'труд за шаг') +
    '</div>';
  h +=
    '<div class="group">' +
    btn('cityView', 'Строительство', 'projects', cityView === 'projects' ? 'active' : '') +
    btn('cityView', 'Хозяйство', 'economy', cityView === 'economy' ? 'active' : '') +
    '</div>';
  const scout = unitAt(c),
    village = world.villages.find((v) => v.owner === FREE && !v.memory && hexDistance(c, v) <= 6);
  if (
    cityView === 'projects' &&
    !c.queue.length &&
    !c.districts.length &&
    scout?.type === 'scout' &&
    !scout.due &&
    village
  )
    h +=
      '<div class="callout">Вольное селение поблизости может снабжать город пищей. ' +
      btn('explore', 'Показать путь', village.id) +
      '</div>';
  if (cityView === 'economy') {
    h +=
      '<h3>Работа горожан</h3><p class="hint">Жители обрабатывают ' +
      rates.worked.length +
      ' клеток вокруг города. Пища от селений: +' +
      rates.supply +
      '. Точки на карте отмечают эти участки.</p><div class="group">' +
      btn('focus', 'Приоритет пищи', 'food', c.focus === 'food' ? 'active' : '') +
      btn('focus', 'Приоритет труда', 'work', c.focus === 'work' ? 'active' : '') +
      '</div><p>' +
      btn('staff', 'Назначить жителя на землю') +
      '</p>' +
      '<p class="hint">' +
      (c.pop >= rates.housing
        ? 'Для роста требуется жильё. Его дают амбар, торжище и гостиный двор.'
        : 'До нового жителя ' +
          Math.floor(c.food) +
          ' / ' +
          foodThreshold(c.pop) +
          ' пищи' +
          (rates.food
            ? ' · ' + eta(world.time + ((foodThreshold(c.pop) - c.food) * world.step) / rates.food)
            : '')) +
      '.</p><h3>Районы</h3>' +
      (c.districts
        .map(
          (d) =>
            '<p class="hint">' +
            ITEMS[d.type].name +
            ' · ' +
            coords(d) +
            ' · соседство +' +
            districtBonus(d.type, d, world.seed, c.districts) +
            (d.building ? ' · ' + ITEMS[d.building].name : '') +
            '</p>'
        )
        .join('') || '<p class="hint">Первый район можно заложить в пределах трёх переходов.</p>');
    h +=
      '<h3>Земли города</h3><div class="group">' +
      btn('land', 'Присоединить землю', 'annex', '', !world.council.e.known.includes('moot')) +
      btn(
        'land',
        'Заложить природный парк',
        'park',
        '',
        !!c.park?.length || !world.council.e.known.includes('charter')
      ) +
      '</div>';
    if (c.park?.length) h += info('Природный парк · +1 благо, +2 культуры, +3 туризма за шаг.');
    if (c.structures?.includes('walls')) h += info('Прочность стен · ' + (c.wall ?? 12) + ' / 12');
    if (c.structures?.includes('museum')) h += info('Реликвии музея · ' + (c.relics ?? 0) + ' / 3');
    if (c.charter)
      h +=
        '<p><button data-strategy="liberateConfirm" data-key="' +
        c.id +
        '">Обсудить независимость борга</button></p>';
    h +=
      '<h3>Городские постройки</h3><p class="hint">' +
      ((c.structures ?? []).map((k) => ITEMS[k].name).join(' · ') || 'Пока нет') +
      '</p>';
    return h;
  }
  h +=
    '<h3>Очередь производства <small>' +
    c.queue.length +
    ' / 4</small></h3>' +
    queueHTML(c) +
    (c.queue[0] && c.queue[0].done < ITEMS[c.queue[0].type].cost
      ? '<button data-strategy="rush" data-key="' +
        c.id +
        '">Ускорить до 10 труда · до 30 серебра</button>'
      : '') +
    '<h3>Новый проект</h3><div class="group">' +
    Object.entries({ district: 'Районы', unit: 'Отряды', building: 'Здания', project: 'Проекты' })
      .map(([v, n]) => btn('category', n, v, category === v ? 'active' : ''))
      .join('') +
    '</div><p class="hint">' +
    {
      district: 'Районы занимают землю. Мест по населению: ' + districtLimit(c.pop) + '.',
      unit: 'Отряды появляются в центре города.',
      project: 'Постройки города, чудеса света и проекты победы.',
      building: 'Для здания нужен готовый район соответствующего типа.'
    }[category] +
    '</p><div class="menu">';
  let hiddenProjects = 0;
  const list = Object.entries(ITEMS)
    .filter(([, it]) => it.group === category)
    .sort(([a], [b]) => Number(!!projectReason(c, a)) - Number(!!projectReason(c, b)));
  for (const [type, it] of list) {
    const reason = projectReason(c, type);
    if (reason) {
      hiddenProjects++;
      if (!futureProjects) continue;
    }
    const detail = reason === 'Требуется район' ? ITEMS[it.requires].name : reason || it.cost + ' труда';
    h += btn(
      'project',
      '<b>' + it.name + '</b><small>' + detail + '</small>',
      type,
      'project',
      !!reason
    );
  }
  return (
    h +
    '</div>' +
    (hiddenProjects
      ? '<p>' +
        btn(
          'future',
          futureProjects ? 'Скрыть недоступные' : 'Недоступные проекты · ' + hiddenProjects
        ) +
        '</p>'
      : '')
  );
}
function tabs(p) {
  const c = townAt(p),
    v = villageAt(p),
    u = unitAt(p);
  if ((!c && !v) || !u) return '';
  return (
    '<div class="tabs">' +
    (c
      ? btn('tab', '⌂ Город', 'city', tab === 'city' ? 'active' : '')
      : btn('tab', '◇ Селение', 'village', tab === 'village' ? 'active' : '')) +
    btn('tab', '● ' + ITEMS[u.type].name, 'unit', tab === 'unit' ? 'active' : '') +
    '</div>'
  );
}
function unitPanel(u) {
  const it = ITEMS[u.type];
  let h =
    heading(
      'Отряд · ' + affiliation(u),
      it.name,
      'Земля ' + coords(u) + ' · здоровье ' + u.hp + ' / ' + it.hp
    ) + tabs(u);
  if (!mine(u)) return h;
  if (u.due)
    h += info(
      u.rest
        ? 'Отдых · ещё ' + eta(u.due)
        : 'В пути к ' +
            coords(u.route.at(-1)) +
            '. Осталось переходов: ' +
            u.route.length +
            '. Следующий шаг через ' +
            eta(u.due) +
            '.'
    );
  else h += info('Ожидает приказа. ' + it.desc);
  h +=
    '<div class="stack">' +
    btn('move', u.route.length ? 'Изменить маршрут' : 'Проложить маршрут', u.id, 'primary') +
    (u.due ? btn('stop', 'Остановить отряд', u.id) : '') +
    (u.hp < it.hp && !u.rest ? btn('rest', 'Отдохнуть · +3 здоровья', u.id) : '');
  if (u.type === 'settler')
    h += btn(
      'found',
      'Основать город',
      u.id,
      '',
      !!u.due || world.cities.some((c) => hexDistance(c, u) < 7)
    );
  return (
    h +
    specialOrders(
      world,
      u,
      world.cities.find((c) => mine(c) && (hexDistance(c, u) <= 2 || c.claims?.some((p) => same(p, u))))
    ) +
    '</div>'
  );
}
function villagePanel(v) {
  const owner = v.owner === FREE ? 'Вольное селение' : affiliation(v);
  return (
    heading(owner, v.name, 'Земля ' + coords(v)) +
    tabs(v) +
    info(
      v.memory
        ? 'Последнее донесение разведки. Владелец мог измениться.'
        : 'Следопыты или хирд занимают селение, вступив на занятую им землю. Оно даёт +1 пищи за шаг ближайшему своему городу в пределах шести переходов.'
    )
  );
}
function tilePanel(p) {
  const known = seen.has(idOf(p)),
    it = known ? BIOMES[biome(p, world.seed)] : null;
  const district = world.cities.flatMap((c) => c.districts).find((d) => same(d, p));
  const res = known ? resourceAt(p, world.seed) : null,
    plot = world.cities.flatMap((c) => c.plots ?? []).find((t) => same(t, p));
  return (
    heading(
      'Участок · ' + coords(p),
      district ? ITEMS[district.type].name : it ? it.name : 'Неизведанные земли'
    ) +
    (it
      ? '<div class="stats">' +
        stat(it.food, 'пища') +
        stat(it.work, 'труд') +
        stat(visible.has(idOf(p)) ? 'Да' : 'Нет', 'в поле зрения') +
        '</div>'
      : info('Направьте сюда следопытов, чтобы открыть местность.')) +
    (known && landmarkAt(p, world.seed)
      ? info('Чудо природы · ' + LANDMARKS[landmarkAt(p, world.seed)])
      : '') +
    (res ? info('Ресурс · ' + SUPPLIES[res]) : '') +
    (plot ? info('Улучшение · ' + UPGRADES[plot.type].name) : '') +
    (district?.building ? info(ITEMS[district.building].name) : '') +
    btn('home', 'К своему городу')
  );
}
function preview() {
  if (!intent) return {};
  const at = intent.at;
  if (intent.kind === 'move') {
    const u = unitBy(intent.unit),
      route = at ? routeFor(u, at, world, seen, visible) : null;
    return { route: route ? [u, ...route] : [], steps: route };
  }
  if (intent.kind === 'staff') return { source: cityBy(intent.city) };
  if (intent.kind === 'district') {
    const c = cityBy(intent.city);
    return { sites: sitesFor(c, intent.type), source: c };
  }
  return {};
}
function intentPanel(pre) {
  const it = ITEMS[intent.type],
    at = intent.at;
  let h, allowed;
  if (['park', 'annex'].includes(intent.kind)) {
    const c = cityBy(intent.city),
      claim = intent.kind === 'annex',
      price = claim ? 15 + 7 * (c.claims?.length ?? 0) : 40,
      at = intent.at;
    const why = !at
      ? 'Выберите клетку на карте.'
      : claim
        ? annexReason(c, at, world)
        : parkCells(c, at, world.seed).length === 3
          ? ''
          : 'Нужны три соседних свободных участка.';
    return (
      heading('Земли города', claim ? 'Присоединение земель' : 'Природный парк', c.name) +
      info(
        claim
          ? 'Житель сможет обрабатывать купленную клетку, а город — строить на ней район. Цена ' +
              price +
              ' серебра.'
          : 'Заповедник занимает три природных участка и даёт жильцам благо, культуре +2 и туризму +3 за шаг. Цена 40 веры.'
      ) +
      (why
        ? info(why)
        : info(
            'Выбрана земля ' +
              coords(at) +
              (claim ? '' : '. Граница парка: ' + parkCells(c, at, world.seed).map(coords).join(' · '))
          )) +
      '<div class="stack">' +
      btn(
        'landConfirm',
        claim ? 'Купить землю' : 'Основать парк',
        '',
        'primary',
        !!why || world.council.e[claim ? 'gold' : 'faith'] < price
      ) +
      btn('back', 'Отмена') +
      '</div>'
    );
  }
  if (intent.kind === 'liberate')
    return (
      heading('Городские вольности', 'Дать независимость боргу?') +
      info('Борг перейдёт под местное управление. Вы получите трёх послов.') +
      '<button data-strategy="liberate" data-key="' +
      intent.city +
      '">Дать независимость</button> ' +
      btn('back', 'Вернуться')
    );
  if (intent.kind === 'staff') {
    const c = cityBy(intent.city),
      pins = c.pins ?? [],
      p = intent.at,
      pinned = pins.some((t) => same(t, p));
    const eligible = canWork(c, p, world.seed);
    let effect = info(
      'Выберите землю в двух переходах от города. Закреплённые жители сохраняют свои участки при смене приоритета.'
    );
    if (eligible) {
      const land = BIOMES[biome(p, world.seed)],
        next = pinned ? pins.filter((t) => !same(t, p)) : [...pins, p];
      const rates = economy({ ...c, pins: next }, world.seed, c.rates.supply);
      effect = info(
        land.name +
          ' · клетка даёт ' +
          land.food +
          ' пищи и ' +
          land.work +
          ' труда. Доход города после приказа: ' +
          rates.food +
          ' пищи, ' +
          rates.work +
          ' труда за шаг.'
      );
    } else if (p) effect = info('Эту клетку выбрать нельзя.', true);
    return (
      heading('Распределение жителей', c.name, 'Закреплено ' + pins.length + ' из ' + c.pop) +
      effect +
      '<div class="stack">' +
      btn(
        'assign',
        pinned ? 'Освободить жителя' : 'Закрепить жителя',
        '',
        'primary',
        !eligible || (!pinned && pins.length >= c.pop)
      ) +
      btn('back', 'Назад') +
      '</div>'
    );
  }
  if (intent.kind === 'cancel') {
    const j = cityBy(intent.city).queue.find((j) => j.id === intent.job);
    return (
      heading('Очередь производства', j ? ITEMS[j.type].name : 'Проект завершён') +
      (j
        ? info('Снять проект с производства? Уже вложенный труд будет потерян.', true) +
          btn('remove', 'Снять проект', '', 'primary')
        : '') +
      ' ' +
      btn('back', 'Вернуться')
    );
  }
  if (intent.kind === 'move') {
    const u = unitBy(intent.unit),
      steps = pre.steps;
    allowed = !!steps;
    h =
      heading('Приказ отряду', ITEMS[u.type].name, 'Исходная земля ' + coords(u)) +
      (at
        ? steps
          ? info(
              'Цель ' +
                coords(at) +
                ' · шагов ' +
                steps.length +
                ' · прибытие через ' +
                duration(
                  (u.due && !u.rest ? Math.max(0, u.due - world.time) : world.step) +
                    (steps.length - 1) * world.step
                ) +
                '.' +
                (steps.some((p) => !seen.has(idOf(p)))
                  ? ' Путь проходит через неизвестную местность.'
                  : '')
            )
          : info(
              'В ' + coords(at) + ' нет доступного пути. Выберите другую клетку в радиусе 32 шагов.',
              true
            )
        : info('Выберите землю на карте или город из списка «Места». Пунктир покажет маршрут.'));
    if (at && steps) {
      const defender = unitAt(at),
        city = townAt(at);
      if (!visible.has(idOf(at))) h += info('Цель вне поля зрения. Состав гарнизона неизвестен.');
      else if (city && !mine(city) && city.structures?.includes('walls') && (city.wall ?? 12) > 0)
        h += info(
          'Сначала штурм стен. Прочность ' +
            (city.wall ?? 12) +
            ' → ' +
            Math.max(0, (city.wall ?? 12) - ITEMS[u.type].hit) +
            '. Отряд потеряет 2 здоровья и остановится перед городом.',
          u.hp <= 2
        );
      else if (defender && !mine(defender)) {
        const f = clash(
          u,
          defender,
          biome(at, world.seed),
          false,
          coastal(at, world.seed) || biome(u, world.seed) === 'water'
        );
        h += info(
          'Прогноз боя при текущих силах. Ваш отряд: ' +
            u.hp +
            ' → ' +
            f.attackerHP +
            ' здоровья. Защитник: ' +
            defender.hp +
            ' → ' +
            f.defenderHP +
            '. ' +
            (f.cover ? 'Лес или холмы усиливают ответный удар на 2. ' : '') +
            (!f.attackerHP
              ? 'Ваш отряд погибнет.'
              : f.defenderHP
                ? 'Защитник удержит землю.'
                : city
                  ? 'Ваш хирд займёт город.'
                  : 'Ваш отряд займёт землю.'),
          !f.attackerHP
        );
      } else if (city && !mine(city)) h += info('Город без гарнизона. Хирд займёт его по прибытии.');
    }
  } else if (intent.kind === 'district') {
    const c = cityBy(intent.city);
    allowed = at && pre.sites.has(idOf(at));
    h =
      heading('Размещение района', it.name, it.desc) +
      info('Числа на доступных землях показывают бонус соседства.');
    if (at && allowed) {
      const after = economy(
        { ...c, districts: [...c.districts, { ...at, type: intent.type }] },
        world.seed,
        c.rates.supply
      );
      const deltaText = (n) => (n >= 0 ? '+' : '') + n;
      h += info(
        'Земля ' +
          coords(at) +
          ' · соседство +' +
          pre.sites.get(idOf(at)) +
          '. Изменение дохода города за шаг с учётом занятых земель: пища ' +
          deltaText(after.food - c.rates.food) +
          ', труд ' +
          deltaText(after.work - c.rates.work) +
          '.'
      );
    } else if (at)
      h += info(siteReason(c, intent.type, at, world.seed, world.cities, world.villages), true);
  } else {
    allowed = true;
    h =
      heading(
        it.group === 'unit'
          ? 'Подготовка отряда'
          : it.group === 'project'
            ? 'Городской проект'
            : 'Здание в районе',
        it.name,
        it.desc
      ) +
      info(
        'Стоимость ' +
          it.cost +
          ' труда. Время производства при текущем приоритете · ' +
          duration((it.cost * world.step) / cityBy(intent.city).rates.work) +
          '.'
      );
  }
  return (
    h +
    '<div class="stack">' +
    btn(
      'confirm',
      intent.kind === 'move' ? 'Отдать приказ' : 'Добавить в очередь',
      '',
      'primary',
      !allowed
    ) +
    (it?.group === 'unit' && intent.kind === 'project'
      ? '<button data-strategy="purchase">Нанять сразу · ' +
        (intent.type === 'speaker' ? '24 веры' : it.cost * 4 + ' серебра') +
        '</button>'
      : '') +
    btn('back', 'Отмена') +
    '</div>'
  );
}
function render() {
  if (!world || !selection) return;
  const c = townAt(selection),
    u = unitAt(selection),
    v = villageAt(selection),
    pre = preview();
  const own = world.cities.filter(mine),
    army = world.units.filter(mine);
  setHtml(ui.realm, realmBar(world));
  if ($('#council').open) renderCouncil();
  $('#position').textContent = coords(intent?.at ?? selection);
  board.show({
    world,
    seen,
    visible,
    selected: selection,
    cursor: intent?.at,
    source: pre.source ?? (tab === 'city' ? c : null),
    radius: intent?.kind === 'staff' || (cityView === 'economy' && !intent) ? 2 : 3,
    sites: pre.sites ?? new Map(),
    route: pre.route ?? (u?.route?.length ? [u, ...u.route] : [])
  });
  let h = intent
    ? intentPanel(pre)
    : tab === 'unit' && u
      ? unitPanel(u)
      : tab === 'city' && c
        ? cityPanel(c)
        : tab === 'village' && v
          ? villagePanel(v)
          : tilePanel(selection);
  if (!army.length && !own.length)
    h =
      info('Дом потерял владения и отряды.') + btn('resettle', 'Основать новый дом', '', 'primary') + h;
  setHtml(ui.panel, h);
  setHtml($('#reports ol'), world.log.map((l) => '<li>' + l.text + '</li>').join(''));
  setHtml(
    ui.roster,
    [...own, ...army, ...world.villages, ...world.cities.filter((c) => !mine(c))]
      .map((o) =>
        btn(
          'jump',
          '<b>' + (o.name ?? ITEMS[o.type].name) + '</b> <small>' + coords(o) + '</small>',
          o.id
        )
      )
      .join('')
  );
}
function home() {
  const p = ownedHome();
  if (p) choose(p, null, true);
}
function action(name, v) {
  if (name === 'retry') {
    enter();
    return;
  }
  if (!world || posting) return;
  const c = townAt(selection),
    u = unitAt(selection);
  if (name === 'tab') {
    choose(selection, v);
    return;
  }
  if (name === 'future') {
    futureProjects = !futureProjects;
    render();
    return;
  }
  if (name === 'land') {
    intent = { kind: v, city: c.id };
    board.look(c);
    render();
    return;
  }
  if (name === 'landConfirm') {
    order({ action: intent.kind, city: intent.city, at: intent.at });
    return;
  }
  if (name === 'cityView') {
    cityView = v;
    render();
    return;
  }
  if (name === 'category') {
    category = v;
    render();
    return;
  }
  if (name === 'home') {
    home();
    return;
  }
  if (name === 'jump') {
    const p = cityBy(v) ?? unitBy(v) ?? world.villages.find((t) => t.id === v);
    ui.roster.hidden = true;
    if (!p) return;
    if (intent?.kind === 'move') {
      board.look(p);
      pick(p);
    } else choose(p, p.type ? 'unit' : null, true);
    return;
  }
  if (name === 'back') {
    intent = null;
    feedback();
    render();
    return;
  }
  if (name === 'staff') {
    intent = { kind: 'staff', city: c.id };
    board.look(c);
    render();
    return;
  }
  if (name === 'assign') {
    order({ action: 'assign', city: intent.city, at: intent.at });
    return;
  }
  if (name === 'project') {
    intent = { kind: ITEMS[v].group === 'district' ? 'district' : 'project', type: v, city: c.id };
    board.look(c);
    render();
    return;
  }
  if (name === 'explore') {
    const village = world.villages.find((t) => t.id === v);
    if (!village || !u) return;
    tab = 'unit';
    selection.unit = u.id;
    intent = { kind: 'move', unit: u.id, at: village };
    board.look(village);
    render();
    return;
  }
  if (name === 'move') {
    intent = { kind: 'move', unit: u.id };
    board.look(u);
    render();
    return;
  }
  if (name === 'remove') {
    order({ action: 'cancel', city: intent.city, job: intent.job });
    return;
  }
  if (name === 'confirm') {
    const o =
      intent.kind === 'move'
        ? { action: 'move', unit: intent.unit, at: intent.at }
        : { action: 'queue', type: intent.type, city: intent.city, at: intent.at };
    order(o);
    return;
  }
  if (name === 'cancel') {
    intent = { kind: 'cancel', city: c.id, job: v };
    render();
    return;
  }
  if (name === 'focus') {
    order({ action: name, city: c.id, focus: v });
    return;
  }
  if (['stop', 'rest', 'found'].includes(name)) {
    order({ action: name, unit: v }, () => {
      if (name === 'found') choose(selection, 'city');
    });
    return;
  }
  if (name === 'resettle') order({ action: name }, home);
}
function renderCouncil() {
  if (confirmNext) {
    $('#chapter-topic').parentElement.hidden = true;
    setHtml(
      $('#council-content'),
      '<h3>Перейти к следующей летописи?</h3><p>Итог этой партии останется в истории. Вы начнёте с новым городом на другой карте.</p><button data-strategy="nextChronicle">Начать новую партию</button> <button data-strategy="view" data-key="victory">Вернуться</button>'
    );
    return;
  }
  const box = councilBody(world, councilTab, seat, wholeTree);
  seat = box.city;
  $('#chapter').textContent = 'Летопись ' + world.council.number + ' · ' + ERAS[eraOf(world.council.e)];
  setHtml($('#council-tabs'), box.nav);
  setHtml($('#council-content'), box.content);
  const topics = [...$('#council-content').querySelectorAll('h3')];
  const jump = $('#chapter-topic');
  jump.parentElement.hidden = topics.length < 2;
  const labels = topics.map(h => h.textContent);
  const key = JSON.stringify(labels);
  if (jump.dataset.topics !== key) {
    jump.replaceChildren(new Option('Выберите тему',''), ...labels.map((label,i)=>new Option(label,i)));
    jump.dataset.topics = key;
  }
  jump.onchange = () => {
    if (!jump.value) return;
    const topic = topics[Number(jump.value)];
    topic.tabIndex = -1;
    topic.focus({preventScroll:true});
    topic.scrollIntoView({block:'start'});
    jump.value = '';
  };
}
function strategy(a, k) {
  if (!world || posting) return;
  if (a === 'view') {
    confirmNext = false;
    councilTab = k;
    wholeTree = false;
    renderCouncil();
    if (!$('#council').open) $('#council').showModal();
    $('#council-content').scrollTop = 0;
    feedback();
    return;
  }
  if (a === 'filter') {
    wholeTree = !wholeTree;
    renderCouncil();
    return;
  }
  if (a === 'seat') {
    seat = k;
    renderCouncil();
    return;
  }
  if (a === 'newConfirm') {
    confirmNext = true;
    renderCouncil();
    return;
  }
  if (a === 'nextChronicle') {
    order({ action: a }, () => {
      $('#council').close();
      confirmNext = false;
      seat = null;
      home();
    });
    return;
  }
  let o = { action: a, key: k, city: seat };
  if (a === 'study' || a === 'plan') o.track = councilTab;
  if (a === 'sell') [o.to, o.key] = k.split('|');
  if (a === 'purchase') {
    o.city = intent.city;
    o.type = intent.type;
  }
  if (a === 'rush') o.city = k;
  if (a === 'liberateConfirm') {
    intent = { kind: 'liberate', city: k };
    render();
    return;
  }
  if (a === 'liberate') o.city = k;
  if (['steal', 'sabotage'].includes(a)) o = { action: 'spy', key: a, to: k };
  if (['trade', 'envoy'].includes(a)) o.to = k;
  if (['improve', 'promote', 'refit', 'excavate'].includes(a)) o.unit = k;
  if (['shoot', 'shootCity', 'spread'].includes(a)) [o.unit, o.to] = k.split('|');
  if (a === 'recall') [o.city, o.to] = k.split('|');
  if (['war', 'offer', 'accept'].includes(a)) o = { action: 'relation', key: a, to: k };
  order(o, () => {
    if (a === 'plan' || a === 'study') $('#council-content').scrollTop = 0;
  });
}
$('#leave-council').onclick = () => $('#council').close();
document.addEventListener('click', (e) => {
  const s = e.target.closest('[data-strategy]');
  if (s) {
    strategy(s.dataset.strategy, s.dataset.key);
    return;
  }

  const b = e.target.closest('[data-action]');
  if (b) action(b.dataset.action, b.dataset.value);
});
$('#home').onclick = () => {
  if (world) home();
};
$('#in').onclick = () => board.zoom(1.22);
$('#out').onclick = () => board.zoom(1 / 1.22);
$('#help').onclick = () => $('#guide').showModal();
$('#close').onclick = () => $('#guide').close();
$('#roster').onclick = () => {
  ui.legend.hidden = true;
  ui.roster.hidden = !ui.roster.hidden;
};
$('#legend').onclick = () => {
  ui.roster.hidden = true;
  ui.legend.hidden = !ui.legend.hidden;
};
ui.legend.innerHTML =
  '<p>⌂ Город · ◇ Селение · ● Отряд</p><p>С — следопыты, Х — хирд, П — поселенцы</p><p>К — слобода, З — поля, Т — торжище</p><p>Контур города отмечает доступные земли для выбранного действия. Точка — работающий житель. Тёмная сетка — неизвестная земля.</p>';
ui.mode.onchange = () => {
  mode = ui.mode.value;
  localStorage.asgardMode = mode;
  const url = new URL(location);
  url.searchParams.set('mode', mode);
  history.replaceState(null, '', url);
  enter();
};
setInterval(refresh, 2000);
setInterval(() => {
  document
    .querySelectorAll('[data-until]')
    .forEach((t) => (t.textContent = duration(Number(t.dataset.until) - here())));
}, 250);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
enter();

installArchiveHelp(
  (key) => ITEMS[key]?.desc,
  (point) => {
    const rect = board.canvas.getBoundingClientRect();
    const p = board.cell({ x: point.x - rect.left, y: point.y - rect.top });
    if (!world || !p || !seen?.has(idOf(p)))
      return { name: 'Неизведанная земля', text: 'Отправьте отряд, чтобы разведать местность.' };
    const terrain = BIOMES[biome(p, world.seed)],
      info = [terrain.food + ' пищи и ' + terrain.work + ' труда при обработке.'];
    if (visible.has(idOf(p))) {
      const town = townAt(p),
        troop = unitAt(p);
      if (town) info.push('Город «' + town.name + '».');
      if (troop) info.push(ITEMS[troop.type].name + ' · ' + troop.hp + ' здоровья.');
    } else info.push('Верните землю в обзор, чтобы увидеть отряды.');
    return { name: terrain.name + ' · ' + coords(p), text: info.join(' ') };
  }
);

const drawerButton = document.getElementById('command-drawer');
drawerButton.onclick = () => {
  const expanded = drawerButton.getAttribute('aria-expanded') !== 'true';
  drawerButton.setAttribute('aria-expanded', String(expanded));
  drawerButton.textContent = expanded ? 'Скрыть приказы' : 'Приказы';
  document.body.classList.toggle('map-expanded', !expanded);
};
