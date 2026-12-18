import { disciplines, exploits, knowledge, knowledgeCost, knowledgeLimits, knowledgePath, knowledgePlan,
  knowledgeStatus, progressOf } from './kingdom-progress.mjs';
import { artCell } from './map-art.mjs';
import { esc } from './league-council.mjs';

const branches = {
  warfare: { art: ['units', 'Spearman'], outcome: 'Построения и форты', goal: 'fortification' },
  sailing: { art: ['units', 'Trireme'], outcome: 'Верфи и заморские поселения', goal: 'voyages' },
  commerce: { art: ['buildings', 'Market'], outcome: 'Рынки и торговые маршруты', goal: 'treaties' },
  government: { art: ['buildings', 'Palace'], outcome: 'Традиции и управление владениями', goal: 'stewardship' },
  husbandry: { art: ['buildings', 'Granary'], outcome: 'Вместимость амбаров и рыбный промысел', goal: 'granaries' },
  craft: { art: ['buildings', 'Forge'], outcome: 'Кузницы и каменное строительство', goal: 'masonry' },
};
const routes = [
  { title: 'Морской завоеватель', target: 'Флот и новые земли', kind: 'voyages' },
  { title: 'Великий торговец', target: 'Торговые пути', kind: 'treaties' },
  { title: 'Хранитель Севера', target: 'Оборона границ', kind: 'fortification' },
  { title: 'Великий конунг', target: 'Управление владениями', kind: 'stewardship' },
];
const knowledgeArt = {
  fortification: ['improvements', 'Fort'], fisheries: ['improvements', 'Fishing Boats'],
  treaties: ['units', 'Great Merchant'], granaries: ['buildings', 'Granary'], masonry: ['buildings', 'Workshop'],
};
const states = { studied: ['✓', 'Изучено'], ready: ['●', 'Доступно'], queued: ['◷', 'В очереди'], locked: ['◇', 'Заблокировано'] };
const values = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const points = (value) => values.format(value);
const width = 192;
const height = 80;
const gapX = 52;
const gapY = 24;
const pad = 15;

export const newKnowledgeView = () => ({ path: null, kind: null, mode: 'tree', plan: false, adjusted: false, scale: null, x: 0, y: 0 });

export function chooseKnowledge(view, kind, plan = false) {
  if (!Object.hasOwn(knowledge, kind)) return;
  if (view.path !== knowledge[kind].path) Object.assign(view, { adjusted: false, scale: null, x: 0, y: 0 });
  Object.assign(view, { path: knowledge[kind].path, kind, plan });
}

function entries(path) {
  return Object.keys(knowledge).filter((kind) => knowledge[kind].path === path);
}

function stage(house, kind) {
  const progress = progressOf(house);
  if (progress.learned.includes(kind)) return 'studied';
  if (progress.studies?.includes(kind)) return 'queued';
  return knowledgeStatus(house, kind).available ? 'ready' : 'locked';
}

function icon(path, kind) {
  const cell = kind && knowledgeArt[kind] && artCell(...knowledgeArt[kind]) || artCell(...branches[path].art);
  return `<span class="knowledge-icon" aria-hidden="true" style="--kx:${cell.slot % 16 / 15 * 100}%;--ky:${Math.floor(cell.slot / 16) / 21 * 100}%"></span>`;
}

function statusMark(status) {
  const [icon, label] = states[status];
  return `<span class="knowledge-status" data-state="${status}"><span aria-hidden="true">${icon}</span> ${label}</span>`;
}

function overview(house) {
  const progress = progressOf(house);
  const buttons = Object.entries(disciplines).map(([path, label]) => {
    const group = entries(path);
    const studied = group.filter((kind) => progress.learned.includes(kind)).length;
    const queued = group.filter((kind) => progress.studies?.includes(kind)).length;
    return `<button type="button" class="knowledge-branch" data-knowledge-goal="${branches[path].goal}">
      ${icon(path)}<span class="knowledge-branch-name"><strong>${esc(label)}</strong><small>${esc(branches[path].outcome)}</small></span>
      <span class="knowledge-branch-progress"><span class="knowledge-path-count">Изучено ${studied} / ${group.length}${queued ? ' · в очереди ' + queued : ''}</span>
      <span class="knowledge-progress" aria-hidden="true" style="--progress:${studied / Math.max(1, group.length) * 100}%"></span></span></button>`;
  }).join('');
  return `<div class="knowledge-branches">${buttons}</div>
    <fieldset class="knowledge-goals"><legend>Рекомендуемые маршруты</legend>${routes.map(({ title, target, kind }) =>
      `<button type="button" data-knowledge-goal="${kind}" data-plan="true" aria-label="${esc(target)}" aria-describedby="route-${kind}">
        <strong id="route-${kind}">${esc(title)}</strong><small>${esc(target)}</small></button>`).join('')}</fieldset>`;
}

