import { ownedCities, ownedCompanies, ownedOutposts } from './kingdom-index.mjs';

export const arrivalDays = 30;
export const arrivalHours = 72;
export const maxArrivalBoost = .5;
const catchupTarget = .8;
const recentActivityHours = 7 * 24;
const phases = [
  [1, 'opening', 'Начало сезона'],
  [8, 'adaptive', 'Адаптивная высадка'],
  [15, 'advanced', 'Новая высадка'],
  [22, 'finale', 'Участие в финале'],
  [26, 'registration', 'Регистрация на следующий сезон'],
];

export const arrivalPackages = [
  { population: 18, companies: 1, buildings: [], outposts: [], knowledge: [] },
  { population: 20, companies: 1, buildings: ['granary'], outposts: ['farm'], knowledge: ['granaries'] },
  { population: 22, companies: 2, buildings: ['granary', 'well'], outposts: ['farm', 'logging'],
    knowledge: ['granaries', 'masonry'] },
  { population: 23, companies: 3, buildings: ['granary', 'well', 'storehouse'], settlement: 4,
    outposts: ['farm', 'logging', 'quarry'], knowledge: ['granaries', 'masonry', 'fisheries'] },
];

export function arrivalPhase(stamp, start, end) {
  const day = Math.max(1, Math.min(arrivalDays, 1 + Math.floor(arrivalDays * (stamp - start) / (end - start))));
  const [, phase, label] = phases.findLast(([first]) => first <= day);
  return { day, phase, label, totalDays: arrivalDays };
}

function economicScore(population, settlements, buildings, outposts, companies, knowledge) {
  return 2 * population + 8 * settlements + 5 * buildings + 5 * outposts + 2 * companies + 3 * knowledge;
}

function houseEconomy(world, house) {
  const towns = ownedCities(world, house.id).filter((city) => !city.occupiedBy);
  return economicScore(towns.reduce((sum, city) => sum + city.population, 0), towns.length,
    towns.reduce((sum, city) => sum + city.buildings.length, 0),
    ownedOutposts(world, house.id).filter((post) => !post.occupiedBy).length,
    ownedCompanies(world, house.id).length, house.progress?.learned.length ?? 0);
}

export function arrivalPackage(day, benchmark) {
  const tier = day >= 20 ? 3 : day >= 15 ? 2 : day >= 8 ? 1 : 0;
  return arrivalPackages.slice(0, tier + 1).findLast((pack) => economicScore(pack.population + (pack.settlement ?? 0),
    pack.settlement ? 2 : 1, 1 + pack.buildings.length, pack.outposts.length, pack.companies, pack.knowledge.length) < benchmark)
    ?? arrivalPackages[0];
}

function activeEconomies(world) {
  return Object.values(world.houses).filter((house) => house.arrival?.phase !== 'finale' &&
    (house.lastActiveTick === undefined || world.tick - house.lastActiveTick <= recentActivityHours))
    .map((house) => [house.id, Math.max(houseEconomy(world, house), house.arrival?.peak ?? 0)])
    .sort(([, a], [, b]) => a - b);
}

function median(values, excluding) {
  const length = values.length - Number(excluding !== undefined);
  if (!length) return 0;
  const at = (index) => values[index + Number(index >= excluding)][1];
  const middle = Math.floor(length / 2);
  return length % 2 ? at(middle) : (at(middle - 1) + at(middle)) / 2;
}

export const arrivalBenchmark = (world) => median(activeEconomies(world));

export const isArrivalFinalist = (house) => house?.arrival?.phase === 'finale';
const now = (world) => world.pulse ?? world.tick;
const basicStudies = new Set(['granaries', 'fisheries', 'masonry', 'smithcraft']);
const basicBuildings = new Set(['granary', 'longhouse', 'storehouse', 'well']);
const basicOutposts = new Set(['farm', 'fishery', 'logging', 'quarry', 'pasture']);

export function projectArrivalFactor(house, project) {
  const eligible = project.action === 'build' && basicBuildings.has(project.kind) ||
    project.action === 'develop' && basicOutposts.has(project.kind);
  return eligible ? 1 + (house.arrival?.boostPercent ?? 0) / 100 : 1;
}

export function updateArrivalEconomy(world) {
  if (!world.arrivals) return;
  const candidates = Object.values(world.houses).filter((house) => house.arrival?.boostUntil > now(world));
  if (!candidates.length) return;
  const active = activeEconomies(world);
  const positions = new Map(active.map(([id], index) => [id, index]));
  for (const house of candidates) {
    const arrival = house.arrival;
    const position = positions.get(house.id);
    arrival.peak = Math.max(arrival.peak ?? 0, active[position]?.[1] ?? houseEconomy(world, house));
    const benchmark = median(active, position);
    arrival.boostPercent = benchmark ? Math.max(0, Math.round(100 * maxArrivalBoost *
      (1 - arrival.peak / (catchupTarget * benchmark)))) : 0;
  }
}

export function expireArrivalEconomy(world, house) {
  const arrival = house.arrival;
  if (arrival?.boostUntil > now(world)) return;
  if (arrival?.boostPercent) arrival.boostPercent = 0;
  if (arrival?.study) delete arrival.study;
}

export function advanceArrivalStudy(house, catalogue) {
  const arrival = house.arrival;
  if (!arrival) return;
  const kind = house.progress.studies?.[0];
  if (!arrival.boostPercent || !basicStudies.has(kind)) {
    delete arrival.study;
    return;
  }
  const prior = arrival.study?.kind === kind ? arrival.study.credit : 0;
  arrival.study = { kind, credit: Math.min(Math.floor(catalogue[kind].points / 2),
    prior + arrival.boostPercent / 100) };
}
