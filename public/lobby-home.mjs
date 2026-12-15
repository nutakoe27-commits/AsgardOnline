import { date, esc, remaining, scoped } from './live-lobby-view.mjs';
import { sign } from './lobby-ink.mjs';

export const course = '/kingdom?course=landing';
const heading = (title, text = '') => `<div class="overture">
  <p class="kicker">Стратегия северных королевств</p>
  <h1 id="page-title" tabindex="-1">${title}</h1>${text ? '<p>' + text + '</p>' : ''}
</div>`;
const fjord = '<img class="fjord" src="/art/lobby-fjord.svg" width="900" height="640" alt="Поселение на берегу фьорда">';
const begin = (href, text, art = 'play') => `<a class="button primary" href="${esc(href)}">${sign(art)}${text}</a>`;
const skip = '<button type="button" class="soft" data-skip-course>Пропустить обучение</button>';
const stat = (mark, label, value, target) => {
  const block = `${sign(mark)}<span>${label}<strong>${esc(value)}</strong></span>`;
  return target ? `<a class="sigil" href="${esc(target)}">${block}</a>` : `<div class="sigil">${block}</div>`;
};
const clock = (at, now) => `<span data-until="${at}">${remaining(at - now)}</span>`;
const bar = (value, max, text) => `<progress value="${value}" max="${max}" aria-label="${esc(text)}"></progress>`;

function welcome(data) {
  return `<article class="home seaside first">
    ${heading('Добро пожаловать<br> в Асгард', 'Основывайте поселения, открывайте земли и стройте своё королевство в мире других правителей.')}
    ${fjord}
    <section class="lesson-intro">
      <h2>${sign('flag')}Первая высадка</h2>
      <p>На учебной карте вы возглавите поселение, построите первые здания и отправите разведчиков. Затем сможете играть с другими правителями.</p>
      <div class="boarding">${begin(course, 'Начать обучение')}
        <small>Около 5 минут${data.account ? '' : ' · Без регистрации'}</small>
      </div>
      <div class="byways">${skip}<a class="soft" href="#worlds/open">Выбрать мир</a>
        ${data.account ? '' : '<a class="soft login-again" href="#account/login">Уже играл — войти</a>'}
      </div>
    </section>
  </article>`;
}

const steps = [
  ['Карта и столица', 'Найдите свои земли и выберите столицу.', 'Вы выбрали столицу'],
  ['Первое здание', 'Откройте город и добавьте здание в очередь.', 'Здание поставлено в очередь'],
  ['Добыча железа', 'Найдите железную жилу у столицы и запустите шахту.', 'Железная шахта работает'],
  ['Разведка', 'Отправьте разведчиков к границе тумана и откройте пять гексов.', 'Разведаны новые земли'],
  ['Первое знание', 'Откройте древо и изучите доступное знание.', 'Изучено первое знание'],
  ['Создание дружины', 'Освободите жителей в столице и наберите ополчение.', 'Новая дружина в строю'],
  ['Общий мир', 'Узнайте, как устроен сезон и что происходит в ваше отсутствие.', 'Курс пройден'],
];
function resumeCourse({ step, done }) {
  const [name, goal] = steps[step - 1];
  const last = steps[done.at(-1) - 1]?.[2];
  const rest = steps.slice(step).filter((_, i) => !done.includes(step + i + 1));
  return `<article class="home seaside learning">
    ${heading('Продолжить обучение')}
    ${fjord}
    <section class="lesson-intro">
      <p class="chapter">Первая высадка · Этап ${step} из ${steps.length}</p>
      ${bar(step - 1, steps.length, 'Этапы позади')}
      ${last ? '<p class="last-done">' + sign('check') + last + '</p>' : ''}
      <h2>${name}</h2><p>${goal}</p>
      <div class="boarding">${begin(course, 'Продолжить обучение')}</div>
      <div class="byways"><a class="soft" href="${course}&amp;restart=1">Начать заново</a>${skip}</div>
      ${rest.length ? '<details><summary>Следующие этапы · ' + rest.length + '</summary><ol start="' + (step + 1) + '">' +
        rest.map(([label]) => '<li>' + label + '</li>').join('') + '</ol></details>' : ''}
    </section>
  </article>`;
}

