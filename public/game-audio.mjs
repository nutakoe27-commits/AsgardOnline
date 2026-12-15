import { strike } from './action-sounds.mjs';

const prefKey = 'asgard.sound.1';
const layers = [
  { url: '/audio/urd.flac', position: 'asgard.urd.position', bus: 'music' },
  { url: '/audio/fenrir.flac', position: 'asgard.fenrir.position', bus: 'music' },
  { url: '/audio/fjord-watch.flac', position: 'asgard.ambient.position', bus: 'ambient' },
];
const defaults = { music: 42, effects: 66, ambient: 0, combat: 66, alerts: 66 };
const separate = ['combat', 'alerts'];
const acceptable = (value) => Number.isInteger(value) && value >= 0 && value <= 100;
let independent = false;
function readLevels() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(prefKey)); } catch {}
  independent = separate.some((key) => acceptable(saved?.[key]));
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [
    key, acceptable(saved?.[key]) ? saved[key] : separate.includes(key) && acceptable(saved?.effects) ? saved.effects : fallback
  ]));
}
let levels = readLevels();
let context, buses, enemyVisible = false, danger = false, transitionTimer;
let leaving = false;
let actionCount = 0, lastCue = '', lastAt = -Infinity, awake = false;
for (const layer of layers) {
  layer.offset = 0;
  try {
    const saved = Number(sessionStorage.getItem(layer.position));
    if (Number.isFinite(saved) && saved > 0) layer.offset = saved;
  } catch {}
}

// A brief pass over a map edge should not interrupt the score.
export function setEnemyInView(visible) {
  if (visible === enemyVisible) return;
  enemyVisible = visible;
  clearTimeout(transitionTimer);
  if (visible === danger) return;
  transitionTimer = setTimeout(() => {
    danger = visible;
    syncTheme();
  }, visible ? 400 : 1750);
}

function updateGains() {
  if (!context) return;
  for (const [key, bus] of Object.entries(buses)) {
    bus.gain.setTargetAtTime((levels[key] / 100) ** 1.6 * (key === 'music' ? .83 : .64), context.currentTime, .018);
  }
}
function stopLayer(layer) {
  if (!layer.source) return;
  layer.offset = (context.currentTime - layer.startedAt) % layer.buffer.duration;
  try { sessionStorage.setItem(layer.position, String(layer.offset)); } catch {}
  layer.source.stop();
  layer.source.disconnect();
  layer.gain.disconnect();
  layer.source = null;
}
const stopTheme = () => layers.forEach(stopLayer);
function startLayer(layer) {
  if (layer.source) return;
  if (!layer.buffer) {
    if (leaving || layer.loading || layer.retryAfter > Date.now()) return;
    layer.loading = true;
    fetch(layer.url).then(response => {
      if (!response.ok) throw Error('theme');
      return response.arrayBuffer();
    }).then(bytes => context.decodeAudioData(bytes)).then(buffer => {
      layer.buffer = buffer;
      syncTheme();
    }).catch(() => {
      layer.retryAfter = Date.now() + 15000;
      setTimeout(syncTheme, 15050);
    }).finally(() => { layer.loading = false; });
    return;
  }
  layer.gain = context.createGain();
  layer.gain.gain.value = 0;
  layer.gain.connect(buses[layer.bus]);
  layer.source = context.createBufferSource();
  layer.source.buffer = layer.buffer;
  layer.source.loop = true;
  layer.source.connect(layer.gain);
  layer.from = layer.to = 0;
  layer.when = context.currentTime;
  const offset = layer.offset % layer.buffer.duration;
  layer.startedAt = context.currentTime - offset;
  layer.source.start(0, offset);
}
function fade(layer, to, seconds) {
  if (!layer.source || layer.to === to) return;
  const now = context.currentTime;
  const fraction = Math.min(1, (now-layer.when) / (layer.seconds || 1));
  const from = layer.from + (layer.to-layer.from)*fraction;
  const gain = layer.gain.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(from, now);
  gain.linearRampToValueAtTime(to, now + seconds);
  Object.assign(layer, {from, to, when:now, seconds});
}
function syncTheme() {
  if (!context || context.state !== 'running' || document.hidden || !awake) {
    stopTheme();
    return;
  }
  const [main, threat, ambient] = layers;
  if (levels.ambient) { startLayer(ambient); fade(ambient, 1, .6); }
  else stopLayer(ambient);
  if (!levels.music) { stopLayer(main); stopLayer(threat); return; }
  startLayer(main);
  if (danger) startLayer(threat);
  // Keep the main theme audible until the threat track has actually decoded.
  const alert = !!threat.source && (danger || !main.source);
  fade(main, alert ? 0 : 1, alert || threat.source ? 3 : .45);
  fade(threat, alert ? 1 : 0, 3);
}
function wake() {
  if (document.hidden || !Object.values(levels).some(Boolean)) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      context = new Audio();
      // WebKit can resolve resume() between beforeunload and pagehide, when it
      // already rejects new fetches. Keep playing until sleep() saves the offset.
      window.addEventListener('beforeunload', () => { leaving = true; });
      buses = Object.fromEntries(Object.keys(defaults).map((key) => {
        const bus = context.createGain();
        bus.gain.value = 0;
        bus.connect(context.destination);
        return [key, bus];
      }));
      updateGains();
      context.addEventListener('statechange', syncTheme);
    }
    leaving = false; // pageshow, or new input if the navigation was cancelled.
    awake = true;
    if (context.state !== 'running') context.resume().then(syncTheme).catch(() => {});
    else syncTheme();
  } catch { /* Audio is optional on restricted devices. */ }
}
function sleep() {
  awake = false;
  stopTheme();
  if (context && context.state !== 'closed') context.suspend().catch(() => {});
}
export function beginSoundAction() { actionCount++; }
export function sound(cue, bus = ['fight', 'shot', 'siege'].includes(cue) ? 'combat' : cue === 'alarm' ? 'alerts' : 'effects') {
  if (!context || !awake || document.hidden || !levels[bus]) return;
  if (context.state !== 'running' && !navigator.userActivation?.isActive) return;
  const now = performance.now();
  if (cue === lastCue && now - lastAt < (cue === 'tap' ? 70 : 100)) return;
  lastCue = cue;
  lastAt = now;
  strike(context, buses[bus], cue);
}
export function refreshAudioSettings() {
  levels = readLevels();
  if (typeof document !== 'undefined') applyLevels();
}

