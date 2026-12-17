// All coordinates are CSS pixels relative to the map container. Only the
// overlay moves. The camera and the renderer own their projection.
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const intersects = (a,b,gap=0) => a.left < b.right + gap && a.right > b.left - gap &&
  a.top < b.bottom + gap && a.bottom > b.top - gap;
const rect = (left,top,width,height) => ({left,top,right:left+width,bottom:top+height});
const axes = ['right','left','top','bottom'];

// Try full-size placements first. Slide along the object's edge around HUD
// elements before changing side. Keep an existing valid side during a pan.
export function placeContext({bounds, anchor, width, height, avoid=[], previous}) {
  const {left,right,top,bottom} = bounds;
  const cx = (anchor.left+anchor.right)/2, cy = (anchor.top+anchor.bottom)/2;
  const sides = previous ? [previous,...axes.filter(s=>s!==previous)] : axes;
  const gap = 16;
  const candidates = [];
  for (const side of sides) {
    const lateral = side==='left' || side==='right';
    const x = side==='right' ? anchor.right+gap : side==='left' ? anchor.left-gap-width : cx-width/2;
    if (lateral && (x < left || x+width > right)) continue;
    const lo = side==='bottom' ? Math.max(top,anchor.bottom+gap) : top;
    const hi = side==='top' ? Math.min(bottom,anchor.top-gap) : bottom;
    if (hi <= lo) continue;
    const xs = lateral ? [x] : [x, ...avoid.flatMap(a=>[a.left-width-6,a.right+6])];
    for (const x0 of new Set(xs.map(v=>clamp(v,left,right-width)))) {
      const obstacles = avoid.filter(r=>!(r.canDock && side==='bottom') && r.left < x0+width+6 && r.right+6 > x0 && r.bottom>lo && r.top<hi);
      const intervals = [[lo,hi]];
      let start = lo;
      for (const other of obstacles.sort((a,b)=>a.top-b.top)) {
        if (other.top-6 > start) intervals.push([start,other.top-6]);
        start = Math.max(start,other.bottom+6);
      }
      if (start < hi && start > lo) intervals.push([start,hi]);
      for (const [min,max] of intervals) {
        const h = Math.min(height,max-min);
        const y = side==='bottom' ? min : side==='top' ? max-h : clamp(cy-h/2,min,max-h);
        const box = rect(x0,y,width,h);
        if (intersects(box,anchor,11)) continue;
        const blocked = obstacles.filter(a=>intersects(box,a,3)).length;
        const away = lateral ? Math.max(0,y-anchor.bottom,anchor.top-y-h) :
          Math.max(0,x0-anchor.right,anchor.left-x0-width) + Math.abs(side==='top' ? hi-y-h : y-lo);
        // The map selection is a hard exclusion. Prefer usable scroll space
        // over a narrow sliver between two HUD controls.
        const score = (h<Math.min(148,height) ? 1e6 : 0) + blocked*50000 +
          (away>32 ? 9000 : 0) + (height-h)*8 + sides.indexOf(side)*18 +
          Math.abs((lateral ? y+h/2-cy : x0+width/2-cx))*.06 + away;
        candidates.push({x:x0,y,height:h,side,score});
      }
    }
  }
  const best = candidates.sort((a,b)=>a.score-b.score)[0];
  if (!best && anchor.right-anchor.left<=2) {
    // A keyboard or a very short landscape viewport can leave only one row.
    return {x:left,y:top,height:Math.max(1,bottom-top),side:'top'};
  }
  if (!best) {
    // Very large hex at maximum zoom. Keep the centre and hit target visible.
    return placeContext({bounds,anchor:rect(cx-1,cy-1,2,2),width,height,avoid,previous});
  }
  return best;
}

