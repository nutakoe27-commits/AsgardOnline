import { Chart } from './league-board.mjs';
import { around, col, distance, HOUR, MAX_WAYPOINTS, neighbours, river, row, STEP, valid, water } from './league-map.mjs';
import { ground, resource } from './kingdom-map.mjs';
import { artClass } from './map-art.mjs';
import { esc } from './league-council.mjs';
import {
  accounts, buildings, canPay, freeWorkers, jobs, materials, outposts, outpostProfiles, profileCost, profileKnowledge, terrainWork,
} from './kingdom-economy.mjs';
import {
  buildingPrerequisite, cityProjectHold, cityProjectRefund, cityPromotion, citySlots, companies, enemyOf, kingdomMarch,
  kingdomOrder, kingdomTick, newKingdomTraining, foundationProject, hasRecruitmentDock, navigable, plotPlans, plotRights,
  previewBattle, projectTime, recruitmentIssue, recruitmentProject, resourceForecast, roadPlan,
  settlementTypes, supplyReserve, visibleTo,
} from './kingdom-engine.mjs';
import {
  canSignTradeRoutes, knowledge, knows, masterySpecializations, masteryStatus, progressOf, titles,
} from './kingdom-progress.mjs';
import { heroCollection, sagaTimeline, titleLadder, traditionChoices } from './kingdom-development.mjs';
import { companyPaths, formations } from './kingdom-war.mjs';
import { marketView } from './kingdom-trade.mjs';
import { blessing, divineSight, gods, pantheonOf, questAvailable, questStatus, ritualStatus, sacredPlace } from './kingdom-season.mjs';
import { automationOf, priorities, repairQuote } from './kingdom-automation.mjs';
import { laws, pactWith, warAim } from './kingdom-pacts.mjs';
import { KingdomClient } from './kingdom-client.mjs';
import { marchOptions, marchPulses } from './kingdom-route.mjs';
import { installKingdomHints } from './kingdom-hints.mjs';
import { bindKnowledge, chooseKnowledge, newKnowledgeView, renderKnowledge } from './kingdom-knowledge.mjs';
import { matchPolicy, matchTile } from './kingdom-match.mjs';
import { lobbyOptions } from './lobby-rules.mjs';
import { lessonFrom, lessonObjective, newKingdomLesson } from './live-lobby-training.mjs';
import { accountPreferences, applyCosmetics, deviceChanges, deviceSettings, mapShortcuts, permittedNotification, supportedLocale } from './lobby-preferences.mjs';
import { beginSoundAction, sound } from './game-audio.mjs';

const $ = (id) => document.getElementById(id);
const developmentWorkspace = $('development-workspace');
const navigation = new URLSearchParams(location.search);
const shared = location.protocol !== 'file:' && navigation.get('mode') === 'shared';
const worldId = navigation.get('world') || 'kingdom-midgard';
const trainingLesson = shared ? null : lessonFrom(navigation.get('lesson'));
const storageKey = 'asgard.kingdom.training.1' + (trainingLesson ? '.' + trainingLesson : '');
const client = shared ? new KingdomClient({ world: worldId, visit: '1' }) : null;
function navigationTile(key) {
  const value = navigation.get(key);
  return /^\d+$/.test(value ?? '') && valid(Number(value)) ? Number(value) : undefined;
}
const linkedCity = navigationTile('city');
const linkedTile = navigationTile('tile');
const linkedUnit = navigation.get('unit');
function rulebook(article, place) {
  const query = new URLSearchParams(shared ? { world: worldId, ...place } : {});
  return '/lobby#' + (shared ? 'guide' : 'book') + '/' + article + (query.size ? '?' + query : '');
}
let device = deviceSettings();
let shortcuts = mapShortcuts(device);
const trainingSpeed = 60;
const trainingPulse = STEP / trainingSpeed;
const pulsesPerHour = HOUR / STEP;
let nextTrainingPulse = Date.now() + trainingPulse;
const clockNow = () => client?.serverNow() ?? Date.now();
const pulseDuration = () => sharedSnapshot?.pulseMilliseconds ?? trainingPulse;
const nextPulse = () => world.result ? null : sharedSnapshot?.nextPulseAt ?? nextTrainingPulse;
function economyDeadline(hours) {
  const first = sharedSnapshot?.nextTickAt ??
    nextTrainingPulse + (pulsesPerHour - 1 - world.pulse % pulsesPerHour) * trainingPulse;
  return first + (hours - 1) * (sharedSnapshot?.step ?? HOUR / trainingSpeed);
}
let actor = 'raven';
const terrainNames = {
  Grassland: 'Луга', Plains: 'Равнина', Forest: 'Лес', Hill: 'Холм',
  Mountain: 'Горы', Coast: 'Побережье', Ocean: 'Море', Desert: 'Пустошь',
};
const rightsNames = { influence: 'Зона влияния', owned: 'Освоенная земля', foreign: 'Чужая земля',
  contested: 'Спорная земля', wild: 'Дикие земли', occupied: 'Оккупированная земля' };
const usefulDeposits = new Set(['Iron', 'Stone', 'Wheat', 'Cattle', 'Sheep', 'Fish']);
let number = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const display = (amount) => number.format(amount);
let world;
let house;
let sharedSnapshot;
let pending = false;
let selected;
let selectedUnit;
let inspection;
let inspectionRequest;
let editQueue = false;
let lastReadEvent;
const art = {
  provisions: ['resources', 'Wheat'], timber: ['improvements', 'Lumber mill'],
  stone: ['resources', 'Stone'], iron: ['resources', 'Iron'], silver: ['resources', 'Silver'],
  map: ['sites', 'Uncharted fjord mist'], kingdom: ['sites', 'Viking royal capital'],
  army: ['units', 'Swordsman'], diplomacy: ['units', 'Great Merchant'], knowledge: ['buildings', 'Library'],
  gods: ['sites', 'Ancient sacred standing stones'], territory: ['improvements', 'Fort'], bell: ['buildings', 'Monument'],
};
const icon = (name) => 'ui-art ' + artClass(...art[name]);
for (const node of document.querySelectorAll('[data-art]')) node.className = icon(node.dataset.art);
if (shared) {
  $('kingdom-mode').textContent = 'Тренировка';
  $('kingdom-mode').href = '/kingdom';
  try {
    if (linkedCity !== undefined || linkedTile !== undefined) client.setViewport(linkedCity ?? linkedTile);
    loadShared(await client.enter());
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
    world = trainingLesson ? newKingdomLesson(trainingLesson) : newKingdomTraining();
  }
  world.pulse ??= world.tick * pulsesPerHour;
  house = world.houses[actor];
  selected = house.capital;
}
const ownCities = () => Object.values(world.cities).filter((city) => city.house === actor);
const ownUnits = () => Object.values(world.companies).filter((unit) => unit.house === actor);
const tileUnits = (k) => Object.values(world.companies).filter((unit) => unit.k === k);
const tileUnit = (k) => tileUnits(k)[0];
const currentUnit = () => world.companies[selectedUnit]?.k === selected ? world.companies[selectedUnit] : tileUnit(selected);
const sessionKey = () => 'asgard.kingdom.session.' + (shared ?
  actor + '.' + (worldId === 'kingdom-midgard' ? '' : worldId + '.') + sharedSnapshot.season : (trainingLesson || 'training'));
let savedSession = {};
if (world) {
  try { savedSession = JSON.parse(localStorage.getItem(sessionKey())) || {}; } catch {}
}
const deskSizes = ['compact', 'half', 'full'];
const cityTabs = ['construction', 'economy', 'army', 'automation'];
const paneNames = ['city', 'unit', 'land', 'kingdom', 'army', 'commerce', 'pantheon'];
let lastUnit = Object.hasOwn(world?.companies ?? {}, savedSession.lastUnit) ? savedSession.lastUnit : undefined;
let mapView = ['city', 'land', 'unit'].includes(savedSession.mapView) ? savedSession.mapView : 'city';
let view = paneNames.includes(savedSession.view) ? savedSession.view : mapView;
let visitCutoff = Number.isSafeInteger(savedSession.latestEvent) ? savedSession.latestEvent : null;
lastReadEvent = Number.isSafeInteger(savedSession.lastReadEvent) ? savedSession.lastReadEvent : undefined;
if (matchTile(world?.rules, savedSession.selected)) {
  const remembered = world?.companies[savedSession.selectedUnit];
  if (remembered?.house === actor) selectedUnit = remembered.id;
  selected = mapView === 'unit' && selectedUnit ? remembered.k : savedSession.selected;
  if ((view === 'city' && !world?.cities[selected]) || (view === 'unit' && !selectedUnit)) view = 'land';
}
let material = null;
let marching = null;
let marchTarget = null;
let marchHover = null;
let currentRoutes;
let refreshHints;
let attacking = null;
let expedition = null;
let battle = null;
let forecast;
let layer = 'standard';
let armyFilter = 'all';
let practiceHidden = false;
let practiceAction = null;
try { practiceHidden = localStorage.getItem('asgard.kingdom.hide-guide') === '1'; } catch {}

const chart = world ? new Chart($('map'), pick, (k) => {
  client?.setViewport(k);
  queueMicrotask(() => { if (!shared) drawMap(); rememberSession(); });
}) : null;
if (chart) {
  chart.showPlotYields = false;
  chart.kingdomAtlas = true;
  chart.cameraControl = device.camera;
  chart.arena = sharedSnapshot?.match;
  chart.z = Math.max(16, (matchMedia('(max-width:700px)').matches ? 31 : 35) * device.zoom / 100);
  chart.go(selected);
  if (Number.isFinite(savedSession.x) && Number.isFinite(savedSession.y) && selected === savedSession.selected) {
    chart.x = savedSession.x;
    chart.y = savedSession.y;
    chart.clamp();
    chart.z = Number.isFinite(savedSession.zoom) ? Math.max(16, Math.min(80, savedSession.zoom)) : chart.z;
    chart.shifted();
  }
}

let lastSessionRecord;
function rememberSession() {
  const record = JSON.stringify({ view, mapView, selected, selectedUnit, lastUnit, cityTab, lastReadEvent,
    latestEvent: house.events[0]?.id, x: chart.x, y: chart.y, zoom: chart.z, deskSize: document.querySelector('.kingdom-desk').dataset.size });
  if (record === lastSessionRecord) return;
  try { localStorage.setItem(sessionKey(), record); lastSessionRecord = record; } catch {}
}

function clearTargeting() {
  marching = attacking = expedition = null;
  battle = marchTarget = marchHover = null;
  currentRoutes = undefined;
}

function loadShared(snapshot) {
  const objects = (list, key) => Object.fromEntries(list.map((item) => [
    item[key], item.foreign ? { ...item, house: item.house || 'foreign' } : item,
  ]));
  sharedSnapshot = snapshot;
  house = snapshot.house;
  actor = house.id;
  world = { tick: snapshot.tick, ticksPerSeason: snapshot.ticksPerSeason, weather: snapshot.weather, houses: { [actor]: house },
    rules: snapshot.rules,
    result: snapshot.result, chapter: snapshot.chapter, roads: snapshot.roads,
    cities: objects(snapshot.cities, 'k'), companies: objects(snapshot.companies, 'id'), outposts: objects(snapshot.outposts, 'k') };
}

function terrainAt(k) {
  return shared ? sharedSnapshot.region?.tiles?.[k] : {
    ground: ground(k, world.seed), resource: resource(k, world.seed), river: river(k, world.seed), sacred: sacredPlace(world, k),
  };
}

function rightsAt(k) {
  return shared ? sharedSnapshot.region?.claims?.[k] :
    plotRights(world, k, house);
}

function traversable(unit, k) {
  if (!shared) return navigable(world, unit, k);
  const terrain = terrainAt(k)?.ground;
  return terrain && (companies[unit.kind].naval ? water(terrain) : !water(terrain) && terrain !== 'Mountain');
}

function inspectSelected() {
  if (!shared || view !== 'land' || !terrainAt(selected) || inspection?.k === selected ||
      inspectionRequest === selected) return;
  const k = selected;
  const snapshot = sharedSnapshot;
  inspectionRequest = k;
  client.inspect(k).then((detail) => {
    if (sharedSnapshot !== snapshot || selected !== k || view !== 'land') return;
    inspection = { ...detail, k };
    render();
  }).catch((error) => {
    if (selected === k && view === 'land') announce(error.message);
  }).finally(() => {
    if (inspectionRequest === k) inspectionRequest = undefined;
    if (view === 'land' && selected === k && sharedSnapshot !== snapshot) inspectSelected();
  });
}

