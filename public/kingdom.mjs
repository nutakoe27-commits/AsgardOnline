import { Chart } from './league-board.mjs';
import { around, col, distance, neighbours, river, row, valid } from './league-map.mjs';
import { ground, resource } from './kingdom-map.mjs';
import { esc } from './league-council.mjs';
import {
  accounts, buildings, canPay, freeWorkers, jobs, materials, outposts, terrainWork,
} from './kingdom-economy.mjs';
import {
  buildingAccess, cityPromotion, citySlots, companies, enemyOf, kingdomOrder, kingdomTick, newKingdomTraining,
  foundationProject, mineProfiles, navigable, plotPlans, plotRights, previewBattle, projectTime, resourceForecast, roadPlan,
  settlementTypes, visibleTo,
} from './kingdom-engine.mjs';
import {
  disciplines, exploits, knowledge, knowledgeStatus, nextTitle, progressOf, titles,
  traditionGroups, traditions, traditionStatus,
} from './kingdom-progress.mjs';
import { companyPaths, formations } from './kingdom-war.mjs';
import { marketView } from './kingdom-trade.mjs';
import { blessing, divineSight, gods, pantheonOf, questAvailable, ritualStatus, sacredPlace } from './kingdom-season.mjs';
import { automationOf, priorities, repairQuote } from './kingdom-automation.mjs';
import { heroCandidates } from './kingdom-heroes.mjs';
import { laws, pactWith } from './kingdom-pacts.mjs';

const $ = (id) => document.getElementById(id);
const storageKey = 'asgard.kingdom.training.1';
const shared = location.protocol !== 'file:' && new URLSearchParams(location.search).get('mode') === 'shared';
let actor = 'raven';
const terrainNames = {
  Grassland: 'Луга', Plains: 'Равнина', Forest: 'Лес', Hill: 'Холм',
  Mountain: 'Горы', Coast: 'Побережье', Ocean: 'Море', Desert: 'Пустошь',
};
const rightsNames = { influence: 'Зона влияния', owned: 'Освоенная земля', foreign: 'Чужая земля',
  contested: 'Спорная земля', wild: 'Дикие земли', occupied: 'Оккупированная земля' };
const usefulDeposits = new Set(['Iron', 'Stone', 'Wheat', 'Cattle', 'Sheep', 'Fish']);
const number = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const display = (amount) => number.format(amount);
let world;
let house;
let sharedSnapshot;
let pending = false;
let selected;
if (shared) {
  $('advance').hidden = true;
  $('kingdom-mode').textContent = 'Тренировка';
  $('kingdom-mode').href = '/kingdom';
  try {
    loadShared(await request('session', {}));
    selected = house.capital;
  } catch (error) {
    $('entry-error').textContent = error.message;
    $('entry-error').hidden = false;
    document.querySelector('main').inert = true;
  }
} else {
  $('kingdom-mode').hidden = location.protocol === 'file:';
  try { world = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  if (world?.version !== 1 || !world.houses?.[actor]) {
    world = newKingdomTraining();
  }
  house = world.houses[actor];
  selected = house.capital;
}
const ownCities = () => Object.values(world.cities).filter((city) => city.house === actor);
const ownUnits = () => Object.values(world.companies).filter((unit) => unit.house === actor);
const tileUnit = (k) => Object.values(world.companies).find((unit) => unit.k === k);
let view = 'city';
let material = null;
let marching = null;
let attacking = null;
let expedition = null;
let battle = null;
let forecast;
let layer = 'standard';
let armyFilter = 'all';
let practiceHidden = false;
let practiceAction = null;
try { practiceHidden = localStorage.getItem('asgard.kingdom.hide-guide') === '1'; } catch {}

const chart = world ? new Chart($('map'), pick, () => {}) : null;
if (chart) {
  chart.showPlotYields = false;
  chart.z = matchMedia('(max-width:640px)').matches ? 31 : 48;
  chart.go(selected);
}

async function request(path, data) {
  const response = await fetch('/api/kingdom/' + path, data === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const reply = await response.json();
  if (!response.ok) throw Error(reply.error ?? 'Не удалось связаться с игровым сервером.');
  return reply;
}

function loadShared(snapshot) {
  const objects = (list, key) => Object.fromEntries(list.map((item) => [
    item[key], item.foreign ? { ...item, house: item.house || 'foreign' } : item,
  ]));
  sharedSnapshot = snapshot;
  house = snapshot.house;
  actor = house.id;
  world = { seed: snapshot.seed, tick: snapshot.tick,
    result: snapshot.result, chapter: snapshot.chapter, roads: snapshot.roads,
    cities: objects(snapshot.cities, 'k'), companies: objects(snapshot.companies, 'id'), outposts: objects(snapshot.outposts, 'k') };
}

function mapSnapshot() {
  const cities = ownCities().map((city) => ({ k: city.k, capital: city.kind === 'capital' }));
  const units = Object.values(world.companies).filter((unit) => shared || unit.house === actor || visibleTo(world, house, unit.k))
    .map((unit) => ({ id: unit.id, k: unit.k, owner: unit.house === actor ? 1 : hostile(unit) ? 0 : 2,
      type: companies[unit.kind].art, people: unit.people, hp: unit.house !== actor ? 100 : 100 * unit.people / unit.maximum }));
  const beyond = shared ? sharedSnapshot.divineSight : divineSight(world, house);
  const explored = new Set([...Object.keys(house.seen).map(Number), ...beyond]);
  const horizon = new Set([...explored].flatMap((k) => around(k)));
  const caravans = new Map(tradeState().caravans.map((caravan) => [caravan.k, caravan]));
  const tiles = [...horizon].map((k) => {
    const tile = { k, g: ground(k, world.seed), v: explored.has(k) };
    if (!tile.v) return tile;
    const mapped = world.cities[k];
    const city = mapped && (mapped.house === actor || shared || visibleTo(world, house, k)) ? mapped : null;
    const post = world.outposts[k];
    const deposit = resource(k, world.seed);
    tile.river = river(k, world.seed);
    if (!post && usefulDeposits.has(deposit)) tile.n = deposit;
    const caravan = caravans.get(k);
    if (!tile.n && !post && !city && sacredPlace(world, k)) tile.marker = ['sites', 'Ancient sacred standing stones'];
    if (layer === 'trade' && caravan) tile.marker = ['units', 'Caravan'];
    if (post) tile.work = { improvement: outposts[post.kind].art };
    if (world.roads?.[k]) tile.work = { ...tile.work, road: 'Road' };
    if (city) tile.c = { owner: city.house === actor ? 1 : 2, name: city.name, pop: city.house === actor ? city.population : null };
    const rights = plotRights(world, k, house);
    if (rights === 'owned') tile.owner = 1;
    tile.units = units.filter((unit) => unit.k === k);
    if (layer === 'territory') tile.overlay = {
      owned: '#2d746a', influence: '#5d9978', foreign: '#9b5b52', contested: '#a96d31', occupied: '#a14533',
    }[rights];
    if (layer === 'resources' && (tile.n || post?.kind === 'mine')) tile.overlay = '#a67936';
    if (layer === 'war' && tile.units.length) tile.overlay = tile.units[0].owner === 1 ? '#2d746a' : '#a14533';
    if (layer === 'supply' && (post || tile.units.length)) {
      const supply = post?.supply ?? tileUnit(k)?.supply * 100 / 3;
      tile.overlay = supply > 50 ? '#286951' : '#aa593d';
    }
    if (layer === 'trade' && caravan) tile.overlay = caravan.kind === 'blocked' ? '#a14533' : '#a67936';
    return tile;
  });
  return { season: { number: 1, now: world.tick }, me: { home: house.capital, seat: 1, cities, units }, tiles };
}

function drawMap() {
  chart.focus = selected;
  chart.unit = view === 'unit' ? tileUnit(selected)?.id : null;
  chart.exits = expedition && world.companies[expedition] ? landingTargets(world.companies[expedition]) :
    marching && world.companies[marching] ? moveTargets(world.companies[marching]) :
    attacking && world.companies[attacking] ? attackTargets(world.companies[attacking]).map((unit) => unit.k) : [];
  chart.update(mapSnapshot(), true);
}

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(world)); }
  catch { announce('Браузер закрыл доступ к сохранениям. Не закрывайте вкладку до конца партии.'); }
}