export function audioPanel() {
  return '<fieldset class="game-settings audio-settings"><legend>Звук</legend>' +
    [['music','Музыка'], ['effects','Звуки действий']].map(([key, title]) =>
      '<label><span>' + title + '</span><output>' + levels[key] + ' %</output>' +
      '<input type="range" min="0" max="100" step="1" data-volume="' + key + '" value="' + levels[key] +
      '" aria-label="' + title + '"></label>').join('') +
    '<small>На нуле звук выключен.</small></fieldset>';
}
function applyLevels(interactive = false) {
  syncControls();
  updateGains();
  if (!Object.values(levels).some(Boolean)) {
    sleep();
    return;
  }
  if (interactive || context) wake();
  syncTheme();
}

function controlCue(button) {
  if (button.matches('summary, [data-tab], [data-lesson], [data-act="article"], [data-act="bookLink"], #open-book')) return 'page';
  if (button.matches('[data-act="unit"], [data-act="pickUnit"], [data-act="rosterPick"]')) return 'unit';
  if (button.matches('#close, [data-act="resumeMap"], [data-act="cancelTarget"], button.close')) return 'close';
  return 'tap';
}

function wakeFromInput(event) {
  const link = event.target?.closest?.('a[href]');
  if (link && (event.type !== 'keydown' || event.key === 'Enter')) {
    const target = new URL(link.href, location.href);
    if (target.origin !== location.origin || target.pathname !== location.pathname || target.search !== location.search) return;
  }
  wake();
}

function syncControls() {
  for (const input of document.querySelectorAll('input[data-volume]')) {
    const level = levels[input.dataset.volume];
    input.value = level;
    input.previousElementSibling.value = level + ' %';
    input.setAttribute('aria-valuetext', level + ' %');
  }
}
if (typeof window !== 'undefined') {
  const archivePanel = document.querySelector('[data-archive-audio]');
  if (archivePanel) archivePanel.outerHTML = audioPanel();
  for (const event of ['pointerup','click','keydown']) window.addEventListener(event, wakeFromInput, {capture:true});
  window.addEventListener('pagehide', sleep);
  const restore = () => { if (context || layers.some(layer => layer.offset > 0) || navigator.userActivation?.hasBeenActive) wake(); };
  window.addEventListener('pageshow', restore);
  document.addEventListener('visibilitychange', () => document.hidden ? sleep() : restore());
  window.addEventListener('storage', event => {
    if (event.key !== prefKey && event.key !== null) return;
    refreshAudioSettings();
  });
  document.addEventListener('input', event => {
    const key = event.target.dataset?.volume;
    if (!Object.hasOwn(defaults, key)) return;
    levels[key] = event.target.valueAsNumber;
    if (key === 'effects' && !independent) {
      levels.combat = levels.effects;
      levels.alerts = levels.effects;
    }
    const saved = independent ? levels : { music: levels.music, effects: levels.effects };
    try { localStorage.setItem(prefKey, JSON.stringify(saved)); } catch {}
    applyLevels(true);
  });
  document.addEventListener('change', event => {
    if (event.target.dataset?.volume === 'effects') sound('unit');
    else if (!event.target.dataset?.volume && event.target.matches?.('select, input[type="range"]')) sound('tap');
  });
  document.addEventListener('cancel', () => sound('close'), true);
  document.addEventListener('click', event => {
    const button = event.target.closest?.('button, a[href], summary, [role="button"], input[type="checkbox"], input[type="radio"]');
    if (!button || button.matches(':disabled, [aria-disabled="true"]')) return;
    const turn = actionCount;
    // Command handlers claim their click synchronously; only the server result is sounded.
    setTimeout(() => { if (turn === actionCount && !event.defaultPrevented) sound(controlCue(button)); }, 0);
  }, true);
}