function mapSnapshot() {
  const cities = ownCities().map((city) => ({ k: city.k, capital: city.kind === 'capital' }));
  const units = Object.values(world.companies).filter((unit) => shared || unit.house === actor || visibleTo(world, house, unit.k))
    .map((unit) => ({
      id: unit.id, k: unit.k, owner: unit.house === actor ? 1 : hostile(unit) ? 0 : 2,
      type: companies[unit.kind].art, label: companies[unit.kind].label, name: unit.name, naval: !!companies[unit.kind].naval,
      people: unit.people, hp: unit.house !== actor ? 100 : 100 * unit.people / unit.maximum,
      itinerary: unit.autoScout?.status === 'moving' && unit.autoScout.path?.length
        ? [{ path: unit.autoScout.path }]
        : (unit.orders ?? []).filter((task) => task.action === 'march').map((task) => ({ path: [task.k] })),
    }));
  const unitsAt = new Map();
  for (const unit of units) {
    if (!unitsAt.has(unit.k)) unitsAt.set(unit.k, []);
    unitsAt.get(unit.k).push(unit);
  }
  const region = sharedSnapshot?.region;
  const explored = new Set(shared ? region?.known ?? [] : [...Object.keys(house.seen).map(Number), ...divineSight(world, house)]);
  const visible = new Set(shared ? region?.visible ?? [] : explored);
  const horizon = shared ? around(region?.center ?? house.capital, region?.radius ?? 12) :
    new Set([...explored].flatMap((k) => around(k)).concat(around(chart.hit(chart.el.clientWidth / 2, chart.el.clientHeight / 2), 14)));
  const caravans = new Map(tradeState().caravans.map((caravan) => [caravan.k, caravan]));
  const objectives = new Map((sharedSnapshot?.match?.objectives ?? []).map((objective) => [objective.k, objective]));
  const tiles = [...horizon].filter((k) => matchTile(world.rules, k)).map((k) => {
    const known = explored.has(k);
    const terrain = known ? terrainAt(k) : null;
    const bare = !known && !shared && neighbours(k).some((n) => explored.has(n));
    const tile = { k, g: terrain?.ground ?? (bare ? ground(k, world.seed) : 'Fog'), v: known, objective: objectives.has(k) };
    if (!known) return tile;
    tile.rememberedOnly = !visible.has(k);
    const mapped = world.cities[k];
    const city = mapped && (mapped.house === actor || shared || visibleTo(world, house, k)) ? mapped : null;
    const post = world.outposts[k];
    const deposit = terrain?.resource;
    tile.river = terrain?.river;
    if (!post && usefulDeposits.has(deposit)) tile.n = deposit;
    const caravan = caravans.get(k);
    if (!tile.n && !post && !city && terrain?.sacred) tile.marker = ['sites', 'Ancient sacred standing stones'];
    if (layer === 'trade' && caravan) tile.marker = ['units', 'Caravan'];
    if (post) {
      tile.work = { improvement: outposts[post.kind].art };
      tile.outpost = post.name || ({ fort: 'Форт', mine: 'Шахта', logging: 'Лесной лагерь', fishery: 'Пристань',
        watchtower: 'Башня', shrine: 'Святилище' }[post.kind] ?? outposts[post.kind].label);
    }
    if (world.roads?.[k]) {
      tile.work = { ...tile.work, road: 'Road' };
      tile.bridge = world.roads[k].bridge === true;
    }
    if (city) tile.c = { owner: city.house === actor ? 1 : 2, name: city.name, pop: city.house === actor ? city.population : null };
    const rights = rightsAt(k);
    if (rights === 'owned' || rights === 'influence') tile.owner = 1;
    else if (city || post) tile.owner = 2;
    tile.units = unitsAt.get(k) ?? [];
    if (layer === 'territory') tile.overlay = {
      owned: '#2d746a', influence: '#5d9978', foreign: '#9b5b52', contested: '#a96d31', occupied: '#a14533',
    }[rights];
    if (layer === 'resources' && (tile.n || post?.kind === 'mine')) tile.overlay = '#a67936';
    if (layer === 'war' && tile.units.length) tile.overlay = tile.units[0].owner === 1 ? '#2d746a' : '#a14533';
    if (layer === 'supply' && (post || tile.units.length)) {
      const owner = tileUnits(k).find((unit) => unit.house === actor);
      const supply = post?.supply ?? (owner ? owner.supply * 100 / supplyReserve(world, house, owner) : undefined);
      if (supply !== undefined) tile.overlay = supply > 50 ? '#286951' : '#aa593d';
    }
    if (layer === 'trade' && caravan) tile.overlay = caravan.kind === 'blocked' ? '#a14533' : '#a67936';
    return tile;
  });
  return { season: { number: sharedSnapshot?.season ?? 1, now: clockNow() }, me: {
    home: house.capital, seat: 1, cities, units: units.filter((unit) => unit.owner === 1),
  }, contacts: units.filter((unit) => unit.owner !== 1), tiles };
}

function drawMap() {
  chart.focus = selected;
  chart.unit = view === 'unit' ? currentUnit()?.id : null;
  const mover = world.companies[marching];
  currentRoutes = mover && availableRoutes(mover);
  chart.exits = expedition && world.companies[expedition] ? landingTargets(world.companies[expedition]) :
    currentRoutes ? [...currentRoutes.paths.keys()] :
    attacking && world.companies[attacking] ? attackTargets(world.companies[attacking]).map((unit) => unit.k) : [];
  showMarchPreview(marchTarget ?? marchHover);
  chart.update(mapSnapshot(), true);
}

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(world)); }
  catch { announce('Браузер закрыл доступ к сохранениям. Не закрывайте вкладку до конца партии.'); }
}

function announce(message = '') {
  const notice = developmentWorkspace.open ? $('development-feedback') : $('feedback');
  notice.textContent = message;
  notice.hidden = !message;
}

function availableRoutes(unit) {
  const plan = queuedPlan(unit);
  const from = plan.findLast((task) => task.action === 'march')?.k ?? unit.k;
  const known = (k) => Object.hasOwn(house.seen, k) && !!terrainAt(k);
  const paths = canAppend(plan) ? marchOptions(from, MAX_WAYPOINTS - plan.length, known, (k) => {
    const occupant = tileUnit(k);
    return matchTile(world.rules, k) && (!known(k) || traversable(unit, k)) && (!occupant || occupant.id === unit.id && from !== unit.k);
  }) : new Map();
  return { from, paths };
}

function routeDeadline(unit, tasks) {
  const roads = world.roads ?? {};
  const ford = (k) => Boolean(house.seen[k] && terrainAt(k)?.river && !roads[k]?.bridge);
  const paved = (a, b) => Boolean((roads[a] && (roads[b] || world.cities[b])) ||
    (roads[b] && world.cities[a])) && !ford(a) && !ford(b);
  const delay = (k) => companies[unit.kind].naval ? 0 : Number(ford(k));
  const pulses = marchPulses(unit.k, tasks, delay, paved);
  const first = nextPulse();
  return first && pulses !== null ? first + (pulses - 1) * pulseDuration() : null;
}

function showMarchPreview(target) {
  const path = currentRoutes?.paths.get(target);
  chart.plan = path ? { from: currentRoutes.from, path, kind: 'move' } : null;
  const tip = $('route-preview');
  if (!tip) return;
  const unit = world.companies[marching];
  if (!path || !unit) {
    tip.textContent = 'Выберите подсвеченную цель на карте.';
    delete tip.dataset.eta;
    return;
  }
  const tasks = [...queuedPlan(unit), ...path.map((k) => ({ action: 'march', k }))];
  const eta = routeDeadline(unit, tasks);
  const name = world.cities[target]?.name ?? (col(target) + ' / ' + row(target));
  const when = eta ? 'около ' + duration(eta - clockNow()) : 'после предыдущих приказов';
  tip.textContent = name + ' · ' + path.length + ' гекс.' + ' · ' + when +
    (house.seen[target] ? '' : ' · неизвестная земля');
}

function hostile(unit) {
  return unit.hostile || enemyOf(world, actor, unit.house);
}

function attackTargets(unit) {
  return Object.values(world.companies).filter((target) => hostile(target) && house.seen[target.k] &&
    distance(unit.k, target.k) <= (companies[unit.kind].range || 1));
}

function landingTargets(unit) {
  return neighbours(unit.k).filter((k) => house.seen[k] && rightsAt(k) === 'wild' &&
    traversable({ kind: 'levy' }, k) && !tileUnit(k));
}

async function pick(k, piece, city = false) {
  if (!matchTile(world.rules, k)) return;
  const unit = tileUnits(k).find((candidate) => candidate.id === piece?.lead?.id) ?? tileUnit(k);
  if (expedition) {
    const ship = world.companies[expedition];
    if (!ship || !landingTargets(ship).includes(k)) {
      announce('Выберите свободный гекс на побережье.');
      return;
    }
    if (await order({ action: 'expedition', unit: ship.id, k })) go(k, 'city');
    return;
  }
  const active = view === 'unit' && currentUnit();
  if (!attacking && !marching && active?.house === actor && (!active.orders.length || isWaiting(active)) && attackTargets(active).includes(unit)) {
    attacking = active.id;
  }
  if (attacking) {
    const attacker = world.companies[attacking];
    if (!attacker || !attackTargets(attacker).includes(unit)) {
      announce('Выберите вражескую дружину в пределах досягаемости.');
      return;
    }
    try {
      const forecast = shared ? await client.preview(attacker.id, unit.id) :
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
    const path = mover && availableRoutes(mover).paths.get(k);
    if (!path) {
      announce('Маршрут недоступен. Выберите соседний гекс или цель на разведанной земле.');
      return;
    }
    marchTarget = k;
    announce();
    render();
    return;
  }
  material = null;
  document.querySelector('.kingdom-desk').hidden = false;
  showPlotBuilding = false;
  if (selected !== k || selectedUnit !== unit?.id) editQueue = false;
  selected = k;
  selectedUnit = unit?.id;
  if ((city || !piece) && world.cities[k]) view = 'city';
  else view = unit ? 'unit' : 'land';
  if (view === 'unit' && unit?.house === actor) lastUnit = unit.id;
  announce();
  render();
  inspectSelected();
}

function go(k, object, company) {
  if (!matchTile(world.rules, k)) return;
  chart.go(k);
  document.querySelector('.kingdom-desk').hidden = false;
  clearTargeting();
  if (matchMedia('(max-width: 700px)').matches) setDeskSize('half');
  if (object === 'land') {
    material = null;
    showPlotBuilding = false;
    selected = k;
    selectedUnit = undefined;
    view = 'land';
    announce();
    render();
    inspectSelected();
  } else {
    pick(k, company ? { lead: { id: company } } : object === 'unit', object === 'city');
  }
}

function changeLayer(next) {
  layer = next;
  for (const button of $('layer').querySelectorAll('button'))
    button.setAttribute('aria-pressed', button.dataset.layer === next);
}

async function order(command) {
  if (pending) return false;
  if (device.confirmOrders && ['demobilize', 'war', 'cancel-deal'].includes(command.action) &&
      !confirm('Подтвердите приказ. Его результат применится сразу после принятия.')) return false;
  beginSoundAction();
  pending = true;
  try {
    if (shared) {
      await client.order(command);
    } else {
      kingdomOrder(world, actor, command);
      save();
    }
    announce();
    sound(command.action === 'attack' ? 'fight' : 'accept');
    render();
    return true;
  } catch (error) {
    announce(error.message);
    sound('error');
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
    return `<button data-material="${key}" aria-label="${label}: ${display(house.stock[key])}, ${indicator(delta)} за игровой час" aria-pressed="${material === key}">
      <i class="${icon(key)}" aria-hidden="true"></i><span><small>${label}</small><b>${display(house.stock[key])}</b>
      <span class="change ${delta >= 0 ? 'positive' : 'negative'}">${indicator(delta)} / ч</span></span></button>`;
  }).join('');
}

function resourceCard(key) {
  return '<h2>' + materials[key] + '</h2>' + facts([
    ['Запас', display(house.stock[key]) + ' / ' + display(forecast.capacity[key])],
    ['Поступает за час', display(forecast.production[key])],
    ['Расходуется за час', display(forecast.consumption[key])],
    ['Изменение за час', indicator(forecast.production[key] - forecast.consumption[key])],
  ]);
}

const costLabel = (cost) => Object.entries(cost).map(([key, amount]) => materials[key] + ' ' + amount).join(' · ');
function queueBlock(city) {
  if (world.result) return 'Сезон завершён.';
  if (city?.occupiedBy) return 'Город оккупирован.';
  if (city?.queue.length >= 6) return 'Очередь заполнена · 6 из 6.';
  return '';
}

function knowledgeLink(kind) {
  return `<button type="button" data-action="needed-knowledge" data-kind="${kind}">К изучению</button>`;
}

function projectButton(action, kind, project, city, issue) {
  const missing = Object.entries(project.cost).filter(([material, amount]) => house.stock[material] < amount)
    .map(([material, amount]) => materials[material].toLowerCase() + ' ' + display(amount - house.stock[material]));
  const reason = issue?.text || queueBlock(city) || (missing.length ? 'Не хватает: ' + missing.join(', ') + '.' : '');
  const next = issue?.workers ? '<button data-city-tab="economy">К работникам</button>' :
    issue?.building ? `<button data-action="needed-building" data-kind="${issue.building}">К стройке</button>` :
    issue?.knowledge ? knowledgeLink(issue.knowledge) : '';
  return `<div class="project-choice"><button type="button" class="project" data-order="${action}" data-kind="${kind}"
    ${reason ? 'disabled data-help-reason="' + esc(reason) + '"' : ''}>
    <strong>${project.label}</strong><small>${costLabel(project.cost)}</small></button>
    ${reason ? '<p class="description">' + esc(reason) + '</p>' : ''}${next}</div>`;
}

function cityWorkRows(city) {
  const hold = shared ? city.productionHold : cityProjectHold(world, house, city);
  let hours = 0;
  let estimateCity = city;
  return city.queue.map((item, index) => {
    hours += Math.max(1, projectTime(estimateCity, item, house));
    if (item.action === 'build' && item.kind === 'workshop')
      estimateCity = { ...estimateCity, buildings: [...estimateCity.buildings, 'workshop'] };
    const blocked = city.occupiedBy ? 'Город оккупирован.' : index === 0 ? hold : null;
    return { item, index, blocked, eta: !world.result && !hold ? economyDeadline(hours) : null,
      status: blocked ? 'Приостановлен' : index === 0 ? 'В работе' : hold ? 'Ждёт предыдущий заказ' : 'В очереди' };
  });
}

let cityQueueEdit = null;
let confirmProjectCancel = false;
const cityProjectKey = (city, item, index) => city.k + '/' + (item.id ?? 'legacy-' + index + '-' + item.kind);

function finishTime(eta) {
  return eta ? `<span data-eta="${eta}">${duration(eta - clockNow())}</span>` : '';
}