export function mapContext(desk, chart) {
  const scene = desk.parentElement;
  const pane = desk.querySelector('#selection');
  const resources = document.getElementById('resources');
  const reduced = () => chart.motionDisabled();
  const styles = desk.style;
  let active, side, frame, last, animation;
  const observer = new ResizeObserver(schedule);
  function schedule() {
    if (!frame && active) frame=requestAnimationFrame(()=>{ frame=0; position(); });
  }
  function box(el,origin) {
    const r=el.getBoundingClientRect();
    return rect(r.left-origin.left,r.top-origin.top,r.width,r.height);
  }
  function hex(k, tokens=true) {
    const [x,y] = chart.screenPoint(k);
    const z=chart.z;
    const h=z*(chart.relief?.view().sin ?? 1);
    const radius=z*Math.sqrt(3)/2;
    const area=rect(x-radius,y-h,2*radius,2*h);
    if (tokens) for (const list of [chart.standards,chart.banners,chart.figures]) {
      for (const mark of list || []) {
        if (mark.k!==k) continue;
        const dx=mark.w/2 || mark.r || 0, dy=mark.h/2 || mark.r || 0;
        area.left=Math.min(area.left,mark.x-dx);
        area.top=Math.min(area.top,mark.y-dy);
        area.right=Math.max(area.right,mark.x+dx);
        area.bottom=Math.max(area.bottom,mark.y+dy);
      }
    }
    return area;
  }
  function position() {
    if (!active || desk.hidden) return;
    const origin=scene.getBoundingClientRect();
    const anchor=active.el ? box(active.el,origin) : hex(active.k);
    const visible=intersects(anchor,rect(0,0,origin.width,origin.height));
    desk.toggleAttribute('data-off-map',!visible);
    if (!visible) {
      desk.removeAttribute('data-sheet');
      desk.removeAttribute('data-dock');
      return;
    }
    const mobile=origin.width<=700;
    const css=getComputedStyle(scene);
    const inset=edge=>parseFloat(css.getPropertyValue('--map-'+edge)) || 0;
    const bounds={left:12+inset('left'),right:origin.width-12-inset('right'),
      top:Math.max(12,box(resources,origin).bottom+6),bottom:origin.height-12-inset('bottom')};
    const safeBottom=bounds.bottom;
    const avoid=[];
    for (const el of scene.querySelectorAll('.map-tools, #solo-strip, main > #season, #practice-guide, #events, #turn-report')) {
      if (!el.offsetWidth || el.id!=='solo-strip' && getComputedStyle(el).visibility==='hidden') continue;
      const b=box(el,origin);
      if (mobile && el.matches('.map-tools') && !chart.targeting) {
        // When the sheet occupies the lower strip the minimap docks above.
        // Ignore its transient upper position while choosing a new side.
        if (desk.hasAttribute('data-dock')) continue;
        b.canDock=anchor.top>bounds.top+110;
      }
      if (mobile && (el.id==='solo-strip'||el.id==='season') && b.top-bounds.top>260)
        bounds.bottom=Math.min(bounds.bottom,b.top-6);
      else avoid.push(b);
    }
    for (const k of active.route||[]) if(k!==active.k) avoid.push(hex(k,false));
    const natural=desk.offsetHeight-pane.clientHeight+pane.scrollHeight;
    const height=Math.min(natural,active.limit,safeBottom-bounds.top);
    const width=desk.offsetWidth;
    let best=placeContext({bounds,anchor,width,height,avoid,previous:side});
    // On a phone keep the controls visible wherever possible. Details that
    // cannot fit between the hex and HUD get a scrollable lower sheet.
    if (mobile && best.height<height && !active.route?.length) {
      const room=safeBottom-anchor.bottom-16;
      if (anchor.top>bounds.top+110 && room>best.height+12 && room>152 && (height>220 || best.height<146)) {
        const h=Math.min(height,room);
        best={x:clamp((origin.width-width)/2,bounds.left,bounds.right-width),
          y:anchor.bottom+16,side:'bottom',height:h,sheet:anchor.bottom+16+h>bounds.bottom+4};
      }
    }
    side=best.side;
    if (desk.dataset.side!==side) desk.dataset.side=side;
    desk.toggleAttribute('data-sheet',!!best.sheet);
    desk.toggleAttribute('data-dock',mobile && side==='bottom' && anchor.top>bounds.top+110 && best.y+best.height>bounds.bottom-112);
    const geometry=[Math.round(best.x),Math.round(best.y),Math.floor(best.height)];
    if (String(geometry)!==last) {
      styles.left=geometry[0]+'px';
      styles.top=geometry[1]+'px';
      styles.maxHeight=geometry[2]+'px';
      last=String(geometry);
    }
  }
  function stop() {
    observer.disconnect();
    chart.onProjectionChange=undefined;
    cancelAnimationFrame(frame);
    frame=0;
    active=side=last=undefined;
    animation?.cancel();
    desk.removeAttribute('data-exiting');
    desk.removeAttribute('data-off-map');
    desk.removeAttribute('data-sheet');
    desk.removeAttribute('data-dock');
    delete desk.dataset.side;
    delete desk.dataset.context;
    for(const prop of ['left','top','max-height']) styles.removeProperty(prop);
  }
  function show(next) {
    if (desk.hasAttribute('data-exiting')) {
      if (desk.hidden) return;
      stop();
    }
    if (!next || desk.hidden) { stop(); return; }
    const fresh=!active || next.object!==active.object;
    const changed=!fresh && next.page!==active.page;
    if (fresh) side=undefined;
    active=next;
    desk.dataset.context=next.type;
    observer.disconnect();
    for(const element of [desk,scene,resources,pane,...pane.children,...scene.querySelectorAll('.map-tools,#turn-report,#events,#practice-guide,#solo-strip')])
      observer.observe(element);
    let camera;
    chart.onProjectionChange=()=>{
      const [x,y]=next.el ? [0,0] : chart.screenPoint(next.k);
      const key=[x,y,chart.z,chart.relief?.view().sin].join('/');
      if (camera!==key) {camera=key; position();}
    };
    position();
    if ((fresh||changed) && !reduced()) {
      animation?.cancel();
      const shifts={right:'-5px,0',left:'5px,0',top:'0,5px',bottom:desk.hasAttribute('data-sheet')?'0,5px':'0,-5px'};
      animation=fresh ? desk.animate([{opacity:0,transform:'translate('+shifts[side]+')'},{opacity:1,transform:'none'}],
        {duration:140,easing:'ease-out'}) : pane.animate([{opacity:.35},{opacity:1}],{duration:120});
    }
  }
  function close() {
    if (active && !reduced() && !desk.hasAttribute('data-off-map')) {
      observer.disconnect();
      chart.onProjectionChange=undefined;
      animation?.cancel();
      desk.setAttribute('data-exiting','');
      desk.hidden=true;
      animation=desk.animate([{opacity:1},{opacity:0}],{duration:100,easing:'ease-in'});
      animation.onfinish=()=>{ if (desk.hidden) stop(); };
      return;
    }
    stop();
    desk.hidden=true;
  }
  return {show,close,schedule};
}
