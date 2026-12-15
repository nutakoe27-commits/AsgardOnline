import { beginSoundAction, sound } from './game-audio.mjs';
import { settingsPanel } from './settings.mjs';
import { boosterPanel, leaderboard, leagueTabs, profilePanel, realDuration } from './menu-panels.mjs';
const $ = (id) => document.getElementById(id);
const pages = {
  worlds: ['Миры Асгарда', 'Новый сезон в Мидгарде и классические партии.'],
  friends: ['Игра с друзьями', 'Собери от двух до шести участников по приглашению.'],
  archive: ['Архив лиг','Итоговые таблицы завершённых публичных сезонов.'],
  honour: ['Зал славы', 'Десять сильнейших домов каждой лиги по очкам текущего сезона.'],
  profile: ['Мой профиль', 'Владения, достижения и результаты твоего аккаунта.'],
  boosters: ['Усиления', 'Ежедневные припасы, задания и помощь при поздней высадке.'],
  settings: ['Настройки', 'Выбор сохраняется на этом устройстве.']
};
function currentTab() {
  const params = new URLSearchParams(location.search);
  if (params.has('invite') || params.has('room')) return 'friends';
  if (params.has('world')) return 'profile';
  const id = location.hash.slice(1);
  return Object.hasOwn(pages, id) ? id : 'home';
}
const params = () => new URLSearchParams(location.search);
let tab = currentTab(),
  activeUrl = location.href,
  roomId = params().get('room');
let archiveData, archivePage=0, archiveWorld=null, archiveSeason=null;
let league = 'classic',
  profile,
  chronicles,
  midgardLeaders,
  leaders,
  extraVersion = 0,
  supplyWorld = params().get('league') || 'classic';
let auth = 'login',
  data,
  busy = false,
  revision = 0;
const escape = (text) =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const kingdomId = 'kingdom-midgard';
const play = (id) => id === kingdomId ?
  (data?.midgardRetired ? '/#worlds/open' : '/kingdom?mode=shared') : '/play?world=' + encodeURIComponent(id);
const date = (ms) =>
  new Date(ms).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