function cityQueue(city, recruitOnly = false) {
  const rows = cityWorkRows(city).filter(({ item }) => !recruitOnly || item.action === 'recruit');
  const title = recruitOnly ? 'Очередь набора' : 'Очередь';
  return '<h3>' + title + '</h3>' + (rows.length === 0 ? '<p class="description">Очередь свободна</p>' :
    '<ol class="city-work">' + rows.map(({ item, index, blocked, eta, status }) => {
      const key = cityProjectKey(city, item, index);
      const editing = cityQueueEdit === key;
      const edit = world.result || city.occupiedBy ? '' :
        `<button data-action="project-edit" data-index="${index}" aria-expanded="${editing}">${editing ? 'Свернуть' : 'Изменить'}</button>`;
      const earlier = index > 1 ? `<button data-action="project-move" data-index="${index}" data-to="${index - 1}">Раньше</button>` : '';
      const later = index > 0 && index < city.queue.length - 1 ?
        `<button data-action="project-move" data-index="${index}" data-to="${index + 1}">Позже</button>` : '';
      const refund = cityProjectRefund(item, index, house.stock, forecast.capacity);
      const refundLabel = Object.keys(refund).length ? 'Вернётся на склад: ' + costLabel(refund) + '.' :
        index === 0 ? 'Работа и вложенные материалы будут потеряны.' :
        item.paid ? 'На складе нет места для возврата материалов.' : 'Для старого заказа стоимость не сохранена. Материалы останутся списанными.';
      const blockingUnit = blocked && !city.occupiedBy && item.action === 'recruit' && !companies[item.kind].naval
        ? tileUnits(city.k).find((unit) => unit.house === actor) : null;
      const next = blockingUnit ?
        `<button data-locate="${city.k}" data-object="unit" data-company="${esc(blockingUnit.id)}">К дружине на гексе</button>` : '';
      const explanation = confirmProjectCancel ?
        '<p class="description">' + esc(refundLabel) + '</p>' +
        `<button data-action="project-cancel" data-index="${index}">Подтвердить отмену</button>
         <button data-action="project-keep" data-index="${index}">Оставить заказ</button>` :
        earlier + later + `<button data-action="project-confirm" data-index="${index}">Отменить заказ</button>`;
      return `<li><div class="city-work-heading"><strong>${index + 1}. ${esc(item.label)}</strong>${edit}</div>
        <p class="description">${status}${eta ? ' · ' + finishTime(eta) : ''}</p>
        ${blocked ? '<p class="description">' + esc(blocked) + '</p>' + next : ''}
        ${editing && edit ? '<div class="city-work-controls">' + explanation + '</div>' : ''}</li>`;
    }).join('') + '</ol>');
}

function buildingIssue(city, kind) {
  const prerequisite = buildingPrerequisite(house, kind, world);
  if (prerequisite?.knowledge) return { ...prerequisite, text: 'Нужно знание «' + knowledge[prerequisite.knowledge].label + '».' };
  const slots = citySlots(city, house);
  return prerequisite || (buildings[kind].specialty && slots.used >= slots.max ?
    { text: 'Специализированные слоты заняты · ' + slots.used + ' / ' + slots.max + '.' } : null);
}

function construction(city) {
  const promotion = cityPromotion(city);
  const promoteIssue = promotion && !promotion.available ? {
    text: !city.buildings.includes('longhouse') ? 'Сначала постройте длинный дом.' :
      city.population < promotion.population ? 'Нужно жителей: ' + promotion.population + '. Сейчас ' + city.population + '.' :
        'Повышение уже стоит в очереди.',
  } : null;
  return cityQueue(city) + '<h3>Здания</h3><div class="actions">' +
    Object.entries(buildings).filter(([kind, project]) =>
      (!project.capitalOnly || city.kind === 'capital') && !city.buildings.includes(kind) &&
      !city.queue.some((item) => item.action === 'build' && item.kind === kind)
    ).map(([kind, project]) => projectButton('build', kind, project, city, buildingIssue(city, kind))).join('') + '</div>' +
    (promotion ? '<h3>Развитие поселения</h3>' + projectButton('promote', promotion.type, promotion, city, promoteIssue) : '');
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
  const dock = city.buildings.includes('shipyard') && (shared ? city.hasDock : hasRecruitmentDock(world, city));
  return cityQueue(city, true) + '<h3>Собрать дружину</h3><div class="actions">' + Object.entries(companies)
    .filter(([, project]) => project.work).map(([kind]) => {
      const project = recruitmentProject(house, kind);
      return projectButton('recruit', kind, project, city, recruitmentIssue(city, project, dock));
    }).join('') + '</div>';
}

function automationCard(city) {
  const profile = automationOf(city);
  const checked = (active) => active ? 'checked' : '';
  return `<form class="trade-form" data-city-automation="${city.k}">
    <label>Приоритет<select name="priority">${Object.entries(priorities).map(([key, item]) =>
      `<option value="${key}" ${key === profile.priority ? 'selected' : ''}>${item.label}</option>`).join('')}</select></label>
    <label><input type="checkbox" name="workers" ${checked(profile.workers)}> Назначать свободных работников</label>
    <label>Резерв провизии<input name="reserve" type="number" min="0" max="10000" value="${profile.reserve}" required></label>
    <label>Серебро на автоматические действия за час<input name="budget" type="number" min="0" max="1000" value="${profile.budget}" required></label>
    <label>Автоматический проект<select name="project"><option value="">Не строить автоматически</option>
      ${Object.entries(buildings).filter(([kind, project]) =>
        (!project.capitalOnly || city.kind === 'capital') && (!city.buildings.includes(kind) || profile.project === kind)
      ).map(([kind, project]) => `<option value="${kind}" ${kind === profile.project ? 'selected' : ''}>${project.label}</option>`).join('')}</select></label>
    <label><input type="checkbox" name="buyMissing" ${checked(profile.buyMissing)}> Докупать материалы для проекта</label>
    <label><input type="checkbox" name="repairs" ${checked(profile.repairs)}> Ремонтировать аванпосты</label>
    <label><input type="checkbox" name="garrison" ${checked(profile.garrison)}> Пополнять гарнизон</label>
    <button class="primary">Сохранить приоритет</button></form>`;
}

let cityTab = cityTabs.includes(savedSession.cityTab) ? savedSession.cityTab : 'construction';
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
    const protection = city.pvpProtection || contact?.pvpProtection;
    return '<p class="description">' + (city.occupiedBy === actor ? 'Занят вашей дружиной' : 'Чужое поселение') + '</p><h2>' + esc(city.name) + '</h2>' +
      (protection ? '<p class="description">' + esc(protection) + '</p>' :
        contact?.atWar ? '<p>Идёт война</p>' :
          contact ? '<button data-action="war" data-target="' + esc(contact.id) + '">Объявить войну</button>' : '');
  }
  if (city.occupiedBy) return '<h2>' + esc(city.name) + '</h2><p class="description">Город оккупирован.</p>' + cityQueue(city);
  const tabs = { construction: ['Стройка', construction], economy: ['Экономика', economy],
    army: ['Набор', recruitment], automation: ['Приоритет', automationCard] };
  const slots = citySlots(city, house);
  const profile = specialization(city);
  const occupiedCapital = city.kind === 'city' && world.cities[house.capital]?.occupiedBy;
  const capitalChoice = !occupiedCapital ? '' : world.rules?.victory === 'capitals' ?
    '<p class="description">Места столиц закреплены правилами матча.</p>' :
    '<button data-action="move-capital">Перенести столицу сюда · серебро 60 · древесина 35</button>';
  return `<p class="description">${settlementTypes[city.kind].label}${profile ? ' · ' + profile : ''}</p><h2>${esc(city.name)}</h2>` +
    facts([['Жители', city.population], ['Свободны', freeWorkers(city)], ['Слоты', slots.used + ' / ' + slots.max]]) +
    capitalChoice +
    '<nav class="objects" aria-label="Управление поселением">' + Object.entries(tabs).map(([key, [label]]) =>
      `<button data-city-tab="${key}" aria-pressed="${key === cityTab}">${label}</button>`).join('') + '</nav>' +
    tabs[cityTab][1](city);
}

const combatRole = { scout: 'Разведка', light: 'Лёгкая пехота', spear: 'Копейная пехота',
  axe: 'Штурмовая пехота', shield: 'Тяжёлая пехота', bow: 'Стрелковая пехота', horse: 'Конница', ship: 'Флот' };

function gauge(label, value, max, caption) {
  return `<div><p><span>${label}</span><b>${caption}</b></p>
    <progress max="${max}" value="${value}" aria-label="${label}">${caption}</progress></div>`;
}

