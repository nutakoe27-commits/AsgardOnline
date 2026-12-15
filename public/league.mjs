import { tutorialRecorder } from './tutorial-stats.mjs';
import { tutorialPointer } from './tutorial-pointer.mjs';
import { storyKey, setArrival } from './landing-guide.mjs';
import { fjordState, acceptsStoryOrder, advanceFjord, waitLimit, waitSteps, storyInstruction } from './fjord-story.mjs';
import { orderCue, reportCue } from './action-sounds.mjs';
import { beginSoundAction, sound } from './game-audio.mjs';
import { settingsPanel } from './settings.mjs';
import { taskDesk, marchPanel, choicePanel, fieldBattleHint, taskName, position, timeTag, toolsForecast, visitRecord, returnReport } from './orders-desk.mjs';
import { cityAttention, unitSchedule } from './planning.mjs';
import { councilMenu, governorRoster, governorDesk, expeditionDesk } from './house-council.mjs';
import { boosters, landingPlans, landingSupplies, seasonDayAt, expeditionWindow, supplyTasks } from './booster-rules.mjs';
import { logisticsKinds } from './commerce.mjs';
import { articleList, articleText, codexLayout, findArticles } from './encyclopedia.mjs';
import { productionDesk, mapProductionList, nextEmptyCity, futureProjects, projectDetail } from './production-desk.mjs';
import { fieldLabels, landTroops, standards, troopDuty, troopSide, nearbyAttackers } from './troop-signals.mjs';
import { armyGroups, portraitClass } from './field-desk.mjs';
import { landFacts, installLeagueHelp } from './league-help.mjs';
import {
  league,
  enlist,
  advanceLeague,
  command,
  snapshotLeague,
  previewMove,
  productionPreview,
  trainingRealm,
  upgradeCombat,
  upgradeScouting,
  restoreSettlementMemory,
  ranks,
  enhancers,
  founders,
  followers,
  nations
} from './league-engine.mjs';
import { STEP, HOUR, MAX_WAYPOINTS, distance, campHex, col, row as latitude, valid, water } from './league-map.mjs';
import { rules as R } from './season-rules.mjs';
import {
  cityScreen, mapLandDetails,
  scienceScreen, navigateResearch,
  drawTechLinks,
  drawPolicyLinks,
  institutions,
  empireScreen,
  diplomacyScreen
} from './league-screens.mjs';
import {
  houseDecisions,
  unitOrders,
  unitMark,
  tilePanel, minorDiplomacy,
  landSummary,
  stockBar,
  combatTimer,
  wallMeter,
  marchTime
} from './league-world.mjs';
import { Chart } from './league-board.mjs';
import { attachDisplay } from './midgard-display.mjs';
import { legacyData, legacyInk } from './diorama-legacy.mjs';
import { esc, titleOf, row, button, group, bar, fmt, policyPanel, beliefEffect } from './league-council.mjs';
const $ = (id) => document.getElementById(id),
  dlg = $('sheet'),
  worldId = new URLSearchParams(location.search).get('world') || 'classic',
  practice =
    document.documentElement.dataset.training === 'true' ||
    location.protocol === 'file:' ||
    (location.pathname === '/' && new URLSearchParams(location.search).get('view') === 'encyclopedia') ||
    new URLSearchParams(location.search).has('training'),
  scenario =
    new URLSearchParams(location.search).get('training') ||
    (document.documentElement.dataset.training
      ? document.documentElement.dataset.scenario || 'realm'
      : 'landing'),
  guidedLanding = practice && ['guide','course'].includes(scenario),
  trainingKey = guidedLanding ? storyKey :
    'asgard.training.league.1.' +
    (['guide', 'course', 'realm', 'scout-city', 'siege', 'defense', 'skirmish', 'withdrawal', 'trade', 'valley'].includes(scenario)
      ? scenario
      : 'landing');
let bookType = 'all',
  bookLimit = 60,
  bookMatches = [],
  bookListOrigin = null,
  bookEntry = null,
  bookQuery = '',
  empireTab = 'cities',
  diplomacyTab = 'talk',
  tradeGood = null;
const houseNames = new Map();
let preview = null,
  previewToken = 0,
  cityPlot = null,
  techChoice = null,
  policyChoice = null, beliefChoice = null,
  cityTab = 'land';
let supplyRead = 0,
  urgentOnly = false,
  visitKey = '',
  visits = { id: 0, missed: [] },
  returning = true;
let citySupplyCache = null;
function storeVisit() {
  try {
    localStorage.setItem(visitKey, JSON.stringify(visits));
  } catch {}
}
function trackVisit() {
  if (document.hidden || !s?.me) return;
  const key = [
    'asgard.visit',
    practice ? trainingKey : worldId,
    s.season.start,
    s.me.seat,
    s.me.joined
  ].join('.');
  let previous = visits;
  if (visitKey !== key) {
    visitKey = key;
    try {
      previous = JSON.parse(localStorage.getItem(key));
    } catch {
      previous = null;
    }
    returning = true;
  }
  const before = previous?.id;
  visits = visitRecord(previous, s.me.dispatches || [], returning);
  returning = false;
  if (before !== visits.id || (previous !== null && previous.missed.length !== visits.missed.length))
    storeVisit();
}
document.addEventListener('visibilitychange', () => {
  if (guidedLanding && saved) {
    if (document.hidden) {
      saved.at = simNow();
      guidePaused = true;
      savePractice();
    } else {
      saved.wall = Date.now();
      guidePaused = false;
    }
  }
  if (document.hidden) { returning = true; saveFieldView(); }
  else if (s && !pending) refresh();
});
const hasCitySupplies = () => !practice && (s?.season?.publicLeague ?? ['classic','swift'].includes(worldId));
let receivedAt = performance.now(),
  lastTimerSync = -Infinity;
let guidePaused = guidedLanding && document.hidden;
let saved = null,
  s = null,
  selected = null,
  inspecting = false,
  inspectedPiece = null,
  review = null,
  dispatchOrigin = null,
  unit = null,
  target = null,
  center = null,
  modal = '',
  modalId = null,
  rankPage = 1,
  rankSeason = 0,
  pending = false,
  rankToken = 0,
  pollToken = 0,
  refreshing = false,
  panTimer = null;
const requestId = () =>
  globalThis.crypto?.randomUUID?.() || String(Date.now()) + '-' + Math.random().toString(36).slice(2);
