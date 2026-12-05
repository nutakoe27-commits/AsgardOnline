import {
  league,
  enlist,
  advanceLeague,
  command,
  snapshotLeague,
  previewMove,
  trainingRealm,
  ranks,
  enhancers,
  founders,
  followers,
  nations
} from './league-engine.mjs';
import { HOUR, distance, col, row as latitude, valid } from './league-map.mjs';
import { rules as R } from './unciv-rules.mjs';
import {
  cityScreen,
  scienceScreen,
  drawTechLinks,
  drawPolicyLinks,
  institutions,
  empireScreen,
  codexLayout,
  codexPage,
  diplomacyScreen
} from './league-screens.mjs';
import { nextDecision, unitOrders, unitMark, tilePanel, stockBar } from './league-world.mjs';
import { Chart } from './league-board.mjs';
import { esc, titleOf, row, button, group, bar, fmt, policyPanel } from './league-council.mjs';
const $ = (id) => document.getElementById(id),
  dlg = $('sheet'),
  practice =
    document.documentElement.dataset.training === 'true' ||
    location.protocol === 'file:' ||
    new URLSearchParams(location.search).has('training'),
  scenario =
    new URLSearchParams(location.search).get('training') ||
    (document.documentElement.dataset.training ? 'realm' : 'landing'),
  trainingKey = 'asgard.training.league.1.' + (scenario === 'realm' ? 'realm' : 'landing');
let bookType = 'tech',
  bookEntry = null,
  bookQuery = '',
  empireTab = 'cities',
  diplomacyTab = 'talk',
  tradeGood = null;
const houseNames = new Map();
let moreOrders = false,
  preview = null,
  previewToken = 0,
  cityPlot = null,
  techChoice = null,
  policyChoice = null,
  cityTab = 'land';
let saved = null,
  s = null,
  selected = null,
  unit = null,
  target = null,
  center = null,
  modal = '',
  modalId = null,
  rankPage = 1,
  rankSeason = 0,
  pending = false,
  rankToken = 0,
  pollToken = 0,
  panTimer = null;
const requestId = () =>
  globalThis.crypto?.randomUUID?.() || String(Date.now()) + '-' + Math.random().toString(36).slice(2);
