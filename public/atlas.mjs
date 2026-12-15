import {WIDTH,HEIGHT,SEA,elevation,relief,hexCenter} from './terrain.mjs';
import {sagaDisplay} from './diorama-saga.mjs';

const pitch=Math.sqrt(3)/2,patchSize=24,grainX=16,grainY=14;
// Textures are deterministic in world space, including the features crossing patch edges.
const colors=['#649393','#6e9c9a','#79a6a2','#83afa9','#92bcb3','#a0c4bb','#accdc2','#b9d4c4','#e7d8b3','#e0d6b1','#d8d4af','#cdd0a9','#c5cba4','#bac6a3','#adc0a2','#a6bba0','#a0b59a','#a6b49b','#b0b8a0','#b9bca5','#c1c0ab','#c9c5b2','#d3cdbb','#dfd8c6','#eae1cf','#f3ebd8'];
const shades=colors.map((color,i)=>{
 const rgb=Number.parseInt(color.slice(1),16),end=Number.parseInt(colors[Math.min(i+1,colors.length-1)].slice(1),16);
 return Array.from({length:16},(_,k)=>{
   const mix=i===SEA?0:k/16;
   return '#'+[16,8,0].map(shift=>Math.round(((rgb>>shift)&255)*(1-mix)+((end>>shift)&255)*mix).toString(16).padStart(2,'0')).join('');
 });
});
function pigment(value){
 const i=Math.floor(value);return shades[Math.min(i,shades.length-1)][Math.min(15,Math.floor((value-i)*16))];
}
function overviewTile(rx,ry,seed,step){
 const tile=document.createElement('canvas');const width=WIDTH/step,height=HEIGHT/step;tile.width=width;tile.height=height;
 const g=tile.getContext('2d'),pixels=g.createImageData(width,height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const rgb=Number.parseInt(pigment(relief(rx*WIDTH+(x+.5)*step,ry*HEIGHT+(y+.5)*step,seed)).slice(1),16);
   const i=(x+y*width)*4;pixels.data[i]=rgb>>16;pixels.data[i+1]=(rgb>>8)&255;pixels.data[i+2]=rgb&255;pixels.data[i+3]=255;
 }
 g.putImageData(pixels,0,0);return tile;
}
const clamp=(x,lo,hi)=>Math.min(Math.max(x,lo),hi);
function salt(x,y,seed){
 let z=Math.imul(x^seed,374761393)+Math.imul(y,668265263);
 z=Math.imul(z^(z>>>13),1274126177);return ((z^(z>>>16))>>>0)/4294967296;
}
function polygon(g,color,v){
 g.fillStyle=color;g.beginPath();g.moveTo(v[0],v[1]);
 for(let i=2;i<v.length;i+=2)g.lineTo(v[i],v[i+1]);g.closePath();g.fill();
}
function pine(g,x,y,size){
 g.save();g.translate(x,y);g.scale(size,size);
 polygon(g,'#3659423d',[-2,2,11,-1,17,3,3,5]);
 polygon(g,'#594e36',[-1,4,1,4,2,-6,-1,-6]);
 polygon(g,'#416752',[-7,0,-4,-4,-6,-4,-2,-11,-4,-10,0,-19,4,-10,3,-10,7,-4,5,-4,8,0,1,2]);
 polygon(g,'#628666',[-7,0,-4,-4,-6,-4,-2,-11,-4,-10,0,-19,0,-9,-2,-5,0,-6,-1,0]);
 g.restore();
}
function peak(g,x,y,size){
 g.save();g.translate(x,y);g.scale(size,size);
 polygon(g,'#657b635c',[-13,4,0,-20,16,-4,23,4,7,6]);
 polygon(g,'#828b7f',[-17,4,-7,-9,0,-23,9,-9,17,3,6,5,-5,4]);
 polygon(g,'#a9b09c',[-17,4,-7,-9,0,-23,-1,-10,-5,-3,-4,0,-11,2]);
 polygon(g,'#e8ead5',[-7,-9,0,-23,7,-11,4,-13,3,-10,0,-15,-3,-9,-3,-12]);g.restore();
}
function paintPatch(px,py,seed){
 const c=document.createElement('canvas'),g=c.getContext('2d');
 c.width=patchSize*grainX;c.height=patchSize*grainY;
 const corners=[[0,-2/3],[.5,-1/3],[.5,1/3],[0,2/3],[-.5,1/3],[-.5,-1/3]];
 const hex=new Path2D();corners.forEach(([x,y],i)=>i?hex.lineTo(x*grainX,y*grainY):hex.moveTo(x*grainX,y*grainY));hex.closePath();
 for(let j=-1;j<=patchSize;j++)for(let i=-1;i<=patchSize;i++){
   const x=px*patchSize+i,y=py*patchSize+j,value=relief(x,y,seed),h=Math.floor(value),s=salt(x,y,seed);
   const at=hexCenter(i,j);g.setTransform(1,0,0,1,at.x*grainX,at.y*grainY);
   g.fillStyle=pigment(value);g.fill(hex);g.strokeStyle=g.fillStyle;g.lineWidth=1.15;g.stroke(hex);
   g.strokeStyle=h<=SEA?'#20485910':'#36503320';g.lineWidth=.75;g.stroke(hex);
   if(h<=SEA){
     const odd=y&1,near=[[odd,-1],[1,0],[odd,1],[odd-1,1],[-1,0],[odd-1,-1]];
     g.beginPath();
     if(h>=SEA-1)for(let k=0;k<6;k++)if(elevation(x+near[k][0],y+near[k][1],seed)>SEA){
       const a=corners[k],b=corners[(k+1)%6];g.moveTo(a[0]*grainX,a[1]*grainY);g.lineTo(b[0]*grainX,b[1]*grainY);
     }
     g.strokeStyle='#e2e3b5';g.lineWidth=2.6;g.stroke();
     if(s<.05){g.beginPath();g.moveTo(-5,1);g.quadraticCurveTo(-2,-1,0,1);g.quadraticCurveTo(2,2,5,0);g.strokeStyle='#c8e0cb9c';g.lineWidth=1.15;g.stroke();}
   }else if(s<.13){
     g.strokeStyle='#78895280';g.lineWidth=1;g.beginPath();g.moveTo(-2,1);g.lineTo(-3,-1);g.moveTo(-1,1);g.lineTo(1,-2);g.stroke();
   }
 }
 g.setTransform(1,0,0,1,0,0);
 for(let j=-3;j<=patchSize+3;j++)for(let i=-3;i<=patchSize+3;i++){
   const x=px*patchSize+i,y=py*patchSize+j,s=salt(x,y,seed+9);
   if(s>.41)continue;
   const h=elevation(x,y,seed);if(h<12)continue;
   const at=hexCenter(i,j),cx=(at.x+s*.4)*grainX,cy=(at.y+s*.3)*grainY;
   if(h>=19 && s<.20)peak(g,cx,cy,.72+s*2.2+(h-19)*.06);
   else if(h>=12 && h<18 && salt(Math.floor(x/5),Math.floor(y/5),seed+2)>.30)pine(g,cx,cy,.72+s*1.55);
 }
 return c;
}

