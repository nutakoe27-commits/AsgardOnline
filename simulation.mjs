import {WIDTH,HEIGHT,hexDistance,SCOUT_COST,RALLY_RANGE,SCOUT_RANGE,wallBonus,defensePower,settlements,travel,price,recruit,income,district,plotCount,BUILDINGS,FOUND_COST,IMPROVE_COST} from './public/terrain.mjs';
export const BOT='wolves';
export function region(w,x,y) {
  const key=x+','+y;
  if(!w.regions[key]) w.regions[key]=settlements(x,y,w.seed);
  return w.regions[key];
}
export const allCities=w=>Object.values(w.regions).flat();
export function record(w,text,kind='flag') {
  w.log.unshift({time:w.time,text,kind});
  if(w.log.length>80) w.log.pop();
}
export function world(now=Date.now()) {
  const w={version:2,seed:998,time:now,regions:{},players:{[BOT]:{name:'Клан Волка',silver:75}},marches:[],log:[],nextBot:now+55000,nextMarch:1};
  Object.assign(region(w,0,0)[6],{owner:BOT,troops:95});
  return w;
}
// Existing sites keep their identities, garrisons, owners, levels and pending arrivals.
export function loadWorld(saved) {
  if (saved.version === 2) return saved;
  if (saved.version !== undefined) throw Error('Неизвестная версия сохранения.');
  for (const sites of Object.values(saved.regions)) {
    const {rx, ry} = sites[0];
    for (const site of sites) site.kind = 'city';
    sites.push(...settlements(rx,ry,saved.seed).filter(s=>s.kind==='village'));
  }
  saved.version = 2;
  return saved;
}

export function foundVillage(w, owner, cityId, slot) {
  const city = allCities(w).find(c=>c.id===cityId);
  if (city?.kind !== 'city' || city.owner !== owner) throw Error('Строить можно только вокруг своего города.');
  if (!Number.isInteger(slot) || slot < 0 || slot >= plotCount(city.level)) throw Error('Участок ещё не открыт.');
  const plot = district(city,slot);
  const sites = region(w,city.rx,city.ry);
  if (sites.some(c=>c.x===plot.x && c.y===plot.y)) throw Error('Участок занят.');
  if (w.players[owner].silver < FOUND_COST) throw Error('Недостаточно серебра.');
  const names = ['Сосновый двор','Берёзовый двор','Речной двор','Ясеневый двор','Каменный двор','Ольховый двор'];
  const village = {...plot,rx:city.rx,ry:city.ry,kind:'village',parent:city.id,name:names[slot],
    owner,level:1,troops:0};
  w.players[owner].silver -= FOUND_COST;
  sites.push(village);
  record(w,'У города '+city.name+' основано поселение «'+village.name+'».','upgrade');
  return village;
}

export function improveVillage(w,owner,id,type) {
  const v=allCities(w).find(c=>c.id===id);
  if (v?.kind!=='village' || v.owner!==owner) throw Error('Выберите своё поселение.');
  if (typeof type!=='string' || !Object.hasOwn(BUILDINGS,type) || v.building) throw Error('Это улучшение недоступно.');
  if (w.players[owner].silver<IMPROVE_COST) throw Error('Недостаточно серебра.');
  w.players[owner].silver-=IMPROVE_COST;
  v.building=type;
  record(w,v.name+' строит '+BUILDINGS[type].name+'.','upgrade');
}

// Percentages add across the current owner's villages. Recalculate at every ownership change.
function bonuses(sites) {
  const totals = new Map();
  for (const site of sites) {
    if (!site.owner) continue;
    if (!totals.has(site.owner)) totals.set(site.owner,{market:0,camp:0});
    if (site.building) totals.get(site.owner)[site.building] += site.level * 10;
  }
  return totals;
}