export function recommendation(data) {
  const eligible = data.worlds.filter(w => w.engine === 'kingdom' && w.mode !== 'private' &&
    w.accessible && w.admissions !== false && !w.reservedFull && !w.finished && !w.player && w.entry?.eligible !== false &&
    w.count < w.limit && w.start <= data.now && data.now < w.end);
  // Prefer a new season, then the least accelerated world.
  const available = eligible.sort((a, b) => (a.day / a.totalDays) - (b.day / b.totalDays) ||
    a.speed - b.speed || b.count - a.count)[0];
  if (available) return { world: available, upcoming: false };
  const future = (data.upcoming ?? []).filter(w => w.start > data.now && w.mode !== 'private' &&
    (w.booked || w.admissions !== false && w.count < w.limit)).sort((a, b) => a.start - b.start);
  return { world: future[0], upcoming: true };
}

function worldOffer(data, nextSeason) {
  const { world: w, upcoming } = recommendation(data);
  if (!w) return `<p>Сейчас нет миров с открытой высадкой. Расписание появится в разделе «Мир».</p>
    <div class="boarding">${begin('#worlds/open', 'Посмотреть миры', 'map')}</div>`;
  const entry = w.entry;
  const until = upcoming ? 'Открытие ' + date(w.start) : 'До конца сезона ' + clock(w.end, data.now);
  const title = upcoming ? 'Ближайшее открытие' : nextSeason ? 'Следующий мир' : 'Рекомендуемый мир';
  return `<p class="chapter">${title} · Сезон ${w.season}</p>
    <h2>${esc(w.title)}</h2><p>${until}</p>
    <div class="seal-row">
      ${stat('people', upcoming ? 'Записались' : 'Игроки', w.count + ' / ' + w.limit)}
      ${upcoming ? '' : stat('sun', 'День сезона', w.day + ' / ' + w.totalDays)}
      ${stat('time', 'Экономика', '×' + w.speed)}
      ${stat('flag', 'Движение', '×' + w.movement)}
    </div>
    ${upcoming ? '<p>' + (w.booked ? 'Вы уже записаны на высадку.' : 'Можно заранее занять место в новом сезоне.') + '</p>' : !entry ? '<p>Обычная высадка. В этом мире нет поддержки позднего старта.</p>' :
      `<p><b>${esc(entry.label)}.</b> ${esc(entry.supply)}. Жителей — ${entry.population}, поселений — ${entry.settlements}.</p>
      <p class="protection">${sign('shield')}${entry.phase === 'finale' ? 'Защита до конца сезона. Вне общего рейтинга.' : entry.protectionHours ? 'Защита новичка на ' + entry.protectionHours + ' ч.' : 'Высадка без защиты новичка.'}
      ${entry.boostHours ? ' Ускорение до ' + entry.boostMaxPercent + '% на ' + entry.boostHours + ' ч.' : ''}</p>`}
    <div class="boarding">
      ${begin('#worlds/' + (upcoming ? 'next-' : 'world-') + w.id,
        upcoming ? (w.booked ? 'Моя запись' : 'Предварительная запись') : nextSeason ? 'Выбрать следующий мир' : 'Выбрать мир', 'map')}
      <a href="#worlds/open" class="soft">Все миры</a>
    </div>`;
}

function found(data, landing) {
  return `<article class="home seaside founder">
    ${heading('Основать королевство')}
    ${fjord}
    <section class="lesson-intro">
      ${worldOffer(data, false)}
      <div class="byways"><a class="soft" href="#friends">Играть с друзьями</a>
        <a class="soft" href="${landing.status === 'completed' ? course + '&amp;restart=1' : course}">${landing.status === 'completed' ? 'Повторить обучение' : 'К обучению'}</a>
        <a class="soft" href="#book/encyclopedia">Справочник</a>
      </div>
    </section>
  </article>`;
}

function finale(data, result) {
  return `<article class="home saga-end">
    ${heading('Ваша сага завершена', esc(result.worldName) + ' · Сезон ' + result.season)}
    <div class="folio fin">
      <img src="/art/lobby-hall.svg" alt="" width="560" height="500">
      <section><h2>${esc(result.name)}</h2>
        <div class="seal-row">${stat('cup', 'Место', result.place)}${stat('crown', 'Слава', result.glory)}${stat('army','Победы',result.victories)}</div>
        ${result.title ? '<p>Титул · ' + esc(result.title) + '</p>' : ''}
        ${result.deeds?.slice(0, 2).map(d => d.text ? '<p>' + esc(d.text) + '</p>' : '').join('') ?? ''}
        ${result.awards?.map(a => '<p>' + sign('cup') + esc(a.title) + ' · ' + esc(a.score) + '</p>').join('') ?? ''}
        <a href="#sagas/entry?sagaWorld=${encodeURIComponent(result.world)}&amp;sagaSeason=${result.season}" class="soft">Полная история</a>
      </section>
    </div>
    <section class="folio next-saga">${worldOffer(data, true)}</section>
  </article>`;
}


