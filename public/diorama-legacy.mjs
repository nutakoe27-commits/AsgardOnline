// Northern Atlas sends one record per explored hex. Records outside sight
// remember terrain and sometimes a name. Never fill them from the world seed.
import { landTroops, troopSide } from './troop-signals.mjs';
import { titleOf } from './league-council.mjs';
import { rules } from './season-rules.mjs';
import { addStats, plotYields } from './plot-yields.mjs';
import { east, south, SQ } from './midgard-projection.mjs';

const works = {
  Farm:'farm', 'Terrace farm':'farm', 'Lumber mill':'logging', Mine:'mine', 'Trading post':'tradePost',
  Camp:'camp', Pasture:'pasture', Quarry:'quarry', 'Fishing Boats':'fishery', Fort:'fort', Citadel:'fort',
  'Holy site':'shrine', 'Barbarian encampment':'camp', 'Customs house':'tradePost', Manufactory:'workshop',
};
const resourceModels = new Set(['Iron','Stone','Fish','Wheat','Cattle','Sheep']);
const modelBuildings = {
  Granary:'granary', Barracks:'barracks', Stable:'stable', Longhouse:'longhouse', Workshop:'workshop',
  Market:'market', Shrine:'shrine', Walls:'palisade', Forge:'smithy', 'Mint':'royalMint'
};
function formation(unit,me,k) {
  const side=troopSide(me,unit.owner);
  const type=rules.units[unit.type]?.unitType ?? '';
  const naval=type.includes('Water') || ['Submarine','Aircraft Carrier'].includes(type);
  const kind=naval ? 'drakkar' : unit.owner===0 ? 'raiders' : type==='Scout' ? 'scout' :
    type==='Archery'||type==='Ranged Gunpowder' ? 'archers' : type==='Mounted' ? 'cavalry' :
    unit.type==='Berserker' ? 'berserkers' : ['Hoplite','Pikeman','Spearman'].includes(unit.type) ? 'spears' :
    type==='Sword' ? 'shields' : 'levy';
  return {id:unit.id,k,hp:unit.hp,type:unit.type,kind,naval,
    owner:side==='own'?1:side==='hostile'?0:2,
    label:unit.owner===0?'Варвары':titleOf(unit.type),
    ...(Number.isInteger(unit.people) ? {people:unit.people} : {})};
}

export function legacyData(chart) {
  const me=chart.s?.me, data=new Map();
  if(!me) return data;
  const towns=new Map(me.cities.map(c=>[c.k,c]));
  for (const [k,t] of chart.data) {
    if (!t.g || t.g==='Fog') continue;
    const next={k,g:t.g,v:true,rememberedOnly:!t.v,river:t.river,n:t.n,units:[]};
    data.set(k,next);
    if(!t.v) {
      if(t.remembered?.name){
        const mark=t.remembered.kind;
        next.work={kind:mark==='village'?'village':mark==='market'?'tradePost':'city'};
        next.outpost=t.remembered.name;
      }
      continue;
    }
    if(t.owner) next.owner=t.owner===me.seat?1:2;
    const home=t.c?.owner===me.seat ? towns.get(k) : undefined;
    if(t.c) {
      const capital=!!(home?.capital || home?.buildings?.includes('Palace'));
      next.c={name:t.c.name,pop:t.c.pop,owner:home?1:2,capital,kind:capital?'capital':'city',
        buildings:home?.buildings?.map(name=>modelBuildings[name]).filter(Boolean)};
    } else if(t.village) {
      next.work={kind:'village'};
      next.outpost='Рудничный посёлок';
    } else if(t.camp) {
      next.work={kind:'camp',owner:0};
      next.outpost='Лагерь варваров';
    } else if(t.ruin) {
      next.marker=['sites','Ancient ruins'];
      next.outpost='Руины';
    } else if(works[t.work?.improvement]) {
      next.work={kind:works[t.work.improvement],improvement:t.work.improvement};
    }
    if(t.work?.road)next.work={...next.work,road:t.work.road};
    if(t.ford && !next.outpost)next.outpost='Переправа';
    next.units=landTroops(t).map(unit=>formation(unit,me,k));
    const index=next.units.findIndex(u=>u.id===(chart.observed??chart.unit));
    if(index>0)next.units.unshift(...next.units.splice(index,1));
  }
  return data;
}