const plural = (n) => [1,2,3].includes(n) ? (n===1?'1 час':n+' часа') : realDuration(n*3600000);
const status = { waiting: 'Сбор игроков', playing: 'Идёт матч', finished: 'Матч завершён' };
async function api(path, body) {
  const res = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || 'Сервер временно недоступен.');
  if (body && path !== 'account/visit')
    sound(path.startsWith('season/claim-task') ? 'reward' : 'accept');
  return result;
}
function message(text = '') {
  $('feedback').textContent = text;
  $('feedback').hidden = !text;
}
function authForm() {
  const signup = auth === 'register';
  return (
    '<h2>' +
    (signup ? 'Регистрация' : 'Вход в Асгард') +
    '</h2><form class="form" id="auth-form">' +
    '<label>Имя игрока<input name="name" autocomplete="username" minlength="3" maxlength="32" required></label>' +
    '<label>Пароль<input type="password" name="password" autocomplete="' +
    (signup ? 'new-password' : 'current-password') +
    '" minlength="8" maxlength="128" required></label>' +
    (signup
      ? '<p class="hint">Имя от 3 до 32 символов, пароль от 8. Дом из этого браузера будет привязан к аккаунту.</p><details><summary>Перенести дом с другого устройства</summary><label>Прежний ключ дома<input name="key" type="password" maxlength="32" autocomplete="off"></label></details>'
      : '') +
    '<div class="tools"><button class="primary">' +
    (signup ? 'Зарегистрироваться' : 'Войти') +
    '</button><button type="button" class="atlas-action" data-auth="' +
    (signup ? 'login' : 'register') +
    '">' +
    (signup ? 'Уже есть аккаунт' : 'Создать аккаунт') +
    '</button></div></form>'
  );
}
function serverRules(rules) {
  if (!rules) return '';
  const labels = {
    production: 'Производство',
    food: 'Пища',
    science: 'Наука',
    damage: 'Урон',
    reload: 'Перезарядка',
    hurry: 'Срочное производство',
  };
  const values = Object.entries(labels)
    .filter(([key]) => rules[key] != null && rules[key] !== 100)
    .map(([key, title]) => title + ' · ' + Number(rules[key]) + ' %');
  if (rules.admissions === 0) values.push('Приём новых домов закрыт');
  if (rules.orders === 0) values.push('Приказы приостановлены');
  return values.length
    ? '<details><summary>Особые правила</summary><ul>' +
        values.map((value) => '<li>' + value + '</li>').join('') +
        '</ul></details>'
    : '';
}
function worldCards(list) {
  return (
    '<div class="grid">' +
    list
      .map(
        (w) =>
          '<article class="card ' +
          (w.speed > 1 ? 'fast' : '') +
          '"><div class="card-head"><h3>' +
          escape(w.title) +
          '</h3><span class="speed">×' +
          w.speed +
          '</span></div>' +
          '<dl class="stats"><dt>Длительность сезона</dt><dd>' +
          realDuration(w.end - w.start) +
          '</dd><dt>Время одного перехода</dt><dd>' +
          realDuration(300000 / w.speed) +
          '</dd><dt>Игроки</dt><dd>' +
          w.count +
          ' / ' +
          w.limit +
          '</dd><dt>Финиш сезона ' +
          w.number +
          '</dt><dd>' +
          date(w.end) +
          '</dd>' +
          (w.house ? '<dt>Ваш дом</dt><dd>' + escape(w.house) + '</dd>' : '') +
          '</dl>' + serverRules(w.rules) + '<a class="action primary" href="' +
          (data.account ? play(w.id) : '/?world=' + w.id) +
          '">' +
          (w.house ? 'Продолжить игру' : 'Войти в мир') +
          '</a></article>'
      )
      .join('') +
    '</div>'
  );
}
function activeWorlds(directory) {
  const now = directory.now ?? Date.now();
  return directory.worlds.filter(w => w.start <= now && now < w.end);
}
function worlds() {
  const now = data.now || Date.now();
  const active = activeWorlds(data);
  const upcoming = data.worlds.filter((w) => w.start > now);
  const rooms = data.rooms.filter((r) => r.state !== 'finished');
  return (
    (data.midgardRetired ? '<a class="action primary" href="/#worlds/open">Выбрать мир</a>' :
    '<article class="card"><h2>Мидгард</h2><p>Осваивай земли, собирай дружины и зарабатывай славу к Рагнарёку.</p>' +
    '<a class="action primary" href="' + (data.account ? play(kingdomId) : '/?world=' + kingdomId) + '">Войти в Мидгард</a></article>') +
    '<details><summary>Классические партии</summary><div class="section-head"><h2>Активные лиги</h2><button data-tab="friends">Игра с друзьями</button></div>' +
    (active.length ? worldCards(active) : '<p>Сейчас нет открытых публичных лиг.</p>') +
    (upcoming.length ? '<h3>Скоро откроются</h3>' + worldCards(upcoming) : '') +
    (rooms.length
      ? '<h3 class="subhead">Мои матчи и лобби</h3>' +
        rooms
          .map(
            (r) =>
              '<div class="room-row"><p><b>' +
              escape(r.title) +
              '</b><small>' +
              status[r.state] +
              ' · ' +
              plural(r.hours) +
              '</small></p><button data-room="' +
              escape(r.id) +
              '">Открыть</button></div>'
          )
          .join('')
      : '') + '<p><a href="/#boosters">Усиления классических лиг</a></p></details>'
  );
}
function lobby(room) {
  let controls = '';
  if (room.state === 'waiting') {
    const link = new URL('/', location.origin);
    link.searchParams.set('invite', room.invite);
    controls =
      '<label>Приглашение для друзей<span class="link-field"><input readonly id="invite-link" value="' +
      escape(link.href) +
      '"><button type="button" data-copy>Копировать</button></span></label>' +
      (room.host
        ? '<button class="primary" data-start ' +
          (room.members.length < 2 ? 'disabled' : '') +
          '>Начать матч</button>'
        : '<p class="hint">Матч начнётся, когда хозяин даст старт.</p>');
  } else
    controls =
      '<a class="action primary" href="' +
      play(room.id) +
      '">' +
      (room.state === 'finished' ? 'Посмотреть итоги' : 'На карту') +
      '</a>';
  return (
    '<button class="back atlas-action action-back" data-list>Мои матчи</button><h2>' +
    escape(room.title) +
    '</h2><div class="room"><div class="between"><b>' +
    status[room.state] +
    '</b><span>' +
    plural(room.hours) +
    '</span></div><p class="hint">' +
    (room.end ? 'Финиш в ' + date(room.end) : 'Для старта нужно от 2 до ' + room.limit + ' игроков.') +
    '</p><ul class="members">' +
    room.members
      .map(
        (m) =>
          '<li>' +
          escape(m.name) +
          '<small>' +
          (m.host ? 'Хозяин' : 'Игрок') +
          (m.me ? ' · Вы' : '') +
          '</small></li>'
      )
      .join('') +
    '</ul>' +
    controls +
    (room.state === 'waiting' ? '<button class="atlas-action" data-leave>Покинуть лобби</button>' : '') +
    '</div>'
  );
}
function friends() {
  if (params().has('invite'))
    return (
      '<h2>Приглашение в лобби</h2>' +
      (data.account
        ? '<section class="room"><p>Принять приглашение как <b>' +
          escape(data.account.name) +
          '</b>?</p><button class="primary" data-join>Принять приглашение</button></section>'
        : authForm())
    );
  if (!data.account) return authForm();
  if (roomId) {
    const room = data.rooms.find((r) => r.id === roomId);
    return room ? lobby(room) : '<h2>Лобби недоступно</h2><button data-list>Мои матчи</button>';
  }
  return (
    '<h2>Короткий матч</h2><form class="form" id="new-room"><label>Название матча<input name="title" maxlength="48" placeholder="Например, Битва за пролив" required></label><label>Время игры<select name="hours"><option value="1">1 час</option><option value="2">2 часа</option><option value="3">3 часа</option></select></label><p class="hint">От 2 до 6 друзей. Все высаживаются одновременно. Побеждает дом с наибольшим числом очков.</p><button class="primary">Создать лобби</button></form>' +
    (data.rooms.length
      ? '<h2>Мои матчи</h2><div class="rooms">' +
        data.rooms
          .map(
            (r) =>
              '<div class="room-row"><p><strong>' +
              escape(r.title) +
              '</strong><small>' +
              status[r.state] +
              ' · ' +
              r.members.length +
              ' / ' +
              r.limit +
              ' · ' +
              plural(r.hours) +
              '</small></p><button data-room="' +
              escape(r.id) +
              '">Открыть</button></div>'
          )
          .join('') +
        '</div>'
      : '')
  );
}
function render() {
  const home = tab === 'home';
  $('hall-home').hidden = !home;
  $('section-view').hidden = home;
  document.body.classList.toggle('at-gate', home);
  document.title = (home ? 'Главное меню' : pages[tab][0]) + ' — Асгард Онлайн';
  const content = $('content');
  if (home) {
    const resume = $('gate-resume');
    resume.hidden = !data?.account;
    resume.href = play(kingdomId);
    resume.querySelector('strong').textContent = data?.midgardRetired ? 'Выбрать мир' : 'В Мидгард';
    resume.querySelector('small').textContent = 'Общий мир · сезон королевств';
    content.replaceChildren();
    return;
  }
  const section = ['friends','archive'].includes(tab) ? 'worlds' : tab;
  const sections = $('hall-sections');
  for (const link of sections.children) {
    if (link.hash.slice(1) !== section) { link.removeAttribute('aria-current'); continue; }
    if (!link.hasAttribute('aria-current') && sections.scrollWidth > sections.clientWidth) {
      sections.scrollLeft += link.getBoundingClientRect().left - sections.getBoundingClientRect().left -
        (sections.clientWidth - link.offsetWidth) / 2;
    }
    link.setAttribute('aria-current', 'page');
  }
  $('page-title').textContent = pages[tab][0];
  $('world-intro').textContent = pages[tab][1];
  $('identity').textContent = data?.account?.name || '';
  if (tab === 'settings') {
    if (!content.firstElementChild?.classList.contains('game-settings')) content.innerHTML = settingsPanel();
    return;
  }
  if (!data) {
    content.innerHTML = hallError
      ? '<p>Не удалось загрузить данные игры.</p><button data-reload>Повторить загрузку</button>'
      : '<p role="status">Загружаем данные…</p>';
    return;
  }
  if (tab === 'archive') {
    const d = archiveData,
      back = '<button data-tab="honour">К текущему рейтингу</button>';
    const navigation = d
      ? '<div class="switcher">' +
        (archivePage ? '<button data-results-page="' + (archivePage - 1) + '">Назад</button>' : '') +
        (d.more ? '<button data-results-page="' + (archivePage + 1) + '">Далее</button>' : '') +
        '</div>'
      : '';
    if (!d) content.innerHTML = back + '<p role="status">Загружаем результаты…</p>';
    else if (archiveWorld)
      content.innerHTML =
        '<button data-results-list>Все завершённые лиги</button><h2>' +
        escape(d.title) +
        ' · сезон ' +
        d.season +
        '</h2><p>' +
        date(d.opened) +
        ' — ' +
        date(d.closed) +
        ' · участников ' +
        d.count +
        '</p>' +
        (d.rows.length
          ? '<table class="ranking"><thead><tr><th>Место</th><th>Дом</th><th>Очки</th></tr></thead><tbody>' +
            d.rows
              .map(
                (r) =>
                  '<tr><td>' + r.rank + '</td><td>' + escape(r.name) + '</td><td>' + r.total + '</td></tr>'
              )
              .join('') +
            '</tbody></table>'
          : '<p>В сезоне не было участников.</p>') +
        navigation;
    else
      content.innerHTML =
        back +
        (d.rows.length
          ? '<div class="grid">' +
            d.rows
              .map(
                (r) =>
                  '<article class="card"><small>' +
                  date(r.closed) +
                  '</small><h2>' +
                  escape(r.title) +
                  ' · сезон ' +
                  r.season +
                  '</h2><p>' +
                  (r.count
                    ? 'Первое место · ' + escape(r.winner) + ' · ' + r.score + ' очк.'
                    : 'В сезоне не было участников.') +
                  '</p><button data-results-world="' +
                  escape(r.world) +
                  '" data-season="' +
                  r.season +
                  '">Итоговая таблица</button></article>'
              )
              .join('') +
            '</div>'
          : '<p>Завершённых лиг пока нет.</p>') +
        navigation;
    return;
  }
  if (tab === 'honour') {
    content.innerHTML =
      kingdomHonour() + '<details><summary>Классические лиги</summary><button data-tab="archive">Архив завершённых лиг</button><div class="section-head"><h2>Десятка лиги</h2>' +
      leagueTabs(league, data.worlds) +
      '</div>' +
      (!league ? '<p>Сейчас нет действующих лиг.</p>' : leaders ? leaderboard(leaders) : '<p role="status">Загружаем рейтинг…</p>') + '</details>';
    return;
  }
  if (tab === 'boosters' && !data.account) {
    content.innerHTML =
      '<h2>Снабжение дома</h2><p>Войдите, чтобы получить ежедневное усиление и проверить задания своих домов. Поздняя высадка даёт дополнительную еду и инструменты для города.</p>' +
      authForm();
    return;
  }
  if (tab === 'worlds') content.innerHTML = worlds();
  else if (tab === 'friends') content.innerHTML = friends();
  else if (!data?.account) content.innerHTML = authForm();
  else if (!profile) content.innerHTML = '<p role="status">Загружаем данные аккаунта…</p>';
  else
    content.innerHTML =
      tab === 'profile' ? kingdomChronicles() + profilePanel(profile, data.account, data.worlds) : boosterPanel(profile, supplyWorld, data.worlds);
}
function kingdomChronicles() {
  const past = chronicles?.map((row) =>
    `<details><summary>Сезон ${row.season} · место ${row.place} · ${row.glory} славы</summary>${
      row.name ? '<p><strong>' + escape(row.name) + '</strong> · ' + escape(row.title) +
        (row.victories === undefined ? '' : ' · Побед: ' + row.victories) + '</p>' : ''
    }<ol>${
      row.deeds.map((item) => '<li>Час ' + (item.tick + 1) + ' · ' + escape(item.text) + '</li>').join('')
    }</ol>${row.relics?.length ? '<h3>Реликвии</h3><ul>' + row.relics.map((relic) => '<li>' + escape(relic.name) + '</li>').join('') + '</ul>' : ''}</details>`).join('');
  return '<article class="card"><h2>Саги Мидгарда</h2>' +
    (past || '<p>Здесь появятся итоги завершённых сезонов Мидгарда.</p>') + '</article>';
}
function kingdomHonour() {
  if (data?.midgardRetired) return '';
  if (!midgardLeaders) return '<p role="status">Загружаем славу Мидгарда…</p>';
  const rows = midgardLeaders.rows.map((house, index) =>
    `<tr><td>${index + 1}</td><td>${escape(house.name)}</td><td>${escape(house.title)}</td><td>${house.glory}</td></tr>`).join('');
  return '<h2>Мидгард · сезон ' + midgardLeaders.season + '</h2>' + (rows ?
    '<table class="ranking"><thead><tr><th>Место</th><th>Дом</th><th>Титул</th><th>Слава</th></tr></thead><tbody>' +
    rows + '</tbody></table>' : '<p>Кланы ещё не появились в Мидгарде.</p>');
}
async function refreshSection() {
  const version = ++extraVersion;
  try {
    if (tab === 'archive') {
      const q=new URLSearchParams({page:archivePage});
      if (archiveWorld) {q.set('world',archiveWorld);q.set('season',archiveSeason);}
      const result=await api('hall/archive?'+q);
      if(version!==extraVersion)return;
      archiveData=result;
    } else if (tab === 'honour') {
      const [result, kingdom] = await Promise.all([league ? api('hall/leaders?world=' + league) : undefined, data.midgardRetired ? undefined : api('kingdom/leaders')]);
      if (version !== extraVersion) return;
      leaders = result;
      midgardLeaders = kingdom;
    } else if (data?.account && (tab === 'profile' || tab === 'boosters')) {
      const [result, record] = await Promise.all([
        api(tab === 'boosters' ? 'account/supplies' : 'account/profile'),
        tab === 'profile' ? api('kingdom/archive') : undefined,
      ]);
      if (version !== extraVersion) return;
      profile = result;
      chronicles = record;
    } else return;
    render();
  } catch (e) {
    if (version === extraVersion) {
      $('content').innerHTML =
        '<p>' + escape(e.message) + '</p><button data-retry>Повторить загрузку</button>' +
        (tab==='archive' ? '<button data-results-list>Все завершённые лиги</button>' : '');
    }
  }
}
function sectionUrl(id) {
  return '/#' + id;
}
function routeChanged() {
  if (activeUrl === location.href) return;
  activeUrl = location.href;
  if (redirectLessonLink()) return;
  const previous = tab;
  tab = currentTab();
  roomId = params().get('room');
  leaders = null;
  profile = null;
  message();
  render();
  if (tab === 'home') {
    const source = previous === 'friends' ? 'worlds' : previous;
    const link =
      $('sections').querySelector('[href="/#' + source + '"]') || $('sections').firstElementChild;
    link.focus({ preventScroll: true });
  } else {
    $('page-title').focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
  void refreshSection();
}
window.addEventListener('popstate', routeChanged);
window.addEventListener('hashchange', routeChanged);
function showRoom(id) {
  history.replaceState(null, '', id ? '/?room=' + encodeURIComponent(id) : sectionUrl('friends'));
  activeUrl = location.href;
  roomId = id;
  tab = 'friends';
}
function updateDirectory(fresh) {
  data = fresh;
  if (!data.worlds.some(w=>w.id===supplyWorld)) supplyWorld=data.worlds[0]?.id;
  if (!data.worlds.some(w=>w.id===league)) league=data.worlds[0]?.id;
}
async function load() {
  const version = ++revision;
  const fresh = await api('hall');
  if (version !== revision) return;
  if (fresh.account) await api('account/visit', {});
  if (version !== revision) return;
  updateDirectory(fresh);
  render();
  await refreshSection();
}
async function act(job) {
  if (busy) return;
  beginSoundAction();
  busy = true;
  ++revision;
  message();
  try {
    await job();
  } catch (e) {
    sound('error');
    message(e.message);
  } finally {
    busy = false;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || busy) return;
  if (b.hasAttribute('data-reload')) {
    void openHall();
    return;
  }
  if (b.hasAttribute('data-results-list') || b.dataset.resultsWorld || b.hasAttribute('data-results-page')) {
    if (b.hasAttribute('data-results-page')) archivePage=Number(b.dataset.resultsPage);
    else {archivePage=0;archiveWorld=b.dataset.resultsWorld||null;archiveSeason=Number(b.dataset.season);}
    archiveData=null; render(); void refreshSection(); return;
  }
  if (b.dataset.tab) {
    if (b.dataset.tab==='archive') { archiveData=null;archivePage=0;archiveWorld=null;archiveSeason=null; }
    location.assign(sectionUrl(b.dataset.tab));
    return;
  }
  if (b.hasAttribute('data-retry')) {
    void refreshSection();
    return;
  }
  if (!data) return;
  if (b.dataset.league) {
    if (tab === 'honour') {
      league = b.dataset.league;
      leaders = null;
      render();
      void refreshSection();
    }
    if (tab === 'boosters') {
      supplyWorld = b.dataset.league;
      render();
    }
    return;
  }
  if (b.dataset.task && tab === 'boosters' && profile?.worlds[supplyWorld]) {
    const world = supplyWorld,
      season = profile.worlds[world].season;
    act(async () => {
      await api('season/claim-task?world=' + world, { season, task: b.dataset.task });
      await refreshSection();
      if (tab === 'boosters') message('Награда поступила в резерв выбранной лиги.');
    });
    return;
  }
  if (b.dataset.auth) {
    auth = b.dataset.auth;
    message();
    render();
    return;
  }
  if (b.hasAttribute('data-list')) {
    showRoom(null);
    message();
    render();
    return;
  }
  if (b.dataset.room) {
    showRoom(b.dataset.room);
    message();
    render();
    return;
  }
  if (b.hasAttribute('data-copy')) {
    const field = $('invite-link');
    field.select();
    navigator.clipboard?.writeText(field.value).then(
      () => message('Приглашение скопировано.'),
      () => message('Скопируйте выделенную ссылку.')
    ) || message('Скопируйте выделенную ссылку.');
  }
  if (b.hasAttribute('data-join'))
    act(async () => {
      const r = await api('lobby/join', { invite: params().get('invite') });
      showRoom(r.id);
      await load();
    });
  if (b.hasAttribute('data-leave'))
    act(async () => {
      await api('lobby/leave', { id: roomId });
      showRoom(null);
      await load();
    });
  if (b.hasAttribute('data-start'))
    act(async () => {
      await api('lobby/start', { id: roomId });
      location.assign(play(roomId));
    });
  if (b.hasAttribute('data-logout'))
    act(async () => {
      await api('account/logout', {});
      location.assign('/');
    });
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target,
    fields = Object.fromEntries(new FormData(form));
  act(async () => {
    if (form.id === 'auth-form') {
      const identity = await api('account/' + auth, fields);
      if (identity.build && identity.build !== document.querySelector('meta[name=asgard-release]')?.content) {
        location.reload();
        return;
      }
      const next = params().get('world');
      if (next && !params().has('invite')) {
        location.assign(play(next));
        return;
      }
      if (params().has('invite') || roomId) tab = 'friends';
    } else if (form.id === 'new-room') {
      const r = await api('lobby/create', { title: fields.title, hours: Number(fields.hours) });
      showRoom(r.id);
    }
    await load();
  });
});
async function poll() {
  if (!data || document.hidden || busy || tab !== 'friends' || !roomId) return;
  const prior = data.rooms.find((r) => r.id === roomId);
  if (prior?.state !== 'waiting') return;
  const version = revision;
  try {
    const fresh = await api('hall');
    if (version !== revision || tab !== 'friends' || prior.id !== roomId || busy) return;
    const updated = fresh.rooms.find((r) => r.id === roomId);
    if (!fresh.account || JSON.stringify(prior) !== JSON.stringify(updated)) {
      updateDirectory(fresh);
      render();
    }
  } catch (e) {
    message(e.message);
  }
}
let refreshing = false;
async function refreshPublic() {
  if (!data || document.hidden || busy || refreshing) return;
  const expected = tab,
    version = extraVersion;
  refreshing = true;
  try {
    if (expected === 'worlds' || expected === 'home') {
      const fresh = await api('hall');
      if (expected === tab && version === extraVersion && !busy) {
        updateDirectory(fresh);
        render();
      }
    } else if (expected === 'honour') {
      const directory=await api('hall');
      if(expected!==tab || version!==extraVersion || busy)return;
      const oldDirectory=JSON.stringify(data.worlds);
      updateDirectory(directory);
      const fresh = league ? await api('hall/leaders?world=' + league) : null;
      if (expected === tab && version === extraVersion && !busy) {
        const changed = JSON.stringify(fresh) !== JSON.stringify(leaders) || oldDirectory!==JSON.stringify(data.worlds);
        leaders = fresh;
        if (changed) render();
      }
    } else if (expected === 'boosters' && data.account && profile) {
      if (Date.now() >= profile.supplies.reset) await api('account/visit', {});
      const fresh = await api('account/supplies');
      if (expected === tab && version === extraVersion && !busy && JSON.stringify(fresh) !== JSON.stringify(profile)) {
        profile = fresh;
        render();
      }
    }
  } catch (e) {
    if (expected === tab && version === extraVersion) message(e.message);
  } finally {
    refreshing = false;
  }
}
setInterval(refreshPublic, 30000);
document.addEventListener('visibilitychange', refreshPublic);
// Browsers can retain the retired push worker after its script disappears.
async function retireNotifications() {
  const registration = await navigator.serviceWorker?.getRegistration('/');
  if (registration?.active?.scriptURL !== new URL('/notifications.js', location.origin).href) return;
  try {
    const subscription = await registration.pushManager?.getSubscription();
    await subscription?.unsubscribe();
  } finally {
    await registration.unregister();
  }
}
retireNotifications().catch(() => {}); // Private browsing can deny service worker access.

let hallError = false;
async function openHall() {
  hallError = false;
  try {
    await load();
    const next = params().get('world');
    if (next && data?.account && !params().has('invite')) location.replace(play(next));
  } catch (e) {
    hallError = true;
    render();
    if (!['home', 'settings'].includes(tab)) message(e.message);
  }
}
function redirectLessonLink() {
  if (['#lessons','#learn'].includes(location.hash)) location.replace('/kingdom');
  else return false;
  return true;
}
if (!redirectLessonLink()) {
  render();
  void openHall();
}
setInterval(poll, 3000);
