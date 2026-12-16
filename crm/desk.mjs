import { launchForm } from './create-world.mjs';
import { releasePage } from './release-desk.mjs';
const $ = (id) => document.getElementById(id);
const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const num = (value) => Number(value).toLocaleString('ru-RU');
const date = (ms) => new Date(ms).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
const utcDay = (ms) =>
  new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const types = { world: 'Правила', house: 'Дома', city: 'Города', unit: 'Отряды' };
const places = {
  hall: 'Главное меню',
  classic: 'Мидгард',
  swift: 'Биврёст',
  training: 'Обучение',
  solo: 'Одиночная игра',
  archive: 'Летописи',
};
const variant = (f) => f.min === 0 && f.max === 1;
const shown = (f, n) => (variant(f) ? (n ? 'Открыт' : 'Закрыт') : num(n));
const metric = (title, value, note = '') =>
  '<div class="metric"><span>' +
  escape(title) +
  '</span><strong>' +
  escape(value) +
  '</strong><small>' +
  escape(note) +
  '</small></div>';
const box = (title, body) =>
  '<section class="box"><div class="panel-head"><h2>' +
  escape(title) +
  '</h2></div>' +
  body +
  '</section>';
const empty = (text) => '<p class="empty">' + escape(text) + '</p>';
const table = (headers, rows) =>
  '<div class="table-scroll"><table><thead><tr>' +
  headers.map((h) => '<th scope="col">' + escape(h) + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows
    .map(
      (row) =>
        '<tr>' +
        row
          .map(
            (cell, index) =>
              '<td data-label="' +
              escape(headers[index]) +
              '"><div class="cell-content">' +
              cell +
              '</div></td>',
          )
          .join('') +
        '</tr>',
    )
    .join('') +
  '</tbody></table></div>';
const button = (label, action, value = '', disabled = false) =>
  '<button data-action="' +
  action +
  '" data-value="' +
  escape(value) +
  '"' +
  (disabled ? ' disabled' : '') +
  '>' +
  escape(label) +
  '</button>';
const pager = (page, more, action) =>
  page || more
    ? '<div class="paging">' +
      button('Назад', action, page - 1, page === 0) +
      '<span>Страница ' +
      num(page + 1) +
      '</span>' +
      button('Далее', action, page + 1, !more) +
      '</div>'
    : '';
let usersPage = 0, usersQuery = '', archivePage = 0, tutorialPage = 0, tutorialAudience = 'all';
const operations = {rename:'Переименовать игру',admissions:'Изменить приём кланов',speed:'Изменить скорость',restart:'Перезапустить игру',removeWorld:'Удалить игру',removeResult:'Удалить результат'};
let user,
  generation = 0,
  days = 7,
  roomPage = 0,
  auditPages = [null],
  releasePages = [null],
  worldId,
  type = 'world',
  item = 0,
  query = '',
  objectPage = 0,
  houseFilter = null,
  detail,
  draft,
  chartData;
function notice(text = '') {
  $('message').textContent = text;
  $('message').hidden = !text;
}
function gate() {
  generation++;
  user = null;
  draft = null;
  detail = null;
  chartData = null;
  $('confirm').close();
  $('view').replaceChildren();
  $('shell').hidden = true;
  $('gate').hidden = false;
}
async function api(path, data) {
  const response = await fetch(
    '/api/' + path,
    data
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
      : {},
  );
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== 'login') gate();
    throw Error(result.error || 'Сервис временно недоступен.');
  }
  return result;
}
function header(title, crumb, controls = '', refresh = true) {
  $('title').textContent = title;
  $('crumb').textContent = crumb;
  $('controls').innerHTML = controls + (refresh ? button('Обновить', 'refresh') : '');
}
const onlineValue = (world, counts, key = 'players') =>
  '<span data-online-world="' + escape(world) + '" data-online-count="' + key + '">' + num(counts?.[key] ?? 0) + '</span>';

function worldCards(worlds, areas) {
  const presence = new Map(areas.map((a) => [a.area, a]));
  if (!worlds.length) return empty('Публичных миров пока нет.');
  return (
    '<div class="worlds">' +
    worlds
      .map(
        (w) =>
          '<article class="world"><div class="world-key"><span>Сезон ' +
          num(w.number) +
          ' · ' + (w.engine === 'kingdom' ? 'Мидгард' : 'Лига') + '</span><b>×' +
          num(w.speed) +
          '</b></div>' +
          '<h2><a href="#world/' +
          encodeURIComponent(w.id) +
          '">' +
          escape(w.title) +
          '</a></h2>' +
          '<div class="world-count"><span>Дома</span><strong>' +
          num(w.count) +
          ' / ' +
          num(w.limit) +
          '</strong></div>' +
          '<div class="world-count"><span>Игроки онлайн</span><strong>' +
          onlineValue(w.id, presence.get(w.id)) + '</strong></div>' +
          '<progress aria-label="Заполнение мира" value="' +
          w.count +
          '" max="' +
          w.limit +
          '"></progress>' +
          '<small>' + (w.status === 'upcoming' ? 'Открытие · ' + date(w.start) :
            w.status === 'finished' ? 'Сезон завершён' : 'Конец сезона · ' + date(w.end)) +
          '</small></article>',
      )
      .join('') +
    '</div>'
  );
}
function removalName() {
  const op = draft?.lifecycle;
  return op?.type === 'removeWorld' ? op.before : undefined;
}
function canApply() {
  const name = removalName();
  return name === undefined || $('removal-input').value === name;
}
function review(title, text, action) {
  const name = removalName();
  $('removal-check').hidden = name === undefined;
  $('removal-name').textContent = name ?? '';
  $('removal-input').value = '';
  $('apply').disabled = !canApply();
  $('confirm').classList.toggle('removal', name !== undefined);
  $('confirm').querySelector('h2').textContent = title;
  $('review').textContent = text;
  $('apply').textContent = action;
  $('confirm').showModal();
}
function drawChart() {
  const canvas = $('chart');
  if (!canvas || !chartData || !canvas.clientWidth) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    scale = window.devicePixelRatio || 1;
  canvas.width = w * scale;
  canvas.height = h * scale;
  const c = canvas.getContext('2d');
  c.scale(scale, scale);
  const max = Math.max(1, ...chartData.map((d) => d.visits)),
    left = 34,
    top = 13,
    bottom = h - 12;
  c.font = '12px system-ui';
  c.fillStyle = '#50665c';
  for (const n of new Set([0, Math.ceil(max / 2), max])) {
    const y = bottom - ((bottom - top) * n) / max;
    c.strokeStyle = '#dce0d6';
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(w, y);
    c.stroke();
    c.fillText(num(n), 0, y + 3);
  }
  const slot = (w - left) / chartData.length;
  c.fillStyle = '#267563';
  chartData.forEach((d, i) => {
    const height = ((bottom - top) * d.visits) / max;
    c.fillRect(left + (i + 0.15) * slot, bottom - height, Math.max(1, 0.7 * slot), height);
  });
}
function tutorialTime(ms) {
  const seconds = Math.round(ms/1000);
  return seconds < 60 ? seconds+' с' : Math.floor(seconds/60)+' мин '+seconds%60+' с';
}
const share = (n,total) => total ? (100*n/total).toLocaleString('ru-RU',{maximumFractionDigits:1})+' %' : '—';
const audienceName = run => run.guest ? 'Гость' : 'С аккаунтом';

