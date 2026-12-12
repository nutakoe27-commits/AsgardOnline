import { detailedGraphics, setDetailedGraphics } from './settings.mjs';
import { refreshAudioSettings } from './game-audio.mjs';

export const deviceSettingsKey = 'asgard.lobby.device.1';
export const shortcutLabels = {
  'map-nav': 'Карта', 'kingdom-nav': 'Королевство', commerce: 'Торговля', 'army-nav': 'Армии',
  'diplomacy-nav': 'Дипломатия', development: 'Знания', pantheon: 'Пантеон',
  'return-unit': 'К последней дружине', 'open-encyclopedia': 'Книга знаний',
};
const keys = { 'map-nav': 'M', 'kingdom-nav': 'C', commerce: 'E', 'army-nav': 'A',
  'diplomacy-nav': 'D', development: 'K', pantheon: 'G', 'return-unit': 'F', 'open-encyclopedia': 'H' };
export const deviceDefaults = {
  zoom: 100, painted: true, animation: true, textSize: 'regular', density: 'compact', hints: true,
  camera: 'all', confirmOrders: false, music: 42, effects: 66, ambient: 0, combat: 66, alerts: 66,
  contrast: false, relations: 'classic', motion: false, scale: 100, textAlerts: true, keys,
};
const enums = { textSize: ['regular', 'large', 'largest'], density: ['compact', 'expanded'],
  camera: ['all', 'keyboard'], relations: ['classic', 'contrast'] };
const limits = { zoom: [50, 200], scale: [75, 150], music: [0, 100], effects: [0, 100], ambient: [0, 100], combat: [0, 100], alerts: [0, 100] };
const defaultNotifications = { war: true, construction: true, trade: true };
export const deviceChanges = new EventTarget();
let notifications = defaultNotifications;
export const supportedLocale = (locale) => locale === 'en-GB' ? 'en-GB' : 'ru-RU';

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function normalize(next, old, strict) {
  const values = { ...old, keys: { ...old.keys } };
  for (const [field, raw] of Object.entries(next ?? {})) {
    if (field === 'keys') {
      const proposed = { ...old.keys };
      for (const [action, key] of Object.entries(raw ?? {})) {
        if (typeof key === 'string' && Object.hasOwn(keys, action) && /^[a-z]$/i.test(key))
          proposed[action] = key.toUpperCase();
        else if (strict) throw Error('Для горячих клавиш используйте латинские буквы.');
      }
      if (new Set(Object.values(proposed)).size === Object.keys(proposed).length) values.keys = proposed;
      else if (strict) throw Error('Назначьте каждому действию отдельную клавишу.');
      continue;
    }
    const limit = limits[field];
    const valid = Object.hasOwn(old, field) && (enums[field] ? enums[field].includes(raw) :
      limit ? Number.isInteger(raw) && raw >= limit[0] && raw <= limit[1] : typeof raw === 'boolean');
    if (valid) values[field] = raw;
    else if (strict) throw Error('Недопустимое значение настройки.');
  }
  return values;
}

export function deviceSettings() {
  const sound = read('asgard.sound.1');
  return normalize(read(deviceSettingsKey), { ...deviceDefaults, painted: detailedGraphics,
    music: Number.isInteger(sound?.music) && sound.music >= 0 && sound.music <= 100 ? sound.music : deviceDefaults.music,
    effects: Number.isInteger(sound?.effects) && sound.effects >= 0 && sound.effects <= 100 ? sound.effects : deviceDefaults.effects }, false);
}

export function accountPreferences(preferences) {
  notifications = { ...defaultNotifications, ...preferences };
}

export function permittedNotification(kind) {
  if (['battle', 'attack', 'threat', 'war', 'sighting'].includes(kind)) return notifications.war;
  if (['construction', 'built', 'project', 'completion', 'blocked'].includes(kind)) return notifications.construction;
  if (['trade', 'shipment', 'deal', 'market'].includes(kind)) return notifications.trade;
  return true;
}

export function applyDeviceSettings(device = deviceSettings()) {
  if (typeof document === 'undefined') return device;
  const root = document.documentElement;
  root.dataset.asgardContrast = device.contrast ? 'high' : 'normal';
  root.dataset.asgardMotion = device.motion || !device.animation ? 'reduced' : 'normal';
  root.dataset.asgardRelations = device.relations;
  root.dataset.asgardDensity = device.density;
  const factor = { regular: 1, large: 1.12, largest: 1.24 }[device.textSize] * device.scale / 100;
  root.style.fontSize = factor === 1 ? '' : (15 * factor).toFixed(2) + 'px';
  return device;
}

export function applyCosmetics(equipment) {
  if (typeof document === 'undefined') return;
  for (const key of ['emblems', 'banners', 'portraits', 'interface', 'settlements', 'seasonal']) {
    const tone = equipment?.[key]?.tone;
    if (typeof tone === 'string' && /^#[\da-f]{6}$/i.test(tone))
      document.documentElement.style.setProperty('--asgard-cosmetic-' + key, tone);
    else document.documentElement.style.removeProperty('--asgard-cosmetic-' + key);
  }
  document.documentElement.classList.toggle('asgard-silver-theme', equipment?.interface?.id === 'silver-theme');
}

export function saveDeviceSettings(update) {
  const value = normalize(update, deviceSettings(), true);
  // Retain the older clients' settings keys and update their active rendering.
  localStorage.setItem(deviceSettingsKey, JSON.stringify(value));
  localStorage.setItem('asgard.sound.1', JSON.stringify({ music: value.music, effects: value.effects,
    ambient: value.ambient, combat: value.combat, alerts: value.alerts }));
  refreshAudioSettings();
  setDetailedGraphics(value.painted);
  applyDeviceSettings(value);
  deviceChanges.dispatchEvent(new CustomEvent('change', { detail: value }));
  return value;
}

export function mapShortcuts(device = deviceSettings()) {
  return Object.fromEntries(Object.entries(device.keys).map(([action, key]) => ['Key' + key, action]));
}

if (typeof window !== 'undefined') {
  applyDeviceSettings();
  window.addEventListener('storage', (event) => {
    if (event.key !== deviceSettingsKey) return;
    const value = applyDeviceSettings();
    deviceChanges.dispatchEvent(new CustomEvent('change', { detail: value }));
  });
}
