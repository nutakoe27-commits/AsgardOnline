"""Atlas city, orders, map and journal. Run on a temporary local server only.
python test/ui_quality/atlas_city.py --out /tmp/atlas-city
"""
import argparse
import os
import platform
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from uuid import uuid4

from playwright.sync_api import sync_playwright, expect


ROOT = Path(__file__).resolve().parents[2]
CATALOG = {
    'economy': ['granary', 'storehouse', 'well'],
    'infrastructure': ['smithy'],
    'military': ['palisade', 'hirdHall', 'stable', 'shipyard'],
    'trade': ['treasury', 'royalMint'],
    'faith': ['greatTemple'],
}


def journey(browser, origin, out, width, height, case):
    mobile = width < 700
    p = browser.new_page(viewport=dict(width=width, height=height), has_touch=mobile,
                         is_mobile=mobile, locale='ru-RU')
    p.set_default_timeout(5000)
    if case == 'dismiss':
        p.add_init_script('localStorage.setItem("asgard.lobby.device.1", JSON.stringify({confirmOrders:true}))')
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    endpoint = origin + '/api/solo'
    q = p.locator
    panel = q('#selection')
    canvas = q('#map')

    def click(selector):
        node = q(selector).first
        (node.tap if mobile else node.click)()

    def send(selector):
        with p.expect_response(lambda r: r.url.startswith(endpoint) and r.request.method == 'POST') as res:
            click(selector)
        assert res.value.ok, res.value.text()
        p.wait_for_function("!document.querySelector('main[aria-busy=true]')")
        return res.value.json()

    def tile(k):
        p.wait_for_timeout(200)
        xy = canvas.evaluate('(el,k)=>{const [x,y]=el.projectHex(k);return {x,y}}', k)
        (canvas.tap if mobile else canvas.click)(position=xy)

    def shot(label):
        p.wait_for_timeout(240)
        assert not errors, errors
        assert p.evaluate('document.body.scrollWidth <= innerWidth + 1'), label
        p.screenshot(path=out/f'{label}-{width}.png')

    try:
        p.request.get(endpoint)
        response = p.request.post(endpoint, data={'requestId':uuid4().hex, 'action':'new', 'seed':571, 'name':'Хедебю'})
        assert response.ok, response.text()
        home = response.json()['world']['house']['capital']
        p.goto(origin + '/kingdom?solo=1', timeout=10000)
        expect(canvas).to_have_attribute('data-renderer', '3d')
        p.wait_for_timeout(240)
        if case == 'city':
            tile(home)
            for view in ('land', 'unit', 'city'):
                sel = f'[data-view="{view}"]'
                click(sel)
                expect(q(sel)).to_have_attribute('aria-pressed', 'true')
                if view == 'land':
                    shot('16-0')
            expect(q('.city-building')).to_have_count(0)
            shot('overview')
            click('[data-city-tab="construction"]')
            for group, (category, buildings) in enumerate(CATALOG.items(), 1):
                click(f'[data-city-category="{category}"]')
                expect(q(f'[data-city-category="{category}"]')).to_have_attribute('aria-pressed', 'true')
                shot(f'03-{group}')
                for index, kind in enumerate(buildings, 1):
                    click(f'[data-building="{kind}"]')
                    expect(q(f'[data-building-preview="{kind}"]')).to_be_visible()
                    expect(q('#city-building-effect')).not_to_be_empty()
                    q(f'[data-building-preview="{kind}"]').scroll_into_view_if_needed()
                    shot(f'{40+group}-{index}')
                    click('#context-back')
                    expect(q(f'[data-city-category="{category}"]')).to_have_attribute('aria-pressed','true')
            click('[data-building="greatTemple"]')
            p.reload()
            expect(q('[data-building-preview="greatTemple"]')).to_be_visible()
            click('#close-desk')
            click('#capital')
            expect(q('.city-building')).to_have_count(0)
            click('[data-city-tab="economy"]')
            shot('04-2')
            click('#context-back')
            click('[data-city-tab="construction"]')
            click('[data-city-category="faith"]')
            shot('04-1')
            click('[data-city-category="economy"]')
            click('[data-building="granary"]')
            send('[data-order="build"][data-kind="granary"]')
            expect(q('.city-work')).to_contain_text('Амбар')
            click('[data-building="well"]')
            send('[data-order="build"][data-kind="well"]')
            click('[data-action="project-edit"][data-index="1"]')
            q('[data-action="project-confirm"]').scroll_into_view_if_needed()
            shot('04-5')
            click('[data-action="project-confirm"]')
            expect(panel).to_contain_text('Вернётся на склад')
            shot('04-6')
            click('[data-action="project-keep"]')
            click('[data-action="project-confirm"]')
            result = send('[data-action="project-cancel"]')
            assert [i['kind'] for i in result['world']['cities'][0]['queue']] == ['granary']
            click('[data-action="project-edit"][data-index="0"]')
            click('[data-action="project-confirm"]')
            expect(panel).to_contain_text('материалы будут потеряны')
            result = send('[data-action="project-cancel"]')
            assert not result['world']['cities'][0]['queue']
            click('#context-back')
            click('[data-city-tab="automation"]')
            expect(q('select[name=priority]')).to_be_visible()
            shot('04-4')
            click('#context-back')
            click('[data-city-tab="economy"]')
            send('[data-job="logging"][data-delta="-1"]')
            click('#context-back')
            click('[data-city-tab="army"]')
            result = send('[data-order="recruit"][data-kind="scout"]')
            assert result['world']['cities'][0]['queue'][0]['kind'] == 'scout'
            shot('04-3')
        if case == 'dismiss':
            click('#capital')
            click('[data-view="unit"]')
            click('[data-action="formation-panel"]')
            q('[data-action="demobilize"]').scroll_into_view_if_needed()
            shot('46-1')
            click('[data-action="demobilize"]')
            expect(q('[data-context="confirm"]')).to_be_visible()
            shot('46-confirm')
            p.keyboard.press('Escape')
            click('[data-action="demobilize"]')
            result = send('[data-action="local-confirm"]')
            assert not any(u['id']=='company-1' for u in result['world']['companies'])
            expect(q('[data-view="unit"]')).to_have_count(0)
            shot('46-2')
        if case == 'unit':
            click('#army-nav')
            for number,filt in enumerate(('all','idle','scouts','supply'),1):
                sel = f'[data-army-filter="{filt}"]'
                click(sel)
                expect(q(sel).first).to_have_attribute('aria-pressed','true')
                shot(f'14-{number}')
            click('[data-army-filter="all"]')
            click('[data-locate][data-company="company-1"]')
            shot('15-1')
            click('[data-action="formation-panel"]')
            expect(q('[data-action="formation"][data-kind="wall"]')).to_be_disabled()
            expect(q('[data-action="demobilize"]')).to_be_visible()
            q('#unit-detail').scroll_into_view_if_needed()
            shot('15-2')
            send('[data-action="formation"][data-kind="loose"]')
            expect(q('[data-action="formation"][data-kind="loose"]')).to_have_attribute('aria-pressed','true')
            click('#context-back')
            click('[data-action="unit-orders"]')
            click('[data-action="edit-queue"]')
            q('[data-action="queue-task"][data-kind="wait"]').scroll_into_view_if_needed()
            shot('15-3')
            send('[data-action="queue-task"][data-kind="wait"]')
            shot('15-4')
            send('[data-action="remove-order"]')
            click('#context-back')
            click('[data-action="march"]')
            shot('15-5')
            tile(home-1)
            expect(q('[data-action="confirm-march"]')).to_be_enabled()
            shot('15-6')
            send('[data-action="confirm-march"]')
            if mobile:
                click('#close-desk')
            result = send('#solo-turn')
            if mobile:
                p.wait_for_timeout(480)
                click('#return-unit')
            assert any(e['kind']=='move' and e['to']==home-1 for e in result['effects']['events'])
            send('[data-action="auto-scout-start"]')
            expect(q('[data-action="auto-scout-stop"]')).to_be_visible()
            shot('15-7')
            p.wait_for_timeout(400)
            if mobile:
                click('#close-desk')
            result = send('#solo-turn')
            if mobile:
                p.wait_for_timeout(480)
                click('#return-unit')
            assert any(e['kind']=='move' and e['unit']=='company-1' for e in result['effects']['events'])
            send('[data-action="auto-scout-stop"]')
            expect(q('[data-action="auto-scout-start"]')).to_be_visible()
        if case == 'mine':
            tile(home+1)
            expect(q('#workspace-heading')).to_contain_text('Железное месторождение')
            shot('16-1')
            click('[data-action="plot-build"]')
            q('[data-order="develop"][data-kind="mine"]').scroll_into_view_if_needed()
            shot('16-2')
            send('[data-order="develop"][data-kind="mine"]')
            expect(panel).to_contain_text('В очереди')
            shot('16-3')
            click('#close-desk')
            click('#capital')
            expect(q('.brief-work')).to_contain_text('Железная шахта')
            shot('16-4')
            click('#close-desk')
            for _ in range(3):
                p.wait_for_timeout(410)
                result = send('#solo-turn')
            assert any(e.get('project')=='mine' for e in result['effects']['events'])
            p.wait_for_timeout(520)
            tile(home+1)
            expect(q('#workspace-heading')).to_contain_text('Железная шахта')
            shot('16-5')
            previous = panel.inner_text()
            pos = panel.evaluate('e=>e.scrollTop')
            click('#open-journal')
            expect(q('#journal')).to_be_visible()
            expect(q('#journal')).to_contain_text('Железная шахта')
            shot('16-6')
            p.keyboard.press('Escape')
            expect(q('#journal')).to_be_hidden()
            expect(panel).to_be_visible()
            assert panel.inner_text()==previous and panel.evaluate('e=>e.scrollTop')==pos
        assert not errors, errors
        print('PASS',width,case,flush=True)
        return True
    except Exception as error:
        print('FAIL',width,case,str(error)[:720],errors,flush=True)
        p.screenshot(path=out/f'failure-{case}-{width}.png')
        return False
    finally:
        p.context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--chromium')
    parser.add_argument('--webkit')
    parser.add_argument('cases', nargs='*', default=['city','unit','mine','dismiss'])
    args = parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    ok = True
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        proc = subprocess.Popen(['node','server.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,
            env=dict(os.environ,ASGARD_DATA=tmp,HOST='127.0.0.1',PORT='0'))
        try:
            base = 'http://127.0.0.1:' + proc.stdout.readline().split()[-1]
            for family,path,w,h in [(pw.chromium,args.chromium,1440,900),(pw.webkit,args.webkit,390,844)]:
                flags = ['--enable-gpu', '--use-angle=metal'] if family.name == 'chromium' and platform.system() == 'Darwin' else []
                with family.launch(executable_path=path,args=flags) as browser:
                    for scenario in args.cases:
                        ok &= journey(browser,base,args.out,w,h,scenario)
        finally:
            proc.terminate()
            proc.wait(timeout=8)
    raise SystemExit(0 if ok else 1)
