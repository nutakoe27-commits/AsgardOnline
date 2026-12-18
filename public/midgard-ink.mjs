// Strategic information stays sharp at native display scale, independent of GPU resolution.
import { edgeNeighbour, col, row } from './league-map.mjs';
import { east, south, SQ } from './midgard-projection.mjs';
import { drawNorthInk } from './north-map.mjs';
import { withoutMarchers, paintCompletion, paintRemaining } from './atlas-motion.mjs';
const ink='#102f38', cream='#fff4d7', gold='#ffe090';
const deposits={Iron:'Железо',Stone:'Камень',Fish:'Рыба',Wheat:'Зерно',Cattle:'Скот',Sheep:'Овцы'};
const corners=Array.from({length:6},(_,i)=>[Math.sin(i*Math.PI/3)/SQ,-Math.cos(i*Math.PI/3)/SQ]);
function stroke(a,path,color,width) {
  a.strokeStyle=color; a.lineWidth=width; a.stroke(path);
}
function ribbon(a,chart,label,x,y,maxWidth) {
  const {k,id,city,active,owner}=label;
  const w=Math.min(a.measureText(label.text).width+14,maxWidth);
  if (x<0 || x>chart.el.clientWidth || y<0 || y>chart.el.clientHeight) return;
  x=Math.max(w/2+2,Math.min(chart.el.clientWidth-w/2-2,x));
  const h=active ? 22 : 19;
  x=Math.round(x); y=Math.round(y);
  if (chart.banners.some(b=>Math.abs(x-b.x)<(w+b.w)/2+1 && Math.abs(y-b.y)<(h+b.h)/2+1)) return;
  const box=new Path2D();
  box.roundRect(x-w/2,y-h/2,w,h,4);
  const unitColor=owner===1?'#195651':owner===0?'#852f24':'#554969';
  a.fillStyle=id!=null ? unitColor : active ? '#163b3bf5' : '#fff4dbed'; a.fill(box);
  stroke(a,box,active ? gold : '#57492fce',1.25);
  a.fillStyle=active || id!=null ? cream : ink;
  a.fillText(label.text,x,y+.5,w-10);
  chart.banners.push({k,id,city,x,y,w,h});
}

