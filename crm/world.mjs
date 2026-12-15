// The editor exposes game values with stable targets. It never accepts a path into the simulation.
import { rules } from '../public/season-rules.mjs';

const fields = {
  world: {
    admissions: ['Приём новых домов', 0, 1, 1],
    orders: ['Приём приказов игроков', 0, 1, 1],
    production: ['Производство городов, %', 10, 500, 100],
    food: ['Пища городов, %', 10, 500, 100],
    science: ['Наука городов, %', 10, 500, 100],
    damage: ['Урон в бою, %', 10, 300, 100],
    reload: ['Время перезарядки, %', 10, 300, 100],
    hurry: ['Стоимость срочного производства, %', 10, 300, 100],
  },
  house: {
    gold: ['Казна', 0, 1e9],
    science: ['Запас науки', 0, 1e9],
    culture: ['Культура', 0, 1e9],
    faith: ['Вера', 0, 1e9],
  },
  city: {
    pop: ['Население', 1, 1000],
    food: ['Запас пищи', 0, 1e7],
    prod: ['Накопленное производство', 0, 1e7],
    hp: ['Прочность стен', 1, 180],
  },
  unit: { hp: ['Здоровье', 1, 100], xp: ['Опыт', 0, 100000] },
};
export const worldSpeed = { min: 1, max: 240, value: 1 };
export const midgardSpeeds = [1, 2, 5, 10, 20, 60];
export const midgardCrowns = { min: 0, max: 16, value: 1 };

export function worldCrowns(count = midgardCrowns.value) {
  if (!Number.isInteger(count) || count < midgardCrowns.min || count > midgardCrowns.max)
    throw Error('Укажите целое число ИИ-королевств от 0 до 16.');
  return count;
}
export function worldTitle(value) {
  const title =
    typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ') : '';
  if (!title || title.length > 48 || /[\p{Cc}\p{Cf}]/u.test(title))
    throw Error('Укажите название до 48 символов.');
  return title;
}
export function midgardWorldSettings(input) {
  const title = worldTitle(input.title);
  const { speed = 1, startsAt = null, admissions = true } = input;
  if (!midgardSpeeds.includes(speed)) throw Error('Выберите скорость мира из списка.');
  if (startsAt !== null && (!Number.isSafeInteger(startsAt) || startsAt < 0 || startsAt >= 8.64e15 - 31 * 86_400_000))
    throw Error('Укажите корректную дату открытия.');
  if (typeof admissions !== 'boolean') throw Error('Укажите, принимаются ли новые кланы.');
  if (Object.hasOwn(input, 'rules') || Object.hasOwn(input, 'rulesBuild'))
    throw Error('Для Мидгарда действуют текущие правила игры. Обновите форму нового сервера.');
  return { title, speed, startsAt, admissions, crowns: worldCrowns(input.crowns) };
}
export function worldSettings(input) {
  const title=worldTitle(input.title);
  const speed = input.speed;
  if (!Number.isInteger(speed) || speed < worldSpeed.min || speed > worldSpeed.max)
    throw Error('Скорость должна быть целым числом от 1 до 240.');
  const values = input.rules ?? {};
  if (
    typeof values !== 'object' ||
    Array.isArray(values) ||
    Object.keys(values).some((key) => !Object.hasOwn(fields.world, key))
  )
    throw Error('Неизвестные правила сервера.');
  const rules = {};
  for (const [key, [label, min, max, fallback]] of Object.entries(fields.world)) {
    const value = Object.hasOwn(values, key) ? values[key] : fallback;
    if (!Number.isInteger(value) || value < min || value > max)
      throw Error(label + ' — допустимо от ' + min + ' до ' + max + '.');
    rules[key] = value;
  }
  const rulesBuild = input.rulesBuild ?? null;
  if (rulesBuild !== null && (typeof rulesBuild !== 'string' || !/^[0-9a-f]{32}$/.test(rulesBuild)))
    throw Error('Выберите сборку правил из библиотеки.');
  return { title, speed, rules, rulesBuild };
}

function getTarget(w, type, id) {
  if (!Object.hasOwn(fields, type) || !Number.isSafeInteger(id)) throw Error('Неизвестная цель.');
  if (type === 'world' && id === 0) return { data: w.crmRules || {}, name: 'Правила мира', owner: 0 };
  const data =
    type === 'house'
      ? w.houses[id - 1]
      : type === 'city'
        ? w.cities[id]
        : type === 'unit'
          ? w.units[id]
          : null;
  if (!data) throw Error('Объект больше не существует.');
  return {
    data,
    name: data.name || rules.units[data.type]?.ru || String(id),
    owner: data.owner ?? data.seat,
  };
}
export function editor(w, type, id) {
  const { data, name, owner } = getTarget(w, type, id);
  return {
    type,
    id,
    name,
    owner,
    fields: Object.entries(fields[type]).map(([key, [label, min, max, fallback]]) => ({
      key,
      label,
      min,
      max,
      value: data[key] ?? fallback ?? 0,
    })),
  };
}
export function inspectEdit(w, edit) {
  const target = editor(w, edit.type, edit.id);
  const field = target.fields.find((f) => f.key === edit.field);
  if (!field || !Number.isSafeInteger(edit.value) || edit.value < field.min || edit.value > field.max)
    throw Error('Значение вне допустимого диапазона.');
  if (target.owner !== edit.owner || field.value !== edit.before)
    throw Object.assign(Error('Значение или владелец изменились. Обновите карточку.'), { status: 409 });
  if (field.value === edit.value) throw Error('Укажите новое значение.');
  return { name: target.name, label: field.label };
}
export function applyEdit(w, edit) {
  const target = edit.type === 'world' ? (w.crmRules ??= {}) : getTarget(w, edit.type, edit.id).data;
  target[edit.field] = edit.value;
  w.crmRevision = (w.crmRevision || 0) + 1;
  w.revision++;
}
export function objectList(w, type, query, page, house) {
  if (!['house', 'city', 'unit'].includes(type)) throw Error('Неизвестная категория.');
  const rows =
    type === 'house' ? w.houses : type === 'city' ? Object.values(w.cities) : Object.values(w.units);
  const matches = [];
  let total = 0;
  for (const item of rows) {
    const owner = item.owner ?? item.seat;
    const id = type === 'house' ? item.seat : type === 'city' ? item.k : item.id;
    const name = item.name || rules.units[item.type]?.ru || String(id);
    if (
      (!house || owner === house) &&
      (!query || String(id) === query || name.toLocaleLowerCase('ru').includes(query))
    ) {
      if (total >= page * 25 && matches.length < 25)
        matches.push({ id, name, house: w.houses[owner - 1]?.name });
      total++;
    }
  }
  return { rows: matches, total };
}
