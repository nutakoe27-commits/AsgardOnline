import { lessonView } from './lobby-lessons.mjs';
import { badge, esc, externalLink, facts, icon, link, table } from './live-lobby-view.mjs';
import { HOUR, STEP, col, row } from './league-map.mjs';
import { buildingPrerequisite } from './kingdom-engine.mjs';
import { buildings, jobs, materials, outposts, outpostProfiles } from './kingdom-economy.mjs';
import { companies } from './kingdom-war.mjs';
import { gods } from './kingdom-season.mjs';
import { disciplines, knowledge, traditionGroups, traditions } from './kingdom-progress.mjs';
import { kingdomLessons } from './live-lobby-training.mjs';
import { accountPreferences, applyCosmetics, deviceSettings, saveDeviceSettings, shortcutLabels, supportedLocale } from './lobby-preferences.mjs';

const endpoint = '/api/lobby-account/';
const headings = {
  emblems: 'Гербы', banners: 'Знамёна', portraits: 'Портреты',
  interface: 'Интерфейс', settlements: 'Поселения', seasonal: 'Сезонные коллекции',
};
const rankTitles = {
  glory: ['Великие конунги', 'Слава'], war: ['Завоеватели', 'Победы в сражениях'],
  sea: ['Мореплаватели', 'Морские экспедиции'],
  trade: ['Купцы', 'Исполненные торговые договоры'], build: ['Зодчие', 'Развитие поселений и сооружений'],
  faith: ['Избранники богов', 'Мифологические подвиги'], diplomacy: ['Дипломаты', 'Политическое влияние'],
};
const statsLabels = {
  completed: 'Завершённые сезоны', population: 'Жители', settlements: 'Поселения', settlementsFounded: 'Основано поселений',
  companies: 'Дружины', outposts: 'Аванпосты', battles: 'Победы', victories: 'Победы',
  expeditions: 'Экспедиции', voyages: 'Морские экспедиции и порты', tradeContracts: 'Торговые договоры',
  trades: 'Торговые договоры', honours: 'Мифологические подвиги', sacred: 'Мифологические подвиги',
  fellowship: 'Союзы', influence: 'Влияние', sites: 'Аванпосты', built: 'Развитие владений',
  buildings: 'Развитие владений', produced: 'Произведено ресурсов', glory: 'Слава', explored: 'Разведано гексов',
};
const modes = { classic: 'Классический', accelerated: 'Ускоренный', swift: 'Ускоренный', match: 'Матч', private: 'Приватный' };
const empty = (description) => '<p class="muted">' + esc(description) + '</p>';
const heading = (title, art = '') => '<div class="split"><h2>' + esc(title) + '</h2>' + (art ? symbol(art) : '') + '</div>';
const symbol = (art) => '<span class="account-symbol">' + icon(art) + '</span>';
const panel = (title, content, art = '') => '<section class="panel stack">' + heading(title, art) + content + '</section>';
const hidden = (values) => Object.entries(values).map(([name,value]) =>
  '<input type="hidden" name="' + esc(name) + '" value="' + esc(value) + '">').join('');
const actionForm = (kind, values, label, style = '') =>
  '<form data-endpoint="' + endpoint + kind + '">' + hidden(values) +
  '<button class="' + esc(style) + '">' + esc(label) + '</button></form>';
const paths = (kind, query) => endpoint + kind + (query?.size ? '?' + query.toString() : '');
const tabs = (values) => Object.entries(values).map(([key, label]) => [key, Array.isArray(label) ? label[0] : label]);
const scoped = (base, query) => base + (query.size > 0 ? '?' + query.toString() : '');
const cleanParams = (values) => new URLSearchParams(Object.entries(values)
  .filter(([, value]) => value !== undefined && value !== null && value !== ''));
const contextQuery = (context) => context?.query instanceof URLSearchParams ? context.query : new URLSearchParams();
const accountLocale = (account) => supportedLocale(account?.preferences?.locale ?? account?.locale);
const value = (amount, locale = 'ru-RU') => Number.isFinite(amount) ? new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(amount) : '—';
const localDate = (stamp, locale = 'ru-RU') => Number.isFinite(stamp) ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(stamp) : '';
const status = (item) => item.equipped ? badge('Применено', 'good') : item.owned ? badge('Получено', 'good') :
  item.claimable ? badge('Доступно') : badge('Закрыто');

function archiveLink(record, action = 'entry') {
  return scoped('sagas/' + action, cleanParams({ sagaWorld: record.world, sagaSeason: record.season }));
}

