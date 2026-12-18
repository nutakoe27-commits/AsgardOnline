export const disciplines = {
  warfare: 'Военное дело',
  sailing: 'Мореплавание',
  commerce: 'Торговля',
  government: 'Управление',
  husbandry: 'Хозяйство',
  craft: 'Ремесло',
};

export const masterySpecializations = {
  fieldSupply: { label: 'Походное снабжение', path: 'warfare', level: 4,
    effect: 'Скидка в 1 провизию за каждую восстановленную единицу снабжения. Минимальный расход составляет 1 провизию.' },
  coastalBuilders: { label: 'Береговые строители', path: 'sailing', level: 5,
    effect: 'Практика мореплавания открывает строительство портов на известных побережьях.' },
  pilots: { label: 'Лоцманы', path: 'sailing', level: 7,
    effect: 'Базовый запас снабжения кораблей повышается с трёх до четырёх.' },
  caravanGuild: { label: 'Караванная гильдия', path: 'commerce', level: 3,
    effect: 'Можно заключать регулярные торговые договоры благодаря опыту торговли.' },
  localCharters: { label: 'Земельные грамоты', path: 'government', level: 4,
    effect: 'Административная ёмкость увеличивается на 3.' },
  winterStores: { label: 'Зимние запасы', path: 'husbandry', level: 3,
    effect: 'Каждый амбар вмещает ещё 100 провизии.' },
  roadBuilders: { label: 'Дорожные мастера', path: 'craft', level: 5,
    effect: 'Можно прокладывать дороги благодаря опыту строительства.' },
};

export const masteryLimit = 2;

export function masteryStatus(house, kind) {
  const item = typeof kind === 'string' && Object.hasOwn(masterySpecializations, kind) ? masterySpecializations[kind] : null;
  if (!item) return { reason: 'Неизвестная специализация.' };
  const selected = house.progress?.specializations ?? [];
  if (selected.includes(kind)) return { reason: 'Специализация уже выбрана.' };
  if (selected.some((key) => masterySpecializations[key]?.path === item.path))
    return { reason: 'Для этого направления уже выбрана специализация.' };
  if (selected.length >= masteryLimit) return { reason: house.solo?'В этой саге уже выбраны две специализации.':'На этот сезон уже выбраны две специализации.' };
  const level = house.progress?.mastery?.[item.path] ?? 0;
  if (level < item.level) return { reason: `Мастерство ${level} / ${item.level}.` };
  return { available: true };
}

export function chooseMastery(house, kind) {
  const status = masteryStatus(house, kind);
  if (!status.available) throw Error(status.reason);
  const progress = progressOf(house);
  (progress.specializations ??= []).push(kind);
  return masterySpecializations[kind].label;
}

export function hasMastery(house, kind) {
  return house.progress?.specializations?.includes(kind) ?? false;
}

export const knowledge = {
  shieldWall: { label: 'Стена щитов', path: 'warfare', points: 6, practice: ['companies', 1], unlock: 'Открывает оборонительное построение.' },
  fortification: { label: 'Пограничные укрепления', path: 'warfare', points: 9, after: 'shieldWall', practice: ['sites', 2], unlock: 'Открывает пограничные форты.' },
  navigation: { label: 'Навигация', path: 'sailing', points: 6, practice: ['explored', 5], unlock: 'Открывает строительство верфи.' },
  voyages: { label: 'Дальние экспедиции', path: 'sailing', points: 10, after: 'navigation', practice: ['ports', 1], unlock: 'Открывает морское освоение.' },
  logistics: { label: 'Купеческое дело', path: 'commerce', points: 5, unlock: 'Открывает строительство рынка.' },
  treaties: { label: 'Торговые договоры', path: 'commerce', points: 8, after: 'logistics', practice: ['markets', 1], unlock: 'Открывает постоянные торговые маршруты.' },
  assembly: { label: 'Тинг', path: 'government', points: 5, unlock: 'Открывает политические традиции.' },
  stewardship: { label: 'Наместники', path: 'government', points: 8, after: 'assembly', practice: ['settlements', 1], unlock: 'Увеличивает административную ёмкость на 4.' },
  granaries: { label: 'Хранение припасов', path: 'husbandry', points: 5, practice: ['farms', 1], unlock: 'Увеличивает вместимость каждого амбара на 200.' },
  fisheries: { label: 'Северный промысел', path: 'husbandry', points: 7, practice: ['explored', 7], unlock: 'Добавляет единицу провизии к добыче рыбацкой пристани.' },
  smithcraft: { label: 'Кузнечное дело', path: 'craft', points: 5, practice: ['mines', 1], unlock: 'Открывает строительство кузницы.' },
  masonry: { label: 'Каменная кладка', path: 'craft', points: 8, practice: ['sites', 2], unlock: 'Ускоряет строительство каменных зданий.' },
};

