import { mapContext } from './map-context.mjs';
import { attachDisplay } from './midgard-display.mjs';
import { Chart } from './league-board.mjs';
import { around, col, distance, HOUR, MAX_WAYPOINTS, neighbours, row, STEP, valid, water } from './league-map.mjs';
import { ground, resource, river } from './kingdom-map.mjs';
import { artClass } from './map-art.mjs';
import { esc } from './league-council.mjs';
import {
  accounts, buildings, canPay, freeWorkers, jobs, materials, outposts, outpostProfiles, profileCost, profileKnowledge,
  resourceSourceLabels, terrainWork, timeOfYear,
} from './kingdom-economy.mjs';
import {
  buildingPrerequisite, cityProjectHold, cityProjectRefund, cityPromotion, citySlots, companies, enemyOf, kingdomMarch,
  kingdomOrder, kingdomTick, newKingdomTraining, foundationProject, hasRecruitmentDock, navigable, plotPlans, plotRights,
  previewBattle, projectTime, recruitmentIssue, recruitmentProject, resourceForecast, roadPlan,
  settlementTypes, supplyReserve, visibleTo, visibilityOf,
} from './kingdom-engine.mjs';
import {
  canSignTradeRoutes, knowledge, knowledgeCost, knows, masterySpecializations, masteryStatus, progressOf, titles,
} from './kingdom-progress.mjs';
import { heroCollection, sagaTimeline, titleLadder, traditionChoices } from './kingdom-development.mjs';
import { companyPaths, formations } from './kingdom-war.mjs';
import { marketView } from './kingdom-trade.mjs';
import { favourPrice,blessing, divineSight, gods, pantheonOf, questAvailable, questStatus, ritualDuration, ritualStatus, sacredPlace } from './kingdom-season.mjs';
import { automationOf, priorities, repairQuote } from './kingdom-automation.mjs';
import { laws, pactWith, warAim } from './kingdom-pacts.mjs';
import * as northUI from './north-ui.mjs';
import { KingdomClient } from './kingdom-client.mjs';
import { marchOptions, marchPulses } from './kingdom-route.mjs';
import { buildingEffect, installKingdomHints } from './kingdom-hints.mjs';
import { bindKnowledge, chooseKnowledge, newKnowledgeView, renderKnowledge } from './kingdom-knowledge.mjs';
import { matchPolicy, matchTile } from './kingdom-match.mjs';
import { lobbyOptions } from './lobby-rules.mjs';
import { beginLanding, consumeRestartRequest } from './landing-course.mjs';
import { lessonFrom, lessonObjective, newKingdomLesson } from './live-lobby-training.mjs';
import { accountPreferences, applyCosmetics, deviceChanges, deviceSettings, mapShortcuts, permittedNotification, supportedLocale } from './lobby-preferences.mjs';
import { beginSoundAction, sound } from './game-audio.mjs';

const $ = (id) => document.getElementById(id);
const developmentWorkspace = $('development-workspace');
const desk = document.querySelector('.kingdom-desk');
const scene = $('map-zone').parentElement;
const navigation = new URLSearchParams(location.search);
const solo = location.protocol !== 'file:' && navigation.get('solo') === '1';
const soloUI = solo ? await import('./solo-ui.mjs') : null;
const hexUI=solo?await import('./hex-ui.mjs'):null;
const shared = solo || location.protocol !== 'file:' && navigation.get('mode') === 'shared';
const worldId = solo ? 'solo' : navigation.get('world') || 'kingdom-midgard';
const trainingLesson = shared ? null : lessonFrom(navigation.get('lesson'));
const storageKey = 'asgard.kingdom.training.1' + (trainingLesson ? '.' + trainingLesson : '');
let landing;
if (!shared && !trainingLesson && navigation.get('course') === 'landing') {
  try {
    landing = await beginLanding();
  } catch (error) {
    $('entry-error').textContent = 'Не удалось прочитать учебную партию. Проверьте соединение и обновите страницу.';
    $('entry-error').hidden = false;
    document.querySelector('main').inert = true;
    throw error;
  }
}
function restartLesson() {
  if (!trainingLesson || !confirm('Начать этот сценарий заново? Текущая учебная партия будет заменена.')) return;
  try {
    localStorage.removeItem(storageKey);
    localStorage.removeItem('asgard.kingdom.session.' + trainingLesson);
  } catch {}
  location.replace('/kingdom?lesson=' + trainingLesson);
}
if (trainingLesson) {
  if (consumeRestartRequest()) restartLesson();
  // Keep the objective reachable when the map is replaced by a workspace.
  const strip = $('practice-guide');
  strip.classList.add('scenario-strip');
  $('landing-course').after(strip);
}
const client = solo ? new soloUI.SoloClient() : shared ? new KingdomClient({ world: worldId, visit: '1' }) : null;
function navigationTile(key) {
  const value = navigation.get(key);
  return /^\d+$/.test(value ?? '') && valid(Number(value)) ? Number(value) : undefined;
}
const linkedCity = navigationTile('city');
const linkedTile = navigationTile('tile');
const linkedUnit = navigation.get('unit');
function rulebook(article, place) {
  const query = new URLSearchParams(shared && !solo ? { world: worldId, ...place } : {});
  return '/lobby#' + (shared && !solo ? 'guide' : 'book') + '/' + article + (query.size ? '?' + query : '');
}
let device = deviceSettings();
let shortcuts = mapShortcuts(device);
const trainingDefault = landing ? 100 : 60;
let trainingSpeed = trainingDefault;
let trainingPulse = STEP / trainingSpeed;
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
let northSites = new Map();
let northPage, northPreview, northLoadFailed = false;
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
function worldUnavailable(error) {
  client.stop();
  document.dispatchEvent(new CustomEvent('asgard-visit', { detail: 'hall' }));
  const notice = document.createElement('dialog');
  notice.setAttribute('aria-labelledby', 'world-unavailable');
  const title = document.createElement('h2');
  title.id = 'world-unavailable';
  title.textContent = 'Мир недоступен';
  const reason = document.createElement('p');
  reason.textContent = error.message;
  const link = document.createElement('a');
  link.href = solo ? '/' : '/#worlds/open';
  link.textContent = solo ? 'Главное меню' : 'К списку миров';
  notice.append(title, reason, link);
  document.body.append(notice);
  notice.addEventListener('close', () => location.replace(link.href), { once: true });
  notice.showModal();
}