function duration(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (seconds >= 3600) return Math.floor(seconds / 3600) + ' ч ' + Math.floor(seconds / 60) % 60 + ' мин';
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

const hasHold = (task) => task?.action === 'wait' && task.left === undefined;
const isWaiting = (unit) => hasHold(unit.orders[0]) && unit.orders[0].started;
const queuedPlan = (unit) => isWaiting(unit) ? unit.orders.slice(1) : unit.orders;
const canAppend = (plan) => plan.length < MAX_WAYPOINTS && !hasHold(plan.at(-1)) &&
  plan.every((task) => ['march', 'wait', 'supply', 'fortify'].includes(task.action));

function scoutControls(unit) {
  if (!companies[unit.kind].canAutoScout) return '';
  const scout = unit.autoScout;
  const label = { moving: 'В пути', waiting: 'Ожидает', paused: 'Приостановлена' };
  const destination = scout?.goal;
  const target = valid(destination) && scout.status === 'moving' ?
    '<p class="description">Цель · ' + col(destination) + ' / ' + row(destination) + '</p>' : '';
  const locked = world.result || unit.orders.length;
  const start = !scout || scout.status === 'paused' ?
    '<button data-action="auto-scout-start"' + (locked ? ' disabled' : '') + '>' +
      (scout ? 'Продолжить авторазведку' : 'Авторазведка') + '</button>' : '';
  return '<section class="scout-controls">' +
    (scout ? '<p><strong>Авторазведка · ' + (label[scout.status] ?? 'Ищет границу') + '</strong></p>' : '') +
    target + (scout?.reason ? '<p class="description">' + esc(scout.reason) + '</p>' : '') +
    (unit.orders.length ? '<p class="description">Авторазведка доступна после текущего приказа.</p>' : '') +
    '<div class="actions">' + start + (scout ? '<button data-action="auto-scout-stop">Остановить авторазведку</button>' : '') +
    '</div></section>';
}

function unitQueue(unit) {
  const orders = unit.orders;
  const editable = (index, to) => {
    const queued = [...orders];
    const [current] = queued.splice(index, 1);
    if (to !== undefined) queued.splice(to, 0, current);
    return !queued.slice(0, -1).some(hasHold) &&
      queued.filter((task) => task.action === 'march').every(({ k }, row, steps) => distance(k, steps[row - 1]?.k ?? unit.k) === 1);
  };
  const queueHeading = '<header><h3>Очередь действий</h3>' +
    `<button data-action="edit-queue" aria-pressed="${editQueue}">${editQueue ? 'Готово' : orders.length ? 'Изменить' : 'Добавить'}</button></header>`;
  const extras = editQueue && canAppend(queuedPlan(unit)) ? '<div class="actions"><button data-action="queue-task" data-kind="supply">Пополнить</button>' +
    '<button data-action="queue-task" data-kind="wait">Ждать</button></div>' : '';
  if (!orders.length) return '<section class="unit-queue">' + queueHeading +
    '<p class="description">' + (unit.autoScout ? 'Ручных приказов нет' : 'Очередь свободна') + '</p>' + extras + '</section>';
  const rows = [];
  for (const [index, task] of orders.entries()) {
    const last = rows.at(-1);
    if (!editQueue && last?.task.action === 'march' && task.action === 'march') {
      last.task = task;
      last.steps++;
    } else rows.push({ task, index, steps: 1 });
  }
  let pulses = 0;
  return '<section class="unit-queue">' + queueHeading + '<ol>' + rows.map(({ task, index, steps }, position) => {
    const finish = world.cities[task.k]?.name ?? world.outposts[task.k]?.name;
    const label = { attack: 'Атака', march: finish ? 'Переход · ' + finish : 'Переход', siege: 'Осада',
      supply: 'Пополнить снабжение', fortify: 'Занять оборонительную позицию',
      wait: 'Ожидание', 'raze-city': 'Разрушение поселения' }[task.action];
    const interval = pulseDuration();
    const open = hasHold(task) || task.blocked;
    pulses += task.left ?? steps;
    const first = nextPulse();
    const eta = !open && Number.isFinite(pulses) && first && first + (pulses - 1) * interval;
    if (open) pulses = Infinity;
    const remaining = eta ? eta - clockNow() : 0;
    const progress = eta && index === 0 ? `<progress max="${interval}" value="${Math.max(0, interval - remaining)}"
      data-eta-progress="${eta}" aria-label="Выполнение приказа"></progress>` : '';
    const time = open ? '—' : eta ? `<span data-eta="${eta}">${duration(remaining)}</span>` : 'В очереди';
    const controls = !editQueue ? '' : `<div class="queue-item-controls">
      <button data-action="move-order" data-index="${index}" data-to="${index - 1}" aria-label="Поднять приказ ${index + 1}"
        ${index === 0 || !editable(index, index - 1) ? 'disabled' : ''}>↑</button>
      <button data-action="move-order" data-index="${index}" data-to="${index + 1}" aria-label="Опустить приказ ${index + 1}"
        ${index === orders.length - 1 || !editable(index, index + 1) ? 'disabled' : ''}>↓</button>
      <button data-action="remove-order" data-index="${index}" aria-label="Удалить приказ ${index + 1}"
        ${!editable(index) ? 'disabled' : ''}>×</button></div>`;
    return `<li><span class="queue-index" aria-hidden="true">${position + 1}</span><div><strong>${esc(label)}</strong>
      ${task.blocked ? '<p class="description">' + esc(task.blocked) + '</p>' :
        valid(task.k) ? `<p class="description">${col(task.k)} / ${row(task.k)}</p>` : ''}${progress}</div>
      <span class="queue-time">${time}<small>${task.blocked ? 'приостановлен' : index ? 'ожидает' : 'выполняется'}</small></span>${controls}</li>`;
  }).join('') + '</ol>' + extras + (editQueue ? '<button data-action="cancel-orders">Очистить очередь</button>' : '') + '</section>';
}

function unitCard(unit) {
  const type = companies[unit.kind];
  if (unit.house !== actor) return '<p class="description">' + (hostile(unit) ? 'Противник' : 'Чужая дружина') + '</p><h2>' +
    type.label + '</h2>' + facts([['Численность', unit.people]]) +
    (unit.pvpProtection ? '<p class="description">' + esc(unit.pvpProtection) + '</p>' : '');
  const reserve = supplyReserve(world, house, unit);
  const supply = shared ? unit.supply + ' ч' : unit.supply + ' / ' + reserve;
  const overview = `<header class="unit-heading"><span class="kingdom-pennant" aria-hidden="true">ᛟ</span><div>
    <h2>${esc(unit.name || type.label)}</h2><p class="description">${combatRole[unit.kind] ?? combatRole[type.role]}${unit.fortified ? ' · укрепилась' : ''}</p>
    </div></header><div class="unit-overview"><div class="${type.naval ? icon('map') : 'unit-portrait'}" aria-hidden="true"></div>
    <div class="unit-gauges">${gauge('Численность', unit.people, unit.maximum, unit.people + ' / ' + unit.maximum)}
      ${gauge('Мораль', unit.morale, 100, unit.morale + '%')}${gauge('Снабжение', unit.supply, reserve, supply)}</div></div>`;
  if (battle) {
    const range = ([min, max]) => min === max ? display(min) : min + '–' + max;
    return overview + '<h3>Прогноз боя · ' + esc(battle.label) + '</h3>' +
      facts([['Свои потери', range(battle.forecast.attacker)], ['Потери цели', range(battle.forecast.defender)]]) +
      '<ul class="saga">' + battle.forecast.factors.map((factor) => '<li>' + esc(factor.label) + '</li>').join('') + '</ul>' +
      '<div class="actions"><button class="primary" data-action="confirm-attack">Подтвердить атаку</button>' +
      '<button data-action="cancel-target">Отмена</button></div>';
  }
  if (marching) return overview + '<p id="route-preview" class="description">Выберите подсвеченную цель на карте.</p>' +
    '<div class="actions">' + (marchTarget !== null ? '<button class="primary" data-action="confirm-march">Отправить</button>' : '') +
    '<button data-action="cancel-target">Отменить выбор</button></div>';
  if (attacking || expedition) return overview + '<p class="description">Выберите отмеченный гекс.</p>' +
    '<button data-action="cancel-target">Отменить выбор</button>';
  const queue = unitQueue(unit);
  const post = world.outposts[unit.k];
  const city = world.cities[unit.k];
  const hostileCity = city && city.house !== actor && (enemyOf(world, actor, city.house) ||
    contacts().some((contact) => contact.id === city.house && contact.atWar));
  const siege = hostileCity && !city.occupiedBy && unit.supply && unit.people >= 3 && !type.naval
    ? '<button data-action="siege">Начать осаду</button>' : '';
  const razeCity = hostileCity && city.occupiedBy === actor && city.kind !== 'capital' && unit.supply && unit.people >= 5 && !type.naval
    ? '<button data-action="confirm-razing-city">Разрушить поселение</button>' : '';
  const landfall = type.naval && progressOf(house).learned.includes('voyages') && unit.supply && unit.people >= 5 && landingTargets(unit).length
    ? '<button data-action="expedition">Высадить экспедицию</button>' : '';
  const raze = post?.occupiedBy === actor && !unit.loot ? '<button data-action="confirm-raze">Разобрать аванпост</button>' : '';
  const demobilize = unit.k === unit.origin && !unit.loot
    ? '<button data-action="demobilize">Распустить дружину</button>' : '';
  const occupation = post?.house === actor && post.occupiedBy
    ? '<button data-action="occupy">Освободить аванпост</button>' :
    post && (post.hostile || enemyOf(world, actor, post.house)) && !post.occupiedBy
    ? '<button data-action="occupy">Оккупировать аванпост</button>' : '';
  const raid = post?.occupiedBy === actor && !unit.loot ? '<button data-action="raid">Разграбить</button>' : '';
  const cargo = unit.loot ? '<p class="description">Добыча: ' + costLabel(unit.loot) + ' · доставьте в своё поселение</p>' : '';
  const nearbyCaravans = tradeState().caravans.filter((item) => distance(unit.k, item.k) <= 1);
  const caravan = nearbyCaravans.find((item) => item.hostile);
  const intercept = caravan && !unit.loot ? `<button data-action="intercept" data-id="${caravan.id}" ${caravan.escorted ? 'disabled' : ''}>
    ${caravan.escorted ? 'Караван под охраной' : 'Перехватить караван'}</button>` : '';
  const friendly = nearbyCaravans.find((item) => item.escort === unit.id || (item.escortable && !item.escorted));
  const escort = friendly && unit.supply ? `<button data-action="escort" data-id="${friendly.id}">
    ${friendly.escort === unit.id ? 'Прекратить сопровождение' : 'Сопровождать караван'}</button>` : '';
  const locked = !!unit.orders.length;
  const plan = queuedPlan(unit);
  const mayMarch = canAppend(plan);
  const mayFortify = !unit.fortified && (!locked || canAppend(plan) && !plan.some((task) => task.action === 'fortify'));
  const actions = '<div class="unit-actions"><button class="primary" data-action="march" ' +
    (mayMarch ? '' : 'disabled') + '><i aria-hidden="true">⌖</i>' + (plan.length ? 'Добавить переход' : 'Движение') + '</button>' +
    '<button class="primary" data-action="attack" ' + ((!locked || isWaiting(unit)) && attackTargets(unit).length ? '' : 'disabled') +
    '><i aria-hidden="true">⚔</i>Атака</button>' +
    '<button class="primary" data-action="formation-panel" aria-controls="unit-detail" aria-expanded="false"><i aria-hidden="true">⠿</i>Построение</button>' +
    '<button class="primary" data-action="' + (locked ? 'queue-task" data-kind="fortify' : 'fortify') +
    '" ' + (mayFortify ? '' : 'disabled') + '><i aria-hidden="true">⛨</i>Укрепиться</button></div>' +
    (!locked && (occupation || raid || intercept || escort || siege || landfall || razeCity)
      ? '<div class="actions">' + occupation + raid + intercept + escort + siege + landfall + razeCity + '</div>' : '');
  const paths = unit.path ? '<p class="description">Специализация · ' + companyPaths[unit.path].label + '</p>' :
    unit.experience >= 4 ? '<h3>Специализация</h3>' + Object.entries(companyPaths).map(([kind, option]) =>
      `<button data-action="company-path" data-kind="${kind}">${option.label}</button><p class="description">${option.detail}</p>`).join('') : '';
  const help = shared && type.canAutoScout ? '<a class="kingdom-guide" href="' +
    esc(rulebook('scout', { unit: unit.id })) + '">Справка о разведчиках</a>' : '';
  return overview + cargo + scoutControls(unit) + actions + help + queue + '<details id="unit-detail"><summary>Подробности и построение</summary>' +
    facts([['Атака', type.attack], ['Защита', type.defence], ['Опыт', unit.experience], ['Содержание', type.upkeep],
      ['Строй', formations[unit.formation].label], ['Командир', house.heroes?.[unit.commander]?.name || 'Свободно']]) +
    '<div class="actions">' + Object.entries(formations).map(([kind, form]) =>
      `<button data-action="formation" data-kind="${kind}" aria-pressed="${kind === unit.formation}"
      ${form.knowledge && !progressOf(house).learned.includes(form.knowledge) ? 'disabled' : ''}>${form.label}</button>`).join('') +
    '</div>' + paths + (!unit.orders.length ? raze + demobilize : '') + '</details>';
}

let showPlotBuilding = false;
const objectiveState = { own: 'Под вашим контролем', opponent: 'Занят противником', contested: 'Оспаривается',
  unknown: 'Вне обзора', neutral: 'Свободен' };
function landCard(k) {
  const objective = sharedSnapshot?.match?.objectives?.find((item) => item.k === k);
  const label = objective ? '<p class="description">' + esc(objective.name) + ' · ' + objectiveState[objective.control] + '</p>' : '';
  if (!house.seen[k]) return '<h2>' + (objective ? esc(objective.name) : 'Неизведанная земля') + '</h2>' +
    '<p class="description">Подведите разведчиков, чтобы открыть местность.</p>';
  const localTerrain = terrainAt(k);
  if (!localTerrain) return '<h2>Земля</h2><p class="description">Загружается участок карты.</p>';
  const { resource: deposit, ground: terrain, sacred: site } = localTerrain;
  const detail = shared && inspection?.k === k ? inspection : null;
  const post = world.outposts[k];
  const project = post && outposts[post.kind];
  const work = terrainWork(terrain, deposit);
  const city = shared ? world.cities[detail?.cityId] : ownCities().filter((candidate) => plotPlans(world, house, candidate, k).length)
    .sort((a, b) => distance(a.k, k) - distance(b.k, k) || a.k - b.k)[0];
  const plans = shared ? detail?.plans ?? [] : city ? plotPlans(world, house, city, k) : [];
  const roadCity = shared ? world.cities[detail?.roadCityId] : world.cities[post?.house === actor ? post.city : house.capital];
  const roads = shared ? detail?.roads : roadCity && roadPlan(world, house, roadCity, k);
  const projectCity = ownCities().find((place) => place.queue.some((item) => item.plot === k));
  const pending = projectCity && cityWorkRows(projectCity).find(({ item }) => item.plot === k);
  const heading = project?.label || site || (deposit === 'Iron' ? 'Железное месторождение' : terrainNames[terrain]);
  const profiles = post && outpostProfiles[post.kind];
  const profile = profiles?.[post.specialty];
  const modified = post?.kind === 'mine' ? post.specialty === 'industry' ? 3 : post.specialty === 'guard' ? -1 : 0 : 0;
  const income = work && (!project || project.yield) ? facts([[post?.specialty === 'industry' ? 'Добыча при двух работниках' : 'Добыча при работнике',
    display((project?.yield ?? work.yield) + modified) + ' · ' +
      materials[post?.specialty === 'export' ? 'silver' : outposts[work.project].material].toLowerCase()]]) : '';
  const specialization = profiles && post.house === actor && !post.occupiedBy && knows(house, profileKnowledge[post.kind]) && !profile
    ? '<details><summary>Специализация</summary><p class="description">' + costLabel(profileCost) + '</p>' +
      Object.entries(profiles).map(([key, item]) =>
        `<button data-action="specialize-outpost" data-kind="${key}" ${canPay(house.stock, profileCost) ? '' : 'disabled'}>
          ${item.label}</button><p class="description">${item.effect ?? 'Повышает отношение выбранного бога, пока святилище снабжается.'}</p>`).join('') + '</details>' : '';
  const rights = rightsNames[detail?.rights ?? rightsAt(k)] ?? 'Разведанная земля';
  const quest = site && (shared ? detail?.questReason : questStatus(world, house, k));
  const rival = post && contacts().find((contact) => contact.id === post.house);
  const protection = post?.pvpProtection;
  const territorialClaim = post && post.house !== actor && !post.hostile && !post.occupiedBy &&
    !protection && !rival?.atWar && !rival?.pact?.accepted &&
    ownCities().some((town) => !town.occupiedBy && distance(town.k, k) <= 7);
  const claimButton = territorialClaim ? '<details><summary>Пограничный спор</summary>' +
    '<p class="description">Объявите войну за этот аванпост. Удерживайте его снабжённой дружиной шесть игровых часов для присоединения и заключения мира.</p>' +
    '<button data-action="war" data-goal="' + k + '" data-target="' + esc(post.house) + '">Объявить пограничную войну</button></details>' : '';
  const help = shared && (deposit === 'Iron' || post?.kind === 'mine') ?
    '<a class="kingdom-guide" href="' + esc(rulebook('iron', { tile: k })) + '">Справка о железной шахте</a>' : '';
  const secondaryDeposit = deposit === 'Iron' && site && !project ? '<h3>Железное месторождение</h3>' : '';
  return `<p class="description">${rights} · ${col(k)} / ${row(k)}</p><h2>${esc(heading)}</h2>` + label + secondaryDeposit + help +
    income + (protection ? '<p class="description">' + esc(protection) + '</p>' : '') +
    (post?.supply !== undefined ? facts([['Снабжение', post.supply + '%']]) : '') +
    (post?.damaged && post.house === actor && !post.occupiedBy ? '<p class="description">Повреждён · добыча вдвое меньше</p>' +
      `<button data-action="repair-post" ${canPay(house.stock, repairQuote()) ? '' : 'disabled'}>
      Отремонтировать · ${costLabel(repairQuote())}</button>` : '') +
    (profile ? '<p class="description">Профиль · ' + profile.label.toLowerCase() + '</p>' : '') + specialization + claimButton +
    (world.roads?.[k]?.bridge ? '<p class="description">Мост</p>' : '') +
    (roads ? `<div class="actions" data-source="${roadCity.k}">` + projectButton('road', 'road', roads, roadCity) +
      (roads.bridges?.length ? '<p class="description">Мостов по пути · ' + roads.bridges.length + '</p>' : '') + '</div>' : '') +
    (pending ? '<section class="plot-order"><p class="description">В очереди · ' + esc(pending.item.label) + '</p>' +
      '<p class="description">' + esc(pending.blocked ?? pending.status) + (pending.eta ? ' · ' + finishTime(pending.eta) : '') + '</p>' +
      `<button data-action="needed-building" data-city="${projectCity.k}">К очереди города</button></section>` : '') +
    (site && (shared ? detail?.questAvailable : questAvailable(world, house, k)) ? '<button data-action="sacred-quest">Пройти испытание</button>' :
      typeof quest === 'string' ? '<p class="description">' + esc(quest) + '</p>' : '') +
    (city && plans.length ? (showPlotBuilding ? `<div class="actions" data-source="${city.k}">` +
        plans.map((kind) => projectButton('develop', kind, outposts[kind] || foundationProject(house), city)).join('') + '</div>'
      : '<button data-action="plot-build">Строительство</button>') : '');
}

let developmentTab = 'studies';
let developmentOpener;
let developmentTitle;
let developmentHero;
const developmentPointers = new Set();
const knowledgeView = newKnowledgeView();
const knowledgeOptions = () => ({ order: developmentOrder, enabled: !world.result, extra: knowledgeSpecialties, showPoints: false });

function developmentOrder(label, command, { primary, locked, fields = '', showReason = true } = {}) {
  const reason = world.result ? 'Сезон завершён.' : locked;
  return '<form class="clan-order" data-development-order="' + esc(JSON.stringify(command)) + '">' + fields +
    `<button type="submit" data-progress="${esc(command.action)}" data-kind="${esc(command.kind ?? '')}"
      ${primary ? 'class="primary"' : ''} ${reason ? 'disabled' : ''}>${esc(label)}</button>` +
    (reason && (showReason || world.result) ? '<p class="description">' + esc(reason) + '</p>' : '') + '</form>';
}

function knowledgeSpecialties(path) {
  const progress = progressOf(house);
  const specialties = Object.entries(masterySpecializations).filter(([, item]) => item.path === path);
  if (!specialties.length) return '';
  return `<details class="study" data-development-disclosure="mastery"><summary>Специализации · ${progress.mastery[path] || 0} / 20</summary>` +
    specialties.map(([kind, item]) => {
      const { available, reason } = masteryStatus(house, kind);
      const chosen = progress.specializations?.includes(kind);
      return `<div class="study"><strong>${item.label}</strong><p class="description">${item.effect}</p>` +
        (chosen ? '<p>Действует</p>' :
          developmentOrder('Выбрать', { action: 'mastery', kind }, { locked: available ? '' : reason })) + '</div>';
    }).join('') + '</details>';
}

function knowledgeList() {
  return renderKnowledge(house, knowledgeView, knowledgeOptions());
}

function traditionList() {
  return traditionChoices(house, (kind, status) =>
    developmentOrder('Принять', { action: 'tradition', kind }, { locked: status.reason }));
}

function titleCard() {
  return '<p class="description">Управление · ' + forecast.admin.used + ' / ' + forecast.admin.capacity +
    ' · Эффективность ' + forecast.admin.efficiency + '%</p>' +
    titleLadder(house, (next) => developmentOrder('Принять титул', { action: 'title' }, {
      primary: true, locked: next.available ? '' : 'Выполните требования к титулу.',
    }), developmentTitle) +
    (titles[house.title].capacity >= 48 ? '<div class="clan-title-laws"><h3>Законы</h3>' + Object.entries(laws).map(([kind, law]) =>
      `<section class="study"><strong>${law.label}</strong><p class="description">${law.effect}</p>` +
      (house.law === kind ? '<p>Действует</p>' : developmentOrder('Принять · 10', { action: 'law', kind }, {
        locked: house.accounts.influence < 10 ? 'Нужно 10 влияния.' : '',
      })) + '</section>').join('') + '</div>' : '');
}

function heroCard() {
  return heroCollection(house, { selected: developmentHero, cities: ownCities(),
    units: ownUnits(), order: developmentOrder, enabled: !world.result });
}

function saga() {
  return sagaTimeline(house, ({ k }) => '<button type="button" data-development-locate="' + k + '">На карте</button>');
}

function seasonResult() {
  const ranking = world.result?.ranking;
  if (!ranking?.length) return '';
  const awards = world.result.awards ?? [];
  const match = world.result.match;
  const winners = match && ranking.filter(({ id }) => match.players.includes(id)).map(({ name }) => name).join(', ');
  const merit = match?.mode === 'straits' ? 'проливы' : match?.mode === 'capitals' ? 'столицы' : 'слава';
  return '<h3>' + (match ? 'Итоги матча' : 'Итоги сезона') + '</h3>' +
    (winners ? '<p class="description">' + (match.winners?.length > 1 ? 'Первое место разделили' : 'Победа') + ' · ' +
      esc(winners) + '. ' + esc(lobbyOptions.victory[match.mode]) + '.</p>' : '') +
    '<ol class="saga">' + ranking.map((item) =>
    `<li${item.rank ? ' value="' + item.rank + '"' : ''}><strong>${esc(item.name)}</strong> · ${match ? merit + ' ' + item.matchScore : item.glory + ' славы'} · ${esc(item.title)}</li>`).join('') + '</ol>' +
    (awards.length ? '<h3>Отличия сезона</h3><ul class="saga">' + awards.map((item) =>
      `<li><strong>${esc(item.title)}</strong> · ${esc(item.names.join(', '))}</li>`).join('') + '</ul>' : '');
}

function developmentContents() {
  const tabs = { studies: knowledgeList, traditions: traditionList, title: titleCard, heroes: heroCard, saga };
  return (developmentTab === 'saga' ? seasonResult() : '') + tabs[developmentTab]() +
    (developmentTab === 'studies' && progressOf(house).studies?.length ?
      '<details class="study" data-development-disclosure="queue"><summary>Очередь знаний</summary><ol class="saga">' + progressOf(house).studies.map((key) =>
        `<li><button type="button" data-action="needed-knowledge" data-kind="${esc(key)}">${esc(knowledge[key].label)}</button></li>`).join('') +
      '</ol></details>' : '');
}

function renderDevelopment(reset = false) {
  if (!developmentWorkspace.open || developmentPointers.size) return;
  const accountIcons = { knowledge: 'knowledge', influence: 'diplomacy', favour: 'gods', glory: 'bell' };
  $('development-resources').innerHTML = Object.entries(accounts).map(([key, label]) =>
    '<div title="' + label + '"><dt><i class="' + icon(accountIcons[key]) + '" aria-hidden="true"></i>' +
    '<span class="clan-resource-full">' + label + '</span>' +
    (key === 'favour' ? '<span class="clan-resource-short" aria-hidden="true">Благоскл.</span>' : '') +
    '</dt><dd>' + display(house.accounts[key]) + '</dd></div>').join('');
  for (const button of $('development-tabs').querySelectorAll('[data-development-tab]'))
    button.setAttribute('aria-pressed', button.dataset.developmentTab === developmentTab);

  const pane = $('development-content');
  const focused = document.activeElement;
  const attributes = !reset && pane.contains(focused) ?
    [...focused.attributes].filter(({ name }) => name.startsWith('data-') || name === 'name') : [];
  const focusedKnowledge = !reset && ['.knowledge-detail', '.knowledge-plan'].find((selector) => focused.matches(selector) && pane.contains(focused));
  const top = reset ? 0 : pane.scrollTop;
  const disclosures = new Set([...pane.querySelectorAll('[data-development-disclosure][open]')].map(({ dataset }) =>
    dataset.developmentDisclosure));
  const targets = new Map(!reset ? [...pane.querySelectorAll('select[name]')].map((input) =>
    [input.form?.dataset.developmentOrder, input.value]) : []);
  pane.innerHTML = developmentContents();
  if (developmentTab === 'studies') bindKnowledge(pane, house, knowledgeView, knowledgeOptions());
  for (const input of pane.querySelectorAll('select[name]')) {
    const value = targets.get(input.form?.dataset.developmentOrder);
    if ([...input.options].some((option) => option.value === value)) input.value = value;
  }
  for (const detail of pane.querySelectorAll('[data-development-disclosure]'))
    detail.open = !reset && disclosures.has(detail.dataset.developmentDisclosure);
  pane.scrollTop = top;
  if (focusedKnowledge) pane.querySelector(focusedKnowledge)?.focus({ preventScroll: true });
  else if (attributes.length) {
    const next = [...pane.querySelectorAll(focused.localName + ':not(:disabled)')].find((element) =>
      attributes.every(({ name, value }) => element.getAttribute(name) === value));
    next?.focus({ preventScroll: true });
  }
}

function openDevelopment(tab = 'studies', kind) {
  if (!chart) return;
  const alreadyOpen = developmentWorkspace.open;
  if (!alreadyOpen) {
    developmentOpener = document.activeElement;
    developmentWorkspace.showModal();
  }
  developmentTab = tab;
  if (kind) chooseKnowledge(knowledgeView, kind);
  for (const id of navIds) $(id).setAttribute('aria-pressed', id === 'development');
  announce();
  renderDevelopment(true);
  if (kind) $('development-content').querySelector('.knowledge-detail')?.focus();
}

let commerceTab = 'market';
function contacts() {
  if (shared) return sharedSnapshot.contacts;
  return Object.values(world.houses).filter((other) => other.id !== actor &&
    (house.seen[other.capital] || enemyOf(world, actor, other.id) || pactWith(world, actor, other.id))).map((other) => ({
    id: other.id, name: world.cities[other.capital].name, atWar: enemyOf(world, actor, other.id),
    truce: world.truces?.[[actor, other.id].sort().join('/')] ?? null,
    pact: pactWith(world, actor, other.id),
    aim: warAim(world, actor, other.id),
    occupied: Object.values(world.outposts).filter((post) => post.house === other.id && post.occupiedBy === actor),
  }));
}

const offerMaterials = Object.entries(materials).filter(([key]) => key !== 'silver');
const materialOptions = (values) => values.map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
const tradeState = () => shared ? sharedSnapshot.trade : marketView(world, actor, (k) => visibleTo(world, house, k));

function marketAccess() {
  if (!knows(house, 'logistics'))
    return '<p class="description">Рынок открывает «Купеческое дело».</p>' + knowledgeLink('logistics');
  const available = ownCities().filter((city) => !city.occupiedBy);
  const started = available.find((city) => city.queue.some(({ kind }) => kind === 'market'));
  const city = started ?? available.find((place) => place.k === house.capital) ?? available[0];
  if (!city) return '<p class="description">Для рынка нужно свободное от оккупации поселение.</p>';
  return '<p class="description">' + (started ? 'Рынок стоит в очереди города «' + esc(city.name) + '».' :
    'Для торговли постройте рынок в одном из поселений.') + '</p>' +
    `<button data-action="needed-building" data-kind="market" data-city="${city.k}">${started ? 'К очереди города' : 'К стройке рынка'}</button>`;
}

function marketCard(trade) {
  const prices = Object.entries(trade.prices).map(([key, value]) => [materials[key], display(value) + ' серебра']);
  const entries = trade.offers.map((offer) =>
    `<li><strong>${materials[offer.material]} · ${offer.amount}</strong><p class="description">${esc(offer.seller)} · ${offer.price} серебра</p>
    ${offer.own || trade.open ? `<button data-market="${offer.own ? 'withdraw-offer' : 'buy'}" data-id="${offer.id}">${offer.own ? 'Снять' : 'Купить'}</button>` : ''}</li>`
  );
  const offers = entries.length ? '<ul class="trade-list">' + entries.join('') + '</ul>' :
    '<p class="description">На рынке пока нет предложений.</p>';
  const fair = trade.open && trade.fair;
  return (trade.open ? '' : marketAccess()) + (fair ? `<section class="study"><h3>Странствующие торговцы</h3>
    <p>${materials[fair.material]} · ${fair.amount} за ${fair.price} серебра</p>
    <button data-market="buy-fair" data-day="${fair.day}" ${fair.bought || house.stock.silver < fair.price ? 'disabled' : ''}>
    ${fair.bought ? 'Куплено' : 'Купить припасы'}</button></section>` : '') +
    (prices.length ? '<h3>Последние цены за единицу</h3>' + facts(prices) : '') + offers +
    (trade.open && !trade.arrivalTradeRestriction ? '<h3>Продать ресурсы</h3><form class="trade-form" data-market-form="sell">' +
      '<label>Ресурс<select name="material">' + materialOptions(offerMaterials) + '</select></label>' +
      '<label>Количество<input name="amount" type="number" value="10" min="1" max="500" required></label>' +
      '<label>Цена в серебре<input name="price" type="number" value="30" min="1" max="10000" required></label>' +
      '<button class="primary">Выставить на рынок</button></form>' : '');
}

const dealStates = { offered: 'Предложен', waiting: 'Ожидает ресурсов или доставки', travel: 'Караван в пути',
  blocked: 'Маршрут заблокирован', intercepted: 'Караван перехвачен', 'sea-danger': 'Морское чудовище',
  'awaiting-toll': 'Ожидает серебра для пошлины', 'awaiting-arrival': 'Ждёт окончания стартовой поддержки' };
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
  if (trade.arrivalTradeRestriction) return list;
  if (!trade.open || !potential.length) return list + '<p class="description">Для прямого обмена нужны рынок и контакт с мирным домом.</p>';
  return list + '<form class="trade-form" data-market-form="offer-deal"><label>Партнёр<select name="buyer">' +
    potential.map(({ id, name }) => `<option value="${esc(id)}">${esc(name)}</option>`).join('') + '</select></label>' +
    '<label>Предлагаем<select name="material">' + materialOptions(offerMaterials) + '</select></label>' +
    '<label>Количество<input name="amount" type="number" value="10" min="1" max="500" required></label>' +
    '<label>Получаем<select name="wanted">' + materialOptions(Object.entries(materials).reverse()) + '</select></label>' +
    '<label>Количество<input name="receiving" type="number" value="20" min="1" max="500" required></label>' +
    '<label><input name="recurring" type="checkbox" ' + (canSignTradeRoutes(house) ? '' : 'disabled') + '> Регулярный маршрут</label>' +
    '<button class="primary">Предложить обмен</button></form>';
}

