// Stable keys are used in telemetry from this version of the fjord campaign.
export const tutorialStages = [
  ['shore', 'Осмотр берега'],
  ['found', 'Основание столицы'],
  ['outfit', 'Снаряжение разведчика'],
  ['scout', 'Первый маршрут'],
  ['study', 'Выбор исследования'],
  ['labor', 'Работа горожан', 'waitStudy'],
  ['build', 'Строительство амбара', 'waitScout'],
  ['report', 'Осмотр рудника'],
  ['occupy', 'Захват рудника', 'waitGuard'],
  ['returnHome', 'Возвращение дружины', 'waitHome'],
  ['fort', 'Оборона ворот'],
  ['harvest', 'Ожидание сбора и дозора', 'waitRaid'],
  ['alarm', 'Обнаружение налётчиков', 'approach'],
  ['battle', 'Бой у ворот'],
  ['ranking', 'Рейтинг дома'],
  ['home', 'Завершение похода'],
  ['free', 'Переход к самостоятельной игре']
];
const aliases = new Map(tutorialStages.flatMap(([key, , ...waits]) =>
  [key, ...waits].map(step => [step, key])));
export const tutorialStage = step => aliases.get(step);
