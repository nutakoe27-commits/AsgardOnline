import {settlements,travel,price,recruit,income} from './public/terrain.mjs';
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
  const w={seed:998,time:now,regions:{},players:{[BOT]:{name:'Клан Волка',silver:75}},marches:[],log:[],nextBot:now+55000,nextMarch:1};
  Object.assign(region(w,0,0)[6],{owner:BOT,troops:95});
  return w;
}
export function settle(w,id,name) {
  const towns=allCities(w);
  if(towns.some(c=>c.owner===id)||w.marches.some(m=>m.owner===id)) throw Error('У вас уже есть владения или дружина в пути.');
  let site=towns.find(c=>!c.owner && w.marches.every(m=>m.to!==c.id));
  if(!site) {
    let x=1;
    while(w.regions[x+',0']) x++;
    site=region(w,x,0)[0];
  }
  w.players[id]={name,silver:80};
  Object.assign(site,{owner:id,troops:120,level:1});
  record(w,name+' поднимает знамя над поселением '+site.name+'.');
  return site;
}
export function send(w,owner,from,to,percent) {
  const towns=allCities(w), a=towns.find(c=>c.id===from), b=towns.find(c=>c.id===to);
  if(!a||!b||a===b||a.owner!==owner) throw Error('Выберите своё поселение и другую цель.');
  if(!Number.isInteger(percent)||percent<1||percent>100) throw Error('Выберите долю гарнизона от 1 до 100%.');
  const count=Math.floor(Math.floor(a.troops)*percent/100);
  if(count<1) throw Error('Для похода нужен хотя бы один воин.');
  a.troops-=count;
  w.marches.push({id:w.nextMarch++,owner,from,to,count,depart:w.time,arrive:w.time+travel(a,b)*1000,ax:a.x,ay:a.y,bx:b.x,by:b.y,target:b.name});
  record(w,'Из '+a.name+' в '+b.name+' выступила дружина ('+count+').','march');
}
export function upgrade(w,owner,id) {
  const c=allCities(w).find(t=>t.id===id);
  if(!c||c.owner!==owner) throw Error('Улучшать можно только своё поселение.');
  const cost=price(c.level);
  if(w.players[owner].silver<cost) throw Error('Недостаточно серебра.');
  w.players[owner].silver-=cost;
  c.level++;
  record(w,c.name+' достигает уровня '+c.level+'.','upgrade');
}
function grow(w,until) {
  const minutes=(until-w.time)/60000;
  for(const c of allCities(w)) if(c.owner) {
    c.troops+=minutes*recruit(c.level);
    w.players[c.owner].silver+=minutes*income(c.level);
  }
  w.time=until;
}
function resolve(w,m) {
  const c=allCities(w).find(c=>c.id===m.to);
  if(c.owner===m.owner){c.troops+=m.count;record(w,'Подкрепление прибыло в '+c.name+'.','march');return;}
  const defense=Math.floor(c.troops);
  if(m.count>defense){
    c.owner=m.owner; c.troops=m.count-defense;
    record(w,w.players[m.owner].name+' занимает '+c.name+'.','flag');
  }else{
    c.troops=Math.max(0,c.troops-m.count);
    record(w,'Гарнизон '+c.name+' отразил атаку.','shield');
  }
}
function rival(w) {
  const towns=allCities(w);
  const sources=towns.filter(c=>c.owner===BOT).sort((a,b)=>b.troops-a.troops);
  for(const a of sources) {
    const targets=towns.filter(c=>c.owner!==BOT && travel(a,c)<35 && Math.floor(a.troops*.6)>c.troops && !w.marches.some(m=>m.to===c.id))
      .sort((b,c)=>travel(a,b)-travel(a,c));
    if(targets.length){send(w,BOT,a.id,targets[0].id,60);break;}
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
export function view(w,me,rx,ry) {
  const owned=allCities(w).filter(c=>c.owner===me);
  return {me,name:w.players[me].name,seed:w.seed,time:w.time,rx,ry,cities:w.regions[rx+','+ry]||settlements(rx,ry,w.seed),
    owned:owned.map(c=>({id:c.id,rx:c.rx,ry:c.ry,name:c.name,x:c.x,y:c.y,troops:Math.floor(c.troops)})),
    population:Math.floor(owned.reduce((n,c)=>n+c.troops,0))+w.marches.filter(m=>m.owner===me).reduce((n,m)=>n+m.count,0),
    silver:Math.floor(w.players[me].silver),marches:w.marches.filter(m=>m.owner===me||owned.some(c=>c.id===m.to)||Math.floor(m.bx/128)===rx && Math.floor(m.by/96)===ry),
    owners:Object.fromEntries(Object.entries(w.players).map(([id,p])=>[id,p.name])),log:w.log};
}