const mentoring = () => guidedLanding && !saved?.story?.free;
const displayHome = $('atlas-display-home'), displayPanel = $('atlas-display');
let displayReady;
const chart = new Chart($('map'), (k, piece, city) => mentoring() ? inspectTrainingLand(k) : select(k, piece, city), (k) => {
  if (center === k) return;
  center = k;
  clearTimeout(panTimer);
  panTimer = setTimeout(() => {
    if (s?.me && !pending) refresh();
  }, 220);
}, guidedLanding ? {marker:$('guide-land'), position:guideLandPosition, active:mentoring} : null);
const refreshHelp = installLeagueHelp(() => ({
  s,
  chart,
  target,
  practice,
  bookType,
  unit,
  selected,
  preview
}));
function fieldView() {
  return { selected, unit, inspecting, observed: inspectedPiece, x: chart.x, y: chart.y, z: chart.z };
}
function saveFieldView() {
  if (!visitKey || !s?.me || mentoring()) return;
  try { localStorage.setItem(visitKey + '.field', JSON.stringify(dispatchOrigin || mapProduction?.view || fieldView())); } catch {}
}
window.addEventListener('pagehide', saveFieldView);
function restoreFieldView(view) {
  if (!view || !valid(view.selected) || ![view.x,view.y,view.z].every(Number.isFinite)) return false;
  const troop = s.me.units.find(u => u.id === view.unit);
  selected = troop?.k ?? view.selected;
  unit = troop?.id ?? null;
  inspecting = !troop && (view.inspecting === true || view.unit != null);
  const tile = s.tiles?.find(t => t.k === selected);
  const known = view.observed === 'city' ? tile?.v && tile.c && tile.c.owner !== s.me.seat :
    landTroops(tile).some(v => v.id === view.observed && v.owner !== s.me.seat) ||
    (!tile && s.contacts?.some(v => v.k === selected && v.id === view.observed));
  inspectedPiece = inspecting && known ? view.observed : null;
  chart.x = view.x;
  chart.y = view.y;
  chart.z = Math.max(16, Math.min(chart.relief ? 170 : 80, view.z));
  chart.clamp();
  if (troop && troop.k !== view.selected) {
    const [x,y] = chart.screenPoint(troop.k);
    if (x < chart.z || x > chart.el.clientWidth - chart.z || y < chart.z || y > chart.el.clientHeight - chart.z)
      chart.go(troop.k);
  }
  chart.focus = selected;
  chart.shifted();
  return true;
}
function rememberField() {
  if (!mentoring() && valid(selected)) dispatchOrigin ??= fieldView();
  updateFieldReturn();
}
function updateFieldReturn() {
  const hasTroop = dispatchOrigin && s?.me?.units.some(u => u.id === dispatchOrigin.unit);
  for (const id of ['field-return', 'sheet-return']) {
    const control = $(id);
    control.hidden = !dispatchOrigin;
    control.textContent = hasTroop ? 'К отряду' : 'К карте';
  }
}
function returnToField() {
  if (!dispatchOrigin) return;
  const view = dispatchOrigin;
  dispatchOrigin = review = target = preview = null;
  ++previewToken;
  if (dlg.open) dlg.close();
  closeMapProduction();
  restoreFieldView(view);
  render();
  $('map').focus({preventScroll:true});
}
function toast(msg) {
  const out = dlg.open ? $('sheet-feedback') : $('toast');
  out.textContent = msg;
  out.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    out.hidden = true;
  }, 3000);
}
function gameSpeed() {
  return practice ? 60 : s?.season.speed || 1;
}
function wallDate(at) {
  return practice ? saved.wall + (at - saved.at) / 60 : (s.season.realAnchor ?? s.season.realStart) + (at - (s.season.gameAnchor ?? s.season.start)) / gameSpeed();
}
function left(ms) {
  const m = Math.max(0, Math.ceil(ms / 60000));
  return m >= 1440
    ? Math.floor(m / 1440) + ' д ' + Math.floor((m % 1440) / 60) + ' ч'
    : m >= 60
      ? Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин'
      : m + ' мин';
}
function dates(ms) {
  return (
    new Date(ms).toLocaleString('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC'
    }) + ' UTC'
  );
}
async function api(path, method = 'GET', body) {
  const url = new URL('/api/season/' + path, location.origin);
  url.searchParams.set('world', worldId);
  const res = await fetch(url, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
    body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
    cache: 'no-store'
  });
  const data = await res.json();
  if (res.status === 401) location.replace('/?world=' + encodeURIComponent(worldId));
  if (res.status === 404 && /^(state|session)(\?|$)/.test(path)) location.replace('/#worlds');
  if (!res.ok) throw Error(data.error || 'Связь с миром прервалась.');
  return data;
}
function savePractice() {
  try {
    localStorage.setItem(trainingKey, JSON.stringify(saved));
  } catch {
    toast('Браузер не сохранил тренировку. До закрытия вкладки можно продолжать игру.');
  }
}
function simNow() {
  return guidePaused ? saved.at : saved.at + (Date.now() - saved.wall) * 60;
}
function viewRadius() {
  const map = $('map');
  const incline = chart.relief?.view().sin ?? 1;
  return Math.ceil(map.clientWidth / (chart.z * 3.46) + map.clientHeight / (chart.z * 3 * incline) + 2);
}
function councilState(view) {
  const h = view?.me;
  if (!h) return '';
  if (modal === 'taskDesk') {
    const u = h.units.find((v) => v.id === modalId);
    return JSON.stringify([u?.k, u?.due, u?.agenda, u?.hold, u?.fort, u?.combat?.round]);
  }
  if (modal === 'menu')
    return JSON.stringify([
      h.dispatchId,
      h.valley?.length,
      h.name,
      h.score.total,
      h.cities.length,
      h.defeated,
      view.season.finished,
      houseDecisions(h)
    ]);
  if (cityHasProduction()) {
    const city = h.cities.find(c => c.k === modalId);
    return JSON.stringify([city?.queue,city?.queueRates,city?.productionHold,city?.prod,city?.options,city?.governorProject,city?.yields,
      ...(wideCity.matches ? [city?.food,city?.pop,city?.focus,city?.land,city?.worked,city?.locks,city?.buildings,city?.specialists,city?.outfits,city?.governor] : []),
      h.tech,h.units.map(u=>u.k),h.gold,h.cities.map(c=>[c.k,c.queue.length,c.governorHasProject])]);
  }
  if (modal === 'faith') return JSON.stringify([h.faith,h.religion,h.creed,h.plannedPantheon,h.plannedReligion,h.plannedEnhancer]);
  if (modal === 'policy') return JSON.stringify([h.culture,h.policies,h.policyQueue,h.policyCost,h.policiesAvailable]);
  if (modal === 'minorDiplomacy') {
    const city = view.tiles.find(t => t.k === modalId);
    return JSON.stringify([city?.c,city?.market,h.minor?.[modalId]]);
  }
  if (modal === 'empire') return JSON.stringify(h.cities.map(c => [c.k, cityAttention(c)]));
  if (!['governors', 'outfit', 'governor'].includes(modal)) return '';
  const c = h.cities.find((v) => v.k === modalId);
  if (modal === 'governors')
    return JSON.stringify([h.guard, h.cities.map((v) => [v.k, v.name, v.governor, cityAttention(v)])]);
  if (modal === 'outfit') return JSON.stringify(c?.outfits);
  if (modal === 'governor')
    return JSON.stringify([
      c?.governor,
      h.guard,
      h.units.find(u => u.id === h.guard?.unit)?.duty,
      h.units.filter((u) => u.k === modalId).map((u) => [u.id, u.type, u.hp, u.canGarrison])
    ]);
}
function practiceObjective(h) {
  const capital = h.cities.find(c => c.capital) || h.cities[0];
  const settler = h.units.find(u => u.type === 'Settler');
  if (!capital) return {title:'Основать столицу', text:'Выбери поселенца и заложи город. Его жители начнут добывать пищу и строить.', k:settler?.k, unit:settler?.id};
  if (h.cities.length < 2) return {title:'Второй город · 1/2',
    text:settler ? 'Отведи поселенца на свободную сушу минимум в четырёх переходах от других городов и нажми «Основать город».' :
      capital.pioneers ? 'Выбери столицу и нажми «Получить поселенца». Он сразу сможет отправиться за землёй для второго города.' :
      'Открой строительство в столице. Во вкладке «Обучить» выбери поселенца для второго города.',
    k:settler?.k ?? capital.k, unit:settler?.id};
  const village = h.valley?.find(v=>v.name==='Рудничный посёлок');
  if (!h.villages?.length) return {title:'Занять рудник',text:village ? 'Приведи на рудник отряд ближнего боя. Каждый час владения приносит очко.' :
    'Разведай земли к востоку от места высадки. Рудничный посёлок даёт железо и очки за удержание.',k:village?.k ?? h.home};
  if ((h.villagePoints || 0) < 8) return {title:'Удержать рудник · '+(h.villagePoints || 0)+'/8',
    text:'Сохрани рудник за своим домом до восьми очков за удержание. Дружину можно вернуть к городу.',k:h.villages[0]};
  const camp = campHex(h.home);
  if (!saved.w.settled[camp]) return {title:'Остановить набеги',text:'Варвары выходят из лагеря к северо-востоку от гавани. Разведай подход и разгроми лагерь отрядом ближнего боя. Награда — 40 золота.',k:saved.w.houses[h.seat-1].seen[camp] ? camp : h.home};
  return {title:'Поход завершён',text:'Два города обеспечивают дом, рудник принёс восемь очков, лагерь варваров разбит. Можно продолжить свободную игру или вступить в сетевую лигу.', k:capital.k};
}
function advancePractice() {
  if (mentoring()) {
    advanceFjord(saved.w,saved.story,simNow());
    saved.at = saved.w.now;
    saved.wall = Date.now();
  } else advanceLeague(saved.w,simNow());
}
function practiceView() {
  advancePractice();
  return snapshotLeague(saved.w, 'practice', center, viewRadius());
}
async function refresh(session = false) {
  const generation = ++pollToken;
  refreshing = true;
  try {
    const state = practice
      ? practiceView()
      : await api(
          (session ? 'session' : 'state') +
            ('?radius=' + viewRadius() + (valid(center) ? '&center=' + center : '')),
          session ? 'POST' : 'GET'
        );
    if (generation !== pollToken) return;
    const old = s;
    s = state;
    if (!returning) {
      const cue = reportCue(old, state);
      if (cue) sound(cue);
    }
    trackVisit();
    receivedAt = performance.now();
    if (old && old.season.number !== s.season.number) {
      closeMapProduction();
      selected = null;
      review = null;
      unit = null;
      target = null;
      modal = '';
      dlg.close();
      toast('Открыт новый сезон');
    }
    if (s.me && (!old?.me || old.season.number !== s.season.number || !!s.me.relanded !== !!old.me.relanded)) {
      dispatchOrigin = null;
      if (!practice) {
        try { localStorage.setItem('asgard.last-world', worldId); } catch {}
      }
      closeMapProduction();
      review = null;
      target = preview = null;
      const k = s.me.cities[0]?.k ?? s.me.units[0]?.k ?? s.me.home;
      selected = k;
      inspecting = false;
      unit = s.me.cities.length ? null : s.me.units[0]?.id;
      chart.go(k);
      if (practice && scenario === 'scout-city') {
        const scout = s.me.units.find(v => v.type === 'Scout');
        if (scout) {
          selected = scout.k;
          unit = scout.id;
          chart.go(selected);
        }
      }
      if (s.tradeLesson) {
        const wagon = s.me.units.find((u) => u.type === 'Caravan');
        if (wagon) {
          selected = wagon.k;
          unit = wagon.id;
          chart.go(selected);
        }
      }
      const fighter =
        s.me.units.find((u) => u.combat) ||
        (practice &&
          saved.w.drill &&
          s.me.units.find((u) => [saved.w.drill.attacker, saved.w.drill.defender].includes(u.id)));
      if (fighter && practice && ['skirmish', 'withdrawal'].includes(scenario)) {
        selected = fighter.k;
        unit = fighter.id;
        chart.go(selected);
      }
      if (practice && ['siege', 'defense'].includes(scenario) && s.me.fronts.length) {
        selected = s.me.fronts[0].k;
        unit = null;
        chart.go(selected);
      }
      if (!mentoring() && visitKey && (!old || old.season.number !== s.season.number)) {
        try { restoreFieldView(JSON.parse(localStorage.getItem(visitKey + '.field'))); } catch {}
      }
    }
    if (modal === 'supplies' && !s.me?.cities.some((c) => c.k === modalId)) dlg.close();
    const tracked = s.me?.units.find((v) => v.id === unit);
    if (tracked && old?.me?.units.some((v) => v.id === unit && v.k === selected && v.k !== tracked.k))
      selected = tracked.k;
    $('connection').textContent = practice ? 'Локальная тренировка' : s.season.management?.orders === 0 ? 'Приём приказов приостановлен' : 'Мир на связи';
    const modalChanged =
      dlg.open &&
      s.me &&
      ((['city', 'science', 'policy', 'empire'].includes(modal) &&
        (old?.me?.gold !== s.me.gold || old?.me?.science !== s.me.science ||
        old?.me?.target !== s.me.target || old?.me?.researchQueue?.join('/') !== s.me.researchQueue?.join('/') ||
        old?.me?.units.length !== s.me.units.length)) || councilState(old) !== councilState(s));
    render(
      modalChanged ||
        (dlg.open &&
          modal === 'diplo' &&
          JSON.stringify(old?.me?.relations) !== JSON.stringify(s.me?.relations)) ||
        !old ||
        session ||
        old?.season.waiting !== s.season.waiting ||
        old?.season.managementRevision !== s.season.managementRevision ||
        old?.season.speed !== s.season.speed ||
        (old?.season.count < s.season.limit && s.season.count >= s.season.limit)
    );
    if (s.season.finished && !old?.season.finished) open('ranking');
  } catch (e) {
    if (generation !== pollToken) return;
    $('connection').textContent = e.message;
    if (session) {
      $('lobby-panel').innerHTML =
        '<p>' + esc(e.message) + '</p>' + button('Подключиться снова', 'retry', {}, 'primary wide');
    }
  } finally {
    if (generation === pollToken) refreshing = false;
  }
}
const marchSize = new ResizeObserver(([entry]) => {
  if (!entry.target.querySelector('.march-panel')) return;
  const height = entry.target.getBoundingClientRect().height;
  entry.target.parentElement.style.setProperty('--march-height', height+'px');
});
marchSize.observe($('target-panel'));
const reducedActionMotion = matchMedia('(prefers-reduced-motion: reduce)');
function revealActions(area) {
  if (!area || reducedActionMotion.matches) return;
  const available = 'button[data-act]:enabled:not([aria-pressed="true"], [aria-disabled="true"], [data-act="cancelTarget"], [data-act="firstChoices"])';
  for (const button of area.querySelectorAll(available)) {
    button.getAnimations().find(a => a.id === 'land-action-cue')?.cancel();
    button.animate([
      { boxShadow: 'inset 0 0 0 2px #f2dfaf, 0 0 7px #ecd29a75' },
      { boxShadow: getComputedStyle(button).boxShadow }
    ], { id: 'land-action-cue', duration: 850, easing: 'ease-out' });
  }
}
async function destination(k) {
  const token = ++previewToken,
    { kind, id } = target;
  if (target.contact && target.contact.k !== k) delete target.contact;
  target.picking = true;
  delete target.error;
  preview = null;
  render();
  if (['task', 'pursue', 'move', 'queueMove', 'shot', 'bombard', 'retreat', 'observe','holdFord','fallBack','coverSettler', ...logisticsKinds].includes(kind)) {
    try {
      if (practice) advancePractice();
      const via = (target.legs || []).map((leg) => leg.k);
      const plan = practice
        ? previewMove(saved.w, 'practice', id, k, kind, via, target.escort || 0)
        : await api(
            'preview?id=' +
              id +
              '&k=' +
              k +
              '&kind=' +
              kind +
              '&escort=' +
              (target.escort || 0) +
              via.map((v) => '&via=' + v).join('')
          );
      if (token !== previewToken || !target) return;
      if (target.combatOnly && !plan.combat) throw Error('Выберите противника или вражеское укрепление.');
      delete target.fallback;
      if (kind === 'pursue' && target.contact && plan.expectedContact !== target.contact.id) throw Error('Цель переместилась или находится под охраной.');
      preview = { ...plan, k };
    } catch (e) {
      if (token === previewToken) {
        if (target?.fallback) {
          const last = target.fallback;
          target.kind = last.kind;
          preview = last.preview;
          delete target.fallback;
        }
        sound('error');
        if (target) target.error = e.message;
      }
      render();
      return;
    }
  } else preview = { k, path: [], message: col(k) + ' / ' + latitude(k) };
  chart.focus = k;
  render();
  if (target && preview) {
    const panel = $('target-panel');
    if (!guidedLanding && panel.querySelector('.march-panel')) {
      const legs = [...(target.legs || []), preview];
      const route = [legs[0].from, ...legs.flatMap(leg => leg.path)];
      chart.keepMarchVisible(route, panel);
    }
    revealActions(panel);
  }
}
function select(k, standard, cityBanner) {
  if (!s?.me) return;
  if (mapProduction?.tab === 'land' && !target && !standard && !cityBanner) {
    const city = s.me.cities.find(c => c.k === mapProduction.city);
    const occupied = k !== city?.k && (s.me.units.some(v => v.k === k) || landTroops(chart.data.get(k)).length || chart.data.get(k)?.c);
    if (city && !occupied && (city.land.includes(k) || city.buy.includes(k) || city.k === k)) {
      mapProduction.plot = k;
      render();
      return;
    }
  }
  closeMapProduction();
  beginSoundAction();
  sound(standard ? 'unit' : 'land');
  if (target) {
    destination(k);
    return;
  }
  const tile = chart.data.get(k);
  const city = s.me.cities.find(c => c.k === k);
  const stack = s.me.units.filter(u => u.k === k);
  const pieces = landTroops(tile);
  const hit = !cityBanner && standard && pieces.find(v => v.id === standard.lead.id);
  const own = !hit && !city && (stack.find(v => v.id === unit) || stack[0]);
  const contact = hit && hit.owner !== s.me.seat ? hit : null;
  selected = k;
  chart.focus = k;
  unit = hit?.owner === s.me.seat ? hit.id : own?.id ?? null;
  inspecting = unit == null && (Boolean(contact) || !city);
  inspectedPiece = contact?.id ?? (inspecting && tile?.v ? tile.c ? 'city' : pieces[0]?.id : null);
  toggleDesk('army', false);
  render();
  keepTroopInView(k);
}
function fly(k, id = null, province = false, observed = null) {
  closeMapProduction();
  inspecting = province;
  inspectedPiece = observed;
  selected = k;
  unit = id;
  target = null;
  preview = null;
  ++previewToken;
  chart.go(k);
  render();
}
let buildView = null;
let mapProduction = null;
let lastFieldObject = '';
const wideCity = matchMedia('(min-width: 900px)');
wideCity.addEventListener('change', () => {
  if (dlg.open && modal === 'city') open('city', modalId);
});
function cityHasProduction() {
  return modal === 'city' && (wideCity.matches || cityTab === 'queue');
}
const wideDesk = matchMedia('(min-width: 960px) and (min-height: 520px)');
const cityNotice = $('city-notice');
const cityConfirmation = $('city-confirmation');
let cityFeedbackTimer = 0;
const mapCityPanel = $('map-production');
function closeMapProduction() {
  mapProduction = null;
  chart.cityLand = null;
  mapCityPanel.hidden = true;
}
function cityVisit(city, from = null) {
  return {city:city.k, receipt:null, tab:'projects', plot:city.k, view:fieldView(), from};
}
function openMapProduction(city, from = null) {
  if (!city) return;
  cityConfirmation.hidden = true;
  const travel = selected !== city.k;
  const switching = $('stack-switch').contains(document.activeElement);
  mapProduction = cityVisit(city, from);
  selected = city.k;
  unit = inspectedPiece = null;
  inspecting = false;
  toggleDesk('army', false);
  if (travel) chart.go(selected);
  render();
  $('map-city-projects').scrollTop = 0;
  if (travel) keepTroopInView(selected);
  if (!switching) $('map-city-title').focus({preventScroll:true});
}
async function returnFromCity() {
  if (!mapProduction) return;
  const {city, receipt, view, from} = mapProduction;
  const c = s.me.cities.find(v => v.k === city);
  restoreFieldView(view);
  if (unit == null && selected === city) inspecting = true;
  closeMapProduction();
  if (receipt && c) {
    const status = c.queue[0] === receipt && !c.productionHold ? ' строится' :
      c.queue.includes(receipt) ? ' в очереди' : c.buildings.includes(receipt) ? ' · готово' : ' · очередь изменилась';
    cityConfirmation.textContent = c.name + ' · ' + titleOf(receipt) + status;
    cityConfirmation.hidden = false;
    clearTimeout(cityFeedbackTimer);
    cityFeedbackTimer = setTimeout(() => {
      cityConfirmation.hidden = true;
      renderMapProduction(s?.me);
    }, 4000);
  }
  render();
  if (from) {
    await open(from.section);
    const list = $('sheet-body');
    list.scrollTop = from.scroll;
    const queue = [...list.querySelectorAll('[data-act="cityQueue"]')].find(
      button => JSON.parse(button.dataset.args).id === city
    );
    (queue || $('close')).focus({preventScroll:true});
    return;
  }
  $('map').focus({preventScroll:true});
}
function renderMapProduction(h) {
  const active = h && !h.defeated && !s.season.finished;
  if (mapProduction && (selected !== mapProduction.city || unit != null || inspecting || target)) closeMapProduction();
  if (active && !dlg.open && !target && !mapProduction && unit == null && !inspecting) {
    const home = h.cities.find(c => c.k === selected);
    if (home) mapProduction = cityVisit(home);
  }
  const city = active && !target && mapProduction && h.cities.find(c => c.k === mapProduction.city);
  if (!city && mapProduction) closeMapProduction();
  const empty = active && !mentoring() && !city && unit != null && !target && s.season.management?.orders !== 0 &&
    h.cities.find(c => !c.queue.length && !c.governorHasProject);
  if (!active || target) cityConfirmation.hidden = true;
  cityNotice.hidden = !empty || !cityConfirmation.hidden;
  if (empty) {
    cityNotice.dataset.city = empty.k;
    cityNotice.firstElementChild.textContent = empty.name + (empty === h.cities[0] ? ' · Столица' : '');
  }
  if (!city) return;
  mapCityPanel.hidden = false;
  $('map-city-title').textContent = city.name + (city === h.cities[0] ? ' · Столица' : '');
  $('map-city-status').textContent = 'Жителей · ' + city.pop + ' · Стены ' + city.hp + ' / 180';
  setDeskHtml($('city-field-orders'), [
    city.pioneers && !mentoring() ? button('Получить поселенца', 'order', {action:'pioneers', id:city.k}) : '',
    city.lastShot <= s.season.now ? button('Обстрел', 'target', {kind:'bombard', id:city.k}) : '<small>Обстрел доступен ' + timeTag(city.lastShot) + '</small>'
  ].join(''));
  const list = $('map-city-projects');
  const focus = list.contains(document.activeElement) ? document.activeElement : null;
  const land = mapProduction.tab === 'land';
  if (!city.land.includes(mapProduction.plot) && !city.buy.includes(mapProduction.plot)) mapProduction.plot = city.k;
  const plot = mapProduction.plot;
  chart.cityLand = land ? { city, plot } : null;
  chart.draw();
  $('city-tab-land').setAttribute('aria-pressed', String(land));
  $('city-tab-projects').setAttribute('aria-pressed', String(!land));
  $('map-city-details').textContent = 'Управление городом';
  setDeskHtml(list, land ? mapLandDetails(s, city, plot, city.remotePlots?.find(t => t.k === plot) || chart.data.get(plot)) :
    mapProductionList(s, city, mapProduction.receipt));
  if (focus && !focus.isConnected) {
    const next = focus.id ? $(focus.id) : [...list.querySelectorAll('button')].find(b => b.dataset.args === focus.dataset.args);
    (next || $('map-city-return')).focus({preventScroll:true});
  }
  $('map-city-return').textContent = mapProduction.from ? '← К городам' : h.units.some(v => v.id === mapProduction.view.unit) ? '← К отряду' : '← К карте';
}
cityNotice.onclick = () => openMapProduction(s.me.cities.find(c => c.k === Number(cityNotice.dataset.city)));
$('map-city-return').onclick = returnFromCity;
$('map-city-details').onclick = () => {
  const panel = mapProduction;
  dispatchOrigin ??= panel.view;
  updateFieldReturn();
  open(mentoring() || panel.tab === 'land' ? 'city' : 'production', panel.city);
};
function showCityTab(tab) {
  if (!mapProduction) return;
  mapProduction.tab = tab;
  if (tab === 'land') {
    chart.go(mapProduction.plot);
    if (!wideDesk.matches) {
      chart.y += mapCityPanel.offsetHeight / (2 * chart.z * (chart.relief?.view().sin ?? 1));
      chart.clamp();
      chart.shifted();
    }
  }
  render();
}
$('city-tab-projects').onclick = () => showCityTab('projects');
$('city-tab-land').onclick = () => showCityTab('land');
mapCityPanel.onchange = event => {
  if (mapProduction && event.target.id === 'work-plot') {
    mapProduction.plot = Number(event.target.value);
    showCityTab('land');
  }
};
function toggleDesk(section, expanded) {
  $(section + '-toggle').setAttribute('aria-expanded', String(expanded));
  $(section + '-drawer').hidden = !expanded;
}
function setDeskHtml(el, html) {
  if (el.deskHtml !== html) {
    el.innerHTML = html;
    el.deskHtml = html;
  }
}
let rosterPage = 'own', rosterFilter = 'all';
function renderFieldPicker(occupants, current) {
  const picker = $('stack-switch');
  picker.hidden = !occupants.length || (occupants.length === 1 && Boolean(current));
  if (picker.hidden) return;
  if (occupants.length <= 3) {
    setDeskHtml(picker, occupants.map(({value,label}) =>
      button(label,'fieldObject',{value})).join(''));
    for (const [i,control] of [...picker.children].entries()) {
      control.setAttribute('aria-pressed', String(occupants[i].value === current));
    }
  } else {
    setDeskHtml(picker, '<label for="field-object">На гексе · ' + occupants.length + '</label><select id="field-object">' +
      (!current ? '<option value="">Выбрать объект</option>' : '') +
      occupants.map(({value,label}) => '<option value="'+esc(value)+'">'+esc(label)+'</option>').join('') + '</select>');
    $('field-object').value = current;
  }
}
$('stack-switch').onchange = e => {
  if (e.target.id === 'field-object' && e.target.value) chooseFieldObject(e.target.value);
};
function chooseFieldObject(value) {
  if (value === 'city') {
    if (!mapProduction) openMapProduction(s.me.cities.find(c => c.k === selected));
    return;
  }
  const k = selected;
  const troop = s.me.units.find(v => v.k === k && 'unit-' + v.id === value);
  const contact = landTroops(chart.data.get(k)).find(v => 'contact-' + v.id === value);
  if (!troop && !contact && value !== 'foreign-city') return;
  closeMapProduction();
  unit = troop?.id ?? null;
  inspecting = !troop;
  inspectedPiece = contact?.id ?? (value === 'foreign-city' ? 'city' : null);
  render();
}
function keepTroopInView(k) {
  const map = chart.el.getBoundingClientRect();
  const panel = $('selection').getBoundingClientRect();
  if (!panel.height) return;
  const [x,y] = chart.screenPoint(k);
  const side = panel.left > map.left + map.width * .48;
  if (side) {
    const edge = panel.left - map.left - chart.z;
    if (x <= edge) return;
    chart.x += (x - edge + chart.z) / chart.z;
  } else {
    const bottom = panel.top - map.top - chart.z;
    if (y <= bottom) return;
    chart.y += (y - bottom + chart.z) / (chart.z * (chart.relief?.view().sin ?? 1));
  }
  chart.clamp();
  chart.draw();
  chart.shifted();
}
function renderDesk(h) {
  $('projects-toggle').disabled = !h.cities.length;
  const contacts = s.contacts || [];
  const enemies = contacts.filter(u => troopSide(h, u.owner) === 'hostile').length;
  const count = $('enemy-count');
  count.hidden = !enemies;
  count.textContent = enemies ? '× ' + enemies : '';
  $('army-toggle').setAttribute('aria-label', enemies ? 'Дружина · противников на разведанных землях: ' + enemies : 'Дружина');
  const drawer = $('army-drawer');
  if (drawer.hidden) return;
  const focus = drawer.contains(document.activeElement) ? document.activeElement : null;
  setDeskHtml(drawer, armyGroups(h, contacts, { page: rosterPage, filter: rosterFilter, unit, observed: inspecting ? inspectedPiece : null, land: selected, houses: s.contactHouses }));
  if (focus && !focus.isConnected) {
    const next = focus.id === 'army-filter' ? $('army-filter') : [...drawer.querySelectorAll('button')].find(
      b => b.dataset.act === focus.dataset.act && b.dataset.args === focus.dataset.args);
    (next || drawer.querySelector('button[aria-pressed="true"]'))?.focus({ preventScroll: true });
  }
}
$('army-drawer').onchange = e => {
  if (e.target.id !== 'army-filter') return;
  rosterFilter = e.target.value;
  renderDesk(s.me);
};
$('army-toggle').onclick = () => {
  if (!s?.me) return;
  toggleDesk('army', $('army-drawer').hidden);
  renderDesk(s.me);
  updateGuide();
};
$('projects-toggle').onclick = () => {
  const cities = s?.me?.cities;
  if (!cities?.length) return;
  const city = cities.find(c => c.k === selected) || cities[0];
  if (mentoring() || target) open('production', city.k);
  else openMapProduction(city);
};
function resetDesk() {
  const parent = wideDesk.matches ? document.querySelector('.top-right') : $('selection');
  parent.prepend(cityNotice, cityConfirmation);
  toggleDesk('army', false);
  if (s?.me) renderDesk(s.me);
}
wideDesk.addEventListener('change', () => { resetDesk(); if (s) render(); });
resetDesk();
function primary(text, act, args = {}) {
  return button(text, act, args, 'primary wide');
}
function home() {
  if (!s?.me) return;
  closeMapDrawer();
  const h = s.me;
  fly(h.cities[0]?.k ?? h.units[0]?.k ?? h.home, h.cities.length ? null : h.units[0]?.id);
}
function render(updateDialog = false) {
  const h = s.me,
    world = s.season;
  document.documentElement.dataset.artEra = s.eras?.[h?.seat] ?? 0;
  updateFieldReturn();
  chart.unit = unit;
  chart.observed = inspecting && !target ? inspectedPiece : null;
  chart.focus = preview?.k ?? target?.legs?.at(-1)?.k ?? selected ?? chart.focus;
  if (target?.contact && !s.contacts?.some(v => v.k === target.contact.k && v.id === target.contact.id && troopSide(h, v.owner) === 'hostile')) {
    target = preview = null;
    ++previewToken;
    toast('Противника больше нет на этой земле.');
  }
  const actor = h?.units.find((u) => u.id === unit);
  if (
    target &&
    ['move', 'shot', ...logisticsKinds].includes(target.kind) &&
    (!actor || actor.combat || actor.due)
  ) {
    target = preview = null;
    ++previewToken;
  }
  if (target?.kind === 'queueMove') {
    const tail = actor?.itinerary?.at(-1)?.path.at(-1);
    if (!valid(tail) || (preview && preview.from !== tail)) {
      target = preview = null;
      ++previewToken;
    } else chart.focus = preview?.k ?? tail;
  }
  if (target?.kind === 'retreat' && !actor?.combat?.exits?.length) {
    target = preview = null;
    ++previewToken;
  }
  if (target?.kind === 'task' && (!actor || actor.combat || actor.trip || actor.assault || actor.autoExplore)) target = preview = null;
  chart.suggestions = target?.suggestions?.map(v => v.k);
  chart.exits = target?.kind === 'retreat' ? actor?.combat?.exits : chart.suggestions;
  chart.plan =
    target && preview
      ? { ...preview, from: preview.from ?? actor?.k ?? selected, kind: target.kind }
      : !target && actor?.duty?.path.length ? {from:actor.k,path:actor.duty.path,kind:actor.duty.kind} :
        !target && actor?.trip
        ? {
            from: actor.k,
            path: actor.trip.path,
            kind: actor.trip.kind,
            arrival: actor.trip.paused ? null : actor.trip.arrival
          }
        : null;
  chart.dutyGoal = actor?.duty?.goal;
  chart.draftLegs = target?.legs || [];
  chart.targeting = Boolean(target);
  chart.update(s, practice);
  // Wait for the first real map, including when the player entered from the lobby.
  if (h && !displayReady) {
    chart.visualData = legacyData;
    chart.extraInk = legacyInk;
    displayReady = attachDisplay(chart, () => chart.draw()).then(() => {
      if (!chart.relief || wideDesk.matches || mentoring() || !valid(selected)) return;
      // The opening city card covers the lower half of a narrow map. Only
      // reframe a centred target, preserving deliberately panned saved views.
      const [x,y] = chart.screenPoint(selected);
      if (Math.abs(x-chart.el.clientWidth/2)<1 && Math.abs(y-chart.el.clientHeight/2)<chart.z)
        keepTroopInView(selected);
    });
  }
  refreshHelp();
  $('chart').textContent = practice
    ? 'Учебный атлас'
    : world.title + ' · ×' + world.speed;
  const t = s.tiles?.find((tile) => tile.k === selected);
  const groundName = water(t?.g) ? 'Акватория' : 'Земля';
  $('position').textContent = valid(selected)
    ? groundName + ' ' + col(selected) + ' / ' + latitude(selected)
    : 'Северные земли';
  $('clock').textContent = mentoring() ? 'Железо для гавани' : practice
    ? 'Тренировка · 5 секунд на переход'
    : world.waiting
      ? 'До старта · ' + left((world.start - world.now) / gameSpeed())
      : 'До конца · ' + left((world.end - world.now) / gameSpeed());
  $('counter').textContent = practice ? '×60' : '×' + world.speed + ' · ' + world.count + ' / ' + world.limit;
  document.body.classList.toggle('in-lobby', !h || !!h.defeated || !!world.finished);
  renderMapProduction(h);
  if (world.finished) {
    target = preview = null;
    $('target-panel').hidden = true;
    if (dlg.open && !['ranking', 'book', 'menu', 'settings'].includes(modal)) dlg.close();
    $('eyebrow').textContent = 'Матч завершён';
    $('lobby-panel').innerHTML = '<p>Итоговый счёт вашего дома · <b>' + (h?.score.total ?? 0) +
      '</b></p>' + button('Итоговый рейтинг', 'ranking', {}, 'primary wide');
    return;
  }
  $('fronts').hidden = !h?.fronts?.length;
  if (h?.fronts?.length) {
    const f = h.fronts.find((c) => c.k === selected) || h.fronts[0];
    $('fronts').textContent = '⚔ ' + (f.owner === h.seat ? 'Оборона' : 'Осада') + ' · ' + f.name;
  }
  if (h?.defeated) {
    target = preview = null;
    $('target-panel').hidden = true;
    if (dlg.open && !['ranking', 'reland', 'book', 'menu', 'settings'].includes(modal)) dlg.close();
    $('eyebrow').textContent = h.relanded ? 'Выбывание из сезона' : 'Дом разгромлен';
    $('lobby-panel').innerHTML =
      '<p>Городов и поселенцев не осталось. Ваш счёт — ' +
      h.score.total +
      '.</p>' +
      (h.relanded
        ? '<p>Обе высадки использованы.</p>'
        : button('Вторая высадка', 'reland', {}, 'primary wide')) +
      button('Рейтинг сезона', 'ranking', {}, 'wide');
    return;
  }
  $('training-clock').hidden = mentoring() || !practice || !h;
  const showGoal = practice && !mentoring() && h && !['scout-city','skirmish','trade','siege','withdrawal','defense'].includes(scenario);
  $('practice-goal').hidden = !showGoal;
  if (showGoal) $('practice-goal').textContent = practiceObjective(h).title;
  $('realm-title').textContent = h?.name || 'Северный атлас';
  setDeskHtml($('currency'), h ? stockBar(h) : '');
  if (!h) {
    $('eyebrow').textContent = practice
      ? 'Учебный мир'
      : 'Сезон ' + String(world.number).padStart(2, '0');
    if (!document.getElementById('house-name') || updateDialog) {
      const full = world.count >= world.limit;
      const bonuses = hasCitySupplies() && !world.landingPlans ? landingSupplies.filter((b) => b.day <= seasonDayAt(world.start, world.now)) : [];
      $('lobby-panel').innerHTML =
        '<p>Высадите поселенца, заложите город и приведите свой дом к первому месту по очкам.</p>' +
        row('Начало сезона', dates(world.realStart ?? world.start)) +
        row('Общий финиш', dates(world.realEnd ?? world.end)) +
        row('Место в мире', world.count + ' из ' + world.limit) +
        (bonuses.length && !full ? row('Резерв при первой высадке',
          bonuses.map((b) => boosters[b.kind].name).join(' · ')) : '') +
        (world.landingPlans && seasonDayAt(world.start,world.now)>=4 && !full ? '<p>После основания города откройте «Снабжение» и выберите набор для поздней высадки.</p>' : '') +
        group(
          'Ваш дом',
          world.waiting
            ? '<p>Вход откроется в ' + dates(world.realStart ?? world.start) + '. До старта доступна тренировка.</p>'
            : world.management?.admissions === 0 || world.management?.orders === 0
              ? '<p>Приём новых домов временно закрыт.</p>'
            : full
              ? '<p>Все места заняты. Таблица домов открыта для наблюдателей.</p>' +
                button('Смотреть рейтинг', 'ranking', {}, 'wide')
              : '<label for="house-name">Название дома</label><input id="house-name" maxlength="32" placeholder="Например, Дом Ясеня" autocomplete="off"><label for="nation">Народ</label><select id="nation">' +
                nations
                  .map((n) => '<option value="' + n + '">' + esc(titleOf(n)) + '</option>')
                  .join('') +
                '</select>' +
                primary('Войти в сезон', 'join')
        ) +
        button('Открыть учебную державу', 'training', { scenario: 'realm' }, 'wide') +
        button('Бой за поселенца', 'training', { scenario: 'skirmish' }, 'wide') +
        button('Торговый тракт', 'training', { scenario: 'trade' }, 'wide') +
        button('Учебная осада', 'training', { scenario: 'siege' }, 'wide');
    }
    return;
  }
  const city = h.cities.find((c) => c.k === selected),
    stack = h.units.filter((u) => u.k === selected),
    u = h.units.find((v) => v.id === unit);
  renderDesk(h);
  const decisions = houseDecisions(h);
  const next = decisions.find(d => !review?.visited.has(d.key));
  $('next-action').classList.toggle('reviewing', Boolean(review));
  $('next-action').querySelector('small').textContent = review ? (next ? 'К следующему' : 'Совет дома') : 'Требуют решения · ' + decisions.length;
  const current = review && decisions.find(d => d.key === review.current);
  if (review) review.text = current?.text || 'Решение принято';
  $('next-action').querySelector('span').textContent = review ? review.text : (next?.text || 'Приказы назначены');
  $('next-action').classList.toggle('quiet', !next);
  updateReviewButton(next);
  $('research-name').textContent = h.target ? titleOf(h.target) : 'Выбрать исследование';
  $('research-line').style.setProperty(
    '--fill',
    Math.min(100, h.target ? (h.science / R.tech[h.target].cost) * 100 : 0) + '%'
  );
  $('start-skirmish').hidden = !(practice && saved.w.drill && !saved.w.drill.started);
  $('last-event').textContent = visits.missed.length ? 'Пока вас не было · '+visits.missed.length : h.log[0] || 'События';
  $('title').textContent = u ? titleOf(u.type) : city?.name || 'Выберите отряд';
  const duty = $('unit-duty');
  duty.hidden = !u;
  duty.textContent = u ? troopDuty(u, h).label + ' · ' + fmt(u.hp) + ' ОЗ' : '';
  $('unit-icon').textContent = u ? unitMark(u.type) : city ? '♜' : '⌖';
  const inspectGround = !u && (inspecting || !city) && valid(selected) && !target;
  $('selection').hidden = !valid(selected) || Boolean(target);
  $('unit-desk').hidden = !u || Boolean(target);
  const otherUnits = landTroops(t).filter(v => v.owner !== h.seat);
  const observed = inspectGround && (otherUnits.find(v => v.id === inspectedPiece) ||
    (!t && s.contacts?.find(v => v.k === selected && v.id === inspectedPiece)));
  const otherCity = inspectGround && inspectedPiece === 'city' && t?.v && t.c && !city;
  const occupants = [];
  if (city) occupants.push({value:'city', label:city.name + ' · город'});
  else if (t?.v && t.c) occupants.push({value:'foreign-city', label:t.c.name + ' · город'});
  for (const v of stack) {
    const twins = stack.filter(other => other.type === v.type);
    const label = titleOf(v.type) + (twins.length > 1 ? ' №' + (twins.indexOf(v) + 1) : '');
    occupants.push({value:'unit-' + v.id, label});
  }
  for (const v of otherUnits) {
    const side = standards[troopSide(h,v.owner)];
    const peers = otherUnits.filter(other => other.owner === v.owner && other.type === v.type);
    const label = (v.owner ? titleOf(v.type) : 'Варвары') + (peers.length > 1 ? ' №' + (peers.indexOf(v) + 1) : '');
    occupants.push({value:'contact-' + v.id, label:label + ' · ' + side.label});
  }
  const currentObject = u ? 'unit-' + u.id : mapProduction ? 'city' : observed ? 'contact-' + observed.id : otherCity ? 'foreign-city' : '';
  renderFieldPicker(occupants, currentObject);
  const landKey = mapProduction?.tab === 'land' ? mapProduction.plot : selected;
  const land = landKey === selected ? t : city?.remotePlots?.find(plot => plot.k === landKey) || chart.data.get(landKey);
  const facts = landFacts(land, h.tech, s.eras);
  $('field-terrain').textContent = land ? titleOf(land.g) + (land.v && land.n ? ' · ' + titleOf(land.n) : '') : facts.name;
  $('field-coordinates').textContent = position(landKey);
  $('field-yields').textContent = facts.income?.length ? facts.income.map(([label,n]) => label + ' +' + fmt(n)).join(' · ') + ' / ч' : facts.notice || 'Нет выработки';
  setDeskHtml($('land-facts'), landSummary(facts) + button(water(land?.g) ? 'Осмотреть акваторию' : 'Осмотреть землю', 'tile', {id:landKey}));
  const context = selected + '/' + currentObject;
  if (context !== lastFieldObject) {
    lastFieldObject = context;
    $('field-land').open = !currentObject;
    $('unit-log').open = false;
    $('selection').scrollTop = 0;
  }
  $('ground-card').hidden = !observed && !otherCity;
  if (observed || otherCity) {
    const name = observed ? (observed.owner ? titleOf(observed.type) : 'Варвары') : t.c.name;
    let detail = '';
    if (observed) {
      const side = troopSide(h, observed.owner), standard = standards[side];
      const role = R.units[observed.type];
      const guard = role.unitType.includes('Civilian') && otherUnits.find(v => v.owner === observed.owner && !R.units[v.type].unitType.includes('Civilian'));
      const roleText = role.unitType.includes('Civilian') ? (guard ? 'Под охраной · ' + titleOf(guard.type) : 'Гражданский отряд') :
        role.rangedStrength ? 'Базовая дальность стрельбы · ' + (role.range || 2) : 'Ближний бой';
      const house = observed.owner ? (s.contactHouses?.[observed.owner] || houseNames.get(observed.owner) || 'Дом №' + observed.owner) : 'Варварская дружина';
      detail = '<div class="contact-detail ' + side + '"><strong>' + standard.mark + ' ' + standard.label + '</strong><span>' +
        esc(house) + '</span><b>' + observed.hp + ' ОЗ</b><small>' + esc(roleText) + '</small></div>';
      if (side === 'hostile') {
        const options = nearbyAttackers(h, selected, world.now);
        detail += options.length ? '<div class="contact-response"><label for="response-unit">Отряд для атаки</label><select id="response-unit" data-foe="' + observed.id + '">' +
          options.map(v => '<option value="' + v.id + '">' + esc(titleOf(v.type)) + ' · ' + v.hp + ' ОЗ · ' + position(v.k) + '</option>').join('') +
          '</select>' + button('Прогноз боя', 'inspectBattle', { foe: observed.id, k: selected }) + '</div>' :
          '<small class="roster-empty">В радиусе атаки нет свободных отрядов.</small>';
      }
    } else if (otherCity) {
      detail = '<small class="land-observed">' + (t.c.owner ? 'Дом №' + t.c.owner : 'Вольный город') + ' · защита ' + t.c.hp + '</small>';
    }
    const foreign = observed?.owner || (!observed && t?.v && t.c?.owner !== h.seat && t.c?.owner);
    const talks = foreign ? '<div class="field-envoy">' +
      button('Дипломатия', 'diplo', {id:foreign, tab:'talk'}) + button('Торговля', 'diplo', {id:foreign, tab:'trade'}) + '</div>' : '';
    const previousResponder = $('response-unit');
    const chosen = previousResponder?.dataset.foe === String(observed?.id) ? previousResponder.value : null;
    setDeskHtml($('ground-card'), '<h3>' + esc(name) + '</h3>' + detail +
      (talks || (otherCity ? button('Дипломатия','minorDiplomacy',{id:t.k}) : '')));
    const responder = $('response-unit');
    if (responder && chosen && [...responder.options].some(o => o.value === chosen)) responder.value = chosen;
  }
  const portrait = u ? portraitClass('units',u.type) : '';
  $('unit-icon').className = 'desk-icon ' + portrait;
  if (portrait) $('unit-icon').textContent = '';
  setDeskHtml($('panel'), u && !target ? unitOrders(h,u,t,world.now,gameSpeed()).join('') : '');
  $('unit-status').innerHTML = u
    ? '<span tabindex="0" data-name="Здоровье" data-help="Раненый отряд сражается слабее. При нуле здоровья он погибает.">♥ ' +
      u.hp +
      '</span><span tabindex="0" data-name="Сила атаки" data-help="Влияет на урон противнику. Перед атакой можно увидеть прогноз с учётом конкретной цели и местности.">⚔ ' +
      u.attack +
      '</span><span tabindex="0" data-name="Сила обороны" data-help="Влияет на урон, получаемый при атаке противника. Чем выше защита, тем труднее сломить оборону.">⛨ ' +
      u.defense +
      '</span><span tabindex="0" data-name="Опыт" data-help="Бои приносят опыт. За 10 очков можно выбрать доступное повышение для отряда.">✶ ' +
      u.xp +
      ' ОП</span>' +
      (u.due && !u.itinerary
        ? '<span tabindex="0" data-help="Оставшееся реальное время и время завершения по часам устройства.">◷ ' +
          timeTag(u.ready || u.due) +
          '</span>'
        : '')
    : '';
  const queue = $('march-queue');
  const schedule = unitSchedule(u, world.now);
  queue.hidden = !schedule.length;
  const queueHTML = schedule.map((step, i) => '<li><b>' + (i + 1) + '</b>' +
    button(taskName(step) + ' · ' + position(step.k), 'showWaypoint', {k:step.k}) +
    timeTag(step.at) + '</li>').join('');
  if (queue.dataset.route !== queueHTML) {
    queue.dataset.route = queueHTML;
    queue.innerHTML = queueHTML;
  }
  const weapon = $('weapon-status');
  let status = '';
  if (u?.hold || u?.orderIssue) status = '<strong class="plan-blocked">! Приказ прерван</strong><small>' + esc(u.hold?.reason || u.orderIssue) + '</small>';
  else if (u?.duty) status = row(fieldLabels[u.duty.kind],
    (u.duty.returning ? 'Оборона города · ' : u.duty.blocked ? 'Путь закрыт · ' : u.k === u.duty.goal ? 'На посту · ' : 'В пути · ') + position(u.duty.goal));
  else if (u?.autoExplore) status = row('Авторазведка', u.path.length
    ? (u.surveyPatrol ? 'Дозор · ' : 'К границе тумана · ') + position(u.path.at(-1)) : 'Ждёт свободного пути');
  else if (u?.trip) {
    const j = u.trip,
      k = j.returning ? j.source : j.goal;
    status =
      row(
        j.kind === 'tract' ? 'Тракт' : j.returning ? 'Обратный путь' : 'Доставка',
        (j.paused ? 'Приостановлен · ' : j.build ? 'Строится участок · ' : '') +
          col(k) +
          ' / ' +
          latitude(k)
      ) +
      (u.due ? '<small>Следующий этап через <time data-arrival="' + u.due + '"></time></small>' : '');
  } else if (u?.escortFor) status = row('Приказ', 'Охрана каравана');
  else if (u?.job === 'shot') status = combatTimer('Подготовка залпа', u.due - STEP, u.due, 'Залп');
  else if (u && R.units[u.type].rangedStrength)
    status =
      u.reloadUntil > world.now
        ? combatTimer('Перезарядка', u.reloadStart, u.reloadUntil, 'Готов к залпу')
        : '<span tabindex="0" data-help="Перезарядка завершена. Выберите вражескую цель в пределах дальности, чтобы начать подготовку выстрела." class="weapon-ready">● Готов к залпу</span>';
  if (u?.assault) {
    const a = u.assault;
    const label =
      a.site === 'camp' ? 'Лагерь варваров' : a.site === 'town' ? 'Вольный город' : 'Стены города';
    status =
      row(label, col(a.k) + ' / ' + latitude(a.k)) +
      combatTimer(
        a.waiting
          ? 'До автоматического штурма'
          : a.ranged
            ? 'Следующий автоматический залп'
            : 'Следующий автоматический удар',
        a.last,
        u.due,
        a.waiting ? 'Штурм' : 'Удар'
      ) +
      (a.ranged && u.reloadUntil > world.now
        ? combatTimer('Перезарядка', u.reloadStart, u.reloadUntil, 'Готово')
        : '');
  }
  if (u?.combat) {
    const b = u.combat;
    status =
      combatTimer(
        b.ranged ? 'Следующий автоматический залп' : 'Следующий удар',
        b.last,
        b.next,
        'Удар'
      ) +
      (b.attacking && b.ranged && u.reloadUntil > world.now
        ? combatTimer('Перезарядка', u.reloadStart, u.reloadUntil, 'Готово')
        : '');
    status =
      '<div tabindex="0" data-help="Номер разрешённого раунда. Рядом показаны противник и его оставшееся здоровье, пока он в обзоре." class="field-status"><strong>Раунд ' +
      b.round +
      '</strong> · ' +
      (b.foe
        ? (b.foe.raider ? 'Варвары' : esc(titleOf(b.foe.type))) + ' · ' + b.foe.hp + ' ОЗ'
        : 'Противник вне обзора') +
      '</div>' +
      status +
      (u.autoExplore ? '<small>После боя разведчик продолжит дозор.</small>' : '') +
      (b.exits && !b.exits.length ? '<small>Отход недоступен</small>' : '');
  }
  weapon.innerHTML = status;
  $('tile-name').textContent = t
    ? (t.c?.name || t.remembered?.name || (t.village ? 'Рудничный посёлок' : titleOf(t.g))) + (t.n ? ' · ' + titleOf(t.n) : '')
    : 'Неизведанная земля';
  $('tile-symbol').textContent = t?.village || t?.remembered?.kind === 'village' ? '⚒' :
    t?.c || t?.remembered ? '♜' : t?.g === 'Forest' ? '♠' : '⬡';
  $('target-panel').hidden = !target;
  let targetContent = '';
  if (target?.kind === 'task') {
    targetContent = preview ? choicePanel(preview, target.id, ms => marchTime(ms, gameSpeed()),
      target.guided, target.suggestions?.find((v) => v.k === preview.k), target.intent) :
      '<strong>' + (target.guided ? 'Первое поручение' : target.intent === 'work' ? (actor?.type === 'Work Boats' ? 'Освоить акваторию' : 'Улучшить землю') : target.intent === 'move' ? 'Разведать местность' : 'Следующее поручение') + '</strong><p>' +
      (target.suggestions?.length ? 'Выберите подсвеченную землю или нажмите на цель ниже.' :
       target.intent && !target.suggestions ? 'Ищем подходящие участки…' :
       target.intent ? 'Поблизости нет подходящей цели. Можно выбрать землю самостоятельно.' :
       'Выберите на карте землю для следующего действия.') + '</p>' +
      (target.suggestions || []).map((v,i) => button((i+1) + ' · ' + (v.name ? titleOf(v.name) : 'Разведать границу') +
        ' · '+position(v.k),'pickTaskHex',{k:v.k})).join(' ') +
      (target.guided && actor?.type === 'Scout' && !actor.due && h.guard?.unit !== actor.id
        ? ' ' + button('Авторазведка', 'order', {action:'autoExplore', id:actor.id}) : '') +
      ' '+button(target.guided?'Пропустить':'Отмена','cancelTarget');
  } else if (target) {
    const captions = {
      observe:'Рубеж дозора', holdFord:'Пост на переправе', fallBack:'Передовой пост', coverSettler:'Охрана поселенца',
      tract: 'Строительство тракта',
      caravan: 'Самый быстрый путь',
      freeCaravan: 'Обход транзитных пошлин',
      move: target.combatOnly ? 'Атака' : 'Маршрут отряда',
      queueMove: 'Следующая точка маршрута',
      pursue: 'Преследование и атака',
      shot: 'Дальний бой',
      retreat: 'Отход отряда',
      bombard: 'Обстрел города',
      land: 'Расширить границу',
      citizen: 'Назначить горожанина',
      patron: 'Покровительство',
      spread: 'Распространить веру'
    };
    const marching = actor && ['move','queueMove'].includes(target.kind);
    const leg = preview || target.legs?.at(-1);
    const heading = esc(captions[target.kind]) + (leg ? ' · ' + position(leg.k) : '');
    let details = '', arrival = '', confirm = '';
    const extras = [];
    if (leg) {
      if (leg.arrival != null) {
        const delay = target.kind === 'queueMove' ? leg.ms : (leg.totalMs ?? leg.ms);
        const time = '<time ' + (marching ? 'data-march-clock ' : '') + 'data-arrival="' + leg.arrival +
          (delay == null ? '' : '" data-depart="' + (leg.arrival - delay) + '" data-delay="' + delay) + '"></time>';
        arrival = marching ? time : '<small>Прибытие через ' + time + '</small>';
      }
      const label = target.kind === 'queueMove' ? 'Добавить в очередь' : target.legs?.length ? 'Отправить маршрут' :
        leg.orderLabel || (leg.combat ? 'Атаковать' : target.kind === 'move' ? 'Отправить отряд' : 'Подтвердить');
      confirm = button(label, 'confirmTarget', {}, 'primary');
    }
    if (preview) {
      // Movement distance and duration have their own fields. Keep any additional forecast from the server.
      const forecast = marching ? preview.message.replace(/^\d+ переход(?:а|ов)? · \d+ мин(?: · )?/, '') : preview.message;
      const notice = logisticsKinds.includes(target.kind)
        ? marchTime(preview.ms, gameSpeed()) + ' · ' + forecast
        : forecast.replace(/(\d+) мин/, (_, minutes) => marchTime(preview.ms ?? Number(minutes) * 60000, gameSpeed()))
          .replace(/осада на (\d+) ч/, (_, hours) => 'осада на ' + marchTime(Number(hours) * HOUR, gameSpeed()));
      details = notice ? '<p>' + esc(notice) + '</p>' : '';
      if (preview.fieldDuel) details += '<p>' + fieldBattleHint + '</p>';
      if (preview.battle) {
        const b = preview.battle;
        details += '<div class="combat-odds"><span>⚔ ' + b.attack + ' атака</span><span>⛨ ' + b.defend +
          ' оборона</span></div><small>Урон цели ≈ ' + b.hit + ' ОЗ · ответный урон ≈ ' + b.loss + ' ОЗ</small>';
      }
      if (['freeCaravan', 'caravan'].includes(target.kind))
        extras.push(button(target.kind === 'caravan' ? 'Сравнить с обходом' : 'Сравнить с быстрым путём',
          'routePolicy', { k: preview.k }));
      if (target.kind === 'move' && !preview.combat && (target.legs?.length || 0) + 1 < MAX_WAYPOINTS)
        extras.push(button('Ещё точка', 'stageWaypoint'));
    } else if (target.kind === 'retreat') {
      details = '<p>Выберите подсвеченную соседнюю землю</p><div class="retreat-exits">' +
        (u?.combat?.exits || []).map((k) => button(position(k), 'exitHex', { k })).join('') + '</div>';
    } else if (['holdFord','fallBack','coverSettler','observe'].includes(target.kind)) {
      const prompts = {holdFord:'Выберите открытую переправу.', fallBack:'Выберите землю для поста. При угрозе отряд вернётся в город.',
        coverSettler:'Выберите своего поселенца.', observe:'Выберите землю. Радиус наблюдения — два перехода.'};
      details = '<p>'+prompts[target.kind]+'</p>' + (target.suggestions || []).map(v=>button(position(v.k),'fieldPoint',{k:v.k})).join(' ');
    } else details = '<p>' + (leg ? 'Выберите следующую точку или отправьте маршрут' : target.combatOnly || target.kind === 'shot' ? 'Выберите противника или вражеское укрепление' : 'Выберите землю на карте') + '</p>';
    const place = k => {
      const tile = chart.data.get(k);
      return h.cities.find(c => c.k === k)?.name || tile?.c?.name || tile?.remembered?.name || position(k);
    };
    targetContent = marching ? marchPanel(actor,target,preview,place,ms => marchTime(ms,gameSpeed()),
      arrival,details,confirm,extras) : '<div class="route-order"><header><strong>' + heading + '</strong>' +
      arrival + '</header><div class="route-details">' + details + extras.join(' ') + '</div><footer>' +
      confirm + button('Отмена', 'cancelTarget') + '</footer></div>';
  }
  if (target?.error) targetContent += '<p class="field-order-error" role="alert">' + esc(target.error) + '</p>';
  setDeskHtml($('target-panel'), targetContent);
  if (
    updateDialog &&
    dlg.open &&
    ['city', 'science', 'policy', 'faith', 'empire', 'diplo', 'minorDiplomacy', 'promotions', 'governors', 'governor', 'outfit', 'menu', 'taskDesk'].includes(modal)
  )
    open(modal, modalId);
  if (dlg.open && modal === 'fronts') drawFronts(modalId);
  if (dlg.open && modal === 'tile' && t?.c) open('tile', modalId);
  updateCombatTimers();
  updateGuide();
}
async function beginTask(u, guided = false) {
  const intent = ['Worker', 'Work Boats'].includes(u.type) ? 'work' : u.type === 'Scout' ? 'move' : null;
  const plan = (target = { kind: 'task', id: u.id, guided, intent });
  const origin = u.agenda?.at(-1)?.k ?? u.itinerary?.at(-1)?.path.at(-1) ?? u.k;
  unit = u.id;
  selected = u.k;
  chart.go(origin);
  ++previewToken;
  preview = null;
  render();
  if (!intent && !guidedLanding) return;
  try {
    const advice = practice
      ? (intent ? previewMove(saved.w, 'practice', u.id, u.k, 'suggest') : { options:[] })
      : await api('preview?kind=suggest&id=' + u.id + '&k=' + u.k);
    if (target !== plan) return;
    // A returning trainee can have a worker with no improvements left or only
    // their original garrison after the expedition offer expires.
    if (guidedLanding && !advice.options.length && u.type !== 'Scout') {
      for (const t of s.tiles.filter(t => t.v && distance(t.k, origin) === 1)) {
        try {
          const move = previewMove(saved.w, 'practice', u.id, t.k, 'task').choices.find(c => c.kind === 'move');
          if (move) { advice.options.push({...move, k:t.k}); break; }
        } catch { /* This neighbouring land cannot receive this unit. */ }
      }
    }
    plan.suggestions = advice.options;
    render();
    if (!plan.picking && advice.options.length) chart.frameExpedition(origin, advice.options.map((v) => v.k), $('target-panel'));
  } catch (err) {
    if (target === plan) { plan.suggestions = []; render(); toast(err.message); }
  }
}
async function loadBuildInfo(c, element, name) {
  if (!element) return;
  try {
    const data = practice ? productionPreview(saved.w,'practice',c.k,name) :
      await api('production?city='+c.k+(name ? '&name='+encodeURIComponent(name) : ''));
    if (!element.isConnected) return;
    element.innerHTML = name ? projectDetail(s,c,name,data,gameSpeed()) : futureProjects(data,buildView.mode,s.me);
    updateCombatTimers();
    updateGuide();
  } catch (error) {
    if (element.isConnected) element.innerHTML = '<p>'+esc(error.message)+'</p>' + button('Повторить','buildRetry');
  }
}
function showProduction(c) {
  const same = dlg.open && cityHasProduction() && buildView?.city === c.k;
  const scrollAreas = ['.city-construction','.city-stats','.build-catalog','.build-queue','.build-detail','.build-side'];
  const scroll = scrollAreas.map(selector => same ? dlg.querySelector(selector)?.scrollTop || 0 : 0);
  const focus = same && dlg.contains(document.activeElement) ? document.activeElement : null;
  if (!same) buildView = {city:c.k,mode:'build',name:null,slot:null,later:false,queueOpen:false};
  const signature = JSON.stringify(c.queue);
  if (buildView.signature !== signature) buildView.slot = null;
  buildView.signature = signature;
  if (!c.options.includes(buildView.name) || (R.buildings[buildView.name] && c.queue.includes(buildView.name))) buildView.name = null;
  sheet('city',c.name,'Управление городом',cityScreen(s,c,cityPlot,wideCity.matches ? 'combined' : 'queue',productionDesk(s,c,buildView,wideCity.matches)));
  $('build-city').onchange = e => open('production',Number(e.target.value));
  scrollAreas.forEach((selector,i) => {
    const area = dlg.querySelector(selector);
    if (area) area.scrollTop = scroll[i];
  });
  if (focus?.id === 'build-city') $('build-city').focus({preventScroll:true});
  else if (focus?.dataset.act) [...dlg.querySelectorAll('button[data-act]')].find(el=>
    el.dataset.act===focus.dataset.act && el.dataset.args===focus.dataset.args)?.focus({preventScroll:true});
  loadBuildInfo(c,$('build-preview'),buildView.name);
  loadBuildInfo(c,$('build-locked'),null);
  showCityTools(c);
  updateCombatTimers();
}
async function showCityTools(c) {
  const out = $('production-supply');
  if (!out || !hasCitySupplies() || !toolsForecast(s.me, c, s.season.now)) return;
  const key = s.season.number + '/' + c.k;
  try {
    if (!citySupplyCache || citySupplyCache.key !== key || Date.now() - citySupplyCache.at > 20000)
      citySupplyCache = { key, at: Date.now(), data: api('supplies?city=' + c.k) };
    const data = await citySupplyCache.data;
    if (!out.isConnected || !cityHasProduction() || data.season !== s.season.number) return;
    const tools = data.items.find((v) => v.kind === 'tools');
    if (!tools || !(tools.local || tools.shared)) return;
    out.hidden = false;
    out.innerHTML =
      toolsForecast(s.me, c, s.season.now) +
      (tools.blocked
        ? '<small>' + esc(tools.blocked) + '</small>'
        : button('Применить набор', 'order', {
            action: 'supply',
            kind: 'tools',
            id: c.k,
            source: tools.source,
            project: c.queue[0], expected:c.queue
          }));
    updateCombatTimers();
  } catch {
    citySupplyCache = null;
  }
}
function reservePanel(r, id) {
  if (!r) return '';
  const order = (label, kind, extra = {}) =>
    button(label, 'order', { action: 'reserve', kind, id, ...extra });
  let content = r.plan
    ? '<p>Выбран набор «' + esc(landingPlans[r.plan].name) + '».</p>'
    : '<p>Выберите один набор до конца сезона.</p>' +
      Object.entries(landingPlans)
        .map(
          ([kind, plan]) =>
            '<div class="charter-option"><div><strong>' +
            esc(plan.name) +
            '</strong><p>' +
            esc(plan.effect) +
            '</p>' +
            (kind === 'defenders' ? '<small>' + esc(r.weapons.join(' и ')) + '</small>' : '') +
            '</div>' +
            order('Выбрать «' + plan.name + '»', kind) +
            '</div>'
        )
        .join('');
  if (r.plan === 'masters' && r.projects.length < 2)
    content +=
      '<p>Ускорений осталось · ' +
      (2 - r.projects.length) +
      '</p>' +
      (r.project && !r.projects.includes(r.project)
        ? order('Ускорить · ' + titleOf(r.project), 'project', { project: r.project })
        : '<small>Поставьте новый проект первым в очереди.</small>');
  if (r.charges)
    content +=
      '<h4>Боевой резерв · ' +
      r.charges +
      '</h4>' +
      (r.threat
        ? '<p>Каждое действие расходует один заряд.</p>' +
          order('Созвать ополчение на ' + marchTime(6 * HOUR, gameSpeed()), 'militia') +
          r.heal
            .map((u) =>
              order(
                'Лечение · ' +
                  u.name +
                  ' №' +
                  u.id +
                  ' · ' +
                  Math.round(u.hp) +
                  ' → ' +
                  Math.min(100, Math.round(u.hp) + 40),
                'heal',
                { unit: u.id }
              )
            )
            .join('') +
          r.reinforce
            .map((u) => order('Подкрепление ×2 · ' + u.name + ' №' + u.id, 'reinforce', { unit: u.id }))
            .join('')
        : '<p>При угрозе городу можно созвать ополчение, вылечить отряд вне боя или ускорить подход подкрепления.</p>');
  return (
    '<section class="supply-crate"><h3>Помощь при поздней высадке · день ' +
    r.day +
    '</h3>' +
    content +
    '<p>Сейчас к производству +' +
    Math.round(r.rates.production * 100) +
    '%, к науке +' +
    Math.round(r.rates.science * 100) +
    '%. Бонус убывает по мере сближения с действующими домами. Наука ускоряется для технологий, изученных хотя бы половиной этих домов.</p></section>'
  );
}
async function cityStores(id) {
  const city = s?.me?.cities.find((c) => c.k === id);
  if (!hasCitySupplies() || !city) return;
  modalId = id;
  const token = ++supplyRead,
    season = s.season.number;
  const back = button('К управлению городом', 'city', { id }, 'atlas-action action-back');
  sheet('supplies', city.name, 'Снабжение города', back + '<p role="status">Загружаем запасы…</p>');
  const current = () =>
    token === supplyRead &&
    dlg.open &&
    modal === 'supplies' &&
    modalId === id &&
    s.season.number === season;
  try {
    const data = await api('supplies?city=' + id);
    if (!current()) return;
    if (data.season !== season) throw Error('Сезон сменился. Откройте карту заново.');
    citySupplyCache = {key:season+'/'+id,at:Date.now(),data:Promise.resolve(data)};
    const cards = data.items
      .map((item) => {
        const b = boosters[item.kind];
        return (
          '<section class="supply-crate"><h3>' +
          b.name +
          '</h3><p>' +
          b.effect + '</p>' + (item.kind === 'tools' ? toolsForecast(s.me,city,s.season.now) :
            item.kind === 'food' ? '<p>Еда в амбаре · '+fmt(city.food)+' → '+fmt(city.food+8)+'</p>' :
            item.kind === 'citizens' && city.pop < 5 ? '<p>Население · '+city.pop+' → '+(city.pop+1)+'</p>' : '') +
          '<small>Резерв сезона: ' +
          item.local +
          ' · Ежедневные: ' +
          item.shared +
          '</small>' +
          (item.blocked
            ? '<p class="supply-blocked">' + esc(item.blocked) + '</p>'
            : button(
                item.source === 'season' ? 'Применить из резерва' : 'Применить ежедневный',
                'order',
                { action: 'supply', id, kind: item.kind, source: item.source, project:item.kind === 'tools' ? city.queue[0] : undefined, expected:item.kind === 'tools' ? city.queue : undefined },
                'primary'
              )) +
          '</section>'
        );
      })
      .join('');
    const claims = (data.ready || []).map(id => {
      const task = supplyTasks.find(v => v.id === id);
      return '<div class="charter-option"><div><strong>' + esc(task.title) + '</strong><p>' +
        esc(boosters[task.kind].name) + '</p></div>' + button('Забрать', 'claimSupply', {id:city.k, task:id, season}) + '</div>';
    }).join('');
    $('sheet-body').innerHTML =
      back + reservePanel(data.assistance,id) + (city.outfits ? button('Снарядить экспедицию', 'outfit', {id}, 'council-next') : '') +
      (claims ? '<section><h3>Награды за задания</h3>' + claims + '</section>' : '') +
      '<p>Резерв этой лиги расходуется первым. Из общего ежедневного запаса можно применить одно усиление в сутки на обе лиги.</p>' +
      '<div class="city-supplies">' +
      cards +
      '</div><div class="supply-links">' +
      button('Обновить запасы', 'supplies', { id }) +
      '<a class="atlas-action" href="/?league=' +
      encodeURIComponent(worldId) +
      '#boosters">К заданиям и наградам</a></div>';
  } catch (e) {
    if (current())
      $('sheet-body').innerHTML =
        back + '<p role="status">' + esc(e.message) + '</p>' + button('Повторить', 'supplies', { id });
  }
}
$('city-supply').onclick = () => cityStores(modalId);

