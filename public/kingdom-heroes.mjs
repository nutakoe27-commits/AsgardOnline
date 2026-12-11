import { ownedCities, ownedCompanies } from './kingdom-index.mjs';
import { commemorate, titles } from './kingdom-progress.mjs';

const roster = [
  { name: 'Руна Щитница', specialty: 'guard', ability: 'Оборона и восстановление боевого духа' },
  { name: 'Хальвдан Кормчий', specialty: 'sea', ability: 'Походное снабжение флота' },
  { name: 'Сигне Зоркая', specialty: 'scout', ability: 'Более широкая разведка' },
  { name: 'Фрейдис Серебряная', specialty: 'trade', ability: 'Серебро от рынков' },
  { name: 'Торстен Каменщик', specialty: 'building', ability: 'Быстрое строительство в городе' },
  { name: 'Астрид Скальд', specialty: 'lore', ability: 'Дополнительные знания каждый игровой час' },
];

export function heroCandidates(house) {
  const active = house.heroes ?? {};
  return roster.map((hero) => ({ ...hero, available: !active[hero.specialty] }));
}

export function heroFrom(world, holder) {
  const home = world.houses[holder.house];
  return home?.heroes?.[holder.commander ?? holder.governor] ?? null;
}

export function heroOrder(world, house, order) {
  const heroes = house.heroes ??= {};
  const hero = typeof order.kind === 'string' && Object.hasOwn(heroes, order.kind) ? heroes[order.kind] : null;
  if (order.action === 'invite-hero') {
    const candidate = roster.find((person) => person.specialty === order.kind);
    if (!candidate || hero || titles[house.title].capacity < 24 || house.accounts.influence < 6 ||
        Object.keys(heroes).length >= 3) throw Error('Для приглашения нужны титул ярла, свободное место и 6 влияния.');
    house.accounts.influence -= 6;
    heroes[order.kind] = { ...candidate, experience: 0 };
    const story = 'К клану присоединился герой · ' + candidate.name;
    commemorate(house, world.tick, 'hero-' + order.kind, story, 4, house.capital);
    return story;
  }
  if (!hero) throw Error('Сначала пригласите этого героя.');
  const company = typeof order.unit === 'string' && Object.hasOwn(world.companies, order.unit)
    ? world.companies[order.unit] : null;
  const city = Number.isSafeInteger(order.city) ? world.cities[order.city] : null;
  const assistant = order.action === 'command-hero' ? company : city;
  if (!assistant || assistant.house !== house.id) throw Error('Выберите свою дружину или поселение.');
  for (const unit of ownedCompanies(world, house.id)) {
    if (unit.commander === hero.specialty) unit.commander = null;
  }
  for (const place of ownedCities(world, house.id)) {
    if (place.governor === hero.specialty) place.governor = null;
  }
  if (order.action === 'command-hero') assistant.commander = hero.specialty;
  else assistant.governor = hero.specialty;
  return hero.name + ' · новое назначение';
}

export function heroExperience(world, unit, points) {
  const hero = heroFrom(world, unit);
  if (hero) hero.experience = Math.min(20, hero.experience + points);
}