function archiveName(record = {}) { return record.name || record.title || 'Сезон'; }
function worldName(record = {}) { return record.worldName || record.worldTitle || record.world; }
function assignments(accounts) {
  const rows = new Map(Object.entries(accounts ?? {}).filter(([key, amount]) =>
    statsLabels[key] && Number.isFinite(amount) && (key !== 'voyages' || !Number.isFinite(accounts.expeditions)))
    .map(([key, amount]) => [statsLabels[key], value(amount)]));
  for (const [kind, amount] of Object.entries(accounts?.produced ?? {}))
    if (Object.hasOwn(materials, kind) && Number.isFinite(amount)) rows.set('Произведено · ' + materials[kind].toLowerCase(), value(amount));
  return [...rows];
}
function rowItems(rows) {
  return '<ul class="account-rows">' + rows.map(({ title, detail, art, tail = '' }) =>
    '<li>' + symbol(art) + '<div><strong>' + esc(title) + '</strong>' +
    (detail ? '<p class="muted">' + esc(detail) + '</p>' : '') + '</div>' + tail + '</li>').join('') + '</ul>';
}
function appearance(account) {
  const tones = account?.cosmetics ?? {};
  const tint = tones.emblems?.tone;
  const tone = /^#[\da-f]{6}$/i.test(tint || '') ? ' style="--crest-tint:' + tint + '"' : '';
  return '<div class="account-crest"' + tone + '>' + icon(tones.portraits?.art ?? tones.emblems?.art ?? 'home') + '</div>';
}
function seasonalSeal(account) {
  const seal = account?.cosmetics?.seasonal;
  return seal ? '<p class="row">' + icon(seal.art) + '<span>' + esc(seal.name) + '</span></p>' : '';
}
function detailRows(archive, context, locale) {
  const records = archive.map((record) => ({ title: archiveName(record), art: 'journal',
    detail: [worldName(record), 'Сезон ' + record.season, localDate(record.finished, locale),
      record.place && record.place + '-е место'].filter(Boolean).join(' · '),
    tail: link('Читать сагу', archiveLink(record)) }));
  return records.length ? rowItems(records) : empty('Завершённых сезонов пока нет. Итоги появятся после окончания первого сезона.') +
    '<div>' + link('Мои миры', scoped('worlds/mine', cleanParams({ world: context?.world }))) + '</div>';
}

function sagaImage(record) {
  if (!record?.tiles?.length || typeof document === 'undefined') return '';
  const coordinates = record.tiles.map(({ k }) => [col(k) + (row(k) & 1) * .5, row(k) * .866]);
  const x = coordinates.map((point) => point[0]);
  const y = coordinates.map((point) => point[1]);
  const left = Math.min(...x), top = Math.min(...y);
  const width = Math.max(...x) - left;
  const height = Math.max(...y) - top;
  const unit = Math.min(37, 800 / (width + 1), 335 / (height + 1));
  const canvas = document.createElement('canvas');
  canvas.width = 880;
  canvas.height = 405;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const offsetX = (canvas.width - width * unit) / 2;
  const offsetY = (canvas.height - height * unit) / 2;
  const colors = { Grassland: '#d3d5a5', Plains: '#e3d3a7', Forest: '#b9c9a5', Hill: '#d2bd9f',
    Mountain: '#d4cfc0', Coast: '#b8d5ca', Ocean: '#83afac', Desert: '#e8d1a6' };
  const sites = new Map((record.cities ?? []).map((city) => [city.k, city]));
  for (const post of record.posts ?? []) if (!sites.has(post.k)) sites.set(post.k, post);
  ctx.fillStyle = '#ede2c9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  record.tiles.forEach((tile, index) => {
    const [x, y] = coordinates[index];
    const px = (x - left) * unit + offsetX, py = (y - top) * unit + offsetY;
    ctx.beginPath();
    for (let edge = 0; edge < 6; edge++) {
      const angle = (edge - 1.5) * Math.PI / 3;
      const x = px + Math.cos(angle) * unit / Math.sqrt(3), y = py + Math.sin(angle) * unit / Math.sqrt(3);
      if (edge) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = colors[tile.ground] || '#c5c6ad';
    ctx.fill();
    ctx.strokeStyle = tile.owned ? '#436657' : '#9a9682';
    ctx.lineWidth = tile.owned ? 2 : 1;
    ctx.stroke();
    if (sites.has(tile.k)) {
      ctx.fillStyle = tile.k === record.capital ? '#254d48' : '#7b5731';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(unit * .16, 2), 0, 2 * Math.PI);
      ctx.fill();
    }
  });
  return canvas.toDataURL('image/png');
}

