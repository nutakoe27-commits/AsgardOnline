import { audioPanel } from './game-audio.mjs';
const mapStyleKey = 'asgard.map.style';
const checkboxSelector = 'input[data-detailed-graphics]';

function readDetailedGraphics(fallback) {
  try {
    return localStorage.getItem(mapStyleKey) !== 'schematic';
  } catch {
    return fallback;
  }
}

export let detailedGraphics = readDetailedGraphics(true);
export const graphicsChanges = new EventTarget();

function applyGraphics(enabled) {
  if (detailedGraphics === enabled) return;
  detailedGraphics = enabled;
  graphicsChanges.dispatchEvent(new Event('change'));
}

export function setDetailedGraphics(enabled) {
  try {
    localStorage.setItem(mapStyleKey, enabled ? 'painted' : 'schematic');
  } catch {}
  applyGraphics(enabled);
}

export function graphicsPanel() {
  return `<fieldset class="game-settings">
    <legend>Карта мира</legend>
    <label class="graphics-option">
      <span>Детализированная графика</span>
      <input type="checkbox" data-detailed-graphics aria-describedby="graphics-hint" ${detailedGraphics ? 'checked' : ''}>
    </label>
    <p id="graphics-hint">Снимите флажок, чтобы видеть схематичную карту с условными знаками. В обоих видах круг обозначает ресурс, квадрат — улучшение земли.</p>
  </fieldset>`;
}

export function settingsPanel() { return graphicsPanel() + audioPanel(); }

if (typeof window !== 'undefined') {
  document.addEventListener('change', event => {
    if (event.target.matches?.(checkboxSelector)) setDetailedGraphics(event.target.checked);
  });
  graphicsChanges.addEventListener('change', () => {
    for (const input of document.querySelectorAll(checkboxSelector)) input.checked = detailedGraphics;
  });
  const sync = () => applyGraphics(readDetailedGraphics(detailedGraphics));
  window.addEventListener('storage', event => {
    if (event.key === mapStyleKey || event.key === null) sync();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) sync();
  });
}
