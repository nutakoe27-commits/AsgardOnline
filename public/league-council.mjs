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
export function policyPanel(h, choice, effect) {
  const chosen = h.pantheons?.includes(choice) ? choice : h.pantheons?.[0];
  const decision = chosen ? '<section class="belief-choice"><h4>'+esc(titleOf(chosen))+'</h4><p>'+esc(effect(chosen))+'</p>' +
    (h.faith >= 10 ? button('Принять за 10 веры','order',{action:'pantheon',name:chosen},'primary') :
      '<small>До принятия нужно ещё ' + Math.ceil(10-h.faith) + ' веры.</small>') + '</section>' : '';

  return group(
    'Пантеон',
    h.religion
      ? row('Верование', titleOf(h.religion))
      : row('Вера / основание', fmt(h.faith) + ' / 10') +
          '<label for="pantheon-choice">Верование пантеона</label><select id="pantheon-choice">' +
          h.pantheons.map(n => '<option value="' + esc(n) + '"' + (n === chosen ? ' selected' : '') + '>' + esc(titleOf(n)) + '</option>').join('') + '</select>' + decision
  );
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
