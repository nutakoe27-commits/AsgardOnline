"""Cross-check First Landing, free practice, scenarios and local storage isolation."""
import argparse
import json
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from kingdom import shared_server


def checkpoints(browser, origin, args, mobile):
    out = args.out / ('mobile' if mobile else 'desktop')
    out.mkdir(parents=True, exist_ok=True)
    size = dict(width=360, height=800) if mobile else dict(width=1280, height=720)
    opts = dict(viewport=size, is_mobile=mobile, has_touch=mobile, locale='ru-RU')
    context = browser.new_context(**opts)
    errors = []

    def tab():
        p = context.new_page()
        p.set_default_timeout(8000)
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.clock.install()
        return p

    def click(selector):
        item = page.locator(selector).first
        (item.tap if mobile else item.click)()

    def stored(key):
        return page.evaluate('key=>localStorage.getItem(key)', key)

    def visit(path):
        page.goto(origin + '/kingdom' + path)
        expect(page.locator('#map')).to_have_attribute('data-renderer', '3d')
        page.wait_for_timeout(300)

    def shot(name):
        page.screenshot(path=out / (name + '.png'))
        assert page.evaluate('document.body.scrollWidth <= innerWidth'), name
        assert not errors, errors[:2]

    course = '?course=landing'
    guest = 'asgard.midgard.landing.1.guest'
    practice = 'asgard.kingdom.training.1'
    page = tab()
    if args.standalone:
        page.goto(args.standalone.resolve().as_uri())
        expect(page.locator('#map')).to_have_attribute('data-renderer', '3d')
        expect(page.locator('#landing-course')).to_be_hidden()
        shot('standalone')
    visit('')
    page.clock.fast_forward(7000)
    old = stored(practice)
    assert old and json.loads(old)['version'] == 1
    visit(course)
    click('#capital')
    expect(page.locator('#landing-course')).to_have_attribute('data-step', '2')
    click('#landing-go')
    click('[data-order="build"][data-kind="granary"]')
    expect(page.locator('#landing-course')).to_have_attribute('data-step', '3')
    assert stored(practice) == old
    # Close the entire guest profile and restore its normal browser storage.
    page.close()
    storage = context.storage_state()
    context.close()
    context = browser.new_context(storage_state=storage, **opts)
    page = tab()
    visit(course)
    expect(page.locator('#landing-course')).to_have_attribute('data-step', '3')
    saved = json.loads(stored(guest))
    assert saved['done'] == [1,2]
    assert any(order['kind'] == 'granary' for city in saved['world']['cities'].values() for order in city['queue'])
    shot('resumed')
    click('#landing-go')
    click('[data-action="plot-build"]')
    click('[data-order="develop"][data-kind="mine"]')
    click('#landing-boost')
    expect(page.locator('#season')).to_contain_text('×500')
    click('#landing-help')
    click('#landing-skip-step')
    expect(page.locator('#season')).to_contain_text('×100')
    expect(page.locator('#landing-course')).to_have_attribute('data-step', '4')
    click('#landing-help')
    page.once('dialog', lambda d: d.dismiss())
    click('#landing-restart')
    expect(page.locator('#landing-course')).to_have_attribute('data-step', '4')
    page.once('dialog', lambda d: d.accept())
    click('#landing-skip')
    page.wait_for_url('**/#continue')
    assert json.loads(stored(guest))['status'] == 'skipped'
    visit(course)
    expect(page.locator('#landing-course')).to_have_attribute('data-step', '4')
    click('#landing-help')
    page.once('dialog', lambda d: d.accept())
    click('#landing-restart')
    expect(page.locator('#landing-course')).to_have_attribute('data-step', '1')
    assert stored(practice) == old
    key = '?lesson='
    for name in ('settlement','economy','territory','army','battle','sailing','trade','faith'):
        visit(key + name)
        expect(page.locator('#landing-course')).to_be_hidden()
        expect(page.locator('#practice-guide')).to_be_visible()
        assert json.loads(stored(practice + '.' + name))['lesson']['name'] == name
        shot(name)
        click('#practice-action')
        page.wait_for_timeout(250)
        shot(name + '-target')
        print(size, name, flush=True)
    visit(key + 'economy')
    click('#practice-action')
    click('[data-action="plot-build"]')
    click('[data-order="develop"][data-kind="mine"]')
    visit(key + 'economy')
    expect(page.locator('#practice-action')).to_have_text('К очереди шахты')
    page.once('dialog', lambda d: d.dismiss())
    visit(key + 'economy&restart=1')
    expect(page.locator('#practice-action')).to_have_text('К очереди шахты')
    page.clock.fast_forward(186000)
    expect(page.locator('#practice-task')).to_contain_text('Выполнено')
    assert stored('asgard.lobby.lesson.economy') == 'done'
    page.once('dialog', lambda d: d.accept())
    visit(key + 'economy&restart=1')
    expect(page.locator('#practice-action')).to_have_text('К железной жиле')
    assert stored(practice) == old
    assert stored('asgard.lobby.lesson.economy') == 'done'
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--server', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--node', default='node')
    parser.add_argument('--chromium')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--standalone', type=Path)
    opt = parser.parse_args()
    with tempfile.TemporaryDirectory() as work, shared_server(opt, Path(work)) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=opt.chromium, args=['--enable-gpu'])
        for mobile in (False, True):
            checkpoints(browser, url, opt, mobile)
        browser.close()
