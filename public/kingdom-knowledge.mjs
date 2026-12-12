import { disciplines, exploits, knowledge, knowledgeCost, knowledgeLimits, knowledgePath, knowledgePlan,
  knowledgeStatus, progressOf } from './kingdom-progress.mjs';
import { artCell } from './map-art.mjs';
import { esc } from './league-council.mjs';

const branches = {
  warfare: { art: ['units', 'Spearman'], outcome: 'Построения и форты', goal: 'fortification' },
  sailing: { art: ['units', 'Trireme'], outcome: 'Верфи и морское освоение', goal: 'voyages' },
  commerce: { art: ['buildings', 'Market'], outcome: 'Рынки и торговые маршруты', goal: 'treaties' },
  government: { art: ['buildings', 'Palace'], outcome: 'Традиции и управление землями', goal: 'stewardship' },
  husbandry: { art: ['buildings', 'Granary'], outcome: 'Запасы и рыбацкий промысел', goal: 'granaries' },
  craft: { art: ['buildings', 'Forge'], outcome: 'Кузницы и каменное строительство', goal: 'masonry' },
};
const routes = [
  ['Флот и новые земли', 'voyages'], ['Торговые пути', 'treaties'], ['Оборона границ', 'fortification'],
  ['Управление владениями', 'stewardship'],
];
const states = { studied: ['✓', 'Изучено'], ready: ['●', 'Доступно'], queued: ['◷', 'В очереди'], locked: ['◇', 'Закрыто'] };
const values = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const points = (value) => values.format(value);
const width = 186;
const height = 80;
const gapX = 52;
const gapY = 24;
const pad = 15;

export const newKnowledgeView = () => ({ path: null, kind: null, mode: 'tree', plan: false, scale: null, x: 0, y: 0 });

