import { plotYields, yieldText, yieldMarks } from './plot-yields.mjs';
import { rules as R } from './season-rules.mjs';
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
export const titleOf = (k) =>
  [
    R.tech,
    R.buildings,
    R.units,
    R.policies,
    R.improvements,
    R.resources,
    R.promotions,
    R.terrain,
    R.beliefs,
    R.specialists,
    R.nations,
    R.quests
  ]
    .map((t) => (Object.hasOwn(t, k) ? t[k].ru : null))
    .find(Boolean) || k;
export const statName = {
  food: 'Пища',
  production: 'Молотки',
  science: 'Наука',
  gold: 'Золото',
  culture: 'Культура',
  faith: 'Вера',
  happiness: 'Счастье'
};
const icons = Object.fromEntries(yieldMarks.map(([key,color,path]) => [key,
  '<svg class="yield-icon" aria-hidden="true" viewBox="-1 -1 13 13"><path fill="'+color+'" fill-rule="evenodd" d="'+path+'"/></svg>']));
export const yieldIcon = key => icons[key] || '';
export const row = (key, value) =>
  '<div class="line" tabindex="0"><span>' +
  esc(key) +
  '</span><strong>' +
  esc(value) +
  '</strong></div>';
export function button(text, action, args = {}, cls = '', pressed) {
  return (
    '<button type="button"' + (pressed === undefined ? '' : ' aria-pressed="' + Boolean(pressed) + '"') + ' class="' +
    esc(cls) +
    '" data-act="' +
    esc(action) +
    '" data-args="' +
    esc(JSON.stringify(args)) +
    '">' +
    esc(text) +
    '</button>'
  );
}
export const group = (title, html) =>
  '<section class="group"><h3>' + esc(title) + '</h3>' + html + '</section>';
export const bar = (n, total) =>
  '<div class="progress"><i style="width:' +
  Math.max(0, Math.min(100, (n / total) * 100)) +
  '%"></i></div>';
export const fmt = (n) => new Intl.NumberFormat('ru', { maximumFractionDigits: 1 }).format(n);
export function beliefEffect(name) {
  return (R.beliefs[name]?.notes || []).map(note => '<p>' + esc(note) + '</p>').join('');
}
export function policyPanel(h, choice) {
  if (h.religion) return group('Пантеон',row('Верование',titleOf(h.religion)) + beliefEffect(h.religion));
  const name = h.plannedPantheon || (h.pantheons.includes(choice) ? choice : h.pantheons[0]);
  return group('Пантеон', row('Накоплено веры', fmt(h.faith) + ' / 10') +
    '<div class="pantheon-choice">' + (h.plannedPantheon ? '' :
      '<label class="belief-picker">Верование<select id="pantheon-choice"><option value="">Выберите верование</option>' +
      h.pantheons.map(n => '<option value="' + esc(n) + '"' + (n === name ? ' selected' : '') + '>' +
        esc(titleOf(n)) + '</option>').join('') + '</select></label>' +
      '<div class="belief-list" role="group" aria-label="Верования пантеона">' + h.pantheons.map(n =>
        button(titleOf(n),'beliefPick',{name:n},n === name ? 'active' : '',n === name)).join('') + '</div>') +
    (name ? '<section class="belief-detail"><h3>' + esc(titleOf(name)) + '</h3>' + beliefEffect(name) +
      (h.plannedPantheon ? '<p>В очереди · принятие при накоплении 10 веры</p>' +
        button('Отменить план пантеона','order',{action:'cancelPantheon'}) :
        button(h.councilPlans && h.faith < 10 ? 'В очередь · 10 веры' : 'Принять · 10 веры','order',
          {action:h.councilPlans ? 'planPantheon' : 'pantheon',name},'primary')) + '</section>' :
        '<p class="belief-prompt">Выберите верование, чтобы посмотреть его действие.</p>') + '</div>');
}

export function yieldDetails(tile, tech, centre) {
  const { total, deposit, improvement, extraction } = plotYields(tile, tech, centre);
  const n = titleOf(tile.n || ''),
    work = titleOf(tile.work?.improvement || '');
  return (
    row('Выработка земли за час', yieldText(total) || '0') +
    (yieldText(deposit) ? row(n, yieldText(deposit, true)) : '') +
    (yieldText(improvement) ? row(work, yieldText(improvement, true)) : '') +
    (yieldText(extraction) ? row(n + ' · ' + work, yieldText(extraction, true)) : '') +
    Object.entries(tile.localBonuses || {})
      .map(([source, bonus]) => row(titleOf(source), yieldText(bonus, true)))
      .join('')
  );
}
