// The two trees run concurrently. A boost is earned once and can precede choosing the discovery.
export const ERAS = [
  'Родовые земли',
  'Век мореходов',
  'Королевства',
  'Мануфактуры',
  'Индустрия',
  'Космический век'
];
const discovery = (name, era, cost, needs, effect, boost, task) => ({
  name,
  era,
  cost,
  needs,
  effect,
  boost,
  task
});
export const TECH = {
  writing: discovery(
    'Руническое письмо',
    0,
    14,
    [],
    'Открывает школу рун и библиотеку.',
    'village',
    'Возьмите селение.'
  ),
  tools: discovery(
    'Обработка металла',
    0,
    12,
    [],
    'Открывает лучников и разработку рудных жил.',
    'forge',
    'Постройте кузнечную слободу.'
  ),
  sail: discovery(
    'Клинкерные суда',
    1,
    23,
    ['tools'],
    'Отряды пересекают фьорды. Открывает гавань.',
    'trade',
    'Проложите торговый путь.'
  ),
  masonry: discovery(
    'Каменное зодчество',
    1,
    22,
    ['tools'],
    'Открывает стены и Круг камней.',
    'improve',
    'Улучшите клетку строителем.'
  ),
  stars: discovery(
    'Астрономия',
    2,
    36,
    ['writing', 'sail'],
    'Открывает Полярную обсерваторию.',
    'library',
    'Постройте библиотеку.'
  ),
  steel: discovery(
    'Закалённая сталь',
    2,
    33,
    ['masonry'],
    'Открывает дружину латников и повышение хирда.',
    'mine',
    'Разработайте рудник.'
  ),
  press: discovery(
    'Печатный станок',
    3,
    48,
    ['writing', 'masonry'],
    'Библиотеки дают ещё 3 науки и 2 культуры. Открывает тайные операции.',
    'work',
    'Создайте великое произведение.'
  ),
  steam: discovery(
    'Паровая машина',
    4,
    60,
    ['steel', 'sail'],
    'Открывает фабрику, железную дорогу и бомбарды.',
    'smith',
    'Постройте кузницу.'
  ),
  power: discovery(
    'Электрификация',
    4,
    65,
    ['steam', 'press'],
    'Каждая фабрика получает ещё 4 труда. Открывает радиобашню, аэродром и авиакрылья.',
    'factory',
    'Постройте фабрику.'
  ),
  rocket: discovery(
    'Ракетная техника',
    5,
    82,
    ['stars', 'power'],
    'Открывает космодром и запуск спутника.',
    'observatory',
    'Постройте Полярную обсерваторию.'
  ),
  orbit: discovery(
    'Орбитальная навигация',
    5,
    105,
    ['rocket'],
    'Открывает пилотируемую экспедицию после запуска спутника.',
    'satellite',
    'Выведите спутник на орбиту.'
  )
};
export const CIVICS = {
  moot: discovery(
    'Народный тинг',
    0,
    12,
    [],
    'Открывает выбор государственного курса.',
    'village',
    'Возьмите селение.'
  ),
  rites: discovery(
    'Предания рода',
    0,
    15,
    [],
    'Открывает святилище, основание веры и проповедников.',
    'farm',
    'Заложите общинные поля.'
  ),
  guild: discovery(
    'Купеческие гильдии',
    1,
    23,
    ['moot'],
    'Открывает международные торговые маршруты и политику торговли.',
    'market',
    'Постройте торжище.'
  ),
  saga: discovery(
    'Искусство скальдов',
    1,
    24,
    ['rites'],
    'Открывает дом сказителей и приглашение великих людей.',
    'shrine',
    'Постройте святилище.'
  ),
  law: discovery(
    'Свод законов',
    2,
    37,
    ['moot', 'guild'],
    'Открывает послов, назначение губернатора и вторую ячейку политики.',
    'trade',
    'Проложите торговый путь.'
  ),
  charter: discovery(
    'Городские вольности',
    3,
    47,
    ['law', 'saga'],
    'Открывает выставки и Зал тысячи саг.',
    'work',
    'Создайте великое произведение.'
  ),
  congress: discovery(
    'Северный конгресс',
    4,
    65,
    ['charter'],
    'Открывает избрание верховного ярла при поддержке двух вольных боргов.',
    'envoy',
    'Отправьте посла.'
  ),
  broadcast: discovery(
    'Всемирное вещание',
    5,
    80,
    ['charter'],
    'Удваивает туризм великих произведений и открывает культурную победу.',
    'exhibit',
    'Проведите выставку.'
  )
};
export const TREES = { science: TECH, culture: CIVICS };
export const POLICIES = {
  harvest: { name: 'Общинные наделы', need: 'moot', desc: '+2 пищи в каждом городе.' },
  craft: { name: 'Артели мастеров', need: 'moot', desc: '+2 труда в каждом городе.' },
  caravan: { name: 'Вольная торговля', need: 'guild', desc: '+3 серебра за действующий торговый путь.' },
  scholars: { name: 'Школы летописцев', need: 'saga', desc: '+2 науки в каждом городе.' },
  pilgrimage: { name: 'Паломничество', need: 'rites', desc: '+2 веры в каждом городе.' },
  patron: { name: 'Меценатство', need: 'charter', desc: '+2 покровительства за шаг.' }
};
export const GREAT = {
  sage: { name: 'Звездочёт', desc: '+25 к текущей технологии.' },
  poet: { name: 'Скальд', desc: 'Создаёт великое произведение, приносящее туризм.' },
  mason: { name: 'Зодчий', desc: '+30 труда в первый проект выбранного города.' }
};
export const VICTORIES = {
  score: 'По очкам',
  science: 'Научная',
  culture: 'Культурная',
  faith: 'Религиозная',
  domination: 'Военная',
  diplomacy: 'Дипломатическая'
};
export const SUPPLIES = { grain: 'Ячмень', iron: 'Железо', amber: 'Янтарь', fur: 'Мех' };
export const UPGRADES = {
  field: { name: 'Пашня', food: 2, work: 0 },
  mine: { name: 'Рудник', food: 0, work: 2 },
  mill: { name: 'Лесопилка', food: 0, work: 2 }
};
export const canStudy = (e, k) =>
  Object.hasOwn(TECH, k) || Object.hasOwn(CIVICS, k)
    ? !e.known.includes(k) && (TECH[k] ?? CIVICS[k]).needs.every((n) => e.known.includes(n))
    : false;
