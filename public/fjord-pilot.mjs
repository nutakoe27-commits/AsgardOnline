import { FjordAtlas } from './fjord-atlas.mjs';
import { benchmarkFjord } from './fjord-benchmark.mjs';

export function installFjord(chart, scene, query, redraw) {
  const pitch = Number(query.get('pitch'));
  const fjord = (chart.fjord = new FjordAtlas(
    chart,
    [0.75, 0.8, 0.85].includes(pitch) ? pitch : 0.8,
    query.get('relief') === '1'
  ));
  const bar = document.createElement('div');
  bar.className = 'fjord-controls';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Пробная карта');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'fjord-switch';
  toggle.textContent = '2.5D';
  toggle.title = 'Включить или выключить объёмную карту';
  toggle.setAttribute('aria-pressed', String(fjord.enabled));
  toggle.onclick = () => {
    fjord.enabled = !fjord.enabled;
    toggle.setAttribute('aria-pressed', String(fjord.enabled));
    fjord.pointer = null;
    chart.paint();
  };
  bar.append(toggle);
  document.getElementById('map-zone').append(bar);
  document.addEventListener('visibilitychange', chart.draw);
  chart.atmosphere.motion.addEventListener('change', chart.draw);
  if (!scene) {
    bar.classList.add('fjord-live');
    return;
  }
  const action = document.createElement('button');
  action.type = 'button';
  action.id = 'fjord-tools';
  action.textContent = 'Участок';
  action.setAttribute('aria-haspopup', 'dialog');
  bar.append(action);
  const panel = document.createElement('dialog');
  panel.className = 'fjord-panel';
  panel.setAttribute('aria-labelledby', 'fjord-title');
  panel.innerHTML = `
    <form method="dialog"><h2 id="fjord-title">Северный фьорд</h2><button aria-label="Закрыть">×</button></form>
    <p>Тренировка · 10 × 10 гексов</p>
    <div class="fjord-options"><button data-scene="quiet">Долина</button><button data-scene="busy">Гарнизон</button></div>
    <p>В «Долине» можно построить шахту к востоку от столицы. В «Гарнизоне» выберите одну из двух дружин в городе.</p>
    <fieldset><legend>Высота гекса в 2.5D</legend><div class="fjord-options">
    <button data-pitch="0.75">75%</button><button data-pitch="0.8">80%</button><button data-pitch="0.85">85%</button>
    </div></fieldset>
    <button id="fjord-reset">Начать этот участок заново</button>
    <hr>
    <p>Сравнение графики займёт около 4½ минут. Оставьте вкладку открытой. Результат сохранится в файле JSON.</p>
    <button class="primary" id="fjord-test">Сравнить скорость 2D и 2.5D</button>
    <output id="fjord-result"></output><a hidden download="asgard-fjord.json">Скачать отчёт</a>`;
  document.body.append(panel);
  const reset = panel.querySelector('#fjord-reset');
  action.onclick = () => {
    reset.textContent = 'Начать этот участок заново';
    panel.showModal();
  };
  for (const b of panel.querySelectorAll('[data-scene]')) {
    b.setAttribute('aria-pressed', String(b.dataset.scene === scene));
    b.onclick = () => {
      if (scene === b.dataset.scene) return panel.close();
      const url = new URL(location.href);
      url.search = new URLSearchParams({
        fjord: b.dataset.scene,
        pitch: fjord.pitch,
        relief: Number(fjord.enabled),
      });
      location.href = url;
    };
  }
  const pitches = panel.querySelectorAll('[data-pitch]');
  const mark = () =>
    pitches.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.pitch) === fjord.pitch)));
  mark();
  for (const b of pitches)
    b.onclick = () => {
      fjord.pitch = Number(b.dataset.pitch);
      mark();
      if (!fjord.enabled) toggle.click();
      chart.draw();
      panel.close();
    };
  reset.onclick = () => {
    if (reset.textContent !== 'Сбросить тренировку и начать заново') {
      reset.textContent = 'Сбросить тренировку и начать заново';
      return;
    }
    const key = 'asgard.fjord.1.' + scene;
    try {
      localStorage.removeItem(key);
      localStorage.removeItem(key + '.camera');
    } catch {}
    location.reload();
  };
  const status = document.createElement('dialog');
  status.className = 'fjord-status';
  status.innerHTML = '<output></output><button type="button">Отменить</button>';
  document.body.append(status);
  const message = panel.querySelector('output'),
    file = panel.querySelector('a');
  panel.querySelector('#fjord-test').onclick = async () => {
    panel.close();
    fjord.testing = true;
    const controller = new AbortController();
    const progress = status.querySelector('output');
    status.oncancel = status.querySelector('button').onclick = () => controller.abort();
    file.hidden = true;
    status.showModal();
    try {
      const report = await benchmarkFjord(chart, (text) => (progress.textContent = text), controller.signal);
      const data = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      if (file.href) URL.revokeObjectURL(file.href);
      file.href = URL.createObjectURL(data);
      file.hidden = false;
      message.textContent = report.summary
        .map(
          (r) =>
            (r.scene === 'normal' ? 'Долина' : 'Гарнизон') +
            ' · ' +
            (r.mode === 'classic' ? '2D' : r.mode) +
            ' · ' +
            r.fps +
            ' кадр/с · p95 ' +
            r.frameMs.p95 +
            ' мс'
        )
        .join('\n');
      file.click();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      fjord.testing = false;
      status.close();
      if (fjord.pendingFocus != null) {
        chart.go(fjord.pendingFocus);
        delete fjord.pendingFocus;
      }
      redraw();
      panel.showModal();
    }
  };
}
