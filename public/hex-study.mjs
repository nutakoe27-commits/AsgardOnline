// Catalogue for solo schema 2 only. Dependencies reference canonical progress keys.
export const topics={
  granaries: {"label": "Хранение припасов", "key": "granaries", "level": 1, "path": "husbandry", "prior": [], "req": "Работающая ферма, двор или рыбная пристань", "effect": "Каждый амбар вмещает ещё 200 провизии."},
  waterPower: {"label": "Водяной привод", "key": "waterPower", "level": 2, "path": "husbandry", "prior": ["granaries"], "req": "2 хода производства еды", "effect": "Открывает водяные мельницы. Если их негде поставить, в амбаре можно назначить мельника. Сухой помол даёт по 1 провизии двум соседним фермам."},
  millGears: {"label": "Общие жернова", "key": "millGears", "level": 3, "path": "husbandry", "prior": ["waterPower"], "req": "3 хода работы любого помола", "effect": "Один мельник сможет обслуживать три фермы вместо двух. Действует и для сухого помола."},
  winterGrain: {"label": "Зимний запас", "key": "winterGrain", "level": 4, "path": "husbandry", "prior": ["waterPower"], "req": "пережить зиму с положительным остатком еды", "effect": "Амбар бережёт до 2 провизии у каждого из двух полей или дворов всю зиму."},
  sawFrame: {"label": "Продольный распил", "key": "sawFrame", "level": 1, "path": "craft", "prior": [], "req": "Добыть древесину 2 хода", "effect": "Открывает лесопилку. Пильщик помогает двум соседним лагерям."},
  smithcraft: {"label": "Кузнечное дело", "key": "smithcraft", "level": 2, "path": "craft", "prior": ["sawFrame"], "req": "работающая шахта или получение 10 железа торговлей", "effect": "Открывает кузницу. Кузнец увеличивает добычу соседних шахт и каменоломен."},
  masonry: {"label": "Каменная кладка", "key": "masonry", "level": 3, "path": "craft", "prior": ["sawFrame"], "req": "завершить две разные постройки после старта", "effect": "Каменные проекты получают +1 к работе. Радиус помощи мастерской вырастает до трёх гексов."},
  tools: {"label": "Сменный инструмент", "key": "tools", "level": 4, "path": "craft", "prior": ["smithcraft", "masonry"], "req": "3 хода работающей кузницы либо мастерской", "effect": "Кузнец и пильщик обслуживают по три соседних промысла вместо двух."},
  logistics: {"label": "Купеческое дело", "key": "logistics", "level": 1, "path": "commerce", "prior": [], "req": "Доступно сразу", "effect": "Открывает рынок для торговли с кланами Севера."},
  treaties: {"label": "Торговые договоры", "key": "treaties", "level": 2, "path": "commerce", "prior": ["logistics"], "req": "завершённый рынок", "effect": "Можно заключать постоянные договоры. Великому ярлу доступен монетный двор."},
  stalls: {"label": "Торговые ряды", "key": "stalls", "level": 3, "path": "commerce", "prior": ["logistics"], "req": "две выполненные сделки на разных ходах", "effect": "Каждый рынок даёт четвёртое место торговцу."},
  ledgers: {"label": "Учёт поставок", "key": "ledgers", "level": 4, "path": "commerce", "prior": ["treaties"], "req": "одна выполненная договорная поставка либо три рыночных покупки в разные ходы", "effect": "Резерв казначейства вырастает с 300 до 500 серебра. Торговый пост рядом со складом приносит ещё 1 серебро за ход."},
  assembly: {"label": "Тинг", "key": "assembly", "level": 1, "path": "government", "prior": [], "req": "Доступно сразу", "effect": "Открывает политические традиции и культ. Колодец может обслуживать четыре дома."},
  stewardship: {"label": "Наместники", "key": "stewardship", "level": 2, "path": "government", "prior": ["assembly"], "req": "второе поселение либо 24 жителя столицы", "effect": "Административная ёмкость королевства вырастает на 4."},
  homesteads: {"label": "Общинный двор", "key": "homesteads", "level": 3, "path": "government", "prior": ["assembly"], "req": "один обслуживаемый колодцем дом", "effect": "Дома у действующего колодца вмещают ещё по два жителя."},
  mentoring: {"label": "Наставничество", "key": "mentoring", "level": 4, "path": "government", "prior": ["stewardship", "homesteads"], "req": "3 хода работы наставника", "effect": "Дом знаний сможет выбирать профиль по постройкам в двух гексах от него."},
  shieldWall: {"label": "Стена щитов", "key": "shieldWall", "level": 1, "path": "warfare", "prior": [], "req": "Разведать 5 новых гексов либо завершить набор пехоты", "effect": "Открывает строй щитов. В городе с казармами первый набор пехоты за год требует на 1 работу меньше."},
  fortification: {"label": "Пограничные укрепления", "key": "fortification", "level": 2, "path": "warfare", "prior": ["shieldWall"], "req": "построить частокол либо башню", "effect": "Открывает форт. Радиус форта снабжения вырастает с трёх до четырёх гексов."},
  wagons: {"label": "Обозы", "key": "wagons", "level": 3, "path": "warfare", "prior": ["shieldWall"], "req": "пополнение снабжения либо действующий лагерь", "effect": "Военный лагерь снабжает дружины в радиусе трёх гексов."},
  garrison: {"label": "Смена караула", "key": "garrison", "level": 4, "path": "warfare", "prior": ["fortification", "wagons"], "req": "3 хода исправного форта, частокола или башни", "effect": "Дозор башни видит на пять гексов. Конюшня снабжает конницу в радиусе трёх."},
  navigation: {"label": "Навигация", "key": "navigation", "level": 1, "path": "sailing", "prior": [], "req": "Открыть 5 новых гексов либо построить торговый пост", "effect": "Открывает верфь и морской порт. Для спуска корабля нужен выход к воде."},
  voyages: {"label": "Дальние экспедиции", "key": "voyages", "level": 2, "path": "sailing", "prior": ["navigation"], "req": "порт или выполненный торговый договор", "effect": "Открывает морские экспедиции. Первый корабль города за год требует на 1 работу меньше."},
  fisheries: {"label": "Северный промысел", "key": "fisheries", "level": 3, "path": "sailing", "prior": ["navigation"], "req": "2 хода добычи еды", "effect": "Пристань приносит 6 провизии. Скотные дворы зимой сохраняют не менее 90% добычи."},
  seaStorage: {"label": "Береговые склады", "key": "seaStorage", "level": 4, "path": "sailing", "prior": ["voyages", "fisheries"], "req": "один действующий склад", "effect": "Склад у порта, пристани или торгового поста вмещает ещё 150 провизии."},
};