export function drawAtlas(a,chart,p,top,companies,data) {
  const {w,h,scale}=p, aiming=chart.targeting, far=scale<54;
  const grid=new Path2D(), own=new Path2D(), other=new Path2D(), fog=new Path2D();
  const destinations=new Set(chart.exits), labels=[], north=[];
  const selected=chart.focus, goal=chart.plan?.path?.at(-1);
  let focus, target;
  const side=Math.min(4,Math.max(1,Math.ceil(scale/44)));
  a.save(); a.lineJoin='round'; a.lineCap='round';
  a.textAlign='center'; a.textBaseline='middle';
  const moving=chart.motion?.moving;
  for (const [k,tile] of data) {
    const t=withoutMarchers(tile,chart.motion);
    if (!t.v && !aiming && selected!==k) continue;
    const x=east(k), z=south(k);
    if (Math.abs(x-p.x)>p.spanX+1.6 || Math.abs(z-p.z)>p.spanZ+1.6) continue;
    const [u,v]=p.screen(x,z,t.v?top(x,z):0);
    const path=new Path2D();
    for (let i=0;i<6;i++) {
      const n=edgeNeighbour(col(k),row(k),i), next=data.get(n);
      const outline=t.owner && t.owner!==next?.owner ? t.owner===1 ? own : other : null;
      const seam=t.v && !next?.v;
      const drawGrid=(chart.showGrid || aiming) && (n<0 || k<n || !next) && (aiming || t.v || next?.v);
      const [x0,z0]=corners[i], [x1,z1]=corners[(i+1)%6];
      for (let j=0;j<=side;j++) {
        const X=x+x0+(x1-x0)*j/side,Z=z+z0+(z1-z0)*j/side;
        const [sx,sy]=p.screen(X,Z,t.v || next?.v ? top(X,Z) : 0);
        if (j===0 && i===0) path.moveTo(sx,sy);
        else if (j) path.lineTo(sx,sy);
        const op=j?'lineTo':'moveTo';
        if (drawGrid) grid[op](sx,sy);
        if (outline) outline[op](sx,sy);
        if (seam) fog[op](sx,sy);
      }
    }
    path.closePath();
    if (t.rememberedOnly) { a.fillStyle='#45596236'; a.fill(path); }
    if (t.overlay) { a.fillStyle=t.overlay+'4a'; a.fill(path); }
    if (destinations.has(k)) {
      a.fillStyle='#ffd86726'; a.fill(path);
      a.beginPath(); a.arc(u,v+scale*.23,Math.max(2,scale*.038),0,Math.PI*2);
      a.fillStyle=gold; a.fill(); a.strokeStyle=ink; a.lineWidth=1.1; a.stroke();
    }
    if (k===selected && !moving?.has(chart.unit)) focus=path;
    if (k===goal) target=path;
    if (!t.v) continue;
    if (aiming && (k===selected || destinations.has(k) || chart.plan?.path?.includes(k))) continue;
    if (t.north) north.push({t,sx:u,sy:v});
    const active=k===selected;
    const text=t.c?.name || (t.marker?.[0]==='units' ? 'Караван' : t.objective ? 'Цель' :
      t.outpost && (!far || active) ? t.outpost : chart.layer==='resources' ? deposits[t.n] : '');
    if (text) labels.push({k,text,x:u,y:v+scale*p.sin*.39+6,city:!!t.c,active:active&&!chart.unit});
    if (t.units?.length) {
      const unit=t.units.find(u=>u.id===chart.unit) ?? t.units[0];
      const pos=companies.position(unit.id);
      if (!pos) continue;
      const [sx,sy]=p.screen(pos.x,pos.z,pos.y+(t.c ? .49 : .56));
      const badge=unit.owner===1?'◆ ':unit.owner===0?'✕ ':'◇ ';
      const caption=badge+(unit.label || unit.name || unit.type) + (unit.people!=null ? ' · '+unit.people : '')
        + (t.units.length>1 ? ' +'+(t.units.length-1) : '');
      // If the route goes north, keep the first arrow clear of the badge.
      const next=unit.itinerary?.[0]?.path?.[0];
      const north=next!=null && south(next)<z;
      const labelY=north && !text ? v+scale*p.sin*.40+7 : sy-Math.max(12,scale*.12);
      labels.push({k,id:unit.id,owner:unit.owner,text:caption,x:sx,y:labelY,active:unit.id===chart.unit});
    }
  }
  // Soften the transition into unexplored parchment without sampling hidden terrain.
  a.save(); a.shadowColor='#d7daca'; a.shadowBlur=Math.min(24,scale*.23);
  stroke(a,fog,'#d7daca6b',Math.max(2,scale*.092)); a.restore();
  stroke(a,grid,aiming?'#142e37a8':'#162f3b50',aiming?1.2:.78);
  for (const [line,color] of [[other,'#f1a184'],[own,'#8bdacc']]) {
    stroke(a,line,'#12393dd4',3.3); stroke(a,line,color,1.45);
  }
  for(const path of [focus,target]) if (path) {
    stroke(a,path,'#29281fef',4); stroke(a,path,gold,2.1);
  }
  if(chart.motion) {
    const at=(x,z)=>p.screen(x,z,top(x,z));
    const point=k=>at(east(k),south(k));
    for(const [k,progress] of chart.motion.builds)
      paintCompletion(a,...point(k),scale*.58,progress,p.sin,!!data.get(k)?.mini);
    paintRemaining(a,moving,point,m=>at(m.x,m.z),chart.unit);
    for(const {unit} of moving.values()) {
      const pos=companies.position(unit.id);
      if(!pos)continue;
      const [x,y]=p.screen(pos.x,pos.z,pos.y),active=unit.id===chart.unit;
      if(active) {
        const ring=new Path2D();
        ring.ellipse(x,y,scale*.39,scale*.39*p.sin,0,0,Math.PI*2);
        stroke(a,ring,'#29281fef',4); stroke(a,ring,gold,2.1);
      }
      const text='◆ '+(unit.label||unit.name||unit.type)+(unit.people!=null?' · '+unit.people:'');
      labels.push({k:unit.k,id:unit.id,owner:unit.owner,text,x,y:y-scale*.56*p.cos-Math.max(12,scale*.12),active});
    }
  }
  labels.sort((l,r)=>Number(r.active)-Number(l.active) || Number(!!r.city)-Number(!!l.city));
  for (const label of labels) {
    a.font=(label.active?'bold 13px':'600 12px')+' system-ui,sans-serif';
    ribbon(a,chart,label,label.x,label.y,Math.min(w-14, Math.max(90,scale*1.7),185));
  }
  drawNorthInk(a,chart,north,scale,p.sin);
  a.restore();
}
