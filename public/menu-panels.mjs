import { esc, fmt, titleOf } from './league-council.mjs';
import { boosters, rewardCycle, inventoryLimit } from './booster-rules.mjs';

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
export function leagueTabs(current) {
  return (
    '<div class="switcher" role="group" aria-label="Выбор лиги">' +
    Object.entries(leagueNames)
      .map(
        ([id, name]) =>
          '<button data-league="' +
          id +
          '" aria-pressed="' +
          (current === id) +
          '">' +
          name +
          ' <small>×' +
          (id === 'classic' ? 1 : 10) +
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
export function profilePanel(profile, account) {
  const { worlds, matches, supplies, history } = profile;
  const houses = Object.entries(worlds).filter(([, h]) => h);
  const archives = Object.entries(history)
    .flatMap(([id, rows]) =>
      rows.map(
        (r) =>
          '<tr><td>' +
          leagueNames[id] +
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
    '</h2><button class="text-btn" data-logout>Выйти из аккаунта</button></div>' +
    details([
      ['Дома в лигах', houses.length],
      ['Матчи с друзьями', matches.total],
      ['Завершено матчей', matches.finished],
      ['Получено бустеров', supplies.total],
      ['Использовано бустеров', supplies.total - supplies.stock]
    ]) +
    (houses.length
      ? '<div class="grid">' +
        houses
          .map(
            ([id, h]) =>
              '<article class="card"><small>' +
              leagueNames[id] +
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
              details([
                ['Очки', fmt(h.total)],
                ['Города / жители', h.cities.length + ' / ' + h.population],
                ['Отряды', h.units],
                ['Земли / разведано гексов', h.territory + ' / ' + h.explored],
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
              '<details><summary>Из чего сложились очки</summary>' +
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
              '<a class="action" href="/play?world=' +
              id +
              '">На карту</a></article>'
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
export function boosterPanel(profile, selection) {
  const s = profile.supplies,
    id = selection.world,
    house = profile.worlds[id],
    kind = selection.kind;
  const city = house?.cities.find((c) => c.k === selection.city) || house?.cities[0];
  const usedRare = s.rareUses.some(
    (r) => r.world === id && r.season === house?.season && r.kind === kind
  );
  const reason = !(s.inventory[kind] > 0)
    ? 'Этого бустера пока нет в запасе.'
    : s.usedToday
      ? 'Сегодня активация уже использована.'
      : !city
        ? 'Сначала основать город можно на карте этой лиги.'
        : usedRare
          ? 'Этот редкий бустер уже применён здесь в текущем сезоне.'
          : city.restrictions[kind];
  const nextDay = s.total % rewardCycle.length;
  return (
    '<div class="section-head"><h2>Запасы дома</h2><b class="pill">' +
    s.stock +
    ' / ' +
    inventoryLimit +
    '</b></div>' +
    '<p class="hint">' +
    (s.received
      ? 'Сегодня получено: ' + boosters[s.issuedToday].name + '.'
      : s.stock >= inventoryLimit
        ? 'Склад полон. Освободи место, чтобы принять следующую поставку.'
        : 'Ближайшая поставка: ' + boosters[s.next].name + '.') +
    ' Новый день начинается в 00:00 UTC. Пропуски сохраняют место в цикле.</p>' +
    '<p class="next-supply">Следующая награда: <strong>' +
    boosters[s.next].name +
    '</strong></p><ol class="week" aria-label="Цикл наград за посещения">' +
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
    '</ol>' +
    '<div class="supply-layout"><div><h3>Выбрать бустер</h3><div class="supply-list">' +
    Object.entries(boosters)
      .map(
        ([k, b]) =>
          '<button data-kind="' +
          k +
          '" aria-pressed="' +
          (k === kind) +
          '"><span class="token" aria-hidden="true">' +
          b.icon +
          '</span><span>' +
          b.name +
          '</span><b>×' +
          (s.inventory[k] || 0) +
          '</b></button>'
      )
      .join('') +
    '</div></div>' +
    '<section class="card"><h3>' +
    boosters[kind].name +
    '</h3><p>' +
    boosters[kind].effect +
    '</p>' +
    leagueTabs(id) +
    (city
      ? '<label class="city-select">Город<select id="supply-city">' +
        house.cities
          .map(
            (c) =>
              '<option value="' +
              c.k +
              '" ' +
              (c.k === city.k ? 'selected' : '') +
              '>' +
              esc(c.name) +
              ' · жителей ' +
              c.pop +
              '</option>'
          )
          .join('') +
        '</select></label>'
      : '') +
    '<p class="hint">' +
    esc(reason || 'Одна активация в сутки на аккаунт. Выбранный город получит эффект сразу.') +
    '</p>' +
    '<button class="primary" data-redeem ' +
    (reason ? 'disabled' : '') +
    '>Применить' +
    (city ? ' в городе ' + esc(city.name) : '') +
    '</button></section></div>'
  );
}
