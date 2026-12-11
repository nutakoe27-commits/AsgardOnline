import { Chart } from './league-board.mjs';
import { around, col, distance, ground, neighbours, resource, row, valid, water } from './league-map.mjs';
import { esc } from './league-council.mjs';
import {
  buildings, canPay, constructionPower, freeWorkers, jobs, materials, outposts, terrainWork,
} from './kingdom-economy.mjs';
import {
  cityPromotion, citySlots, companies, foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, plotPlans,
  plotRights, resourceForecast, settlementProject, settlementTypes,
} from './kingdom-engine.mjs';

const $ = (id) => document.getElementById(id);
const storageKey = 'asgard.kingdom.training.1';
const shared = location.protocol !== 'file:' && new URLSearchParams(location.search).get('mode') === 'shared';
let actor = 'raven';
const terrainNames = {
  Grassland: 'Луга', Plains: 'Равнина', Forest: 'Лес', Hill: 'Холм',
  Mountain: 'Горы', Coast: 'Побережье', Ocean: 'Море', Desert: 'Пустошь',
};
const rightsNames = { influence: 'Зона влияния', owned: 'Освоенная земля', foreign: 'Чужая земля',
  contested: 'Спорная земля', wild: 'Дикие земли' };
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
    world = newKingdomWorld();
    foundHouse(world, actor, 1, 'Храфнхейм');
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
let forecast;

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
    item[key], item.foreign ? { ...item, house: 'foreign' } : item,
  ]));
  sharedSnapshot = snapshot;
  house = snapshot.house;
  actor = house.id;
  world = { seed: snapshot.seed, tick: snapshot.tick,
    cities: objects(snapshot.cities, 'k'), companies: objects(snapshot.companies, 'id'), outposts: objects(snapshot.outposts, 'k') };
}

function mapSnapshot() {
  const cities = ownCities().map((city) => ({ k: city.k, capital: city.kind === 'capital' }));
  const units = Object.values(world.companies).map((unit) => ({ id: unit.id, k: unit.k, owner: unit.foreign ? 2 : 1,
    type: companies[unit.kind].art, hp: unit.foreign ? 100 : 100 * unit.people / unit.maximum }));
  const explored = Object.keys(house.seen).map(Number);
  const horizon = new Set(explored.flatMap((k) => around(k)));
  const tiles = [...horizon].map((k) => {
    const tile = { k, g: ground(k, world.seed), v: !!house.seen[k] };
    if (!tile.v) return tile;
    const city = world.cities[k];
    const post = world.outposts[k];
    const deposit = resource(k, world.seed);
    if (!post && usefulDeposits.has(deposit)) tile.n = deposit;
    if (post) tile.work = { improvement: outposts[post.kind].art };
    if (city) tile.c = { owner: city.foreign ? 2 : 1, name: city.name, pop: city.population };
    if (plotRights(world, k, house) === 'owned') tile.owner = 1;
    tile.units = units.filter((unit) => unit.k === k);
    return tile;
  });
  return { season: { number: 1, now: world.tick }, me: { home: house.capital, seat: 1, cities, units }, tiles };
}

function drawMap() {
  chart.focus = selected;
  chart.unit = view === 'unit' ? tileUnit(selected)?.id : null;
  chart.exits = marching ? moveTargets(world.companies[marching]) : [];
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
  return neighbours(unit.k).filter((k) => {
    const terrain = ground(k, world.seed);
    return !water(terrain) && terrain !== 'Mountain' && !tileUnit(k);
  });
}

