import { tutorialStage } from './tutorial-stages.mjs';

const prefix = 'asgard.tutorial.report.1.';
const sending = new Map();
const onlineEdition = () => /^https?:$/.test(location.protocol) && !document.documentElement.hasAttribute('data-training');

async function deliver(key, body) {
  // A newer cumulative snapshot can go out during pagehide while an older one is in flight.
  if (sending.get(key) === body) return;
  sending.set(key, body);
  try {
    const response = await fetch('/api/tutorial-progress', {
      method:'POST', headers:{'Content-Type':'application/json'}, credentials:'same-origin', keepalive:true, body
    });
    if ((response.ok || response.status === 400) && localStorage.getItem(key) === body) localStorage.removeItem(key);
  } catch { /* Retry the durable copy when this browser next opens the game. */ }
  finally { if (sending.get(key) === body) sending.delete(key); }
}
export function retryTutorialReports() {
  if (!onlineEdition()) return;
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) {
        const body = localStorage.getItem(key);
        if (body) void deliver(key, body);
      }
    }
  } catch {}
}

export function tutorialRecorder(world) {
  if (!onlineEdition()) return null;
  const session = crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
  const key = prefix + session;
  const marks = new Map();
  let current, last = performance.now(), visible = !document.hidden, seq = 0, exited = false;
  let lastWarning = -Infinity, finished = false;
  function tick() {
    const now = performance.now();
    if (current && visible && !finished) marks.get(current)[1] += Math.min(60000, Math.round(now-last));
    last = now;
  }
  function flush() {
    if (!current) return;
    const body = JSON.stringify({world, session, seq:++seq, exited, steps:[...marks.values()]});
    try { localStorage.setItem(key, body); } catch {}
    void deliver(key, body);
  }
  const clock = setInterval(() => { if (!document.hidden && !finished) { tick(); flush(); } }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (finished) return;
    tick(); visible = !document.hidden;
    flush();
  });
  window.addEventListener('pagehide', () => { if (!finished) { tick(); visible = false; flush(); } });
  window.addEventListener('pageshow', () => { last = performance.now(); visible = !document.hidden; });
  return {
    step(raw) {
      const stage = tutorialStage(raw);
      if (!stage || stage === current || finished) return;
      tick(); current = stage;
      if (!marks.has(stage)) marks.set(stage, [stage, 0, 0]);
      if (stage === 'free') { finished = true; clearInterval(clock); }
      flush();
    },
    warning() {
      if (!current || finished || performance.now()-lastWarning < 650) return;
      lastWarning = performance.now();
      marks.get(current)[2]++;
    },
    exit() { if (!finished) { tick(); exited = true; flush(); } }
  };
}