function graphLayout(path, vertical) {
  const kinds = [...new Set(entries(path).flatMap(knowledgePath))];
  const columns = [];
  for (const kind of kinds) (columns[knowledgePath(kind).length - 1] ??= []).push(kind);
  const rows = Math.max(...columns.map((column) => column.length));
  const nodes = columns.flatMap((column, depth) => column.map((kind, index) => {
    const across = index + (rows - column.length) / 2;
    return { kind, x: pad + (vertical ? across : depth) * (width + gapX),
      y: pad + (vertical ? depth : across) * (height + gapY) };
  }));
  const across = vertical ? rows : columns.length;
  const down = vertical ? columns.length : rows;
  return {
    nodes,
    width: 2 * pad + across * width + (across - 1) * gapX,
    height: 2 * pad + down * height + (down - 1) * gapY,
  };
}

function connection(node, prerequisite, vertical) {
  if (vertical) {
    const from = prerequisite.x + width / 2;
    const to = node.x + width / 2;
    const y = prerequisite.y + height;
    const middle = y + (node.y - y) / 2;
    return `M ${from} ${y} V ${middle} H ${to} V ${node.y - 3} m -4 -5 l 4 5 4 -5`;
  }
  const x = prerequisite.x + width;
  const start = prerequisite.y + height / 2;
  const end = node.y + height / 2;
  const middle = x + (node.x - x) / 2;
  return `M ${x} ${start} H ${middle} V ${end} H ${node.x - 3} m -5 -4 l 5 4 -5 4`;
}

function nodeButton(house, kind, view, required, style = '') {
  const item = knowledge[kind];
  return `<button type="button" class="knowledge-node" data-knowledge-node="${kind}"
    aria-pressed="${view.kind === kind}" ${required.includes(kind) ? 'data-needed' : ''} ${style}>
    <span class="knowledge-node-heading">${icon(item.path, kind)}<strong>${esc(item.label)}</strong></span>
    <span class="knowledge-node-meta">${statusMark(stage(house, kind))}<small>${points(knowledgeCost(house, kind))} очк.</small></span>
    ${item.path !== view.path ? `<small>${esc(disciplines[item.path])}</small>` : ''}</button>`;
}

function graph(house, view, required) {
  const layout = graphLayout(view.path, view.vertical);
  const scale = view.scale ?? 1;
  const connections = layout.nodes.filter(({ kind }) => knowledge[kind].after).map((node) => {
    const after = knowledge[node.kind].after;
    const from = layout.nodes.find(({ kind }) => kind === after);
    return `<path d="${connection(node, from, view.vertical)}" ${required.includes(node.kind) ? 'data-needed' : ''}/>`;
  }).join('');
  return `<div class="knowledge-viewport" data-knowledge-viewport tabindex="0" role="region" aria-label="Древо знаний. Стрелки перемещают, плюс и минус меняют масштаб">
    <div class="knowledge-extent" style="width:${layout.width * scale}px;height:${layout.height * scale}px">
      <div class="knowledge-graph" style="width:${layout.width}px;height:${layout.height}px;transform:scale(${scale})">
        <svg aria-hidden="true" viewBox="0 0 ${layout.width} ${layout.height}">${connections}</svg>
        ${layout.nodes.map(({ kind, x, y }) => nodeButton(house, kind, view, required,
          `style="left:${x}px;top:${y}px;width:${width}px;min-height:${height}px"`)).join('')}
      </div>
    </div>
  </div>`;
}