function diplomacyCard() {
  const known = contacts();
  if (!matchPolicy(world, 'diplomacy')) return '<p class="description">' + (world.rules.diplomacy === 'teams' ?
    'Альянсы закреплены на весь матч. Члены одного альянса помогают друг другу и сражаются с другим альянсом.' :
    'Договоры и перемирия отключены. Остальные участники — противники.') + '</p>' +
    (known.length ? '<ul class="trade-list">' + known.map((contact) =>
      '<li><strong>' + esc(contact.name) + '</strong> · ' + (contact.pact?.accepted ? 'Союзник' : 'Противник') + '</li>').join('') + '</ul>' : '');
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
    const aim = contact.aim;
    const objective = aim ? '<p>Цель войны · аванпост ' + col(aim.k) + ' / ' + row(aim.k) +
      ' · удержание ' + aim.held + ' / ' + aim.required + ' ч</p>' : '';
    return `<li><strong>${esc(contact.name)}</strong><p class="description">${contact.atWar ? 'Война' : 'Мир'}</p>
      <button data-action="${action}" data-target="${esc(contact.id)}"
        ${contact.truce === actor || action === 'war' && contact.pvpProtection ? 'disabled' : ''}>
      ${contact.truce === actor ? 'Предложение отправлено' : labels[action]}</button>
      ${contact.pvpProtection ? '<p class="description">' + esc(contact.pvpProtection) + '</p>' : ''}${objective}${options}${terms}</li>`;
  }).join('') + '</ul>';
}