const icon = (name) => 'ui-art ' + artClass(...art[name]);
for (const node of document.querySelectorAll('[data-art]')) node.className = icon(node.dataset.art);
if (shared) {
  $('kingdom-mode').textContent = solo ? 'Сохранить и выйти' : 'Тренировка';
  $('kingdom-mode').href = solo ? '/' : '/kingdom';
  try {
    if (linkedCity !== undefined || linkedTile !== undefined) client.setViewport(linkedCity ?? linkedTile);
    const direct = navigation.get('north');
    if (/^north-[0-9]{1,4}-[a-z]{1,16}$/.test(direct)) client.setNorth(direct);
    loadShared(await client.enter());
    document.dispatchEvent(new CustomEvent('asgard-visit', { detail: worldId }));
    selected = house.capital;
  } catch (error) {
    if (error.status === 410 || error.status === 404) worldUnavailable(error);
    else {
      $('entry-error').textContent = error.message;
      $('entry-error').hidden = false;
    }
    document.querySelector('main').inert = true;
  }
} else {
  $('kingdom-mode').hidden = location.protocol === 'file:';
  if (landing) world = landing.world;
  else try { world = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  if (world?.version !== 1 || !world.houses?.[actor]) {
    world = trainingLesson ? newKingdomLesson(trainingLesson) : newKingdomTraining();
    if (trainingLesson) save();
  }
  world.pulse ??= world.tick * pulsesPerHour;
  house = world.houses[actor];
  selected = house.capital;
}
const ownCities = () => Object.values(world.cities).filter((city) => city.house === actor);
const ownUnits = () => Object.values(world.companies).filter((unit) => unit.house === actor);
const inView = item => item && (item.house === actor || (shared ?
  sharedSnapshot.region?.visible.includes(item.k) : visibleTo(world,house,item.k)));
const tileUnits = k => Object.values(world.companies).filter(unit=>unit.k===k && inView(unit));
const tileUnit = (k) => tileUnits(k)[0];
const currentUnit = () => world.companies[selectedUnit]?.k === selected && inView(world.companies[selectedUnit]) ? world.companies[selectedUnit] : tileUnit(selected);
const sessionKey = () => 'asgard.kingdom.session.' + (solo ? 'solo.' + sharedSnapshot.gameId : shared ?
  actor + '.' + (worldId === 'kingdom-midgard' ? '' : worldId + '.') + sharedSnapshot.season : (trainingLesson || 'training'));
let savedSession = {};
if (landing) savedSession = world.landing.session ?? {};
else if (world) {
  try { savedSession = JSON.parse(localStorage.getItem(sessionKey())) || {}; } catch {}
}
const deskSizes = ['compact', 'half', 'full'];
const cityTabs = ['overview', 'building', 'construction', 'economy', 'army', 'automation'];
const screenNames = { kingdom: 'Королевство', commerce: 'Экономика', army: 'Армия', diplomacy: 'Дипломатия',
  pantheon: 'Пантеон', development: 'Развитие клана' };
if (solo) screenNames.tribute = 'Пантеон · Дань';
const paneNames = ['city', 'unit', 'land', ...Object.keys(screenNames)];
const isDevelopment = () => view === 'development';
let lastUnit = Object.hasOwn(world?.companies ?? {}, savedSession.lastUnit) ? savedSession.lastUnit : undefined;
let mapView = ['city', 'land', 'unit'].includes(savedSession.mapView) ? savedSession.mapView : 'city';
let view = paneNames.includes(savedSession.view) ? savedSession.view : mapView;
let missingSavedObject = false;
let visitCutoff = Number.isSafeInteger(savedSession.latestEvent) ? savedSession.latestEvent : null;
lastReadEvent = Number.isSafeInteger(savedSession.lastReadEvent) ? savedSession.lastReadEvent : undefined;
if (matchTile(world?.rules, savedSession.selected)) {
  const remembered = world?.companies[savedSession.selectedUnit];
  if (remembered?.house === actor || remembered?.k === savedSession.selected) selectedUnit = remembered.id;
  selected = mapView === 'unit' && selectedUnit ? remembered.k : savedSession.selected;
  missingSavedObject = mapView === 'city' && !world.cities[selected] || mapView === 'unit' && !selectedUnit;
  if (missingSavedObject) {
    mapView = 'land';
    if (!Object.hasOwn(screenNames, view)) view = 'land';
  }
}
let material = null;
let confirmation;
let marching = null;
let marchTarget = null;
let marchHover = null;
let currentRoutes;
let refreshHints;
let attacking = null;
let expedition = null;
let ritualTarget = null;
let battle = null;
let forecast;
const layers = [...$('layer').querySelectorAll('[data-layer]')].map(button=>button.dataset.layer);
let layer = layers.includes(savedSession.layer) ? savedSession.layer : 'standard';
let armyFilter = 'all';
let armyTab = ['units', 'orders', 'mobilization'].includes(savedSession.tabs?.army) ? savedSession.tabs.army : 'units';
let diplomacyTab = ['neighbors', 'offers', 'agreements', 'wars'].includes(savedSession.tabs?.diplomacy) ? savedSession.tabs.diplomacy : 'neighbors';
let pantheonTab = ['gods', 'rites', 'shrines'].includes(savedSession.tabs?.pantheon) ? savedSession.tabs.pantheon : 'gods';
let practiceHidden = false;
let practiceAction = null;
if (!trainingLesson && !landing) try { practiceHidden = localStorage.getItem('asgard.kingdom.hide-guide') === '1'; } catch {}

const chart = world ? new Chart($('map'), pick, (k) => {
  client?.setViewport(k,chart.relief?.view().radius);
  queueMicrotask(() => { if (!shared) drawMap(); rememberSession(); });
}) : null;
const town=hexUI?.controls({read:()=>({w:world,s:sharedSnapshot}),go,order,draw:render,openStudy:openDevelopment,
  request:query=>client.request(query.transfer!==undefined?'transfer':'inspect',{query}),close:()=>$('close-desk').click(),announce});
const popup = chart && mapContext(desk, chart);
if (chart) {
  chart.showPlotYields = false;
  chart.kingdomAtlas = true;
  chart.solo = solo;
  chart.cameraControl = device.camera;
  chart.arena = sharedSnapshot?.match;
  chart.z = Math.max(16, (matchMedia('(max-width:700px)').matches ? 31 : 35) * device.zoom / 100);
  changeLayer(layer);
  chart.go(selected);
  if (Number.isFinite(savedSession.x) && Number.isFinite(savedSession.y)) {
    chart.x = savedSession.x;
    chart.y = savedSession.y;
    chart.clamp();
    chart.z = Number.isFinite(savedSession.zoom) ? Math.max(16, Math.min(170, savedSession.zoom)) : chart.z;
    chart.shifted();
  }
}

let lastSessionRecord;
const managementTabs = () => ({ city: cityTab, kingdom: kingdomTab, commerce: commerceTab, army: armyTab,
  diplomacy: diplomacyTab, pantheon: pantheonTab, development: developmentTab });
const sceneState = () => ({ view, layer, mapView, selected, selectedUnit, lastUnit, tabs: managementTabs(),
  knowledge: isDevelopment() ? knowledgeView.kind : undefined, x: chart.x, y: chart.y, zoom: chart.z,
  north: view === 'diplomacy' ? northPage : undefined,
  deskSize: desk.dataset.size, deskHidden: desk.hidden && !isDevelopment() });
function rememberSession() {
  const record = JSON.stringify({ ...sceneState(), catalog: Object.fromEntries(cityCatalogChoices), cityTab, lastReadEvent, latestEvent: house.events[0]?.id });
  if (record === lastSessionRecord) return;
  if (landing) {
    world.landing.session = JSON.parse(record);
    lastSessionRecord = record;
    return;
  }
  try { localStorage.setItem(sessionKey(), record); lastSessionRecord = record; } catch {}
}

// WebKit may rate-limit history writes. Keep the action and the local
// session usable, then replace the URL with the latest view once it allows it.
let navigationRetry;
function storeNavigation(method, state, address) {
  clearTimeout(navigationRetry);
  try {
    if (method === 'replaceState' && (!address || String(address) === location.href) &&
        JSON.stringify(history.state?.asgard) === JSON.stringify(state)) return;
    if (location.protocol === 'file:' || !address) history[method]({asgard:state}, '');
    else history[method]({asgard:state}, '', address);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
    if (address) navigationRetry = setTimeout(() => storeNavigation('replaceState',sceneState(),address), 1500);
  }
}

function captureNavigation() {
  if (!chart || restoringNavigation) return;
  const state = sceneState();
  storeNavigation('replaceState', state);
  return state.view;
}

function updateNavigation(from) {
  if (from === undefined || restoringNavigation) return;
  const state = sceneState();
  const address = new URL(location.href);
  for (const key of ['pane', 'tab', 'knowledge', 'tile', 'city', 'unit', 'north']) address.searchParams.delete(key);
  if (Object.hasOwn(screenNames, view)) address.searchParams.set('pane', view);
  if (state.north?.id != null) {
    address.searchParams.set('north', state.north.id);
    if (state.north.type === 'site') address.searchParams.set('tile', state.north.id);
  }
  const tab = state.tabs[view];
  if (tab && (Object.hasOwn(screenNames, view) || view === 'city' && !desk.hidden)) address.searchParams.set('tab', tab);
  if (view === 'city' && !desk.hidden) address.searchParams.set('city', selected);
  if (isDevelopment() && state.knowledge && developmentTab === 'studies') address.searchParams.set('knowledge', state.knowledge);
  storeNavigation(from === view ? 'replaceState' : 'pushState',state,address);
}

let restoringNavigation = false;
function restoreNavigation(state) {
  clearTimeout(navigationRetry);
  if (!state || !paneNames.includes(state.view)) return;
  restoringNavigation = true;
  clearTargeting();
  material = null;
  view = state.view;
  northPage = state.north;
  northPreview = undefined;
  if (layers.includes(state.layer)) changeLayer(state.layer);
  mapView = state.mapView;
  const unit = world.companies[state.selectedUnit];
  const rememberedUnit = unit?.house === actor || unit && unit.k === state.selected ? unit : null;
  selected = matchTile(world.rules, state.selected) ? state.selected : house.capital;
  if (mapView === 'unit' && rememberedUnit?.house === actor) selected = rememberedUnit.k;
  selectedUnit = rememberedUnit?.id;
  lastUnit = state.lastUnit;
  const missing = (mapView === 'unit' && !rememberedUnit) || (mapView === 'city' && !world.cities[selected]);
  if (missing) {
    mapView = 'land';
    if (!Object.hasOwn(screenNames, view)) view = 'land';
  }
  const { tabs } = state;
  localHistory.length = 0;
  if (tabs) ({ city: cityTab, kingdom: kingdomTab, commerce: commerceTab, army: armyTab,
    diplomacy: diplomacyTab, pantheon: pantheonTab, development: developmentTab } = tabs);
  if (state.knowledge) chooseKnowledge(knowledgeView, state.knowledge);
  chart.relief?.cancelZoom();
  chart.x = state.x;
  chart.y = state.y;
  chart.z = state.zoom;
  chart.clamp();
  chart.shifted();
  setDeskSize(state.deskSize ?? 'half');
  desk.hidden = Boolean(state.deskHidden);
  announce(missing ? 'Прежний объект больше недоступен. Камера возвращена на прежнее место.' : '');
  render();
  (isDevelopment() ? $('development-close') : Object.hasOwn(screenNames, view) ? $('workspace-heading') : $('map')).focus({ preventScroll: true });
  restoringNavigation = false;
}

function clearTargeting() {
  confirmation = undefined;
  marching = attacking = expedition = null;
  ritualTarget = null;
  battle = marchTarget = marchHover = null;
  currentRoutes = undefined;
}

function loadShared(snapshot) {
  const objects = (list, key) => Object.fromEntries(list.map((item) => [
    item[key], item.foreign ? { ...item, house: item.house || 'foreign' } : item,
  ]));
  const previous=sharedSnapshot;
  sharedSnapshot = snapshot;
  if(solo&&previous?.town&&snapshot.town)town.flash(previous,snapshot);
  if(solo)snapshot.pieces=hexUI.mapPieces(snapshot,()=>chart?.draw());
  northLoadFailed = false;
  northSites = new Map((snapshot.north?.sites ?? []).map(site => [site.k, site]));
  document.body.toggleAttribute('data-living-north', !!snapshot.north);
  house = snapshot.house;
  actor = house.id;
  world = { solo:snapshot.solo, tick: snapshot.tick, ticksPerSeason: snapshot.ticksPerSeason, weather: snapshot.weather, houses: { [actor]: house },
    rules: snapshot.rules,
    result: snapshot.result, chapter: snapshot.chapter, roads: snapshot.roads,
    cities: objects(snapshot.cities, 'k'), companies: objects(snapshot.companies, 'id'), outposts: objects(snapshot.outposts, 'k') };
}

function terrainAt(k) {
  return shared ? sharedSnapshot.region?.tiles?.[k] : {
    ground: ground(k, world.seed, world.rules), resource: resource(k, world.seed, world.rules), river: river(k, world.seed, world.rules), sacred: sacredPlace(world, k),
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
      kind:unit.kind,
      id: unit.id, k: unit.k, owner: unit.house === actor ? 1 : hostile(unit) ? 0 : 2,
      type: companies[unit.kind].art, label: companies[unit.kind].label, name: unit.name, naval: !!companies[unit.kind].naval,
      people: unit.people, hp: unit.house !== actor ? 100 : 100 * unit.people / unit.maximum,
      itinerary: unit.house!==actor ? [] : unit.autoScout?.status === 'moving' && unit.autoScout.path?.length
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
  const visible = shared ? new Set(region?.visible ?? []) : visibilityOf(world,house);
  const projects = new Map(ownCities().flatMap(c=>c.queue.filter(q=>q.plot!=null).map(q=>[q.plot,q.kind])));
  const horizon = shared ? around(region?.center ?? house.capital, region?.radius ?? 12) :
    chart.relief ? around(chart.relief.center(), Math.min(32,chart.relief.view().radius+3)) :
    new Set([...explored].flatMap((k) => around(k)).concat(around(chart.hit(chart.el.clientWidth / 2, chart.el.clientHeight / 2), 14)));
  const caravans = new Map(tradeState().caravans.map((caravan) => [caravan.k, caravan]));
  const objectives = new Map((sharedSnapshot?.match?.objectives ?? []).map((objective) => [objective.k, objective]));
  const tiles = [...horizon].filter((k) => matchTile(world.rules, k)).map((k) => {
    const known = explored.has(k);
    const terrain = known ? terrainAt(k) : null;
    const tile = { k, g: terrain?.ground ?? 'Fog', v: known, objective: known && objectives.has(k) };
    if (!known) return tile;
    if (northSites.has(k)) tile.north = northSites.get(k);
    tile.rememberedOnly = !visible.has(k);
    const mapped = world.cities[k];
    const city = mapped && (mapped.house === actor || shared || visibleTo(world, house, k)) ? mapped : null;
    const post = visible.has(k) || world.outposts[k]?.house===actor ? world.outposts[k] : null;
    tile.construction = projects.get(k);
    if(solo&&sharedSnapshot.pieces.has(k))tile.mini=sharedSnapshot.pieces.get(k);
    const deposit = terrain?.resource;
    tile.river = terrain?.river;
    if (!post && usefulDeposits.has(deposit)) tile.n = deposit;
    const caravan = visible.has(k) ? caravans.get(k) : null;
    if (!tile.n && !post && !city && terrain?.sacred) tile.marker = ['sites', 'Ancient sacred standing stones'];
    if (layer === 'trade' && caravan) tile.marker = ['units', 'Caravan'];
    if (post) {
      tile.work = { improvement: outposts[post.kind].art, kind:post.kind, owner:post.house===actor ? 1 : 2, deposit };
      tile.outpost = post.name || ({ fort: 'Форт', mine: 'Шахта', logging: 'Лесной лагерь', fishery: 'Пристань',
        watchtower: 'Башня', shrine: 'Святилище' }[post.kind] ?? outposts[post.kind].label);
    }
    if (visible.has(k) && world.roads?.[k]) {
      tile.work = { ...tile.work, road: 'Road' };
      tile.bridge = world.roads[k].bridge === true;
    }
    if (city) tile.c = { kind:city.kind, capital:city.kind==='capital',
      buildings:city.house===actor ? city.buildings : undefined, owner: city.house === actor ? 1 : 2, name: city.name, pop: city.house === actor ? city.population : null };
    const rights = visible.has(k) ? rightsAt(k) : undefined;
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
    if(town?.highlights().includes(k))tile.overlay='#00aa77';
    if (landing && landing.target() === k && !chart.targeting) tile.overlay = '#f6bc48';
    return tile;
  });
  return { season: { number: sharedSnapshot?.season ?? 1, now: clockNow() }, me: {
    home: house.capital, seat: 1, cities, units: units.filter((unit) => unit.owner === 1),
  }, contacts: units.filter((unit) => unit.owner !== 1), tiles };
}

function drawMap() {
  chart.weather = sharedSnapshot?.solo?.weather ?? timeOfYear(world.tick,world.ticksPerSeason)?.id ?? forecast?.season?.id;
  chart.focus = selected;
  chart.layer = layer;
  chart.targeting = Boolean(town?.targets() || marching || attacking || expedition || ritualTarget);
  chart.el.parentElement.toggleAttribute('data-aiming',chart.targeting);
  chart.unit = view === 'unit' ? currentUnit()?.id : null;
  const mover = world.companies[marching];
  currentRoutes = mover && availableRoutes(mover);
  chart.exits = town?.targets()??(expedition && world.companies[expedition] ? landingTargets(world.companies[expedition]) :
    currentRoutes ? [...currentRoutes.paths.keys()] :
    attacking && world.companies[attacking] ? attackTargets(world.companies[attacking]).map((unit) => unit.k) : []);
  showMarchPreview(marchTarget ?? marchHover);
  chart.update(mapSnapshot(), true);
  landing?.mark(chart);
}

function save() {
  if (landing) return landing.save();
  try { localStorage.setItem(storageKey, JSON.stringify(world)); }
  catch { announce('Браузер закрыл доступ к сохранениям. Не закрывайте вкладку до конца партии.'); }
}

function announce(message = '') {
  const notice = isDevelopment() ? $('development-feedback') : $('feedback');
  notice.textContent = message;
  notice.hidden = !message;
  popup?.schedule();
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
  const road = k => world.roads?.[k] && (shared || visibleTo(world,house,k)) ? world.roads[k] : undefined;
  const ford = (k) => Boolean(house.seen[k] && terrainAt(k)?.river && !road(k)?.bridge);
  const paved = (a, b) => Boolean((road(a) && (road(b) || inView(world.cities[b]))) ||
    (road(b) && inView(world.cities[a]))) && !ford(a) && !ford(b);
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
  const name = inView(world.cities[target]) ? world.cities[target].name : col(target) + ' / ' + row(target);
  const when = eta ? (solo ? '' : 'около ') + duration(eta - clockNow()) : 'после предыдущих приказов';
  tip.textContent = name + ' · ' + path.length + ' гекс.' + ' · ' + when +
    (house.seen[target] ? '' : ' · неизвестная земля');
}

function hostile(unit) {
  return unit.hostile || enemyOf(world, actor, unit.house);
}

function attackTargets(unit) {
  return Object.values(world.companies).filter((target) => inView(target) && hostile(target) && house.seen[target.k] &&
    distance(unit.k, target.k) <= (companies[unit.kind].range || 1));
}

function landingTargets(unit) {
  return neighbours(unit.k).filter((k) => house.seen[k] && rightsAt(k) === 'wild' &&
    traversable({ kind: 'levy' }, k) && !tileUnit(k));
}

async function pick(k, piece, city = false) {
  if(town?.pick(k))return;
  if (!matchTile(world.rules, k)) {
    if (!chart.targeting && !desk.hidden) $('close-desk').click();
    return;
  }
  const unit = tileUnits(k).find((candidate) => candidate.id === piece?.lead?.id) ?? tileUnit(k);
  if (ritualTarget) {
    const company = unit?.house === actor ? unit : tileUnits(k).find((candidate) => candidate.house === actor);
    const target = gods[ritualTarget.kind].target;
    if (target === 'plot' ? !house.seen[k] : !company) {
      announce(target === 'plot' ? 'Выберите разведанный гекс.' : 'Выберите свою дружину.');
      return;
    }
    ritualTarget.choice = { k, unit: company?.id };
    announce();
    render();
    return;
  }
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
  if (!house.seen[k] && !unit && !inView(world.cities[k]) && !desk.hidden && selected !== k &&
      !sharedSnapshot?.match?.objectives?.some(item => item.k === k)) {
    $('close-desk').click();
    return;
  }
  const object = (city || !piece || (landing && world.landing.step === 1 && k === house.capital)) && inView(world.cities[k]) ? 'city' : unit ? 'unit' : 'land';
  if (!desk.hidden && !material && selected === k && view === object &&
      (view !== 'unit' || currentUnit()?.id === unit?.id)) {
    $('close-desk').click();
    return;
  }
  resetLocal();
  selectMapObject(k, object, unit);
  updateNavigation(view);
}

let openedLandingCapital = false;
function selectMapObject(k, object, unit) {
  if (landing && k === house.capital && object === 'city') openedLandingCapital = true;
  material = null;
  desk.hidden = false;
  showPlotBuilding = false;
  if (selected !== k || selectedUnit !== unit?.id) editQueue = false;
  selected = k;
  selectedUnit = unit?.id;
  view = object;
  if (view === 'unit' && unit?.house === actor) lastUnit = unit.id;
  announce();
  render();
}

function go(k, object, company, tab, building) {
  if (!matchTile(world.rules, k)) return;
  if (object === 'unit' && company && !world.companies[company]) {
    announce('Эта дружина больше недоступна.');
    return;
  }
  const from = captureNavigation();
  const unit = object === 'unit' && (world.companies[company] ?? tileUnit(k));
  const newObject = object === 'land' ? 'land' : object === 'unit' && inView(unit) ? 'unit' : inView(world.cities[k]) ? 'city' : 'land';
  resetLocal(tab,building,k);
  chart.go(k);
  clearTargeting();
  if (matchMedia('(max-width: 700px)').matches && newObject !== 'city') setDeskSize('half');
  selectMapObject(k, newObject, unit || undefined);
  updateNavigation(from);
}

function applyLinkedLocation() {
  restoringNavigation = true;
  const company = linkedUnit && world.companies[linkedUnit];
  const tab = navigation.get('tab');
  if (company?.house === actor) go(company.k, 'unit', company.id);
  else if (linkedCity !== undefined && world.cities[linkedCity]?.house === actor) {
    go(linkedCity, 'city', undefined, tab, tab === 'building' ? cityCatalogChoices.get(linkedCity)?.kind : undefined);
  } else if (linkedTile !== undefined) go(linkedTile, 'land');
  if (linkedUnit && !company || linkedCity !== undefined && world.cities[linkedCity]?.house !== actor)
    announce('Объект по ссылке больше недоступен.');
  let pane = navigation.get('pane');
  const linkedNorth = northUI.linkedPage(sharedSnapshot?.north, navigation.get('north'), linkedTile);
  if (linkedNorth) pane = 'diplomacy';
  if (pane === 'commerce' && tab === 'diplomacy') pane = 'diplomacy';
  if (solo && (pane === 'pantheon' && tab === 'tribute' || !sharedSnapshot.tribute.canAdvance && !pane && !savedSession.view))
    pane = 'tribute';
  if (pane === 'saga' || world.result?.match) openDevelopment('saga');
  else if (pane === 'development') {
    openDevelopment(['studies', 'traditions', 'title', 'heroes', 'saga'].includes(tab) ? tab : 'studies', navigation.get('knowledge'));
  } else if (Object.hasOwn(screenNames, pane)) {
    if (pane === 'kingdom' && Object.hasOwn(kingdomTabs, tab)) kingdomTab = tab;
    if (pane === 'commerce' && ['overview', 'market', 'population', 'routes', 'contracts'].includes(tab))
      commerceTab = tab === 'contracts' ? 'routes' : tab;
    if (pane === 'army' && ['units', 'orders', 'mobilization'].includes(tab)) armyTab = tab;
    if (pane === 'diplomacy' && ['neighbors', 'offers', 'agreements', 'wars'].includes(tab)) diplomacyTab = tab;
    if (pane === 'pantheon' && ['gods', 'rites', 'shrines'].includes(tab)) pantheonTab = tab;
    openPane(pane, undefined, linkedNorth);
  }
  restoringNavigation = false;
}

function changeLayer(next) {
  layer = next;
  for (const button of $('layer').querySelectorAll('button'))
    button.setAttribute('aria-pressed', button.dataset.layer === next);
}

function askLocal(command, title, description, label) {
  confirmation = {command, title, description, label, k:selected, view,
    scroll:$('selection').scrollTop, opener:document.activeElement?.dataset.action};
  render();
  $('workspace-heading').focus({preventScroll:true});
}

async function order(command, soloAction, approved = false) {
  if (pending) return false;
  if (solo && !soloAction && !sharedSnapshot.tribute.canAdvance &&
      !(['due','last'].includes(sharedSnapshot.tribute.phase) &&
        ['buy','fill-bid','withdraw-offer','withdraw-bid','buy-fair'].includes(command?.action))) {
    openPane('tribute');
    return false;
  }
  if (command && !approved && device.confirmOrders && ['demobilize', 'war', 'cancel-deal'].includes(command.action)) {
    if (!Object.hasOwn(screenNames,view) && command.action==='demobilize') {
      askLocal(command,'Распустить дружину?', 'Дружина «' + companies[currentUnit().kind].label + '» покинет армию. Отменить приказ нельзя.', 'Распустить');
      return false;
    }
    if (!Object.hasOwn(screenNames,view) && command.action==='war') {
      askLocal(command,'Объявить войну?', 'После подтверждения начнётся война с выбранным кланом.', 'Объявить');
      return false;
    }
    if (!confirm('Подтвердите приказ. Его результат применится сразу после принятия.')) return false;
  }
  beginSoundAction();
  pending = true;
  scene.setAttribute('aria-busy','true');
  try {
    if (shared) {
      if (soloAction) await client.send(soloAction, command);
      else await client.order(command);
    } else {
      kingdomOrder(world, actor, command);
      save();
    }
    announce();
    sound(command?.action === 'attack' ? 'fight' : 'accept');
    render();
    return true;
  } catch (error) {
    const changedQueue = /очередь уже изменилась|этого (?:заказа|приказа) уже нет/i.test(error.message);
    if (shared && changedQueue) await client.refresh();
    if (solo && desk.hidden && !isDevelopment()) desk.hidden = false;
    announce(changedQueue ? error.message + ' Проверьте обновлённую очередь и повторите действие.' : error.message);
    sound('error');
    return false;
  } finally {
    scene.removeAttribute('aria-busy');
    pending = false;
  }
}

function facts(values) {
  return '<dl>' + values.map(([label, amount]) => '<dt>' + esc(label) + '</dt><dd>' + esc(amount) + '</dd>').join('') + '</dl>';
}

function indicator(delta) {
  return delta > 0 ? '+' + display(delta) : display(delta);
}

const period = solo ? 'ход' : 'час';
const rateUnit = solo ? 'ход' : 'ч';
const gameTime = hours => solo ? soloUI.turnDuration(hours * HOUR) : hours + ' игр. ч';

function effective(key) {
  return solo ? Math.round((sharedSnapshot.tribute.forecast.stock[key]-house.stock[key])*100)/100 :
    forecast.production[key]-forecast.consumption[key];
}
function surplusNote(key) {
  if (!solo) return '';
  const overflow=house.stock[key]+forecast.production[key]-forecast.consumption[key]-forecast.capacity[key];
  if (overflow<.005) return '';
  return '<p class="realm-warning">Склад заполнится. Потери за ход · '+display(overflow)+' · '+materials[key]+'.</p>'+
    '<button data-action="realm-market">К рынку</button>'+
    `<button data-locate="${house.capital}" data-object="city" data-queue-tab="economy">Перевести работников</button>`;
}

function bookResources() {
  $('resources').innerHTML = Object.entries(materials).map(([key, label]) => {
    const delta = effective(key);
    return `<button class="${display(house.stock[key]).length>4 || indicator(delta).length>4 ? 'large-count' : ''}" data-material="${key}" aria-label="${label}: ${display(house.stock[key])}, ${indicator(delta)} за ${solo ? 'ход' : 'игровой час'}" aria-pressed="${material === key}">
      <i class="${icon(key)}" aria-hidden="true"></i><span><small>${label}</small><b>${display(house.stock[key])}</b>
      <span class="change ${delta >= 0 ? 'positive' : 'negative'}">${indicator(delta)} / ${rateUnit}</span></span></button>`;
  }).join('');
}

function resourceCard(key) {
  const deficit = resourceDeficit(key);
  return '<h2>' + materials[key] + '</h2>' + facts([
    ['Запас', display(house.stock[key]) + ' / ' + display(forecast.capacity[key])],
    ['Поступает за ' + period, display(forecast.production[key])],
    ['Расходуется за ' + period, display(forecast.consumption[key])],
    ['Изменение за ' + period, indicator(effective(key))],
  ]) + surplusNote(key) + resourceSources(key) + (deficit ? '<p class="realm-warning">' + deficit + '</p>' : '');
}

function resourceSources(key) {
  const source = forecast.sources?.[key];
  if (!source) return '';
  const rows = (items, format) => items.filter(({ amount }) => Math.abs(amount) >= .005)
    .map(({ kind, amount }) => [resourceSourceLabels[kind], format(amount) + ' / ' + rateUnit]);
  const income = rows(source.income, indicator);
  const expenses = rows(source.expenses, display);
  return '<div class="resource-flow"><section><h3>Источники дохода</h3>' +
    (income.length ? facts(income) : '<p class="description">Нет регулярных поступлений.</p>') +
    '</section><section><h3>Регулярные расходы</h3>' +
    (expenses.length ? facts(expenses) : '<p class="description">Нет регулярного расхода.</p>') + '</section></div>';
}

function resourceDeficit(key) {
  const loss = forecast.consumption[key] - forecast.production[key];
  if (loss <= 0 || world.result) return '';
  if (house.stock[key] <= 0) return 'Запас исчерпан.';
  const deadline = economyDeadline(Math.ceil(house.stock[key] / loss));
  return Number.isFinite(deadline) ? 'Исчерпание примерно через ' + finishTime(deadline) + '.' : '';
}

const costLabel = (cost) => Object.entries(cost).map(([key, amount]) => materials[key] + ' ' + amount).join(' · ');
function queueBlock(city) {
  if (world.result) return 'Сезон завершён.';
  if (city?.occupiedBy) return 'Город оккупирован.';
  if (city?.queue.length >= 6) return 'Очередь заполнена · 6 из 6.';
  return '';
}

function knowledgeLink(kind, primary = false) {
  return `<button type="button"${primary ? ' class="primary"' : ''} data-action="needed-knowledge" data-kind="${kind}">К изучению</button>`;
}

function projectReason(project, city, issue) {
  const missing = Object.entries(project.cost).filter(([material, amount]) => house.stock[material] < amount)
    .map(([material, amount]) => materials[material].toLowerCase() + ' ' + display(amount - house.stock[material]));
  return issue?.text || queueBlock(city) || (missing.length ? 'Не хватает: ' + missing.join(', ') + '.' : '');
}

function projectNext(issue) {
  return issue?.workers ? '<button data-city-tab="economy">К работникам</button>' :
    issue?.building ? `<button data-action="needed-building" data-kind="${issue.building}">К стройке</button>` :
    issue?.knowledge ? knowledgeLink(issue.knowledge) : '';
}

function projectButton(action, kind, project, city, issue) {
  const reason = projectReason(project, city, issue);
  const image = action === 'recruit' ? `<i class="ui-art ${artClass('units', project.art)}" aria-hidden="true"></i>` : '';
  return `<div class="project-choice"><button type="button" class="project" data-order="${action}" data-kind="${kind}"
    ${reason ? 'disabled data-help-reason="' + esc(reason) + '"' : ''}>
    ${image}<strong>${project.label}</strong><small>${costLabel(project.cost)}</small>
    ${city.sites&&action==='recruit'?'<small>Работа '+project.work+(city.recruitDiscount[kind]?' · скидка −'+city.recruitDiscount[kind]:'')+'</small>':''}</button>
    ${reason ? '<p class="description">' + esc(reason) + '</p>' : ''}${projectNext(issue)}</div>`;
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
      status: world.result ? 'Сезон завершён' : blocked ? 'Приостановлен' : index === 0 ? 'В работе' :
        hold ? 'Ждёт предыдущий заказ' : 'В очереди' };
  });
}

let cityQueueEdit = null;
let confirmProjectCancel = false;
const cityProjectKey = (city, item, index) => city.k + '/' + (item.id ?? 'legacy-' + index + '-' + item.kind);
const cityProjectIdentity = (item) => item.id === undefined ?
  { action: item.action, kind: item.kind, plot: item.plot, left: item.left } : { id: item.id };
const completionDate = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function finishTime(eta) {
  return eta ? `<span data-eta="${eta}">${duration(eta - clockNow())}</span>` : '';
}

function cityProjectTime(eta) {
  if (!eta) return '';
  if (solo) return '<span class="city-project-time">Осталось ' + finishTime(eta) + '<small>Завершение · ' + soloUI.turnDate(eta) + '</small></span>';
  const date = new Date(eta);
  return `<span class="city-project-time">Осталось ${finishTime(eta)}
    <small>Завершение около <time datetime="${date.toISOString()}">${completionDate.format(date)}</time></small></span>`;
}

function cityProjectProgress(item) {
  const total = item.work ?? (item.action === 'build' ? buildings[item.kind]?.work :
    item.action === 'develop' && item.kind !== 'settlement' ? outposts[item.kind]?.work : undefined);
  if (total > 0) {
    const done = Math.max(0, Math.min(total, total - item.left));
    const percent = Math.floor(done / total * 100);
    return `<div class="city-project-progress"><progress max="${total}" value="${done}" aria-label="Прогресс · ${esc(item.label)}">${percent}%</progress><small>${percent}%</small></div>`;
  }
  return `<p class="description">${item.left ? 'Осталось работы · ' + display(item.left) : 'Работа выполнена'}</p>`;
}

function cityProjectArt(item) {
  if (item.action === 'build') return cityBuildingArt(item.kind);
  if (item.action === 'recruit') return `<i class="ui-art ${artClass('units', companies[item.kind].art)}" aria-hidden="true"></i>`;
  if (item.action === 'develop' && outposts[item.kind]?.art)
    return `<i class="ui-art ${artClass('improvements', outposts[item.kind].art)}" aria-hidden="true"></i>`;
  return `<i class="ui-art ${artClass('buildings', 'Longhouse')}" aria-hidden="true"></i>`;
}

function cityQueue(city, recruitOnly = false) {
  const rows = cityWorkRows(city).filter(({ item }) => !recruitOnly || item.action === 'recruit');
  const title = recruitOnly ? 'Очередь набора' : 'Очередь строительства';
  const load = recruitOnly ? rows.length : rows.length + ' / 6';
  return `<section class="city-projects" aria-label="${title}"><header class="city-section-title"><h3>${title}</h3>` +
    `<span class="description">${load}</span></header>` + (rows.length === 0 ? '<p class="description">Очередь свободна</p>' :
    '<ol class="city-work">' + rows.map(({ item, index, blocked, eta, status }) => {
      const key = cityProjectKey(city, item, index);
      const editing = cityQueueEdit === key;
      const edit = world.result || city.occupiedBy ? '' :
        `<button data-action="project-edit" data-index="${index}" aria-expanded="${editing}">${editing ? 'Свернуть' : 'Изменить'}</button>`;
      const expected = ' data-expected="' + esc(JSON.stringify(cityProjectIdentity(item))) + '"';
      const earlier = index > 1 ?
        `<button data-action="project-move" data-index="${index}" data-to="${index - 1}"${expected}>Раньше</button>` : '';
      const later = index > 0 && index < city.queue.length - 1 ?
        `<button data-action="project-move" data-index="${index}" data-to="${index + 1}"${expected}>Позже</button>` : '';
      const refund = cityProjectRefund(item, index, house.stock, forecast.capacity);
      const refundLabel = Object.keys(refund).length ? 'Вернётся на склад: ' + costLabel(refund) + '.' :
        index === 0 ? 'Работа и вложенные материалы будут потеряны.' :
        item.paid ? 'На складе нет места для возврата материалов.' : 'Для старого заказа стоимость не сохранена. Материалы останутся списанными.';
      const recruits = item.action === 'recruit' && !companies[item.kind].mercenary ? companies[item.kind].people : 0;
      const blockingUnit = blocked && !city.occupiedBy && item.action === 'recruit' && !companies[item.kind].naval
        ? tileUnits(city.k).find((unit) => unit.house === actor) : null;
      const next = blockingUnit ?
        `<button data-locate="${city.k}" data-object="unit" data-company="${esc(blockingUnit.id)}">К дружине на гексе</button>` : '';
      const explanation = confirmProjectCancel ?
        '<p class="description">' + esc(refundLabel) + (recruits ? ` Освободятся жители · ${recruits}.` : '') + '</p>' +
        `<button data-action="project-cancel" data-index="${index}"${expected}>Подтвердить отмену</button>
         <button data-action="project-keep" data-index="${index}">Оставить заказ</button>` :
        earlier + later + `<button data-action="project-confirm" data-index="${index}">Отменить заказ</button>`;
      return `<li data-project-stage="${index === 0 ? 'active' : 'waiting'}"><div class="city-work-heading">
        ${cityProjectArt(item)}<div><strong>${esc(item.label)}</strong><p class="description">${index + 1}. ${status}</p></div>
        ${edit}</div><div class="city-work-estimate">${cityProjectProgress(item)}${cityProjectTime(eta)}</div>
        ${blocked ? '<p class="description">' + esc(blocked) + '</p>' + next : ''}
        ${editing && edit ? '<div class="city-work-controls">' + explanation + '</div>' : ''}</li>`;
    }).join('') + '</ol>') + '</section>';
}

