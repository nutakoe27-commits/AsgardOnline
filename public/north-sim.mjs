import { finalTick, isFimbulwinter } from './kingdom-season.mjs';
// An independent ruler never occupies a human seat or appears in world.houses.
// Simulation time, stock and decisions are checkpointed. Only static terrain
// lookups are cached outside the world. One call = one settled economic hour.
import { around, col, distance, hash, row, tile, valid, water } from './league-map.mjs';
import { atlasRoute, ground, resource, river } from './kingdom-map.mjs';
import {
  buildings, canPay, constructionPower, materials, outposts, payMaterials, storageCapacity,
  storeIncome, terrainWork, timeOfYear,
} from './kingdom-economy.mjs';
import { capacityOf, cityInfluence, settlementProject, settlementTypes } from './kingdom-engine.mjs';
import { cityClaims, companiesAt } from './kingdom-index.mjs';
import { knowledgeStatus, knows, learn, practise } from './kingdom-progress.mjs';
import { battlePreview, battleResult, companies } from './kingdom-war.mjs';

const origin = {
  // People (including recruits), detachments, provisions, wood, stone, iron, silver.
  farm:  [18, 1, 260, 40, 55, 10, 90],
  port:  [18, 1, 140, 120, 80, 10, 185],
  iron:  [23, 2, 105, 105, 90, 40, 85],
  faith: [18, 1, 165, 90, 110, 10, 110],
  raven: [17, 1, 105, 85, 60, 10, 60],
  crown: [18, 1, 180, 180, 100, 15, 125],
};
const development = {
  // Limits on the number of settlements (including the seat) and distant posts.
  farm: [1, 3], port: [1, 3], iron: [2, 5], faith: [1, 2], raven: [1, 2], crown: [3, 8],
};
export const northSimRules = {
  simulationVersion: 1, npcStart: origin, npcGoals: development, npcReservePercent: 10,
  npcDiplomacy: 3, npcPlanning: 5, npcScoutOpening: 96, portOpening: 48, portAnswer: 24, portLease: 72,
  portDuty: 2, portPrice: 65, portAlliance: 35, portSupport: 20, portMediation: 20,
  portFood: 30, portSale: 10,
};
const rule = (world,key) => world.north?.rules?.[key] ?? northSimRules[key];
const keys = Object.keys(materials);
const round = value => Math.round(value * 100) / 100;
const independent = c => c && !c.lord && !c.subject;
const label = (name) => '«' + name + '»';
const store = (a, key, amount) => { a.stock[key] = round(a.stock[key] + amount); };
const clamp = (x, max) => Math.max(0, Math.min(max, x));

export function initClan(base, world) {
  const [population, units, provisions, timber, stone, iron, silver] = rule(world,'npcStart')[base.kind];
  const clan = {
    ...base, stock: { provisions, timber, stone, iron, silver }, population,
    warriors: units * companies.levy.people, heavy: 0, buildings: [], growth: 0,
    born: world.tick, accounts: { knowledge: 0 }, earned: 0, deeds: [],
    links: {}, decisions: [], plan: base.kind === 'farm' ? 'Ищет древесину для амбара' : 'Обеспечивает припасы',
    offset: hash(base.k, world.tick, world.seed) % 30,
  };
  practise(clan, 'companies', units);
  return clan;
}

export function npcScore(world, clan) {
  return clan.earned;
}

function honour(c, id, points) {
  if (c.deeds.includes(id)) return;
  c.deeds.push(id);
  c.earned += points;
}

function note(world, region, text, k, ...actors) {
  const log = region.history ??= [];
  log.unshift({ tick: world.tick, text, k, actors });
  if (log.length > 12) log.pop();
}

function remember(world, clan, action, rejected, reason) {
  const prev = clan.decisions[0];
  if (prev?.action === action && prev.reason === reason) return;
  clan.decisions.unshift({ tick: world.tick, action, reason, rejected: rejected.slice(0, 3) });
  if (clan.decisions.length > 5) clan.decisions.pop();
}

function link(a, b) {
  return a.links[b.id] ??= { regard: 0, trade: 0 };
}

function accord(a, b, delta) {
  const l = link(a, b);
  l.regard = Math.max(-100, Math.min(100, l.regard + delta));
}

function allied(world, a, b) {
  return (a.links[b.id]?.alliance ?? 0) > world.tick;
}

// Only occupancy and route validation query the shared world. Hidden military
// strength and player orders never enter planning or opportunity scores.
const geography = new WeakMap();
function terrainOf(world, region) {
  let index = geography.get(region);
  if (!index) {
    index = { local: new Map(), paths: new Map() };
    geography.set(region, index);
  }
  return index;
}

function route(world, region, from, to) {
  const { paths } = terrainOf(world, region);
  const key = from + ':' + to;
  if (!paths.has(key)) paths.set(key, atlasRoute(world, from, to, { limit: 26 }));
  const path = paths.get(key);
  if (!path || !path.some(k => world.cities[k])) return path;
  return atlasRoute(world, from, to, { limit: 26, blocked: k => !!world.cities[k] });
}

function journey(world, path) {
  // One crossing per pulse, doubled at a ford without a bridge.
  const steps = path.reduce((n, k) => n + 1 + Number(!world.roads?.[k]?.bridge &&
    river(k, world.seed, world.rules)), 0);
  return Math.max(1, Math.ceil(steps / 12));
}

function homeZone(k) {
  return distance(k, tile((col(k) & ~31) + 16, (row(k) & ~31) + 16)) <= 4;
}

function available(world, region, c, k) {
  if (!valid(k) || homeZone(k) || world.cities[k] || world.outposts[k] || world.roads?.[k] ||
      world.north.sites[k] || cityClaims(world, k, cityInfluence, distance).length || companiesAt(world, k).length) return false;
  const terrain = ground(k, world.seed, world.rules);
  if (water(terrain) || terrain === 'Mountain' || !route(world, region, c.k, k)) return false;
  return !region.clans.some(id => id !== c.id && world.north.clans[id]?.project?.k === k) &&
    !Object.values(world.cities).some(city => city.queue?.some(order => order.plot === k ||
      (order.kind === 'settlement' && distance(order.plot, k) <= settlementTypes.settlement.influence)));
}

