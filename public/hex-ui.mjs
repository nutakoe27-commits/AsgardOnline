export {homes} from './hex-town.mjs';
export const address=k=>at(k);
import {models} from './hex-assets.mjs';
import {useTowns} from './hex-render.mjs';
import {col,row,distance,neighbours} from './league-map.mjs';
import {book,code,gate,supports} from './hex-town.mjs';
import {topics} from './hex-study.mjs';
import {materials,jobs,freeWorkers,canPay} from './kingdom-economy.mjs';
import {disciplines} from './kingdom-progress.mjs';
import {esc} from './league-council.mjs';
import {east,south} from './midgard-projection.mjs';

let initialized=false;
export function mapPieces(snapshot,refresh){
  const map=new Map();
  if(!snapshot.town)return map;
  if(!initialized){initialized=true;useTowns(models,refresh);}
  for(const c of snapshot.cities.filter(c=>c.sites)){
    const rows=snapshot.town.ledger[c.k].rows;
    const items=[...Object.values(c.sites),...snapshot.outposts.filter(p=>p.city===c.k),
      ...c.queue.filter(q=>q.plot!=null&&q.action!=='dismantle').map(q=>({k:q.plot,id:q.siteId,kind:q.kind,key:code(q.action,q.kind),q}))];
    for(const p of items){
      const {k,q}=p;
      const name=p.kind==='townHall'?(c.kind==='capital'?'townHall':c.kind):p.key==='outpost.shrine'?'fieldShrine':p.kind;
      if(!models[name])continue;
      const variant=Array.from(String(p.id)).reduce((n,a)=>(n*31+a.charCodeAt(0))>>>0,snapshot.solo.seed)%3;
      let angle=[-.25,.18,-.52][variant];
      if(name==='waterMill'){
        const tiles=snapshot.region?.tiles;
        const shore=neighbours(k).find(n=>tiles?.[n]?.ground==='Coast')??neighbours(k).filter(n=>tiles?.[n]?.river).sort((a,b)=>south(b)-south(a))[0];
        angle=shore?Math.round(Math.atan2(south(k)-south(shore),east(shore)-east(k))*3/Math.PI)*Math.PI/3:-Math.PI/3;
      }
      const row=rows.find(t=>t.k===k);
      map.set(k,{name,angle,working:!!(row?.assigned&&!row.reason),broken:!!p.damaged,
        stage:q?Math.min(2,Math.floor((1-q.left/q.work)*3)):3});
    }
  }
  return map;
}