async function send(body, cue = orderCue(body)) {
  if (pending || !s) return;
  if (mentoring() && !acceptsStoryOrder(fjordState(saved.w,saved.story),body)) { mentor.warn(); return; }
  pending = true;
  beginSoundAction();
  const issuedCue = body.action === 'queue' && Object.hasOwn(R.units, body.name) ? 'muster' : cue;
  const submittedTarget = target;
  const cityOrder = body.action === 'queue' && mapProduction?.city === body.id ? mapProduction : null;
  ++pollToken;
  refreshing = false;
  const input = { ...body, request: requestId(), season: s.season.number, radius: viewRadius(), center };
  try {
    if (practice) {
      advancePractice();
      command(saved.w, saved.w.houses[saved.w.members.practice - 1], body);
      savePractice();
      s = practiceView();
    } else {
      try {
        s = await api('order', 'POST', input);
      } catch (e) {
        if (!(e instanceof TypeError)) throw e;
        s = await api('order', 'POST', input);
      }
    }
    sound(issuedCue);
    if (cityOrder && mapProduction === cityOrder) cityOrder.receipt = body.name;
    receivedAt = performance.now();
    trackVisit();
    citySupplyCache = null;
    if (body.action === 'queue' && cityHasProduction() && buildView?.city === body.id && buildView.name === body.name)
      buildView.name = null;
    if (body.action === 'queueTask' && target === submittedTarget) {
      target = preview = null;
      ++previewToken;
    }
    if (body.action === 'join' || body.action === 'reland') {
      if (body.action === 'reland') {
        dlg.close();
        target = preview = null;
      }
      const u = s.me.units[0];
      selected = u.k;
      unit = u.id;
      chart.go(u.k);
    }
    if (['promote','upgrade'].includes(body.action) && modal === 'promotions' && dlg.open) dlg.close();
    if (body.action === 'retreat') {
      selected = s.me.units.find((v) => v.id === body.id).k;
      chart.go(selected);
    }
    if (body.action === 'found') {
      unit = null;
      selected = s.me.cities.at(-1).k;
      chart.go(selected);
    }
    if (!s.me.units.some((u) => u.id === unit)) unit = null;
    if (mentoring() && dlg.open && ['researchPlan','research','focus','queue'].includes(body.action)) dlg.close();
    render(true);
    if (body.action === 'found' && s.me.cities.at(-1)?.outfits) open('outfit', selected);
    else if (body.action==='found' && s.me.cities.length===1 && s.me.reserve && !s.me.reserve.plan)
      await cityStores(selected);
    if (body.action === 'pioneers') {
      const recruit = s.me.units.find(u => u.id === s.me.pioneerId);
      if (dlg.open) dlg.close();
      if (recruit) fly(recruit.k,recruit.id);
    }
    if (body.action === 'outfit') {
      const recruit = s.me.units.find((u) => u.id === s.me.expeditionUnit);
      if (!recruit) return;
      dlg.close();
      fly(recruit.k, recruit.id);
      if (!mentoring()) beginTask(recruit, true);
    }
    if (['reserve','supply'].includes(body.action) && modal === 'supplies' && modalId === body.id && dlg.open) await cityStores(body.id);
    if (!cityOrder || mapProduction !== cityOrder) toast(
      body.action === 'pioneers' ? 'Столица получила 12 производства. Отведи поселенца минимум на четыре перехода от других городов.' : body.action === 'queueTask' ? 'Поручение принято' : body.action === 'outfit' ? titleOf(body.name) + ' готов к приказам'
        : body.action === 'supply' ? 'Город получил усиление «' + boosters[body.kind].name + '»'
        : body.action === 'found'
        ? 'Город основан'
        : body.action === 'join'
          ? 'Ваш дом вступил в сезон'
          : 'Приказ принят'
    );
  } catch (e) {
    sound('error');
    await refresh();
    if (['reserve','supply'].includes(body.action) && modal === 'supplies' && modalId === body.id && dlg.open) await cityStores(body.id);
    toast(e.message);
  } finally {
    pending = false;
  }
}
const councilSections = new Map([
  ['menu', 'Совет дома'], ['empire', 'Держава'], ['governors', 'Города'], ['science', 'Наука'],
  ['policy', 'Институты'], ['faith', 'Религия'], ['ranking', 'Рейтинг'],
  ['book', 'Энциклопедия'], ['settings', 'Настройки']
]);
const councilNav = $('council-nav');
const sectionSelect = $('council-section');
const publicSections = new Set(['menu', 'ranking', 'book', 'settings']);
let councilHasHouse;
function setCouncilMembership(hasHouse) {
  if (councilHasHouse === hasHouse) return;
  councilHasHouse = hasHouse;
  const list = councilNav.firstElementChild;
  list.replaceChildren();
  sectionSelect.replaceChildren();
  for (const [view,label] of councilSections) {
    if (!hasHouse && !publicSections.has(view)) continue;
    const link = document.createElement('button');
    link.type = 'button';
    link.textContent = label;
    link.dataset.act = view;
    link.dataset.args = '{}';
    list.append(link);
    sectionSelect.add(new Option(label, view));
  }
}
sectionSelect.onchange = () => open(sectionSelect.value);