function holdings(world, region, c) {
  const posts = [], towns = [c.k];
  for (const k of region.sites) {
    const site = world.north.sites[k];
    if (site?.owner !== c.id || k === c.k) continue;
    if (site.kind === 'town') towns.push(k);
    if (site.kind === 'post' || site.kind === 'mine' || site.kind === 'shrine') posts.push(site);
  }
  return { posts, towns };
}

function plots(world, region, c, k) {
  const { local } = terrainOf(world, region);
  if (!local.has(k)) {
    const list = [];
    // The local atlas is known around a settlement. Assign overlapping plots
    // to the nearest ancestral village, with a stable tie break.
    const neighbours = region.clans.map(id => world.north.clans[id]).filter(n => n && n.id !== c.id);
    for (const hex of around(k, k === c.k ? 3 : 1)) {
      if (hex === k || homeZone(hex)) continue;
      const d = distance(k, hex);
      if (neighbours.some(n => distance(n.k, hex) < d || (distance(n.k, hex) === d && n.k < k))) continue;
      const work = terrainWork(ground(hex, world.seed, world.rules), resource(hex, world.seed, world.rules));
      if (work) list.push({ k: hex, kind: work.project, value: work.yield });
    }
    local.set(k, list);
  }
  return local.get(k);
}

function capacity(c) {
  const limits = storageCapacity([c]);
  if (c.buildings.includes('granary') && knows(c, 'granaries')) limits.provisions += 200;
  return limits;
}

function relocate(c, from, key, value, limit) {
  const amount = Math.max(0, Math.min(from.stock[key], value, limit - c.stock[key]));
  if (amount <= 0) return 0;
  store(c, key, amount);
  store(from, key, -amount);
  return round(amount);
}

function production(world, region, c, season, land) {
  const yields = { timber: [], provisions: [], stone: [], iron: [], silver: [] };
  const counted = new Set();
  for (const k of land.towns) {
    for (const plot of plots(world, region, c, k)) {
      const h = plot.k;
      if (world.north.sites[h] || world.cities[h] || world.outposts[h] || counted.has(h)) continue;
      counted.add(h);
      yields[outposts[plot.kind].material].push(plot.value);
    }
    // A village has kitchen gardens, a small woodlot and a stone pit. These
    // low-yield jobs keep isolated islands viable. They still consume workers.
    yields.provisions.push(2, 2, 2);
    yields.timber.push(2);
    yields.stone.push(1);
  }
  for (const site of land.posts) {
    const kind = site.kind === 'post' ? site.project : site.kind;
    const job = outposts[kind];
    if (!job?.material || site.occupiedBy || site.blockedUntil > world.tick ||
        (site.supply ?? 100) <= 25 || (site.controller && site.controller !== c.id)) continue;
    if (!route(world, region, c.k, site.k)) continue;
    yields[job.material].push(job.yield + Number(kind === 'fishery' && knows(c, 'fisheries')));
  }
  for (const key of keys) yields[key].sort((a, b) => a - b);
  const income = { provisions: 0, timber: 0, iron: 0, stone: 0, silver: 0 };
  const works = { farming: 0, logging: 0, mining: 0, trade: 0, building: 0, craft: 0 };
  const max = capacity(c);
  if (c.returns) for (const [key,reserve] of Object.entries(c.returns)) {
    const released=Math.min(reserve,Math.max(0,max[key]-c.stock[key]));
    store(c,key,released);
    if (released>=reserve) delete c.returns[key];
    else c.returns[key]=round(reserve-released);
  }
  const civilians = c.population - c.warriors - (c.patrol ? companies.scout.people : 0);
  const troops = Math.ceil(c.warriors / companies.levy.people);
  const upkeep = civilians + (c.patrol ? companies.scout.upkeep * 1.25 : 0) + troops * (companies.levy.upkeep + Number(season.id === 'winter'));
  let free = Math.max(0, civilians - (c.project?.people || 0));
  const harvest = season.harvest / 100;
  const reserve = c.kind === 'farm' ? 480 : 200;
  const aim = (upkeep + (c.stock.provisions < reserve ? 5 : 1)) / harvest;
  while (free && yields.provisions.length && income.provisions < aim) {
    free--;
    works.farming++;
    income.provisions += yields.provisions.pop();
  }
  income.provisions *= harvest;
  if (world.solo && isFimbulwinter(world.tick - 1)) income.provisions *= .85;
  if (c.project && free) { free--; works.building++; }
  const assign = (key, job, count) => {
    while (count-- > 0 && free && yields[key].length && c.stock[key] + income[key] < max[key]) {
      free--;
      works[job]++;
      income[key] += yields[key].pop();
    }
  };
  assign('timber', 'logging', c.kind === 'farm' && !c.firstBuild ? 1 : 2);
  assign('stone', 'mining', 1);
  assign('iron', 'mining', c.kind === 'iron' ? 2 : 1);
  assign('silver', 'trade', 2);
  if (free && (c.progress?.learned.length ?? 0) < 8) { works.craft++; free--; }
  works.trade += free;
  income.silver += free * (c.buildings.includes('market') ? 3 : 1);
  const home = world.north.sites[c.k];
  if ((home?.blockedUntil > world.tick && home.blockedBy) ||
      (c.kind === 'port' && region.conflict?.phase === 'blockade' && !region.conflict.restored)) income.silver *= .5;
  c.workers = works;
  c.accounts.knowledge += 1 + works.craft;
  const costs = { provisions: upkeep, timber: 0, stone: 0, iron: 0, silver: 0 };
  // Stop making goods at 90% capacity. Incoming trade can still use the
  // final tenth and is never clipped by the production threshold.
  for (const key of keys) max[key] = Math.max(c.stock[key], max[key] * (1 - rule(world, 'npcReservePercent') / 100));
  c.stock = storeIncome(c.stock, max, { production: income, consumption: costs });
  c.balance = { ...income, provisions: round(income.provisions - upkeep) };
  // Only an open grain offer is visible to other planners, not the income
  // ledger or the total stock behind an offer.
  c.offersGrain = c.stock.provisions >= 150 && c.balance.provisions > 0;
  c.supply = c.stock.provisions < upkeep ? Math.max(0, (c.supply ?? 3) - 1) : 3;
  const housing = settlementTypes.capital.housing + Number(c.buildings.includes('longhouse')) * buildings.longhouse.housing +
    (land.towns.length - 1) * settlementTypes.settlement.housing;
  if (c.stock.provisions >= upkeep && c.population < housing) {
    c.growth += 1 + Number(c.buildings.includes('well')) + Number(season.id === 'spring') * .5;
    if (c.growth >= 6) { c.growth -= 6; c.population++; }
  }
}