function buildingIssue(city, kind) {
  const prerequisite = buildingPrerequisite(house, kind, world);
  if (prerequisite?.knowledge) return { ...prerequisite, text: 'Нужно знание «' + knowledge[prerequisite.knowledge].label + '».' };
  const slots = citySlots(city, house);
  return prerequisite || (buildings[kind].specialty && slots.used >= slots.max ?
    { text: 'Специализированные слоты заняты · ' + slots.used + ' / ' + slots.max + '.' } : null);
}

const cityCatalog = {
  economy: { label: 'Хозяйство', kinds: ['granary', 'storehouse', 'longhouse', 'well'] },
  infrastructure: { label: 'Инфраструктура', kinds: ['workshop', 'smithy'] },
  military: { label: 'Армия', kinds: ['palisade', 'barracks', 'hirdHall', 'stable', 'shipyard'] },
  trade: { label: 'Торговля', kinds: ['market', 'treasury', 'royalMint'] },
  faith: { label: 'Вера', kinds: ['shrine', 'greatTemple'] },
};
const buildingArt = {
  storehouse: 'Stone Works', treasury: 'National Treasury', longhouse: 'Longhouse', well: 'Aqueduct',
  palisade: 'Walls', barracks: 'Barracks', hirdHall: 'Heroic Epic', stable: 'Stable', smithy: 'Forge',
  market: 'Market', shipyard: 'Harbor', shrine: 'Shrine', workshop: 'Workshop', greatTemple: 'Grand Temple', royalMint: 'Mint',
};
const cityCatalogChoices = new Map(Object.entries(savedSession.catalog ?? {})
  .filter(([k, choice]) => world?.cities[k]?.house === actor && Object.hasOwn(cityCatalog, choice?.category))
  .map(([k, choice]) => [Number(k), choice]));

function cityBuildingArt(kind) {
  return `<i class="ui-art ${artClass('buildings', buildings[kind]?.art ?? buildingArt[kind] ?? 'Longhouse')}" aria-hidden="true"></i>`;
}

function selectCityBuilding(city, kind) {
  const category = Object.keys(cityCatalog).find((key) => cityCatalog[key].kinds.includes(kind));
  if (category) cityCatalogChoices.set(city, { category, kind });
}

function cityBuildingStatus(city, kind) {
  const queued = city.queue.some((item) => item.action === 'build' && item.kind === kind);
  if (queued) return { label: 'В очереди', state: 'queued' };
  const issue = buildingIssue(city, kind);
  const reason = projectReason(buildings[kind], city, issue);
  const missingMaterials = !issue && !queueBlock(city) && !canPay(house.stock, buildings[kind].cost);
  return { label: reason ? 'Закрыто' : 'Можно построить', state: reason ? 'locked' : 'ready', issue, reason, missingMaterials };
}

function buildingPreview(city, kind, status) {
  const { label, cost, work } = buildings[kind];
  const hours = projectTime(city, {action:'build', kind, left:work, stonework:cost.stone>=40}, house);
  const balances = Object.entries(cost).map(([name, amount]) => {
    const stock = house.stock[name];
    return `<div>
      <dt><i class="${icon(name)}" aria-hidden="true"></i> ${materials[name]}</dt>
      <dd class="${stock < amount ? 'insufficient' : ''}">${display(stock)} / ${display(amount)}</dd></div>`;
  }).join('');
  const hint = status.reason ? '<p class="description">' + esc(status.reason) + '</p>' : '';
  const next = status.missingMaterials ? '<button data-action="building-resources">К запасам</button>' : projectNext(status.issue);
  return `<article class="building-preview project-choice" tabindex="-1" data-building-preview="${kind}" aria-label="Проект ${esc(label)}">
    <h2>${cityBuildingArt(kind)}${esc(label)}</h2>
    <p id="city-building-effect">${esc(solo ? buildingEffect(kind, house).replaceAll('в игровой час','за ход') : buildingEffect(kind, house))}</p>
    <dl class="building-balances" aria-label="Стоимость в ресурсах · есть / нужно">${balances}</dl>
    <p>Время строительства · <b>${gameTime(hours)}</b></p>
    ${hint}${next}${status.state === 'queued' ? '<p class="description">В очереди строительства</p>' : ''}</article>`;
}

function buildingOrder(kind, status) {
  if (status.state === 'queued') return '';
  const reason = status.reason ? ' disabled data-help-reason="' + esc(status.reason) + '"' : '';
  return `<footer class="city-build-order"><button type="button" class="primary" aria-describedby="city-building-effect"
    data-order="build" data-kind="${kind}"${reason}>Добавить в очередь</button></footer>`;
}

function buildingCatalogue(city) {
  const { category = 'economy', kind: selected } = cityCatalogChoices.get(city.k) ?? {};
  const categories = Object.entries(cityCatalog).map(([key, { label }]) =>
    `<button type="button" data-city-category="${key}" aria-pressed="${category === key}">${label}</button>`).join('');
  const projects = cityCatalog[category].kinds.filter((kind) => !city.buildings.includes(kind) &&
    (!buildings[kind].capitalOnly || city.kind === 'capital'));
  const selectedKind = projects.includes(selected) ? selected : undefined;
  const statuses = Object.fromEntries(projects.map((kind) => [kind, cityBuildingStatus(city, kind)]));
  const catalogue = projects.map((kind) => {
    const project = buildings[kind];
    const { state, label } = statuses[kind];
    return `<button type="button" class="city-building" data-building="${kind}" data-status="${state}"
        aria-pressed="${selectedKind === kind}" aria-label="${esc(project.label)} · ${label} · ${esc(costLabel(project.cost))}">
      ${cityBuildingArt(kind)}<span><b>${esc(project.label)}</b><small class="building-state">${label}</small></span>
      <span class="project-cost" aria-hidden="true">${Object.entries(project.cost).map(([key,n]) =>
        `<span><i class="${icon(key)}"></i>${display(n)}</span>`).join('')}</span></button>`;
  }).join('');
  const built = city.buildings.map((kind) => `<li>${cityBuildingArt(kind)}<span>${esc(buildings[kind]?.label ?? kind)}</span></li>`).join('');
  return `<section class="city-catalog" aria-label="Каталог зданий">
    <nav class="city-categories" aria-label="Категории зданий">${categories}</nav>
    ${catalogue ? '<div class="city-building-grid">'+catalogue+'</div>' : '<p class="description">Все здания этой категории уже построены.</p>'}
    ${built ? '<details class="city-built"><summary>Построено · '+city.buildings.length+'</summary><ul>'+built+'</ul></details>' : ''}</section>`;
}

function construction(city) {
  const promotion = cityPromotion(city);
  const promoteIssue = promotion && !promotion.available ? {
    ...(!city.buildings.includes('longhouse') && { building: 'longhouse' }),
    text: !city.buildings.includes('longhouse') ? 'Сначала постройте длинный дом.' :
      city.population < promotion.population ? 'Нужно жителей: ' + promotion.population + '. Сейчас ' + city.population + '.' :
        'Повышение уже стоит в очереди.',
  } : null;
  return cityQueue(city) + (city.sites?town.city(city):buildingCatalogue(city)) +
    (promotion ? '<h3>Развитие поселения</h3>' + projectButton('promote', promotion.type, promotion, city, promoteIssue) : '');
}

function economy(city) {
  const available = freeWorkers(city);
  const finished = Boolean(world.result);
  const note = finished ? 'Сезон завершён.' : available <= 0 ?
    'Свободных жителей нет. Снимите одно из назначений, чтобы перевести работника или начать набор.' : '';
  return (city.sites?town.workforce(city):'')+'<h3>Работники</h3><section class="city-labour" aria-label="Распределение жителей">' +
    (note ? '<p class="description">' + note + '</p>' : '') +
    facts([['Жители в дружинах и найме', city.recruited], ['Потребление жителями', (city.population - city.recruited) + ' провизии / ' + rateUnit]]) +
    Object.entries(jobs).map(([job, label]) => {
      const n = city.workers[job];
      return `<div class="economy-row"><span>${label}</span>
        <button data-job="${job}" data-delta="-1" aria-label="${label}: убрать работника" ${finished || !n ? 'disabled' : ''}>−</button>
        <b>${n}</b><button data-job="${job}" data-delta="1" aria-label="${label}: добавить работника" ${finished || available <= 0 ? 'disabled' : ''}>+</button></div>`;
    }).join('') + '</section>';
}

function recruitment(city) {
  const dock = city.buildings.includes('shipyard') && (shared ? city.hasDock : hasRecruitmentDock(world, city));
  const chooseYard=city.docks?.length>1?'<label>Место спуска <select id="solo-yard">'+city.docks.map(k=>'<option value="'+k+'">'+hexUI.address(k)+'</option>').join('')+'</select></label>':'';
  return cityQueue(city, true) + chooseYard+ '<h3>Собрать дружину</h3><div class="city-recruitment actions">' + Object.entries(companies)
    .filter(([, project]) => project.work).map(([kind]) => {
      const project = recruitmentProject(house, kind);
      if(city.sites)return projectButton('recruit',kind,{...project,work:Math.max(1,project.work-city.recruitDiscount[kind])},city,recruitmentIssue(city,project,city.docks.length>0));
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
    <label>Серебро на автоматические действия за ${period}<input name="budget" type="number" min="0" max="1000" value="${profile.budget}" required></label>
    <label>Автоматический проект<select name="project"><option value="">Не строить автоматически</option>
      ${Object.entries(city.sites?hexUI.homes:buildings).filter(([kind, project]) =>
        (!project.capitalOnly || city.kind === 'capital') && (!city.buildings.includes(kind) || profile.project === kind)
      ).map(([kind, project]) => `<option value="${kind}" ${kind === profile.project ? 'selected' : ''}>${project.label}</option>`).join('')}</select></label>
    <label><input type="checkbox" name="buyMissing" ${checked(profile.buyMissing)}> Докупать материалы для проекта</label>
    <label><input type="checkbox" name="repairs" ${checked(profile.repairs)}> Ремонтировать аванпосты</label>
    <label><input type="checkbox" name="garrison" ${checked(profile.garrison)}> Пополнять гарнизон</label>
    <button class="primary">Сохранить приоритет</button></form>`;
}

let cityTab = cityTabs.includes(savedSession.cityTab) ? savedSession.cityTab : 'overview';
let unitPage = 'summary';
const localHistory = [];
function resetLocal(tab, building, k) {
  town?.clear();
  confirmation = undefined;
  localHistory.length = 0;
  cityQueueEdit = null;
  confirmProjectCancel = editQueue = showPlotBuilding = false;
  unitPage = 'summary';
  cityTab = cityTabs.includes(tab) ? tab : 'overview';
  if (building) {
    selectCityBuilding(k, building);
    cityTab = 'building';
  }
  $('selection').scrollTop = 0;
}

function enterLocal(page) {
  localHistory.push({cityTab, unitPage, scroll:$('selection').scrollTop,
    category:cityCatalogChoices.get(selected)?.category, focus:document.activeElement?.dataset});
  if (view === 'city') cityTab = page;
  if (view === 'unit') unitPage = page;
  cityQueueEdit = null;
  confirmProjectCancel = false;
  $('selection').scrollTop = 0;
}

function localBack() {
  if (confirmation) {
    const {scroll,opener} = confirmation;
    confirmation = undefined;
    render();
    $('selection').scrollTop = scroll;
    $('selection').querySelector(`[data-action="${opener}"]`)?.focus({preventScroll:true});
    return true;
  }
  if (material) return false;
  if (marching || attacking || expedition) {
    if (marchTarget != null || battle) { marchTarget = marchHover = battle = null; }
    else clearTargeting();
  } else if (ritualTarget) {
    if (ritualTarget.choice) ritualTarget.choice = null;
    else { openPane('pantheon'); return true; }
  } else if (view === 'city' && cityQueueEdit) {
    if (confirmProjectCancel) confirmProjectCancel = false;
    else cityQueueEdit = null;
  } else if (view === 'land' && showPlotBuilding) {
    showPlotBuilding = false;
  } else if (view === 'city' && cityTab !== 'overview' || view === 'unit' && unitPage !== 'summary') {
    const prev = localHistory.pop();
    cityTab = prev?.cityTab ?? (cityTab === 'building' ? 'construction' : 'overview');
    unitPage = prev?.unitPage ?? 'summary';
    if (prev?.category) cityCatalogChoices.set(selected, {category:prev.category});
    editQueue = false;
    render();
    $('selection').scrollTop = prev?.scroll ?? 0;
    const parts = Object.entries(prev?.focus ?? {});
    const opener = parts.length && [...$('selection').querySelectorAll('button')].find(b=>parts.every(([key,v])=>b.dataset[key]===v));
    (opener || $('workspace-heading')).focus({preventScroll:true});
    updateNavigation(view);
    return true;
  } else return false;
  announce();
  render();
  return true;
}
$('context-back').onclick = localBack;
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
  if(city.sites&&cityTab==='building')cityTab='construction';
  if (cityTab === 'building') {
    const kind = cityCatalogChoices.get(city.k)?.kind;
    if (Object.hasOwn(buildings,kind) && !city.buildings.includes(kind)) {
      const status = cityBuildingStatus(city,kind);
      return buildingPreview(city,kind,status) + buildingOrder(kind,status);
    }
    cityTab = 'construction';
  }
  if (Object.hasOwn(tabs,cityTab)) {
    const [title,content] = tabs[cityTab];
    return `<h2>${cityTab==='construction' ? 'Строительство' : title}<span class="city-kind">${esc(city.name)}</span></h2>
      <div class="city-workspace">${content(city)}</div>`;
  }
  const slots = citySlots(city, house);
  const profile = specialization(city);
  const occupiedCapital = city.kind === 'city' && world.cities[house.capital]?.occupiedBy;
  const capitalChoice = !occupiedCapital ? '' : world.rules?.victory === 'capitals' ?
    '<p class="description">Места столиц закреплены правилами матча.</p>' :
    '<button data-action="move-capital">Перенести столицу сюда · серебро 60 · древесина 35</button>';
  const [first] = cityWorkRows(city);
  const queue = first ? `<div class="brief-work city-work"><b>${esc(first.item.label)}</b>
    <span>${first.eta ? finishTime(first.eta) : first.status}</span>${cityProjectProgress(first.item)}
    ${first.blocked ? '<p class="description">'+esc(first.blocked)+'</p>' : ''}</div>` : '';
  return `<div class="city-workspace"><h2>${esc(city.name)}</h2>
    <span class="description city-kind">${settlementTypes[city.kind].label}${profile ? ' · ' + profile : ''}</span>
    <dl class="city-summary"><div><dt>Жители</dt><dd>${display(city.population)}</dd></div>
      <div><dt>Свободно</dt><dd>${display(freeWorkers(city))}</dd></div>
      <div><dt>${city.sites?'Жильё':'Спец. слоты'}</dt><dd>${city.sites?sharedSnapshot.town.ledger[city.k].housing:slots.used+' / '+slots.max}</dd></div></dl>
    <div class="brief-load"><span>${first ? 'Очередь строительства' : 'Очередь свободна'}</span>
      <b>${city.queue.length} / 6</b></div>${queue}
    ${solo&&city.k===house.capital?town.transfer():''}
    <nav class="city-tabs" aria-label="Управление поселением">${Object.entries(tabs).map(([key,[label]]) =>
      `<button data-city-tab="${key}">${label}</button>`).join('')}</nav>${capitalChoice}</div>`;
}

const combatRole = { scout: 'Разведка', light: 'Лёгкая пехота', spear: 'Копейная пехота',
  axe: 'Штурмовая пехота', shield: 'Тяжёлая пехота', bow: 'Стрелковая пехота', horse: 'Конница', ship: 'Флот' };

function gauge(label, value, max, caption) {
  return `<div><p><span>${label}</span><b>${caption}</b></p>
    <progress max="${max}" value="${value}" aria-label="${label}">${caption}</progress></div>`;
}

function duration(ms) {
  if (solo) return soloUI.turnDuration(ms);
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (seconds >= 3600) return Math.floor(seconds / 3600) + ' ч ' + Math.floor(seconds / 60) % 60 + ' мин';
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

const hasHold = (task) => task?.action === 'wait' && task.left === undefined;
const isWaiting = (unit) => hasHold(unit.orders[0]) && unit.orders[0].started;
const queuedPlan = (unit) => isWaiting(unit) ? unit.orders.slice(1) : unit.orders;
const canAppend = (plan) => plan.length < MAX_WAYPOINTS && !hasHold(plan.at(-1)) &&
  plan.every((task) => ['march', 'wait', 'supply', 'fortify'].includes(task.action));
function localEndTime(stamp) {
  if (solo) return soloUI.turnDate(stamp);
  const date = new Date(stamp);
  const anotherDay = date.toDateString() !== new Date(clockNow()).toDateString();
  return date.toLocaleString(supportedLocale(device.locale), {
    ...(anotherDay && { month: 'short', day: 'numeric' }), hour: '2-digit', minute: '2-digit',
  });
}

function scoutControls(unit) {
  if (!companies[unit.kind].canAutoScout) return '';
  const scout = unit.autoScout;
  const label = { moving: 'В пути', waiting: 'Ожидает', paused: 'Приостановлена' };
  const destination = scout?.goal;
  const target = valid(destination) && scout.status === 'moving' ?
    '<p class="description">Цель · ' + col(destination) + ' / ' + row(destination) + '</p>' : '';
  const path=unit.returnPath, end=path?.at(-1);
  const recovery=!solo || !scout || !needsOrder(unit) ? '' : !path ?
    '<p>Нет известного пути к снабжению. Освободите проход или постройте лагерь.</p>' :
    !path.length?'<p>Снабжение доступно на этой клетке при достаточном запасе провизии.</p>':
    `<p>Снабжение · ${col(end)} / ${row(end)} · путь по известным землям. Приказ отключит авторазведку.</p>
    <button data-action="withdraw-scout">${path.length>MAX_WAYPOINTS?'Первый участок пути к снабжению':'Отойти к снабжению'}</button>`;
  const locked = world.result || unit.orders.length;
  const start = !scout || scout.status === 'paused' ?
    '<button data-action="auto-scout-start"' + (locked ? ' disabled' : '') + '>' +
      (scout ? 'Продолжить авторазведку' : 'Авторазведка') + '</button>' : '';
  return '<section class="scout-controls">' +
    (scout ? '<p><strong>Авторазведка · ' + (label[scout.status] ?? 'Ищет границу') + '</strong></p>' : '') +
    target + recovery + (solo && scout && needsOrder(unit)?'<p>Выберите «Движение» для ручного маршрута к городу, лагерю или форту.</p>':'') + (scout?.reason ? '<p class="description">' + esc(scout.reason) + '</p>' : '') +
    (unit.orders.length ? '<p class="description">Авторазведка доступна после текущего приказа.</p>' : '') +
    '<div class="actions">' + start + (scout ? '<button data-action="auto-scout-stop">Остановить авторазведку</button>' : '') +
    '</div></section>';
}

function unitQueue(unit, { roster = false } = {}) {
  const orders = unit.orders;
  const editing = roster || editQueue;
  const control = roster ? ' data-queue-company="' + esc(unit.id) + '"' : '';
  const editable = (index, to) => {
    const queued = [...orders];
    const [current] = queued.splice(index, 1);
    if (to !== undefined) queued.splice(to, 0, current);
    return !queued.slice(0, -1).some(hasHold) &&
      queued.filter((task) => task.action === 'march').every(({ k }, row, steps) => distance(k, steps[row - 1]?.k ?? unit.k) === 1);
  };
  const queueHeading = '<header><h3>Очередь действий</h3>' + (roster ? '' :
    `<button data-action="edit-queue" aria-pressed="${editQueue}">${editQueue ? 'Готово' : orders.length ? 'Изменить' : 'Добавить'}</button>`) + '</header>';
  const extras = editing && !world.result && canAppend(queuedPlan(unit)) ?
    `<div class="actions"><button data-action="queue-task" data-kind="supply"${control}>Пополнить</button>` +
    `<button data-action="queue-task" data-kind="wait"${control}>Ждать</button></div>` : '';
  if (!orders.length) return '<section class="unit-queue">' + queueHeading +
    '<p class="description">' + (unit.autoScout ? 'Ручных приказов нет' : 'Очередь свободна') + '</p>' + extras + '</section>';
  const rows = [];
  for (const [index, task] of orders.entries()) {
    const last = rows.at(-1);
    if (!editing && last?.task.action === 'march' && task.action === 'march') {
      last.task = task;
      last.steps++;
    } else rows.push({ task, index, steps: 1 });
  }
  let pulses = 0;
  return '<section class="unit-queue">' + queueHeading + '<ol>' + rows.map(({ task, index, steps }, position) => {
    const finish = [world.cities[task.k],world.outposts[task.k]].find(inView)?.name;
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
    const time = open ? '—' : eta ? `<span data-eta="${eta}">${duration(remaining)}</span><small>≈ ${localEndTime(eta)}</small>` : 'В очереди';
    const controls = !editing || world.result ? '' : `<div class="queue-item-controls">
      <button data-action="move-order"${control} data-index="${index}" data-to="${index - 1}" aria-label="Поднять приказ ${index + 1}"
        ${index === 0 || !editable(index, index - 1) ? 'disabled' : ''}>↑</button>
      <button data-action="move-order"${control} data-index="${index}" data-to="${index + 1}" aria-label="Опустить приказ ${index + 1}"
        ${index === orders.length - 1 || !editable(index, index + 1) ? 'disabled' : ''}>↓</button>
      <button data-action="remove-order"${control} data-index="${index}" aria-label="Удалить приказ ${index + 1}"
        ${!editable(index) ? 'disabled' : ''}>×</button></div>`;
    return `<li><span class="queue-index" aria-hidden="true">${position + 1}</span><div><strong>${esc(label)}</strong>
      ${task.blocked ? '<p class="description">' + esc(task.blocked) + '</p>' :
        valid(task.k) ? `<p class="description">${col(task.k)} / ${row(task.k)}</p>` : ''}${progress}</div>
      <span class="queue-time">${time}<small>${task.blocked ? 'приостановлен' : index ? 'ожидает' : 'выполняется'}</small></span>${controls}</li>`;
  }).join('') + '</ol>' + extras + (editing && !world.result ? `<button data-action="cancel-orders"${control}>Очистить очередь</button>` : '') + '</section>';
}

function unitCard(unit) {
  const type = companies[unit.kind];
  if (unit.house !== actor) return '<p class="description">' + (hostile(unit) ? 'Противник' : 'Чужая дружина') + '</p><h2>' +
    type.label + '</h2>' + facts([['Численность', unit.people]]) +
    (unit.pvpProtection ? '<p class="description">' + esc(unit.pvpProtection) + '</p>' : '');
  const reserve = supplyReserve(world, house, unit);
  const supply = shared ? solo ? gameTime(unit.supply) : unit.supply + ' ч' : unit.supply + ' / ' + reserve;
  const overview = `<header class="unit-heading"><span class="kingdom-pennant" aria-hidden="true">ᛟ</span><div>
    <h2>${esc(unit.name || type.label)}</h2><p class="description">${combatRole[unit.kind] ?? combatRole[type.role]}${unit.fortified ? ' · укрепилась' : ''}</p>
    </div></header><div class="unit-overview"><div class="${type.naval ? icon('map') : 'unit-portrait'}" aria-hidden="true"></div>
    <div class="unit-gauges">${gauge('Численность', unit.people, unit.maximum, unit.people + ' / ' + unit.maximum)}
      ${gauge('Мораль', unit.morale, 100, unit.morale + '%')}${gauge('Снабжение', unit.supply, reserve, supply)}</div></div>`;
  if (battle) {
    const range = ([min, max]) => min === max ? display(min) : min + '–' + max;
    return '<h2>Атака</h2><h3>Прогноз боя · ' + esc(battle.label) + '</h3>' +
      facts([['Свои потери', range(battle.forecast.attacker)], ['Потери цели', range(battle.forecast.defender)]]) +
      '<ul class="saga">' + battle.forecast.factors.map((factor) => '<li>' + esc(factor.label) + '</li>').join('') + '</ul>' +
      '<div class="actions"><button class="primary" data-action="confirm-attack">Подтвердить атаку</button>' +
      '<button data-action="cancel-target">Отмена</button></div>';
  }
  if (marching) return (marchTarget!=null ? '<h2>Перемещение</h2>' : '') + '<p id="route-preview" class="description">Выберите подсвеченную цель на карте.</p>' +
    '<div class="actions">' + (marchTarget !== null ? '<button class="primary" data-action="confirm-march">Отправить</button>' : '') +
    '<button data-action="cancel-target">Отмена</button></div>';
  if (attacking || expedition) return  '<p class="description">Выберите отмеченный гекс.</p>' +
    '<button data-action="cancel-target">Отменить выбор</button>';
  if (unitPage==='orders') return '<h2>Приказы</h2>' + unitQueue(unit);
  const queue = `<button data-action="unit-orders">Приказы${unit.orders.length ? ' · '+unit.orders.length : ''}</button>`;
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
  const mayAttack = (!locked || isWaiting(unit)) && attackTargets(unit).length > 0;
  const mayFortify = !unit.fortified && (!locked || canAppend(plan) && !plan.some((task) => task.action === 'fortify'));
  const marchReason = plan.length >= MAX_WAYPOINTS ? 'Очередь приказов заполнена.' :
    hasHold(plan.at(-1)) ? 'Бессрочное ожидание завершает очередь.' : 'Текущий приказ должен завершиться перед переходом.';
  const attackReason = locked && !isWaiting(unit) ? 'Для атаки завершите текущий приказ.' : 'Нет доступной цели атаки в досягаемости.';
  const fortifyReason = unit.fortified ? 'Дружина уже укрепилась.' : 'Укрепление уже запланировано или очередь недоступна.';
  const restricted = (permitted, reason) => permitted ? '' : `disabled data-help-reason="${esc(reason)}"`;
  const actions = '<div class="unit-actions"><button ' + (mayMarch ? 'class="primary" ' : '') + 'data-action="march" ' +
    restricted(mayMarch, marchReason) + '><i aria-hidden="true">⌖</i>' + (plan.length ? 'Добавить переход' : 'Движение') + '</button>' +
    '<button ' + (!mayMarch && mayAttack ? 'class="primary" ' : '') + 'data-action="attack" ' + restricted(mayAttack, attackReason) +
    '><i aria-hidden="true">⚔</i>Атака</button>' +
    '<button data-action="formation-panel"><i aria-hidden="true">⠿</i>Построение</button>' +
    '<button data-action="' + (locked ? 'queue-task" data-kind="fortify' : 'fortify') +
    '" ' + restricted(mayFortify, fortifyReason) + '><i aria-hidden="true">⛨</i>Укрепиться</button>' +
    queue + scoutControls(unit) + '</div>' +
    ((!mayMarch || !mayAttack || !mayFortify) ? '<p class="description">' + [!mayMarch && marchReason, !mayAttack && attackReason,
      !mayFortify && fortifyReason].filter(Boolean).join(' ') + '</p>' : '') +
    (!locked && (occupation || raid || intercept || escort || siege || landfall || razeCity)
      ? '<div class="actions">' + occupation + raid + intercept + escort + siege + landfall + razeCity + '</div>' : '');
  const paths = unit.path ? '<p class="description">Специализация · ' + companyPaths[unit.path].label + '</p>' :
    unit.experience >= 4 ? '<h3>Специализация</h3>' + Object.entries(companyPaths).map(([kind, option]) =>
      `<button data-action="company-path" data-kind="${kind}">${option.label}</button><p class="description">${option.detail}</p>`).join('') : '';
  const help = shared && type.canAutoScout ? '<a class="kingdom-guide" href="' +
    esc(rulebook('scout', { unit: unit.id })) + '">Справка о разведчиках</a>' : '';
  if (unitPage!=='formation') return overview + cargo + actions +
    (unit.orders[0]?.blocked ? '<p class="description">'+esc(unit.orders[0].blocked)+'</p>' : '') + help;
  return '<h2>Построение</h2><section id="unit-detail">' +
    facts([['Атака', type.attack], ['Защита', type.defence], ['Опыт', unit.experience], ['Содержание', type.upkeep],
      ['Строй', formations[unit.formation].label], ['Командир', house.heroes?.[unit.commander]?.name || 'Свободно']]) +
    '<div class="actions">' + Object.entries(formations).map(([kind, form]) => {
      const needsStudy = form.knowledge && !knows(house, form.knowledge);
      return `<button data-action="formation" data-kind="${kind}" aria-pressed="${kind === unit.formation}"
        ${needsStudy ? 'disabled data-help-reason="Нужно знание «' + knowledge[form.knowledge].label + '»."' : ''}>${form.label}</button>` +
        (needsStudy ? knowledgeLink(form.knowledge) : '');
    }).join('') +
    '</div>' + paths + (!unit.orders.length ? raze + demobilize : '') + '</section>';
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
  const post = inView(world.outposts[k]) ? world.outposts[k] : null;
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
          ${item.label}</button><p class="description">${(solo ? item.effect?.replace('два часа','два хода') : item.effect) ?? 'Повышает отношение выбранного бога, пока святилище снабжается.'}</p>`).join('') + '</details>' : '';
  const rights = rightsNames[detail?.rights ?? (shared || visibleTo(world,house,k) ? rightsAt(k) : null)] ?? 'Разведанная земля';
  const quest = site && (shared ? detail?.questReason : questStatus(world, house, k));
  const rival = post && contacts().find((contact) => contact.id === post.house);
  const protection = post?.pvpProtection;
  const territorialClaim = post && post.house !== actor && !post.hostile && !post.occupiedBy &&
    !protection && !rival?.atWar && !rival?.pact?.accepted &&
    ownCities().some((town) => !town.occupiedBy && distance(town.k, k) <= 7);
  const claimButton = territorialClaim ? '<details><summary>Пограничный спор</summary>' +
    '<p class="description">Объявите войну за этот аванпост. Удерживайте его снабжённой дружиной ' + (solo ? 'шесть ходов' : 'шесть игровых часов') + ' для присоединения и заключения мира.</p>' +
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
      '<p class="description">' + esc(pending.blocked ?? pending.status) + '</p>' + cityProjectTime(pending.eta) +
      `<button data-action="needed-building" data-city="${projectCity.k}">К очереди города</button></section>` : '') +
    (site && (shared ? detail?.questAvailable : questAvailable(world, house, k)) ? '<button data-action="sacred-quest">Пройти испытание</button>' :
      typeof quest === 'string' ? '<p class="description">' + esc(quest) + '</p>' : '') +
    (house.research?(city&&plans.includes('settlement')?'<div class="actions" data-source="'+city.k+'">'+projectButton('develop','settlement',foundationProject(house),city)+'</div>':''):city && plans.length ? (showPlotBuilding ? `<div class="actions" data-source="${city.k}">` +
        plans.map((kind) => projectButton('develop', kind, outposts[kind] || foundationProject(house), city)).join('') + '</div>'
      : '<button data-action="plot-build">Строительство</button>') : '');
}