function announce(message = '') {
  $('feedback').textContent = message;
  $('feedback').hidden = !message;
}

function moveTargets(unit) {
  const from = unit.orders.at(-1)?.k ?? unit.k;
  return neighbours(from).filter((k) => navigable(world, unit, k) && !tileUnit(k));
}

function hostile(unit) {
  return unit.hostile || enemyOf(world, actor, unit.house);
}

function attackTargets(unit) {
  return Object.values(world.companies).filter((target) => hostile(target) && house.seen[target.k] &&
    distance(unit.k, target.k) <= (companies[unit.kind].range || 1));
}

function landingTargets(unit) {
  return neighbours(unit.k).filter((k) => house.seen[k] && plotRights(world, k, house) === 'wild' &&
    navigable(world, { kind: 'levy' }, k) && !tileUnit(k));
}

async function pick(k, piece, city = false) {
  if (!valid(k)) return;
  const unit = tileUnit(k);
  if (expedition) {
    const ship = world.companies[expedition];
    if (!ship || !landingTargets(ship).includes(k)) {
      announce('Выберите свободный гекс на побережье.');
      return;
    }
    if (await order({ action: 'expedition', unit: ship.id, k })) go(k, 'city');
    return;
  }
  const active = view === 'unit' && tileUnit(selected);
  if (!attacking && !marching && active?.house === actor && !active.orders.length && attackTargets(active).includes(unit)) {
    attacking = active.id;
  }
  if (attacking) {
    const attacker = world.companies[attacking];
    if (!attacker || !attackTargets(attacker).includes(unit)) {
      announce('Выберите вражескую дружину в пределах досягаемости.');
      return;
    }
    try {
      const forecast = shared ? await request('preview?' + new URLSearchParams({ unit: attacker.id, target: unit.id })) :
        previewBattle(world, actor, attacker.id, unit.id);
      if (!forecast) { announce('Эту дружину сейчас нельзя атаковать.'); return; }
      battle = { target: unit.id, label: companies[unit.kind].label, forecast };
      render();
    } catch (error) {
      announce(error.message);
    }
    return;
  }
  if (marching) {
    const mover = world.companies[marching];
    if (!mover || !moveTargets(mover).includes(k)) {
      announce('Выберите один из отмеченных гексов.');
      return;
    }
    if (await order({ action: 'march', unit: mover.id, k })) {
      marching = null;
      announce('Переход поставлен в очередь.');
      render();
    }
    return;
  }
  material = null;
  showPlotBuilding = false;
  selected = k;
  if ((city || !piece) && world.cities[k]) view = 'city';
  else view = unit ? 'unit' : 'land';
  announce();
  render();
}

function go(k, object) {
  chart.go(k);
  marching = null;
  attacking = null;
  expedition = null;
  battle = null;
  pick(k, object === 'unit', object === 'city');
}

function changeLayer(next) {
  layer = next;
  $('layer').value = next;
}

async function order(command) {
  if (pending) return false;
  pending = true;
  try {
    if (shared) {
      const input = { command, request: crypto.randomUUID(), season: sharedSnapshot.season };
      let snapshot;
      try { snapshot = await request('order', input); }
      catch (error) {
        if (!(error instanceof TypeError)) throw error;
        snapshot = await request('order', input);
      }
      loadShared(snapshot);
    } else {
      kingdomOrder(world, actor, command);
      save();
    }
    announce();
    render();
    return true;
  } catch (error) {
    announce(error.message);
    return false;
  } finally {
    pending = false;
  }
}

function facts(values) {
  return '<dl>' + values.map(([label, amount]) => '<dt>' + esc(label) + '</dt><dd>' + esc(amount) + '</dd>').join('') + '</dl>';
}

function indicator(delta) {
  return delta > 0 ? '+' + display(delta) : display(delta);
}

function bookResources() {
  $('resources').innerHTML = Object.entries(materials).map(([key, label]) => {
    const delta = forecast.production[key] - forecast.consumption[key];
    return `<button data-material="${key}" aria-pressed="${material === key}"><small>${label}</small><b>${display(house.stock[key])}</b><span class="change ${delta >= 0 ? 'positive' : 'negative'}">${indicator(delta)}</span></button>`;
  }).join('');
}

function resourceCard(key) {
  return '<h2>' + materials[key] + '</h2>' + facts([
    ['Запас', display(house.stock[key]) + ' / ' + display(forecast.capacity[key])],
    ['Поступает за ход', display(forecast.production[key])],
    ['Расходуется за ход', display(forecast.consumption[key])],
    ['Изменение за ход', indicator(forecast.production[key] - forecast.consumption[key])],
  ]);
}

const costLabel = (cost) => Object.entries(cost).map(([key, amount]) => materials[key] + ' ' + amount).join(' · ');
function projectButton(action, kind, project, blocked = false) {
  const available = !blocked && canPay(house.stock, project.cost);
  return `<button type="button" class="project" data-order="${action}" data-kind="${kind}" ${available ? '' : 'disabled'}>
    <strong>${project.label}</strong><small>${costLabel(project.cost)}${blocked ? ' · недоступно' : ''}</small></button>`;
}

function construction(city) {
  const queue = city.queue.length ? '<ol>' + city.queue.map((item) =>
    `<li>${esc(item.label)} · ${item.left ? projectTime(city, item, house) + ' ход.' : 'ожидает свободный гекс'}</li>`
  ).join('') + '</ol>' : '<p class="description">Очередь свободна</p>';
  const slots = citySlots(city, house);
  const promotion = cityPromotion(city);
  return '<h3>Очередь</h3>' + queue + '<h3>Здания</h3><div class="actions">' +
    Object.entries(buildings).filter(([kind, project]) =>
      (!project.capitalOnly || city.kind === 'capital') && !city.buildings.includes(kind) &&
      !city.queue.some((item) => item.action === 'build' && item.kind === kind)
    ).map(([kind, project]) => projectButton('build', kind, project,
      !buildingAccess(house, kind) || (!!project.specialty && slots.used >= slots.max))).join('') + '</div>' +
    (promotion ? '<h3>Развитие поселения</h3><p class="description">Длинный дом · жителей ' + city.population + ' / ' +
      promotion.population + '</p>' + projectButton('promote', promotion.type, promotion, !promotion.available) : '');
}

