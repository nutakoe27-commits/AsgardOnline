import { companiesAt, ownedCities, ownedOutposts, placeCompany } from './kingdom-index.mjs';
import { canPay, operating, payMaterials } from './kingdom-economy.mjs';
import { commemorate, follows, practise, titles } from './kingdom-progress.mjs';
import { around, distance, hash, neighbours, valid, water } from './league-map.mjs';
import { ground } from './kingdom-map.mjs';
import { matchPolicy, matchScore, matchSide, matchTile } from './kingdom-match.mjs';
import { updateScoutFrontier } from './kingdom-scout.mjs';
import { isArrivalFinalist } from './kingdom-arrival.mjs';

export const gods = {
  odin: { label: 'Один', rite: 'Вороны Одина', effect: 'Временно открывает местность вокруг выбранного гекса.',
    material: 'silver', amount: 25, favour: 4, duration: 4, cooldown: 9, target: 'plot' },
  thor: { label: 'Тор', rite: 'Щит Тора', effect: 'Временно усиливает оборону выбранной дружины.',
    material: 'iron', amount: 8, favour: 5, duration: 4, cooldown: 9, target: 'company' },
  freyr: { label: 'Фрейр', rite: 'Благословение урожая', effect: 'Повышает сбор провизии на 30%.',
    material: 'silver', amount: 25, favour: 5, duration: 4, cooldown: 10 },
  freyja: { label: 'Фрейя', rite: 'Дар Фрейи', effect: 'Временно ускоряет рост населения.',
    material: 'provisions', amount: 35, favour: 4, duration: 4, cooldown: 10 },
  njord: { label: 'Ньёрд', rite: 'Ветер Ньёрда', effect: 'Караваны проходят на один гекс больше за игровой час.',
    material: 'silver', amount: 30, favour: 4, duration: 4, cooldown: 10 },
  loki: { label: 'Локи', rite: 'Сделка Локи', effect: 'Рискованный обмен серебра на влияние. Исход открывается после ритуала.',
    material: 'silver', amount: 18, favour: 4, duration: 1, cooldown: 12 },
};

const sites = [
  { name: 'Корни Иггдрасиля', god: 'freyr', relic: 'Жёлудь Иггдрасиля', description: 'Подношение у корней восстановило снабжение дружины.' },
  { name: 'Древний курган', god: 'freyja', relic: 'Брошь древнего ярла', description: 'Награда за схватку с защитником кургана.' },
  { name: 'Источник Мимира', god: 'odin', relic: 'Руна Мимира', description: 'Испытание мудрости дало восемь очков знаний.' },
  { name: 'Алтарь Тора', god: 'thor', relic: 'Кольцо грозы', description: 'Дружина пережила испытание и восстановила боевой дух.' },
  { name: 'Врата Биврёста', god: 'njord', relic: 'Осколок Биврёста', description: 'Клан открыл земли за вратами во время Рагнарёка.' },
];

function siteAt(world, k) {
  if (!matchPolicy(world, 'mythology') || !matchTile(world.rules, k)) return null;
  const terrain = ground(k, world.seed, world.rules);
  if (water(terrain) || terrain === 'Mountain') return null;
  const value = hash(k, world.seed, 816);
  return value % 47 === 0 ? sites[Math.floor(value / 47) % sites.length] : null;
}

export function sacredPlace(world, k) {
  return siteAt(world, k)?.name ?? null;
}

export function pantheonOf(house) {
  return house.pantheon ??= { regard: {}, active: {}, cooldown: {} };
}

export function gainRegard(house, kind, amount) {
  const { regard } = pantheonOf(house);
  regard[kind] = Math.min(100, (regard[kind] ?? 0) + amount);
}

export function ritualDuration(house, kind) {
  return gods[kind].duration + (kind !== 'loki' && (house.pantheon?.regard[kind] ?? 0) >= 25 ? 2 : 0);
}

export function blessing(world, house, kind) {
  if (!matchPolicy(world, 'mythology')) return null;
  const active = house?.pantheon?.active[kind];
  return active && active.until > world.tick ? active : null;
}

export function divineSight(world, house) {
  const ravens = blessing(world, house, 'odin');
  return ravens ? around(ravens.target, 2) : [];
}

