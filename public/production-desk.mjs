import { rules as R } from './season-rules.mjs';
import { button, esc, titleOf, fmt, statName, yieldIcon, bar, row } from './league-council.mjs';
import { availableProjects, portraitClass, projectGrid, projectOrder } from './field-desk.mjs';
import { productionTimes } from './planning.mjs';
import { position, timeTag } from './orders-desk.mjs';
import { marchTime } from './league-world.mjs';
import { ruleHelp } from './league-help.mjs';

export function nextEmptyCity(cities, current) {
  const pos = cities.findIndex(c => c.k === current);
  for (let offset = 1; offset < cities.length; offset++) {
    const city = cities[(pos + offset) % cities.length];
    if (!city.queue.length && !(city.governor && city.governorHasProject)) return city;
  }
}
const project = n => R.buildings[n] || R.units[n];
const governorStarted = c => (c.governorProject || c.formerGovernorProject) === c.queue[0] && c.queue.length > 0;
export function productionSummary(h, c, now) {
  if (!c.queue.length) return '<span>Очередь свободна</span>';
  const [first, second] = c.queue;
  return '<strong>' + esc(titleOf(first)) + '</strong> · ' +
    (c.productionHold ? esc(c.productionHold) : '≈ ' + timeTag(productionTimes(h, c, now, [first])[0])) +
    (governorStarted(c) ? ' · наместник' : '') +
    (second ? '<small>Затем — ' + esc(titleOf(second)) + '</small>' : '');
}

export function mapProductionList(s, c, receipt) {
  const icon = (type, name) => '<i aria-hidden="true" class="desk-icon ' +
    portraitClass(type, name) + '"></i>';
  if (receipt) {
    const position = c.queue.indexOf(receipt);
    const state = position === 0 ? (c.productionHold || 'В производстве') : position > 0
      ? 'В очереди · ' + (position + 1) : c.buildings.includes(receipt) ? 'Построено' : 'Очередь изменилась';
    return '<div class="city-receipt" role="status">' + icon('buildings', receipt) +
      '<div><strong>' + esc(titleOf(receipt)) + '</strong><small>' + esc(state) + '</small></div></div>';
  }
  const names = availableProjects(c).filter(name => R.buildings[name])
    .sort((a,b) => R.buildings[a].cost - R.buildings[b].cost || titleOf(a).localeCompare(titleOf(b), 'ru'));
  const summary = c.queue.length ? '<p class="city-current">Сейчас · ' +
    productionSummary(s.me, c, s.season.now) + '</p>' : '';
  if (c.queue.length >= 6) return summary + '<p>Очередь заполнена · 6 из 6</p>';
  if (s.season.management?.orders === 0) return summary + '<p>Приём приказов приостановлен.</p>';
  if (!names.length) return summary + '<p>Доступных зданий пока нет.</p>';
  return summary + '<ul>' + names.map(name => {
    const label = esc(titleOf(name));
    const end = productionTimes(s.me, c, s.season.now, [...c.queue, name]).at(-1);
    return '<li aria-label="' + label + '">' + icon('buildings', name) +
      '<div><strong>' + label + '</strong><small>' + (end == null ? 'Срок неизвестен' : '≈ ' + timeTag(end)) +
      '</small></div>' + projectOrder(c, name) + '</li>';
  }).join('') + '</ul>';
}