function study(world, c, land) {
  if (c.progress.learned.length >= 8) return;
  if (!c.progress.practice.mines && land.posts.some(site => site.kind === 'mine')) practise(c, 'mines');
  const focus = c.kind === 'iron' ? 'smithcraft' : c.kind === 'faith' ? 'assembly' :
    c.kind === 'farm' ? 'granaries' : c.kind === 'port' ? 'logistics' : 'shieldWall';
  const next = [focus, 'logistics', 'treaties', 'shieldWall', 'assembly', 'granaries',
    'fortification', 'smithcraft', 'masonry', 'stewardship'].find(id => knowledgeStatus(c, id).available);
  if (next) learn(c, next);
}

function finish(world, region, c) {
  const p = c.project;
  if (!p) return;
  p.left -= constructionPower(c);
  if (p.left > 0) return;
  delete c.project;
  if (p.job === 'train') {
    if (p.kind === 'scout') c.patrol = { k:c.k, known:around(c.k,3), explored:0, next:world.tick+1 };
    else c.warriors += p.people;
    if (p.kind === 'spears') c.heavy += p.people;
    practise(c, 'companies');
    honour(c, 'first-company', 8);
  } else if (p.job === 'build') {
    c.buildings.push(p.kind);
    c.firstBuild ??= world.tick;
    if (p.kind === 'market') {
      practise(c, 'markets');
      honour(c, 'first-market', 10);
    }
  } else {
    // Paid orders never overwrite a later human reservation. Move the work
    // only to a legal equivalent or return materials to a local depot.
    if (!available(world, region, c, p.k) || !independent(c)) {
      c.returning = { ...p.cost };
      c.plan = 'Возвращает материалы со стройки';
      return;
    }
    const town = p.kind === 'settlement';
    const site = town ? { k: p.k, kind: 'town', owner: c.id } :
      { k: p.k, kind: 'post', owner: c.id, project: p.kind, supply: 100 };
    world.north.sites[p.k] = site;
    region.sites.push(p.k);
    if (town) {
      c.population += 3;
      practise(c, 'settlements');
      honour(c, 'first-village', 12);
    } else {
      practise(c, 'sites');
      if (p.kind === 'farm' || p.kind === 'mine') practise(c, p.kind + 's');
      honour(c, 'first-' + p.kind, 6);
    }
  }
  note(world, region, c.name + ' · ' + p.label + ' — готово', p.k ?? c.k, c.id);
}

function admitStock(world, c) {
  if (c.returning) {
    const depot = { stock: c.returning };
    const limits = capacity(c);
    for (const key of Object.keys(c.returning)) {
      relocate(c, depot, key, c.returning[key], limits[key]);
      if (!c.returning[key]) delete c.returning[key];
    }
    if (!Object.keys(c.returning).length) delete c.returning;
  }
  const cargo = c.inbound;
  if (!cargo || cargo.due > world.tick) return;
  const amount = Math.min(cargo.remaining, cargo.batch, Math.max(0, capacity(c)[cargo.key] - c.stock[cargo.key]));
  if (!amount) return;
  store(c, cargo.key, amount);
  cargo.remaining = round(cargo.remaining - amount);
  if (!cargo.remaining) delete c.inbound;
  else cargo.due = world.tick + 6;
}

function marchUnit(c, k, fortified = false) {
  return {
    id: 'watch-' + c.id, house: c.id, k, people: c.warriors, supply: c.supply,
    kind: c.heavy > c.warriors / 2 ? 'spears' : 'levy', morale: c.supply ? 80 : 50, fortified,
    formation: fortified && knows(c, 'shieldWall') ? 'wall' : 'line',
  };
}

function fight(world, a, b, path) {
  if (!a.warriors || !a.supply || !independent(a) || !independent(b)) return false;
  if (!b.warriors) return true;
  const assault = marchUnit(a, path.at(-2) ?? a.k);
  const guard = marchUnit(b, b.k, b.buildings.includes('palisade'));
  const lost = battleResult(world, assault, guard, false);
  for (const [c, n] of [[a, lost.attacker], [b, lost.defender]]) {
    c.warriors -= n;
    c.population -= n;
    c.heavy = Math.min(c.heavy, c.warriors);
  }
  const won = a.warriors > b.warriors;
  honour(won ? a : b, 'victory-' + (won ? b : a).id, 9);
  return won;
}

