import {WIDTH,HEIGHT,SEA,elevation,hexCenter,hexDistance,marchCell,travel,price,recruit,income} from './terrain.mjs';
const $=s=>document.querySelector(s);
const paths={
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
 if(o.action==='upgrade')notify('Уровень поселения повышен.');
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
 $('#markers').innerHTML=state.cities.map(c=>{
 const self=c.owner===state.me,type=self?'self':c.owner?'rival':'free', [x,y]=local(c.x,c.y);
 return '<button class="city '+type+(c.id===selected?' active':'')+'" style="left:'+x+'%;top:'+y+'%" data-id="'+c.id+'" aria-label="'+esc(c.name)+', '+(self?'ваше поселение':c.owner?'соперник':'свободное поселение')+', гарнизон '+Math.floor(c.troops)+'"><span class="pin">'+ic(self?'crown':c.owner?'castle':'hut')+'</span><span class="town">'+esc(c.name)+'<span class="count">'+n(c.troops)+'</span></span></button>';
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
 mapMarkers();details();$('#recent').innerHTML=state.log.slice(0,2).map(eventRow).join('');$('#history').innerHTML=state.log.map(eventRow).join('');
}
function tile(label,value,icon){return '<div class="tile"><span>'+label+'</span><strong><i>'+ic(icon)+'</i>'+value+'</strong></div>';}
function btn(id,cls,label,icon,disabled=false){return '<button id="'+id+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+(icon?ic(icon):'')+label+'</button>';}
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
 const owner=self?'Ваше владение':c.owner?state.owners[c.owner]:'Свободное поселение';
 let html='<div class="asidehead"><div class="sigil">'+ic(self?'crown':c.owner?'castle':'hut')+'</div><div><div class="eyebrow">'+esc(owner)+'</div><h2>'+esc(c.name)+'</h2></div></div>';
 html+='<div class="split"><span class="smalllabel">Уровень поселения</span><strong>'+n(c.level)+'</strong></div><div class="detailstats">'+tile('Гарнизон',n(c.troops),'shield')+tile('Серебро / мин',c.owner?'+'+income(c.level):'0','coin')+'</div>';
 if(self) html+='<div class="split smalllabel"><span>Набор дружины</span><strong>+'+recruit(c.level)+' / мин</strong></div>';
 if(self) html+=btn('upgrade','secondary','Улучшить · '+price(c.level)+' серебра','upgrade',state.silver<price(c.level));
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
$('#details').addEventListener('click',e=>{
 const id=e.target.closest('button')?.id;
 if(id==='upgrade')order({action:'upgrade',city:selected});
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
