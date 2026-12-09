export const inventoryLimit = 3;
export const boosters = Object.freeze({
  food: {
    name: 'Зимние запасы',
    icon: '❧',
    effect: 'Добавляют 8 еды в амбар города. Рост населения проверяется при следующем сборе урожая.'
  },
  tools: {
    name: 'Набор мастера',
    icon: '⚒',
    effect: 'Добавляет до 8 единиц производства текущему проекту. Нужен заказ в очереди города.'
  },
  citizens: {
    name: 'Новые семьи',
    icon: '⌂',
    effect:
      'Сразу добавляют одного жителя городу с населением от 1 до 4. Один раз за сезон в выбранном мире.'
  },
  settler: {
    name: 'Поселенец',
    icon: '⚑',
    effect:
      'Сразу создаёт поселенца в городе с населением от 3. В городе нужно свободное гражданское место. Один раз за сезон в выбранном мире.'
  }
});
export const rewardCycle = ['food', 'tools', 'citizens', 'food', 'tools', 'food', 'settler'];

export const expeditionOutfits = {
  Worker: { title: 'Артель', effect: 'Рабочий сразу готов улучшать землю и прокладывать дороги после открытия нужной технологии.' },
  Scout: { title: 'Разведка', effect: 'Разведчик сразу готов к походу. Дом получает 15 золота на первые расходы.' }
};
export const expeditionWindow = 48 * 3600000;

export const landingSupplies = [
  { day: 2, kind: 'food' },
  { day: 8, kind: 'tools' },
  { day: 16, kind: 'food' },
  { day: 23, kind: 'tools' }
];
export const supplyTasks = [
  { id: 'scholars', action: 'research', goal: 1, kind: 'food', title: 'Выбрать первое исследование' },
  { id: 'homestead', action: 'found', goal: 1, kind: 'tools', title: 'Основать город поселенцем' },
  {
    id: 'frontier',
    action: 'buyLand',
    goal: 2,
    kind: 'food',
    title: 'Купить две земли для своих городов'
  },
  { id: 'council', action: 'policy', goal: 1, kind: 'tools', title: 'Принять общественный институт' }
];

export const seasonDayAt = (start, at) => Math.max(1, 1 + Math.floor((at - start) / 86400000));

export const landingPlans = {
  settlers: {name:'Новые земли', effect:'Поселенец, рабочий и 20 пищи в выбранный город.'},
  masters: {name:'Гильдия мастеров', effect:'Оплатите половину стоимости двух разных проектов. Завершение проверяется при городском сборе.'},
  defenders: {name:'Дружина ярла', effect:'Два постоянных отряда — пехота и стрелки. Вооружение соответствует освоенным технологиям дома или большинства держав.'}
};