export function scoutCity(w,owner,id) {
  const sites=allCities(w),city=sites.find(c=>c.id===id),house=w.players[owner];
  if(!city?.owner || city.owner===owner) throw Error('Выберите владение соперника.');
  if(!sites.some(c=>c.owner===owner && hexDistance(c,city)<=SCOUT_RANGE)) throw Error('Ворон летает на 128 переходов от ваших владений.');
  if(house.silver<SCOUT_COST)throw Error('Для разведки нужно 4 серебра.');
  house.silver-=SCOUT_COST;
  house.intel??={};
  house.intel[id]={time:w.time,owner:city.owner,reign:city.reign??0,troops:Math.floor(city.troops),level:city.level};
}
export function regroup(w,owner,id,percent){
  if(!Number.isInteger(percent)||percent<1||percent>100)throw Error('Укажите долю гарнизонов.');
  const sites=allCities(w), city=sites.find(c=>c.id===id);
  if(city?.owner!==owner)throw Error('Собирать дружины можно в своём владении.');
  const sources=sites.filter(c=>c.owner===owner && c.id!==id && hexDistance(c,city)<=RALLY_RANGE && Math.floor(Math.floor(c.troops)*percent/100)>0);
  if(!sources.length)throw Error('Поблизости нет дружин для сбора.');
  for(const c of sources)send(w,owner,c.id,id,percent);
}
export function train(w,owner,skill){
  const p=w.players[owner];
  if(!['trade','levy'].includes(skill) || !(p.points>0))throw Error('Для изучения нужен знак славы.');
  p.skills??={};
  p.skills[skill]=(p.skills[skill]??0)+1;
  p.points--;
}
function rates(site,bonus,house) {
  if (!site.owner) return {incomeRate:0,recruitRate:0};
  const village = site.kind==='village';
  return {
    incomeRate:(village?2:income(site.level))*(100+bonus.market+5*(house?.skills?.trade??0))/100,
    recruitRate:(village?1:recruit(site.level))*(100+bonus.camp+5*(house?.skills?.levy??0))/100
  };
}
export function settle(w,id,name) {
  const towns=allCities(w);
  if(towns.some(c=>c.owner===id)||w.marches.some(m=>m.owner===id)) throw Error('У вас уже есть владения или дружина в пути.');
  let site=towns.find(c=>c.kind==='city' && !c.owner && w.marches.every(m=>m.to!==c.id));
  if(!site) {
    let x=1;
    while(w.regions[x+',0']) x++;
    site=region(w,x,0)[0];
  }
  w.players[id]={...w.players[id],name,silver:80};
  Object.assign(site,{owner:id,troops:120,level:1});
  record(w,name+' поднимает знамя над городом '+site.name+'.');
  return site;
}
export function send(w,owner,from,to,percent,discovered=[]) {
  const towns=allCities(w), a=towns.find(c=>c.id===from), b=towns.find(c=>c.id===to)??discovered.find(c=>c.id===to);
  if(!a||!b||a===b||a.owner!==owner) throw Error('Выберите своё поселение и другую цель.');
  if(!Number.isInteger(percent)||percent<1||percent>100) throw Error('Выберите долю гарнизона от 1 до 100%.');
  const count=Math.floor(Math.floor(a.troops)*percent/100);
  if(count<1) throw Error('Для похода нужен хотя бы один воин.');
  a.troops-=count;
  w.marches.push({id:w.nextMarch++,owner,from,to,count,depart:w.time,arrive:w.time+travel(a,b,count)*1000,ax:a.x,ay:a.y,bx:b.x,by:b.y,target:b.name});
  record(w,'Из '+a.name+' в '+b.name+' выступила дружина ('+count+').','march');
}
export function upgrade(w,owner,id) {
  const c=allCities(w).find(t=>t.id===id);
  if(!c||c.owner!==owner) throw Error('Улучшать можно только своё поселение.');
  if(c.kind==='village' && !c.building) throw Error('Сначала выберите улучшение поселения.');
  const cost=price(c.level);
  if(w.players[owner].silver<cost) throw Error('Недостаточно серебра.');
  w.players[owner].silver-=cost;
  c.level++;
  record(w,c.name+' достигает уровня '+c.level+'.','upgrade');
}
function grow(w,until) {
  const minutes=(until-w.time)/60000;
  const sites=allCities(w), totals=bonuses(sites);
  for(const c of sites) if(c.owner) {
    const {incomeRate,recruitRate}=rates(c,totals.get(c.owner),w.players[c.owner]);
    c.troops+=minutes*recruitRate;
    w.players[c.owner].silver+=minutes*incomeRate;
  }
  w.time=until;
}
function resolve(w,m) {
  const c=allCities(w).find(c=>c.id===m.to);
  if(c.owner===m.owner){c.troops+=m.count;record(w,'Подкрепление прибыло в '+c.name+'.','march');return;}
  const defense=Math.floor(c.troops);
  const power=defensePower(c),defender=c.owner,won=m.count>power;
  const attackLoss=won?power:m.count;
  const defenseLoss=won?defense:Math.min(defense,Math.ceil(m.count*100/(100+wallBonus(c))));
  if(won){
    c.owner=m.owner;c.reign=(c.reign??0)+1;c.troops=m.count-power;
    const house=w.players[m.owner];
    house.conquered??={};
    if(!house.conquered[c.id]){
      house.conquered[c.id]=true;house.points=(house.points??0)+1;
    }
    record(w,house.name+' занимает '+c.name+'.','flag');
  }else{
    c.troops=Math.max(0,c.troops-defenseLoss);record(w,'Гарнизон '+c.name+' отразил атаку.','shield');
  }
  const report={id:m.id,time:w.time,city:c.name,site:c.id,attacker:m.owner,defender,won,
    attack:m.count,defense,power,attackLoss,defenseLoss,survivors:Math.floor(c.troops)};
  for(const player of [m.owner,defender]){
    if(!player)continue;
    const house=w.players[player];house.reports??=[];house.reports.unshift(report);
    if(house.reports.length>40)house.reports.pop();
  }
}
function rival(w) {
  const towns=allCities(w);
  const sources=towns.filter(c=>c.owner===BOT).sort((a,b)=>b.troops-a.troops);
  for(const a of sources) {
    const targets=towns.filter(c=>c.owner!==BOT && travel(a,c)<35 && Math.floor(a.troops*.6)>defensePower(c) && !w.marches.some(m=>m.to===c.id))
      .sort((b,c)=>travel(a,b)-travel(a,c));
    if(targets.length){send(w,BOT,a.id,targets[0].id,60);break;}
    if(a.kind==='village' && !a.building) {
      if(w.players[BOT].silver>=IMPROVE_COST){improveVillage(w,BOT,a.id,'camp');break;}
      continue;
    }
    if(w.players[BOT].silver>=price(a.level)){upgrade(w,BOT,a.id);break;}
  }
}
export function advance(w,now) {
  if(now<w.time) return;
  w.marches.sort((a,b)=>a.arrive-b.arrive || a.id-b.id);
  while(w.marches.length && w.marches[0].arrive<=now){
    const m=w.marches.shift();grow(w,m.arrive);resolve(w,m);
  }
  grow(w,now);
  if(now>=w.nextBot){
    if(Object.keys(w.players).length>1) rival(w);
    w.nextBot=now+55000;
  }
}
// Scouting never claims a region or adds its neutral sites to the saved world.
const scoutingCache = new Map();
function scout(w,x,y) {
  const key=x+','+y;
  if (w.regions[key]) return w.regions[key];
  const cacheKey=w.seed+':'+key;
  if (!scoutingCache.has(cacheKey)) {
    if (scoutingCache.size>=96) scoutingCache.delete(scoutingCache.keys().next().value);
    scoutingCache.set(cacheKey,settlements(x,y,w.seed));
  }
  return scoutingCache.get(cacheKey);
}
export function view(w,me,rx,ry,radius=0,focus=null) {
  const sites=allCities(w), owned=sites.filter(c=>c.owner===me), totals=bonuses(sites);
  const regions=new Map();
  for(let x=rx-radius;x<=rx+radius;x++) for(let y=ry-radius;y<=ry+radius;y++) {
    if (Math.abs(x)<=1000000 && Math.abs(y)<=1000000) regions.set(x+','+y,[x,y]);
  }
  if (focus) regions.set(focus.join(','),focus);
  const house=w.players[me];
  const cities=Array.from(regions.values()).flatMap(([x,y])=>scout(w,x,y).map(c=>{
    const result={...c,...rates(c,totals.get(c.owner),w.players[c.owner])};
    if(c.owner && c.owner!==me){
      const report=house.intel?.[c.id];
      result.scouted=report?.owner===c.owner && report.reign===(c.reign??0)?report.time:null;
      result.troops=result.scouted!==null?report.troops:null;
      if(result.scouted!==null)result.scoutedLevel=report.level;
    }
    return result;
  }));
  const visibleMarch=m=>m.owner===me || owned.some(c=>c.id===m.to) ||
    Math.max(m.ax,m.bx)>=(rx-radius)*WIDTH && Math.min(m.ax,m.bx)<(rx+radius+1)*WIDTH &&
    Math.max(m.ay,m.by)>=(ry-radius)*HEIGHT && Math.min(m.ay,m.by)<(ry+radius+1)*HEIGHT;
  const holdings=sites.filter(c=>c.owner && !c.parent && Math.abs(c.rx-rx)<=10 && Math.abs(c.ry-ry)<=10)
    .map(c=>({id:c.id,x:c.x,y:c.y,owner:c.owner,name:c.name}));
  return {me,name:house.name,holdings,reports:house.reports??[],points:house.points??0,skills:house.skills??{},renown:Object.keys(house.conquered??{}).length,seed:w.seed,time:w.time,rx,ry,cities,bonus:totals.get(me)??{market:0,camp:0},
    owned:owned.map(c=>({id:c.id,rx:c.rx,ry:c.ry,name:c.name,x:c.x,y:c.y,troops:Math.floor(c.troops)})),
    population:Math.floor(owned.reduce((n,c)=>n+c.troops,0))+w.marches.filter(m=>m.owner===me).reduce((n,m)=>n+m.count,0),
    silver:Math.floor(w.players[me].silver),marches:w.marches.filter(visibleMarch),
    owners:Object.fromEntries(Object.entries(w.players).map(([id,p])=>[id,p.name])),log:w.log};
}
