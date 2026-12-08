const actions = {
  pin: 'Назначить аккаунтам',
  unpin: 'Снять личное назначение',
  rollout: 'Запустить раздачу по проценту',
  stop: 'Остановить процентную раздачу',
  publish: 'Открыть всем',
  restore: 'Восстановить состояние',
  install: 'Установка',
};
const sources = { pin: 'Личное назначение', rollout: 'Процентная группа', stable: 'Общая версия' };

export function releasePage(
  view,
  data,
  { owner, api, escape, date, box, table, notice, page, previous, confirm },
) {
  const titles = new Map(data.builds.map((b) => [b.id, b.label + ' · №' + b.number]));
  const title = (id) => titles.get(id) || 'Сборка отсутствует в библиотеке';
  const tag = (id) => '<strong>' + escape(title(id)) + '</strong>';
  const list = data.builds
    .map((b) => '<option value="' + b.id + '">' + escape(title(b.id)) + '</option>')
    .join('');
  const chosen = new Map();
  const pinRows = data.pins.map((p) => [
    escape(p.name),
    tag(p.build),
    '<code>' + escape(p.player) + '</code>',
  ]);
  const worldRows = data.worlds.map((w) => [
    escape(w.title || (w.world === 'classic' ? 'Мидгард' : 'Биврёст')),
    w.season,
    tag(w.build),
  ]);
  const history = data.history.map((h) => {
    const details = [
      h.build && tag(h.build),
      h.percent && h.percent + '%',
      h.target && 'Состояние №' + h.target,
      h.players?.length &&
        '<details><summary>Аккаунты · ' +
          h.players.length +
          '</summary>' +
          h.players.map(escape).join('<br>') +
          '</details>',
    ]
      .filter(Boolean)
      .join(' · ');
    return [
      '№' + h.rev + '<small>' + date(h.at) + '</small>',
      escape(actions[h.action]) + '<small>' + details + '</small>',
      escape(h.actor) + '<small>' + escape(h.reason) + '</small>',
      owner && h.rev !== data.rev
        ? '<button data-restore="' + h.rev + '">Вернуть</button>'
        : h.rev === data.rev
          ? 'Действует'
          : '',
    ];
  });
  const choose =
    '<form class="release-search"><label>Ник или ID игрового аккаунта<input name="q" maxlength="64" required autocomplete="off"></label><button>Найти</button></form><div class="release-results" aria-live="polite"></div>';
  const editor =
    '<form class="release-editor"><label>Действие<select name="action">' +
    Object.entries(actions)
      .filter(([a]) => !['install', 'restore'].includes(a))
      .map(([a, label]) => '<option value="' + a + '">' + label + '</option>')
      .join('') +
    '<option value="restore" hidden>Восстановить состояние</option></select></label>' +
    '<label data-build>Сборка<select name="build">' +
    list +
    '</select></label>' +
    '<label data-percent hidden>Доля аккаунтов, %<input name="percent" type="number" value="10" min="1" max="99"></label>' +
    '<div data-selected><b>Выбранные аккаунты</b><div class="release-chips"></div></div>' +
    '<p class="release-impact" aria-live="polite"></p>' +
    '<label>Причина<input name="reason" minlength="3" maxlength="240" required placeholder="Например, проверка маршрутов разведчиков"></label>' +
    '<button class="primary">Проверить изменение</button></form>';
  view.innerHTML =
    '<div class="metrics release-metrics">' +
    [
      ['Общая версия', tag(data.stable)],
      [
        'Процентная раздача',
        data.rollout ? data.rollout.percent + '% · ' + tag(data.rollout.build) : 'Остановлена',
      ],
      ['Личные назначения', data.pins.length],
    ]
      .map(([label, value]) => '<div class="metric"><span>' + label + '</span><b>' + value + '</b></div>')
      .join('') +
    '</div>' +
    '<div class="release-columns">' +
    box(
      'Игровые аккаунты',
      choose +
        (pinRows.length ? '<h3>Личные назначения</h3>' + table(['Игрок', 'Сборка', 'ID'], pinRows) : ''),
    ) +
    (owner ? box('Изменить раздачу', editor) : '') +
    '</div>' +
    box(
      'Библиотека сборок',
      table(
        ['Сборка', 'Добавлена', 'Технический ID'],
        data.builds.map((b) => [tag(b.id), date(b.created), '<code>' + escape(b.id.slice(0, 8)) + '</code>']),
      ) +
        (data.builds.length === 1
          ? '<p>Для первого теста добавьте сборку с VPS командой <code>bash deploy/stage-release.sh HEAD</code> из обновлённого репозитория.</p>'
          : ''),
    ) +
    box(
      'Правила действующих лиг',
      table(['Лига', 'Сезон', 'Сборка правил'], worldRows) +
        '<p>Публичная лига получает общую версию при старте сезона. Частный матч получает версию хозяина при старте. Правила закрепляются за всеми участниками до конца игры.</p>',
    ) +
    box(
      'История раздачи',
      table(['Состояние', 'Действие', 'Сотрудник и причина', ''], history) +
        '<div class="paging">' +
        (previous ? '<button data-newer>Новее</button>' : '') +
        (data.more ? '<button data-older>Ранее</button>' : '') +
        '</div>',
    );
  const search = view.querySelector('.release-search'),
    results = view.querySelector('.release-results');
  const form = view.querySelector('.release-editor');
  let target = null,
    serial = 0,
    found = [];
  function impact() {
    const mode = form.elements.action.value,
      build = title(form.elements.build.value);
    const accounts = [...chosen.values()].join(', ') || 'выберите аккаунты слева';
    switch (mode) {
      case 'pin':
        return build + ' получат выбранные игроки (' + accounts + '). Личное назначение имеет приоритет.';
      case 'unpin':
        return 'Вернуть выбранные аккаунты (' + accounts + ') в общую или процентную раздачу.';
      case 'rollout':
        return (
          build +
          ' получит около ' +
          form.elements.percent.value +
          '% аккаунтов без личного назначения. При расширении группы прежние участники останутся в ней.'
        );
      case 'stop':
        return 'Участники процентной группы вернутся на общую версию. Личные назначения сохранятся.';
      case 'publish':
        return build + ' получат все игроки и гости. Процентная раздача и личные назначения будут сняты.';
      case 'restore': {
        const pins = new Map(target.pins.map((p) => [p.player, p.build]));
        const currentPins = new Map(data.pins.map((p) => [p.player, p.build]));
        const players = new Set([...pins.keys(), ...currentPins.keys()]);
        const changes = [...players].filter((p) => pins.get(p) !== currentPins.get(p)).length;
        return (
          'Вернуть состояние №' +
          target.rev +
          '. Общая версия: ' +
          title(target.stable) +
          '. Процентная раздача: ' +
          (target.rollout
            ? title(target.rollout.build) + ' · ' + target.rollout.percent + '%'
            : 'отключена') +
          '. Изменится личных назначений: ' +
          changes +
          '.'
        );
      }
    }
  }
  function sync() {
    if (!form) return;
    const mode = form.elements.action.value;
    form.querySelector('[data-build]').hidden = !['pin', 'rollout', 'publish'].includes(mode);
    form.querySelector('[data-percent]').hidden = mode !== 'rollout';
    form.elements.percent.disabled = mode !== 'rollout';
    form.querySelector('[data-selected]').hidden = !['pin', 'unpin'].includes(mode);
    form.querySelector('.release-impact').textContent =
      impact() + ' Клиент сменится при следующем открытии страницы.';
    form.querySelector('.release-chips').innerHTML = chosen.size
      ? [...chosen]
          .map(
            ([id, name]) =>
              '<button type="button" data-remove="' +
              escape(id) +
              '" aria-label="Убрать ' +
              escape(name) +
              '">' +
              escape(name) +
              ' ×</button>',
          )
          .join('')
      : 'Никто не выбран';
  }
  function showResults() {
    results.innerHTML = found.length
      ? table(
          ['Игрок', 'Получает', ''],
          found.map((p) => [
            escape(p.name) + '<small>' + escape(p.player) + '</small>',
            tag(p.id) + '<small>' + sources[p.via] + '</small>',
            owner
              ? '<button data-pick="' +
                escape(p.player) +
                '" ' +
                (chosen.has(p.player) ? 'disabled>Выбран' : ' >Выбрать') +
                '</button>'
              : '',
          ]),
        )
      : 'Аккаунты не найдены';
  }
  search.onsubmit = async (e) => {
    e.preventDefault();
    const n = ++serial;
    results.textContent = 'Идёт поиск…';
    try {
      const response = await api('releases/accounts?q=' + encodeURIComponent(search.elements.q.value));
      if (search.isConnected && n === serial) {
        found = response.accounts;
        showResults();
      }
    } catch (error) {
      if (search.isConnected && n === serial) results.textContent = error.message;
    }
  };
  if (form) {
    form.oninput = sync;
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = form.elements,
        action = f.action.value,
        reason = f.reason.value.trim();
      if (reason.length < 3) {
        notice('Опишите причину изменения.');
        return;
      }
      if (['pin', 'unpin'].includes(action) && !chosen.size) {
        notice('Сначала найдите и выберите аккаунт.');
        search.elements.q.focus();
        return;
      }
      const change = { action, revision: data.rev, request: crypto.randomUUID(), reason };
      if (['publish', 'rollout', 'pin'].includes(action)) change.build = f.build.value;
      if (['pin', 'unpin'].includes(action)) change.players = [...chosen.keys()];
      if (action === 'rollout') change.percent = f.percent.valueAsNumber;
      if (action === 'restore') change.target = target.rev;
      confirm(change, impact() + '\n\n' + reason);
    };
  }
  // Bind to this page's content only; the CRM replaces these sections when navigating.
  for (const section of view.querySelectorAll('.box'))
    section.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-newer')) page(null);
      if (b.hasAttribute('data-older')) page(data.history.at(-1).rev);
      if (!form) return;
      if (b.dataset.pick) {
        const p = found.find((p) => p.player === b.dataset.pick);
        if (p) {
          chosen.set(p.player, p.name);
          sync();
          showResults();
        }
      }
      if (b.dataset.remove) {
        chosen.delete(b.dataset.remove);
        sync();
        if (found.length) showResults();
      }
      if (b.dataset.restore) {
        b.disabled = true;
        try {
          const state = await api('releases/state?revision=' + b.dataset.restore);
          if (!form.isConnected) return;
          target = state;
          form.elements.action.value = 'restore';
          sync();
          form.elements.reason.focus();
        } catch (error) {
          if (form.isConnected) notice(error.message);
        } finally {
          b.disabled = false;
        }
      }
    };
  sync();
}