let researchScroll = null;
function sheet(kind, title, kicker, html) {
  const entering = !dlg.open || modal !== kind;
  if (entering && modal === 'science' && dlg.open && !councilNav.hidden) {
    const tree = dlg.querySelector('.tree-scroll');
    if (tree) researchScroll = [tree.scrollLeft, tree.scrollTop];
  }
  modal = kind;
  $('city-supply').hidden = !(kind === 'city' && hasCitySupplies());
  dlg.dataset.view = kind;
  const showSections = councilSections.has(kind) && !review;
  councilNav.hidden = !showSections;
  if (showSections) {
    setCouncilMembership(Boolean(s?.me));
    sectionSelect.value = kind;
    for (const link of councilNav.firstElementChild.children) {
      if (link.dataset.act === kind) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  dlg.classList.toggle(
    'game-screen',
    ['city', 'science', 'policy', 'faith', 'empire', 'diplo', 'book', 'ranking'].includes(kind)
  );
  $('sheet-title').textContent = title;
  $('sheet-kicker').textContent = kicker;
  // Preserve the live renderer controls and handlers across council tab changes.
  if (displayPanel.parentNode !== displayHome) displayHome.append(displayPanel);
  $('sheet-body').innerHTML = html;
  $('sheet-feedback').hidden = true;
  if (!dlg.open) dlg.showModal();
  updateGuide();
  if (entering) { dlg.scrollTop = 0; $('sheet-body').scrollTop = 0; }
}
const localHour = new Intl.DateTimeFormat('ru', {hour:'2-digit',minute:'2-digit'});
const localDay = new Intl.DateTimeFormat('ru', {day:'numeric',month:'short'});
function clockLabel(at) {
  const date = new Date(wallDate(at)), today = new Date();
  return (date.toDateString() !== today.toDateString() ? localDay.format(date)+' ' : '') + 'в ' + localHour.format(date);
}
function deadlineLabel(at, now) {
  if (at > s.season.end) return 'после конца сезона';
  return marchTime(at - now, gameSpeed()) + ' · ' + clockLabel(at);
}
function updateCombatTimers() {
  if (!s || document.hidden) return;
  const now = practice ? simNow() : Math.min(s.season.end, s.season.now + (performance.now() - receivedAt) * gameSpeed());
  let needsState = false;
  for (const el of document.querySelectorAll('time[data-arrival]')) {
    const at = el.dataset.delay === undefined ? Number(el.dataset.arrival) :
      Math.max(now,Number(el.dataset.depart)) + Number(el.dataset.delay);
    const label = el.hasAttribute('data-march-clock') && at <= s.season.end ? clockLabel(at) : deadlineLabel(at, now);
    if (el.textContent !== label) el.textContent = label;
  }
  chart.tickMarches(now);
  if (s.me?.units.some((u) => (u.itinerary || u.autoExplore) && u.due > s.season.now && u.due <= now)) needsState = true;
  for (const el of document.querySelectorAll('.combat-meter[data-end]')) {
    const start = Number(el.dataset.start),
      end = Number(el.dataset.end);
    const seconds = Math.max(0, Math.ceil((end - now) / (1000 * gameSpeed())));
    el.querySelector('progress').value = Math.max(0, Math.min(1, (now - start) / (end - start)));
    const label = seconds ? deadlineLabel(end, now) : el.dataset.done;
    const output = el.querySelector('output');
    if (output.textContent !== label) output.textContent = label;
    if (end <= now && end > s.season.now) needsState = true;
  }
  if (needsState && !refreshing && !pending && performance.now() - lastTimerSync > 2000) {
    lastTimerSync = performance.now();
    refresh();
  }
}
function drawFronts(id) {
  const h = s.me,
    c = h.fronts.find((f) => f.k === id) || h.fronts[0];
  if (!c) {
    sheet('fronts', 'Осада завершена', 'Военный совет', '<p>Активных осад нет.</p>');
    return;
  }
  modalId = c.k;
  const g = c.siege,
    defending = c.owner === h.seat;
  const actions = h.units
    .filter(
      (u) =>
        !u.due &&
        !u.combat &&
        distance(u.k, c.k) <=
          (R.units[u.type].range || 2) + (u.promotions.includes('Extended Range') ? 1 : 0)
    )
    .map((u) => {
      if (defending) return button(titleOf(u.type), 'unit', { id: u.id });
      const ranged = R.units[u.type].rangedStrength;
      if (
        ranged &&
        c.hp === 1 &&
        !chart.data
          .get(c.k)
          ?.units?.some((v) => v.owner === c.owner && !['Worker', 'Caravan', 'Settler'].includes(v.type))
      )
        return '';
      if (ranged && u.reloadUntil > s.season.now)
        return combatTimer(
          titleOf(u.type) + ' · перезарядка',
          u.reloadStart,
          u.reloadUntil,
          'Готов к залпу'
        );
      if (!ranged && (!R.units[u.type].strength || distance(u.k, c.k) !== 1)) return '';
      return button(
        (ranged ? 'Обстрел' : s.season.now < g.ready ? 'Готовить штурм' : 'Штурм') +
          ' · ' +
          titleOf(u.type),
        'frontOrder',
        {
          kind: ranged ? 'shot' : 'move',
          id: u.id,
          k: c.k
        }
      );
    })
    .join('');
  const orders = h.units
    .filter(
      (u) =>
        u.assault?.k === c.k ||
        (u.job === 'shot' && u.aim === c.k) ||
        (u.combat?.attacking && u.combat.k === c.k)
    )
    .map(
      (u) =>
        row(titleOf(u.type), u.assault?.waiting ? 'Готовит штурм' : 'Ведёт атаку') +
        button('К отряду', 'unit', { id: u.id })
    )
    .join('');
  const ownCity = h.cities.find((city) => city.k === c.k);
  const bombard =
    defending && ownCity?.lastShot <= s.season.now
      ? s.tiles
          .filter((t) => t.v && distance(t.k, c.k) <= 2 && t.units?.some((u) => u.owner === g.attacker))
          .map((t) =>
            button('Обстрел гарнизона · ' + col(t.k) + ' / ' + latitude(t.k), 'frontBombard', {
              id: c.k,
              k: t.k
            })
          )
          .join('')
      : '';
  const links =
    h.fronts.length < 2 ? '' : h.fronts.map((f) => button(f.name, 'front', { k: f.k })).join('');
  sheet(
    'fronts',
    c.name,
    defending ? 'Оборона города' : 'Осада города',
    '<div class="front-report">' +
      links +
      row('Осаждает', 'Дом №' + g.attacker) +
      row('Сила обороны города', fmt(c.defense)) +
      wallMeter(c) +
      (ownCity?.lastShot > s.season.now
        ? combatTimer('Обстрел гарнизона', ownCity.lastShot - HOUR, ownCity.lastShot, 'Готов к залпу')
        : '') +
      combatTimer('До штурма', g.start, g.ready, 'Штурм открыт') +
      '<p>' +
      (defending
        ? 'Отбейте все отряды ближнего боя осаждающего дома на соседних землях, чтобы снять осаду.'
        : 'Удерживайте ближний отряд у стен. После подготовки он сможет занять город с проломленными стенами.') +
      '</p><div class="front-actions">' +
      orders +
      bombard +
      actions +
      (defending ? button('К гарнизону', 'frontCity', { k: c.k }) : '') +
      '</div>' +
      (practice && ['siege', 'defense'].includes(scenario)
        ? button(defending ? 'Учебная осада' : 'Учебная оборона', 'training', {
            scenario: defending ? 'siege' : 'defense'
          })
        : '') +
      '</div>'
  );
  updateCombatTimers();
}
async function open(kind, id = null) {
  const previousCity = modal === 'city' && dlg.open ? modalId : null;
  modalId = id;
  const h = s?.me;
  if (kind === 'freight' && h) {
    const u = h.units.find((v) => v.id === id);
    if (!u) return;
    const source = h.cities.find((c) => c.k === u.k);
    if (!source) {
      toast('Сначала приведите караван в центр своего города.');
      return;
    }
    const markets = s.tiles.filter((t) => t.c?.owner === 0 || t.townSite);
    const opts = new Map(
      markets.map((t) => [t.k, 'Вольный рынок · ' + (t.c?.name || (t.remembered?.name || position(t.k)) + ' (вне обзора)')])
    );
    if (s.tradeLesson) opts.set(s.tradeLesson.market, 'Вольный рынок · учебный заказ');
    for (const c of h.cities) if (c.k !== u.k) opts.set(c.k, 'Свой город · ' + c.name);
    for (const r of Object.values(h.relations)) {
      const d = r.shipment;
      if (d?.seller === h.seat && d.receiving)
        opts.set(d.receiving.k, 'Покупатель · ' + d.receiving.name);
    }
    for (const t of s.tiles)
      if (
        t.c?.owner &&
        t.c.owner !== h.seat &&
        Object.values(h.relations).some(
          (r) => r.shipment?.seller === h.seat && r.shipment.buyer === t.c.owner
        )
      )
        opts.set(t.k, 'Покупатель · ' + t.c.name);
    const guards = h.units.filter(
      (g) =>
        g.k === u.k &&
        !g.duty && !g.due &&
        !g.combat &&
        !g.escortFor &&
        R.units[g.type].strength > 0 &&
        R.types[R.units[g.type].unitType]?.movementType === 'Land'
    );
    sheet(
      'freight',
      'Отправить груз',
      source.name,
      row('Запас пищи в городе', fmt(source.food)) +
        '<label for="freight-goal">Куда доставить</label><select id="freight-goal">' +
        [...opts].map(([k, label]) => '<option value="' + k + '">' + esc(label) + '</option>').join('') +
        '<option value="-1">Указать известный город на карте</option></select>' +
        '<label for="freight-guard">Сопровождение</label><select id="freight-guard"><option value="0">Без охраны</option>' +
        guards
          .map(
            (g) => '<option value="' + g.id + '">' + esc(titleOf(g.type)) + ' · ' + g.hp + ' ОЗ</option>'
          )
          .join('') +
        '</select>' +
        '<p>Свой город получит 8 пищи. Вольный рынок заплатит за зерно. Другому дому можно доставить ресурс по принятой сделке.</p>' +
        button('Быстрый путь', 'freightPlan', { id, policy: 'caravan' }, 'primary wide') +
        button('Обойти транзитные пошлины', 'freightPlan', { id, policy: 'freeCaravan' }, 'wide')
    );
    return;
  }
  if (kind === 'menu') {
    if (review) { review = null; render(); }
    updateReviewButton(null);
    const decisions = h && !h.defeated ? houseDecisions(h) : [];
    const expanded = dlg.open && modal === 'menu'
      ? [...dlg.querySelectorAll('details')].map(el => el.open) : [];
    sheet('menu', 'Совет дома', 'Асгард', councilMenu(s, practice, scenario, decisions, visits.missed));
    dlg.querySelectorAll('details').forEach((el, i) => { el.open = Boolean(expanded[i]); });
    return;
  }
  if (kind === 'settings') {
    sheet(kind, 'Настройки', 'На этом устройстве', settingsPanel() +
      '<div class="settings-actions">' + button('В Совет дома', 'menu', {}, 'atlas-action action-back') +
      button('К карте', 'resumeMap') + '</div>');
    if (displayReady) {
      const flatOptions = dlg.querySelector('[data-detailed-graphics]').closest('fieldset');
      flatOptions.querySelector('legend').textContent = 'Классическая карта · 2D';
      flatOptions.before(displayPanel);
      $('display-mode').focus({ preventScroll: true });
    } else dlg.querySelector('[data-detailed-graphics]').focus({ preventScroll: true });
    return;
  }
  if (kind === 'governors' && h) {
    sheet(kind, 'Города и наместники', h.name, governorRoster(h, urgentOnly));
    return;
  }
  if (['governor', 'outfit'].includes(kind) && h) {
    const c = h.cities.find(v => v.k === id);
    if (!c) return open('menu');
    if (kind === 'governor') sheet(kind, c.name, 'Наместник', governorDesk(h, c));
    else sheet(kind, 'Снарядить экспедицию', c.name, expeditionDesk(c,
      left((Math.min(h.joined + expeditionWindow, s.season.end) - s.season.now) / gameSpeed())));
    return;
  }
  if (kind === 'taskDesk' && h) {
    if (target) { target = preview = null; ++previewToken; render(); }
    const u = h.units.find(v=>v.id===id);
    if (!u || u.combat || u.assault || u.trip) { dlg.close(); return; }
    sheet(kind,'План поручений',titleOf(u.type),taskDesk(u,s.season.now) +
      (h.expeditionUnit === u.id && !u.due ? button('Показать, с чего начать','firstHelp',{id:u.id}) : ''));
    updateCombatTimers();
    return;
  }
  if (kind === 'events' && h) {
    const decisions = s.season.finished || h.defeated ? [] : houseDecisions(h);
    const agenda = decisions.length ? '<section class="field-agenda"><h3>Требуют решения · ' + decisions.length + '</h3>' +
      decisions.map(d => button(d.text, 'agendaItem', {key:d.key})).join('') + '</section>' : '';
    const logs = h.log.map(n => '<div class="entry">' + esc(n) + '</div>').join('');
    sheet(
      'events',
      'Уведомления',
      h.name,
      returnReport(visits.missed) + agenda + (logs ? '<details class="field-log"><summary>Хроника дома</summary>' + logs + '</details>' : '') || '<p>Новых событий нет.</p>'
    );
    return;
  }
  if (kind === 'minorDiplomacy' && h) {
    const t = s.tiles.find(v => v.k === id && v.v && v.c?.owner === 0);
    if (!t) return dlg.close();
    return sheet(kind,t.c.name,'Дипломатия',minorDiplomacy(h,t,wallDate));
  }
  if (kind === 'promotions' && h) {
    const u = h.units.find(v => v.id === id);
    if (!u || u.due || u.combat) return dlg.close();
    const next = R.units[R.units[u.type].upgradesTo];
    let equipment = '';
    if (next && (!next.requiredTech || h.tech.includes(next.requiredTech))) {
      const price = Math.max(10,2*(next.cost-R.units[u.type].cost));
      const reasons = [h.gold < price && 'Недостаточно золота',
        !h.cities.some(c => c.land.includes(u.k)) && s.tiles.find(t => t.k === u.k)?.owner !== h.seat && 'Нужна своя территория',
        next.requiredResource && !(h.stock?.[next.requiredResource] > 0) && 'Нужен ресурс · ' + titleOf(next.requiredResource)].filter(Boolean);
      equipment = '<section><h3>'+esc(next.ru)+'</h3>'+row('Сила',R.units[u.type].strength+' → '+next.strength) +
        (next.rangedStrength ? row('Обстрел',next.rangedStrength) : '') + row('Перевооружение',price+' золота') +
        (reasons.length ? '<small>'+esc(reasons.join(' · '))+'</small>' : button('Перевооружить','order',{action:'upgrade',id})) + '</section>';
    }
    if (!u.promotionsAvailable.length && !equipment) return dlg.close();
    return sheet(kind,'Улучшить отряд',titleOf(u.type) + ' · ' + fmt(u.xp) + ' опыта',
      '<div class="promotion-options">' + u.promotionsAvailable.map(name =>
        '<section><h3>' + esc(titleOf(name)) + '</h3><p>' +
        (R.promotions[name].notes || []).map(esc).join(' · ') + '</p>' +
        button('Выбрать · 10 опыта','order',{action:'promote',id,name}) + '</section>').join('') + equipment + '</div>');
  }
  if (kind === 'tile' && h) {
    const k = id ?? selected;
    const t = s.tiles.find(v => v.k === k) || h.cities.flatMap(c => c.remotePlots || []).find(v => v.k === k);
    sheet(
      'tile',
      t?.c?.name || t?.remembered?.name || titleOf(t?.g || 'Земля'),
      position(k),
      tilePanel(h, t, wallDate)
    );
    return;
  }
  if (kind === 'ranking') {
    const token = ++rankToken;
    sheet(
      kind,
      'Рейтинг домов',
      rankSeason ? 'Архив сезона' : 'Мировой сезон',
      '<p>Загрузка таблицы…</p>'
    );
    try {
      const result = practice
        ? { rows: ranks(saved.w), page: 1, pages: 1, season: s.season }
        : await api('ranking?page=' + rankPage + '&season=' + rankSeason);
      if (token !== rankToken || modal !== kind || !dlg.open) return;
      result.rows.forEach((r) => houseNames.set(r.seat, r.name));
      if (mentoring() && fjordState(saved.w,saved.story).step === 'ranking') { saved.story.standings = true; savePractice(); }
      updateGuide();
      const n = result.season.number;
      $('sheet-body').innerHTML =
        row('Сезон ' + n, result.final ? 'Завершён · итог' : dates(result.season.realEnd ?? result.season.end)) +
        (result.final && result.winners?.length
          ? row(
              result.winners.length === 1 ? 'Победитель' : 'Первое место делят',
              result.winners
                .slice(0, 4)
                .map((r) => r.name)
                .join(', ') + (result.winners.length > 4 ? ' и ещё ' + (result.winners.length - 4) : '')
            )
          : '') +
        '<table class="table"><thead><tr><th>Место</th><th>Дом</th><th>Очки</th></tr></thead><tbody>' +
        result.rows
          .map(
            (v) =>
              '<tr><td>' +
              v.rank +
              '</td><td>' +
              (h && v.seat !== h.seat && !result.final
                ? button(v.name, 'diplo', { id: v.seat })
                : esc(v.name)) +
              '</td><td>' +
              v.total +
              '</td></tr>'
          )
          .join('') +
        '</tbody></table>' +
        (!result.rows.length ? '<p>Пока никто не вступил.</p>' : '') +
        '<div class="line-buttons">' +
        (result.page > 1 ? button('←', 'page', { n: result.page - 1 }) : '') +
        row('Страница', result.page + ' / ' + result.pages) +
        (result.page < result.pages ? button('→', 'page', { n: result.page + 1 }) : '') +
        '</div>' +
        (n > 1 ? button('Сезон ' + (n - 1), 'archive', { n: n - 1 }) : '') +
        (rankSeason ? button('Действующий сезон', 'archive', { n: 0 }) : '');
    } catch (e) {
      if (token !== rankToken || modal !== kind || !dlg.open) return;
      $('sheet-body').innerHTML = '<p role="status">' + esc(e.message) + '</p>' +
        button('Повторить загрузку', 'ranking');
    }
    return;
  }
  if (kind === 'book') {
    sheet('book', 'Энциклопедия', 'Справочник Асгарда', codexLayout());
    const search = $('index-search'),
      section = $('index-section');
    search.value = bookQuery;
    section.value = bookType;
    search.oninput = () => {
      bookQuery = search.value;
      filterBook();
    };
    search.onkeydown = (e) => {
      if (e.key === 'Enter') $('index-results').querySelector('[data-act="article"]')?.click();
    };
    section.onchange = () => {
      bookType = section.value;
      filterBook();
    };
    $('clear-search').onclick = () => {
      search.value = bookQuery = '';
      filterBook();
      search.focus();
    };
    $('book-back').onclick = () => {
      dlg.classList.remove('reading-article');
      (bookListOrigin?.isConnected ? bookListOrigin : section).focus({ preventScroll: true });
    };
    filterBook();
    if (matchMedia('(pointer:fine)').matches) search.focus();
    return;
  }
  if (!h) {
    toast('Сначала войдите в сезон или откройте тренировку');
    return;
  }
  if (kind === 'production' || kind === 'city') {
    const c = h.cities.find((c) => c.k === id);
    if (!c) {
      dlg.close();
      return;
    }
    if (previousCity !== c.k || cityPlot === null || distance(cityPlot, c.k) > 3) {
      cityPlot = c.k;
      cityTab = 'land';
    }
    if (kind === 'production') cityTab = 'queue';
    if (wideCity.matches || cityTab === 'queue') return showProduction(c);
    sheet('city', c.name, 'Управление городом', cityScreen(s, c, cityPlot, cityTab));
    updateCombatTimers();
    return;
  }
  if (kind === 'science') {
    const old = dlg.open && modal === kind ? document.querySelector('.tree-scroll') : null;
    const pos = old ? [old.scrollLeft, old.scrollTop] : dlg.open && !id ? researchScroll : null;
    if (!old && !pos) techChoice = R.tech[id] ? id : h.target || h.research[0] || h.tech.at(-1);
    sheet(kind, 'Древо технологий', 'Наука · ' + fmt(h.science), scienceScreen(h, techChoice, s.season.now));
    navigateResearch(dlg.querySelector('.tree-scroll'));
    drawTechLinks($('tech-links'), h);
    if (pos) document.querySelector('.tree-scroll').scrollTo(...pos);
    else
      document
        .querySelector('.tree-node.selected')
        ?.scrollIntoView({ block: 'nearest', inline: 'center' });
    return;
  }
  if (kind === 'policy') {
    sheet(kind, 'Общественные институты', 'Культура · ' + fmt(h.culture), institutions(h, policyChoice));
    drawPolicyLinks();
    return;
  }
  if (kind === 'faith') {
    const form = dlg.open && modal === 'faith' ? Object.fromEntries(
      [...dlg.querySelectorAll('input,select')].map(el => [el.id,el.value])) : {};
    const selectBelief = (id,label,names) => '<label for="'+id+'">'+label+'</label><select id="'+id+'">' +
      names.map(n => '<option value="'+esc(n)+'">'+esc(titleOf(n))+'</option>').join('') +
      '</select><div id="'+id+'-effect" class="belief-effect">'+beliefEffect(names[0])+'</div>';
    const religion = h.creed || h.plannedReligion;
    let body = policyPanel(h,beliefChoice);
    if (religion) {
      body += group(h.creed ? religion.name : 'В очереди · '+religion.name,
        row('Священный город',h.cities.find(c=>c.k===religion.holy)?.name || 'Город утрачен') +
        row('Основатель',titleOf(religion.founder)) + beliefEffect(religion.founder) +
        row('Последователи',titleOf(religion.follower)) + beliefEffect(religion.follower) +
        (h.plannedReligion ? row('Вера для основания',fmt(h.faith)+' / 100') +
          button('Отменить основание','order',{action:'cancelReligion'}) : ''));
      if (h.creed || h.councilPlans) {
        const name = h.creed?.enhancer || h.plannedEnhancer;
        body += group('Усиление религии', name ? row(h.plannedEnhancer ? 'В очереди · 150 веры' : 'Принято',titleOf(name)) +
          beliefEffect(name) + (h.plannedEnhancer ? button('Отменить усиление','order',{action:'cancelEnhancer'}) : '') :
          selectBelief('enhancer','Верование',enhancers) +
          button(h.councilPlans && (!h.creed || h.faith < 150) ? 'В очередь · 150 веры' : 'Усилить · 150 веры','enhance'));
      }
    } else if ((h.religion || h.plannedPantheon) && h.cities.length) {
      body += group('Основать религию','<label for="faith-name">Название веры</label><input id="faith-name" maxlength="32">' +
        selectBelief('founder','Верование основателя',founders) + selectBelief('follower','Верование последователей',followers) +
        button(h.canPlanReligion && (!h.religion || h.faith < 100) ? 'В очередь · 100 веры' : 'Основать · 100 веры','religion',{id:h.cities[0].k},'primary'));
    }
    sheet(kind,'Религия','Вера · '+fmt(h.faith),body);
    const pantheon = $('pantheon-select');
    if (pantheon) pantheon.onchange = () => {
      beliefChoice = pantheon.value;
      open('faith');
      $('pantheon-select')?.focus({preventScroll: true});
    };
    if ($('faith-name') && form['faith-name'] !== undefined) $('faith-name').value = form['faith-name'];
    for (const select of dlg.querySelectorAll('#founder,#follower,#enhancer')) {
      if (form[select.id]) select.value = form[select.id];
      select.onchange = () => $(select.id+'-effect').innerHTML = beliefEffect(select.value);
      select.onchange();
    }
  }
  else if (kind === 'empire')
    sheet(
      'empire',
      'Обзор державы',
      h.name + ' · ' + titleOf(h.nation),
      empireScreen(h, empireTab, practice)
    );
  else if (kind === 'diplo') {
    const name = s.contactHouses?.[id] || houseNames.get(id) || 'Дом №' + id;
    sheet('diplo', name, 'Дипломатия', diplomacyScreen(h, id, name, diplomacyTab, tradeGood, wallDate));
  }
}
document.addEventListener('change', event => {
  if (event.target.id !== 'study-jump') return;
  techChoice = event.target.value;
  open('science');
  dlg.querySelector('.tree-node.selected')?.scrollIntoView({block:'nearest',inline:'center'});
  $('study-jump')?.focus({preventScroll:true});
});
function filterBook() {
  bookLimit = 60;
  bookMatches = findArticles(bookQuery, bookType);
  dlg.classList.remove('reading-article');
  $('clear-search').hidden = !bookQuery;
  $('index-results').scrollTop = 0;
  $('index-count').textContent = 'Найдено статей · ' + bookMatches.length;
  showBookList();
  const first = bookMatches[0];
  if (first) readArticle(first.type, first.d.name, false);
  else {
    bookEntry = null;
    $('article').replaceChildren();
  }
}
function showBookList() {
  $('book-entries').innerHTML = bookMatches.length
    ? articleList(bookMatches, bookLimit)
    : '<p class="book-empty">Совпадений нет. Попробуйте другое название или выберите «Все разделы».</p>';
}
function readArticle(type, name, reading = true) {
  bookEntry = { type, name };
  const current = $('index-results').querySelector('[aria-current]');
  current?.removeAttribute('aria-current');
  const selected = [...$('index-results').querySelectorAll('[data-act="article"]')].find(
    (b) => b.dataset.args === JSON.stringify(bookEntry)
  );
  selected?.setAttribute('aria-current', 'true');
  const era = s?.eras?.[s.me?.seat] ?? 0;
  $('article').innerHTML = articleText(type, name, era);
  const selector = $('article-era');
  if (selector)
    selector.onchange = () => {
      $('article').querySelector('.article-title').dataset.artEra = selector.value;
    };
  $('article').scrollTop = 0;
  dlg.classList.toggle('reading-article', reading);
  if (reading) $('article').focus({ preventScroll: true });
}
function updateReviewButton(next) {
  const button = $('review-next');
  button.hidden = !review;
  if (review) {
    button.textContent = next ? 'К следующему →' : 'Завершить обход';
    $('review-reason').textContent = review.text;
  }
  $('review-bar').hidden = !review;
}
function nextOrder(key) {
  if (!s?.me || s.me.defeated || s.season.finished) return;
  const list = houseDecisions(s.me);
  const d = key ? list.find(item => item.key === key) : list.find(item => !review?.visited.has(item.key));
  if (key && !d) { open('events'); toast('Дело уже решено'); return; }
  if (!d) {
    review = null;
    if (dlg.open) dlg.close();
    render();
    return open('menu');
  }
  rememberField();
  review ??= { visited:new Set() };
  review.visited.add(d.key);
  review.current = d.key;
  review.text = d.text;
  if (dlg.open) dlg.close();
  target = preview = null;
  ++previewToken;
  render();
  if (d.kind === 'front') { fly(d.id); return drawFronts(d.id); }
  if (d.kind === 'outfit' || d.kind === 'city') {
    fly(d.id);
    open(d.kind, d.id);
    return;
  }
  if (d.kind === 'threat') {
    const threat = s.me.cities.find(c => c.k === d.id)?.threat;
    return fly(threat?.k ?? d.id, null, true);
  }
  if (['taskDesk', 'settler', 'unit'].includes(d.kind)) {
    const u = s.me.units.find(v => v.id === d.id);
    fly(u.k, u.id);
    if (d.kind === 'taskDesk') open('taskDesk', u.id);
    if (d.kind === 'settler') openFound(u.id);
    return;
  }
  open(d.kind);
}
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const a = JSON.parse(el.dataset.args),
    kind = el.dataset.act;
  if (kind === 'firstHelp') {
    const actor = s.me.units.find((u) => u.id === a.id);
    if (actor) {
      dlg.close();
      fly(actor.k, actor.id);
      beginTask(actor, true);
    }
    return;
  }
  if (kind === 'readDispatches') {
    const view = modal === 'events' ? 'events' : 'menu';
    visits.missed = [];
    storeVisit();
    render();
    return open(view);
  }
  if (kind === 'cityQueue') {
    const city = s.me.cities.find(c => c.k === a.id);
    if (!city) return open('governors');
    if (mentoring() || s.season.finished || s.me.defeated) return open('city', city.k);
    const from = { section: modal === 'governors' ? 'governors' : 'empire', scroll: $('sheet-body').scrollTop };
    dlg.close();
    openMapProduction(city, from);
    return;
  }
  if (kind === 'agendaItem') return nextOrder(a.key);
  if (kind === 'visitDispatch') {
    if (!valid(a.k)) return;
    rememberField();
    const u = s.me.units.find((v) => v.id === a.unit && v.k === a.k);
    dlg.close();
    fly(a.k, u?.id ?? null, !u);
    if (a.kind === 'research') return open('science');
    if (a.kind === 'build' && s.me.cities.some((c) => c.k === a.k)) return open('city', a.k);
    if (a.kind === 'siege' && s.me.fronts.some((c) => c.k === a.k)) return drawFronts(a.k);
    return;
  }
  if (kind === 'cityDecision') {
    const c = s.me.cities.find((city) => city.k === a.id);
    if (!c) return open('governors');
    dlg.close();
    if (!c.siege && c.threat) return fly(c.threat.k, null, true);
    fly(c.k);
    if (c.siege) return drawFronts(c.k);
    if (c.outfits?.length && !c.governor && !c.queue.length) return open('outfit', c.k);
    return open('city', c.k);
  }
  if (kind === 'attention') {
    urgentOnly = a.only;
    return open('governors');
  }
  if (kind === 'chooseTask' && target?.kind === 'task' && preview?.choices[a.i]) {
    preview.choice = a.i;
    render();
    revealActions($('target-panel').querySelector('footer'));
    if (e.detail === 0) $('target-panel').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }
  if (kind === 'firstChoices' && target?.guided) {
    preview = null;
    ++previewToken;
    render();
    return;
  }
  if (kind === 'pickTaskHex' && target?.kind === 'task') return destination(a.k);
  if (kind === 'issueTask' && target?.id === a.id && preview?.k === a.k) {
    if (pending) return;
    return send({ ...a, action: 'queueTask' });
  }
  if (kind === 'exitHex' && target?.kind === 'retreat') return destination(a.k);
  if (kind === 'fieldPoint' && target) return destination(a.k);
  if (kind === 'showWaypoint') return chart.go(a.k);
  if (kind === 'front') return drawFronts(a.k);
  if (kind === 'frontCity') {
    dlg.close();
    fly(a.k);
    return;
  }
  if (kind === 'frontBombard') {
    dlg.close();
    fly(a.id);
    target = { kind: 'bombard', id: a.id };
    return destination(a.k);
  }
  if (kind === 'frontOrder') {
    dlg.close();
    const u = s.me.units.find((v) => v.id === a.id);
    if (!u) return;
    fly(u.k, u.id);
    target = { kind: a.kind, id: u.id };
    return destination(a.k);
  }
  if (kind === 'reland') {
    sheet(
      'reland',
      'Вторая высадка',
      'Один раз за сезон',
      '<p>Счёт будет сброшен до нуля. Поселенец и воин высадятся на другом берегу. Следующий разгром завершит сезон для вашего дома.</p>' +
        button('Высадиться с нулём очков', 'order', { action: 'reland' }, 'primary wide')
    );
    return;
  }
  if (kind === 'resumeMap') return dlg.close();
  if (kind === 'councilNext') { review = null; return nextOrder(); }
  if (guidedLanding && (kind === 'hall' || kind === 'mode')) {
    $('guide-exit').click();
    return;
  }
  if (kind === 'hall') {
    location.assign(document.documentElement.dataset.training || location.protocol === 'file:' ? 'https://asgardmmo.online/' : '/');
    return;
  }
  if (kind === 'mode') {
    location.assign(
      location.protocol === 'file:' || document.documentElement.dataset.training
        ? 'https://asgardmmo.online/'
        : practice
          ? '/'
          : '/?training=1'
    );
    return;
  }
  if (kind === 'stageWaypoint' && preview && target?.kind === 'move') {
    (target.legs ??= []).push(preview);
    preview = null;
    ++previewToken;
    render();
    $('map').focus({ preventScroll: true });
    return;
  }
  if (kind === 'confirmTarget' && target && (preview || target.legs?.length)) {
    const actions = {
      observe:'observe', holdFord:'holdFord', fallBack:'fallBack', coverSettler:'coverSettler',
      tract: 'tract',
      caravan: 'caravan',
      freeCaravan: 'freeCaravan',
      move: 'move',
      queueMove: 'queueMove',
      pursue: 'pursue',
      shot: 'attack',
      retreat: 'retreat',
      land: 'buyLand',
      citizen: 'citizen',
      bombard: 'bombard',
      spread: 'spread',
      patron: 'patron'
    };
    const body = target.legs?.length
      ? {
          action: 'marchRoute',
          id: target.id,
          stops: [...target.legs.map((leg) => leg.k), ...(preview ? [preview.k] : [])]
        }
      : { action: actions[target.kind], id: target.id, k: preview.k };
    if (logisticsKinds.includes(target.kind)) {
      body.escort = target.escort || 0;
      body.maxToll = preview.toll;
      body.terms = preview.terms;
    }
    if (target.kind === 'coverSettler') body.ward = preview.ward;
    if (target.kind === 'pursue') {
      body.expectedContact = preview.expectedContact;
      body.site = preview.site;
    }
    if (target.kind === 'queueMove') body.from = preview.from;
    if (target.contact) body.expectedContact = target.contact.id;
    const cue = body.action === 'move' && preview.combat ? 'fight' : orderCue(body);
    preview = null;
    target = null;
    ++previewToken;
    render();
    send(body, cue);
    return;
  }
  if (kind === 'routePolicy' && target) {
    target.fallback = { kind: target.kind, preview };
    target.kind = target.kind === 'caravan' ? 'freeCaravan' : 'caravan';
    return destination(a.k);
  }
  if (kind === 'freightPlan') {
    const k = Number($('freight-goal').value),
      escort = Number($('freight-guard').value);
    dlg.close();
    target = { kind: a.policy, id: a.id, escort };
    preview = null;
    ++previewToken;
    render();
    if (valid(k)) return destination(k);
    $('map').focus({ preventScroll: true });
    return;
  }
  if (kind === 'transitOffer')
    return send({
      action: 'transit',
      seat: a.seat,
      fee: Number($('transit-fee').value),
      guard: $('transit-escort').checked
    });
  if (kind === 'claimSupply') {
    beginSoundAction();
    el.disabled = true;
    const token = supplyRead;
    api('claim-task', 'POST', {task:a.task, season:a.season})
      .then(() => { sound('reward'); if (token === supplyRead && dlg.open && modal === 'supplies') return cityStores(a.id); })
      .catch(error => { sound('error'); if (el.isConnected) { el.disabled = false; toast(error.message); } });
    return;
  }
  if (kind === 'supplies') return cityStores(a.id);
  if (kind === 'order') {
    if (!mapCityPanel.contains(el)) return send(a);
    if (pending) return;
    mapCityPanel.setAttribute('aria-busy', 'true');
    const previousLabel = el.textContent;
    el.textContent = 'Отправляем…';
    try {
      await send(a);
    } finally {
      mapCityPanel.removeAttribute('aria-busy');
      if (el.isConnected) el.textContent = previousLabel;
    }
    return;
  }
  if (cityHasProduction()) {
    if (kind === 'buildNext') {
      const next = nextEmptyCity(s.me.cities,modalId);
      if (next) return open('production',next.k);
    }
    if (kind === 'buildTech') return open('science',a.name);
    if (kind === 'projectPick') { buildView.name = a.name; buildView.queueOpen = false; }
    else if (kind === 'buildMode') { buildView.mode = a.mode; buildView.name = null; }
    else if (kind === 'buildDismiss') buildView.name = null;
    else if (kind === 'buildSlot') buildView.slot = buildView.slot === a.i ? null : a.i;
    else if (kind === 'buildPane') { buildView.queueOpen = !buildView.queueOpen; buildView.name = null; }
    else if (kind === 'buildLater') buildView.later = !buildView.later;
    if (['projectPick','buildMode','buildDismiss','buildSlot','buildPane','buildLater','buildRetry','buildNext'].includes(kind)) {
      open('production',modalId);
      if (kind === 'projectPick' && wideCity.matches) dlg.querySelector('.city-construction').scrollTop = 0;
      if (kind === 'projectPick' && (e.detail === 0 || wideCity.matches)) dlg.querySelector('.build-detail header button')?.focus();
      return;
    }
  }
  if (kind === 'inspectBattle') {
    const foe = s.contacts?.find(v => v.id === a.foe && v.k === a.k);
    const u = nearbyAttackers(s.me, a.k, s.season.now).find(v => v.id === Number($('response-unit')?.value));
    if (!u || !foe || troopSide(s.me, foe.owner) !== 'hostile') return;
    unit = u.id;
    selected = u.k;
    inspecting = false;
    inspectedPiece = null;
    target = { kind: s.me.pursuitOrders ? 'pursue' : R.units[u.type].rangedStrength ? 'shot' : 'move', id: u.id, combatOnly: true, contact: { id: foe.id, k: foe.k } };
    return destination(foe.k);
  }
  if (kind === 'rosterTab') {
    rosterPage = a.page;
    renderDesk(s.me);
    $('army-drawer').scrollTop = 0;
    return;
  }
  if (kind === 'rosterPick') {
    const own = a.side === 'own';
    const u = (own ? s.me.units : s.contacts || []).find(v => v.id === a.id);
    if (!u) return;
    toggleDesk('army', false);
    fly(u.k, own ? u.id : null, !own, own ? null : u.id);
    keepTroopInView(u.k);
    const actions = $(own ? 'panel' : 'ground-card');
    revealActions(actions);
    if (e.detail === 0) actions.querySelector('button')?.focus({preventScroll:true});
    return;
  }
  if (kind === 'bookLink' || kind === 'article') {
    if (kind === 'article') bookListOrigin = el;
    return readArticle(a.type, a.name);
  }
  if (kind === 'bookMore') {
    const next = bookLimit;
    bookLimit += 60;
    showBookList();
    if (bookEntry) readArticle(bookEntry.type, bookEntry.name, false);
    $('index-results').children[next]?.focus();
    return;
  }
  if (kind === 'empireTab') {
    empireTab = a.tab;
    open('empire');
    if (e.detail === 0) dlg.querySelector('.empire-totals [aria-pressed=true]')?.focus({preventScroll:true});
    return;
  }
  if (kind === 'diplomacyTab') {
    diplomacyTab = a.tab;
    return open('diplo', modalId);
  }
  if (kind === 'offerGood') {
    tradeGood = a.name;
    return open('diplo', modalId);
  }
  if (kind === 'offerSend') {
    return send({
      action: 'trade',
      seat: a.seat,
      name: tradeGood,
      price: Number($('trade-price').value)
    });
  }
  if (kind === 'diplo') {
    if (a.tab) rememberField();
    diplomacyTab = a.tab || 'talk';
    tradeGood = null;
  }
  if (kind === 'nextResearch') {
    techChoice = a.name;
    open('science');
    dlg.querySelector('.tree-node.selected')?.scrollIntoView({block:'nearest', inline:'center'});
    return;
  }
  if (kind === 'techPick') {
    techChoice = a.name;
    return open('science');
  }
  if (kind === 'beliefPick') { beliefChoice = a.name; return open('faith'); }
  if (kind === 'policyPick') {
    policyChoice = a.name;
    return open('policy');
  }
  if (kind === 'cityPlot') {
    cityPlot = a.k;
    open('city', a.id);
    revealActions(dlg.querySelector('.land-choice'));
    revealActions(dlg.querySelector('.plot-detail'));
    return;
  }
  if (kind === 'cityTab') {
    cityTab = a.tab;
    return open('city', modalId);
  }
  if (kind === 'cycleCity') {
    const cities = s.me.cities,
      index = cities.findIndex((c) => c.k === modalId);
    const c = cities[(index + a.d + cities.length) % cities.length];
    cityPlot = c.k;
    fly(c.k);
    return open('city', c.k);
  }
  if (kind === 'retry') return refresh(true);
  if (kind === 'enhance') return send({ action: s.me.councilPlans ? 'planEnhancer' : 'enhance', name: $('enhancer').value });
  if (kind === 'religion')
    return send({
      action: s.me.canPlanReligion && (!s.me.religion || s.me.faith < 100) ? 'planReligion' : 'religion',
      id: a.id,
      label: $('faith-name').value,
      name: $('founder').value,
      follower: $('follower').value
    });
  if (kind === 'join')
    return send({ action: 'join', name: $('house-name')?.value, nation: $('nation')?.value });
  if (kind === 'found') return openFound(a.id);
  if (kind === 'confirmFound') {
    const name = $('city-name').value;
    dlg.close();
    return send({ action: 'found', id: a.id, name });
  }
  if (kind === 'replayField' && practice && ['scout-city', 'withdrawal', 'skirmish', 'trade'].includes(scenario)) {
    const now = Date.now();
    saved = { w: trainingRealm(now, scenario), at: now, wall: now };
    savePractice();
    dlg.close();
    s = target = preview = center = null;
    chart.lastImpact = 0;
    chart.bursts = [];
    return refresh(true);
  }
  if (kind === 'training') {
    if (document.documentElement.dataset.training || location.protocol === 'file:') {
      const dest = new URL(location);
      dest.searchParams.set('training', a.scenario || '1');
      location.assign(dest.href);
    } else location.assign('/?training=' + (a.scenario || '1'));
    return;
  }
  if (kind === 'practiceGoal' && practice && !mentoring()) {
    const goal = practiceObjective(s.me);
    return sheet('practiceGoal',goal.title,'Свободная тренировка','<p>'+esc(goal.text)+'</p>'+
      (valid(goal.k) ? button('Показать на карте','practiceFocus',{k:goal.k,id:goal.unit}) : '')+
      '<p>В тренировке время идёт в 60 раз быстрее. В сетевой лиге все играют по одним часам мира.</p>');
  }
  if (kind === 'practiceFocus' && practice) { dlg.close(); fly(a.k,a.id); return; }
  if (kind === 'skip' && practice && !mentoring() && [1,8].includes(a.hours)) {
    advancePractice();
    const start = saved.w.now;
    const h = saved.w.houses[saved.w.members.practice-1];
    const builds = h.finishedProjects || 0, studies = h.finishedStudies || 0;
    saved.at = Math.min(saved.w.end, start + a.hours * HOUR);
    saved.wall = Date.now();
    advanceLeague(saved.w,saved.at);
    savePractice();
    await refresh(true);
    const hold = s.me.cities.find(c=>c.productionHold);
    const idle = s.me.cities.filter(c=>!c.queue.length).length;
    toast('Прошло '+marchTime(saved.at-start,1)+' игрового времени. Завершено проектов: '+((h.finishedProjects||0)-builds)+
      ', исследований: '+((h.finishedStudies||0)-studies)+'.'+(hold ? ' '+hold.name+' · '+hold.productionHold+'.' : '')+
      (idle ? ' Свободные очереди городов: '+idle+'.' : ''));
    return;
  }
  if (kind === 'target') {
    dlg.close();
    if (a.kind === 'task') {
      const actor = s.me.units.find(u => u.id === a.id);
      if (actor) beginTask(actor);
      $('map').focus({ preventScroll:true });
      return;
    }
    if (['holdFord','fallBack','coverSettler','observe'].includes(a.kind)) {
      const soldier = s.me.units.find(u => u.id === a.id);
      if (!soldier) return;
      fly(soldier.k,soldier.id);
      const points = a.kind === 'coverSettler' ? s.me.units.filter(u => u.type === 'Settler') :
        a.kind === 'holdFord' ? s.tiles.filter(t => t.ford) : [];
      a.suggestions = points.map(v=>({k:v.k}));
    }
    target = a;
    if (a.kind === 'queueMove') {
      const tail = s.me.units
        .find((v) => v.id === a.id)
        ?.itinerary?.at(-1)
        ?.path.at(-1);
      if (valid(tail)) chart.go(tail);
    }
    preview = null;
    ++previewToken;
    render();
    $('map').focus({ preventScroll: true });
    $('map').scrollIntoView({ block: 'nearest' });
    return;
  }
  if (kind === 'cancelTarget') {
    const marching = !!$('target-panel').querySelector('.march-panel');
    preview = null;
    ++previewToken;
    target = null;
    render();
    if (marching) $('map').focus({ preventScroll: true });
    return;
  }
  if (kind === 'next') return nextOrder();
  if (kind === 'unit') {
    const troop = s.me.units.find(v => v.id === a.id);
    dlg.close();
    if (troop) fly(troop.k, troop.id);
    return;
  }
  if (kind === 'fieldObject') return chooseFieldObject(a.value);
  if (kind === 'page') {
    rankPage = a.n;
    return open('ranking');
  }
  if (kind === 'archive') {
    rankSeason = a.n;
    rankPage = 1;
    return open('ranking');
  }
  open(kind, a.id);
});
function openFound(id) {
  sheet(
    'found',
    'Основать город',
    'Поселенец',
    '<label for="city-name">Название</label><input id="city-name" maxlength="26" value="Гард ' +
      (s.me.cities.length + 1) +
      '">' +
      primary('Заложить город', 'confirmFound', { id })
  );
  $('city-name').select();
}
for (const [id, kind] of [
  ['menu', 'menu'],
  ['open-book', 'book'],
  ['research-open', 'science'],
  ['policies', 'policy'],
  ['faith', 'faith'],
  ['events', 'events'],
  ['empire', 'empire'],
  ['ranking', 'ranking'],
  ['tile-info', 'tile']
])
  $(id).onclick = () => open(kind);