function sagaDetail(archive, tab, context, locale, publishable) {
  const query = contextQuery(context);
  const record = archive.find((item) => item.world === query.get('sagaWorld') && item.season === Number(query.get('sagaSeason')));
  if (!record) return panel('Сага не найдена', empty('Выберите доступный сезон из вашей летописи.') + link('К летописи', 'sagas/chronicle'));
  const name = archiveName(record);
  const stats = () => [
    ['Титул', esc(record.title && record.title !== name ? record.title : '—')],
    ['Итоговое место', value(record.place, locale)],
    [Number.isFinite(record.glory) ? 'Слава' : 'Очки', value(record.glory ?? record.score, locale)],
  ];
  if (tab === 'share') {
    if (!publishable) return panel('Карточка саги скрыта', empty('Измените видимость профиля, чтобы подготовить карточку для публикации.') +
      link('К настройкам приватности', 'settings/account'));
    return '<div class="toolbar">' + link('К итогам сезона', archiveLink(record)) + '</div><article class="panel saga-share">' +
      '<div class="world-art art-atlas" aria-hidden="true"></div><div class="stack"><p class="eyebrow">Асгард Онлайн · Сага</p><h2>' + esc(name) +
      '</h2><p>' + esc(worldName(record)) + ' · сезон ' + record.season + '</p>' + facts(stats()) +
      '</div></article>' + panel('Поделиться сагой', '<p class="muted">В изображение входят название, титул, итоговое место и очки.</p><div class="toolbar">' +
      '<button class="primary" data-save-saga="' + esc(JSON.stringify({ name, world: worldName(record), season: record.season,
        title: record.title !== name ? record.title : null, place: record.place, points: record.glory ?? record.score })) +
      '">Скачать карточку PNG</button></div>');
  }
  const map = sagaImage(record.map);
  const north = record.north ? panel('Рейтинги Севера', ['human', 'mixed', 'pve'].map((key, index) => {
    const category = ['Игроки', 'Все кланы', 'Дела Севера'][index];
    const rows = record.north[key] ?? [];
    return rows.length ? table(['Место', 'Клан', 'Очки'],
      rows.map(row => [esc(row.rank), esc(row.name) + (row.self ? ' · Вы' : row.npc ? ' · ИИ' : ''), esc(row.score)]),
      category) : '';
  }).join(''), 'crown') : '';
  const deeds = record.north ? record.deeds?.filter(d => d.deed?.startsWith('north-')) : null;
  const achievements = deeds?.length ? panel('Живой Север', rowItems(deeds.map(d => ({
    title: d.text, detail: 'Игровой час ' + d.tick + (d.glory ? ' · Слава +' + d.glory : ''), art: 'journal',
  }))), 'journal') : '';
  const events = (record.events ?? record.deeds ?? []).slice(0, 40);
  return '<div class="stack"><div>' + link('К летописи', 'sagas/chronicle') + '</div><div class="grid-2"><div class="stack">' +
    panel(name, '<p class="muted">' + esc(worldName(record)) + ' · сезон ' + record.season + ' · завершён</p>' + facts(stats()) +
      (publishable ? '<div>' + link('Поделиться сагой', archiveLink(record, 'share'), 'primary') + '</div>' :
        empty('Приватность профиля закрывает публикацию карточки.')), 'crown') +
    achievements + north + panel('Главные события', events.length ? rowItems(events.map((event) => ({ title: event.text,
      detail: Number.isSafeInteger(event.tick) ? 'Игровой час ' + event.tick : '', art: 'journal' }))) :
      empty('События этого сезона не попали в архив.'), 'journal') + '</div><div class="stack">' +
    panel('Итоговая карта', map ? '<img class="saga-map" alt="Разведанные окрестности владений" src="' + map +
      '"><p class="muted">Выделены владения на момент завершения сезона. Тёмная отметка обозначает столицу.</p>' +
      rowItems((record.map.cities ?? []).slice(0, 12).map((city) => ({ title: city.name,
        detail: (col(city.k) + 1) + ' / ' + (row(city.k) + 1), art: 'home' }))) :
      empty('Для этого сезона сохранена таблица итогов. Архивной карты в записи нет.'), 'map') +
    panel('Итоги королевства', assignments(record.stats).length ? facts(assignments(record.stats)) :
      empty('Для этого сезона доступна только итоговая позиция.'), 'crown') + '</div></div></div>';
}

function cosmeticDetail(item, equipped) {
  return '<article class="panel cosmetic-tile stack"><div class="cosmetic-illustration" style="--cosmetic:' + esc(item.tone) + '">' +
    icon(item.art) + '</div><p class="eyebrow">' + esc(headings[item.category]) + '</p><div><h3>' + esc(item.name) +
    '</h3><p class="muted">' + esc(item.text) + '</p></div><div class="split">' + status(item) +
    (equipped ? actionForm('cosmetics', { action: 'remove', item: item.id }, 'Снять') :
      item.owned ? actionForm('cosmetics', { action:'equip', item: item.id }, 'Применить', 'primary') :
      item.claimable ? actionForm('cosmetics', { action:'claim', item: item.id }, 'Получить', 'primary') : '') +
    '</div>' + (item.requirement && !item.owned ? empty('Условие · ' + item.requirement) : '') + '</article>';
}

