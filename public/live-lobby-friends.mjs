import { lobbyDefaults, lobbyOptions } from './lobby-rules.mjs';
import { badge, esc, facts, icon, link, table } from './live-lobby-view.mjs';
import { matchBounds } from './kingdom-match.mjs';
import { ground } from './kingdom-map.mjs';
import { around, col, row } from './league-map.mjs';

const endpoint = '/api/lobby/';
const tabs = [['lobbies', 'Лобби'], ['create', 'Создать матч'], ['invite', 'По приглашению'], ['presets', 'Наборы правил']];
const labels = {
  visibility: 'Видимость лобби', mapType: 'Тип карты', size: 'Размер карты', players: 'Участники',
  hours: 'Лимит времени', economy: 'Скорость экономики', movement: 'Скорость передвижения',
  victory: 'Условие победы', diplomacy: 'Дипломатия', mythology: 'Мифология', events: 'Случайные события',
};
const stateLabel = { waiting: 'Ожидает игроков', playing: 'В игре', finished: 'Завершён' };
const terrainInk = { Grassland: '#afb987', Plains: '#d9c58f', Forest: '#78927c', Hill: '#ac9275',
  Mountain: '#777c78', Coast: '#8eb5bb', Ocean: '#517986' };
const mapSamples = new Map();
const crests = ['ᛟ', 'ᛉ', 'ᛒ', 'ᛜ', 'ᛗ', 'ᛞ', 'ᚦ', 'ᛊ'];
const equippedCrests = { 'raven-crest': '♜', 'god-rune': 'ᛟ' };
const roomRoute = (id) => 'friends/room-' + id;
const selectedLabel = (key, selected) => lobbyOptions[key]?.[String(selected)] ?? 'По правилам матча';
const flatConfig = ({ rules, hours, visibility } = {}) => ({ ...lobbyDefaults, ...rules, ...(hours && { hours }), ...(visibility && { visibility }) });
const getRoomKey = (tab) => tab.startsWith('room-settings-') ? tab.slice(14) : tab.startsWith('room-') ? tab.slice(5) : null;

const hidden = (values) => Object.entries(values).map(([name, value]) =>
  '<input type="hidden" name="' + esc(name) + '" value="' + esc(value) + '">').join('');

function command(kind, next, values, label, { appearance = '', disabled = false } = {}) {
  return '<form data-endpoint="' + endpoint + kind + '" data-next="' + esc(next) + '">' + hidden(values) +
    '<button type="submit"' + (appearance ? ' class="' + appearance + '"' : '') + (disabled ? ' disabled' : '') + '>' +
    esc(label) + '</button></form>';
}

function selectField(key, config) {
  return '<label class="field"><span id="lobby-label-' + key + '">' + labels[key] +
    '</span><select name="' + key + '" aria-labelledby="lobby-label-' + key + '">' +
    Object.entries(lobbyOptions[key]).map(([value, name]) =>
      '<option value="' + value + '"' + (String(config[key]) === value ? ' selected' : '') + '>' + esc(name) + '</option>').join('') +
    '</select></label>';
}

function roomList(title, rooms, empty) {
  return '<section class="panel stack"><h2>' + title + '</h2>' + (rooms?.length ?
    table(['Матч', 'Карта', 'Участники', 'Состояние', 'Действие'], rooms.map((item) => [
      '<strong>' + esc(item.title) + '</strong><br><span class="muted">' + selectedLabel('visibility', item.visibility) + '</span>',
      item.rules ? selectedLabel('mapType', item.rules.mapType) : 'Северный атлас',
      Number(item.count) + ' из ' + Number(item.limit), stateLabel[item.state] || '',
      link('Открыть лобби', roomRoute(item.id)),
    ]), title) : '<p class="muted">' + empty + '</p>') + '</section>';
}

