import { button, esc, fmt, statName, titleOf } from './league-council.mjs';
import { col, row } from './league-map.mjs';
import { taskTimeline, followingOrder, productionRate, harvestAt } from './planning.mjs';
import { rules as R } from './season-rules.mjs';

export const position = (k) => col(k) + ' / ' + row(k);
export const timeTag = (at) =>
  at == null ? 'срок неизвестен' : '<time data-arrival="' + at + '"></time>';
export const taskName = (t) =>
  t.kind === 'work'
    ? titleOf(t.name)
    : {
        recover: 'Лечиться до полного здоровья',
        move: 'Перейти',
        fort: 'Занять оборону',
        attack: 'Обстрелять',
        assault: 'Атаковать',
        found: 'Основать город'
      }[t.kind];

const yieldNames = {food:'к пище', production:'к производству', science:'к науке', gold:'к золоту', culture:'к культуре', faith:'к вере', happiness:'к счастью'};
function yieldChange(delta = {}) {
  return Object.entries(delta)
    .map(([name, value]) => (value > 0 ? '+' : '') + fmt(value) + ' ' + (yieldNames[name] || statName[name]))
    .join(', ');
}
export const fieldBattleHint = 'Бой продолжается до гибели отряда, отмены атаки или отхода защитника.';
export function choicePanel(plan, id, duration, guided, suggestion, intent) {
  const choices = plan.choices;
  const suggested = suggestion && choices.find(t => t.kind === suggestion.kind && t.name === suggestion.name);
  const pick = choices[plan.choice] || suggested || choices.find(t => t.kind === intent) || choices[0];
  const combat = ['attack', 'assault'].includes(pick.kind);
  const label = taskName(pick);
  const gain = yieldChange(pick.gain);
  const lines = [];
  if (pick.kind === 'work') {
    if (gain) lines.push(gain + ' на земле при обработке.');
    if (pick.city) {
      const cityGain = yieldChange(pick.city.delta);
      lines.push(pick.city.name + ' · ' + (cityGain ? cityGain + ' за сбор' :
        pick.city.worked ? 'доход прежний' : 'участок пока без горожанина'));
    }
    lines.push('Дорога ' + duration(plan.ms) + ' · работа ' + duration(pick.ms - plan.ms));
  } else if (combat) {
    lines.push('Цель · ' + plan.opponent);
    if (pick.kind === 'assault' && plan.prisoner) lines.push('Отряд возьмёт гражданского в плен.');
    else lines.push(pick.mark?.startsWith('site/') ? 'Атака укрепления продолжится автоматически.' : fieldBattleHint);
  } else if (intent === 'move' && pick.kind === 'move') lines.push('Разведчик откроет местность по пути.');
  const order = { id, k:plan.k, from:plan.from, kind:pick.kind, name:pick.name, mark:pick.mark };
  return '<div class="route-order"><header><strong>' + esc(label) + ' · ' + position(plan.k) +
    '</strong><small>' + (combat ? 'Начало атаки' : pick.kind === 'move' ? 'Прибытие' : 'Завершение') +
    ' ≈ ' + ('<time data-arrival="' + (plan.departure + pick.ms) + '" data-depart="' + plan.departure + '" data-delay="' + pick.ms + '"></time>') + '</small></header><div class="route-details">' +
    (choices.length > 1 ? '<div class="task-picker" aria-label="Действие на земле">' +
      choices.map((t, i) => button(taskName(t), 'chooseTask', {i}, t === pick ? 'active' : '', t === pick)).join('') + '</div>' : '') +
    lines.map(text => '<p>' + esc(text) + '</p>').join('') + '</div><footer>' +
    button(pick.kind === 'work' ? 'Поручить улучшение' : combat ? 'Подтвердить атаку' : 'Добавить поручение', 'issueTask', order, 'primary') + (guided ? button('Другой участок', 'firstChoices') : '') + button(guided ? 'Пропустить' : 'Отмена', 'cancelTarget') +
    '</footer></div>';
}