function economy(city) {
  return '<h3>Работники</h3>' + Object.entries(jobs).map(([job, label]) => {
    const n = city.workers[job];
    return `<div class="economy-row"><span>${label}</span>
      <button data-job="${job}" data-delta="-1" aria-label="${label}: убрать работника" ${n ? '' : 'disabled'}>−</button>
      <b>${n}</b><button data-job="${job}" data-delta="1" aria-label="${label}: добавить работника" ${freeWorkers(city) ? '' : 'disabled'}>+</button></div>`;
  }).join('');
}

function recruitment(city) {
  return '<h3>Собрать дружину</h3><div class="actions">' + Object.entries(companies)
    .filter(([, project]) => project.work)
    .map(([kind, project]) => projectButton('recruit', kind, project, (!project.mercenary && freeWorkers(city) < project.people) ||
      (!!project.building && !city.buildings.includes(project.building)))).join('') + '</div>';
}

function automationCard(city) {
  const profile = automationOf(city);
  const checked = (active) => active ? 'checked' : '';
  return `<form class="trade-form" data-city-automation="${city.k}">
    <label>Приоритет<select name="priority">${Object.entries(priorities).map(([key, item]) =>
      `<option value="${key}" ${key === profile.priority ? 'selected' : ''}>${item.label}</option>`).join('')}</select></label>
    <label><input type="checkbox" name="workers" ${checked(profile.workers)}> Назначать свободных работников</label>
    <label>Резерв провизии<input name="reserve" type="number" min="0" max="10000" value="${profile.reserve}" required></label>
    <label>Серебро на автоматические действия за ход<input name="budget" type="number" min="0" max="1000" value="${profile.budget}" required></label>
    <label><input type="checkbox" name="repairs" ${checked(profile.repairs)}> Ремонтировать аванпосты</label>
    <label><input type="checkbox" name="garrison" ${checked(profile.garrison)}> Пополнять гарнизон</label>
    <button class="primary">Сохранить приоритет</button></form>`;
}

let cityTab = 'construction';
function specialization(city) {
  const weights = {};
  const profiles = {
    military: 'Военный центр', trade: 'Торговый центр', sea: 'Торговый порт',
    faith: 'Священный город', craft: 'Ремесленный центр', building: 'Ремесленный центр',
  };
  for (const kind of city.buildings) {
    const key = profiles[buildings[kind]?.specialty];
    if (key) weights[key] = (weights[key] ?? 0) + 1;
  }
  return Object.entries(weights).sort((a, b) => b[1] - a[1])[0]?.[0];
}

function cityCard(city) {
  if (city.house !== actor) {
    const contact = contacts().find((item) => item.id === city.house);
    return '<p class="description">' + (city.occupiedBy === actor ? 'Занят вашей дружиной' : 'Чужое поселение') + '</p><h2>' + esc(city.name) + '</h2>' +
      (contact ? contact.atWar ? '<p>Идёт война</p>' :
        '<button data-action="war" data-target="' + esc(contact.id) + '">Объявить войну</button>' : '');
  }
  if (city.occupiedBy) return '<h2>' + esc(city.name) + '</h2><p class="description">Город оккупирован.</p>';
  const tabs = { construction: ['Стройка', construction], economy: ['Экономика', economy],
    army: ['Набор', recruitment], automation: ['Приоритет', automationCard] };
  const slots = citySlots(city, house);
  const profile = specialization(city);
  const capitalChoice = city.kind === 'city' && world.cities[house.capital]?.occupiedBy
    ? '<button data-action="move-capital">Перенести столицу сюда · серебро 60 · древесина 35</button>' : '';
  return `<p class="description">${settlementTypes[city.kind].label}${profile ? ' · ' + profile : ''}</p><h2>${esc(city.name)}</h2>` +
    facts([['Жители', city.population], ['Свободны', freeWorkers(city)], ['Слоты', slots.used + ' / ' + slots.max]]) +
    capitalChoice +
    '<nav class="objects" aria-label="Управление поселением">' + Object.entries(tabs).map(([key, [label]]) =>
      `<button data-city-tab="${key}" aria-pressed="${key === cityTab}">${label}</button>`).join('') + '</nav>' +
    tabs[cityTab][1](city);
}

