"""Exercise real offline scenes with GPU drawing, including fog, reload and loss.
Usage: python test/ui_quality/diorama.py game.html output [--chromium /path/to/browser] [--webkit]
"""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def open_map(browser, html, width, height, dpr, errors):
    page = browser.new_page(offline=True, locale='ru-RU', viewport={'width':width,'height':height},
                            is_mobile=width<700, has_touch=width<700, device_scale_factor=dpr)
    page.set_default_timeout(8000)
    page.on('pageerror', lambda e: errors.append(str(e)[:180]))
    page.goto(html.resolve().as_uri()+'?inspect3d=1')
    page.wait_for_function("document.querySelector('#map')?.atlas")
    return page


def select_mode(page, mode):
    page.locator('#display-mode').evaluate("""(el,mode)=>{
      el.value=mode;el.dispatchEvent(new Event('change',{bubbles:true}))
    }""", mode)
    expect(page.locator('#map')).to_have_attribute('data-renderer',mode)
    if mode=='3d':
        page.wait_for_function("document.querySelector('#map').atlas.metrics()?.frames>0")
    expect(page.locator('#map-3d')).to_have_count(int(mode=='3d'))


def benchmark(page):
    # Keep a real captured pointer. Move the actual Chart rather than calling renderer.render directly.
    box=page.locator('#map').bounding_box()
    page.evaluate("""()=>document.querySelector('#map').addEventListener('pointerdown',
      e=>window.dragId=e.pointerId,{once:true})""")
    page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
    page.mouse.down()
    result=page.evaluate("""async()=>{
      const m=document.querySelector('#map'), box=m.getBoundingClientRect();
      const gl=document.querySelector('#map').atlas.gl();
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      const check=()=>m.atlas.metrics();
      let start,prev,base,first,now,dt=[];
      do {
        now=await new Promise(requestAnimationFrame);
        start??=now;
        const t=(now-start)/1000;
        if(t>=.65) {
          if(!base){base=check();first=now}
          else dt.push(now-prev);
        }
        prev=now;
        m.dispatchEvent(new PointerEvent('pointermove',{clientX:box.x+box.width/2+74*Math.sin(t*2),
          clientY:box.y+box.height/2+53*Math.sin(t*2.65),buttons:1,pointerId:window.dragId,pointerType:'mouse'}));
      }while(!first||now-first<3400);
      const last=check(), frames=last.frames-base.frames;
      dt.sort((a,b)=>a-b);
      return {gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        quality:last.quality,readback:last.readback,visible:last.shown,frames,seconds:(now-first)/1000,
        fps:+(1000*frames/(now-first)).toFixed(1),p95ms:+dt[Math.floor(.95*dt.length)].toFixed(1),
        pixels:[gl.drawingBufferWidth,gl.drawingBufferHeight],triangles:last.triangles,draws:last.calls};
    }""")
    page.mouse.up()
    return result


def setup_explored(page):
    page.wait_for_function("!!localStorage.getItem('asgard.kingdom.training.1')", timeout=12000)
    # Reveal a disk only in the local test save. No server or account is used.
    page.evaluate("""()=>{
      const key='asgard.kingdom.training.1',world=JSON.parse(localStorage[key]);
      const h=world.houses.raven, k=h.capital, r=Math.floor(k/1024);
      for(let j=-20;j<=20;j++)for(let i=-20;i<=20;i++)h.seen[k+j*1024+i]=true;
      localStorage[key]=JSON.stringify(world);
      localStorage['asgard.kingdom.session.training']=JSON.stringify({selected:k,view:'land',mapView:'land',
        x:(k%1024+(r&1)*.5)*Math.sqrt(3),y:r*1.5,deskHidden:true,zoom:innerWidth>700?69:43});
      localStorage['asgard.kingdom.hide-guide']='1';
    }""")
    page.reload()
    page.wait_for_function("document.querySelector('#map')?.atlas?.metrics()?.shown>60")
    page.wait_for_timeout(650)