export function taskDesk(u, now) {
  if (u.hold?.steps.length) {
    const steps = u.hold.steps,
      serial = steps[0].serial;
    return (
      '<p><strong>План приостановлен</strong> · ' +
      esc(u.hold.reason) +
      '</p><ol>' +
      steps.map((t) => '<li>' + esc(taskName(t)) + ' · ' + position(t.k) + '</li>').join('') +
      '</ol>' +
      button('Повторить поручение', 'order', { action: 'resumeTasks', id: u.id, serial }, 'primary') +
      button('Пропустить поручение', 'order', { action: 'resumeTasks', id: u.id, serial, skip: true }) +
      button('Снять весь план', 'order', { action: 'stop', id: u.id })
    );
  }
  const line = taskTimeline(u, now);
  const current = u.itinerary?.length
    ? 'Переход к ' + position(u.itinerary.at(-1).path.at(-1))
    : u.job === 'reload'
      ? 'Ожидает перезарядки'
      : u.job === 'recover'
        ? 'Лечится до полного здоровья'
        : u.job
          ? titleOf(u.job)
          : u.fort
            ? 'На укреплённой позиции'
            : 'Готов к приказу';
  return (
    '<p class="current-task"><b>' +
    esc(current) +
    '</b> ' +
    (u.due ? timeTag(u.itinerary?.at(-1)?.arrival || u.ready || u.due) : '') +
    '</p>' +
    (line.length
      ? '<ol class="orders-list">' +
        line
          .map(
            (t, i) =>
              '<li><div><b>' +
              esc(taskName(t)) +
              ' · ' +
              position(t.k) +
              '</b><small>≈ ' +
              timeTag(t.at) +
              '</small></div>' +
              button(i === line.length - 1 ? 'Убрать' : 'Убрать эту и следующие', 'order', {
                action: 'trimTasks',
                id: u.id,
                serial: t.serial
              }) +
              '</li>'
          )
          .join('') +
        '</ol>'
      : '') +
    (followingOrder(u) ? button('Добавить поручение на карте', 'target', { kind: 'task', id: u.id }, 'primary wide') : '') +
    (u.due ? button('Отменить приказ и план', 'order', { action: 'stop', id: u.id }, 'wide') : '') +
    (line.length ? '<p class="plan-note">Приказы идут сверху вниз. Можно убрать последний приказ или весь оставшийся путь.</p>' :
      '<p class="plan-note">Сначала выберите землю, затем действие. Отряд сам дойдёт до места выполнения.</p>')
  );
}

export function toolsForecast(h, c, now) {
  const n = c.queue[0],
    project = R.units[n] || R.buildings[n];
  if (!project || c.prod >= project.cost) return '';
  const missing = project.cost - c.prod,
    gain = Math.min(8, missing);
  const before = harvestAt(h, now, missing, productionRate(c, n)),
    after = harvestAt(h, now, missing - gain, productionRate(c, n));
  return (
    '<strong>Набор мастера · +' +
    fmt(gain) +
    ' производства</strong>' +
    '<p>Осталось ≈ ' +
    timeTag(before) +
    ' → <span>С набором ≈ ' +
    timeTag(after) +
    '</span></p>' +
    (missing <= 8
      ? '<small>Набор покроет стоимость. Ближайший сбор через ' +
        timeTag(harvestAt(h, now, 0, 1)) +
        (R.units[n]
          ? '. Для выхода отряда нужно свободное место.'
          : '. На этом сборе здание будет готово.') +
        '</small>'
      : before === after
        ? '<small>Срок завершения останется прежним.</small>'
        : '')
  );
}

export function returnReport(entries) {
  if (!entries.length) return '';
  const priority = {
    siege: 0,
    loss: 0,
    combat: 1,
    sighting: 1,
    blocked: 2,
    research: 3,
    build: 4,
    work: 5,
    march: 6
  };
  const sorted = [...entries].sort((a, b) => priority[a.kind] - priority[b.kind] || b.id - a.id);
  const link = (e) => button(e.text + ' ›', 'visitDispatch', { kind: e.kind, k: e.k, unit: e.unit });
  const marches = sorted.filter((e) => e.kind === 'march');
  const rest = sorted.filter((e) => e.kind !== 'march');
  return (
    '<section class="return-report"><h3>Пока вас не было</h3>' +
    rest.slice(0, 3).map(link).join('') +
    (rest.length > 3
      ? '<details><summary>Ещё событий · ' +
        (rest.length - 3) +
        '</summary>' +
        rest.slice(3).map(link).join('') +
        '</details>'
      : '') +
    (marches.length === 1
      ? link(marches[0])
      : marches.length
        ? '<details><summary>Завершённые переходы · ' +
          marches.length +
          '</summary>' +
          marches.map(link).join('') +
          '</details>'
        : '') +
    button('Прочитано', 'readDispatches') +
    '</section>'
  );
}

// Keep a device cursor per house and season. Hidden tabs never mark events as seen.
export function visitRecord(previous, events, returning) {
  const last = events.at(-1)?.id || 0;
  const missed = previous?.missed || [];
  const fresh = returning && previous ? events.filter((e) => e.id > previous.id) : [];
  return { id: last, missed: [...missed, ...fresh].slice(-80) };
}
