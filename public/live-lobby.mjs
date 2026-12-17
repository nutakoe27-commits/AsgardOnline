import {soloMenu,gateHome} from './solo-menu.mjs';
import { remaining, esc, externalLink, link, scoped } from './live-lobby-view.mjs';
import { worldPages } from './live-lobby-worlds.mjs';
import { friendsPage, matchReturn } from './live-lobby-friends.mjs';
import { accountPages } from './live-lobby-account.mjs';
import { bindRealmDevelopment, realmPages } from './live-lobby-realm.mjs';
import { loadLanding, saveLanding, importGuestLanding } from './landing-save.mjs';
import { applyCosmetics } from './lobby-preferences.mjs';
import { sign } from './lobby-ink.mjs';
import { guideUrl, landingStatus } from './landing-guide.mjs';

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
let visitArea = 'hall';
let busy = false;

export async function api(path, body) {
  const write = body !== undefined;
  let response;
  try {
    response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000),
      ...(write && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  } catch (error) {
    if (error.name === 'TimeoutError') throw Error('Сервер долго не отвечает. Повторите попытку.');
    if (error instanceof TypeError) throw Error('Нет связи с сервером. Проверьте подключение к сети.');
    throw error;
  }
  if (response.status === 304) return null;
  let result;
  try { result = await response.json(); }
  catch { throw Error('Сервер не вернул игровые данные.'); }
  if (!response.ok) throw Object.assign(Error(result.error || 'Сервер временно недоступен.'), { status: response.status });
  return result;
}

function accountView(tab, _data, context) {
  const { query } = context;
  const match = matchReturn(context);
  const next = query.get('next');
  const offer = next && (catalogue.worlds.some(w => 'world-' + w.id === next) ||
    catalogue.upcoming.some(w => 'next-' + w.id === next)) ? next : null;
  const back = offer ? 'worlds/' + offer : match.target || 'continue';
  if (catalogue.account) return '<section class="panel stack"><h2>' + esc(catalogue.account.name) +
    '</h2><p>Вы вошли в игровой аккаунт.</p><div class="toolbar">' + link('Мои саги','sagas','primary') +
    '<form data-endpoint="/api/account/logout" data-next="continue"><button>Выйти</button></form></div></section>';
  const registration = tab === 'register';
  const display = registration ? 'Создать аккаунт' : 'Войти';
  return '<section class="panel stack account-auth"><h2>' + (registration ? 'Регистрация' : 'Вход в Асгард') +
    '</h2><form class="stack" data-endpoint="/api/account/' + (registration ? 'register' : 'login') + '" data-next="' + esc(back) + '">' +
    '<label class="field"><span>Имя игрока</span><input name="name" autocomplete="username" minlength="3" maxlength="32" required></label>' +
    '<label class="field"><span>Пароль</span><input type="password" name="password" autocomplete="' +
    (registration ? 'new-password' : 'current-password') + '" minlength="8" maxlength="128" required></label>' +
    (registration ? '<details><summary>Привязать прежний дом</summary><label class="field"><span>Ключ дома</span><input name="key" type="password" autocomplete="off" maxlength="32"></label></details>' : '') +
    '<div class="toolbar"><button class="primary">' + display + '</button>' +
    link(registration ? 'Уже есть аккаунт' : 'Создать аккаунт', 'account/' + (registration ? 'login' : 'register') + (offer ? '?next=' + encodeURIComponent(offer) : match.suffix)) + '</div></form></section>';
}

const pages = { solo:{title:'Одиночная игра',render:soloMenu}, ...worldPages(), friends: friendsPage(), ...accountPages(), ...realmPages(),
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
  if (id === 'friends' && selectedTab === 'invite' && !query.has('invite') && top.has('invite')) query.set('invite', top.get('invite'));
  return { id, page, tab: selectedTab, query };
}

function realmContext({ id, page, tab, query }) {
  const isRealm = page.scope === 'realm';
  const previous = isRealm && currentContext?.isRealm && currentContext.details?.player &&
    catalogue.active.find((item) => item.id === currentContext.world);
  const world = query.get('world') ?? previous?.id ??
    catalogue.active.find((item) => item.engine === 'kingdom')?.id ??
    catalogue.worlds.find((item) => item.engine === 'kingdom' && item.accessible && item.mode !== 'private')?.id;
  const details = catalogue.worlds.find((entry) => entry.id === world && entry.engine === 'kingdom');
  const map = (options = {}) => {
    if (!details) return '/#worlds/open';
    const params = new URLSearchParams({ mode: 'shared', world });
    for (const [label, value] of Object.entries(options)) if (value != null && value !== '') params.set(label, value);
    return '/kingdom?' + params;
  };
  const guideRoute = (fragment) => {
    const [path, search] = fragment.split('?');
    const target = new URLSearchParams(search);
    for (const key of ['tile','unit','city','tab']) if (!target.has(key) && query.has(key)) target.set(key, query.get(key));
    if (details) target.set('world', world);
    return path + '?' + target;
  };
  return { id, page, tab, query, isRealm, world, details, season: details?.season, map, guideRoute, realmNav,
    account: catalogue.account, catalogue };
}