let developmentTab = ['studies', 'traditions', 'title', 'heroes', 'saga'].includes(savedSession.tabs?.development)
  ? savedSession.tabs.development : 'studies';
let developmentOpener;
let developmentTitle;
let developmentHero;
const developmentPointers = new Set();
const knowledgeView = newKnowledgeView();
const knowledgeOptions = () => ({ order: developmentOrder, enabled: !world.result, extra: knowledgeSpecialties, showPoints: false,
  onChange: () => { rememberSession(); updateNavigation(view); renderDevelopmentAction(); } });

function developmentOrder(label, command, { primary, locked, fields = '', showReason = true } = {}) {
  if (solo && ['lost','won'].includes(sharedSnapshot.tribute.phase)) return '';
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
  if(house.research)return town.research(knowledgeSpecialties);
  return renderKnowledge(house, knowledgeView, knowledgeOptions());
}

function traditionList() {
  return traditionChoices(house, (kind, status) =>
    developmentOrder('Принять', { action: 'tradition', kind }, { locked: status.reason }),solo);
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
  return heroCollection(house, { solo, selected: developmentHero, cities: ownCities(),
    units: ownUnits(), order: developmentOrder, enabled: !world.result });
}

function saga() {
  return sagaTimeline(house, ({ k }) => '<button type="button" data-development-locate="' + k + '">На карте</button>',
    solo ? tick => soloUI.turnDate(Math.max(1,tick)*HOUR) : undefined);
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
    (!house.research&&developmentTab === 'studies' && progressOf(house).studies?.length ?
      '<details class="study" data-development-disclosure="queue"><summary>Очередь знаний</summary><ol class="saga">' + progressOf(house).studies.map((key,index) =>
        `<li><button type="button" data-action="needed-knowledge" data-kind="${esc(key)}">${esc(knowledge[key].label)}</button>${solo ? " · "+knowledgeCost(house,key,index)+" очк." : ""}</li>`).join('') +
      '</ol></details>' : '');
}

const workspacePrimaryActions = {
  kingdom: '[data-action="realm-practice"]',
  commerce: '.realm-block button.primary:not(details:not([open]) *)',
  diplomacy: '.workspace-empty button.primary',
  pantheon: '.god-detail button.primary, .workspace-empty button.primary',
};
const mobileScreen = matchMedia('(max-width: 700px)');
mobileScreen.addEventListener('change', () => { if (chart) render(); });
let actionObserver;
function renderWorkspaceAction(pane, shortcut, selector) {
  actionObserver?.disconnect();
  const action = mobileScreen.matches && selector ? [...pane.querySelectorAll(selector)].find((button) =>
    !button.disabled && button.getClientRects().length) : null;
  shortcut.onclick = null;
  if (!action) { shortcut.parentElement.hidden = true; return; }
  shortcut.textContent = 'К действию · ' + action.textContent.trim();
  shortcut.onclick = () => {
    action.scrollIntoView({ block: 'center' });
    action.focus({ preventScroll: true });
  };
  actionObserver = new IntersectionObserver(([entry]) => {
    shortcut.parentElement.hidden = entry.intersectionRatio >= .9;
  }, { root: pane, threshold: .9 });
  actionObserver.observe(action);
}

function renderDevelopmentAction() {
  const pane = $('development-content');
  const selector = pane.querySelector('.knowledge-plan') ? '.knowledge-plan button.primary' :
    '.knowledge-detail button.primary, .knowledge-detail [data-progress="queue-study"], [data-hero-detail] button.primary, [data-title-detail] button.primary';
  renderWorkspaceAction(pane, $('development-action'), selector);
}

function renderDevelopment(reset = false) {
  if (!isDevelopment() || developmentPointers.size) return;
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
  if (!house.research&&developmentTab === 'studies') bindKnowledge(pane, house, knowledgeView, knowledgeOptions());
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
  renderDevelopmentAction();
}

function openDevelopment(tab = developmentTab, kind) {
  if (!chart) return;
  rememberDeskOrigin();
  const from = captureNavigation();
  if (!isDevelopment()) developmentOpener = document.activeElement;
  if (!isDevelopment()) clearTargeting();
  view = 'development';
  material = null;
  closeExtraNavigation();
  developmentTab = tab;
  if(house.research)town.select(kind);else if (kind) chooseKnowledge(knowledgeView, kind);
  announce();
  render();
  renderDevelopment(true);
  if (kind) $('development-content').querySelector('.knowledge-detail')?.focus();
  else $('development-close').focus({ preventScroll: true });
  updateNavigation(from);
}

const commerceTabs = { overview: 'Обзор', market: 'Рынок', population: 'Население', routes: 'Торговые маршруты' };
const kingdomTabs = { overview: 'Обзор', holdings: 'Владения', orders: 'Строительство',
  ...(sharedSnapshot?.north?.ratings ? { ratings: 'Рейтинги' } : {}) };
let commerceTab = Object.hasOwn(commerceTabs, savedSession.tabs?.commerce) ? savedSession.tabs.commerce : 'overview';
let kingdomTab = Object.hasOwn(kingdomTabs, savedSession.tabs?.kingdom) ? savedSession.tabs.kingdom : 'overview';
let openResource;

function workforce(cities) {
  return cities.reduce(({ total, employed, reserved, available }, city) => ({ total: total + city.population,
    employed: employed + city.population - city.recruited - freeWorkers(city),
    reserved: reserved + city.recruited, available: available + freeWorkers(city),
  }), { total: 0, employed: 0, reserved: 0, available: 0 });
}

function workforceStats({ total, employed, reserved, available }) {
  return [['Жители', total], ['Работают', employed], ['Свободны', available], ['В дружинах и наборе', reserved]];
}

function realmStats(entries) {
  return '<dl class="realm-stats">' + entries.map(([name, value]) =>
    '<div><dt>' + esc(name) + '</dt><dd>' + display(value) + '</dd></div>').join('') + '</dl>';
}

function realmAction(label, tile, object, { tab, unit } = {}) {
  return `<button type="button" data-locate="${tile}" data-object="${object}"${tab ? ` data-queue-tab="${tab}"` : ''}` +
    `${unit ? ` data-company="${esc(unit)}"` : ''}>${label}</button>`;
}

function economyOverview(trade) {
  const grid = Object.entries(materials).map(([key, label]) => {
    const balance = effective(key);
    return `<tr><th scope="row"><button type="button" class="resource-details-button" data-resource-detail="${key}" data-material="${key}"
        aria-label="${label}: источники и расходы" aria-expanded="${openResource === key}" aria-controls="realm-resource-sources">
        <i class="${icon(key)}" aria-hidden="true"></i><span>${label}</span></button></th>
      <td>${display(house.stock[key])}<small>из ${display(forecast.capacity[key])}</small></td>
      <td>${display(forecast.production[key])}</td><td>${display(forecast.consumption[key])}</td>
      <td class="${balance < 0 ? 'realm-negative' : balance > 0 ? 'realm-positive' : ''}">${indicator(balance)}${solo && forecast.production[key]-forecast.consumption[key]>balance+.005?'<small>Потери '+display(forecast.production[key]-forecast.consumption[key]-balance)+'</small>':''}</td></tr>`;
  }).join('');
  const resourceWarning = openResource && resourceDeficit(openResource);
  const detail = openResource ? '<h3>' + materials[openResource] + '</h3>' + surplusNote(openResource) + resourceSources(openResource) +
    (resourceWarning ? '<p class="realm-warning">' + resourceWarning + '</p>' : '') : '';
  const deficit = Object.entries(materials).map(([key, label]) => [label, resourceDeficit(key)]).filter(([, text]) => text);
  const market = (!trade.open || trade.arrivalTradeRestriction ? marketStatus(trade) :
    '<p class="description">Принимайте предложения и выставляйте ресурсы на продажу.</p>') +
    (trade.open ? '<button type="button" class="primary" data-action="realm-market">Открыть рынок</button>' : '');
  return '<div class="realm-columns economy-columns"><section class="realm-block"><h2>Запасы и баланс</h2>' +
    '<table class="realm-resource-table" aria-label="Запасы и изменение ресурсов за ' + period + '"><thead><tr>' +
    '<th scope="col">Ресурс</th><th scope="col">Запас</th>' +
    ['Доход','Расход','Баланс'].map(label=>`<th scope="col">${label}<span>/${rateUnit}</span></th>`).join('') +
    '</tr></thead><tbody>' + grid + '</tbody></table>' +
    '<section class="realm-resource-sources" id="realm-resource-sources"' + (detail ? '' : ' hidden') + '>' + detail + '</section></section>' +
    '<aside class="realm-side"><section class="realm-block"><h2>До дефицита</h2>' +
    (deficit.length ? '<ul class="realm-inline-list">' + deficit.map(([label, text]) => '<li><b>' + label + '</b><p>' + text + '</p></li>').join('') + '</ul>' :
      '<p class="description">По текущему прогнозу запасы не сокращаются.</p>') + '</section>' +
    '<section class="realm-block"><h2>Рынок</h2>' + market + '</section></aside></div>';
}

function populationCard(cities) {
  return '<section class="realm-block"><h2>Население</h2>' + realmStats(workforceStats(workforce(cities))) +
    '<ul class="realm-items">' + cities.map((city) => {
      const { total, employed, reserved, available } = workforce([city]);
      return `<li><div><h3>${esc(city.name)}</h3><p class="description">${settlementTypes[city.kind].label} · ${total} жителей ·
        работают ${employed} · свободны ${available}${reserved ? ' · в дружинах и наборе ' + reserved : ''}</p></div>
        ${realmAction('К работникам', city.k, 'city', { tab: 'economy' })}</li>`;
    }).join('') + '</ul></section>';
}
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

function constructionDestination(kind) {
  const cities = ownCities().filter((city) => !city.occupiedBy && !city.buildings.includes(kind))
    .sort((a, b) => Number(b.k === house.capital) - Number(a.k === house.capital));
  const queued = cities.find((city) => city.queue.some((item) => item.action === 'build' && item.kind === kind));
  return { queued, city: queued ?? cities.find((city) => !buildingIssue(city, kind) && !queueBlock(city)) ?? cities[0] };
}

function marketAccess() {
  if (!knows(house, 'logistics'))
    return '<p>Рынок открывает «Купеческое дело».</p>' + knowledgeLink('logistics', true);
  const { queued: started, city } = constructionDestination('market');
  if (!city) return '<p class="description">Для рынка нужно свободное от оккупации поселение.</p>';
  return '<p>' + (started ? 'Рынок стоит в очереди города «' + esc(city.name) + '».' :
    'Для торговли постройте рынок в одном из поселений.') + '</p>' +
    `<button class="primary" data-action="needed-building" data-kind="market" data-city="${city.k}">${started ? 'К очереди города' : 'К стройке рынка'}</button>`;
}

function marketStatus(trade) {
  if (world.result) return '<div class="realm-locked"><strong>Сезон завершён</strong><p>Новые сделки недоступны.</p></div>';
  const reason = trade.arrivalTradeRestriction;
  return '<div class="realm-locked"><strong>' + (trade.open ? 'Обмен между кланами ограничен' : 'Рынок недоступен') + '</strong>' +
    (trade.open ? '' : marketAccess()) + (reason ? '<p class="description">' + esc(reason) + '</p>' : '') + '</div>';
}

let marketFilter='';
function soloMarket(trade) {
  const t=sharedSnapshot.tribute;
  const own=[...trade.offers,...trade.bids].filter(o=>o.own);
  const pending=Object.entries(trade.returns);
  const fair=trade.fair;
  const lot=o=>{
    const buy=Boolean(o.seller);
    const action=o.own?(buy?'withdraw-offer':'withdraw-bid'):(buy?'buy':'fill-bid');
    const give=buy?'silver':o.material, take=buy?o.material:'silver';
    const cost=buy?o.price:o.amount, gain=buy?o.amount:o.price;
    const reason=o.own?'':house.stock[give]<cost?'Нужно '+cost+' · '+materials[give]:
      house.stock[take]+gain>forecast.capacity[take]?'Нет места · '+materials[take]:'';
    const label=o.own?(buy?'Продаю':'Покупаю'):esc(o.seller||o.buyer)+' · ИИ';
    return `<li><div><strong>${materials[o.material]} × ${o.amount} · ${o.price} серебра</strong>
      <small>${label} · ${(o.price/o.amount).toLocaleString('ru-RU',{maximumFractionDigits:3})} за ед.</small>
      <small>Остаток ${o.available??o.amount} · до хода ${o.until}</small>
      ${reason||o.wait?'<small>'+esc(reason||o.wait)+'</small>':''}</div>
      <button data-market="${action}" data-id="${esc(o.id)}" ${reason?'disabled':''}>${o.own?'Снять':buy?'Купить':'Продать'}</button></li>`;
  };
  const list=(rows,empty)=>'<ul class="solo-lots">'+(rows.map(lot).join('')||'<li>'+empty+'</li>')+'</ul>';
  const form=(act,title)=>`<details><summary>${title}</summary><form class="trade-form" data-market-form="${act}">
    <label>Ресурс<select name="material">${materialOptions(offerMaterials)}</select></label>
    <label>Количество<input name="amount" type="number" value="10" min="1" max="500" required></label>
    <label>Серебро за весь лот<input name="price" type="number" value="5" min="1" max="10000" required></label>
    <button class="primary">Разместить на 12 ходов</button></form></details>`;
  const filter=o=>!o.own && (!marketFilter || marketFilter===o.material);
  const locked=!trade.open;
  const deals=`<button data-action="solo-routes">Обмен с кланами · ${sharedSnapshot.north.contacts.length}</button>`;
  const history=trade.receipts.length?'<details><summary>Журнал сделок</summary>'+trade.receipts.map(e=>'<p>Ход '+e.tick+' · '+esc(e.text)+'</p>').join('')+'</details>':'';
  const controls=own.length||pending.length?'<h3>Мои заявки</h3>'+list(own,'Нет активных заявок.')+
    pending.map(([k,n])=>'<p>К возврату · '+materials[k]+' '+display(n)+'. Освободите место до новой заявки.</p>').join(''):'';
  if (['lost','won'].includes(t.phase)) return '<p>Сага завершена. Доступен журнал сделок.</p>'+history;
  if (locked) return marketStatus(trade)+'<p>Обмен с соседями доступен и без рынка.</p>'+deals+controls+history;
  const next=world.tick+(4-world.tick%24+24)%24;
  return `<div class="solo-market">
    <div class="actions">${deals}<button data-action="return-bill">К дани · год ${t.bill.year}</button></div>
    <p>Поставка купцов · ход ${trade.shipment}. Ярмарка · ${fair?'до хода '+(world.tick-world.tick%24+9):'ходы '+next+'–'+(next+5)}.</p>
    ${fair?`<div class="actions"><span>Ярмарка · ${materials[fair.material]} × ${fair.amount} за ${fair.price} серебра</span>
      ${fair.bought?'Куплено':house.stock.silver<fair.price?'Не хватает серебра':house.stock[fair.material]+fair.amount>forecast.capacity[fair.material]?'Нет места':
      `<button data-market="buy-fair" data-day="${fair.day}">Купить припасы</button>`}</div>`:''}
    ${controls}
    <div class="goods-filter">${[['','Все'],...offerMaterials].map(([k,v])=>`<button data-goods="${k}" aria-pressed="${k===marketFilter}">${v}</button>`).join('')}</div>
    <div class="solo-columns"><section><h3>Купить у купцов и кланов</h3>${list(trade.offers.filter(filter),'Нет свободного товара. Дождитесь поставки.')}</section>
    <section><h3>Продать сразу</h3>${list(trade.bids.filter(filter),'Спрос исчерпан. Дождитесь следующей поставки.')}</section></div>
    ${t.canAdvance && !pending.length?'<p>Резерв сразу. Расчёт целыми лотами при смене хода, сначала лучшая цена, затем ранние заявки.</p>'+form('sell','Выставить на продажу')+form('bid','Заявка на покупку'):''}
    ${history}</div>`;
}

