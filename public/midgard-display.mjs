// A working GL context does not guarantee that the browser can composite
// its color buffer. Test the transfer once, before the first scene is drawn.
// Some Android GL translators present solid black even for a clear color.
function displaySurface(canvas,gl) {
  const surface=document.createElement('canvas');
  surface.width=surface.height=8;
  const ctx=surface.getContext('2d',{alpha:false,willReadFrequently:true});
  if (!ctx) return {surface:canvas};
  gl.clearColor(.4,.8,.3,1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  ctx.drawImage(canvas,0,0,8,8);
  gl.clearColor(0,0,0,1);
  const [r,g,b]=ctx.getImageData(4,4,1,1).data;
  if (r+g+b>24) return {surface:canvas};

  // Keep the 3D scene, depth buffer and picking intact. Only the broken
  // presentation path needs a readback. GL rows start at the bottom.
  surface.style.transform='scaleY(-1)';
  let image,bytes;
  return {surface,present(){
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    if (!w || !h || gl.isContextLost()) return;
    if (!image || image.width!==w || image.height!==h) {
      surface.width=w;surface.height=h;
      image=ctx.createImageData(w,h);
      bytes=new Uint8Array(image.data.buffer);
    }
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    ctx.putImageData(image,0,0);
  }};
}

// The input canvas survives GPU loss and switches. The GL surface always sits
// below it, so controls, hints, route confirmation and focus keep their owner.
export async function attachDisplay(chart, redraw) {
  // Read-only projection for overlays and keyboard/touch accessibility tools.
  chart.el.projectHex=k=>chart.screenPoint(k);
  chart.el.centerHex=()=>chart.relief?.center() ?? chart.hit(chart.el.clientWidth/2,chart.el.clientHeight/2);
  const selector=document.getElementById('display-mode');
  const grid=document.getElementById('show-grid');
  const status=document.getElementById('map-status');
  const settings='asgard.diorama.view.1';
  let preferences={}, generation=0, cleanup=()=>{};
  try {
    const saved=JSON.parse(localStorage.getItem(settings));
    if(saved && typeof saved==='object' && !Array.isArray(saved))preferences=saved;
  } catch {}
  const save = () => {
    try { localStorage.setItem(settings,JSON.stringify(preferences)); } catch {}
  };
  const quality=document.getElementById('map-quality');
  const animation=document.getElementById('map-animation');
  const compact=matchMedia('(max-width:700px), (pointer:coarse)').matches;
  quality.value=chart.quality=['low','medium','high'].includes(preferences.quality)?preferences.quality:
    navigator.deviceMemory<=2?'low':compact||navigator.deviceMemory<=4?'medium':'high';
  animation.checked=chart.animation=preferences.animation??!matchMedia('(prefers-reduced-motion:reduce)').matches;
  quality.onchange=()=>{ chart.quality=preferences.quality=quality.value;save();chart.draw(); };
  animation.onchange=()=>{ chart.animation=preferences.animation=animation.checked;save();chart.draw(); };
  let savedZoom;
  grid.checked=chart.showGrid=preferences.grid!==false;
  grid.onchange=()=>{
    chart.showGrid=preferences.grid=grid.checked;
    save(); chart.draw();
  };

  function stop() {
    generation++;
    const dispose=cleanup;
    cleanup=()=>{};
    const old=chart.relief;
    chart.relief=null;
    old?.dispose();
    dispose();
    chart.atmosphere?.update([],chart.z);
  }
  function flat(error) {
    stop();
    chart.el.dataset.renderer='2d';
    savedZoom=chart.z;
    chart.z=Math.min(80,chart.z);
    selector.value='2d';
    animation.disabled=!chart.solo;
    quality.disabled=grid.disabled=true;
    status.textContent=error ? 'Объёмная карта недоступна. Включена классическая карта. Можно повторно выбрать 3D.' : 'Классическая карта · Canvas 2D';
    if (error) console.warn('Midgard WebGL 2', error);
    chart.shifted(); redraw();
  }
  chart.fail3D=flat;
  async function start() {
    stop();
    const id=generation;
    const canvas=document.createElement('canvas');
    let gl,display;
    try {
      gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:compact?'default':'high-performance'});
    } catch (error) { flat(error); return; }
    if (!gl) { flat('WebGL 2 unavailable'); return; }
    const lost=e=>{
      e.preventDefault();
      if (generation===id) flat('WebGL context lost');
    };
    canvas.addEventListener('webglcontextlost',lost);
    cleanup=()=>{
      canvas.removeEventListener('webglcontextlost',lost);
      display?.surface.remove();
      if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
    try {
      const {createScene}=await import('./midgard-scene.mjs');
      if (id!==generation) return;
      display=displaySurface(canvas,gl);
      display.surface.id='map-3d';
      display.surface.setAttribute('aria-hidden','true');
      chart.el.before(display.surface);
      // The 2D painter may have populated the wildlife layer while the
      // optional WebGL modules loaded. Stop its timer and clear its surface.
      chart.atmosphere?.update([],chart.z);
      chart.relief=createScene(chart,canvas,gl,flat,display.present);
      if(chart.z===80 && savedZoom>80)chart.z=savedZoom;
      selector.value='3d';
      animation.disabled=quality.disabled=grid.disabled=false;
      status.textContent='Меньше деталей на низком качестве, мягкие тени на высоком.';
      chart.el.dataset.renderer='3d';
      chart.shifted(); redraw();
    } catch (error) { if (id===generation) flat(error); }
  }
  selector.onchange=()=>{
    preferences.mode=selector.value;
    save();
    if (selector.value==='3d') start();
    else flat();
  };
  if (preferences.mode==='2d') flat();
  else await start();
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) chart.stopMotion?.();
    else chart.draw();
  });
  window.addEventListener('pagehide',e=>{ if (!e.persisted) stop(); });
  window.addEventListener('pageshow',()=>chart.draw());
  let radius;
  new ResizeObserver(()=>{
    const next=chart.relief?.view().radius;
    if (next!==radius) { radius=next; chart.shifted(); }
  }).observe(chart.el);
  // Diagnostics expose only what was already delivered on the client.
  if (new URLSearchParams(location.search).has('inspect3d')) {
    chart.el.atlas={
      point:k=>chart.screenPoint(k),
      pick:(x,y)=>chart.pickAt(x,y).k,
      center:()=>chart.relief?.center(),
      gl:()=>chart.relief?.gl,
      metrics:()=>chart.relief?.metrics()
    };
  }
}