let soloPage=0, soloFilter='all';
const soloPhases={playing:'В игре',due:'Расчёт',deferred:'Отсрочка',rescue:'Спасение',last:'Последний срок',
  milestone:'После Рагнарёка',lost:'Поражение',won:'Победа',replaced:'Заменена'};
const fate={verdandi:'Верданди',urd:'Урд',skuld:'Скульд'};
const soloActions={new:'Высадка',order:'Приказы',turn:'Ходы',tribute:'Решения о дани',pay:'Взнос',
  thread:'Нить',refuse:'Принять последствия',win:'Завершить победой',continue:'Продолжить'};
const soloResults={paid:'Выплачено',refused:'Кара',rescued:'Спасение',pardoned:'Милость',lost:'Недостача',declined:'Отказ'};
const tributeMaterials={timber:'древесины',iron:'железа',silver:'серебра',stone:'камня',provisions:'провизии'};
const contributions=amounts=>Object.entries(amounts||{}).map(([k,n])=>num(n)+' '+escape(tributeMaterials[k])).join(', ')||'—';
function tributeDesk(d) {
  if(d.run){
    const r=d.run;
    header(r.name,'Одиночная игра · '+soloPhases[r.phase],'<a class="button-link" href="#solo">Все партии</a>');
    $('view').innerHTML='<div class="metrics">'+metric('Начало',date(r.started),r.player||'Гость')+
      metric('Год '+r.year,'Ход '+r.turn+' / 12','Ключ карты · '+r.seed)+metric('Пережито зим',r.winters,'Слава · '+r.glory)+
      metric('Гнев',r.anger+' / 100','Остались нити · '+(r.threads.map(k=>fate[k]).join(', ')||'нет'))+'</div>'+
      box('Дань · '+escape(r.bill.god)+' · год '+r.bill.year,table(['Цель','Внесено','Остаток','Недостача','Материалы','До срока'],
        [[escape(r.bill.target),escape(r.bill.paid),escape(r.bill.remaining),escape(r.shortage),contributions(r.bill.spent),num(r.remainingTurns)]]))+
      (r.bill.damage && !r.saga.some(b=>b.year===r.bill.year)?
      box('Повреждён аванпост',escape(r.bill.damage.label)+' · '+num(r.bill.damage.k)):'')+
    box('Состояние на '+date(r.updated),table(['Поселения','Жители','Дружины','Аванпосты','Редакция','Баланс'],
        [[r.settlements,r.population,r.companies,r.outposts,num(r.revision),num(r.balance)]])+
        '<p>'+d.operations.map(o=>soloActions[o.action]+' · '+num(o.n)).join(' &nbsp; ')+'</p>')+
      box('Зимы',r.saga.length ? table(['Год','Бог','Цель → итог','Зачтено','Гнев','Нить','Исход','Ущерб'],
        r.saga.reverse().map(b=>[b.year+(b.ragnarok?' · Рагнарёк':''),escape(b.god),escape(b.original+' → '+b.target),
          escape(b.paid),b.anger,fate[b.thread]||'—',soloResults[b.result]+(b.result==='lost'?' · '+escape(b.shortage):''),
          b.damage?escape(b.damage.label)+' · '+b.damage.k:'—'])):empty('Первый расчёт ещё впереди.'))+
      box('Журнал дани',(d.payments.length?table(['Когда','Редакция','Год','Решение','Материалы'],
        d.payments.map(p=>[date(p.at),num(p.revision),num(p.year),fate[p.thread]||soloActions[p.action],contributions(p.amounts)])):
        empty('Пока нет решений.'))+pager(soloPage,d.more,'solo-page'));
    return;
  }
  const select=(id,label,options,value)=>'<label>'+label+'<select id="'+id+'">'+options.map(([k,n])=>
    '<option value="'+k+'"'+(value===k?' selected':'')+'>'+n+'</option>').join('')+'</select></label>';
  header('Одиночная игра','Дань богам · '+date(d.now),select('days','Старт за период',[1,7,30,90].map(n=>[n,n+' сут.']),days)+
    select('solo-filter','Список',[['all','Все'],['active','В процессе'],['won','Победа'],['lost','Поражение'],['replaced','Заменена']],soloFilter));
  const m=d.totals,a=d.actions;
  $('view').innerHTML='<div class="metrics">'+'<div class="metric"><span>Онлайн сейчас</span><strong>'+
    onlineValue('solo',d.online,'browsers')+'</strong><small>С аккаунтом · '+onlineValue('solo',d.online)+'</small></div>'+
    metric('Начато партий',num(m.runs),'Браузеров · '+num(m.browsers)+' · Гостевых партий · '+num(m.runs-m.registered))+
    metric('В процессе',num(m.runs-m.lost-m.won-m.replaced),'Ждут решения · '+num(m.pending))+
    metric('Пережито Рагнарёков',num(m.ragnaroks),'Рекорд зим · '+num(m.longest))+'</div>'+
    box('Итоги всех партий, начатых за период',table(['Победы','Поражения','Заменены','Ходы','Приказы','Взносы','Отказы','Ущерб','Спасения'],
      [[m.won,m.lost,m.replaced,a.turn||0,a.order||0,a.pay||0,a.refuse||0,m.damaged,m.rescued].map(num)])+
      '<p>Потрачено нитей &nbsp; '+Object.entries(fate).map(([k,v])=>v+' · '+num(a[k]||0)).join(' &nbsp; ')+'</p>')+
    box('Партии по последнему действию',(d.rows.length?table(['Столица','При старте','Состояние','Год · ход','Зимы','Гнев','Дань','Обновление'],
      d.rows.map(r=>['<a href="#solo/'+escape(r.game)+'">'+escape(r.name)+'</a>',escape(r.player||'Гость'),soloPhases[r.phase],
        r.year+' · '+r.turn,r.winters,r.anger,escape(r.bill.god+' · '+r.bill.paid+' / '+r.bill.target),date(r.updated)])):
      empty('За период нет подходящих партий.'))+pager(soloPage,d.more,'solo-page'));
}


