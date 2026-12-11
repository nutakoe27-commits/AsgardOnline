import { canPay, payMaterials } from './kingdom-economy.mjs';
import { commemorate, follows, practise, titles } from './kingdom-progress.mjs';
import { around, distance, hash, valid, water } from './league-map.mjs';
import { ground } from './kingdom-map.mjs';

export const gods = {
  odin: { label: 'Один', rite: 'Вороны Одина', effect: 'Четыре хода показывают местность вокруг выбранного гекса.',
    material: 'silver', amount: 25, favour: 4, duration: 4, cooldown: 9, target: 'plot' },
  thor: { label: 'Тор', rite: 'Щит Тора', effect: 'Четыре хода усиливает оборону выбранной дружины.',
    material: 'iron', amount: 8, favour: 5, duration: 4, cooldown: 9, target: 'company' },
  freyr: { label: 'Фрейр', rite: 'Благословение урожая', effect: 'Четыре хода сбор провизии выше на 30%.',
    material: 'silver', amount: 25, favour: 5, duration: 4, cooldown: 10 },
  freyja: { label: 'Фрейя', rite: 'Дар Фрейи', effect: 'Четыре хода ускоряет естественный рост населения.',
    material: 'provisions', amount: 35, favour: 4, duration: 4, cooldown: 10 },
  njord: { label: 'Ньёрд', rite: 'Ветер Ньёрда', effect: 'Караваны в пути проходят на один гекс больше за ход.',
    material: 'silver', amount: 30, favour: 4, duration: 4, cooldown: 10 },
  loki: { label: 'Локи', rite: 'Сделка Локи', effect: 'Рискованный обмен серебра на влияние. Исход открывается после ритуала.',
    material: 'silver', amount: 18, favour: 4, duration: 1, cooldown: 12 },
};

const sites = ['Корни Иггдрасиля', 'Древний курган', 'Источник Мимира', 'Алтарь Тора', 'Врата Биврёста'];
export function sacredPlace(world, k) {
  if (!valid(k)) return null;
  const terrain = ground(k, world.seed);
  if (water(terrain) || terrain === 'Mountain') return null;
  const value = hash(k, world.seed, 816);
  return value % 47 === 0 ? sites[Math.floor(value / 47) % sites.length] : null;
}

export function pantheonOf(house) {
  return house.pantheon ??= { regard: {}, active: {}, cooldown: {} };
}

export function blessing(world, house, kind) {
  const active = house?.pantheon?.active[kind];
  return active && active.until > world.tick ? active : null;
}

export function divineSight(world, house) {
  const ravens = blessing(world, house, 'odin');
  return ravens ? around(ravens.target, 2) : [];
}

const sanctuary = (world, house) => Object.values(world.cities).some((city) =>
  city.house === house.id && !city.occupiedBy && city.buildings.includes('shrine')) ||
  Object.values(world.outposts).some((post) => post.house === house.id && !post.occupiedBy && post.kind === 'shrine' && post.supply > 25);

export function ritualStatus(world, house, kind) {
  const god = typeof kind === 'string' && Object.hasOwn(gods, kind) ? gods[kind] : null;
  if (!god) return 'Неизвестный ритуал.';
  if (!sanctuary(world, house)) return 'Постройте святилище.';
  const pantheon = pantheonOf(house);
  if (pantheon.cooldown[kind] > world.tick) return 'Восстановление · ' + (pantheon.cooldown[kind] - world.tick) + ' ход.';
  if (Object.keys(gods).filter((key) => blessing(world, house, key)).length >= 3)
    return 'Уже действуют три благословения.';
  if (house.accounts.favour < god.favour || !canPay(house.stock, { [god.material]: god.amount }))
    return 'Для ритуала не хватает ресурсов или благосклонности.';
  return '';
}

function need(condition, message) {
  if (!condition) throw Error(message);
}

function quest(world, house, k) {
  const site = sacredPlace(world, k);
  const company = Object.values(world.companies).find((unit) => unit.k === k && unit.house === house.id && unit.supply);
  need(site && company, 'Для испытания нужна снабжённая дружина на священной земле.');
  const identifier = 'sacred-' + k;
  const text = 'Пройдено испытание «' + site + '».';
  need(commemorate(house, world.tick, identifier, text, 14, k), 'Испытание уже пройдено.');
  practise(house, 'honours');
  const kind = { 'Корни Иггдрасиля': 'freyr', 'Древний курган': 'freyja', 'Источник Мимира': 'odin',
    'Алтарь Тора': 'thor', 'Врата Биврёста': 'njord' }[site];
  const pantheon = pantheonOf(house);
  pantheon.regard[kind] = Math.min(100, (pantheon.regard[kind] || 0) + 10);
  house.accounts.favour += 5;
  if (kind === 'odin') house.accounts.knowledge += 4;
  return text;
}

