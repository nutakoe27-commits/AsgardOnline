// Only schema 2. City sites and existing field posts are two namespaces in one occupancy index.
import { around, neighbours, distance, valid, water } from './league-map.mjs';
import { ground, river, resource } from './kingdom-map.mjs';
import { buildings, outposts, terrainWork, freeWorkers, materials, canPay, timeOfYear } from './kingdom-economy.mjs';
import {sacredPlace} from './kingdom-season.mjs';
import { knows, hasMastery, titles } from './kingdom-progress.mjs';
import { ownedCities, outpostsFor, companiesAt } from './kingdom-index.mjs';

export const homes = {
  ...buildings,
  waterMill:{label:'Водяная мельница',work:6,cost:{timber:90,stone:35,silver:25},art:'Water Mill'},
  sawmill:{label:'Лесопилка',work:5,cost:{timber:75,stone:20,iron:5,silver:20},art:'Lumber Mill'},
  loreHall:{label:'Дом знаний',work:6,cost:{timber:80,stone:40,silver:35},art:'Library'},
};
export const book = Object.fromEntries([['townHall',{label:'Центр поселения'}],
  ...Object.entries(homes).map(([kind,d])=>['building.'+kind,d]),
  ...Object.entries(outposts).map(([kind,d])=>['outpost.'+kind,d])]);
export const code = (action,kind)=> (action==='develop'?'outpost.':'building.')+kind;
export const gate = {waterMill:'waterPower',sawmill:'sawFrame',smithy:'smithcraft',market:'logistics',
  shipyard:'navigation',royalMint:'treaties',greatTemple:'assembly',fort:'fortification',tradePost:'logistics',
  camp:'shieldWall',watchtower:'navigation',shrine:'assembly',harbor:'navigation'};