import {knows, commemorate} from './kingdom-progress.mjs';
import {districts,available} from './hex-town.mjs';
export function academy(h){
  h.research={practice:{},nodes:{},counts:{},achieved:{},pending:{},surveyed:h.surveyed,locations:{}};
}
export function faculty(w,h,ledger=districts(w,h)){
  const towns=Object.values(ledger);
  const mentors=towns.reduce((sum,x)=>sum+x.mentors,0);
  const rows=towns.flatMap(t=>t.rows);
  const scholars=Object.keys(ledger).filter(k=>!w.cities[k].occupiedBy&&h.heroes?.[w.cities[k].governor]?.specialty==='lore').length;
  const base=Number(!w.cities[h.capital]?.occupiedBy&&w.cities[h.capital]?.house===h.id);
  return {base,scholars,mentors,rate:base+mentors+scholars,
    profiles:rows.filter(r=>r.profile&&r.assigned&&r.healthy).map(r=>r.profile),rows};
}
function conditions(w,h,f){
  const r=h.research, n=r.counts, rows=f.rows.filter(t=>t.healthy);
  const ready=(...types)=>rows.some(t=>types.includes(t.kind)&&(!t.job||t.assigned));
  const built=(...types)=>rows.some(t=>types.includes(t.kind));
  const explored=h.surveyed-r.surveyed>=5;
  return {
    granaries:ready('farm','pasture','fishery'),waterPower:n.harvest>=2,millGears:n.mill>=3,winterGrain:n.winter,
    sawFrame:n.timber>=2,smithcraft:ready('mine')||n.iron>=10,masonry:Object.keys(r.locations).length>=2,tools:n.work>=3,
    logistics:true,treaties:built('market'),stalls:n.deals>=2,ledgers:n.delivery||n.purchases>=3,
    assembly:true,stewardship:rows.filter(t=>t.kind==='townHall').length>1||w.cities[h.capital]?.population>=24,
    homesteads:rows.some(t=>t.kind==='well'&&t.links.length),mentoring:n.lessons>=3,
    shieldWall:explored||n.foot,fortification:built('palisade','watchtower'),wagons:n.resupply||built('camp'),garrison:n.guard>=3,
    navigation:explored||built('tradePost'),voyages:built('harbor')||n.delivery,fisheries:n.harvest>=2,seaStorage:built('storehouse')
  };
}
export function studyView(w,h,f=faculty(w,h)){
  const r=h.research, {studies,learned}=h.progress, valid=conditions(w,h,f);
  const entries={};
  for(const item of Object.values(topics)){
    const {key,path,level,prior}=item,node=r.nodes[key]||{},pos=studies.indexOf(key);
    const number=learned.includes(key)?learned.indexOf(key)+1:learned.length+1+Math.max(0,pos);
    const extra=3*Math.max(0,number-8),price=[0,5,12,16,28][level]+extra;
    const discount=node.discount??Math.min(Math.floor(price*.4),r.practice[path]||0);
    const left=knows(h,key)?0:Math.max(0,price-discount-(node.paid||0));
    const boost=Number(f.profiles.includes(path));
    const prereq=!node.legacy&&prior.length&&!prior.some(p=>knows(h,p));
    const practical=!valid[key]&&!node.waived;
    const reason=knows(h,key)?'':prereq?'Сначала '+prior.map(k=>topics[k].label).join(' или '):practical?item.req:'';
    const eta=Math.max(Math.ceil(left/(5+boost)),Math.ceil((left-h.accounts.knowledge)/(f.rate+boost)));
    entries[key]={price,discount,boost,left,reason,extra,delta:extra-(node.extra??extra),eta:Number.isFinite(eta)?eta:null,
      paid:node.paid||0,master:!!(!prereq&&practical&&key!=='winterGrain'),lessons:node.lessons||0};
  }
  const {rows,...staff}=f;
  return {entries,...staff};
}
export function studyOrder(w,h,o){
  const r=h.research,k=o.kind,list=h.progress.studies;
  if(o.action==='boost'){
    const p=w.outposts[o.k]||w.cities[o.k];
    if(!Number.isInteger(o.k)||p?.house!==h.id||!available(p)||w.outposts[o.k]&&!['farm','pasture','mine','quarry','logging','tradePost','fishery'].includes(p.kind)||
      !Object.keys(topics).every(t=>knows(h,t))||r.boost&&r.boost.until>w.tick||h.accounts.knowledge<25)
      throw Error('Нужны 24 знания, свободный режим, действующий объект и 25 очков.');
    h.accounts.knowledge-=25;r.boost={k:o.k,start:w.tick+3,until:w.tick+15};return;
  }
  if(typeof k!=='string'||!Object.hasOwn(topics,k)||knows(h,k))throw Error('Выберите неизученное знание.');
  const i=list.indexOf(k);
  if(o.action==='cancel-study'){
    if(i<0)throw Error('Тема уже снята.');
    list.splice(i,1);if(r.master===k)delete r.master;
    return;
  }
  const master=o.action==='master-study',first=master||o.action==='learn';
  const entry=studyView(w,h).entries[k];
  if(master&&!entry.master)throw Error('Опыт мастера здесь неприменим.');
  if(!master&&(first||!list.length)&&entry.reason)throw Error(entry.reason);
  if(i<0&&list.length>=5)throw Error('В плане пять тем.');
  if(i>=0&&!first)throw Error('Уже в плане.');
  if(i>=0)list.splice(i,1);
  if(first){list.unshift(k);if(master)r.master=k;else delete r.master;}
  else list.push(k);
}
export function advanceStudy(w,h,f,notify){
  const r=h.research,key=h.progress.studies[0];
  h.accounts.knowledge+=f.rate;
  if(!key)return;
  const entry=studyView(w,h,f).entries[key],item=topics[key];
  const node=r.nodes[key]??={paid:0};
  if(entry.reason){
    if(r.master===key&&entry.master&&f.mentors){
      node.lessons=Math.min(6,(node.lessons||0)+1);
      if(node.lessons===6&&h.accounts.knowledge>=5){h.accounts.knowledge-=5;node.waived=true;delete r.master;}
    }
    return;
  }
  const paid=Math.min(Math.max(0,entry.left-entry.boost),h.accounts.knowledge,5);
  if(!paid&&!entry.boost)return;
  if(node.discount==null){
    node.discount=entry.discount;
    r.practice[item.path]=(r.practice[item.path]||0)-entry.discount;
  }
  node.extra=entry.extra;
  h.accounts.knowledge-=paid;node.paid+=paid+entry.boost;
  if(node.paid+node.discount<entry.price)return;
  h.progress.learned.push(key);h.progress.studies.shift();
  if(r.master===key)delete r.master;
  r.last={tick:w.tick+1,key};
  const text='Изучено «'+item.label+'». '+item.effect;
  notify(w,h,'progress',text,h.capital);commemorate(h,w.tick,'planned-knowledge-'+key,text,0,h.capital);
}
export function recordResult(h,what,amount=1){
  if(h.research)h.research.pending[what]=(h.research.pending[what]||0)+amount;
}
export function collectPractice(w,h,staff,accepted){
  const r=h.research,n=r.counts,p=r.pending;
  const any=(...kinds)=>staff.rows.some(t=>kinds.includes(t.kind)&&t.assigned&&t.yield>0&&accepted[t.material]>0);
  const works=staff.rows.filter(t=>t.healthy&&t.assigned&&!t.reason);
  const food=any('farm','fishery','pasture'), newLand=h.surveyed>(r.previous??r.surveyed);
  r.previous=h.surveyed;
  const results={
    harvest:food, mill:works.some(t=>['waterMill','granary'].includes(t.kind)&&t.links.some(l=>l.bonus)),
    work:works.some(t=>['workshop','smithy'].includes(t.kind)), guard:staff.rows.some(t=>t.healthy&&['fort','palisade','watchtower'].includes(t.kind)),
    timber:staff.rows.some(t=>t.material==='timber'&&t.yield&&accepted.timber>0),
    lessons:staff.mentors>0,deals:p.deal,purchases:p.buy,delivery:p.delivery,foot:p.foot,resupply:p.resupply
  };
  for(const [k,done] of Object.entries(results))if(done)n[k]=(n[k]||0)+1;
  if(p.iron)n.iron=(n.iron||0)+p.iron;
  const earned={
    husbandry:food,craft:p.built||any('logging','quarry','mine'),commerce:p.deal||p.delivery,government:p.growth||p.treaty,
    warfare:p.fight||p.resupply||p.recruit,sailing:newLand||any('fishery')||p.sea
  };
  for(const [path,done] of Object.entries(earned))if(done)r.practice[path]=Math.min(12,(r.practice[path]||0)+1);
  r.pending={};
}

