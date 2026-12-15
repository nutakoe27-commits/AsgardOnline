import { remaining, esc, externalLink, icon, link, scoped } from './live-lobby-view.mjs';
import { worldPages } from './live-lobby-worlds.mjs';
import { friendsPage } from './live-lobby-friends.mjs';
import { accountPages } from './live-lobby-account.mjs';
import { bindRealmDevelopment, realmPages } from './live-lobby-realm.mjs';
import { loadLanding, saveLanding, importGuestLanding } from './landing-save.mjs';
import { applyCosmetics } from './lobby-preferences.mjs';

const lobbyNav = [
  ['continue','Продолжить игру','play'], ['worlds','Миры','ship'], ['friends','Играть с друзьями','friends'],
  ['sagas','Мои саги','journal'], ['honour','Зал славы','crown'], ['book','Книга знаний','book'],
  ['shop','Лавка','chest'], ['settings','Настройки','settings'],
];
const realmNav = [
  ['map','Карта','map'], ['realm','Моё королевство','home'], ['armies','Армии','army'],
  ['trade','Торговля','commerce'], ['development','Знания и традиции','knowledge'], ['pantheon','Пантеон','gods'],
];
const authModes = ['login', 'register'];
const cataloguePath = '/api/lobby-world/catalogue';
const $ = (id) => document.getElementById(id);
let catalogue;
let fetchedAt;
let pendingRoute = 0;
let pollTimer;
let noticeTimer;
let currentContext;
let busy = false;

export async function api(path, body) {
  const write = body !== undefined;
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000),
    ...(write && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  if (response.status === 304) return null;
  let result;
  try { result = await response.json(); }
  catch { throw Error('Сервер не вернул игровые данные.'); }
  if (!response.ok) throw Object.assign(Error(result.error || 'Сервер временно недоступен.'), { status: response.status });
  return result;
}

function accountView(tab) {
  if (catalogue.account) return '<section class="panel stack"><h2>' + esc(catalogue.account.name) +
    '</h2><p>Вы вошли в игровой аккаунт.</p><div class="toolbar">' + link('Мои саги','sagas','primary') +
    '<form data-endpoint="/api/account/logout" data-next="continue"><button>Выйти</button></form></div></section>';
  const registration = tab === 'register';
  const display = registration ? 'Создать аккаунт' : 'Войти';
  return '<section class="panel stack account-auth"><h2>' + (registration ? 'Регистрация' : 'Вход в Асгард') +
    '</h2><form class="stack" data-endpoint="/api/account/' + (registration ? 'register' : 'login') + '" data-next="continue">' +
    '<label class="field"><span>Имя игрока</span><input name="name" autocomplete="username" minlength="3" maxlength="32" required></label>' +
    '<label class="field"><span>Пароль</span><input type="password" name="password" autocomplete="' +
    (registration ? 'new-password' : 'current-password') + '" minlength="8" maxlength="128" required></label>' +
    (registration ? '<details><summary>Привязать прежний дом</summary><label class="field"><span>Ключ дома</span><input name="key" type="password" autocomplete="off" maxlength="32"></label></details>' : '') +
    '<div class="toolbar"><button class="primary">' + display + '</button>' +
    link(registration ? 'Уже есть аккаунт' : 'Создать аккаунт', 'account/' + (registration ? 'login' : 'register')) + '</div></form></section>';
}

const pages = { ...worldPages(), friends: friendsPage(), ...accountPages(), ...realmPages(),
  account: { title: 'Аккаунт', render: accountView } };
pages.guide = { ...pages.book, scope: 'realm' };

function parseRoute() {
  const top = new URLSearchParams(location.search);
  const [route, search = ''] = location.hash.slice(1).split('?');
  const [name, tab] = route.split('/');
  const alias = { home: 'continue', profile: 'sagas', archive: 'worlds' };
  const id = Object.hasOwn(pages, name) ? name : Object.hasOwn(alias, name) ? alias[name] :
    top.has('room') || top.has('invite') ? 'friends' : top.has('world') ? 'worlds' : 'continue';
  const page = pages[id];
  const query = new URLSearchParams(search);
  const selectedTab = tab || (name === 'archive' ? 'archive' : top.has('room') && id === 'friends' ? 'room-' + top.get('room') :
    top.has('invite') && id === 'friends' ? 'invite' : top.has('world') && id === 'worlds' ? 'world-' + top.get('world') :
    page.tabs?.[0]?.[0] ?? (id === 'account' ? authModes[0] : ''));
  if (!query.has('invite') && top.has('invite')) query.set('invite', top.get('invite'));
  return { id, page, tab: selectedTab, query };
}