function sagas(tab, account, context) {
  const locale = accountLocale(account);
  if (tab === 'entry' || tab === 'share') return sagaDetail(account.archive, tab, context, locale, account.preferences.visibility === 'public');
  if (tab === 'chronicle') return panel('Завершённые сезоны', detailRows(account.archive, context, locale)) +
    panel('Действующие владения', account.active.length ? rowItems(account.active.map((record) => ({ title: record.name || worldName(record),
      detail: 'Сезон ' + record.season, art: 'home', tail: link('К миру', scoped('realm/overview', cleanParams({ world: record.world }))) }))) :
      empty('Присоединитесь к миру, и здесь появится ваше королевство.'));
  if (tab === 'achievements') {
    const list = (items) => items.length ? rowItems(items.map((item) => ({ title: item.label,
      detail: value(item.count, locale) + ' / ' + item.required, art: 'crown',
      tail: item.earned ? badge('Выполнено', 'good') : badge('В процессе') }))) : empty('Список пока пуст.');
    return '<div class="grid-2">' + panel('Выполнено', list(account.achievements.filter((item) => item.earned)), 'crown') +
      panel('Доступные испытания', list(account.achievements.filter((item) => !item.earned)), 'journal') + '</div>';
  }
  if (tab === 'collection') return '<div class="stack"><div>' + link('К лавке', 'shop') + '</div><div class="grid-3">' +
    account.collection.map((item) => cosmeticDetail(item, item.equipped)).join('') + '</div></div>';
  if (tab === 'stats') {
    const rows = assignments(account.stats).map(([name, amount]) => [esc(name), esc(amount)]);
    return panel('Статистика по сезонам и матчам', table(['Показатель', 'Итог'], rows, 'Накопленные результаты') +
      empty('Для старых сезонов учтены показатели, которые сохранились в архиве.'), 'crown');
  }
  return '<div class="stack"><section class="panel account-profile">' + appearance(account) +
    '<div class="stack"><h2>' + esc(account.name) + '</h2><p class="muted">Профиль игрока</p>' + seasonalSeal(account) + '<div class="toolbar">' +
    (account.preferences.visibility === 'public' ? link('Публичный профиль', 'honour/player-' + account.player) :
      link('Настройки приватности', 'settings/account')) + link('Коллекция', 'sagas/collection') +
    '</div></div></section><div class="grid-2">' +
    panel('Общая статистика', facts([['Сезоны', value(account.stats.completed, locale)],
      ['Достижения', value(account.achievements.filter((item) => item.earned).length, locale)],
      ['Матчи', value(account.matches, locale)]]), 'crown') +
    panel('Летопись', detailRows(account.archive.slice(0, 3), context, locale), 'journal') + '</div></div>';
}

function choice(label, name, items, selected) {
  return '<label class="account-input"><span>' + esc(label) + '</span><select name="' + esc(name) + '">' +
    items.map(([id, title]) => '<option value="' + esc(id) + '"' +
      (String(id) === String(selected ?? '') ? ' selected' : '') + '>' + esc(title) + '</option>').join('') + '</select></label>';
}

function honour(tab, data) {
  if (tab.startsWith('player-')) {
    return '<div class="stack"><div>' + link('К залу славы', 'honour') + '</div><section class="panel account-profile">' +
      appearance(data) + '<div><h2>' + esc(data.name) + '</h2><p class="muted">Публичный профиль</p>' + seasonalSeal(data) + '</div></section>' +
      panel('Опубликованные результаты', data.standings.length ? table(['Мир', 'Сезон', 'Королевство', 'Слава'],
        data.standings.map(({ world, worldName, season, name, metrics }) =>
          [esc(worldName || world), value(season), esc(name), value(metrics.glory)]), 'Результаты в открытых мирах') :
        empty('У игрока пока нет результатов открытых сезонов.'), 'crown') + '</div>';
  }
  const { rows, filter, seasons, worlds, modes: variants, more } = data;
  const [title, metric] = rankTitles[filter.metric] ?? rankTitles.glory;
  const keys = cleanParams({ world: filter.world, season: filter.season, mode: filter.mode, period: filter.period });
  const href = (nextPage) => scoped('honour/' + filter.metric, cleanParams({ ...Object.fromEntries(keys), page: nextPage }));
  const filters = '<form class="stack" data-ranking-filter="' + esc(filter.metric) + '"><div class="account-filters">' +
    choice('Мир', 'world', [['', 'Все миры'], ...worlds], filter.world) +
    choice('Сезон', 'season', [['', 'Все сезоны'], ...seasons.map((item) => [item, '№ ' + item])], filter.season) +
    choice('Режим', 'mode', [['', 'Все режимы'], ...variants.map((item) => [item, modes[item] ?? item])], filter.mode) +
    choice('Период', 'period', [['all', 'Всё время'], ['30', 'Последние 30 дней'], ['365', 'Последний год']], filter.period) +
    '</div><div><button class="primary">Показать результаты</button></div></form>';
  return '<div class="stack">' + panel('Фильтры', filters) + panel(title, rows.length ?
    table(['Место', 'Королевство', 'Мир и сезон', metric],
      rows.map((entry) => [entry.place, entry.profile ? link(entry.name, 'honour/player-' + entry.profile) :
        esc(entry.name), esc(worldName(entry)) + ' · № ' + entry.season, value(entry.score)]), metric) +
      '<div class="toolbar">' + (filter.page > 0 ? link('Предыдущая страница', href(filter.page - 1)) : '') +
      (more ? link('Следующая страница', href(filter.page + 1)) : '') + '</div>' :
    empty('За выбранный период результатов нет. Измените мир, режим или период.'), 'crown') + '</div>';
}

