import { installHelp } from './hover-help.mjs';
import { col, row, valid } from './league-map.mjs';
import { buildings, jobs, materials, outposts, outpostProfiles, resourceSourceLabels, terrainWork } from './kingdom-economy.mjs';
import { buildingStorage, enemyOf, settlementTypes, visibleTo } from './kingdom-engine.mjs';
import { knowledge } from './kingdom-progress.mjs';
import { companyPaths, companies, formations } from './kingdom-war.mjs';
import { gods } from './kingdom-season.mjs';

const number = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const display = (amount) => number.format(amount);
const sign = (amount) => (amount > 0 ? '+' : '') + display(amount);
const hint = (name, ...lines) => ({ name, text: lines.filter(Boolean).join('\n') });
const landNames = { Grassland: 'Луга', Plains: 'Равнина', Forest: 'Лес', Hill: 'Холм', Mountain: 'Горы',
  Coast: 'Побережье', Ocean: 'Море', Desert: 'Пустошь' };
const deposits = { Iron: 'Железное месторождение', Stone: 'Каменная жила', Cattle: 'Скот', Sheep: 'Овцы',
  Wheat: 'Зерно', Fish: 'Рыба' };
const landRights = { influence: 'Зона влияния вашего поселения', owned: 'Владение вашего дома',
  foreign: 'Чужая земля', contested: 'Спорная земля', wild: 'Дикие земли', occupied: 'Оккупированная земля' };
