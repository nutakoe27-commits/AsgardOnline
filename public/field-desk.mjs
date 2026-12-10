import { rules } from './season-rules.mjs';
import { button, esc, titleOf, statName, yieldIcon } from './league-council.mjs';
import { unitMark } from './league-world.mjs';
import { standards, troopDuty, troopSide } from './troop-signals.mjs';
import { position } from './orders-desk.mjs';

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
function troopRow(u, side, detail, selected) {
  const name = u.owner === 0 ? 'Варвары' : titleOf(u.type);
  const city = u.owner === 0 ? icon('sites', 'Raider warband') : icon('units', u.type);
  const stand = standards[side];
  const hp = Math.round(u.hp);
  return '<button type="button" class="troop-row ' + side + '" data-act="rosterPick" data-args="' +
    esc(JSON.stringify({ id: u.id, side })) + '" aria-pressed="' + selected + '">' +
    city + '<span class="troop-text"><strong><i aria-hidden="true">' + stand.mark + '</i> ' + esc(name) +
    '</strong><small>' + esc(detail) + '</small></span><span class="troop-location">' + position(u.k) +
    '<small><span class="troop-health" aria-hidden="true"><i style="width:' + hp + '%"></i></span>' + hp + ' ОЗ</small></span></button>';
}

export function armyGroups(house, contacts = [], view = {}) {
  const recon = view.page === 'recon';
  const tabs = '<div class="roster-nav" role="group" aria-label="Обзор отрядов">' +
    button('Свои · ' + house.units.length, 'rosterTab', { page:'own' }, '', !recon) +
    button('Разведка · ' + contacts.length, 'rosterTab', { page:'recon' }, '', recon) + '</div>';
  if (recon) {
    const groups = [
      ['hostile', 'Противники'], ['peaceful', 'Мирные дома']
    ].map(([side, title]) => {
      const entries = contacts.filter(u => (!view.matches || view.matches(u)) && troopSide(house, u.owner) === side);
      return entries.length ? '<section><h3>' + standards[side].mark + ' ' + title + ' · ' + entries.length + '</h3>' +
        entries.map(u => troopRow(u, side, u.owner ? view.houses?.[u.owner] || 'Дом №' + u.owner : 'Варварская дружина',
          view.observed === u.id && view.land === u.k)).join('') + '</section>' : '';
    }).join('');
    return tabs + (groups || '<p class="roster-empty">' + (view.query ? 'Отрядов по этому запросу нет.' : 'На разведанных землях чужих отрядов нет.') + '</p>');
  }
  const filters = [['all','Все отряды'], ['orders','Нужен приказ'], ['battle','В бою']];
  const filter = '<select id="army-filter" aria-label="Состояние своих отрядов">' + filters.map(([key, label]) =>
    '<option value="' + key + '"' + (view.filter === key ? ' selected' : '') + '>' + label + '</option>').join('') + '</select>';
  const entries = house.units.filter(u => !view.matches || view.matches(u)).map(u => ({u, duty:troopDuty(u, house)}))
    .filter(({duty}) => !view.filter || view.filter === 'all' || duty.group === view.filter);
  const groups = ['Дружина', 'Гражданские'].map((title, i) => {
    const group = entries.filter(({u}) => Boolean(i) === rules.units[u.type]?.unitType.includes('Civilian'));
    return group.length ? '<section><h3>' + title + ' · ' + group.length + '</h3>' +
      group.map(({u, duty}) => troopRow(u, 'own', duty.label, u.id === view.unit)).join('') + '</section>' : '';
  }).join('');
  return tabs + filter + (groups || '<p class="roster-empty">' + (view.query ? 'Отрядов по этому запросу нет.' : view.filter === 'battle' ? 'Ваши отряды сейчас не сражаются.' :
    view.filter === 'orders' ? 'Все отряды заняты.' : 'У дома пока нет отрядов.') + '</p>');
}
export function projectGrid(city, chosen, mode, query = '') {
  const match = query.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const names = availableProjects(city).filter(name =>
    !match || titleOf(name).toLocaleLowerCase('ru').replaceAll('ё', 'е').includes(match));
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
                const item = rules[type][name];
                const gains = Object.keys(statName).filter(key => item[key]).map(key =>
                  '<span aria-label="'+esc(statName[key])+'">'+yieldIcon(key)+' '+(item[key]>0?'+':'')+item[key]+'</span>');
                const summary = gains.length ? gains.join(' ') : rules.units[name] && item.strength ? '⚔ '+item.strength : '';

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
                  '</span><small class="catalog-cost">' + (summary ? summary+' · ' : '') + '<span aria-label="Стоимость: '+item.cost+' производства">'+yieldIcon('production')+' '+item.cost+'</span></small></button>'
                );
              })
              .join('') +
            '</div>'
        : '';
    })
    .join('');
  return groups || (match ? '<p role="status">Проект не найден. Попробуйте другое название.</p>' :
    '<p>Доступных проектов в этом разделе пока нет.</p>');
}
export function projectOrder(city, name) {
  if (!availableProjects(city).includes(name)) return '';
  if (city.queue.length >= 6) return '<small>Очередь заполнена · 6 из 6</small>';
  return button('В очередь', 'order', {
    action:'queue', id:city.k, name, append:true, expected:city.queue
  }, 'primary');
}
