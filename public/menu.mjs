const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const invite = query.get('invite');
const next = query.get('world');
let roomId = query.get('room');
let tab = invite || roomId ? 'friends' : next ? 'profile' : 'worlds';
let auth = 'login',
  data,
  busy = false,
  revision = 0;
const escape = (text) =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const play = (id) => '/play?world=' + encodeURIComponent(id);
const date = (ms) =>
  new Date(ms).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
const plural = (n) => (n === 1 ? '1 час' : n + ' часа');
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
    '</button><button type="button" class="text-btn" data-auth="' +
    (signup ? 'login' : 'register') +
    '">' +
    (signup ? 'Уже есть аккаунт' : 'Создать аккаунт') +
    '</button></div></form>'
  );
}
function worlds() {
  return (
    '<h2>Постоянные миры</h2><div class="grid">' +
    data.worlds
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
          (w.speed === 1 ? '30 суток' : '3 суток') +
          '</dd><dt>Переход на гекс</dt><dd>' +
          (w.speed === 1 ? '5 минут' : '30 секунд') +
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
          '</dl><a class="action primary" href="' +
          (data.account ? play(w.id) : '/?world=' + w.id) +
          '">' +
          (w.house ? 'Продолжить игру' : 'Войти в мир') +
          '</a></article>'
      )
      .join('') +
    '</div>'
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
    '<button class="back" data-list>← Мои матчи</button><h2>' +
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
    (room.state === 'waiting' ? '<button class="text-btn" data-leave>Покинуть лобби</button>' : '') +
    '</div>'
  );
}
function friends() {
  if (query.has('invite'))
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
  $('world-intro').hidden = tab !== 'worlds';
  $('identity').innerHTML =
    '<button data-tab="profile">' + escape(data.account?.name || 'Войти') + '</button>';
  for (const b of $('sections').querySelectorAll('button')) {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  $('content').innerHTML =
    tab === 'worlds'
      ? worlds()
      : tab === 'friends'
        ? friends()
        : data.account
          ? '<h2>Мой аккаунт</h2><section class="room"><h3>' +
            escape(data.account.name) +
            '</h3><p class="hint">Тем же именем и паролем можно войти с другого устройства.</p><button data-logout>Выйти из аккаунта</button></section>'
          : authForm();
}
function showRoom(id) {
  query.delete('invite');
  roomId = id;
  tab = 'friends';
  history.replaceState(null, '', id ? '/?room=' + encodeURIComponent(id) : '/');
}
async function load() {
  const version = ++revision;
  const fresh = await api('hall');
  if (version !== revision) return;
  data = fresh;
  render();
}
async function act(job) {
  if (busy) return;
  busy = true;
  ++revision;
  message();
  try {
    await job();
  } catch (e) {
    message(e.message);
  } finally {
    busy = false;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || busy || !data) return;
  if (b.dataset.tab) {
    tab = b.dataset.tab;
    message();
    render();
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
      const r = await api('lobby/join', { invite });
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
      await api('account/' + auth, fields);
      if (next && !query.has('invite')) {
        location.assign(play(next));
        return;
      }
      tab = query.has('invite') || roomId || tab === 'friends' ? 'friends' : 'worlds';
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
      data = fresh;
      render();
    }
  } catch (e) {
    message(e.message);
  }
}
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

try {
  await load();
  if (next && data.account && !invite) location.replace(play(next));
} catch (e) {
  $('content').innerHTML = '<p>Не удалось загрузить меню.</p><a class="action" href="">Повторить</a>';
  message(e.message);
}
setInterval(poll, 3000);