export const unique = ['royalMint','greatTemple'];
export const radius = c=>({settlement:1,village:2,city:3,capital:3})[c.kind];
export const available = p=>!!p && !p.occupiedBy && (p.supply??100)>25 && !p.damaged;
const sorted = (a,b)=>a.k-b.k;
export const localSites = (w,c)=>[...Object.values(c.sites||{}),...outpostsFor(w,c.k).filter(p=>p.house===c.house)].sort(sorted);
export function syncTown(c){
  if(c.sites)c.buildings=Object.values(c.sites).filter(p=>p.kind!=='townHall'&&available(p)).map(p=>p.kind);
}
export function instance(c,k,kind,origin,order,source='built'){
  const key=kind==='townHall'?kind:origin+'.'+kind;
  return {id:order?.siteId||c.house+'-'+c.k+'-'+k+'-'+source,k,city:c.k,house:c.house,kind,key,
    source,supply:100,paid:order?.paid||{},order:order?.id??null};
}
export function centre(c){
  c.sites={[c.k]:instance(c,c.k,'townHall','building',null,'founded')};
  c.pins={};
}
export function occupancy(w,except){
  const cells=new Map();
  for(const [k,s] of Object.entries(w.north?.sites||{}))cells.set(+k,s);
  for(const c of Object.values(w.cities)){
    cells.set(c.k,c);
    for(const p of Object.values(c.sites||{})) cells.set(p.k,p);
    for(const q of c.queue||[])if(q!==except&&q.plot!=null&&q.action!=='dismantle')cells.set(q.plot,q);
  }
  for(const p of Object.values(w.outposts))cells.set(p.k,p);
  return cells;
}
export const waterway=(w,k)=>neighbours(k).filter(n=>ground(n,w.seed,w.rules)==='Coast');
export const waterside=(w,k)=>river(k,w.seed,w.rules)||waterway(w,k).length;
export function launch(w,c,k){
  const coast=waterway(w,k);
  return [...new Set([...coast,...outpostsFor(w,c.k).filter(p=>p.kind==='harbor'&&available(p)&&distance(k,p.k)<=1).map(p=>p.k)])].sort((a,b)=>a-b);
}
export function district(w,h,c,k,field=false){
  if(!valid(k)||!h.seen[k]||c.house!==h.id||c.occupiedBy)return false;
  const near=distance(c.k,k);
  if(near>radius(c)&&!(field&&near<=7&&companiesAt(w,k).some(u=>u.house===h.id)))return false;
  return !Object.values(w.cities).some(o=>(o.house!==h.id||near>radius(c))&&distance(o.k,k)<=radius(o));
}
export function reason(w,h,c,k,key,index=occupancy(w),except,migrate=false){
  const field=key.startsWith('outpost.'), kind=key.split('.')[1], d=book[key];
  if(!d||!kind||!district(w,h,c,k,field))return 'Нужна открытая земля своего города.';
  if(sacredPlace(w,k))return 'Место испытания.';
  if(index.has(k))return 'Участок занят или зарезервирован.';
  if(d.capitalOnly&&c.kind!=='capital')return 'Только в столице.';
  if(unique.includes(kind)&&ownedCities(w,h.id).some(o=>Object.values(o.sites||{}).some(s=>s.kind===kind)||
    !migrate&&o.queue.some(q=>q!==except&&q.kind===kind)))return 'Уникальная постройка уже есть в королевстве или очереди.';
  const terrain=ground(k,w.seed,w.rules), deposit=resource(k,w.seed,w.rules);
  if(['Iron','Cattle','Sheep'].includes(deposit)&&terrainWork(terrain,deposit)?.project!==kind)return 'Сохраните месторождение для профильного промысла.';
  if(field&&d.yield&&kind!=='tradePost'&&terrainWork(terrain,deposit)?.project!==kind)return 'Нужен другой тип земли.';
  if(['fishery','harbor'].includes(kind)){
    if(terrain!=='Coast'||distance(c.k,k)>radius(c))return 'Нужен берег.';
  }else if(water(terrain)||terrain==='Mountain')return 'Нужна доступная суша.';
  if(kind==='waterMill'&&!waterside(w,k))return 'Нужна река или выход к берегу.';
  if(kind==='shipyard'&&!launch(w,c,k).length)return 'Нет места спуска судна.';
  if(migrate||except)return '';
  if(gate[kind]&&!knows(h,gate[kind])&&!(kind==='harbor'&&hasMastery(h,'coastalBuilders')))return 'Требуется знание';
  if(unique.includes(kind)&&titles[h.title].capacity<36)return 'Требуется титул великого ярла.';
  if(kind==='greatTemple'&&h.accounts.favour<12)return 'Требуется 12 благосклонности.';
  return '';
}
export function area(w,h,c){
  const places=new Set(around(c.k,radius(c)));
  for(const u of Object.values(w.companies))if(u.house===h.id&&distance(u.k,c.k)<=7)places.add(u.k);
  return [...places].sort((a,b)=>a-b);
}
export function opening(w,h,c){
  const index=occupancy(w);
  const raw=k=>terrainWork(ground(k,w.seed,w.rules),resource(k,w.seed,w.rules));
  const district=around(c.k,radius(c)).filter(k=>!index.has(k));
  const food=district.filter(k=>outposts[raw(k)?.project]?.job==='farming');
  const value=k=>{
    const plot=raw(k);
    return (plot?plot.yield+10:0)+Number(!!resource(k,w.seed,w.rules))*20+
      Number(!!waterside(w,k))*6+Number(district.filter(n=>raw(n)?.project===plot?.project).length<3)*Number(!!plot)*20;
  };
  return neighbours(c.k).filter(k=>!reason(w,h,c,k,'building.longhouse',index)&&
    food.some(n=>n!==k)&&(!waterway(w,k).length||district.some(n=>n!==k&&waterway(w,n).length)))
    .sort((a,b)=>value(a)-value(b)||a-b)[0];
}