function orderControls(house, { kind, plan }, renderOrder, enabled) {
  const progress = progressOf(house);
  if (progress.learned.includes(kind)) return '';
  const queued = progress.studies ?? [];
  const pending = queued.includes(kind);
  const unavailable = !enabled ? 'Сезон завершён.' : '';
  const learnReason = unavailable || knowledgeStatus(house, kind).reason;
  const queueReason = unavailable || (queued.length >= knowledgeLimits.queued ? 'В очереди уже пять знаний.' :
    !house.solo && queued.length + progress.learned.length >= knowledgeLimits.studied ? 'Достигнут лимит знаний на сезон.' : '');
  return `<div class="knowledge-actions">
    ${renderOrder('Изучить', { action: 'learn', kind }, { primary: true, locked: learnReason, showReason: !enabled })}
    ${pending ? renderOrder('Снять с очереди', { action: 'cancel-study', kind }, { locked: unavailable }) :
      renderOrder('В очередь', { action: 'queue-study', kind }, { locked: queueReason })}
    <button type="button" data-knowledge-plan aria-expanded="${plan}">${plan ? 'Скрыть путь' : 'Запланировать путь'}</button></div>`;
}

function condition(met, label) {
  return `<li data-met="${met}"><span aria-hidden="true">${met ? '✓' : '◇'}</span> ${esc(label)}
    <span class="knowledge-visually-hidden">${met ? 'Выполнено' : 'Не выполнено'}</span></li>`;
}

function planCard(house, kind, renderOrder, enabled) {
  const plan = knowledgePlan(house, kind);
  const queueReason = !enabled ? 'Сезон завершён.' : plan.reason;
  const progress = progressOf(house);
  const steps = new Map(plan.steps.map((step) => [step.key, step]));
  const result = knowledge[kind].unlock;
  const firstSlot = plan.before + 1;
  const lastSlot = plan.before + plan.steps.length;
  const fits = plan.studies.length <= knowledgeLimits.queued && (house.solo || plan.studies.length + progress.learned.length <= knowledgeLimits.studied);
  return `<section class="knowledge-plan" data-knowledge-plan-content aria-label="Путь исследования" tabindex="-1"><h3>Путь исследования</h3>
    <p class="knowledge-plan-result"><strong>Результат</strong> ${esc(result)}</p>
    <ol class="knowledge-plan-steps">${plan.path.map((key) => {
      const step = steps.get(key);
      return `<li><div><strong>${esc(knowledge[key].label)}</strong><span>${step ?
        points(step.cost) + ' очк.' + (step.queued ? ' · в очереди' : '') : '✓ Изучено'}</span></div>
        ${step?.practice && step.practice.count < step.practice.required ?
          `<p>Ждёт практики · ${esc(exploits[step.practice.kind])} ${step.practice.count} / ${step.practice.required}</p>` : ''}</li>`;
    }).join('')}</ol>
    ${steps.size ? `<dl class="knowledge-plan-totals"><div><dt>Стоимость пути</dt><dd>${points(plan.total)} очк.</dd></div>
      <div><dt>Не хватает сейчас</dt><dd>${points(plan.shortfall)} очк.</dd></div></dl>
      ${fits ? `<div class="knowledge-queue-preview"><h4>Очередь после добавления</h4>
        <p>Путь займёт ${lastSlot === firstSlot ? 'место ' + firstSlot : 'места ' + firstSlot + '–' + lastSlot} из ${knowledgeLimits.queued}.</p>
        <ol>${plan.studies.map((key) => `<li${steps.has(key) ? ' data-queue-path' : ''}>${esc(knowledge[key].label)}</li>`).join('')}</ol>
        ${plan.before ? '<p>Знания перед путём расходуют очки отдельно.</p>' : ''}
        </div>` : ''}
      ${renderOrder('Поставить путь в очередь', { action: 'queue-study-path', kind }, { primary: true, locked: queueReason })}` :
      `<p>${esc(plan.reason)}</p>`}</section>`;
}