export function createAtlas(board,paintOverlay,onRegion,selection){
  const canvas=board.querySelector('#terrain'),g=canvas.getContext('2d'),cache=new Map(),coarse=new Map();
  let x=WIDTH/2,y=HEIGHT/2,zoom=9,w=0,h=0,seed=null,frame=0,dragged=false,blockClick=false;
  let lastRegion='',detailFloor=4;
  const fingers=new Map();
  let overview=9;
  const display=sagaDisplay(canvas,invalidate,detailed=>{
    if(detailed){overview=Math.min(zoom,30);zoom=display.close();}
    else zoom=overview;
    changed();
  });
  function screen(col,row){
    return {x:w/2+(col-x)*zoom,y:h/2+(row-y)*zoom*pitch};
  }
  function cell(col,row){const c=hexCenter(col,row);return screen(c.x,c.y);}
  function invalidate(){if(!frame)frame=requestAnimationFrame(draw);}
  function changed(){
    x=clamp(x,-1000000*WIDTH,1000001*WIDTH-1);y=clamp(y,-1000000*HEIGHT,1000001*HEIGHT-1);
    const rx=Math.floor(x/WIDTH),ry=Math.floor(y/HEIGHT),key=rx+','+ry;
    if(key!==lastRegion && seed!==null){lastRegion=key;onRegion(rx,ry);}
    invalidate();
  }
  function draw(){
    frame=0;
    if(seed===null || !w || !h)return;
    const d=Math.min(devicePixelRatio||1,2), cw=Math.round(w*d),ch=Math.round(h*d);
    if(canvas.width!==cw || canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
    g.setTransform(1,0,0,1,0,0);
    const dx=cw/w,dy=ch/h;
    g.setTransform(dx,0,0,dy,0,0);
    const projected=display.draw(g,{x,y,w,h,zoom,...selection()});
    if(projected){
      paintOverlay(g,{cell:projected,w,h,x,y,zoom,strategic:false,detailed:true});
      return;
    }
    g.setTransform(1,0,0,1,0,0);
    const left=x-w/(2*zoom),top=y-h/(2*zoom*pitch);
    const strategic=zoom<detailFloor,tw=strategic?WIDTH:patchSize,th=strategic?HEIGHT:patchSize;
    const textures=strategic?coarse:cache,limit=strategic?384:100,step=zoom>2?1:2;
    for(let j=Math.floor(top/th);j<=Math.floor((2*y-top)/th);j++){
      for(let i=Math.floor(left/tw);i<=Math.floor((2*x-left)/tw);i++){
        const key=(strategic?step+';':'')+i+','+j;let tex=textures.get(key);
        if(!tex){
          tex=strategic?overviewTile(i,j,seed,step):paintPatch(i,j,seed);
          if(textures.size>=limit)textures.delete(textures.keys().next().value);
        }else textures.delete(key);
        textures.set(key,tex);
        const a=screen(i*tw,j*th),b=screen((i+1)*tw,(j+1)*th);
        const ax=Math.round(a.x*dx),ay=Math.round(a.y*dy);
        g.drawImage(tex,ax,ay,Math.round(b.x*dx)-ax,Math.round(b.y*dy)-ay);
      }
    }
    g.setTransform(dx,0,0,dy,0,0);
    paintOverlay(g,{cell,screen,w,h,x,y,zoom,strategic});
  }
  function zoomAt(factor,from,to=from){
    const before=zoom;
    zoom=clamp(zoom*factor,Math.max(.65,w/(18*WIDTH),h/(18*HEIGHT*pitch)),Math.max(display.limit(),detailFloor));
    x+=(from.x-w/2)/before-(to.x-w/2)/zoom;
    y+=(from.y-h/2)/(before*display.pitch(before))-(to.y-h/2)/(zoom*display.pitch(zoom));
    changed();
  }
  function relative(e){const r=board.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  function measure(){
    const [a,b]=fingers.values();
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y)}:{...a,span:0};
  }
  board.addEventListener('pointerdown',e=>{
    if(e.button!==0 || fingers.size>=2)return;
    const p=relative(e);
    if(!fingers.size){dragged=false;blockClick=false;}
    fingers.set(e.pointerId,{...p,start:p});
    if(fingers.size===2){dragged=true;blockClick=true;}
  });
  board.addEventListener('pointermove',e=>{
    const old=fingers.get(e.pointerId);if(!old)return;
    const p=relative(e),before=measure();
    if(!dragged && Math.hypot(old.start.x-p.x,old.start.y-p.y)<5)return;
    dragged=true;blockClick=true;board.setPointerCapture(e.pointerId);board.classList.add('dragging');
    fingers.set(e.pointerId,{...p,start:old.start});
    const after=measure();zoomAt(before.span && after.span?after.span/before.span:1,before,after);
  });
  function end(e){fingers.delete(e.pointerId);if(!fingers.size)board.classList.remove('dragging');}
  window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
  board.addEventListener('pointerleave',e=>{if(!board.hasPointerCapture(e.pointerId) && e.pointerType==='mouse')end(e);});
  board.addEventListener('click',e=>{if(blockClick && e.detail){e.stopImmediatePropagation();e.preventDefault();}},true);
  board.addEventListener('wheel',e=>{
    e.preventDefault();zoomAt(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-240,240)*.0025),relative(e));
  },{passive:false});
  board.addEventListener('keydown',e=>{
    const steps={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(steps[e.key]){e.preventDefault();const [a,b]=steps[e.key];x+=a*w*.18/zoom;y+=b*h*.18/(zoom*display.pitch(zoom));changed();}
    if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();zoomAt(e.key==='-'?.8:1.25,{x:w/2,y:h/2});}
  });
  new ResizeObserver(()=>{
    w=board.clientWidth;h=board.clientHeight;if(!w || !h)return;
    detailFloor=Math.max(4,w/(1.8*WIDTH),h/(1.8*HEIGHT*pitch));
    changed();
  }).observe(board);
  return {
    locate(col,row){const c=hexCenter(col,row);x=c.x;y=c.y;changed();},
    setSeed(value){if(seed!==value){seed=value;cache.clear();coarse.clear();changed();}},
    inspectAt(cx,cy){const rect=board.getBoundingClientRect();x+=(cx-rect.left-w/2)/zoom;y+=(cy-rect.top-h/2)/(zoom*pitch);zoom=Math.max(detailFloor,9);changed();},
    inspect(col,row){zoom=Math.max(zoom,9);x=hexCenter(col,row).x;y=row+.5;changed();},
    frame(col,row,offset){const c=hexCenter(col,row);x=c.x;y=c.y+offset/(zoom*display.pitch(zoom));changed();},
    zoom(factor){zoomAt(factor,{x:w/2,y:h/2});},
    invalidate
  };
}