function realmContext({ id, page, tab, query }) {
  const isRealm = page.scope === 'realm';
  const world = query.get('world') ?? (catalogue.resume?.engine === 'kingdom' ? catalogue.resume.id :
    catalogue.active.find((item) => item.engine === 'kingdom')?.id) ?? 'kingdom-midgard';
  const details = catalogue.worlds.find((entry) => entry.id === world && entry.engine === 'kingdom');
  const map = (options = {}) => {
    const params = new URLSearchParams({ mode: 'shared', world });
    for (const [label, value] of Object.entries(options)) if (value != null && value !== '') params.set(label, value);
    return '/kingdom?' + params;
  };
  const guideRoute = (fragment) => {
    const [path, search] = fragment.split('?');
    const target = new URLSearchParams(search);
    for (const key of ['tile','unit','city','tab']) if (!target.has(key) && query.has(key)) target.set(key, query.get(key));
    target.set('world', world);
    return path + '?' + target;
  };
  return { id, page, tab, query, isRealm, world, details, season: details?.season, map, guideRoute, realmNav,
    account: catalogue.account, catalogue };
}

function navEntry([id, label, art], context, shortLabel) {
  const selected = id === context.id ? ' aria-current="page"' : '';
  const href = id === 'map' ? context.map() : '#' + (context.isRealm ? scoped(id, context.world) : id);
  return '<a href="' + esc(href) + '"' + selected + '>' + icon(art) + '<span>' + esc(shortLabel || label) + '</span></a>';
}

function header(context) {
  const { id, page, tab, query, isRealm, world, details } = context;
  document.documentElement.toggleAttribute('data-home', id === 'continue' && tab !== 'events');
  const items = isRealm ? realmNav : lobbyNav;
  const footer = isRealm ? link('Вернуться в лобби', 'continue') : catalogue.resume?.engine === 'kingdom' ?
    link('К управлению королевством', scoped('realm', catalogue.resume.id)) : link('Открытые миры', 'worlds/open');
  document.documentElement.dataset.scope = isRealm ? 'realm' : 'lobby';
  document.title = page.title + ' · Асгард Онлайн';
  $('rail-nav').innerHTML = items.map((item) => navEntry(item, context)).join('');
  $('rail-foot').innerHTML = footer;
  $('navigation-links').innerHTML = $('rail-nav').innerHTML;
  $('navigation-footer').innerHTML = footer;
  const quick = isRealm ? [[realmNav[0], 'Карта'], [realmNav[1], 'Королевство'], [realmNav[2], 'Армии']] :
    [[lobbyNav[0], 'Продолжить'], [lobbyNav[1], 'Миры'], [lobbyNav[3], 'Саги']];
  $('phone-nav').innerHTML = quick.map(([item, short]) => navEntry(item, context, short)).join('') +
    '<button id="show-nav" type="button" aria-haspopup="dialog"' + (quick.some(([entry]) => entry[0] === id) ? '' : ' data-active') +
    '>' + icon('more') + '<span>Ещё</span></button>';
  const activeKingdoms = catalogue.active.filter((entry) => entry.engine === 'kingdom');
  const switcher = isRealm && details?.player && activeKingdoms.length > 1 ?
    '<select id="active-world" aria-label="Мир королевства">' + activeKingdoms.map((entry) =>
      '<option value="' + esc(entry.id) + '"' + (entry.id === world ? ' selected' : '') + '>' +
      esc(entry.title) + '</option>').join('') + '</select>' : '';
  $('context').innerHTML = '<span class="context-label">' + (isRealm ? 'Управление миром' : 'Лобби') +
    '</span><span class="context-detail">' + esc(isRealm && details ?
      [switcher ? null : details.title, 'сезон ' + details.season, details.player?.name].filter(Boolean).join(' · ') : 'Асгард Онлайн') +
    '</span>' + switcher;
  $('account-chip').href = catalogue.account ? '#account' : '#account/login';
  $('account-chip').innerHTML = icon('home') + '<span>' + esc(catalogue.account?.name ?? 'Войти') + '</span>' + icon('chevron');
  $('heading').hidden = id === 'continue';
  $('heading').innerHTML = id === 'continue' ? '' : '<div class="heading-line"><div><h1 id="page-title" tabindex="-1">' + esc(page.title) + '</h1></div>' +
    (isRealm && details?.player ? externalLink('К карте', context.map({ tile: query.get('tile'), unit: query.get('unit'),
      city: query.get('city'), tab: query.get('tab') })) : '') +
    '</div>' + (page.tabs ? '<nav class="tabs" aria-label="Вкладки раздела">' + page.tabs.map(([key, title]) =>
      '<a href="#' + esc(id === 'guide' ? context.guideRoute(id + '/' + key) : isRealm ?
        scoped(id + '/' + key, world) : id + '/' + key) + '"' +
      (key === tab ? ' aria-current="page"' : '') + '>' + esc(title) + '</a>').join('') + '</nav>' : '');
}

