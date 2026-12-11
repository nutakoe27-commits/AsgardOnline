import { canPay, freeWorkers, payMaterials } from './kingdom-economy.mjs';
import { commerceOrder, marketView } from './kingdom-trade.mjs';

export const priorities = {
  balanced: { label: 'Сбалансированное развитие', jobs: ['farming', 'logging', 'mining', 'building', 'craft', 'trade'] },
  growth: { label: 'Провизия и рост', jobs: ['farming', 'farming', 'building', 'trade'] },
  building: { label: 'Добыча и строительство', jobs: ['logging', 'mining', 'building', 'farming'] },
  military: { label: 'Военная экономика', jobs: ['mining', 'farming', 'building', 'trade'] },
  trade: { label: 'Торговля и серебро', jobs: ['trade', 'farming', 'craft', 'mining'] },
};

const defaults = { priority: 'balanced', workers: false, reserve: 0, budget: 0, repairs: false, garrison: false };
export const automationOf = (city) => ({ ...defaults, ...city.automation });
const repairCost = { timber: 12, stone: 8, silver: 5 };
export const repairQuote = () => ({ ...repairCost });

export function setAutomation(city, input) {
  const { priority, workers, reserve, budget, repairs, garrison } = input;
  if (typeof priority !== 'string' || !Object.hasOwn(priorities, priority) ||
      typeof workers !== 'boolean' || typeof repairs !== 'boolean' || typeof garrison !== 'boolean' ||
      !Number.isSafeInteger(reserve) || reserve < 0 || reserve > 10000 ||
      !Number.isSafeInteger(budget) || budget < 0 || budget > 1000)
    throw Error('Проверьте приоритет, резерв провизии и лимит расходов.');
  city.automation = { priority, workers, reserve, budget, repairs, garrison };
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

export function automateCity(world, city, house, capacity, notify) {
  if (city.occupiedBy) return;
  const profile = automationOf(city);
  let budget = profile.budget;
  if (budget <= 0) return;
  if (profile.reserve > house.stock.provisions) {
    const offers = marketView(world, house.id);
    if (offers.open) {
      const max = Math.min(profile.reserve, capacity(house).provisions);
      const candidates = offers.offers.filter((offer) => !offer.own && offer.material === 'provisions' &&
        house.stock.provisions + offer.amount <= max).sort((a, b) => a.price / a.amount - b.price / b.amount);
      for (const offer of candidates) {
        if (offer.price > budget || offer.price > house.stock.silver || house.stock.provisions + offer.amount > max) continue;
        try {
          commerceOrder(world, house, { action: 'buy', id: offer.id }, capacity);
          budget -= offer.price;
        } catch {
          // A listed offer can be unreachable, for example when the seller is at war with the buyer.
        }
      }
    }
  }
  if (profile.repairs) {
    const candidates = Object.values(world.outposts).filter((post) =>
      post.house === house.id && post.city === city.k && post.damaged && !post.occupiedBy);
    for (const post of candidates) {
      if (budget < repairCost.silver || !canPay(house.stock, repairCost)) break;
      repairPost(post, house);
      budget -= repairCost.silver;
      notify(world, house, 'repair', 'Аванпост восстановлен наместником.', post.k);
    }
  }
  if (profile.garrison && budget >= 3 && freeWorkers(city) > 0) {
    const unit = Object.values(world.companies).find((candidate) =>
      candidate.origin === city.k && candidate.k === city.k && candidate.house === house.id &&
      candidate.kind !== 'mercenaries' && candidate.people < candidate.maximum && !candidate.orders.length);
    if (unit && canPay(house.stock, { provisions: 4, silver: 3 })) {
      payMaterials(house.stock, { provisions: 4, silver: 3 });
      unit.people++;
      city.recruited++;
      notify(world, house, 'reinforced', 'Гарнизон пополнен.', city.k);
    }
  }
}