$('next-action').onclick = () => nextOrder();
$('review-next').onclick = () => nextOrder();
$('field-return').onclick = $('sheet-return').onclick = returnToField;
for (const [id, delta] of [
  ['prev-unit', -1],
  ['next-unit', 1]
])
  $(id).onclick = () => {
    const all = s.me.units;
    if (!all.length) return home();
    const index = all.findIndex((u) => u.id === unit),
      u = all[(index + delta + all.length) % all.length];
    fly(u.k, u.id);
  };
$('close').onclick = () => {
  dlg.close();
  updateGuide();
};
dlg.onclose = () => {
  if (dlg.open) return;
  researchScroll = null;
  modal = '';
  modalId = null;
  if (s?.me) render();
};
dlg.onclick = (e) => {
  if (e.target === dlg) {
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dlg.close();
  }
};
document.addEventListener('keydown', (e) => {
  if (dlg.open || e.repeat) return;
  if (mapProduction && e.key === 'Escape') {
    e.preventDefault();
    return returnFromCity();
  }
  if (target && $('target-panel').querySelector('.march-panel')) {
    if (e.key === 'Enter' && e.target === $('map')) {
      const confirm = $('target-panel').querySelector('[data-act="confirmTarget"]');
      if (confirm && !guidedLanding) { e.preventDefault(); confirm.click(); }
      return;
    }
    if (e.key === 'Escape' && !guidedLanding) {
      if ($('map-controls-toggle').getAttribute('aria-expanded') === 'true') return;
      e.preventDefault();
      $('target-panel').querySelector('[data-act="cancelTarget"]').click();
      return;
    }
  }
  if (e.key !== 'Escape') return;
  if (!wideDesk.matches && !$('army-drawer').hidden) {
    toggleDesk('army', false);
    $('army-toggle').focus();
  }
});
const mapToggle = $('map-controls-toggle');
function closeMapDrawer() {
  mapToggle.setAttribute('aria-expanded', 'false');
}
mapToggle.onclick = () =>
  mapToggle.setAttribute('aria-expanded', String(mapToggle.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.right-dock')) closeMapDrawer();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dlg.open && mapToggle.getAttribute('aria-expanded') === 'true') {
    closeMapDrawer();
    mapToggle.focus();
  }
});
$('mini-scale').onclick = () => {
  chart.overviewWorld = !chart.overviewWorld;
  $('mini').hidden = false;
  $('mini-toggle').setAttribute('aria-expanded', 'true');
  $('mini-scale').setAttribute('aria-pressed', String(chart.overviewWorld));
  chart.draw();
};
$('mini-toggle').onclick = () => {
  const mini = $('mini');
  mini.hidden = !mini.hidden;
  $('mini-toggle').setAttribute('aria-expanded', String(!mini.hidden));
  chart.draw();
};
$('map-settings').onclick = () => open('settings');
$('layers').onclick = () => {
  chart.yields = !chart.yields;
  $('layers').setAttribute('aria-pressed', String(chart.yields));
  chart.draw();
};
$('start-skirmish').onclick = () => {
  const drill = practice && saved.w.drill;
  if (drill && !drill.started) {
    const w = saved.w,
      a = w.units[drill.attacker],
      d = w.units[drill.defender];
    if (!a || !d) return toast('Повторите учебный бой через меню.');
    try {
      advanceLeague(w, simNow());
      command(w, w.houses[a.owner - 1], { action: 'move', id: a.id, k: d.k });
      beginSoundAction();
      sound('fight');
      drill.started = true;
      savePractice();
      return refresh();
    } catch (e) {
      return toast(e.message);
    }
  }
};
$('fronts').onclick = () => { rememberField(); drawFronts(selected); };
$('home').onclick = home;
setInterval(updateCombatTimers, 500);
$('in').onclick = () => chart.zoom(1.2);
$('out').onclick = () => chart.zoom(1 / 1.2);
let guideLand = null, guideActor = null, storyStats;
const mentor = guidedLanding && tutorialPointer(
  () => mentoring() && !!s?.me,
  el => !!el.closest?.('#map, #in, #out, #map-controls-toggle, #mini, #mini-toggle, #mini-scale, #guide-recenter, #guide-exit, #city-name'),
  () => storyStats?.warning()
);
function inspectTrainingLand(k) {
  if (k === guideLand && guideLand != null) { $('guide-land').click(); return; }
  const t = chart.data.get(k);
  const name = t?.g ? titleOf(t.g) : 'Неразведанная земля';
  mentor.warn(valid(k) ? name + ' · ' + col(k) + ' / ' + latitude(k) : '');
}
$('guide-recenter').onclick = () => {
  const k = guideLand ?? preview?.k ?? selected ?? s?.me?.home;
  if (valid(k)) chart.frameExpedition(k,[k],$('target-panel').hidden ? $('selection') : $('target-panel'));
};
function guideLandPosition() {
  if (guideLand == null) return;
  const [x,y] = chart.screenPoint(guideLand);
  const marker = $('guide-land');
  marker.style.left = (chart.el.offsetLeft + x) + 'px';
  marker.style.top = (chart.el.offsetTop + y) + 'px';
  marker.style.width = (chart.z * Math.sqrt(3)) + 'px';
  marker.style.height = (chart.z * 2 * (chart.relief?.view().sin ?? 1)) + 'px';
  mentor.reposition();
}
function updateGuide() {
  if (!mentoring() || !s?.me || !saved.story) return;
  const state = fjordState(saved.w,saved.story);
  storyStats?.step(state.step);
  document.body.dataset.storyStep = state.step;
  const root = dlg.open ? dlg : document;
  const visible = selector => [...root.querySelectorAll(selector)].find(el => !el.disabled && el.getClientRects().length);
  const productionStep = wideCity.matches ? state.step === 'build' : cityTab === 'queue';
  const view = modal === 'city' && productionStep ? 'production' : modal;
  const card = storyInstruction(state, {
    view:dlg.open ? view : '', unit, selected, inspect:inspecting, target, preview,
    technology:techChoice, project:buildView?.name, visible
  });
  const panel = $('landing-guide'), host = $(dlg.open ? 'guide-in-sheet' : 'guide-slot');
  if (panel.parentElement !== host) host.append(panel);
  const marker = $('guide-land'), previous = guideLand;
  guideLand = card.k ?? null;
  guideActor = card.actor;
  marker.hidden = guideLand == null;
  if (guideLand != null) {
    marker.setAttribute('aria-label',card.text);
    if (previous !== guideLand) chart.frameExpedition(guideLand,[guideLand],$('target-panel').hidden ? $('selection') : $('target-panel'));
    guideLandPosition();
  }
  for (const [id,text] of [['guide-title',card.title],['guide-text',card.text],['guide-action',card.label || '']]) {
    if ($(id).textContent !== text) $(id).textContent = text;
  }
  for (const [id,ready] of [['port',!!state.city],['barn',state.granary],['mine',state.house.villages?.includes(state.mine)]]) {
    const item = $('story-'+id);
    item.classList.toggle('secured',!!ready);
    item.setAttribute('aria-label',item.textContent + (ready ? ' — готово' : ' — цель'));
  }
  panel.dataset.step = state.step;
  $('guide-action').hidden = !card.label;
  mentor.point(visible(card.selector),card.text);
}
function inspectStoryTarget() {
  if (guideLand == null) return;
  if (target) return destination(guideLand);
  if (guideActor === 'city') return fly(guideLand);
  if (guideActor != null) return fly(guideLand,guideActor);
  const step = fjordState(saved.w,saved.story).step;
  if (step === 'shore' || step === 'report' || step === 'alarm') {
    saved.story[step] = true;
    savePractice();
    select(guideLand);
  }
}
function guideAction() {
  const state = fjordState(saved.w,saved.story);
  if (state.step === 'outfit') return open('outfit',state.city.k);
  if (waitSteps.has(state.step)) {
    if (state.step === 'approach') fly(state.guard.k,state.guard.id);
    advanceFjord(saved.w,saved.story,saved.w.now+waitLimit,state.step);
    saved.at = saved.w.now; saved.wall = Date.now();
    savePractice();
    return refresh();
  }
  if (state.step === 'home') {
    saved.story.free = true;
    storyStats?.step('free');
    savePractice(); setArrival('complete');
    guideLand = null;
    $('guide-slot').append($('landing-guide'));
    $('guide-land').hidden = $('guide-slot').hidden = true;
    document.body.classList.remove('guided-landing');
    delete document.body.dataset.storyStep;
    mentor.point(null,'');
    if (dlg.open) dlg.close();
    fly(state.city.k);
    render();
    toast('Гавань выстояла. Следующая цель — основать второй город.');
  }
}