import {gods} from './kingdom-season.mjs';
import {salvage,winterTeam} from './hex-orders.mjs';
const cost=amounts=>Object.entries(amounts).filter(([,n])=>n).map(([m,n])=>materials[m]+' '+n).join(' · ')||'нет';
const fmt=n=>Number(n.toFixed(2)).toLocaleString('ru');
const signed=n=>(n>0?'+':'')+fmt(n);
const at=k=>col(k)+' / '+row(k);
const homesByGroup={
  'Пища':['farm','pasture','granary','waterMill','fishery'],
  'Ремесло':['logging','sawmill','quarry','mine','smithy','workshop','loreHall'],
  'Город':['longhouse','well','palisade','storehouse','shrine','greatTemple'],
  'Торговля':['market','tradePost','treasury','royalMint','harbor','shipyard'],
  'Войска':['barracks','hirdHall','stable','fort','camp','watchtower','fieldShrine']
};
const keyOf=kind=>kind==='fieldShrine'?'outpost.shrine':book['building.'+kind]?'building.'+kind:'outpost.'+kind;
const effects={
  farm:'Работник хозяйства собирает 6 еды вместо обычного сбора. Мельница и амбар помогают соседним фермам.',
  pasture:'4 еды. Зимой сохраняет не меньше 80% выпуска.',waterMill:'Мельник даёт по 3 еды соседним фермам. На реке ещё 1 на весь узел.',
  granary:'Вмещает ещё 400 еды, с хранением припасов 600. Бережёт до 2 еды у двух соседних полей или дворов в начале зимы.',
  fishery:'Добывает 5 еды, зимой сохраняет не меньше 75%.', logging:'Лесоруб заготавливает 6 древесины за ход.',
  sawmill:'Пильщик добавляет по 3 древесины двум соседним лагерям.',quarry:'Один горняк даёт 6 камня.',mine:'Один горняк даёт 5 железа. Профиль меняет добычу и занятость.',
  smithy:'Открывает вооружение. Кузнец даёт +1 двум соседним каменоломням или шахтам без экспорта.',
  workshop:'Первая даёт +1 к стройке. Мастер даёт ещё +1 к заказу в радиусе двух гексов, до двух мастеров.',
  loreHall:'Два места наставников. Тематический сосед ускоряет изучение одной отрасли.',
  longhouse:'Ещё 6 мест для жителей. Колодец рядом ускоряет рост.',
  well:'До трёх соседних домов получают по +0,5 к росту. Предел города +2.',
  palisade:'Укрепляет центр и защищает соседние постройки. Защита не суммируется.',
  storehouse:'Вмещает ещё 400 дерева, 400 камня и 200 железа.',
  shrine:'Открывает ритуалы. Посвящение удешевляет первый обряд года на 1 благосклонность.',
  fieldShrine:'Поддерживает один культ. Повторное посвящение не умножает бонус.',
  greatTemple:'Уникален. Приносит 22 славы один раз и ещё 2 благосклонности за ход при действующем культе.',
  market:'Открывает обмен с кланами. Три торговца получают по 3 серебра вместо 1.',
  tradePost:'Один торговец приносит 5 серебра.',treasury:'Ещё 1 500 мест для серебра. Защищает 300 серебра от автопокупок.',
  royalMint:'Уникален. Даёт 4 серебра за ход и 20 славы один раз.',
  harbor:'Торговля, снабжение флота или подготовка экспедиций.',shipyard:'Строит драккары. Нужен свободный спуск на воду.',
  barracks:'Открывают набор воинов. Ещё одни ускоряют подготовку пехоты, до двух единиц работы.',
  hirdHall:'Открывает хирд. Поддерживает дух одной снабжаемой пешей дружины после хода без боя.',
  stable:'Открывает конницу. Снабжает одну конную дружину рядом за провизию.',
  fort:'Оборона, наблюдение или снабжение в зависимости от профиля.',camp:'Снабжает наземные дружины в радиусе двух гексов.',
  watchtower:'Показывает дружины в радиусе четырёх гексов при снабжении.'
};
const basename=key=>key==='outpost.shrine'?'fieldShrine':key.split('.').at(-1);
const detail=key=>effects[basename(key)]||'Управление, очередь и жильё.';
const tip=t=>`<p class="description">${t}</p>`;
const group=html=>`<div class="town-actions">${html}</div>`;
const button=(label,action,args={},primary=false,blocked=false)=>`<button type="button" data-hex="${action}" data-args="${esc(JSON.stringify(args))}" ${primary?'class="primary"':''} ${blocked?'disabled':''}>${label}</button>`;
const visit=(k,txt=at(k))=>button(txt,'visit',{k});
const manage=(city,tab,label)=>button(label,'city',{city,tab});
const siteLabel=(w,k)=>book[w.outposts[k]?.key||Object.values(w.cities).find(c=>c.sites?.[k])?.sites[k].key]?.label||'Участок';
const affected={
  granaries:['granary'],waterPower:['farm','granary'],millGears:['farm','waterMill','granary'],winterGrain:['granary'],
  sawFrame:['logging'],smithcraft:['mine','quarry'],masonry:['workshop'],tools:['smithy','sawmill'],
  logistics:['market'],treaties:['market'],stalls:['market'],ledgers:['treasury','tradePost'],
  assembly:['well'],stewardship:['townHall'],homesteads:['longhouse'],mentoring:['loreHall'],
  shieldWall:['barracks'],fortification:['fort'],wagons:['camp'],garrison:['watchtower','stable'],
  navigation:['harbor','shipyard'],voyages:['shipyard'],fisheries:['pasture','fishery'],seaStorage:['storehouse']
};
const suggested={granaries:'granary',waterPower:'waterMill',millGears:'waterMill',winterGrain:'granary',
  sawFrame:'sawmill',smithcraft:'smithy',masonry:'workshop',tools:'workshop',logistics:'market',treaties:'market',
  stalls:'market',ledgers:'treasury',assembly:'well',homesteads:'longhouse',mentoring:'loreHall',shieldWall:'barracks',
  fortification:'fort',wagons:'camp',garrison:'watchtower',navigation:'shipyard',voyages:'harbor',fisheries:'fishery',seaStorage:'storehouse'};