function navigation(context) {
  const { id, isRealm, world, details, account } = context;
  const book = id === 'book' || id === 'guide';
  const kingdom = catalogue.active.find(w => w.id === world && w.engine === 'kingdom');
  const realm = kingdom ? scoped('realm/overview', world) : 'realm/overview';
  const items = [
    ['continue', 'Лобби', 'house', id === 'continue'],
    [realm, 'Королевство', 'realm', isRealm && !book],
    ['worlds/open', 'Мир', 'world', id === 'worlds'],
    ['friends', 'Сообщество', 'friends', id === 'friends' || id === 'honour'],
    [isRealm && details?.player ? context.guideRoute('guide/lessons') : 'book/lessons', 'Справочник', 'book', book],
  ];
  const links = items.map(([route,label,mark,selected]) =>
    `<a href="#${esc(route)}"${selected ? ' aria-current="page"' : ''}>${sign(mark)}<span>${label}</span></a>`).join('');
  $('hall-nav').innerHTML = $('phone-nav').innerHTML = links;
  $('brand-mark').innerHTML = sign('rune');
  const choices = [
    ['solo','Одиночная игра','map'], ['sagas/profile','Мой профиль','people'], ['sagas/chronicle','Мои саги','book'],
    ['sagas/achievements','Достижения','cup'], ['sagas/collection','Оформление','crest'],
    ['shop','Лавка','coin'], [scoped('settings', context.query.get('world')),'Настройки','settings'],
  ];
  const user = account ? `<span class="crest">${sign('crest')}</span><span class="username">${esc(account.name)}</span>` : '';
  const authSuffix = matchReturn(context).suffix;
  $('identity').innerHTML = (account ? '' : '<a id="account-chip" href="#account/login' + authSuffix + '">Войти</a>') +
    `<details id="profile-menu"><summary ${account ? 'id="account-chip"' : 'aria-label="Меню профиля"'}>${user}${sign('down')}</summary>
      <nav aria-label="Профиль">${account ? '' : '<a href="#account/register' + authSuffix + '">' + sign('people') + 'Создать аккаунт</a>'}
      ${choices.map(([route,label,mark]) => `<a href="#${esc(route)}">${sign(mark)}${label}</a>`).join('')}
      ${account ? '<form data-endpoint="/api/account/logout" data-next="continue"><button>Выйти из аккаунта</button></form>' : ''}
      </nav></details>`;
  const sideLinks = isRealm && details?.player ?
    realmNav.slice(1).map(([route,label]) => [scoped(route,world), label]) :
    id === 'friends' || id === 'honour' ? [['friends','Друзья и матчи'],['friends/invite','Приглашения'],['honour','Зал славы']] :
    id === 'worlds' ? [['worlds/open','Публичные миры'],['friends/lobbies','Частные матчи'],['friends/create','Создать матч']] : [];
  const siblings = $('section-nav');
  siblings.hidden = !sideLinks.length;
  siblings.innerHTML = sideLinks.map(([route,label]) => {
    const active = route.split(/[/?]/)[0] === id && (route !== 'friends/invite' || context.tab === 'invite')
      && (route !== 'friends' || context.tab !== 'invite');
    return `<a href="#${esc(route)}"${active ? ' aria-current="page"' : ''}>${label}</a>`;
  }).join('');
}

