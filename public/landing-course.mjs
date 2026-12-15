import { newKingdomTraining, plotPlans, companies } from './kingdom-engine.mjs';
import { freeWorkers, operating, materials, buildings, outposts, canPay } from './kingdom-economy.mjs';
import { progressOf, knowledge, knowledgeStatus } from './kingdom-progress.mjs';
import { resource } from './kingdom-map.mjs';
import { distance } from './league-map.mjs';
import { loadLanding, saveLanding, resetLanding } from './landing-save.mjs';

export const stages = [
  'Карта и столица', 'Первое здание', 'Добыча железа', 'Разведка', 'Первое знание', 'Создание дружины', 'Общий мир',
];

const tips = [
  'Перетащите карту. Приблизьте её колёсиком, кнопкой «+» или разведите два пальца. Контур отмечает ваши земли. В тумане скрыты ещё не разведанные гексы. Если в столице стоит дружина, выберите название города.',
  'В городе видны все жители и те, кому ещё можно дать работу. Нажмите на ресурс вверху, чтобы увидеть доход и расходы за час. Откройте «Стройку», сравните расход материалов и добавьте проект в очередь. Строители ускоряют работу.',
  'Железо нужно для снаряжения дружин. Заказы выполняются по очереди. Срок виден на гексе и в городе. Горняки сначала занимают самые богатые месторождения. Сравните приход железа вверху до и после строительства.',
  'Для ручного приказа выберите «Движение», укажите доступный гекс на границе тумана, проверьте время в пути и отправьте отряд. Авторазведка сама ищет новые земли и останавливается при опасности. Вернуться к движущейся дружине можно стрелкой ↶ на карте.',
  'Стрелки в древе ведут от основ к зависимым знаниям. Для кузнечного дела нужны очки знаний и опыт строительства шахты. Другой путь — «Купеческое дело», оно открывает рынок. Условия и эффект указаны в описании.',
  'Освободите работников кнопкой «−» напротив занятия. Набор займёт их и потребует снаряжения. В карточке дружины сравните силу, мораль и запас снабжения. При выборе цели атаки сначала откроется прогноз сражения. Проверьте потери до подтверждения приказа.',
  'В тренировке можно безопасно пробовать разные решения. В общем мире решение влияет и на других игроков.',
];

const $ = id => document.getElementById(id);
const jobs = ['logging', 'trade', 'craft', 'mining', 'building', 'farming'];
const action = (task, label, target, selector, extra) => ({ task, label, target, selector, ...extra });
const city = (tab, k) => ({ object: 'city', k, tab });
const unit = u => ({ object: 'unit', k: u.k, id: u.id });
const land = k => ({ object: 'land', k });
const order = (type, kind) => '[data-order="' + type + '"][data-kind="' + kind + '"]';
const restart = task => action(task, 'Начать заново', { restart: true });

export function landingWorld(snapshot) {
  const saved = snapshot.world;
  const valid = saved?.version === 1 && saved.houses?.raven && saved.cities?.[saved.houses.raven.capital];
  const world = valid ? saved : newKingdomTraining();
  if (!valid) {
    // Keep room for a different first building, the mine and a levy, even
    // when the player starts all three before the first economy tick.
    world.houses.raven.stock.timber = 260;
    world.houses.raven.stock.stone = 170;
    world.landing = { skipped: [], session: { deskHidden: true } };
  }
  world.landing ??= { skipped: [] };
  world.landing.skipped ??= [];
  return world;
}

// Prefer the simulation's records of completed work over the current screen.
// Thus an early order, a closed panel and resuming on a second device all work.
export function checkLanding(world, forecast, openedCapital = false) {
  const house = world.houses.raven;
  const { practice, learned } = progressOf(house);
  const own = obj => obj.house === house.id;
  const cities = Object.values(world.cities).filter(own);
  const units = Object.values(world.companies).filter(own);
  const plots = Object.values(world.outposts).filter(own);
  const mine = plots.find(post => post.kind === 'mine' && operating(post) && !post.damaged &&
    world.cities[post.city]?.workers.mining > 0 && forecast.production.iron > 0);
  const data = world.landing;
  const achieved = [
    openedCapital,
    cities.some(c => c.queue.some(p => p.action === 'build') || c.buildings.some(b => b !== 'longhouse')),
    !!mine,
    practice.explored >= 5,
    learned.length > 0,
    practice.companies > 0 || units.length > 1,
  ];
  for (let i = 0; i < achieved.length; i++) {
    if (achieved[i] && !data.done.includes(i + 1)) data.done.push(i + 1);
  }
  const step = achieved.findIndex((_, i) => !data.done.includes(i + 1) && !data.skipped.includes(i + 1));
  data.step = step < 0 ? 7 : step + 1;
  return { house, cities, units, plots, practice };
}