function tutorialReport(d) {
  const filter = (id,label,options,selected) => '<label>'+label+'<select id="'+id+'">'+
    options.map(([key,text])=>'<option value="'+key+'"'+(key===selected?' selected':'')+'>'+text+'</option>').join('')+'</select></label>';
  header('Прохождение обучения','Железо для гавани · обновлено '+date(d.now),
    filter('days','Начали за период',[1,7,30,90].map(n=>[n,n+' сут.']),days)+
    filter('tutorial-audience','При первом наблюдении',[['all','Все'],['guest','Гости'],['account','С аккаунтом']],tutorialAudience));
  const counts = '<div class="metrics">'+metric('Прохождения',num(d.total),'Браузеров · '+num(d.browsers))+
    metric('Завершили',num(d.completed),share(d.completed,d.total)+' от прохождений')+
    metric('Открыли повторно',num(d.reopened),'Учитываются перезагрузки и новые вкладки')+
    metric('Без активности сутки',num(d.inactive),'Незавершённые прохождения')+'</div>';
  if (!d.total) {
    $('view').innerHTML=counts+box('Учебный поход',empty('За выбранный период и для этой группы пока нет прохождений. Данные поступают из обновлённого игрового клиента.'));
    return;
  }
  const audiences=[['Гости',d.guests,d.completed-d.registeredCompleted],['С аккаунтом',d.total-d.guests,d.registeredCompleted]];
  const funnel=table(['Этап','Дошли','Доля','Среднее время на этапе','Предупреждения','Остановились¹'],
    d.stages.map(stage=>[escape(stage.label),num(stage.reached),'<span class="funnel-share">'+share(stage.reached,d.total)+'<progress aria-label="Доля прохождений на этапе" max="'+d.total+'" value="'+stage.reached+'"></progress></span>',
      stage.reached?tutorialTime(stage.ms/stage.reached):'—',num(stage.warnings),num(stage.inactive)]));
  const runs=table(['Поход','При первом входе','Последний этап','Время на карте','Последняя активность'],
    d.runs.map(r=>['<a href="#tutorial/'+r.id+'">Поход № '+r.id+'</a>',audienceName(r),escape(d.stages[r.step].label),tutorialTime(r.ms),date(r.seen)]));
  $('view').innerHTML=counts+box('Гости и игроки с аккаунтом',
    table(['Кто начал','Прохождения','Завершили','Доля завершивших'],audiences.map(([label,total,done])=>[label,num(total),num(done),share(done,total)]))+
    '<p class="empty">Выходили в меню · '+num(d.exited)+'. Впервые замечены уже во время похода · '+num(d.continued)+'.</p>'+
    (d.meanFinishMs==null?'':'<p class="empty">Среднее время в видимой вкладке от берега до свободной игры · '+tutorialTime(d.meanFinishMs)+'.</p>'))+
    box('Воронка учебного похода',funnel+'<p class="empty">¹ Последний этап незавершённых походов без активности более суток. Время считается в видимой вкладке. Для старых сохранений показаны только наблюдавшиеся этапы.</p>')+
    box('Последние прохождения',runs+pager(tutorialPage,d.more,'tutorial-page'));
}
function tutorialRun({run,stages,title}) {
  header('Поход № '+run.id,'Прохождение обучения','<a class="button-link" href="#tutorial">К статистике</a>');
  const status=run.finished?'Завершён':Date.now()-run.seen>=86400000?'Перерыв ≥ суток':'В процессе';
  const player=run.accountId ? '<p><a class="button-link" href="#user/'+encodeURIComponent(run.accountId)+'">Профиль · '+escape(run.name)+'</a></p>' : '';
  $('view').innerHTML='<div class="metrics">'+metric('При первом входе',audienceName(run),run.name||'')+
    metric('Время на карте',tutorialTime(run.ms),'Открытий · '+num(run.opens))+
    metric('Результат',status,title)+
    metric('Предупреждения',num(run.warnings),'Выходов в меню · '+num(run.exits))+'</div>'+
    box('Ход прохождения',player+table(['Этап','Время в видимой вкладке','Предупреждения'],
      stages.map(stage=>[escape(stage.label),tutorialTime(stage.ms),num(stage.warnings)]))+
      '<p class="empty">Первое наблюдение · '+date(run.started)+' · Последняя активность · '+date(run.seen)+'</p>');
}
function overview(d) {
  const total = d.series.reduce((n, r) => n + r.visits, 0),
    peak = Math.max(0, ...d.series.map((r) => r.peak));
  const select =
    '<label>Период<select id="days">' +
    [1, 7, 30, 90]
      .map(
        (n) => '<option value="' + n + '"' + (days === n ? ' selected' : '') + '>' + n + ' сут.</option>',
      )
      .join('') +
    '</select></label>';
  header('Обзор', 'Аналитика · обновлено ' + date(d.now), select);
  const chart =
    '<canvas id="chart" role="img" aria-label="Визиты по дням, значения в таблице ниже"></canvas><div class="chart-axis"><span>' +
    utcDay(d.series[0].day) +
    '</span><span>' +
    utcDay(d.series.at(-1).day) +
    '</span></div>' +
    '<details><summary>Данные по дням · UTC</summary>' +
    table(
      ['День', 'Визиты', 'Браузеры', 'Пик онлайн'],
      d.series.map((s) => [utcDay(s.day), num(s.visits), num(s.unique), num(s.peak)]),
    ) +
    '</details>';
  const sources = d.sources.length
    ? table(
        ['Сайт перехода', 'Визиты', 'Доля'],
        d.sources.map((s) => [
          escape(s.source || 'Прямой / неизвестно'),
          num(s.visits),
          Math.round((100 * s.visits) / total) + '%',
        ]),
      )
    : empty('Пока нет переходов за выбранный период.');
  const names = Object.fromEntries(d.worlds.map((w) => [w.id, w.title]));
  const areas = d.areas.length
    ? table(
        ['Где играют', 'Браузеры', 'Игроки'],
        d.areas.map((a) => [
          escape(names[a.area] || places[a.area] || 'Матч ' + a.area.slice(0, 8)),
          num(a.browsers),
          num(a.players),
        ]),
      )
    : empty('Сейчас нет открытых игровых вкладок.');
  const m = d.rooms;
  $('view').innerHTML =
    '<div class="metrics">' +
    metric('Сейчас онлайн', num(d.online.browsers), 'Вошедших игроков · ' + num(d.online.players)) +
    metric('Визиты', num(total), 'За выбранный период') +
    metric('Уникальные браузеры', num(d.unique), 'За выбранный период') +
    metric('Пиковый онлайн', num(peak), 'Браузеры одновременно') +
    '</div><div class="split">' +
    box('Визиты по дням', chart) +
    box('Источники визитов', sources) +
    '</div>' +
    '<div class="split">' +
    box(
      'Онлайн по разделам',
      areas + '<small>Всего зарегистрированных игроков · ' + num(d.accounts) + '</small>',
    ) +
    box(
      'Матчи с друзьями',
      table(
        ['Показатель', 'Матчи'],
        [
          ['Ожидают старта', num(m.waiting)],
          ['Идут сейчас', num(m.playing)],
          ['Созданы за период', num(m.created)],
          ['Начались за период', num(m.started)],
          ['Завершились за период', num(m.finished)],
        ],
      ),
    ) +
    '</div>' +
    '<h2>Публичные миры</h2>' +
    worldCards(d.worlds, d.areas);
  chartData = d.series;
  drawChart();
}
function worlds(d, r) {
  header('Миры и матчи', 'Управление', user.role === 'owner' ? '<a class="button-link primary" href="#launch">Новый сервер</a>' : '');
  const rooms = r.rooms.map((x) => {
    const live = x.started != null,
      end = live && x.started + x.hours * 3600000;
    return [
      live
        ? '<a href="#world/' + encodeURIComponent(x.id) + '">' + escape(x.title) + '</a>'
        : escape(x.title),
      live ? (end <= r.now ? 'Завершён' : 'Идёт') : 'Лобби',
      num(x.members),
      num(x.hours) + ' ч',
      date(x.created) + (!live && user.role === 'owner' ? button('Удалить лобби','removeWorld',JSON.stringify([x.id,0,x.title])) : ''),
    ];
  });
  $('view').innerHTML =
    '<h2>Публичные миры</h2>' +
    worldCards(d.worlds, d.areas) +
    box(
      'Матчи с друзьями',
      (rooms.length
        ? table(['Матч', 'Состояние', 'Участники', 'Длительность', 'Создан'], rooms)
        : empty('Лобби появятся здесь, когда игроки создадут матчи.')) +
        pager(roomPage, r.more, 'rooms-page'),
    );
}
function removalCopy(d) {
  if (d.mode === 'private') return {
    action: 'Удалить матч',
    warning: 'Участники потеряют доступ к матчу. Игра, приказы и результаты матча будут удалены безвозвратно.',
  };
  return {
    action: 'Удалить мир',
    warning: 'Мир, активная игра, приказы и записи на высадку будут удалены безвозвратно. ' +
      'Завершённые сезоны и их саги сохранятся.' +
      (d.managed ? '' : ' После перезапуска сервера этот системный мир не появится снова.'),
  };
}
function midgardWorldPage(d) {
  const status = { upcoming: 'Ожидает открытия', active: 'Идёт в реальном времени', finished: 'Завершён' };
  const back = '<a class="button-link" href="#worlds">Все миры</a>';
  const play = d.publicUrl ? '<a class="button-link" href="' + escape(d.publicUrl) + '">Открыть в игре</a>' : '';
  header(d.title, 'Мидгард · сезон ' + num(d.number) + ' · ×' + num(d.speed), back + play);
  const facts = table(['Показатель', 'Значение'], [
    ['Состояние', status[d.status]],
    ['Открытие', date(d.start)],
    ['Конец сезона', date(d.end)],
    d.mode === 'private' ? ['Вступление', 'Доступно участникам матча'] :
      ['Новым кланам', d.admissions ? 'Вступление разрешено по правилам сезона' : 'Вступление закрыто владельцем'],
    ['Игроки онлайн', onlineValue(d.id, d.online)],
  ]);
  const north = d.mode === 'private' ? '' : box('Живой Север', d.north ? table(['Показатель', 'Значение'], [
    ['Версия правил', num(d.north.version)],
    ['ИИ-королевства', num(d.north.crowns)],
    ['Местные кланы и города', num(d.north.clans - d.north.crowns)],
    ['Заселённые регионы', num(d.north.regions)],
  ]) + '<p>ИИ не входит в число игроков онлайн и не занимает места для высадки.</p>' :
    '<p>Сезон продолжается по прежним правилам. «Живой Север» появится в следующем сезоне.</p>');
  const seats = '<div class="metrics">' + metric('Кланы в сезоне', num(d.count), 'Лимит · ' + num(d.limit)) + '</div>';
  const search = '<form id="search" class="filters"><label>Название клана<input name="q" maxlength="80" value="' +
    escape(query) + '"></label><button>Найти</button></form>';
  const players = d.players.map((r) => [escape(r.name), escape(r.title), num(r.glory), num(r.settlements),
    num(r.population), num(r.companies)]);
  const list = box('Участники сезона', search + (players.length ?
    table(['Клан', 'Титул', 'Слава', 'Поселения', 'Жители', 'Дружины'], players) :
    empty(query ? 'Кланы по этому запросу не найдены.' : 'В этом сезоне пока нет кланов.')) +
    pager(objectPage, d.morePlayers, 'objects-page'));
  let manage = '', removal = '';
  if (user.role === 'owner') {
    const ownerActions = d.managed ? '<form id="world-name" class="filters"><label>Название<input name="title" required maxlength="48" value="' +
      escape(d.title) + '"></label><button>Переименовать</button></form>' +
      '<form id="midgard-admissions"><button>' + (d.admissions ? 'Закрыть приём новых кланов' : 'Открыть приём новых кланов') + '</button></form>' :
      '<p>' + (d.mode === 'private' ? 'Параметры матча выбрал его хозяин в лобби.' :
        'Параметры запуска этого мира задаются конфигурацией сервера.') + '</p>';
    manage = box('Управление миром', ownerActions + '<p>Скорость и расписание задаются при создании.</p>');
    const {action, warning} = removalCopy(d);
    removal = '<section class="box world-removal"><p>' + escape(warning) + '</p>' +
      button(action, 'remove-midgard') + '</section>';
  }
  const previous = d.latestResults?.length ? box('Завершённые сезоны', table(['Сезон', 'Завершение', 'Кланы'],
    d.latestResults.map((r) => [num(r.season), date(r.finished), num(r.count)]))) : '';
  $('view').innerHTML = seats + box('Состояние сезона', facts) + north + list + manage + previous + removal;
  detail = d;
}
function worldPage(d) {
  if (d.engine === 'kingdom') {
    midgardWorldPage(d);
    return;
  }
  const s = d.season,
    target = d.selection;
  header(
    s.title,
    'Управление · сезон ' + num(s.number) + ' · ×' + num(s.speed),
    '<a class="button-link" href="#worlds">Все миры</a>',
  );
  const tabs =
    '<div class="tabs" aria-label="Объекты мира">' +
    Object.entries(types)
      .map(
        ([k, v]) =>
          '<button data-action="tab" data-value="' +
          k +
          '" class="' +
          (k === type ? 'active' : '') +
          '" aria-pressed="' +
          (k === type) +
          '">' +
          v +
          '</button>',
      )
      .join('') +
    '</div>';
  let html =
    '<div class="metrics">' +
    metric('Дома в сезоне', num(s.count), 'Лимит · ' + num(s.limit)) +
    metric('Города', num(d.counts.cities)) +
    metric('Отряды', num(d.counts.units)) +
    metric('Приказы игроков', num(d.counts.orders), 'Отправителей · ' + num(d.counts.actors)) +
    '</div>' +
    tabs;
  if (d.list) {
    const rows = d.list.rows.map((r) => [
      button(r.name, 'object', r.id),
      '№ ' + num(r.id),
      escape(r.house || 'Вольный дом'),
    ]);
    html += box(
      types[type],
      '<form id="search" class="filters"><label>Название или номер<input name="q" maxlength="80" value="' +
        escape(query) +
        '"></label><button>Найти</button></form>' +
        (houseFilter
          ? '<div class="actions"><span>Дом · ' +
            escape(houseFilter.name) +
            '</span>' +
            button('Показать все', 'tab', type) +
            '</div>'
          : '') +
        (rows.length
          ? table(['Объект', 'Номер', 'Владелец'], rows)
          : empty('Объектов по этому запросу нет.')) +
        pager(objectPage, (objectPage + 1) * 25 < d.list.total, 'objects-page'),
    );
  }
  if (target) {
    const facts = table(
      ['Параметр', 'Сейчас'],
      target.fields.map((f) => [escape(f.label), shown(f, f.value)]),
    );
    const form =
      user.role === 'owner' && !s.finished && !s.waiting
        ? '<form id="editor" class="editor"><label>Параметр<select name="field">' +
          target.fields
            .map((f) => '<option value="' + escape(f.key) + '">' + escape(f.label) + '</option>')
            .join('') +
          '</select></label>' +
          '<label>Новое значение<input name="value" type="number" required step="1" aria-describedby="range"></label><small id="range" class="wide"></small>' +
          '<label class="wide">Причина изменения<textarea name="reason" rows="2" minlength="3" maxlength="240" required></textarea></label><button class="primary wide">Проверить изменение</button></form>'
        : empty(
            s.finished
              ? 'Сезон завершён. Доступен просмотр итогов.'
              : s.waiting
                ? 'Редактирование откроется со стартом сезона.'
                : 'У вашей роли есть доступ к просмотру.',
          );
    const holdings =
      type === 'house'
        ? '<div class="actions">' +
          button('Города дома', 'holdings', 'city') +
          button('Отряды дома', 'holdings', 'unit') +
          '</div>'
        : '';
    html += '<div id="target-card" tabindex="-1">' + box(target.name, holdings + '<div class="target-layout">' + facts + form + '</div>') + '</div>';
  }
  html += box(
    'Состояние сезона',
    table(
      ['Показатель', 'Значение'],
      [
        ['Игроки онлайн', onlineValue(worldId, d.online)],
        ['Открытые браузеры', onlineValue(worldId, d.online, 'browsers')],
        ['Начало', date(s.realStart)],
        ['Завершение', date(s.realEnd)],
      ],
    ),
  );
  if (user.role==='owner' && type==='world') {
    const target = JSON.stringify([worldId,s.number,s.title]);
    html += box('Управление игрой',
      '<form id="world-name" class="filters"><label>Название<input name="title" required maxlength="48" value="'+escape(s.title)+'"></label><button>Переименовать</button></form>'+
      (!s.finished && !s.waiting ? '<form id="world-speed" class="filters"><label>Скорость мира<input type="number" name="speed" min="1" max="720" step="1" required value="'+s.speed+'"></label><button>Изменить скорость</button></form>' : '') +
      '<div class="actions">'+button(operations.restart,'restart',target)+button(operations.removeWorld,'removeWorld',target)+'</div>');
  }
  const scores = d.leaders.map((r) => [num(r.rank), escape(r.name), num(r.total)]);
  html += box(
    'Лидеры сезона',
    scores.length ? table(['Место', 'Дом', 'Очки'], scores) : empty('В сезоне ещё нет домов.'),
  );
  if (d.history.length)
    html += box(
      'Завершённые сезоны',
      table(
        ['Сезон', 'Дома', 'Первый в рейтинге', 'Очки'],
        d.history.map((r) => [
          num(r.season),
          num(r.houses),
          escape(r.leader || '—'),
          r.score == null ? '—' : num(r.score),
        ]),
      ),
    );
  $('view').innerHTML = html;
  detail = d;
  if ($('editor')) fieldChanged();
}
function fieldChanged() {
  const form = $('editor'),
    f = detail.selection.fields.find((f) => f.key === form.elements.field.value);
  const input = form.elements.value;
  input.min = f.min;
  input.max = f.max;
  input.value = f.value;
  $('range').textContent =
    'Сейчас ' +
    shown(f, f.value) +
    '. ' +
    (variant(f) ? '0 — закрыт, 1 — открыт.' : 'Диапазон ' + num(f.min) + ' — ' + num(f.max) + '.');
}
function audit(d) {
  header('Журнал изменений', 'Управление');
  const rows = d.rows.map((r) => operations[r.type] ? [
    date(r.at),escape(r.actor),escape(r.name)+' · '+r.season,operations[r.type],
    r.type==='rename' ? escape(r.before)+' → '+escape(r.value) : r.type==='speed' ? '×'+num(r.before)+' → ×'+num(r.speed) :
      r.type==='admissions' ? (r.value ? 'Приём открыт' : 'Приём закрыт') : '—','Подтверждено владельцем'
  ] : r.type === 'launch' ? [
    date(r.at),escape(r.actor),'<a href="#world/'+encodeURIComponent(r.world)+'">'+escape(r.name)+'</a>',
    'Запуск сервера', (r.engine === 'kingdom' ? 'Мидгард · ' : 'Лига · ') + '×'+num(r.speed) +
      (r.engine === 'kingdom' && r.crowns != null ? ' · ИИ-королевства · ' + num(r.crowns) : ''), 'Создан публичный мир'
  ] : [
    date(r.at),
    escape(r.actor),
    escape(r.worldTitle || places[r.world] || r.world) + '<small>Сезон ' + num(r.season) + '</small>',
    escape(r.name) +
      (r.type === 'world' ? '' : ' № ' + num(r.id)) +
      '<small>' +
      escape(r.label) +
      '</small>',
    num(r.before) + ' → ' + num(r.value),
    escape(r.reason),
  ]);
  $('view').innerHTML = box(
    'Действия сотрудников',
    (rows.length
      ? table(['Время', 'Сотрудник', 'Мир', 'Объект', 'Изменение', 'Причина'], rows)
      : empty('Зафиксированных изменений пока нет.')) +
      '<div class="paging">' +
      button('Новее', 'audit-prev', '', auditPages.length === 1) +
      button('Ранее', 'audit-next', d.rows.at(-1)?.entry, !d.more) +
      '</div>',
  );
}
const roleName = (role) => (role === 'owner' ? 'Владелец' : 'Аналитик');
const accessTitle = () => (user.role === 'owner' ? 'Сотрудники и доступ' : 'Учётная запись');