function commerceCard() {
  const trade = tradeState();
  const tabs = { market: 'Рынок', contracts: 'Договоры', diplomacy: 'Дипломатия' };
  return '<h2>Торговля и договоры</h2><nav class="objects" aria-label="Торговля и договоры">' +
    Object.entries(tabs).map(([key, label]) =>
      `<button data-commerce-tab="${key}" aria-pressed="${commerceTab === key}">${label}</button>`).join('') + '</nav>' +
    (commerceTab !== 'diplomacy' && trade.arrivalTradeRestriction ?
      '<p class="description">' + esc(trade.arrivalTradeRestriction) + '</p>' : '') +
    (commerceTab === 'market' ? marketCard(trade) : commerceTab === 'contracts' ? contractsCard(trade) : diplomacyCard());
}

function pantheonCard() {
  if (!matchPolicy(world, 'mythology')) return '<h2>Пантеон</h2><p class="description">Мифология выключена правилами матча.</p>';
  const pantheon = pantheonOf(house);
  const active = Object.keys(gods).filter((kind) => blessing(world, house, kind)).length;
  const offer = (kind, god) => {
    const current = blessing(world, house, kind);
    const target = god.target === 'company' ? currentUnit() : null;
    const hint = ritualStatus(world, house, kind) ||
      (god.target === 'company' && target?.house !== actor ? 'Выберите на карте свою дружину.' : '');
    return `<section class="study"><h3>${god.label} <small>${pantheon.regard[kind] ?? 0} / 100</small></h3>
      <p class="description">${god.effect}</p>
      ${current && !world.result ? '<p>Действует ещё <span data-eta="' + economyDeadline(current.until - world.tick) + '">' +
        duration(economyDeadline(current.until - world.tick) - clockNow()) + '</span></p>' : ''}
      <button data-ritual="${kind}" ${hint || world.result ? 'disabled' : ''}>${god.rite}</button>
      <small>${materials[god.material]} ${god.amount} · благосклонность ${god.favour}</small>
      ${hint ? '<p class="description">' + esc(hint) + '</p>' : ''}</section>`;
  };
  const relics = Object.values(house.relics ?? {});
  return '<h2>Пантеон</h2>' + facts([['Благосклонность', house.accounts.favour], ['Действуют', active + ' / 3']]) +
    Object.entries(gods).map(([key, god]) => offer(key, god)).join('') +
    (relics.length ? '<h3>Реликвии</h3>' + relics.map((relic) =>
      `<section class="study"><strong>${esc(relic.name)}</strong><p class="description">${esc(relic.description)}</p></section>`).join('') : '');
}

function matchBriefing() {
  if (!world.rules?.mapType) return '';
  const mode = world.rules.victory, control = sharedSnapshot?.match;
  const task = { straits: 'Удерживайте два пролива снабжёнными дружинами 20 минут.',
    capitals: 'Захватите все исходные столицы противников.', fame: 'Наберите больше славы к завершению матча.' }[mode];
  const held = control?.heldSeconds ? '<p class="description">Удержание · ' + duration(control.heldSeconds * 1000) + ' / 20 мин.</p>' : '';
  const targets = control?.objectives?.length ? '<ul class="trade-list daily-list">' + control.objectives.map((objective) =>
    '<li><strong>' + esc(objective.name) + '</strong><p class="description">' + objectiveState[objective.control] + '</p>' +
    '<button data-locate="' + objective.k + '" data-object="land">К проливу</button></li>').join('') + '</ul>' : '';
  return '<section class="study"><h3>' + esc(lobbyOptions.victory[mode]) + '</h3><p class="description">' + task + '</p>' + held + targets + '</section>';
}

function arrivalBriefing() {
  const arrival = sharedSnapshot?.arrival;
  if (!arrival || world.result || !arrival.protectedUntil && !arrival.boostPercent && !arrival.finale) return '';
  const time = (deadline) => '<span data-eta="' + deadline + '">' + duration(deadline - clockNow()) + '</span>';
  return '<section class="study"><h3>' + (arrival.finale ? 'Участие в финале' : 'Новая высадка') + '</h3>' +
    (arrival.protectedUntil ? '<p>Защита от нападений · ' + (arrival.finale ? 'до конца сезона' : 'ещё ' +
      time(arrival.protectedUntil)) + '.</p><p class="description">Разведка, строительство и сражения с нейтральными противниками доступны.</p>' : '') +
    (arrival.boostPercent ? '<p>Догоняющее развитие · +' + arrival.boostPercent + '% к базовому хозяйству, ещё до ' +
      time(arrival.boostUntil) + '.</p>' : '') +
    (arrival.finale ? '<p class="description">Финальные испытания проходят вне общего рейтинга.</p>' : arrival.protectedUntil ?
      '<button data-action="renounce-protection">Отказаться от защиты</button>' : '') + '</section>';
}