async function pick(k, piece, city = false) {
  if (!valid(k)) return;
  const unit = tileUnit(k);
  if (marching) {
    const mover = world.companies[marching];
    if (!moveTargets(mover).includes(k)) {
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
  pick(k, object === 'unit', object === 'city');
}

async function order(command) {
  if (pending) return false;
  pending = true;
  try {
    if (shared) {
      const input = { command, request: crypto.randomUUID() };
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
    `<li>${esc(item.label)} · ${item.left ? Math.ceil(item.left / constructionPower(city)) + ' ход.' : 'ожидает свободный гекс'}</li>`
  ).join('') + '</ol>' : '<p class="description">Очередь свободна</p>';
  const slots = citySlots(city);
  const promotion = cityPromotion(city);
  return '<h3>Очередь</h3>' + queue + '<h3>Здания</h3><div class="actions">' +
    Object.entries(buildings).filter(([kind, project]) =>
      (!project.capitalOnly || city.kind === 'capital') && !city.buildings.includes(kind) &&
      !city.queue.some((item) => item.action === 'build' && item.kind === kind)
    ).map(([kind, project]) => projectButton('build', kind, project, !!project.specialty && slots.used >= slots.max)).join('') + '</div>' +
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
    .map(([kind, project]) => projectButton('recruit', kind, project, freeWorkers(city) < project.people ||
      (!!project.building && !city.buildings.includes(project.building)))).join('') + '</div>';
}

let cityTab = 'construction';
function cityCard(city) {
  if (city.foreign) return '<p class="description">Чужое поселение</p><h2>' + esc(city.name) + '</h2>';
  const tabs = { construction: ['Стройка', construction], economy: ['Экономика', economy], army: ['Набор', recruitment] };
  const slots = citySlots(city);
  return `<p class="description">${settlementTypes[city.kind].label}</p><h2>${esc(city.name)}</h2>` +
    facts([['Жители', city.population], ['Свободны', freeWorkers(city)], ['Слоты', slots.used + ' / ' + slots.max]]) +
    '<nav class="objects" aria-label="Управление поселением">' + Object.entries(tabs).map(([key, [label]]) =>
      `<button data-city-tab="${key}" aria-pressed="${key === cityTab}">${label}</button>`).join('') + '</nav>' +
    tabs[cityTab][1](city);
}

function unitCard(unit) {
  const type = companies[unit.kind];
  if (unit.foreign) return '<p class="description">Чужая дружина</p><h2>' + type.label + '</h2>' + facts([['Численность', unit.people]]);
  return `<h2>${type.label}</h2>` + facts([
    ['Численность', unit.people + ' / ' + unit.maximum], ['Мораль', unit.morale + '%'], ['Снабжение', unit.supply],
  ]) + (marching
    ? '<p class="description">Выберите отмеченный гекс.</p><button data-action="cancel-march">Отменить выбор</button>'
    : unit.orders.length ? '<p class="description">Переход в очереди · выполнится в следующий ход</p>'
      : '<button class="primary" data-action="march">Движение</button>');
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
  const pending = ownCities().flatMap((place) => place.queue).find((item) => item.plot === k);
  const heading = project?.label || (deposit === 'Iron' ? 'Железное месторождение' : terrainNames[terrain]);
  const income = work ? facts([['Добыча при работнике', display(project?.yield ?? work.yield) + ' · ' +
      materials[outposts[work.project].material].toLowerCase()]]) : '';
  return `<p class="description">${rightsNames[plotRights(world, k, house)]} · ${col(k)} / ${row(k)}</p><h2>${heading}</h2>` +
    income + (pending ? '<p class="description">В очереди · ' + esc(pending.label) + '</p>' : '') +
    (plans.length ? (showPlotBuilding ? `<div class="actions" data-source="${city.k}">` +
        plans.map((kind) => projectButton('develop', kind, outposts[kind] || settlementProject)).join('') + '</div>'
      : '<button data-action="plot-build">Строительство</button>') : '');
}

function selectionCard() {
  if (material) return resourceCard(material);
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
  $('season').textContent = sharedSnapshot?.finished ? 'Сезон завершён' : forecast.season.label + ' · ход ' + (world.tick + 1);
  $('selection').innerHTML = selectionCard();
  drawMap();
}

$('selection').onclick = async ({ target }) => {
  const button = target.closest('button');
  if (!button) return;
  const { action, cityTab: tab, view: object, order: type, kind, job, delta } = button.dataset;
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
  if (object) { view = object; marching = null; showPlotBuilding = false; }
  if (action === 'march') marching = tileUnit(selected).id;
  if (action === 'cancel-march') marching = null;
  if (action === 'plot-build') showPlotBuilding = true;
  announce();
  render();
  if (tab || object) $('selection').querySelector(tab ? `[data-city-tab="${tab}"]` : `[data-view="${object}"]`)?.focus({ preventScroll: true });
  if (action === 'plot-build') $('selection').querySelector('.project:not(:disabled)')?.focus({ preventScroll: true });
};

$('resources').onclick = ({ target }) => {
  const button = target.closest('[data-material]');
  if (!button) return;
  material = material === button.dataset.material ? null : button.dataset.material;
  marching = null;
  render();
  $('resources').querySelector(`[data-material="${button.dataset.material}"]`).focus({ preventScroll: true });
};
$('capital').onclick = () => go(house.capital, 'city');
$('companies').onclick = () => {
  const units = ownUnits();
  const position = units.findIndex((unit) => unit.k === selected && view === 'unit');
  if (units.length) go(units[(position + 1) % units.length].k, 'unit');
};
$('mine-location').onclick = () => {
  const k = Object.keys(house.seen).map(Number).find((key) => resource(key, world.seed) === 'Iron');
  if (k !== undefined) go(k, 'land');
};
$('zoom-in').onclick = () => chart.zoom(1.2);
$('zoom-out').onclick = () => chart.zoom(1 / 1.2);
$('events').onclick = () => {
  $('event-list').innerHTML = house.events.map((event) => `<li>Ход ${event.tick + 1} · ${esc(event.text)}</li>`).join('');
  $('journal').showModal();
};
$('advance').onclick = () => {
  const followed = view === 'unit' ? tileUnit(selected) : null;
  kingdomTick(world);
  if (followed && followed.k !== selected) chart.go(selected = followed.k);
  save();
  announce();
  render();
};
if (chart) render();
if (shared && chart) setInterval(async () => {
  if (pending || document.hidden) return;
  try {
    const snapshot = await request('state');
    if (pending || snapshot.tick === world.tick) return;
    const followed = view === 'unit' ? tileUnit(selected)?.id : null;
    loadShared(snapshot);
    if (followed && world.companies[followed]) chart.go(selected = world.companies[followed].k);
    render();
  } catch {
    // Keep the last confirmed state while the connection recovers.
  }
}, 5000);
