import { renderHome } from './lobby-home.mjs';
import { date, esc, externalLink, facts, icon, link, remaining, badge, table, scoped } from './live-lobby-view.mjs';

const modes = { classic: 'Классический сезон', swift: 'Ускоренный сезон', private: 'Матч с друзьями' };
const art = { classic: 'art-fjord', swift: 'art-coast', private: 'art-land' };
const format = (world) => world.engine === 'league' && world.mode !== 'private' ?
  (world.mode === 'swift' ? 'Прежняя лига · ускоренная' : 'Прежняя лига') :
  (world.mode === 'private' ? modes.private : 'Мидгард · ' + (modes[world.mode] ?? 'Сезон'));
const open = (world) => externalLink(world.player ? 'Продолжить игру' : 'Войти в мир', world.play, 'primary');
const ruleValues = { fame: 'Слава', straits: 'Контроль проливов', capitals: 'Захват столиц', teams: 'Два альянса',
  open: 'Свободные договоры', off: 'Отключено', myth: 'Пантеон', classic: 'Основной атлас', coast: 'Побережье',
  archipelago: 'Архипелаг', valleys: 'Речные долины', small: 'Малая карта', medium: 'Средняя карта', large: 'Большая карта' };

function preregister(world, account) {
  if (world.admissions === false && !world.booked) return '<p>Запись на высадку закрыта владельцем мира.</p>';
  return account ? '<form data-endpoint="/api/lobby-world/preregister"><input type="hidden" name="world" value="' + esc(world.id) +
    '"><input type="hidden" name="season" value="' + world.season + '">' +
    (world.booked ? '<input type="hidden" name="cancel" value="true">' : '') + '<button class="primary">' +
    (world.booked ? 'Отменить запись' : 'Записаться') + '</button></form>' : link('Войти для записи', 'account/login?next=next-' + encodeURIComponent(world.id), 'primary');
}

function entryTerms(entry) {
  if (!entry.eligible) return '<p>' + esc(entry.reason) + '</p>';
  const packageDetails = [
    ['Поселения', entry.settlements], ['Жители', entry.population], ['Дружины', entry.companies],
    ...(entry.buildings.length ? [['Постройки в столице', esc(entry.buildings.join(', '))]] : []),
    ...(entry.outposts.length ? [['Аванпосты', esc(entry.outposts.join(', '))]] : []),
    ...(entry.knowledge.length ? [['Открытые знания', esc(entry.knowledge.join(', '))]] : []),
    ['Запасы', esc(entry.supply)],
    ['Защита', entry.phase === 'finale' ? 'До конца сезона' : remaining(entry.protectionHours * 3_600_000)],
  ];
  return '<div class="entry-package">' + facts(packageDetails) + '</div>' + (entry.boostMaxPercent ?
    '<p>Базовое хозяйство и знания развиваются быстрее. Срок поддержки — до ' +
      remaining((entry.boostHours ?? entry.protectionHours) * 3_600_000) +
      ' с момента высадки. Размер поддержки зависит от развития клана и других участников.</p>' : '') +
    (entry.phase === 'finale' ? '<p>Откроются финальные испытания и PvE. Клан участвует вне общего рейтинга.</p>' : '');
}