function details(house, view, renderOrder, enabled) {
  const { kind } = view;
  const item = knowledge[kind];
  const progress = progressOf(house);
  const cost = knowledgeCost(house, kind);
  const learned = progress.learned.includes(kind);
  const completed = item.practice ? progress.practice[item.practice[0]] ?? 0 : 0;
  const further = Object.keys(knowledge).filter((key) => key !== kind && knowledgePath(key).includes(kind));
  const rules = [item.after && condition(progress.learned.includes(item.after), knowledge[item.after].label),
    item.practice && condition(completed >= item.practice[1], exploits[item.practice[0]] + ' · ' + completed + ' / ' + item.practice[1]),
    !house.solo && !learned && progress.learned.length >= knowledgeLimits.studied && condition(false, 'Достигнут лимит знаний на сезон.')].filter(Boolean);
  return `<section class="knowledge-detail" data-knowledge-detail tabindex="-1" aria-label="Сведения о знании">
    <div class="knowledge-detail-head">${icon(item.path, kind)}<div><h3>${esc(item.label)}</h3>${statusMark(stage(house, kind))}</div></div>
    <div class="knowledge-effect"><h4>Что откроет</h4><p>${esc(item.unlock)}</p></div>
    ${!learned ? `<p class="knowledge-cost"><strong>${house.solo ? 'Изучить сейчас' : 'Стоимость'}</strong> ${points(cost)} очк.
      <small>${house.accounts.knowledge < cost ? 'Не хватает ' + points(cost - house.accounts.knowledge) + ' очк.' : 'Очков достаточно'}</small></p>` : ''}
    ${!learned && rules.length ? `<h4>Требования</h4><ul class="knowledge-requirements">${rules.join('')}</ul>` : ''}
    ${further.length ? `<h4>Дальнейшие знания</h4><div class="knowledge-actions">${further.map((key) =>
      `<button type="button" data-knowledge-goal="${key}">${esc(knowledge[key].label)}</button>`).join('')}</div>` : ''}
    ${orderControls(house, view, renderOrder, enabled)}</section>`;
}

function content(house, view, { order, enabled = true, extra = () => '', showPoints = true }) {
  const progress = progressOf(house);
  const stock = `<dl class="knowledge-stock">
    ${showPoints ? `<div><dt>Очки знаний</dt><dd>${points(house.accounts.knowledge)}</dd></div>` : ''}
    <div><dt>${house.solo?'Изучено за сагу':'Изучено за сезон'}</dt><dd>${progress.learned.length} / ${house.solo?Object.keys(knowledge).length:knowledgeLimits.studied}</dd></div>
    <div><dt>В очереди</dt><dd>${progress.studies?.length ?? 0} / ${knowledgeLimits.queued}</dd></div></dl>${house.solo?'<small>С 9-го знания доплата растёт на 5 очков за каждое открытие. Цена зависит от порядка.</small>':''}`;
  if (!view.path) return '<div class="knowledge-toolbar"><h3>Направления знаний</h3>' + stock + '</div>' + overview(house);
  const required = knowledgePath(view.kind);
  return `<div class="knowledge-toolbar"><div class="knowledge-heading">
    <button type="button" data-knowledge-back aria-label="Все направления знаний">‹ Все направления</button>
    <h3>${esc(disciplines[view.path])}</h3></div>${stock}</div>
    <div class="knowledge-layout"><div class="knowledge-main">${view.mode === 'tree' ? graph(house, view, required) +
      `<div class="knowledge-graph-tools"><button type="button" data-knowledge-mode>Список</button>
      <div class="knowledge-zoom" aria-label="Масштаб дерева"><button type="button" data-knowledge-zoom="out" aria-label="Уменьшить масштаб">−</button>
       <button type="button" data-knowledge-zoom="reset" aria-label="Вписать дерево"><span data-knowledge-scale>${Math.round((view.scale ?? 1) * 100)}%</span></button>
       <button type="button" data-knowledge-zoom="in" aria-label="Увеличить масштаб">+</button></div></div>` :
      `<div class="knowledge-list">${graphLayout(view.path).nodes.map(({ kind }) => nodeButton(house, kind, view, required)).join('')}</div>
       <div class="knowledge-graph-tools"><button type="button" data-knowledge-mode>Дерево</button></div>`}</div>
    ${details(house, view, order, enabled)}${view.plan ? planCard(house, view.kind, order, enabled) : ''}
    ${extra(view.path)}</div>`;
}

export function renderKnowledge(house, view, options) {
  return `<div class="knowledge-ui" data-knowledge-ui>${content(house, view, options)}</div>`;
}

const layoutObservers = new WeakMap();

