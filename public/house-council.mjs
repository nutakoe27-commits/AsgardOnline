import { deskIndex, indexRow } from './desk-index.mjs';
import { fieldLabels } from './troop-signals.mjs';
import { cityAttention } from './planning.mjs';
import { returnReport, position } from './orders-desk.mjs';
import { button, esc, fmt, titleOf } from './league-council.mjs';
import { artClass } from './map-art.mjs';
import { expeditionOutfits } from './booster-rules.mjs';

const planNames = { food: 'Рост населения', production: 'Ремесло' };
const exercises = [
  ['guide', 'Железо для гавани'],
  ['1', 'Новая высадка'],
  ['realm', 'Учебная держава'],
  ['valley', 'Спор за долину'],
  ['trade', 'Торговый тракт'],
  ['siege', 'Учебная осада'],
  ['defense', 'Оборона заставы'],
  ['skirmish', 'Бой за поселенца'],
  ['withdrawal', 'Отход охраны']
];

function tile(label, detail, action, args, stamp) {
  const icon = stamp === 'gear' ? 'class="council-seal seal-settings"' : `class="council-seal" style="--stamp:${stamp}%"`;
  return `<button type="button" class="council-tile" data-act="${action}" data-args="${esc(JSON.stringify(args))}">
    <i ${icon} aria-hidden="true"></i>
    <span><strong>${esc(label)}</strong><small>${esc(detail)}</small></span></button>`;
}

export function councilMenu(state, practice, scenario, decisions, missed = []) {
  const h = state?.me;
  const active = h && !h.defeated && !state.season.finished;
  const cities = h?.cities || [];
  const city = cities[0];
  const agenda =
    active && decisions.length
      ? button('Требуют решения · ' + decisions.length, 'councilNext', {}, 'council-next') +
        '<small>' + esc(decisions[0].text) + '</small>'
      : '';
  return `<div class="house-council">
    <div class="council-voyage"><div><small>${esc(practice ? 'Учебный атлас' : state?.season.title || 'Северный атлас')}</small>
      <strong>${esc(h?.name || 'Северные земли')}</strong>
      ${h ? `<span>Городов&nbsp;·&nbsp;${cities.length} &nbsp;/&nbsp; Очков&nbsp;·&nbsp;${fmt(h.score.total)}</span>` : ''}</div>
      ${button('К карте', 'resumeMap', {}, 'return-chart')}</div>
    ${agenda ? '<div class="council-agenda">' + agenda + '</div>' : active ? '<p>Все дела дома разобраны.</p>' : ''}
    ${returnReport(missed)}
    ${active && h.dispatches?.some(e=>e.kind==='sighting' && !missed.some(m=>m.id===e.id)) ? '<details class="council-disclosure"><summary>Донесения дозора</summary><div class="drill-list">' +
      h.dispatches.filter(e=>e.kind==='sighting' && !missed.some(m=>m.id===e.id)).slice(-4).reverse().map(e => button(e.text,'visitDispatch',{kind:e.kind,k:e.k})).join('') + '</div></details>' : ''}
    ${active && h.valley ? '<details class="council-disclosure"><summary>Земли стартовой долины</summary><div class="drill-list">' +
      (h.valley.length ? h.valley.map(v=>button(v.name+' · '+v.detail,'frontCity',{k:v.k})).join('') :
        '<p>Разведайте окрестности места высадки. Здесь появятся найденные переправа, рудник и вольный рынок.</p>') + '</div></details>' : ''}
    <h3 class="council-section">Управление</h3><nav class="council-grid" aria-label="Дела дома">
    ${active && city ? tile('Города и наместники', 'Назначения и гарнизон', 'governors', {}, 75) : ''}
    ${active ? tile('Держава', 'Владения и войска', 'empire', {}, 25) : ''}
    ${active ? tile('Исследования', 'Технологии и очередь', 'science', {}, 0) : ''}
    ${active ? tile('Институты', 'Культура и законы', 'policy', {}, 0) : ''}
    ${active ? tile('Вера', 'Пантеон и религия', 'faith', {}, 0) : ''}
    ${tile('Дома и рейтинг', 'Переговоры и торговля', 'ranking', {}, 50)}</nav>
    <h3 class="council-section">Сведения</h3><nav class="council-grid" aria-label="Сведения о мире">
    ${active ? tile('Уведомления', 'Журнал дома', 'events', {}, 50) : ''}
    ${tile('Энциклопедия', 'Правила и закладки', 'book', {}, 0)}
    ${tile('Настройки', 'Карта и звук', 'settings', {}, 'gear')}
    </nav>
    <details class="council-disclosure"><summary>Учения и сценарии</summary><div class="drill-list">
      ${exercises.map(([key, name]) => button(name, 'training', { scenario: key })).join('')}
      ${practice && ['trade', 'skirmish', 'withdrawal'].includes(scenario) ? button('Повторить это учение', 'replayField') : ''}
      ${button(practice ? 'В сетевой сезон' : 'Свободная тренировка', 'mode')}
    </div></details>
    <div class="council-footer">${button('Главное меню и миры', 'hall', {}, 'atlas-action action-home')}</div></div>`;
}