export const knowledgeLimits = { studied: 8, queued: 5 };

export const traditionGroups = {
  society: 'Общество', economy: 'Хозяйство', warfare: 'Война', politics: 'Политика', faith: 'Вера', expansion: 'Экспансия',
};

export const traditions = {
  elders: { label: 'Совет старейшин', slot: 'society', after: 'assembly', cost: 5,
    effect: 'Четыре очка административной ёмкости. Мобилизация занимает больше времени.' },
  brotherhood: { label: 'Воинское братство', slot: 'society', after: 'shieldWall', cost: 5,
    effect: 'Мобилизация быстрее. Административная ёмкость меньше на два.' },
  agrarian: { label: 'Земледельцы', slot: 'economy', after: 'granaries', cost: 5,
    effect: 'Амбары вмещают больше провизии. Один специализированный слот зарезервирован под хозяйство.' },
  merchants: { label: 'Морские купцы', slot: 'economy', after: 'logistics', cost: 5,
    effect: 'Торговля приносит больше серебра. Мобилизация требует больше серебра.' },
  guardians: { label: 'Хранители Севера', slot: 'warfare', after: 'shieldWall', cost: 6,
    effect: 'Своим дружинам легче обороняться дома. Походы вдали требуют больше провизии.' },
  raiders: { label: 'Культура набегов', slot: 'warfare', after: 'shieldWall', cost: 6,
    effect: 'Дружины везут больше добычи. Казна получает меньше серебра от работников рынка.' },
  assemblyRule: { label: 'Народное собрание', slot: 'politics', after: 'assembly', cost: 6,
    effect: 'Клан получает больше влияния. Набор дружины занимает дольше.' },
  chieftainRule: { label: 'Власть ярла', slot: 'politics', after: 'assembly', cost: 6,
    effect: 'Больше места для поселений. Столица получает меньше влияния.' },
  runes: { label: 'Хранители древних рун', slot: 'faith', after: 'assembly', cost: 6,
    effect: 'Святилища дают дополнительную благосклонность за 2 серебра в игровой час.' },
  ancestors: { label: 'Культ предков', slot: 'faith', after: 'assembly', cost: 6,
    effect: 'Укреплённые дружины быстрее восстанавливают дух. Святилища дают меньше благосклонности.' },
  settlers: { label: 'Колонизаторы', slot: 'expansion', after: 'masonry', cost: 6,
    effect: 'Основание поселения дешевле. Каждое новое поселение занимает больше места в управлении.' },
  sailors: { label: 'Великие мореплаватели', slot: 'expansion', after: 'voyages', cost: 6,
    effect: 'Флот дольше сохраняет снабжение. Содержание кораблей дороже.' },
};

export const titles = {
  chieftain: { label: 'Хёвдинг', capacity: 12, privilege: 'Управление землями и ополчением.' },
  jarl: { label: 'Ярл', capacity: 24, privilege: 'Наместники и специализация городов.', glory: 20,
    paths: [['settlements', 1], ['sites', 3], ['discoveries', 2]] },
  highJarl: { label: 'Великий ярл', capacity: 36, privilege: 'Союзы кланов и вассальные договоры.', glory: 55,
    paths: [['fellowship', 3], ['tradeContracts', 3], ['honours', 2]] },
  king: { label: 'Конунг', capacity: 48, privilege: 'Законы королевства.', glory: 105,
    paths: [['tradeContracts', 5], ['battles', 5], ['honours', 4]] },
  highKing: { label: 'Верховный конунг', capacity: 60, privilege: 'Признание северных домов.', glory: 175,
    paths: [['fellowship', 5], ['tradeContracts', 10], ['honours', 6]] },
};