function accessPage(staff) {
  header(accessTitle(), user.login);
  const sections = [];
  if (staff) {
    sections.push(
      box(
        'Сотрудники',
        table(
          ['Логин', 'Роль'],
          staff.map((account) => [escape(account.login), roleName(account.role)]),
        ),
      ),
    );
    sections.push(
      box(
        'Добавить сотрудника',
        `
      <form class="editor" id="create-staff">
        <label>Логин сотрудника<input name="login" required minlength="3" maxlength="32" pattern="[a-z][a-z0-9_\\-]{2,31}" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="login-format"></label>
        <label>Роль<select name="role"><option value="viewer">Аналитик · просмотр</option><option value="owner">Владелец · полный доступ</option></select></label>
        <small id="login-format" class="wide">От 3 до 32 символов. Начните со строчной латинской буквы. Можно использовать цифры, дефис и подчёркивание.</small>
        <label class="wide">Начальный пароль<input type="password" name="password" required minlength="12" maxlength="128" autocomplete="new-password" aria-describedby="initial-length"></label>
        <small id="initial-length" class="wide">От 12 до 128 символов. Передайте пароль сотруднику для первого входа.</small>
        <p class="form-error wide" role="alert"></p>
        <button class="primary wide">Добавить сотрудника</button>
      </form>`,
      ),
    );
  }
  sections.push(
    box(
      'Мой пароль',
      `
    <form class="editor" id="change-password">
      <input name="username" type="text" autocomplete="username" value="${escape(user.login)}" hidden>
      <label class="wide">Текущий пароль<input type="password" name="currentPassword" required autocomplete="current-password" maxlength="128"></label>
      <label>Новый пароль<input type="password" name="newPassword" required minlength="12" maxlength="128" autocomplete="new-password" aria-describedby="password-length"></label>
      <label>Повторите новый пароль<input type="password" name="repeat" required maxlength="128" autocomplete="new-password"></label>
      <small id="password-length" class="wide">От 12 до 128 символов. После смены пароля на других устройствах потребуется войти снова.</small>
      <p class="form-error wide" role="alert"></p>
      <button class="primary wide">Сменить пароль</button>
    </form>`,
    ),
  );
  $('view').innerHTML = '<div class="access-layout">' + sections.join('') + '</div>';
}
async function saveAccessForm(form) {
  const submit = form.querySelector('button');
  if (submit.disabled) return;
  const values = Object.fromEntries(new FormData(form));
  const creating = form.id === 'create-staff';
  const error = form.querySelector('[role="alert"]');
  error.textContent = '';
  if (!creating && values.newPassword !== values.repeat) {
    form.elements.repeat.setCustomValidity('Пароли должны совпадать.');
    form.elements.repeat.reportValidity();
    form.elements.repeat.setCustomValidity('');
    return;
  }
  submit.disabled = true;
  try {
    if (creating) await api('staff', values);
    else
      await api('password', { currentPassword: values.currentPassword, newPassword: values.newPassword });
    form.reset();
    if (form.isConnected)
      await render({
        message: creating
          ? 'Сотрудник ' + values.login + ' добавлен.'
          : 'Пароль изменён. Другие сессии завершены.',
      });
  } catch (e) {
    if (form.isConnected) error.textContent = e.message;
  } finally {
    submit.disabled = false;
  }
}
function usersPageView(d) {
  header('Игроки', 'Зарегистрированные аккаунты');
  $('view').innerHTML =
    '<form id="user-search" class="filters"><label>Имя или ID<input name="q" value="' +
    escape(usersQuery) +
    '"></label><button>Найти</button></form>' +
    (d.rows.length
      ? table(
          ['Имя', 'ID', 'Регистрация'],
          d.rows.map((u) => [
            '<a href="#user/' + encodeURIComponent(u.player) + '">' + escape(u.name) + '</a>',
            escape(u.player),
            u.registered ? date(u.registered) : 'Дата неизвестна'
          ])
        )
      : empty('Аккаунтов по запросу нет.')) +
    pager(usersPage, d.more, 'users-page');
}