function unitCard(unit) {
  const type = companies[unit.kind];
  if (unit.house !== actor) return '<p class="description">' + (hostile(unit) ? 'Противник' : 'Чужая дружина') + '</p><h2>' +
    type.label + '</h2>' + facts([['Численность', unit.people]]);
  const overview = `<h2>${type.label}</h2>` + facts([
    ['Численность', unit.people + ' / ' + unit.maximum], ['Мораль', unit.morale + '%'], ['Снабжение', unit.supply],
  ]);
  if (battle) {
    const range = ([min, max]) => min === max ? display(min) : min + '–' + max;
    return overview + '<h3>Прогноз боя · ' + esc(battle.label) + '</h3>' +
      facts([['Свои потери', range(battle.forecast.attacker)], ['Потери цели', range(battle.forecast.defender)]]) +
      '<ul class="saga">' + battle.forecast.factors.map((factor) => '<li>' + esc(factor.label) + '</li>').join('') + '</ul>' +
      '<div class="actions"><button class="primary" data-action="confirm-attack">Подтвердить атаку</button>' +
      '<button data-action="cancel-target">Отмена</button></div>';
  }
  if (marching || attacking || expedition) return overview + '<p class="description">Выберите отмеченный гекс.</p>' +
    '<button data-action="cancel-target">Отменить выбор</button>';
  const queue = unit.orders.length ? '<h3>В очереди</h3><ol class="saga">' + unit.orders.map((task) =>
    `<li>${{attack:'Атака',march:'Переход',siege:'Осада'}[task.action]} · ${col(task.k)} / ${row(task.k)}</li>`).join('') +
    '</ol>' + (unit.orders.length < 12 && unit.orders.every((task) => task.action === 'march')
      ? '<button data-action="march">Добавить переход</button>' : '') +
      '<button data-action="cancel-orders">Очистить очередь</button>' : '';
  const post = world.outposts[unit.k];
  const city = world.cities[unit.k];
  const hostileCity = city && city.house !== actor && (enemyOf(world, actor, city.house) ||
    contacts().some((contact) => contact.id === city.house && contact.atWar));
  const siege = hostileCity && !city.occupiedBy && unit.supply && unit.people >= 3 && !type.naval
    ? '<button data-action="siege">Начать осаду</button>' : '';
  const landfall = type.naval && progressOf(house).learned.includes('voyages') && unit.supply && unit.people >= 5 && landingTargets(unit).length
    ? '<button data-action="expedition">Высадить экспедицию</button>' : '';
  const raze = post?.occupiedBy === actor && !unit.loot ? '<button data-action="confirm-raze">Разобрать аванпост</button>' : '';
  const demobilize = unit.k === unit.origin && !unit.loot
    ? '<button data-action="demobilize">Распустить дружину</button>' : '';
  const occupation = post && (post.hostile || enemyOf(world, actor, post.house)) && !post.occupiedBy
    ? '<button data-action="occupy">Оккупировать аванпост</button>' : '';
  const raid = post?.occupiedBy === actor && !unit.loot ? '<button data-action="raid">Разграбить</button>' : '';
  const cargo = unit.loot ? '<p class="description">Добыча: ' + costLabel(unit.loot) + ' · доставьте в своё поселение</p>' : '';
  const caravan = tradeState().caravans.find((item) => item.hostile && distance(unit.k, item.k) <= 1);
  const intercept = caravan && !unit.loot ? `<button data-action="intercept" data-id="${caravan.id}">Перехватить караван</button>` : '';
  const actions = unit.orders.length ? '' : '<div class="actions"><button class="primary" data-action="march">Движение</button>' +
    '<button data-action="attack" ' + (attackTargets(unit).length ? '' : 'disabled') + '>Атака</button>' +
    '<button data-action="fortify" ' + (unit.fortified ? 'disabled' : '') + '>Укрепиться</button>' + occupation + raid + intercept + siege + landfall + '</div>';
  const paths = unit.path ? '<p class="description">Специализация · ' + companyPaths[unit.path].label + '</p>' :
    unit.experience >= 4 ? '<h3>Специализация</h3>' + Object.entries(companyPaths).map(([kind, option]) =>
      `<button data-action="company-path" data-kind="${kind}">${option.label}</button><p class="description">${option.detail}</p>`).join('') : '';
  return overview + cargo + actions + queue + '<details id="unit-detail"><summary>Подробности и построение</summary>' +
    facts([['Атака', type.attack], ['Защита', type.defence], ['Опыт', unit.experience], ['Содержание', type.upkeep],
      ['Строй', formations[unit.formation].label], ['Командир', house.heroes?.[unit.commander]?.name || 'Свободно']]) +
    '<div class="actions">' + Object.entries(formations).map(([kind, form]) =>
      `<button data-action="formation" data-kind="${kind}" aria-pressed="${kind === unit.formation}"
      ${form.knowledge && !progressOf(house).learned.includes(form.knowledge) ? 'disabled' : ''}>${form.label}</button>`).join('') +
    '</div>' + paths + (!unit.orders.length ? raze + demobilize : '') + '</details>';
}

let showPlotBuilding = false;
function landCard(k) {
  if (!house.seen[k]) return '<h2>Неизведанная земля</h2><p class="description">Подведите разведчиков, чтобы открыть местность.</p>';
  const deposit = resource(k, world.seed);
  const terrain = ground(k, world.seed);
  const post = world.outposts[k];
  const project = post && outposts[post.kind];
  const work = terrainWork(terrain, deposit);
  const city = ownCities().filter((candidate) => plotPlans(world, house, candidate, k).length)
    .sort((a, b) => distance(a.k, k) - distance(b.k, k) || a.k - b.k)[0];
  const plans = city ? plotPlans(world, house, city, k) : [];
  const roadCity = post?.house === actor ? world.cities[post.city] : world.cities[house.capital];
  const roads = roadCity && roadPlan(world, house, roadCity, k);
  const pending = ownCities().flatMap((place) => place.queue).find((item) => item.plot === k);
  const site = sacredPlace(world, k);
  const heading = project?.label || site || (deposit === 'Iron' ? 'Железное месторождение' : terrainNames[terrain]);
  const profile = post?.specialty && mineProfiles[post.specialty];
  const modified = post?.specialty === 'industry' ? 3 : post?.specialty === 'guard' ? -1 : 0;
  const income = work && (!project || project.yield) ? facts([[post?.specialty === 'industry' ? 'Добыча при двух работниках' : 'Добыча при работнике',
    display((project?.yield ?? work.yield) + modified) + ' · ' +
      materials[post?.specialty === 'export' ? 'silver' : outposts[work.project].material].toLowerCase()]]) : '';
  const specialization = post?.kind === 'mine' && post.house === actor && !post.occupiedBy &&
    progressOf(house).learned.includes('smithcraft') && !profile
    ? '<details><summary>Специализация шахты</summary><p class="description">Древесина 20 · камень 15 · серебро 20</p>' +
      Object.entries(mineProfiles).map(([key, item]) =>
        `<button data-action="specialize-mine" data-kind="${key}">${item.label}</button><p class="description">${item.effect}</p>`).join('') + '</details>' : '';
  return `<p class="description">${rightsNames[plotRights(world, k, house)]} · ${col(k)} / ${row(k)}</p><h2>${heading}</h2>` +
    income + (post?.supply !== undefined ? facts([['Снабжение', post.supply + '%']]) : '') +
    (post?.damaged && post.house === actor && !post.occupiedBy ? '<p class="description">Повреждён · добыча вдвое меньше</p>' +
      `<button data-action="repair-post" ${canPay(house.stock, repairQuote()) ? '' : 'disabled'}>
      Отремонтировать · ${costLabel(repairQuote())}</button>` : '') +
    (profile ? '<p class="description">Профиль · ' + profile.label.toLowerCase() + '</p>' : '') + specialization +
    (roads ? `<div class="actions" data-source="${roadCity.k}">` + projectButton('road', 'road', roads) + '</div>' : '') +
    (pending ? '<p class="description">В очереди · ' + esc(pending.label) + '</p>' : '') +
    (site && questAvailable(world, house, k) ? '<button data-action="sacred-quest">Пройти испытание</button>' : '') +
    (plans.length ? (showPlotBuilding ? `<div class="actions" data-source="${city.k}">` +
        plans.map((kind) => projectButton('develop', kind, outposts[kind] || foundationProject(house))).join('') + '</div>'
      : '<button data-action="plot-build">Строительство</button>') : '');
}

const developmentTabs = { studies: 'Знания', traditions: 'Традиции', title: 'Титул', heroes: 'Герои', saga: 'Сага' };
let developmentTab = 'studies';

function knowledgeList() {
  const progress = progressOf(house);
  return Object.entries(disciplines).map(([path, label]) => {
    const items = Object.entries(knowledge).filter(([, item]) => item.path === path);
    return `<section class="study"><h3>${label} <small>${progress.mastery[path] || 0} / 20</small></h3>` +
      items.map(([kind, item]) => {
        const status = knowledgeStatus(house, kind);
        const queued = progress.studies?.includes(kind);
        const queue = queued ? `<button data-progress="cancel-study" data-kind="${kind}">Снять с очереди</button>` :
          !progress.learned.includes(kind) && !status.available
            ? `<button data-progress="queue-study" data-kind="${kind}" ${(progress.studies?.length ?? 0) >= 5 ||
              progress.learned.length + (progress.studies?.length ?? 0) >= 8 ? 'disabled' : ''}>В очередь</button>` : '';
        return `<div><strong>${item.label}</strong><p class="description">${item.unlock}</p><button data-progress="learn"
          data-kind="${kind}" ${status.available ? '' : 'disabled'}>Изучить · ${item.points}</button>
          ${queue}${status.reason ? '<p class="description">' + esc(status.reason) + '</p>' : ''}</div>`;
      }).join('') + '</section>';
  }).join('');
}