const resourceUses = {
  provisions: 'Хозяйства и рыбацкие угодья пополняют запас. Провизию потребляют жители и дружины.',
  timber: 'Лесозаготовка пополняет запас. Древесина нужна для строек, дорог и набора войск.',
  stone: 'Каменоломни пополняют запас. Камень нужен для зданий, укреплений и дорог.',
  iron: 'Залежи и шахты дают железо. Оно нужно для набора войск и части строек.',
  silver: 'Городская торговля даёт серебро. Оно нужно для сделок, строительства и содержания наёмников.',
};
const layers = {
  standard: 'Показывает местность, поселения и известные объекты.',
  resources: 'Выделяет разведанные месторождения и железные шахты.',
  territory: 'Показывает границы, свои и чужие земли, спорные и оккупированные участки.',
  war: 'Выделяет свои дружины и обнаруженные чужие отряды.',
  supply: 'Показывает снабжение ваших дружин и сведения о снабжении видимых аванпостов.',
  trade: 'Отмечает караваны в доступной вам части карты.',
};
const controls = {
  'open-journal': 'Открывает журнал приказов, боя, строительства и торговли.',
  'open-help': 'Открывает справку по карте и управлению. На телефоне удерживайте объект для подсказки.',
  'open-settings': 'Открывает настройки учебных подсказок и режима игры.',
  'map-nav': 'Возвращает к карте. Клавиша M.',
  'kingdom-nav': 'Открывает сводку владений и состояние королевства. Клавиша C.',
  commerce: 'Открывает запасы, доходы, расходы, население и торговлю. Клавиша E.',
  'army-nav': 'Показывает дружины королевства и их приказы. Клавиша A.',
  'diplomacy-nav': 'Показывает контакты и действующие договоры. Клавиша D.',
  development: 'Открывает знания, традиции, титулы и сагу. Клавиша K.',
  pantheon: 'Открывает отношения с богами и доступные ритуалы. Клавиша G.',
  'more-nav': 'Показывает остальные разделы королевства.',
  'collapse-nav': 'Меняет ширину боковой навигации.',
  events: 'Открывает последние события королевства.',
  'zoom-in': 'Приближает карту. Клавиша +.',
  'zoom-out': 'Отдаляет карту. Клавиша −.',
  capital: 'Перемещает камеру к столице и открывает её карточку.',
  'return-unit': 'Возвращает камеру к последней выбранной дружине на её текущей позиции. Клавиша F.',
  'close-desk': 'Сворачивает карточку выбранного объекта.',
  'practice-dismiss': 'Скрывает учебную задачу. Её можно вернуть в настройках.',
  mini: 'Показывает область карты вокруг камеры. Север сверху. Нажмите на участок, чтобы перенести камеру.',
  season: 'Показывает текущий сезон и игровое время. Движение и хозяйство продолжаются автоматически.',
};
const orders = {
  march: 'Выберите гекс на карте и добавьте переход в очередь дружины.',
  'confirm-march': 'Добавляет показанный маршрут в очередь дружины.',
  attack: 'Выберите видимого противника, чтобы посмотреть прогноз боя и подтвердить атаку.',
  'confirm-attack': 'Ставит атаку на выбранную дружину в очередь.',
  'cancel-target': 'Закрывает выбор цели. Текущая очередь сохраняется.',
  'formation-panel': 'Открывает параметры дружины и выбор боевого строя.',
  fortify: 'Занимает оборонительную позицию. Пока дружина стоит, её мораль восстанавливается.',
  'edit-queue': 'Открывает добавление, отмену и изменение порядка действий дружины.',
  'move-order': 'Перемещает этот приказ на соседнюю позицию очереди.',
  'remove-order': 'Снимает этот приказ с очереди дружины.',
  'cancel-orders': 'Снимает все оставшиеся приказы с очереди дружины.',
  siege: 'Начинает осаду поселения. Дружина должна оставаться на позиции и получать снабжение.',
  expedition: 'Выберите свободный гекс на побережье для высадки и основания поселения.',
  occupy: 'Меняет контроль над аванпостом, на котором стоит дружина.',
  raid: 'Позволяет взять добычу на занятом вражеском аванпосте.',
  intercept: 'Перехватывает вражеский караван рядом с дружиной.',
  escort: 'Назначает или прекращает сопровождение каравана.',
  demobilize: 'Распускает дружину в её родном поселении.',
  'confirm-raze': 'Начинает подтверждение разборки оккупированного аванпоста.',
  'confirm-razing-city': 'Начинает подтверждение разрушения оккупированного поселения.',
  'repair-post': 'Восстанавливает повреждённый аванпост за ресурсы.',
  'plot-build': 'Показывает улучшения и сооружения, доступные на выбранном гексе.',
  'sacred-quest': 'Начинает испытание на священной земле, когда выполнены его условия.',
  'move-capital': 'Переносит столицу в это поселение за серебро и древесину.',
  'auto-scout-start': 'Разведчики заполняют пробелы у места старта и постепенно расширяют обзор во все стороны. При опасности они остановятся.',
  'auto-scout-stop': 'Снимает автоматический маршрут. Разведчики ждут ручного приказа.',
  war: 'Объявляет войну выбранному дому. Становятся доступны боевые действия.',
  'offer-truce': 'Отправляет выбранному дому предложение о перемирии.',
  'accept-truce': 'Подтверждает перемирие между домами.',
  'project-edit': 'Показывает доступные действия с заказом.',
  'project-move': 'Меняет положение заказа в очереди города.',
  'project-confirm': 'Показывает, какие материалы вернутся при отмене заказа.',
  'project-cancel': 'Снимает заказ с очереди на условиях, указанных выше.',
  'project-keep': 'Закрывает подтверждение и оставляет заказ в очереди.',
  'needed-building': 'Открывает строительство нужного здания в этом городе.',
  'needed-knowledge': 'Открывает нужное знание в дереве развития.',
  'event-location': 'Перемещает камеру к месту события.',
  'visit-events': 'Открывает события королевства после вашего прошлого визита.',
  'renounce-protection': 'Досрочно завершает защиту прибывшего клана. Другие кланы смогут атаковать вас.',
};
const taskTypes = {
  supply: 'Дружина пополнит снабжение в подходящем месте. Если это невозможно, очередь покажет причину.',
  fortify: orders.fortify,
  wait: 'Дружина займёт оборону и будет ждать нового приказа.',
};
const tradeActions = {
  buy: 'Купит указанный ресурс по цене предложения.',
  'buy-fair': 'Купит указанный ресурс у ярмарки один раз в игровой день.',
  'withdraw-offer': 'Снимает выставленное предложение.',
  'accept-deal': 'Принимает обмен. Караван отправится при выполнении условий.',
  'cancel-deal': 'Закрывает этот договор и прекращает следующие отправки.',
};
const projectEffects = {
  longhouse: 'Добавляет ' + buildings.longhouse.housing + ' мест для жителей и позволяет повысить уровень поселения.',
  well: 'Ускоряет рост населения.',
  palisade: 'Укрепляет поселение.',
  barracks: 'Открывает набор копейщиков и лучников.',
  hirdHall: 'Открывает набор берсерков.',
  stable: 'Открывает набор конных разведчиков.',
  smithy: 'Открывает набор топорников и щитоносцев.',
  market: 'Позволяет торговать и увеличивает доход городских торговцев.',
  shipyard: 'Открывает набор драккаров. Для спуска нужен берег или порт.',
  shrine: 'Открывает ритуалы и даёт благосклонность богов.',
  workshop: 'Добавляет 1 единицу работы в игровой час к строительной мощности поселения.',
  greatTemple: 'При завершении приносит ' + buildings.greatTemple.legend + ' славы и увеличивает доход благосклонности при действующем святилище.',
  royalMint: 'Увеличивает доход серебра в столице и приносит ' + buildings.royalMint.legend + ' славы при завершении.',
};

