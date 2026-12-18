import {distance,valid} from './league-map.mjs';
import {clearOutpost,ownedCities} from './kingdom-index.mjs';
import {supports,housing,available,book,code,occupancy,localSites,districts,syncTown,reason,waterside,area,launch} from './hex-town.mjs';
import {payMaterials,freeWorkers} from './kingdom-economy.mjs';
import {repairPost} from './kingdom-automation.mjs';
import {knows} from './kingdom-progress.mjs';
import {companies} from './kingdom-war.mjs';
import {gods} from './kingdom-season.mjs';

export const townCommands=['dismantle','repair-site','assign','growth-limit','winter-staff','profile-site','attach-unit','relocate','prefer'];
function requireThat(ok,why){if(!ok)throw Error(why);}
const locate=(w,c,k)=>c.sites[k]||w.outposts[k];
export function teardown(w,h,c,p,capacity){
  if(!p||p.k===c.k||p.occupiedBy||p.house!==h.id||p.city!==c.k)return 'Центр или чужую постройку разобрать нельзя.';
  const keep=localSites(w,c).filter(t=>t!==p&&available(t));
  if(['longhouse','well'].includes(p.kind)&&housing(c,h,keep).max<c.population)return 'Жителям не хватит жилья.';
  if(c.queue.some(q=>q.yard===p.k||q.action==='recruit'&&companies[q.kind]?.building===p.kind&&!keep.some(t=>t.kind===p.kind)||
    q.action==='promote'&&p.kind==='longhouse'&&!keep.some(t=>t.kind===p.kind)))return 'Постройка нужна для принятого заказа.';
  if(['storehouse','treasury','granary','harbor','fishery','tradePost'].includes(p.kind)){
    const next=structuredClone(w),city=next.cities[c.k];
    delete city.sites[p.k];delete next.outposts[p.k];syncTown(city);
    const cap=capacity(next,next.houses[h.id]),before=capacity(w,h);
    if(Object.keys(cap).some(key=>cap[key]<before[key]&&cap[key]<h.stock[key]))return 'Сначала освободите место на складах.';
  }
  return '';
}
export function salvage(p){
  return Object.fromEntries(['timber','stone'].map(k=>[k,Math.floor((p.paid?.[k]||0)/4)]));
}
export function removeSite(w,h,c,q,capacity){
  const p=locate(w,c,q.plot);
  if(!p||p.id!==q.target)return;
  if(c.sites[p.k])delete c.sites[p.k];else clearOutpost(w,p);
  delete c.pins[p.k];
  for(const s of localSites(w,c))if(s.prefer===p.k)delete s.prefer;
  syncTown(c);
  const cap=capacity(w,h);
  for(const [m,n] of Object.entries(salvage(p)))h.stock[m]+=Math.min(n,Math.max(0,cap[m]-h.stock[m]));
}
export function winterTeam(c,report){
  const max=report.rows.filter(r=>r.job==='farming'&&r.pin!==-1&&r.healthy).length;
  return Math.max(0,Math.min(freeWorkers(c),max-c.workers.farming));
}
export function townOrder(w,h,o,capacity){
  const c=valid(o.city)&&w.cities[o.city];
  requireThat(c?.house===h.id&&c.sites&&!c.occupiedBy,'Выберите свой город.');
  const {action,k}=o;
  if(action==='growth-limit'){c.limitGrowth=!!o.limit;return;}
  if(action==='winter-staff'){
    const extra=winterTeam(c,districts(w,h)[c.k]);
    requireThat(extra>0,'Нет свободных жителей или участков.');
    c.workers.farming+=extra;return;
  }
  requireThat(valid(k),'Укажите участок.');
  if(action==='relocate'){
    const q=c.queue.find(x=>x.id===o.id);
    requireThat(q&&['build','develop'].includes(q.action)&&q.kind!=='settlement'&&q.plot!==k,'Выберите заказ и новое место.');
    const index=occupancy(w,q);
    const issue=reason(w,h,c,k,code(q.action,q.kind),index,q);
    requireThat(!issue,issue);
    requireThat(reason(w,h,c,q.plot,code(q.action,q.kind),index,q),'Перенос доступен только при блокировке.');
    q.plot=k;return;
  }
  if(action==='assign'){
    const rows=districts(w,h)[c.k].rows,r=rows.find(t=>t.k===k);
    requireThat(r?.job&&Number.isInteger(o.n)&&o.n>=-1&&o.n<=r.slots,'Проверьте число рабочих мест.');
    if(o.n>0){
      const used=rows.filter(t=>t.k!==k&&t.job===r.job&&t.pin>0).reduce((sum,t)=>sum+t.pin,0);
      requireThat(c.workers[r.job]>=used+o.n,'Сначала добавьте работника этой профессии.');
      if(r.teaching){
        const taken=ownedCities(w,h.id).flatMap(t=>Object.values(t.sites).filter(a=>a.k!==k&&
          (a.kind==='loreHall'||a.k===h.capital)).map(a=>Math.max(0,t.pins[a.k]||0)));
        requireThat(taken.reduce((n,i)=>n+i,0)+o.n<=4,'Уже закреплены четыре наставника.');
      }
    }
    if(o.n===0)delete c.pins[k];else c.pins[k]=o.n;
    return;
  }
  const p=locate(w,c,k);
  requireThat(p?.city===c.k&&p.house===h.id&&!p.occupiedBy,'Выберите свою постройку.');
  if(action==='repair-site'){repairPost(p,h);syncTown(c);return;}
  if(action==='dismantle'){
    requireThat(o.confirm===p.id,'Подтвердите разбор постройки.');
    const issue=teardown(w,h,c,p,capacity);requireThat(!issue,issue);
    requireThat(c.queue.length<6&&!c.queue.some(q=>q.plot===p.k),'Проверьте очередь.');
    c.queueSequence=(c.queueSequence||0)+1;
    c.queue.push({id:c.queueSequence,action,kind:p.kind,plot:k,target:p.id,label:'Разбор · '+book[p.key].label,left:1,work:1,paid:{}});
    return;
  }
  if(action==='prefer'){
    const other=locate(w,c,o.source);
    requireThat(o.source==null||supports(other,p),'Нужен сосед той же общины.');
    p.prefer=other?.k;return;
  }
  if(action==='attach-unit'){
    const unit=w.companies[o.unit];
    requireThat(['hirdHall','stable'].includes(p.kind)&&(!o.unit||unit?.house===h.id&&!companies[unit.kind].naval&&
      (p.kind==='stable')===(unit.kind==='cavalry')),'Дружина не подходит для назначения.');
    for(const t of ownedCities(w,h.id))for(const s of Object.values(t.sites))if(s.unit===o.unit)delete s.unit;
    if(o.unit)p.unit=o.unit;else delete p.unit;
    return;
  }
  if(action==='profile-site'){
    if(p.kind==='granary'){
      requireThat(knows(h,'waterPower')&&(p.dry||!area(w,h,c).some(n=>h.seen[n]&&waterside(w,n)&&
        !reason(w,h,c,n,'building.waterMill'))),'В округе доступна водяная мельница.');
      p.dry=!p.dry;if(!p.dry)delete c.pins[k];return;
    }
    const row=districts(w,h)[c.k].rows.find(t=>t.k===k);
    requireThat(typeof o.profile==='string'&&(p.key==='building.shrine'&&Object.hasOwn(gods,o.profile)||
      p.kind==='loreHall'&&row?.profiles.includes(o.profile)),'Для профиля нужен подходящий сосед.');
    p.profile=o.profile;
  }
}
export function reserve(h,cities){
  return cities.filter(c=>!c.occupiedBy).reduce((n,c)=>n+c.buildings.filter(k=>k==='treasury').length,0)*(knows(h,'ledgers')?500:300);
}
export function recruitmentTerms(w,h,c,kind,yard){
  const sheet=companies[kind], year=Math.floor(w.tick/12);
  const foot=!sheet.naval&&kind!=='cavalry'&&!sheet.mercenary;
  const barracks=c.buildings.filter(k=>k==='barracks').length;
  const annual=foot&&barracks&&knows(h,'shieldWall')?'foot':sheet.naval&&knows(h,'voyages')?'ship':null;
  const first=annual&&c.yearly?.[annual]!==year;
  const discount=(foot?Math.min(2,Math.max(0,barracks-1)):0)+Number(!!first);
  const docks=sheet.naval?Object.values(c.sites).filter(p=>available(p)&&p.kind==='shipyard'&&launch(w,c,p.k).length):[];
  return {discount,year,annual:first?annual:null,...(sheet.naval&&{yard:(yard==null?docks[0]:docks.find(p=>p.k===yard))?.k})};
}