function userProfileView(account, profile, names) {
  header(account.name, 'Профиль игрока', '<a class="button-link" href="#users">Все игроки</a>');
  const rows = Object.entries(profile.worlds)
    .filter(([, h]) => h)
    .map(([key, h]) => [
      escape(names[key]),
      escape(h.name),
      num(h.rank),
      num(h.total),
      num(h.cities.length),
      num(h.population),
      num(h.units)
    ]);
  const history = Object.entries(profile.history).flatMap(([key, items]) =>
    items.map((h) => [
      escape(names[key]) + ' · ' + num(h.season),
      escape(h.name),
      num(h.rank),
      num(h.total)
    ])
  );
  $('view').innerHTML =
    box(
      'Аккаунт',
      table(
        ['Параметр', 'Значение'],
        [
          ['ID', escape(account.player)],
          ['Логин', escape(account.login)],
          ['Регистрация', account.registered ? date(account.registered) : 'Дата неизвестна'],
          ['Матчи с друзьями', num(profile.matches.total)],
          ['Завершено матчей', num(profile.matches.finished)],
          ['Усиления на складе', num(profile.supplies.stock)]
        ]
      )
    ) +
    box(
      'Текущие лиги',
      rows.length
        ? table(['Мир', 'Дом', 'Место', 'Очки', 'Города', 'Население', 'Отряды'], rows)
        : empty('Игрок пока не вступил в лигу.')
    ) +
    box(
      'Прошедшие сезоны',
      history.length ? table(['Лига', 'Дом', 'Место', 'Очки'], history) : empty('Результатов пока нет.')
    );
}