export function buildingEffect(kind, house) {
  const storage = buildingStorage(kind, house);
  if (!storage) return projectEffects[kind] ?? '';
  const amounts = Object.entries(storage).map(([key, amount]) => materials[key].toLowerCase() + ' +' + display(amount));
  return 'Увеличивает вместимость запасов. ' + amounts.join(' · ') + '.';
}
const postEffects = {
  fort: 'Поддерживает оборону и снабжение дружин.',
  harbor: 'Обеспечивает морскую торговлю и спуск кораблей.',
  camp: 'Поддерживает снабжение дружин.',
  shrine: 'Даёт благосклонность богов.',
};

export function outpostEffect(key) {
  const project = outposts[key];
  if (project?.yield) return 'Базовая добыча · ' + materials[project.material].toLowerCase() + ' ' + project.yield + ' / ч.';
  return project?.effect ?? postEffects[key] ?? '';
}

function companyHint(unit, context) {
  const { actor, world } = context;
  const name = unit.name || companies[unit.kind]?.label || 'Дружина';
  const count = unit.people == null ? '' : 'Численность: ' + unit.people + '.';
  if (unit.house === actor) return hint(name, count,
    'Снабжение: ' + unit.supply + '.', unit.orders?.length ? 'Приказов в очереди: ' + unit.orders.length + '.' : 'Дружина свободна.',
    'Нажмите на знамя, чтобы открыть приказы.');
  const relation = unit.hostile || enemyOf(world, actor, unit.house) ? 'Вражеская дружина.' : 'Чужая дружина.';
  return hint(name, relation, count, unit.pvpProtection);
}

export function kingdomMapHint(k, pick, context) {
  const { actor, chart, house, world, terrainAt, rightsAt } = context;
  if (!valid(k)) return hint('Карта', 'Выберите гекс, чтобы открыть его карточку. Стрелки перемещают выбор, + и − меняют масштаб.');
  const tile = chart.data.get(k);
  const position = col(k) + ' / ' + row(k);
  if (!tile?.v) return hint('Туман войны · ' + position, 'Отправьте разведчика, чтобы открыть местность.');
  const terrain = terrainAt(k);
  if (!terrain) return hint('Земля · ' + position, 'Сведения об участке карты обновляются.');
  // The training engine keeps the whole map in memory. Apply its live line of sight as well
  // as the region flag used by the shared world before looking up current objects.
  const visible = !tile.rememberedOnly && (world.seed === undefined || visibleTo(world, house, k));
  const city = world.cities[k];
  const post = world.outposts[k];
  const unitId = pick?.standard?.lead?.id;
  const unit = unitId && world.companies[unitId];
  if (unit && (unit.house === actor || visible)) return companyHint(unit, context);
  if (city && (city.house === actor || visible) && (pick?.city || !post)) {
    const type = settlementTypes[city.kind]?.label || 'Поселение';
    return hint(city.name || type, type + ' · ' + position,
      city.house === actor ? city.population + ' жителей. Заказов в очереди: ' + (city.queue?.length ?? 0) + '.' : 'Чужое поселение.',
      city.pvpProtection, 'Нажмите, чтобы открыть карточку поселения.');
  }
  if (post && (post.house === actor || visible)) {
    const project = outposts[post.kind];
    const ownLines = post.house === actor ? [
      post.supply == null ? '' : 'Снабжение: ' + post.supply + '%.',
      outpostProfiles[post.kind]?.[post.specialty]?.effect,
    ] : [];
    return hint(project?.label || 'Аванпост', position + ' · ' + (post.house === actor ? 'Ваш аванпост' : 'Чужой аванпост'),
      outpostEffect(post.kind), ...ownLines, post.pvpProtection, 'Нажмите, чтобы открыть карточку земли.');
  }
  if (tile.north) {
    const site = tile.north;
    const known = visible && site.visible !== false;
    return hint((site.name || 'Объект Севера') + ' · ' + position,
      known ? site.detail : 'Вне обзора. Верните разведчиков, чтобы обновить сведения.',
      deposits[terrain.resource] && ('На земле также есть ресурс · ' + deposits[terrain.resource] + '.'),
      'Нажмите на гекс, чтобы открыть карточку.');
  }
  const work = terrainWork(terrain.ground, terrain.resource);
  const project = work && outposts[work.project];
  return hint((deposits[terrain.resource] || landNames[terrain.ground] || 'Земля') + ' · ' + position,
    visible ? landRights[rightsAt(k)] : 'Разведанная местность вне текущего обзора.',
    project && ('Возможная добыча: ' + materials[project.material].toLowerCase() + ' ' + work.yield + ' / ч.'),
    project && ('Чтобы увеличить добычу, постройте улучшение «' + project.label + '» на доступной земле и выделите работников.'),
    terrain.sacred && ('Священное место · ' + (typeof terrain.sacred === 'string' ? terrain.sacred : 'откройте карточку земли.')));
}