export const exploits = {
  explored: 'Новые гексы разведчиков', companies: 'Дружины в походном строю', sites: 'Аванпосты',
  ports: 'Верфи и порты', markets: 'Рынки', settlements: 'Основанные поселения',
  farms: 'Фермы', mines: 'Шахты', fellowship: 'Союзы с другими домами', tradeContracts: 'Выполненные договоры',
  honours: 'Мифологические подвиги', battles: 'Победы в сражениях', discoveries: 'Записи о разведке',
};

const disciplinesByAction = { explored: 'sailing', companies: 'warfare', sites: 'craft', ports: 'sailing',
  markets: 'commerce', settlements: 'government', farms: 'husbandry', mines: 'craft', battles: 'warfare',
  fellowship: 'government', tradeContracts: 'commerce', honours: 'government' };

export function progressOf(house) {
  return house.progress ??= {
    learned: [], studies: [], traditions: {}, practice: {}, mastery: {}, deeds: [],
  };
}

export function knows(house, kind) {
  return house.progress?.learned.includes(kind) ?? false;
}

export function canSignTradeRoutes(house) {
  return knows(house, 'treaties') || hasMastery(house, 'caravanGuild');
}

export function follows(house, tradition) {
  return house.progress?.traditions[traditions[tradition]?.slot] === tradition;
}

export function practise(house, kind, amount = 1) {
  const progress = progressOf(house);
  progress.practice[kind] = (progress.practice[kind] || 0) + amount;
  const discipline = disciplinesByAction[kind];
  if (discipline) progress.mastery[discipline] = Math.min(20, (progress.mastery[discipline] || 0) + amount);
}

export function commemorate(house, tick, deed, text, glory = 0, k = null) {
  const progress = progressOf(house);
  if (progress.deeds.some((entry) => entry.deed === deed)) return false;
  progress.deeds.push({ deed, tick, text, glory, k });
  house.accounts.glory += glory;
  return true;
}

export function knowledgeStatus(house, kind) {
  const item = Object.hasOwn(knowledge, kind) ? knowledge[kind] : null;
  if (!item) return { reason: 'Неизвестное знание.' };
  if (knows(house, kind)) return { reason: 'Уже изучено.' };
  if (!house.solo && progressOf(house).learned.length >= knowledgeLimits.studied) return { reason: 'Открыты все восемь доступных знаний сезона.' };
  if (item.after && !knows(house, item.after)) return { reason: 'Нужно знание «' + knowledge[item.after].label + '».' };
  if (item.practice) {
    const [practice, target] = item.practice;
    const completed = progressOf(house).practice[practice] || 0;
    if (completed < target) return { reason: exploits[practice] + ' · ' + completed + ' / ' + target };
  }
  if (house.accounts.knowledge < knowledgeCost(house, kind)) return { reason: 'Недостаточно очков знаний.' };
  return { available: true };
}

export function knowledgeCost(house, kind, ahead=0) {
  const { points } = knowledge[kind];
  if (house.solo) return points + 5*Math.max(0,house.progress.learned.length+ahead+1-knowledgeLimits.studied);
  const study = house.arrival?.study;
  const credit = study?.kind === kind && Number.isFinite(study.credit) ? Math.floor(study.credit) : 0;
  return points - Math.min(Math.floor(points / 2), Math.max(0, credit));
}

export function learn(house, kind) {
  const status = knowledgeStatus(house, kind);
  if (!status.available) throw Error(status.reason);
  house.accounts.knowledge -= knowledgeCost(house, kind);
  if (house.arrival?.study?.kind === kind) delete house.arrival.study;
  const progress = progressOf(house);
  progress.learned.push(kind);
  if (progress.studies) progress.studies = progress.studies.filter((pending) => pending !== kind);
  return knowledge[kind].label;
}

