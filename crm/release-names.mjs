// Names of published clients that predate RELEASE_NAME, keyed by their public file fingerprint.
const historicalNames = new Map([
  ['b156930e8c7c24e013104069f545ab73', 'Непрерывная авторазведка'],
  ['98653a7e1a7b84a9a09f6c01b1cd9a27', 'Разведка вдоль границ державы'],
  ['50aba3ed9bafc6bfa623ccffe38d71cc', 'Постоянный обзор разведанных земель'],
  ['130dd9a2c3686315e26c04a5f939e30d', 'Переправы, полевые приказы и схематичная карта'],
  ['2980e813532edad6d405a9ac273c3f1e', 'Знаки отрядов и ресурсов на схематичной карте'],
  ['1af01e67ec62b27ea81aa4e3bf13e20f', 'Настройки графики в меню и в игре'],
  ['be3c89cc22b9c454b0f57feeca979441', 'Кнопки действий и навигация в Совете дома'],
  ['e62983f865de2fbe8571f6ff837ff317', 'Тестовые группы и откат обновлений'],
]);
const gitLabel = /^[a-f\d]{7,64}(?:\s+(.+))?$/i;
const releaseDate = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Moscow',
});

export function hasReleaseName(label) {
  return Boolean(label?.trim()) && !gitLabel.test(label.trim());
}

export function displayReleaseName({ id, label, created }) {
  if (hasReleaseName(label)) return label.trim();
  return (
    historicalNames.get(id) || gitLabel.exec(label?.trim())?.[1] || 'Выпуск от ' + releaseDate.format(created)
  );
}
