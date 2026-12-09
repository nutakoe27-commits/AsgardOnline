// The marker controls entry from the hall. Actual milestones live with the practice world.
const arrivalKey = 'asgard.first-landing.v1';
export const guideUrl = '/?training=guide';
export const courseUrl = '/?training=course';
export function resumeArrival() {
  try {
    const stage = localStorage.getItem(arrivalKey);
    if (['course','course-paused','complete'].includes(stage)) return courseUrl;
    if (!stage && JSON.parse(localStorage.getItem('asgard.course.v1'))?.current) return courseUrl;
  } catch {}
  return guideUrl;
}
export function setArrival(status) {
  try { localStorage.setItem(arrivalKey, status); } catch {}
}
export function firstArrival(location, account) {
  if (account || location.pathname !== '/' || location.hash) return false;
  const params = new URLSearchParams(location.search);
  if (['world', 'room', 'invite', 'training', 'mode', 'view'].some(key => params.has(key))) return false;
  try {
    const status = localStorage.getItem(arrivalKey);
    if (status) return status === 'active' || status === 'course';
    return !JSON.parse(localStorage.getItem('asgard.course.v1'))?.done?.length;
  } catch { return true; }
}

const chapters = {
  land:'Осмотри берег', found:'Основай столицу', march:'Отправь экспедицию', roster:'Найди отряд в дружине',
  citizens:'Назначь работу горожанам', queue:'Начни строительство', research:'Выбери исследование', ranking:'Сверь очки дома'
};
export const orderMilestones = { found:'found', queueTask:'march', autoExplore:'march', focus:'citizens', queue:'queue', researchPlan:'research' };
export function guideStep(done) {
  return Object.keys(chapters).find(id => !done.includes(id)) ?? 'complete';
}
export function permitsGuideOrder(step, action) {
  return orderMilestones[action] === step || (step === 'march' && action === 'outfit');
}
export function guideCard(done, view, targeting, preview, state = {}) {
  const step = guideStep(done);
  const card = (target, text, action = '') => ({
    step, target, text, action, title:chapters[step] || 'Первая высадка завершена',
    label:step === 'complete' ? 'Школа ярла · практика' :
      'Школа ярла · ' + (Object.keys(chapters).indexOf(step) + 1) + ' из ' + Object.keys(chapters).length
  });
  if (step === 'complete') return card('#guide-action', 'Продолжи поход на карте. Наставник покажет, как отдавать приказы в разных ситуациях.', 'Продолжить на карте');
  if (view && view !== ({found:'found', march:'outfit', citizens:'city', queue:'production', research:'science'})[step])
    return card('#close', 'Закрой это окно крестиком. Следующий приказ отдаётся с карты.');
  switch (step) {
    case 'land': return card('#guide-land', 'Нажми на землю под стрелкой. В её карточке появятся пища и производство, которые она может дать городу.');
    case 'found':
      if (view) return card('[data-act="confirmFound"]', 'Можешь вписать имя столицы. Нажми «Заложить город», чтобы поселенец основал её здесь.');
      return state.settlerSelected ? card('[data-act="found"]', 'В карточке поселенца нажми кнопку основания города. Поселенец превратится в первого жителя.') :
        card('#guide-land', 'Нажми на поселенца под стрелкой. Это гражданский отряд, который основывает города.');
    case 'march':
      if (view) return card('[data-act="order"][data-args*="Scout"]', 'Снаряди разведчика. Он первым отправится за границу знакомых земель.');
      if (!targeting) return card('#guide-action', 'Открой поручение своей экспедиции. Отряд пойдёт только после подтверждения маршрута.', 'Выбрать экспедицию');
      if (preview) return card('[data-act="issueTask"]', 'Посмотри, сколько займёт путь. Подтверди первое поручение внизу карты.');
      if (state.autoOnly) return card('[data-act="order"][data-args*="autoExplore"]', 'Включи авторазведку. Разведчик будет сам искать край открытой карты.');
      return card('[data-act="pickTaskHex"]', 'Нажми отмеченную цель разведки. На карте появится путь, а в карточке — срок прибытия.');
    case 'roster':
      return state.drawer ? card('[data-act="rosterPick"].own', 'Выбери отмеченный отряд в списке. Камера покажет, где он находится.') :
        card('#army-toggle', 'Открой «Дружину». Здесь можно найти свои отряды, даже если они далеко от столицы.');
    case 'citizens':
      if (!view) return state.citySelected ? card('[data-act="city"]', 'Нажми «Управлять городом», чтобы распределить работу жителей.') :
        card('#guide-land', 'Выбери столицу под стрелкой. Горожане обрабатывают её земли и снабжают дом.');
      return state.focusVisible ? card('.city-stats [data-act="order"][data-args*="focus"][data-args*="production"]', 'Выбери приоритет производства. Жители займут земли, которые быстрее обеспечат стройку.') :
        card('.city-mobile-tabs [data-args*="stats"]', 'Открой вкладку горожан. Здесь выбирают, что город будет производить в первую очередь.');
    case 'queue':
      if (!view) return card('#projects-toggle', 'Нажми «Строить». Проекты в очереди расходуют производство города по порядку.');
      return state.project ? card('.build-estimate [data-act="order"]', 'Сверь стоимость и время. Добавь выбранный проект в очередь столицы.') :
        card('[data-act="projectPick"]', 'Нажми отмеченный проект, чтобы увидеть его пользу, стоимость и срок постройки.');
    case 'research':
      if (!view) return card('#research-open', 'Открой исследования. Наука твоих городов открывает новые здания, улучшения и отряды.');
      return state.pickedTech ? card('.science-plan-action [data-act="order"]', 'Прочитай, что даст открытие. Нажми подсвеченную кнопку, чтобы начать исследование.') :
        card('.tree-node.ready', 'Выбери технологию под стрелкой. Её карточка покажет стоимость и доступные после открытия возможности.');
    case 'ranking': return card('#ranking', 'Нажми на корону. В рейтинге видно, сколько очков принесли города, земли и открытия твоего дома.');
  }
}
