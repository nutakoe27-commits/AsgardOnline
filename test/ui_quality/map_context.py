"""Exercise the live Midgard client and a disposable solo server.
Run python test/ui_quality/map_context.py --out /tmp/asgard-map
"""
import argparse
import json
import os
import traceback
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import sync_playwright, expect
from atlas_motion import session

SIZES = [(1440,900),(390,844),(1024,768),(1280,720),(1366,768),(1920,1080)]


def exercise(browser, base, cookies, folder, mode, w, h, long=False):
    mobile = w < 700
    out = folder / f'{mode}-{w}'
    out.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport={'width': w, 'height': h}, has_touch=mobile,
                            is_mobile=mobile, locale='ru-RU')
    page.set_default_timeout(4400)
    q = page.locator
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda r: errors.append((r.status,r.url)) if r.status>=400 else None)
    page.add_init_script(f"localStorage.setItem('asgard.diorama.view.1',JSON.stringify({{mode:'{mode}'}}))")
    endpoint = base+'/api/solo'
    canvas, popup = q('#map'), q('.kingdom-desk')
    metrics = {}
    label = 'boot'

    def click(selector):
        el = q(selector).first
        (el.tap if mobile else el.click)()

    def send(selector):
        with page.expect_response(lambda r: r.url.startswith(endpoint) and r.request.method=='POST') as res:
            click(selector)
        assert res.value.ok, res.value.text()[:240]
        page.wait_for_function("!document.querySelector('main[aria-busy=true]')")
        return res.value.json()

    def point(k):
        return canvas.evaluate("""(m,k)=>{const [x,y]=m.projectHex(k),r=m.getBoundingClientRect();
            return [x+r.x,y+r.y]}""",k)

    def hit(k):
        x,y = point(k)
        actual = page.evaluate('([x,y])=>document.elementFromPoint(x,y)?.id',[x,y])
        assert actual == 'map', (k,x,y,actual)
        (page.touchscreen.tap if mobile else page.mouse.click)(x,y)

    def move(k, x, y):
        # Only real input. Pick an uncovered drag origin even with a card open.
        for _ in range(5):
            u,v = point(k)
            if abs(x-u)+abs(y-v)<4: return
            dx,dy = x-u,y-v
            f = max(1,abs(dx)/(w*.46),abs(dy)/(h*.35))
            dx,dy = dx/f,dy/f
            loc = page.evaluate("""([dx,dy])=>{
              for(let y=innerHeight*.32;y<innerHeight*.89;y+=17)
                for(let x=24;x<innerWidth-20;x+=19)
                  if(x+dx>4 && x+dx<innerWidth-4 && y+dy>8 && y+dy<innerHeight-8 &&
                    document.elementFromPoint(x,y)?.id==='map') return [x,y];
            }""",[dx,dy])
            assert loc, (dx,dy)
            a,b = loc
            page.mouse.move(a,b)
            page.mouse.down()
            page.mouse.move(a+dx,b+dy)
            page.mouse.up()
            page.wait_for_timeout(130)
        assert abs(point(k)[0]-x)+abs(point(k)[1]-y)<6, (point(k),x,y)

    def camera():
        return canvas.evaluate("""(m,k)=>[m===window.original,m.width,m.height,m.clientWidth,m.clientHeight,
          ...m.projectHex(k), ...m.projectHex(k+1),m.centerHex()]""",home)

    def shot(name, k=None, same=None):
        nonlocal label
        label=name
        page.wait_for_timeout(245)
        assert not errors, errors[:3]
        if same: assert camera()==same,(camera(),same)
        record=page.evaluate("""()=>{
          const d=document.querySelector('.kingdom-desk'), b=d.getBoundingClientRect(),
            p=document.getElementById('selection'), r=document.getElementById('resources'),
            m=document.getElementById('map'), a=m.parentNode.parentNode;
          const over=[r,...r.querySelectorAll('button,small,b,.change'),d,p,...p.querySelectorAll('button,summary,dd,select')]
            .filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2)
            .map(e=>[e.tagName,e.className,e.innerText.slice(0,40),e.clientWidth,e.scrollWidth]);
          const t=r.querySelectorAll('.change');
          return {box:[b.x,b.y,b.right,b.bottom],side:d.dataset.side,type:d.dataset.context,
            over,resource:r.getBoundingClientRect().bottom,
            hud:[...document.querySelectorAll('.map-tools,#solo-strip')].filter(el=>{
              const rect=el.getBoundingClientRect();
              return el.offsetWidth && getComputedStyle(el).visibility!=='hidden' &&
                rect.top<b.bottom-1 && rect.bottom>b.top+1 && rect.left<b.right-1 && rect.right>b.left+1;
            }).map(el=>el.id||el.className),
            rows:[...t].map(e=>Math.round(e.getBoundingClientRect().top)),
            canvas:[m.clientWidth,m.clientHeight],scene:[a.clientWidth,a.clientHeight],
            page:document.body.scrollWidth,actual:innerWidth,
            title:document.getElementById('workspace-heading').innerText,
            port:[p.clientHeight,p.scrollHeight]};
        }""")
        if k is not None: record['point']=point(k)
        metrics[name]=record
        page.screenshot(path=out/(name+'.png'))
        assert record['canvas']==record['scene'] and record['page']<=w,record
        if k is not None:
            assert popup.is_visible() and record['type'],record
            l,t,r,b=record['box']
            x,y=record['point']
            assert l>=11 and r<=w-11 and t>=record['resource'] and b<=h-11,record
            assert not (l-5<=x<=r+5 and t-5<=y<=b+5),record
            assert not record['over'],record
            assert max(record['rows'])-min(record['rows'])<=1,record
        print('  ',mode,w,name,record.get('side',''),flush=True)

    def esc():
        page.keyboard.press('Escape')
        page.wait_for_timeout(170)

    try:
        if long:
            page.context.add_cookies([dict(name='asgard_solo',value=cookies['long-label'],url=base)])
            game = page.request.get(endpoint).json()
        else:
            page.request.get(endpoint)
            game = page.request.post(endpoint,data={'action':'new','requestId':uuid4().hex,'name':'Хедебю','seed':571}).json()
        home=game['world']['house']['capital']
        page.goto(base+'/kingdom?solo=1',timeout=15000)
        expect(canvas).to_have_attribute('data-renderer',mode)
        page.wait_for_timeout(420)
        canvas.evaluate('m=>window.original=m')
        if long:
            click('#capital')
            await_name='Северная крепость'
            expect(q('#workspace-heading')).to_contain_text(await_name)
            await_stock=q('#resources b').first.inner_text()
            assert ''.join(c for c in await_stock if c.isdigit())=='9876543',await_stock
            shot('20-long',home)
            return True
        original=camera()
        shot('00-map')
        hit(home)
        if q('[data-view=city][aria-pressed=false]').count(): click('[data-view=city]')
        expect(q('[data-city-tab=construction]')).to_be_visible()
        expect(q('[data-building]')).to_have_count(0)
        shot('04-city',home,original)
        click('[data-city-tab=construction]')
        shot('05-catalog',home,original)
        panel=q('#selection')
        panel.hover()
        page.mouse.wheel(0, 200)
        page.wait_for_timeout(170)
        assert camera()==original, 'wheel over list changed map zoom'
        panel.evaluate('s=>s.scrollTop=0')
        click('[data-city-category=trade]')
        q('[data-building=treasury]').scroll_into_view_if_needed()
        scroll=q('#selection').evaluate('e=>e.scrollTop')
        click('[data-building=treasury]')
        shot('17-deep',home,original)
        esc()
        expect(q('[data-city-category=trade]')).to_have_attribute('aria-pressed','true')
        assert abs(q('#selection').evaluate('s=>s.scrollTop')-scroll)<3
        click('[data-city-category=economy]')
        for name in ['granary','well','storehouse']:
            click(f'[data-building={name}]')
            if name=='granary': shot('06-building',home,original)
            result=send(f'[data-order=build][data-kind={name}]')
            assert result['world']['cities'][0]['queue'][-1]['kind']==name
            if name=='granary': shot('07-built',home,original)
        click('[data-action=project-edit][data-index="2"]')
        result=send('[data-action=project-move][data-to="1"]')
        assert [i['kind'] for i in result['world']['cities'][0]['queue']]==['granary','storehouse','well']
        q('.city-work').scroll_into_view_if_needed()
        shot('08-reorder',home,original)
        click('[data-action=project-edit][data-index="2"]')
        click('[data-action=project-confirm]')
        q('[data-action=project-cancel]').scroll_into_view_if_needed()
        shot('08-refund',home,original)
        result=send('[data-action=project-cancel]')
        assert len(result['world']['cities'][0]['queue'])==2
        esc()
        click('[data-city-tab=army]')
        shot('09-needs-workers',home,original)
        click('[data-city-tab=economy]')
        send('[data-job=logging][data-delta="-1"]')
        esc()
        result=send('[data-order=recruit][data-kind=scout]')
        assert result['world']['cities'][0]['queue'][-1]['kind']=='scout'
        shot('09-recruit',home,original)
        esc()
        click('[data-view=land]')
        shot('15-switch',home,original)
        click('[data-view=unit]')
        shot('10-scout',home,original)
        click('[data-action=march]')
        shot('11-aim',home,original)
        hit(home-1)
        shot('11-preview',home-1,original)
        esc()
        expect(q('[data-action=confirm-march]')).to_have_count(0)
        hit(home-1)
        send('[data-action=confirm-march]')
        shot('11-ordered',home,original)
        click('#close-desk')
        page.wait_for_timeout(170)
        hit(home+1)
        expect(q('#workspace-heading')).to_contain_text('Железное месторождение')
        shot('12-iron',home+1,original)
        click('[data-action=plot-build]')
        shot('12-project',home+1,original)
        esc()
        esc()
        expect(popup).to_be_hidden()
        shot('16-escape',same=original)
        expect(q('#game-tooltip')).to_be_hidden()
        click('#kingdom-nav')
        shot('18-kingdom',same=original)
        for selector in ['#commerce','#army-nav','#diplomacy-nav','#development','#pantheon']:
            click(selector)
            shot('18-'+selector[1:],same=original)
            if selector=='#commerce':
                assert q('.realm-resource-table thead th').evaluate_all(
                    'els=>els.length===5 && els.every(el=>el.scrollWidth<=el.clientWidth+1)')
        esc()
        expect(popup).to_be_hidden()
        click('[data-material=provisions]')
        shot('18-resource',same=original)
        esc()
        result=send('#solo-turn')
        assert any(e['kind']=='move' and e['to']==home-1 for e in result['effects']['events'])
        shot('19-turn')
        page.wait_for_timeout(1150)
        if q('#turn-skip').is_visible():click('#turn-skip')
        click('#return-unit')
        shot('19-follow',home-1)
        click('#close-desk')
        page.wait_for_timeout(190)
        empty=home+1024
        middle=(w/2,(h+q('#map').bounding_box()['y'])/2)
        move(empty,*middle)
        hit(empty)
        shot('01-land',empty)
        hit(empty)
        expect(popup).to_be_hidden()
        page.wait_for_timeout(130)
        hit(empty)
        move(empty,w*.32,h*.55)
        shot('13-pan',empty)
        zoom=camera()
        click('#zoom-in')
        page.wait_for_timeout(270)
        assert camera()!=zoom
        shot('14-zoom',empty)
        move(empty,-200,h*.5)
        expect(popup).to_be_hidden()
        move(empty,*middle)
        expect(popup).to_be_visible()
        shot('13-return',empty)
        click('#close-desk')
        # Aim at the nearest unobstructed position along each side of the HUD.
        top=q('#resources').bounding_box()
        lo=top['y']+top['height']+66
        hi=q('#solo-strip').bounding_box()['y']-20
        for name,x,y in [
            ('02-left',24,middle[1]),('02-right',w-24,middle[1]),('02-top',w*.43,lo),('02-bottom',w*.44,hi),
            ('03-nw',28,lo),('03-ne',w-28,lo),('03-sw',28,hi),('03-se',w-28,hi)]:
            page.wait_for_timeout(180)
            move(empty,x,y)
            ix,iy=point(empty)
            if page.evaluate('([x,y])=>document.elementFromPoint(x,y)?.id',[ix,iy])!='map':
                move(empty,x,y-109)
            ref=camera()
            hit(empty)
            shot(name,empty,ref)
            assert not metrics[name]['hud'],metrics[name]
            if not mobile and ('left' in name or name.endswith(('nw','sw'))):
                assert popup.get_attribute('data-side')=='right',name
            if not mobile and ('right' in name or name.endswith(('ne','se'))):
                assert popup.get_attribute('data-side')=='left',name
            click('#close-desk')
        return True
    except Exception:
        print('FAIL',mode,w,long,label,flush=True)
        traceback.print_exc(limit=3)
        page.screenshot(path=out/('failure-long.png' if long else 'failure.png'))
        return False
    finally:
        (out/('long.json' if long else 'metrics.json')).write_text(json.dumps(metrics,ensure_ascii=False,indent=2))
        page.context.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--width',type=int,nargs='+')
    parser.add_argument('--mode',nargs='+',choices=['3d','2d'],default=['3d','2d'])
    args=parser.parse_args()
    ok=True
    with session(['long-label']) as (url,tokens),sync_playwright() as pw:
        with pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--enable-gpu','--use-angle=metal']) as browser:
            for mode in args.mode:
                for width,height in SIZES:
                    if args.width and width not in args.width:continue
                    for wide_labels in (False,True):
                        ok &= exercise(browser,url,tokens,args.out,mode,width,height,wide_labels)
    raise SystemExit(0 if ok else 1)