const sanctuary = (world, house) => ownedCities(world, house.id).some((city) => !city.occupiedBy && city.buildings.includes('shrine')) ||
  ownedOutposts(world, house.id).some((post) => !post.occupiedBy && post.kind === 'shrine' && post.supply > 25);

export function favourPrice(world,house,kind){
  const base=gods[kind].favour;
  if(!house.research||house.research.rites?.[kind]===Math.floor(world.tick/12))return base;
  return ownedCities(world,house.id).some(c=>!c.occupiedBy&&Object.values(c.sites).some(p=>
    p.kind==='shrine'&&p.profile===kind&&!p.damaged&&operating(p)))?Math.max(1,base-1):base;
}
export function ritualStatus(world, house, kind) {
  if (!matchPolicy(world, 'mythology')) return 'Мифология выключена правилами матча.';
  const god = typeof kind === 'string' && Object.hasOwn(gods, kind) ? gods[kind] : null;
  if (!god) return 'Неизвестный ритуал.';
  if (!sanctuary(world, house)) return 'Постройте святилище.';
  const pantheon = pantheonOf(house);
  if (pantheon.cooldown[kind] > world.tick) return 'Восстановление · ' + (pantheon.cooldown[kind] - world.tick) + ' игр. ч';
  if (Object.keys(gods).filter((key) => blessing(world, house, key)).length >= 3)
    return 'Уже действуют три благословения.';
  if (house.accounts.favour < favourPrice(world,house,kind) || !canPay(house.stock, { [god.material]: god.amount }))
    return 'Для ритуала не хватает ресурсов или благосклонности.';
  return '';
}

function need(condition, message) {
  if (!condition) throw Error(message);
}

function sacredCompany(world, house, k) {
  return companiesAt(world, k).find((unit) => unit.house === house.id && unit.supply);
}

export function questStatus(world, house, k) {
  if (!matchPolicy(world, 'mythology')) return 'Мифология выключена правилами матча.';
  const site = siteAt(world, k);
  if (!site || !house.seen[k]) return 'Сначала разведайте священную землю.';
  if (house.progress?.deeds.some((item) => item.deed === 'sacred-' + k)) return 'Испытание уже пройдено.';
  const company = sacredCompany(world, house, k);
  if (!company) return 'Для испытания нужна снабжённая дружина на священной земле.';
  if (site.god === 'freyr' && house.stock.provisions < 15) return 'У корней нужно оставить 15 провизии.';
  if (site.god === 'odin' && house.accounts.knowledge < 5) return 'Мимир допускает к испытанию кланы с пятью очками знаний.';
  if (site.god === 'thor' && company.people < 4) return 'Испытание Тора требует не менее четырёх воинов.';
  if (site.god === 'njord' && chapter(world) !== 'Рагнарёк') return 'Врата откроются во время Рагнарёка.';
  if (site.god === 'freyja' && world.companies[world.barrows?.[k]]) return 'Сначала победите защитника кургана.';
  return '';
}

function wakeBarrow(world, k) {
  const plot = neighbours(k).find((key) => {
    const terrain = ground(key, world.seed, world.rules);
    return !water(terrain) && terrain !== 'Mountain' && !world.cities[key] && !world.outposts[key] && !companiesAt(world, key).length;
  });
  need(plot !== undefined, 'У кургана нужна свободная соседняя земля.');
  const id = 'draugr-' + ++world.serial;
  placeCompany(world, { id, kind: 'draugr', k: plot, lair: plot, house: 'raiders', people: 3, maximum: 3,
    morale: 65, supply: 3, experience: 0, formation: 'line', orders: [] });
  (world.barrows ??= {})[k] = id;
  return 'Драугр поднялся из кургана на соседней земле.';
}

