const stamp = { book: 0, ship: 1, crown: 2, home: 3, chest: 4 };
const emblems = { army: 34, resource: 255, building: 179, map: 326, commerce: 164, knowledge: 136,
  gods: 325, friends: 1, alert: 21, journal: 128 };
const glyphs = { play: '▷', settings: '⚙', chevron: '›', more: '⋯', back: '‹' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

export function icon(name) {
  if (Object.hasOwn(stamp, name)) return `<i class="icon stamp" aria-hidden="true" style="--ix:${stamp[name] * 25}%"></i>`;
  if (Object.hasOwn(emblems, name)) {
    const slot = emblems[name];
    return `<i class="icon emblem" aria-hidden="true" style="--ix:${(slot % 16) / 15 * 100}%;--iy:${Math.floor(slot / 16) / 21 * 100}%"></i>`;
  }
  return `<i class="icon glyph" aria-hidden="true">${glyphs[name] || '•'}</i>`;
}

export function link(label, fragment, kind = '') {
  return `<a class="button ${esc(kind)}" href="#${esc(fragment)}">${esc(label)}</a>`;
}

export function badge(label, tone = '') {
  return `<span class="badge ${esc(tone)}">${esc(label)}</span>`;
}

export function select(label, options) {
  return `<label class="field"><span>${esc(label)}</span><select>${options.map((option) =>
    `<option>${esc(option)}</option>`).join('')}</select></label>`;
}

export function table(headers, rows, caption = '', { stack = false } = {}) {
  const contents = (cell, index) => stack ? '<span aria-hidden="true" class="realm-mobile-key">' +
    esc(headers[index]) + '</span><div class="realm-cell-data">' + cell + '</div>' : cell;
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(caption || 'Таблица, прокрутка по горизонтали')}">
    <table${stack ? ' class="realm-table" role="table"' : ''}>${caption ? `<caption>${esc(caption)}</caption>` : ''}
      <thead${stack ? ' role="rowgroup"' : ''}><tr${stack ? ' role="row"' : ''}>${headers.map((value) =>
        `<th scope="col"${stack ? ' role="columnheader"' : ''}>${esc(value)}</th>`).join('')}</tr></thead>
      <tbody${stack ? ' role="rowgroup"' : ''}>${rows.map((row) => `<tr${stack ? ' role="row"' : ''}>${row.map((cell, index) => index ?
        `<td${stack ? ' role="cell"' : ''}>${contents(cell, index)}</td>` :
        `<th scope="row"${stack ? ' role="rowheader"' : ''}>${contents(cell, index)}</th>`).join('')}</tr>`).join('')}</tbody></table>
  </div>`;
}

export function facts(items) {
  return `<dl class="facts">${items.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

export function externalLink(label, href, kind = '') {
  return `<a class="button ${esc(kind)}" href="${esc(href)}">${esc(label)}</a>`;
}

export const date = (time) => Number.isFinite(time) ? new Date(time).toLocaleString('ru-RU', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
}) : '—';

export function remaining(milliseconds) {
  // Match the map clock when a new order is milliseconds short of a full hour.
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  if (hours >= 24) return Math.floor(hours / 24) + ' д. ' + (hours % 24) + ' ч.';
  if (hours > 0) return hours + ' ч. ' + Math.floor(seconds / 60 % 60) + ' мин.';
  if (milliseconds > 0) return Math.max(1, Math.ceil(milliseconds / 60_000)) + ' мин.';
  return 'завершено';
}

export function scoped(fragment, world) {
  return world ? fragment + (fragment.includes('?') ? '&' : '?') + 'world=' + encodeURIComponent(world) : fragment;
}