function resourceHint(key, { forecast, house }) {
  if (!house || !forecast || !Object.hasOwn(materials, key)) return null;
  const production = forecast.production[key];
  const consumption = forecast.consumption[key];
  const sources = forecast.sources?.[key];
  const describe = (rows, format) => rows.filter(({ amount }) => Math.abs(amount) >= .005)
    .map(({ kind, amount }) => resourceSourceLabels[kind] + ' ' + format(amount)).join(' · ');
  const income = sources && describe(sources.income, sign);
  const expenses = sources && describe(sources.expenses, display);
  return hint(materials[key], 'Запас: ' + display(house.stock[key]) + ' / ' + display(forecast.capacity[key]) + '.',
    'За час: ' + sign(production - consumption) + ' · поступает ' + display(production) + ', расходуется ' + display(consumption) + '.',
    income && 'Доход: ' + income + '.', expenses && 'Расход: ' + expenses + '.',
    resourceUses[key]);
}

function projectHint(action, key, house) {
  if (action === 'recruit') {
    const unit = companies[key];
    if (!unit) return null;
    return hint(unit.label, unit.mercenary ? 'Наём на серебро. Дружина будет получать жалованье.' :
      'Для набора нужны свободные жители: ' + unit.people + '.',
    unit.building && ('Требуется здание «' + buildings[unit.building].label + '».'));
  }
  if (action === 'build' && buildings[key]) return hint(buildings[key].label, buildingEffect(key, house));
  if (action === 'develop' && outposts[key]) return hint(outposts[key].label, outpostEffect(key),
    outposts[key].job && ('Для добычи назначьте работника в разделе «' + jobs[outposts[key].job] + '».'));
  if (action === 'develop' && key === 'settlement')
    return hint('Поселение', 'Основывает владение на подходящей земле. У него появятся собственные работники и очередь строительства.');
  if (action === 'road') return hint('Дорога', 'Ускоряет перемещение и помогает снабжению. Переправы на маршруте могут потребовать мостов.');
  if (action === 'promote') return hint('Развитие поселения', 'Повышает уровень поселения и увеличивает его возможности.');
  return null;
}

