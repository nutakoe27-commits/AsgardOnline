import { strike } from './action-sounds.mjs';

const themeURL = '/audio/fjord-watch.flac';
const prefKey = 'asgard.sound.1', positionKey = 'asgard.fjord-watch.position';
const defaults = { music: 42, effects: 66 };
function readLevels() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(prefKey)); } catch {}
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [
    key, Number.isInteger(saved?.[key]) && saved[key] >= 0 && saved[key] <= 100 ? saved[key] : fallback
  ]));
}
let levels = readLevels();
let context, music, effects, buffer, loading, source, startedAt, offset = 0, retryAfter = 0;
let actionCount = 0, lastCue = '', lastAt = -Infinity, awake = false;
try { offset = Math.max(0, Number(sessionStorage.getItem(positionKey)) || 0); } catch {}

function updateGains() {
  if (!context) return;
  for (const [key, bus] of [['music', music], ['effects', effects]]) {
    bus.gain.setTargetAtTime((levels[key] / 100) ** 1.6 * (key === 'effects' ? .64 : .83), context.currentTime, .018);
  }
}
function savePosition() {
  if (source) offset = (context.currentTime - startedAt) % buffer.duration;
  try { sessionStorage.setItem(positionKey, String(offset)); } catch {}
}
function stopTheme() {
  if (!source) return;
  savePosition();
  source.stop();
  source.disconnect();
  source = null;
}
function syncTheme() {
  if (!context || context.state !== 'running' || document.hidden || !levels.music || !awake) {
    stopTheme();
    return;
  }
  if (source) return;
  if (buffer) {
    source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(music);
    const position = offset % buffer.duration;
    startedAt = context.currentTime - position;
    source.start(0, position);
  } else if (!loading && Date.now() >= retryAfter) {
    loading = fetch(themeURL).then(response => {
      if (!response.ok) throw Error('theme');
      return response.arrayBuffer();
    }).then(bytes => context.decodeAudioData(bytes)).then(decoded => {
      buffer = decoded;
      syncTheme();
    }).catch(() => { retryAfter = Date.now() + 15000; }).finally(() => { loading = null; });
  }
}
function wake() {
  if (document.hidden || (!levels.music && !levels.effects)) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      context = new Audio();
      music = context.createGain();
      effects = context.createGain();
      music.gain.value = effects.gain.value = 0;
      music.connect(context.destination);
      effects.connect(context.destination);
      updateGains();
      context.addEventListener('statechange', syncTheme);
    }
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
export function sound(cue) {
  if (!context || !awake || document.hidden || !levels.effects) return;
  if (context.state !== 'running' && !navigator.userActivation?.isActive) return;
  const now = performance.now();
  if (cue === lastCue && now - lastAt < (cue === 'tap' ? 70 : 100)) return;
  lastCue = cue;
  lastAt = now;
  strike(context, effects, cue);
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
  if (!levels.music && !levels.effects) {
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
  for (const event of ['pointerup','click','keydown']) window.addEventListener(event, wake, {capture:true});
  window.addEventListener('pagehide', sleep);
  const restore = () => { if (context || offset > 0 || navigator.userActivation?.hasBeenActive) wake(); };
  window.addEventListener('pageshow', restore);
  document.addEventListener('visibilitychange', () => document.hidden ? sleep() : restore());
  window.addEventListener('storage', event => {
    if (event.key !== prefKey && event.key !== null) return;
    levels = readLevels();
    applyLevels();
  });
  document.addEventListener('input', event => {
    const key = event.target.dataset?.volume;
    if (!Object.hasOwn(defaults, key)) return;
    levels[key] = event.target.valueAsNumber;
    try { localStorage.setItem(prefKey, JSON.stringify(levels)); } catch {}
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