function quest(world, house, k) {
  const reason = questStatus(world, house, k);
  need(!reason, reason);
  const site = siteAt(world, k);
  const company = sacredCompany(world, house, k);
  if (site.god === 'freyja' && !world.barrows?.[k]) return wakeBarrow(world, k);
  if (site.god === 'freyr') {
    payMaterials(house.stock, { provisions: 15 });
    company.supply = Math.max(company.supply, 4);
  }
  if (site.god === 'odin') house.accounts.knowledge += 8;
  if (site.god === 'thor') company.morale = Math.min(100, company.morale + 25);
  if (site.god === 'njord') for (const plot of around(k, 4)) {
    if (house.seen[plot] || !matchTile(world.rules, plot)) continue;
    house.seen[plot] = true;
    updateScoutFrontier(house.seen, plot);
    house.surveyed++;
  }
  const text = 'Пройдено испытание «' + site.name + '».';
  commemorate(house, world.tick, 'sacred-' + k, text, 14, k);
  practise(house, 'honours');
  (house.relics ??= {})[site.god] ??= { name: site.relic, description: site.description };
  gainRegard(house, site.god, 10);
  house.accounts.favour += 5;
  return text;
}

export function seasonalOrder(world, house, command) {
  need(matchPolicy(world, 'mythology'), 'Мифология выключена правилами матча.');
  if (command.action === 'sacred-quest') return quest(world, house, command.k);
  if (command.action === 'plan-blessings') {
    const plan = command.kinds;
    need(Array.isArray(plan) && plan.length <= 3 && new Set(plan).size === plan.length &&
      plan.every((kind) => typeof kind === 'string' && Object.hasOwn(gods, kind)), 'Выберите до трёх разных благословений.');
    pantheonOf(house).plan = [...plan];
    return plan.length ? 'План благословений сохранён.' : 'План благословений очищен.';
  }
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
  house.accounts.favour -= favourPrice(world,house,kind);
  if(house.research)(house.research.rites??={})[kind]=Math.floor(world.tick/12);
  const pantheon = pantheonOf(house);
  const powerful = (pantheon.regard[kind] ?? 0) >= 25;
  pantheon.active[kind] = { target, until: world.tick + ritualDuration(house, kind) };
  pantheon.cooldown[kind] = world.tick + god.cooldown;
  gainRegard(house, kind, 4);
  if (kind === 'loki') {
    const reward = powerful ? 8 : 5;
    const gain = hash(house.capital, world.seed, world.tick) % 3 ? reward : 0;
    house.accounts.influence += gain;
    return gain ? 'Локи помог получить влияние · +' + gain : 'Локи принял дар и улыбнулся.';
  }
  return 'Действует благословение «' + god.rite + '».';
}

// A solo world is retired by the tribute decision, never by the season service.
// Keep even an open-ended lease JSON-safe. No year boundary truncates a deadline.
export const finalTick = (world) => world.solo ? Number.MAX_SAFE_INTEGER : world.ticksPerSeason * 4;
export const soloCalendar = Object.freeze({ turns: 12, milestone: 25 });
const cycle = soloCalendar.turns * soloCalendar.milestone;
export function isFimbulwinter(tick) {
  const position = tick % cycle;
  return position === cycle - 3 || position === cycle - 2;
}
const chapters = [
  { label: 'Высадка', at: 0 },
  { label: 'Экспансия', at: 0.20 },
  { label: 'Расцвет', at: 0.40 },
  { label: 'Соперничество', at: 0.60 },
  { label: 'Фимбулвинтер', at: 0.83 },
  { label: 'Рагнарёк', at: 0.92 },
];

