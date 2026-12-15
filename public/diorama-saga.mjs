import { attachDisplay } from './midgard-display.mjs';
import { minimumZoom, SQ } from './midgard-projection.mjs';
import { tile } from './league-map.mjs';
import { elevation, hexCenter, SEA } from './terrain.mjs';

const pitch=SQ/2, tilt=Math.sin(56*Math.PI/180);

// Saga's world is signed and much larger than the 1024² Midgard grid.
// Rebase a small rectangle with an even row offset. These local keys live
// only in the renderer; orders, camera and territory requests stay in Saga.
export function localFrame(x,y) {
  const x0=Math.floor(x/384)*384-320,y0=Math.floor(y/384)*384-320;
  return {x0,y0, key:(col,row)=>tile(col-x0,row-y0)};
}
function biome(x,y,seed) {
  const h=elevation(x,y,seed);
  if(h<=SEA)return h>=SEA-1?'Coast':'Ocean';
  if(h>=23)return 'Snow';
  if(h>=19)return 'Mountain';
  if(h>=17)return 'Hill';
  if(h<12)return 'Plains';
  const grove=Math.sin(x*.71+y*.38)+Math.cos(y*.96-x*.29+seed%37);
  return grove>.49?'Forest':'Grassland';
}
export function localTiles(frame,bounds,world) {
  const {left,top,right,bottom}=bounds, map=new Map();
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const k=frame.key(x,y);
    if(k>=0)map.set(k,{k,v:true,g:biome(x,y,world.seed)});
  }
  for(const c of world.cities) {
    const site=map.get(frame.key(c.x,c.y));
    if(!site)continue;
    // The accessible HTML marker remains the sole owner of names, levels,
    // garrison intelligence and actions. Nothing reads undisclosed forces.
    site.c={kind:c.kind==='village'?'village':'city',
      owner:c.owner===world.me?1:c.owner?2:0,
      buildings:c.level>1?['palisade']:[]};
    site.owner=site.c.owner;
  }
  return map;
}

export function sagaDisplay(el,refresh,swap) {
  const button=document.getElementById('saga-view');
  const mode=document.getElementById('display-mode');
  let active=false,animation=true,prior,frame,available=false;
  const chart={
    el,kingdomAtlas:true,x:0,y:0,z:30,weather:'spring',data:new Map(),
    get animation(){return active&&animation},set animation(v){animation=v},
    shifted(){},draw:refresh,
    screenPoint:k=>chart.relief?.point(k),pickAt:(x,y)=>chart.relief?.pick(x,y)??{k:-1},hit:()=>-1
  };
  const threshold=()=>minimumZoom(el)*SQ;
  const near=zoom=>!!chart.relief&&zoom>=threshold();
  function useDetail(enabled) {
    active=enabled;
    el.parentElement.classList.toggle('saga-detail',enabled);
    button.textContent=enabled?'2D':'3D';
    button.title=enabled?'Обзор земель в 2D':'Приблизить объёмную карту';
    button.setAttribute('aria-label',button.title);
  }
  function change() {
    const ready=!!chart.relief;
    if(available!==ready){
      available=ready;
      swap(ready);
    }
    useDetail(ready);
    button.hidden=false;
    refresh();
  }
  button.onclick=()=>{
    if(!chart.relief){
      mode.value='3d';
      mode.dispatchEvent(new Event('change'));
    }else swap(!active);
  };
  attachDisplay(chart,change).catch(error=>{chart.fail3D?.(error)});
  function draw(ctx,{x,y,zoom,w,h,world,selected}) {
    const detailed=near(zoom);
    if(detailed!==active)useDetail(detailed);
    if(!detailed)return;
    try{
      frame=localFrame(x,y);
      const left=Math.floor((x-w/(2*zoom)-2)/6)*6;
      const top=Math.floor((y-h/(2*zoom*pitch*tilt)-3)/6)*6;
      const right=Math.ceil((x+w/(2*zoom)+2)/6)*6;
      const bottom=Math.ceil((y+h/(2*zoom*pitch*tilt)+3)/6)*6;
      const stamp=JSON.stringify([frame.x0,frame.y0,left,top,right,bottom,world.seed,world.me,
        world.cities.map(c=>[c.id,c.x,c.y,c.level,c.owner,c.kind])]);
      if(stamp!==prior){
        chart.data=localTiles(frame,{left,top,right,bottom},world);
        prior=stamp;
      }
      chart.x=(x-frame.x0-.5)*SQ;
      chart.y=(y-frame.y0-.5)*pitch*SQ;
      chart.z=zoom/SQ;
      chart.focus=selected?frame.key(selected.x,selected.y):-1;
      chart.relief.draw(ctx);
      const p=chart.relief.view();
      return (col,row)=>{
        const k=frame.key(col,row),c=hexCenter(col,row);
        const point=chart.data.has(k)?chart.relief.point(k):
          p.screen(c.x-frame.x0-.5,(c.y-frame.y0-.5)*pitch);
        return {x:point[0],y:point[1]};
      };
    }catch(error){chart.fail3D(error)}
  }
  return {
    draw,near,
    limit:()=>chart.relief?Math.max(180,threshold()*1.5):30,
    close:()=>Math.max(1.15*threshold(),el.clientWidth<700?74:104),
    pitch:z=>pitch*(near(z)?tilt:1)
  };
}