function kingdomCard() {
  const cities = ownCities();
  const posts = Object.values(world.outposts).filter((post) => post.house === actor);
  const work = cities.flatMap((city) => cityWorkRows(city).map((row) => ({ ...row, city })));
  const stuck = work.filter((row) => row.blocked);
  const next = work.filter((row) => row.eta).sort((a, b) => a.eta - b.eta);
  const units = ownUnits();
  const free = units.filter((unit) => !unit.orders.length && !unit.autoScout);
  const scouts = units.filter((unit) => unit.autoScout?.status === 'paused' || unit.autoScout?.status === 'waiting');
  const newEvents = eventsSinceVisit();
  const urgent = house.events.filter((event) => event.id > (lastReadEvent ?? visitCutoff ?? 0) &&
    ['war', 'battle', 'diplomacy', 'blocked'].includes(event.kind));
  const distinctUrgent = new Map(urgent.slice().reverse().map((event) => [eventKey(event), event]));
  const cityLink = ({ city, item }) => '<button data-locate="' + city.k + '" data-object="city" data-queue-tab="' +
    (item.action === 'recruit' ? 'army' : 'construction') + '">К заказу</button>';
  const unitLink = (unit) => '<button data-locate="' + unit.k + '" data-object="unit" data-company="' + esc(unit.id) +
    '">К дружине</button>';
  const decisions = [
    ...(provisionsShortage() ? ['<li><strong>Мало провизии</strong><p class="description">Запасов меньше чем на четыре игровых часа.</p>' +
      '<button data-action="provisions-shortage">К запасам</button></li>'] : []),
    ...[...distinctUrgent.values()].sort((a, b) => b.id - a.id).slice(0, 3)
      .map((event) => '<li><strong>' + esc(event.text) + '</strong> ' + eventLink(event) + '</li>'),
    ...stuck.slice(0, 4).map((row) => '<li><strong>' + esc(row.item.label) + ' · ' + esc(row.city.name) +
      '</strong><p class="description">' + esc(row.blocked) + '</p>' + cityLink(row) + '</li>'),
    ...scouts.slice(0, 3).map((unit) => '<li><strong>' + esc(unit.name || companies[unit.kind].label) +
      '</strong><p class="description">' + esc(unit.autoScout.reason) + '</p>' + unitLink(unit) + '</li>'),
  ];
  return '<h2>Королевство</h2>' + matchBriefing() + arrivalBriefing() +
    (newEvents.length ? '<button data-action="visit-events">С прошлого визита · ' + newEvents.length + '</button>' : '') +
    '<h3>Требуют решения</h3>' + (decisions.length ? '<ul class="trade-list daily-list">' + decisions.join('') + '</ul>' :
      '<p class="description">Срочных дел нет.</p>') +
    '<h3>Ближайшие завершения</h3>' + (next.length ? '<ul class="trade-list daily-list">' + next.slice(0, 5).map((row) =>
      '<li><strong>' + esc(row.item.label) + '</strong><p class="description">' + esc(row.city.name) +
      ' · <span data-eta="' + row.eta + '">' + duration(row.eta - clockNow()) + '</span></p>' + cityLink(row) + '</li>'
    ).join('') + '</ul>' : '<p class="description">Нет заказов с ожидаемым сроком.</p>') +
    '<h3>Свободные дружины <span class="daily-count">· ' + free.length + '</span></h3>' +
    (free.length ? '<ul class="trade-list daily-list">' + free.slice(0, 5).map((unit) =>
      '<li><strong>' + esc(unit.name || companies[unit.kind].label) + '</strong> ' + unitLink(unit) + '</li>').join('') + '</ul>' : '') +
    '<h3>Владения</h3>' + facts([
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
  const units = ownUnits().filter((unit) => armyFilter === 'all' || (!unit.orders.length && !unit.autoScout));
  return '<h2>Армия</h2><nav class="objects" aria-label="Список дружин">' +
    Object.entries({ all: 'Все', idle: 'Без приказов' }).map(([key, label]) =>
      `<button data-army-filter="${key}" aria-pressed="${armyFilter === key}">${label}</button>`).join('') +
    '</nav><ul class="trade-list">' + units.map((unit) =>
      `<li><strong>${esc(unit.name || companies[unit.kind].label)}</strong><p class="description">${unit.people} воинов ·
      ${unit.autoScout ? 'авторазведка' : unit.orders.length ? 'приказ в очереди' : 'свободна'}</p>
      <button data-locate="${unit.k}" data-company="${esc(unit.id)}" data-object="unit">К дружине</button></li>`
    ).join('') + '</ul>' + (!units.length ? '<p class="description">Список пуст.</p>' : '');
}

function selectionCard() {
  if (material) return resourceCard(material);
  if (view === 'commerce') return commerceCard();
  if (view === 'pantheon') return pantheonCard();
  if (view === 'kingdom') return kingdomCard();
  if (view === 'army') return armyCard();
  const unit = currentUnit();
  const units = tileUnits(selected);
  const city = world.cities[selected];
  let picker = '';
  if (city || units.length) {
    const labels = [
      ['land', 'Земля'],
      ...(city ? [['city', city.name]] : []),
      ...units.map((unit) => ['unit', (units.length > 1 && unit.name) || companies[unit.kind].label, unit.id]),
    ];
    picker = '<nav class="objects hex-objects" aria-label="Объекты на гексе">' + labels.map(([key, label, id]) =>
      `<button data-view="${key}" ${id ? 'data-company="' + esc(id) + '"' : ''}
        aria-pressed="${view === key && (!id || id === unit?.id)}">${esc(label)}</button>`).join('') + '</nav>';
  }
  if (view === 'city' && city) return picker + cityCard(city);
  if (view === 'unit' && unit) return picker + unitCard(unit);
  return picker + landCard(selected);
}

const seasonMarks = { 'Весна': '✿', 'Лето': '☀', 'Осень': '❧', 'Зима': '❄' };
const navIds = ['map-nav', 'kingdom-nav', 'commerce', 'army-nav', 'diplomacy-nav', 'development', 'pantheon'];

function updateClock() {
  if (document.hidden) return;
  const now = clockNow();
  for (const eta of document.querySelectorAll('[data-eta]'))
    eta.textContent = duration(Number(eta.dataset.eta) - now);
  for (const progress of document.querySelectorAll('[data-eta-progress]'))
    progress.value = Math.max(0, progress.max - (Number(progress.dataset.etaProgress) - now));
}

function render() {
  forecast = shared ? sharedSnapshot.forecast : resourceForecast(world, house);
  bookResources();
  const season = world.weather ?? forecast.season.label;
  const match = Boolean(world.rules?.mapType);
  const entry = sharedSnapshot;
  const days = entry?.totalDays ?? (Number.isFinite(entry?.end) ? Math.ceil((entry.end - entry.started) / (24 * HOUR)) : 30);
  const today = entry?.day ?? (Number.isFinite(entry?.started) ? Math.floor((clockNow() - entry.started) / (24 * HOUR)) + 1 :
    Math.floor(world.tick / 24) + 1);
  const running = match && !world.result ? 'До конца <span data-eta="' + entry.end + '">' + duration(entry.end - clockNow()) + '</span>' :
    shared ? 'День ' + Math.max(1, Math.min(days, today)) + ' / ' + days : 'Час ' + (world.tick + 1) + ' · ×' + trainingSpeed;
  $('season').innerHTML = `<i aria-hidden="true">${seasonMarks[season] ?? '◈'}</i><span><b>${esc(season)}</b>
    <small>${world.result ? match ? 'Матч завершён' : 'Сезон завершён' : running}</small></span>`;
  $('season').title = world.chapter ?? '';
  const currentNav = { kingdom: 'kingdom-nav', commerce: commerceTab === 'diplomacy' ? 'diplomacy-nav' : 'commerce',
    army: 'army-nav', pantheon: 'pantheon' }[view] ?? 'map-nav';
  if (currentNav === 'map-nav') mapView = view;
  for (const id of navIds) $(id).setAttribute('aria-pressed', id === (developmentWorkspace.open ? 'development' : currentNav));
  const previousUnit = world.companies[lastUnit];
  const returnUnit = $('return-unit');
  returnUnit.hidden = previousUnit?.house !== actor;
  returnUnit.disabled = view === 'unit' && currentUnit()?.id === lastUnit;
  if (previousUnit) returnUnit.title = 'Вернуться · ' + (previousUnit.name || companies[previousUnit.kind].label) +
    ' · ' + device.keys['return-unit'];
  const latest = house.events.find((event) => permittedNotification(event.kind));
  const eventTitles = { founding: 'Новости королевства', war: 'Военные события', battle: 'Бой на границе',
    season: world.result ? (match ? 'Итоги матча' : 'Итоги сезона') : 'Новое время года',
    incident: 'События королевства', myth: 'Священные события', trade: 'Торговля', diplomacy: 'Дипломатия' };
  $('event-heading').textContent = eventTitles[latest?.kind] ?? 'События';
  $('event-teaser').textContent = device.textAlerts ? latest?.text ?? '' : '';
  $('events').hidden = !latest;
  $('open-journal').toggleAttribute('data-unread', !!latest && latest.id !== lastReadEvent);
  const panel = $('selection');
  const detail = $('unit-detail')?.open;
  panel.parentElement.dataset.pane = view;
  const current = document.activeElement;
  const focused = panel.contains(current) && current?.matches('button') ? [...Object.entries(current.dataset)] : [];
  panel.innerHTML = selectionCard();
  if ($('unit-detail') && detail) showUnitDetails(true);
  if (focused.length) {
    const next = [...panel.querySelectorAll('button:not(:disabled)')].find((item) =>
      focused.every(([key, value]) => item.dataset[key] === value));
    next?.focus({ preventScroll: true });
  }
  renderDevelopment();
  updateClock();
  renderPractice();
  drawMap();
  refreshHints?.();
  rememberSession();
  inspectSelected();
}

function renderPractice() {
  const guide = $('practice-guide');
  if (trainingLesson) {
    const lesson = lessonObjective(world, house);
    if (!lesson) return;
    guide.hidden = practiceHidden;
    $('practice-task').textContent = lesson.title + ' · ' + (lesson.done ? 'Выполнено.' :
      world.result ? 'Учебное время истекло.' : lesson.detail);
    $('practice-action').textContent = lesson.done ? 'К книге знаний' : world.result ? 'Начать заново' : lesson.next.label;
    if (lesson.done) {
      try { localStorage.setItem('asgard.lobby.lesson.' + trainingLesson, 'done'); } catch {}
      practiceAction = () => { location.href = '/#book/lessons'; };
    } else if (world.result) {
      practiceAction = () => {
        try { localStorage.removeItem(storageKey); localStorage.removeItem(sessionKey()); } catch {}
        location.reload();
      };
    } else {
      practiceAction = () => {
        const { next } = lesson;
        if (next.pane) { openPane(next.pane, next.tab); return; }
        if (next.city) cityTab = next.city;
        go(next.tile, next.city ? 'city' : next.unit ? 'unit' : 'land', next.unit);
      };
    }
    $('practice-action').hidden = false;
    return;
  }
  const firstBattle = progressOf(house).deeds.some((item) => item.deed.startsWith('victory-'));
  guide.hidden = practiceHidden || !!world.result || (shared && firstBattle);
  if (guide.hidden) return;
  const iron = Object.keys(house.seen).map(Number).find((key) => terrainAt(key)?.resource === 'Iron');
  const mine = Object.values(world.outposts).some((post) => post.house === actor && post.kind === 'mine');
  const queued = ownCities().some((city) => city.queue.some((project) => project.kind === 'mine'));
  const learned = progressOf(house).learned.length > 0;
  let task;
  if (queued) {
    const town = ownCities().find((city) => city.queue.some((project) => project.kind === 'mine'));
    task = 'Шахта строится. Срок указан в очереди города.';
    $('practice-action').textContent = 'К очереди шахты';
    practiceAction = () => { cityTab = 'construction'; go(town.k, 'city'); };
  } else if (!mine && iron !== undefined) {
    task = 'Выберите железное месторождение и постройте шахту.';
    $('practice-action').textContent = 'К железной жиле';
    practiceAction = () => go(iron, 'land');
  } else if (!learned) {
    task = 'Откройте первое знание. Кузнечное дело учитывает построенную шахту.';
    $('practice-action').textContent = 'К знаниям';
    practiceAction = () => openDevelopment();
  } else if (!progressOf(house).practice.companies) {
    task = 'Зайдите в столицу и освободите жителей в экономике, чтобы собрать ополчение.';
    $('practice-action').textContent = 'К набору в столице';
    practiceAction = () => { cityTab = 'army'; go(house.capital, 'city'); };
  } else {
    task = 'До конца сезона развивайте клан. За достижения начисляется слава, записи видны в саге.';
    $('practice-action').textContent = 'К личной саге';
    practiceAction = () => openDevelopment('saga');
  }
  $('practice-task').textContent = task;
  $('practice-action').hidden = !practiceAction;
}

$('practice-action').onclick = () => practiceAction?.();
function setPracticeGuide(show) {
  practiceHidden = !show;
  $('settings-guide').checked = show;
  try { localStorage.setItem('asgard.kingdom.hide-guide', show ? '0' : '1'); } catch {}
  renderPractice();
}
$('practice-dismiss').onclick = () => setPracticeGuide(false);
$('settings-guide').checked = !practiceHidden;
$('settings-guide').onchange = ({ target }) => setPracticeGuide(target.checked);
$('open-help').onclick = () => $('kingdom-help').showModal();
$('open-settings').onclick = () => $('kingdom-settings').showModal();

function showUnitDetails(show) {
  $('unit-detail').open = show;
  $('selection').querySelector('[data-action="formation-panel"]')?.setAttribute('aria-expanded', show);
}

$('selection').onclick = async ({ target }) => {
  const button = target.closest('button');
  if (!button || (button.form && button.type === 'submit')) return;
  const { action, cityTab: tab, view: object, order: type, kind, job, delta,
    market: marketAction, commerceTab: tradeTab, ritual, locate, armyFilter: filter, pact, company, index, to } = button.dataset;
  if (action === 'needed-knowledge') {
    openDevelopment('studies', kind);
    return;
  }
  if (action === 'needed-building') {
    const k = button.dataset.city === undefined ? selected : Number(button.dataset.city);
    if (world.cities[k]?.house !== actor) return;
    cityTab = 'construction';
    go(k, 'city');
    const target = kind && $('selection').querySelector(`[data-order="build"][data-kind="${kind}"]`);
    if (target) {
      const wrapper = target.closest('.project-choice');
      wrapper.tabIndex = -1;
      wrapper.focus();
    }
    return;
  }
  if (['project-edit', 'project-confirm', 'project-keep', 'project-move', 'project-cancel'].includes(action)) {
    const position = Number(index);
    const city = world.cities[selected];
    const item = city?.queue?.[position];
    if (!item || city.house !== actor) return;
    const key = cityProjectKey(city, item, position);
    if (action === 'project-move' || action === 'project-cancel') {
      const expected = item.id === undefined ? { action: item.action, kind: item.kind, plot: item.plot, left: item.left } : { id: item.id };
      if (await order({ action: action === 'project-move' ? 'move-project' : 'cancel-project',
        city: city.k, index: position, to: to === undefined ? undefined : Number(to), expected })) {
        cityQueueEdit = null;
        confirmProjectCancel = false;
        render();
      }
    } else {
      cityQueueEdit = action === 'project-edit' && cityQueueEdit === key ? null : key;
      confirmProjectCancel = action === 'project-confirm';
      render();
      const focusAction = confirmProjectCancel ? 'project-cancel' : 'project-edit';
      $('selection').querySelector(`[data-action="${focusAction}"][data-index="${index}"]`)?.focus({ preventScroll: true });
    }
    return;
  }
  if (pact) {
    await order({ action: pact, kind, target: button.dataset.target, k: Number(button.dataset.plot) });
    return;
  }
  if (locate !== undefined) {
    if (cityTabs.includes(button.dataset.queueTab)) cityTab = button.dataset.queueTab;
    go(company && world.companies[company]?.house === actor ? world.companies[company].k : Number(locate),
      button.dataset.object, company);
    return;
  }
  if (action === 'visit-events') {
    openJournal(true);
    return;
  }
  if (action === 'provisions-shortage') {
    $('resources').querySelector('[data-material="provisions"]').click();
    return;
  }
  if (action === 'event-location') {
    go(Number(button.dataset.eventTile), 'land');
    return;
  }
  if (ritual) {
    await order({ action: 'ritual', kind: ritual, k: selected, unit: currentUnit()?.id });
    return;
  }
  if (marketAction) {
    await order(marketAction === 'buy-fair' ? { action: marketAction, day: Number(button.dataset.day) } :
      { action: marketAction, id: button.dataset.id });
    return;
  }
  if (type) {
    const source = button.closest('[data-source]');
    if (await order({ action: type, city: source ? Number(source.dataset.source) : selected, kind, k: selected }))
      announce('Приказ принят.');
    return;
  }
  if (job) {
    await order({ action: 'workers', city: selected, job, count: world.cities[selected].workers[job] + Number(delta) });
    const same = $('selection').querySelector(`[data-job="${job}"][data-delta="${delta}"]:not(:disabled)`);
    same?.focus({ preventScroll: true });
    return;
  }
  if (tab) {
    cityTab = tab;
    if (document.querySelector('.kingdom-desk').dataset.size === 'compact') setDeskSize('half');
  }
  if (tradeTab) commerceTab = tradeTab;
  if (filter) armyFilter = filter;
  if (object) {
    if (view !== object || selectedUnit !== company) editQueue = false;
    view = object;
    if (company) selectedUnit = company;
    if (object === 'unit' && currentUnit()?.house === actor) lastUnit = currentUnit().id;
    clearTargeting();
    if (object === 'unit' && document.querySelector('.kingdom-desk').dataset.size === 'compact') setDeskSize('half');
    showPlotBuilding = false;
  }
  if (action === 'march') marching = currentUnit().id;
  if (action === 'attack') attacking = currentUnit().id;
  if (action === 'expedition') expedition = currentUnit().id;
  if (marching || attacking || expedition) setDeskSize('half');
  if (action === 'cancel-target') clearTargeting();
  if (action === 'confirm-march') {
    const unit = world.companies[marching];
    const path = unit && availableRoutes(unit).paths.get(marchTarget);
    if (!path) {
      marchTarget = null;
      announce('Обстановка изменилась. Выберите доступную цель.');
      render();
    } else if (await order({ action: 'march', unit: unit.id, path })) {
      clearTargeting();
      announce('Переход поставлен в очередь.');
      render();
    }
    return;
  }
  if (action === 'auto-scout-start' || action === 'auto-scout-stop') {
    await order({ action: 'auto-scout', unit: currentUnit().id, enabled: action === 'auto-scout-start' });
    return;
  }
  if (action === 'edit-queue') editQueue = !editQueue;
  if (action === 'formation-panel') {
    const show = !$('unit-detail').open;
    showUnitDetails(show);
    if (show) $('unit-detail').scrollIntoView({ block: 'nearest' });
    return;
  }
  if (action === 'confirm-attack' && battle) {
    if (await order({ action: 'attack', unit: attacking, target: battle.target })) {
      battle = null;
      attacking = null;
      render();
    }
    return;
  }
  if (['war', 'offer-truce', 'accept-truce'].includes(action)) {
    const goal = button.dataset.goal;
    await order({ action, target: button.dataset.target, ...(goal !== undefined && { goal: Number(goal) }) });
    return;
  }
  if (action === 'renounce-protection') {
    if (confirm('Отказаться от защиты? Другие кланы смогут атаковать вас. Восстановить защиту нельзя.')) await order({ action });
    return;
  }
  if (action === 'sacred-quest') {
    await order({ action, k: selected });
    return;
  }
  if (action === 'specialize-outpost') {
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
  if (action === 'intercept' || action === 'escort') {
    await order({ action, unit: currentUnit().id, id: button.dataset.id });
    return;
  }
  if (action === 'confirm-raze') {
    button.textContent = 'Подтвердить разбор · древесина 20 · серебро 20';
    button.dataset.action = 'raze-outpost';
    return;
  }
  if (action === 'confirm-razing-city') {
    button.textContent = 'Разрушить · древесина 60 · провизия 60 · серебро 80';
    button.dataset.action = 'raze-city';
    return;
  }
  if (action === 'move-order' || action === 'remove-order') {
    const unit = currentUnit();
    const task = unit.orders[Number(index)];
    if (!task) return;
    await order({ action, unit: unit.id, index: Number(index), to: to === undefined ? undefined : Number(to),
      expected: { id: task.id, action: task.action, k: task.k, target: task.target } });
    return;
  }
  if (['occupy', 'raid', 'fortify', 'cancel-orders', 'formation', 'siege', 'demobilize', 'raze-city', 'raze-outpost', 'company-path', 'queue-task'].includes(action)) {
    await order({ action, kind, unit: currentUnit().id });
    if (['formation', 'company-path'].includes(action) && $('unit-detail')) showUnitDetails(true);
    return;
  }
  if (action === 'plot-build') { showPlotBuilding = true; changeLayer('resources'); setDeskSize('half'); }
  announce();
  render();
  if (tab || object) $('selection').querySelector(tab ? `[data-city-tab="${tab}"]` : `[data-view="${object}"][aria-pressed=true]`)?.focus({ preventScroll: true });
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
      project: data.project || null, buyMissing: data.buyMissing === 'on',
      repairs: data.repairs === 'on', garrison: data.garrison === 'on' })) announce('Приоритет сохранён.');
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
  if (!button || !chart) return;
  document.querySelector('.kingdom-desk').hidden = false;
  material = material === button.dataset.material ? null : button.dataset.material;
  clearTargeting();
  if (material) setDeskSize('half');
  render();
  $('resources').querySelector(`[data-material="${button.dataset.material}"]`).focus({ preventScroll: true });
};
$('capital').onclick = () => go(house.capital, 'city');
$('return-unit').onclick = () => {
  const unit = world?.companies[lastUnit];
  if (unit?.house === actor) go(unit.k, 'unit', unit.id);
};
function openPane(next, tab) {
  if (!chart) return;
  material = null;
  clearTargeting();
  view = next;
  if (tab) commerceTab = tab;
  document.querySelector('.kingdom-nav').classList.remove('expanded');
  $('more-nav').setAttribute('aria-expanded', 'false');
  setDeskSize('half');
  render();
}

$('development').onclick = () => openDevelopment();
$('development-close').onclick = () => developmentWorkspace.close();
developmentWorkspace.onclose = () => {
  const unit = view === 'unit' && selectedUnit && world.companies[selectedUnit];
  if (unit?.house === actor) selected = unit.k;
  else if (view === 'unit' && selectedUnit && !unit) {
    selectedUnit = undefined;
    view = 'land';
  }
  developmentPointers.clear();
  render();
  if (developmentOpener?.isConnected && developmentOpener !== document.body) developmentOpener.focus({ preventScroll: true });
  else $('map').focus({ preventScroll: true });
};
developmentWorkspace.addEventListener('pointerdown', (event) => {
  if (event.target.closest('[data-knowledge-viewport]')) developmentPointers.add(event.pointerId);
});
for (const type of ['pointerup', 'pointercancel'])
  window.addEventListener(type, (event) => developmentPointers.delete(event.pointerId), true);