export function eventPriority({ kind, text }) {
  if (/утрачен|потерян|оккупир|погиб|разгромлен|наёмник ушёл/i.test(text) || kind === 'desertion') return 1;
  if (['battle', 'war'].includes(kind) || /объявил войну|нападени|драугр|под ударом/i.test(text)) return 0;
  if (/дефицит|не хват|голод|испортила запасы|истощ|нет снабжения/i.test(text)) return 2;
  if (kind === 'completion') return 3;
  if (kind === 'progress' || /изучено/i.test(text)) return 4;
  if (['reinforced','repair','expedition','blocked','order','construction'].includes(kind)) return 5;
  return kind === 'diplomacy' ? 6 : 7;
}

function activeWarnings(north, now) {
  return [...new Map((north?.urgent ?? []).filter(e => !e.deadline || e.deadline > now)
    .map(e => [e.id, e])).values()];
}

function northLink(w, id, k) {
  return w.play + '&north=' + encodeURIComponent(id) + (Number.isInteger(k) ? '&tile=' + k : '');
}

function warnings(w, now, details = false) {
  return activeWarnings(w.player.north, now).map(event =>
    `<a class="event-row critical" href="${esc(northLink(w, event.id, event.k))}" data-warning>
      <span><strong>${esc(event.title)}</strong>${details ? `<small>${esc(event.body)}</small>` : ''}
      ${event.deadline ? `<small>На ответ · ${clock(event.deadline, now)}</small>` : ''}</span>${sign('chevron')}</a>`
  ).join('');
}

function dispatches(w, all = false) {
  const p = w.player;
  const recent = new Set(p.recent);
  const items = all ? p.events : p.events.filter(e => recent.has(e.id))
    .sort((a,b) => eventPriority(a) - eventPriority(b)).slice(0, 3);
  const target = e => {
    if (e.north) return northLink(w, e.north, e.canLocate ? e.k : undefined);
    if (e.canLocate) return w.play + '&tile=' + e.k;
    if (e.kind === 'diplomacy') return w.play + '&pane=diplomacy';
    const rank = eventPriority(e);
    const route = ['armies/reports','armies/reports','trade/analytics','realm/construction','development','armies','trade/contracts'][rank];
    return route ? '#' + scoped(route, w.id) : w.play + '&pane=kingdom';
  };
  return items.length ? '<ul class="news-list">' + items.map(e =>
    `<li><a href="${esc(target(e))}" class="event-row${eventPriority(e) <= 2 ? ' critical' : ''}">
      <span>${esc(e.text)}${all ? '<small>Игровой час ' + (e.tick + 1) + '</small>' : ''}</span>${sign('chevron')}
    </a></li>`).join('') + '</ul>' :
    '<p>' + (all ? 'В журнале пока нет записей.' : 'С прошлого визита новых событий нет.') + '</p>';
}

function season(w, now) {
  const stats = w.player.stats;
  const match = w.mode === 'private';
  const days = w.entry?.totalDays ?? w.totalDays ?? Math.max(1, Math.round((w.end - w.start) / 86400000 * w.speed));
  const day = w.entry?.day ?? w.day ?? Math.max(1, Math.min(days, 1 + Math.floor((now - w.start) / 86400000 * w.speed)));
  return `<section class="folio almanac">
    <div class="season-title">${sign('sun')}
      <div><h2>${match ? 'Матч' : 'Сезон в мире'} «${esc(w.title)}»</h2>
      <p>До конца ${match ? 'матча' : 'сезона'} ${clock(w.end, now)}</p></div>
    </div>
    ${match ? bar(now - w.start, w.end - w.start, 'Время матча') :
      `<div class="day-count"><strong>${day}</strong> / ${days} ${new Intl.PluralRules('ru').select(days) === 'many' ? 'дней' : 'дн.'}</div>${bar(day, days, 'День сезона')}`}
    ${stats ? `<div class="seal-row">
      ${stat('house','Поселения',stats.settlements,'#' + scoped('realm/cities',w.id))}
      ${stat('realm','Дружины',stats.companies,'#' + scoped('armies',w.id))}
      ${stat('people','Жители',stats.population,'#' + scoped('realm/population',w.id))}
    </div>` : '<a class="soft" href="#worlds/mine">Мои миры</a>'}
  </section>`;
}