const ruleCost = (cost) => Object.entries(cost ?? {}).map(([kind, amount]) => materials[kind] + ' ' + amount).join(' · ');
const buildingRules = Object.entries(buildings).map(([id, item]) => {
  const req = buildingPrerequisite({ progress: { learned: [] }, title: 'chieftain' }, id);
  const detail = [
    item.capitalOnly && 'Строится в столице.',
    req?.knowledge && 'Требуется знание «' + knowledge[req.knowledge]?.label + '».',
    req?.text, ruleCost(item.cost), item.work + ' работы',
    item.storage && 'Вместимость · ' + ruleCost(item.storage),
    item.housing && '+ ' + item.housing + ' мест для жителей',
  ].filter(Boolean).join(' · ');
  return { id: 'building-' + id, title: item.label, section: 'Здания', detail, art: 'building' };
});
const articles = [
  ...buildingRules,
  ...Object.entries(outposts).map(([id, item]) => ({ id, title: item.label, section: 'Аванпосты', art: 'building',
    detail: [item.effect, ruleCost(item.cost), item.work + ' работы',
      item.job && 'Работники · ' + jobs[item.job] + ' · добыча ' + item.yield + ' за игровой час',
      id === 'mine' && outpostProfiles.mine.industry.effect].filter(Boolean).join(' · ') })),
  ...Object.entries(companies).map(([id, item]) => ({ id, title: item.label, section: 'Отряды', art: 'army',
    detail: [item.people + ' бойцов', 'Атака ' + item.attack, 'Защита ' + item.defence, 'Провизия за час ' + item.upkeep,
      item.cost && ruleCost(item.cost), item.building && 'Постройка · ' + buildings[item.building]?.label,
      item.canAutoScout && 'Авторазведка открывает ближние земли вокруг места старта. При видимой угрозе отряд останавливается.'].filter(Boolean).join(' · ') })),
  ...Object.entries(materials).map(([id, title]) => ({ id: 'material-' + id, title, section: 'Ресурсы', art: 'resource',
    detail: Object.values(outposts).filter((entry) => entry.material === id).map((entry) => entry.label).join(', ') ||
      'Обмен через рынок и торговые договоры.' })),
  ...Object.entries(knowledge).map(([id, item]) => ({ id, title: item.label, section: 'Знания', art: 'knowledge',
    detail: disciplines[item.path] + ' · ' + item.points + ' очков знаний. ' + item.unlock })),
  ...Object.entries(traditions).map(([id, item]) => ({ id, title: item.label, section: 'Традиции', art: 'journal',
    detail: traditionGroups[item.slot] + ' · ' + item.cost + ' влияния · ' + knowledge[item.after]?.label + '. ' + item.effect })),
  ...Object.entries(gods).map(([id, item]) => ({ id, title: item.label, section: 'Пантеон', art: 'gods',
    detail: item.rite + ' · ' + ruleCost({ [item.material]: item.amount }) + ' · благосклонность ' + item.favour +
      ' · базовая длительность ' + item.duration + ' и восстановление ' + item.cooldown + ' игровых часов. ' + item.effect })),
  { id: 'north-meeting', title: 'Как встретить соседей', section: 'Живой Север', art: 'map',
    detail: 'Первая высадка проходит на учебной карте. В публичном мире отправьте разведчиков за туман войны. Откройте найденное поселение или раздел «Дипломатия». Отметка «ИИ» отличает независимый клан от другого игрока. Соседи меняют запасы, интересы и цели даже в ваше отсутствие.' },
  { id: 'north-trade', title: 'Обмен и поручения', section: 'Живой Север', art: 'resource',
    detail: 'Узнайте, что нужно соседу и что он предлагает. Местный обмен с ИИ возможен до открытия рынка. Ограничения на торговлю с игроками сохраняются. Проверьте цену, срок и результат перед подтверждением. Взятое поручение нужно выполнить вовремя.' },
  { id: 'north-talk', title: 'Отношения и споры', section: 'Живой Север', art: 'journal',
    detail: 'Отношение к вам меняется от −100 до +100. Доверие зависит от выполненных обещаний. Спор за землю повышает напряжённость даже у друзей. Откройте «Переговоры» и изучите мирные варианты. В «Сведениях» видны причины последних изменений, в «Военных действиях» — условия конфликта.' },
  { id: 'north-raid', title: 'Предупреждения и защита', section: 'Живой Север', art: 'army',
    detail: 'Защита от игроков и защита от первого набега ИИ действуют отдельно. В первые 24 игровых часа возможны встречи и поручения. До первого набега придёт предупреждение. Время на ответ указано в реальных часах и минутах. В «Дипломатии» откройте «В ваше отсутствие» и решите, как встречать угрозы без вас.' },
  { id: 'movement', title: 'Маршрут и игровое время', section: 'Механики', art: 'map',
    detail: 'Основной переход длится ' + STEP / 60_000 + ' минут при обычной скорости. За игровой час проходит ' + HOUR / STEP +
      ' переходов. Дороги, переправы и занятые проходы меняют срок. Перед подтверждением карта показывает маршрут и ожидаемое прибытие.' },
  { id: 'watch', title: 'Туман войны', section: 'Механики', art: 'map',
    detail: 'Ранее разведанная местность остаётся на карте. Положение чужих отрядов открывается только в пределах текущей видимости.' },
  { id: 'supply', title: 'Снабжение', section: 'Механики', art: 'army',
    detail: 'Дружины расходуют провизию и получают снабжение в досягаемости своих поселений и действующих аванпостов.' },
];
const lessons = Object.entries(kingdomLessons).map(([id, item]) => ({ ...item, id, section: 'Сценарии' }));
const searchable = (item, path) => '<li data-search-item="' + esc(item.title + ' ' + item.section + ' ' + item.detail) +
  '">' + symbol(item.art) + '<div><h3>' + esc(item.title) + '</h3><p class="muted">' + esc(item.detail) +
  '</p></div>' + link('Открыть', path) + '</li>';

