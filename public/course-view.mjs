import { lessons, coursePosition } from './menu-course.mjs';
import { esc, titleOf } from './league-council.mjs';
import { Chart } from './league-board.mjs';
import { snapshotLeague } from './league-engine.mjs';
import { col, row } from './league-map.mjs';

const key = 'asgard.course.v1';
let saved;
try {
  saved = JSON.parse(localStorage.getItem(key)) || {};
} catch {
  saved = {};
}
const completed = new Set(
  Array.isArray(saved.done) ? saved.done.filter((t) => lessons.some((l) => l.title === t)) : []
);
let index = lessons.findIndex((l) => l.title === saved.current);
if (index < 0) index = 0;
let position,
  chart,
  board,
  note,
  feedback = '',
  success = false;
function save() {
  try {
    localStorage.setItem(key, JSON.stringify({ current: lessons[index].title, done: [...completed] }));
  } catch {}
}
function focusHex() {
  const { w, h, city } = position;
  if (position.focus !== undefined) return position.focus;
  if (h.villages?.length) return h.villages.at(-1);
  if (w.drill) return w.units[w.drill.defender]?.k ?? h.home;
  return city?.k ?? h.home;
}
function draw(k) {
  if (!board?.isConnected) return;
  const { w } = position,
    snap = snapshotLeague(w, 'practice', k, 11);
  chart.update(snap, true);
  const known = snap.tiles.find((t) => t.k === k);
  note.textContent = known
    ? (known.c?.name || known.remembered?.name || titleOf(known.g)) + ' · ' + col(k) + ', ' + row(k)
    : 'Туман войны';
}
function mountBoard(target) {
  if (!board) {
    board = document.createElement('div');
    board.className = 'lesson-board';
    board.innerHTML =
      '<canvas class="lesson-terrain" tabindex="0" aria-label="Учебная карта. Выберите землю для осмотра"></canvas><canvas id="world-atmosphere" aria-hidden="true"></canvas><canvas id="march-routes" aria-hidden="true"></canvas><canvas id="combat-effects" aria-hidden="true"></canvas><span class="hex-label"></span>';
    target.append(board);
    note = board.querySelector('.hex-label');
    chart = new Chart(
      board.firstChild,
      (k) => {
        chart.focus = k;
        draw(k);
      },
      draw
    );
    chart.z = 29;
  } else target.append(board);
  chart.s = null;
  chart.go(focusHex());
}
function choose(next) {
  index = next;
  position = coursePosition(index);
  feedback = '';
  success = false;
  save();
}
export function showCourse(root, focus = false) {
  if (!position) choose(index);
  const l = lessons[index],
    done = completed.size;
  const groups = [...new Set(lessons.map((l) => l.group))];
  root.innerHTML =
    '<div class="section-head"><div><p class="overline">Учебный поход</p><h2 tabindex="-1" id="lesson-name">' +
    esc(l.title) +
    '</h2></div><div class="learn-progress"><b>' +
    done +
    ' / ' +
    lessons.length +
    '</b><progress value="' +
    done +
    '" max="' +
    lessons.length +
    '" aria-label="Пройдено уроков"></progress></div></div>' +
    '<div class="lesson-layout"><section class="lesson-card"><div class="map-slot"></div><div class="lesson-copy"><p class="overline">' +
    esc(l.group) +
    ' · Урок ' +
    (index + 1) +
    '</p><p>' +
    esc(l.briefing) +
    '</p><strong>' +
    esc(l.prompt) +
    '</strong><div class="tools">' +
    (l.mapStyle ? '<button data-map-style>Переключить вид учебной карты</button>' : '') +
    (l.options
      ? l.options
          .map(
            (o, i) =>
              '<button data-answer="' +
              i +
              '" ' +
              (success ? 'disabled' : '') +
              '>' +
              esc(o) +
              '</button>'
          )
          .join('')
      : '<button class="primary" data-exercise ' +
        (success ? 'disabled' : '') +
        '>' +
        esc(l.action) +
        '</button>') +
    '</div>' +
    '<p class="lesson-result" role="status">' +
    esc(feedback) +
    '</p><div class="tools">' +
    (success
      ? (index + 1 < lessons.length
          ? '<button class="primary" data-lesson="' + (index + 1) + '">Следующий урок →</button>'
          : '<button class="primary" data-tab="worlds">Перейти к мирам →</button>') +
        '<button class="text-btn" data-lesson="' +
        index +
        '">Повторить</button>'
      : '') +
    '<a href="/?training=' +
    l.scene +
    '">Практика на полной карте ↗</a></div></div></section>' +
    '<aside class="syllabus"><h3>Программа</h3>' +
    groups
      .map(
        (g) =>
          '<details ' +
          (g === l.group ? 'open' : '') +
          '><summary>' +
          esc(g) +
          '</summary>' +
          lessons
            .map((s, i) =>
              s.group === g
                ? '<button data-lesson="' +
                  i +
                  '" ' +
                  (i === index ? 'aria-current="step"' : '') +
                  '><span>' +
                  esc(s.title) +
                  '</span><b aria-label="' +
                  (completed.has(s.title) ? 'Пройдено' : 'Урок ' + (i + 1)) +
                  '">' +
                  (completed.has(s.title) ? '✓' : String(i + 1).padStart(2, '0')) +
                  '</b></button>'
                : ''
            )
            .join('') +
          '</details>'
      )
      .join('') +
    '</aside></div>';
  mountBoard(root.querySelector('.map-slot'));
  if (focus) {
    const heading = document.getElementById('lesson-name');
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'nearest' });
  }
}
export function courseClick(button, root) {
  if (button.hasAttribute('data-map-style')) {
    chart.art.setSchematic(!chart.art.schematic);
    root.querySelector('.lesson-result').textContent = chart.art.schematic ? 'Включена схематичная карта.' : 'Включена рисованная карта.';
    return;
  }
  if (button.hasAttribute('data-lesson')) {
    choose(Number(button.dataset.lesson));
    showCourse(root, true);
    return;
  }
  if (!button.hasAttribute('data-exercise') && !button.hasAttribute('data-answer')) return;
  if (success) return;
  const l = lessons[index];
  if (l.options && Number(button.dataset.answer) !== l.correct) {
    root.querySelector('.lesson-result').textContent =
      'Попробуй ещё раз. Подсказка есть в описании урока.';
    return;
  }
  feedback = l.run ? l.run(position) : l.explanation;
  success = true;
  completed.add(l.title);
  save();
  showCourse(root);
  (root.querySelector('[data-lesson].primary') || root.querySelector('[data-tab="worlds"]'))?.focus({
    preventScroll: true
  });
}
