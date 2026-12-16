import { valid } from './league-map.mjs';
import { esc } from './league-council.mjs';
import { artCell } from './map-art.mjs';
import { exploits, knowledge, knows, nextTitle, progressOf, titles, traditionGroups, traditions, traditionStatus } from './kingdom-progress.mjs';
import { heroCandidates, heroInvitationStatus, heroRecruitment } from './kingdom-heroes.mjs';
import { companies } from './kingdom-war.mjs';

const heroArt = {
  guard: 'Great General', sea: 'Great Admiral', scout: 'Scout',
  trade: 'Great Merchant', building: 'Great Engineer', lore: 'Great Scientist',
};
const unitName = (unit) => unit.name || companies[unit.kind]?.label || 'Дружина';
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const value = (amount) => number.format(amount);

function emblem(group, name) {
  const { slot } = artCell(group, name);
  return '<i class="clan-emblem" aria-hidden="true" style="--clan-x:' + slot % 16 / 15 * 100 +
    '%;--clan-y:' + Math.floor(slot / 16) / 21 * 100 + '%"></i>';
}

function requirement(name, count, target) {
  const ready = count >= target;
  return '<li><span><b class="development-check" aria-label="' + (ready ? 'Выполнено' : 'Не выполнено') +
    '">' + (ready ? '✓' : '○') + '</b> ' + name + '</span><strong>' + value(count) + ' / ' + value(target) + '</strong></li>';
}

export function titleLadder(house, promote, wanted) {
  const order = Object.keys(titles);
  const current = order.indexOf(house.title);
  const next = nextTitle(house);
  const selected = Object.hasOwn(titles, wanted) ? wanted : next?.key ?? house.title;
  const item = titles[selected];
  const practice = progressOf(house).practice;
  const ladder = '<ol class="title-ladder" aria-label="Лестница титулов">' + order.map((key, index) => {
    const active = index === current;
    const status = active ? 'Текущий' : index < current ? 'Пройден' :
      key === next?.key ? (next.available ? 'Доступен' : 'Следующий') : 'Заблокирован';
    const sign = index === 0 ? emblem('units', 'Great General') : emblem('sites', 'Golden crown on a cushion');
    return '<li' + (active ? ' aria-current="step"' : '') + '><button type="button" class="clan-choice" data-development-title="' +
      key + '" aria-pressed="' + (selected === key) + '">' + sign +
      '<span><strong>' + titles[key].label + '</strong><small>' + titles[key].privilege + '</small></span><small class="clan-choice-state">' +
      status + '</small></button></li>';
  }).join('') + '</ol>';
  const checks = item.glory ? '<ul class="development-checks">' +
    requirement('Слава', house.accounts.glory, item.glory) + '</ul><p>И хотя бы одно из условий ниже.</p>' +
    '<ul class="development-checks">' + item.paths.map(([path, target]) =>
      requirement(exploits[path], practice[path] || 0, target)).join('') + '</ul>' : '';
  return '<div class="clan-section"><div class="clan-detail-layout">' + ladder +
    '<section class="clan-detail" data-title-detail tabindex="-1" aria-label="Сведения о титуле"><header>' +
    '<h3>' + item.label + '</h3><span>Ёмкость · ' + item.capacity + '</span></header><p>' + item.privilege + '</p>' +
    (checks ? '<h4>Требования</h4>' + checks : '') +
    (selected === next?.key ? promote(next) : order.indexOf(selected) > current ?
      '<p class="development-note">Сначала получите титул «' + next.label + '».</p>' : '') + '</section></div></div>';
}

export function traditionChoices(house, enact, solo = false) {
  const chosen = progressOf(house).traditions;
  const influence = house.accounts.influence;
  return '<div class="tradition-groups">' + Object.entries(traditionGroups).map(([slot, label]) => {
    const alternatives = Object.entries(traditions).filter(([, item]) => item.slot === slot);
    return '<section><h3>' + label + '</h3>' +
      '<div class="tradition-options">' + alternatives.map(([key, item]) => {
        const active = chosen[slot] === key;
        const status = traditionStatus(house, key);
        const [benefit, tradeoff] = (solo ? item.effect.replace('в игровой час','за ход') : item.effect).split(key === 'runes' ? ' за ' : '. ');
        const effect = '<ul class="tradition-effects"><li><b aria-label="Преимущество">+</b><span>' +
          esc(benefit.replace(/\.$/, '')) + '</span></li>' + (tradeoff ? '<li><b aria-label="Компромисс">−</b><span>' +
          esc((key === 'runes' ? 'Расход · ' : '') + tradeoff.replace(/\.$/, '')) + '</span></li>' : '') + '</ul>';
        const footer = active ? '<p class="tradition-active-label">✓ Действует</p>' :
          '<dl class="clan-costs"><div><dt>Цена</dt><dd>' + value(item.cost) + ' влияния</dd></div>' +
          (!chosen[slot] && influence >= item.cost ? '<div><dt>Останется</dt><dd>' +
            value(influence - item.cost) + ' влияния</dd></div>' : '') + '</dl>' +
          (!chosen[slot] && knows(house, item.after) ? '<p class="development-note">✓ ' + knowledge[item.after].label + '</p>' : '') +
          enact(key, status, item.cost);
        return '<article' + (active ? ' data-tradition-active' : '') + '><h4>' + item.label + '</h4>' +
          effect + '<div class="tradition-footer">' + footer + '</div></article>';
      }).join('') + '</div></section>';
  }).join('') + '</div>';
}