function book(tab, context) {
  const mode = context?.id === 'guide' || globalThis.location?.hash.startsWith('#guide') ? 'guide' : 'book';
  const base = (next) => scoped(mode + '/' + next, contextQuery(context));
  if (tab === 'search') return panel('Поиск по сценариям и статьям', '<div data-search-scope class="stack">' +
    '<label class="account-input book-search">Найти<input type="search" data-search autocomplete="off" placeholder="Например, железная шахта"></label>' +
    '<ul class="account-rows">' + [...articles.map((item) => searchable(item, base('article-' + item.id))),
      ...lessons.map((item) => searchable(item, base('lesson-' + item.id)))].join('') +
    '</ul><p data-search-empty hidden>По вашему запросу ничего не найдено.</p></div>');
  if (tab.startsWith('lesson-')) {
    const lesson = lessons.find((item) => item.id === tab.slice(7));
    return lesson ? lessonView(lessons, base, context.landing, lesson) :
      panel('Сценарий не найден', link('К сценариям', base('lessons')));
  }
  if (tab.startsWith('article-') || ['iron', 'mine', 'scout'].includes(tab)) {
    const slug = tab.startsWith('article-') ? tab.slice(8) : tab === 'iron' ? 'mine' : tab;
    const item = articles.find((record) => record.id === slug);
    return item ? panel(item.title, '<p class="eyebrow">' + esc(item.section) + '</p><p>' + esc(item.detail) +
      '</p><div class="toolbar">' + link('К энциклопедии', base('encyclopedia')) +
      (['mine', 'scout'].includes(slug) ? link(slug === 'mine' ? 'Урок экономики' : 'Урок разведки',
        base(slug === 'mine' ? 'lesson-economy' : 'lesson-territory')) : '') + '</div>', item.art) :
      panel('Статья не найдена', link('К энциклопедии', base('encyclopedia')));
  }
  if (tab === 'encyclopedia') return '<div class="stack"><div>' + link('Поиск по книге знаний', base('search'), 'primary') +
    '</div><div class="grid-2">' + [...new Set(articles.map((item) => item.section))]
      .map((section) => panel(section, '<ul class="account-rows">' + articles.filter((item) => item.section === section)
        .map((item) => searchable(item, base('article-' + item.id))).join('') + '</ul>')).join('') + '</div></div>';
  return lessonView(lessons, base, context.landing);
}

function shop(tab, items) {
  const preview = tab.startsWith('preview-') && items.find((item) => item.id === tab.slice(8));
  if (preview) return '<div class="stack"><div>' + link('К лавке', 'shop/' + preview.category) + '</div>' +
    '<div class="grid-2">' + cosmeticDetail(preview, preview.equipped) +
    panel('Как выглядит', '<div class="account-profile account-preview" style="--preview-tint:' + esc(preview.tone) + '">' +
      '<div class="account-crest">' + icon(preview.art) + '</div><div><strong>' +
      esc(({ emblems: 'Герб вашего профиля', banners: 'Знамя дружественного отряда', portraits: 'Знак правителя',
        interface: 'Акцент меню', settlements: 'Подпись своего поселения', seasonal: 'Печать в летописи' })[preview.category]) +
      '</strong></div></div><p class="muted">Применённое оформление видно в вашей коллекции.</p>') + '</div></div>';
  if (tab !== 'all' && !Object.hasOwn(headings, tab))
    return panel('Оформление не найдено', empty('Выберите другой предмет из каталога.') + link('Вся лавка', 'shop/all'), 'chest');
  const list = tab === 'all' ? items : items.filter((item) => item.category === tab);
  return '<div class="stack"><div>' + link('Моя коллекция', 'sagas/collection') + '</div><div class="grid-3">' +
    list.map((item) => '<article class="panel cosmetic-tile stack"><div class="cosmetic-illustration" style="--cosmetic:' +
    esc(item.tone) + '">' + icon(item.art) + '</div><p class="eyebrow">' + esc(headings[item.category]) + '</p><h3>' + esc(item.name) +
    '</h3><p class="muted">' + esc(item.text) + '</p>' + (item.requirement && !item.owned ? empty(item.requirement) : '') +
    '<div class="split">' + status(item) + link('Примерить', 'shop/preview-' + item.id) + '</div></article>').join('') + '</div></div>';
}

