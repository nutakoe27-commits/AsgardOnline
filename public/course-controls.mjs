import { matchesOrder } from './field-course.mjs';

const panels = {
  queue:'production', moveBuild:'production', cancelBuild:'production', focus:'city', specialist:'city',
  governor:'governor', garrison:'governor', outfit:'outfit', research:'science', researchPlan:'science',
  policy:'policy', pantheon:'faith', religion:'faith', enhance:'faith', peace:'diplo', borders:'diplo',
  transit:'diplo', agreement:'diplo'
};
const routes = { move:'move', marchRoute:'move', retreat:'retreat', attack:'shot', bombard:'bombard',
  observe:'observe', holdFord:'holdFord', fallBack:'fallBack', coverSettler:'coverSettler', queueTask:'task' };

export function coursePrompt(course, ctx) {
  const {view,target,preview,open,confirm,next} = ctx, lesson = course.lesson, o = course.order || {};
  const scope = view ? document.getElementById('sheet') : document;
  const find = selector => [...scope.querySelectorAll(selector)].find(el => !el.disabled && el.getClientRects().length);
  const act = (kind, predicate = () => true) => [...scope.querySelectorAll('[data-act="'+kind+'"]')].find(el =>
    !el.disabled && el.getClientRects().length && predicate(JSON.parse(el.dataset.args || '{}')));
  const use = (control, text) => ({control,text:text || 'Нажми «'+control.textContent.trim()+'».'});
  const custom = (label, text, activate) => ({label,text,activate,control:document.getElementById('guide-action')});
  const mark = point => ({land:point, text:point.text, control:document.getElementById('guide-land')});
  if (course.done) return custom(course.graduated ? 'Выбрать мир' : 'Дальше', course.result, next);
  if (lesson.options) {
    if (lesson.mapStyle && !course.toggled) {
      if (view === 'settings') return use(find('.graphics-option'), 'Переключи детализацию и посмотри на игровой атлас.');
      return custom('Открыть настройки', 'Попробуй изменить вид игровой карты.', () => open('settings'));
    }
    const choices = document.getElementById('course-answers');
    return use(choices.children[lesson.correct], lesson.prompt);
  }

  const route = routes[o.action], point = course.point, first = course.points[0];
  const originPicked = first && course.picked > 0 && (first.id != null || first.city);
  if (originPicked && point && !target) {
    if (['coverSettler','holdFord','fallBack'].includes(o.action)) {
      if (view === 'governor') {
        const b = act('target', a => a.kind === o.action && a.id === o.id);
        if (b) return use(b);
      } else if (!view) {
        const city = course.world.houses[course.world.members.practice-1].guard?.city;
        if (city != null) return custom('Приказы наместника', lesson.prompt, () => open('governor',city));
      }
    }
    if (o.action === 'freeCaravan') {
      const freight = view === 'freight' ? act('freightPlan',a => a.policy === 'freeCaravan') : act('freight',a=>a.id===o.id);
      if (freight) return use(freight);
    }
  }
  if (route && originPicked && !view) {
    if (point && target && preview && o.stops) {
      const stage = act('stageWaypoint');
      if (stage) return use(stage, 'Сохрани первую остановку и добавь следующую точку маршрута.');
    }
    if (!target && (point || (!o.stops && o.k === first.k))) {
      const start = act('target', a => a.kind === route && a.id === o.id &&
        (!a.combatOnly || lesson.scene === 'skirmish'));
      if (start) return use(start);
    }
  }
  if (point) return mark(point);
  if (target && !preview && o.k != null && o.k === first?.k)
    return mark({k:o.k,text:'Подтверди отмеченную землю как цель приказа.'});
  if (target && preview) {
    if (target.kind === 'task') {
      const issue = act('issueTask', a => matchesOrder(o,{action:'queueTask',...a}));
      if (issue) return use(issue);
      const i = preview.choices?.findIndex(c => c.kind === o.kind && c.name === o.name);
      const pick = act('chooseTask', a => a.i === i);
      if (pick) return use(pick);
    } else {
      const send = act('confirmTarget');
      if (send) return use(send,'Сверь цель приказа на карте и подтверди его.');
    }
  }

  const direct = act('order', args => matchesOrder(o,args));
  if (direct) return use(direct);
  if (['envoy','spy'].includes(o.action) && !view) {
    const detail = act('tile');
    if (detail) return use(detail);
  }
  if (o.action === 'buyLand' && !view) return custom('Управлять городом',lesson.prompt,() => open('city',o.id));
  if (view === 'city' && o.action === 'buyLand') {
    const plot = act('cityPlot',a=>a.k===o.k);
    if (plot) return use(plot);
  }
  if (o.action === 'found') {
    if (view === 'found') return use(act('confirmFound'));
    const found = act('found', a => a.id === o.id);
    if (found) return use(found);
  }
  if (o.action === 'reland' && !view) return use(act('reland'), 'Открой повторную высадку своего дома.');
  const panel = panels[o.action];
  if (panel && !view) {
    const entry = {production:'#projects-toggle', science:'#research-open', policy:'#policies', faith:'#faith'}[panel];
    const native = entry ? find(entry) : (['governor','outfit','city'].includes(panel) && act('city', a => a.id === o.id));
    if (native) return use(native);
    const label = {diplo:'Переговоры с соседом',governor:'К наместнику',outfit:'Снарядить экспедицию',city:'Управлять городом'}[panel] || 'Открыть управление';
    return custom(label, lesson.prompt, () => open(panel, o.seat ?? o.id));
  }
  if (view === 'city') {
    const b = panel !== 'city' ? act(panel, a => a.id === o.id) :
      act('cityTab', a => a.tab === 'stats' && !find('.city-stats'));
    if (b) return use(b);
  } else if (view === 'production') {
    if (o.action === 'queue') {
      const b = act('projectPick', a => a.name === o.name) || act('buildMode', a => a.mode === 'train');
      if (b) return use(b);
    } else {
      const b = act('buildSlot', a => a.i === o.slot) || act('buildPane');
      if (b) return use(b);
    }
  } else if (view === 'science' || view === 'policy') {
    const b = act(view === 'science' ? 'techPick' : 'policyPick', a => a.name === o.name);
    if (b) return use(b);
  } else if (view === 'faith' && ['religion','enhance'].includes(o.action)) {
    const b = act(o.action);
    if (b) return use(b);
  } else if (view === 'diplo' && o.action === 'transit') {
    const offer = act('transitOffer');
    if (offer) return use(offer);
    const trade = act('diplomacyTab',a=>a.tab==='trade');
    if (trade) return use(trade);
  } else if (view === 'diplo' && find('.deal-screen')) {
    const talk = act('diplomacyTab',a=>a.tab==='talk');
    if (talk) return use(talk);
  }
  if (!view && ['promote','work','assemble','great'].includes(o.action) && !ctx.more) {
    const more = act('more');
    if (more) return use(more);
  }
  // Some scenarios advance the clock or provide a prepared reserve. These actions
  // belong in the map tutor because a live season has no "advance time" order.
  return custom(course.actionLabel, lesson.prompt, confirm);
}
