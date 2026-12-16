"""Lobby, saved game, five winters and CRM on real servers. Uses a fresh local DB."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from midgard_public_worlds import local_servers
from playwright.sync_api import sync_playwright, expect

def run(browser,origin,crm,credentials,args,width,height,walk=False):
    output=args.output
    output.mkdir(exist_ok=True,parents=True)
    with browser.new_context(viewport={'width':width,'height':height},locale='ru-RU',reduced_motion='reduce',
                             has_touch=width<600,is_mobile=width<600,ignore_https_errors=True) as ctx:
        p=ctx.new_page()
        errors=[]
        p.set_default_timeout(8500)
        p.on('pageerror',lambda e:errors.append(str(e)))
        def photo(key):
            p.evaluate("document.fonts.ready")
            p.wait_for_timeout(150)
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),key
            assert not errors, errors
            p.screenshot(path=output/(key+'-'+browser.browser_type.name+'-'+str(width)+'.png'))
        def state():
            return ctx.request.get(origin+'/api/solo?summary=1').json()
        p.goto(origin)
        p.locator('.north-rail').wait_for()
        photo('welcome')
        p.locator('.north-rail a[href="#solo"]').click()
        p.locator('[name=seed]').fill('571')
        photo('new')
        p.locator('.gate-new button').click()
        p.locator('#solo-turn').wait_for()
        saved=state()
        p.goto(origin)
        p.locator('.gate-bill').wait_for()
        photo('home')
        p.locator('.north-rail a[href="#solo"]').click()
        p.once('dialog',lambda dlg:dlg.dismiss())
        p.locator('.gate-new button').click()
        assert state()==saved
        p.locator('.gate-start').click()
        p.locator('#solo-turn').wait_for()
        assert state()==saved
        assert not errors,errors
        if not walk:
            p.goto(origin)
            p.locator('.gate-bill').click()
            p.locator('[data-pane=tribute] #give-provisions').wait_for()
            assert state()==saved
            p.goto(origin+'/#solo')
            p.locator('[name=name]').fill('Х' * 40)
            p.once('dialog',lambda dlg:dlg.accept())
            p.locator('.gate-new button').click()
            p.locator('#solo-turn').wait_for()
            p.goto(origin)
            expect(p.locator('#page-title')).to_have_text('Х' * 40)
            photo('long-name')
            return
        city=ctx.request.get(origin+'/api/solo').json()['world']['house']['capital']
        p.goto(origin+'/kingdom?solo=1&tile='+str(city+1))
        p.get_by_role("heading", name="Железное месторождение").wait_for()
        p.get_by_role("button", name="Строительство",exact=True).click()
        p.get_by_role("button", name="Железная шахта").first.click()
        expect(p.get_by_text("В очереди · Железная шахта").first).to_be_visible()
        photo('mine')
        for y,k,v in [(1,'provisions',48),(2,'silver',30),(3,'silver',48),(4,'stone',66),(5,'iron',60)]:
            for turn in range(1,13):
                with p.expect_response(lambda r:r.request.method=='POST' and '/api/solo?' in r.url) as r:
                    p.locator('#solo-turn').click()
                assert r.value.ok,r.value.text()
                expect(p.locator('#solo-turn')).to_be_enabled()
                if turn==10 and y==5:
                    p.goto(origin)
                    p.locator('.gate-bill').wait_for()
                    expect(p.locator('.gate-bill')).to_contain_text('До дани Тору — 2 хода')
                    photo('winter')
                    p.locator('.gate-start').click()
                    p.locator('#solo-turn').wait_for()
            p.locator('#give-'+k).fill(str(v))
            photo('year-'+str(y))
            p.locator('[data-solo=pay]').click()
            with p.expect_response(lambda r:r.request.method=='POST' and '/api/solo?' in r.url) as r:
                p.locator('[data-solo=confirm]').click()
            assert r.value.ok,r.value.text()
            expect(p.locator('#solo-turn')).to_be_enabled()
            s=state()['summary']
            assert s['year']==y+1 and s['winters']==y and len(s['threads'])==3
            print('winter',y,k,v,'next',s['bill']['target'],flush=True)
            if y!=5:p.locator('#map-nav').click()
        assert state()['summary']['bill']['target']=='46'
        photo('sixth')
        p.goto(crm+'/#solo')
        p.get_by_label('Имя сотрудника').fill(credentials['login'])
        p.get_by_label('Пароль').fill(credentials['password'])
        p.get_by_role('button',name='Войти',exact=True).click()
        p.locator('a[href="#solo"]').click()
        row=p.locator('#view a[href="#solo/'+saved['gameId']+'"]')
        row.wait_for()
        expect(p.locator('[data-online-world="solo"][data-online-count="browsers"]')).to_have_text('1')
        expect(p.locator('[data-online-world="solo"][data-online-count="players"]')).to_have_text('0')
        with p.expect_response('**/api/online'):
            p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(p.locator('[data-online-world="solo"][data-online-count="browsers"]')).to_have_text('1')
        photo('crm')
        row.click()
        p.get_by_text('Журнал дани',exact=True).wait_for()
        expect(p.locator('#view')).to_contain_text('Ходы · 60')
        expect(p.locator('#view')).to_contain_text('Решения о дани · 5')
        photo('crm-details')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--node',default='node')
    parser.add_argument('--server',type=Path,default=Path.cwd())
    parser.add_argument('--chromium')
    args=parser.parse_args()
    with TemporaryDirectory() as root,local_servers(args,Path(root)) as urls,sync_playwright() as pw:
        for engine in [pw.chromium,pw.webkit]:
            with engine.launch(executable_path=args.chromium if engine==pw.chromium else None) as browser:
                for w,h in [(1440,900),(390,844),(360,800),(1366,768)]:
                    run(browser,*urls,args,w,h,walk=engine==pw.chromium and w==1440)
                    print('OK',engine.name,w,h,flush=True)
