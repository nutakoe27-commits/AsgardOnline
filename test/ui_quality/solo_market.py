"""Regular UI only. Chromium, fresh profile & SQLite, collect POST responses as evidence.
Run from root: python test/ui_quality/solo_market.py /tmp/market [390] [full]
"""
import os,sys,json,tempfile,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path(sys.argv[1])
width=int(sys.argv[2]) if len(sys.argv)>2 else 1440
mobile=width<800
full='full' in sys.argv
out.mkdir(parents=True,exist_ok=True)
log=(out/('play-%d.jsonl'%width)).open('w')
def play(p,url):
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(4500)
    def click(selector,keyboard=False):
        e=p.locator(selector+':visible').first
        e.wait_for()
        assert e.is_enabled(),(selector,e.inner_text())
        if keyboard: e.press('Enter')
        elif mobile: e.tap()
        else: e.click()
    def photo(name):
        p.wait_for_timeout(180)
        p.screenshot(path=out/(name+'-'+str(width)+'.png'))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors, errors
    state={}
    def send(selector,keyboard=False):
        nonlocal state
        with p.expect_response(lambda r:r.request.method=='POST' and '/api/solo' in r.url,timeout=6500) as op:
            click(selector,keyboard)
        r=op.value
        assert r.ok,(selector,r.text()[:220])
        if selector=='.gate-new button':
            p.locator('#solo-turn').wait_for()
            state=p.request.get(url+'/api/solo').json()
        else: state=r.json()
        w=state['world']
        t=state['tribute']
        command=r.request.post_data_json
        print(json.dumps(dict(tick=w['tick'],revision=state['revision'],phase=t['phase'],year=t['year'],
            bill=t['bill'],anger=t['anger'],stock=w['house']['stock'],action=command['action'],
            command=command.get('command')),ensure_ascii=False),file=log,flush=True)
        if w['tick']%12==0 or selector!='#solo-turn':print(w['tick'],t['phase'],selector)
        p.wait_for_function("!document.querySelector('[aria-busy=true]')",timeout=5000)
    def turn():
        if not p.locator('#solo-turn').is_visible(): click('#close-desk')
        if mobile:p.wait_for_timeout(225)
        send('#solo-turn')
    def market():
        click('#commerce')
        if not p.locator('[data-commerce-panel=market]:visible').count():click('[data-commerce-tab=market]')
    def start():
        p.goto(url)
        click('.north-rail [href="#solo"]',not mobile)
        p.locator('[name=seed]').fill('571')
        p.locator('[name=name]').fill('Северный дом')
        send('.gate-new button')
        p.wait_for_url('**/kingdom?solo=1')
        p.locator('#solo-turn').wait_for()
        market()
        click('[data-action=needed-knowledge][data-kind=logistics]')
        send('[data-progress=queue-study][data-kind=logistics]',not mobile)
        click('#army-nav')
        click('[data-object=unit][data-company="company-1"]')
        send('[data-action=auto-scout-start]')
        for _ in range(5):turn()
        market()
        click('[data-action=needed-building][data-kind=market]')
        if not p.locator('[data-order=build][data-kind=market]:visible').count():click('[data-building=market]')
        send('[data-order=build][data-kind=market]')
        for _ in range(3):turn()
        market()
        photo('market8')
        stock=state['world']['house']['stock']
        send('[data-market=buy]:enabled',not mobile)
        assert state['world']['house']['stock']['silver']<stock['silver']
        stock=state['world']['house']['stock']
        send('[data-market=fill-bid]:enabled')
        assert state['world']['house']['stock']['silver']>stock['silver']
        click('[data-commerce-tab=routes]')
        photo('routes8')
        click('[data-review-route][data-choice=regular]')
        send('[data-north=confirm]')
        p.reload()
        p.locator('#solo-turn').wait_for()
        market()
        click('[data-commerce-tab=routes]')
        assert 'Резерв партнёра' in p.locator('#selection').inner_text()
        photo('agreement8')
    def shortcuts():
        p.goto(url)
        click('.gate-links a[href*="pane=commerce"]',not mobile)
        p.locator('[data-commerce-panel=market]').wait_for()
        current=state['world']['house']['stock']['silver']
        send('[data-market=buy]:enabled',not mobile)
        assert state['world']['house']['stock']['silver']<current
        photo('lobby-market')
        click('[data-action=solo-routes]')
        contract=next(c for c in state['world']['north']['contacts'] if c.get('agreement'))
        click('[data-north=clan][data-ref="'+contract['id']+'"]')
        click('[data-group=pacts]')
        assert contract['agreement']['id'] in p.locator('body').inner_text()
        photo('diplomacy')
        click('[data-north=review][data-ref=end-trade]')
        send('[data-north=confirm]')
        assert not any(c.get('agreement') for c in state['world']['north']['contacts'])
        click('[data-group=pacts]')
        click('[data-north=review][data-ref=regular]')
        send('[data-north=confirm]')
        assert any(c.get('agreement') for c in state['world']['north']['contacts'])
        retreat()
        print('Passed lobby and diplomacy')
    def retreat():
        click('#army-nav')
        click('[data-object=unit][data-company="company-1"]')
        photo('retreat')
        send('[data-action=withdraw-scout]')
        turn()
        scout=next(u for u in state['world']['companies'] if u['id']=='company-1')
        assert scout['supply']>0 and not scout.get('autoScout')
        photo('resupplied')
        print('Passed manual retreat',scout['k'],scout['supply'])
    def journey():
        def visit(query):
            p.goto(url+'/kingdom?solo=1&'+query)
            p.locator('#solo-turn').wait_for(state='attached')
            p.wait_for_timeout(160)
        def assign(jobs):
            visit('city='+str(state['world']['house']['capital'])+'&tab=economy')
            for job,n in jobs:
                for i in range(n):
                    target='[data-job='+job+'][data-delta="1"]'
                    if p.locator(target+':visible:enabled').count():send(target)
        def decide(action):
            click('[data-solo='+action+']')
            send('[data-solo=confirm]')
        def bill():
            if not p.locator('#gift-preview:visible').count():click('#open-offering')
        def buy():
            t=state['tribute']
            w=state['world']
            stock=w['house']['stock']
            goods=t['bill']['materials']
            cap=w['forecast']['capacity']
            candidates=[o for o in w['trade']['offers'] if o.get('ai') and o['material'] in goods and
                o['amount']+stock[o['material']]<=cap[o['material']] and o['price']<=stock['silver'] and
                ('silver' not in goods or o['material']=='provisions' and o['price']*4<o['amount'])]
            if not candidates:return False
            item=min(candidates,key=lambda o:o['price']/o['amount'])
            market()
            if p.locator('[data-goods=""]').count():click('[data-goods=""]')
            send('[data-market=buy][data-id="'+item['id']+'"]')
            click('[data-action=return-bill]')
            return True
        retreat()
        assign([('farming',2),('trade',2),('logging',1),('mining',1)])
        while state['world']['tick']<700:
            t=state['tribute']
            w=state['world']
            tick=w['tick']
            if t['phase']=='lost':break
            if t['phase']=='milestone':
                photo('ragnarok')
                send('[data-solo=continue]')
                continue
            if t['canAdvance']:
                if tick in [24,48,96,168,240]:
                    assign([('farming',3),('trade',2),('logging',1),('mining',1)])
                if tick==24:
                    visit('pane=development&tab=studies&knowledge=treaties')
                    send('[data-progress=learn][data-kind=treaties]')
                if tick in (48,120,240):
                    market()
                    photo('market'+str(tick))
                    click('[data-commerce-tab=routes]')
                    photo('routes'+str(tick))
                if tick==120:
                    click('[data-review-route][data-choice=route]')
                    send('[data-north=confirm]')
                if tick%12==11 and tick>36 and int(t['shortage'])>0:buy()
                turn()
                continue
            bill()
            if tick in [12,240,288,300] or t['phase']=='last':photo('due'+str(tick))
            if int(t['shortage']):
                for i in range(5):
                    if not int(state['tribute']['shortage']) or not buy():break
            t=state['tribute']
            if int(t['shortage']) and t['phase']=='due' and not t['bill']['thread']:
                available=int(t['available'])
                if 'verdandi' in t['threads'] and (int(t['outlook']['available'])>available or t['angerAfter']>=60):
                    click('[data-solo=threads]')
                    decide('verdandi')
                    continue
                if 'skuld' in t['threads'] and (int(t['skuld']['remaining'])<=available or t['angerAfter']>=100):
                    click('[data-solo=threads]')
                    decide('skuld')
                    continue
                if 'urd' in t['threads'] and t['angerAfter']>=45:
                    click('[data-solo=threads]')
                    decide('urd')
                    continue
            if int(t['available']):
                click('[data-solo=fit]')
                decide('pay')
            else:
                assert int(t['shortage'])>0 and int(t['available'])==0
                decide('refuse')
        assert state['tribute']['phase']=='lost'
        (out/'saga.json').write_text(json.dumps(state['tribute'],ensure_ascii=False,indent=2))
        photo('lost')
        p.reload()
        p.locator('.offering-saga').wait_for()
        photo('reload')
        market()
        assert p.locator('[data-market]:enabled,[data-market-form]').count()==0
        photo('closed')
        click('#army-nav')
        assert not p.locator('[data-order]:enabled').count()
        photo('army-final')
        print('Finished',state['world']['tick'],state['tribute']['winters'])

    try:
        start()
        if full:journey()
        else:shortcuts()
        assert not errors,errors
    except Exception:
        p.screenshot(path=out/('error-%d.png'%width))
        print(errors, p.locator('body').inner_text()[-1000:])
        print(p.evaluate("""Array.from(document.querySelectorAll('button,a')).filter(e=>e.offsetWidth).slice(0,42).map(e=>e.id||JSON.stringify(e.dataset)).join(' ')"""))
        raise

with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    proc=subprocess.Popen(['node','server.mjs'],stdout=subprocess.PIPE,text=True,env=dict(os.environ,HOST='127.0.0.1',PORT='0',ASGARD_DATA=folder))
    try:
        url='http://127.0.0.1:'+proc.stdout.readline().split()[-1]
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--enable-gpu','--use-angle=metal'])
        page=browser.new_page(viewport=dict(width=width,height=844 if mobile else 900),has_touch=mobile,locale='ru-RU',reduced_motion='reduce')
        play(page,url)
    finally:
        proc.terminate()
        proc.wait()
        log.close()
