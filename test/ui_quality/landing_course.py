"""First Landing acceptance. Uses normal input and actual 3D terrain picking.

With --realtime, run the game's own clock continuously. Otherwise accelerate
the browser clock only while production runs. No world or order is injected.
"""
import argparse
import json
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
from kingdom import shared_server


def walkthrough(browser, origin, args):
    mobile = args.mobile
    width, height = (390, 844) if mobile else (1440, 900)
    out = args.out / ('mobile' if mobile else 'desktop')
    out.mkdir(parents=True, exist_ok=True)
    size = {'width': width, 'height': height}
    context = browser.new_context(viewport=size, is_mobile=mobile, has_touch=mobile, locale='ru-RU',
                                  **({'record_video_dir': out, 'record_video_size': size} if args.video else {}))
    page = context.new_page()
    page.set_default_timeout(10000)
    if not args.realtime:
        page.clock.install()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(str(r.status) + ' ' + r.url) if r.status >= 400 else None)
    began = time.monotonic()
    report = []
    guide = page.locator('#landing-course')
    task = page.locator('#landing-task')
    pace = 1400 if args.realtime else 360

    def snapshot(tag):
        page.wait_for_timeout(pace)
        page.screenshot(path=out / (tag + '.png'))
        note = {'name': tag, 'elapsed': round(time.monotonic() - began, 1),
                'stage': guide.get_attribute('data-step'), 'task': task.inner_text()}
        report.append(note)
        print(note, flush=True)
        assert page.evaluate('document.body.scrollWidth <= innerWidth'), tag
        assert not errors, errors[:2]

    def click(selector):
        item = page.locator(selector).first
        if mobile:
            item.tap()
        else:
            item.click()
        page.wait_for_timeout(600 if args.realtime else 140)

    def stage(n):
        expect(guide).to_have_attribute('data-step', str(n), timeout=20000)

    def wait_for_queue(n):
        speed = page.locator('#landing-boost')
        timer = page.locator('#landing-time')
        def remaining():
            return timer.evaluate('(node) => +node.dataset.eta - Date.now()')
        expect(speed).to_be_visible()
        expect(speed).to_have_attribute('aria-pressed', 'false')
        if args.boost:
            normal = remaining()
            click('#landing-boost')
            expect(page.locator('#season')).to_contain_text('×500')
            fast = remaining()
            assert 0 < fast < normal and abs(5 * fast - normal) < 7200, (fast, normal)
            snapshot('03-fast' if n == 4 else '06-fast')
            if n == 4:
                click('#landing-fold')
                expect(page.locator('#season')).to_contain_text('×100')
                expect(speed).to_be_hidden()
                click('#landing-fold')
                click('#landing-boost')
                click('#kingdom-nav')
                expect(speed).to_be_hidden()
                expect(page.locator('#season')).to_contain_text('×100')
                click('#landing-go')
                click('#landing-boost')
                expect(page.locator('#season')).to_contain_text('×500')
        if not args.realtime:
            ms = page.locator('#landing-time').evaluate('(node) => +node.dataset.eta - Date.now()')
            assert 0 < ms < 270000, ms
            page.clock.fast_forward(int(ms + 2500))
        expect(guide).to_have_attribute('data-step', str(n), timeout=270000)
        expect(page.locator('#season')).to_contain_text('×100')
        expect(speed).to_be_hidden()

    try:
        page.goto(origin + '/kingdom?course=landing')
        stage(1)
        expect(page.locator('#map')).to_have_attribute('data-renderer', '3d', timeout=15000)
        snapshot('01-capital')
        click('#landing-help')
        expect(page.locator('#landing-info')).to_be_visible()
        click('#landing-close')
        click('#landing-fold')
        expect(page.locator('#landing-go')).to_be_hidden()
        click('#landing-fold')
        click('#zoom-in')
        click('#landing-go')
        page.wait_for_timeout(850)
        xy = page.locator('#map').evaluate('''canvas => {
            const [x,y] = canvas.projectHex(canvas.centerHex());
            const box = canvas.getBoundingClientRect();
            return [x+box.left,y+box.top];
        }''')
        (page.touchscreen.tap if mobile else page.mouse.click)(*xy)
        stage(2)
        click('#landing-go')
        snapshot('02-build')
        click('[data-order="build"][data-kind="granary"]')
        stage(3)
        click('#landing-go')
        page.wait_for_timeout(550)
        snapshot('03-iron')
        click('[data-action="plot-build"]')
        snapshot('03-order')
        click('[data-order="develop"][data-kind="mine"]')
        expect(page.locator('#landing-time')).to_be_visible()
        snapshot('03-mine')
        click('#landing-go')
        expect(page.locator('#resources [data-material="iron"]')).to_have_attribute('aria-pressed', 'true')
        snapshot('03-income')
        click('#landing-go')
        expect(page.locator('.city-projects')).to_be_visible()
        snapshot('03-city-queue')
        click('#landing-go')
        page.wait_for_timeout(600)
        page.reload()
        stage(3)
        expect(page.locator('#landing-time')).to_be_visible()
        wait_for_queue(4)
        click('#landing-go')
        snapshot('04-scouts')
        click('[data-action="march"]')
        project = page.locator('#map').evaluate("""canvas => {
            const [x,y] = canvas.projectHex(canvas.centerHex()+1);
            const box = canvas.getBoundingClientRect();
            return [x+box.left,y+box.top];
        }""")
        (page.touchscreen.tap if mobile else page.mouse.click)(*project)
        expect(page.locator('[data-action="confirm-march"]')).to_be_visible()
        click('#landing-go')
        expect(page.locator('[data-action="confirm-march"]')).to_be_visible()
        snapshot('04-route')
        click('[data-action="cancel-target"]')
        click('[data-action="auto-scout-start"]')
        stage(5)
        snapshot('04-moving')
        click('#landing-go')
        snapshot('05-knowledge')
        click('[data-progress="learn"][data-kind="smithcraft"]')
        stage(6)
        click('#landing-go')
        snapshot('06-workers')
        while page.locator('#landing-go').inner_text() == 'К жителям':
            click('button.landing-target[data-job]')
        click('#landing-go')
        snapshot('06-recruit')
        click('[data-order="recruit"][data-kind="levy"]')
        expect(page.locator('#landing-time')).to_be_visible()
        snapshot('06-queue')
        click('#landing-go')
        snapshot('06-supply')
        wait_for_queue(7)
        expect(page.locator('#landing-final')).to_be_visible()
        snapshot('07-world')
        click('#landing-finish')
        snapshot('07-finish')
        checkpoint = page.evaluate("JSON.parse(localStorage.getItem('asgard.midgard.landing.1.guest'))")
        assert checkpoint['status'] == 'completed' and sorted(checkpoint['done']) == list(range(1,8))
        world = checkpoint['world']
        house = world['houses']['raven']
        assert 'granary' in world['cities'][str(house['capital'])]['buildings']
        assert next(p for p in world['outposts'].values() if p['kind'] == 'mine')['supply'] > 0
        assert house['progress']['practice']['explored'] >= 5
        assert 'smithcraft' in house['progress']['learned']
        assert any(u['house'] == 'raven' and u['kind'] == 'levy' for u in world['companies'].values())
        click('#landing-solo')
        page.wait_for_url('**/#solo')
        expect(page.locator('.gate-new')).to_be_visible()
        report.append({'tick': world['tick'], 'done': checkpoint['done'], 'practice': house['progress']['practice'],
                       'boosted': args.boost, 'clock': 'continuous' if args.realtime else 'accelerated', 'url': page.url,
                       'elapsed': round(time.monotonic() - began, 1)})
    except Exception:
        print('errors', errors[:6], page.url)
        page.screenshot(path=out / 'error.png')
        raise
    finally:
        (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
        context.close()
        if args.video:
            page.video.path().rename(out / 'course.webm')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--server', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--node', default='node')
    parser.add_argument('--chromium')
    parser.add_argument('--mobile', action='store_true')
    parser.add_argument('--video', action='store_true')
    parser.add_argument('--boost', action='store_true')
    parser.add_argument('--realtime', action='store_true')
    parser.add_argument('--out', type=Path, required=True)
    opts = parser.parse_args()
    with tempfile.TemporaryDirectory() as data, shared_server(opts, Path(data)) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=opts.chromium, args=['--enable-gpu'])
        walkthrough(browser, url, opts)
        browser.close()
