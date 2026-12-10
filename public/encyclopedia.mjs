import { travelDistance } from './league-map.mjs';
import { yieldText } from './plot-yields.mjs';
import { unitStandards } from './map-art.mjs';
import { portraitClass } from './field-desk.mjs';
import { rules } from './season-rules.mjs';
import { button, esc, group, row, statName, titleOf } from './league-council.mjs';
import { ruleHelp } from './league-help.mjs';

const sections = {
  field: ['Полевой устав', '⌖'],
  units: ['Отряды', '⚔'],
  buildings: ['Здания и чудеса', '▥'],
  tech: ['Технологии', '✧'],
  improvements: ['Улучшения', '⚒'],
  resources: ['Ресурсы', '◆'],
  terrain: ['Местность', '△'],
  policies: ['Институты', '⚖'],
  promotions: ['Повышения', '✶'],
  beliefs: ['Верования', '✦'],
  specialists: ['Специалисты', '⚙'],
  nations: ['Народы', '⚑'],
  quests: ['Поручения', '◈']
};
const field = {
  ford: ['Речная переправа', 'В стартовой долине есть быстрый брод на пути к вольному рынку. Вход и выход каравана занимают по половине обычного перехода. Отряд ближнего боя может взять ничейный брод, а в войну — сменить хозяина самостоятельного брода. Для караванов действуют условия транзита. Открытые цели долины перечислены в Совете дома.'],
  lookout: ['Пограничный дозор', 'Выберите свободного разведчика, нажмите «Наблюдать за рубежом» и укажите открытую землю. Дозор различает мирные чужие войска, противников и налётчиков в радиусе двух переходов. Новое донесение приходит при появлении угрозы или новом контакте после затишья. Нажмите на донесение в Совете дома, чтобы увидеть место встречи.'],
  standingOrders: ['Полевые поручения наместника', 'В городе назначьте наместника, передайте ему один гарнизонный отряд и укажите цель на карте. Он может держать переправу, следовать за своим поселенцем или вернуться с передового поста в город при угрозе. Поиск пути идёт по разведанной суше. Если проход закроется, отряд дождётся свободного пути.'],
  seasonGoal: ['Соперник в рейтинге', 'В действующем сезоне рейтинг показывает ближайший более высокий счёт, разрыв для обгона и действия, доступные вашему дому. При равенстве очков дома делят место. После потерь учитывается сохранённый счёт.'],

  fog: [
    'Туман войны',
    'У каждого дома своя карта. Как только отряд или город открывает землю, туман там исчезает. Даже после ухода разведчика вы видите, кто владеет землёй, что на ней построили и какие войска там стоят. Чужой отряд, ушедший на неизведанную землю, пропадает с карты и из списка разведки.'
  ],
  scouting: [
    'Авторазведка',
    'Нажмите «Авторазведка» один раз. Разведчик обходит владения дома и открывает пропуски вокруг городов и посёлков. Он выбирает доступные земли полосами шириной в три перехода от ваших границ и постепенно расширяет разведанную область. Пока у дома нет владений, отсчёт идёт от места высадки. Несколько разведчиков распределяют цели и уступают друг другу проход. Когда доступные окрестности изучены, отряд несёт дозор. Если все выходы закрыты, он ждёт. После боя выживший разведчик продолжает путь сам, в том числе пока вы вне игры. Приказ действует до гибели отряда или ручной отмены.'
  ],
  march: [
    'Маршрут и очередь приказов',
    'Выберите отряд, нажмите «Проложить маршрут» и укажите землю. Стрелка показывает путь и время прибытия. Добавляйте точки, чтобы отряд выполнил переходы по очереди. Обычный шаг в сезоне занимает пять минут.'
  ],
  tract: [
    'Дороги и строительство тракта',
    'Изучите Колесо и выберите рабочего. Приказ «Проложить тракт» соединяет разведанные участки своей и нейтральной земли. На карте отмечены недостающие участки. Рабочий строит их по одному. Обычный переход между двумя землями с дорогой занимает 2 минуты 30 секунд.'
  ],
  freight: [
    'Караван, груз и охрана',
    'После Колеса наймите повозку в городе за 40 золота или поставьте её в очередь производства. Отправьте груз из городского центра. Свой город получит 8 пищи, вольный рынок даст золото и влияние, а покупатель получит заказанный ресурс на 24 часа. Боевой отряд в месте отправления можно назначить охраной. После доставки караван возвращается. При перехвате груз теряется, покупатель получает оплату обратно, а победитель забирает пустую повозку.'
  ],
  transit: [
    'Проход через границу и пошлины',
    'В дипломатии откройте «Торговля» и предложите соседу проход через ваши земли. Выберите пошлину от 0 до 50 золота и разрешите охрану по желанию. После согласия соседа плата взимается один раз за рейс при первом пересечении. Взаимные открытые границы дают бесплатный проход. При закрытии границы караван ищет обход и ждёт, если пути нет.'
  ],
  councils: [
    'Вольный рынок и совет города',
    'Каждый дом может принять один зерновой заказ рынка за игровые сутки. Базовые условия составляют 8 пищи за 24 золота и 12 влияния при сборе 4 золота. С 30 влияния условия улучшаются. С 60 влияния единоличный лидер может подать заявку на покровительство. Через 6 часов первенства покровитель получает половину рыночных сборов. Совет может потребовать разгромить местный лагерь за 12 часов.'
  ],
  capture: [
    'Захват поселенцев и рабочих',
    'Боевой отряд и гражданский могут занимать одну землю. Чтобы взять поселенца или рабочего в плен, отправьте бойца занять эту землю. Сначала придётся победить охрану, если она там есть.'
  ],
  siege: [
    'Осада города',
    'Подведите войска к вражескому городу. На панели осады видны прочность стен и время до штурма. Прикажите осадить город. Пехота удерживает позицию и после подготовки автоматически штурмует стены. Лучники и катапульты ведут обстрел до 1 ОЗ укрепления. Столица тоже уязвима.'
  ],
  volleys: [
    'Залп и перезарядка',
    'Выберите лучника или катапульту и укажите цель в пределах дальности. Панель оружия показывает подготовку выстрела и время до следующего залпа.'
  ],
  battle: [
    'Бой и отступление',
    'После сближения отряды обмениваются ударами до гибели одного из них. Атакующий может прекратить атаку. Защитник может отойти на доступную соседнюю землю, потеряв часть здоровья.'
  ],
  season: [
    'Очки и вторая высадка',
    'Победителя сезона определяют по очкам за 30 суток. Потеряв все города и поселенцев, дом один раз за сезон может высадиться вновь и начать с нуля очков. Разбивка счёта доступна в обзоре державы.'
  ]
};
const normalize = (text) =>
  text
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
let index;
function catalog() {
  if (index) return index;
  index = [];
  for (const [type, [section]] of Object.entries(sections)) {
    const entries =
      type === 'field'
        ? Object.entries(field).map(([name, [ru, summary]]) => ({ name, ru, summary }))
        : Object.values(rules[type]);
    for (const d of entries) {
      const summary = d.summary || ruleHelp(type, d.name) || '';
      const requires = [
        ...(d.prerequisites || d.requires || []),
        d.requiredTech,
        d.techRequired,
        d.requiredBuilding,
        d.requiredResource,
        d.revealedBy
      ].filter(Boolean);
      const names = [d.ru, d.name].map(normalize);
      const words = normalize(
        [section, summary, ...(d.notes || []), ...requires.map(titleOf)].join(' ')
      );
      index.push({ type, d, summary, requires, names, words });
    }
  }
  return index;
}
export function findArticles(query, section = 'all') {
  const phrase = normalize(query);
  const tokens = phrase.split(' ');
  const matches = [];
  for (const entry of catalog()) {
    if (section !== 'all' && entry.type !== section) continue;
    const { names, words } = entry;
    const rank =
      !phrase || names.includes(phrase)
        ? 0
        : names.some((n) => n.startsWith(phrase))
          ? 1
          : names.some((n) => n.includes(phrase))
            ? 2
            : tokens.every((t) => names.some((n) => n.includes(t)) || words.includes(t))
              ? 3
              : -1;
    if (rank >= 0) matches.push({ rank, entry });
  }
  return matches
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        (phrase ? 0 : Number(b.entry.type === 'field') - Number(a.entry.type === 'field')) ||
        a.entry.d.ru.localeCompare(b.entry.d.ru, 'ru')
    )
    .map((m) => m.entry);
}
export function codexLayout() {
  return (
    '<div class="codex"><aside class="book-library"><div class="book-filters"><label for="index-search">Найти статью</label><div class="book-search"><span aria-hidden="true">⌕</span><input id="index-search" type="search" autocomplete="off" enterkeyhint="search" placeholder="Название или свойство"><button id="clear-search" type="button" aria-label="Очистить поиск" hidden>×</button></div><label for="index-section">Раздел</label><select id="index-section"><option value="all">Все разделы</option><option value="pins">Мои закладки</option>' +
    Object.entries(sections)
      .map(([key, [label]]) => '<option value="' + key + '">' + esc(label) + '</option>')
      .join('') +
    '</select></div><div id="index-count" role="status"></div><div id="index-results"><div id="book-entries"></div>' +
    '<details class="book-sources"><summary>Архив и источники</summary><a class="atlas-action" href="/chronicles">Летописи (архив)</a>' +
    '<a class="atlas-action" download="rules-notices.txt" href="/rules-notices.txt">Авторы и лицензии</a>' +
    '<a class="atlas-action" download="season-rules.mjs" href="/season-rules.mjs">Исходные таблицы</a></details>' +
    '</div></aside><div class="book-reader"><button id="book-back" class="atlas-action action-back" type="button">К списку</button><article id="article" tabindex="-1"></article></div></div>'
  );
}
export function articleList(matches, limit) {
  return (
    matches
      .slice(0, limit)
      .map(({ type, d, summary }) => {
        const [label, mark] = sections[type];
        const emblem = portraitClass(type, d.name);
        const help =
          type === 'field' ? ' data-name="' + esc(d.ru) + '" data-help="' + esc(summary) + '"' : '';
        return (
          '<button type="button" data-act="article"' +
          help +
          ' data-args="' +
          esc(JSON.stringify({ type, name: d.name })) +
          '"><i aria-hidden="true"' +
          (emblem ? ' class="desk-icon ' + emblem + '">' : '>' + mark) +
          '</i><span><b>' +
          esc(d.ru) +
          '</b><small>' +
          esc(label) +
          '</small></span></button>'
        );
      })
      .join('') + (matches.length > limit ? button('Показать ещё', 'bookMore', {}, 'atlas-action more-articles') : '')
  );
}
export function articleText(type, name, era = 0) {
  const entry = catalog().find((e) => e.type === type && e.d.name === name);
  if (!entry) return '';
  const { d, summary, requires } = entry;
  const [label, mark] = sections[type];
  const links = (entries) =>
    '<div class="book-links">' +
    entries
      .map(([cat, key]) => button(rules[cat][key].ru, 'bookLink', { type: cat, name: key }))
      .join('') +
    '</div>';
  const conditions = requires
    .map((n) => [Object.keys(sections).find((cat) => rules[cat] && Object.hasOwn(rules[cat], n)), n])
    .filter(([cat]) => cat);
  const unlocks =
    type === 'tech'
      ? ['tech', 'units', 'buildings', 'improvements', 'resources'].flatMap((cat) =>
          Object.values(rules[cat])
            .filter((x) =>
              [x.requiredTech, x.techRequired, x.revealedBy, ...(x.prerequisites || [])].includes(name)
            )
            .map((x) => [cat, x.name])
        )
      : [];
  const facts = [
    ['Эпоха', rules.eras[d.era]],
    ['Стоимость', d.cost],
    ['Ближний бой', d.strength],
    ['Сила залпа', d.rangedStrength],
    ['Дальность', d.range ? travelDistance(d.range) : null],
    ['Время работы', d.turnsToBuild ? d.turnsToBuild * 5 + ' мин' : null],
    ...Object.entries(statName).map(([k, n]) => [n, d[k]])
  ].filter(([, v]) => v);
  const emblem = portraitClass(type, name);
  const works =
    type === 'resources' ? (d.improvedBy || [d.improvement]).filter((n) => rules.improvements[n]) : [];
  const notes = (d.notes || []).filter((n) => !summary.includes(n));
  return (
    '<header class="article-title"><small>' +
    esc(label) +
    '</small><h3>' +
    esc(d.ru) +
    '</h3><i aria-hidden="true" class="desk-icon ' +
    emblem +
    '">' +
    (emblem ? '' : mark) +
    '</i></header><div class="article-copy">' +
    (emblem
      ? '<label class="article-era">' +
        (type === 'units' ? 'Жетон эпохи' : 'Облик эпохи') +
        '<select id="article-era">' +
        Object.values(rules.eras)
          .map(
            (label, i) =>
              '<option value="' +
              i +
              '"' +
              (era === i ? ' selected' : '') +
              '>' +
              esc(type === 'units' ? label + ' · ' + unitStandards[i].name : label) +
              '</option>'
          )
          .join('') +
        '</select></label>'
      : '') +
    (type === 'units'
      ? '<p>Знак обозначает род отряда. Форма жетона в карточке показывает эпоху державы. На карте цвет подсветки отряда указывает на его владельца.</p>'
      : '') +
    (summary ? '<p>' + esc(summary) + '</p>' : '') +
    (facts.length
      ? '<div class="book-facts">' + facts.map(([k, v]) => row(k, v)).join('') + '</div>'
      : '') +
    (conditions.length ? group('Требуется', links(conditions)) : '') +
    (unlocks.length ? group('Открывает', links(unlocks)) : '') +
    (rules.units[d.upgradesTo] ? group('Перевооружение', links([['units', d.upgradesTo]])) : '') +
    (works.length
      ? group(
          'Освоение ресурса',
          links(works.map((n) => ['improvements', n])) +
            (d.improvementStats
              ? row('Дополнительно за освоение', yieldText(d.improvementStats, true))
              : '')
        )
      : '') +
    (notes.length
      ? group('Свойства', '<ul>' + notes.map((n) => '<li>' + esc(n) + '</li>').join('') + '</ul>')
      : '') +
    '</div>'
  );
}
