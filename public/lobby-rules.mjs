export const lobbyOptions = Object.freeze({
  visibility: { private: 'Приватное · по коду', public: 'Публичное' },
  mapType: { coast: 'Побережье и проливы', archipelago: 'Архипелаг', valleys: 'Горные долины' },
  size: { small: 'Малая', medium: 'Средняя', large: 'Большая' },
  players: { 2: '2 игрока', 4: '4 игрока', 6: '6 игроков', 8: '8 игроков', 12: '12 игроков' },
  hours: { 1: '1 час', 2: '2 часа', 3: '3 часа' },
  economy: { 5: '×5', 10: '×10', 15: '×15', 20: '×20' },
  movement: { 3: '×3', 5: '×5', 10: '×10', 15: '×15' },
  victory: { straits: 'Контроль проливов', fame: 'Слава к концу матча', capitals: 'Захват столиц' },
  diplomacy: { teams: 'Два постоянных альянса', open: 'Свободные договоры', off: 'Дипломатия отключена' },
  mythology: { true: 'Пантеон включён', false: 'Без мифологии' },
  events: { rare: 'Редкие', normal: 'Обычные', off: 'Отключены' },
});

export const lobbyDefaults = Object.freeze({
  visibility: 'private', mapType: 'coast', size: 'medium', players: 6, hours: 3,
  economy: 15, movement: 10, victory: 'straits', diplomacy: 'teams', mythology: true, events: 'rare',
});

const fieldLabels = {
  visibility: 'видимость', mapType: 'тип карты', size: 'размер карты', players: 'число игроков',
  hours: 'длительность', economy: 'скорость экономики', movement: 'скорость передвижения',
  victory: 'условие победы', diplomacy: 'дипломатию', mythology: 'мифологию', events: 'случайные события',
};

export function lobbyRules(input, fail) {
  const parsed = {};
  for (const [field, options] of Object.entries(lobbyOptions)) {
    const raw = input[field] === undefined ? lobbyDefaults[field] : input[field];
    if (!['string', 'number', 'boolean'].includes(typeof raw) || !Object.hasOwn(options, String(raw)))
      throw fail(400, 'Выберите допустимое значение для поля «' + fieldLabels[field] + '».');
    const kind = typeof lobbyDefaults[field];
    parsed[field] = kind === 'number' ? Number(raw) : kind === 'boolean' ? String(raw) === 'true' : raw;
  }
  if (parsed.victory === 'straits' && parsed.mapType === 'valleys')
    throw fail(400, 'Для победы контролем проливов выберите побережье или архипелаг.');
  const { visibility, hours, ...rules } = parsed;
  return { visibility, hours, rules };
}
