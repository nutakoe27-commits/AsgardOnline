const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x ?? '—').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const sections = {
  dashboard: ['Обзор', 'metrics', 'Активность игроков и экономика за последние сутки'],
  players: ['Игроки', 'players', 'Поиск аккаунтов и разбор обращений'],
  content: ['Контент', 'content', 'Баланс, доступность механик, события и магазин'],
  finance: ['Платежи', 'finance', 'Операции платёжного провайдера и возвраты'],
  infra: ['Инфраструктура', 'infra', 'Игровой процесс, инциденты и технические работы'],
  comms: ['Коммуникации', 'comms', 'Письма, вложения и уведомления игроков'],
  staff: ['Сотрудники', 'access', 'Права сотрудников и активные роли'],
  audit: ['Журнал', 'audit', 'История действий операторов']
};
const roleNames = {
  owner: 'Руководитель',
  moderator: 'Модератор',
  support: 'Поддержка',
  designer: 'Геймдизайнер',
  economist: 'Экономист',
  engineer: 'Инженер',
  editor: 'Редактор'
};
const kinds = {
  banner: 'Баннер',
  maintenance: 'Технические работы',
  sale: 'Скидка',
  season: 'Временный сезон',
  push: 'Push-уведомление'
};
const flagNames = {
  swift: 'Ускоренный мир',
  private: 'Матчи с друзьями',
  shop: 'Магазин',
  caravan: 'Караваны',
  chat: 'Чат'
};
const balanceNames = {
  damage: 'Урон',
  reload: 'Время перезарядки',
  hurry: 'Стоимость ускорения производства'
};
let me,
  section,
  query = '',
  player,
  profile,
  house,
  after = '',
  before = '',
  snapshot,
  version = 0,
  busy = false;
