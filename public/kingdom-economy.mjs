export const materials = {
  provisions: 'Провизия',
  timber: 'Древесина',
  stone: 'Камень',
  iron: 'Железо',
  silver: 'Серебро',
};

export const accounts = {
  knowledge: 'Знания',
  influence: 'Влияние',
  favour: 'Благосклонность',
  glory: 'Слава',
};

export const jobs = {
  farming: 'Хозяйство',
  logging: 'Лесозаготовка',
  mining: 'Горное дело',
  craft: 'Ремесло',
  trade: 'Торговля',
  building: 'Строительство',
};

const materialKeys = Object.keys(materials);
const emptyMaterials = () => Object.fromEntries(materialKeys.map((key) => [key, 0]));
export const resourceSourceLabels = {
  settlements: 'Поселения и угодья', workersTrade: 'Торговцы и промыслы', season: 'Сезон и благословения',
  traditions: 'Традиции', governors: 'Наместники', mint: 'Монетные дворы', laws: 'Законы королевства',
  administration: 'Эффективность управления', residents: 'Потребление жителей', companies: 'Снабжение дружин',
  mercenaries: 'Жалованье наёмникам',
};
const baseCapacity = { provisions: 1000, timber: 1000, stone: 1000, iron: 500, silver: 5000 };
const seasons = [
  { id: 'spring', label: 'Весна', harvest: 110 },
  { id: 'summer', label: 'Лето', harvest: 130 },
  { id: 'autumn', label: 'Осень', harvest: 150 },
  { id: 'winter', label: 'Зима', harvest: 50 },
];

export function timeOfYear(tick, ticksPerSeason, repeating = false) {
  const season = Math.floor(tick / ticksPerSeason);
  return seasons[repeating ? season % seasons.length : Math.min(seasons.length - 1, season)];
}

export const outposts = {
  farm: { label: 'Ферма', art: 'Farm', work: 4, cost: { timber: 60, stone: 10, silver: 20 }, job: 'farming', material: 'provisions', yield: 6 },
  fishery: { label: 'Рыбацкая пристань', art: 'Fishing Boats', work: 4, cost: { timber: 70, silver: 20 }, job: 'farming', material: 'provisions', yield: 5 },
  logging: { label: 'Лесозаготовочный лагерь', art: 'Lumber Mill', work: 4, cost: { timber: 80, stone: 20, silver: 30 }, job: 'logging', material: 'timber', yield: 6 },
  quarry: { label: 'Каменоломня', art: 'Quarry', work: 5, cost: { timber: 70, stone: 10, silver: 20 }, job: 'mining', material: 'stone', yield: 6 },
  mine: { label: 'Железная шахта', art: 'Mine', work: 6, cost: { timber: 100, stone: 50, silver: 30 }, job: 'mining', material: 'iron', yield: 5 },
  pasture: { label: 'Скотный двор', art: 'Pasture', work: 4, cost: { timber: 60, silver: 30 }, job: 'farming', material: 'provisions', yield: 4 },
  fort: { label: 'Пограничный форт', art: 'Fort', work: 8, cost: { timber: 100, stone: 100, silver: 40 }, admin: 2 },
  tradePost: { label: 'Торговый пост', art: 'Trading post', work: 6, cost: { timber: 75, stone: 25, silver: 45 },
    job: 'trade', material: 'silver', yield: 5 },
  harbor: { label: 'Морской порт', art: 'Fishing Boats', work: 8, cost: { timber: 120, stone: 55, silver: 65 }, admin: 2 },
  watchtower: { label: 'Сторожевая башня', art: 'Fort', work: 5, cost: { timber: 60, stone: 50, silver: 20 }, admin: .5,
    effect: 'При снабжении видит дружины в четырёх переходах.' },
  camp: { label: 'Военный лагерь', art: 'Camp', work: 5, cost: { timber: 55, stone: 15, provisions: 20 } },
  shrine: { label: 'Святилище на карте', art: 'Holy site', work: 7, cost: { timber: 45, stone: 105, silver: 50 } },
};

export const outpostProfiles = {
  mine: {
    industry: { label: 'Промышленная', effect: 'Добыча больше на 3. Требуются два работника.' },
    guard: { label: 'Укреплённая', effect: 'Запас лучше защищён от набега. Добыча меньше на 1.' },
    export: { label: 'Торговая', effect: 'Доход поступает в серебре. Шахта больше не пополняет запас железа.' },
  },
  harbor: {
    merchant: { label: 'Торговый', effect: 'Регулярный караван отправляется на два часа раньше.' },
    navy: { label: 'Военный', effect: 'Пополняет снабжение флота в трёх морских переходах.' },
    voyage: { label: 'Экспедиционный', effect: 'Морская экспедиция поблизости требует на 20 древесины меньше.' },
  },
  fort: {
    rampart: { label: 'Оборонительный', effect: 'Усиливает защиту дружины непосредственно на гексе форта.' },
    depot: { label: 'Снабжение', effect: 'Восстанавливает снабжение дружин в трёх переходах.' },
    watch: { label: 'Разведывательный', effect: 'Открывает карту и следит за дружинами в трёх переходах.' },
  },
  shrine: {
    odin: { label: 'Одина' }, thor: { label: 'Тора' }, freyr: { label: 'Фрейра' },
    freyja: { label: 'Фрейи' }, njord: { label: 'Ньёрда' }, loki: { label: 'Локи' },
  },
};

export const profileKnowledge = { mine: 'smithcraft', harbor: 'navigation', fort: 'fortification', shrine: 'assembly' };
export const profileCost = { timber: 20, stone: 15, silver: 20 };
export const operating = (post) => !post.occupiedBy && post.supply > 25;

