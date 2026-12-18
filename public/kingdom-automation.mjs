import {homes,syncTown} from './hex-town.mjs';
import {reserve} from './hex-orders.mjs';
import {ownedCities} from './kingdom-index.mjs';
import { buildings, canPay, freeWorkers, payMaterials } from './kingdom-economy.mjs';
import { affordableOffers, commerceOrder } from './kingdom-trade.mjs';
import { companiesAt, outpostsFor } from './kingdom-index.mjs';

export const priorities = {
  balanced: { label: 'Сбалансированное развитие', jobs: ['farming', 'logging', 'mining', 'building', 'craft', 'trade'] },
  growth: { label: 'Провизия и рост', jobs: ['farming', 'farming', 'building', 'trade'] },
  building: { label: 'Добыча и строительство', jobs: ['logging', 'mining', 'building', 'farming'] },
  military: { label: 'Военная экономика', jobs: ['mining', 'farming', 'building', 'trade'] },
  trade: { label: 'Торговля и серебро', jobs: ['trade', 'farming', 'craft', 'mining'] },
};

const defaults = {
  priority: 'balanced', workers: false, reserve: 0, budget: 0, repairs: false, garrison: false, project: null, buyMissing: false,
};
export const automationOf = (city) => ({ ...defaults, ...city.automation });
const repairCost = { timber: 12, stone: 8, silver: 5 };
export const repairQuote = () => ({ ...repairCost });

export function setAutomation(city, input) {
  const { priority, workers, reserve, budget, repairs, garrison } = input;
  const selectedProject = input.project === undefined ? city.automation?.project ?? null : input.project;
  const project = selectedProject === '' ? null : selectedProject;
  const buyMissing = input.buyMissing === undefined ? city.automation?.buyMissing ?? false : input.buyMissing;
  if (typeof priority !== 'string' || !Object.hasOwn(priorities, priority) ||
      typeof workers !== 'boolean' || typeof repairs !== 'boolean' || typeof garrison !== 'boolean' ||
      typeof buyMissing !== 'boolean' || (project !== null && (typeof project !== 'string' || !Object.hasOwn(city.sites?homes:buildings, project))) ||
      !Number.isSafeInteger(reserve) || reserve < 0 || reserve > 10000 ||
      !Number.isSafeInteger(budget) || budget < 0 || budget > 1000)
    throw Error('Проверьте приоритет, резерв провизии и лимит расходов.');
  city.automation = { priority, workers, reserve, budget, repairs, garrison, project, buyMissing };
}

export function repairPost(post, house) {
  if (post?.house !== house.id || !post.damaged || post.occupiedBy) throw Error('Ремонт этого аванпоста недоступен.');
  payMaterials(house.stock, repairCost);
  post.damaged = false;
}

export function allocateFreeWorkers(city, terrain) {
  const profile = automationOf(city);
  if (!profile.workers || city.occupiedBy) return;
  const available = { ...terrain, trade: 4, building: 4, craft: 4 };
  const list = priorities[profile.priority].jobs;
  let spare = freeWorkers(city);
  while (spare > 0) {
    let assigned = 0;
    for (const job of list) {
      if (city.workers[job] >= (available[job] || 0)) continue;
      city.workers[job]++;
      assigned++;
      spare--;
      if (!spare) break;
    }
    if (!assigned) break;
  }
}

function buyWithinBudget(world, house, capacity, material, target, ceiling, budget, committedSilver = 0) {
  for (const offer of affordableOffers(world, house, material, ceiling - house.stock[material])) {
    if (house.stock[material] >= target || budget <= 0) break;
    if (offer.price > budget || offer.price + committedSilver > house.stock.silver ||
        house.stock[material] + offer.amount > ceiling) continue;
    try {
      commerceOrder(world, house, { action: 'buy', id: offer.id }, capacity);
      budget -= offer.price;
    } catch {
      // The trade still has to fit in both treasuries and the receiving stockroom.
    }
  }
  return budget;
}

export function automateCity(world, city, house, capacity, notify, quoteProject) {
  if (city.occupiedBy) return;
  const profile = automationOf(city);
  let budget = profile.budget;
  if(house.research)budget=Math.min(budget,house.stock.silver-reserve(house,ownedCities(world,house.id)));
  if (budget <= 0) return;
  if (profile.reserve > house.stock.provisions) {
    const max = Math.min(profile.reserve, capacity(house).provisions);
    if (max > house.stock.provisions)
      budget = buyWithinBudget(world, house, capacity, 'provisions', max, max, budget);
  }
  const project = profile.project && quoteProject?.(profile.project);
  const silver = project?.cost.silver ?? 0;
  if (project && silver <= budget && silver <= house.stock.silver) {
    if (profile.buyMissing && budget > silver) {
      let purchases = budget - silver;
      for (const [material, amount] of Object.entries(project.cost)) {
        if (material === 'silver' || house.stock[material] >= amount) continue;
        const max = Math.min(amount + house.stock[material], capacity(house)[material]);
        purchases = buyWithinBudget(world, house, capacity, material, amount, max, purchases, silver);
        budget = purchases + silver;
      }
    }
    if (canPay(house.stock, project.cost)) {
      project.enqueue();
      budget -= silver;
      notify(world, house, 'construction', 'Наместник поставил в очередь: ' + project.label + '.', city.k);
    }
  }
  if (profile.repairs) {
    const candidates = [...outpostsFor(world, city.k),...Object.values(city.sites||{})].filter((post) =>
      post.house === house.id && post.damaged && !post.occupiedBy);
    for (const post of candidates) {
      if (budget < repairCost.silver || !canPay(house.stock, repairCost)) break;
      repairPost(post, house);
      if(city.sites)syncTown(city);
      budget -= repairCost.silver;
      notify(world, house, 'repair', 'Аванпост восстановлен наместником.', post.k);
    }
  }
  if (profile.garrison && budget >= 3 && freeWorkers(city) > 0) {
    const unit = companiesAt(world, city.k).find((candidate) =>
      candidate.origin === city.k && candidate.house === house.id &&
      candidate.kind !== 'mercenaries' && candidate.people < candidate.maximum && !candidate.orders.length);
    if (unit && canPay(house.stock, { provisions: 4, silver: 3 })) {
      payMaterials(house.stock, { provisions: 4, silver: 3 });
      unit.people++;
      city.recruited++;
      notify(world, house, 'reinforced', 'Гарнизон пополнен.', city.k);
    }
  }
}
