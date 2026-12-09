import { HOUR, col, row, tile, distance } from './league-map.mjs';
import { advanceLeague } from './league-engine.mjs';
import { rules } from './season-rules.mjs';

// Only observations live in the story record. Every material milestone comes from
// the same world that processes orders, arrivals, harvests and the season score.
export function fjordState(w, story) {
  const house = w.houses[w.members.practice - 1];
  const city = w.cities[house.home], troops = house.units.map(id => w.units[id]);
  const scout = troops.find(u => u.type === 'Scout'), guard = troops.find(u => u.type === 'Warrior');
  const ridge = tile(col(house.home)+3,row(house.home)+1), mine = ridge+2;
  const pottery = house.tech.includes('Pottery'), granary = city?.buildings.includes('Granary');
  const raid = Object.values(w.raiders).find(band => band.goal === city?.k);
  const holding = w.villages?.[mine]?.owner === house.seat;
  let step;
  if (story.free) step = 'free';
  else if (!story.shore) step = 'shore';
  else if (!city) step = 'found';
  else if (!scout) step = 'outfit';
  else if (scout.k !== ridge && !scout.due) step = 'scout';
  else if (!pottery && house.target !== 'Pottery') step = 'study';
  else if (city.focus !== 'production') step = 'labor';
  else if (!pottery) step = 'waitStudy';
  else if (!granary && !city.queue.includes('Granary')) step = 'build';
  else if (!house.seen[mine]) step = 'waitScout';
  else if (!story.report) step = 'report';
  else if (!holding) step = guard?.due ? 'waitGuard' : 'occupy';
  else if (guard.k !== city.k) step = guard.due ? 'waitHome' : 'returnHome';
  else if (!guard.fort && !guard.pursuers?.length && !guard.xp) step = 'fort';
  else if (!granary || !house.villagePoints) step = 'harvest';
  else if (guard.pursuers?.length) step = 'battle';
  else if (raid && distance(raid.k,city.k) <= 2 && !story.alarm) step = 'alarm';
  else if (!guard.xp || raid) step = story.alarm ? 'approach' : 'waitRaid';
  else if (!story.standings) step = 'ranking';
  else step = 'home';
  return {step,house,city,guard,scout,raid,settler:troops.find(u => u.type === 'Settler'),ridge,mine,granary};
}

export function acceptsStoryOrder(s, o) {
  switch (s.step) {
    case 'found': return o.action === 'found' && o.id === s.settler?.id;
    case 'outfit': return o.action === 'outfit' && o.id === s.city.k && o.name === 'Scout';
    case 'scout': return o.action === 'move' && o.id === s.scout.id && o.k === s.ridge;
    case 'study': return ['research','researchPlan'].includes(o.action) && o.name === 'Pottery';
    case 'labor': return o.action === 'focus' && o.id === s.city.k && o.name === 'production';
    case 'build': return o.action === 'queue' && o.id === s.city.k && o.name === 'Granary';
    case 'occupy': return o.action === 'move' && o.id === s.guard.id && o.k === s.mine;
    case 'returnHome': return o.action === 'move' && o.id === s.guard.id && o.k === s.city.k;
    case 'fort': return o.action === 'fort' && o.id === s.guard.id;
    case 'free': return true;
    default: return false;
  }
}

// Let concurrent orders run at normal practice speed. Stop at the event that
// finishes the last outstanding objective so time spent reading cannot sink the run.
export function advanceFjord(w,story,until,waitFor) {
  until = Math.min(until,w.end);
  while (w.now < until && w.events.length) {
    const s = fjordState(w,story);
    if (waitFor && s.step !== waitFor) break;
    if (s.step === 'alarm') break;
    if (!(s.step === 'waitRaid' || s.step === 'approach' || s.step === 'battle' || s.scout?.due || s.guard?.due || s.house.target || s.city?.queue.length ||
        (s.house.villages?.length && !s.house.villagePoints))) break;
    advanceLeague(w, Math.min(until,w.events[0].at));
  }
}
export const waitSteps = new Set(['waitStudy','waitScout','waitGuard','waitHome','harvest','waitRaid','approach','battle']);
export const waitLimit = 24 * HOUR;

