import { lessons, coursePosition, startExercise } from './menu-course.mjs';
import { titleOf } from './league-council.mjs';
import { guideStep } from './landing-guide.mjs';

export const progressKey = 'asgard.course.v1';
const count = value => Number.isSafeInteger(value) && value > 0 ? value : 0;

export function creditsFromLanding(landing) {
  if (!Array.isArray(landing?.guide) || guideStep(landing.guide) !== 'complete') return {};
  const house = landing.w?.houses?.[landing.w.members?.practice - 1];
  const done = ['Основать первый город'];
  if (house?.outfit === 'Scout') done.push('Снарядить первую экспедицию');
  return {done};
}

// The old lesson screen stored confirmed orders and selections, not a world dump.
// Replaying those orders against the same fixture restores the actual game position.
export function fieldCourse(saved = {}) {
  saved ??= {};
  const done = new Set(lessons.map(l => l.title).filter(t => Array.isArray(saved.done) && saved.done.includes(t)));
  const incomplete = after => {
    const next = lessons.findIndex((l,i) => i > after && !done.has(l.title));
    return next >= 0 ? next : lessons.findIndex(l => !done.has(l.title));
  };
  let index = lessons.findIndex(l => l.title === saved.current);
  if (index < 0 || (done.has(saved.current) && saved.success !== false && incomplete(index) >= 0)) index = Math.max(0,incomplete(index));
  let position, run, confirmed, picked, success, toggled;

  function choose(i, restore = {}) {
    index = i;
    position = coursePosition(i);
    const lesson = lessons[i];
    run = lesson.script ? startExercise(lesson,position) : null;
    confirmed = 0;
    while (run && !run.done && confirmed < count(restore.confirmed)) { run.confirm(); confirmed++; }
    success = run ? run.done : !!restore.success && done.has(lesson.title);
    toggled = !!restore.toggled;
    picked = Math.min(count(restore.picked), points().length);
    if (success) done.add(lesson.title);
  }
  function points() {
    const o = run?.order;
    if (!o) return [];
    const result = [], u = position.w.units[o.id], city = position.w.cities[o.id];
    if (u) result.push({k:u.k, id:u.id, text:'Выбери отряд «'+titleOf(u.type)+'» под стрелкой.'});
    else if (city) result.push({k:city.k, city:true, text:'Выбери город '+city.name+' под стрелкой.'});
    const goals = o.stops || (Number.isInteger(o.k) ? [o.k] : []);
    for (const [i,k] of goals.entries()) {
      if (result.at(-1)?.k === k) continue;
      result.push({k, text:o.stops ? 'Укажи точку маршрута '+(i+1)+' из '+goals.length+'.' : 'Выбери отмеченную землю на карте.'});
    }
    return result;
  }
  choose(index, saved.current === lessons[index].title ? saved : {});
  return {
    get world() { return position.w; }, get lesson() { return lessons[index]; },
    get order() { return run?.order; }, get index() { return index; },
    get total() { return lessons.length; }, get graduated() { return done.size === lessons.length; },
    get done() { return success; }, get result() { return run?.result || lessons[index].explanation; },
    get points() { return points(); }, get picked() { return picked; },
    get point() { return points()[picked]; }, get toggled() { return toggled; },
    get actionLabel() { return caption(run?.order, lessons[index]); },
    get resultLand() { return position.focus; },
    get focus() { return position.focus ?? position.w.houses[position.w.members.practice-1].home; },
    get titles() { return lessons.map(l => l.title); },
    snapshot() { return {current:lessons[index].title,done:[...done],confirmed,picked,success,toggled}; },
    pick(k) { if (points()[picked]?.k !== k) return false; picked++; return true; },
    toggle() { if (lessons[index].mapStyle) toggled = true; },
    answer(n) {
      if (success || n !== lessons[index].correct || (lessons[index].mapStyle && !toggled)) return false;
      done.add(lessons[index].title); success = true; return true;
    },
    confirm() {
      if (!run || success || picked !== points().length) return false;
      run.confirm(); confirmed++; picked = 0;
      if (run.done) { success = true; done.add(lessons[index].title); }
      return true;
    },
    next() { if (success && incomplete(index) >= 0) choose(incomplete(index)); },
    repeat(i) { if (done.size === lessons.length && lessons[i]) choose(i); }
  };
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

// Buttons can carry additional live preview details (for example the route toll).
// Every scripted parameter must match the order accepted by the tutorial.
export function matchesOrder(expected, actual) {
  if (!expected?.action || !actual) return false;
  if (expected.action === 'research' && actual.action === 'researchPlan')
    actual = {...actual, action:'research'};
  return Object.entries(expected).every(([key,value]) => JSON.stringify(actual[key]) === JSON.stringify(value));
}
