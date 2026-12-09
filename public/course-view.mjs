import { beginSoundAction, sound } from './game-audio.mjs';
import { graphicsPanel } from './settings.mjs';
import { lessons, coursePosition, startExercise } from './menu-course.mjs';
import { tutorialPointer } from './tutorial-pointer.mjs';
import { setArrival } from './landing-guide.mjs';
import { esc, titleOf } from './league-council.mjs';
import { Chart } from './league-board.mjs';
import { snapshotLeague } from './league-engine.mjs';
import { col, row } from './league-map.mjs';

const key = 'asgard.course.v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch { saved = {}; }
const completed = new Set(lessons.map(l => l.title).filter(t => Array.isArray(saved.done) && saved.done.includes(t)));
let index = lessons.findIndex(l => l.title === saved.current);
if (index < 0) index = Math.max(0, lessons.findIndex(l => !completed.has(l.title)));
let position, run, chart, board, marker, root, confirmed = 0, picked = 0, success = false, toggled = false;
const guide = tutorialPointer(() => location.hash === '#lessons' && board?.isConnected,
  el => !!el.closest?.('.mast .action-back, .course-exit') ||
    (completed.size === lessons.length && !!el.closest?.('.syllabus button, .course-review')));
function save() {
  try {
    localStorage.setItem(key, JSON.stringify({current:lessons[index].title, done:[...completed], confirmed, picked, success, toggled}));
  } catch {}
}
function choose(next, restore = {}) {
  index = next;
  const lesson = lessons[index];
  position = coursePosition(index);
  run = lesson.script ? startExercise(lesson,position) : null;
  confirmed = 0;
  while (run && !run.done && confirmed < (Number(restore.confirmed) || 0)) { run.confirm(); confirmed++; }
  success = run ? run.done : !!restore.success && completed.has(lesson.title);
  toggled = !!restore.toggled;
  picked = Math.min(Math.max(0, Number(restore.picked) || 0), targets().length);
  save();
}
function targets() {
  const order = run?.order;
  if (!order) return [];
  const unit = position.w.units[order.id], city = position.w.cities[order.id];
  const points = [];
  if (unit) points.push({k:unit.k, text:'Выбери отряд «' + titleOf(unit.type) + '» под стрелкой.'});
  else if (city) points.push({k:city.k, text:'Нажми на город ' + city.name + ' под стрелкой.'});
  for (const [i,k] of (order.stops || (Number.isInteger(order.k) ? [order.k] : [])).entries()) {
    if (points.at(-1)?.k === k) continue;
    points.push({k, text:order.stops ? 'Нажми на точку маршрута '+(i+1)+' из '+order.stops.length+' под стрелкой.' :
      'Теперь выбери отмеченную землю на карте.'});
  }
  return points;
}
function caption(order, lesson) {
  if (!order) return lesson.action || '';
  const names = {
    found:'Основать город «' + (order.name || '') + '»', outfit:'Снарядить разведчика',
    governor:'Назначить наместника по продовольствию', garrison:'Передать воина наместнику',
    holdFord:'Приказать удерживать переправу', coverSettler:'Прикрыть поселенца',
    fallBack:'Назначить пост с отходом', marchRoute:'Подтвердить обе точки маршрута',
    queueTask:order.kind === 'work' ? 'Добавить постройку дороги в план' : 'Добавить переход в план',
    move:lesson.scene === 'skirmish' ? lesson.action : 'Отдать приказ на переход',
    queue:'Поставить в очередь · ' + titleOf(order.name), researchPlan:'Запланировать · ' + titleOf(order.name),
    research:'Исследовать · ' + titleOf(order.name), focus:'Назначить приоритет производства',
    pantheon:'Принять пантеон · ' + titleOf(order.name), religion:'Основать Путь Ясеня',
    enhance:'Усилить религию', policy:'Принять · ' + titleOf(order.name),
    reserve:order.kind === 'masters' ? 'Выбрать набор «Гильдия мастеров»' : 'Помочь текущему проекту',
    moveBuild:'Передвинуть разведчика раньше', cancelBuild:'Снять заказ на лучника',
    peace:'Предложить мир', borders:'Предложить открытые границы', reland:'Высадиться снова'
  };
  return names[order.action] || lesson.action;
}
function draw(k) {
  if (!board?.isConnected) return;
  const snap = snapshotLeague(position.w,'practice',k,11);
  chart.update(snap,true);
  const t = snap.tiles.find(tile => tile.k === k);
  board.querySelector('.hex-label').textContent = (t?.c?.name || t?.remembered?.name || (t ? titleOf(t.g) : 'Туман войны')) +
    ' · ' + col(k) + ', ' + row(k);
}
function mountBoard(slot, k, lastLand) {
  if (!board) {
    board = document.createElement('div');
    board.className = 'lesson-board';
    board.innerHTML = '<canvas class="lesson-terrain" aria-label="Карта учебного задания"></canvas>' +
      '<canvas id="world-atmosphere" aria-hidden="true"></canvas><canvas id="march-routes" aria-hidden="true"></canvas>' +
      '<canvas id="combat-effects" aria-hidden="true"></canvas><span class="hex-label"></span>' +
      '<button type="button" class="tutor-land" data-course-land aria-label="Выбрать отмеченную землю"></button>';
    slot.append(board);
    marker = board.querySelector('[data-course-land]');
    chart = new Chart(board.firstChild, () => {}, draw);
    chart.z = 29;
  } else slot.append(board);
  const anchor = k ?? position.focus ?? lastLand ?? position.h.home;
  chart.s = null;
  chart.go(anchor);
  // The practice camera is centred on the current order's land.
  marker.hidden = k == null;
}
function nextLesson() {
  const next = lessons.findIndex((l,i) => i > index && !completed.has(l.title));
  return next >= 0 ? next : lessons.findIndex(l => !completed.has(l.title));
}
function program() {
  return '<aside class="syllabus"><h3>Учебный поход</h3><ol class="course-itinerary">' +
    lessons.map((l,i) => '<li' + (i === index ? ' aria-current="step"' : '') + '>' +
      (completed.size === lessons.length ? '<button data-lesson="'+i+'">'+esc(l.title)+'</button>' : esc(l.title)) +
      (completed.has(l.title) ? '<span aria-label="Пройдено"> ✓</span>' : '') + '</li>').join('')+'</ol></aside>';
}
export function showCourse(content) {
  root = content;
  if (!position) choose(index,saved);
  if (completed.size < lessons.length) setArrival('course');
  const l = lessons[index], path = targets(), point = path[picked], order = run?.order, label = caption(order,l);
  let instruction, action, controls = '';
  if (success) {
    const next = nextLesson();
    instruction = next < 0 ? 'Учебный поход завершён. Выбери мир для своей державы.' : 'Прочитай результат своего решения и переходи к следующему заданию.';
    controls = next < 0 ? '<button class="primary" data-tab="worlds">Выбрать мир →</button><a class="atlas-action course-review" href="/?training=guide">К месту высадки</a>' +
      '<a class="atlas-action course-review" href="/?training='+l.scene+'">Свободная практика</a>' :
      '<button class="primary" data-lesson="'+next+'">Следующее задание →</button>';
    action = '.lesson-copy .primary';
  } else if (l.options) {
    const changeStyle = l.mapStyle && !toggled;
    instruction = changeStyle ? 'Нажми переключатель графики и посмотри, как изменится карта.' :
      'Выбери ответ под стрелкой. После ответа появится объяснение.';
    controls = (l.mapStyle ? graphicsPanel() : '') + '<div class="tools">' + l.options.map((text,i) =>
      '<button data-answer="'+i+'">'+esc(text)+'</button>').join('')+'</div>';
    action = changeStyle ? '.graphics-option' : '[data-answer="'+l.correct+'"]';
  } else {
    instruction = point ? point.text : 'Теперь нажми «'+label+'».';
    action = point ? '[data-course-land]' : '[data-exercise]';
    controls = '<button class="primary" data-exercise>'+esc(label)+'</button>';
  }
  root.innerHTML = '<div class="section-head"><h2>'+esc(l.title)+'</h2><div class="learn-progress"><b>'+
    completed.size+' / '+lessons.length+'</b><progress value="'+completed.size+'" max="'+lessons.length+'" aria-label="Пройдено заданий"></progress></div></div>'+
    '<div class="lesson-layout"><section class="lesson-card"><div class="course-brief"><small>'+esc(l.group)+' · Задание '+(index+1)+
    '</small><p>'+esc(l.briefing)+'</p></div><p id="course-instruction" role="status">'+esc(instruction)+'</p><div class="map-slot"></div>'+
    '<div class="lesson-copy">'+(success ? '<p class="lesson-result" role="status">'+esc(run?.result || l.explanation)+'</p>' :
    '<p>'+esc(l.prompt)+'</p>')+'<div class="tools">'+controls+'</div><a class="atlas-action course-exit" href="/#home">Выйти в меню</a></div></section>'+program()+'</div>';
  mountBoard(root.querySelector('.map-slot'), point?.k, path.at(-1)?.k);
  if (point) marker.setAttribute('aria-label',point.text);
  guide.point(root.querySelector(action),instruction);
}
function finish() {
  success = true;
  completed.add(lessons[index].title);
  if (completed.size === lessons.length) setArrival('complete');
  sound('reward');
}
document.addEventListener('change',event => {
  if (location.hash !== '#lessons' || !root?.contains(event.target) || !event.target.matches('[data-detailed-graphics]')) return;
  toggled = true;
  save();
  showCourse(root);
});
document.addEventListener('click',event => {
  if (location.hash === '#lessons' && event.target.closest('.mast .action-back, .course-exit'))
    setArrival(completed.size === lessons.length ? 'complete' : 'course-paused');
},true);
export function courseClick(button, content) {
  const l = lessons[index];
  if (button.hasAttribute('data-lesson')) {
    const next = Number(button.dataset.lesson);
    if (completed.size !== lessons.length && (!success || next !== nextLesson())) return guide.warn();
    choose(next);
  } else if (button.hasAttribute('data-course-land')) {
    if (success || picked >= targets().length) return guide.warn();
    picked++;
    sound('land');
  } else if (button.hasAttribute('data-answer')) {
    if (success || Number(button.dataset.answer) !== l.correct || (l.mapStyle && !toggled)) return guide.warn();
    finish();
  } else if (button.hasAttribute('data-exercise')) {
    if (success || !run || picked !== targets().length) return guide.warn();
    beginSoundAction();
    run.confirm();
    confirmed++;
    picked = 0;
    if (run.done) finish();
    else sound('accept');
  } else return;
  save();
  showCourse(content);
}