function archivePageView(d, single, page) {
  header(
    single ? d.title + ' · сезон ' + d.season : 'Архив лиг',
    'Результаты',
    single ? '<a class="button-link" href="#archive">Все результаты</a>' : ''
  );
  if (single)
    $('view').innerHTML = box(
      'Итоговая таблица',
      date(d.closed) +
        (d.rows.length
          ? table(
              ['Место', 'Дом', 'Очки'],
              d.rows.map((r) => [num(r.rank), escape(r.name), num(r.total)])
            )
          : empty('Участников не было.')) +
        pager(page, d.more, 'result-page')
    );
  else
    $('view').innerHTML = box(
      'Завершённые сезоны',
      (d.rows.length
        ? table(
            ['Лига', 'Завершение', 'Дома', 'Победитель'],
            d.rows.map((r) => [
              '<a href="#result/' +
                encodeURIComponent(r.world) +
                '/' +
                r.season +
                '">' +
                escape(r.title) +
                ' · ' +
                r.season +
                '</a>',
              date(r.closed),
              num(r.count),
              escape(r.winner || '—') +
                (user.role === 'owner'
                  ? button(
                      'Удалить результат',
                      'removeResult',
                      JSON.stringify([r.world, r.season, r.title])
                    )
                  : '')
            ])
          )
        : empty('Здесь появятся результаты завершённых сезонов.')) +
        pager(archivePage, d.more, 'archive-page')
    );
}