// These overlays depend on the original league rules. Reuse the original yield
// paths and resource art for things with no equivalent model in Midgard.
function yieldPlate(ctx,chart,t,x,y,scale) {
  const all=plotYields(t,chart.s.me.tech);
  const bonus=addStats(addStats({...all.deposit},all.extraction),t.resourceModifiers);
  const values=chart.yields ? all.total : bonus;
  const marks=chart.yieldMarks.filter(({stat})=>values[stat]);
  if(!marks.length)return;
  const size=Math.min(13,Math.max(9,scale*.132));
  ctx.save();
  ctx.font='700 '+size+'px system-ui';
  ctx.textBaseline='middle';
  ctx.textAlign='left';
  const labels=marks.map(({stat})=>(!chart.yields && values[stat]>0?'+':'')+values[stat]);
  const widths=labels.map(text=>ctx.measureText(text).width+size+1);
  const width=widths.reduce((a,b)=>a+b,0)+4*(widths.length-1);
  for(const b of chart.banners) if(Math.abs(b.x-x)<(b.w+width)/2+3 && Math.abs(b.y-y)<b.h/2+size*.65)
    y=b.y+b.h/2+size*.65+2;
  let left=x-width/2;
  ctx.beginPath();
  ctx.roundRect(left-3,y-size*.66,width+6,size*1.32,3);
  ctx.fillStyle='#172427ed';
  ctx.fill();
  marks.forEach(({mark,ink},i)=>{
    ctx.save();
    ctx.fillStyle=ink;
    ctx.translate(left,y-size/2);
    ctx.scale(size/11,size/11);
    ctx.fill(mark,'evenodd');
    ctx.restore();
    ctx.fillStyle=ink;
    ctx.fillText(labels[i],left+size+1,y);
    left+=widths[i]+4;
  });
  ctx.restore();
}

function badge(ctx,x,y,text,r=9,color='#17484c'){
  ctx.beginPath();
  ctx.arc(x,y,r,0,2*Math.PI);
  ctx.fillStyle=color;
  ctx.fill();
  ctx.strokeStyle='#fff1d8';
  ctx.lineWidth=1.25;
  ctx.stroke();
  ctx.fillStyle='#fff9ed';
  ctx.fillText(text,x,y+.5);
}

function cityPlots(ctx,cityLand,p,top,point) {
  const {city,plot}=cityLand;
  for(const k of [...city.land,...city.buy]){
    const [x,y]=point(k);
    if(x< -p.scale || y< -p.scale || x>p.w+p.scale || y>p.h+p.scale)continue;
    const outside=!city.land.includes(k);
    ctx.beginPath();
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3;
      const X=east(k)+Math.sin(angle)*.945/SQ;
      const Z=south(k)-Math.cos(angle)*.945/SQ;
      const [u,v]=p.screen(X,Z,top(X,Z));
      if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v);
    }
    ctx.closePath();
    ctx.lineWidth=k===plot?3:1.5;
    ctx.strokeStyle=outside?'#894a25':'#185352';
    ctx.setLineDash(outside?[3,4]:[]);
    ctx.stroke();
    ctx.setLineDash([]);
    if(k===plot){ctx.fillStyle='#ffef8e50';ctx.fill()}
    const markY=y+p.scale*.146;
    ctx.beginPath();
    if(city.locks.includes(k)){
      ctx.moveTo(x,markY-5);ctx.lineTo(x+5,markY);ctx.lineTo(x,markY+5);ctx.lineTo(x-5,markY);ctx.closePath();
    }else if(city.worked.includes(k))ctx.arc(x,markY,4,0,Math.PI*2);
    else continue;
    ctx.lineWidth=1.4;ctx.fillStyle='#18474c';ctx.fill();ctx.strokeStyle='#fff5d7';ctx.stroke();
  }
}