// Min-cost maximum matching. Residual edges let a crowded workshop displace an
// earlier choice. Coverage wins first, then the player's preferences, then wet milling.
export function supports(p,t){
  if(!p||!t||p.city!==t.city||distance(p.k,t.k)!==1)return false;
  const types={farm:['waterMill','granary'],logging:['sawmill'],mine:['smithy'],quarry:['smithy'],longhouse:['well'],pasture:['granary']};
  return !!types[t.kind]?.includes(p.kind);
}
export function connect(sources,targets,limit){
  if(!sources.length||!targets.length)return [];
  const source=0,goal=sources.length+targets.length+1,edges=[],candidates=[];
  function wire(from,to,left,cost){
    const edge={from,to,left,cost},back={from:to,to:from,left:0,cost:-cost};
    edge.reverse=back;back.reverse=edge;edges.push(edge,back);return edge;
  }
  sources.forEach((p,i)=>wire(source,i+1,limit,0));
  targets.forEach((t,i)=>wire(sources.length+1+i,goal,1,0));
  for(const [i,p] of sources.entries())for(const [j,t] of targets.entries()){
    if(distance(p.k,t.k)!==1)continue;
    const weight=Number(t.prefer===p.k)*(targets.length+1)+Number(p.kind==='waterMill');
    candidates.push({p,t,edge:wire(i+1,sources.length+j+1,1,-weight)});
  }
  while(true){
    const prev=[],cost=Array(goal+1).fill(Infinity);cost[source]=0;
    for(let pass=0;pass<goal;pass++){
      let changed=false;
      for(const e of edges)if(e.left&&cost[e.from]+e.cost<cost[e.to]){
        cost[e.to]=cost[e.from]+e.cost;prev[e.to]=e;changed=true;
      }
      if(!changed)break;
    }
    if(!prev[goal])break;
    for(let n=goal;n!==source;){
      const e=prev[n];e.left--;e.reverse.left++;n=e.from;
    }
  }
  return candidates.filter(t=>!t.edge.left).map(({p,t})=>[p,t]);
}
export function housing(c,h,all=Object.values(c.sites)){
  const good=all.filter(available);
  const houses=good.filter(p=>p.kind==='longhouse');
  const pairs=connect(good.filter(p=>p.kind==='well'),houses,knows(h,'assembly')?4:3);
  return {max:({settlement:8,village:15,capital:24,city:24})[c.kind]+houses.length*6+
    Number(knows(h,'homesteads'))*pairs.length*2,growth:Math.min(2,pairs.length*.5),pairs};
}
export function emptyYields(){return Object.fromEntries(Object.keys(materials).map(k=>[k,0]));}
const themes={husbandry:['farm','waterMill'],craft:['workshop','smithy'],commerce:['market','tradePost'],
  government:['townHall','well'],warfare:['barracks','fort'],sailing:['fishery','harbor']};
