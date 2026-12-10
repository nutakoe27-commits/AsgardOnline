import { esc } from './league-council.mjs';

// The same filter serves long rosters, the journal and the study catalogues.
export function deskIndex(key, label, rows, choices = [], initial = '') {
  return `<div class="desk-index" data-index="${esc(key)}">
    <div class="index-tools"><label>${esc(label)}<input type="search" data-find autocomplete="off"></label>
    ${choices.length ? '<label>Показать<select data-scope>' + choices.map(([value, name]) =>
      '<option value="' + esc(value) + '"' + (value === initial ? ' selected' : '') + '>' + esc(name) + '</option>').join('') + '</select></label>' : ''}</div>
    <div class="index-list">${rows}</div><p class="index-empty" role="status" hidden>Ничего не найдено. Измените условия поиска.</p></div>`;
}

export function indexRow(html, words, group = '') {
  return `<div data-search-row="${esc(words)}" data-bucket="${esc(group)}">${html}</div>`;
}

const filters = new Map();
const normalize = text => text.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
function apply(box) {
  const query = normalize(box.querySelector('[data-find]').value);
  const scope = box.querySelector('[data-scope]')?.value || '';
  let count = 0;
  for (const row of box.querySelectorAll('[data-search-row]')) {
    row.hidden = !(normalize(row.dataset.searchRow).includes(query) &&
      (!scope || row.dataset.bucket.split(' ').includes(scope)));
    if (!row.hidden) count++;
  }
  box.querySelector('.index-empty').hidden = count > 0;
}

export function restoreIndexes(root) {
  for (const box of root.querySelectorAll('[data-index]')) {
    const saved = filters.get(box.dataset.index);
    if (saved) {
      box.querySelector('[data-find]').value = saved.query;
      const scope = box.querySelector('[data-scope]');
      if (scope && [...scope.options].some(o => o.value === saved.scope)) scope.value = saved.scope;
    }
    apply(box);
  }
}

export function bindIndexes(root) {
  function filter(e) {
    if (!e.target.matches('[data-find],[data-scope]')) return;
    const box = e.target.closest('[data-index]');
    filters.set(box.dataset.index, { query: box.querySelector('[data-find]').value,
      scope: box.querySelector('[data-scope]')?.value });
    apply(box);
  }
  root.addEventListener('input', filter);
  root.addEventListener('change', filter);
}