export function legacyInk(ctx,chart,p,top) {
  if(!chart.s?.me)return;
  const point=k=>p.screen(east(k),south(k),top(east(k),south(k)));
  const {scale}=p;
  ctx.save();
  // The shared HUD already drew its pickable ribbons. Keep the overlaid plot
  // boundaries, combat lines and resource icons clear of those exact rectangles.
  if(chart.banners.length) {
    const mask=new Path2D();
    mask.rect(0,0,p.w,p.h);
    for(const b of chart.banners)mask.rect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);
    ctx.clip(mask,'evenodd');
  }
  ctx.font='700 12px system-ui';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  if(chart.cityLand)cityPlots(ctx,chart.cityLand,p,top,point);
  for(const [k,t] of chart.data){
    if(!t.v||Math.abs(east(k)-p.x)>p.spanX+1||Math.abs(south(k)-p.z)>p.spanZ+1)continue;
    const [x,y]=point(k);
    const work=t.work?.improvement;
    const occupied=t.units?.length||t.raider;
    if(!t.c && !t.village && !t.camp && !chart.targeting){
      const r=Math.max(7,Math.min(18,scale*.168));
      if(t.landmark)chart.art.token(ctx,'terrain',t.landmark,x,y,r*1.43,'#38291c','◆');
      else if(t.n && (!resourceModels.has(t.n) || work)){
        chart.art.plotMark(ctx,'resources',t.n,x-(occupied||work?scale*.252:0),y-(work?scale*.23:0),r);
      }
      if(work && !works[work]) chart.art.plotMark(ctx,'improvements',work,x+(t.n?scale*.203:0),y,r);
    }
    if(!chart.targeting && chart.showPlotYields!==false && (chart.yields || t.n && scale>45))
      yieldPlate(ctx,chart,t,x,y+scale*p.sin*.38,scale);
    if(occupied && !chart.targeting){
      const chosen=t.units?.find(u=>u.id===chart.unit)??t.units?.[0];
      if(chosen && rules.units[chosen.type]?.unitType.includes('Civilian') && scale>44){
        const r=Math.min(17,scale*.16);
        chart.art.token(ctx,'units',chosen.type,x+scale*.23,y,r,'#134c52','◆');
      }
      const hp=chosen?.hp??t.raider;
      if(hp!=null && hp<100){
        const width=Math.min(36,scale*.42);
        ctx.fillStyle='#552b2e';ctx.fillRect(x-width/2,y+scale*.133,width,4);
        ctx.fillStyle='#a5dfc2';ctx.fillRect(x-width/2,y+scale*.133,width*hp/100,4);
      }
    }
    if(t.c?.siege) badge(ctx,x-scale*.26,y-scale*.27,'!',9,'#882f37');
    if(chart.dutyGoal===k) badge(ctx,x-scale*.28,y-scale*.24,'⚑');
  }
  for(const {from,to,ranged} of chart.s.engagements||[]){
    if(!chart.data.get(from)?.v || !chart.data.get(to)?.v)continue;
    const [x,y]=point(from),[tx,ty]=point(to);
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);
    ctx.strokeStyle='#674539';ctx.lineWidth=2;
    ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);
    badge(ctx,(x+tx)/2,(y+ty)/2,ranged?'➶':'⚔',10,'#743833');
  }
  for(const u of chart.s.me.units) if((u.hold||u.orderIssue||u.trip?.paused)&&chart.data.get(u.k)?.v){
    const [x,y]=point(u.k);
    badge(ctx,x-scale*.29,y-scale*.24,'!',8,'#803527');
  }
  for(const [i,k] of (chart.suggestions||[]).entries()){
    const [x,y]=point(k);
    badge(ctx,x,y-scale*.23,String(i+1),10);
  }
  ctx.restore();
}