function traditionList() {
  const progress = progressOf(house);
  return Object.entries(traditions).map(([kind, item]) => {
    const chosen = progress.traditions[item.slot] === kind;
    const status = traditionStatus(house, kind);
    return `<section class="study"><h3>${item.label} · ${traditionGroups[item.slot]}</h3>
      <p class="description">${item.effect}</p><button data-progress="tradition" data-kind="${kind}"
      ${status.available ? '' : 'disabled'}>${chosen ? 'Принята' : 'Принять · ' + item.cost}</button>
      ${status.reason && !chosen ? '<p class="description">' + esc(status.reason) + '</p>' : ''}</section>`;
  }).join('');
}

function titleCard() {
  const next = nextTitle(house);
  return `<h3>${titles[house.title].label}</h3><p class="description">${titles[house.title].privilege}</p>` +
    facts([['Ёмкость', forecast.admin.used + ' / ' + forecast.admin.capacity], ['Эффективность', forecast.admin.efficiency + '%']]) +
    (next ? '<h3>Следующий титул · ' + next.label + '</h3>' +
      facts([['Слава', house.accounts.glory + ' / ' + next.glory], ...next.paths.map(({ kind, count, target }) =>
        [exploits[kind], count + ' / ' + target])]) +
      '<p class="description">Нужны слава и любой из указанных путей.</p><button data-progress="title" ' +
      (next.available ? '' : 'disabled') + '>Принять титул</button>' : '') +
    (titles[house.title].capacity >= 48 ? '<h3>Законы</h3>' + Object.entries(laws).map(([key, law]) =>
      `<section class="study"><strong>${law.label}</strong><p class="description">${law.effect}</p>
        <button data-progress="law" data-kind="${key}" ${house.law === key || house.accounts.influence < 10 ? 'disabled' : ''}>
        ${house.law === key ? 'Действует' : 'Принять · 10'}</button></section>`).join('') : '');
}

function heroCard() {
  const ready = titles[house.title].capacity >= 24 && house.accounts.influence >= 6;
  const city = world.cities[selected];
  const unit = tileUnit(selected);
  return '<p class="description">Назначения применяются к дружине или поселению на выбранном гексе.</p>' +
    heroCandidates(house).map((hero) => {
      const active = house.heroes?.[hero.specialty];
      return `<section class="study"><h3>${hero.name}</h3><p class="description">${hero.ability}</p>
        ${active ? '<p>Опыт · ' + active.experience + '</p><div class="actions">' +
          `<button data-hero="command-hero" data-kind="${hero.specialty}" ${unit?.house !== actor ? 'disabled' : ''}>Командир</button>
           <button data-hero="governor-hero" data-kind="${hero.specialty}" ${city?.house !== actor ? 'disabled' : ''}>Наместник</button></div>`
          : `<button data-hero="invite-hero" data-kind="${hero.specialty}" ${!ready ? 'disabled' : ''}>Пригласить · 6 влияния</button>`}</section>`;
    }).join('');
}

function saga() {
  const deeds = progressOf(house).deeds;
  return '<ol class="saga">' + deeds.map((item) => `<li>Ход ${item.tick + 1} · ${esc(item.text)}${item.glory ? ' · +' + item.glory + ' славы' : ''}</li>`).join('') + '</ol>';
}

function seasonResult() {
  const ranking = world.result?.ranking;
  if (!ranking?.length) return '';
  const awards = world.result.awards ?? [];
  return '<h3>Итоги сезона</h3><ol class="saga">' + ranking.map((item) =>
    `<li><strong>${esc(item.name)}</strong> · ${item.glory} славы · ${esc(item.title)}</li>`).join('') + '</ol>' +
    (awards.length ? '<h3>Отличия сезона</h3><ul class="saga">' + awards.map((item) =>
      `<li><strong>${esc(item.title)}</strong> · ${esc(item.names.join(', '))}</li>`).join('') + '</ul>' : '');
}

function development() {
  const tabs = { studies: knowledgeList, traditions: traditionList, title: titleCard, heroes: heroCard, saga };
  return '<h2>Развитие клана</h2>' + seasonResult() + facts(Object.entries(accounts).map(([key, label]) => [label, display(house.accounts[key])])) +
    '<nav class="objects" aria-label="Развитие клана">' + Object.entries(developmentTabs).map(([key, label]) =>
      `<button data-development-tab="${key}" aria-pressed="${developmentTab === key}">${label}</button>`).join('') + '</nav>' +
    (developmentTab === 'studies' && progressOf(house).studies?.length ?
      '<h3>Очередь знаний</h3><ol class="saga">' + progressOf(house).studies.map((key) => '<li>' + esc(knowledge[key].label) + '</li>').join('') + '</ol>' : '') +
    tabs[developmentTab]();
}

let commerceTab = 'market';
function contacts() {
  if (shared) return sharedSnapshot.contacts;
  return Object.values(world.houses).filter((other) => other.id !== actor &&
    (house.seen[other.capital] || enemyOf(world, actor, other.id) || pactWith(world, actor, other.id))).map((other) => ({
    id: other.id, name: world.cities[other.capital].name, atWar: enemyOf(world, actor, other.id),
    truce: world.truces?.[[actor, other.id].sort().join('/')] ?? null,
    pact: pactWith(world, actor, other.id),
    occupied: Object.values(world.outposts).filter((post) => post.house === other.id && post.occupiedBy === actor),
  }));
}

const offerMaterials = Object.entries(materials).filter(([key]) => key !== 'silver');
const materialOptions = (values) => values.map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
const tradeState = () => shared ? sharedSnapshot.trade : marketView(world, actor, (k) => visibleTo(world, house, k));

function marketCard(trade) {
  const prices = Object.entries(trade.prices).map(([key, value]) => [materials[key], display(value) + ' серебра']);
  const entries = trade.offers.map((offer) =>
    `<li><strong>${materials[offer.material]} · ${offer.amount}</strong><p class="description">${esc(offer.seller)} · ${offer.price} серебра</p>
    ${offer.own || trade.open ? `<button data-market="${offer.own ? 'withdraw-offer' : 'buy'}" data-id="${offer.id}">${offer.own ? 'Снять' : 'Купить'}</button>` : ''}</li>`
  );
  const offers = entries.length ? '<ul class="trade-list">' + entries.join('') + '</ul>' :
    '<p class="description">На рынке пока нет предложений.</p>';
  return (prices.length ? '<h3>Последние цены за единицу</h3>' + facts(prices) : '') + offers +
    (trade.open ? '<h3>Продать ресурсы</h3><form class="trade-form" data-market-form="sell">' +
      '<label>Ресурс<select name="material">' + materialOptions(offerMaterials) + '</select></label>' +
      '<label>Количество<input name="amount" type="number" value="10" min="1" max="500" required></label>' +
      '<label>Цена в серебре<input name="price" type="number" value="30" min="1" max="10000" required></label>' +
      '<button class="primary">Выставить на рынок</button></form>' :
      '<p class="description">Откройте купеческое дело и постройте рынок, чтобы торговать.</p>');
}

