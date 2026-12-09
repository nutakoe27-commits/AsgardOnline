// The marker controls entry from the hall. Actual milestones live with the practice world.
const arrivalKey = 'asgard.first-landing.v1';
export const guideUrl = '/?training=guide';
export function setArrival(status) {
  try { localStorage.setItem(arrivalKey, status); } catch {}
}
export function firstArrival(location, account) {
  if (account || location.pathname !== '/' || location.hash) return false;
  const params = new URLSearchParams(location.search);
  if (['world', 'room', 'invite', 'training', 'mode', 'view'].some(key => params.has(key))) return false;
  try {
    const status = localStorage.getItem(arrivalKey);
    if (status) return status === 'active';
    return !JSON.parse(localStorage.getItem('asgard.course.v1'))?.done?.length;
  } catch { return true; }
}

const steps = [
  ['land', 'Осмотри берег', 'Выбери одну из двух отмеченных земель рядом со знаменем. Внизу появится карточка местности и её выработки.', 'К месту высадки'],
  ['found', 'Основай столицу', 'Выбери поселенца, нажми «Основать город» и дай столице имя.', 'К поселенцу'],
  ['march', 'Отдай первый приказ', 'Снаряди экспедицию из столицы. Выбери цель на карте и подтверди поручение либо включи авторазведку.', 'К экспедиции'],
  ['roster', 'Найди свой отряд', 'Открой «Дружину» и выбери свой отряд в списке. Камера перенесётся к нему, а в карточке будут его приказы.', 'Открыть дружину'],
  ['citizens', 'Назначь работу горожанам', 'Открой управление столицей. В разделе «Горожане» выбери приоритет. Пища помогает городу расти, молотки ускоряют строительство, золото пополняет казну.', 'К столице'],
  ['queue', 'Запусти производство', 'Открой «Строить». Выбери здание или отряд, посмотри стоимость и добавь проект в очередь столицы.', 'К производству'],
  ['research', 'Выбери исследование', 'Открой панель исследований. Выбери технологию, посмотри, что она открывает, и запусти исследование.', 'К исследованиям'],
  ['ranking', 'Посмотри счёт дома', 'Открой рейтинг со знаком короны. Место в лиге зависит от очков, которые приносит развитие державы.', 'Открыть рейтинг']
];

export const orderMilestones = {
  found: 'found', move: 'march', marchRoute: 'march', queueMove: 'march', queueTask: 'march',
  autoExplore: 'march', focus: 'citizens', queue: 'queue', research: 'research', researchPlan: 'research'
};

export function guideStep(done) {
  return steps.find(([id]) => !done.includes(id))?.[0] ?? 'complete';
}

export function guideCard(done, view, targeting, preview) {
  const i = steps.findIndex(([id]) => !done.includes(id));
  if (i < 0) return {
    step:'complete', label:'Школа ярла · обучение пройдено', title:'Твой дом готов к сезону',
    text:'Выбери мир, чтобы начать собственную историю, или потренируйся в торговле и боях.',
    action:'Выбрать мир', target:null
  };
  const [step,title,base,action] = steps[i];
  let text = base, target = null, link = action;
  if (step === 'found' && view === 'found') {
    text = 'Введи название столицы и нажми «Заложить город». Здесь начнётся производство твоего дома.';
    target = '[data-act="confirmFound"]'; link = null;
  } else if (step === 'found' && !view) target = '[data-act="found"]';
  if (step === 'march' && view === 'outfit') {
    text = 'Разведчик открывает земли, артель улучшает их. Выбери один из отрядов для первого поручения.';
    target = '[data-act="order"][data-args*="outfit"]'; link = null;
  } else if (step === 'march' && targeting && !view) {
    text = preview ? 'Посмотри цель и время внизу карты. Подтверди приказ, чтобы отряд вышел в путь.'
      : 'Выбери соседнюю доступную землю на карте или цель в панели внизу. Стрелка покажет маршрут.';
    target = preview ? '[data-act="issueTask"], [data-act="confirmTarget"]' : '#target-panel';
    link = null;
  }
  if (step === 'roster') target = '[data-act="rosterPick"].own, #army-toggle';
  if (step === 'citizens' && view === 'city') {
    target = '.city-stats [data-act="order"][data-args*="focus"]:not(.active), .city-mobile-tabs [data-args*="stats"]';
    link = null;
  }
  if (step === 'queue') {
    target = view === 'production' ? '.build-estimate [data-act="order"], [data-act="projectPick"]' : '#projects-toggle';
    if (view === 'production') link = null;
  }
  if (step === 'research') {
    target = view === 'science' ? '.science-plan-action button, .tree-node.ready' : '#research-open';
    if (view === 'science') link = null;
  }
  if (step === 'ranking') target = '#ranking';
  return {step, label:'Школа ярла · ' + (i+1) + ' из ' + steps.length, title, text, action:link, target};
}
