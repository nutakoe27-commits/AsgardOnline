// Online services are deliberately separate from the downloadable training client.
const world =
  location.pathname === '/play'
    ? new URLSearchParams(location.search).get('world') || 'classic'
    : 'menu';
const base = '/api/live/';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
let data,
  tab = 'mail',
  busy = false,
  reported = 0,
  revision = 0;
const pendingPurchases = new Map();
const dlg = document.createElement('dialog');
dlg.className = 'live-dialog';
dlg.innerHTML =
  '<header><h2>Связь с миром</h2><button type="button" aria-label="Закрыть">×</button></header><nav aria-label="Связь с миром"></nav><div class="live-content"></div><p role="status" class="live-status"></p>';
const banner = document.createElement('aside');
banner.className = 'live-banner';
banner.setAttribute('aria-live', 'polite');
banner.hidden = true;
document.body.append(banner, dlg);
const labels = { mail: 'Почта', shop: 'Магазин', chat: 'Чат', profile: 'Мой профиль' };
const amount = (o) =>
  Object.entries(o)
    .map(([k, v]) => esc(k) + ' × ' + esc(v))
    .join(' · ');
async function api(path, body) {
  const r = await fetch(base + path + '?world=' + encodeURIComponent(world), {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const d = await r.json();
  if (!r.ok) throw Object.assign(Error(d.error || 'Связь прервана.'), { status: r.status });
  return d;
}
function status(t) {
  dlg.querySelector('.live-status').textContent = t;
}
function paint() {
  const content = dlg.querySelector('.live-content');
  dlg.querySelector('nav').innerHTML = Object.entries(labels)
    .map(
      ([k, v]) =>
        '<button type="button" data-pane="' +
        k +
        '" ' +
        (tab === k ? 'aria-current="page"' : '') +
        '>' +
        v +
        '</button>'
    )
    .join('');
  if (!data) {
    content.textContent = 'Войдите в игровой аккаунт через главное меню.';
    return;
  }
  if (tab === 'mail') {
    content.innerHTML =
      data.messages
        .map(
          (m) =>
            '<article><h3>' +
            esc(m.title) +
            '</h3><small>' +
            esc(new Date(m.at).toLocaleString('ru-RU')) +
            '</small><p>' +
            esc(m.body) +
            '</p><small>' +
            amount(m.gift) +
            '</small> ' +
            (m.claimed
              ? 'Прочитано'
              : '<button data-claim="' +
                esc(m.id) +
                '">' +
                (Object.keys(m.gift).length ? 'Забрать вложения' : 'Прочитано') +
                '</button>') +
            '</article>'
        )
        .join('') || '<p>Писем пока нет.</p>';
  }
  if (tab === 'shop')
    content.innerHTML =
      '<p>Марки · ' +
      esc(data.assets.find((a) => a.asset === 'marks')?.amount || 0) +
      '</p>' +
      (data.offers
        .map(
          (o) =>
            '<article><h3>' +
            esc(o.title) +
            '</h3><p>' +
            amount(o.bundle) +
            '</p><button data-buy="' +
            esc(o.id) +
            '">Купить · ' +
            esc(o.cost) +
            ' марок</button></article>'
        )
        .join('') || '<p>Сейчас нет предложений.</p>');
  if (tab === 'chat')
    content.innerHTML =
      data.chat === null
        ? '<p>Чат временно выключен.</p>'
        : (data.chat
            .map(
              (m) =>
                '<article><strong>' +
                esc(m.name) +
                '</strong> <small>' +
                esc(new Date(m.at).toLocaleTimeString('ru-RU')) +
                '</small><p>' +
                esc(m.text) +
                '</p>' +
                (m.player !== data.player
                  ? '<button data-report="' + esc(m.player) + '">Пожаловаться</button>'
                  : '') +
                '</article>'
            )
            .join('') || '<p>Сообщений пока нет.</p>') +
          (data.muted
            ? '<p>Для аккаунта действует мут.</p>'
            : '<form data-live-form="chat"><label>Сообщение<input name="text" maxlength="400" required></label><button>Отправить</button></form>');
  if (tab === 'profile')
    content.innerHTML =
      '<p>ID игрока · <code>' +
      esc(data.player) +
      '</code></p><p>' +
      amount(Object.fromEntries(data.assets.map((v) => [v.asset, v.amount]))) +
      '</p><form data-live-form="email"><label>Контактная почта<input name="email" type="email" value="' +
      esc(data.email) +
      '"></label><button>Сохранить</button></form><form data-live-form="report"><label>ID игрока<input name="target" required></label><label>Причина жалобы<textarea name="text" minlength="4" maxlength="800" required></textarea></label><button>Отправить жалобу</button></form>' +
      (data.pushKey && 'PushManager' in window
        ? '<button data-subscribe>Включить push на этом устройстве</button>'
        : '');
}
async function refresh(force = false) {
  const serial = ++revision;
  try {
    const fresh = await api('feed');
    if (serial !== revision) return;
    data = fresh;
  } catch (e) {
    if (serial !== revision) return;
    if (e.status === 401 || e.status === 403) {
      data = null;
      banner.hidden = true;
    } else throw e;
  }
  if (data) {
    const notice = data.banners
      .map(
        (e) =>
          (e.kind === 'maintenance' && Date.now() < e.start
            ? 'Техработы с ' +
              new Date(e.start).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) +
              ' · '
            : '') +
          e.title +
          ' — ' +
          e.body
      )
      .join('   •   ');
    banner.textContent = notice;
    banner.hidden = !notice;
  }
  if (
    dlg.open &&
    (force || !dlg.contains(document.activeElement) || !document.activeElement.matches('input,textarea'))
  )
    paint();
}
document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-live-open]')) return;
  dlg.showModal();
  paint();
  try {
    await refresh(true);
  } catch (e) {
    status(e.message);
  }
});
dlg.querySelector('header button').onclick = () => dlg.close();
async function act(fn) {
  if (busy) return;
  busy = true;
  status('');
  try {
    await fn();
    await refresh(true);
    status('Готово.');
  } catch (e) {
    status(e.message);
  } finally {
    busy = false;
  }
}
dlg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.pane) {
    tab = b.dataset.pane;
    status('');
    paint();
    return;
  }
  if (b.dataset.claim) act(() => api('claim', { id: b.dataset.claim }));
  if (b.dataset.buy) {
    const o = data.offers.find((o) => o.id === b.dataset.buy);
    if (o)
      act(async () => {
        const key = [data.player, o.id, o.cost].join('/');
        const request = pendingPurchases.get(key) || crypto.randomUUID();
        pendingPurchases.set(key, request);
        try {
          await api('buy', { id: o.id, request, cost: o.cost });
          pendingPurchases.delete(key);
        } catch (error) {
          if (error.status >= 400 && error.status < 500) pendingPurchases.delete(key);
          throw error;
        }
      });
  }
  if (b.dataset.report) {
    const text = prompt('Что произошло?');
    if (text) act(() => api('report', { target: b.dataset.report, text }));
  }
  if (b.hasAttribute('data-subscribe'))
    act(async () => {
      if ((await Notification.requestPermission()) !== 'granted')
        throw Error('Разрешите уведомления в браузере.');
      const reg = await navigator.serviceWorker.register('/notifications.js');
      await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(data.pushKey.replace(/-/g, '+').replace(/_/g, '/')), (c) =>
        c.charCodeAt(0)
      );
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      await api('subscribe', { endpoint: sub.endpoint });
    });
});
dlg.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target.closest('[data-live-form]');
  if (f) act(() => api(f.dataset.liveForm, Object.fromEntries(new FormData(f))));
});
async function poll() {
  if (document.hidden) return;
  try {
    await refresh();
    if (!data) return;
    const t = performance.now();
    await api('ping');
    await api('heartbeat', {
      rtt: Math.min(60000, Math.round(performance.now() - t)),
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone
    });
  } catch {}
}
function report(m) {
  if (!data || Date.now() - reported < 60000) return;
  reported = Date.now();
  api('error', { message: String(m || 'Client error').slice(0, 180) }).catch(() => {});
}
window.addEventListener('error', (e) => report(e.message));
window.addEventListener('unhandledrejection', (e) => report(e.reason?.message));
if (new URLSearchParams(location.search).has('inbox')) {
  dlg.showModal();
  paint();
}
poll();
setInterval(poll, 15000);