function status(message, error = false) {
  const notice = $('notice');
  notice.textContent = message;
  notice.dataset.open = 'true';
  notice.toggleAttribute('data-error', error);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { delete notice.dataset.open; }, 5300);
}

function showError(error, route) {
  return '<section class="panel stack"><h2>' + (error.status === 401 ? 'Войдите в Асгард' : 'Не удалось открыть раздел') +
    '</h2><p>' + esc(error.message) + '</p><div class="toolbar">' +
    (error.status === 401 ? link('Войти', 'account/login', 'primary') :
      '<button class="primary" data-retry>Повторить</button>') + link('К мирам', 'worlds/open') + '</div></section>';
}

async function view({ refresh = false, focus = false, quiet = false } = {}) {
  const ticket = ++pendingRoute;
  const route = parseRoute();
  clearTimeout(pollTimer);
  if (!quiet) {
    $('surface').setAttribute('aria-busy','true');
    $('surface').innerHTML = '<section class="panel"><p role="status">Загружаем данные…</p></section>';
  }
  try {
    if (!catalogue || refresh) {
      const loaded = await api(cataloguePath);
      if (ticket !== pendingRoute) return;
      catalogue = loaded;
      fetchedAt = performance.now();
      applyCosmetics(catalogue.appearance);
    }
    const context = realmContext(route);
    if (['continue','book','guide'].includes(route.id)) context.landing = await loadLanding(catalogue);
    if (ticket !== pendingRoute) return;
    currentContext = context;
    if (!quiet) header(context);
    const isPlaying = context.details?.player;
    const restricted = context.isRealm && context.id !== 'guide' && !isPlaying;
    const data = restricted ? null : await route.page.load?.(api, route.tab, context);
    if (ticket !== pendingRoute) return;
    if (quiet && (busy || $('surface').contains(document.activeElement))) return;
    const html = restricted ? '<section class="panel stack"><h2>Выберите активное королевство</h2><p>После входа в мир появятся его владения и приказы.</p>' +
      link('К мирам','worlds/open','primary') + '</section>' :
      route.page.render(route.tab, data ?? { catalogue }, context);
    $('surface').innerHTML = html;
    if (context.id === 'continue') {
      document.title = ($('page-title')?.textContent.trim() || 'Лобби') + ' · Асгард Онлайн';
      refreshTimers();
    }
    bindRealmDevelopment($('surface'), data, context);
    if (context.isRealm) for (const anchor of $('surface').querySelectorAll('a[href^="#"]')) {
      const fragment = anchor.getAttribute('href').slice(1);
      if (!/^(realm|armies|trade|development|pantheon|guide|book)(?:\/|\?|$)/.test(fragment)) continue;
      const target = fragment.replace(/^book(?=\/|\?|$)/, 'guide');
      anchor.href = '#' + (target.startsWith('guide') ? context.guideRoute(target) :
        new URLSearchParams(target.split('?')[1]).has('world') ? target : scoped(target, context.world));
    }
    if (focus) {
      window.scrollTo(0,0);
      $('page-title')?.focus({ preventScroll: true });
    }
    if (!quiet) {
      const current = $('heading').querySelector('.tabs [aria-current]');
      if (current) current.parentElement.scrollLeft = Math.max(0, current.offsetLeft - current.parentElement.offsetLeft - 8);
    }
  } catch (error) {
    if (ticket !== pendingRoute) return;
    $('surface').innerHTML = showError(error, route);
  } finally {
    if (ticket === pendingRoute) {
      $('surface').removeAttribute('aria-busy');
      const delay = route.page.poll?.(route.tab);
      if (delay) pollTimer = setTimeout(() => view({ quiet: true }), delay);
    }
  }
}