export function chapter(world) {
  if (world.solo) {
    // tick counts COMPLETED hours. seasonalTick(299) ushers in Ragnarök
    // before the last hour, so that its harvest is the ordinary winter one.
    if (isFimbulwinter(world.tick)) return 'Фимбулвинтер';
    if (world.tick % cycle === cycle - 1) return 'Рагнарёк';
    return chapters.slice(0, 4).findLast((phase) => world.tick >= Math.floor(soloCalendar.turns * phase.at)).label;
  }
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
  const sacred = matchPolicy(world, 'mythology');
  for (const house of Object.values(world.houses)) {
    if (sacred && sanctuary(world, house)) {
      house.accounts.favour += follows(house, 'ancestors') ? 1 : 2;
      if (follows(house, 'runes') && canPay(house.stock, { silver: 2 })) {
        payMaterials(house.stock, { silver: 2 });
        house.accounts.favour += 2;
      }
      if (world.cities[house.capital]?.buildings.includes('greatTemple') && !world.cities[house.capital].occupiedBy)
        house.accounts.favour += 2;
    }
    const cults=new Set();
    for (const post of sacred ? ownedOutposts(world, house.id) : []) {
      if (post.kind === 'shrine' && Object.hasOwn(gods, post.specialty) && operating(post)&&(!house.research||!cults.has(post.specialty))){
        gainRegard(house, post.specialty, 1);cults.add(post.specialty);
      }
    }
    if (began) {
      event(world, house, 'season', 'Глава сезона · ' + phase, house.capital);
      if (phase === 'Рагнарёк' && house.stock.provisions >= 150) {
        commemorate(house, world.tick, 'winter-stores', 'Клан сохранил достаточные запасы к Рагнарёку', 10, house.capital);
      }
      if (phase === 'Рагнарёк' && sacred && world.rules?.events !== 'off') {
        const k = around(house.capital, 2).find((key) => distance(key, house.capital) === 2 &&
          house.seen[key] && !water(ground(key, world.seed, world.rules)) && ground(key, world.seed, world.rules) !== 'Mountain' &&
          !world.cities[key] && !world.outposts[key] && !companiesAt(world, key).length);
        if (k !== undefined) {
          const id = 'draugr-' + ++world.serial;
          placeCompany(world, { id, kind: 'draugr', k, house: 'raiders', people: 5, maximum: 5,
            morale: 75, supply: 3, experience: 2, formation: 'line', orders: [] });
          event(world, house, 'myth', 'На границе появились восставшие драугры.', k);
        }
      }
    }
    seasonalIncident(world, house, event);
  }
  world.chapter = chapter(world);
  if (!world.solo && !world.rules?.mapType) finishKingdom(world, false, event);
}

function seasonalIncident(world, house, event) {
  const cadence = { rare: 10, normal: 4 }[world.rules?.events];
  if (!cadence || world.tick < cadence || (world.tick - hash(house.capital, 0, world.seed) % cadence) % cadence) return;
  if (hash(house.capital, world.tick, world.seed) % 2 === 0) {
    const loss = Math.min(5, Math.floor(house.stock.provisions));
    if (!loss) return;
    house.stock.provisions -= loss;
    event(world, house, 'incident', 'Непогода испортила запасы · −' + loss + ' провизии.', house.capital);
    return;
  }
  const patrol = Object.values(world.companies).find((unit) => unit.house === house.id && unit.morale < 100);
  if (!patrol) return;
  const reward = Math.min(5, 100 - patrol.morale);
  patrol.morale += reward;
  event(world, house, 'incident', 'Хорошие вести подняли боевой дух дружины · +' + reward + '%.', patrol.k);
}

export function finishKingdom(world, forced = false, notify) {
  if (world.solo || (!forced && world.tick < finalTick(world)) || world.result) return;
  const match = matchScore(world);
  const sideOrder = (a, b) => {
    if (!match) return 0;
    const left = matchSide(world, a.id), right = matchSide(world, b.id);
    return match.rank[left] - match.rank[right];
  };
  const ranking = Object.values(world.houses).filter((house) => house.id !== world.trainingTrader && !isArrivalFinalist(house)).map((house) => ({
    id: house.id, name: world.cities[house.capital]?.name ?? house.id, glory: house.accounts.glory,
    title: titles[house.title].label, deeds: house.progress?.deeds.length ?? 0,
    ...(match && { matchScore: match.score[matchSide(world, house.id)], rank: match.rank[matchSide(world, house.id)] }),
  })).sort((a, b) => sideOrder(a, b) || b.glory - a.glory || b.deeds - a.deeds || a.id.localeCompare(b.id));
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
  world.result = { tick: world.tick, ranking, awards, ...(match && { match }) };
  for (const house of Object.values(world.houses)) {
    const text = match ? 'Матч завершён. Итоги и сага доступны в разделе развития.' :
      'Сезон завершён. Итоги и сага доступны в разделе развития.';
    if (notify) notify(world, house, 'season', text, house.capital);
    else house.events.unshift({ id: ++world.serial, tick: world.tick, kind: 'season', text, k: house.capital });
  }
}

export const questAvailable = (world, house, k) => !questStatus(world, house, k);
