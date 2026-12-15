"""Stress the actual lobby with a long account name, text scaling and view changes."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
from kingdom import shared_server


SIZES = [(360, 780), (390, 844), (430, 932), (768, 1024), (1366, 768),
         (1440, 900), (1700, 925), (1920, 1080), (2560, 1440),
         (780, 360), (844, 390), (932, 430), (1024, 768), (851, 650)]
MEASURE = """() => {
  const box = el => el.getBoundingClientRect();
  const links = [...document.querySelectorAll('header.mast a, #identity summary, .home a, .home button, #phone-nav a')].filter(el=>el.offsetWidth > 0);
  const clipped = links.filter(el => el.scrollWidth > el.clientWidth + 2 && !el.matches('#account-chip')).map(el=>el.textContent);
  const tiny = links.filter(el=>box(el).width < 43.99 || box(el).height < 43.99).map(el=>el.textContent);
  const main = document.querySelector('.home a.primary');
  const r = box(main);
  const menu = document.getElementById('phone-nav');
  const limit = menu.offsetWidth ? box(menu).top : innerHeight;
  const offset = Math.round(r.bottom - limit);
  const blocked = !main.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  return {overflow:document.documentElement.scrollWidth-innerWidth, clipped,tiny,offset,blocked};
}"""


def measures(page, label):
    metrics = page.evaluate(MEASURE)
    print(label, metrics, flush=True)
    assert metrics['overflow'] <= 1 and not metrics['clipped'] and not metrics['tiny'], label
    assert metrics['offset'] <= 0 and not metrics['blocked'], label


def audit(browser, server, args):
    context = browser.new_context(viewport=dict(width=360,height=780), reduced_motion='reduce',locale='ru-RU')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    for mode in ('guest', 'kingdom'):
        if mode == 'kingdom':
            response = context.request.post(server+'/api/account/register', data={
                'name': 'Константин-Северный-Повелитель', 'password': 'local-layout-password'})
            assert response.ok, response.text()
            assert context.request.post(server+'/api/kingdom/session?world=kingdom-midgard',data={}).ok
        page.goto(server)
        expect(page.locator('.home .primary')).to_be_visible()
        assert not page.locator('#map-3d').count()
        for w,h in SIZES:
            page.set_viewport_size(dict(width=w,height=h))
            page.evaluate("window.scrollTo(0,0)")
            measures(page, f'{mode} {w}x{h}')
            if w in [360,780,1366]:
                page.screenshot(path=args.output / f'{mode}-{w}.png')
            page.evaluate("document.documentElement.style.fontSize = '125%'")
            measures(page, f'{mode} {w}x{h} 125%')
            page.evaluate("document.documentElement.style.fontSize = ''")
        assert not errors, errors[:2]
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--node', default='node')
    parser.add_argument('--server', type=Path, default=Path.cwd())
    parser.add_argument('--chromium')
    parser.add_argument('--output', type=Path, required=True)
    options = parser.parse_args()
    options.output.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory() as work, shared_server(options, Path(work)) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=options.chromium)
        audit(browser, url, options)
        browser.close()