function directory({ rooms, open }) {
  return '<div class="stack"><div class="grid-2"><article class="panel stack"><div class="row">' + icon('friends') +
    '<h2>Создать лобби</h2></div><p>Выберите карту и правила матча.</p><div>' +
    link('Настроить матч', 'friends/create', 'primary') + '</div></article>' +
    '<article class="panel stack"><div class="row">' + icon('journal') + '<h2>Вход по приглашению</h2></div>' +
    '<p>Введите код, который прислал хозяин лобби.</p><div>' + link('Ввести код', 'friends/invite') + '</div></article></div>' +
    roomList('Мои лобби', rooms, 'У вас пока нет лобби. Создайте матч или воспользуйтесь приглашением.') +
    roomList('Открытые лобби', open, 'Сейчас открытых лобби нет. Можно создать публичный матч.') + '</div>';
}

function rulesForm(tab, data) {
  const editing = tab.startsWith('room-settings-');
  const presetOnly = tab === 'preset-new';
  const source = editing ? data.room : data.preset;
  const config = flatConfig(source);
  const submit = editing ? 'update' : presetOnly ? 'preset-save' : 'create';
  const next = presetOnly ? 'friends/presets' : 'friends/room-{id}';
  const request = globalThis.crypto.randomUUID();
  return '<form class="stack" data-endpoint="' + endpoint + submit + '" data-next="' + next + '">' +
    hidden({ configured: true, request, ...(editing && { id: data.room.id }) }) +
    '<div class="grid-2"><section class="panel stack"><h2>Участники и карта</h2>' +
    '<label class="field"><span>' + (presetOnly ? 'Название набора правил' : 'Название матча') +
    '</span><input name="title" type="text" required maxlength="48" autocomplete="off" value="' +
    esc(source?.title || '') + '"></label>' +
    ['visibility', 'mapType', 'size', 'players'].map((key) => selectField(key, config)).join('') +
    '<p class="muted">Матч рассчитан на живых игроков. Хозяин запускает игру после подтверждения готовности.</p></section>' +
    '<section class="panel stack"><h2>Правила матча</h2>' +
    ['victory', 'hours', 'economy', 'movement', 'diplomacy', 'mythology', 'events'].map((key) => selectField(key, config)).join('') +
    '<p class="muted">Для победы контролем проливов выберите побережье или архипелаг.</p></section></div>' +
    (editing ? '<p class="muted">После изменения правил игроки подтверждают готовность заново.</p>' : '') +
    '<div class="toolbar"><button type="submit" class="primary">' +
    (editing ? 'Сохранить правила' : presetOnly ? 'Сохранить набор правил' : 'Создать лобби') + '</button>' +
    (!editing && !presetOnly ? '<button type="submit" formaction="' + endpoint + 'preset-save" data-next="friends/presets">' +
      'Сохранить набор правил</button>' : '') +
    (editing ? link('К лобби', roomRoute(data.room.id)) : link('К наборам правил', 'friends/presets')) + '</div></form>';
}

function invite(code = '') {
  return '<div class="grid-2"><form class="panel stack" data-endpoint="' + endpoint + 'join" data-next="friends/room-{id}">' +
    '<h2>Подключиться к лобби</h2><label class="field"><span>Код приглашения</span>' +
    '<input type="text" name="invite" required maxlength="32" autocapitalize="off" spellcheck="false" autocomplete="off" value="' +
    esc(code) + '"></label>' +
    '<p class="muted">Код показывает хозяин лобби.</p><div><button type="submit" class="primary">Войти в лобби</button></div></form></div>';
}

function presets(items) {
  return '<div class="stack"><div class="toolbar">' + link('Новый набор правил', 'friends/preset-new', 'primary') + '</div>' +
    (items.length ? '<div class="grid-2">' + items.map((item) => {
      const config = flatConfig(item);
      return '<article class="panel stack"><h2>' + esc(item.title) + '</h2>' + ruleFacts(config) +
        '<div class="toolbar">' + link('Использовать', 'friends/create-' + item.id) +
        command('preset-delete', 'friends/presets', { id: item.id }, 'Удалить набор') + '</div></article>';
    }).join('') + '</div>' :
      '<section class="panel stack"><h2>Личные наборы правил</h2><p class="muted">Сохраните настройки, чтобы использовать их в следующих матчах.</p></section>') +
    '</div>';
}