const numeric = new Set(['amount','price','receiving','reserve','budget','k','city','count']);
const booleans = new Set(['recurring','buyMissing']);
function commandFrom(form) {
  const command = JSON.parse(form.dataset.command ?? '{}');
  const data = new FormData(form);
  for (const [key, value] of data) {
    if (key === 'cities' || key === 'kinds') (command[key] ??= []).push(key === 'cities' ? Number(value) : value);
    else command[key] = numeric.has(key) ? Number(value) : booleans.has(key) ? true : value;
  }
  for (const key of booleans) if (form.elements.namedItem(key)) command[key] = data.has(key);
  return command;
}

document.addEventListener('submit', async (event) => {
  const form = event.target;
  const submitter = event.submitter;
  if (!form.matches('[data-endpoint], [data-kingdom-order]')) return;
  event.preventDefault();
  if (busy) return;
  const initial = currentContext;
  if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) return;
  const route = pendingRoute;
  busy = true;
  form.setAttribute('aria-busy','true');
  if (submitter) submitter.disabled = true;
  try {
    let result;
    if (form.hasAttribute('data-kingdom-order')) {
      const command = commandFrom(form);
      const request = crypto.randomUUID();
      const query = new URLSearchParams({ world: initial.world, hub: '1' });
      const path = '/api/kingdom/order?' + query;
      const payload = { request, season: initial.season, command };
      try { result = await api(path, payload); }
      catch (error) {
        if (error.status && error.status < 500) throw error;
        result = await api(path, payload);
      }
    } else {
      const endpoint = submitter?.getAttribute('formaction') ?? form.dataset.endpoint;
      if (!endpoint.startsWith('/api/')) throw Error('Действие недоступно.');
      const values = Object.fromEntries(new FormData(form));
      result = await api(endpoint, values);
      if (endpoint === '/api/account/register') await importGuestLanding(result);
    }
    if (route !== pendingRoute) return;
    status(form.dataset.success || 'Сохранено.');
    const next = submitter?.dataset.next ?? form.dataset.next;
    if (next) {
      catalogue = undefined;
      const hash = '#' + next.replace('{id}', encodeURIComponent(result?.id ?? ''));
      if (location.hash === hash) await view({ refresh: true });
      else location.hash = hash;
    } else await view({ refresh: true });
  } catch (error) {
    status(error.message, true);
  } finally {
    busy = false;
    form.removeAttribute('aria-busy');
    if (submitter) submitter.disabled = false;
  }
});

document.addEventListener('click', (event) => {
  const target = event.target.closest('button, a');
  if (!target) return;
  if (target.matches('.skip')) { event.preventDefault(); $('main').focus(); }
  if (target.id === 'show-nav') $('navigation').showModal();
  if (target.matches('#navigation a')) $('navigation').close();
  if (target.hasAttribute('data-skip-course') && !busy) skipCourse(target);
  if (target.hasAttribute('data-retry')) view({ refresh: true, focus: true });
});
async function skipCourse(button) {
  busy = true;
  button.disabled = true;
  try {
    // The catalogue is a summary. Reload the checkpoint before changing its
    // status, otherwise skipping from the lobby would erase the training world.
    const save = await loadLanding();
    if (save.status !== 'completed') await saveLanding({ status: 'skipped' });
    await view({ refresh: true, focus: true });
  } catch (error) {
    status(error.message, true);
  } finally { busy = false; button.disabled = false; }
}

function refreshTimers() {
  if (!catalogue || document.hidden) return;
  const now = catalogue.now + performance.now() - fetchedAt;
  for (const node of $('surface').querySelectorAll('[data-until]')) {
    const text = remaining(Number(node.dataset.until) - now);
    if (text !== node.textContent) node.textContent = text;
  }
}
setInterval(refreshTimers, 15000);
document.addEventListener('visibilitychange', refreshTimers);
window.addEventListener('pageshow', event => { if (event.persisted) view({ refresh: true }); });
window.addEventListener('hashchange', () => view({ focus: true, refresh: parseRoute().id === 'continue' && Boolean(catalogue) }));
document.addEventListener('change', (event) => {
  if (event.target.id !== 'active-world' || !currentContext?.isRealm) return;
  const { id, tab } = currentContext;
  location.hash = scoped(id + '/' + tab, event.target.value);
});
view();