function queueView(s, c, selected) {
  const times = productionTimes(s.me, c, s.season.now);
  const items = c.queue.map((n, i) => {
    const args = {id:c.k, slot:i, expected:c.queue}, active = selected === i;
    const label = (i ? (i + 1) + '. ' : 'Сейчас · ') + titleOf(n);
    const item = project(n);
    const controls = [];
    if (active) {
      if (i > 1) controls.push(button('Раньше', 'order', {...args, action:'moveBuild', to:i-1}));
      if (i > 0 && i < c.queue.length-1)
        controls.push(button('Позже', 'order', {...args, action:'moveBuild', to:i+1}));
      controls.push(button('Убрать', 'order', {...args, action:'cancelBuild'}));
    }
    const buy = !i && !item.isWonder && !item.isNationalWonder
      ? button('Завершить за ' + Math.ceil(Math.max(0, item.cost-c.prod)*2*(s.season.management?.hurry ?? 100)/100) +
        ' зол.', 'order', {action:'hurry',id:c.k,expected:c.queue}) : '';
    return '<li>' + button(label, 'buildSlot', {i}, '', active) +
      '<small>Готовность ≈ ' + (i === 0 && c.productionHold ? esc(c.productionHold) : timeTag(times[i])) + '</small>' +
      (!i ? bar(c.prod,item.cost) + '<small>' + fmt(c.prod) + ' / ' + item.cost + ' производства' +
        (governorStarted(c) ? ' · выбран наместником' : '') + '</small>' : '') +
      (controls.length ? '<div class="build-controls">' + controls.join('') + buy + '</div>' : '') +
      (!i ? '<div id="production-supply" class="production-supply" hidden></div>' : '') + '</li>';
  });
  return '<section class="build-queue" aria-label="Очередь города"><h3>Очередь <small>' +
    c.queue.length + ' / 6</small></h3>' + (items.length ? '<ol>'+items.join('')+'</ol>' :
    '<p>Очередь свободна. Выберите здание или отряд в каталоге.</p>') + '</section>';
}
export function productionNavigation(s, c) {
  const next = nextEmptyCity(s.me.cities, c.k);
  const cities = s.me.cities.map(city => '<option value="' + city.k + '"' +
    (city.k === c.k ? ' selected' : '') + '>' + esc(city.name) + '</option>').join('');
  return '<label>Город <select id="build-city">'+cities+'</select></label>' +
    (next ? button('Следующий город без проекта', 'buildNext', {id:next.k}) : '');
}
export function productionDesk(s, c, view, embedded = false) {
  const navigation = embedded ? '' : '<nav class="build-cities">'+productionNavigation(s,c)+'</nav>';
  return '<div class="build-desk" data-pane="' + (view.queueOpen ? 'queue' : 'catalog') + '">' + navigation +
    '<div class="build-compact"><div>' + productionSummary(s.me,c,s.season.now) + '</div>' +
    button(view.queueOpen ? 'Каталог' : 'Очередь · '+c.queue.length,'buildPane',{},'',view.queueOpen) +
    '</div><div class="build-columns"><section class="build-catalog"><nav class="build-tabs" aria-label="Тип проекта">' +
    button('Построить','buildMode',{mode:'build'},'',view.mode==='build') +
    button('Обучить','buildMode',{mode:'train'},'',view.mode==='train') + '</nav>' +
    projectGrid(c, view.name, view.mode) +
    (view.mode === 'train' && s.me.tech.includes('The Wheel') ?
      button('Нанять караван · 40 зол.', 'order', {action:'hireCaravan',id:c.k}) : '') +
    '<div class="build-later">' + button(view.later ? 'Скрыть будущие проекты' : 'Будущие проекты',
      'buildLater',{},'',view.later) + (view.later ? '<div id="build-locked">Загрузка условий…</div>' : '') +
    '</div></section><div class="build-side">' +
    (view.name && !view.queueOpen ? '<section class="build-detail" aria-label="Выбранный проект"><header><h3>' +
      esc(titleOf(view.name)) + '</h3>' + button('К каталогу','buildDismiss') +
      '</header><div id="build-preview" aria-live="polite">Расчёт проекта…</div></section>' : '') +
    queueView(s,c,view.slot) + '</div></div></div>';
}

export function futureProjects(data, mode, h) {
  const items = data.later.filter(v => mode === 'train' ? R.units[v.name] : R.buildings[v.name]);
  return items.length ? '<ul>' + items.map(({name,reason}) => {
    const tech = project(name).requiredTech;
    return '<li><div><strong>' + esc(titleOf(name)) + '</strong><small>' + esc(reason) + '</small></div>' +
      (tech && !h.tech.includes(tech) ? button('К исследованию','buildTech',{name:tech}) : '') + '</li>';
  }).join('') + '</ul>' : '<p>Будущих проектов в этом разделе нет.</p>';
}
export function projectDetail(s, c, name, data, speed) {
  if (data.reason) return '<p>' + esc(data.reason) + '</p>';
  if (!availableProjects(c).includes(name)) return '<p>Этот проект уже недоступен.</p>';
  const item = project(name);
  const times = productionTimes(s.me,c,s.season.now,[...c.queue,name],data.rates);
  const end = times.at(-1), start = times.length > 1 ? times.at(-2) : s.season.now;
  const duration = end == null || start == null ? 'срок неизвестен' : marchTime(end-start,speed);
  let impact;
  if (R.units[name]) {
    const role = item.unitType.includes('Civilian') ? 'Гражданский отряд' :
      item.rangedStrength ? 'Стрелковый отряд · сила залпа ' + item.rangedStrength : 'Боевой отряд · сила ' + item.strength;
    const site = data.spawn == null ? 'Сейчас нет свободного места для выхода.' :
      data.spawn === c.k ? 'В центре города ' + c.name : 'Рядом с городом · ' + position(data.spawn);
    impact = '<p>' + esc(role) + '</p>' + row('Место выхода сейчас',site) +
      '<small>Для выпуска понадобится свободное место в городе или рядом.</small>';
    impact += '<p class="building-properties">' + esc(ruleHelp('units',name)) + '</p>';
  } else {
    impact = data.changes.length ? '<div class="project-effects">' + data.changes.map(([key,before,after]) => {
      const delta = after-before;
      const label = key === 'defense' ? 'Оборона' : key === 'production' ? 'Производство' : statName[key];
      const rate = ['defense','happiness'].includes(key) ? '' : '/ч';
      return '<div class="project-effect"><span>'+yieldIcon(key)+' '+esc(label)+'</span><strong class="'+
        (delta<0?'decrease':'increase')+'">'+(delta>0?'+':'')+fmt(delta)+rate+'</strong>'+
        '<small>'+fmt(before)+' → '+fmt(after)+'</small></div>';
    }).join('') + '</div>' : '';
    if (!impact) impact = '<p>При нынешнем распределении жителей часовая выработка сохранится.</p>';
    impact += '<p class="building-properties">' + esc(ruleHelp('buildings',name)) + '</p>';
  }
  return '<div class="build-impact">'+impact+'</div><div class="build-estimate">' +
    row('Стоимость',item.cost+' производства') + row('Работа займёт ≈',duration) +
    '<p>С учётом очереди ≈ '+timeTag(end)+'</p><small>При текущей выработке города</small>'+projectOrder(c,name)+'</div>';
}