if (practice) {
  try {
    saved = JSON.parse(localStorage.getItem(trainingKey));
  } catch {}
  if (guidedLanding && saved?.w) {
    saved.at = Math.max(saved.at, saved.w.now);
    saved.wall = Date.now();
  }
  if (!saved?.w || (!guidedLanding && simNow() >= saved.w.end)) {
    const now = Date.now();
    saved = {
      w: ['realm', 'scout-city', 'siege', 'defense', 'skirmish', 'withdrawal', 'trade', 'valley'].includes(scenario)
        ? trainingRealm(now, scenario)
        : league(now, 1, 481),
      at: now,
      wall: now
    };
    if (!saved.w.houses.length) enlist(saved.w, 'practice', 'Дом Ясеня');
    savePractice();
  }
  if (guidedLanding) {
    saved.story ??= {};
    if (scenario === 'course' && location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.set('training','guide');
      history.replaceState(null,'',url);
    }
    if (mentoring()) {
      storyStats = tutorialRecorder(saved.w.start);
      setArrival('active');
      document.body.classList.add('guided-landing');
      $('guide-slot').hidden = false;
      $('guide-action').onclick = guideAction;
      $('guide-land').onclick = inspectStoryTarget;
      new ResizeObserver(() => { guideLandPosition(); updateGuide(); }).observe(chart.el);
    }
    if (document.documentElement.dataset.training || location.protocol === 'file:') $('guide-exit').href = 'https://asgardmmo.online/#home';
    $('guide-exit').onclick = () => { storyStats?.exit(); setArrival(mentoring() ? 'paused' : 'complete'); };
    window.addEventListener('pagehide', savePractice);
  }
  const migratedMap = restoreSettlementMemory(saved.w);
  if (!saved.w.plotRules) {
    advanceLeague(saved.w, simNow());
    saved.w.plotRules = 1;
    savePractice();
  }
  if (!saved.w.caravanRules) {
    advanceLeague(saved.w, simNow());
    saved.w.caravanRules = 1;
    savePractice();
  }
  const migrateCombat = !saved.w.siteCombat;
  if (migrateCombat) advanceLeague(saved.w, simNow());
  upgradeCombat(saved.w);
  const migratedScouting = upgradeScouting(saved.w);
  const migratedVision = !saved.w.permanentVision;
  saved.w.permanentVision = true;
  const migratedValleys = !saved.w.valleys;
  saved.w.valleys = true;
  if (migrateCombat || migratedMap || migratedScouting || migratedVision || migratedValleys) savePractice();
}
await refresh(true);
await displayReady;
if (new URLSearchParams(location.search).get('view') === 'encyclopedia') open('book');
setInterval(
  () => {
    if (!refreshing && !pending && !document.hidden && !s?.season.finished && (!s || s.me || !dlg.open)) refresh();
  },
  practice ? 1800 : Math.max(1000, 12000 / gameSpeed())
);