export function governorRoster(h, onlyUrgent = false) {
  const urgent = h.cities.filter(cityAttention);
  return (
    button('В Совет дома', 'menu', {}, 'atlas-action action-back') +
    '<nav class="attention-tabs">' + button('Все города · '+h.cities.length,'attention',{only:false},onlyUrgent?'':'active') +
    button('Требуют решения · '+urgent.length,'attention',{only:true},onlyUrgent?'active':'') + '</nav>' +
    (onlyUrgent && !urgent.length ? '<p>Все города заняты делом.</p>' : '') +
    (onlyUrgent && !urgent.length ? '' : deskIndex('governors','Найти город',
      (onlyUrgent ? urgent : [...h.cities].sort((a,b) => Number(Boolean(cityAttention(b))) - Number(Boolean(cityAttention(a))))).map(c => {
        const status = cityAttention(c) || planNames[c.governor] || 'Ручное управление';
        return indexRow('<article class="realm-record"><div><strong>' + esc(c.name) + '</strong><small>' +
          esc(status) + (h.guard?.city === c.k ? ' · есть гарнизон' : '') + '</small></div>' +
          button(onlyUrgent ? 'К решению' : 'Назначения', onlyUrgent ? 'cityDecision' : 'governor', {id:c.k}) + '</article>', c.name+' '+status);
      }).join('')))
  );
}

export function governorDesk(h, c) {
  const back = button('К городу', 'city', { id: c.k }, 'atlas-action action-back');
  const scope = button('Все назначения', 'governors', {}, 'atlas-action');
  const plan = (
    key,
    text
  ) => `<div class="charter-option"><div><strong>${planNames[key]}</strong><p>${text}</p></div>
    ${
      c.governor === key
        ? '<b class="mandate-active">Назначен</b>'
        : button('Поручить', 'order', { action: 'governor', id: c.k, name: key })
    }</div>`;
  const guards = h.units.filter((u) => u.k === c.k && u.canGarrison);
  const post = h.guard && h.cities.find((v) => v.k === h.guard.city);
  const soldier = h.units.find((u) => u.id === h.guard?.unit);
  let control;
  if (!c.governor) control = '<p>Назначьте наместника, чтобы передать ему гарнизон.</p>';
  else if (post && soldier)
    control =
      post.k === c.k
        ? '<div class="charter-option"><strong>' +
          esc(titleOf(soldier.type)) +
          ' · ' +
          soldier.hp +
          ' ОЗ</strong>' +
          button('Вернуть отряд', 'order', { action: 'garrison', id: c.k, unit: null }) +
          '</div>'
        : '<p>Отряд уже под началом наместника в городе ' +
          esc(post.name) +
          '.</p>' +
          button('К назначенному гарнизону', 'governor', { id: post.k });
  else
    control = guards.length
      ? guards
          .map((u) =>
            button('Назначить · ' + titleOf(u.type), 'order', {
              action: 'garrison',
              id: c.k,
              unit: u.id
            })
          )
          .join('')
      : '<p>Приведите свободный сухопутный боевой отряд в центр города.</p>';
  if (soldier && post?.k === c.k && c.governor) {
    if (soldier.duty) control += '<p>' + esc(fieldLabels[soldier.duty.kind]) + ' · ' + position(soldier.duty.goal) + '</p>' +
      button('Показать пост','frontCity',{k:soldier.duty.goal});
    for (const kind of ['holdFord','fallBack','coverSettler']) {
      control += button(fieldLabels[kind], 'target', {kind,id:soldier.id});
    }
  }
  return `<div class="charter"><nav>${back}${scope}</nav>
    <section><h3>Хозяйство</h3><details><summary>Обязанности наместника</summary><p>Наместник задаёт приоритет жителям и выбирает здание для пустой очереди. Приоритет можно изменить вручную. Ваши заказы добавляются следом. В окне производства можно изменить очередь.</p></details>
    ${plan('food', 'Жители собирают еду. В первую очередь строятся амбар и водяная мельница.')}
    ${plan('production', 'Жители работают на землях с высоким производством. При открытии нужных технологий строятся мастерская и фабрика.')}
    ${c.governor ? button('Отозвать наместника', 'order', { action: 'governor', id: c.k, name: 'off' }) : ''}
    </section><section><h3>Гарнизон</h3>${control}<details><summary>Как действует гарнизон</summary><p>Один отряд на всю державу. Выберите землю для поста или своего поселенца для охраны. В городе стрелки встречают налёт варваров огнём. Ваш приказ отряду возвращает ручное управление.</p></details></section></div>`;
}

export function expeditionDesk(c, remaining) {
  return (
    button('К управлению городом', 'city', { id: c.k }, 'atlas-action action-back') +
    (c.outfits
      ? `<p>Срок снаряжения · <strong>${esc(remaining)}</strong></p><p>Выберите одну команду. Она появится в столице или на соседней городской земле.</p>
    <div class="kit-list">${Object.entries(expeditionOutfits)
      .map(
        ([name, pack]) =>
          `<section class="kit-option"><i class="desk-icon ${artClass('units', name)}" aria-hidden="true"></i>
      <div><h3>${pack.title}</h3><p>${pack.effect}</p>
      ${
        c.outfits.includes(name)
          ? button(
              'Получить · ' + titleOf(name),
              'order',
              { action: 'outfit', name, id: c.k },
              'primary'
            )
          : '<small>Освободите место для этого отряда.</small>'
      }</div></section>`
      )
      .join('')}</div>`
      : '<p>Снаряжение экспедиции сейчас недоступно.</p>')
  );
}
