import { button, esc, fmt, statName, titleOf } from './league-council.mjs';
import { col, row } from './league-map.mjs';
import { taskTimeline, productionRate, harvestAt } from './planning.mjs';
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

function yieldChange(delta = {}) {
  return Object.entries(delta)
    .map(([name, value]) => (value > 0 ? '+' : '') + fmt(value) + ' ' + statName[name].toLowerCase())
    .join(', ');
}
export function choicePanel(plan, id, duration, guided, suggestion) {
  const recommended =
    suggestion && plan.choices.find((t) => t.kind === suggestion.kind && t.name === suggestion.name);
  const choices = recommended ? [recommended] : plan.choices;
  const body = choices
    .map((t) => {
      const order = { id, k: plan.k, from: plan.from, name: t.name, kind: t.kind, mark: t.mark };
      const arrival =
        '<time data-arrival="' +
        (plan.departure + t.ms) +
        '" data-depart="' +
        plan.departure +
        '" data-delay="' +
        t.ms +
        '"></time>';
      const tileGain = yieldChange(t.gain);
      const cityGain = yieldChange(t.city?.delta);
      const lines = [];
      if (t.kind === 'work') {
        if (t.city) {
          const impact = cityGain
            ? cityGain + ' за сбор'
            : t.city.worked
              ? 'текущий доход прежний'
              : 'участок пока без горожанина';
          lines.push('<b>' + esc(t.city.name) + '</b> · ' + esc(impact));
        }
        if (tileGain) lines.push(esc(tileGain) + ' на гексе');
        lines.push('Дорога · ' + duration(plan.ms) + ' / Работа · ' + duration(t.ms - plan.ms));
      } else if (recommended && t.kind === 'move') lines.push('Разведка у границы тумана');
      const timing =
        (['attack', 'assault'].includes(t.kind)
          ? 'Начало боя'
          : t.kind === 'move'
            ? 'Прибытие'
            : 'Завершение') +
        ' ≈ ' +
        arrival;
      return (
        '<div class="task-choice' +
        (recommended ? ' guided-task' : '') +
        '"><div>' +
        (recommended ? '<strong>' + esc(taskName(t)) + '</strong>' : '') +
        lines.map((line) => '<small>' + line + '</small>').join('') +
        '<small>' +
        timing +
        '</small></div>' +
        button(
          recommended ? (t.kind === 'work' ? 'Строить' : 'Отправить разведчика') : taskName(t),
          'issueTask',
          order,
          recommended ? 'primary' : ''
        ) +
        '</div>'
      );
    })
    .join('');
  return (
    '<strong>Поручение · ' +
    position(plan.k) +
    '</strong><div class="task-choices">' +
    body +
    '</div>' +
    (guided
      ? button('Другой участок', 'firstChoices') + button('Пропустить', 'cancelTarget')
      : button('Назад к плану', 'taskDesk', { id }) + button('К карте', 'cancelTarget'))
  );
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
              button(i === line.length - 1 ? 'Убрать' : 'Убрать отсюда', 'order', {
                action: 'trimTasks',
                id: u.id,
                serial: t.serial
              }) +
              '</li>'
          )
          .join('') +
        '</ol>'
      : '') +
    button('Добавить поручение на карте', 'target', { kind: 'task', id: u.id }, 'primary wide') +
    (u.due ? button('Отменить приказ и план', 'order', { action: 'stop', id: u.id }, 'wide') : '') +
    '<p class="plan-note">Выберите гекс, затем действие. Рабочий сам дойдёт до места. Бой, основание города и оборона завершают план.</p>'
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
