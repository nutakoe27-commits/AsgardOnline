import { rules } from './season-rules.mjs';
import { button, esc, titleOf } from './league-council.mjs';
import { unitMark } from './league-world.mjs';

import { artClass } from './map-art.mjs';
export function portraitClass(type, name) {
  return artClass(type, name);
}
export function availableProjects(city) {
  return city.options.filter((n) => rules.units[n] || !city.queue.includes(n));
}
function icon(type, name) {
  const portrait = portraitClass(type, name);
  return (
    '<i aria-hidden="true" class="desk-icon ' +
    portrait +
    '">' +
    (portrait ? '' : type === 'units' ? unitMark(name) : '◆') +
    '</i>'
  );
}
export function armyGroups(house) {
  const counts = new Map();
  for (const u of house.units) counts.set(u.type, (counts.get(u.type) || 0) + 1);
  return ['Дружина', 'Гражданские']
    .map((label, index) => {
      const entries = [...counts].filter(
        ([n]) => rules.units[n].unitType.includes('Civilian') === Boolean(index)
      );
      if (!entries.length) return '';
      return (
        '<section><h3>' +
        label +
        '</h3><div class="roster-slots">' +
        entries
          .map(
            ([n, count]) =>
              '<button type="button" data-act="cycleTroop" data-args="' +
              esc(JSON.stringify({ name: n })) +
              '" aria-label="' +
              esc(titleOf(n) + ' · ' + count) +
              '">' +
              icon('units', n) +
              '<b>' +
              count +
              '</b><small>' +
              esc(titleOf(n)) +
              '</small></button>'
          )
          .join('') +
        '</div></section>'
      );
    })
    .join('');
}
export function projectGrid(city, chosen, mode) {
  const names = availableProjects(city);
  const categories = [
    [
      'Здания',
      (n) => rules.buildings[n] && !rules.buildings[n].isWonder && !rules.buildings[n].isNationalWonder
    ],
    ['Военные отряды', (n) => rules.units[n] && !rules.units[n].unitType.includes('Civilian')],
    ['Гражданские отряды', (n) => rules.units[n]?.unitType.includes('Civilian')],
    ['Чудеса', (n) => rules.buildings[n]?.isWonder || rules.buildings[n]?.isNationalWonder]
  ];
  const groups = categories
    .map(([label, test]) => {
      const entries = names.filter(n => test(n) && (mode === 'train' ? rules.units[n] : rules.buildings[n]));
      return entries.length
        ? '<h3>' +
            label +
            '</h3><div class="project-grid">' +
            entries
              .map((name) => {
                const type = rules.units[name] ? 'units' : 'buildings';
                const args = esc(JSON.stringify({ name }));
                return (
                  '<button type="button" data-act="projectPick" data-args="' +
                  args +
                  '" data-rule="' +
                  type +
                  '" data-key="' +
                  esc(name) +
                  '" aria-pressed="' +
                  (name === chosen) +
                  '">' +
                  icon(type, name) +
                  '<span>' +
                  esc(titleOf(name)) +
                  '</span></button>'
                );
              })
              .join('') +
            '</div>'
        : '';
    })
    .join('');
  return groups || '<p>Доступных проектов в этом разделе пока нет.</p>';
}
export function projectOrder(city, name) {
  if (!availableProjects(city).includes(name)) return '';
  if (city.queue.length >= 6) return '<small>Очередь заполнена · 6 из 6</small>';
  return button('В очередь', 'order', {
    action:'queue', id:city.k, name, append:true, expected:city.queue
  }, 'primary');
}