developmentWorkspace.onclick = ({ target }) => {
  const button = target.closest('button');
  if (!button || button.disabled || button.type === 'submit' && button.form) return;
  const { developmentTab: tab, developmentTitle: title, developmentHero: hero,
    developmentLocate: locate, action, kind } = button.dataset;
  if (tab) {
    developmentTab = tab;
    announce();
    renderDevelopment(true);
  } else if (title || hero) {
    if (title) developmentTitle = title;
    else developmentHero = hero;
    announce();
    renderDevelopment();
    const detail = $('development-content').querySelector(title ? '[data-title-detail]' : '[data-hero-detail]');
    if (matchMedia('(max-width: 700px)').matches) detail?.focus();
  } else if (action === 'needed-knowledge') openDevelopment('studies', kind);
  else if (locate !== undefined && valid(Number(locate))) {
    developmentOpener = $('map');
    developmentWorkspace.close();
    go(Number(locate), 'land');
  }
};
developmentWorkspace.onsubmit = async (event) => {
  const form = event.target;
  if (!form.hasAttribute('data-development-order')) return;
  event.preventDefault();
  const command = JSON.parse(form.dataset.developmentOrder);
  const fields = new FormData(form);
  if (fields.has('city')) command.city = Number(fields.get('city'));
  if (fields.has('unit')) command.unit = fields.get('unit');
  if (await order(command)) announce('Приказ принят.');
};

const developmentHeight = $('development-height');
let heightPointerY;
let heightSwiped = false;
function resizeDevelopment(full) {
  developmentWorkspace.dataset.height = full ? 'full' : 'partial';
  developmentHeight.setAttribute('aria-pressed', full);
}
developmentHeight.onpointerdown = (event) => {
  if (!event.isPrimary) return;
  heightSwiped = false;
  heightPointerY = event.clientY;
  developmentHeight.setPointerCapture(event.pointerId);
};
developmentHeight.onpointerup = (event) => {
  if (!event.isPrimary || heightPointerY === undefined) return;
  const delta = event.clientY - heightPointerY;
  heightPointerY = undefined;
  if (Math.abs(delta) >= 18) {
    heightSwiped = true;
    resizeDevelopment(delta < 0);
  }
};
developmentHeight.onpointercancel = () => { heightPointerY = undefined; heightSwiped = false; };
developmentHeight.onclick = (event) => {
  if (!heightSwiped || event.detail === 0) resizeDevelopment(developmentWorkspace.dataset.height !== 'full');
  heightSwiped = false;
};
developmentHeight.onkeydown = (event) => {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  resizeDevelopment(event.key === 'ArrowUp');
};
$('commerce').onclick = () => openPane('commerce', 'market');
$('diplomacy-nav').onclick = () => openPane('commerce', 'diplomacy');
$('pantheon').onclick = () => openPane('pantheon');
$('kingdom-nav').onclick = () => openPane('kingdom');
$('army-nav').onclick = () => openPane('army');
$('map-nav').onclick = () => {
  if (!chart) return;
  openPane(mapView === 'unit' && currentUnit() ? 'unit' : mapView === 'city' && world.cities[selected] ? 'city' : 'land');
};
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
function setDeskSize(size) {
  const desk = document.querySelector('.kingdom-desk');
  desk.hidden = false;
  desk.dataset.size = size;
  for (const button of document.querySelectorAll('.desk-sizes button[data-size]'))
    button.setAttribute('aria-pressed', button.dataset.size === size);
}
document.querySelector('.desk-sizes').onclick = ({ target }) => {
  const next = target.closest('button[data-size]');
  if (next && chart) { setDeskSize(next.dataset.size); rememberSession(); }
};
const grip = document.querySelector('.desk-grip');
let grabOrigin;
let swiped = false;
function resizeDesk(step, cycle = false) {
  if (!chart) return;
  const index = deskSizes.indexOf(document.querySelector('.kingdom-desk').dataset.size) + step;
  setDeskSize(deskSizes[cycle ? (index + deskSizes.length) % deskSizes.length :
    Math.max(0, Math.min(deskSizes.length - 1, index))]);
  rememberSession();
}
grip.onpointerdown = (event) => {
  if (!event.isPrimary) return;
  swiped = false;
  grabOrigin = event.clientY;
  grip.setPointerCapture(event.pointerId);
};
grip.onpointerup = (event) => {
  if (!event.isPrimary || grabOrigin === undefined) return;
  const delta = event.clientY - grabOrigin;
  grabOrigin = undefined;
  if (Math.abs(delta) < 18) return;
  swiped = true;
  resizeDesk(delta < 0 ? 1 : -1);
};
grip.onpointercancel = () => { grabOrigin = undefined; swiped = false; };
grip.onclick = (event) => {
  if (!swiped || event.detail === 0) resizeDesk(1, true);
  swiped = false;
};
grip.onkeydown = (event) => {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  resizeDesk(event.key === 'ArrowUp' ? 1 : -1);
};
$('close-desk').onclick = () => {
  document.querySelector('.kingdom-desk').hidden = true;
  $('map').focus({ preventScroll: true });
};
document.addEventListener('keydown', (event) => {
  if (!chart || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, select, textarea, [contenteditable]') ||
      document.querySelector('dialog[open]')) return;
  const item = shortcuts[event.code];
  if (item && $(item)) { event.preventDefault(); $(item).click(); }
  if (event.key === 'Escape' && (marching || attacking || expedition)) {
    clearTargeting();
    announce();
    render();
    $('map').focus({ preventScroll: true });
  }
});
$('zoom-in').onclick = () => chart.zoom(1.2);
$('zoom-out').onclick = () => chart.zoom(1 / 1.2);
$('layer').onclick = ({ target }) => {
  const button = target.closest('[data-layer]');
  if (button) { changeLayer(button.dataset.layer); drawMap(); }
};
function eventsSinceVisit() {
  return visitCutoff === null ? [] : house.events.filter((entry) => entry.id > visitCutoff);
}

function provisionsShortage() {
  const change = forecast.production.provisions - forecast.consumption.provisions;
  return change < 0 && house.stock.provisions < -change * 4;
}

function eventKey(event) {
  return event.kind + '/' + event.text + '/' + event.k;
}

function eventLink(event) {
  if (!valid(event.k) || !(event.canLocate ?? !!house.seen[event.k])) return '';
  return '<button data-action="event-location" data-event-tile="' + event.k + '">На карте</button>';
}

function openJournal(onlyNew = false) {
  if (!chart) return;
  const recent = new Map();
  const entries = onlyNew ? eventsSinceVisit() : house.events;
  const unreadAfter = lastReadEvent ?? visitCutoff ?? 0;
  for (const event of entries) {
    const key = eventKey(event);
    const prior = recent.get(key);
    if (prior) prior.count++;
    else recent.set(key, { ...event, count: 1 });
  }
  const shortage = provisionsShortage()
    ? '<li><strong>Требует внимания</strong> · запасов провизии меньше чем на четыре игровых часа.</li>' : '';
  $('journal-title').textContent = onlyNew ? 'С прошлого визита' : 'События королевства';
  $('event-list').innerHTML = shortage + [...recent.values()].map((item) =>
    `<li>${item.id > unreadAfter ? '<span class="journal-new">Новое</span> · ' : ''}Час ${item.tick + 1} ·
    ${esc(item.text)}${item.count > 1 ? ' · ×' + item.count : ''} ${eventLink(item)}</li>`).join('');
  lastReadEvent = house.events[0]?.id;
  rememberSession();
  $('open-journal').removeAttribute('data-unread');
  $('journal').showModal();
}
$('events').onclick = () => openJournal();
$('open-journal').onclick = () => openJournal();
$('event-list').onclick = ({ target }) => {
  const button = target.closest('button[data-event-tile]');
  if (!button) return;
  $('journal').close();
  go(Number(button.dataset.eventTile), 'land');
};
const editingSelection = () => document.activeElement?.matches('#selection :is(input, select, textarea), #development-content :is(input, select, textarea)');
let trainingDirty = false;
function runTrainingClock() {
  const now = Date.now();
  if (!world.result && now >= nextTrainingPulse) {
    const followed = view === 'unit' ? currentUnit() : null;
    while (!world.result && now >= nextTrainingPulse) {
      world.pulse++;
      kingdomMarch(world);
      if (world.pulse % pulsesPerHour === 0) kingdomTick(world, false);
      nextTrainingPulse += trainingPulse;
    }
    if (followed && followed.k !== selected) chart.go(selected = followed.k);
    if (world.result) openDevelopment('saga');
    save();
    trainingDirty = true;
  }
  if (trainingDirty && !document.hidden && !editingSelection()) {
    trainingDirty = false;
    render();
  } else updateClock();
}

if (chart) {
  const map = $('map');
  map.addEventListener('pointermove', (event) => {
    if (!marching || marchTarget !== null || event.pointerType !== 'mouse' || chart.pointers.size) return;
    const bounds = map.getBoundingClientRect();
    const target = chart.pickAt(event.clientX - bounds.left, event.clientY - bounds.top).k;
    if (marchHover === target) return;
    marchHover = target;
    showMarchPreview(target);
    chart.draw();
  });
  map.addEventListener('pointerleave', () => {
    if (!marching || marchTarget !== null) return;
    marchHover = null;
    showMarchPreview(null);
    chart.draw();
  });
  refreshHints = installKingdomHints(() => ({ disabled: !device.hints, chart, world, house, forecast, actor, terrainAt, rightsAt, selected, currentUnit,
    attackTargets, targeting: Boolean(marching || attacking || expedition) }));
  if (matchMedia('(max-width: 700px)').matches)
    setDeskSize(deskSizes.includes(savedSession.deskSize) ? savedSession.deskSize : device.density === 'expanded' ? 'half' : 'compact');
  deviceChanges.addEventListener('change', ({ detail }) => {
    device = detail;
    shortcuts = mapShortcuts(device);
    chart.cameraControl = device.camera;
    if (matchMedia('(max-width: 700px)').matches) setDeskSize(device.density === 'expanded' ? 'half' : 'compact');
    render();
  });
  if (client) fetch('/api/lobby-account/settings', { credentials: 'same-origin', cache: 'no-store' }).then(async (reply) => {
    if (!reply.ok) return;
    const preferences = await reply.json();
    accountPreferences(preferences);
    applyCosmetics(preferences.cosmetics);
    number = new Intl.NumberFormat(supportedLocale(preferences.locale), { maximumFractionDigits: 2 });
    render();
  }).catch(() => {});
  if (shared) {
    const scope = '?world=' + encodeURIComponent(worldId);
    $('lobby-management').href = '/lobby#realm/overview' + scope;
    $('lobby-management').hidden = false;
    $('open-encyclopedia').href = '/lobby#guide/encyclopedia' + scope;
    const company = linkedUnit && world.companies[linkedUnit];
    if (company?.house === actor) go(company.k, 'unit', company.id);
    else if (linkedCity !== undefined && world.cities[linkedCity]?.house === actor) {
      if (cityTabs.includes(navigation.get('tab'))) cityTab = navigation.get('tab');
      go(linkedCity, 'city');
    } else if (linkedTile !== undefined) go(linkedTile, 'land');
    if (navigation.get('pane') === 'pantheon') openPane('pantheon');
    if (navigation.get('pane') === 'saga' || world.result?.match) openDevelopment('saga');
    else if (navigation.get('pane') === 'development') openDevelopment('studies', navigation.get('knowledge'));
  } else {
    setInterval(runTrainingClock, 1000);
    document.addEventListener('visibilitychange', runTrainingClock);
  }
  render();
}
if (client && chart) {
  let deferredSnapshot;
  const updateSnapshot = (snapshot) => {
    const formActive = editingSelection();
    if (document.hidden || (formActive && !pending)) { deferredSnapshot = snapshot; return; }
    deferredSnapshot = undefined;
    const newSeason = snapshot.season !== sharedSnapshot.season;
    const newest = house.events[0]?.id ?? 0;
    const notificationCues = { war: 'alarm', battle: 'alarm', completion: 'build', construction: 'build', trade: 'trade' };
    const matchFinished = !sharedSnapshot.result && Boolean(snapshot.result?.match);
    const followed = !developmentWorkspace.open && view === 'unit' ? currentUnit()?.id : null;
    const changed = snapshot.revision !== sharedSnapshot.revision ||
      snapshot.region?.center !== sharedSnapshot.region?.center;
    loadShared(snapshot);
    if (!newSeason) {
      const recent = house.events.find((event) => event.id > newest && Object.hasOwn(notificationCues, event.kind) &&
        permittedNotification(event.kind));
      if (recent) sound(notificationCues[recent.kind], 'alerts');
    }
    if (changed) inspection = undefined;
    if (newSeason) {
      view = 'city';
      lastUnit = undefined;
      lastReadEvent = undefined;
      visitCutoff = null;
      clearTargeting();
      selectedUnit = undefined;
      chart.go(selected = house.capital);
    } else if (followed && world.companies[followed]?.k !== undefined && world.companies[followed].k !== selected) {
      chart.go(selected = world.companies[followed].k);
    } else if (followed && !world.companies[followed]) {
      view = 'land';
      selectedUnit = undefined;
      clearTargeting();
    }
    if (matchFinished) openDevelopment('saga');
    else render();
  };
  const resume = () => {
    if (deferredSnapshot) updateSnapshot(deferredSnapshot);
  };
  client.start({ onSnapshot: updateSnapshot });
  document.addEventListener('visibilitychange', resume);
  $('selection').addEventListener('focusout', () => setTimeout(resume, 0));
  developmentWorkspace.addEventListener('focusout', () => setTimeout(resume, 0));
  setInterval(updateClock, 1000);
}
