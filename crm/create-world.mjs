const timeFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
const hour = 3_600_000;

function realTime(hours) {
  const minutes = Math.round(hours * 60);
  const days = Math.floor(minutes / 1440);
  const parts = [days && days + ' д.', Math.floor(minutes / 60) % 24 && Math.floor(minutes / 60) % 24 + ' ч',
    minutes % 60 && minutes % 60 + ' мин'];
  return parts.filter(Boolean).join(' ');
}

export function launchForm(view, options, { box, confirm }) {
  const { speeds, seasonDays, protectionHours, crowns } = options;
  const opponents = Array.from({ length: crowns.max - crowns.min + 1 }, (_, i) => {
    const n = i + crowns.min;
    return '<option value="' + n + '"' + (n === crowns.value ? ' selected' : '') + '>' + n + '</option>';
  }).join('');
  view.innerHTML = '<form id="create-world">' + box('Публичный мир Мидгарда',
    '<div class="form-pair">' +
    '<label>Название<input name="title" maxlength="48" placeholder="Например, Альвхейм" required></label>' +
    '<label>Скорость мира<select name="speed">' + speeds.map((speed) =>
      '<option value="' + speed + '">×' + speed + '</option>').join('') + '</select></label>' +
    '<label>Начало сезона<select name="opening"><option value="now">Сразу после запуска</option>' +
    '<option value="scheduled">По расписанию</option></select></label>' +
    '<label>ИИ-королевства<select name="crowns" aria-label="ИИ-королевства" aria-describedby="crowns-help">' + opponents + '</select></label>' +
    '<label id="opening-date" hidden>Дата и время открытия<input type="datetime-local" name="startsAt" disabled>' +
    '<small>Время на вашем устройстве</small></label></div>' +
    '<p id="crowns-help">ИИ-королевства участвуют в борьбе за победу и не занимают места игроков. ' +
    'При выборе 0 в мире остаются вольные города, местные кланы и налётчики.</p>' +
    '<p class="time-preview" role="status"></p>') +
    box('Доступ игроков', '<div class="admissions"><label class="check"><input type="checkbox" name="admissions" checked>' +
      'Принимать новые кланы</label></div><p>При открытом приёме игроки могут записаться до начала сезона.</p>') +
    '<div class="form-end"><a class="button-link" href="#worlds">Отмена</a>' +
    '<button class="primary">Проверить настройки</button></div></form>';

  const form = view.querySelector('#create-world');
  const fields = form.elements;
  const dateField = view.querySelector('#opening-date');
  const preview = form.querySelector('.time-preview');
  function timing(speed) {
    return 'Сезон · ' + seasonDays + ' игровых суток (' + realTime(seasonDays * 24 / speed) +
      ' реального времени). Поддержка новой высадки · до ' + realTime(protectionHours / speed) + '.';
  }
  form.oninput = () => {
    fields.title.setCustomValidity('');
    fields.startsAt.setCustomValidity('');
    const scheduled = fields.opening.value === 'scheduled';
    dateField.hidden = !scheduled;
    fields.startsAt.required = scheduled;
    fields.startsAt.disabled = !scheduled;
    preview.textContent = timing(Number(fields.speed.value));
  };
  form.oninput();
  form.onsubmit = (event) => {
    event.preventDefault();
    const title = fields.title.value.trim();
    if (!title) {
      fields.title.setCustomValidity('Введите название сервера.');
      fields.title.reportValidity();
      return;
    }
    const speed = Number(fields.speed.value);
    const startsAt = fields.opening.value === 'scheduled' ? new Date(fields.startsAt.value).getTime() : null;
    if (startsAt !== null && (!Number.isFinite(startsAt) || startsAt <= Date.now())) {
      fields.startsAt.setCustomValidity('Выберите время открытия в будущем.');
      fields.startsAt.reportValidity();
      return;
    }
    const admissions = fields.admissions.checked;
    const count = Number(fields.crowns.value);
    const start = startsAt ?? Date.now();
    const summary = [
      '«' + title + '» · Мидгард · ×' + speed,
      'Открытие · ' + (startsAt === null ? 'сразу после запуска' : timeFormat.format(startsAt)),
      'Конец первого сезона · ' + (startsAt === null ? 'ориентировочно ' : '') + timeFormat.format(start + seasonDays * 24 * hour / speed),
      timing(speed),
      'ИИ-королевства · ' + count,
      'Принимать новые кланы · ' + (admissions ? 'да' : 'нет'),
    ];
    confirm({ title, speed, startsAt, admissions, crowns: count, request: crypto.randomUUID() }, summary.join('\n'));
  };
}