const chart = new Chart($('map'), select, (k) => {
  if (center === k) return;
  center = k;
  clearTimeout(panTimer);
  panTimer = setTimeout(() => {
    if (s?.me && !pending) refresh();
  }, 220);
});
function toast(msg) {
  const out = dlg.open ? $('sheet-feedback') : $('toast');
  out.textContent = msg;
  out.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    out.hidden = true;
  }, 3000);
}
function left(ms) {
  const m = Math.max(0, Math.ceil(ms / 60000));
  return m >= 1440
    ? Math.floor(m / 1440) + ' д ' + Math.floor((m % 1440) / 60) + ' ч'
    : m >= 60
      ? Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин'
      : m + ' мин';
}
function dates(ms) {
  return (
    new Date(ms).toLocaleString('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC'
    }) + ' UTC'
  );
}
async function api(path, method = 'GET', body) {
  const res = await fetch('/api/season/' + path, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
    body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
    cache: 'no-store'
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Связь с миром прервалась.');
  return data;
}
function savePractice() {
  try {
    localStorage.setItem(trainingKey, JSON.stringify(saved));
  } catch {
    toast('Браузер не сохранил тренировку. До закрытия вкладки можно продолжать игру.');
  }
}
function simNow() {
  return saved.at + (Date.now() - saved.wall) * 60;
}
function viewRadius() {
  const map = $('map');
  return Math.ceil(map.clientWidth / (chart.z * 3.46) + map.clientHeight / (chart.z * 3) + 2);
}
function practiceView() {
  advanceLeague(saved.w, simNow());
  return snapshotLeague(saved.w, 'practice', center, viewRadius());
}
async function refresh(session = false) {
  const generation = ++pollToken;
  try {
    const state = practice
      ? practiceView()
      : await api(
          (session ? 'session' : 'state') +
            ('?radius=' + viewRadius() + (valid(center) ? '&center=' + center : '')),
          session ? 'POST' : 'GET'
        );
    if (generation !== pollToken) return;
    const old = s;
    s = state;
    if (old && old.season.number !== s.season.number) {
      selected = null;
      unit = null;
      target = null;
      modal = '';
      dlg.close();
      toast('Открыт новый сезон');
    }
    if (!old?.me && s.me) {
      const k = s.me.cities[0]?.k ?? s.me.units[0]?.k ?? s.me.home;
      selected = k;
      unit = s.me.cities.length ? null : s.me.units[0]?.id;
      chart.go(k);
    }
    $('connection').textContent = practice ? 'Локальная тренировка' : 'Мир на связи';
    const modalChanged =
      dlg.open &&
      s.me &&
      ['city', 'science', 'policy', 'empire'].includes(modal) &&
      (old?.me?.gold !== s.me.gold ||
        old?.me?.science !== s.me.science ||
        old?.me?.units.length !== s.me.units.length);
    render(
      modalChanged ||
        !old ||
        session ||
        old?.season.waiting !== s.season.waiting ||
        (old?.season.count < s.season.limit && s.season.count >= s.season.limit)
    );
  } catch (e) {
    if (generation !== pollToken) return;
    $('connection').textContent = e.message;
    if (session) {
      $('lobby-panel').innerHTML =
        '<p>' + esc(e.message) + '</p>' + button('Подключиться снова', 'retry', {}, 'primary wide');
    }
  }
}
async function destination(k) {
  const token = ++previewToken,
    { kind, id } = target;
  preview = null;
  if (kind === 'move' || kind === 'shot') {
    try {
      const plan = practice
        ? previewMove(saved.w, 'practice', id, k, kind)
        : await api('preview?id=' + id + '&k=' + k + '&kind=' + kind);
      if (token !== previewToken || !target) return;
      preview = { ...plan, k };
    } catch (e) {
      if (token === previewToken) {
        toast(e.message);
        if (kind === 'move') {
          selected = k;
          target = null;
        }
      }
      render();
      return;
    }
  } else preview = { k, path: [], message: col(k) + ' / ' + latitude(k) };
  chart.focus = k;
  render();
}
function select(k, banner = false) {
  if (!s?.me) return;
  if (target) {
    destination(k);
    return;
  }
  const c = s.me.cities.find((c) => c.k === k),
    stack = s.me.units.filter((u) => u.k === k);
  if (c && (banner || !stack.length || (!unit && selected === k))) {
    selected = k;
    unit = null;
    cityPlot = k;
    open('city', k);
    render();
    return;
  }
  const u = s.me.units.find((v) => v.id === unit);
  if (u && !u.due && !stack.length && !c && distance(u.k, k) <= 18) {
    target = { kind: 'move', id: u.id };
    destination(k);
    return;
  }
  selected = k;
  chart.focus = k;
  unit = stack[0]?.id ?? null;
  moreOrders = false;
  render();
}
function fly(k, id = null) {
  selected = k;
  unit = id;
  target = null;
  preview = null;
  ++previewToken;
  moreOrders = false;
  chart.go(k);
  render();
}
function primary(text, act, args = {}) {
  return button(text, act, args, 'primary wide');
}
function home() {
  if (!s?.me) return;
  const h = s.me;
  fly(h.cities[0]?.k ?? h.units[0]?.k ?? h.home, h.cities.length ? null : h.units[0]?.id);
}
function render(updateDialog = false) {
  const h = s.me,
    world = s.season;
  chart.unit = unit;
  chart.focus = preview?.k ?? selected ?? chart.focus;
  chart.update(s);
  $('chart').textContent = practice
    ? 'Учебный атлас'
    : 'Атлас · сезон ' + String(world.number).padStart(2, '0');
  $('position').textContent = valid(selected)
    ? 'Гекс ' + col(selected) + ' / ' + latitude(selected)
    : 'Северные земли';
  $('clock').textContent = practice
    ? 'Тренировка · 5 секунд на гекс'
    : world.waiting
      ? 'До старта · ' + left(world.start - world.now)
      : 'До конца · ' + left(world.end - world.now);
  $('counter').textContent = practice ? '×60' : world.count + ' / ' + world.limit;
  document.body.classList.toggle('in-lobby', !h);
  $('training-clock').hidden = !practice || !h;
  $('realm-title').textContent = h?.name || 'Асгард';
  $('currency').innerHTML = h ? stockBar(h) : '<span>Северный атлас</span>';
  if (!h) {
    $('eyebrow').textContent = practice
      ? 'Учебный мир'
      : 'Сезон ' + String(world.number).padStart(2, '0');
    $('lobby-title').textContent = 'Северные земли';
    if (!document.getElementById('house-name') || updateDialog) {
      const full = world.count >= world.limit;
      $('lobby-panel').innerHTML =
        '<p>Высадите поселенца, заложите город и приведите свой дом к первому месту по очкам.</p>' +
        row('Начало сезона', dates(world.start)) +
        row('Общий финиш', dates(world.end)) +
        row('Место в мире', world.count + ' из ' + world.limit) +
        group(
          'Ваш дом',
          world.waiting
            ? '<p>Вход откроется в ' + dates(world.start) + '. До старта доступна тренировка.</p>'
            : full
              ? '<p>Все места заняты. Таблица домов открыта для наблюдателей.</p>' +
                button('Смотреть рейтинг', 'ranking', {}, 'wide')
              : '<label for="house-name">Название дома</label><input id="house-name" maxlength="32" placeholder="Например, Дом Ясеня" autocomplete="off"><label for="nation">Народ</label><select id="nation">' +
                nations
                  .map((n) => '<option value="' + n + '">' + esc(titleOf(n)) + '</option>')
                  .join('') +
                '</select>' +
                primary('Войти в сезон', 'join')
        ) +
        button('Открыть учебную державу', 'training', { scenario: 'realm' }, 'wide') +
        button('Вернуться в свой дом по ключу', 'access', {}, 'wide');
    }
    return;
  }
  const t = s.tiles.find((v) => v.k === selected),
    city = h.cities.find((c) => c.k === selected),
    stack = h.units.filter((u) => u.k === selected),
    u = h.units.find((v) => v.id === unit);
  const decision = nextDecision(h, unit);
  $('next-action').querySelector('span').textContent = decision.text;
  $('next-action').classList.toggle('quiet', decision.kind === 'events');
  $('research-name').textContent = h.target ? titleOf(h.target) : 'Выбрать исследование';
  $('research-line').style.setProperty(
    '--fill',
    Math.min(100, h.target ? (h.science / R.tech[h.target].cost) * 100 : 0) + '%'
  );
  $('last-event').textContent = h.log[0] || 'События';
  $('title').textContent = u ? titleOf(u.type) : city?.name || 'Выберите отряд';
  $('unit-icon').textContent = u ? unitMark(u.type) : city ? '♜' : '⌖';
  $('selection').hidden = !u && !city;
  const options = u
    ? unitOrders(h, u, t)
    : city
      ? [
          primary('Управлять городом', 'city', { id: city.k }),
          button('Обстрелять гекс', 'target', { kind: 'bombard', id: city.k })
        ]
      : [];
  $('panel').innerHTML = target
    ? ''
    : options.slice(0, moreOrders ? options.length : 3).join('') +
      (options.length > 3 ? button(moreOrders ? 'Свернуть' : 'Ещё приказы', 'more') : '');
  $('unit-status').innerHTML = u
    ? '<span>♥ ' +
      u.hp +
      '</span><span>⚔ ' +
      (R.units[u.type].strength || '—') +
      '</span><span>✶ ' +
      u.xp +
      ' ОП</span>' +
      (u.due ? '<span>◷ ' + left(u.due - world.now) + '</span>' : '')
    : city
      ? '<span>♟ ' +
        city.pop +
        '</span><span>' +
        esc(city.queue.length ? titleOf(city.queue[0]) : 'Свободное производство') +
        '</span>'
      : '';
  $('stack-switch').innerHTML =
    (city && stack.length ? button('Город', 'pickCity', { k: city.k }, u ? '' : 'active') : '') +
    (city || stack.length > 1
      ? stack
          .map((v) => button(titleOf(v.type), 'pickUnit', { id: v.id }, v.id === unit ? 'active' : ''))
          .join('')
      : '');
  $('tile-name').textContent = t
    ? (t.c?.name || titleOf(t.g)) + (t.n ? ' · ' + titleOf(t.n) : '')
    : 'Неизведанная земля';
  $('tile-symbol').textContent = t?.c ? '♜' : t?.g === 'Forest' ? '♠' : '⬡';
  $('target-panel').hidden = !target;
  chart.planned = preview?.path;
  if (target) {
    const captions = {
      move: 'Маршрут отряда',
      shot: 'Дальний бой',
      bombard: 'Обстрел города',
      land: 'Расширить границу',
      citizen: 'Назначить горожанина',
      patron: 'Покровительство',
      spread: 'Распространить веру'
    };
    $('target-panel').innerHTML =
      '<strong>' +
      esc(captions[target.kind]) +
      '</strong>' +
      (preview
        ? '<p>' +
          esc(
            practice && preview.ms
              ? preview.message.replace(/\d+ мин/, Math.ceil(preview.ms / 60000) + ' с')
              : preview.message
          ) +
          '</p>' +
          (preview.battle
            ? '<div class="combat-odds"><span>⚔ ' +
              preview.battle.attack +
              '</span><b>против</b><span>⛨ ' +
              preview.battle.defend +
              '</span></div>'
            : '') +
          button(
            preview.combat ? 'Атаковать' : target.kind === 'move' ? 'Отправить отряд' : 'Подтвердить',
            'confirmTarget',
            {},
            'primary'
          )
        : '<p>Выберите гекс на карте</p>') +
      ' ' +
      button('Отмена', 'cancelTarget');
  }
  if (
    updateDialog &&
    dlg.open &&
    ['city', 'science', 'policy', 'faith', 'empire', 'diplo'].includes(modal)
  )
    open(modal, modalId);
}
async function send(body) {
  if (pending || !s) return;
  pending = true;
  ++pollToken;
  const input = { ...body, request: requestId(), season: s.season.number, radius: viewRadius(), center };
  try {
    if (practice) {
      advanceLeague(saved.w, simNow());
      command(saved.w, saved.w.houses[0], body);
      savePractice();
      s = practiceView();
    } else {
      try {
        s = await api('order', 'POST', input);
      } catch (e) {
        if (!(e instanceof TypeError)) throw e;
        s = await api('order', 'POST', input);
      }
    }
    if (body.action === 'join') {
      const u = s.me.units[0];
      selected = u.k;
      unit = u.id;
      chart.go(u.k);
    }
    if (body.action === 'found') {
      unit = null;
      selected = s.me.cities.at(-1).k;
      chart.go(selected);
    }
    if (!s.me.units.some((u) => u.id === unit)) unit = null;
    render(true);
    toast(
      body.action === 'found'
        ? 'Город основан'
        : body.action === 'join'
          ? 'Ваш дом вступил в сезон'
          : 'Приказ принят'
    );
  } catch (e) {
    toast(e.message);
    await refresh();
  } finally {
    pending = false;
  }
}
function sheet(kind, title, kicker, html) {
  modal = kind;
  dlg.dataset.view = kind;
  dlg.classList.toggle(
    'game-screen',
    ['city', 'science', 'policy', 'faith', 'empire', 'diplo', 'book', 'ranking'].includes(kind)
  );
  $('sheet-title').textContent = title;
  $('sheet-kicker').textContent = kicker;
  $('sheet-body').innerHTML = html;
  $('sheet-feedback').hidden = true;
  if (!dlg.open) dlg.showModal();
}
async function open(kind, id = null) {
  modalId = id;
  const h = s?.me;
  if (kind === 'menu') {
    sheet(
      'menu',
      'Асгард',
      'Северные земли',
      '<div class="menu-list">' +
        (h ? button('Обзор державы', 'empire') : '') +
        button('Рейтинг сезона', 'ranking') +
        button('Цивилопедия', 'book') +
        button('Учебная держава', 'training', { scenario: 'realm' }) +
        button('Новая высадка', 'training', { scenario: '1' }) +
        button(practice ? 'В сетевой сезон' : 'Тренировка', 'mode') +
        '<a href="/chronicles">Летописи</a></div>'
    );
    return;
  }
  if (kind === 'events' && h) {
    sheet(
      'events',
      'Уведомления',
      h.name,
      h.log.map((n) => '<div class="entry">' + esc(n) + '</div>').join('') || '<p>Новых событий нет.</p>'
    );
    return;
  }
  if (kind === 'tile' && h) {
    const t = s.tiles.find((v) => v.k === selected);
    sheet(
      'tile',
      t?.c?.name || titleOf(t?.g || 'Гекс'),
      col(selected) + ' / ' + latitude(selected),
      tilePanel(h, t)
    );
    return;
  }
  if (kind === 'ranking') {
    const token = ++rankToken;
    sheet(
      kind,
      'Рейтинг домов',
      rankSeason ? 'Архив сезона' : 'Мировой сезон',
      '<p>Загрузка таблицы…</p>'
    );
    try {
      const result = practice
        ? { rows: ranks(saved.w), page: 1, pages: 1, season: s.season }
        : await api('ranking?page=' + rankPage + '&season=' + rankSeason);
      if (token !== rankToken || modal !== kind || !dlg.open) return;
      result.rows.forEach((r) => houseNames.set(r.seat, r.name));
      const n = result.season.number;
      $('sheet-body').innerHTML =
        row('Сезон ' + n, result.final ? 'Завершён · итог' : dates(result.season.end)) +
        (result.final && result.winners?.length
          ? row(
              result.winners.length === 1 ? 'Победитель' : 'Первое место делят',
              result.winners
                .slice(0, 4)
                .map((r) => r.name)
                .join(', ') + (result.winners.length > 4 ? ' и ещё ' + (result.winners.length - 4) : '')
            )
          : '') +
        '<table class="table"><thead><tr><th>Место</th><th>Дом</th><th>Очки</th></tr></thead><tbody>' +
        result.rows
          .map(
            (v) =>
              '<tr><td>' +
              v.rank +
              '</td><td>' +
              (h && v.seat !== h.seat && !result.final
                ? button(v.name, 'diplo', { id: v.seat })
                : esc(v.name)) +
              '</td><td>' +
              v.total +
              '</td></tr>'
          )
          .join('') +
        '</tbody></table>' +
        (!result.rows.length ? '<p>Пока никто не вступил.</p>' : '') +
        '<div class="line-buttons">' +
        (result.page > 1 ? button('←', 'page', { n: result.page - 1 }) : '') +
        row('Страница', result.page + ' / ' + result.pages) +
        (result.page < result.pages ? button('→', 'page', { n: result.page + 1 }) : '') +
        '</div>' +
        (n > 1 ? button('Сезон ' + (n - 1), 'archive', { n: n - 1 }) : '') +
        (rankSeason ? button('Действующий сезон', 'archive', { n: 0 }) : '');
    } catch (e) {
      $('sheet-body').textContent = e.message;
    }
    return;
  }
  if (kind === 'access') {
    sheet(
      'access',
      'Ключ дома',
      'Вход с другого устройства',
      (h
        ? '<p>Новый ключ даёт доступ к вашему дому в другом браузере и заменяет прежний ключ.</p>' +
          button('Выпустить новый ключ', 'issueKey', {}, 'wide')
        : '') +
        '<label for="recovery-key">Сохранённый ключ</label><input id="recovery-key" type="password" autocomplete="off">' +
        button('Войти по ключу', 'restoreHome', {}, 'wide')
    );
    return;
  }
  if (kind === 'book') {
    sheet('book', 'Цивилопедия', 'Правила мира', codexLayout(bookType));
    $('index-search').value = bookQuery;
    $('index-search').oninput = () => {
      bookQuery = $('index-search').value;
      bookEntry = null;
      drawBook();
    };
    drawBook();
    return;
  }
  if (!h) {
    toast('Сначала войдите в сезон или откройте тренировку');
    return;
  }
  if (kind === 'city') {
    const c = h.cities.find((c) => c.k === id);
    if (!c) {
      dlg.close();
      return;
    }
    if (!dlg.open || modal !== 'city' || cityPlot === null || distance(cityPlot, c.k) > 3) {
      cityPlot = c.k;
      cityTab = c.queue.length ? 'land' : 'queue';
    }
    const oldScroll = document.querySelector('.city-construction')?.scrollTop || 0;
    sheet('city', c.name, 'Управление городом', cityScreen(s, c, cityPlot, cityTab));
    document.querySelector('.city-construction').scrollTop = oldScroll;
    return;
  }
  if (kind === 'science') {
    const old = dlg.open && modal === kind ? document.querySelector('.tree-scroll') : null,
      pos = old ? [old.scrollLeft, old.scrollTop] : null;
    if (!old) techChoice = h.target || h.research[0] || h.tech.at(-1);
    sheet(kind, 'Древо технологий', 'Наука · ' + fmt(h.science), scienceScreen(h, techChoice));
    drawTechLinks($('tech-links'), h);
    if (pos) document.querySelector('.tree-scroll').scrollTo(...pos);
    else
      document
        .querySelector('.tree-node.selected')
        ?.scrollIntoView({ block: 'nearest', inline: 'center' });
    return;
  }
  if (kind === 'policy') {
    sheet(kind, 'Общественные институты', 'Культура · ' + fmt(h.culture), institutions(h, policyChoice));
    drawPolicyLinks();
    return;
  }
  if (kind === 'faith')
    sheet(
      kind,
      'Религия',
      'Вера · ' + fmt(h.faith),
      policyPanel(h) +
        (h.creed
          ? group(
              'Религия',
              row('Название', h.creed.name) +
                (h.creed.enhancer
                  ? row('Усиление', titleOf(h.creed.enhancer))
                  : '<label for="enhancer">Усиление религии</label><select id="enhancer">' +
                    enhancers
                      .map((n) => '<option value="' + n + '">' + esc(titleOf(n)) + '</option>')
                      .join('') +
                    '</select>' +
                    button('Усилить · 150 веры', 'enhance', {}, 'wide')) +
                row('Верования', [h.creed.founder, h.creed.follower].map(titleOf).join(' · '))
            )
          : h.religion && h.cities.length
            ? group(
                'Основать религию',
                '<label for="faith-name">Название веры</label><input id="faith-name" maxlength="32"><label for="founder">Верование основателя</label><select id="founder">' +
                  founders
                    .map((n) => '<option value="' + n + '">' + esc(titleOf(n)) + '</option>')
                    .join('') +
                  '</select><label for="follower">Верование последователей</label><select id="follower">' +
                  followers
                    .map((n) => '<option value="' + n + '">' + esc(titleOf(n)) + '</option>')
                    .join('') +
                  '</select>' +
                  button('Основать · 100 веры', 'religion', { id: h.cities[0].k }, 'wide')
              )
            : '')
    );
  else if (kind === 'empire')
    sheet(
      'empire',
      'Обзор державы',
      h.name + ' · ' + titleOf(h.nation),
      empireScreen(h, empireTab, practice)
    );
  else if (kind === 'diplo') {
    const name = houseNames.get(id) || 'Дом №' + id;
    sheet('diplo', name, 'Дипломатия', diplomacyScreen(h, id, name, diplomacyTab, tradeGood));
  }
}
function drawBook() {
  const d = codexPage(bookType, bookQuery, bookEntry);
  $('index-results').innerHTML = d.list;
  $('article').innerHTML = d.article;
}
function nextOrder() {
  const d = nextDecision(s.me, unit);
  if (d.kind === 'city') {
    cityPlot = d.id;
    fly(d.id);
    return open('city', d.id);
  }
  if (d.kind === 'settler' || d.kind === 'unit') {
    const u = s.me.units.find((v) => v.id === d.id);
    fly(u.k, u.id);
    if (d.kind === 'settler') openFound(u.id);
    return;
  }
  open(d.kind);
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const a = JSON.parse(el.dataset.args),
    kind = el.dataset.act;
  if (kind === 'issueKey') {
    api('recovery', 'POST', {})
      .then((v) => {
        sheet(
          'access',
          'Сохраните ключ',
          'Доступ к дому',
          '<p>Скопируйте ключ в менеджер паролей. Войти по нему сможет владелец ключа.</p><input id="issued-key" readonly>'
        );
        $('issued-key').value = v.key;
        $('issued-key').select();
      })
      .catch((e) => toast(e.message));
    return;
  }
  if (kind === 'restoreHome') {
    api('restore', 'POST', { key: $('recovery-key').value.trim() })
      .then(() => location.reload())
      .catch((e) => toast(e.message));
    return;
  }
  if (kind === 'mode') {
    location.assign(
      location.protocol === 'file:' || document.documentElement.dataset.training
        ? 'https://attackdefence.online/'
        : practice
          ? '/'
          : '/?training=1'
    );
    return;
  }
  if (kind === 'more') {
    moreOrders = !moreOrders;
    render();
    return;
  }
  if (kind === 'confirmTarget' && preview && target) {
    const actions = {
      move: 'move',
      shot: 'attack',
      land: 'buyLand',
      citizen: 'citizen',
      bombard: 'bombard',
      spread: 'spread',
      patron: 'patron'
    };
    const body = { action: actions[target.kind], id: target.id, k: preview.k };
    preview = null;
    target = null;
    ++previewToken;
    render();
    send(body);
    return;
  }
  if (kind === 'order') return send(a);
  if (kind === 'bookTab' || kind === 'bookLink') {
    bookType = a.type || 'tech';
    bookQuery = '';
    bookEntry = a.name || null;
    return open('book');
  }
  if (kind === 'article') {
    bookEntry = a.name;
    return drawBook();
  }
  if (kind === 'empireTab') {
    empireTab = a.tab;
    return open('empire');
  }
  if (kind === 'diplomacyTab') {
    diplomacyTab = a.tab;
    return open('diplo', modalId);
  }
  if (kind === 'offerGood') {
    tradeGood = a.name;
    return open('diplo', modalId);
  }
  if (kind === 'offerSend') {
    return send({
      action: 'trade',
      seat: a.seat,
      name: tradeGood,
      price: Number($('trade-price').value)
    });
  }
  if (kind === 'diplo') {
    diplomacyTab = 'talk';
    tradeGood = null;
  }
  if (kind === 'techPick') {
    techChoice = a.name;
    return open('science');
  }
  if (kind === 'policyPick') {
    policyChoice = a.name;
    return open('policy');
  }
  if (kind === 'cityPlot') {
    cityPlot = a.k;
    return open('city', a.id);
  }
  if (kind === 'cityTab') {
    cityTab = a.tab;
    return open('city', modalId);
  }
  if (kind === 'cycleCity') {
    const cities = s.me.cities,
      index = cities.findIndex((c) => c.k === modalId);
    const c = cities[(index + a.d + cities.length) % cities.length];
    cityPlot = c.k;
    fly(c.k);
    return open('city', c.k);
  }
  if (kind === 'retry') return refresh(true);
  if (kind === 'enhance') return send({ action: 'enhance', name: $('enhancer').value });
  if (kind === 'religion')
    return send({
      action: 'religion',
      id: a.id,
      label: $('faith-name').value,
      name: $('founder').value,
      follower: $('follower').value
    });
  if (kind === 'join')
    return send({ action: 'join', name: $('house-name')?.value, nation: $('nation')?.value });
  if (kind === 'found') return openFound(a.id);
  if (kind === 'confirmFound') {
    const name = $('city-name').value;
    dlg.close();
    return send({ action: 'found', id: a.id, name });
  }
  if (kind === 'training') {
    if (document.documentElement.dataset.training || location.protocol === 'file:') {
      const dest = new URL(location);
      dest.searchParams.set('training', a.scenario || '1');
      location.assign(dest.href);
    } else location.assign('/?training=' + (a.scenario || '1'));
    return;
  }
  if (kind === 'skip') {
    saved.at = simNow() + a.hours * HOUR;
    saved.wall = Date.now();
    if (saved.at >= saved.w.end) saved.at = saved.w.end;
    savePractice();
    refresh(true);
    return;
  }
  if (kind === 'target') {
    dlg.close();
    target = a;
    preview = null;
    ++previewToken;
    render();
    $('map').focus({ preventScroll: true });
    $('map').scrollIntoView({ block: 'nearest' });
    return;
  }
  if (kind === 'cancelTarget') {
    preview = null;
    ++previewToken;
    target = null;
    render();
    return;
  }
  if (kind === 'next') return nextOrder();
  if (kind === 'unit' || kind === 'pickUnit') {
    const u = s.me.units.find((v) => v.id === a.id);
    dlg.close();
    fly(u.k, u.id);
    return;
  }
  if (kind === 'pickCity') {
    unit = null;
    render();
    return;
  }
  if (kind === 'page') {
    rankPage = a.n;
    return open('ranking');
  }
  if (kind === 'archive') {
    rankSeason = a.n;
    rankPage = 1;
    return open('ranking');
  }
  open(kind, a.id);
});
function openFound(id) {
  sheet(
    'found',
    'Основать город',
    'Поселенец',
    '<label for="city-name">Название</label><input id="city-name" maxlength="26" value="Гард ' +
      (s.me.cities.length + 1) +
      '">' +
      primary('Заложить город', 'confirmFound', { id })
  );
  $('city-name').select();
}
for (const [id, kind] of [
  ['menu', 'menu'],
  ['research-open', 'science'],
  ['policies', 'policy'],
  ['faith', 'faith'],
  ['events', 'events'],
  ['empire', 'empire'],
  ['ranking', 'ranking'],
  ['tile-info', 'tile']
])
  $(id).onclick = () => open(kind);