function header(context) {
  const { id, page, tab, query, isRealm, world, details } = context;
  document.documentElement.toggleAttribute('data-home', id === 'continue' && tab !== 'events');
  document.documentElement.toggleAttribute('data-gate', id==='solo'||(id==='continue'&&tab!=='events'));
  document.documentElement.toggleAttribute('data-rail', id==='solo'||(id==='continue'&&tab!=='events'&&
    ((!catalogue.resume?.player && !catalogue.lastSaga) || Boolean(context.save?.summary && !context.network))));
  document.documentElement.dataset.scope = isRealm ? 'realm' : 'lobby';
  document.title = page.title + ' · Асгард Онлайн';
  navigation(context);
  const activeKingdoms = catalogue.active.filter((entry) => entry.engine === 'kingdom');
  const switcher = isRealm && details?.player && activeKingdoms.length > 1 ?
    '<select id="active-world" aria-label="Мир королевства">' + activeKingdoms.map((entry) =>
      '<option value="' + esc(entry.id) + '"' + (entry.id === world ? ' selected' : '') + '>' +
      esc(entry.title) + '</option>').join('') + '</select>' : '';
  $('context').hidden = !isRealm || !details?.player;
  $('context').innerHTML = '<span class="context-label">' + (isRealm ? 'Управление миром' : 'Лобби') +
    '</span><span class="context-detail">' + esc(isRealm && details ?
      [switcher ? null : details.title, 'сезон ' + details.season, details.player?.name].filter(Boolean).join(' · ') : 'Асгард Онлайн') +
    '</span>' + switcher;
  $('heading').hidden = id === 'continue'||id==='solo';
  $('heading').innerHTML = id === 'continue'||id==='solo' ? '' : '<div class="heading-line"><div><h1 id="page-title" tabindex="-1">' + esc(page.title) + '</h1></div>' +
    (isRealm && details?.player ? externalLink('К карте', context.map({ tile: query.get('tile'), unit: query.get('unit'),
      city: query.get('city'), tab: query.get('tab') })) : '') +
    '</div>' + (page.tabs ? '<nav class="tabs" aria-label="Вкладки раздела">' + page.tabs.map(([key, title]) =>
      '<a href="#' + esc(id === 'guide' ? context.guideRoute(id + '/' + key) : isRealm || (id === 'settings' && details?.player) ?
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
    (error.status === 401 ? link('Войти', 'account/login' + matchReturn(route).suffix, 'primary') :
      '<button class="primary" data-retry>Повторить</button>') + link('К мирам', 'worlds/open') + '</div></section>';
}

// Keep bookmarks per history entry. A branch can be opened more than once
// from different scroll positions, and no field value belongs in history.
function bookmark(link) {
  const source = link.closest('#main, #hall-nav, #phone-nav, #identity');
  if (!source || link.origin !== location.origin || link.href === location.href) return;
  const record = {
    source: source.id,
    link: Array.from(source.querySelectorAll('a')).indexOf(link),
    top: window.scrollY,
  };
  try { history.replaceState({ ...history.state, atlasLobby: record }, ''); }
  catch { /* Navigation is still available if history writes are restricted. */ }
}

function returnToLink(record) {
  const source = $(record?.source);
  if (!source) return false;
  const target = record.source === 'identity' ? $('account-chip') : source.querySelectorAll('a')[record.link];
  if (!target?.getClientRects().length) return false;
  target.focus({ preventScroll: true });
  window.scrollTo(0, record.top);
  const bounds = target.getBoundingClientRect();
  const bottom = $('phone-nav').getBoundingClientRect().height;
  if (bounds.bottom > innerHeight - bottom || bounds.top < 0) target.scrollIntoView({ block: 'center' });
  return true;
}

function loading() {
  $('surface').setAttribute('aria-busy', 'true');
  $('surface').innerHTML = '<section class="panel"><p role="status">Загружаем данные…</p></section>';
}

async function view({ refresh = false, focus = false, quiet = false, restore = false } = {}) {
  const ticket = ++pendingRoute;
  // The original atlas used these bookmarks to resume its own tutorial.
  if (['#lessons', '#learn'].includes(location.hash)) {
    location.replace(guideUrl);
    return;
  }
  if (location.hash === '#boosters') {
    const legacy = new URL('/?legacy=1#boosters', location.origin);
    const league = new URLSearchParams(location.search).get('league');
    if (league) legacy.searchParams.set('league', league);
    location.replace(legacy.href);
    return;
  }
  const route = parseRoute();
  clearTimeout(pollTimer);
  if (!quiet) loading();
  try {
    if (!catalogue || refresh) {
      const loaded = await api(cataloguePath);
      if (ticket !== pendingRoute) return;
      catalogue = loaded;
      fetchedAt = performance.now();
      applyCosmetics(catalogue.appearance);
    }
    const context = realmContext(route);
    if (route.id==='solo' || (route.id==='continue' && route.tab!=='events')) {
      try { context.save=await api('/api/solo?summary=1'); }
      catch(error){ if(route.id==='solo') throw error; }
      try {context.network=catalogue.resume?.player && localStorage.getItem('asgard.lastMode')==='shared';}catch{}
    }
    if (['continue','book','guide'].includes(route.id)) context.landing = await loadLanding(catalogue);
    if (ticket !== pendingRoute) return;
    currentContext = context;
    if (!quiet) header(context);
    const isPlaying = context.details?.player && !context.details.finished;
    const area = context.isRealm && isPlaying ? context.world : 'hall';
    if (area !== visitArea) {
      visitArea = area;
      document.dispatchEvent(new CustomEvent('asgard-visit', { detail: area }));
    }
    const restricted = context.isRealm && context.id !== 'guide' && !isPlaying;
    const data = restricted ? null : await route.page.load?.(api, route.tab, context);
    if (ticket !== pendingRoute) return;
    if (quiet && (busy || $('surface').contains(document.activeElement))) return;
    const html = restricted && catalogue.resume?.engine === 'league' ? '<section class="panel stack"><h2>Прежняя лига</h2>' + externalLink('К карте', catalogue.resume.play,'primary') + '</section>' : restricted ? '<section class="panel stack"><h2>Выберите активное королевство</h2><p>Чтобы управлять поселениями и отдавать приказы, сначала выберите мир и основайте столицу.</p>' +
      link('К мирам','worlds/open','primary') + '</section>' :
      route.page.render(route.tab, data ?? { catalogue }, context);
    $('surface').innerHTML = context.id==='continue' && context.tab!=='events' ? gateHome(context,html) : html;
    if (context.id === 'continue') {
      if (context.tab !== 'events' && landingStatus() === 'paused') {
        const previous = document.createElement('a');
        previous.id = 'gate-learn';
        previous.className = 'soft';
        previous.href = guideUrl;
        previous.textContent = 'Продолжить прежнее обучение в Северном атласе';
        const host = $('surface').querySelector('.byways, .chores, .next-saga, .hearth');
        host?.append(previous);
      }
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
    if (restore && returnToLink(history.state?.atlasLobby)) return;
    if (focus) {
      window.scrollTo(0,0);
      $('page-title')?.focus({ preventScroll: true });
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
  if (!form.matches('[data-endpoint], [data-kingdom-order], [data-solo-new]')) return;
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
    if (form.hasAttribute('data-solo-new')) {
      const {summary,gameId,revision}=initial.save;
      if(summary && !window.confirm('Заменить партию «'+summary.name+'»? Вернуть эту карту и приказы будет нельзя.')) return;
      const values=new FormData(form);
      const requestId=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
      const payload={action:'new',revision,gameId,requestId,name:values.get('name'),
        ...(values.get('seed') && {seed:Number(values.get('seed'))})};
      try {await api('/api/solo?summary=1',payload);}
      catch(error){
        if(error.status===409) await view({refresh:true});
        if(error.status && error.status<500) throw error;
        await api('/api/solo?summary=1',payload);
      }
      if(route===pendingRoute) location.assign('/kingdom?solo=1');
      return;
    } else if (form.hasAttribute('data-kingdom-order')) {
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
      if (['/api/account/login', '/api/account/register', '/api/account/logout'].includes(endpoint)) {
        visitArea = 'hall';
        document.dispatchEvent(new CustomEvent('asgard-visit', { detail: visitArea }));
      }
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
  if (target.matches('a[href]') && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    bookmark(target);
    // hashchange is queued. Retire the old form synchronously, otherwise a
    // quick edit (or autofill) can go into login instead of registration.
    if (target.matches('a[href^="#"]') && target.hash && target.href !== location.href && !target.target) {
      event.preventDefault();
      location.hash = target.hash;
      loading();
    }
  }
  if (target.matches('#profile-menu a')) $('profile-menu').open = false;
  if (target.hasAttribute('data-skip-course') && !busy) skipCourse(target);
  if (target.hasAttribute('data-retry')) view({ refresh: true, focus: true });
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
  const opened = document.querySelector('#profile-menu[open]') || event.target.closest?.('details[open]');
  if (opened) {
    event.preventDefault();
    opened.open = false;
    opened.querySelector('summary').focus();
  }
});
function closeProfile(event) {
  const profile = $('profile-menu');
  if (profile?.open && !profile.contains(event.target)) profile.open = false;
}
document.addEventListener('pointerdown', closeProfile);
document.addEventListener('focusin', closeProfile);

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
    const warning = node.closest('[data-warning]');
    if (warning && Number(node.dataset.until) <= now) warning.hidden = true;
    const text = remaining(Number(node.dataset.until) - now);
    if (text !== node.textContent) node.textContent = text;
  }
}
setInterval(refreshTimers, 15000);
document.addEventListener('visibilitychange', refreshTimers);
window.addEventListener('pageshow', event => { if (event.persisted) view({ refresh: true, restore: true }); });
window.addEventListener('hashchange', () => view({ focus: true, restore: true, refresh: parseRoute().id === 'continue' && Boolean(catalogue) }));
document.addEventListener('change', (event) => {
  if (event.target.id !== 'active-world' || !currentContext?.isRealm) return;
  const { id, tab } = currentContext;
  location.hash = scoped(id + '/' + tab, event.target.value);
});
view({ restore: true });