export function bindKnowledge(host, house, view, options) {
  layoutObservers.get(host)?.disconnect();
  const panel = host.querySelector('[data-knowledge-ui]');
  if (!panel) return;
  let frame;
  let gesture;
  let dragged = false;
  const pointers = new Map();
  const currentViewport = () => panel.querySelector('[data-knowledge-viewport]');
  function fit() {
    const viewport = currentViewport();
    if (!viewport) return;
    const graph = viewport.firstElementChild.firstElementChild;
    zoom(Math.min(1, viewport.clientWidth / graph.offsetWidth, viewport.clientHeight / graph.offsetHeight));
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
    Object.assign(view, { adjusted: false, x: 0, y: 0 });
  }
  const starting = () => {
    const viewport = currentViewport();
    if (!viewport) return;
    if (!view.adjusted) fit();
    viewport.scrollLeft = view.x;
    viewport.scrollTop = view.y;
    viewport.addEventListener('scroll', () => {
      view.x = viewport.scrollLeft;
      view.y = viewport.scrollTop;
    }, { passive: true });
  };
  function zoom(scale, x, y) {
    const viewport = currentViewport();
    if (!viewport) return;
    const factor = Math.min(1.7, Math.max(.65, scale));
    const previous = view.scale ?? 1;
    const extent = viewport.firstElementChild;
    const graph = extent.firstElementChild;
    const cx = x ?? viewport.clientWidth / 2;
    const cy = y ?? viewport.clientHeight / 2;
    const offsetX = () => Math.max(0, (viewport.clientWidth - extent.offsetWidth) / 2);
    const offsetY = () => Math.max(0, (viewport.clientHeight - extent.offsetHeight) / 2);
    const left = (viewport.scrollLeft + cx - offsetX()) / previous;
    const top = (viewport.scrollTop + cy - offsetY()) / previous;
    view.scale = factor;
    view.adjusted = true;
    graph.style.transform = `scale(${factor})`;
    extent.style.width = graph.offsetWidth * factor + 'px';
    extent.style.height = graph.offsetHeight * factor + 'px';
    viewport.scrollLeft = left * factor - cx + offsetX();
    viewport.scrollTop = top * factor - cy + offsetY();
    view.x = viewport.scrollLeft;
    view.y = viewport.scrollTop;
    panel.querySelector('[data-knowledge-scale]').textContent = Math.round(factor * 100) + '%';
  }
  function pan(viewport, left, top) {
    const before = [viewport.scrollLeft, viewport.scrollTop];
    viewport.scrollLeft = left;
    viewport.scrollTop = top;
    if (viewport.scrollLeft !== before[0] || viewport.scrollTop !== before[1]) view.adjusted = true;
  }
  function update(focus, reveal = false) {
    panel.innerHTML = content(house, view, options);
    starting();
    options.onChange?.();
    const target = focus && panel.querySelector(focus);
    if (!target) return;
    target.focus({ preventScroll: true });
    if (reveal) target.scrollIntoView({ block: 'nearest' });
    const viewport = target.closest('[data-knowledge-viewport]');
    if (viewport) {
      const bounds = viewport.getBoundingClientRect();
      const button = target.getBoundingClientRect();
      viewport.scrollBy(Math.min(0, button.left - bounds.left) + Math.max(0, button.right - bounds.right),
        Math.min(0, button.top - bounds.top) + Math.max(0, button.bottom - bounds.bottom));
    }
  }
  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (dragged && button.closest('[data-knowledge-viewport]')) {
      dragged = false;
      event.stopImmediatePropagation();
      return;
    }
    if (button.dataset.knowledgeGoal) {
      event.stopPropagation();
      const kind = button.dataset.knowledgeGoal;
      const startPlan = button.hasAttribute('data-plan');
      chooseKnowledge(view, kind, startPlan);
      if (startPlan && view.vertical && event.detail) update('.knowledge-plan', true);
      else update(`[data-knowledge-node="${kind}"]`);
    } else if (button.dataset.knowledgeNode) {
      event.stopPropagation();
      const kind = button.dataset.knowledgeNode;
      chooseKnowledge(view, kind, kind === view.kind && view.plan);
      if (view.vertical && event.detail) update('.knowledge-detail', true);
      else update(`[data-knowledge-node="${kind}"]`);
    } else if (button.hasAttribute('data-knowledge-back')) {
      event.stopPropagation();
      const goal = branches[view.path].goal;
      Object.assign(view, { path: null, kind: null, plan: false, adjusted: false, scale: null, x: 0, y: 0 });
      update(`[data-knowledge-goal="${goal}"]:not([data-plan])`, true);
    } else if (button.hasAttribute('data-knowledge-mode')) {
      event.stopPropagation();
      view.mode = view.mode === 'tree' ? 'list' : 'tree';
      update('[data-knowledge-mode]');
    } else if (button.hasAttribute('data-knowledge-plan')) {
      event.stopPropagation();
      view.plan = !view.plan;
      update(view.plan ? '.knowledge-plan' : '[data-knowledge-plan]', true);
    } else if (button.dataset.knowledgeZoom) {
      event.stopPropagation();
      if (button.dataset.knowledgeZoom === 'reset') fit();
      else zoom(view.scale + (button.dataset.knowledgeZoom === 'in' ? .15 : -.15));
    }
  });
  panel.addEventListener('keydown', (event) => {
    if (event.target !== currentViewport()) return;
    const directions = { ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -55], ArrowDown: [0, 55] };
    if (directions[event.key]) {
      event.preventDefault();
      event.stopPropagation();
      const [x, y] = directions[event.key];
      pan(event.target, event.target.scrollLeft + x, event.target.scrollTop + y);
    } else if (['+', '=', '-', '0'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === '0') fit();
      else zoom(view.scale + (event.key === '-' ? -.15 : .15));
    }
  });
  panel.addEventListener('wheel', (event) => {
    const viewport = event.target.closest('[data-knowledge-viewport]');
    if (!viewport || !event.ctrlKey) return;
    event.preventDefault();
    const rect = viewport.getBoundingClientRect();
    zoom(view.scale - Math.sign(event.deltaY) * .1, event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });
  panel.addEventListener('pointerdown', (event) => {
    const viewport = event.target.closest('[data-knowledge-viewport]');
    if (!viewport || event.button !== 0) return;
    dragged = false;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) frame = { viewport, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    else if (pointers.size === 2) {
      const [a, b] = pointers.values();
      gesture = Math.hypot(a.x - b.x, a.y - b.y);
      dragged = true;
    }
  });
  panel.addEventListener('pointermove', (event) => {
    if (!frame || !pointers.has(event.pointerId)) return;
    const { viewport, x, y, left, top } = frame;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture && pointers.size === 2) {
      const [a, b] = pointers.values();
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (!distance) return;
      const rect = viewport.getBoundingClientRect();
      zoom(view.scale * distance / gesture, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      gesture = distance;
    } else if (dragged || Math.abs(event.clientX - x) + Math.abs(event.clientY - y) > 6) {
      if (!dragged && event.pointerType === 'mouse') viewport.setPointerCapture(event.pointerId);
      dragged = true;
      pan(viewport, left + x - event.clientX, top + y - event.clientY);
    }
  });
  const stop = (event) => {
    if (!pointers.delete(event.pointerId) || !frame) return;
    gesture = null;
    const next = pointers.values().next().value;
    frame = next ? { viewport: frame.viewport, ...next, left: frame.viewport.scrollLeft, top: frame.viewport.scrollTop } : null;
  };
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) panel.addEventListener(type, stop);
  function refreshLayout() {
    const vertical = panel.clientWidth <= 495;
    if (Boolean(view.vertical) === vertical) return false;
    const selected = panel.contains(document.activeElement) ? document.activeElement.dataset.knowledgeNode : null;
    Object.assign(view, { vertical, adjusted: false, scale: null, x: 0, y: 0 });
    update(selected && `[data-knowledge-node="${selected}"]`);
    return true;
  }
  if (!refreshLayout()) starting();
  let panelWidth = panel.clientWidth;
  const observer = new ResizeObserver(() => {
    if (!panel.isConnected) { observer.disconnect(); return; }
    if (!panel.clientWidth || panel.clientWidth === panelWidth) return;
    panelWidth = panel.clientWidth;
    if (!refreshLayout() && !view.adjusted) fit();
  });
  layoutObservers.set(host, observer);
  observer.observe(panel);
}