def run(browser, html, out, engine, w, h, dpr):
    errors=[]
    p=open_map(browser,html,w,h,dpr,errors)
    p.wait_for_function("document.querySelector('#map').atlas.metrics()?.frames>0")
    p.wait_for_timeout(400)
    atlas="document.querySelector('#map').atlas"
    assert p.evaluate(atlas+'.metrics().shown')<=37
    home=p.evaluate(atlas+'.center()')
    missed=p.evaluate("""k=>{
      const m=document.querySelector('#map'),missed=[];
      for(let j=-3;j<=3;j++) for(let i=-3;i<=3;i++) {
        const v=k+i+1024*j,[x,y]=m.atlas.point(v);
        if(x>2&&x<m.clientWidth-2&&y>2&&y<m.clientHeight-2&&m.atlas.pick(x,y)!==v)
          missed.push([v,m.atlas.pick(x,y)]);
      }
      return missed;
    }""",home)
    assert not missed,missed
    p.screenshot(path=out/f'landing-{engine}-{w}.png',scale='css')
    p.locator('#map').focus()
    p.keyboard.press('ArrowRight')
    p.wait_for_function(atlas+'.center()==='+str(home+1))
    for mode in ['2d','3d','2d','3d']:
        select_mode(p,mode)
        assert p.evaluate("document.querySelector('#map').centerHex()")==home+1
    p.locator('#map-animation').evaluate("el=>el.click()")
    p.wait_for_function('!'+atlas+'.metrics().animated')
    p.locator('#map-quality').evaluate("""el=>{el.value='low';el.dispatchEvent(new Event('change'))}""")
    p.reload()
    p.wait_for_function("document.querySelector('#map')?.atlas?.metrics()?.quality==='low'")
    assert not p.evaluate(atlas+'.metrics().animated')
    loss=p.evaluate("""()=>{const ext=document.querySelector('#map').atlas.gl()
      .getExtension('WEBGL_lose_context');if(!ext)return false;ext.loseContext();return true}""")
    if loss:
        expect(p.locator('#map')).to_have_attribute('data-renderer','2d')
        select_mode(p,'3d')
    p.evaluate("localStorage.removeItem('asgard.diorama.view.1')")
    setup_explored(p)
    p.screenshot(path=out/f'area-{engine}-{w}.png',scale='css')
    stats=benchmark(p)
    assert stats['quality']==('high' if w>700 else 'medium'),stats
    assert not errors,errors
    p.close()
    return dict(engine=engine,version=browser.version,w=w,h=h,dpr=dpr,loss=loss,**stats)


def presentation_failure(browser,html):
    # Reproduce broken GL-to-compositor transfer while retaining valid GL pixels.
    p=browser.new_page(offline=True,viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    p.set_default_timeout(10000)
    p.add_init_script("""{
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(src,...args){
        if (this.canvas.width===8 && this.canvas.height===8 && src instanceof HTMLCanvasElement
          && src.getContext('webgl2')) return;
        return draw.call(this,src,...args);
      };
    }""")
    p.goto(html.resolve().as_uri()+'?inspect3d=1')
    p.wait_for_function("document.querySelector('#map')?.atlas?.metrics()?.readback")
    for w,h in [(390,844),(740,390)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_function("""()=>{
          const c=document.querySelector('#map-3d'),ctx=c.getContext('2d');
          if (!ctx || c.width!==c.clientWidth || c.height!==c.clientHeight) return false;
          const data=ctx.getImageData(0,0,c.width,c.height).data;
          let lit=0,all=0;
          for(let i=0;i<data.length;i+=4*373) {
            all++;
            if(data[i]+data[i+1]+data[i+2]>90)lit++;
          }
          return lit>all*.8;
        }""")
    select_mode(p,'2d')
    select_mode(p,'3d')
    assert p.evaluate("document.querySelector('#map').atlas.metrics().readback")
    p.close()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('html',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--chromium')
    parser.add_argument('--webkit',action='store_true')
    args=parser.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    results=[]
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=args.chromium,args=['--disable-webgl']) as b:
            errors=[]
            p=open_map(b,args.html,390,844,3,errors)
            expect(p.locator('#map')).to_have_attribute('data-renderer','2d')
            expect(p.locator('#map-3d')).to_have_count(0)
            p.locator('#practice-action').click()
            expect(p.get_by_role('heading',name='Железное месторождение')).to_be_visible()
            assert not errors,errors
        for engine in (['chromium','webkit'] if args.webkit else ['chromium']):
            options={'executable_path':args.chromium,'args':['--enable-gpu','--use-angle=metal']} if engine=='chromium' else {}
            with getattr(pw,engine).launch(**options) as browser:
                presentation_failure(browser,args.html)
                for w,h,dpr in [(1440,900,2),(390,844,3),(360,780,3)]:
                    result=run(browser,args.html,args.output,engine,w,h,dpr)
                    print(json.dumps(result),flush=True)
                    results.append(result)
                    (args.output/'fps.json').write_text(json.dumps(results,indent=2))

if __name__=='__main__':
    main()