$('next-action').onclick = nextOrder;
for (const [id, delta] of [
  ['prev-unit', -1],
  ['next-unit', 1]
])
  $(id).onclick = () => {
    const all = s.me.units;
    if (!all.length) return home();
    const index = all.findIndex((u) => u.id === unit),
      u = all[(index + delta + all.length) % all.length];
    fly(u.k, u.id);
  };
$('close').onclick = () => dlg.close();
dlg.onclose = () => {
  modal = '';
  modalId = null;
};
dlg.onclick = (e) => {
  if (e.target === dlg) {
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dlg.close();
  }
};
$('mini-scale').onclick = () => {
  chart.overviewWorld = !chart.overviewWorld;
  $('mini').hidden = false;
  $('mini-toggle').setAttribute('aria-expanded', 'true');
  $('mini-scale').setAttribute('aria-pressed', String(chart.overviewWorld));
  chart.draw();
};
$('mini-toggle').onclick = () => {
  const mini = $('mini');
  mini.hidden = !mini.hidden;
  $('mini-toggle').setAttribute('aria-expanded', String(!mini.hidden));
  chart.draw();
};
$('layers').onclick = () => {
  chart.yields = !chart.yields;
  $('layers').setAttribute('aria-pressed', String(chart.yields));
  chart.draw();
};
$('home').onclick = home;
$('in').onclick = () => chart.zoom(1.2);
$('out').onclick = () => chart.zoom(1 / 1.2);
if (practice) {
  try {
    saved = JSON.parse(localStorage.getItem(trainingKey));
  } catch {}
  if (!saved?.w || simNow() >= saved.w.end) {
    const now = Date.now();
    saved = { w: scenario === 'realm' ? trainingRealm(now) : league(now, 1, 481), at: now, wall: now };
    if (!saved.w.houses.length) enlist(saved.w, 'practice', 'Дом Ясеня');
    savePractice();
  }
}
await refresh(true);
setInterval(
  () => {
    if (!pending && !document.hidden && (!s || s.me || !dlg.open)) refresh();
  },
  practice ? 1800 : 12000
);
