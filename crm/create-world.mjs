const fieldNames = {
  production: 'Производство городов',
  food: 'Выработка пищи',
  science: 'Выработка науки',
  damage: 'Урон в бою',
  reload: 'Время перезарядки',
  hurry: 'Стоимость срочного производства',
  admissions: 'Принимать новые дома',
  orders: 'Принимать приказы игроков',
};
const format = (value) => value.toLocaleString('ru-RU', { maximumFractionDigits: 2 });

export function launchForm(view, options, { box, escape, confirm }) {
  const part = (keys) =>
    keys
      .map((key) => {
        const field = options.fields.find((f) => f.key === key);
        if (field.max === 1)
          return (
            '<label class="check"><input type="checkbox" name="' +
            key +
            '"' + (field.value ? ' checked' : '') + '>' +
            fieldNames[key] +
            '</label>'
          );
        return (
          '<label>' +
          fieldNames[key] +
          '<span class="with-unit"><input name="' +
          key +
          '" type="number" step="1" required min="' +
          field.min +
          '" max="' +
          field.max +
          '" value="' +
          field.value +
          '"><span>%</span></span></label>'
        );
      })
      .join('');
  const speed = options.speed;
  view.innerHTML =
    '<form id="create-world">' +
    box(
      'Параметры сервера',
      '<div class="form-pair"><label>Название<input name="title" maxlength="48" placeholder="Например, Альвхейм" required></label>' +
        '<label>Скорость мира<span class="with-unit"><input name="speed" type="number" required min="' +
        speed.min +
        '" max="' +
        speed.max +
        '" value="' +
        speed.value +
        '"><span>×</span></span></label></div>' +
        '<label class="version-field">Сборка правил<select name="build"><option value="">Общая версия на старте каждого сезона</option>' +
        options.builds
          .map((b) => '<option value="' + b.id + '">' + escape(b.label) + ' · №' + b.number + '</option>')
          .join('') +
        '</select><small>Выбранная вручную сборка закрепляется за этим сервером во всех сезонах.</small></label>' +
        '<p class="time-preview" role="status"></p>',
    ) +
    '<div class="split equal">' +
    box(
      'Экономика',
      '<div class="rule-fields">' + part(['production', 'food', 'science', 'hurry']) + '</div>',
    ) +
    box('Боевые правила', '<div class="rule-fields">' + part(['damage', 'reload']) + '</div>') +
    '</div>' +
    box('Доступ игроков', '<div class="admissions">' + part(['admissions', 'orders']) + '</div>') +
    '<div class="form-end"><a class="button-link" href="#worlds">Отмена</a><button class="primary">Проверить настройки</button></div></form>';
  const form = view.querySelector('form');
  function preview() {
    const input = form.elements.speed,
      n = input.valueAsNumber;
    form.querySelector('.time-preview').textContent = input.validity.valid
      ? 'Сезон · ' +
        format(720 / n) +
        ' ч реального времени. Один обычный переход · ' +
        format(300 / n) +
        ' с.'
      : 'Допустимая скорость · от ×' + speed.min + ' до ×' + speed.max + '.';
  }
  form.elements.title.oninput = () => form.elements.title.setCustomValidity('');
  form.elements.speed.oninput = preview;
  preview();
  form.onsubmit = (event) => {
    event.preventDefault();
    const title = form.elements.title.value.trim();
    if (!title) {
      form.elements.title.setCustomValidity('Введите название сервера.');
      form.elements.title.reportValidity();
      return;
    }
    const rules = {},
      summary = [];
    for (const f of options.fields) {
      const field = form.elements[f.key];
      rules[f.key] = field.type === 'checkbox' ? Number(field.checked) : field.valueAsNumber;
      summary.push(
        fieldNames[f.key] + ' · ' + (f.max === 1 ? (rules[f.key] ? 'да' : 'нет') : rules[f.key] + ' %'),
      );
    }
    const speed = form.elements.speed.valueAsNumber;
    confirm(
      { title, speed, rules, rulesBuild: form.elements.build.value || null, request: crypto.randomUUID() },
      '«' +
        title +
        '» · ×' +
        speed +
        '\n' +
        form.elements.build.selectedOptions[0].textContent +
        '\n' +
        form.querySelector('.time-preview').textContent +
        '\n\n' +
        summary.join('\n') +
        '\n\nСервер появится в списке публичных миров сразу после запуска.',
    );
  };
}