const can = (k) => me?.permissions.includes(k);
const date = (t) => (t ? new Date(t).toLocaleString('ru-RU') : '—');
const fmt = (x) => (x == null ? '—' : typeof x === 'object' ? JSON.stringify(x) : String(x ?? '—'));
function msg(t = '') {
  $('feedback').hidden = !t;
  $('feedback').textContent = t;
}
const retryKeys = new Map();
async function api(path, body) {
  const mutation = !!body && !['login', 'logout'].includes(path),
    key = mutation ? JSON.stringify([path, body]) : null;
  if (mutation && !retryKeys.has(key)) retryKeys.set(key, crypto.randomUUID());
  const r = await fetch('/admin/api/' + path, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body
      ? {
          'Content-Type': 'application/json',
          ...(mutation ? { 'Idempotency-Key': retryKeys.get(key) } : {})
        }
      : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await r.json();
  if (mutation && r.status < 500) retryKeys.delete(key);
  if (!r.ok) {
    if (r.status === 401 && me) login();
    throw Error(data.error || 'Ошибка сервера');
  }
  return data;
}
const btn = (text, act, id = '') =>
  '<button type="button" data-click="' +
  esc(act) +
  '" data-id="' +
  esc(id) +
  '">' +
  esc(text) +
  '</button>';
const field = (name, label, type = 'text', value = '', extra = '') =>
  '<label>' +
  esc(label) +
  '<input name="' +
  name +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  '></label>';
const select = (name, label, opts, value) =>
  '<label>' +
  esc(label) +
  '<select name="' +
  name +
  '">' +
  Object.entries(opts)
    .map(
      ([k, v]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (String(value) === k ? 'selected' : '') +
        '>' +
        esc(v) +
        '</option>'
    )
    .join('') +
  '</select></label>';
const txt = (name, label, required = true) =>
  '<label>' +
  esc(label) +
  '<textarea name="' +
  name +
  '" ' +
  (required ? 'required' : '') +
  '></textarea></label>';
const reason = () =>
  field('reason', 'Причина изменения', 'text', '', 'required minlength="4" maxlength="400"');
const form = (id, title, fields, submit = 'Сохранить') =>
  '<details><summary>' +
  esc(title) +
  '</summary><form data-action="' +
  id +
  '"><div class="fields">' +
  fields +
  '</div>' +
  reason() +
  '<button class="primary">' +
  esc(submit) +
  '</button></form></details>';
const card = (title, html) => '<section class="card"><h2>' + esc(title) + '</h2>' + html + '</section>';
const stats = (items) =>
  '<div class="stats">' +
  items
    .map(
      ([label, val]) =>
        '<div class="stat"><small>' + esc(label) + '</small><strong>' + esc(val) + '</strong></div>'
    )
    .join('') +
  '</div>';
// Formatters always return plain text. Action buttons are generated separately.
const table = (rows, cols, actions) =>
  rows?.length
    ? '<div class="tablebox"><table><thead><tr>' +
      Object.keys(cols)
        .map((c) => '<th>' + esc(c) + '</th>')
        .join('') +
      (actions ? '<th>Действия</th>' : '') +
      '</tr></thead><tbody>' +
      rows
        .map(
          (r) =>
            '<tr>' +
            Object.values(cols)
              .map((k) => '<td>' + esc(fmt(typeof k === 'function' ? k(r) : r[k])) + '</td>')
              .join('') +
            (actions ? '<td>' + actions(r) + '</td>' : '') +
            '</tr>'
        )
        .join('') +
      '</tbody></table></div>'
    : '<p class="muted">Записей пока нет.</p>';
const search = (label) =>
  '<form data-mode="search"><label>' +
  esc(label) +
  '<input name="q" value="' +
  esc(query) +
  '"></label><button>Найти</button></form>';
function login() {
  me = null;
  version++;
  document.querySelector('nav').innerHTML = '';
  $('identity').innerHTML = '';
  $('refresh').hidden = true;
  $('title').textContent = 'Вход в панель';
  $('subtitle').textContent = 'Аккаунт сотрудника и приложение-аутентификатор';
  $('content').innerHTML =
    '<form class="login" data-mode="login">' +
    field('name', 'Имя игрока', 'text', '', 'autocomplete="username" required') +
    field('password', 'Пароль', 'password', '', 'autocomplete="current-password" required') +
    field(
      'code',
      'Одноразовый код',
      'text',
      '',
      'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required'
    ) +
    '<button class="primary">Войти</button></form>';
}
async function start() {
  me = await api('me');
  document.querySelector('nav').innerHTML = Object.entries(sections)
    .filter(([, v]) => can(v[1]))
    .map(([k, v]) => btn(v[0], 'section', k))
    .join('');
  $('identity').innerHTML =
    esc(me.name) + '<small>' + esc(roleNames[me.role]) + '</small>' + btn('Выйти', 'logout');
  section = Object.keys(sections).find((k) => can(sections[k][1]));
  $('refresh').hidden = false;
  await load();
}
function dashboard(d) {
  const n = d.connect.reduce((a, b) => a + b.n, 0),
    ok = d.connect.find((x) => x.ok)?.n || 0;
  return (
    stats([
      ['Онлайн за 90 секунд', d.ccu],
      ['Активные матчи', d.rooms],
      ['Успешный вход в мир', n ? Math.round((ok / n) * 100) + '%' : '—'],
      ['Сбор лобби, среднее', d.wait == null ? '—' : d.wait + ' с']
    ]) +
    card(
      'Онлайн за последний час',
      d.trend.length
        ? '<canvas id="ccu-chart" aria-label="График онлайна за час" role="img"></canvas><small class="note">Последний замер · ' +
            esc(date(d.trend.at(-1).bucket)) +
            '</small>'
        : '<p class="muted">Ожидание первого замера.</p>'
    ) +
    '<div class="cols">' +
    card(
      'По мирам',
      table(d.modes, {
        Мир: (r) =>
          ({
            classic: 'Мидгард',
            swift: 'Биврёст',
            menu: 'Главное меню',
            event: 'Временные сезоны',
            private: 'Матчи с друзьями'
          })[r.mode] || r.mode,
        Игроки: 'n'
      })
    ) +
    card(
      'По часовому поясу клиента',
      table(d.regions, { Пояс: 'region', Игроки: 'n', 'RTT, мс': 'ping' })
    ) +
    '</div>' +
    card(
      'Движение активов аккаунта за сутки',
      table(d.economy, { Актив: 'asset', Операция: 'source', Приток: 'income', Отток: 'spent' })
    ) +
    card(
      'Золото домов · сегодня и вчера UTC',
      table(d.gold, { Мир: 'world', Операция: 'source', Приток: 'income', Отток: 'spent' })
    )
  );
}
const scopes = { all: 'Все миры', classic: 'Мидгард', swift: 'Биврёст', private: 'Закрытые матчи' };
function times(named = false) {
  const zone = named ? 'выбранный пояс' : Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    field('start', 'Начало · ' + zone, 'datetime-local', '', 'required') +
    field('end', 'Окончание · ' + zone, 'datetime-local', '', 'required')
  );
}
function eventForm(options) {
  return form(
    'event',
    'Запланировать событие',
    '<input type="hidden" name="id">' +
      select('kind', 'Тип события', options) +
      select('scope', 'Аудитория', scopes) +
      field('title', 'Название', 'text', '', 'required') +
      txt('body', 'Текст для игроков') +
      select(
        'zone',
        'Часовой пояс',
        Object.fromEntries(['UTC', ...Intl.supportedValuesOf('timeZone')].map((z) => [z, z])),
        Intl.DateTimeFormat().resolvedOptions().timeZone
      ) +
      times(true) +
      (options.maintenance
        ? field('notice', 'Предупредить за минут', 'number', 20, 'min="15" max="30"')
        : '') +
      (options.sale ? field('value', 'Скидка для акции, %', 'number', 10, 'min="0" max="100"') : ''),
    'Запланировать'
  );
}
const events = (e) =>
  card(
    'Календарь',
    table(
      e,
      {
        Событие: 'title',
        Тип: (r) => kinds[r.kind],
        Мир: (r) => scopes[r.scope],
        Начало: (r) => new Date(r.start).toLocaleString('ru-RU', { timeZone: r.zone }),
        Окончание: (r) => new Date(r.end).toLocaleString('ru-RU', { timeZone: r.zone }),
        Зона: 'zone',
        Статус: (r) =>
          r.disabled
            ? 'Снято'
            : Date.now() < r.start
              ? 'Ожидает'
              : Date.now() < r.end
                ? 'Активно'
                : 'Завершено'
      },
      (r) =>
        !r.disabled && r.end > Date.now()
          ? (r.kind !== 'season' ? btn('Изменить', 'editEvent', r.id) : '') +
            btn('Снять', 'cancel', r.id)
          : ''
    )
  );
function content(d) {
  const v = d.versions[0];
  return (
    form(
      'policy',
      'Баланс и доля аудитории',
      Object.entries(v.body.balance)
        .map(([k, n]) =>
          field(k, balanceNames[k] + ' · % от базового', 'number', n, 'min="25" max="400" required')
        )
        .join('') +
        Object.entries(v.body.flags)
          .map(([k, n]) =>
            field(k, flagNames[k] + ' · % игроков', 'number', n, 'min="0" max="100" required')
          )
          .join('') +
        field(
          'pausedProjects',
          'Отключённые проекты · ID через запятую',
          'text',
          (v.body.pausedProjects || []).join(', ')
        ),
      'Опубликовать версию'
    ) +
    card(
      'Версии конфигурации',
      table(
        d.versions,
        {
          Версия: 'id',
          Опубликована: (r) => date(r.at),
          Баланс: (r) =>
            Object.entries(r.body.balance)
              .map(([k, v]) => balanceNames[k] + ' ' + v + '%')
              .join(' · '),
          Аудитория: (r) =>
            Object.entries(r.body.flags)
              .map(([k, v]) => flagNames[k] + ' ' + v + '%')
              .join(' · ')
        },
        (r) => (r.id !== v.id ? btn('Восстановить', 'rollback', r.id) : 'Действует')
      )
    ) +
    eventForm({ sale: kinds.sale, season: kinds.season }) +
    events(d.events.filter((e) => ['sale', 'season'].includes(e.kind))) +
    form(
      'offer',
      'Товар или набор',
      '<input type="hidden" name="id">' +
        field('title', 'Название', 'text', '', 'required') +
        field('price', 'Цена в марках', 'number', 10, 'min="0" required') +
        field('discount', 'Скидка, %', 'number', 0, 'min="0" max="100"') +
        txt('bundle', 'Состав · по одному активу в строке, например item:щит=2') +
        times() +
        select('enabled', 'Публикация', { yes: 'Включена', no: 'Скрыта' })
    ) +
    card(
      'Витрина',
      table(
        d.offers,
        {
          Товар: 'title',
          ID: 'id',
          Цена: 'price',
          'Скидка, %': 'discount',
          Состав: 'bundle',
          Начало: (r) => date(r.start),
          Конец: (r) => date(r.end),
          Статус: (r) => (r.enabled ? 'Опубликован' : 'Скрыт')
        },
        (r) => btn('Изменить', 'editOffer', r.id)
      )
    )
  );
}
function infra(d) {
  const m = d.metrics;
  return (
    stats([
      ['CPU процесса', m.cpu + '%'],
      ['Резидентная память', m.memory + ' МБ'],
      ['Активные комнаты', m.rooms],
      ['Время работы', Math.floor(m.uptime / 60) + ' мин']
    ]) +
    card('Игровая нода', '<p>' + esc(m.region) + ' · ' + esc(m.build) + '</p>') +
    eventForm({ maintenance: kinds.maintenance }) +
    events(d.events) +
    card(
      'Ошибки и сбои',
      table(d.errors, {
        Источник: 'kind',
        Ошибка: 'message',
        Случаи: 'hits',
        Последний: (r) => date(r.last)
      })
    )
  );
}
function comms(d) {
  return (
    stats([
      ['Push-подписки', d.subscriptions],
      ['Ожидают доставки', d.queued]
    ]) +
    form(
      'mail',
      'Отправить письмо',
      field('title', 'Тема', 'text', '', 'required') +
        txt('body', 'Сообщение') +
        select('segment', 'Получатели', {
          list: 'Список ID',
          online: 'Сейчас онлайн',
          classic: 'Онлайн в Мидгарде',
          swift: 'Онлайн в Биврёсте',
          all: 'Все аккаунты'
        }) +
        txt('ids', 'ID получателей через пробел', false) +
        (can('assets') ? txt('gift', 'Вложения · например marks=50, по одному в строке', false) : '') +
        select('push', 'Web Push', { no: 'Только письмо', yes: 'Уведомить подписчиков' }),
      'Отправить'
    ) +
    eventForm({ banner: kinds.banner, push: kinds.push }) +
    events(d.events) +
    card(
      'Отправленные письма',
      table(d.letters, {
        Тема: 'title',
        Отправлено: (r) => date(r.at),
        Получателей: 'recipients',
        Забрали: 'claimed'
      })
    )
  );
}
function finance(d) {
  return (
    stats([
      ['Покупатели с оплаченным заказом', d.buyers],
      ['Доля аккаунтов', d.accounts ? ((d.buyers / d.accounts) * 100).toFixed(1) + '%' : '—']
    ]) +
    card(
      'Операции',
      (!d.connected ? '<p class="note">Приём событий платёжного провайдера выключен.</p>' : '') +
        table(d.payments, {
          Провайдер: 'provider',
          Заказ: 'ref',
          Игрок: 'player',
          Сумма: (r) => (r.cents / 100).toFixed(2) + ' ' + r.currency,
          Статус: 'status',
          'Риск, 0–100': 'risk',
          Обновлено: (r) => date(r.at)
        })
    ) +
    card(
      'История статусов',
      table(d.history, { Событие: 'event', Время: (r) => date(r.at), Данные: 'payload' })
    )
  );
}
function players(d) {
  return (
    search(can('private') ? 'ID, имя, почта или ID платформы' : 'ID или имя игрока') +
    card(
      'Аккаунты',
      table(
        d,
        {
          Игрок: 'name',
          ID: 'player',
          Регистрация: (r) => date(r.joined),
          Активность: (r) => (r.seen > Date.now() - 90000 ? 'Онлайн' : date(r.seen)),
          Мир: 'world'
        },
        (r) => btn('Профиль', 'player', r.player)
      )
    ) +
    (d.length === 60 ? btn('Дальше', 'nextPlayers', d.at(-1).player) : '')
  );
}
function playerPage(p) {
  const worlds = Object.fromEntries([...p.worlds, ...p.matches].map((w) => [w.id, w.title]));
  return (
    btn('← К поиску', 'back') +
    card(
      p.name,
      '<p><code>' +
        esc(p.player) +
        '</code></p>' +
        (p.profile
          ? '<p>' +
            esc(p.profile.email || 'Почта не указана') +
            ' · ' +
            esc(p.profile.platform || 'Нативный аккаунт') +
            ' ' +
            esc(p.profile.external_id || '') +
            '</p>'
          : '') +
        (p.links?.length
          ? table(p.links, { Платформа: 'platform', 'ID платформы': 'external_id' })
          : '') +
        table(p.assets, { Актив: 'asset', Остаток: 'amount' })
    ) +
    (can('assets')
      ? form(
          'adjust',
          'Изменить инвентарь аккаунта',
          field(
            'asset',
            'Актив · marks, xp, item:название или achievement:название',
            'text',
            'marks',
            'required'
          ) + field('delta', 'Количество со знаком', 'number', '', 'required')
        )
      : '') +
    (Object.keys(worlds).length && (can('assets') || can('support'))
      ? '<form data-mode="house">' +
        select('world', 'Посмотреть дом в мире', worlds) +
        '<button>Открыть состояние</button></form><div id="house"></div>'
      : '') +
    (can('moderate')
      ? form('rename', 'Сменить имя аккаунта', field('name', 'Новое имя', 'text', '', 'required')) +
        form(
          'sanction',
          'Назначить наказание',
          select('kind', 'Наказание', {
            mute: 'Мут',
            ban: 'Блокировка аккаунта',
            device: 'Блокировка устройства браузера',
            hardware: 'Блокировка HWID платформы',
            shadow: 'Изолированные матчи'
          }) +
            field('until', 'Окончание · пусто для бессрочного', 'datetime-local') +
            select(
              'device',
              'Устройство для блокировки',
              Object.fromEntries([
                ...(p.logins || []).map((l) => [l.device, l.agent + ' · ' + l.device.slice(0, 10)]),
                ...(p.hardware || []).map((h) => [
                  h.hardware,
                  h.provider + ' · ' + h.hardware.slice(0, 10)
                ])
              ])
            )
        )
      : '') +
    (p.sanctions
      ? card(
          'Наказания',
          table(
            p.sanctions,
            {
              Вид: 'kind',
              Причина: 'reason',
              До: (r) => (r.until ? date(r.until) : 'Бессрочно'),
              Отозвано: (r) => date(r.revoked)
            },
            (r) => (can('moderate') && !r.revoked ? btn('Снять', 'revoke', r.id) : '')
          )
        ) +
        card(
          'Обращения',
          table(
            p.reports,
            { Время: (r) => date(r.at), 'Кто пожаловался': 'sender', Мир: 'world', Текст: 'detail' },
            (r) => btn('Перед жалобой', 'report', r.id)
          )
        ) +
        card(
          'История входов',
          table(p.logins, {
            Когда: (r) => date(r.at),
            IP: 'ip',
            Браузер: 'agent',
            Устройство: (r) => r.device.slice(0, 12)
          })
        )
      : '') +
    card(
      'Транзакции аккаунта',
      table(p.ledger, {
        Время: (r) => date(r.at),
        Актив: 'asset',
        Изменение: 'delta',
        Остаток: 'balance',
        Источник: 'source'
      })
    ) +
    card(
      'Действия игрока',
      table(p.activity, { Время: (r) => date(r.at), Действие: 'kind', Мир: 'world', Детали: 'detail' })
    ) +
    card(
      'Архив игрока',
      '<form data-mode="history">' +
        select('stream', 'История', {
          ledger: 'Транзакции',
          activity: 'Действия игрока',
          ...(can('private') ? { logins: 'Входы', reports: 'Жалобы' } : {})
        }) +
        '<button>Открыть историю</button></form><div id="history"></div>'
    )
  );
}
async function showHistory(stream, before = '') {
  const rows = await api('history?' + new URLSearchParams({ id: player, stream, before }));
  const columns = {
    ledger: { Актив: 'asset', Изменение: 'delta', Остаток: 'balance', Источник: 'source' },
    activity: { Действие: 'kind', Мир: 'world', Детали: 'detail' },
    logins: { IP: 'ip', Браузер: 'agent', Устройство: 'device' },
    reports: { Отправитель: 'sender', Мир: 'world', Текст: 'detail' }
  };
  $('history').innerHTML =
    table(rows, { Время: (r) => date(r.at), ...columns[stream] }) +
    (rows.length === 100
      ? btn('Более ранние записи', 'olderHistory', stream + '/' + rows.at(-1).id)
      : '');
}
function renderHouse(v) {
  return card(
    v.house || 'Дом ещё не основан',
    v.house
      ? '<p>Сезон ' +
          esc(v.season) +
          ' · ' +
          esc(v.gold) +
          ' золота · ' +
          esc(v.science) +
          ' науки · ' +
          esc(v.culture) +
          ' культуры · ' +
          esc(v.faith) +
          ' веры</p>' +
          table(v.units, { Отряд: 'type', ID: 'id', Гекс: 'k', Здоровье: 'hp', Опыт: 'xp' }) +
          table(v.cities, { Город: 'name', Гекс: 'k', Население: 'pop' }) +
          (can('assets')
            ? form(
                'house',
                'Скорректировать прогресс дома',
                select('asset', 'Показатель', {
                  gold: 'Золото',
                  science: 'Наука',
                  culture: 'Культура',
                  faith: 'Вера',
                  xp: 'Опыт отряда'
                }) +
                  field('unit', 'ID отряда для опыта', 'number') +
                  field('delta', 'Изменение со знаком', 'number', '', 'required')
              )
            : '')
      : ''
  );
}
async function load() {
  const token = ++version,
    area = player && section === 'players' ? 'player' : section;
  const path =
    area === 'player'
      ? 'player?id=' + encodeURIComponent(player)
      : area + '?' + new URLSearchParams({ q: query, after, before });
  const d = await api(path);
  if (token !== version) return;
  snapshot = d;
  house = null;
  document
    .querySelectorAll('nav button')
    .forEach((b) => b.toggleAttribute('aria-current', b.dataset.id === section));
  $('title').textContent = sections[section][0];
  $('subtitle').textContent = sections[section][2];
  const fn = {
    dashboard,
    players,
    player: playerPage,
    content,
    infra,
    finance,
    comms,
    staff: (d) =>
      card(
        'Доступ сотрудников',
        table(d, { Игрок: 'name', ID: 'player', Роль: (r) => roleNames[r.role] })
      ) +
      form(
        'role',
        'Изменить права сотрудника',
        field('player', 'ID сотрудника', 'text', '', 'required') +
          select('role', 'Роль', { ...roleNames, remove: 'Отозвать доступ' })
      ),
    audit: (d) =>
      search('ID оператора или объекта') +
      card(
        'Действия',
        table(d, {
          Когда: (r) => date(r.at),
          Оператор: 'actor',
          Действие: 'action',
          Объект: 'target',
          Причина: 'reason',
          До: 'previous',
          После: 'current'
        })
      ) +
      (d.length === 100 ? btn('Предыдущие записи', 'nextAudit', d.at(-1).id) : '')
  };
  $('content').innerHTML = fn[area](d);
  if (area === 'dashboard') drawTrend(d.trend);
}
function drawTrend(rows) {
  const el = $('ccu-chart');
  if (!el || !rows.length) return;
  const w = el.clientWidth,
    h = 96,
    dpr = window.devicePixelRatio || 1;
  el.width = w * dpr;
  el.height = h * dpr;
  const g = el.getContext('2d');
  g.scale(dpr, dpr);
  const max = Math.max(1, ...rows.map((r) => r.ccu)),
    end = rows.at(-1).bucket;
  g.font = '12px system-ui';
  g.fillStyle = '#50665f';
  g.strokeStyle = '#dbe4df';
  for (const value of [0, max]) {
    const y = 82 - (65 * value) / max;
    g.fillText(String(value), 0, y + 4);
    g.beginPath();
    g.moveTo(32, y);
    g.lineTo(w - 4, y);
    g.stroke();
  }
  g.strokeStyle = '#277b65';
  g.fillStyle = '#277b65';
  g.lineWidth = 2;
  let last;
  for (const r of rows) {
    const x = 33 + (1 - (end - r.bucket) / 3600000) * (w - 43),
      y = 82 - (r.ccu / max) * 65;
    if (last && r.bucket - last.t <= 90000) {
      g.beginPath();
      g.moveTo(last.x, last.y);
      g.lineTo(x, y);
      g.stroke();
    }
    g.beginPath();
    g.arc(x, y, 2.4, 0, 2 * Math.PI);
    g.fill();
    last = { x, y, t: r.bucket };
  }
}
async function run(fn) {
  if (busy) return;
  busy = true;
  msg();
  try {
    await fn();
  } catch (e) {
    msg(e.message);
  } finally {
    busy = false;
  }
}
function wallTime(value, zone) {
  const f = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const center = Date.parse(value + 'Z'),
    hits = [];
  for (let m = -14 * 60; m <= 14 * 60; m += 15) {
    const at = center + m * 60000;
    if (f.format(at).replace(' ', 'T') === value) hits.push(at);
  }
  if (hits.length !== 1)
    throw Error('Это местное время пропущено или повторяется при переводе часов. Укажите момент в UTC.');
  return hits[0];
}
function items(text) {
  const o = {};
  for (const line of text
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const m = line.match(/^([^=]+)=(\d+)$/);
    if (!m) throw Error('Запишите каждый актив на отдельной строке в виде имя=количество.');
    o[m[1].trim()] = Number(m[2]);
  }
  return o;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-click]');
  if (!b) return;
  run(async () => {
    const a = b.dataset.click,
      id = b.dataset.id;
    if (a === 'logout') {
      await api('logout', {});
      login();
      return;
    }
    if (a === 'section') {
      section = id;
      player = null;
      query = after = before = '';
    }
    if (a === 'editOffer' || a === 'editEvent') {
      const offer = a === 'editOffer',
        record = (offer ? snapshot.offers : snapshot.events).find((x) => x.id === id);
      const editor = document.querySelector('form[data-action="' + (offer ? 'offer' : 'event') + '"]');
      editor.reset();
      for (const [key, value] of Object.entries(record)) {
        const el = editor.elements.namedItem(key);
        if (!el) continue;
        if (key === 'start' || key === 'end')
          el.value = new Intl.DateTimeFormat('sv-SE', {
            timeZone: record.zone || Intl.DateTimeFormat().resolvedOptions().timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
          })
            .format(value)
            .replace(' ', 'T');
        else if (key === 'bundle')
          el.value = Object.entries(JSON.parse(value))
            .map(([k, v]) => k + '=' + v)
            .join('\n');
        else if (key === 'enabled') el.value = value ? 'yes' : 'no';
        else el.value = value;
      }
      editor.closest('details').open = true;
      editor.elements.title.focus();
      return;
    }
    if (a === 'olderHistory') {
      await showHistory(...id.split('/'));
      return;
    }
    if (a === 'report') {
      const result = await api('report?id=' + encodeURIComponent(id));
      $('content').innerHTML =
        btn('← В профиль', 'player', result.report.target) +
        card(
          'Перед жалобой · ' + date(result.report.at),
          '<p>' +
            esc(result.report.detail) +
            '</p>' +
            table(result.actions, {
              Когда: (r) => date(r.at),
              Мир: 'world',
              Действие: 'kind',
              Детали: 'detail'
            })
        );
      return;
    }
    if (a === 'player') player = id;
    if (a === 'back') player = null;
    if (a === 'nextPlayers') after = id;
    if (a === 'nextAudit') before = id;
    if (['rollback', 'cancel', 'revoke'].includes(a)) {
      const reason = window.prompt('Укажите причину изменения');
      if (!reason) return;
      await api(
        a,
        a === 'rollback'
          ? { reason, version: +id, expected: snapshot.versions[0].id }
          : { reason, id: a === 'revoke' ? +id : id }
      );
    }
    await load();
  });
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target,
    b = Object.fromEntries(new FormData(form));
  run(async () => {
    if (form.dataset.mode === 'login') {
      await api('login', b);
      await start();
      return;
    }
    if (form.dataset.mode === 'search') {
      query = b.q;
      after = before = '';
      await load();
      return;
    }
    if (form.dataset.mode === 'history') {
      await showHistory(b.stream);
      return;
    }
    if (form.dataset.mode === 'house') {
      house = await api('view?' + new URLSearchParams({ id: player, world: b.world }));
      $('house').innerHTML = renderHouse(house);
      return;
    }
    const a = form.dataset.action;
    if (player) b.player = player;
    if (a === 'policy') {
      b.expected = snapshot.versions[0].id;
      b.body = {
        balance: {},
        flags: {},
        pausedProjects: b.pausedProjects
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      };
      for (const k in balanceNames) b.body.balance[k] = Number(b[k]);
      for (const k in flagNames) b.body.flags[k] = Number(b[k]);
    }
    for (const k of ['delta', 'unit', 'discount', 'price', 'value', 'notice'])
      if (k in b) b[k] = Number(b[k]);
    for (const k of ['start', 'end', 'until'])
      if (k in b)
        b[k] = b[k] ? (a === 'event' ? wallTime(b[k], b.zone) : new Date(b[k]).getTime()) : null;

    if (a === 'offer') {
      b.enabled = b.enabled === 'yes';
      b.bundle = items(b.bundle);
      if (!b.id) delete b.id;
    }
    if (a === 'mail') {
      b.push = b.push === 'yes';
      b.ids = b.ids.split(/[\s,]+/).filter(Boolean);
      b.gift = items(b.gift || '');
    }
    if (a === 'house') {
      b.world = house.world;
      b.season = house.season;
    }
    await api(a, b);
    await load();
    msg('Изменение сохранено.');
  });
});
$('refresh').onclick = () => run(load);
try {
  await start();
} catch (e) {
  login();
  if (!e.message.includes('одноразовым')) msg(e.message);
}
setInterval(() => {
  if (me && section === 'dashboard' && !busy && !document.hidden) run(load);
}, 15000);