function soloAgreements() {
  const entries=sharedSnapshot.north.contacts;
  return '<p>Бартер и короткие серии доступны без рынка. Постоянный караван открывают «Торговые договоры» или гильдия караванщиков.</p>'+
    (canSignTradeRoutes(house)?'':knowledgeLink('treaties',true))+
    (!entries.length?'<p>Знакомых соседей пока нет. Включите авторазведку.</p>':'')+
    '<div class="solo-columns">'+entries.slice().sort((a,b)=>Number(!!b.agreement)-Number(!!a.agreement)).map(c=>{
      const d=c.agreement;
      const items=c.actions.filter(a=>['exchange','regular','route','stop-route','end-trade'].includes(a.id));
      return `<section><h3>${esc(c.name)} · ИИ</h3><p>${esc(c.status)} · ${esc(c.seeks)}</p>
        ${d?`<strong>${esc(d.id)} · ${d.permanent?'Караван · рейсов '+d.delivered:'Осталось поставок '+d.left}</strong>
          <p>Отдаём ${materials[d.take]} × ${d.qty} → ${materials[d.give]} × ${d.back}. Резерв партнёра ${d.reserve}.</p>
          <p>${esc(d.state || (d.permanent && !d.reserve?'Отправка':'Доставка'))} · ход ${d.due}</p>${d.k!=null?realmAction('К каравану',d.k,'land'):''}`:''}
        ${!items.length?'<p>Пока нет встречной потребности.</p>':''}
        ${items.map(a=>`<div><strong>${esc(a.label)}</strong><p>${esc([a.cost,a.effect,a.terms,a.risk].filter(Boolean).join(' · '))}</p>
          ${a.disabled?'<p>'+esc(a.disabled)+'</p>':`<button data-review-route="${esc(c.id)}" data-choice="${a.id}">Условия · ${esc(a.label)}</button>`}</div>`).join('')}
          <button data-north="clan" data-ref="${esc(c.id)}">К переговорам</button></section>`;
    }).join('')+'</div>';
}


function marketCard(trade) {
  if (solo) return soloMarket(trade);
  const prices = Object.entries(trade.prices).map(([key, value]) => [materials[key], display(value) + ' серебра']);
  const marketIssue = ({ material, amount, price, hostile, own }) => {
    if (world.result) return 'Сезон завершён.';
    if (!own && trade.arrivalTradeRestriction) return trade.arrivalTradeRestriction;
    if (hostile) return 'Торговля с враждебным кланом недоступна.';
    if (!own && house.stock.silver < price) return 'Не хватает серебра: ' + display(price - house.stock.silver) + '.';
    return house.stock[material] + amount > forecast.capacity[material] ? 'В хранилище не хватает места.' : '';
  };
  const entries = trade.offers.filter((offer) => offer.own || trade.open).map((offer) => {
    const reason = marketIssue(offer);
    return `<li><strong>${materials[offer.material]} · ${offer.amount}</strong><p class="description">${esc(offer.seller)} · ${offer.price} серебра</p>
      <button data-market="${offer.own ? 'withdraw-offer' : 'buy'}" data-id="${offer.id}" ${reason ? 'disabled' : ''}>
      ${offer.own ? 'Снять' : 'Купить'}</button>${reason ? '<p class="description">' + esc(reason) + '</p>' : ''}</li>`;
  });
  const offers = entries.length ? '<ul class="trade-list">' + entries.join('') + '</ul>' : trade.open ?
    '<p class="description">На рынке пока нет предложений.</p>' : '';
  const fair = trade.open && trade.fair;
  const fairIssue = fair && !fair.bought ? marketIssue({ ...fair, own: true }) ||
    (house.stock.silver < fair.price ? 'Не хватает серебра: ' + display(fair.price - house.stock.silver) + '.' : '') : '';
  return (!trade.open || trade.arrivalTradeRestriction || world.result ? marketStatus(trade) : '') + (fair ? `<section class="study"><h3>Странствующие торговцы</h3>
    <p>${materials[fair.material]} · ${fair.amount} за ${fair.price} серебра</p>
    ${fair.bought ? '<p class="realm-positive">✓ Куплено' + (solo ? ' на этой ярмарке' : ' на сегодня') + '</p>' :
      `<button class="primary" data-market="buy-fair" data-day="${fair.day}" ${fairIssue ? 'disabled' : ''}>Купить припасы</button>`}
    ${fairIssue ? '<p class="description">' + esc(fairIssue) + '</p>' : ''}</section>` : '') +
    (prices.length ? '<h3>Последние цены за единицу</h3>' + facts(prices) : '') + offers +
    (trade.open && !trade.arrivalTradeRestriction && !world.result ? '<h3>Продать ресурсы</h3><form class="trade-form" data-market-form="sell">' +
      '<label>Ресурс<select name="material">' + materialOptions(offerMaterials) + '</select></label>' +
      '<label>Количество<input name="amount" type="number" value="10" min="1" max="500" required></label>' +
      '<label>Цена в серебре<input name="price" type="number" value="30" min="1" max="10000" required></label>' +
      '<button class="primary">Выставить на рынок</button></form>' : '');
}

const dealStates = { offered: 'Предложен', waiting: 'Ожидает ресурсов или доставки', travel: 'Караван в пути',
  blocked: 'Маршрут заблокирован', intercepted: 'Караван перехвачен', 'sea-danger': 'Морское чудовище',
  'awaiting-toll': 'Ожидает серебра для пошлины', 'awaiting-arrival': 'Ждёт окончания стартовой поддержки' };
function contractsCard(trade) {
  if (solo) return soloAgreements();
  const known = contacts();
  const restriction = world.result ? 'Сезон завершён.' : trade.arrivalTradeRestriction;
  const entries = trade.contracts.map((deal) => {
    const partner = known.find((contact) => contact.id === (deal.mine ? deal.buyer : deal.seller));
    const caravan = trade.caravans.find(({ id }) => id === deal.id);
    const accepted = deal.state !== 'offered';
    const blocked = deal.paused || !accepted ? restriction : '';
    const accept = deal.state === 'offered' && !deal.mine
      ? `<button data-market="accept-deal" data-id="${deal.id}" ${blocked ? 'disabled' : ''}>Принять</button>` : '';
    const pause = deal.recurring && accepted ?
      `<button data-market="${deal.paused ? 'resume-deal' : 'pause-deal'}" data-id="${deal.id}" ${blocked || world.result ? 'disabled' : ''}>
      ${deal.paused ? 'Возобновить' : 'Приостановить'}</button>` : '';
    return `<li><strong>${esc(partner?.name || 'Другой дом')}</strong><p>${deal.paused ? 'Приостановлен' : dealStates[deal.state]} ·
      ${deal.recurring ? 'Регулярный маршрут' : 'Разовая поставка'}${deal.delivered ? ' · Доставлено: ' + deal.delivered : ''}</p>
      <p class="description">${deal.amount} · ${materials[deal.material]} ⇄ ${deal.receiving} · ${materials[deal.wanted]}</p>
      ${blocked ? '<p class="description">' + esc(blocked) + '</p>' : ''}<div class="actions">${accept}${pause}
      ${caravan ? realmAction('К каравану', caravan.k, 'land') : ''}<button data-market="cancel-deal" data-id="${deal.id}"
      ${world.result ? 'disabled' : ''}>Закрыть договор</button></div></li>`;
  });
  const potential = known.filter((item) => !item.atWar);
  const list = entries.length ? '<ul class="trade-list">' + entries.join('') + '</ul>' : '<p class="description">Нет текущих договоров.</p>';
  if (restriction || !trade.open) return list;
  if (!potential.length) return list + '<p class="description">Для прямого обмена нужен контакт с мирным кланом.</p>' +
    '<button data-action="realm-diplomacy">К дипломатии</button>';
  const recurring = canSignTradeRoutes(house);
  return list + '<form class="trade-form" data-market-form="offer-deal"><label>Партнёр<select name="buyer">' +
    potential.map(({ id, name }) => `<option value="${esc(id)}">${esc(name)}</option>`).join('') + '</select></label>' +
    '<label>Предлагаем<select name="material">' + materialOptions(offerMaterials) + '</select></label>' +
    '<label>Количество<input name="amount" type="number" value="10" min="1" max="500" required></label>' +
    '<label>Получаем<select name="wanted">' + materialOptions(Object.entries(materials).reverse()) + '</select></label>' +
    '<label>Количество<input name="receiving" type="number" value="20" min="1" max="500" required></label>' +
    '<label><input name="recurring" type="checkbox" ' + (recurring ? '' : 'disabled') + '> Регулярный маршрут</label>' +
    '<button class="primary">Предложить обмен</button></form>' + (recurring ? '' :
    '<p class="description">Регулярный маршрут открывают «Торговые договоры» или «Караванная гильдия».</p>' + knowledgeLink('treaties'));
}

function diplomacyCard() {
  const known = contacts();
  if (!matchPolicy(world, 'diplomacy')) return '<h2>Отношения между кланами</h2><p class="description">' + (world.rules.diplomacy === 'teams' ?
    'Альянсы закреплены на весь матч. Члены одного альянса помогают друг другу и сражаются с другим альянсом.' :
    'Договоры и перемирия отключены. Остальные участники — противники.') + '</p>' +
    (known.length ? '<ul class="trade-list">' + known.map((contact) =>
      '<li><strong>' + esc(contact.name) + '</strong> · ' + (contact.pact?.accepted ? 'Союзник' : 'Противник') + '</li>').join('') + '</ul>' : '');
  const tabs = workspaceTabs('Дипломатия', { neighbors: 'Соседи', offers: 'Предложения', agreements: 'Договоры', wars: 'Войны' }, diplomacyTab, 'diplomacy-tab');
  const north = sharedSnapshot?.north;
  if (north && northPage) return northUI.workspace(north, northPage, northPreview, icon, clockNow(), northLoadFailed);
  const directory = northUI.directory(north, diplomacyTab, clockNow());
  if (!known.length && !north?.contacts?.length && (!directory || diplomacyTab === 'neighbors')) {
    const scouts = ownUnits().filter((unit) => companies[unit.kind].canAutoScout);
    const scout = scouts.find(unitIdle) ?? scouts[0];
    const next = scout ? unitMapLink(scout, unitIdle(scout) ? 'К разведчикам' : 'Показать разведчиков') :
      `<button class="primary" data-locate="${house.capital}" data-object="city" data-queue-tab="army">К набору разведчиков</button>`;
    return tabs + directory + `<article class="workspace-empty"><i class="${icon('map')}" aria-hidden="true"></i><h2>Соседи не обнаружены</h2>
      <p>Разведайте земли за пределами известных гексов. После встречи с другим кланом здесь появятся его отношения и доступные соглашения.</p>${next}</article>`;
  }
  const filtered = known.filter((contact) => diplomacyTab === 'neighbors' ||
    diplomacyTab === 'wars' && contact.atWar || diplomacyTab === 'agreements' && contact.pact?.accepted ||
    diplomacyTab === 'offers' && (contact.truce || contact.pact && !contact.pact.accepted));
  const empty = { offers: 'Открытые предложения появятся здесь. Вы можете предложить соглашение во вкладке «Соседи».',
    agreements: 'Принятых соглашений пока нет. Откройте «Соседи», чтобы посмотреть доступные условия.',
    wars: 'Сейчас клан ни с кем не воюет.' };
  if (directory && !filtered.length) return tabs + directory;
  return tabs + directory + (filtered.length ? '<ul class="workspace-cards diplomacy-cards">' + filtered.map((contact) => {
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
      ' · удержание ' + aim.held + ' / ' + aim.required + ' ' + rateUnit + '</p>' + (house.seen[aim.k] ?
        `<button data-locate="${aim.k}" data-object="land">К аванпосту</button>` : '') : '';
    const agreement = { alliance: 'Союз', vassal: 'Вассальный договор', annex: 'Передача аванпоста' }[pact?.type];
    const status = pact?.accepted ? agreement : pact ? (pact.to === actor ? 'Входящее предложение' : 'Исходящее предложение') + ' · ' + agreement :
      contact.truce ? (contact.truce === actor ? 'Перемирие предложено' : 'Входящее перемирие') : contact.atWar ? 'Война' : 'Мир';
    return `<li><h2>${esc(contact.name)}</h2><p class="workspace-status">${esc(status)}</p>
      <div class="actions"><button data-action="${action}" data-target="${esc(contact.id)}"
        ${contact.truce === actor || action === 'war' && contact.pvpProtection ? 'disabled' : ''}>
      ${contact.truce === actor ? 'Предложение отправлено' : labels[action]}</button>${options}${terms}</div>
      ${contact.pvpProtection ? '<p class="description">' + esc(contact.pvpProtection) + '</p>' : ''}${objective}</li>`;
  }).join('') + '</ul>' : `<p class="workspace-empty">${empty[diplomacyTab]}</p>`);
}

function commerceCard() {
  const trade = tradeState();
  const panels = {
    overview: () => economyOverview(trade), market: () => '<section class="realm-block"><h2>Рынок</h2>' + marketCard(trade) + '</section>',
    population: () => populationCard(ownCities()), routes: () => '<section class="realm-block"><h2>Торговые маршруты</h2>' +
      (solo || trade.open && !trade.arrivalTradeRestriction ? '' : marketStatus(trade)) + contractsCard(trade) + '</section>',
  };
  return workspaceTabs('Разделы экономики', commerceTabs, commerceTab, 'commerce-tab') +
    `<div class="realm-screen" data-commerce-panel="${commerceTab}">${(panels[commerceTab] ?? panels.overview)()}</div>`;
}

const godArt = { odin: ['units', 'Scout'], thor: ['buildings', 'Forge'], freyr: ['resources', 'Wheat'],
  freyja: ['buildings', 'Shrine'], njord: ['units', 'Trireme'], loki: ['buildings', 'Burial Tomb'] };
let chosenGod = 'odin';

function shrineLink() {
  const { queued, city } = constructionDestination('shrine');
  return city ? `<button class="primary" data-action="needed-building" data-kind="shrine" data-city="${city.k}">` +
    (queued ? 'К очереди святилища' : 'К строительству святилища') + '</button>' :
    '<p class="description">Для святилища нужно своё поселение без оккупации.</p>';
}

function pantheonCard() {
  if (!matchPolicy(world, 'mythology')) return '<h2>Боги и ритуалы</h2><p class="description">Мифология выключена правилами матча.</p>';
  const pantheon = pantheonOf(house);
  const tabs = workspaceTabs('Пантеон', { ...(solo && { tribute:'Дань' }), gods: 'Боги', rites: 'Ритуалы', shrines: 'Святилища' }, pantheonTab, 'pantheon-tab');
  const active = Object.keys(gods).flatMap((kind) => {
    const current = blessing(world, house, kind);
    return current ? [{ kind, eta: economyDeadline(current.until - world.tick) }] : [];
  });
  const slots = '<section class="blessings-summary" aria-label="Действующие благословения"><header><h2>Благословения</h2><p>' +
    active.length + ' / 3 · Благосклонность ' + display(house.accounts.favour) + '</p></header><ul class="blessing-slots">' +
    Array.from({ length: 3 }, (_, index) => {
      const item = active[index];
      return item ? `<li data-active-blessing="${item.kind}"><strong>${gods[item.kind].rite}</strong>
        <p>Осталось <span data-eta="${item.eta}">${duration(item.eta - clockNow())}</span> · до ${localEndTime(item.eta)}</p></li>` :
        '<li class="vacant-blessing">Свободный слот</li>';
    }).join('') + '</ul></section>';
  if (pantheonTab === 'shrines') {
    const cities = ownCities().filter((city) => city.buildings.includes('shrine'));
    const posts = Object.values(world.outposts).filter((post) => post.house === actor && post.kind === 'shrine');
    const entries = [...cities, ...posts].map((place) => `<li><h3>${esc(place.name || outposts.shrine.label)}</h3>
      <p class="description">${place.occupiedBy ? 'Оккупировано' : 'supply' in place ? 'Снабжение · ' + place.supply + '%' : 'Городское святилище'}</p>
      <button data-locate="${place.k}" data-object="${'buildings' in place ? 'city' : 'land'}">К святилищу</button></li>`);
    const relics = Object.values(house.relics ?? {});
    return tabs + slots + (entries.length ? '<ul class="workspace-cards">' + entries.join('') + '</ul>' :
      '<article class="workspace-empty"><h2>Святилище открывает ритуалы</h2>' + shrineLink() + '</article>') +
      (relics.length ? '<h3>Реликвии</h3>' + relics.map((relic) =>
        `<section class="study"><strong>${esc(relic.name)}</strong><p class="description">${esc(relic.description)}</p></section>`).join('') : '');
  }
  const collection = '<div class="workspace-cards gods-cards" aria-label="Боги">' + Object.entries(gods).map(([kind, god]) =>
    `<button data-god="${kind}" aria-pressed="${kind === chosenGod}"><i class="ui-art ${artClass(...godArt[kind])}" aria-hidden="true"></i>
      <span><strong>${pantheonTab === 'rites' ? god.rite : god.label}</strong><small>${solo ? god.effect.replace('за игровой час','за ход') : god.effect}</small>
      <progress value="${pantheon.regard[kind] ?? 0}" max="100" aria-label="Благосклонность · ${god.label}"></progress>
      <small>Благосклонность · ${pantheon.regard[kind] ?? 0} / 100</small></span></button>`).join('') + '</div>';
  const god = {...gods[chosenGod],favour:favourPrice(world,house,chosenGod)};
  const missing = house.stock[god.material] < god.amount ? `${materials[god.material]} · есть ${display(house.stock[god.material])}, нужно ${god.amount}.` : '';
  const lowFavour = house.accounts.favour < god.favour ? `Благосклонность · есть ${display(house.accounts.favour)}, нужно ${god.favour}.` : '';
  const hint = world.result ? 'Сезон завершён.' : solo ? sharedSnapshot.rituals[chosenGod] : ritualStatus(world, house, chosenGod);
  const reason = hint === 'Для ритуала не хватает ресурсов или благосклонности.' ? [missing, lowFavour].filter(Boolean).join(' ') : hint;
  const needShrine = hint === 'Постройте святилище.';
  const label = god.target === 'company' ? 'Выбрать дружину' : god.target === 'plot' ? 'Выбрать гекс' : god.rite;
  const condition = god.target === 'company' ? 'Ваша дружина' : god.target === 'plot' ? 'Разведанный гекс' : 'Весь клан';
  const cooldown = pantheon.cooldown[chosenGod] > world.tick ? economyDeadline(pantheon.cooldown[chosenGod] - world.tick) : null;
  const details = `<section class="workspace-detail god-detail" aria-labelledby="god-heading" tabindex="-1">
    <h2 id="god-heading">${god.rite}</h2><p>${solo ? god.effect.replace('за игровой час','за ход') : god.effect}</p>${facts([
      ['Цель', condition], ['Стоимость', materials[god.material] + ' ' + god.amount + ' · благосклонность ' + god.favour],
      ['Длительность', gameTime(ritualDuration(house, chosenGod))], ['Восстановление', gameTime(god.cooldown)],
    ])}${cooldown ? `<p>Доступно через <span data-eta="${cooldown}">${duration(cooldown - clockNow())}</span> · в ${localEndTime(cooldown)}</p>` : ''}
    ${reason ? `<p class="description">${esc(reason)}</p>` : ''}${needShrine ? shrineLink() : ''}
    <button class="primary" data-ritual="${chosenGod}" ${hint ? 'disabled' : ''}>${label}</button></section>`;
  return tabs + slots + '<div class="pantheon-layout">' + collection + details + '</div>';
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
  if (solo) {
    const end=sharedSnapshot.north?.protectionUntil;
    return end>clockNow()?'<section class="realm-arrival">Защита от первого набега ИИ · ещё '+duration(end-clockNow())+'</section>':'';
  }
  const arrival = sharedSnapshot?.arrival;
  if (!arrival || world.result || !arrival.protectedUntil && !arrival.boostPercent && !arrival.finale) return '';
  return '<section class="realm-arrival" aria-label="Новая высадка"><div><strong>' + (arrival.finale ? 'Финальные испытания' :
    arrival.protectedUntil ? 'Защита<span class="realm-arrival-long"> новой высадки</span>' : 'Догоняющее развитие') + '</strong> ' +
    (arrival.protectedUntil ? '<span>· ' + (arrival.finale ? 'до конца сезона' : 'ещё ' + finishTime(arrival.protectedUntil)) + '</span> ' : '') +
    (arrival.boostPercent ? '<span>· +' + arrival.boostPercent + '% к базовому хозяйству' +
      (arrival.boostUntil ? ' ещё ' + finishTime(arrival.boostUntil) : '') + '</span> ' : '') +
    (arrival.finale ? '<span>· вне общего рейтинга</span>' : '') + '</div>' +
    (arrival.protectedUntil && !arrival.finale ? '<button data-action="renounce-protection" aria-label="Отказаться от защиты">Отказаться<span class="realm-arrival-long"> от защиты</span></button>' : '') + '</section>';
}