export function seasonalOrder(world, house, command) {
  if (command.action === 'sacred-quest') return quest(world, house, command.k);
  const kind = command.kind, reason = ritualStatus(world, house, kind);
  need(!reason, reason);
  const god = gods[kind];
  let target = null;
  if (god.target === 'plot') {
    need(valid(command.k) && house.seen[command.k], 'Сначала выберите известный гекс.');
    target = command.k;
  }
  if (god.target === 'company') {
    const company = typeof command.unit === 'string' && Object.hasOwn(world.companies, command.unit) && world.companies[command.unit];
    need(company?.house === house.id, 'Выберите свою дружину для благословения.');
    target = company.id;
  }
  payMaterials(house.stock, { [god.material]: god.amount });
  house.accounts.favour -= god.favour;
  const pantheon = pantheonOf(house);
  pantheon.active[kind] = { target, until: world.tick + god.duration };
  pantheon.cooldown[kind] = world.tick + god.cooldown;
  pantheon.regard[kind] = Math.min(100, (pantheon.regard[kind] || 0) + 4);
  if (kind === 'loki') {
    const gain = hash(house.capital, world.seed, world.tick) % 3 ? 5 : 0;
    house.accounts.influence += gain;
    return gain ? 'Локи помог получить влияние · +' + gain : 'Локи принял дар и улыбнулся.';
  }
  return 'Действует благословение «' + god.rite + '».';
}

export const finalTick = (world) => world.ticksPerSeason * 4;
const chapters = [
  { label: 'Высадка', at: 0 },
  { label: 'Экспансия', at: 0.20 },
  { label: 'Расцвет', at: 0.40 },
  { label: 'Соперничество', at: 0.60 },
  { label: 'Фимбулвинтер', at: 0.83 },
  { label: 'Рагнарёк', at: 0.92 },
];

export function chapter(world) {
  return chapters.filter((phase) => world.tick >= Math.floor(finalTick(world) * phase.at)).at(-1).label;
}

export function seasonalForecast(world, house, production) {
  if (chapter(world) === 'Фимбулвинтер') production.provisions *= .85;
  if (blessing(world, house, 'freyr')) production.provisions *= 1.30;
  return production;
}

export function seasonalTick(world, event) {
  const phase = chapter(world);
  const began = phase !== world.chapter;
  for (const house of Object.values(world.houses)) {
    if (sanctuary(world, house)) {
      house.accounts.favour += follows(house, 'ancestors') ? 1 : 2;
      if (follows(house, 'runes') && canPay(house.stock, { silver: 2 })) {
        payMaterials(house.stock, { silver: 2 });
        house.accounts.favour += 2;
      }
      if (world.cities[house.capital]?.buildings.includes('greatTemple') && !world.cities[house.capital].occupiedBy)
        house.accounts.favour += 2;
    }
    if (began) {
      event(world, house, 'season', 'Глава сезона · ' + phase, house.capital);
      if (phase === 'Рагнарёк' && house.stock.provisions >= 150) {
        commemorate(house, world.tick, 'winter-stores', 'Клан сохранил достаточные запасы к Рагнарёку', 10, house.capital);
      }
      if (phase === 'Рагнарёк') {
        const k = around(house.capital, 2).find((key) => distance(key, house.capital) === 2 &&
          house.seen[key] && !water(ground(key, world.seed)) && ground(key, world.seed) !== 'Mountain' &&
          !world.cities[key] && !world.outposts[key] && !Object.values(world.companies).some((unit) => unit.k === key));
        if (k !== undefined) {
          const id = 'draugr-' + ++world.serial;
          world.companies[id] = { id, kind: 'draugr', k, house: 'raiders', people: 5, maximum: 5,
            morale: 75, supply: 3, experience: 2, formation: 'line', orders: [] };
          event(world, house, 'myth', 'На границе появились восставшие драугры.', k);
        }
      }
    }
  }
  world.chapter = chapter(world);
  if (world.tick < finalTick(world) || world.result) return;
  const ranking = Object.values(world.houses).filter((house) => house.id !== world.trainingTrader).map((house) => ({
    id: house.id, name: world.cities[house.capital]?.name ?? house.id, glory: house.accounts.glory,
    title: titles[house.title].label, deeds: house.progress?.deeds.length ?? 0,
  })).sort((a, b) => b.glory - a.glory || b.deeds - a.deeds || a.id.localeCompare(b.id));
  const awards = [
    ['Завоеватель', 'battles'], ['Великий торговец', 'tradeContracts'], ['Первооткрыватель', 'explored'],
    ['Избранник богов', 'honours'], ['Союзник Севера', 'fellowship'], ['Великий строитель', 'sites'],
  ].flatMap(([title, kind]) => {
    const scored = ranking.map((leader) => ({
      ...leader, score: world.houses[leader.id].progress?.practice[kind] ?? 0,
    })).sort((a, b) => b.score - a.score);
    if (!scored[0]?.score) return [];
    return [{ title, names: scored.filter(({ score }) => score === scored[0].score).map(({ name }) => name), score: scored[0].score }];
  });
  world.result = { tick: world.tick, ranking, awards };
  for (const house of Object.values(world.houses))
    event(world, house, 'season', 'Сезон завершён. Итоги и сага доступны в разделе развития.', house.capital);
}

export const questAvailable = (world, house, k) =>
  !!sacredPlace(world, k) && !house.progress?.deeds.some((item) => item.deed === 'sacred-' + k) &&
  Object.values(world.companies).some((unit) => unit.k === k && unit.house === house.id && unit.supply);