export function workshopPower(c,q,h){
  return Math.min(2,Object.values(c.sites).filter(p=>p.kind==='workshop'&&available(p)&&
    distance(p.k,q.plot??c.k)<=(knows(h,'masonry')?3:2)&&c.pins[p.k]!==-1)
    .sort((a,b)=>(c.pins[b.k]||0)-(c.pins[a.k]||0)||sorted(a,b)).length,c.workers.craft);
}
export function evaluate(w,h,c,cities,index=occupancy(w),teachers=4){
  const income=emptyYields(), rows=[], idle={...c.workers}, season=timeOfYear(w.tick,w.ticksPerSeason,true);
  const sources=localSites(w,c), cap=housing(c,h,sources);
  const take=k=>rows.find(r=>r.k===k);
  const pins=c.pins||{};
  for(const k of new Set([...around(c.k,radius(c)),...sources.map(s=>s.k)])){
    if(!h.seen[k])continue;
    const site=sources.find(p=>p.k===k);
    if(!site){
      if(index.has(k)||!district(w,h,c,k))continue;
      const best=cities.filter(o=>!o.occupiedBy&&distance(o.k,k)<=radius(o))
        .sort((a,b)=>distance(a.k,k)-distance(b.k,k)||sorted(a,b))[0];
      if(best!==c)continue;
    }
    const terrain=ground(k,w.seed,w.rules), deposit=resource(k,w.seed,w.rules);
    const field=site?null:terrainWork(terrain,deposit);
    const kind=site?.kind, d=site?book[site.key]:outposts[field?.project];
    if(!d)continue;
    const healthy=!c.occupiedBy&&(!site||available(site));
    let job=d.job, slots=job?1:0, base=field?.yield??d.yield??0;
    if(site?.specialty==='industry'){slots=2;base+=3;}
    if(site?.specialty==='guard')base--;
    if(kind==='fishery'&&knows(h,'fisheries'))base++;
    if(kind==='waterMill'||kind==='granary'&&site.dry){job='farming';slots=1;}
    if(['sawmill','smithy','workshop','loreHall'].includes(kind)||kind==='townHall'&&c.k===h.capital){
      job='craft';slots=kind==='loreHall'?2:1;
    }
    if(kind==='market'){job='trade';slots=knows(h,'stalls')?4:3;base=3;}
    const teaching=kind==='loreHall'||kind==='townHall'&&slots;
    const blocked=c.occupiedBy||site?.occupiedBy?'Оккупация':site?.supply<=25?'Нет снабжения':site?.damaged?'Нужен ремонт':'';
    const row={k,kind,key:site?.key,healthy,slots,job,assigned:0,base,teaching:!!teaching,links:[],bonus:0,
      pin:pins[k]||0,material:site?.specialty==='export'?'silver':d.material??(kind==='market'?'silver':undefined),
      multiplier:site?(site.supply/100)*(site.damaged?.5:1):1,reason:blocked,prefer:site?.prefer,work:0,yield:0};
    if(kind==='loreHall'){
      row.profiles=Object.keys(themes).filter(path=>sources.some(p=>themes[path].includes(p.kind)&&available(p)&&
        distance(p.k,k)<=(knows(h,'mentoring')?2:1)));
      row.profile=row.profiles.includes(site.profile)?site.profile:null;
    }
    if(!blocked&&row.pin===-1)row.reason='Не назначать';
    rows.push(row);
  }
  const groups=(...kinds)=>rows.filter(p=>p.healthy&&kinds.includes(p.kind));
  const active=(...kinds)=>groups(...kinds).filter(p=>p.assigned);
  const head=c.queue[0];
  function merit(r){
    if(r.material)return r.base*r.multiplier;
    if(r.teaching)return teachers?1:0;
    if(r.kind==='workshop')return head&&distance(r.k,head.plot??c.k)<=(knows(h,'masonry')?3:2)?2:0;
    const target={waterMill:['farm'],granary:['farm'],sawmill:['logging'],smithy:['mine','quarry']}[r.kind];
    return target?Math.min(2,groups(...target).filter(t=>t.pin!==-1&&distance(r.k,t.k)===1).length)*(r.kind==='granary'||r.kind==='smithy'?1:3):0;
  }
  let bonus=0,mentors=0;
  const assign=(r,cap)=>{
    if(!r.job||r.pin===-1||r.reason&&!(r.material&&r.reason==='Нужен ремонт'&&r.kind!=='market'))return;
    if(r.kind==='workshop'&&(!merit(r)||bonus>=2))return;
    let n=Math.min(cap,idle[r.job],r.slots-r.assigned);
    if(r.teaching)n=Math.min(n,teachers);
    if(n<=0||r.slots===2&&r.kind==='mine'&&n<2)return;
    idle[r.job]-=n;r.assigned+=n;
    if(r.teaching){teachers-=n;mentors+=n;}
    if(r.kind==='workshop')bonus+=n;
  };
  const jobs=rows.filter(r=>r.job).sort((a,b)=>merit(b)-merit(a)||Number(!!b.key)-Number(!!a.key)||Number(!!b.material)-Number(!!a.material)||sorted(a,b));
  for(const r of jobs)if(r.pin>0)assign(r,r.pin);
  for(const r of jobs)if(merit(r))assign(r,r.slots);
  if(head)idle.building=0;
  income.silver+=idle.trade;idle.trade=0;
  const link=(p,t,n=0)=>{
    p.links.push({k:t.k,bonus:n}); t.links.push({k:p.k,bonus:n,source:true}); t.bonus+=n;
  };
  for(const [p,t] of cap.pairs)link(take(p.k),take(t.k));
  const mills=[...active('waterMill'),...active('granary')];
  for(const [p,t] of connect(mills,active('farm'),knows(h,'millGears')?3:2)){
    link(p,t,p.kind==='waterMill'?3:1);
  }
  for(const m of active('waterMill'))if(m.links.length&&river(m.k,w.seed,w.rules)){
    const t=take(m.links[0].k);
    m.links[0].bonus++;
    t.links.find(l=>l.k===m.k).bonus++;
    t.bonus++;
  }
  for(const [p,t] of connect(active('sawmill'),active('logging'),knows(h,'tools')?3:2))link(p,t,3);
  for(const [p,t] of connect(active('smithy'),active('mine','quarry').filter(t=>t.material!=='silver'),knows(h,'tools')?3:2))link(p,t,1);
  for(const [p,t] of connect(groups('granary'),active('farm','pasture'),2)){
    link(p,t); t.protected=true;
  }
  for(const p of active('tradePost'))if(knows(h,'ledgers')&&groups('storehouse').some(t=>distance(p.k,t.k)===1))p.bonus++;
  for(const r of rows){
    if(r.job&&!r.assigned&&!r.reason)r.reason=merit(r)?'Нет свободного работника':'Нет подходящей работы';
    if(!r.assigned)continue;
    if(!r.material){
      if(!r.teaching&&r.kind!=='workshop'&&!r.links.length)r.reason='Нет работающих соседей';
      continue;
    }
    r.work=(r.base+r.bonus)*r.multiplier*(r.kind==='market'?r.assigned:1);
    if(h.research?.boost?.k===r.k&&h.research.boost.start<=w.tick&&h.research.boost.until>w.tick&&r.kind!=='market')r.work++;
    let factor=1;
    if(r.material==='provisions'){
      factor=season.harvest/100;
      if(r.kind==='fishery')factor=Math.max(.75,factor);
      if(r.kind==='pasture')factor=Math.max(knows(h,'fisheries')?.9:.8,factor);
    }
    r.yield=r.work*factor;
    if(r.protected&&season.id==='winter'&&(w.tick%w.ticksPerSeason===0||knows(h,'winterGrain')))
      r.yield+=Math.min(2,r.work-r.yield);
    income[r.material]+=r.yield;
  }
  if(h.research?.boost?.k===c.k&&h.research.boost.start<=w.tick&&w.tick<h.research.boost.until)bonus++;
  return {income,rows,idle,mentors,bonus,housing:cap.max,growth:cap.growth};
}
export function districts(w,h){
  let free=4;
  const result={}, index=occupancy(w), cities=ownedCities(w,h.id);
  // Reserve manually requested teaching places across all towns before automatic allocations.
  const wanted=c=>Math.min(c.workers.craft,Object.values(c.sites).reduce((n,p)=>n+
    (available(p)&&!c.occupiedBy&&(p.kind==='loreHall'||p.k===h.capital)?Math.max(0,c.pins[p.k]||0):0),0));
  const order=cities.slice().sort((a,b)=>wanted(b)-wanted(a)||sorted(a,b));
  let requested=order.reduce((n,c)=>n+wanted(c),0);
  for(const c of order){
    const own=wanted(c);
    requested-=own;
    const quota=Math.min(free,Math.max(own,free-requested));
    const a=result[c.k]=evaluate(w,h,c,cities,index,quota);
    free-=a.mentors;
  }
  return result;
}

