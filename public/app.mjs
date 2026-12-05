import {WIDTH,HEIGHT,SEA,elevation,hexCenter,hexDistance,marchCell,travel,price,district,plotCount,PLOT_NAMES,BUILDINGS,FOUND_COST,IMPROVE_COST} from './terrain.mjs';
const $=s=>document.querySelector(s);
const paths={
 plus:"M12 5v14 M5 12h14",
 lock:"M6 10h12v10H6z M8 10V7a4 4 0 0 1 8 0v3",
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',
 book:'M5 3h13a1 1 0 0 1 1 1v16H6a3 3 0 0 1-3-3V6a3 3 0 0 1 2-3z M4 16h15 M8 7h7 M8 10h5',
 flag:'M5 21V4m0 1c5-4 9 3 15 0l-2 4 2 4c-6 3-10-4-15 0',
 shield:'M12 2l8 3v6c0 5-4 8-8 11-4-3-8-6-8-11V5z M9 12l2 2 4-5',
 march:'M3 20l6-6m-4-3 8 8m-5-6L18 3l3-1-1 4-10 10',
 upgrade:'M4 15l8-8 8 8 M4 20l8-8 8 8 M12 3v3',
 compass:'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M15.5 8.5l-2 5-5 2 2-5z M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
 focus:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 castle:'M3 21h18 M4 20V7h3v3h3V6h4v4h3V7h3v13 M9 21v-4a3 3 0 0 1 6 0v4',
 people:'M15 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M5 20v-2a7 7 0 0 1 14 0v2z M16 4a4 4 0 0 1 3 7 M20 14l2 3v3',
 coin:'M19 8c0 2-3 4-7 4S5 10 5 8s3-4 7-4 7 2 7 4z M5 8v4c0 5 14 5 14 0V8 M5 12v4c0 5 14 5 14 0v-4',
 crown:'M3 7l5 4 4-7 4 7 5-4-2 10H5z M6 20h12',
 hut:'M2 11l10-8 10 8 M5 10v10h14V10 M10 20v-6h4v6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',
};
function ic(name){return '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';}
for(const e of document.querySelectorAll('[data-i]')) e.innerHTML=ic(e.dataset.i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>Math.floor(v).toLocaleString('ru');
const fmt=t=>new Date(t).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'});
let state, rx=0, ry=0, selected=null, source=null, choose=false, pct=60, request=0, posting=false, noticeTimer;
let terrainKey='', cachedMap=null;
let domainId=null, slotChoice=-1;
const rate = value=>value.toLocaleString('ru', {maximumFractionDigits:1});
function notify(text){$('#notice').textContent=text;$('#notice').className='show';clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').className='',3300);}
async function api(path,data){
 const res=await fetch(path,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Не удалось связаться с сервером.');return result;
}
function path(kind){return '/api/'+kind+'?x='+rx+'&y='+ry;}
async function refresh(){
 const id=++request;
 try{const next=await api(path('world'));if(id!==request)return;apply(next);$('#connection').textContent='Мир онлайн';}
 catch(e){if(id===request)$('#connection').textContent='Связь потеряна';}
}
function apply(next){
 state=next;
 if(!state.owned.some(c=>c.id===source)) source=state.owned[0]?.id??null;
 if(!state.cities.some(c=>c.id===selected)) selected=state.cities.find(c=>c.id===source)?.id??null;
 render();
}
async function order(o){
 if(posting)return;
 posting=true;++request;
 try{const next=await api(path('order'),o);choose=false;
 if(o.action==='resettle'){rx=next.rx;ry=next.ry;source=next.owned[0]?.id;selected=source;}
 if(o.action==='march'){selected=source;notify('Дружина отправилась в поход.');}
 if(o.action==='upgrade')notify('Уровень здания повышен.');
 if(o.action==='found')notify('Поселение основано.');
 if(o.action==='improve')notify('Улучшение действует во всей державе.');
 apply(next);
 }catch(e){notify(e.message);await refresh();}finally{posting=false;}
}
const water=['#28464c','#2a4c53','#30565d','#345d63','#39646a','#416f73','#497b7c','#558383'];
const land=['#baaf87','#a4a587','#9b9f7e','#919978','#839373','#7d8b6c','#718262','#697c61','#73826b','#88917b','#959c86','#a5a994','#b4b6a1','#c0c2ac','#c6c9b5','#cdd0bd','#d7d9c8'];
function buildTerrain() {
 const canvas = document.createElement('canvas');
 const stepX = 12, stepY = stepX * Math.sqrt(3) / 2;
 canvas.width = WIDTH * stepX;
 canvas.height = Math.round(HEIGHT * stepY);
 const ctx = canvas.getContext('2d');
 const hex = new Path2D();
 const radius = stepX / Math.sqrt(3);
 for (let corner = 0; corner < 6; corner++) {
   const angle = (corner * 60 - 90) * Math.PI / 180;
   const x = radius * Math.cos(angle), y = radius * Math.sin(angle);
   if (corner === 0) hex.moveTo(x, y);
   else hex.lineTo(x, y);
 }
 hex.closePath();
 // Draw the adjoining cells where staggered rows cross the rectangular viewport.
 const originX = rx * WIDTH, originY = ry * HEIGHT;
 ctx.strokeStyle = 'rgba(43,63,53,.35)';
 ctx.lineWidth = 0.8;
 for (let row = -1; row <= HEIGHT; row++) {
   for (let col = -1; col <= WIDTH; col++) {
     const x = originX + col, y = originY + row;
     const h = elevation(x, y, state.seed);
     const center = hexCenter(col, row);
     ctx.setTransform(1, 0, 0, 1, center.x * stepX, center.y * stepY);
     ctx.fillStyle = h <= SEA ? water[h] : land[Math.min(land.length-1, h-SEA-1)];
     ctx.fill(hex);
     ctx.stroke(hex);
   }
 }
 return canvas;
}
function local(x, y) {
 const center = hexCenter(x, y);
 return [(center.x / WIDTH - rx) * 100, (center.y / HEIGHT - ry) * 100];
}
function drawMap(){
 if(!state)return;
 const key=[rx,ry,state.seed].join();
 if(key!==terrainKey){cachedMap=buildTerrain();terrainKey=key;}
 const c=$('#terrain'), rect=c.getBoundingClientRect(); if(!rect.width||!rect.height)return;
 const d=Math.min(window.devicePixelRatio||1,2);
 c.width=Math.round(rect.width*d);c.height=Math.round(rect.height*d);
 const g=c.getContext('2d');g.drawImage(cachedMap,0,0,c.width,c.height);
 const sc=(x,y)=>{const [px,py]=local(x,y);return [px*c.width/100,py*c.height/100];};
 function line(ax,ay,bx,by,color){g.beginPath();g.moveTo(...sc(ax,ay));g.lineTo(...sc(bx,by));g.strokeStyle=color;g.lineWidth=2*d;g.setLineDash([4*d,5*d]);g.stroke();g.setLineDash([]);}
 const home=state.owned.find(c=>c.id===source);const target=state.cities.find(c=>c.id===selected);
 for(const m of state.marches)line(m.ax,m.ay,m.bx,m.by,m.owner===state.me?'#e1c686':'#a97264');
 if(home && target && target.id!==source)line(home.x,home.y,target.x,target.y,'#f7df9d');
}
function mapMarkers(){
 const focused=document.activeElement?.closest('.city')?.dataset.id;
 const sites = state.cities.filter(c=>!c.parent);
 const chosen = state.cities.find(c=>c.id===selected);
 $('#markers').innerHTML=sites.map(c=>{
   const self=c.owner===state.me, type=self?'self':c.owner?'rival':'free', [x,y]=local(c.x,c.y);
   const village=c.kind==='village';
   const owner=self?'ваше владение':c.owner?'соперник':'нейтральное владение';
   const suburbs=state.cities.filter(v=>v.parent===c.id);
   const extent=suburbs.length?' · поселений '+suburbs.length:'';
   const badge=suburbs.length?'<span class="suburb-count'+(suburbs.some(v=>v.owner===state.me)?' allied':'')+'">'+ic('hut')+suburbs.length+'</span>':'';
   const title=(village?'Поселение ':'Город ')+c.name+', '+owner+', гарнизон '+n(c.troops)+extent;
   return '<button class="city '+type+(village?' village':'')+
     (c.id===selected || c.id===chosen?.parent?' active':'')+'" style="left:'+x+'%;top:'+y+'%" data-id="'+c.id+
     '" aria-label="'+esc(title)+'" title="'+esc(title)+'"><span class="pin">'+ic(village?'hut':'castle')+
     '</span>'+badge+'<span class="town">'+esc(c.name)+'<span class="count">'+n(c.troops)+'</span></span></button>';
 }).join('');
 if(focused)$('#markers').querySelector('[data-id="'+focused+'"]')?.focus({preventScroll:true});
 $('#fleet').innerHTML=state.marches.map(m=>{const f=Math.min(1,Math.max(0,(state.time-m.depart)/(m.arrive-m.depart)));const cell=marchCell(m,f);const [x,y]=local(cell.x,cell.y);return x<0||x>100||y<0||y>100?'':'<span class="traveler" style="left:'+x+'%;top:'+y+'%">➤ '+n(m.count)+'</span>';}).join('');
 $('#maphint').hidden=!choose;$('#maphint').textContent='Укажите поселение для похода';
 drawMap();
}
function eventRow(e){return '<div class="event"><time>'+fmt(e.time)+'</time><span class="dot"></span><span>'+esc(e.text)+'</span></div>';}
function render(){
 $('#regioncode').textContent='X '+rx+'  ·  Y '+ry;
 $('#metrics').innerHTML=[['flag','Владения',state.owned.length],['people','Дружина',state.population],['coin','Серебро',state.silver]].map(([i,l,v])=>'<div class="metric"><i>'+ic(i)+'</i><span>'+l+'</span><strong>'+n(v)+'</strong></div>').join('');
 mapMarkers();details();if($('#domain').open)renderDomain();$('#recent').innerHTML=state.log.slice(0,2).map(eventRow).join('');$('#history').innerHTML=state.log.map(eventRow).join('');
}
function tile(label,value,icon){return '<div class="tile"><span>'+label+'</span><strong><i>'+ic(icon)+'</i>'+value+'</strong></div>';}
function btn(id,cls,label,icon,disabled=false){return '<button id="'+id+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+(icon?ic(icon):'')+label+'</button>';}
function buildingControls(village) {
 const building=BUILDINGS[village.building], self=village.owner===state.me;
 let html='<div class="village-building"><h3>'+(building?building.name:'Улучшение поселения')+'</h3>';
 if(building){
   html+='<p>+'+(village.level*10)+'% · '+building.effect+' во всей державе</p>';
   if(self)html+='<button class="secondary" data-level-up="'+village.id+'" '+(state.silver<price(village.level)?'disabled':'')+'>Улучшить до ур. '+(village.level+1)+' · '+price(village.level)+' серебра</button>';
 } else if(self){
   for(const [type,item] of Object.entries(BUILDINGS)){
     html+='<button class="building-option" data-improve="'+type+'" '+(state.silver<IMPROVE_COST?'disabled':'')+'>'+
       '<i>'+ic(type==='market'?'coin':'people')+'</i><span><strong>'+item.name+'</strong><small>+10% · '+item.effect+' державы</small></span><b>'+IMPROVE_COST+' ср.</b></button>';
   }
 }else html+='<p>Специализация пока не выбрана.</p>';
 return html+'</div>';
}
const plotPositions=[[37,21],[63,21],[76,50],[63,79],[37,79],[24,50]];
function openDomain(id,slot=-1){
 domainId=id;slotChoice=slot;
 $('#domain').showModal();renderDomain();
}
function renderDomain(){
 const city=state.cities.find(c=>c.id===domainId);
 if(!city){$('#domain').close();return;}
 const previousFocus=$('#domain').contains(document.activeElement)?document.activeElement:null;
 const self=city.owner===state.me, capacity=plotCount(city.level);
 const neighbours=PLOT_NAMES.map((name,i)=>state.cities.find(c=>c.id===district(city,i).id));
 $('#domain-name').textContent=city.name;
 function hex(slot,x,y,style,icon,label,sub){
   return '<button class="plot '+style+'" data-slot="'+slot+'" aria-pressed="'+(slot===slotChoice)+'" style="left:'+x+'%;top:'+y+'%">'+
     ic(icon)+'<strong>'+esc(label)+'</strong><small>'+esc(sub)+'</small></button>';
 }
 let tiles=hex(-1,50,50,'hall','castle','Зал ярла','Ур. '+city.level);
 neighbours.forEach((v,i)=>{
   const open=i<capacity;
   const owner=v?.owner===state.me?'Ваше':v?.owner?'Соперник':'Нейтральное';
   tiles+=hex(i,...plotPositions[i],v?(v.owner===state.me?'owned':'occupied'):open?'vacant':'locked',
     v?'hut':open?'plus':'lock',v?v.name:open?'Свободно':'Закрыто',v?owner:open?'Участок':'Зал ур. '+i);
 });
 $('#plots').innerHTML=tiles;
 $('#domain-summary').innerHTML='<span>Поселения <b>'+neighbours.filter(Boolean).length+' / '+capacity+'</b></span><span>В казне <b>'+n(state.silver)+' ср.</b></span>';
 let content='';
 if(slotChoice===-1){
   content='<div class="eyebrow">Главное здание</div><h3>Зал ярла</h3><div class="split smalllabel"><span>Уровень</span><strong>'+city.level+'</strong></div>'+
     '<div class="split smalllabel"><span>Участки для поселений</span><strong>'+capacity+' / 6</strong></div>';
   if(self){
     content+='<p class="feedback">'+(capacity<6?'Следующий уровень откроет ещё один участок и увеличит доход и набор.':'Все участки открыты. Новый уровень увеличит доход и набор.')+'</p>'+
       btn('hall-upgrade','secondary','Улучшить зал · '+price(city.level)+' серебра','upgrade',state.silver<price(city.level));
   }
 }else{
   const v=neighbours[slotChoice], open=slotChoice<capacity;
   content='<div class="eyebrow">'+PLOT_NAMES[slotChoice]+'</div>';
   if(v){
     content+='<h3>'+esc(v.name)+'</h3><div class="split smalllabel"><span>'+esc(v.owner===state.me?'Ваш гарнизон':'Гарнизон')+'</span><strong>'+n(v.troops)+'</strong></div>'+buildingControls(v)+
       btn('open-village','secondary',v.owner===state.me?'Управлять дружиной':'Выбрать целью похода','march');
     if(v.owner===state.me && source && source!==v.id)content+=btn('reinforce-village','secondary','Отправить подкрепление','shield');
   }else{
     content+='<h3>'+(open?'Свободный участок':'Закрытый участок')+'</h3><p class="feedback">'+
       (open?'Здесь можно основать поселение, а затем выбрать улучшение для всей державы.':'Для строительства нужен зал ярла уровня '+slotChoice+'.')+'</p>';
     if(self && open)content+=btn('found','primary','Основать · '+FOUND_COST+' серебра','hut',state.silver<FOUND_COST);
   }
 }
 content+='<div class="realm-bonus"><span>Бонусы вашей державы</span><div>'+ic('coin')+' Доход <b>+'+state.bonus.market+'%</b></div><div>'+ic('people')+' Набор <b>+'+state.bonus.camp+'%</b></div></div>';
 $('#plot-detail').innerHTML=content;
 if(previousFocus && !previousFocus.isConnected){
   const replacement=previousFocus.id?document.getElementById(previousFocus.id):
     previousFocus.dataset.slot!==undefined?$('#plots [data-slot="'+previousFocus.dataset.slot+'"]'):null;
   if(replacement && $('#domain').contains(replacement))replacement.focus({preventScroll:true});
 }
}
function details(){
 const aside=$('#details');
 // Preserve keyboard focus and allow an active native slider or select to finish its gesture.
 if(holding)return;
 const focused=aside.contains(document.activeElement)?document.activeElement.id:null;
 const c=state.cities.find(t=>t.id===selected);
 const home=state.owned.find(t=>t.id===source);
 const mine=state.marches.filter(m=>m.owner===state.me);
 if(!c){
  aside.innerHTML='<div class="eyebrow">Регион</div><h2>Обзор владений</h2><p class="feedback">'+(choose?'Выберите на карте цель для дружины.':'Выберите поселение на карте, чтобы осмотреть его.')+'</p>'+(home?btn('tocenter','secondary','К своим владениям','focus'):mine.length?'':btn('resettle','primary','Основать новый дом','flag'))+progress(mine);
  return;
 }
 const self=c.owner===state.me;
 const city=c.kind==='city', owner=self?'Ваше владение':c.owner?state.owners[c.owner]:'Нейтральное владение';
 let html='<div class="asidehead"><div class="sigil">'+ic(city?'castle':'hut')+'</div><div><div class="eyebrow">'+(city?'Город':'Поселение')+' · '+esc(owner)+'</div><h2>'+esc(c.name)+'</h2></div></div>';
 if(city)html+='<div class="split"><span class="smalllabel">Зал ярла</span><strong>Ур. '+n(c.level)+'</strong></div>';
 html+='<div class="detailstats">'+tile('Гарнизон',n(c.troops),'shield')+tile('Серебро / мин','+'+rate(c.incomeRate),'coin')+'</div>';
 if(self)html+='<div class="split smalllabel"><span>Набор дружины</span><strong>+'+rate(c.recruitRate)+' / мин</strong></div>';
 if(city)html+=btn('open-domain','secondary','Город и окрестности','castle');
 else{
   html+=buildingControls(c);
   if(c.parent)html+=btn('parent-domain','secondary','Окрестности города','map');
 }
 html+='<div class="sep"></div>';
 if(home){
  const target=c.id!==source;
  html+='<div class="order"><h3><i>'+ic('march')+'</i>'+(target?(self?'Подкрепление':'Поход на поселение'):'Снарядить поход')+'</h3>';
  if(target)html+='<label for="origin">Откуда</label><select id="origin">'+state.owned.filter(t=>t.id!==c.id).map(t=>'<option value="'+t.id+'" '+(t.id===source?'selected':'')+'>'+esc(t.name)+' · '+n(t.troops)+'</option>').join('')+'</select>';
  html+='<label for="fraction">Доля гарнизона<strong id="percent"></strong></label><input id="fraction" type="range" min="1" max="100" value="'+pct+'"><div class="pair"><span>В поход <b id="sendcount"></b></span><span>Останется <b id="remain"></b></span></div>';
  if(target)html+='<div class="split smalllabel"><span>Путь · '+hexDistance(home,c)+' гекс.</span><b>'+travel(home,c)+' с</b></div>';
  html+='<div class="controls">'+btn(target?'dispatch':'pick','primary',target?'Отправить дружину':choose?'Выберите город на карте':'Выбрать цель',target?'march':'focus',!target&&choose)+(target||choose?btn('cancel','secondary','×',''):'')+'</div></div>';
 }else if(!mine.length)html+=btn('resettle','primary','Основать новый дом','flag');
 html+=progress(mine);
 aside.innerHTML=html;
 updateRange();
 if(focused)document.getElementById(focused)?.focus({preventScroll:true});
}
function progress(mine){return mine.length?'<div class="sep"></div><div class="order"><div class="eyebrow">Дружины в пути</div>'+mine.map(m=>'<div class="split smalllabel"><span>'+n(m.count)+' → '+esc(m.target)+'</span><b>'+Math.max(0,Math.ceil((m.arrive-state.time)/1000))+' с</b></div>').join('')+'</div>':'';}
function updateRange(){
 if(!$('#fraction'))return;
 const a=state.owned.find(c=>c.id===source);if(!a)return;
 const count=Math.floor(a.troops*pct/100);
 $('#percent').textContent=pct+'%';$('#sendcount').textContent=n(count);$('#remain').textContent=n(a.troops-count);
 if($('#dispatch'))$('#dispatch').disabled=!count;
}
let holding=false;
$('#details').addEventListener('pointerdown',e=>{if(['fraction','origin'].includes(e.target.id))holding=true;});
window.addEventListener('pointerup',()=>{holding=false;});window.addEventListener('pointercancel',()=>{holding=false;});
$('#details').addEventListener('input',e=>{if(e.target.id==='fraction'){pct=Number(e.target.value);updateRange();}});
$('#details').addEventListener('change',e=>{if(e.target.id==='origin'){holding=false;source=e.target.value;render();}});
$('#markers').addEventListener('click',e=>{const b=e.target.closest('.city');if(!b)return;selected=b.dataset.id;
 const c=state.cities.find(t=>t.id===selected);if(c.owner===state.me&&!choose)source=c.id;
 if(choose && selected!==source)choose=false;render();});
$('#close-domain').onclick=()=>$('#domain').close();
$('#domain').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.slot!==undefined){slotChoice=Number(b.dataset.slot);renderDomain();$('#plots [data-slot="'+slotChoice+'"]')?.focus({preventScroll:true});return;}
 const city=state.cities.find(c=>c.id===domainId);if(!city)return;
 const id=slotChoice>=0?district(city,slotChoice).id:city.id;
 if(b.id==='hall-upgrade')order({action:'upgrade',city:city.id});
 if(b.id==='found')order({action:'found',city:city.id,slot:slotChoice});
 if(b.dataset.improve)order({action:'improve',city:id,building:b.dataset.improve});
 if(b.dataset.levelUp)order({action:'upgrade',city:b.dataset.levelUp});
 if(b.id==='open-village'||b.id==='reinforce-village'){
   selected=id;const v=state.cities.find(c=>c.id===id);
   if(v?.owner===state.me && b.id==='open-village')source=id;
   choose=false;$('#domain').close();render();$('#details').scrollIntoView({block:'nearest'});
 }
});
$('#details').addEventListener('click',e=>{
 const id=e.target.closest('button')?.id;
 const b=e.target.closest('button'), c=state.cities.find(t=>t.id===selected);
 if(b?.dataset.improve)order({action:'improve',city:selected,building:b.dataset.improve});
 if(b?.dataset.levelUp)order({action:'upgrade',city:b.dataset.levelUp});
 if(id==='open-domain')openDomain(selected);
 if(id==='parent-domain' && c)openDomain(c.parent);
 if(id==='dispatch')order({action:'march',from:source,to:selected,percent:pct});
 if(id==='resettle')order({action:'resettle'});
 if(id==='tocenter')center();
 if(id==='pick'){choose=true;render();$('#board').scrollIntoView({block:'nearest'});}
 if(id==='cancel'){choose=false;center();}
});
async function move(x,y,sel=null){if(posting)return;rx=x;ry=y;selected=sel;await refresh();}
function center(){const c=state?.owned.find(t=>t.id===source)??state?.owned[0];if(c){choose=false;move(c.rx,c.ry,c.id);}else move(0,0);}
$('#home').onclick=center;
for(const b of document.querySelectorAll('[data-dx],[data-dy]'))b.onclick=()=>move(rx+Number(b.dataset.dx||0),ry+Number(b.dataset.dy||0));
function tab(show){$('#map-tab').hidden=!show;$('#log-tab').hidden=show;$('#tab-map').classList.toggle('active',show);$('#tab-log').classList.toggle('active',!show);if(show)drawMap();}
$('#tab-map').onclick=()=>tab(true);$('#tab-log').onclick=$('#alllog').onclick=()=>tab(false);
$('#help').onclick=()=>$('#guide').showModal();$('#guideok').onclick=()=>$('#guide').close();
new ResizeObserver(drawMap).observe($('#board'));
async function start(){
 try{const first=await api('/api/session',{});rx=first.rx;ry=first.ry;await refresh();
 setInterval(()=>{if(!document.hidden&&!posting)refresh();},1900);
 }catch(e){$('#connection').textContent='Связь потеряна';notify('Не удалось открыть мир. Повторяем подключение.');setTimeout(start,4000);}
}
start();