async function render({ reset = false, message = '' } = {}) {
  if (!user) return;
  const stamp = ++generation,
    [section, id] = location.hash.slice(1).split('/');
  const route =
    section === 'world' && id
      ? 'world'
      : ['worlds', 'solo', 'tutorial', 'audit', 'access', 'releases', 'launch','users','user','archive','result'].includes(section)
        ? section
        : 'overview';
  const first = reset || (route === 'world' && id !== worldId);
  if (first) {
    type = 'world';
    item = 0;
    query = '';
    objectPage = 0;
    roomPage = 0;
    auditPages = [null];
    releasePages = [null];
    detail = null;
    houseFilter = null;
  }
  worldId = route === 'world' ? id : null;
  for (const a of document.querySelectorAll('nav a')) {
    const active = a.hash === '#' + (['world','launch'].includes(route) ? 'worlds' : route==='user' ? 'users' : route==='result' ? 'archive' : route);
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (first) {
    $('view').replaceChildren();
    header(
      {
        world: 'Мир',
        worlds: 'Миры и матчи',
        users:'Игроки',user:'Профиль игрока',archive:'Архив лиг',result:'Итоги сезона',launch: 'Новый сервер',
        overview: 'Обзор', solo:'Одиночная игра', tutorial:'Прохождение обучения',
        audit: 'Журнал изменений',
        releases: 'Версии',
        access: accessTitle(),
      }[route],
      'Асгард',
    );
  }
  chartData = null;
  notice(message);
  $('view').setAttribute('aria-busy', 'true');
  try {
    let draw;
    if (route === 'world') {
      const p = new URLSearchParams({ world: id, type, q: query, page: String(objectPage) });
      if (item !== null) p.set('id', item);
      if (houseFilter) p.set('house', houseFilter.id);
      const data = await api('world?' + p);
      draw = () => worldPage(data);
    } else if (route === 'worlds') {
      const [data, rooms] = await Promise.all([api('overview?days=1'), api('rooms?page=' + roomPage)]);
      draw = () => worlds(data, rooms);
    } else if (route==='solo') {
      if (first) soloPage=0;
      const q=new URLSearchParams({days,page:soloPage,phase:soloFilter});
      if(id)q.set('id',id);
      const data=await api('solo?'+q);
      draw=()=>tributeDesk(data);
    } else if (route==='tutorial') {
      const q = id ? new URLSearchParams({id}) : new URLSearchParams({days,audience:tutorialAudience,page:tutorialPage});
      const data = await api('tutorial?'+q);
      draw = () => id ? tutorialRun(data) : tutorialReport(data);
    } else if (route==='users') {
      const d=await api('users?'+new URLSearchParams({q:usersQuery,page:usersPage}));
      draw=()=>usersPageView(d);
    } else if (route==='user') {
      const {user:account,profile,names}=await api('user?id='+encodeURIComponent(id));
      draw=()=>userProfileView(account,profile,names);
    } else if (route==='archive' || route==='result') {
      const season=Number(location.hash.split('/')[2]), single=route==='result';
      const page=Number(location.hash.split('/')[3])||0;
      const d=await api('archive?'+new URLSearchParams(single?{world:id,season,page}:{page:archivePage}));
      draw=()=>archivePageView(d,single,page);
    } else if (route === 'launch') {
      const options = await api('worlds/options');
      draw = () => {
        header('Новый сервер', 'Миры и матчи', '<a class="button-link" href="#worlds">Все миры</a>', false);
        launchForm($('view'), options, {
          box,
          escape,
          confirm: (settings, summary) => {
            draft = { launch: settings };
            review('Запустить сервер?', summary, 'Запустить сервер');
          },
        });
      };
    } else if (route === 'releases') {
      const cursor = releasePages.at(-1);
      const data = await api('releases' + (cursor ? '?before=' + cursor : ''));
      draw = () => {
        header('Версии', 'Управление игрой');
        releasePage($('view'), data, { owner:user.role === 'owner', api, escape, date, box, table, notice,
          page: next => { if (next) releasePages.push(next); else releasePages.pop(); render(); },
          previous: Boolean(cursor),
          confirm: (change, summary) => {
            draft = {release:change};
            review('Применить раздачу?',summary,'Применить');
          }
        });
      };
    } else if (route === 'access') {
      const staff = user.role === 'owner' ? (await api('staff')).staff : null;
      draw = () => accessPage(staff);
    } else if (route === 'audit') {
      const data = await api('audit' + (auditPages.at(-1) ? '?before=' + auditPages.at(-1) : ''));
      draw = () => audit(data);
    } else {
      const data = await api('overview?days=' + days);
      draw = () => overview(data);
    }
    if (stamp === generation) draw();
  } catch (e) {
    if (stamp === generation) {
      detail = null;
      $('view').replaceChildren();
      notice(e.message);
    }
  } finally {
    if (stamp === generation) $('view').setAttribute('aria-busy', 'false');
  }
}
async function enter() {
  user = await api('me');
  $('gate').hidden = true;
  $('shell').hidden = false;
  $('who').textContent = user.login;
  $('role').textContent = roleName(user.role);
  $('access-link').textContent = user.role === 'owner' ? 'Сотрудники' : 'Мой пароль';
  await render({ reset: true });
}
$('login').onsubmit = async (e) => {
  e.preventDefault();
  const form = e.currentTarget,
    submit = form.querySelector('button');
  submit.disabled = true;
  try {
    await api('login', Object.fromEntries(new FormData(form)));
    form.reset();
    $('login-error').textContent = '';
    await enter();
  } catch (err) {
    $('login-error').textContent = err.message;
  } finally {
    submit.disabled = false;
  }
};
$('logout').onclick = async () => {
  try {
    await api('logout', {});
    gate();
  } catch (e) {
    notice(e.message);
  }
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const val = b.dataset.value;
  switch (b.dataset.action) {
    case 'users-page': usersPage=Number(val); break;
    case 'archive-page': archivePage=Number(val); break;
    case 'result-page': location.hash=location.hash.split('/').slice(0,3).join('/')+'/'+val; return;
    case 'remove-midgard': {
      if (user.role !== 'owner' || detail?.engine !== 'kingdom' || detail.id !== worldId) return;
      const {action, warning} = removalCopy(detail);
      draft = { lifecycle: { type: 'removeWorld', world: detail.id, season: detail.number, before: detail.title,
        confirmed: true, request: crypto.randomUUID() } };
      review(action + '?', detail.title + ' · сезон ' + num(detail.number) + ' · кланов ' + num(detail.count) +
        '\n\n' + warning, action);
      return;
    }
    case 'restart':
    case 'removeWorld':
    case 'removeResult': {
      const [world,season,title]=JSON.parse(val), type=b.dataset.action;
      draft={lifecycle:{world,season,type,confirmed:true,request:crypto.randomUUID()}};
      const warning=type==='restart'?'Идущая партия закончится. Очки сезона будут зафиксированы, участники начнут заново.':
        type==='removeResult'?'Итоговая таблица исчезнет из архива. Восстановить её из панели нельзя.':
        'Игроки утратят доступ к этой игре. Результаты начавшейся публичной лиги сохранятся в архиве.';
      review(operations[type]+'?',title+(season?' · сезон '+season:' · лобби')+'\n'+warning,operations[type]); return;
    }
    case 'holdings':
    case 'tab':
      houseFilter =
        b.dataset.action === 'holdings' ? { id: detail.selection.id, name: detail.selection.name } : null;
      type = val;
      item = type === 'world' ? 0 : null;
      query = '';
      objectPage = 0;
      break;
    case 'object':
      item = Number(val);
      render().then(() => {
        const card = $('target-card');
        if (card) {
          card.focus({ preventScroll: true });
          card.scrollIntoView({ block: 'start' });
        }
      });
      return;
    case 'objects-page':
      objectPage = Number(val);
      item = null;
      break;
    case 'solo-page':
      soloPage = Number(val);
      break;
    case 'tutorial-page':
      tutorialPage = Number(val);
      break;
    case 'rooms-page':
      roomPage = Number(val);
      break;
    case 'audit-prev':
      if (auditPages.length > 1) auditPages.pop();
      break;
    case 'audit-next':
      auditPages.push(val);
      break;
    case 'refresh':
      break;
    default:
      return;
  }
  render();
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'days') {
    days = +e.target.value; tutorialPage=0; soloPage=0;
    render();
  }
  if (e.target.id === 'solo-filter') { soloFilter=e.target.value; soloPage=0; render(); }
  if (e.target.id === 'tutorial-audience') { tutorialAudience=e.target.value; tutorialPage=0; render(); }
  if (e.target.name === 'field') fieldChanged();
});
document.addEventListener('submit', (e) => {
  if (['create-staff', 'change-password'].includes(e.target.id)) {
    e.preventDefault();
    saveAccessForm(e.target);
    return;
  }
  if (e.target.id==='user-search') {
    e.preventDefault(); usersPage=0; usersQuery=e.target.elements.q.value.trim(); render(); return;
  }
  if (e.target.id==='world-name') {
    e.preventDefault();
    const value=e.target.elements.title.value.trim(), s=detail.engine === 'kingdom' ? detail : detail.season;
    if (value===s.title) { notice('Это название уже установлено.'); return; }
    draft={lifecycle:{type:'rename',world:worldId,season:s.number,value,before:s.title,confirmed:true,request:crypto.randomUUID()}};
    review('Переименовать игру?',s.title+' → '+value,'Переименовать'); return;
  }
  if (e.target.id === 'midgard-admissions') {
    e.preventDefault();
    const before = detail.admissions, value = !before;
    const action = value ? 'Открыть приём' : 'Закрыть приём';
    draft = { lifecycle: { type: 'admissions', world: worldId, season: detail.number, before, value,
      confirmed: true, request: crypto.randomUUID() } };
    review(action + '?', detail.title + ' · ' + (value ? 'Новые кланы смогут вступить по правилам сезона.' :
      'Участники сезона смогут продолжить игру.'), action);
    return;
  }
  if (e.target.id==='world-speed') {
    e.preventDefault();
    const speed=e.target.elements.speed.valueAsNumber, s=detail.season;
    if (speed===s.speed) { notice('Такая скорость уже установлена.'); return; }
    draft={lifecycle:{type:'speed',world:worldId,season:s.number,speed,before:s.speed,confirmed:true,request:crypto.randomUUID()}};
    review('Изменить скорость мира?',s.title+' · ×'+s.speed+' → ×'+speed+'. Сроки текущих приказов и конца сезона будут пересчитаны.','Изменить скорость'); return;
  }
  if (e.target.id === 'search') {
    e.preventDefault();
    query = e.target.elements.q.value.trim();
    objectPage = 0;
    item = null;
    render();
  }
  if (e.target.id !== 'editor') return;
  e.preventDefault();
  if ($('view').getAttribute('aria-busy') === 'true') return;
  const form = e.target,
    target = detail.selection,
    f = target.fields.find((x) => x.key === form.elements.field.value);
  const value = form.elements.value.valueAsNumber,
    reason = form.elements.reason.value.trim();
  if (value === f.value || reason.length < 3) {
    notice(value === f.value ? 'Новое значение совпадает с текущим.' : 'Укажите причину изменения.');
    return;
  }
  draft = {
    world: worldId,
    season: detail.season.number,
    type: target.type,
    id: target.id,
    owner: target.owner,
    field: f.key,
    before: f.value,
    value,
    reason,
    request: crypto.randomUUID(),
  };
  const summary = [
    detail.season.title + ' · сезон ' + draft.season,
    target.name + ' · ' + f.label,
    shown(f, f.value) + ' → ' + shown(f, value),
    reason,
  ].join('\n');
  review('Применить изменение?',summary,'Применить');
});
$('cancel').onclick = () => $('confirm').close();
$('removal-input').oninput = () => { $('apply').disabled = !canApply(); };
$('apply').onclick = async () => {
  if (!draft || !canApply()) return;
  $('apply').disabled = true;
  $('removal-input').disabled = true;
  try {
    if (draft.lifecycle) {
      const operation=draft.lifecycle;
      await api('lifecycle',operation);
      draft=null; $('confirm').close();
      if (operation.type==='removeWorld' && location.hash!=='#worlds') location.hash='worlds';
      else await render({message:'Изменение сохранено в журнале.'});
      return;
    }
    if (draft.launch) {
      const launched = await api('worlds',draft.launch);
      draft = null;
      $('confirm').close();
      location.hash = 'world/'+launched.id;
      return;
    }
    const releasing = Boolean(draft.release);
    if (releasing) {
      await api('releases', draft.release);
      releasePages = [null];
    } else await api('edit', draft);
    draft = null;
    $('confirm').close();
    await render({ message: releasing ? 'Раздача обновлена. Запись добавлена в историю версий.' : 'Изменение применено и записано в журнал.' });
  } catch (e) {
    if ($('confirm').open)
      $('review').textContent = e.message + '\nВернитесь к карточке для сверки или повторите запрос.';
  } finally {
    $('removal-input').disabled = false;
    $('apply').disabled = !canApply();
  }
};
window.addEventListener('hashchange', () => { $('confirm').close(); draft = null; render({ reset: true }); });
window.addEventListener('resize', drawChart);
// Update only the numbers while the owner is editing a world or confirming an action.
async function refreshOnline() {
  if (!user || document.hidden) return;
  if (['', '#overview'].includes(location.hash)) return render();
  const counters = document.querySelectorAll('[data-online-world]');
  if (!counters.length) return;
  try {
    const areas = new Map((await api('online')).map((a) => [a.area, a]));
    for (const node of counters) {
      const { onlineWorld, onlineCount } = node.dataset;
      node.textContent = num(areas.get(onlineWorld)?.[onlineCount] ?? 0);
    }
  } catch {
    // Preserve the last reading on transient connection failures.
  }
}
setInterval(refreshOnline, 45000);
document.addEventListener('visibilitychange', refreshOnline);
enter().catch((e) => {
  gate();
  if (e.message !== 'Войдите в CRM.') $('login-error').textContent = e.message;
});
