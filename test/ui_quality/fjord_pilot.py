"""Play the pilot from disk with no network or access to private JS state."""
import argparse
import hashlib
import json
import math
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def exercise(browser, html, output, width, height):
    touch = width < 700
    z = 31 if touch else 48
    with browser.new_context(offline=True, viewport=dict(width=width, height=height),
                             device_scale_factor=2 if touch else 1, has_touch=touch,
                             is_mobile=touch, locale='ru-RU') as context:
        page = context.new_page()
        page.set_default_timeout(6000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on('request', lambda r: errors.append(r.url[:100]) if r.url.startswith(('http:', 'https:')) else None)
        page.goto(html.as_uri())
        toggle = page.locator('#fjord-switch')
        tools = page.locator('#fjord-tools')
        board = page.locator('#map')
        card = page.locator('#selection')

        def act(locator):
            if touch:
                locator.tap()
            else:
                locator.click()

        def at(x, y):
            bounds = board.bounding_box()
            point = dict(x=bounds['width']/2 + x*z*math.sqrt(3), y=bounds['height']/2 + y*z*1.5*.8)
            if touch:
                board.tap(position=point)
            else:
                board.click(position=point)

        def snap(label):
            page.wait_for_timeout(160)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            page.screenshot(path=output / f'{label}-{width}.png', animations='disabled')

        expect(toggle).to_have_attribute('aria-pressed', 'false')
        if touch:
            act(toggle)
        else:
            toggle.focus()
            page.keyboard.press('Space')
        expect(toggle).to_have_attribute('aria-pressed', 'true')
        act(tools)
        snap('controls')
        act(page.locator('[data-pitch="0.8"]'))
        expect(page.locator('.fjord-panel')).to_be_hidden()
        x = board.bounding_box()
        px, py = x['x'] + x['width']/2 + math.sqrt(3)*z, x['y'] + x['height']/2
        tip = page.get_by_role('tooltip', include_hidden=True)
        if touch and browser.browser_type.name == 'chromium':
            cdp = context.new_cdp_session(page)
            cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[dict(x=px,y=py)]))
            expect(tip).to_contain_text('Железное месторождение')
            cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
            expect(card).to_be_hidden()
        elif not touch:
            page.mouse.move(px,py)
            expect(tip).to_contain_text('Железное месторождение')
            page.keyboard.press('Escape')
            expect(tip).to_be_hidden()
        at(1,0)
        expect(card.get_by_role('heading', name='Железное месторождение')).to_be_visible()
        act(card.locator('[data-action=plot-build]'))
        act(card.locator('[data-order=develop][data-kind=mine]'))
        expect(card.locator('.plot-order')).to_contain_text('Железная шахта')
        snap('order')
        act(page.locator('#close-desk'))
        act(tools)
        act(page.locator('[data-scene=busy]'))
        page.wait_for_url('**/*fjord=busy*')
        expect(toggle).to_have_attribute('aria-pressed', 'true')
        at(0,0)
        picker = card.locator('.hex-objects')
        expect(picker.locator('button')).to_have_count(4)
        picks = []
        for target in ('[data-view=land]', '[data-view=city]', '[data-company=company-8]', '[data-company=company-1]'):
            tab = picker.locator(target)
            act(tab)
            expect(tab).to_have_attribute('aria-pressed','true')
            picks.append(tab.inner_text())
        expect(card.get_by_role('heading', name='Разведчики', exact=True)).to_be_visible()
        snap('garrison')
        act(card.locator('[data-action=march]'))
        at(1,0)
        preview = card.locator('#route-preview')
        expect(preview).to_contain_text('около')
        confirm = card.locator('[data-action=confirm-march]')
        expect(confirm).to_be_visible()
        for expected in ('false','true'):
            act(toggle)
            expect(toggle).to_have_attribute('aria-pressed',expected)
            expect(confirm).to_be_visible()
            expect(preview).to_contain_text('497 / 496')
        snap('route')
        act(confirm)
        expect(card.locator('.unit-queue li')).to_have_count(1)
        act(page.locator('#close-desk'))
        act(tools)
        act(page.locator('[data-scene=quiet]'))
        page.wait_for_url('**/*fjord=quiet*')
        expect(toggle).to_have_attribute('aria-pressed','true')
        at(1,0)
        expect(card.locator('.plot-order')).to_contain_text('Железная шахта')
        assert not errors, errors
        return dict(width=width,engine=browser.browser_type.name,version=browser.version,
                    offline=True,objects=picks,queueSurvived=True,orderCount=1,errors=errors)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('html',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--chromium')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    file=args.html.resolve()
    runs=[]
    with sync_playwright() as pw:
        for engine, sizes in [(pw.chromium,[(1440,900),(390,844)]),(pw.webkit,[(1366,768),(360,780)])]:
            with engine.launch(executable_path=args.chromium if engine==pw.chromium else None) as browser:
                for width,height in sizes:
                    runs.append(exercise(browser,file,args.output,width,height))
                    print(runs[-1],flush=True)
    (args.output/'checks.json').write_text(json.dumps(dict(sha256=hashlib.sha256(file.read_bytes()).hexdigest(),
                                                        runs=runs),indent=2,ensure_ascii=False)+'\n')