export const targetCost = (e, k) =>
  Math.ceil((TECH[k] ?? CIVICS[k]).cost * (e.boosts.includes((TECH[k] ?? CIVICS[k]).boost) ? 0.65 : 1));
export const eraOf = (e) => Math.max(0, ...e.known.map((k) => (TECH[k] ?? CIVICS[k]).era));
const district = (name, need, stat, near, mark, cost, desc) => ({
  group: 'district',
  name,
  need,
  stat,
  near,
  mark,
  cost,
  desc
});
const building = (name, need, requires, stat, amount, cost, desc) => ({
  group: 'building',
  name,
  need,
  requires,
  stat,
  amount,
  cost,
  desc
});
const project = (name, need, cost, desc, extra = {}) => ({
  group: 'project',
  name,
  need,
  cost,
  desc,
  ...extra
});
export const NEW_ITEMS = {
  builder: {
    name: 'Строители',
    group: 'unit',
    cost: 12,
    hp: 4,
    hit: 0,
    sight: 2,
    mark: 'Р',
    charges: 3,
    desc: 'Три улучшения земель в пределах двух переходов от своего города.'
  },
  bow: {
    name: 'Лучники',
    group: 'unit',
    need: 'tools',
    cost: 17,
    hp: 7,
    hit: 3,
    range: 2,
    shot: 3,
    sight: 3,
    mark: 'Л',
    desc: 'Обстреливает видимый отряд в пределах двух переходов. На перезарядку уходит шаг.'
  },
  heavy: {
    name: 'Латники',
    group: 'unit',
    need: 'steel',
    cost: 30,
    hp: 15,
    hit: 8,
    sight: 2,
    mark: 'Б',
    capture: true,
    desc: 'Тяжёлый отряд захватывает города. Снабжение железом удешевляет перевооружение хирда.'
  },
  speaker: {
    name: 'Проповедники',
    group: 'unit',
    need: 'rites',
    cost: 20,
    hp: 4,
    hit: 0,
    sight: 2,
    mark: 'В',
    charges: 2,
    desc: 'Две проповеди. Обращает город в пределах двух переходов в основанную вашим домом веру.'
  },
  academy: district(
    'Школа рун',
    'writing',
    'science',
    'peak',
    'Н',
    15,
    'Наука от соседних гор и районов.'
  ),
  shrine: district('Святилище', 'rites', 'faith', 'woods', 'В', 15, 'Вера от соседних лесов и районов.'),
  theater: district(
    'Дом сказителей',
    'saga',
    'culture',
    'plain',
    'И',
    20,
    'Культура от соседних лугов и районов.'
  ),
  harbor: district(
    'Гавань',
    'sail',
    'work',
    'water',
    'Г',
    19,
    'На берегу фьорда. Даёт производство, серебро и дополнительный торговый путь.'
  ),
  library: building('Библиотека', 'writing', 'academy', 'science', 4, 18, '+4 науки и покровительство.'),
  altar: building('Капище', 'rites', 'shrine', 'faith', 4, 19, '+4 веры и покровительство.'),
  stage: building(
    'Сцена скальдов',
    'saga',
    'theater',
    'culture',
    4,
    20,
    '+4 культуры и покровительство.'
  ),
  wharf: building('Верфь', 'sail', 'harbor', 'work', 4, 24, '+4 производства.'),
  walls: project('Каменные стены', 'masonry', 20, 'Защитник городского центра наносит +3 урона.', {
    structure: true
  }),
  stones: project('Круг камней', 'masonry', 38, 'Чудо света. +4 веры и +2 культуры в городе.', {
    wonder: true
  }),
  observatory: project('Полярная обсерватория', 'stars', 52, 'Чудо света. +7 науки и покровительство.', {
    wonder: true
  }),
  longhall: project('Зал тысячи саг', 'charter', 64, 'Чудо света. +5 культуры и +3 туризма за шаг.', {
    wonder: true
  }),
  factory: project('Фабрика', 'steam', 40, '+4 труда. Электрификация удваивает прибавку.', {
    structure: true
  }),
  rail: project('Железная дорога', 'steam', 36, 'Торгующий город получает ещё +3 производства.', {
    structure: true
  }),
  radio: project('Радиобашня', 'power', 40, '+3 культуры и +2 туризма за шаг.', { structure: true }),
  spaceport: project('Космодром', 'rocket', 56, 'Здесь можно строить орбитальные проекты.', {
    structure: true
  }),
  satellite: project('Первый спутник', 'rocket', 65, 'Первая ступень научной победы.', {
    facility: 'spaceport',
    national: true
  }),
  expedition: project(
    'Пилотируемая экспедиция',
    'orbit',
    90,
    'Завершает научную победу после первого спутника.',
    { facility: 'spaceport', national: true }
  ),
  exhibit: project(
    'Выставка саг',
    'charter',
    32,
    'При наличии великого произведения приносит 18 туризма.'
  ),
  congress: project(
    'Созыв конгресса',
    'congress',
    58,
    'Победа, если к завершению вас поддерживают два вольных борга (по 3 посла и единоличное первенство).'
  ),
  bombard: {
    name: 'Бомбарды',
    group: 'unit',
    need: 'steam',
    cost: 37,
    hp: 11,
    hit: 4,
    sight: 3,
    mark: 'А',
    range: 3,
    shot: 6,
    desc: 'Обстрел на три перехода. Стены города поглощают часть урона.'
  },
  airfield: project('Аэродром', 'power', 55, 'Здесь обучаются авиакрылья.', { structure: true }),
  wing: {
    name: 'Авиакрыло',
    group: 'unit',
    need: 'power',
    facility: 'airfield',
    cost: 48,
    hp: 12,
    hit: 4,
    sight: 4,
    mark: 'Э',
    range: 5,
    shot: 8,
    desc: 'Вылет из своего города на пять переходов. Стоит 8 серебра, подготовка — два шага.'
  },
  repairs: project(
    'Восстановление стен',
    'masonry',
    16,
    'Восстанавливает стены до 12 прочности после двух шагов без обстрела.',
    { facility: 'walls' }
  ),
  museum: project(
    'Музей древностей',
    'charter',
    36,
    'Хранит три реликвии с мест сражений. Каждая даёт 2 туризма и 1 культуру.',
    { structure: true, baseDistrict: 'theater' }
  ),
  longship: {
    name: 'Драккар с десантом',
    group: 'unit',
    need: 'sail',
    cost: 26,
    hp: 12,
    hit: 5,
    sight: 3,
    mark: 'Д',
    capture: true,
    desc: 'Морская дружина высаживается на сушу. При атаке из фьорда или на берегу наносит ещё 3 урона.'
  },
  wind: project(
    'Ветровая станция',
    'power',
    42,
    'Чистая энергия для фабрики. Сохраняет прибавку труда и прекращает её выбросы.',
    { structure: true, facility: 'factory' }
  ),
  barrier: project(
    'Береговая дамба',
    'steam',
    32,
    'Защищает продовольствие прибрежного города от повышения уровня моря.',
    { structure: true }
  )
};
export const GOVERNORS = {
  steward: { name: 'Управитель', desc: '+2 пищи и +2 труда в назначенном городе.' },
  sage: { name: 'Законоговоритель', desc: '+4 науки и +2 культуры в назначенном городе.' },
  marshal: { name: 'Воевода', desc: 'Обнаруживает вражеских агентов и укрепляет лояльность.' }
};
export const GOVERNMENTS = {
  council: { name: 'Совет старейшин', desc: '+1 культура в каждом городе.' },
  crown: { name: 'Держава конунга', desc: '+2 труда в городах с гарнизоном.' },
  republic: { name: 'Союз вольных городов', desc: '+2 серебра и +1 науки за действующий торговый путь.' }
};
export const BELIEFS = {
  tithe: { name: 'Десятина', desc: '+2 серебра за каждый город вашей веры.' },
  hearth: { name: 'Священный очаг', desc: '+2 пищи в своих городах вашей веры.' },
  script: { name: 'Хранители рун', desc: '+2 науки за каждый город вашей веры.' }
};
export function researchPath(e, track, target) {
  const tree = TREES[track];
  if (!tree || !Object.hasOwn(tree, target)) return [];
  const result = [],
    seen = new Set(e.known);
  function add(key) {
    if (seen.has(key)) return;
    for (const parent of tree[key].needs) add(parent);
    seen.add(key);
    result.push(key);
  }
  add(target);
  return result;
}
export const HOUSES = {
  coast: {
    name: 'Береговые роды',
    desc: 'Следопыты и поселенцы сразу пересекают фьорды. Внешний торговый путь даёт ещё 2 серебра.'
  },
  anvil: {
    name: 'Дети наковальни',
    desc: 'Каждый освоенный рудник даёт своему городу ещё 2 труда за шаг.'
  },
  song: {
    name: 'Хранители саг',
    desc: 'Каждый город даёт ещё 1 культуры. Каждое великое произведение даёт ещё 1 туризма.'
  }
};
export const LANDMARKS = { spring: 'Гейзер Хвера', wood: 'Роща старых ясеней', summit: 'Ледяной венец' };