function targets(label, field, choices, current) {
  return '<label class="clan-target"><span>' + label + '</span><select name="' + field + '" aria-label="' + label + '" required>' +
    choices.map(([id, name]) => '<option value="' + esc(id) + '"' + (id === current ? ' selected' : '') + '>' +
      esc(name) + '</option>').join('') + '</select></label>';
}

export function heroCollection(house, { solo = false, selected, cities = [], units = [], order, enabled = true }) {
  const heroes = house.heroes ?? {};
  const candidates = heroCandidates(house);
  const candidate = candidates.find(({ specialty }) => specialty === selected) ?? candidates[0];
  const { specialty } = candidate;
  const active = heroes[specialty];
  const name = active?.name ?? candidate.name;
  const ability = active?.ability ?? candidate.ability;
  const closed = enabled ? '' : 'Сезон завершён.';
  const ownUnits = units.filter((unit) => unit.house === house.id);
  const ownCities = cities.filter((city) => city.house === house.id);
  const roster = '<ul class="clan-hero-roster" aria-label="Герои клана">' + candidates.map((hero) => {
    const recruited = heroes[hero.specialty];
    const available = !recruited && heroInvitationStatus(house, hero.specialty).available;
    return '<li><button type="button" class="clan-choice" data-development-hero="' + hero.specialty +
      '" aria-pressed="' + (hero.specialty === specialty) + '">' + emblem('units', heroArt[hero.specialty]) +
      '<span><strong>' + esc(recruited?.name ?? hero.name) + '</strong><small>' +
      (recruited ? 'В клане' : available && enabled ? 'Можно пригласить' : 'Закрыт') + '</small></span></button></li>';
  }).join('') + '</ul>';
  let action;
  if (active) {
    const company = ownUnits.find((unit) => unit.commander === specialty);
    const city = ownCities.find((place) => place.governor === specialty);
    const assignment = company ? 'Командир · ' + unitName(company) : city ? 'Наместник · ' + city.name : 'Свободен';
    action = '<dl class="clan-costs"><div><dt>Опыт</dt><dd>' + value(active.experience ?? 0) +
      '</dd></div><div><dt>Назначение</dt><dd>' + esc(assignment) + '</dd></div></dl>' +
      '<div class="clan-appointments">' +
      (ownUnits.length ? order('Назначить командиром', { action: 'command-hero', kind: specialty }, {
        fields: targets('Дружина', 'unit', ownUnits.map((unit) => [unit.id, unitName(unit)]), company?.id), locked: closed,
      }) : '<p class="development-note">Нет дружин для назначения командира.</p>') +
      (ownCities.length ? order('Назначить наместником', { action: 'governor-hero', kind: specialty }, {
        fields: targets('Поселение', 'city', ownCities.map((place) => [place.k, place.name]), city?.k), locked: closed,
      }) : '<p class="development-note">Нет поселений для назначения наместника.</p>') + '</div>';
  } else {
    const { requirements } = heroInvitationStatus(house, specialty);
    const label = 'Пригласить · ' + heroRecruitment.cost + ' влияния';
    action = '<dl class="clan-costs"><div><dt>Цена</dt><dd>' + value(heroRecruitment.cost) + ' влияния</dd></div></dl>' +
      order(label, { action: 'invite-hero', kind: specialty }, { primary: true, locked: closed || requirements.join(' ') });
  }
  return '<div class="clan-section"><p class="development-note">Герои клана · ' + Object.keys(heroes).length + ' / ' +
    heroRecruitment.limit + '</p><div class="clan-detail-layout">' + roster +
    '<section class="clan-detail" data-hero-detail tabindex="-1" aria-label="Сведения о герое"><header>' +
    emblem('units', heroArt[specialty]) + '<h3>' + esc(name) + '</h3></header><p>' + esc(solo ? ability.replace('каждый игровой час','каждый ход') : ability) + '</p>' +
    action + '</section></div></div>';
}

export function sagaTimeline(house, locate = () => '', when = tick => 'Игровой час ' + value(tick + 1)) {
  const deeds = [...(progressOf(house).deeds ?? [])].sort((a, b) => a.tick - b.tick);
  if (!deeds.length) return '<p class="development-note">Здесь появятся достижения вашего клана.</p>';
  return '<ol class="clan-timeline" aria-label="События саги">' + deeds.map((item) => {
    const wellKnown = valid(item.k) && (item.canLocate ?? Boolean(house.seen?.[item.k]));
    return '<li><header><small>' + esc(when(item.tick)) + '</small>' +
      (item.glory ? '<strong>+' + value(item.glory) + ' славы</strong>' : '') + '</header>' +
      '<p>' + esc(item.text) + '</p>' + (wellKnown ? locate(item) : '') + '</li>';
  }).join('') + '</ol>';
}