function ruleFacts(config) {
  return facts([
    ['Карта', selectedLabel('mapType', config.mapType) + ' · ' + selectedLabel('size', config.size).toLowerCase()],
    ['Участники', selectedLabel('players', config.players)], ['Экономика', selectedLabel('economy', config.economy)],
    ['Движение', selectedLabel('movement', config.movement)], ['Победа', selectedLabel('victory', config.victory)],
    ['Лимит', selectedLabel('hours', config.hours)], ['Дипломатия', selectedLabel('diplomacy', config.diplomacy)],
    ['Мифология', selectedLabel('mythology', config.mythology)], ['События', selectedLabel('events', config.events)],
  ]);
}

function terrainSample(rules) {
  if (!rules) return '<div class="world-art art-atlas" aria-hidden="true"></div>';
  const key = [rules.mapType, rules.size, rules.players].join('/');
  if (!mapSamples.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 156;
    const ctx = canvas.getContext('2d');
    const bounds = matchBounds(rules);
    const spacing = 140 / (bounds.radius * 2 + 1);
    ctx.fillStyle = '#ece0c5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#f7eedc';
    ctx.lineWidth = .55;
    for (const k of around(bounds.center, bounds.radius)) {
      const x = canvas.width / 2 + (col(k) - col(bounds.center) + (row(k) & 1) / 2) * spacing * 1.65;
      const y = canvas.height / 2 + (row(k) - row(bounds.center)) * spacing;
      ctx.beginPath();
      for (let side = 0; side < 6; side++) {
        const angle = side * Math.PI / 3 - Math.PI / 2;
        const px = x + Math.cos(angle) * spacing, py = y + Math.sin(angle) * spacing * .72;
        if (side) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = terrainInk[ground(k, 571, rules)];
      ctx.fill();
      ctx.stroke();
    }
    mapSamples.set(key, canvas.toDataURL('image/png'));
  }
  return '<figure class="lobby-terrain"><img width="480" height="156" src="' + mapSamples.get(key) +
    '" alt="' + esc(selectedLabel('mapType', rules.mapType)) + ' · схема типа карты"><figcaption>Схема типа карты</figcaption></figure>';
}

function roomDetails(room) {
  const next = roomRoute(room.id);
  const waiting = room.state === 'waiting';
  const free = room.limit - room.count;
  const me = room.members.find((member) => member.me);
  const ready = Boolean(me?.ready);
  const config = flatConfig(room);
  const readiness = room.readyRequired ? (ready ? 'Снять готовность' : 'Я готов') : '';
  const pending = room.members.filter((member) => !member.ready).map(({ name }) => name).join(', ');
  const waitingState = waiting && room.joined && room.count >= 2 && room.readyRequired ?
    pending ? 'Ожидает готовности' : 'Все готовы' : stateLabel[room.state];
  const reason = room.count < 2 ? 'Пригласите хотя бы одного друга.' :
    room.readyRequired && pending ? 'Ожидают подтверждения: ' + pending + '.' : '';
  const enterLink = room.joined && room.state !== 'waiting' ?
    '<a class="button primary" href="' + esc(room.play) + '">' + (room.state === 'playing' ? 'К карте матча' : 'Открыть итоги матча') + '</a>' : '';
  return '<div class="stack"><div class="split"><div><h2>' + esc(room.title) + '</h2><p class="muted">' +
    selectedLabel('visibility', room.visibility) + ' · ' + (waitingState || '') +
    '</p></div>' + link('К списку лобби', 'friends/lobbies') + '</div>' +
    '<div class="grid-2"><section class="panel stack"><div class="split"><h3>Участники</h3>' +
    badge(room.count + ' из ' + room.limit) + '</div>' +
    (room.joined ? table(['Игрок и герб', 'Готовность'], room.members.map((member) =>
      ['<div class="row"><span class="room-crest" aria-hidden="true">' + esc(equippedCrests[member.emblem] || crests[member.crest - 1] || crests[0]) +
        '</span><span><strong>' + esc(member.name) + (member.me ? ' · вы' : '') + '</strong><br><span class="muted">' +
        [member.host ? 'Хозяин' : '', member.alliance ? 'Альянс ' + member.alliance : ''].filter(Boolean).join(' · ') + '</span></span></div>',
        room.readyRequired ? badge(member.ready ? 'Готов' : 'Ожидает', member.ready ? 'good' : '') : 'В лобби'])) :
      '<p class="muted">Состав виден участникам лобби.</p>') +
    '<div class="toolbar">' +
    (!room.joined && waiting ? command('join', next, { id: room.id }, free ? 'Присоединиться' : 'Мест нет',
      { appearance: 'primary', disabled: free <= 0 }) : '') +
    (room.joined && waiting && readiness ? command('ready', next, { id: room.id, ready: !ready }, readiness,
      { appearance: ready ? '' : 'primary' }) : '') +
    (room.host && waiting ? command('start', next, { id: room.id }, 'Начать матч',
      { appearance: room.canStart ? 'primary' : '', disabled: !room.canStart }) : '') +
    (room.joined && waiting ? command('leave', 'friends/lobbies', { id: room.id }, 'Покинуть лобби') : '') +
    enterLink + '</div>' +
    (room.joined && waiting && reason ? '<p class="muted">' + esc(reason) + '</p>' : '') +
    '</section><section class="panel stack">' + terrainSample(room.rules) + '<h3>Карта и правила</h3>' +
    (room.rules ? ruleFacts(config) : facts([['Режим', 'Северный атлас'], ['Лимит', selectedLabel('hours', room.hours)]])) +
    (room.invite ? '<label class="field"><span>Код приглашения</span><input readonly value="' +
      esc(room.invite) + '" aria-describedby="lobby-copy-hint"></label><p class="muted" id="lobby-copy-hint">Передайте код другу, чтобы он вошёл по приглашению.</p>' : '') +
    (room.host && waiting && room.rules ? '<div>' + link('Изменить правила', 'friends/room-settings-' + room.id) + '</div>' : '') +
    '</section></div></div>';
}

// Preserve the invitation across sign-in, never an arbitrary redirect or a join command.
export function matchReturn({ id, tab, query } = {}) {
  if (id === 'friends' || id === 'account') {
    const room = id === 'account' ? query.get('room') : getRoomKey(tab);
    if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(room)) {
      return { suffix: '?room=' + room, target: roomRoute(room) };
    }
    const invite = query.get('invite');
    if ((id === 'account' || tab === 'invite') && /^[0-9a-f]{32}$/i.test(invite)) {
      return { suffix: '?invite=' + invite, target: 'friends/invite?invite=' + invite };
    }
  }
  return { suffix: '' };
}

