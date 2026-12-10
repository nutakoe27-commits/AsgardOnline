// The delivery controls also run in previously staged clients.
const loaded = document.querySelector('meta[name="asgard-release"]')?.content;
let pending,
  dismissed,
  notice,
  checking = false,
  checkedAt = 0;
async function check() {
  if (!loaded || document.hidden || checking || Date.now() - checkedAt < 20000) return;
  checking = true;
  checkedAt = Date.now();
  try {
    const response = await fetch('/api/release', { cache: 'no-store' });
    if (!response.ok) return;
    const { build } = await response.json();
    if (typeof build !== 'string') return;
    if (build === pending) return;
    pending = build;
    notice?.remove();
    if (build === loaded || build === dismissed) return;
    notice = document.createElement('div');
    const shadow = notice.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>
      :host{all:initial;position:fixed;top:max(.5rem,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:10000}
      section{display:flex;align-items:center;gap:.45rem;background:#1a3033;color:#f9eed1;border:1px solid #c5aa70;
        padding:.4rem .55rem;box-shadow:0 3px 14px #0005;font:14px/1.3 var(--ui-font, system-ui);width:max-content;max-width:92vw;box-sizing:border-box}
      button{color:inherit;background:#344b49;border:1px solid #aa956a;border-radius:3px;padding:.4rem;cursor:pointer}
      button:focus-visible{outline:2px solid #ffe49f} </style><section aria-label="Обновление игры">
      <span role="status">Доступна другая версия игры</span><button>Обновить</button><button aria-label="Отложить обновление">×</button></section>`;
    const [reload, later] = shadow.querySelectorAll('button');
    reload.onclick = () => location.reload();
    later.onclick = () => {
      dismissed = build;
      notice.remove();
    };
    document.body.append(notice);
  } catch {
    /* The current session also works while reconnecting. */
  } finally {
    checking = false;
  }
}
document.addEventListener('visibilitychange', check);
setInterval(check, 60000);