function worldCard(world, data, kind, details = false) {
  const upcoming = kind === 'upcoming';
  const fragment = 'worlds/' + (upcoming ? 'next-' : 'world-') + world.id;
  const canPlay = data.account && (world.accessible || world.player && !world.finished);
  const entry = !upcoming && world.entry;
  const actions = (upcoming ? preregister(world, data.account) : entry?.eligible && !world.player ?
    link('Условия высадки', fragment, 'primary') : canPlay ? open(world) :
      entry?.phase === 'registration' && !world.finished ? link('Следующий сезон', 'worlds/next-' + world.id, 'primary') : '') +
    (!upcoming && canPlay && world.engine === 'kingdom' && world.player ?
      link('Управление', scoped('realm/overview', world.id)) : '');
  const more = entry?.eligible && !world.player ? '' : link('Подробнее', fragment);
  return '<article class="panel stack"><div class="world-art ' + (art[world.mode] || art.classic) + '" aria-hidden="true"></div>' +
    '<div class="split"><h2>' + esc(world.title) + '</h2>' +
    (world.booked ? badge('Вы записаны', 'good') : world.player ? badge('Ваш мир', 'good') : '') + '</div>' +
    '<p class="muted">' + esc(format(world)) + ' · сезон ' + world.season + '</p>' +
    (entry ? '<div class="entry-phase"><strong>' + esc(entry.label) + '</strong><span>День ' + entry.day + ' / ' +
      entry.totalDays + '</span><progress aria-label="День сезона" value="' + entry.day + '" max="' + entry.totalDays + '"></progress></div>' : '') +
    facts([['Участники', world.count + ' / ' + world.limit], ['Экономика', '×' + world.speed], ['Движение', '×' + world.movement],
      ['Длительность', remaining(world.end - world.start)]]) +
    '<div class="split"><p>' + (upcoming ? 'Открытие ' + date(world.start) : 'До конца ' + remaining(world.end - data.now)) + '</p>' +
    (details ? '' : '<div class="toolbar">' + more + actions + '</div>') + '</div></article>';
}

function worldDetails(world, data, upcoming) {
  if (!world) return '<section class="panel stack"><h2>Мир недоступен</h2>' + link('К списку миров', 'worlds/open') + '</section>';
  const rules = world.rules;
  const victory = ruleValues[rules?.victory] || 'Место по славе в конце сезона';
  const fields = [['Карта', ruleValues[rules?.mapType] || 'Северный атлас'], ['Размер', ruleValues[rules?.size] || 'Общий мир'],
    ['Условия победы', victory], ['Дипломатия', ruleValues[rules?.diplomacy] || 'По правилам сезона']];
  const entry = world.reservedFull ? '<p>Свободные места временно зарезервированы. Проверьте другие миры или запись на новый сезон.</p>' + link('Другие миры','worlds/open') :
    upcoming ? preregister(world, data.account) :
    world.accessible || world.player && !world.finished ?
      (data.account ? open(world) : link('Войти', 'account/login?next=world-' + encodeURIComponent(world.id), 'primary')) :
      data.upcoming.some(({ id }) => id === world.id) ?
        link('Запись на следующий сезон', 'worlds/next-' + world.id, 'primary') : '<p>Высадка сейчас закрыта.</p>';
  const listing = upcoming ? 'worlds/upcoming' : world.engine === 'league' ? 'worlds/legacy' : 'worlds/open';
  return '<div class="stack"><div>' + link('К списку миров', listing) +
    '</div><div class="grid-2 world-details">' + worldCard(world, data, upcoming ? 'upcoming' : '', true) +
    '<section class="panel stack"><h2>Правила · ' + esc(world.title) + '</h2>' +
    (!upcoming && world.entry && !world.player ? '<h3>Условия высадки</h3>' + entryTerms(world.entry) : '') +
    '<div class="toolbar">' + entry + (!upcoming && world.entry ?
      link('Текущий рейтинг', 'worlds/observe-' + world.id) : '') + '</div>' +
    facts(fields.map(([label, value]) => [label, esc(value)])) +
    (world.player?.politics != null ? '<p>Текущие войны вашего дома · ' + world.player.politics + '</p>' :
      '<p class="muted">Политические сведения открываются в пределах разведанной карты после высадки.</p>') +
    '</section></div></div>';
}