function realmItems(rows, empty) {
  return rows.length ? '<ul class="realm-items">' + rows.join('') + '</ul>' : '<p class="description">' + empty + '</p>';
}

function realmItem(title, detail, action = '') {
  return '<li><div><h3>' + esc(title) + '</h3>' + (detail ? '<p class="description">' + detail + '</p>' : '') + '</div>' + action + '</li>';
}

function holdingCounts(cities, posts) {
  const names = { capital: 'Столицы', city: 'Города', village: 'Деревни', settlement: 'Поселения' };
  return [...Object.entries(names).map(([kind, label]) => [label, cities.filter((city) => city.kind === kind).length]),
    ['Аванпосты', posts.length]];
}

function holdingsCard(cities, posts) {
  const places = cities.map((city) => realmItem(city.name, settlementTypes[city.kind].label + ' · ' + city.population + ' жителей · ' +
    (city.occupiedBy ? 'оккупировано' : city.queue.length ? esc(city.queue[0].label) : 'свободная очередь'),
  realmAction('Открыть', city.k, 'city')));
  const postsList = posts.map((post) => realmItem(outposts[post.kind].label,
    post.occupiedBy ? 'Оккупирован' : 'Снабжение ' + display(post.supply) + '%', realmAction('На карте', post.k, 'land')));
  return '<section class="realm-block"><h2>Владения</h2>' + realmStats(holdingCounts(cities, posts)) +
    '<div class="realm-columns realm-holdings"><section><h3>Поселения</h3>' + realmItems(places, 'У клана пока нет поселений.') +
    '</section><section><h3>Аванпосты</h3>' + realmItems(postsList, 'У клана пока нет аванпостов.') + '</section></div></section>';
}

const shortDate = new Intl.DateTimeFormat('ru', { dateStyle: 'short', timeStyle: 'short' });
const projectLink = (city, item) => realmAction('К заказу', city.k, 'city', { tab: item.action === 'recruit' ? 'army' : 'construction' });

function realmOrders(rows, title, empty) {
  return '<section class="realm-block"><h2>' + title + '</h2>' + realmItems(rows.map(({ city, item, eta, status, blocked }) =>
    realmItem(item.label, esc(city.name) + ' · ' + esc(status) + (eta ? ' · осталось ' + finishTime(eta) +
      ' · ориентир ' + (solo ? soloUI.turnDate(eta) : shortDate.format(eta)) : '') + (blocked ? '<br>' + esc(blocked) : ''), projectLink(city, item))), empty) + '</section>';
}

function councilOverview({ cities, posts, work }) {
  const { used, capacity, efficiency } = forecast.admin;
  const population = workforce(cities);
  const availableOrders = cities.filter((city) => !city.occupiedBy && !city.queue.length);
  const currentThreats = contacts().filter((contact) => contact.atWar);
  const holdingSites = [...cities, ...posts];
  const hostileNearby = Object.values(world.companies).filter((unit) => unit.house !== actor && hostile(unit) &&
    (shared || visibleTo(world, house, unit.k)) && holdingSites.some((holding) => distance(holding.k, unit.k) <= 3));
  const ownArmy = ownUnits();
  const free = ownArmy.filter((unit) => !unit.orders.length && !unit.autoScout);
  const scouting = ownArmy.filter((unit) => ['paused', 'waiting'].includes(unit.autoScout?.status));
  const urgent = house.events.filter((event) => event.id > (lastReadEvent ?? visitCutoff ?? 0) &&
    ['war', 'battle', 'diplomacy', 'blocked', 'desertion'].includes(event.kind));
  const unique = [...new Map(urgent.slice().reverse().map((event) => [eventKey(event), event])).values()]
    .sort((a, b) => b.id - a.id).slice(0, 3);
  const unitLink = (unit) => realmAction('К дружине', unit.k, 'unit', { unit: unit.id });
  const decisions = Object.entries(materials).flatMap(([key, label]) => {
    const text = resourceDeficit(key);
    return text ? [realmItem((key === 'provisions' && provisionsShortage() ? 'Мало провизии' : 'Сокращается запас · ' + label), text,
      `<button data-action="realm-resource" data-kind="${key}">К запасам</button>`)] : [];
  });
  decisions.unshift(...northUI.decisions(sharedSnapshot?.north, clockNow(), realmItem));
  decisions.unshift(...hostileNearby.map((unit) => realmItem('У владений · ' + (companies[unit.kind]?.label ?? 'Противник'),
    display(unit.people) + ' воинов на видимом гексе', realmAction('На карте', unit.k, 'unit', { unit: unit.id }))));
  decisions.push(...unique.map((event) => realmItem(event.text, '', eventLink(event))),
    ...currentThreats.map((contact) => realmItem('Война · ' + contact.name, 'Действующий конфликт',
      '<button data-action="realm-diplomacy">К дипломатии</button>')),
    ...work.filter(({ blocked }) => blocked).map(({ city, item, blocked }) => realmItem(item.label + ' · ' + city.name,
      esc(blocked), projectLink(city, item))),
    ...scouting.map((unit) => realmItem(unit.name || companies[unit.kind].label, esc(unit.autoScout.reason || 'Ждёт разведки'), unitLink(unit))),
    ...availableOrders.map((city) => realmItem('Свободная очередь · ' + city.name, '', realmAction('К стройке', city.k, 'city', { tab: 'construction' }))));
  const events = eventsSinceVisit();
  const steps = !solo && !world.result && !trainingLesson ? firstSteps() : null;
  const holdings = holdingCounts(cities, posts).filter(([, count]) => count).map(([label, count]) => label + ' ' + count);
  return arrivalBriefing() + matchBriefing() + '<section class="realm-block realm-kingdom-status"><h2>Состояние клана</h2>' +
    realmStats([...workforceStats(population), ['Поселения', cities.length], ['Аванпосты', posts.length]]) +
    (holdings.length ? '<p class="description"><b>Владения</b> · ' + holdings.join(' · ') + '</p>' : '') +
    '<div class="realm-administration"><h3>Управление</h3><span>' + display(used) + ' / ' + display(capacity) + '</span>' +
    '<progress aria-label="Административная ёмкость" value="' + Math.min(used, capacity) + '" max="' + capacity + '"></progress>' +
    '<p class="description">Эффективность ' + display(efficiency) + '%</p></div></section>' +
    '<div class="realm-columns"><div class="realm-stack"><section class="realm-block"><h2>Требуют решения</h2>' +
    realmItems(decisions, 'Срочных дел нет.') + '</section>' +
    realmOrders(work.filter(({ eta }) => eta).sort((a, b) => a.eta - b.eta).slice(0, 5), 'Ближайшие завершения', 'Нет заказов с ожидаемым сроком.') +
    '</div><aside class="realm-side">' + (steps ? '<section class="realm-block"><h2>Следующая задача</h2><p>' + esc(steps.task) + '</p>' +
      `<button class="primary" data-action="realm-practice">${steps.label}</button></section>` : '') +
    (events.length ? '<section class="realm-block"><h2>События</h2><button data-action="visit-events">С прошлого визита · ' + events.length + '</button></section>' : '') +
    '<section class="realm-block"><h2>Свободные дружины <span class="daily-count">· ' + free.length + '</span></h2>' +
    realmItems(free.map((unit) => realmItem(unit.name || companies[unit.kind].label, '', unitLink(unit))), scouting.length?'Есть дружины, которым требуется приказ.':'Все дружины заняты.') +
    '</section></aside></div>';
}

function kingdomCard() {
  const cities = ownCities();
  const posts = Object.values(world.outposts).filter((post) => post.house === actor);
  const work = cities.flatMap((city) => cityWorkRows(city).map((row) => ({ ...row, city })));
  const panel = kingdomTab === 'ratings' && sharedSnapshot?.north?.ratings ? northUI.ratings(sharedSnapshot.north.ratings) :
    kingdomTab === 'holdings' ? holdingsCard(cities, posts) : kingdomTab === 'orders' ?
    realmOrders(work, 'Текущие заказы', 'Очереди поселений свободны.') : councilOverview({ cities, posts, work });
  return workspaceTabs('Разделы королевства', kingdomTabs, kingdomTab, 'kingdom-tab') +
    `<div class="realm-screen" data-kingdom-panel="${kingdomTab}">${panel}</div>`;
}

function workspaceTabs(label, tabs, active, key) {
  return `<nav class="objects workspace-tabs" aria-label="${label}">` + Object.entries(tabs).map(([id, title]) =>
    `<button type="button" data-${key}="${id}" aria-pressed="${active === id}">${title}</button>`).join('') + '</nav>';
}

const needsOrder = unit => ['waiting','paused'].includes(unit.autoScout?.status) && !unit.autoScout.resupply;
const unitIdle = (unit) => !unit.orders.length && !unit.autoScout;
const unitMapLink = (unit, label = 'К дружине') => `<button class="primary" data-locate="${unit.k}"
  data-company="${esc(unit.id)}" data-object="unit">${label}</button>`;
const armyUnitStatus = (unit) => needsOrder(unit) ? 'Требуется приказ' : unit.autoScout?.resupply ? 'Возвращается за снабжением' : unit.orders[0]?.blocked ? 'Приказ приостановлен' : isWaiting(unit) ? 'Ждёт приказа' :
  unit.orders.length ? 'Выполняет приказ · ' + unit.orders.length + ' в очереди' : unit.autoScout ?
    ({ moving: 'Ведёт авторазведку', paused: 'Авторазведка приостановлена', waiting: 'Авторазведка ожидает' }[unit.autoScout.status] ?? 'Ищет границу тумана') : 'Свободна';

function armyCard() {
  const tabs = workspaceTabs('Армия', { units: 'Дружины', orders: 'Приказы', mobilization: 'Мобилизация' }, armyTab, 'army-tab');
  if (armyTab === 'mobilization') {
    return tabs + '<h2>Набор и гарнизоны</h2><ul class="workspace-cards">' + ownCities().map((city) =>
      `<li><h3>${esc(city.name)}</h3><p class="description">Свободные жители · ${freeWorkers(city)}</p>
      ${city.queue.filter((item) => item.action === 'recruit').map((item) => `<p>${esc(item.label)}</p>`).join('')}
      <button data-locate="${city.k}" data-object="city" data-queue-tab="army">К набору</button></li>`).join('') + '</ul>';
  }
  const filters = { all: 'Все', idle: 'Без приказов', ...(solo && {attention:'Требуется приказ'}), scouts: 'Разведка', supply: 'Без снабжения' };
  const units = ownUnits().filter((unit) => armyFilter === 'all' || armyFilter === 'idle' && unitIdle(unit) ||
    armyFilter === 'attention' && needsOrder(unit) || armyFilter === 'scouts' && companies[unit.kind].canAutoScout || armyFilter === 'supply' && unit.supply <= 0);
  const filterBar = `<nav class="objects" aria-label="Список дружин">` + Object.entries(filters).map(([key, label]) =>
    `<button data-army-filter="${key}" aria-pressed="${armyFilter === key}">${label}</button>`).join('') + '</nav>';
  if (!units.length) return tabs + filterBar + `<article class="workspace-empty"><h2>${ownUnits().length ? 'Подходящих дружин нет' : 'Дружин пока нет'}</h2>` +
    (ownUnits().length ? '<button data-army-filter="all">Показать все дружины</button>' :
      `<button class="primary" data-locate="${house.capital}" data-object="city" data-queue-tab="army">К набору</button>`) + '</article>';
  return tabs + filterBar + '<ul class="workspace-cards army-cards">' + units.map((unit) => {
    const type = companies[unit.kind];
    return `<li data-army-company="${esc(unit.id)}"><div class="workspace-card-heading"><i class="ui-art ${artClass('units', type.art)}" aria-hidden="true"></i>
      <div><h2>${esc(unit.name || type.label)}</h2><p class="workspace-status">${armyUnitStatus(unit)}</p></div>${unitMapLink(unit)}</div>` +
      facts([['Численность', unit.people + ' / ' + unit.maximum], ['Мораль', unit.morale + '%'], ['Снабжение', gameTime(unit.supply)]]) +
      (unit.autoScout?.reason ? `<p class="description">${esc(unit.autoScout.reason)}</p>` : '') +
      (armyTab === 'orders' ? unitQueue(unit, { roster: true }) : '') + '</li>';
  }).join('') + '</ul>';
}

function selectionCard() {
  if (confirmation) {
    const {title,description,label} = confirmation;
    return `<h2>${esc(title)}</h2><p>${esc(description)}</p>
      <div class="actions"><button class="primary" data-action="local-confirm">${esc(label)}</button>
      <button data-action="local-cancel">Отмена</button></div>`;
  }
  if (ritualTarget) {
    const { kind, choice } = ritualTarget;
    const god = gods[kind];
    const target = choice && (god.target === 'company' ? world.companies[choice.unit] : choice.k);
    const label = typeof target === 'number' ? 'Гекс ' + col(target) + ' / ' + row(target) :
      target ? target.name || companies[target.kind].label : '';
    return `<section class="workspace-detail"><h2>${god.rite}</h2><p aria-live="polite">${label ? esc(label) :
      god.target === 'company' ? 'Выберите свою дружину на карте.' : 'Выберите разведанный гекс на карте.'}</p>` +
      (label ? `<button class="primary" data-action="confirm-ritual">Подтвердить ритуал</button>` : '') +
      `<button data-action="cancel-ritual">Вернуться в пантеон</button></section>`;
  }
  if (material) return resourceCard(material);
  if (view === 'commerce') return commerceCard();
  if (view === 'diplomacy') return diplomacyCard();
  if (view === 'pantheon') return pantheonCard();
  if (view === 'tribute') return offering.card();
  if (view === 'kingdom') return kingdomCard();
  if (view === 'army') return armyCard();
  const unit = currentUnit();
  const units = tileUnits(selected);
  const city = inView(world.cities[selected]) ? world.cities[selected] : null;
  const site = northSites.get(selected);
  let picker = '';
  const targeting = marching || attacking || expedition;
  if (!targeting && (view==='land' ? !showPlotBuilding : view==='city' ? cityTab==='overview' : unitPage==='summary') && (city || units.length)) {
    const names = units.map((item) => item.name || companies[item.kind].label);
    const labelled = units.map((item, index) => {
      const name = names[index];
      const repeated = names.indexOf(name) !== names.lastIndexOf(name);
      return ['unit', repeated ? name + ' · ' + (names.slice(0, index).filter((entry) => entry === name).length + 1) : name, item.id];
    });
    const labels = [
      ['land', site?.name || (sharedSnapshot?.pieces?.has(selected)&&!city?'Постройка':'Земля')],
      ...(city ? [['city', 'Поселение']] : []),
      ...labelled,
    ];
    picker = '<nav class="objects hex-objects" aria-label="Объекты на гексе">' + labels.map(([key, label, id]) =>
      `<button data-view="${key}" ${id ? 'data-company="' + esc(id) + '"' : ''}
        aria-pressed="${view === key && (!id || id === unit?.id)}">${esc(label)}</button>`).join('') + '</nav>';
  }
  if (view === 'city' && city) return picker + cityCard(city);
  if (view === 'unit' && unit) return picker + unitCard(unit);
  const land=landCard(selected);
  return picker + northUI.siteCard(sharedSnapshot?.north, site, icon, clockNow(), northLoadFailed) + (house.research?town.land(selected,land):land);
}

const seasonMarks = { 'Весна': '✿', 'Лето': '☀', 'Осень': '❧', 'Зима': '❄' };
const navIds = ['map-nav', 'kingdom-nav', 'commerce', 'army-nav', 'diplomacy-nav', 'development', 'pantheon'];
const importantEvents = new Set(['war', 'battle', 'diplomacy', 'blocked', 'shortage']);
const eventTitles = { tribute:'Дань богам', founding: 'Новости королевства', war: 'Военные события', battle: 'Бой на границе',
  incident: 'События королевства', myth: 'Священные события', trade: 'Торговля', diplomacy: 'Дипломатия' };
let alertEvent;
let alertTimer;
function renderAlert() {
  const entries = house.events.filter((event) => permittedNotification(event.kind));
  const latest = entries.find(event => event.id > (lastReadEvent ?? 0) && importantEvents.has(event.kind) &&
    (!solo || event.tick === world.tick)) ?? entries[0];
  const oldStop = solo && latest?.kind==='blocked' && latest.tick < world.tick;
  const nextId = !oldStop && latest?.id > (lastReadEvent ?? 0) ? latest.id : undefined;
  const card = $('events');
  const north = sharedSnapshot?.north;
  const urgentNorth = northUI.urgentEvent(north, clockNow());
  const firstContact = north?.events?.find(e => e.intro && (!e.deadline || e.deadline > clockNow()));
  const prompt = urgentNorth ?? (!nextId || !importantEvents.has(latest.kind) && latest.kind !== 'tribute' ? firstContact : null);
  if (prompt) {
    clearTimeout(alertTimer);
    alertEvent = undefined;
    card.hidden = false;
    $('event-heading').textContent = prompt.title;
    $('event-teaser').textContent = urgentNorth ? 'Требует решения' : 'Как начать разведку';
    $('open-journal').toggleAttribute('data-unread', true);
    $('critical-alert').hidden = !urgentNorth || view === 'tribute' || !Object.hasOwn(screenNames, view) ||
      view === 'diplomacy' && northPage?.id === String(prompt.id);
    $('critical-alert').textContent = prompt.title;
    for (const id of ['events', 'critical-alert']) $(id).dataset.northEvent = prompt.id;
    return;
  }
  for (const id of ['events', 'critical-alert']) delete $(id).dataset.northEvent;
  if (nextId !== alertEvent || nextId === undefined) {
    clearTimeout(alertTimer);
    alertEvent = nextId;
    card.hidden = !nextId;
    if (nextId && !importantEvents.has(latest.kind)) alertTimer = setTimeout(() => { card.hidden = true; }, 8500);
  }
  if (!card.hidden) {
    $('event-heading').textContent = latest.kind === 'season' ? world.result ? 'Итоги сезона' : 'Новое время года' :
      eventTitles[latest.kind] ?? 'События';
    $('event-teaser').textContent = device.textAlerts ? latest.text : '';
  }
  const urgent = $('critical-alert');
  urgent.hidden = !nextId || view === 'tribute' || !Object.hasOwn(screenNames, view) || !importantEvents.has(latest.kind);
  if (!urgent.hidden) urgent.textContent = device.textAlerts ? latest.text : 'Событие требует внимания';
  $('open-journal').toggleAttribute('data-unread', !!entries[0] && entries[0].id > (lastReadEvent ?? 0));
}

const firstUseTips = { diplomacy: 'Откройте соседа, чтобы увидеть его цели. Проверьте цену, срок и риск перед подтверждением.',
  city: 'Выберите здание, чтобы увидеть его эффект, цену и требования перед заказом.',
  commerce: 'Выберите ресурс в обзоре, чтобы узнать, откуда он поступает и на что расходуется.',
  army: 'Откройте дружину на карте, чтобы выбрать цель. Очередь приказов можно проверить здесь.',
  pantheon: 'Выберите бога, чтобы узнать условия ритуала и проверить свободное место для благословения.' };
let firstUseKey;
function renderFirstUse() {
  if (solo || landing || trainingLesson) return;
  const tip = view === 'city' && cityTab !== 'construction' || view === 'diplomacy' && (!sharedSnapshot?.north || northPage) ? null : firstUseTips[view];
  firstUseKey = tip && sessionKey() + '.guide.' + view;
  let seen = false;
  try { seen = firstUseKey && localStorage.getItem(firstUseKey) === '1'; } catch {}
  $('first-use').hidden = !tip || seen || practiceHidden || view === 'city' && !!material;
  if (!$('first-use').hidden) $('first-use-text').textContent = tip;
}
$('first-use-dismiss').onclick = () => {
  try { localStorage.setItem(firstUseKey, '1'); } catch {}
  $('first-use').hidden = true;
  if (Object.hasOwn(screenNames, view)) $('workspace-heading').focus({ preventScroll: true });
  else $('selection').querySelector('[data-city-tab][aria-pressed="true"]')?.focus({ preventScroll: true });
};

function updateClock() {
  if (document.hidden) return;
  const now = clockNow();
  for (const eta of document.querySelectorAll('[data-eta]')) {
    const ms = Number(eta.dataset.eta) - now;
    if (solo && eta.closest('.north-time')) eta.nextSibling?.remove();
    eta.textContent = !solo && eta.hasAttribute('data-north-clock') ? northUI.countdown(ms) : duration(ms);
  }
  for (const button of document.querySelectorAll('[data-north][data-until]')) {
    if (Number(button.dataset.until) <= now) {
      button.disabled = true;
      button.textContent = 'Срок истёк';
    }
  }
  for (const progress of document.querySelectorAll('[data-eta-progress]'))
    progress.value = Math.max(0, progress.max - (Number(progress.dataset.etaProgress) - now));
}