function settleRaid(world, region, c) {
  const raid = c.sortie;
  if (!raid || raid.at > world.tick) return;
  delete c.sortie;
  const target = world.north.clans[raid.target];
  if (!independent(c) || !independent(target) || c.pressure || allied(world, c, target) ||
      link(c,target).peace > world.tick || link(c,target).border > world.tick ||
      !target.warriors || !c.supply || !route(world, region, c.k, target.k)) return;
  const won = !(target.guardUntil > world.tick) && fight(world, c, target, raid.path);
  const loot = won ? relocate(c, target, 'provisions', Math.min(40, Math.floor(target.stock.provisions / 10)), capacity(c).provisions) : 0;
  accord(target, c, -35);
  link(c, target).peace = link(target, c).peace = world.tick + 48;
  note(world, region, c.name + (loot ? ' захватили припасы · ' + loot : ' отступили') +
    '. Земли клана ' + label(target.name), target.k, c.id, target.id);
}

function shipment(world, region, c, option) {
  const { seller, key, amount, price, path, job } = option;
  store(c, 'silver', -price);
  store(seller, 'silver', price);
  store(seller, key, -amount);
  c.inbound = { from: seller.id, key, remaining: amount, batch: job === 'pact' ? amount / 3 : amount,
    path, due: world.tick + journey(world, path) };
  const contact = link(c, seller);
  const partner = link(seller, c);
  if (contact.trade <= world.tick) {
    accord(c, seller, price ? 10 : 20);
    accord(seller, c, price ? 8 : 3);
    contact.trade = partner.trade = world.tick + 12;
  }
  if (job === 'pact') contact.peace = partner.peace = world.tick + 24;
  region.exchanges = (region.exchanges || 0) + 1;
  note(world, region, seller.name + ' отправили припасы клану ' + label(c.name) +
    ' · ' + materials[key] + ' ' + amount, c.k, seller.id, c.id);
}

function openRoute(world, region, a, b) {
  const war = region.conflict;
  if (war && !war.restored && ['blockade', 'war'].includes(war.phase) &&
      (war.defender === a.id || war.defender === b.id)) return null;
  if (a.sortie?.target === b.id || b.sortie?.target === a.id) return null;
  return route(world, region, a.k, b.k);
}

function tradeOffers(world, region, c, group, key, candidates, rejected, starving) {
  const t = c.traits;
  if (c.inbound || !independent(c)) return;
  const food = key === 'provisions';
  const need = food ? 45 : key === 'iron' ? 12 : 30;
  if (c.stock[key] + need > capacity(c)[key]) return;
  for (const seller of group) {
    if (seller === c || !independent(seller)) continue;
    // Only the seller discloses an exportable lot or an offer of relief.
    const relation = link(c, seller);
    const reserve = food ? 150 : key === 'iron' ? 20 : 100;
    const surplus = seller.stock[key] - reserve;
    if (surplus < need || relation.regard < -20) continue;
    const path = openRoute(world, region, seller, c);
    if (!path) { rejected.push('Торговый путь закрыт'); continue; }
    const hours = journey(world, path);
    const cost = key === 'iron' ? 20 : food ? 15 : 12;
    const discount = allied(world, c, seller) || relation.charter > world.tick ? 2 : 0;
    for (const job of ['buy', 'pact', 'relief']) {
      const relief = job === 'relief';
      const pact = job === 'pact';
      if (relief && (!starving || !allied(world, c, seller) || relation.relief > world.tick)) continue;
      if (pact && (!food || !knows(c, 'treaties') || !knows(seller, 'treaties') || surplus < 3 * need)) continue;
      const price = relief ? 0 : pact ? (cost - discount - 2) * 3 : cost - discount;
      if (c.stock.silver < price || seller.stock.silver + price > capacity(seller).silver) {
        rejected.push('Недоступная цена поставки');
        continue;
      }
      const score = (starving ? 99 : 44) + t.trade * .35 + relation.regard / 5 - price * .4 -
        hours * 3 + (relief ? t.diplomacy * .35 : pact ? t.loyalty * .35 : 0);
      candidates.push({ job, key, seller, path, amount: pact ? 3 * need : need, price, score,
        label: (relief ? 'Помощь союзника' : pact ? 'Договор поставок' : 'Покупка') + ' · ' + materials[key] });
    }
  }
}

// Planners estimate garrisons from public clan type and visible defences.
// Only the referee uses actual numbers, equipment, morale and supply in fight.
function expectedGuard(world, c) {
  return {
    id:'estimate', house:c.id, kind:'levy', k:c.k, morale:80, supply:3, formation:'line',
    people:rule(world,'npcStart')[c.kind][1] * companies.levy.people,
    fortified:c.buildings.includes('palisade'),
  };
}

function forageOptions(world, region, c, group, candidates, rejected) {
  const t = c.traits;
  if (!independent(c) || c.counterpart || c.sortie || c.pressure || !c.warriors || !c.supply || c.kind === 'port' ||
      c.kind === 'faith' || c.raidAfter > world.tick || c.stock.provisions < 6 ||
      (region.conflict && region.conflict.phase !== 'peace')) return;
  for (const victim of group) {
    if (victim === c || !independent(victim) || victim.pressure || victim.counterpart || victim.sortie ||
        victim.guardUntil > world.tick || link(c,victim).border > world.tick || victim.raidedUntil > world.tick || allied(world, c, victim) || link(c, victim).peace > world.tick ||
        link(c, victim).regard > 0 || !victim.offersGrain) continue;
    const path = route(world, region, c.k, victim.k);
    if (!path || path.length > 14) continue;
    const guard = expectedGuard(world, victim);
    const estimate = battlePreview(world, marchUnit(c, path.at(-2) ?? c.k), guard, false);
    if (estimate.attacker[1] >= c.warriors) { rejected.push('Слишком силён гарнизон'); continue; }
    const risk = estimate.attacker[1] / c.warriors;
    const score = 55 + t.aggression * .9 + (c.kind === 'raven' ? 30 : 0) - risk * t.caution - path.length;
    candidates.push({ job: 'raid', target: victim, path, score, label: 'Набег за припасами' });
  }
}

