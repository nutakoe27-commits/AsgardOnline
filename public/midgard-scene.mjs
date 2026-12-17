import * as T from './three.mjs';
import { east, south, nearestTile, projection, minimumZoom, SQ } from './midgard-projection.mjs';
import { region, formations } from './diorama-region.mjs';
import { mistTexture } from './map-mist.mjs';
import { drawAtlas } from './midgard-ink.mjs';

export function createScene(chart,canvas,gl,fail,present) {
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true});
  const scene=new T.Scene();
  const parchment=new T.CanvasTexture(mistTexture());
  parchment.wrapS=parchment.wrapT=T.RepeatWrapping;
  parchment.colorSpace=T.SRGBColorSpace;
  scene.background=parchment;
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,150);
  const ray=new T.Raycaster(),cursor=new T.Vector2();
  const sun=new T.DirectionalLight(0xffedcd,1.81);
  const compact=matchMedia('(max-width: 700px), (pointer:coarse)');
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  sun.shadow.normalBias=.009;
  sun.shadow.bias=-.00022;
  Object.assign(sun.shadow.camera,{near:.5,far:90});
  scene.add(sun,sun.target,new T.HemisphereLight(0xfffdf5,0xced2ec,1.95));
  const land=region(scene),companies=formations(land);
  scene.add(companies.group);
  let p,current,snapshot,prior,chosen,shadow,ratio=0,quality,raf,dead=false;
  const view=()=>projection(chart);
  const still=()=>!chart.animation || document.documentElement.dataset.asgardMotion==='reduced' ||
    chart.atmosphere?.motion?.matches;
  let lastX,lastZ,lastRequest=0;
  function stream(){
    const now=performance.now();
    if(now-lastRequest<200 || Math.hypot(chart.x-lastX,chart.y-lastZ)<2*SQ)return;
    lastX=chart.x;lastZ=chart.y;lastRequest=now;chart.shifted();
  }
  const point=k=>view().screen(east(k),south(k),land.cell(k)?.y??0);
  // Repaint once on resize behind the desk. Do not run the idle loop there.
  const hidden=()=>document.hidden || !chart.el.clientHeight;
  function frame(now){
    if(dead || !current || hidden())return;
    const frozen=still();
    if (!chart.motionPlan?.lightweight) current.animate(frozen?0:now/1000);
    companies.animate(now,frozen);
    if(companies.moving())renderer.shadowMap.needsUpdate=true;
    renderer.render(scene,camera);
    present?.();
  }
  function tick(now){
    raf=0;
    if(dead || hidden() || chart.el.parentElement.inert || still())return;
    try {
      if(!chart.frame) {
        if(companies.moving())chart.draw();
        else if(quality!=='low')frame(now);
      }
      if(quality!=='low' || companies.moving())raf=requestAnimationFrame(tick);
    } catch(error){ fail(error); }
  }

  function draw(ctx){
    if(p?.w!==chart.el.clientWidth || p?.h!==chart.el.clientHeight){
      const min=minimumZoom(chart.el);
      if(chart.z<min){chart.z=min;chart.shifted()}
    }
    p=view();
    const {w,h,x,z,scale,cos,sin,level,spanX,spanZ}=p;
    const low=chart.quality==='low',high=chart.quality==='high';
    const limit=present?1:compact.matches?(low?1:1.6):(low?1:2);
    const nextRatio=Math.min(devicePixelRatio||1,limit,Math.sqrt((high?4200000:2600000)/(w*h)));
    if(ratio!==nextRatio || canvas.width!==Math.floor(w*ratio) || canvas.height!==Math.floor(h*ratio)){
      ratio=nextRatio;renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
    }
    parchment.repeat.set(w/(4*scale),h/(4*scale*sin));
    parchment.offset.set(x/4-parchment.repeat.x/2,-z/4-parchment.repeat.y/2);
    Object.assign(camera,{left:-spanX,right:spanX,top:h/(2*scale),bottom:-h/(2*scale)});
    camera.position.set(x,level+60*sin,z+60*cos);camera.lookAt(x,level,z);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    if(prior!==chart.data || chosen!==chart.unit){
      snapshot=chart.visualData?.(chart) ?? chart.data;
      prior=chart.data;chosen=chart.unit;
    }
    // Hysteresis keeps adjacent zoom steps from repeatedly rebuilding a district.
    quality=low||scale<(quality==='low'?52:46)?'low':
      high && scale>=(quality==='high'?76:83)?'high':'medium';
    const season=chart.weather||'spring';
    const changed=land.refresh(snapshot,quality,season);
    current=land.display(p,quality,season,chart.motion);
    const now=performance.now();
    const wasMoving=companies.moving();
    companies.update(current.visible,chosen,quality,season,now,still(),chart.motion,chart.solo);
    if(wasMoving)renderer.shadowMap.needsUpdate=true;
    const extent=Math.max(5,Math.ceil(Math.max(spanX,spanZ)*1.5)+2);
    const cx=Math.round(x),cz=Math.round(z),enabled=quality==='high';
    const nextShadow=[cx,cz,extent,enabled,compact.matches].join('/');
    if(changed || shadow!==nextShadow){
      shadow=nextShadow;
      const size=compact.matches?1024:2048;
      if(sun.shadow.map && (!enabled || sun.shadow.map.width!==size)){
        sun.shadow.map.dispose();sun.shadow.map=null;
      }
      renderer.shadowMap.enabled=sun.castShadow=enabled;
      sun.shadow.mapSize.set(size,size);
      sun.position.set(cx-15.6,27,cz-15.15);sun.target.position.set(cx,0,cz);
      Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent});
      sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate=true;
    }
    frame(now);
    chart.standards=[];chart.banners=[];chart.figures=[];
    ctx.clearRect(0,0,w,h);
    drawAtlas(ctx,chart,p,land.height,companies,snapshot);
    chart.extraInk?.(ctx,chart,p,land.height);
    if(!raf && !still() && (quality!=='low'||companies.moving()))raf=requestAnimationFrame(tick);
    return current.visible.some(t=>t.units?.some(u=>u.owner===0));
  }
  function cast(mx,my,objects){
    if(!current||!p)return;
    cursor.set(2*mx/p.w-1,1-2*my/p.h);
    ray.setFromCamera(cursor,camera);
    const ground=ray.intersectObjects(current.ground,false)[0];
    if(objects){
      const hit=ray.intersectObjects([...current.targets,companies.group],true)[0];
      if(hit && (!ground || hit.distance<=ground.distance+.001)){
        for(let o=hit.object;o;o=o.parent){
          const d=o.userData;
          if(d.unitId!=null)return {k:d.k,standard:{k:d.k,lead:{id:d.unitId}}};
          const k=d.key??d.keys?.[hit.faceIndex];
          if(k!=null)return {k,city:!!snapshot.get(k)?.c};
        }
      }
    }
    if(ground)return {k:ground.object.userData.keys[ground.faceIndex],height:ground.point.y};
  }
  function pick(mx,my,objects=true){
    return cast(mx,my,objects) || {k:nearestTile(...view().ground(mx,my,0))};
  }
  let easing,zoomFrame;
  function cancelZoom(){
    cancelAnimationFrame(zoomFrame);
    easing=null;
  }
  function pan(dx,dy){
    cancelZoom();
    const [x,z]=view().offset(dx,dy);chart.x-=x*SQ;chart.y-=z*SQ;
  }
  function applyZoom(target,mx,my,y){
    const [x,z]=view().ground(mx,my,y);
    chart.z=target;
    const [u,v]=view().ground(mx,my,y);
    chart.x+=(x-u)*SQ;chart.y+=(z-v)*SQ;
    chart.clamp();chart.draw();
  }
  function zoom(f,mx,my){
    const y=cast(mx,my,false)?.height??0;
    const target=Math.min(170,Math.max(minimumZoom(chart.el),(easing?.target??chart.z)*f));
    cancelZoom();
    if(still() || chart.pointers?.size>=2 || quality==='low'){
      applyZoom(target,mx,my,y);chart.shifted();return;
    }
    easing={target};
    const start=performance.now(),initial=chart.z;
    function step(now){
      if(dead || !easing)return;
      const u=Math.max(0,Math.min(1,(now-start)/145));
      applyZoom(target+(initial-target)*(1-u)**3,mx,my,y);
      if(u<1)zoomFrame=requestAnimationFrame(step);
      else{easing=null;chart.shifted()}
    }
    zoomFrame=requestAnimationFrame(step);
  }
  return {gl,draw,pick,point,pan,zoom,cancelZoom,stream,view,center:()=>nearestTile(chart.x/SQ,chart.y/SQ),
    metrics:()=>({quality,readback:!!present,season:chart.weather,ratio,calls:renderer.info.render.calls,
      triangles:renderer.info.render.triangles,...renderer.info.memory,shown:current?.visible.length,
      frames:renderer.info.render.frame,zoom:chart.z,animated:!still()}),
    dispose(){
      dead=true;cancelZoom();cancelAnimationFrame(raf);
      companies.dispose();land.dispose();parchment.dispose();sun.shadow.dispose();renderer.dispose();
    }
  };
}
