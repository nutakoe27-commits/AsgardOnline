import { esc, fmt, titleOf } from './league-council.mjs';
import {
  boosters,
  rewardCycle,
  inventoryLimit,
  supplyTasks,
  landingSupplies
} from './booster-rules.mjs';

export const leagueNames = { classic: 'Длинная лига', swift: 'Быстрая лига' };
const details = (rows) =>
  '<dl class="facts">' +
  rows.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') +
  '</dl>';
const breakdown = {
  cities: 'Города',
  population: 'Население',
  land: 'Земля',
  wonders: 'Чудеса',
  technology: 'Технологии',
  future: 'Будущее',
  villages: 'Поселения',
  retained: 'Сохранённые очки'
};
export function realDuration(ms) {
  const seconds = ms / 1000;
  if (seconds >= 86400 && seconds % 86400 === 0) return seconds / 86400 + ' сут.';
  if (seconds >= 3600) {
    const total = Math.round(seconds / 60);
    const minutes = total % 60;
    return Math.floor(total / 60) + ' ч' + (minutes ? ' ' + minutes + ' мин' : '');
  }
  if (seconds >= 60 && seconds % 60 === 0) return seconds / 60 + ' мин';
  return seconds.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' с';
}

export function leagueTabs(current, directory) {
  return (
    '<div class="switcher" role="group" aria-label="Выбор лиги">' +
    directory
      .map(
        ({id,title,speed}) =>
          '<button data-league="' +
          id +
          '" aria-pressed="' +
          (current === id) +
          '">' +
          esc(leagueNames[id] || title) +
          ' <small>×' +
          speed +
          '</small></button>'
      )
      .join('') +
    '</div>'
  );
}
export function leaderboard(result) {
  if (!result.rows.length)
    return (
      '<div class="empty"><h3>В этой лиге пока нет игроков</h3><p>Первый высадившийся дом откроет рейтинг сезона ' +
      result.season +
      '.</p><button data-tab="worlds">К мирам</button></div>'
    );
  return (
    '<div class="list-caption">Сезон ' +
    result.season +
    ' · Участников: ' +
    result.count +
    '</div><table class="ranking"><thead><tr><th>Место</th><th>Игрок и дом</th><th>Очки</th></tr></thead><tbody>' +
    result.rows
      .map(
        (r) =>
          '<tr><td><span class="rank rank-' +
          r.rank +
          '">' +
          r.rank +
          '</span></td><td><strong>' +
          esc(r.name) +
          '</strong><small>' +
          esc(r.house) +
          '</small></td><td>' +
          fmt(r.total) +
          '</td></tr>'
      )
      .join('') +
    '</tbody></table>'
  );
}
export function profilePanel(profile, account, directory) {
  const names = Object.fromEntries(directory.map(w => [w.id, leagueNames[w.id] || w.title]));
  const { worlds, matches, supplies, history } = profile;
  const houses = Object.entries(worlds).filter(([, h]) => h);
  const archives = Object.entries(history)
    .flatMap(([id, rows]) =>
      rows.map(
        (r) =>
          '<tr><td>' +
          esc(names[id] || id) +
          ' · ' +
          r.season +
          '</td><td>' +
          esc(r.name) +
          '</td><td>' +
          r.rank +
          '</td><td>' +
          fmt(r.total) +
          '</td></tr>'
      )
    )
    .join('');
  return (
    '<div class="section-head"><h2>' +
    esc(account.name) +
    '</h2><button class="atlas-action" data-logout>Выйти из аккаунта</button></div>' +
    details([
      ['Дома в лигах', houses.length],
      ['Матчи с друзьями', matches.total],
      ['Завершено матчей', matches.finished],
      ['Получено усилений', supplies.total + profile.seasonalTotals.received],
      ['Использовано усилений', supplies.total - supplies.stock + profile.seasonalTotals.spent]
    ]) +
    (houses.length
      ? '<div class="grid">' +
        houses
          .map(
            ([id, h]) =>
              '<article class="card"><small>' +
              esc(names[id] || id) +
              ' · Сезон ' +
              h.season +
              '</small><div class="card-head"><h3>' +
              esc(h.name) +
              '</h3><b class="speed">#' +
              h.rank +
              '</b></div><p>' +
              esc(titleOf(h.nation)) +
              ' · ' +
              (h.defeated ? 'Дом разгромлен' : h.relanded ? 'Повторная высадка' : 'Дом в игре') +
              '</p>' +
              '<a class="action primary" href="/play?world=' + encodeURIComponent(id) + '">На карту</a>' +
              '<details><summary>Экономика и владения</summary>' + details([
                ['Очки', fmt(h.total)],
                ['Города / жители', h.cities.length + ' / ' + h.population],
                ['Отряды', h.units],
                ['Земли во владении / разведано', h.territory + ' / ' + h.explored],
                ['Рудничные поселения', h.villages],
                ['Технологии / институты', h.tech + ' / ' + h.policies],
                ['Золото', fmt(h.gold)],
                ['Наука', fmt(h.science)],
                ['Культура', fmt(h.culture)],
                ['Вера', fmt(h.faith)],
                ['Счастье', fmt(h.happiness)],
                ['Текущее исследование', h.research ? titleOf(h.research) : 'Не выбрано'],
                ['Пантеон', h.religion ? titleOf(h.religion) : 'Не принят'],
                ['Торговые сделки', h.partners],
                ['Дома в состоянии войны', h.wars]
              ]) +
              '</details><details><summary>Из чего сложились очки</summary>' +
              details(Object.entries(h.breakdown).map(([k, v]) => [breakdown[k] || k, fmt(v)])) +
              '</details>' +
              (h.cities.length
                ? '<details><summary>Города и постройки</summary>' +
                  h.cities
                    .map(
                      (c) =>
                        '<p><b>' +
                        esc(c.name) +
                        '</b> · жителей ' +
                        c.pop +
                        ' · зданий ' +
                        c.buildings +
                        ' · прочность ' +
                        c.hp +
                        '</p>'
                    )
                    .join('') +
                  '</details>'
                : '') +
              (h.units
                ? '<details><summary>Состав отрядов</summary>' +
                  details(Object.entries(h.army).map(([type, n]) => [titleOf(type), n])) +
                  '</details>'
                : '') +
              '</article>'
          )
          .join('') +
        '</div>'
      : '<div class="empty"><h3>Первый дом ещё впереди</h3><p>После высадки здесь появятся место в лиге, владения, экономика и состав войска.</p><button class="primary" data-tab="worlds">Выбрать мир</button></div>') +
    (matches.results.length
      ? '<h2>Итоги матчей с друзьями</h2><table class="ranking"><thead><tr><th>Матч</th><th>Место</th><th>Очки</th></tr></thead><tbody>' +
        matches.results
          .map(
            (r) =>
              '<tr><td>' +
              esc(r.title) +
              '</td><td>' +
              esc(r.rank) +
              '</td><td>' +
              fmt(r.total) +
              '</td></tr>'
          )
          .join('') +
        '</tbody></table>'
      : '') +
    (archives
      ? '<h2>Последние завершённые сезоны</h2><div class="scroll"><table class="ranking"><thead><tr><th>Лига</th><th>Дом</th><th>Место</th><th>Очки</th></tr></thead><tbody>' +
        archives +
        '</tbody></table></div>'
      : '')
  );
}
export function boosterPanel(profile, world, directory) {
  const s = profile.supplies;
  const house = profile.worlds[world];
  const plan = house?.supplyPlan;
  const league = directory.find(w => w.id === world);
  const speed = league?.speed || 1;
  const nextDay = s.total % rewardCycle.length;
  const daily = (
    '<div class="section-head"><h2>Ежедневный запас</h2><b class="pill">' +
    s.stock +
    ' / ' +
    inventoryLimit +
    '</b></div>' +
    '<p class="hint">' +
    (s.received
      ? 'Сегодня получено: ' + boosters[s.issuedToday].name + '.'
      : s.stock >= inventoryLimit
        ? 'Склад полон. Освободите место, чтобы принять следующую поставку.'
        : 'Ближайшая поставка: ' + boosters[s.next].name + '.') +
    ' Новый день начинается в 00:00 UTC. Пропуски сохраняют место в цикле.</p>' +
    '<p class="next-supply">Следующая награда · <strong>' +
    boosters[s.next].name +
    '</strong></p><details><summary>Календарь поставок</summary><ol class="week" aria-label="Цикл наград за посещения">' +
    rewardCycle
      .map(
        (k, i) =>
          '<li class="' +
          (nextDay === i ? 'due' : '') +
          '"><small>Вход ' +
          (i + 1) +
          '</small><b aria-hidden="true">' +
          boosters[k].icon +
          '</b><span>' +
          boosters[k].name +
          '</span></li>'
      )
      .join('') +
    '</ol></details>' +
    details(Object.entries(boosters).map(([kind, b]) => [b.name, s.inventory[kind] || 0]))
  );
  if (!league) return daily + '<p>Сейчас нет публичных лиг.</p>';
  const taskPriority = task => {
    const status = plan?.tasks.find(t => t.id === task.id);
    return status?.claimed ? 2 : status?.count === task.goal ? 0 : 1;
  };
  return daily + (
    '<div class="section-head"><h2>Сезонное снабжение</h2>' +
    leagueTabs(world, directory) +
    '</div>' +
    '<details class="supply-tiers"><summary>Первая экспедиция</summary><p>При обычной высадке в первые двое игровых суток столица может принять рабочего или разведчика с 15 золота. Откройте управление столицей и выберите «Снарядить экспедицию».</p></details>' +
    '<details class="supply-tiers"><summary>Помощь при поздней высадке</summary><p>В этой лиге игровые сутки длятся ' + realDuration(86400000 / speed) + ' реального времени.</p>' +
    (league?.landingPlans ? '<p>С 4-го игрового дня доступен набор на выбор: поселенцы, мастера или дружина. С 10-го дня выдаются два заряда боевого резерва, с 20-го — три. Применяйте их через снабжение города.</p>' : details(landingSupplies.map((step) => ['С ' + step.day + '-го дня', '+1 · ' + boosters[step.kind].name]))) + '</details>' +
    (plan
      ? '<p>Ваша первая высадка — день ' +
        plan.landingDay +
        '.</p>' +
        details([
          ['Еда в резерве', plan.inventory.food || 0],
          ['Инструменты в резерве', plan.inventory.tools || 0]
        ])
      : '') +
    '<h3>Задания сезона</h3><ul class="supply-quests">' +
    [...supplyTasks].sort((a,b) => taskPriority(a)-taskPriority(b))
      .map((task) => {
        const state = plan?.tasks.find((t) => t.id === task.id);
        const count = state?.count || 0;
        const award = '«' + boosters[task.kind].name + '»';
        return (
          '<li><div><strong>' +
          task.title +
          '</strong><small>Награда: ' +
          award +
          ' · ' +
          count +
          ' / ' +
          task.goal +
          '</small></div>' +
          (state?.claimed
            ? '<span>Получено ✓</span>'
            : count === task.goal
              ? '<button class="primary" data-task="' + task.id + '">Забрать награду</button>'
              : '') +
          '</li>'
        );
      })
      .join('') +
    '</ul>' +
    '<p>Резерв действует до конца сезона в выбранной лиге. Применить усиление можно на карте: откройте свой город и нажмите «Снабжение». Сначала расходуется резерв, затем ежедневный запас.</p>' +
    '<a class="action" href="' +
    (house ? '/play?world=' : '/?world=') +
    world +
    '">' +
    (house ? 'Открыть карту' : 'Вступить в лигу') +
    '</a>'
  );
}