function chores(w, now) {
  const { freeUnits: units, freeQueues: queues, orders } = w.player;
  const unit = units.length ? w.play + '&unit=' + encodeURIComponent(units[0].id) : '#' + scoped('armies',w.id);
  const build = '#' + scoped('realm/construction',w.id);
  const recruit = '#' + scoped('armies/mobilization',w.id);
  const sorted = [...orders].sort((a,b) => Boolean(b.blocked) - Boolean(a.blocked) || a.eta - b.eta);
  const town = queues.length ? w.play + '&city=' + queues[0].k + '&tab=construction' :
    sorted[0]?.tab === 'army' ? recruit : build;
  const blocked = sorted.filter(item => item.blocked);
  const north = w.player.north;
  return `<section class="folio chores"><h2>${sign('orders')}Поручения</h2>
    ${warnings(w, now)}
    <div class="seal-row">
      ${stat('army','Свободные дружины',units.length,unit)}
      ${stat('time','Свободные очереди',queues.length,town)}
      <a class="button" href="#${esc(scoped('realm/overview',w.id))}">К королевству ${sign('arrow')}</a>
    </div>
    ${north ? `<a class="order-row" href="${esc(w.play)}&amp;pane=diplomacy">
      <span>Соседи · ${esc(north.contacts)}</span><span>Королевства ИИ · ${esc(north.crowns)}</span>${sign('chevron')}</a>` : ''}
    ${blocked.length ? '<p class="critical">Заказы приостановлены · ' + blocked.length + '</p>' : ''}
    ${sorted.slice(0,3).map(o => `<a class="order-row" href="${esc(w.play)}&amp;city=${o.city}&amp;tab=${esc(o.tab)}">
      <span>${esc(o.name)} · ${esc(o.label)}</span>
      <span>${esc(o.blocked) || (o.eta ? clock(o.eta,now) : 'Ожидает')}</span>${sign('chevron')}</a>`).join('')}
    ${orders.length ? `<div class="byways">
      <a class="soft" href="${esc(build)}">Строительство</a>
      <a class="soft" href="${esc(recruit)}">Набор дружин</a>
    </div>` : ''}
  </section>`;
}

function shortcuts(w, nav) {
  return `<section class="folio shortcuts">
    <h2>${sign('crown')}Управление королевством</h2>
    <div>${[...nav.slice(1), ['settings','Настройки','settings']].map(([id, label, art]) =>
      `<a href="#${esc(scoped(id, w.id))}">${sign(({ home:'house',commerce:'coin',knowledge:'wisdom' })[art] ?? art)}
      <span>${label}</span>${sign('chevron')}</a>`).join('')}</div>
  </section>`;
}

function reign(data, nav) {
  const w = data.resume;
  const p = w.player;
  return `<article class="home reign">
    ${heading('Продолжить игру', 'Развивайте королевство, заключайте союзы и ведите свой народ к славе.')}
    <section class="folio hearth resume">
      <img src="/art/lobby-hall.svg" width="560" height="500" alt="Дом со знаменем на холме">
      <div class="clan">
        <p>${w.visited ? 'Последний посещённый мир' : 'Активный мир'}</p>
        <h2>${esc(p.name || data.account?.name || w.title)}</h2>
        <p>${esc(w.title)} · ${w.mode === 'private' ? 'Матч с друзьями' : 'Сезон ' + w.season}</p>
        <div class="seal-row">
          ${p.title ? stat('crown','Титул',p.title) : ''}
          ${p.rank ? stat('cup','Место в рейтинге',p.rank) : ''}
        </div>
      </div>
      <div class="sail">
        ${begin(w.play,'Продолжить игру')}
        <a class="button" href="#worlds/mine">${sign('map')}Выбрать мир</a>
      </div>
    </section>
    ${p.events ? `<section class="folio tidings${p.newEvents ? '' : ' still'}">
      <h2><a href="#continue/events" aria-label="Последние события, открыть журнал">${sign('events')}Последние события <span>${p.newEvents}</span></a></h2>
      ${dispatches(w)}
    </section>` : ''}
    ${p.orders ? chores(w, data.now) : ''}
    ${season(w, data.now)}
    ${w.engine === 'kingdom' ? shortcuts(w, nav) : ''}
  </article>`;
}

export function renderHome(tab, { catalogue: data }, context) {
  const w = data.resume;
  if (tab === 'events' && w?.player?.events) return `<section class="panel stack">
    <div class="split"><h1 id="page-title" tabindex="-1">События · ${esc(w.title)}</h1>
    <a class="button" href="#continue">К сводке</a></div>${warnings(w, data.now, true)}${dispatches(w,true)}</section>`;
  if (w?.player) return reign(data, context.realmNav);
  if (data.lastSaga) return finale(data, data.lastSaga);
  const landing = context.landing;
  if (landing.status === 'in_progress') return resumeCourse(landing);
  if (landing.status !== 'not_started' || landing.legacy) return found(data, landing);
  return welcome(data);
}
