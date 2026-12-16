import { retryTutorialReports } from './tutorial-stats.mjs';
// Send only the referring hostname. Heartbeats follow visible tabs, including guests in the hall.
if (/^https?:$/.test(location.protocol) && !document.documentElement.hasAttribute('data-training')) {
  const query = new URLSearchParams(location.search);
  // The shared map reports its world only after the server accepts the session.
  function initialArea() {
    if (location.pathname === '/kingdom' && query.get('solo') === '1') return null;
    if (location.pathname === '/kingdom') return query.get('mode') === 'shared' ? null : 'training';
    if (query.has('training')) return 'training';
    if (location.pathname === '/play') return query.get('world') || 'classic';
    if (location.pathname === '/' || location.pathname === '/lobby') return 'hall';
    return 'archive';
  }
  let area = initialArea();
  let source = '';
  try {
    source = new URL(document.referrer).hostname;
  } catch {}
  let pending = false, changed = false;
  async function beat() {
    if (!area || document.hidden || pending) return;
    pending = true;
    try {
      const response = await fetch('/api/visit', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ area, source }),
      });
      if (response.ok) source = '';
    } catch {
      // A failed heartbeat can be retried when the visible tab next checks in.
    } finally {
      pending = false;
      if (changed) {
        changed = false;
        beat();
      }
    }
  }
  document.addEventListener('asgard-visit', (event) => {
    area = event.detail;
    if(location.pathname==='/kingdom' && area && area!=='hall' && area!=='training'){
      try{ localStorage.setItem('asgard.lastMode',area==='solo'?'solo':'shared'); }catch{}
    }
    if (pending) changed = true;
    else beat();
  });
  retryTutorialReports();
  window.addEventListener('online', retryTutorialReports);
  beat();
  setInterval(beat, 45000);
  document.addEventListener('visibilitychange', beat);
  window.addEventListener('pageshow', beat);
}