// A temporary multiplier belongs to this order in this local tutorial.
// Never persist the multiplier or carry it over to the next task.
let boostedOrder;
function waitingOrder() {
  if (!landing || world.landing.folded || world.result || desk.hidden || marching || attacking || expedition) return;
  const step = world.landing.step;
  if ((step !== 3 && step !== 6) || world.landing.skipped.includes(step)) return;
  for (const town of ownCities()) {
    const item = town.queue.find(row => step === 3 ? row.kind === 'mine' : row.action === 'recruit');
    if (!item || cityProjectHold(world, house, town)) continue;
    if (material) return step === 3 && material === 'iron' ? item : undefined;
    if (view === 'city' && selected === town.k && (cityTab === 'construction' || step === 6 && cityTab === 'army')) return item;
    if (step === 3 && view === 'land' && selected === item.plot) return item;
    // During a march the selected hex is updated after all due pulses.
    if (step === 6 && view === 'unit' && world.companies[selectedUnit]?.kind === 'scout') return item;
  }
}
function setWaitingSpeed(item, now = Date.now()) {
  const remaining = Math.max(0, nextTrainingPulse - now) / trainingPulse;
  boostedOrder = item;
  trainingSpeed = trainingDefault * (item ? 5 : 1);
  trainingPulse = STEP / trainingSpeed;
  nextTrainingPulse = now + remaining * trainingPulse;
}
if (landing) $('landing-boost').onclick = () => {
  const active = boostedOrder;
  runTrainingClock();
  setWaitingSpeed(active ? undefined : waitingOrder());
  render();
};

let offering;
// Use one scrollport and one header for every map selection. Global
// workspaces retain their own navigation, focus and priority.
function renderContext(panel,screen) {
  const back = $('context-back');
  back.hidden = true;
  if (screen || desk.hidden) { popup.show(null); return; }
  const target = marchTarget ?? world.companies[battle?.target]?.k ?? ritualTarget?.choice?.k;
  const aiming = Boolean(marching || attacking || expedition || ritualTarget);
  const k = target ?? selected;
  const subject = material ? $('resources').querySelector(`[data-material="${material}"]`) :
    aiming && target==null ? $('resources') : null;
  const city = view==='city' && world.cities[selected]?.house===actor && !world.cities[selected]?.occupiedBy;
  const plot = view==='land' && showPlotBuilding;
  const page = confirmation ? 'confirm' : material || (aiming ? (target!=null ? 'confirm' : 'aim') :
    city ? cityTab : view==='unit' ? unitPage : plot ? 'projects' : view);
  const type = confirmation ? 'confirm' : material ? 'resource' : aiming ? page : city && cityTab!=='overview' ? cityTab :
    plot ? 'construction' : view==='land' && (terrainAt(selected)?.resource || inView(world.outposts[selected]) || northSites.has(selected)) ?
    'deposit' : view;
  const heading = $('workspace-heading');
  const title = panel.querySelector('h2');
  if (title) {
    heading.replaceChildren(...title.childNodes);
    const kind = panel.querySelector('.city-kind');
    if (kind) heading.append(kind);
    const role = panel.querySelector('.unit-heading');
    if (role) heading.append(role);
    title.remove();
  } else heading.textContent = 'Земля';
  heading.hidden = type==='aim' && !ritualTarget;
  back.hidden = !!confirmation || !!subject || !(city && cityTab!=='overview' || plot || !aiming && view==='unit' && unitPage!=='summary');
  if (desk.dataset.size!=='half') setDeskSize('half');
  const route = marching ? [selected,currentRoutes?.from,...(currentRoutes?.paths.get(target) || [])].filter(valid) :
    battle ? [selected] : [];
  const limit = ({army:480,construction:500,unit:362,city:352,land:340,aim:160})[type] || 440;
  popup.show({k,el:subject,route,page,type,limit,
    object:subject ? material : [view,selected,selectedUnit].join('/')});
}

function render() {
  offering?.install(sharedSnapshot);
  if (boostedOrder && waitingOrder() !== boostedOrder) setWaitingSpeed();
  forecast = shared ? sharedSnapshot.forecast : resourceForecast(world, house, { detail: true });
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
  if ((view==='city' && !inView(world.cities[selected])) || (view==='unit' && !currentUnit())) {
    view='land'; selectedUnit=undefined; clearTargeting(); resetLocal();
  }
  if (confirmation && (confirmation.k!==selected || confirmation.view!==view ||
      confirmation.command.unit && confirmation.command.unit!==currentUnit()?.id)) confirmation = undefined;
  const screen = Object.hasOwn(screenNames, view);
  const currentNav = { kingdom: 'kingdom-nav', commerce: 'commerce', diplomacy: 'diplomacy-nav',
    army: 'army-nav', tribute:'pantheon', pantheon: 'pantheon', development: 'development' }[view] ?? 'map-nav';
  if (screen) scene.dataset.screen = view;
  else { delete scene.dataset.screen; mapView = view; }
  $('map-zone').inert = screen;
  developmentWorkspace.hidden = !isDevelopment();
  desk.hidden = isDevelopment() || !screen && desk.hidden;
  desk.dataset.format = view === 'tribute' ? 'expanded' : screen ? 'wide' : view === 'city' && world.cities[selected]?.house === actor && !material && !ritualTarget ?
    'expanded' : 'context';
  desk.setAttribute('aria-label', screenNames[view] ?? 'Выбранный объект');
  const workspaceHeading = $('workspace-heading');
  workspaceHeading.textContent = screenNames[view] ?? '';
  workspaceHeading.hidden = !screen;
  $('close-desk').setAttribute('aria-label', screen ? 'Вернуться на карту' : 'Скрыть карточку');
  for (const id of navIds) $(id).setAttribute('aria-pressed', id === currentNav);
  const previousUnit = world.companies[lastUnit];
  const returnUnit = $('return-unit');
  returnUnit.hidden = previousUnit?.house !== actor;
  // Panning can take the selected company offscreen. Keep its recenter
  // shortcut available even if that company's card is still open.
  returnUnit.disabled = !desk.hidden && !!(marching || expedition || attacking || ritualTarget);
  const directReturn = $('workspace-return');
  const negotiations = view === 'diplomacy' && sharedSnapshot?.north;
  directReturn.hidden = previousUnit?.house !== actor || !(view === 'city' && cityTab==='overview' &&
    !material && previousUnit.k!==selected || negotiations);
  directReturn.textContent = 'К дружине';
  if (!returnUnit.hidden) {
    const label = previousUnit.name || companies[previousUnit.kind].label;
    directReturn.title = returnUnit.title = 'Вернуться · ' + label + ' · ' + device.keys['return-unit'];
    directReturn.setAttribute('aria-label', directReturn.textContent + ' · ' + label);
  }
  renderAlert();
  renderFirstUse();
  const panel = $('selection');
  panel.parentElement.dataset.pane = view;
  const current = document.activeElement;
  const focused = panel.contains(current) && current?.matches('button') ? [...Object.entries(current.dataset)] : [];
  if (client) {
    const focus = northUI.focusedContact(sharedSnapshot?.north, view === 'diplomacy' ? northPage : null,
      view === 'land' && !desk.hidden && !material ? northSites.get(selected) : undefined);
    if (client.viewport.north !== focus) {
      northLoadFailed = false;
      client.setNorth(focus);
    }
  }
  panel.classList.toggle('has-north-site', view === 'land' && northSites.has(selected));
  const scroll = panel.scrollTop;
  if (!isDevelopment()) panel.innerHTML = selectionCard();
  if (solo && current?.dataset.give && current.id) $(current.id)?.focus({ preventScroll:true });
  if (focused.length) {
    const next = [...panel.querySelectorAll('button:not(:disabled)')].find((item) =>
      focused.every(([key, value]) => item.dataset[key] === value));
    next?.focus({ preventScroll: true });
  }
  if (isDevelopment()) renderDevelopment();
  else renderWorkspaceAction(panel, $('desk-action'), screen && workspacePrimaryActions[view]);
  offering?.show(view === 'tribute');
  renderPractice();
  updateClock();
  drawMap();
  if (solo && ['lost','won'].includes(sharedSnapshot.tribute.phase)) {
    // Preserve chart navigation, tabs, journal and the restart controls.
    const read=new Set(['event-location','realm-resource','visit-events','realm-diplomacy','unit-orders','building-resources','realm-market']);
    for (const el of document.querySelectorAll('#selection button,#selection input,#selection select,#desk-action button,#selection textarea')) {
      const a=el.dataset.action;
      if (el.form || a && !read.has(a) || el.matches('[data-order],[data-pact],[data-job],[data-market],[data-ritual],[data-review-route],[data-north="confirm"],[data-north="review"]')) el.disabled=true;
    }
    if (view!=='tribute') panel.insertAdjacentHTML('afterbegin','<p role="status">Сага завершена · только просмотр</p>');
  }
  renderContext(panel,screen);
  panel.scrollTop = scroll;
  refreshHints?.();
  rememberSession();
  inspectSelected();
}

function firstSteps() {
  const town = ownCities().find((city) => city.queue.some((project) => project.kind === 'mine'));
  if (town) return {
    task: 'Шахта строится. Срок указан в очереди города.', label: 'К очереди шахты',
    run: () => go(town.k, 'city', undefined, 'construction'),
  };
  const mine = Object.values(world.outposts).some((post) => post.house === actor && post.kind === 'mine');
  const iron = mine ? undefined : Object.keys(house.seen).map(Number).find((key) => terrainAt(key)?.resource === 'Iron');
  if (iron !== undefined) return {
    task: 'Выберите железное месторождение и постройте шахту.', label: 'К железной жиле', run: () => go(iron, 'land'),
  };
  const progress = progressOf(house);
  if (!progress.learned.length) return {
    task: 'Откройте первое знание. Кузнечное дело учитывает построенную шахту.', label: 'К знаниям', run: () => openDevelopment('studies'),
  };
  if (!progress.practice.companies) return {
    task: 'Зайдите в столицу и освободите жителей в экономике, чтобы собрать ополчение.', label: 'К набору в столице',
    run: () => go(house.capital, 'city', undefined, 'army'),
  };
  return {
    task: 'До конца сезона развивайте клан. За достижения начисляется слава, записи видны в саге.',
    label: 'К личной саге', run: () => openDevelopment('saga'),
  };
}

// The coach only navigates. Orders still pass through the same buttons,
// validation and real-time engine as a free training session.
let landingFrame;
function focusLanding({ k, locate, object, id, tab, building, knowledge, material: stock }) {
  if (stock) {
    $('resources').querySelector('[data-material="' + stock + '"]').click();
    return;
  }
  if (knowledge) {
    openDevelopment('studies', knowledge);
    return;
  }
  cancelAnimationFrame(landingFrame);
  const x = chart.x, y = chart.y;
  if (locate) {
    clearTargeting();
    closeExtraNavigation();
    view = 'land';
    desk.hidden = true;
    material = null;
    chart.go(k);
    render();
  } else {
    go(k, object, id, tab, building);
  }
  const dx = chart.x - x, dy = chart.y - y;
  if ((!dx && !dy) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = performance.now();
  function animate(now) {
    if (chart.pointers.size) return;
    const t = Math.min(1, (now - start) / 420);
    const ease = 1 - (1 - t) ** 3;
    chart.x = x + dx * ease;
    chart.y = y + dy * ease;
    drawMap();
    if (t < 1) landingFrame = requestAnimationFrame(animate);
    else chart.shifted();
  }
  animate(start);
}

function renderPractice() {
  if (solo) return;
  if (landing) {
    landing.render({
      canBoost: Boolean(waitingOrder()), boosting: Boolean(boostedOrder),
      openedCapital: openedLandingCapital,
      forecast, work: cityWorkRows, refresh: render, focus: focusLanding, marching, hasTarget: marchTarget !== null,
      selected, view, material, scout: ownUnits().find(unit => unit.kind === 'scout'),
      building: () => {
        const town = world.cities[house.capital];
        return Object.values(cityCatalog).flatMap(group => group.kinds)
          .find(kind => !town.buildings.includes(kind) && cityBuildingStatus(town, kind).state === 'ready');
      },
    });
    return;
  }
  const guide = $('practice-guide');
  if (trainingLesson) {
    const lesson = lessonObjective(world, house);
    if (!lesson) return;
    guide.hidden = practiceHidden;
    $('practice-task').textContent = lesson.title + ' · ' + (lesson.done ? 'Выполнено.' :
      world.result ? 'Учебное время истекло.' : lesson.detail);
    $('practice-action').textContent = lesson.done ? 'К обучению' : world.result ? 'Начать заново' : lesson.next.label;
    if (lesson.done) {
      try { localStorage.setItem('asgard.lobby.lesson.' + trainingLesson, 'done'); } catch {}
      practiceAction = () => { location.href = '/#book/lessons'; };
    } else if (world.result) {
      practiceAction = restartLesson;
    } else {
      practiceAction = () => {
        const { next } = lesson;
        if (next.pane) {
          if (next.pane === 'pantheon') {
            pantheonTab = 'rites';
            chosenGod = 'freyr';
          }
          openPane(next.pane, next.tab === 'contracts' ? 'routes' : next.tab);
          return;
        }
        go(next.tile, next.city ? 'city' : next.unit ? 'unit' : 'land', next.unit, next.city);
      };
    }
    $('practice-action').hidden = false;
    return;
  }
  const firstBattle = progressOf(house).deeds.some((item) => item.deed.startsWith('victory-'));
  guide.hidden = practiceHidden || !!world.result || (shared && firstBattle);
  if (guide.hidden) return;
  const { task, label, run } = firstSteps();
  $('practice-action').textContent = label;
  $('practice-task').textContent = task;
  $('practice-action').hidden = false;
  practiceAction = run;
}

$('practice-action').onclick = () => practiceAction?.();
function setPracticeGuide(show) {
  practiceHidden = !show;
  $('settings-guide').checked = show;
  if (!trainingLesson && !landing) try { localStorage.setItem('asgard.kingdom.hide-guide', show ? '0' : '1'); } catch {}
  if (landing) {
    world.landing.folded = !show;
    render();
  } else renderPractice();
}
$('practice-dismiss').onclick = () => setPracticeGuide(false);
$('settings-guide').checked = landing ? !world.landing.folded : !practiceHidden;
$('settings-guide').onchange = ({ target }) => setPracticeGuide(target.checked);
// WebKit does not focus buttons on tap. Give the native dialog a return target.
for (const id of ['open-help', 'open-settings']) {
  $(id).onclick = ({currentTarget}) => {
    currentTarget.focus({preventScroll:true});
    $(currentTarget.getAttribute('aria-controls')).showModal();
  };
}

function focusSelection() {
  const heading = $('workspace-heading').hidden ? $('selection').querySelector('h2') : $('workspace-heading');
  if (heading) heading.tabIndex = -1;
  (heading ?? $('map')).focus({ preventScroll: true });
}

function refreshNorth(focus) {
  render();
  $('selection').scrollTop = 0;
  updateNavigation(view);
  if (focus) {
    const target = $('selection').querySelector(focus);
    if (target) { target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'nearest' }); return; }
  }
  $('workspace-heading').focus({ preventScroll: true });
}

function northBack() {
  if (northPreview) {
    northPreview = undefined;
    refreshNorth('.north-choices');
  } else {
    northPage = undefined;
    refreshNorth('.workspace-tabs [aria-pressed=true]');
  }
}

async function handleNorth(button) {
  const north = sharedSnapshot?.north;
  if (!north || pending || button.disabled) return;
  const { north: type, ref: id, group } = button.dataset;
  announce();
  if (type === 'tile') { go(Number(id), 'land'); return; }
  if (type === 'retry') {
    if (client?.viewport.north === id) {
      northLoadFailed = false;
      render();
      client.refresh();
    }
    return;
  }
  if (type === 'back') { northBack(); return; }
  if (type === 'review') {
    northPreview = northUI.review(north, northPage, id);
    refreshNorth('[data-north=confirm]');
    return;
  }
  if (type === 'confirm') {
    const page = northPage;
    const action = northUI.reviewedAction(north, page, northPreview, clockNow());
    if (!action) { refreshNorth(); return; }
    northPreview = undefined;
    button.disabled = true;
    const lastEvent = house.events[0]?.id;
    const completed = await order(action.command);
    if (!completed) await client.refresh();
    if (view !== 'diplomacy' || page !== northPage) return;
    if (completed) {
      if (page.type === 'event') {
        const event = north.events.find(e => String(e.id) === page.id);
        const scout = event?.intro && action.id === 'guide' && world.companies[event.unit];
        if (scout?.house === actor) {
          go(scout.k, 'unit', scout.id);
          return;
        }
        const updated = sharedSnapshot.north;
        // An expedition or assembly can have a second step or an ongoing tally.
        northPage = northUI.linkedPage(updated, page.id) ?? northUI.linkedPage(updated, event?.clan);
      }
      announce(house.events[0]?.id !== lastEvent ? house.events[0]?.text : 'Решение принято.');
    }
    refreshNorth();
    return;
  }
  if (['clan', 'site', 'event', 'policy'].includes(type)) {
    openPane('diplomacy', undefined, { type, id, group });
    if (group) {
      const area = $('selection').querySelector('.north-choices');
      area?.focus({ preventScroll: true });
      if (area && matchMedia('(max-width: 960px)').matches) area.scrollIntoView({ block: 'start' });
    }
  }
}