const phaseNames = {
  shore:'Берег для будущей столицы', found:'Берег для будущей столицы', outfit:'Что лежит за холмами?',
  scout:'Что лежит за холмами?', study:'Хлеб для поселения', labor:'Хлеб для поселения',
  waitStudy:'Хлеб для поселения', build:'Хлеб для поселения', waitScout:'Вести с востока',
  report:'Вести с востока', occupy:'Дружина идёт к руднику', waitGuard:'Дружина идёт к руднику',
  returnHome:'Дозор возвращается', waitHome:'Дозор возвращается', fort:'Стража у ворот', harvest:'Первый урожай',
  waitRaid:'Ночная стража', alarm:'Набег на гавань', approach:'Набег на гавань', battle:'Бой у ворот', ranking:'Цена владений', home:'Гавань выстояла'
};
export function storyInstruction(s, ui) {
  const {step,house,city,guard,scout,settler} = s;
  const {view,unit,selected,inspect,target,preview,visible} = ui;
  const card = (selector,text,options={}) => ({selector,text,title:phaseNames[step],...options});
  const land = (k,text,actor) => card('#guide-land',text,{k,actor});
  const action = (label,text) => card('#guide-action',text,{label});
  const button = (act,name) => '[data-act="'+act+'"]'+(name ? '[data-args*="'+name+'"]' : '');
  const expected = {found:'found',outfit:'outfit',study:'science',labor:'city',build:'production',home:'ranking'}[step];
  if (view && view !== expected) return card('#close','Приказ принят. Закрой окно, чтобы вернуться к происходящему на карте.');
  switch (step) {
    case 'shore':
      return land(house.home+1,'Драккар доставил поселенца и воина. Им нужны хлеб для города и железо для дружины. Осмотри отмеченный берег рядом с местом высадки.');
    case 'found':
      if (view) return card(button('confirmFound'),'Дай столице имя и нажми «Заложить город». Здесь останутся жители, постройки и всё, что ты создашь в этом походе.');
      if (unit === settler.id && !inspect) return card(button('found'),'Поселенец выбран. Нажми «Основать город», чтобы заложить гавань.');
      return land(settler.k,'Берег осмотрен. Выбери поселенца под стрелкой. Воин, который стоит рядом, останется охранять высадку.',settler.id);
    case 'outfit':
      if (view) return card(button('order','Scout'),'Город «'+city.name+'» может снарядить одну экспедицию. Выбери разведчика: он откроет земли за границей города.');
      return action('Снарядить экспедицию','Город '+city.name+' основан. С восточного склона видно дорогу в долину. Снаряди разведчика в столице.');
    case 'scout':
    case 'occupy':
    case 'returnHome': {
      const returning = step === 'returnHome';
      const scouting = step === 'scout', actor = scouting ? scout : guard, goal = scouting ? s.ridge : returning ? city.k : s.mine;
      if (unit !== actor.id || inspect) {
        if (scouting) return land(actor.k,'Выбери разведчика, чтобы отправить его на восточный склон.',actor.id);
        if (returning) return land(guard.k,'У рудника уже поднят твой стяг. Выбери воина: он нужен у городских ворот.',guard.id);
        const roster = `[data-act="rosterPick"].own[data-args='${JSON.stringify({id:actor.id,side:"own"})}']`;
        if (visible(roster)) return card(roster,'Выбери воина в дружине. Камера покажет его у столицы. Разведчик останется на наблюдательном посту.');
        if (visible('#army-toggle') && !visible('#army-drawer')) return card('#army-toggle','Рудник открыт. Нужен воин, чтобы занять посёлок. Открой «Дружину» — там можно найти отряд, даже когда он за краем карты.');
        return land(actor.k,'Выбери воина у столицы. Он займёт рудник, который нашёл разведчик.',actor.id);
      }
      if (!target) {
        const path = '[data-act="target"][data-args*=\'"move"\']:not([data-args*="combatOnly"])';
        const instruction = returning ? 'Рудник под твоим стягом. Теперь столице нужна защита от налёта. Нажми «Проложить маршрут», чтобы отозвать дружину к воротам.' :
          'Нажми «Проложить маршрут». Затем укажешь, куда пойдёт '+(scouting?'разведчик.':'воин.');
        return visible(path) ? card(path,instruction) :
          card(button('more'),'Раскрой приказы отряда, чтобы проложить маршрут.');
      }
      if (!preview) return land(goal,scouting?'Укажи отмеченный склон к востоку от столицы. Оттуда разведчик увидит рудник.':returning ? 'Укажи свою столицу. Рудник останется за домом после ухода воина. У ворот дружина встретит налёт из ближайшего лагеря.' : 'Укажи рудничный посёлок, который открыл разведчик. Воин займёт его по прибытии.');
      return card(button('confirmTarget'),'Проверь путь и время внизу карты. Подтверди отправку. Пока отряд идёт, город продолжает работать.');
    }
    case 'study':
      if (!view) return card('#research-open','Разведчик получил маршрут. Чтобы кормить растущий город, нужен амбар. Открой исследования: сначала жители должны освоить гончарное дело.');
      return ui.technology === 'Pottery' ? card('.science-plan-action '+button('order','Pottery'),'Закажи исследование. Столица собирает науку каждый игровой час.') :
        card(button('techPick','Pottery'),'Выбери «Гончарное дело». В карточке открытия показан доступ к амбару.');
    case 'labor':
      if (!view && (selected !== city.k || unit != null || inspect)) return land(city.k,'Исследование заказано. Вернись в '+city.name+', чтобы подготовить жителей к стройке.','city');
      if (!view) return card(button('city'),'Открой «Управлять городом», чтобы распределить работу его жителей.');
      return visible('.city-stats '+button('order','production')) ? card('.city-stats '+button('order','production'),'Выбери молотки. Горожане начнут обрабатывать земли с высокой выработкой для стройки.') :
        card('.city-mobile-tabs '+button('cityTab','stats'),'Открой «Горожане», чтобы указать, что сейчас важнее для города.');
    case 'waitStudy': return action('Дождаться открытия','Для открытия нужно '+rules.tech.Pottery.cost+' науки. Сейчас у дома '+Math.floor(house.science)+'. Можно осмотреть карту или промотать время до открытия.');
    case 'build':
      if (!view) return card('#projects-toggle','Гончарное дело изучено. Теперь в городе '+city.name+' можно построить амбар. Открой «Строить».');
      if (ui.project === 'Granary') return card('.build-estimate '+button('order','Granary'),'Добавь амбар в очередь. Жители будут вкладывать в него производство, пока дружина занимается рудником.');
      return card(button('projectPick','Granary'),'Выбери «Амбар» в каталоге зданий. Он увеличит поступление пищи в этот город.');
    case 'waitScout': return action('Дождаться разведчика','Амбар строится. Разведчик ещё в пути. Можно промотать время до его донесения.');
    case 'report': return land(s.mine,'Разведчик открыл рудничный посёлок. Осмотри его под стрелкой. За владение он даст железо, а за каждый полный час удержания — очко.');
    case 'waitGuard': return action('Дождаться дружины','Воин идёт к руднику. Его путь виден на карте. Можно дождаться прибытия сейчас.');
    case 'waitHome': return action('Дождаться возвращения','Воин возвращается в гавань. Рудник продолжает приносить очки, пока им владеет дом.');
    case 'fort':
      if (unit !== guard.id || inspect) return land(guard.k,'Дружина вернулась. Выбери воина в столице — ему предстоит держать оборону.',guard.id);
      return visible(button('order','fort')) ? card(button('order','fort'),'Нажми «Укрепиться и лечиться». Воин будет защищать городские ворота и получит преимущество в обороне.') :
        card(button('more'),'Воин у ворот. Раскрой остальные приказы, чтобы укрепить оборону.');
    case 'harvest': return action('Дождаться сбора',s.granary ? 'Амбар готов. Удержи рудник до первого начисления очка. Можно промотать ожидание.' :
      'Воин охраняет гавань. На амбар собрано '+Math.floor(city.prod)+' из '+rules.buildings.Granary.cost+' производства. Дождись конца стройки и первого очка за посёлок.');
    case 'waitRaid': return action('Дождаться дозорных','Амбар готов, рудник работает. В конце первых игровых суток от ближайшего лагеря выйдут налётчики. Гарнизон уже на месте. Дождись, когда дозор увидит врага.');
    case 'alarm': return land(s.raid.k,'Дозор заметил налётчиков возле столицы. Нажми на отмеченный вражеский отряд. Гарнизон встретит его у ворот.');
    case 'approach': return action('Дождаться столкновения','Враг идёт к городу. Укреплённый воин вступит в бой, как только противник подойдёт вплотную.');
    case 'battle': return action('Дождаться исхода','У ворот идёт бой. Здоровье воина — '+guard.hp+' из 100. Удары повторяются сами. Можно наблюдать за боем или дождаться исхода.');
    case 'ranking': return card('#ranking','Налёт отражён. В городе «'+city.name+'» готов амбар. Рудник даёт железо. Очки за удержание: '+house.villagePoints+'. Открой рейтинг с короной и посмотри общий счёт своего дома.');
    case 'home': return action('Продолжить самостоятельно','У дома есть столица '+city.name+', амбар и рудник. Дружина отбила первый набег. Дальше ты решаешь, кого нанять и куда расширяться. Все твои владения останутся на этой карте.');
  }
}