function watchSeason(world, ranking) {
  return '<section class="panel stack"><h2>' + esc(world.title) + ' · сезон ' + ranking.season + '</h2>' +
    link('Условия вступления', 'worlds/world-' + world.id) +
    (ranking.rows.length ? table(['Дом', 'Титул', 'Слава'], ranking.rows.map((row) =>
      [esc(row.name), esc(row.title), esc(row.glory)]), 'Текущий рейтинг') : '<p>В этом сезоне пока нет участников рейтинга.</p>') +
    '</section>';
}

function archiveView(data, tab) {
  const selected = data.archive.find((item) => tab === 'archive-' + item.world + '-' + item.season);
  if (selected?.engine === 'league') return '<section class="panel stack"><h2>' + esc(selected.title) + ' · сезон ' + selected.season +
    '</h2><p>' + date(selected.started) + ' — ' + date(selected.finished) + '</p><p>Участники · ' + selected.count + '</p>' +
    '<div class="toolbar">' + externalLink('Таблица итогов лиги', '/?legacy=1#archive') + link('К архиву', 'worlds/archive') + '</div></section>';
  if (selected) return '<section class="panel stack"><div class="split"><h2>' + esc(selected.title) + ' · сезон ' + selected.season +
    '</h2>' + link('К архиву', 'worlds/archive') + '</div><p>' + date(selected.started) + ' — ' + date(selected.finished) +
    '</p>' + table(['Дом', 'Титул', 'Слава'], selected.rows.map((row) => [esc(row.name), esc(row.title), esc(row.glory)]), 'Итоги сезона') + '</section>';
  if (!data.archive.length) return '<section class="panel stack"><h2>Архив пока пуст</h2><p>Здесь появятся итоги завершённых сезонов.</p></section>';
  return '<div class="grid-2">' + data.archive.map((item) => '<section class="panel stack"><h2>' + esc(item.title) +
    '</h2><p>Сезон ' + item.season + ' · ' + date(item.finished) + '</p><p>Участники · ' + item.count + '</p><div>' +
    link('Итоги сезона', 'worlds/archive-' + item.world + '-' + item.season) + '</div></section>').join('') + '</div>';
}

function renderWorlds(tab, { catalogue: data, ranking, observed }) {
  if (ranking && observed) return watchSeason(observed, ranking);
  if (tab === 'archive' || tab.startsWith('archive-')) return archiveView(data, tab);
  if (tab.startsWith('world-')) return worldDetails(data.worlds.find(({ id }) => id === tab.slice(6)), data, false);
  if (tab.startsWith('next-')) return worldDetails(data.upcoming.find(({ id }) => id === tab.slice(5)), data, true);
  const items = tab === 'upcoming' ? data.upcoming : tab === 'mine' ? data.worlds.filter((world) => world.player) :
    data.worlds.filter((world) => world.mode !== 'private' && (tab === 'legacy' ? world.engine === 'league' :
      world.engine === 'kingdom' && (world.accessible || (world.managed || world.entry?.phase === 'registration') &&
        world.start <= data.now && !world.finished)));
  return items.length ? '<div class="grid-2">' + items.map((item) => worldCard(item, data, tab)).join('') + '</div>' :
    '<section class="panel stack"><h2>' + (tab === 'mine' ? 'У вас пока нет миров' : 'Миров в этом списке пока нет') + '</h2>' +
    link('Открытые миры', 'worlds/open') + '</section>';
}

export function worldPages() {
  return {
    continue: { title: 'Лобби', render: renderHome },
    worlds: { title: 'Миры', tabs: [['mine','Мои миры'],['open','Открытые миры'],['upcoming','Скоро открытие'],
      ['archive','Архив'],['legacy','Прежние лиги']],
      async load(api, tab, { catalogue }) {
        const observed = tab.startsWith('observe-') && catalogue.worlds.find((world) =>
          world.id === tab.slice(8) && world.entry);
        const ranking = observed && await api('/api/kingdom/leaders?world=' + encodeURIComponent(observed.id));
        return { catalogue, ranking, observed };
      }, render: renderWorlds },
  };
}
