import { retryTutorialReports } from './tutorial-stats.mjs';
// Send only the referring hostname. Heartbeats follow visible tabs, including guests in the hall.
if (/^https?:$/.test(location.protocol) && !document.documentElement.hasAttribute('data-training')) {
  const query = new URLSearchParams(location.search);
  const area = query.has('training')
    ? 'training'
    : location.pathname === '/play'
      ? query.get('world') || 'classic'
      : location.pathname === '/'
        ? 'hall'
        : 'archive';
  let source = '';
  try {
    source = new URL(document.referrer).hostname;
  } catch {}
  let pending = false;
  async function beat() {
    if (document.hidden || pending) return;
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
    }
  }
  retryTutorialReports();
  window.addEventListener('online', retryTutorialReports);
  beat();
  setInterval(beat, 45000);
  document.addEventListener('visibilitychange', beat);
  window.addEventListener('pageshow', beat);
}