export function friendsPage() {
  return {
    title: 'Играть с друзьями',
    tabs,
    poll(tab) { return tab.startsWith('room-') && !tab.startsWith('room-settings-') ? 3_000 : 0; },
    async load(api, tab) {
      try {
        const key = getRoomKey(tab);
        if (key) return { room: await api(endpoint + 'room?id=' + encodeURIComponent(key)) };
        if (tab === 'presets' || tab.startsWith('create-')) {
          const result = await api(endpoint + 'presets');
          const list = result.presets || result;
          return { presets: list, preset: list.find((item) => item.id === tab.slice(7)) };
        }
        return await api(endpoint + 'rooms');
      } catch (error) {
        if (error.status === 401) return { signIn: true };
        throw error;
      }
    },
    render(tab, data, context) {
      if (data.signIn) return '<section class="panel stack"><h2>Войдите в игровой аккаунт</h2>' +
        '<p>Аккаунт нужен, чтобы создать матч и сохранить список лобби.</p><div>' +
        link('Войти', 'account/login' + matchReturn(context).suffix, 'primary') + '</div></section>';
      if (tab === 'invite') return invite(context?.query?.get('invite') ?? '');
      if (tab === 'presets') return presets(data.presets);
      if (tab === 'create' || tab.startsWith('create-') || tab === 'preset-new') return rulesForm(tab, data);
      if (tab.startsWith('room-settings-')) return data.room.host && data.room.state === 'waiting' && data.room.rules ?
        rulesForm(tab, data) : roomDetails(data.room);
      return data.room ? roomDetails(data.room) : directory(data);
    },
  };
}