const settingsTabs = { graphics:'Графика', interface:'Интерфейс', controls:'Управление', sound:'Звук',
  notifications:'Уведомления', accessibility:'Доступность', account:'Аккаунт' };
const checkbox = (title, key, current, detail = '') => '<label class="account-toggle"><span><strong>' +
  esc(title) + '</strong>' + (detail ? '<small>' + esc(detail) + '</small>' : '') + '</span><input type="checkbox" name="' +
  esc(key) + '"' + (current ? ' checked' : '') + '></label>';
const range = (title, key, current, min = 0, max = 100) => '<label class="account-input account-slider"><span>' +
  esc(title) + ' <output data-setting-output="' + esc(key) + '">' + current + ' %</output></span>' +
  '<input type="range" min="' + min + '" max="' + max + '" value="' + current + '" name="' + esc(key) + '"></label>';
const password = (title, name, completion) => '<label class="account-input"><span>' + esc(title) + '</span>' +
  '<input type="password" minlength="8" maxlength="128" required autocomplete="' + esc(completion) +
  '" name="' + esc(name) + '"></label>';
const save = '<div class="toolbar"><button class="primary">Сохранить настройки</button></div>';
const toggleChoice = (title, name, yes) => choice(title, name, [['true','Показывать'], ['false','Скрывать']], String(yes));

function settings(tab, data, context) {
  const device = data?.device ?? deviceSettings();
  const preferences = data?.preferences ?? {};
  const controls = {
    graphics: () => range('Начальный масштаб карты', 'zoom', device.zoom, 50, 200) +
      checkbox('Детализированные текстуры', 'painted', device.painted, 'Местность, здания и символы рисуются в выбранном стиле.') +
      checkbox('Анимации карты', 'animation', device.animation, 'Показывать движение воды и окружения.'),
    interface: () => choice('Размер текста', 'textSize', [['regular','Обычный'],['large','Увеличенный'],['largest','Крупный']],device.textSize) +
      choice('Режим панелей', 'density', [['compact','Компактный'],['expanded','Расширенный']],device.density) +
      checkbox('Контекстные подсказки', 'hints', device.hints, 'Подсказки при наведении, фокусе и удержании.'),
    controls: () => choice('Управление камерой', 'camera', [['all','Мышь, касание и клавиши'],['keyboard','Клавиши панели и карты']],device.camera) +
      '<div class="account-filters">' + Object.entries(shortcutLabels).map(([id, title]) => '<label class="account-input"><span>' +
        esc(title) + '</span><input type="text" name="key-' + id + '" value="' + device.keys[id] +
        '" autocapitalize="characters" maxlength="1" required pattern="[A-Za-z]"></label>').join('') + '</div>' +
      checkbox('Подтверждать важные приказы', 'confirmOrders', device.confirmOrders, 'Перед роспуском дружины, объявлением войны и расторжением договора.'),
    sound: () => range('Музыка', 'music', device.music) + range('Окружение', 'ambient', device.ambient) +
      range('Действия', 'effects', device.effects) + range('Сражения', 'combat', device.combat) +
      range('Уведомления', 'alerts', device.alerts),
    accessibility: () => checkbox('Повышенная контрастность', 'contrast', device.contrast, 'Более тёмные границы и надписи.') +
      choice('Цветовые обозначения', 'relations', [['classic','Обычные'],['contrast','Усиленное различие цветов']],device.relations) +
      checkbox('Уменьшить анимации', 'motion', device.motion, 'Сокращает движение и декоративные переходы.') +
      range('Масштаб интерфейса', 'scale', device.scale, 75, 150) +
      checkbox('Текстовые уведомления', 'textAlerts', device.textAlerts, 'Показывать содержание новых событий на карте.'),
  };
  if (tab === 'notifications') return panel('Уведомления', '<form class="stack" data-endpoint="' + endpoint + 'settings">' +
    toggleChoice('Военные угрозы', 'war', preferences.war) + toggleChoice('Строительство', 'construction', preferences.construction) +
    toggleChoice('Торговля', 'trade', preferences.trade) + save + '</form>');
  if (tab === 'account') return '<div class="stack">' + panel('Аккаунт', '<form class="stack" data-endpoint="' + endpoint + 'settings">' +
    choice('Язык дат и чисел', 'locale', [['ru-RU','Русский'],['en-GB','English']], preferences.locale) +
    choice('Видимость профиля', 'visibility', [['public','Публичный'],['private','Скрытый']], preferences.visibility) + save +
    '</form><div>' + link('Безопасность и способы входа',
      scoped('settings/security', cleanParams({ world: context?.query?.get('world') }))) + '</div>', 'settings') + '</div>';
  if (tab === 'security') return '<div class="grid-2">' + panel('Способ входа и сеансы',
    '<p>Вход в игровой аккаунт по имени и паролю.</p>' + facts([['Активные сеансы', data.security.sessions]]) +
    '<div>' + actionForm('security', { action: 'revoke' }, 'Завершить другие сеансы') + '</div>', 'settings') +
    panel('Изменить пароль', '<form class="stack" data-endpoint="' + endpoint + 'security">' + hidden({ action:'password' }) +
      password('Действующий пароль', 'previous', 'current-password') + password('Новый пароль', 'next', 'new-password') +
      '<p class="muted">Другие сеансы завершатся после смены пароля.</p><div><button class="primary">Изменить пароль</button></div></form>') + '</div>';
  const section = Object.hasOwn(controls, tab) ? tab : 'graphics';
  return '<section class="panel settings-panel stack">' + heading(settingsTabs[section], 'settings') +
    '<form class="stack" data-device-settings="' + esc(section) + '">' + controls[section]() +
    '<p class="muted">Параметры этого устройства.</p>' + save + '<p data-device-result role="status" hidden></p>' +
    '</form><div>' + (context?.world ? link('К миру', scoped('realm/overview', cleanParams({ world: context.world }))) :
      link('К мирам', 'worlds/mine')) + '</div></section>';
}