function shortfall(stock, project) {
  const missing = Object.entries(project.cost).filter(([key, n]) => stock[key] < n);
  return missing.map(([key, n]) => materials[key].toLowerCase() + ' +' + Math.ceil(n - stock[key])).join(', ');
}

function waitFor(project, town, context) {
  const row = context.work(town).find(r => r.item === project);
  const onSite = project.kind === 'mine';
  if (!row.eta) return action(row.blocked || 'Заказ ждёт предыдущего. Проверьте очередь города.', 'К очереди',
    city('construction', town.k), '.city-projects');
  if (onSite && context.selected === project.plot && context.view === 'land' && !context.material) {
    return action('Шахта в очереди. Сравните доход железа до и после стройки. Осталось', 'Доход железа',
      { material: 'iron' }, '#resources [data-material="iron"]', { eta: row.eta });
  }
  if (onSite && context.material === 'iron') {
    return action('Доход зависит от числа горняков и богатства жил. До завершения', 'К очереди',
      city('construction', town.k), '.city-projects', { eta: row.eta });
  }
  if (!onSite && context.scout && context.view === 'city') {
    return action('Идёт набор. Пока проверьте мораль и снабжение разведчиков. Осталось', 'К разведчикам',
      unit(context.scout), '.unit-overview', { eta: row.eta });
  }
  return action(onSite ? 'Проверьте срок стройки на гексе шахты. До завершения' :
    'Идёт набор. Подготовьте припасы для новой дружины. Осталось',
    onSite ? 'К шахте' : 'К набору', onSite ? land(project.plot) : city('army', town.k),
    onSite ? '.plot-order' : '.city-projects', { eta: row.eta });
}