const dealStates = { offered: 'Предложен', waiting: 'Ожидает ресурсов или доставки', travel: 'Караван в пути',
  blocked: 'Маршрут заблокирован', intercepted: 'Караван перехвачен' };
function contractsCard(trade) {
  const known = contacts();
  const entries = trade.contracts.map((deal) => {
    const partner = known.find((contact) => contact.id === (deal.mine ? deal.buyer : deal.seller));
    const accept = deal.state === 'offered' && !deal.mine
      ? `<button data-market="accept-deal" data-id="${deal.id}">Принять</button>` : '';
    return `<li><strong>${esc(partner?.name || 'Другой дом')}</strong><p>${dealStates[deal.state]}</p>
      <p class="description">${deal.amount} · ${materials[deal.material]} ⇄ ${deal.receiving} · ${materials[deal.wanted]}</p>
      <div class="actions">${accept}<button data-market="cancel-deal" data-id="${deal.id}">Закрыть договор</button></div></li>`;
  });
  const potential = known.filter((item) => !item.atWar);
  const list = entries.length ? '<ul class="trade-list">' + entries.join('') + '</ul>' : '<p class="description">Нет текущих договоров.</p>';
  if (!trade.open || !potential.length) return list + '<p class="description">Для прямого обмена нужны рынок и контакт с мирным домом.</p>';
  return list + '<form class="trade-form" data-market-form="offer-deal"><label>Партнёр<select name="buyer">' +
    potential.map(({ id, name }) => `<option value="${esc(id)}">${esc(name)}</option>`).join('') + '</select></label>' +
    '<label>Предлагаем<select name="material">' + materialOptions(offerMaterials) + '</select></label>' +
    '<label>Количество<input name="amount" type="number" value="10" min="1" max="500" required></label>' +
    '<label>Получаем<select name="wanted">' + materialOptions(Object.entries(materials).reverse()) + '</select></label>' +
    '<label>Количество<input name="receiving" type="number" value="20" min="1" max="500" required></label>' +
    '<label><input name="recurring" type="checkbox" ' + (progressOf(house).learned.includes('treaties') ? '' : 'disabled') + '> Регулярный маршрут</label>' +
    '<button class="primary">Предложить обмен</button></form>';
}

function diplomacyCard() {
  const known = contacts();
  if (!known.length) return '<p class="description">Разведайте чужие земли, чтобы познакомиться с соседями.</p>';
  return '<ul class="trade-list">' + known.map((contact) => {
    const action = !contact.atWar ? 'war' : contact.truce && contact.truce !== actor ? 'accept-truce' : 'offer-truce';
    const labels = { war: 'Объявить войну', 'accept-truce': 'Принять перемирие', 'offer-truce': 'Предложить перемирие' };
    const pact = contact.pact;
    const options = pact ? `<button data-pact="end-pact" data-target="${esc(contact.id)}">Прекратить соглашение</button>
      ${pact.to === actor && !pact.accepted ? `<button data-pact="accept-pact" data-target="${esc(contact.id)}">Принять соглашение</button>` : ''}`
      : !contact.atWar && titles[house.title].capacity >= 36
        ? `<button data-pact="offer-pact" data-target="${esc(contact.id)}" data-kind="alliance">Предложить союз</button>
          <button data-pact="offer-pact" data-target="${esc(contact.id)}" data-kind="vassal">Предложить вассальный договор</button>` : '';
    const terms = contact.occupied?.map((post) =>
      `<button data-pact="offer-pact" data-target="${esc(contact.id)}" data-kind="annex" data-plot="${post.k}">
        Предложить передачу · ${outposts[post.kind].label}</button>`).join('') ?? '';
    return `<li><strong>${esc(contact.name)}</strong><p class="description">${contact.atWar ? 'Война' : 'Мир'}</p>
      <button data-action="${action}" data-target="${esc(contact.id)}" ${contact.truce === actor ? 'disabled' : ''}>
      ${contact.truce === actor ? 'Предложение отправлено' : labels[action]}</button>${options}${terms}</li>`;
  }).join('') + '</ul>';
}

function commerceCard() {
  const trade = tradeState();
  const tabs = { market: 'Рынок', contracts: 'Договоры', diplomacy: 'Дипломатия' };
  return '<h2>Торговля и договоры</h2><nav class="objects" aria-label="Торговля и договоры">' +
    Object.entries(tabs).map(([key, label]) =>
      `<button data-commerce-tab="${key}" aria-pressed="${commerceTab === key}">${label}</button>`).join('') + '</nav>' +
    (commerceTab === 'market' ? marketCard(trade) : commerceTab === 'contracts' ? contractsCard(trade) : diplomacyCard());
}

function pantheonCard() {
  const pantheon = pantheonOf(house);
  const active = Object.keys(gods).filter((kind) => blessing(world, house, kind)).length;
  const offer = (kind, god) => {
    const current = blessing(world, house, kind);
    const target = god.target === 'company' ? tileUnit(selected) : null;
    const hint = ritualStatus(world, house, kind) ||
      (god.target === 'company' && target?.house !== actor ? 'Выберите на карте свою дружину.' : '');
    return `<section class="study"><h3>${god.label} <small>${pantheon.regard[kind] ?? 0} / 100</small></h3>
      <p class="description">${god.effect}</p>
      ${current ? '<p>Действует · ' + (current.until - world.tick) + ' ход.</p>' : ''}
      <button data-ritual="${kind}" ${hint || world.result ? 'disabled' : ''}>${god.rite}</button>
      <small>${materials[god.material]} ${god.amount} · благосклонность ${god.favour}</small>
      ${hint ? '<p class="description">' + esc(hint) + '</p>' : ''}</section>`;
  };
  return '<h2>Пантеон</h2>' + facts([['Благосклонность', house.accounts.favour], ['Действуют', active + ' / 3']]) +
    Object.entries(gods).map(([key, god]) => offer(key, god)).join('');
}

function kingdomCard() {
  const cities = ownCities();
  const posts = Object.values(world.outposts).filter((post) => post.house === actor);
  return '<h2>Королевство</h2>' + facts([
    ['Поселения', cities.length], ['Аванпосты', posts.length],
    ['Жители', cities.reduce((sum, city) => sum + city.population, 0)],
    ['Управление', forecast.admin.used + ' / ' + forecast.admin.capacity],
  ]) + '<ul class="trade-list">' + cities.map((city) =>
    `<li><strong>${esc(city.name)}</strong><p class="description">${settlementTypes[city.kind].label} ·
    ${city.queue.length ? esc(city.queue[0].label) : 'свободная очередь'}</p><button data-locate="${city.k}" data-object="city">Открыть</button></li>`
  ).join('') + posts.map((post) =>
    `<li><strong>${outposts[post.kind].label}</strong><p class="description">Снабжение ${post.supply}%</p>
    <button data-locate="${post.k}" data-object="land">На карте</button></li>`
  ).join('') + '</ul>';
}