export function bestPlace(w,h,c,key){
  const index=occupancy(w),ledger=districts(w,h)[c.k];
  const targets={waterMill:'farm',sawmill:'logging',well:'longhouse',granary:'farm',loreHall:'townHall'};
  const score=k=>{
    const plot=ledger.rows.find(p=>p.k===k);
    const n=ledger.rows.filter(p=>p.kind&&p.kind===targets[key.split('.')[1]]&&distance(k,p.k)===1).length;
    return n*5-(plot?.yield||0)-distance(c.k,k)*.1-Number(!!resource(k,w.seed,w.rules))*4-Number(!!waterside(w,k));
  };
  return area(w,h,c).filter(k=>!reason(w,h,c,k,key,index)).sort((a,b)=>score(b)-score(a)||a-b)[0];
}
export function placements(w,h,c,index=occupancy(w)){
  const choices={},cells=area(w,h,c);
  for(const key of Object.keys(book).slice(1)){
    const kind=key.split('.')[1], places=[];
    let issue='';
    for(const k of cells){
      const why=reason(w,h,c,k,key,index);
      if(!why)places.push(k);
      else if(!index.has(k)&&!issue)issue=why;
    }
    const skill=gate[kind];
    const lock=skill&&!knows(h,skill)&&!(kind==='harbor'&&hasMastery(h,'coastalBuilders'))?skill:null;
    choices[key]={places,lock,issue:places.length?'':issue||'Нет свободной земли.'};
  }
  return choices;
}