export const buildings = {
  granary: { label: 'Амбар', art: 'Granary', work: 5, cost: { timber: 70, stone: 20 }, storage: { provisions: 400 } },
  storehouse: { label: 'Склад', work: 5, cost: { timber: 60, stone: 45 }, storage: { timber: 400, stone: 400, iron: 200 } },
  treasury: { label: 'Казначейство', work: 6, cost: { timber: 45, stone: 75, silver: 60 }, storage: { silver: 1500 }, capitalOnly: true },
  longhouse: { label: 'Длинный дом', work: 5, cost: { timber: 70, stone: 25 }, housing: 6 },
  well: { label: 'Колодец', work: 3, cost: { timber: 25, stone: 35 }, growth: 1 },
  palisade: { label: 'Частокол', work: 5, cost: { timber: 80 }, fortification: 1 },
  barracks: { label: 'Казармы', work: 6, cost: { timber: 120, stone: 60, iron: 15, silver: 40 }, specialty: 'military' },
  hirdHall: { label: 'Зал хирда', work: 7, cost: { timber: 140, stone: 75, iron: 25, silver: 55 }, specialty: 'military' },
  stable: { label: 'Конюшня', work: 6, cost: { timber: 110, stone: 45, silver: 55 }, specialty: 'military' },
  smithy: { label: 'Кузница', work: 6, cost: { timber: 100, stone: 80, iron: 20, silver: 50 }, specialty: 'craft' },
  market: { label: 'Рынок', work: 5, cost: { timber: 100, stone: 40, silver: 80 }, specialty: 'trade' },
  shipyard: { label: 'Верфь', work: 8, cost: { timber: 200, stone: 60, iron: 30, silver: 100 }, specialty: 'sea' },
  shrine: { label: 'Святилище', work: 7, cost: { timber: 80, stone: 150, silver: 60 }, specialty: 'faith' },
  workshop: { label: 'Мастерская', work: 7, cost: { timber: 110, stone: 75, silver: 55 }, specialty: 'building' },
  greatTemple: { label: 'Великий храм Одина', work: 15, cost: { timber: 160, stone: 250, silver: 120 },
    specialty: 'faith', capitalOnly: true, legend: 22 },
  royalMint: { label: 'Королевский монетный двор', work: 14, cost: { timber: 125, stone: 180, iron: 35, silver: 120 },
    specialty: 'trade', capitalOnly: true, legend: 20 },
};

export function terrainWork(terrain, deposit) {
  if (deposit === 'Iron') return { project: 'mine', yield: 2 };
  if (deposit === 'Cattle' || deposit === 'Sheep') return { project: 'pasture', yield: 2 };
  if (terrain === 'Forest') return { project: 'logging', yield: 3 };
  if (terrain === 'Mountain' || terrain === 'Hill') return { project: 'quarry', yield: 3 };
  if (terrain === 'Coast') return { project: 'fishery', yield: 2 };
  if (terrain === 'Grassland' || terrain === 'Plains') return { project: 'farm', yield: 3 };
  return null;
}

export function freeWorkers(city) {
  return city.population - city.recruited - Object.values(city.workers).reduce((sum, n) => sum + n, 0);
}

export function setWorkers(city, job, count) {
  if (!Object.hasOwn(jobs, job) || !Number.isSafeInteger(count) || count < 0 ||
      count > freeWorkers(city) + (city.workers[job] || 0))
    throw Error('Нет свободных жителей для такого распределения.');
  city.workers[job] = count;
}

export function canPay(stock, cost) {
  return materialKeys.every((key) => stock[key] >= (cost[key] || 0));
}

export function payMaterials(stock, cost) {
  if (!canPay(stock, cost)) throw Error('В хранилище не хватает ресурсов.');
  for (const key of materialKeys) stock[key] -= cost[key] || 0;
}

export function storageCapacity(cities) {
  const capacity = { ...baseCapacity };
  for (const city of cities)
    for (const kind of city.buildings) {
      const storage = buildings[kind]?.storage;
      if (storage) for (const [key, extra] of Object.entries(storage)) capacity[key] += extra;
    }
  return capacity;
}

export function constructionPower(city) {
  const bonus = city.buildings.includes('workshop') ? 1 : 0;
  return 1 + city.workers.building + bonus;
}

// Each worker has one assignment. Work on a richer plot takes precedence over
// the same job on a less productive plot, including when a route is disrupted.
export function cityIncome(city, plots) {
  const income = emptyMaterials();
  const remaining = { ...city.workers };
  for (const plot of [...plots].sort((a, b) => b.yield - a.yield || a.k - b.k)) {
    const workers = plot.workers || 1;
    if (remaining[plot.job] < workers || !plot.yield) continue;
    remaining[plot.job] -= workers;
    income[plot.material] += plot.yield;
  }
  income.silver += remaining.trade * (city.buildings.includes('market') ? 3 : 1);
  return income;
}

export function stockChange(cities, workByCity, armies, season) {
  const production = emptyMaterials();
  const consumption = emptyMaterials();
  for (const city of cities) {
    const income = cityIncome(city, workByCity.get(city.k) || []);
    for (const key of materialKeys) production[key] += income[key];
    consumption.provisions += city.population - city.recruited;
  }
  production.provisions *= season.harvest / 100;
  for (const army of armies) consumption.provisions += army.upkeep;
  return { production, consumption };
}

export function storeIncome(stock, capacity, { production, consumption,preserve }) {
  const result = {};
  for (const key of materialKeys) {
    const value = stock[key] + production[key] - consumption[key];
    result[key] = Math.round(Math.max(0, Math.min(preserve?Math.max(stock[key],capacity[key]):capacity[key], value)) * 100) / 100;
  }
  return result;
}