function expansion(world, region, c, land, candidates, rejected, shortage) {
  const [townGoal, postGoal] = rule(world,'npcGoals')[c.kind];
  const elapsed = world.tick - c.born;
  const buildTown = land.towns.length < townGoal && elapsed >= 48 * land.towns.length &&
    canPay(c.stock, settlementProject.cost);
  if (!independent(c) || c.returning || (!buildTown && land.posts.length >= postGoal)) return;
  const types = new Set();
  for (const k of region.candidates) {
    if (world.north.sites[k]) continue;
    const d = Math.min(...land.towns.map(center => distance(k, center)));
    if (d > 6) continue;
    const use = terrainWork(ground(k, world.seed, world.rules), resource(k, world.seed, world.rules));
    const kinds = [use?.project, c.kind === 'port' ? 'tradePost' : 'watchtower', 'settlement'];
    for (const id of kinds) {
      if (!id || types.has(id)) continue;
      const town = id === 'settlement';
      if (town ? !buildTown || d < 3 : land.posts.length >= postGoal || d > 3) continue;
      if (id === 'tradePost' && !knows(c, 'logistics')) continue;
      const sheet = town ? settlementProject : outposts[id];
      if (!canPay(c.stock, sheet.cost) || !available(world, region, c, k)) continue;
      types.add(id);
      const essential = shortage && sheet.material === 'provisions';
      const score = (essential ? 96 : town ? 55 : id === 'watchtower' ? 14 : 34) +
        c.traits.ambition * .25 + (c.kind === 'farm' && id === 'farm' ? 20 : 0) - d - sheet.work;
      candidates.push({ job: 'develop', kind: id, k, label: sheet.label, score, sheet });
    }
  }
  if (!types.size) rejected.push('Нет подходящих свободных угодий или средств');
}

