import { esc, externalLink, link } from './live-lobby-view.mjs';
import { course } from './lobby-home.mjs';

// Estimates include local production and travel at the practice clock rate.
const subjects = {
  settlement: ['Выбор места и расширение границ', '2–4 мин'],
  economy: ['От месторождения до работающей шахты', '3–5 мин'],
  territory: ['Маршруты и туман войны', '1–3 мин'],
  army: ['Жители, снаряжение и очередь набора', '2–4 мин'],
  battle: ['Сила сторон и выбор цели', '2–4 мин'],
  sailing: ['Поиск берега для высадки', '2–4 мин'],
  trade: ['Рынок, соседи и обмен', '2–4 мин'],
  faith: ['Благосклонность и дары богам', '1–3 мин'],
};

function saved(id) {
  try {
    const complete = localStorage.getItem('asgard.lobby.lesson.' + id) === 'done';
    const current = Boolean(localStorage.getItem('asgard.kingdom.training.1.' + id));
    return { complete, current };
  } catch { return {}; }
}

function practice(lesson, base, detail = false) {
  const { id, title } = lesson;
  const [subject, length] = subjects[id];
  const { current, complete } = saved(id);
  const position = Object.keys(subjects).indexOf(id);
  const path = '/kingdom?lesson=' + encodeURIComponent(id);
  const label = complete ? 'Пройдено' : current ? 'В процессе' : 'Не начато';
  const start = current ? 'Продолжить тренировку' : 'К тренировке';
  return `<article class="folio scenario${detail ? ' solo' : ''}">
    <div class="vignette" aria-hidden="true" style="--column:${position % 4 * 100 / 3}%;--row:${position > 3 ? 100 : 0}%"></div>
    <div>
      <p class="muted">${length} · <strong>${label}</strong></p>
      <h2>${detail ? esc(title) : '<a href="#' + esc(base('lesson-' + id)) + '">' + esc(title) + '</a>'}</h2>
      <p>${subject}.</p>
      <p><b>Цель</b> — ${esc(lesson.detail[0].toLowerCase() + lesson.detail.slice(1))}</p>
      ${detail ? '<p class="muted">Этот сценарий сохраняется отдельно на вашем устройстве.</p>' : ''}
      <div class="toolbar">
        ${externalLink(start, path, detail ? 'primary' : '')}
        ${current || complete ? externalLink('Пройти заново', path + '&restart=1', 'soft') : ''}
        ${detail ? link('К сценариям', base('lessons'),'soft') : ''}
      </div>
    </div>
  </article>`;
}

export function lessonView(lessons, base, landing, lesson) {
  if (lesson) return '<div class="lessons">' + practice(lesson, base, true) + '</div>';
  const inProgress = landing?.status === 'in_progress';
  const completed = landing?.status === 'completed';
  const skipped = landing?.status === 'skipped';
  const state = completed ? 'Пройдено' : inProgress ? 'Этап ' + landing.step + ' из 7' :
    skipped && !landing.legacy ? 'Пропущено' : '7 этапов';
  const label = completed ? 'Пройти заново' : inProgress ? 'Продолжить обучение' : 'Начать обучение';
  return `<div class="lessons">
    <article class="folio lesson-lead">
      <img src="/art/lobby-fjord.svg" width="900" height="640" alt="">
      <div>
        <p>${state} · Около 5 минут</p><h2>Первая высадка</h2>
        <p>От первого здания до своей дружины. Все действия проходят на учебной карте. Приказы и запасы вашего королевства останутся прежними.</p>
        <div class="toolbar">
          ${externalLink(label, completed ? course + '&restart=1' : course, 'primary')}
          ${inProgress ? externalLink('Начать заново', course + '&restart=1', 'soft') : ''}
          ${externalLink('Свободная тренировка', '/kingdom', 'soft')}
        </div>
      </div>
    </article>
    <h2>Практические сценарии</h2>
    <p>Выберите любую тему. Прогресс этих занятий хранится на этом устройстве. Для входа в общий мир проходить их необязательно.</p>
    <div class="scenario-grid">${lessons.map(item => practice(item, base)).join('')}</div>
  </div>`;
}