function armyCard() {
  const units = ownUnits().filter((unit) => armyFilter === 'all' || !unit.orders.length);
  return '<h2>Армия</h2><nav class="objects" aria-label="Список дружин">' +
    Object.entries({ all: 'Все', idle: 'Без приказов' }).map(([key, label]) =>
      `<button data-army-filter="${key}" aria-pressed="${armyFilter === key}">${label}</button>`).join('') +
    '</nav><ul class="trade-list">' + units.map((unit) =>
      `<li><strong>${companies[unit.kind].label}</strong><p class="description">${unit.people} воинов ·
      ${unit.orders.length ? 'приказ в очереди' : 'свободна'}</p><button data-locate="${unit.k}" data-object="unit">К дружине</button></li>`
    ).join('') + '</ul>' + (!units.length ? '<p class="description">Список пуст.</p>' : '');
}

function selectionCard() {
  if (material) return resourceCard(material);
  if (view === 'development') return development();
  if (view === 'commerce') return commerceCard();
  if (view === 'pantheon') return pantheonCard();
  if (view === 'kingdom') return kingdomCard();
  if (view === 'army') return armyCard();
  const unit = tileUnit(selected);
  const city = world.cities[selected];
  let picker = '';
  if (city || unit) {
    const labels = [['land', 'Земля'], ...(city ? [['city', 'Поселение']] : []), ...(unit ? [['unit', 'Дружина']] : [])];
    picker = '<nav class="objects" aria-label="Объекты на гексе">' + labels.map(([key, label]) =>
      `<button data-view="${key}" aria-pressed="${view === key}">${label}</button>`).join('') + '</nav>';
  }
  if (view === 'city' && city) return picker + cityCard(city);
  if (view === 'unit' && unit) return picker + unitCard(unit);
  return picker + landCard(selected);
}

function render() {
  forecast = shared ? sharedSnapshot.forecast : resourceForecast(world, house);
  bookResources();
  $('season').textContent = world.result ? 'Сезон завершён' :
    forecast.season.label + ' · ход ' + (world.tick + 1) + (world.chapter ? ' · ' + world.chapter : '');
  if (world.result) {
    $('advance').disabled = true;
    $('advance').textContent = 'Сезон завершён';
  }
  $('selection').innerHTML = selectionCard();
  renderPractice();
  drawMap();
}

function renderPractice() {
  const guide = $('practice-guide');
  guide.hidden = shared || practiceHidden || !!world.result;
  if (guide.hidden) return;
  const iron = Object.keys(house.seen).map(Number).find((key) => resource(key, world.seed) === 'Iron');
  const mine = Object.values(world.outposts).some((post) => post.house === actor && post.kind === 'mine');
  const queued = ownCities().some((city) => city.queue.some((project) => project.kind === 'mine'));
  const learned = progressOf(house).learned.length > 0;
  let task;
  if (queued) {
    task = 'Шахта строится. Продвиньте время кнопкой «Следующий ход».';
    practiceAction = null;
  } else if (!mine && iron !== undefined) {
    task = 'Выберите железное месторождение и постройте шахту.';
    practiceAction = () => go(iron, 'land');
  } else if (!learned) {
    task = 'Откройте первое знание. Кузнечное дело учитывает построенную шахту.';
    practiceAction = () => openPane('development');
  } else if (!progressOf(house).practice.companies) {
    task = 'Зайдите в столицу и освободите жителей в экономике, чтобы собрать ополчение.';
    practiceAction = () => go(house.capital, 'city');
  } else {
    task = 'До конца сезона развивайте клан. За достижения начисляется слава, записи видны в саге.';
    practiceAction = () => { developmentTab = 'saga'; openPane('development'); };
  }
  $('practice-task').textContent = task;
  $('practice-action').hidden = !practiceAction;
}

$('practice-action').onclick = () => practiceAction?.();
$('practice-dismiss').onclick = () => {
  practiceHidden = true;
  try { localStorage.setItem('asgard.kingdom.hide-guide', '1'); } catch {}
  renderPractice();
};

$('selection').onclick = async ({ target }) => {
  const button = target.closest('button');
  if (!button || (button.form && button.type === 'submit')) return;
  const { action, cityTab: tab, view: object, order: type, kind, job, delta, progress, developmentTab: subview,
    market: marketAction, commerceTab: tradeTab, ritual, locate, armyFilter: filter, hero, pact } = button.dataset;
  if (hero) {
    await order({ action: hero, kind, city: selected, unit: tileUnit(selected)?.id });
    return;
  }
  if (pact) {
    await order({ action: pact, kind, target: button.dataset.target, k: Number(button.dataset.plot) });
    return;
  }
  if (locate !== undefined) {
    go(Number(locate), button.dataset.object);
    return;
  }
  if (ritual) {
    await order({ action: 'ritual', kind: ritual, k: selected, unit: tileUnit(selected)?.id });
    return;
  }
  if (marketAction) {
    await order({ action: marketAction, id: button.dataset.id });
    return;
  }
  if (progress) {
    await order({ action: progress, kind });
    return;
  }
  if (type) {
    const source = button.closest('[data-source]');
    if (await order({ action: type, city: source ? Number(source.dataset.source) : selected, kind, k: selected })) {
      announce();
      $('season').textContent += ' · приказ принят';
    }
    return;
  }
  if (job) {
    await order({ action: 'workers', city: selected, job, count: world.cities[selected].workers[job] + Number(delta) });
    const same = $('selection').querySelector(`[data-job="${job}"][data-delta="${delta}"]:not(:disabled)`);
    same?.focus({ preventScroll: true });
    return;
  }
  if (tab) cityTab = tab;
  if (subview) developmentTab = subview;
  if (tradeTab) commerceTab = tradeTab;
  if (filter) armyFilter = filter;
  if (object) { view = object; marching = null; attacking = null; expedition = null; battle = null; showPlotBuilding = false; }
  if (action === 'march') marching = tileUnit(selected).id;
  if (action === 'attack') attacking = tileUnit(selected).id;
  if (action === 'expedition') expedition = tileUnit(selected).id;
  if (action === 'cancel-target') { marching = null; attacking = null; expedition = null; battle = null; }
  if (action === 'confirm-attack' && battle) {
    if (await order({ action: 'attack', unit: attacking, target: battle.target })) {
      battle = null;
      attacking = null;
      render();
    }
    return;
  }
  if (['war', 'offer-truce', 'accept-truce'].includes(action)) {
    await order({ action, target: button.dataset.target });
    return;
  }
  if (action === 'sacred-quest') {
    await order({ action, k: selected });
    return;
  }
  if (action === 'specialize-mine') {
    await order({ action, k: selected, kind });
    return;
  }
  if (action === 'repair-post') {
    await order({ action, k: selected });
    return;
  }
  if (action === 'move-capital') {
    await order({ action, city: selected });
    return;
  }
  if (action === 'intercept') {
    await order({ action, unit: tileUnit(selected).id, id: button.dataset.id });
    return;
  }
  if (action === 'confirm-raze') {
    button.textContent = 'Подтвердить разбор · древесина 20 · серебро 20';
    button.dataset.action = 'raze-outpost';
    return;
  }
  if (['occupy', 'raid', 'fortify', 'cancel-orders', 'formation', 'siege', 'demobilize', 'raze-outpost', 'company-path'].includes(action)) {
    await order({ action, kind, unit: tileUnit(selected).id });
    if (['formation', 'company-path'].includes(action) && $('unit-detail')) $('unit-detail').open = true;
    return;
  }
  if (action === 'plot-build') { showPlotBuilding = true; changeLayer('resources'); }
  announce();
  render();
  if (tab || object) $('selection').querySelector(tab ? `[data-city-tab="${tab}"]` : `[data-view="${object}"]`)?.focus({ preventScroll: true });
  if (subview) $('selection').querySelector(`[data-development-tab="${subview}"]`)?.focus({ preventScroll: true });
  if (tradeTab) $('selection').querySelector(`[data-commerce-tab="${tradeTab}"]`)?.focus({ preventScroll: true });
  if (action === 'plot-build') $('selection').querySelector('.project:not(:disabled)')?.focus({ preventScroll: true });
};
$('selection').onsubmit = async (event) => {
  const form = event.target;
  if (form.dataset.cityAutomation) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (await order({ action: 'automation', city: Number(form.dataset.cityAutomation), priority: data.priority,
      reserve: Number(data.reserve), budget: Number(data.budget), workers: data.workers === 'on',
      repairs: data.repairs === 'on', garrison: data.garrison === 'on' })) $('season').textContent += ' · приоритет сохранён';
    return;
  }
  if (!form.dataset.marketForm) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const command = { action: form.dataset.marketForm, material: data.material, amount: Number(data.amount) };
  if (command.action === 'sell') command.price = Number(data.price);
  else Object.assign(command, { buyer: data.buyer, wanted: data.wanted, receiving: Number(data.receiving),
    recurring: data.recurring === 'on' });
  await order(command);
};