async function loadSettings(api, tab) {
  if (tab === 'security') return { security: await api(endpoint + 'security') };
  if (tab === 'account' || tab === 'notifications') {
    const preferences = await api(endpoint + 'settings');
    accountPreferences(preferences);
    applyCosmetics(preferences.cosmetics);
    return { preferences };
  }
  return { device: deviceSettings() };
}

function saveSaga(button) {
  const result = JSON.parse(button.dataset.saveSaga);
  const canvas = document.createElement('canvas');
  canvas.width = 980;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#f8f1e2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#315e5c';
  ctx.fillRect(0, 0, 22, canvas.height);
  const title = (text, size, weight, y) => {
    ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
    ctx.fillText(text, 64, y, 850);
  };
  title('Асгард Онлайн · Сага', 30, 650, 102);
  ctx.fillStyle = '#142f3c';
  title(result.name, 52, 740, 188);
  title(result.world + ' · сезон ' + result.season, 30, 500, 247);
  const lines = [result.title, Number.isFinite(result.place) ? result.place + '-е место' : null,
    Number.isFinite(result.points) ? 'Результат · ' + value(result.points) : null].filter(Boolean);
  lines.forEach((line, i) => title(line, 32, 650, 330 + i * 58));
  const download = document.createElement('a');
  download.href = canvas.toDataURL();
  download.download = 'saga-' + result.season + '.png';
  download.click();
}

if (typeof document !== 'undefined') {
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (form.matches('[data-ranking-filter]')) {
      event.preventDefault();
      location.hash = scoped('honour/' + form.dataset.rankingFilter, cleanParams(Object.fromEntries(new FormData(form))));
    }
    if (!form.matches('[data-device-settings]')) return;
    event.preventDefault();
    const update = {};
    for (const input of form.elements) {
      if (!input.name) continue;
      if (input.name.startsWith('key-')) {
        (update.keys ??= {})[input.name.slice(4)] = input.value.trim();
      } else update[input.name] = input.type === 'checkbox' ? input.checked :
        input.type === 'range' ? input.valueAsNumber : input.value;
    }
    const result = form.querySelector('[data-device-result]');
    try { saveDeviceSettings(update); result.textContent = 'Настройки сохранены.'; }
    catch (error) { result.textContent = error.message; }
    result.hidden = false;
  });
  document.addEventListener('input', (event) => {
    const input = event.target;
    if (input.type !== 'range' || !input.form?.matches('[data-device-settings]')) return;
    const output = [...input.form.querySelectorAll('output')].find((item) => item.dataset.settingOutput === input.name);
    if (output) output.value = input.value + ' %';
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-save-saga]');
    if (button) saveSaga(button);
  });
}

export function accountPages() {
  const page = (title, tabs, load, render) => ({ title, tabs, load, render });
  const bookTabs = tabs({ lessons:'Обучение', encyclopedia:'Энциклопедия', search:'Поиск' });
  return {
    sagas: page('Мои саги', tabs({ profile:'Профиль', chronicle:'Летопись', achievements:'Достижения', collection:'Коллекция', stats:'Статистика' }),
      async (api) => {
        const profile = await api(endpoint + 'profile');
        accountPreferences(profile.preferences);
        applyCosmetics(profile.cosmetics);
        return profile;
      }, sagas),
    honour: page('Зал славы', tabs(rankTitles), (api, tab, context) => {
      if (tab.startsWith('player-')) return api(paths('public', cleanParams({ id: tab.slice(7) })));
      const query = new URLSearchParams(contextQuery(context));
      query.set('metric', Object.hasOwn(rankTitles, tab) ? tab : 'glory');
      return api(paths('rankings', query));
    }, honour),
    book: page('Книга знаний', bookTabs, () => null, (tab, _data, context) => book(tab, context)),
    shop: page('Лавка', tabs({ all:'Всё оформление', ...headings }), (api) => api(endpoint + 'cosmetics'), shop),
    settings: page('Настройки', tabs(settingsTabs), loadSettings, settings),
  };
}