export function chooseKnowledge(view, kind, plan = false) {
  if (!Object.hasOwn(knowledge, kind)) return;
  if (view.path !== knowledge[kind].path) Object.assign(view, { x: 0, y: 0 });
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

function branchIcon(path) {
  const { slot } = artCell(...branches[path].art);
  return `<span class="knowledge-icon" aria-hidden="true" style="--kx:${slot % 16 / 15 * 100}%;--ky:${Math.floor(slot / 16) / 21 * 100}%"></span>`;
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
    return `<button type="button" class="knowledge-branch" data-knowledge-goal="${branches[path].goal}">
      ${branchIcon(path)}<span><strong>${esc(label)}</strong><small>${esc(branches[path].outcome)}</small></span>
      <span class="knowledge-path-count" aria-label="Изучено ${studied} из ${group.length}">${studied} / ${group.length}</span></button>`;
  }).join('');
  return `<div class="knowledge-branches">${buttons}</div>
    <fieldset class="knowledge-goals"><legend>Быстрый выбор цели</legend>${routes.map(([label, kind]) =>
      `<button type="button" data-knowledge-goal="${kind}" data-plan="true">${esc(label)}</button>`).join('')}</fieldset>`;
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
    <strong>${esc(item.label)}</strong><span>${statusMark(stage(house, kind))}<small>${points(knowledgeCost(house, kind))} очк.</small></span>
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
  const queueReason = unavailable || (queued.length >= knowledgeLimits.queued ||
    queued.length + progress.learned.length >= knowledgeLimits.studied ? 'Достигнут лимит очереди или сезона.' : '');
  return `<div class="knowledge-actions">
    ${renderOrder('Изучить', { action: 'learn', kind }, { primary: true, locked: learnReason })}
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
  return `<section class="knowledge-plan" aria-label="Путь исследования" tabindex="-1"><h3>Путь исследования</h3>
    ${plan.steps.length ? `<ol>${plan.steps.map((step) => `<li><div><strong>${esc(knowledge[step.key].label)}</strong>
      <span>${points(step.cost)} очк.${step.queued ? ' · в очереди' : ''}</span></div>${step.practice && step.practice.count < step.practice.required ?
      `<p>Ждёт практики · ${esc(exploits[step.practice.kind])} ${step.practice.count} / ${step.practice.required}</p>` : ''}</li>`).join('')}</ol>
    <dl><div><dt>Стоимость пути</dt><dd>${points(plan.total)} очк.</dd></div>
    <div><dt>Не хватает сейчас</dt><dd>${points(plan.shortfall)} очк.</dd></div></dl>
    ${plan.before ? `<p>Перед этим путём в очереди · ${plan.before}. Эти знания расходуют очки отдельно.</p>` : ''}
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
    !learned && condition(house.accounts.knowledge >= cost, 'Очки знаний · ' + points(house.accounts.knowledge) + ' / ' + points(cost)),
    !learned && progress.learned.length >= knowledgeLimits.studied && condition(false, 'Достигнут лимит знаний на сезон.')].filter(Boolean);
  return `<section class="knowledge-detail" tabindex="-1" aria-label="Сведения о знании">
    <div class="knowledge-detail-head">${branchIcon(item.path)}<div><h3>${esc(item.label)}</h3>${statusMark(stage(house, kind))}</div></div>
    <p class="knowledge-effect">${esc(item.unlock)}</p>
    ${!learned && rules.length ? `<h4>Требования</h4><ul class="knowledge-requirements">${rules.join('')}</ul>` : ''}
    ${further.length ? `<h4>Дальнейшие знания</h4><div class="knowledge-actions">${further.map((key) =>
      `<button type="button" data-knowledge-goal="${key}">${esc(knowledge[key].label)}</button>`).join('')}</div>` : ''}
    ${orderControls(house, view, renderOrder, enabled)}</section>`;
}

function content(house, view, { order, enabled = true, extra = () => '', showPoints = true }) {
  const progress = progressOf(house);
  const stock = `<dl class="knowledge-stock" data-count="${showPoints ? 3 : 2}">
    ${showPoints ? `<div><dt>Очки знаний</dt><dd>${points(house.accounts.knowledge)}</dd></div>` : ''}
    <div><dt>Изучено за сезон</dt><dd>${progress.learned.length} / ${knowledgeLimits.studied}</dd></div>
    <div><dt>В очереди</dt><dd>${progress.studies?.length ?? 0} / ${knowledgeLimits.queued}</dd></div></dl>`;
  if (!view.path) return stock + overview(house);
  const required = knowledgePath(view.kind);
  return `${stock}<div class="knowledge-heading"><button type="button" data-knowledge-back aria-label="Все направления знаний">‹ Все направления</button>
    <h3>${esc(disciplines[view.path])}</h3><button type="button" data-knowledge-mode aria-pressed="${view.mode === 'list'}">Список</button></div>
    <div class="knowledge-layout"><div class="knowledge-main">${view.mode === 'tree' ? graph(house, view, required) +
      `<div class="knowledge-zoom" aria-label="Масштаб дерева"><button type="button" data-knowledge-zoom="out" aria-label="Уменьшить масштаб">−</button>
       <button type="button" data-knowledge-zoom="reset" aria-label="Исходный масштаб"><span data-knowledge-scale>${Math.round((view.scale ?? 1) * 100)}%</span></button>
       <button type="button" data-knowledge-zoom="in" aria-label="Увеличить масштаб">+</button></div>` :
      `<div class="knowledge-list">${graphLayout(view.path).nodes.map(({ kind }) => nodeButton(house, kind, view, required)).join('')}</div>`}
    ${extra(view.path)}</div>${details(house, view, order, enabled)}
    ${view.plan ? planCard(house, view.kind, order, enabled) : ''}</div>`;
}

export function renderKnowledge(house, view, options) {
  return `<div class="knowledge-ui" data-knowledge-ui>${content(house, view, options)}</div>`;
}

export function bindKnowledge(host, house, view, options) {
  const panel = host.querySelector('[data-knowledge-ui]');
  if (!panel) return;
  let frame;
  let gesture;
  let dragged = false;
  const pointers = new Map();
  const currentViewport = () => panel.querySelector('[data-knowledge-viewport]');
  const starting = () => {
    const viewport = currentViewport();
    if (!viewport) return;
    if (view.scale === null) zoom(Math.min(1, viewport.clientWidth / viewport.firstElementChild.offsetWidth), 0, 0);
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
    const graph = viewport.firstElementChild.firstElementChild;
    const cx = x ?? viewport.clientWidth / 2;
    const cy = y ?? viewport.clientHeight / 2;
    const left = (viewport.scrollLeft + cx) / previous;
    const top = (viewport.scrollTop + cy) / previous;
    view.scale = factor;
    graph.style.transform = `scale(${factor})`;
    graph.parentElement.style.width = graph.offsetWidth * factor + 'px';
    graph.parentElement.style.height = graph.offsetHeight * factor + 'px';
    viewport.scrollLeft = left * factor - cx;
    viewport.scrollTop = top * factor - cy;
    view.x = viewport.scrollLeft;
    view.y = viewport.scrollTop;
    panel.querySelector('[data-knowledge-scale]').textContent = Math.round(factor * 100) + '%';
  }
  function update(focus) {
    panel.innerHTML = content(house, view, options);
    starting();
    const target = focus && panel.querySelector(focus);
    if (!target) return;
    target.focus({ preventScroll: true });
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
      chooseKnowledge(view, kind, button.hasAttribute('data-plan'));
      update(`[data-knowledge-node="${kind}"]`);
    } else if (button.dataset.knowledgeNode) {
      event.stopPropagation();
      chooseKnowledge(view, button.dataset.knowledgeNode);
      update(`[data-knowledge-node="${view.kind}"]`);
    } else if (button.hasAttribute('data-knowledge-back')) {
      event.stopPropagation();
      const goal = branches[view.path].goal;
      Object.assign(view, { path: null, kind: null, plan: false, scale: null, x: 0, y: 0 });
      update(`[data-knowledge-goal="${goal}"]`);
    } else if (button.hasAttribute('data-knowledge-mode')) {
      event.stopPropagation();
      view.mode = view.mode === 'tree' ? 'list' : 'tree';
      update('[data-knowledge-mode]');
    } else if (button.hasAttribute('data-knowledge-plan')) {
      event.stopPropagation();
      view.plan = !view.plan;
      update(view.plan ? '.knowledge-plan' : '[data-knowledge-plan]');
      panel.querySelector('.knowledge-plan')?.scrollIntoView({ block: 'nearest' });
    } else if (button.dataset.knowledgeZoom) {
      event.stopPropagation();
      zoom(button.dataset.knowledgeZoom === 'reset' ? 1 : view.scale + (button.dataset.knowledgeZoom === 'in' ? .15 : -.15));
    }
  });
  panel.addEventListener('keydown', (event) => {
    if (event.target !== currentViewport()) return;
    const directions = { ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -55], ArrowDown: [0, 55] };
    if (directions[event.key]) {
      event.preventDefault();
      event.stopPropagation();
      event.target.scrollBy(...directions[event.key]);
    } else if (['+', '=', '-', '0'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      zoom(event.key === '0' ? 1 : view.scale + (event.key === '-' ? -.15 : .15));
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
      const rect = viewport.getBoundingClientRect();
      zoom(view.scale * distance / gesture, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      gesture = distance;
    } else if (dragged || Math.abs(event.clientX - x) + Math.abs(event.clientY - y) > 6) {
      if (!dragged && event.pointerType === 'mouse') viewport.setPointerCapture(event.pointerId);
      dragged = true;
      viewport.scrollLeft = left + x - event.clientX;
      viewport.scrollTop = top + y - event.clientY;
    }
  });
  const stop = (event) => {
    if (!pointers.delete(event.pointerId) || !frame) return;
    gesture = null;
    const next = pointers.values().next().value;
    frame = next ? { viewport: frame.viewport, ...next, left: frame.viewport.scrollLeft, top: frame.viewport.scrollTop } : null;
  };
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) panel.addEventListener(type, stop);
  const vertical = panel.clientWidth <= 495;
  if (Boolean(view.vertical) !== vertical) {
    Object.assign(view, { vertical, scale: null, x: 0, y: 0 });
    update();
  } else starting();
}