export function controls({read,go,order,draw,openStudy,request,close,announce}){
  let state={},topic,branch,flat=false,links=[],epoch=0;
  const clear=()=>{state={};links=[];epoch++;document.getElementById('town-aim')?.remove();};
  const rows=()=>Object.values(read().s.town.ledger).flatMap(r=>r.rows);
  const active=()=>read().s?.town;
  const ready=()=>read().s.tribute.canAdvance;
  function rowAt(k){return rows().find(r=>r.k===k);}
  function select(key){topic=key;branch=topics[key]?.path;}
  function repaint(){draw();document.querySelector('#selection').scrollTop=0;}
  function choose(city,key,id){
    const {w}=read(),c=w.cities[city];
    clear();
    state={city,key,id,pick:c.choices[key].places};
    if(!state.pick.length){clear();announce('Подходящих участков сейчас нет.');return;}
    close();
    state={city,key,id,pick:c.choices[key].places};
    const hint=document.createElement('aside');
    hint.id='town-aim';hint.innerHTML=`<b>${book[key].label} · выберите участок</b>${button('Отмена','cancel')}`;
    document.body.append(hint);draw();
  }
  async function preview(city,key,k,id){
    clear();go(k,'land');state={city,key,k,id,loading:true};
    const current=epoch;
    repaint();
    try{
      const report=await request({plan:key,city,tile:k});
      if(current!==epoch)return;
      if(report.revision!==read().s.revision)throw Error('Обновите расчёт.');
      state={city,key,k,report,id};
      links=report.row?.links.map(l=>l.k)||[];repaint();
    }catch(e){if(current===epoch){clear();repaint();announce(e.message);}}
  }
  function pick(k){
    if(!state.pick)return false;
    if(state.pick.includes(k))preview(state.city,state.key,k,state.id);
    else announce('Выберите подсвеченный свободный участок.');
    return true;
  }
  function previewCard(){
    const {key,city,k,report:r,id}=state,d=book[key],{w,s}=read(),c=w.cities[city];
    const header=`<h2>${d.label}<span class="city-kind">${at(k)}</span></h2>`;
    if(!r)return header+tip('Сверяем участок и назначения…');
    const row=r.row,loss=r.lost.map(l=>at(l.k)+' · '+materials[l.material]+' −'+fmt(l.yield));
    const flow=Object.entries(r.diff).filter(([,v])=>v).map(([m,v])=>materials[m]+' '+signed(v)).join(' · ');
    const short=Object.entries(d.cost).filter(([m,n])=>w.houses.solo.stock[m]<n)
      .map(([m,n])=>materials[m]+' '+fmt(n-w.houses.solo.stock[m]));
    const issue=id?'':c.queue.length>=6?'Очередь заполнена.':short.length?'Не хватает · '+short.join(', '):'';
    const space=cost(r.space);
    return header+`<section class="town-card">${tip(detail(key))}
      <b>${id?'Перенос без повторной оплаты':cost(d.cost)}</b>
      ${tip(esc(c.name)+' · до готовности ≈ '+r.turns+' ход.')}
      <div class="town-note"><strong>${flow||'Без прироста запасов'}</strong>
      ${tip('За один ход при текущем сезоне, занятости и свободном месте на складе.')}
      ${r.forest?tip('Вырубка · участок перестанет давать древесину.'):''}
      ${s.town.reserve&&w.houses.solo.stock.silver-(d.cost.silver||0)<s.town.reserve?tip('Покупка затронет резерв казначейства · '+s.town.reserve+' серебра.'):''}
      ${loss.length?tip('Замещение · '+loss.join(', ')):''}
      ${row.job?tip(jobs[row.job]+' · занято '+row.assigned+' из '+row.slots):''}
      ${row.reason?tip(row.reason):''}
      ${r.watch!=null?tip('Новых гексов в радиусе дозора · '+r.watch):''}
      ${r.launch?.length?tip('Спуск · '+r.launch.map(at).join(', ')):''}
      ${r.alternative?group(tip('Здесь нет дополнительной отдачи. Есть более выгодное место.')+button('Проверить '+at(r.alternative),'preview',{city,key,k:r.alternative})):''}
      ${space!=='нет'?tip('Вместимость + '+space):''}${r.housing?tip('Жильё +'+r.housing):''}${r.growth?tip('Рост +'+fmt(r.growth)):''}
      ${row.profiles?.length?tip('Профиль · '+row.profiles.map(x=>disciplines[x]).join(', ')):''}
      ${row.links.length?tip('Соседи · '+row.links.map(l=>at(l.k)).join(', ')):''}</div>
      ${issue?tip(issue):''}
      ${group(button(id?'Перенести':'Добавить в очередь','confirm',{},true,!!issue||!ready())+button('Другое место','choose',{city,key,id})+button('Отмена','cancel'))}</section>`;
  }
  function catalogue(c,k){
    const chosen=state.group||'Пища';
    const tab=Object.keys(homesByGroup).map(label=>button(label,'category',{label},chosen===label)).join('');
    const keys=k!=null?Object.keys(c.choices).filter(key=>c.choices[key].places.includes(k)):homesByGroup[chosen].map(keyOf);
    if(k!=null)keys.sort((a,b)=>Number(b.startsWith('outpost.'))-Number(a.startsWith('outpost.')));
    const options=keys.map(key=>{
      const d=book[key],{places,lock,issue}=c.choices[key];
      const args={key,city:c.k,k};
      const footer=lock?'Изучить · '+topics[lock].label:!places.length?issue:cost(d.cost);
      return button(`<b>${d.label}</b><small>${footer}</small>`,lock?'study':k!=null?'preview':'choose',lock?{key:lock}:args,false,!lock&&!places.length);
    });
    return `<section class="town-catalog">${k!=null?group(button('Назад','cancel')+cityOptions(k,c.k)):group(tab)}
      <div class="town-cells">${options.join('')||tip('Нет разрешённых построек.')}</div></section>`;
  }
  function owners(k){
    return Object.values(read().w.cities).filter(c=>c.choices&&Object.values(c.choices).some(t=>t.places.includes(k)))
      .sort((a,b)=>distance(k,a.k)-distance(k,b.k)||a.k-b.k);
  }
  function cityOptions(k,city){
    const all=owners(k);
    return all.length>1?all.map(c=>button(esc(c.name),'catalogue',{city:c.k,k},c.k===city)).join(''):'';
  }
  function pins(r,c){
    if(!r?.job)return '';
    const buttons=[-1,0,...Array.from({length:r.slots},(_,i)=>i+1)].filter(n=>!(r.kind==='mine'&&r.slots===2&&n===1))
      .map(n=>button(n===0?'Авто':n<0?'Не назначать':'Закрепить '+n,'order',{action:'assign',city:c.k,k:r.k,n},r.pin===n,!ready())).join('');
    return `<details class="town-pin"><summary>${jobs[r.job]} · ${r.assigned} / ${r.slots}${r.pin>0?' · закреплено':r.pin<0?' · исключено':''}</summary>${group(buttons)}</details>`;
  }
  function buildingCard(p,c,r){
    const {s,w}=read(),d=book[p.key], args={city:c.k,k:p.k};
    const cmd=(label,action,more={})=>button(label,'order',{...args,action,...more},false,!ready());
    const dismantling=c.queue.some(q=>q.action==='dismantle'&&q.target===p.id);
    const income=r.material?materials[r.material]+' +'+fmt(r.yield)+' / ход':r.teaching?'Знания +'+r.assigned+' / ход':'';
    const near=r.links.map(l=>visit(l.k,siteLabel(w,l.k)+' · '+at(l.k)+(l.bonus?' +'+l.bonus:''))).join('');
    const sources=Object.values(c.sites).filter(src=>supports(src,p));
    const preferences=sources.map(src=>cmd((p.prefer===src.k?'✓ ':'')+siteLabel(w,src.k)+' · '+at(src.k),'prefer',{source:src.k})).join('');
    const mill=['waterMill','sawmill','smithy'].includes(p.kind);
    const places=c.choices[p.key]?.places||[];
    const profile=r.profiles?.map(key=>cmd((p.profile===key?'✓ ':'')+disciplines[key],'profile-site',{profile:key})).join('')||'';
    const special=p.key==='building.shrine'?Object.entries(gods).map(([key,g])=>cmd((p.profile===key?'✓ ':'')+g.label,'profile-site',{profile:key})).join(''):
      ['stable','hirdHall'].includes(p.kind)?s.companies.filter(u=>!u.foreign&&u.kind!=='drakkar'&&(u.kind==='cavalry')===(p.kind==='stable'))
        .map(u=>cmd((u.id===p.unit?'Снять · ':'Назначить · ')+at(u.k),'attach-unit',{unit:p.unit===u.id?null:u.id})).join(''):
      p.kind==='granary'&&s.house.progress.learned.includes('waterPower')?cmd(p.dry?'Остановить помол':'Сухой помол','profile-site'):'';
    const skills=Object.keys(affected).filter(t=>affected[t].includes(p.kind));
    const storage=Object.entries(d.storage||{}).map(([m])=>{
      const f=s.forecast,room=f.capacity[m]-s.house.stock[m],rate=f.production[m]-f.consumption[m];
      return tip(materials[m]+' · '+fmt(s.house.stock[m])+' / '+f.capacity[m]+(room<=0?' · заполнено':rate>0?' · до заполнения '+Math.ceil(room/rate)+' ход.':''));
    }).join('');
    return `<h2>${d.label}<span class="city-kind town-address">${esc(c.name)} · <span>${at(p.k)}</span></span></h2>
      <section class="town-card">${income?'<strong>'+income+'</strong>':''}${r.reason?tip(r.reason):''}${pins(r,c)}
      ${tip(detail(p.key))}${storage}
      ${mill?tip('Связей · '+r.links.length+' / '+(s.house.progress.learned.includes(p.kind==='waterMill'?'millGears':'tools')?3:2)):''}
      ${near?group(near+button('Связи','links',{k:p.k})):''}
      ${profile||special?group(profile+special):''}
      ${group(manage(c.k,'economy','Работники')+button('Знания','study',{key:skills.find(t=>!s.house.progress.learned.includes(t))||skills[0]})+
        (places.length?button('Построить ещё','choose',{city:c.k,key:p.key},true):''))}
      ${p.damaged?cmd('Ремонт · 12 дерева, 8 камня, 5 серебра','repair-site'):''}
      <details><summary>Ещё</summary>${tip('Снабжение · '+p.supply+'%')}
      ${preferences?tip('Предпочтение при равном числе связей')+group(preferences+(p.prefer?cmd('Автовыбор','prefer',{source:null}):'')):''}
      ${manage(c.k,'construction','К очереди')}
      ${dismantling?tip('Разбор в очереди'):button('Разобрать','remove',{...args,confirm:p.id,back:salvage(p),links:r.links.length},false,!ready())}</details></section>`;
  }
  function land(k,original){
    if(!active())return original;
    const {w}=read();
    if(state.k===k&&state.key)return previewCard();
    if(state.k===k&&state.catalogue)return '<h2>Строить · '+at(k)+'</h2>'+catalogue(w.cities[state.city],k);
    const c=Object.values(w.cities).find(c=>c.sites?.[k])||w.cities[w.outposts[k]?.city],r=rowAt(k);
    if(c&&r?.key&&k!==c.k){
      const p=c.sites[k]||w.outposts[k];
      return buildingCard(p,c,r)+'<details><summary>Земля и улучшения</summary>'+original.replace(/<h2>.*?<\/h2>/,'')+'</details>';
    }
    const owner=owners(k)[0],town=Object.values(w.cities).find(t=>t.sites&&read().s.town.ledger[t.k].rows.includes(r));
    return (owner?button('Строить','catalogue',{city:owner.k,k},true,!ready()):'')+original+
      (r&&town&&k!==town.k?pins(r,town):'');
  }
  function workforce(c){
    const {s}=read(),report=s.town.ledger[c.k],extra=winterTeam(c,report);
    const idle=Object.entries(report.idle).filter(([,n])=>n>0).map(([j,n])=>jobs[j]+' · '+n).join(', ');
    return `<section class="town-card"><b>Жильё · ${c.population} / ${report.housing} · рост ${fmt(c.growth)} / 6</b>
    ${tip('Свободно · '+freeWorkers(c)+' · наставников '+report.mentors)}
    ${idle?tip('Ожидают работы · '+idle):''}${tip('Зимний баланс · '+signed(s.town.winter)+' еды за ход. До конца года '+s.tribute.remainingTurns+' ход.')}
    ${extra?tip('После назначения · '+signed(c.winterPlan)+' еды в зимний ход. За оставшиеся зимние ходы '+signed(c.winterPlan*Math.min(3,s.tribute.remainingTurns))+'.'):''}
    ${pins(report.rows.find(r=>r.k===c.k),c)}
    ${group(button(c.limitGrowth?'Разрешить рост':'Ограничить рост при дефиците','order',{action:'growth-limit',city:c.k,limit:!c.limitGrowth},false,!ready())+
      (extra?button('До зимы · +'+extra+' в хозяйство','order',{action:'winter-staff',city:c.k},false,!ready()):''))}</section>`;
  }
  function city(c){
    const all=read().s.town.ledger[c.k].rows.filter(r=>r.key&&r.k!==c.k);
    const totals=[...new Set(all.map(r=>r.key))].map(key=>{
      const list=all.filter(r=>r.key===key);
      return `<details><summary>${book[key].label} ×${list.length} · работают ${list.filter(r=>!r.reason||r.healthy&&!r.material&&r.kind==='workshop').length}</summary>
      ${group(list.map(p=>visit(p.k,at(p.k)+' · '+(p.reason||'Готово'))).join(''))}</details>`;
    }).join('');
    const blocked=c.queue[0];
    return (c.productionHold&&blocked?.siteId&&c.choices[code(blocked.action,blocked.kind)]?
      button('Перенести стройку','choose',{city:c.k,key:code(blocked.action,blocked.kind),id:blocked.id}):'')+
      catalogue(c)+`<h3>Построено</h3>${totals}`;
  }


  function research(specialties){
    const {s,w}=read(),{study}=s.town,{entries}=study,{progress,research:r,capital}=s.house;
    const {learned,studies}=progress;
    const first=studies[0];
    const card=key=>{
      const t=topics[key],v=entries[key],i=studies.indexOf(key);
      const status=learned.includes(key)?'Изучено':v.reason?'Условие':i===0?'В работе':i>0?'В плане · '+(i+1):'Доступно';
      return button(`<strong>${t.label}</strong><small>${status} · ${v.left} очк.</small>`,'topic',{key},topic===key);
    };
    const branches=Object.entries(disciplines).map(([path,label])=>{
      const list=Object.values(topics).filter(t=>t.path===path);
      return button(`<strong>${label} · ${list.filter(t=>learned.includes(t.key)).length}/4</strong><small>Практика ${r.practice[path]||0} / 12</small>`,
        'branch',{path},path===branch);
    }).join('');
    const list=Object.values(topics).filter(t=>!branch||t.path===branch);
    function info(key){
      if(!key)return tip('Выберите направление или знание. Накопленные очки сохранятся.');
      const t=topics[key],v=entries[key],done=learned.includes(key),plan=studies.includes(key);
      const cmd=(name,action,primary=false)=>button(name,'order',{action,kind:key},primary,!ready());
      const prerequisite=t.prior.filter(p=>!learned.includes(p)).map(p=>button(topics[p].label,'topic',{key:p})).join('');
      const sites=rows().filter(row=>affected[key]?.includes(row.kind));
      const need=suggested[key],kind=keyOf(need),c=w.cities[capital];
      const a=c.choices[kind];
      const slot=plan||studies.length<5;
      return `<article class="town-topic" tabindex="-1"><h3>${t.label}</h3>
      ${tip(t.effect)}${done?'<b>Изучено</b>':`<div class="town-note"><b>${v.paid} / ${v.price-v.discount} · осталось ${v.left}</b>
      <progress max="${v.price-v.discount}" value="${v.paid}"></progress>
      ${tip('Цена '+v.price+' · надбавка '+v.extra+' · практика −'+v.discount+(v.delta?' · изменение +'+v.delta:''))}
      ${v.reason?tip('Требуется · '+esc(v.reason)):tip('Прогноз · '+(v.eta??'—')+' ход. · от профиля +'+v.boost)}</div>
      ${!slot?tip('В плане уже пять тем. Освободите место.'):''}
      ${group((!v.reason&&first!==key&&slot?cmd('Изучать','learn',true):'')+
        (!plan&&slot&&first?cmd('В план','queue-study'):'')+(plan?cmd('Снять из плана','cancel-study'):'')+prerequisite)}
      ${v.master?tip('Опыт мастера · '+v.lessons+' / 6 ходов с наставником и 5 знаний. Снимает практическое условие.')+
      (slot&&r.master!==key?cmd('Поручить мастеру','master-study'):''):''}`}
      ${sites.length?group(sites.map(p=>visit(p.k,siteLabel(w,p.k)+' · '+at(p.k))).join('')):tip('На карте пока нет связанных построек.')}
      ${key==='millGears'?tip(s.town.third?.length?'Третья ферма · '+s.town.third.map(at).join(', '):'Третьей доступной фермы нет.') :''}
      ${!done&&v.reason&&Object.values(topics).some(x=>!entries[x.key].reason&&!learned.includes(x.key))?
        button('К доступной теме','topic',{key:Object.keys(topics).find(k=>!entries[k].reason&&!learned.includes(k))}):''}
      ${done&&key==='logistics'&&c.choices['building.market'].places.length?tip('Можно строить рынок. В готовом здании сразу откроется торговля.'):''}
      ${a?.places.length?button('Выбрать участок · '+book[kind].label,'from-study',{city:capital,key:kind}):
        a&&!a.lock?tip(a.issue):manage(capital,'construction','К постройкам')}
      </article>`;
    }
    const node=t=>flat?card(t.key):'<div class="town-node">'+(t.prior.length?tip('После · '+t.prior.map(k=>topics[k].label).join(' или ')):'')+card(t.key)+'</div>';
    const path=list.map(node).join('');
    return `<section class="town-research"><div class="town-actions"><b>Знания +${study.rate} / ход</b>
      <span>Столица +${study.base} · Герои +${study.scholars} · Наставники ${study.mentors} / 4</span>
      ${manage(capital,'economy','К наставникам')}</div>
      <h3>План · ${studies.length} / 5</h3>
      ${first?group(studies.map(card).join('')):tip('Нет активной темы. Знания копятся.')}
      ${learned.length>=24?endGame(r,rows(),ready()):''}
      <div class="town-paths">${branches}</div>
      ${group(button('Все направления','branch',{})+button(flat?'Древо':'Список','flat'))}
      <div class="town-spread"><div class="town-tree ${flat?'town-list':''}">${branch||flat?path:Object.keys(disciplines).map(path=>
        '<div><b>'+disciplines[path]+'</b>'+list.filter(t=>t.path===path).map(node).join('')+'</div>').join('')}</div>
      ${info(topic||first)}</div>${branch?specialties(branch):''}</section>`;
  }
  function endGame(r,rows,can){
    const tick=read().w.tick;
    if(r.boost?.until>tick)return tip('Усиление · '+at(r.boost.k)+(tick<r.boost.start?' · подготовка '+(r.boost.start-tick):' · осталось '+(r.boost.until-tick))+' ход.');
    return '<details><summary>Усилить на 12 ходов · 25 знаний, подготовка 3 хода</summary>'+group(rows.filter(p=>p.healthy&&
      (p.kind==='townHall'||p.key?.startsWith('outpost.')&&p.material)).map(p=>button(at(p.k)+' +1 '+(materials[p.material]||'к стройке'),'order',{action:'boost',k:p.k},false,!can)).join(''))+'</details>';
  }
  function transfer(){
    const {s,w}=read();
    if(!s.transfer)return s.copyRevision?`<details><summary>Резерв Solo-363</summary>
      ${tip('До переноса · версия '+s.copyRevision)}${button('Вернуться к копии','restore',{revision:s.copyRevision})}</details>`:'';
    const report=state.version===s.revision&&state.plan||s.transfer;
    const {before,after,rows}=report;
    const shifts=after?Object.keys(before).map(m=>`<div>${materials[m]} · ${signed(before[m])} → ${signed(after[m])}</div>`).join(''):'';
    const items=rows.map(row=>`<label>${esc(w.cities[row.city].name)} · ${book[row.key]?.label||'Здание'}${row.queue?' · в очереди':''}
      <select data-place="${row.id}"><option value="">Авто · ${row.k!=null?at(row.k):'нет места'}</option>
      ${row.options.map(k=>`<option value="${k}" ${state.pins?.[row.id]===k?'selected':''}>${at(k)}</option>`).join('')}</select>
      ${row.loss?tip('Заменит работающий участок.'):''}</label>`).join('');
    return `<details ${state.version===s.revision?'open':''}><summary>Города на карте · перенос</summary>
      <div class="town-card">${tip('Можно продолжить эту партию по прежним правилам. Перед переносом автоматически сохраним копию на сервере.')}
      ${s.copyRevision?tip('Сохранена копия · версия '+s.copyRevision):button('Сохранить копию','backup')}
      ${tip('Назначьте места бесплатно. Ремесленников можно направить в мастерскую и на обучение.')}
      ${items}${report.message?tip(esc(report.message)):''}
      ${after?'<b>За ход · до и после</b>'+shifts:''}
      ${group(button('Показать места','show-plan')+button('Принять перенос','accept-plan',{},true,!report.complete||!!state.checking))}
      </div></details>`;
  }
  document.addEventListener('change',async e=>{
    const id=e.target.dataset.place;if(!id)return;
    const version=read().s.revision;
    const pins={...(version===state.version?state.pins:{})};
    if(e.target.value)pins[id]=+e.target.value;else delete pins[id];
    const token=++epoch;
    state={pins,version,checking:true};
    try{
      const result=await request({transfer:JSON.stringify(pins)});
      if(epoch!==token||read().s.revision!==result.revision)return;
      state={pins,version,plan:result.report};links=state.plan.rows.map(t=>t.k);draw();
    }catch(e){clear();draw();announce(e.message);}
  });
  async function run(a,x){
    switch(a){
      case 'show-plan':{
        state.version=read().s.revision;links=(state.plan||read().s.transfer).rows.map(r=>r.k);break;
      }
      case 'backup':clear();return order({},'backup');
      case 'restore':
        if(confirm('Вернуть партию до переноса? Последующие ходы будут утрачены.')){clear();return order(x,'restore');}
        return;
      case 'accept-plan':{
        if(state.checking||!confirm('Сохранить старую партию и разместить все постройки?'))return;
        const pins=read().s.revision===state.version?state.pins||{}:{};
        clear();return order({pins},'migrate');
      }
      case 'category':state.group=x.label;break;
      case 'catalogue':state={...x,catalogue:true};break;
      case 'choose':return choose(x.city,x.key,x.id);
      case 'from-study':go(x.city,'city');return choose(x.city,x.key);
      case 'cancel':clear();break;
      case 'preview':return preview(x.city,x.key,x.k);
      case 'confirm':{
        const {key,k,city,id,report}=state;
        if(report?.revision!==read().s.revision){clear();repaint();return announce('Состояние изменилось. Снова выберите участок.');}
        const [type,kind]=key.split('.');
        if(await order(id?{action:'relocate',id,k,city}:{action:type==='building'?'build':'develop',city,k,kind}))clear();
        break;
      }
      case 'links':links=links.length?[]:rowAt(x.k).links.map(l=>l.k);break;
      case 'visit':clear();return go(x.k,read().w.cities[x.k]?'city':'land');
      case 'city':clear();return go(x.city,'city',undefined,x.tab);
      case 'study':return openStudy('studies',x.key);
      case 'topic':select(x.key);break;
      case 'branch':branch=x.path;topic=Object.values(topics).find(t=>t.path===branch)?.key;break;
      case 'flat':flat=!flat;break;
      case 'remove':{
        if(!confirm('Разобрать за 1 ход? Исчезнут связи · '+x.links+'. Возврат · '+cost(x.back)+'.'))return;
        return order({action:'dismantle',k:x.k,city:x.city,confirm:x.confirm});
      }
      case 'order':return order(x);
    }
    repaint();
    if(a==='topic'||a==='branch')document.querySelector('.town-topic')?.focus();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-hex]');
    if(!b||b.disabled)return;
    e.stopImmediatePropagation();e.preventDefault();run(b.dataset.hex,JSON.parse(b.dataset.args)).catch(e=>announce(e.message));
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(state.pick||state.key||state.catalogue)){
      e.preventDefault();e.stopImmediatePropagation();clear();repaint();
    }
  },true);
  let flashKeys=[],timer;
  function flash(old,s){
    const last=s.house.research?.last;
    if(!last||old.house.research?.last?.key===last.key||last.tick!==s.tick)return;
    flashKeys=Object.values(s.town.ledger).flatMap(t=>t.rows.filter(r=>affected[last.key]?.includes(r.kind)).map(r=>r.k));
    clearTimeout(timer);timer=setTimeout(()=>{flashKeys=[];draw();},1000);
  }
  return {transfer,city,land,research,workforce,clear,select,pick,choose,flash,targets:()=>state.pick,highlights:()=>state.pick||(links.length?links:flashKeys)};
}