export function landingTask(world, state, context) {
  const { house, cities, units, plots, practice } = state;
  const town = world.cities[house.capital];
  const data = world.landing;
  const step = data.step;
  if (step === 7) return action('Узнайте, что происходит в Мидгарде, пока вас нет в игре.', 'Об общем мире', { final: true });
  if (world.result) return restart('Учебный сезон завершён. Начните заново или пропустите этот этап.');
  if (!town || town.occupiedBy) return restart('Столица недоступна. Начните новую учебную партию.');
  const atTown = tab => city(tab, town.k);
  const supplies = project => action('Для заказа не хватает материалов. Нужно ещё — ' + shortfall(house.stock, project) + '.',
    'Учебный запас', { supplies: project.cost });
  const scout = units.find(u => u.kind === 'scout');
  const free = freeWorkers(town);
  const release = n => {
    const job = jobs.find(key => town.workers[key] > 0);
    if (!job) return restart('Нет работников для перевода. Дождитесь роста города или начните заново.');
    return action('Свободны ' + free + ' из нужных ' + n + '. Нажмите «−» у занятия, чтобы освободить ещё ' + (n - free) + '.',
      'К жителям', atTown('economy'), '[data-job="' + job + '"][data-delta="-1"]');
  };
  if (step === 1) return action('Приблизьте карту и выберите столицу ' + town.name + '.',
    'Найти столицу', { k: town.k, locate: true }, '[data-object="city"]');
  if (step === 2) {
    const kind = context.building();
    if (!kind) return canPay(house.stock, buildings.granary.cost)
      ? action('Проверьте свободные места в очереди города и выберите доступный проект.', 'К стройке', atTown('construction'), '.city-projects')
      : supplies(buildings.granary);
    return action(kind === 'granary' ? 'Поставьте амбар в очередь. Вместимость запасов провизии вырастет на ' + buildings.granary.storage.provisions + '.' :
      'Добавьте в очередь доступное здание. Например, «' + buildings[kind].label + '».',
      'К стройке', { ...atTown('construction'), building: kind }, order('build', kind));
  }
  if (step === 3) {
    const place = cities.find(c => c.queue.some(p => p.kind === 'mine'));
    if (place) return waitFor(place.queue.find(p => p.kind === 'mine'), place, context);
    const mine = plots.find(p => p.kind === 'mine');
    if (mine) {
      if (!town.workers.mining) return free > 0 ? action('Шахта готова. Назначьте горняка кнопкой «+» в экономике столицы.',
        'К горнякам', atTown('economy'), '[data-job="mining"][data-delta="1"]') : release(1);
      return action('Проверьте снабжение и состояние шахты. Если она недоступна, начните заново из подсказки.',
        'К шахте', land(mine.k));
    }
    const plot = Object.keys(house.seen).map(Number)
      .filter(k => resource(k, world.seed, world.rules) === 'Iron' && plotPlans(world, house, town, k).includes('mine'))
      .sort((a,b) => distance(a, town.k) - distance(b, town.k))[0];
    if (plot === undefined) return restart('Поблизости нет доступной железной жилы. Начните заново или пропустите этап.');
    if (!canPay(house.stock, outposts.mine.cost)) return supplies(outposts.mine);
    return action('Найдите железную жилу и закажите шахту. Сейчас добыча железа ' + context.forecast.production.iron + ' в час.',
      'Показать жилу', land(plot), '[data-action="plot-build"], ' + order('develop', 'mine'));
  }
  if (step === 4) {
    if (!scout) return restart('Разведчики потеряны. Начните заново или пропустите разведку.');
    if (context.marching === scout.id) return action(context.hasTarget ? 'Сверьте время в пути и подтвердите отправку разведчиков.' :
      'Выберите подсвеченный гекс у границы тумана и проверьте маршрут.', 'К маршруту', { route: true },
      '[data-action="confirm-march"]');
    const exploring = scout.autoScout?.status === 'moving' || scout.orders.length;
    return action((data.ironGain || '') + (exploring ? 'Новые гексы · ' + (practice.explored || 0) + ' / 5. Следите за снабжением.' :
      'Откройте 5 гексов вручную или включите авторазведку.'),
      'К разведчикам', unit(scout), exploring ? '.scout-controls' : '[data-action="auto-scout-start"]');
  }
  if (step === 5) {
    const kind = practice.mines ? 'smithcraft' : 'logistics';
    const item = knowledge[kind];
    const available = knowledgeStatus(house, kind).available;
    return action(available ? 'Изучите «' + item.label + '». ' + item.unlock.replace('Открывает', 'Это откроет') :
      'Накопите очки знаний · ' + Math.floor(house.accounts.knowledge) + ' / ' + item.points + '. Пока изучите связи в древе.',
      'К знанию', { knowledge: kind }, '[data-progress="learn"][data-kind="' + kind + '"]');
  }
  const place = cities.find(c => c.queue.some(p => p.action === 'recruit'));
  const occupied = units.find(u => u.k === (place || town).k);
  if (occupied) return action('Освободите гекс города для новой дружины. Отправьте отряд к соседнему гексу или на разведку.',
    'К дружине', unit(occupied), occupied.kind === 'scout' ? '[data-action="auto-scout-start"]' : '[data-action="march"]');
  if (place) return waitFor(place.queue.find(p => p.action === 'recruit'), place, context);
  if (free < companies.levy.people) return release(companies.levy.people);
  if (!canPay(house.stock, companies.levy.cost)) return supplies(companies.levy);
  return action('Жителей достаточно. Наберите ополчение в столице и дождитесь появления дружины.',
    'К набору', atTown('army'), order('recruit', 'levy'));
}

export function consumeRestartRequest() {
  const url = new URL(location.href);
  if (url.searchParams.get('restart') !== '1') return false;
  url.searchParams.delete('restart');
  history.replaceState(null, '', url);
  return true;
}

