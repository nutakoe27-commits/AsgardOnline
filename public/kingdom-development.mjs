import { exploits, nextTitle, progressOf, titles, traditionGroups, traditions, traditionStatus } from './kingdom-progress.mjs';

function requirement(name, count, target) {
  const ready = count >= target;
  return '<li><span><b class="development-check" aria-label="' + (ready ? 'Выполнено' : 'Не выполнено') +
    '">' + (ready ? '✓' : '○') + '</b> ' + name + '</span><strong>' + count + ' / ' + target + '</strong></li>';
}

export function titleLadder(house, promote) {
  const order = Object.keys(titles);
  const current = order.indexOf(house.title);
  const next = nextTitle(house);
  const practice = progressOf(house).practice;
  return '<ol class="title-ladder" aria-label="Лестница титулов">' + order.map((key, index) => {
    const item = titles[key];
    const active = index === current;
    const upcoming = next?.key === key;
    const status = active ? 'Текущий' : index < current ? 'Пройден' :
      upcoming ? (next.available ? 'Доступен' : 'Следующий') : 'Заблокирован';
    const requirements = index > current ? '<details data-title-requirements="' + key + '"' + (upcoming ? ' open' : '') +
      '><summary>Требования</summary><ul class="development-checks">' +
      requirement('Слава', house.accounts.glory, item.glory) + '</ul><p>И хотя бы одно из условий ниже.</p>' +
      '<ul class="development-checks">' + item.paths.map(([path, target]) =>
        requirement(exploits[path], practice[path] || 0, target)).join('') + '</ul>' +
      (upcoming ? promote(next) : '') + '</details>' : '';
    return '<li' + (active ? ' aria-current="step"' : '') + '><div class="title-ladder-heading"><h3>' + item.label +
      '</h3><span>' + status + '</span></div><p>' + item.privilege + '</p>' + requirements + '</li>';
  }).join('') + '</ol>';
}

export function traditionChoices(house, enact) {
  const chosen = progressOf(house).traditions;
  const influence = house.accounts.influence;
  return '<div class="tradition-groups">' + Object.entries(traditionGroups).map(([slot, label]) => {
    const alternatives = Object.entries(traditions).filter(([, item]) => item.slot === slot);
    return '<section><h3>' + label + '</h3><p class="development-note">' +
      (chosen[slot] ? 'Принята одна традиция' : 'Можно принять одну традицию') + '</p>' +
      '<div class="tradition-options">' + alternatives.map(([key, item]) => {
        const active = chosen[slot] === key;
        const status = traditionStatus(house, key);
        const footer = active ? '<p class="tradition-active-label">Действует</p>' :
          '<p class="development-note">' + item.cost + ' влияния' +
          (!chosen[slot] && influence >= item.cost ? ' · после выбора ' + (influence - item.cost) : '') + '</p>' +
          enact(key, status, item.cost);
        return '<article' + (active ? ' data-tradition-active' : '') + '><h4>' + item.label + '</h4><p>' +
          item.effect + '</p><div class="tradition-footer">' + footer + '</div></article>';
      }).join('') + '</div></section>';
  }).join('') + '</div>';
}