function propose(world, region, c, group, land) {
  const age = world.tick - c.born;
  const food = c.stock.provisions;
  const need = food < 80 || food < 180 && c.balance.provisions < 0;
  const war = region.conflict;
  const threat = group.some(other => other.sortie?.target === c.id) || war && war.phase !== 'peace' &&
    (war.defender === c.id || war.attacker === c.id);
  if (c.project || c.sortie || !threat && !need && world.tick < c.review) return;
  const candidates = [], rejected = [];
  const first = c.kind === 'farm' && !c.firstBuild;
  const t = c.traits;
  const idea = (kind, score, requirement) => {
    const training = !!companies[kind];
    const sheet = training ? companies[kind] : buildings[kind];
    if (!training && c.buildings.includes(kind)) return;
    if (requirement && !knows(c, requirement)) return;
    if (training && (c.population - c.warriors - (c.patrol ? companies.scout.people : 0) < sheet.people + 6 || (sheet.building && !c.buildings.includes(sheet.building)))) return;
    if (!canPay(c.stock, sheet.cost)) { rejected.push('Не хватает материалов · ' + sheet.label); return; }
    const expense = Object.values(sheet.cost).reduce((a, b) => a + b, 0);
    candidates.push({ job: training ? 'train' : 'build', kind, label: sheet.label, sheet,
      score: score - sheet.work - expense * .04 });
  };
  if (first) {
    idea('granary', 140);
    if (!candidates.length) {
      c.plan = 'Ищет древесину для амбара';
      return;
    }
  } else {
    const diplomacy = (age + c.offset) % 2 === 0;
    const strategy = (age + c.offset) % rule(world,'npcPlanning') === 0;
    if (!threat && !need && !diplomacy && !strategy) return;
    if (need || diplomacy && age >= 12) {
      const key = need ? 'provisions' : c.stock.iron < 15 ? 'iron' : c.stock.timber < 60 ? 'timber' :
        c.stock.stone < 45 ? 'stone' : food < 140 ? 'provisions' : null;
      if (key) tradeOffers(world, region, c, group, key, candidates, rejected, need);
      if (need && age >= 24) forageOptions(world, region, c, group, candidates, rejected);
    }
    if (strategy || threat || need) {
      idea('palisade', (threat ? 80 : 24) + t.caution / 3);
      idea('granary', (need ? 45 : 24) + t.caution / 6);
      idea('market', (c.kind === 'port' ? 100 : 27) + t.trade * .45, 'logistics');
      idea('well', c.kind === 'farm' ? 46 : 20);
      idea('longhouse', c.population >= 23 ? 44 : 15);
      idea('storehouse', 25);
      idea('barracks', (c.kind === 'iron' ? 62 : 21) + t.aggression * .3);
      if (c.kind === 'iron') idea('smithy', 48, 'smithcraft');
      if (c.supply && c.warriors < (c.kind === 'crown' ? 18 : c.kind === 'iron' || threat ? 12 : 6)) {
        const recruitment = (threat ? 85 : 35) + t.aggression * .3;
        idea('spears', recruitment + 15);
        idea('levy', recruitment);
      }
      if (c.kind === 'crown' && age >= rule(world,'npcScoutOpening') && !c.counterpart &&
          !c.patrol && !c.expedition && c.supply && independent(c)) idea('scout', 65 + t.ambition * .2);
      if (age >= 10) expansion(world, region, c, land, candidates, rejected, need);
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const option = candidates[0];
  if (!option) {
    if (need) c.plan = 'Ищет поставщика провизии';
    else if (!c.inbound) c.plan = 'Пополняет запасы';
    return;
  }
  const { job, sheet, kind, k, target, path } = option;
  c.review = world.tick + 3;
  c.plan = option.label;
  const reason = need ? 'Нехватка провизии' : threat ? 'Угроза' : 'Развитие';
  remember(world, c, option.label, [...candidates.slice(1, 3).map(item => item.label + ' ' + Math.round(item.score)), ...rejected], reason);
  if (job === 'raid') {
    store(c, 'provisions', -6);
    c.sortie = { target: target.id, path, at: world.tick + 6 + journey(world, path) };
    c.raidAfter = target.raidedUntil = world.tick + 72;
    note(world, region, c.name + ' требуют провизию у клана ' + label(target.name), target.k, c.id, target.id);
  } else if (sheet) {
    payMaterials(c.stock, sheet.cost);
    c.project = { job, kind, label: sheet.label, left: sheet.work, cost: { ...sheet.cost },
      ...(k !== undefined && { k }), ...(sheet.people && { people: sheet.people }) };
  } else {
    if (job === 'relief') link(c, option.seller).relief = world.tick + 24;
    shipment(world, region, c, option);
  }
}

function diplomacy(world, region, c, group) {
  const index = Math.floor((world.tick + c.offset) / rule(world,'npcDiplomacy')) % group.length;
  const other = group[index];
  if (c === other || !independent(c) || !independent(other) || allied(world, c, other) ||
      c.sortie || other.sortie || c.pressure || other.pressure || !openRoute(world, region, c, other)) return;
  const l = link(c, other);
  const rival = c.kind === 'port' && ['iron', 'crown'].includes(other.kind) ||
    other.kind === 'port' && ['iron', 'crown'].includes(c.kind);
  if (rival || l.regard < 0 || link(other, c).regard < 0) return;
  if (c.traits.diplomacy + other.traits.diplomacy + l.regard + other.traits.loyalty >= 132) {
    l.alliance = link(other, c).alliance = world.tick + 120;
    accord(c, other, 12);
    accord(other, c, 12);
    note(world, region, 'Союз на пять суток · ' + c.name + ' и ' + other.name, c.k, c.id, other.id);
  }
}

export function simRegion(world, region) {
  if (region.simulated === world.tick) return;
  const group = region.clans.map(id => world.north.clans[id]).filter(Boolean);
  // kingdomTick advances the absolute clock before settling North.
  // The players' harvest used the previous tick as its seasonal position.
  const instant = world.solo ? Math.max(0, world.tick - 1) : world.tick;
  const season = timeOfYear(instant, world.ticksPerSeason, world.solo);
  const land = group.map(c => holdings(world, region, c));
  for (const [i, c] of group.entries()) {
    c.heavy = Math.min(c.heavy,c.warriors);
    admitStock(world, c);
    production(world, region, c, season, land[i]);
    finish(world, region, c);
    if (c.patrol) surveyNorth(world, c);
    if ((world.tick + c.offset) % rule(world,'npcPlanning') === 0) study(world, c, land[i]);
  }
  for (const c of group) settleRaid(world, region, c);
  competition(world, region, group);
  for (const [i, c] of group.entries()) {
    if ((world.tick + c.offset) % rule(world,'npcDiplomacy') === 0) diplomacy(world, region, c, group);
    propose(world, region, c, group, land[i]);
  }
  region.simulated = world.tick;
}

// The port's charter concerns the customs house only. Its municipality,
// contracts and harbour retain their owner, even during occupation.
function endContest(world, region, text, victor, change) {
  const d = region.conflict;
  const port = world.north.sites[d.k];
  const a = world.north.clans[d.attacker];
  const b = world.north.clans[d.defender];
  d.phase = 'peace';
  d.outcome = text;
  d.finished = world.tick;
  d.winner = victor;
  const until = Math.min(world.tick + rule(world,'portLease'), finalTick(world));
  if (port?.owner === b.id && independent(a) && independent(b) && victor) {
    port.controller = victor;
    port.tollsUntil = until;
    d.tolls = 0;
  }
  accord(a, b, change);
  accord(b, a, change);
  link(a, b).peace = link(b, a).peace = until;
  region.nextContest = until + 48 + hash(region.seat, world.tick, world.seed) % 36;
  note(world, region, text, d.k, a.id, b.id);
}

function collectDuties(world, region, site, b) {
  const d = region.conflict;
  if (!site?.controller || !site.tollsUntil) return;
  const a = world.north.clans[d.attacker];
  if (world.tick > site.tollsUntil || !independent(b) || !independent(a) || site.owner !== d.defender) {
    delete site.controller;
    delete site.tollsUntil;
    return;
  }
  const attacker = site.controller === a.id;
  const defender = site.controller === b.id;
  const owner = attacker ? a : defender ? b : world.houses[site.controller];
  if (!owner) return;
  // Trade access is reciprocal. The defeated claimant pays port fees
  // on its exports when the city successfully defended the harbour.
  const source = defender ? a : b;
  const revenue = Math.min(source.balance.silver, rule(world,'portDuty'));
  const ceiling = attacker || defender ? capacity(owner).silver : capacityOf(world, owner).silver;
  d.tolls = round(d.tolls + relocate(owner, source, 'silver', revenue, ceiling));
}

function competition(world, region, group) {
  const now = world.tick;
  const rival = c => ['iron', 'crown'].includes(c.kind);
  const b = group.find(c => c.kind === 'port');
  if (!b) return;
  const site = world.north.sites[b.k];
  const d = region.conflict;
  if (!d || d.phase === 'peace') {
    if (d) collectDuties(world, region, site, b);
    const birth = region.born ?? b.born;
    region.nextContest ??= birth + rule(world,'portOpening') + hash(region.seat, birth, world.seed) % 7;
    if (now < region.nextContest || now + rule(world,'portAnswer') + 12 >= finalTick(world)) return;
    region.nextContest = now + 6;
    if (!independent(b) || b.counterpart || site?.owner !== b.id || site.controller || b.sortie) return;
    const power = c => c.traits.ambition + c.traits.aggression * .6 + c.warriors +
      c.traits.trade * .5 - distance(c.k, b.k) - (link(c, b).regard / 4) - Number(c.id === d?.attacker) * 90;
    const a = group.filter(c => rival(c) && independent(c) && !c.counterpart && !c.sortie && !c.pressure && c.warriors &&
      !allied(world, c, b) && !(link(c, b).peace > now) && route(world, region, c.k, b.k))
      .sort((left, right) => power(right) - power(left))[0];
    if (!a) return;
    region.conflict = { id: 'harbour-' + region.seat + '-' + now, attacker: a.id, defender: b.id,
      k: b.k, phase: 'claim', started: now, deadline: now + rule(world,'portAnswer'), ends: now + rule(world,'portAnswer') + 12,
      choices: {}, pressure: 0 };
    note(world, region, a.name + ' оспаривают право сбора пошлин в порту ' + label(b.name), b.k, a.id, b.id);
    return;
  }
  const a = world.north.clans[d.attacker];
  if (!independent(a) || !independent(b) || a.counterpart || b.counterpart || site?.owner !== b.id || site.controller ||
      world.north.sites[a.k]?.owner !== a.id || allied(world, a, b) || link(a,b).peace > now) {
    endContest(world, region, 'Спор о пошлинах снят после смены власти или заключения союза.', null, 2);
    return;
  }
  const time = now - d.started;
  if (time === 6 || time === Math.ceil((d.deadline - d.started) * .58)) {
    d.phase = time === 6 ? 'demand' : 'ultimatum';
    note(world, region, 'Клан ' + label(a.name) + (time === 6 ? ' требует право сбора пошлин в порту ' :
      ' предъявил ультиматум владельцам порта ') + label(b.name), b.k, a.id, b.id);
  }
  if (now < d.deadline) return;
  const hold = () => endContest(world, region, 'Клан ' + label(b.name) + ' сохранил порт. Клан ' +
    label(a.name) + ' платит пошлины ' + rule(world,'portLease') + ' ч.', b.id, -10);
  const win = () => endContest(world, region, 'Клан ' + label(a.name) + ' получил право сбора пошлин в порту ' +
    label(b.name) + ' на ' + rule(world,'portLease') + ' ч.', a.id, -25);
  if (now === d.deadline) {
    const path = route(world, region, a.k, b.k);
    if (!path || !a.warriors || !a.supply) return hold();
    const provision = Math.ceil(a.warriors / 6) * companies.levy.upkeep * (6 + journey(world, path));
    const intent = a.traits.aggression + a.traits.ambition - a.traits.caution * .5 +
      (a.warriors - expectedGuard(world,b).people) * 3 + d.pressure - (b.buildings.includes('palisade') ? 10 : 0);
    if (a.stock.provisions < provision || intent < 12) return hold();
    if (intent > 190 && b.traits.caution > 70) return win();
    store(a, 'provisions', -provision);
    d.phase = 'blockade';
    d.path = path;
    d.arrives = now + journey(world, path);
    note(world, region, a.name + ' перекрыли торговый путь. Доход порта уменьшился вдвое.', b.k, a.id, b.id);
  } else if (now >= d.deadline + 6 && d.phase === 'blockade' && now >= d.arrives) {
    if (!a.supply || d.pressure - (d.restored ? 40 : 0) <= -45 || !route(world, region, a.k, b.k)) return hold();
    d.phase = 'war';
    const before = [a.warriors, b.warriors];
    d.victory = fight(world, a, b, d.path);
    d.losses = [before[0] - a.warriors, before[1] - b.warriors];
    note(world, region, 'Битва за торговую гавань · потери ' + a.name + ' ' + d.losses[0] +
      ', ' + b.name + ' ' + d.losses[1], b.k, a.id, b.id);
  } else if (now >= d.ends) {
    if (d.victory) win();
    else hold();
  }
}

export function portChoices(world, region, house) {
  const d = region.conflict;
  if (!d || d.phase === 'peace' || world.tick >= d.deadline || Object.hasOwn(d.choices, house.id) ||
      !house.seen[d.k]) return [];
  const a = world.north.clans[d.attacker];
  const b = world.north.clans[d.defender];
  if (!independent(a) || !independent(b) || a.counterpart || b.counterpart || world.north.sites[d.k]?.owner !== b.id ||
      world.north.sites[a.k]?.owner !== a.id || world.north.sites[d.k].controller) return [];
  const p = world.north.players?.[house.id];
  if (p && (!p.contacts[a.id] || !p.contacts[b.id])) return [];
  const restricted = house.arrival?.phase === 'finale' || p?.embargo > world.tick ||
    p?.contacts[a.id]?.war || p?.contacts[b.id]?.war;
  const aid = rule(world,'portSupport'), mediate = rule(world,'portMediation'), alliance = rule(world,'portAlliance');
  const food = rule(world,'portFood'), salePrice = rule(world,'portSale'), acquisition = rule(world,'portPrice');
  const duration = Math.min(rule(world,'portLease'), finalTick(world) - world.tick);
  const missing = (key, n) => house.stock[key] < n ?
    'Не хватает ресурсов · ' + materials[key] + ' ' + Math.floor(house.stock[key]) + ' / ' + n : null;
  const room = (c, key, n) => c.stock[key] + n > capacity(c)[key] ? 'Склад соседа заполнен.' : null;
  const payment = (n, c) => missing('silver', n) || room(c, 'silver', n);
  const sale = (c) => missing('provisions', food) || room(c, 'provisions', food) ||
    (c.stock.silver < salePrice && 'У покупателей пока нет серебра.') ||
    (house.stock.silver + salePrice > capacityOf(world, house).silver && 'Для серебра нет места на вашем складе.');
  const result = [];
  function add(id, title, cost, effect, disabled, risk = '') {
    result.push({ id, label: title, cost, detail: 'Спор за пошлины · ' + b.name,
      effect, risk, disabled: (restricted && id !== 'neutral' ? 'Проверьте условия высадки и отношений с участниками.' : disabled) || null });
  }
  for (const [side, c] of [['Attack', a], ['Defence', b]]) {
    add('aid' + side, 'Поддержать ' + label(c.name), aid + ' серебра', 'Помочь в споре. Отношение +15.',
      payment(aid, c), 'Отношение другой стороны −10.');
    add('sell' + side, 'Продать припасы · ' + c.name, food + ' провизии', 'Получить ' + salePrice + ' серебра. Отношение +5.', sale(c));
  }
  add('mediate', 'Примирить стороны', mediate + ' серебра', 'Закончить спор. Отношение обеих сторон +15.',
    missing('silver', mediate) || room(a, 'silver', mediate/2) || room(b, 'silver', mediate/2));
  add('buy', 'Выкупить право сбора', acquisition + ' серебра',
    'Сбор до ' + rule(world,'portDuty') + ' серебра в час из дохода порта в течение ' + duration + ' ч.', payment(acquisition, b),
    'При смене власти право прекращается. Оставьте место в казне.');
  add('ally', 'Оборонительный союз', alliance + ' серебра', 'Защитить порт на ' + duration + ' ч. Отношение защитников +25.',
    payment(alliance, b), 'Отношение претендента −15.');
  add('neutral', 'Остаться в стороне', '', 'Судьбу порта решат соседи.', null);
  return result;
}

export function portChoice(world, region, house, id) {
  const item = portChoices(world, region, house).find(o => o.id === id);
  if (!item || item.disabled) throw Error(item?.disabled || 'Спор уже разрешён или условия изменились.');
  const d = region.conflict;
  const a = world.north.clans[d.attacker], b = world.north.clans[d.defender];
  const duration = Math.min(rule(world,'portLease'), finalTick(world) - world.tick);
  const relation = {};
  const c = id.endsWith('Attack') ? a : b;
  const sign = c === a ? 1 : -1;
  d.choices[house.id] = id;
  if (id.startsWith('aid')) {
    relocate(c, house, 'silver', rule(world,'portSupport'), capacity(c).silver);
    d.pressure += sign * 50;
    relation[c.id] = 15;
    relation[c === a ? b.id : a.id] = -10;
  } else if (id.startsWith('sell')) {
    relocate(c, house, 'provisions', rule(world,'portFood'), capacity(c).provisions);
    relocate(house, c, 'silver', rule(world,'portSale'), capacityOf(world, house).silver);
    d.pressure += sign * 5;
    relation[c.id] = 5;
  } else if (id === 'mediate') {
    for (const party of [a, b]) {
      relocate(party, house, 'silver', rule(world,'portMediation')/2, capacity(party).silver);
      relation[party.id] = 15;
    }
    endContest(world, region, 'Посредник примирил кланы. Торговый путь открыт без пошлин.', null, 20);
  } else if (id === 'buy') {
    relocate(b, house, 'silver', rule(world,'portPrice'), capacity(b).silver);
    relation[b.id] = 10;
    endContest(world, region, 'Сбор пошлин в порту ' + label(b.name) + ' выкуплен на ' + duration + ' ч.', house.id, 0);
  } else if (id === 'ally') {
    relocate(b, house, 'silver', rule(world,'portAlliance'), capacity(b).silver);
    relation[b.id] = 25;
    relation[a.id] = -15;
    const standing = world.north.players?.[house.id]?.contacts[b.id];
    if (standing) standing.alliance = Math.max(standing.alliance ?? 0, world.tick + duration);
    endContest(world, region, 'Оборонительный союз остановил спор. Порт сохранил пошлины.', b.id, -10);
  }
  return { text: item.label + '. ' + item.effect, relation, k: d.k };
}

// Crown scouts are paid for, recruited and supplied like the human light
// company. Only their own observations are eligible for exploration credit.
// They stop before an occupied tile. No other army's orders are inspected.
function surveyNorth(world, c) {
  const patrol = c.patrol;
  if (!patrol || !independent(c) || c.counterpart || !c.supply || world.tick < patrol.next) return;
  const known = new Set(patrol.known);
  const options = [];
  const blocked = k => !known.has(k) || !!world.cities[k] || companiesAt(world,k).length > 0;
  const homeward = patrol.explored >= 60 || distance(c.k,patrol.k) >= 10;
  if (homeward && patrol.k === c.k) {
    c.expedition = { explored:patrol.explored, returned:world.tick };
    delete c.patrol;
    return;
  }
  for (const k of known) {
    if (homeward && k !== c.k || !homeward && distance(c.k,k) > 10 || blocked(k)) continue;
    const g = ground(k,world.seed,world.rules);
    if (water(g) || g === 'Mountain') continue;
    const unseen = around(k,2).filter(h => !known.has(h)).length;
    if (!homeward && !unseen) continue;
    options.push({ k, score: unseen*2 - distance(patrol.k,k) - distance(c.k,k)/5 });
  }
  options.sort((a,b) => b.score-a.score || a.k-b.k);
  let path;
  for (const option of options) {
    path = atlasRoute(world,patrol.k,option.k,{limit:12,blocked});
    if (path?.length) break;
  }
  if (!path?.length) {
    patrol.next = world.tick + 12;
    return;
  }
  // Aggregate at most twelve legal movement pulses in one game hour.
  while (journey(world,path) > 1) path.pop();
  for (const k of path) {
    patrol.k = k;
    for (const h of around(k,2)) {
      if (known.has(h)) continue;
      known.add(h);
      patrol.explored++;
      practise(c,'explored');
    }
    const site = world.north.sites[k];
    if (site?.kind === 'ruin' && !c.deeds.includes('lore')) {
      c.accounts.knowledge += 8;
      honour(c,'lore',10);
    } else if (site?.kind === 'shrine' && c.stock.silver >= 10 && !c.deeds.includes('shrine')) {
      store(c,'silver',-10);
      honour(c,'shrine',10);
    }
  }
  patrol.known = [...known];
  for (const milestone of [5,15,30,60]) {
    if (patrol.explored >= milestone) honour(c,'surveyed-'+milestone,8);
  }
  patrol.next = world.tick + 1;
  c.plan = homeward ? 'Разведчики возвращаются к столице' : 'Исследует границы своих земель';
}