$('resources').onclick = ({ target }) => {
  const button = target.closest('[data-material]');
  if (!button) return;
  material = material === button.dataset.material ? null : button.dataset.material;
  marching = null;
  attacking = null;
  expedition = null;
  battle = null;
  render();
  $('resources').querySelector(`[data-material="${button.dataset.material}"]`).focus({ preventScroll: true });
};
$('capital').onclick = () => go(house.capital, 'city');
function openPane(next, tab) {
  material = null;
  marching = null;
  attacking = null;
  expedition = null;
  battle = null;
  view = next;
  if (tab) commerceTab = tab;
  document.querySelector('.kingdom-nav').classList.remove('expanded');
  $('more-nav').setAttribute('aria-expanded', 'false');
  document.querySelector('.kingdom-desk').dataset.size = 'half';
  render();
}

$('development').onclick = () => openPane('development');
$('commerce').onclick = () => openPane('commerce', 'market');
$('diplomacy-nav').onclick = () => openPane('commerce', 'diplomacy');
$('pantheon').onclick = () => openPane('pantheon');
$('kingdom-nav').onclick = () => openPane('kingdom');
$('army-nav').onclick = () => openPane('army');
$('map-nav').onclick = () => openPane(world.cities[selected] ? 'city' : tileUnit(selected) ? 'unit' : 'land');
$('more-nav').onclick = () => {
  const open = document.querySelector('.kingdom-nav').classList.toggle('expanded');
  $('more-nav').setAttribute('aria-expanded', open);
};
$('collapse-nav').onclick = () => {
  const collapsed = document.querySelector('.kingdom-nav').classList.toggle('rail');
  $('collapse-nav').textContent = collapsed ? '›' : '‹';
  $('collapse-nav').setAttribute('aria-label', collapsed ? 'Развернуть навигацию' : 'Свернуть навигацию');
  $('collapse-nav').setAttribute('aria-expanded', !collapsed);
};
document.querySelector('.desk-sizes').onclick = ({ target }) => {
  const next = target.closest('button');
  if (!next) return;
  document.querySelector('.kingdom-desk').dataset.size = next.dataset.size;
  for (const button of document.querySelectorAll('.desk-sizes button'))
    button.setAttribute('aria-pressed', button === next);
};
document.addEventListener('keydown', (event) => {
  if (!chart || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, select, textarea, [contenteditable]') ||
      $('journal').open) return;
  const shortcuts = { KeyM: 'map-nav', KeyC: 'kingdom-nav', KeyE: 'commerce', KeyA: 'army-nav',
    KeyD: 'diplomacy-nav', KeyK: 'development', KeyG: 'pantheon' };
  const item = shortcuts[event.code];
  if (item) { event.preventDefault(); $(item).click(); }
});
$('zoom-in').onclick = () => chart.zoom(1.2);
$('zoom-out').onclick = () => chart.zoom(1 / 1.2);
$('layer').onchange = (event) => { changeLayer(event.target.value); drawMap(); };
$('events').onclick = () => {
  const recent = new Map();
  for (const event of house.events) {
    const key = event.kind + '/' + event.text;
    const prior = recent.get(key);
    if (prior) prior.count++;
    else recent.set(key, { ...event, count: 1 });
  }
  const changes = forecast.production.provisions - forecast.consumption.provisions;
  const shortage = changes < 0 && house.stock.provisions < -changes * 4
    ? '<li><strong>Требует внимания</strong> · запасов провизии меньше чем на четыре хода.</li>' : '';
  $('event-list').innerHTML = shortage + [...recent.values()].map((item) =>
    `<li>Ход ${item.tick + 1} · ${esc(item.text)}${item.count > 1 ? ' · ×' + item.count : ''}</li>`).join('');
  $('journal').showModal();
};
$('advance').onclick = () => {
  const followed = view === 'unit' ? tileUnit(selected) : null;
  kingdomTick(world);
  if (world.result) { view = 'development'; developmentTab = 'saga'; material = null; }
  if (followed && followed.k !== selected) chart.go(selected = followed.k);
  save();
  announce();
  render();
};
if (chart) render();
if (shared && chart) setInterval(async () => {
  if (pending || document.hidden || document.activeElement?.matches('input, select, textarea')) return;
  try {
    let snapshot;
    try { snapshot = await request('state'); }
    catch (error) {
      if (Date.now() >= sharedSnapshot.nextSeason) {
        snapshot = await request('session', {});
        selected = snapshot.house.capital;
        chart.go(selected);
      } else throw error;
    }
    if (pending || snapshot.revision <= sharedSnapshot.revision) return;
    const followed = view === 'unit' ? tileUnit(selected)?.id : null;
    loadShared(snapshot);
    if (followed && world.companies[followed]) chart.go(selected = world.companies[followed].k);
    render();
  } catch {
    // Keep the last confirmed state while the connection recovers.
  }
}, 5000);