$('selection').onclick = async ({ target }) => {
  const button = target.closest('button');
  if (!button || (button.form && button.type === 'submit')) return;
  if (button.disabled) return;
  if (solo && button.dataset.solo) return offering.act(button.dataset.solo);
  if (solo && button.dataset.goods!==undefined) { marketFilter=button.dataset.goods; render(); return; }
  if (solo && button.dataset.reviewRoute) {
    const id=button.dataset.reviewRoute, choice=button.dataset.choice;
    const item=sharedSnapshot.north.contacts.find(c=>c.id===id)?.actions.find(a=>a.id===choice);
    if (!item || item.disabled) return;
    openPane('diplomacy',undefined,{type:'clan',id,group:item.group});
    northPreview=northUI.review(sharedSnapshot.north,northPage,choice);
    refreshNorth('[data-north=confirm]');
    return;
  }
  if (button.dataset.north) return handleNorth(button);
  const { action, cityTab: tab, view: object, order: type, kind, job, delta,
    market: marketAction, commerceTab: tradeTab, kingdomTab: councilTab, resourceDetail, ritual, locate,
    armyFilter: filter, pact, company, index, to } = button.dataset;
  if (resourceDetail && Object.hasOwn(materials, resourceDetail)) {
    openResource = openResource === resourceDetail ? undefined : resourceDetail;
    render();
    if (openResource && matchMedia('(max-width: 700px)').matches) $('realm-resource-sources')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (action === 'realm-practice') { firstSteps().run(); return; }
  if (action === 'realm-diplomacy') { openPane('diplomacy'); return; }
  if (action === 'solo-routes') { openPane('commerce','routes'); return; }
  if (action === 'debt-market') { marketFilter=kind==='silver'?'':kind; openPane('commerce','market'); return; }
  if (action === 'return-bill') { openPane('tribute'); return; }
  if (action === 'realm-market') { openPane('commerce', 'market'); return; }
  if (action === 'realm-resource' && Object.hasOwn(materials, kind)) {
    openResource = kind;
    openPane('commerce', 'overview');
    $('selection').querySelector(`[data-resource-detail="${kind}"]`)?.focus();
    return;
  }
  if (action === 'needed-knowledge') {
    openDevelopment('studies', kind);
    return;
  }
  if (action === 'needed-building') {
    const k = button.dataset.city === undefined ? selected : Number(button.dataset.city);
    if (world.cities[k]?.house !== actor) return;
    if (view === 'city' && k === selected) {
      enterLocal(kind ? 'building' : 'construction');
      if (kind) selectCityBuilding(k, kind);
      render();
    } else go(k, 'city', undefined, 'construction', kind);
    const target = kind ? $('selection').querySelector('[data-building-preview]') : $('selection').querySelector('.city-projects');
    if (target) target.tabIndex = -1;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (button.dataset.cityCategory) {
    const category = button.dataset.cityCategory;
    if (!Object.hasOwn(cityCatalog, category)) return;
    cityCatalogChoices.set(selected, { category });
    render();
    return;
  }
  if (button.dataset.building) {
    enterLocal('building');
    selectCityBuilding(selected, button.dataset.building);
    render();
    $('workspace-heading').focus({preventScroll:true});
    updateNavigation(view);
    return;
  }
  if (action === 'building-resources') {
    openPane('commerce', 'overview');
    return;
  }
  if (['project-edit', 'project-confirm', 'project-keep', 'project-move', 'project-cancel'].includes(action)) {
    const position = Number(index);
    const city = world.cities[selected];
    const item = city?.queue?.[position];
    if (!city || city.house !== actor) return;
    if (action === 'project-move' || action === 'project-cancel') {
      const expected = JSON.parse(button.dataset.expected);
      const success = await order({ action: action === 'project-move' ? 'move-project' : 'cancel-project',
        city: city.k, index: position, to: to === undefined ? undefined : Number(to), expected });
      cityQueueEdit = null;
      confirmProjectCancel = false;
      if (!success) await client?.refresh();
      render();
    } else if (item) {
      const key = cityProjectKey(city, item, position);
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
    go(company && world.companies[company]?.house === actor ? world.companies[company].k : Number(locate),
      button.dataset.object, company, button.dataset.queueTab);
    focusSelection();
    return;
  }
  if (action === 'visit-events') {
    openJournal(true, button);
    return;
  }
  if (action === 'event-location') {
    go(Number(button.dataset.eventTile), 'land');
    return;
  }
  if (ritual) {
    if (gods[ritual]?.target) {
      returnToMap($('map'));
      ritualTarget = { kind: ritual };
      setDeskSize('half');
      render();
    } else await order({ action: 'ritual', kind: ritual });
    return;
  }
  if (action === 'confirm-ritual' && ritualTarget?.choice) {
    const { kind, choice } = ritualTarget;
    if (await order({ action: 'ritual', kind, ...choice })) openPane('pantheon');
    return;
  }
  if (action === 'cancel-ritual') { openPane('pantheon'); return; }
  const { armyTab: nextArmy, diplomacyTab: nextDiplomacy, pantheonTab: nextPantheon, god } = button.dataset;
  if (nextArmy || nextDiplomacy || nextPantheon || god) {
    if (nextArmy) armyTab = nextArmy;
    if (nextDiplomacy) diplomacyTab = nextDiplomacy;
    if (solo && nextPantheon === 'tribute') return openPane('tribute');
    if (nextPantheon) pantheonTab = nextPantheon;
    if (god) chosenGod = god;
    announce();
    render();
    updateNavigation(view);
    if (god && matchMedia('(max-width: 700px)').matches) $('god-heading').parentElement.focus();
    else if (!god) $('selection').scrollTop = 0;
    return;
  }
  if (marketAction) {
    await order(marketAction === 'buy-fair' ? { action: marketAction, day: Number(button.dataset.day) } :
      { action: marketAction, id: button.dataset.id });
    return;
  }
  if (type) {
    const source = button.closest('[data-source]');
    const origin = selected;
    if(type==='build'&&world.cities[selected]?.sites)return town.choose(selected,'building.'+kind);
    const yard=type==='recruit'&&$('solo-yard')?{yard:Number($('solo-yard').value)}:{};
    if (await order({ action: type,...yard, city: source ? Number(source.dataset.source) : selected, kind, k: selected })) {
      if (type === 'build' && origin === selected && view === 'city' && cityTab === 'building' &&
          cityCatalogChoices.get(selected)?.kind === kind && !desk.hidden) {
        localBack();
        if (cityTab !== 'construction') { cityTab = 'construction'; render(); }
        $('selection').scrollTop = 0;
      }
      if (type === 'recruit') $('selection').scrollTop = 0;
      announce('Приказ принят.');
    }
    return;
  }
  if (job) {
    await order({ action: 'workers', city: selected, job, count: world.cities[selected].workers[job] + Number(delta) });
    const same = $('selection').querySelector(`[data-job="${job}"][data-delta="${delta}"]:not(:disabled)`);
    same?.focus({ preventScroll: true });
    return;
  }
  if (tab) {
    enterLocal(tab);
    if (document.querySelector('.kingdom-desk').dataset.size === 'compact') setDeskSize('half');
  }
  if (tradeTab) commerceTab = tradeTab;
  if (councilTab) kingdomTab = councilTab;
  if (filter) armyFilter = filter;
  if (object) {
    if (landing && selected === house.capital && object === 'city') openedLandingCapital = true;
    if (view !== object || selectedUnit !== company) editQueue = false;
    resetLocal();
    view = object;
    if (company) selectedUnit = company;
    if (object === 'unit' && currentUnit()?.house === actor) lastUnit = currentUnit().id;
    clearTargeting();
    showPlotBuilding = false;
  }
  if (object || tab || action === 'march' || action === 'attack') $('selection').scrollTop = 0;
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
  if (solo && action === 'withdraw-scout') {
    const u=currentUnit();
    if (u?.returnPath?.length) await order({action:'march',unit:u.id,path:u.returnPath.slice(0,MAX_WAYPOINTS)});
    return;
  }
  if (action === 'auto-scout-start' || action === 'auto-scout-stop') {
    await order({ action: 'auto-scout', unit: currentUnit().id, enabled: action === 'auto-scout-start' });
    return;
  }
  if (action === 'edit-queue') editQueue = !editQueue;
  if (action === 'formation-panel' || action === 'unit-orders') {
    enterLocal(action === 'formation-panel' ? 'formation' : 'orders');
    render();
    $('workspace-heading').focus({preventScroll:true});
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
  if (action === 'local-cancel') { localBack(); return; }
  if (action === 'local-confirm' && confirmation && !pending) {
    const {command} = confirmation;
    confirmation = undefined;
    if (!await order(command, undefined, true)) render();
    return;
  }
  if (action === 'confirm-raze' || action === 'confirm-razing-city') {
    const unit = currentUnit();
    if (unit?.house !== actor) return;
    if (action === 'confirm-raze')
      askLocal({action:'raze-outpost',unit:unit.id}, 'Разобрать аванпост?', 'Древесина 20 · Серебро 20', 'Разобрать');
    else
      askLocal({action:'raze-city',unit:unit.id}, 'Разрушить поселение?', 'Древесина 60 · Провизия 60 · Серебро 80', 'Разрушить');
    return;
  }
  if (action === 'move-order' || action === 'remove-order') {
    const unit = button.dataset.queueCompany ? world.companies[button.dataset.queueCompany] : currentUnit();
    const task = unit?.orders[Number(index)];
    if (!task || unit.house !== actor) return;
    await order({ action, unit: unit.id, index: Number(index), to: to === undefined ? undefined : Number(to),
      expected: { id: task.id, action: task.action, k: task.k, target: task.target } });
    return;
  }
  if (['occupy', 'raid', 'fortify', 'cancel-orders', 'formation', 'siege', 'demobilize', 'company-path', 'queue-task'].includes(action)) {
    const unit = button.dataset.queueCompany ? world.companies[button.dataset.queueCompany] : currentUnit();
    if (unit?.house !== actor) return;
    await order({ action, kind, unit: unit.id });
    return;
  }
  if (action === 'plot-build') { showPlotBuilding = true; changeLayer('resources'); setDeskSize('half'); }
  announce();
  render();
  if (tab || tradeTab || object || button.hasAttribute('data-kingdom-tab')) updateNavigation(view);
  if (tab) $('workspace-heading').focus({ preventScroll:true });
  if (object) $('selection').querySelector(`[data-view="${object}"][aria-pressed=true]`)?.focus({ preventScroll:true });
  if (tradeTab) $('selection').querySelector(`[data-commerce-tab="${tradeTab}"]`)?.focus({ preventScroll: true });
  if (councilTab) $('selection').querySelector(`[data-kingdom-tab="${councilTab}"]`)?.focus({ preventScroll: true });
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
  if (['sell','bid'].includes(command.action)) command.price = Number(data.price);
  else Object.assign(command, { buyer: data.buyer, wanted: data.wanted, receiving: Number(data.receiving),
    recurring: data.recurring === 'on' });
  await order(command);
};

$('resources').onclick = ({ target }) => {
  const button = target.closest('[data-material]');
  if (!button || !chart) return;
  const from = captureNavigation();
  if (Object.hasOwn(screenNames, view)) restoreMapObject();
  desk.hidden = false;
  if (material === button.dataset.material) { $('close-desk').click(); return; }
  material = button.dataset.material;
  clearTargeting();
  if (material) setDeskSize('half');
  render();
  $('resources').querySelector(`[data-material="${button.dataset.material}"]`).focus({ preventScroll: true });
  updateNavigation(from);
};
$('capital').onclick = () => go(house.capital, 'city');
$('workspace-return').onclick = $('return-unit').onclick = () => {
  const unit = world?.companies[lastUnit];
  if (unit?.house === actor) {
    go(unit.k, 'unit', unit.id);
    focusSelection();
  }
};
function closeExtraNavigation() {
  document.querySelector('.kingdom-nav').classList.remove('expanded');
  $('more-nav').setAttribute('aria-expanded', 'false');
}

let deskOrigin;
function rememberDeskOrigin() {
  if (Object.hasOwn(screenNames,view)) return;
  const opener = document.activeElement;
  deskOrigin = { hidden:desk.hidden, size:desk.dataset.size, scroll:$('selection').scrollTop,
    material, view, selected, selectedUnit, opener, data:opener.closest('#selection button') ? {...opener.dataset} : null };
}
function openPane(next, tab, north) {
  if (!chart) return;
  rememberDeskOrigin();
  const from = captureNavigation();
  material = null;
  clearTargeting();
  view = next;
  if (next === 'tribute' && from !== 'tribute') {
    if (mobileScreen.matches) setDeskSize('half');
  }
  northPage = north;
  northPreview = undefined;
  if (next === 'commerce' && tab) commerceTab = tab;
  closeExtraNavigation();
  desk.hidden = false;
  render();
  if (Object.hasOwn(screenNames, next)) {
    $('selection').scrollTop = 0;
    $('workspace-heading').focus({ preventScroll: true });
  }
  updateNavigation(from);
}

$('development').onclick = () => openDevelopment();
$('development-close').onclick = () => returnToMap(developmentOpener);
function restoreMapObject() {
  const unit = world.companies[selectedUnit];
  const lost = mapView === 'unit' && (!unit || unit.house !== actor && unit.k !== selected) ||
    mapView === 'city' && !world.cities[selected];
  view = lost ? 'land' : mapView;
  if (lost) selectedUnit = undefined;
  if (view === 'unit' && unit.house === actor) selected = unit.k;
  return lost;
}

function returnToMap(opener = $('map-nav')) {
  if (!chart) return;
  const from = captureNavigation();
  const lost = restoreMapObject();
  developmentPointers.clear();
  material = null;
  clearTargeting();
  closeExtraNavigation();
  desk.hidden = false;
  const origin = Object.hasOwn(screenNames,from) && !lost && deskOrigin?.view === view &&
    (deskOrigin.selected === selected || view === 'unit' && deskOrigin.selectedUnit === selectedUnit) ? deskOrigin : null;
  deskOrigin = undefined;
  if (origin) {
    setDeskSize(origin.size);
    desk.hidden = origin.hidden;
    material = origin.material;
    if (origin.opener !== document.body) opener = origin.opener;
    else if (from === 'tribute') opener = $('open-offering');
  } else if (matchMedia('(max-width: 700px)').matches && desk.dataset.size === 'full') setDeskSize('half');
  announce(lost ? 'Прежний объект больше недоступен. Камера возвращена на прежнее место.' : '');
  render();
  if (origin) {
    $('selection').scrollTop = origin.scroll;
    if (origin.opener.dataset.material && !origin.data)
      opener = $('resources').querySelector(`[data-material="${origin.opener.dataset.material}"]`);
    const data = Object.entries(origin.data ?? {});
    if (data.length) opener = [...$('selection').querySelectorAll('button')].find(button =>
      data.every(([key,value]) => button.dataset[key] === value));
  }
  if (opener?.isConnected && opener !== document.body && opener.getClientRects().length) opener.focus({ preventScroll: true });
  else $('map').focus({ preventScroll: true });
  updateNavigation(from);
}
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
    const from = captureNavigation();
    developmentTab = tab;
    announce();
    renderDevelopment(true);
    updateNavigation(from);
  } else if (title || hero) {
    if (title) developmentTitle = title;
    else developmentHero = hero;
    announce();
    renderDevelopment();
    const detail = $('development-content').querySelector(title ? '[data-title-detail]' : '[data-hero-detail]');
    if (matchMedia('(max-width: 700px)').matches) detail?.focus();
  } else if (action === 'needed-knowledge') openDevelopment('studies', kind);
  else if (locate !== undefined && valid(Number(locate))) {
    go(Number(locate), 'land');
    $('map').focus({ preventScroll: true });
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
$('commerce').onclick = () => openPane('commerce');
$('diplomacy-nav').onclick = () => openPane('diplomacy');
$('pantheon').onclick = () => openPane('pantheon');
$('kingdom-nav').onclick = () => openPane('kingdom');
$('army-nav').onclick = () => openPane('army');
$('map-nav').onclick = () => returnToMap();
$('more-nav').onclick = () => {
  const open = document.querySelector('.kingdom-nav').classList.toggle('expanded');
  $('more-nav').setAttribute('aria-expanded', open);
};
$('collapse-nav').onclick = () => {
  const collapsed = document.querySelector('.kingdom-nav').classList.toggle('rail');
  $('collapse-nav').textContent = collapsed ? '›' : '‹';
  $('collapse-nav').setAttribute('aria-label', collapsed ? 'Развернуть навигацию' : 'Свернуть навигацию');
  $('collapse-nav').setAttribute('aria-expanded', !collapsed);
  try { localStorage.setItem('asgard.atlas.compact',String(collapsed)); } catch {}
};
try { if (localStorage.getItem('asgard.atlas.compact') === 'true') $('collapse-nav').click(); } catch {}
function setDeskSize(size) {
  desk.hidden = false;
  desk.dataset.size = size;
  desk.querySelector('.desk-grip').setAttribute('aria-pressed', size === 'full');
}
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
  town?.clear();
  if (Object.hasOwn(screenNames, view)) { returnToMap(); return; }
  popup.close();
  $('return-unit').disabled = false;
  clearTargeting();
  drawMap();
  const opener = material && $('resources').querySelector(`[data-material="${material}"]`);
  material = null;
  if (landing) render();
  if (opener?.isConnected) {
    opener.setAttribute('aria-pressed', 'false');
    opener.focus({ preventScroll: true });
  } else $('map').focus({ preventScroll: true });
  // Programmatic focus after Escape should not reopen the dismissed hex hint.
  refreshHints?.dismiss();
  rememberSession();
  updateNavigation(view);
};
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && view === 'tribute' && !document.querySelector('dialog[open]') && !event.defaultPrevented) {
    event.preventDefault();
    if (!offering.back()) returnToMap($('open-offering'));
    return;
  }
  if (!chart || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, select, textarea, [contenteditable]') ||
      document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape' && !desk.hidden && !Object.hasOwn(screenNames,view)) {
    event.preventDefault();
    const detail = $('selection').querySelector('details[open]');
    if (detail && !chart.targeting) detail.open = false;
    else if (!localBack()) $('close-desk').click();
    return;
  }
  const item = shortcuts[event.code];
  if (item && $(item)) { event.preventDefault(); $(item).click(); }
  if (event.key === 'Escape' && view === 'diplomacy' && northPage) {
    event.preventDefault();
    northBack();
    return;
  }
  if (event.key === 'Escape' && Object.hasOwn(screenNames, view)) {
    event.preventDefault();
    returnToMap(isDevelopment() ? developmentOpener : undefined);
  }
});
$('zoom-in').onclick = () => chart.zoom(1.2);
$('zoom-out').onclick = () => chart.zoom(1 / 1.2);
$('layer').onclick = ({ target }) => {
  const button = target.closest('[data-layer]');
  if (button) { changeLayer(button.dataset.layer); drawMap(); rememberSession(); }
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
  if (event.north && sharedSnapshot?.north?.contacts?.some(c => c.id === event.north))
    return `<button data-north="clan" data-ref="${esc(event.north)}">К соседу</button>`;
  if (!valid(event.k) || !(event.canLocate ?? !!house.seen[event.k])) return '';
  return '<button data-action="event-location" data-event-tile="' + event.k + '">На карте</button>';
}

function openJournal(onlyNew = false, opener = $('open-journal')) {
  if (!chart) return;
  opener.focus({preventScroll:true});
  const recent = new Map();
  const achievements = solo && !onlyNew ? house.progress?.deeds ?? [] : [];
  const honours = achievements.length ? '<li><details><summary>Достижения · ' + achievements.length +
    '</summary><ol>' + [...achievements].reverse().map(item =>
      `<li>${esc(item.text)}${item.glory?' · Слава +'+display(item.glory):''}</li>`).join('') + '</ol></details></li>' : '';
  const entries = onlyNew ? eventsSinceVisit() : house.events;
  const unreadAfter = lastReadEvent ?? visitCutoff ?? 0;
  for (const event of entries) {
    const key = eventKey(event);
    const prior = recent.get(key);
    if (prior) prior.count++;
    else recent.set(key, { ...event, count: 1 });
  }
  const shortage = provisionsShortage()
    ? '<li><strong>Требует внимания</strong> · запасов провизии меньше чем на ' + (solo ? 'четыре хода' : 'четыре игровых часа') + '.</li>' : '';
  $('journal-title').textContent = onlyNew ? 'С прошлого визита' : 'События королевства';
  $('event-list').innerHTML = shortage + honours + northUI.journal(sharedSnapshot?.north, clockNow()) + [...recent.values()].map((item) =>
    `<li>${item.id > unreadAfter ? '<span class="journal-new">Новое</span> · ' : ''}${solo ? soloUI.turnDate(Math.max(1,item.tick)*HOUR) : 'Час ' + (item.tick + 1)} ·
    ${esc(item.text)}${item.count > 1 ? ' · ×' + item.count : ''} ${eventLink(item)}</li>`).join('');
  lastReadEvent = house.events[0]?.id;
  rememberSession();
  renderAlert();
  $('journal').showModal();
  updateClock();
}
$('events').onclick = $('critical-alert').onclick = ({ currentTarget }) => {
  const id = currentTarget.dataset.northEvent;
  if (id) openPane('diplomacy', undefined, { type: 'event', id });
  else openJournal(false, currentTarget);
};
$('open-journal').onclick = () => openJournal();
$('event-list').onclick = ({ target }) => {
  const north = target.closest('button[data-north]');
  if (north) {
    $('journal').close();
    handleNorth(north);
    return;
  }
  const button = target.closest('button[data-event-tile]');
  if (!button) return;
  $('journal').close();
  go(Number(button.dataset.eventTile), 'land');
};
const editingSelection = () => document.activeElement?.matches('#selection :is(input, select, textarea), #development-content :is(input, select, textarea)');
let trainingDirty = false;
let landingPause;
function runTrainingClock() {
  const now = Date.now();
  if (landing) {
    if (landing.paused()) return;
    if (document.hidden) {
      if (boostedOrder) {
        setWaitingSpeed(undefined, now);
        trainingDirty = true;
      }
      landingPause ??= now;
      return;
    }
    if (landingPause) nextTrainingPulse += now - landingPause;
    landingPause = null;
  }
  if (!world.result && now >= nextTrainingPulse) {
    const followed = view === 'unit' ? currentUnit() : null;
    while (!world.result && now >= nextTrainingPulse) {
      world.pulse++;
      kingdomMarch(world);
      if (world.pulse % pulsesPerHour === 0) {
        kingdomTick(world, false);
        if (boostedOrder && waitingOrder() !== boostedOrder) setWaitingSpeed(undefined, nextTrainingPulse);
      }
      nextTrainingPulse += trainingPulse;
    }
    if (followed && (!world.companies[followed.id] || !inView(followed))) {
      view='land'; selectedUnit=undefined; clearTargeting(); resetLocal();
    } else if (followed && followed.k !== selected) chart.go(selected = followed.k);
    if (world.result && !landing) openDevelopment('saga');
    if (!landing) save();
    trainingDirty = true;
  }
  if (trainingDirty && !document.hidden && !editingSelection()) {
    trainingDirty = false;
    render();
  } else updateClock();
}

if (chart) {
  if (solo) offering = soloUI.mountSolo({ icon, chart, go, cityProjectArt, open: () => openPane('tribute'), send:(kind,command) => order(command,kind), render });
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
  desk.hidden = Boolean(savedSession.deskHidden ?? (solo && !Object.hasOwn(screenNames,view)));
  if (savedSession.knowledge) chooseKnowledge(knowledgeView, savedSession.knowledge);
  window.addEventListener('popstate', ({ state }) => restoreNavigation(state?.asgard));
  deviceChanges.addEventListener('change', ({ detail }) => {
    device = detail;
    shortcuts = mapShortcuts(device);
    chart.cameraControl = device.camera;
    if (matchMedia('(max-width: 700px)').matches) setDeskSize(device.density === 'expanded' ? 'half' : 'compact');
    render();
  });
  if (client && !solo) fetch('/api/lobby-account/settings', { credentials: 'same-origin', cache: 'no-store' }).then(async (reply) => {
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
    $('lobby-management').hidden = solo;
    if (!solo) $('open-encyclopedia').href = '/lobby#guide/encyclopedia' + scope;
    $('north-help').hidden = !sharedSnapshot.north;
  } else {
    setInterval(runTrainingClock, 1000);
    document.addEventListener('visibilitychange', runTrainingClock);
  }
  await attachDisplay(chart,drawMap);
  if (landing) {
    $('map').addEventListener('pointerdown', () => cancelAnimationFrame(landingFrame));
    $('map').addEventListener('wheel', () => cancelAnimationFrame(landingFrame));
    new ResizeObserver(() => landing.mark(chart)).observe($('map'));
  }
  if (chart.relief && !Number.isFinite(savedSession.zoom)) {
    chart.z=Math.max(16,Math.min(170,(matchMedia('(max-width:700px)').matches ? 43 : 69)*device.zoom/100));
    chart.shifted();
  }
  applyLinkedLocation();
  if (missingSavedObject && !navigation.has('city') && !navigation.has('unit') && !navigation.has('tile'))
    announce('Прежний объект больше недоступен. Камера возвращена на прежнее место.');
  render();
  history.replaceState({ asgard: sceneState() }, '');
}
if (client && chart) {
  let deferredSnapshot;
  const updateSnapshot = (snapshot) => {
    const formActive = editingSelection();
    if (document.hidden && solo) delete snapshot.effects;
    if (document.hidden || (formActive && !pending)) { deferredSnapshot = snapshot; return; }
    deferredSnapshot = undefined;
    const newSeason = snapshot.season !== sharedSnapshot.season;
    const newest = house.events[0]?.id ?? 0;
    const notificationCues = { war: 'alarm', battle: 'alarm', completion: 'build', construction: 'build', trade: 'trade' };
    const matchFinished = !sharedSnapshot.result && Boolean(snapshot.result?.match);
    const followed = view === 'unit' ? currentUnit()?.id : null;
    const changed = snapshot.revision !== sharedSnapshot.revision ||
      snapshot.region?.center !== sharedSnapshot.region?.center || snapshot.region?.radius !== sharedSnapshot.region?.radius;
    loadShared(snapshot);
    offering?.present(snapshot);
    if (!newSeason && !solo) {
      const recent = house.events.find((event) => event.id > newest && Object.hasOwn(notificationCues, event.kind) &&
        permittedNotification(event.kind));
      if (recent) sound(notificationCues[recent.kind], 'alerts');
    }
    if (changed) inspection = undefined;
    if (newSeason) {
      northPage = northPreview = undefined;
      view = 'city';
      lastUnit = undefined;
      lastReadEvent = undefined;
      visitCutoff = null;
      clearTargeting();
      selectedUnit = undefined;
      resetLocal();
      chart.go(selected = house.capital);
    } else if (followed && world.companies[followed]?.k !== undefined && world.companies[followed].k !== selected) {
      selected = world.companies[followed].k;
      if (!solo) chart.go(selected);
    } else if (followed && !world.companies[followed]) {
      view = 'land';
      selectedUnit = undefined;
      clearTargeting();
      resetLocal();
    }
    if (matchFinished) openDevelopment('saga');
    else render();
  };
  const resume = () => {
    if (deferredSnapshot) updateSnapshot(deferredSnapshot);
  };
  client.start({ onSnapshot: updateSnapshot, onError(error) {
    if (error.status === 410 || error.status === 404) return worldUnavailable(error);
    if (!client.viewport.north || !sharedSnapshot.north?.contacts?.some(c => c.id === client.viewport.north && c.compact)) return;
    northLoadFailed = true;
    render();
  } });
  document.addEventListener('visibilitychange', resume);
  $('selection').addEventListener('focusout', () => setTimeout(resume, 0));
  developmentWorkspace.addEventListener('focusout', () => setTimeout(resume, 0));
  if (!solo) setInterval(updateClock, 1000);
}