export async function beginLanding() {
  let snapshot = await loadLanding();
  if (consumeRestartRequest() && snapshot.world &&
    confirm('Начать «Первую высадку» заново? Текущая учебная партия будет заменена.')) {
    snapshot = await resetLanding();
  }
  const world = landingWorld(snapshot);
  const data = world.landing;
  data.done = snapshot.done.slice();
  data.step = snapshot.step;
  let status = snapshot.status === 'completed' ? 'completed' : 'in_progress';
  let previous, active, lastSave = 0, closed = false, conflict = false, summaryShown = false;
  let lastFocus, successTimeout;
  const guide = $('landing-course');
  const dialog = $('landing-info');
  const final = $('landing-final');
  const marker = $('landing-marker');
  guide.hidden = false;
  $('practice-guide').hidden = true;
  $('first-use').hidden = true;
  function save() {
    if (closed || conflict) return;
    lastSave = Date.now();
    return saveLanding({ world, status, step: data.step, done: data.done });
  }
  const leave = async href => {
    const saved = save();
    closed = true;
    await saved;
    if (!conflict) location.href = href;
  };
  const again = async () => {
    if (closed || !confirm('Начать «Первую высадку» заново? Заменится только эта учебная партия.')) return;
    closed = true;
    await resetLanding();
    if (!conflict) location.replace('/kingdom?course=landing');
  };
  function pointToControl(scroll = false) {
    lastFocus?.classList.remove('landing-target');
    if (!active?.selector || data.folded || dialog.open || final.open) return;
    lastFocus = [...document.querySelectorAll(active.selector)].find(el => el.getClientRects().length);
    if (!lastFocus) return;
    lastFocus.classList.add('landing-target');
    if (scroll) {
      lastFocus.scrollIntoView({ block: active.target.object === 'unit' ? 'nearest' : 'center', inline: 'nearest', container: 'nearest' });
      lastFocus.focus({ preventScroll: true });
    }
  }
  function showResult() {
    if (status !== 'completed') status = 'completed';
    if (!data.done.includes(7) && !data.skipped.includes(7)) data.done.push(7);
    $('landing-count').textContent = 'Пройдено этапов · ' + data.done.length + ' из 7';
    $('landing-summary').hidden = false;
    $('landing-world-title').textContent = 'Первая высадка завершена';
    $('landing-final').classList.add('completed');
    $('landing-finish').hidden = true;
    save();
  }
  function showFinal() {
    summaryShown = true;
    const recruits = Object.values(world.companies).find(u => u.house === 'raven' && u.kind !== 'scout');
    $('landing-recruits').textContent = recruits ?
      companies[recruits.kind].label + ' в строю. Воинов · ' + recruits.people + ', мораль · ' + recruits.morale + '%, снабжение · ' + recruits.supply + '.' : '';
    $('landing-recruits').hidden = !recruits;
    dialog.close();
    if (status === 'completed') showResult();
    if (!final.open) final.showModal();
  }
  function paint(context) {
    if (!active) return;
    const i = data.step;
    guide.dataset.step = i;
    guide.classList.toggle('folded', !!data.folded);
    $('landing-progress').textContent = i + ' / 7';
    $('landing-meter').value = i;
    $('landing-title').textContent = stages[i - 1];
    $('landing-fold').setAttribute('aria-expanded', String(!data.folded));
    $('landing-fold').setAttribute('aria-label', data.folded ? 'Вернуться к текущей задаче' : 'Свернуть обучение');
    $('settings-guide').checked = !data.folded;
    $('landing-fold').title = $('landing-fold').getAttribute('aria-label');
    $('landing-tip-title').textContent = stages[i - 1];
    const boost = $('landing-boost');
    boost.hidden = !active.eta || !context.canBoost;
    boost.textContent = context.boosting ? 'Обычный темп' : 'Ускорить ×5';
    boost.setAttribute('aria-pressed', String(context.boosting));
    boost.title = context.boosting ? 'Вернуть обычную скорость тренировки' : 'Ускорить учебное время до завершения заказа';
    $('landing-tip').textContent = tips[i - 1] + (boost.hidden ? '' :
      ' Кнопка «Ускорить ×5» временно ускоряет всю учебную партию. После заказа или ухода с задачи вернётся обычный темп.');
    $('landing-skip-step').hidden = status === 'completed';
    $('landing-skip').hidden = status === 'completed';
    $('landing-go').textContent = active.label;
    if ($('landing-task').textContent !== active.task) $('landing-task').textContent = active.task;
    const eta = $('landing-time');
    eta.hidden = !active.eta;
    if (active.eta) eta.dataset.eta = active.eta;
    else delete eta.dataset.eta;
    pointToControl();
    if (i === 7 && !data.folded && !summaryShown && !document.querySelector('dialog[open]')) showFinal();
  }
  function render(context) {
    if (closed || conflict) return;
    const { forecast } = context;
    const old = data.step;
    const state = checkLanding(world, forecast, context.openedCapital);
    data.baseIron ??= forecast.production.iron;
    if (data.done.includes(3) && !data.ironGain) {
      const current = forecast.production.iron;
      data.ironGain = current > data.baseIron ? 'Добыча железа выросла с ' + data.baseIron + ' до ' + current + ' в час. ' : 'Шахта работает. ';
    }
    active = landingTask(world, state, context);
    if (status === 'completed') active = action('Вы готовы основать своё королевство.', 'Итоги', { final: true });
    if (old !== data.step && data.done.includes(old)) {
      $('landing-note').textContent = '✓ ' + stages[old - 1];
      clearTimeout(successTimeout);
      successTimeout = setTimeout(() => { $('landing-note').textContent = ''; }, 4000);
    }
    paint(context);
    previous = context;
    const progress = [status, data.step, ...data.done].join('-');
    if (guide.dataset.progress !== progress || Date.now() - lastSave >= 9000) {
      guide.dataset.progress = progress;
      save();
    }
  }
  function mark(chart) {
    const k = active?.target.k;
    if (k == null || data.folded || chart.targeting || $('map-zone').inert) { marker.hidden = true; return; }
    const [x,y] = chart.screenPoint(k);
    marker.hidden = !Number.isFinite(x+y) || x < 0 || y < 0;
    marker.style.transform = 'translate(' + Math.round(x) + 'px, ' + Math.round(y - Math.min(93, chart.z * .9)) + 'px)';
  }
  $('landing-go').onclick = () => {
    if (!active || closed) return;
    const target = active.target;
    if (target.route) {
      if (previous.hasTarget) pointToControl(true);
      else $('map').focus({ preventScroll: true });
      return;
    }
    if (target.final) return showFinal();
    if (target.restart) return again();
    if (target.supplies) {
      if (!confirm('Выдать недостающие материалы только в этой тренировке?')) return;
      const stock = world.houses.raven.stock;
      for (const [key, count] of Object.entries(target.supplies)) stock[key] = Math.max(count, stock[key]);
      save();
      previous.refresh();
      return;
    }
    previous.focus(target);
    requestAnimationFrame(() => pointToControl(true));
  };
  $('landing-fold').onclick = () => {
    data.folded = !data.folded;
    previous.refresh();
    save();
  };
  $('landing-help').onclick = () => dialog.showModal();
  $('landing-close').onclick = () => dialog.close();
  dialog.onclose = final.onclose = () => pointToControl();
  $('landing-restart').onclick = $('landing-replay').onclick = again;
  $('landing-skip-step').onclick = () => {
    if (!data.skipped.includes(data.step)) data.skipped.push(data.step);
    dialog.close();
    if (data.step === 7) { showResult(); showFinal(); }
    else previous.refresh();
    save();
  };
  $('landing-skip').onclick = () => {
    if (!confirm('Пропустить курс и вернуться в лобби? Продолжить можно в справочнике.')) return;
    status = 'skipped';
    leave('/#continue');
  };
  $('landing-lobby').onclick = () => leave('/#continue');
  $('landing-finish').onclick = () => { showResult(); $('landing-worlds').focus(); };
  $('landing-worlds').onclick = () => leave('/#worlds/open');
  $('landing-return').onclick = () => final.close();
  window.addEventListener('asgard:landing-conflict', () => {
    conflict = true;
    final.close();
    dialog.close();
    $('landing-conflict').showModal();
  });
  $('landing-reload').onclick = () => location.reload();
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  return { world, save, render, mark, pointToControl,
    target: () => !data.folded && active?.target.k, paused: () => closed || conflict };
}
