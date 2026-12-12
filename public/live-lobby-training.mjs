import { around, distance, neighbours, water } from './league-map.mjs';
import { companies, newKingdomTraining, plotPlans, plotRights } from './kingdom-engine.mjs';
import { ground, resource } from './kingdom-map.mjs';
import { progressOf } from './kingdom-progress.mjs';

export const kingdomLessons = {
  settlement: { title: 'Первое поселение', art: 'home', detail: 'Основать второе поселение за пределами столицы.' },
  economy: { title: 'Экономика королевства', art: 'resource', detail: 'Поставить железную шахту в очередь и дождаться завершения.' },
  territory: { title: 'Освоение территорий', art: 'map', detail: 'Включить авторазведку и открыть пять новых гексов.' },
  army: { title: 'Создание дружины', art: 'army', detail: 'Нанять ещё одну дружину в столице.' },
  battle: { title: 'Тактика сражений', art: 'army', detail: 'Сравнить прогноз боя и одержать победу над налётчиками.' },
  sailing: { title: 'Мореплавание', art: 'ship', detail: 'Высадить морскую экспедицию на подходящем берегу.' },
  trade: { title: 'Торговля и дипломатия', art: 'commerce', detail: 'Купить камень и заключить торговый договор с учебным соседом.' },
  faith: { title: 'Боги и ритуалы', art: 'gods', detail: 'Провести ритуал в действующем святилище.' },
};

export function lessonFrom(value) {
  return typeof value === 'string' && Object.hasOwn(kingdomLessons, value) ? value : null;
}

function navalFixture(world, house, city, unit) {
  progressOf(house).learned.push('navigation', 'voyages');
  city.buildings.push('shipyard');
  for (const k of around(city.k, 12)) {
    if (!water(ground(k, world.seed))) continue;
    const target = neighbours(k).find((n) => !water(ground(n, world.seed)) && ground(n, world.seed) !== 'Mountain' &&
      plotRights(world, n, house) === 'wild' && Object.values(world.cities).every((town) => distance(town.k, n) >= 3));
    if (target === undefined) continue;
    Object.assign(unit, { kind: 'drakkar', k, people: companies.drakkar.people, maximum: companies.drakkar.people });
    city.recruited = unit.people;
    for (const known of around(k, 2)) house.seen[known] = true;
    return target;
  }
}

export function newKingdomLesson(lesson) {
  const world = newKingdomTraining();
  const house = world.houses.raven;
  const city = world.cities[house.capital];
  const unit = Object.values(world.companies).find((company) => company.house === house.id);
  const hostile = Object.values(world.companies).find((company) => company.kind === 'raiders');
  const lessonState = world.lesson = { name: lesson, origin: city.k, unit: unit.id };

  switch (lesson) {
  case 'settlement': {
    const original = unit.k;
    for (const k of around(house.capital, 6)) {
      if (city.k === k || world.cities[k] || distance(k, city.k) < 3) continue;
      unit.k = k;
      house.seen[k] = true;
      if (plotPlans(world, house, city, k).includes('settlement')) {
        lessonState.target = k;
        break;
      }
    }
    if (lessonState.target === undefined) unit.k = original;
    break;
  }
  case 'economy':
    lessonState.target = Object.keys(house.seen).map(Number).find((k) => resource(k, world.seed) === 'Iron');
    break;
  case 'army':
    city.workers.farming = Math.max(0, city.workers.farming - 3);
    unit.k = neighbours(city.k).find((k) => !water(ground(k, world.seed)) && ground(k, world.seed) !== 'Mountain') ?? city.k;
    break;
  case 'battle': {
    const k = neighbours(hostile.k).find((n) => !world.cities[n] && !water(ground(n, world.seed)) && ground(n, world.seed) !== 'Mountain');
    if (k !== undefined) unit.k = k;
    Object.assign(unit, { kind: 'spears', people: 6, maximum: 6, morale: 100 });
    city.recruited = unit.people;
    hostile.people = 2;
    for (const known of around(unit.k, 2)) house.seen[known] = true;
    lessonState.target = hostile.k;
    break;
  }
  case 'sailing':
    lessonState.target = navalFixture(world, house, city, unit);
    break;
  case 'trade': {
    const trader = world.houses[world.trainingTrader];
    city.buildings.push('market');
    progressOf(house).learned.push('logistics', 'treaties');
    if (trader) {
      house.seen[trader.capital] = true;
      trader.seen[house.capital] = true;
    }
    break;
  }
  case 'faith':
    city.buildings.push('shrine');
    house.accounts.favour = 12;
    break;
  }
  return world;
}

export function lessonObjective(world, house) {
  const lesson = world.lesson;
  const entry = lesson && kingdomLessons[lesson.name];
  if (!entry || !house) return null;
  const practice = house.progress?.practice ?? {};
  const achievement = (key) => (house.progress?.deeds ?? []).some(({ deed }) => deed === key);
  const unit = world.companies[lesson.unit];
  const inQueue = (kind) => Object.values(world.cities).some((city) =>
    city.house === house.id && city.queue.some((project) => project.kind === kind));
  const map = (tile, label) => ({ tile, label });
  const company = (label) => unit ? { tile: unit.k, unit: unit.id, label } : { tile: house.capital, city: 'army', label: 'К набору' };
  const screen = (pane, label) => ({ pane, label });
  const tasks = {
    settlement: () => ({ done: achievement('first-village'),
      next: inQueue('settlement') ? { tile: house.capital, city: 'construction', label: 'Проверить очередь' } :
        map(lesson.target ?? house.capital, 'К месту основания') }),
    economy: () => ({ done: achievement('first-mine'),
      next: inQueue('mine') ? { tile: house.capital, city: 'construction', label: 'К очереди шахты' } :
        map(lesson.target ?? house.capital, 'К железной жиле') }),
    territory: () => ({ done: (practice.explored ?? 0) >= 5, next: company('К разведчикам') }),
    army: () => ({ done: (practice.companies ?? 0) > 0, next: { tile: house.capital, city: 'army', label: 'К набору' } }),
    battle: () => ({ done: (practice.battles ?? 0) > 0, next: company('К боевой дружине') }),
    sailing: () => ({ done: achievement('first-voyage'), next: company('К драккару') }),
    trade: () => {
      const activity = house.tradeActivity ?? [];
      const bought = activity.some((event) => event.spent > 0);
      const signed = activity.some((event) => event.shipments > 0) || Object.values(world.trade?.contracts ?? {})
        .some((deal) => deal.seller === house.id && deal.buyer === world.trainingTrader && deal.state !== 'offered');
      return { done: bought && signed, next: { ...screen('commerce', bought ? 'К договорам' : 'К рынку'),
        tab: bought ? 'contracts' : 'market' } };
    },
    faith: () => ({ done: house.events.some((event) => event.kind === 'myth'), next: screen('pantheon', 'К ритуалам') }),
  };
  return { ...entry, ...tasks[lesson.name]() };
}