export function queueKnowledge(house, kind, remove = false) {
  const progress = progressOf(house);
  if (typeof kind !== 'string' || !Object.hasOwn(knowledge, kind)) throw Error('Неизвестное знание.');
  const list = progress.studies ??= [];
  if (remove) {
    progress.studies = list.filter((item) => item !== kind);
    return;
  }
  if (knows(house, kind) || list.includes(kind) || list.length >= knowledgeLimits.queued ||
      !house.solo && progress.learned.length + list.length >= knowledgeLimits.studied) throw Error('Знание уже учтено или очередь заполнена.');
  list.push(kind);
}

export function knowledgePath(kind) {
  if (typeof kind !== 'string' || !Object.hasOwn(knowledge, kind)) return [];
  const path = [kind];
  for (let prerequisite = knowledge[kind].after; prerequisite; prerequisite = knowledge[prerequisite].after)
    path.unshift(prerequisite);
  return path;
}

export function knowledgePlan(house, kind) {
  const path = knowledgePath(kind);
  if (!path.length) return null;
  const progress = progressOf(house);
  const queue = progress.studies ?? [];
  const pending = path.filter((key) => !progress.learned.includes(key));
  const firstRelated = queue.findIndex((key) => knowledgePath(key).some((step) => pending.includes(step)));
  const before = firstRelated === -1 ? queue.length : firstRelated;
  const studies = [...queue.slice(0, before), ...pending, ...queue.slice(before).filter((key) => !pending.includes(key))];
  const steps = pending.map((key) => {
    const practice = knowledge[key].practice;
    return { key, cost: knowledgeCost(house, key, studies.indexOf(key)), queued: queue.includes(key), practice: practice && {
      kind: practice[0], required: practice[1], count: progress.practice[practice[0]] ?? 0,
    } };
  });
  const total = steps.reduce((sum, step) => sum + step.cost, 0);
  let reason = '';
  if (!steps.length) reason = 'Путь уже изучен.';
  else if (studies.length > knowledgeLimits.queued) reason = 'В очереди мало свободных мест для этого пути.';
  else if (!house.solo && studies.length + progress.learned.length > knowledgeLimits.studied)
    reason = 'Путь превышает лимит знаний на сезон.';
  else if (studies.length === queue.length && studies.every((key, index) => queue[index] === key))
    reason = 'Этот путь уже в очереди.';
  return { path, steps, total, shortfall: Math.max(0, total - house.accounts.knowledge), before, studies, reason };
}

export function queueKnowledgePath(house, kind) {
  const plan = knowledgePlan(house, kind);
  if (!plan) throw Error('Неизвестное знание.');
  if (plan.reason) throw Error(plan.reason);
  progressOf(house).studies = plan.studies;
}

export function queuedStudy(house) {
  const next = progressOf(house).studies?.[0];
  return next && knowledgeStatus(house, next).available ? learn(house, next) : null;
}

export function traditionStatus(house, kind) {
  const item = Object.hasOwn(traditions, kind) ? traditions[kind] : null;
  if (!item) return { reason: 'Неизвестная традиция.' };
  if (progressOf(house).traditions[item.slot]) return { reason: 'Традиция этого направления уже выбрана.' };
  if (!knows(house, item.after)) return { reason: 'Нужно знание «' + knowledge[item.after].label + '».' };
  if (house.accounts.influence < item.cost) return { reason: 'Недостаточно влияния.' };
  return { available: true };
}

export function enact(house, kind) {
  const status = traditionStatus(house, kind);
  if (!status.available) throw Error(status.reason);
  const item = traditions[kind];
  house.accounts.influence -= item.cost;
  progressOf(house).traditions[item.slot] = kind;
  return item.label;
}

export function nextTitle(house) {
  const order = Object.keys(titles);
  const key = order[order.indexOf(house.title) + 1];
  if (!key) return null;
  const title = titles[key];
  const progress = progressOf(house).practice;
  const paths = title.paths.map(([kind, target]) => ({ kind, target, count: progress[kind] || 0 }));
  return { key, ...title, paths, available: house.accounts.glory >= title.glory &&
    paths.some(({ count, target }) => count >= target) };
}

export function promoteRuler(house) {
  const next = nextTitle(house);
  if (!next?.available) throw Error('Требования к титулу ещё не выполнены.');
  house.title = next.key;
  return next.label;
}