function controlHint(element, context) {
  const { id, dataset: data } = element;
  const name = data.helpName || element.getAttribute('aria-label') || element.querySelector('strong, :scope > span:not([aria-hidden])')?.textContent ||
    element.textContent.trim();
  if (data.help) return hint(name, data.help);
  if (data.northEvent) return hint('Дела Севера', 'Показывает условия события, срок ответа и доступные решения.');
  if (data.north) return hint(name, {
    clan: 'Открывает сведения о правителе, интересах и отношениях с вашим кланом.',
    event: 'Показывает обстоятельства и возможные ответы. Для отправки понадобится подтверждение.',
    policy: 'Задаёт правило на время вашего отсутствия. Действует до следующего изменения.',
    site: 'Показывает возможные действия на этом гексе, их цену и результат.',
    tile: 'Показывает место на карте.',
    review: 'Откроет проверку условий. Пока вы не подтвердите ответ, ресурсы останутся у вас.',
    confirm: 'Отправляет решение в общий мир. Проверьте цену и возможные последствия.',
    back: 'Вернуться без отправки решения.',
  }[data.north]);
  if (data.material) return resourceHint(data.material, context);
  if (data.order) return projectHint(data.order, data.kind, context.house);
  if (data.layer) return hint(name, layers[data.layer]);
  if (data.job) return hint(jobs[data.job], data.delta === '-1' ? 'Освобождает одного жителя для другой работы или набора.' :
    'Назначает свободного жителя на эту работу.');
  if (data.ritual && gods[data.ritual]) return hint(gods[data.ritual].rite, gods[data.ritual].effect);
  if (data.action === 'formation' && formations[data.kind]) {
    const formation = formations[data.kind];
    return hint(formation.label, 'Атака ' + display(formation.attack * 100) + '%, защита ' + display(formation.defence * 100) + '%.',
      formation.knowledge && ('Требуется знание «' + knowledge[formation.knowledge].label + '».'));
  }
  if (data.action === 'company-path' && companyPaths[data.kind]) return hint(name, companyPaths[data.kind].detail);
  if (data.action === 'attack' && (element.disabled || element.getAttribute('aria-disabled') === 'true')) {
    const unit = context.currentUnit();
    return hint('Атака', unit?.orders?.length && context.attackTargets(unit).length
      ? 'Завершите или отмените текущие приказы дружины.'
      : 'В радиусе атаки нет видимого противника.');
  }
  if (data.progress && knowledge[data.kind]) return hint(knowledge[data.kind].label, knowledge[data.kind].unlock);
  if (data.market) return hint(name, tradeActions[data.market]);
  if (data.action === 'queue-task') return hint(name, taskTypes[data.kind]);
  if (data.size) return hint(name, {
    compact: 'Оставляет на карте больше места и показывает краткие сведения об объекте.',
    half: 'Показывает карточку с основными игровыми действиями.',
    full: 'Раскрывает подробности и очередь выбранного объекта.',
  }[data.size]);
  if (data.cityTab) return hint(name, {
    construction: 'Показывает здания и очередь строительства в поселении.',
    economy: 'Позволяет посмотреть и распределить работников.',
    army: 'Показывает доступные дружины и условия их набора.',
    automation: 'Настраивает автоматическое распределение работников, закупки и стройки.',
  }[data.cityTab]);
  if (data.locate !== undefined) return hint(name, 'Переносит камеру к этому объекту и открывает его карточку.');
  if (controls[id]) return hint(name || 'Игровое время', controls[id]);
  if (orders[data.action]) return hint(name, orders[data.action]);
  return null;
}

export function installKingdomHints(context) {
  const refresh = installHelp((element, point) => {
    const state = context();
    const time = info => state.world.solo && info ? { ...info,
      text:info.text.replaceAll('За час','За ход').replaceAll(' / ч.', ' / ход.').replaceAll('в игровой час', 'за ход')
        .replaceAll('за игровой час','за ход').replace('в игровой день','за ярмарку')
        .replace('в общий мир','в одиночной игре') } : info;
    if (state.disabled) return null;
    if (element.id === 'map') {
      if (state.targeting) return null;
      const bounds = element.getBoundingClientRect();
      const picked = point
        ? state.chart.pickAt(point.x - bounds.left, point.y - bounds.top)
        : { k: state.chart.focus };
      return time(kingdomMapHint(picked.k, picked, state));
    }
    const result = time(controlHint(element, state));
    const reason = element.dataset.helpReason || (element.disabled &&
      element.closest('.project-choice')?.querySelector(':scope > .description')?.textContent.trim());
    return reason ? hint(result?.name || element.textContent.trim(), result?.text, reason) : result;
  }, '#map,#mini,#season,[data-help-reason]', { hoverDelay: 550, focusDelay: 220, touchDelay: 650, focusVisible: true });

  document.getElementById('map').addEventListener('keydown', (event) => {
    if (event.key.startsWith('Arrow')) queueMicrotask(refresh);
  });
  return refresh;
}
