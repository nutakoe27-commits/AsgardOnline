import { orderCue } from './action-sounds.mjs';
import { beginSoundAction, sound, setEnemyInView } from './game-audio.mjs';
import { installArchiveHelp } from './archive-help.mjs';
import {settlementSprite} from './settlement-art.mjs';
import {RALLY_RANGE,SCOUT_COST,SCOUT_RANGE,wallBonus,defensePower,hexDistance,travel,price,district,plotCount,PLOT_NAMES,BUILDINGS,FOUND_COST,IMPROVE_COST} from './terrain.mjs';
import {createAtlas} from './atlas.mjs';
const $=s=>document.querySelector(s);
const paths={
 ship:'M2 15q10 10 20-2l-4 1-1 3H7l-2-3z M11 14V2 M12 3c5 0 6 2 6 7h-6z',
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
let domainId=null, slotChoice=-1;
const rate = value=>value.toLocaleString('ru', {maximumFractionDigits:1});
function notify(text){$('#notice').textContent=text;$('#notice').className='show';clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').className='',3300);}
async function api(path,data){
 const res=await fetch(path,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Не удалось связаться с сервером.');return result;
}
function path(kind){
 const focus=selected?.split(':').slice(0,2).join(',');
 return '/api/'+kind+'?x='+rx+'&y='+ry+'&near=1'+(focus?'&focus='+encodeURIComponent(focus):'');
}
async function refresh(){
 const id=++request;
 try{const next=await api(path('world'));if(id!==request)return;apply(next);$('#connection').textContent='Мир онлайн';}
 catch(e){if(id===request)$('#connection').textContent='Связь потеряна';}
}
let panel='map',menu=false,initial=true,scouting=false,syncTime=0,refreshTimer,holding=false;
const markers=new Map(),travelers=new Map();
const unitCount=c=>c.troops===null?'?':n(c.troops);
const city=()=>state?.cities.find(c=>c.id===selected);
const origin=()=>state?.owned.find(c=>c.id===source);
const allegiance=c=>c.owner===state.me?'self':c.owner?'rival':'free';
const kind=c=>c.kind==='village'?'Поселение':'Город';
const ownerName=c=>c.owner===state.me?'Ваше владение':c.owner?state.owners[c.owner]:'Вольное владение';
function apply(next){
 const previous=state;state=next;syncTime=performance.now();
 const incoming=next.marches.filter(m=>m.owner!==next.me && next.owned.some(t=>t.id===m.to));
 const alarm=$('#alarm');alarm.hidden=!incoming.length;
 if(incoming.length){
   const first=incoming.reduce((a,b)=>a.arrive<b.arrive?a:b);
   alarm.querySelector('span').textContent='Атака на '+first.target;
   alarm.querySelector('b').textContent=clockLeft(first);alarm.querySelector('b').dataset.eta=first.id;
 }
 if(!origin())source=state.owned[0]?.id??null;
 if(initial){
   initial=false;selected=source;
   atlas.locate(origin()?.x??rx*128+64,origin()?.y??ry*96+48);
   if(!origin())panel='lands';
 }
 if(!city() && menu){menu=false;}
 if(previous && next.reports[0] && previous.reports[0]?.id!==next.reports[0].id){
   const r=next.reports[0];notify((r.won===(r.attacker===state.me)?'Победа':'Поражение')+' у '+r.city+'. Потери — в саге.');
 }
 atlas.setSeed(state.seed);render();
}
async function order(o){
 if(posting)return;
 beginSoundAction();
 posting=true;++request;
 try{
   const next=await api(path('order'),o);
   sound(orderCue(o));
   if(o.action==='resettle'){initial=true;rx=next.rx;ry=next.ry;panel='map';}
   if(o.action==='march'||o.action==='regroup'){panel='marches';menu=false;}
   const messages={upgrade:'Уровень здания повышен.',found:'Поселение основано.',improve:'Улучшение действует во всей державе.',scout:'Ворон принёс донесение.',train:'Умение ярла изучено.'};
   if(messages[o.action])notify(messages[o.action]);
   apply(next);
 }catch(e){sound('error');notify(e.message);await refresh();}
 finally{posting=false;if(state && (state.rx!==rx || state.ry!==ry))refresh();}
}
const atlas=createAtlas($('#board'),paintWorld,(x,y)=>{
 if(rx===x && ry===y)return;
 rx=x;ry=y;++request;clearTimeout(refreshTimer);
 refreshTimer=setTimeout(()=>{if(!posting)refresh();},120);
});
function reconcile(layer,nodes,items,make,update){
 const ids=new Set(items.map(item=>item.id));
 for(const [id,el] of nodes)if(!ids.has(id)){el.remove();nodes.delete(id);}
 for(const item of items){
   let el=nodes.get(item.id);
   if(!el){el=make(item);nodes.set(item.id,el);layer.append(el);}
   update(el,item);
 }
}
function mapMarkers(){
 reconcile($('#markers'),markers,state.cities.filter(c=>!c.parent),c=>{
   const el=document.createElement('button');el.dataset.id=c.id;
   el.innerHTML='<canvas width="232" height="204" aria-hidden="true"></canvas><span class="flagline"><b class="level"></b><strong></strong></span><span class="town-name"></span>';
   el.querySelector('.town-name').textContent=c.name;return el;
 },(el,c)=>{
   const type=allegiance(c),village=c.kind==='village',fort=c.level>1||type!=='free';
   const active=c.id===selected||c.id===city()?.parent;
   el.className='city '+type+(village?' village':'')+(active?' active':'');
   const key=[type,village,fort].join(',');
   if(el.dataset.sprite!==key){
     const g=el.querySelector('canvas').getContext('2d');g.clearRect(0,0,232,204);
     g.drawImage(settlementSprite(type,village,fort),0,0);el.dataset.sprite=key;
   }
   el.querySelector('.level').textContent=c.level;el.querySelector('strong').textContent=unitCount(c);
   el.title=kind(c)+' '+c.name+' · '+ownerName(c)+' · Гарнизон '+unitCount(c);
   el.setAttribute('aria-label',el.title);el.setAttribute('aria-pressed',String(active));
 });
 reconcile($('#fleet'),travelers,state.marches,()=>{const el=document.createElement('span');el.className='traveler';return el;},
   (el,m)=>{el.innerHTML=ic('ship')+n(m.count);});
 renderActions();atlas.invalidate();
}
function renderActions(){
 const c=city(),bar=$('#actions');
 bar.hidden=!menu || !c || panel!=='map';
 if(bar.hidden)return;
 const actions=c.owner===state.me?
   [[c.kind==='city'?'domain':'info',c.kind==='city'?'Город':'Осмотр','castle'],['pick','В поход','march'],['rally','Сбор','flag']]:
   [['info','Осмотр','book'],['attack','Поход','march'],...(c.owner?[['intel','Разведка','compass']]:[])];
 const key=c.id+actions.map(a=>a[0]).join(',');
 if(bar.dataset.key!==key){
   bar.innerHTML=actions.map(([id,label,icon])=>'<button data-act="'+id+'">'+ic(icon)+'<span>'+label+'</span></button>').join('');
   bar.dataset.key=key;
 }
}
function position(el,p,w,h){
 el.hidden=p.x<0 || p.x>w || p.y<0 || p.y>h;
 if(!el.hidden){el.style.left=p.x+'px';el.style.top=p.y+'px';}
}
function paintWorld(g,{cell,w,h,x,y,zoom,strategic}){
 const target=city(),home=origin(),bar=$('#actions');
 $('#board').style.setProperty('--piece',Math.max(45,Math.min(118,zoom*9.5))+'px');
 const route=(a,b,color)=>{
   g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.setLineDash([5,6]);g.strokeStyle='#283c32ab';g.lineWidth=4;g.stroke();g.lineWidth=2;g.strokeStyle=color;g.stroke();g.setLineDash([]);
 };
 $('#board').classList.toggle('strategic',strategic);
 $('#map-scale').textContent=strategic?'Обзор земель · нажмите, чтобы приблизить':'Карта мира';
 if(strategic){
   for(const t of state.holdings){
     const p=cell(t.x,t.y);if(p.x<0||p.x>w||p.y<0||p.y>h)continue;
     const mine=t.owner===state.me;g.fillStyle=mine?'#1b655e':'#954d43';g.strokeStyle='#f6dfad';g.lineWidth=1.6;
     g.beginPath();g.moveTo(p.x,p.y+4);g.lineTo(p.x-4,p.y);g.lineTo(p.x,p.y-5);g.lineTo(p.x+4,p.y);g.closePath();g.fill();g.stroke();
   }
 }
 for(const c of state.cities){
   if(c.parent)continue;
   const el=markers.get(c.id);if(!el)continue;
   const p=cell(c.x,c.y);position(el,p,w,h);
   if(el.hidden || strategic)continue;
   if(c.owner || c.id===selected){
     const r=Math.max(20,zoom*(c.owner?4:2.7));
     g.beginPath();
     for(let k=0;k<6;k++){const a=(k+.5)*Math.PI/3;const bx=p.x+r*Math.cos(a),by=p.y+r*.83*Math.sin(a);if(k)g.lineTo(bx,by);else g.moveTo(bx,by);}
     g.closePath();g.fillStyle=c.owner===state.me?'#2a878028':c.owner?'#ba4f3d28':'#ede0a836';g.fill();
     g.strokeStyle=c.id===selected?'#fff3bf':c.owner===state.me?'#36837d':'#a85645';g.lineWidth=c.id===selected?2.4:1.4;g.stroke();
   }
 }
 if(strategic)bar.hidden=true;
 if(!strategic && target && menu && panel==='map'){
   const p=cell(target.x,target.y);
   if(p.x<0||p.x>w||p.y<0||p.y>h)bar.hidden=true;
   else{bar.hidden=false;const bw=bar.offsetWidth;
     bar.style.left=Math.max(bw/2+5,Math.min(w-bw/2-5,p.x))+'px';
     bar.style.top=Math.max(65,Math.min(h-115,p.y+Math.min(28,zoom*2.3)))+'px';}
 }
 const now=state.time+performance.now()-syncTime;
 let enemyVisible=false;
 for(const m of state.marches){
   const a=cell(m.ax,m.ay),b=cell(m.bx,m.by);route(a,b,m.owner===state.me?'#fff0ac':'#e5a490');
   const f=Math.min(1,Math.max(0,(now-m.depart)/(m.arrive-m.depart)));
   const el=travelers.get(m.id), p={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
   if(el){
     position(el,p,w,h);
     if(m.owner!==state.me && p.x>=0 && p.x<w && p.y>=0 && p.y<h)enemyVisible=true;
   }
 }
 setEnemyInView(enemyVisible);
 if(panel==='attack' && home && target)route(cell(home.x,home.y),cell(target.x,target.y),'#fff1bd');
 $('#regioncode').textContent=Math.floor(x)+' · '+Math.floor(y);
 const units=strategic?50:5;$('#scale-text').textContent=units+' переходов';$('#ruler').style.width=(units*zoom)+'px';$('#board').classList.toggle('overview',zoom<7);
}
function render(){
 $('#house-name').textContent=state.name;
 $('#scout').disabled=scouting || !state.owned.length;
 $('#metrics').innerHTML=[['coin',state.silver,'Серебро'],['people',state.population,'Воины'],['flag',state.owned.length,'Владения']].map(([i,v,t])=>'<div title="'+t+'">'+ic(i)+'<b>'+n(v)+'</b><small>'+t+'</small></div>').join('');
 const marches=state.marches.filter(m=>m.owner===state.me || state.owned.some(t=>t.id===m.to)).length;
 $('#march-count').textContent=marches;$('#march-count').hidden=!marches;
 $('#maphint').hidden=!choose;mapMarkers();renderPanel();if($('#domain').open)renderDomain();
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
     content+='<h3>'+esc(v.name)+'</h3><div class="split smalllabel"><span>'+esc(v.owner===state.me?'Ваш гарнизон':'Гарнизон')+'</span><strong>'+unitCount(v)+'</strong></div>'+buildingControls(v)+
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
const buildingsOf=id=>state.cities.filter(c=>c.parent===id);
const getTown=id=>state.cities.find(c=>c.id===id)??state.owned.find(c=>c.id===id);
const ownMarches=()=>state.marches.filter(m=>m.owner===state.me);
const clockLeft=m=>Math.max(0,Math.ceil((m.arrive-state.time-performance.now()+syncTime)/1000))+' с';
function roster(c,icon,sub){
 return '<button class="list-row" data-site="'+c.id+'"><i>'+ic(icon)+'</i><span><b>'+esc(c.name)+'</b><small>'+sub+'</small></span><strong>'+unitCount(c)+'</strong> ›</button>';
}
function info(c){
 let html='<div class="card-stats">'+tile('Гарнизон',unitCount(c),'shield')+tile('Уровень',n(c.level),'castle')+tile('Серебро / мин',rate(c.incomeRate),'coin')+'</div>';
 if(c.kind==='city')html+='<p>Укрепления зала <b>+'+wallBonus(c)+'% к защите</b></p>';
 if(c.owner===state.me)html+='<p>Набор дружины <b>+'+rate(c.recruitRate)+' / мин</b></p>';
 if(c.kind==='city')html+=btn('open-domain','secondary','Зал ярла и поселения · '+buildingsOf(c.id).length,'castle');
 else html+=buildingControls(c)+(c.parent?btn('parent-domain','secondary','Город и окрестности','map'):'');
 if(c.owner===state.me)html+=btn('choose-destination','primary','Выбрать цель для дружины','march');
 if(c.owner!==state.me && origin())html+=btn('prepare','primary','Подготовить поход','march');
 return html;
}
function attack(c){
 const home=origin(),self=c.owner===state.me;
 if(!home||home.id===c.id)return '<p>Выберите другое владение для отправки дружины.</p>';
 const opts=state.owned.filter(t=>t.id!==c.id).map(t=>'<option value="'+t.id+'" '+(t.id===source?'selected':'')+'>'+esc(t.name)+' · '+n(t.troops)+'</option>').join('');
 return '<div class="versus"><i>'+ic('flag')+'</i><div><small>Ваша дружина</small><select id="origin" aria-label="Откуда выступать">'+opts+'</select></div><b>→</b><div><small>'+esc(ownerName(c))+'</small><strong>'+esc(c.name)+'</strong></div><i>'+ic('shield')+'</i></div>'+
 '<div class="split"><label for="fraction">Доля гарнизона</label><strong id="percent">'+pct+'%</strong></div><input type="range" id="fraction" min="1" max="100" value="'+pct+'">'+
 '<div class="pair"><span>В поход <b id="sendcount"></b></span><span>Останется <b id="remain"></b></span><span>'+ic('clock')+' <b id="trip-time"></b></span></div>'+
 (self?'':'<div id="balance"></div>')+
 btn('dispatch','primary',self?'Отправить подкрепление':'Отправить дружину','march');
}
function rangeUpdate(){
 if(!$('#fraction')||!origin())return;
 const c=city(),home=origin(),count=Math.floor(home.troops*pct/100);
 $('#percent').textContent=pct+'%';$('#sendcount').textContent=n(count);$('#remain').textContent=n(home.troops-count);
 $('#dispatch').disabled=count<1;$('#trip-time').textContent=travel(home,c,count)+' с';
 if($('#balance')){
   const power=defensePower({...c,level:c.scoutedLevel??c.level},c.troops??0),diff=count-power;
   $('#balance').textContent=c.troops===null?'Численность врага неизвестна. Можно послать ворона.':
     (c.scouted!=null?'По донесению в '+fmt(c.scouted)+' · ':'Защита '+n(power)+' · ')+(diff>0?'перевес +'+n(diff):'для захвата нужно ещё '+n(1-diff));
   $('#balance').dataset.favour=String(c.troops!==null && diff>0);
 }
}
function rally(c){
 const nearby=state.owned.filter(o=>o.id!==c.id && hexDistance(c,o)<=RALLY_RANGE && o.troops>=2);
 return '<p>Половина гарнизона каждого вашего владения в радиусе 65 переходов выступит к '+esc(c.name)+'. Отряды прибудут по мере прохождения пути.</p>'+
 (nearby.length?'<div class="list">'+nearby.map(o=>'<div class="record"><b>'+esc(o.name)+'</b><span>'+n(Math.floor(o.troops/2))+' воинов · '+travel(o,c,Math.floor(o.troops/2))+' с</span></div>').join('')+'</div>':'<p>Для сбора нужно второе владение с двумя воинами в пределах радиуса.</p>')+
 btn('gather','primary','Подтвердить сбор · '+n(nearby.reduce((t,o)=>t+Math.floor(o.troops/2),0)),'flag',!nearby.length);
}
let reportTab = 'battle', marchTab = 'all';
function trayTabs(key, choices, current) {
 return '<div class="tray-toolbar">' + choices.map(([id,label]) => '<button data-' + key + '="' + id + '" aria-pressed="' +
   (id === current) + '">' + label + '</button>').join('') + '</div>';
}
function reports(){
 const cards=state.reports.map(r=>{
   const victory=r.won===(r.attacker===state.me),youAttack=r.attacker===state.me;
   return '<article class="battle"><div class="split"><b>'+esc(r.city)+'</b><time>'+fmt(r.time)+'</time></div><strong>'+ (victory?'Победа':'Поражение')+' · '+(youAttack?'Нападение':'Оборона')+'</strong><p>В походе '+n(r.attack)+' · Гарнизон '+n(r.defense)+' · Сила обороны '+n(r.power??r.defense)+' · Потери атакующих '+n(r.attackLoss??r.loss)+' · Потери защитников '+n(r.defenseLoss??r.loss)+' · Гарнизон после боя '+n(r.survivors)+'</p></article>';
 }).join('');
 return trayTabs('reports',[['battle','Отчёты о боях'],['world','Хроника мира']],reportTab) +
 (reportTab === 'battle' ? (cards||'<p>Здесь появятся ваши отчёты о боях.</p>') : '<div class="list">'+state.log.map(e=>'<div class="record"><time>'+fmt(e.time)+'</time><span>'+esc(e.text)+'</span></div>').join('')+'</div>');
}
function renderPanel(){
 const c=city(),house=origin();
 if(['info','intel','rally','attack'].includes(panel)&&!c)panel='map';
 if(panel==='rally' && c.owner!==state.me)panel='info';
 const tray=$('#tray');tray.hidden=panel==='map';document.body.dataset.panel=panel;
 for(const b of document.querySelectorAll('.dock button'))b.classList.toggle('active',b.dataset.panel===panel);
 if(tray.hidden||holding)return;
 const el=$('#details'),focused=el.contains(document.activeElement)?document.activeElement.id:null;
 let heading='',type='',html='';
 if(panel==='info'){type=kind(c)+' · '+ownerName(c);heading=c.name;html=info(c);}
 if(panel==='attack'){type=c.owner===state.me?'Подкрепление':'Военный совет';heading='Поход на '+c.name;html=attack(c);}
 if(panel==='intel'){
   type='Разведка';heading=c.name;
   html=c.scouted!=null?'<div class="card-stats">'+tile('Гарнизон',unitCount(c),'shield')+tile('Сила обороны',n(defensePower({...c,level:c.scoutedLevel??c.level})),'castle')+tile('Время',fmt(c.scouted),'clock')+'</div>':'<p>Ворон узнает численность гарнизона. Дальность полёта — 128 переходов от ближайшего вашего владения.</p>';
   const reachable=state.owned.some(t=>hexDistance(t,c)<=SCOUT_RANGE);
   html+=btn('recon','secondary',reachable?'Послать ворона · 4 серебра':'За пределами разведки','compass',state.silver<SCOUT_COST||!reachable||!c.owner||c.owner===state.me)+btn('prepare','primary','Подготовить поход','march',!house);
 }
 if(panel==='rally'){type='Сбор дружин';heading=c.name;html=rally(c);}
 if(panel==='lands'){
   type=state.name;heading='Ваши владения';
   html='<div class="list">'+state.owned.map(t=>roster(t,'castle',t.x+' · '+t.y)).join('')+'</div>';
   if(!state.owned.length)html+='<p>Все владения потеряны.</p>'+btn('resettle','primary','Основать новый дом','flag',!!ownMarches().length);
 }
 if(panel==='marches'){
   type='Дружины в пути';heading='Походы';
   const visible=state.marches.filter(m=>m.owner===state.me ? marchTab!=='incoming' : marchTab!=='own' && state.owned.some(t=>t.id===m.to));
   html=visible.length?'<div class="list">'+visible.map(m=>'<div class="record"><i>'+ic('ship')+'</i><span><b>'+esc(m.target)+'</b><small>'+(m.owner===state.me?'Ваша дружина':'Входящая дружина')+' · '+n(m.count)+' воинов</small></span><strong data-eta="'+m.id+'">'+clockLeft(m)+'</strong></div>').join('')+'</div>':marchTab==='incoming'?'<p>К вашим владениям никто не движется.</p>':'<p>Дружины в гарнизонах. Выберите владение на карте, чтобы подготовить поход.</p>';
 }
 if(panel==='marches')html=trayTabs('marches',[['all','Все походы'],['own','Свои'],['incoming','Входящие']],marchTab)+html;
 if(panel==='reports'){type=state.name;heading='Сага походов';html=reports();}
 if(panel==='house'){
   type='Совет ярла';heading=state.name;
   html='<div class="card-stats">'+tile('Завоевания',state.renown,'flag')+tile('Знаки славы',state.points,'crown')+'</div><p>Первый захват каждого владения даёт знак славы. Вложите его в умение, действующее на всю державу.</p>'+
   [['trade','Торговые пути','Доход серебра'],['levy','Созыв тинга','Набор войска']].map(([k,title,desc])=>'<button class="building-option" data-skill="'+k+'" '+(!state.points?'disabled':'')+'><i>'+ic(k==='trade'?'coin':'people')+'</i><span><b>'+title+'</b><small>'+desc+' · +'+((state.skills[k]??0)*5)+'% → +'+(((state.skills[k]??0)+1)*5)+'%</small></span><b>1 знак</b></button>').join('');
 }
 $('#tray-title').textContent=heading;$('#tray-type').textContent=type;el.innerHTML=html;
 rangeUpdate();if(focused)document.getElementById(focused)?.focus({preventScroll:true});
}
function show(next){
 panel=next;menu=false;choose=false;render();$('#details').scrollTop=0;
 if(['attack','intel','rally','info'].includes(next) && city()){
   const rect=$('#tray').getBoundingClientRect(),safeTop=innerWidth<740?175:70;
   const aim=Math.max(75,(safeTop+rect.top)/2);
   atlas.frame(city().x,city().y,innerHeight/2-aim);
 }
}
function selectSite(c,asTarget=false){
 if(!c)return;
 beginSoundAction();sound('land');
 selected=c.id;
 if(!asTarget && c.owner===state.me)source=c.id;
 choose=false;menu=!asTarget;panel=asTarget?'attack':'map';
 atlas.inspect(c.x,c.y);if(asTarget)show('attack');else render();
}
$('#markers').onclick=e=>{
 const id=e.target.closest('button')?.dataset.id;if(!id)return;
 selectSite(getTown(id),choose && id!==source);
};
$('#board').addEventListener('click',e=>{
 if(e.target.closest('button') || !state)return;
 if($('#board').classList.contains('strategic')){atlas.inspectAt(e.clientX,e.clientY);return;}
 if(menu||panel!=='map'){show('map');}
});
$('#actions').onclick=e=>{
 const cmd=e.target.closest('button')?.dataset.act,c=city();if(!cmd||!c)return;
 if(cmd==='domain'){openDomain(c.id);return;}
 if(cmd==='pick'){source=c.id;show('map');choose=true;render();return;}
 show(cmd);
};
$('#details').addEventListener('pointerdown',e=>{if(['fraction','origin'].includes(e.target.id))holding=true;});
for(const event of ['pointerup','pointercancel'])window.addEventListener(event,()=>{holding=false;});
$('#details').oninput=e=>{if(e.target.id==='fraction'){pct=Number(e.target.value);rangeUpdate();}};
$('#details').onchange=e=>{if(e.target.id==='origin'){source=e.target.value;holding=false;render();}};
$('#details').onclick=async e=>{
 const b=e.target.closest('button');if(!b || posting)return;
 if(b.dataset.reports || b.dataset.marches){
   if(b.dataset.reports) reportTab=b.dataset.reports;
   else marchTab=b.dataset.marches;
   renderPanel();
   $('#details [aria-pressed="true"]')?.focus({preventScroll:true});
   return;
 }
 const c=city();
 if(b.dataset.site){
   const t=getTown(b.dataset.site);selected=t.id;source=t.id;atlas.locate(t.x,t.y);
   if(!city()){await refresh();}
   selectSite(city());return;
 }
 if(b.dataset.skill)order({action:'train',skill:b.dataset.skill});
 if(b.id==='resettle')order({action:'resettle'});
 if(!c)return;
 if(b.dataset.improve)order({action:'improve',city:c.id,building:b.dataset.improve});
 if(b.dataset.levelUp)order({action:'upgrade',city:c.id});
 if(b.id==='open-domain'||b.id==='parent-domain')openDomain(c.parent??c.id);
 if(b.id==='choose-destination'){source=c.id;show('map');choose=true;render();}
 if(b.id==='prepare')show('attack');
 if(b.id==='recon')order({action:'scout',city:c.id});
 if(b.id==='dispatch')order({action:'march',from:source,to:c.id,percent:pct});
 if(b.id==='gather')order({action:'regroup',city:c.id,percent:50});
};
$('#close-domain').onclick=()=>$('#domain').close();
$('#domain').onclick=e=>{
 const b=e.target.closest('button');if(!b||posting)return;
 if(b.dataset.slot!==undefined){slotChoice=Number(b.dataset.slot);renderDomain();return;}
 const town=getTown(domainId);if(!town)return;
 const id=slotChoice>=0?district(town,slotChoice).id:town.id;
 if(b.id==='hall-upgrade')order({action:'upgrade',city:town.id});
 if(b.id==='found')order({action:'found',city:town.id,slot:slotChoice});
 if(b.dataset.improve)order({action:'improve',city:id,building:b.dataset.improve});
 if(b.dataset.levelUp)order({action:'upgrade',city:id});
 if(b.id==='open-village'||b.id==='reinforce-village'){
   const v=getTown(id);$('#domain').close();selected=id;
   if(v.owner===state.me && b.id==='open-village'){source=id;show('info');}else show('attack');
 }
};
$('#scout').onclick=async()=>{
 const home=origin();if(!home || posting || scouting)return;
 scouting=true;$('#scout').disabled=true;
 const choice=selected,oldPanel=panel,before=request;
 try{
   const near=await api('/api/world?near=1&x='+home.rx+'&y='+home.ry);
   if(choice!==selected||oldPanel!==panel||source!==home.id||before!==request)return;
   const targets=near.cities.filter(c=>!c.owner&&!c.parent&&!near.marches.some(m=>m.owner===near.me && m.to===c.id));
   const t=targets.sort((a,b)=>hexDistance(a,home)-hexDistance(b,home))[0];
   if(!t){notify('Поблизости нет свободных владений.');return;}
   apply(near);selectSite(t);
 }catch(e){notify(e.message);}
 finally{scouting=false;$('#scout').disabled=!state?.owned.length;}
};
$('#home').onclick=async()=>{if(!state)return;const t=origin();if(!t){show('lands');return;}selected=t.id;atlas.locate(t.x,t.y);if(!city())await refresh();selectSite(city());};
$('#alarm').onclick=()=>show('marches');
$('#house').onclick=()=>{if(state)show('house');};
$('#close-tray').onclick=()=>show('map');
for(const b of document.querySelectorAll('.dock button'))b.onclick=()=>{if(state)show(b.dataset.panel===panel?'map':b.dataset.panel);};
$('#zoom-in').onclick=()=>atlas.zoom(1.25);$('#zoom-out').onclick=()=>atlas.zoom(.8);
$('#help').onclick=()=>$('#guide').showModal();$('#guideok').onclick=()=>$('#guide').close();
window.addEventListener('keydown',e=>{if(e.key==='Escape' && state && !document.querySelector('dialog[open]'))show('map');});
setInterval(()=>{
 if(document.hidden||!state?.marches.length)return;
 atlas.invalidate();for(const el of document.querySelectorAll('[data-eta]')){
   const m=state.marches.find(m=>String(m.id)===el.dataset.eta);if(m)el.textContent=clockLeft(m);
 }
},180);
async function start(){
 try{const first=await api('/api/session',{});rx=first.rx;ry=first.ry;await refresh();
 setInterval(()=>{if(!document.hidden&&!posting&&!scouting)refresh();},1900);
 }catch(e){$('#connection').textContent='Связь потеряна';notify('Не удалось открыть мир. Повторяем подключение.');setTimeout(start,4000);}
}
start();

installArchiveHelp();
