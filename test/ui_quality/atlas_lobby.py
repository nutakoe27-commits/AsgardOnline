"""Exercise the Atlas lobby against a fresh local server. No mocked API responses."""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
from kingdom import shared_server
from live_lobby_realm import WORLD

# These are the tab counts in the supplied gallery, not a list of test snapshots.
GROUPS = {
    21: ('worlds', 5), 22: ('friends', 4), 23: ('book', 3), 24: ('sagas', 5),
    25: ('shop', 7), 26: ('settings', 7), 27: ('honour', 7), 28: ('realm', 7),
    29: ('armies', 6), 30: ('trade', 6), 31: ('development', 7), 32: ('pantheon', 5)
}
SIZES = {1440: 900, 390: 844, 1366: 768, 360: 800}


def tour(args, context, origin, width, engine):
    page = context.new_page()
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    surface = page.locator('#surface')
    shots = []
    mobile = width < 600

    def activate(node):
        if mobile:
            node.tap()
        else:
            node.focus()
            node.press('Enter')

    def ready():
        page.wait_for_function("""() => document.querySelector('#surface:not([aria-busy]) > :first-child') !== null""")
        expect(surface).not_to_contain_text('Не удалось открыть раздел')
        expect(surface).not_to_contain_text('Загружаем данные')

    def go(fragment):
        page.goto(origin + '/lobby#' + fragment)
        ready()

    def photo(key):
        ready()
        page.evaluate('document.fonts.ready')
        assert not errors, (key, errors)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (key, 'overflow')
        if not args.baseline:
            for nav in page.locator('.north-rail, #section-nav:visible, .heading .tabs').all():
                assert nav.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), (key, 'navigation overflow')
            assert page.locator('#hall-nav:visible, #phone-nav:visible, .north-rail:visible').count() == 1
            expect(page.locator('#main')).to_have_css('border-top-style', 'solid')
        if args.output and engine == 'chromium' and width in (1440, 390):
            page.screenshot(path=args.output / f'{key}-{width}x{SIZES[width]}.png', animations='disabled')
        shots.append(key)

    print(engine, width, 'guest', flush=True)
    go('continue')
    photo('00-01')
    if not args.baseline:
        paused = page.get_by_role('button', name='Сетевая игра', exact=True)
        expect(paused).to_be_disabled()
        expect(paused).to_have_accessible_description('На паузе')
        expect(surface.locator('a[href^="#worlds/"]')).to_have_count(0)
        before = page.url
        box = paused.bounding_box()
        (page.touchscreen.tap if mobile else page.mouse.click)(
            box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        assert page.url == before
        page.locator('.north-rail [href="#solo"]').focus()
        paused.evaluate('node => node.focus()')
        expect(page.locator('.north-rail [href="#solo"]')).to_be_focused()
        page.keyboard.press('Tab')
        expect(paused).not_to_be_focused()
        # macOS WebKit can skip all links unless full keyboard access is enabled.
        if engine == 'chromium':
            expect(page.locator('.north-rail [href="#book/lessons"]')).to_be_focused()
    activate(page.locator('.north-rail [href="#solo"]'))
    page.locator('[name=seed]').fill('571')
    photo('00-02')
    activate(page.locator('.gate-new button'))
    page.wait_for_url('**/kingdom?solo=1')
    page.locator('#solo-turn').wait_for()
    go('continue')
    expect(page.locator('.gate-bill')).to_be_visible()
    photo('00-03')
    activate(page.locator('.north-rail [href="#solo/sagas"]'))
    expect(page.locator('.gate-history')).to_be_visible()
    photo('00-04')
    activate(page.locator('#account-chip'))
    expect(page.locator('[name=name]')).to_be_visible()
    photo('20-1')
    activate(surface.locator('a[href^="#account/register"]'))
    activate(surface.locator('summary'))
    expect(page.locator('[name=key]')).to_be_visible()
    photo('20-2')
    if not args.baseline:
        surface.locator('summary').focus()
        page.keyboard.press('Escape')
        expect(page.locator('[name=key]')).to_be_hidden()
        expect(surface.locator('summary')).to_be_focused()
    name = 'Эйрик' + str(width)
    page.get_by_label('Имя игрока').fill(name)
    page.get_by_label('Пароль').fill('test-asgard-local-only')
    activate(page.get_by_role('button', name='Создать аккаунт'))
    expect(page.locator('#account-chip')).to_contain_text(name)
    response = context.request.post(origin + f'/api/kingdom/session?world={WORLD}', data={})
    assert response.ok, response.text()
    # Same preference as when leaving a network session.
    page.evaluate("localStorage.setItem('asgard.lastMode','shared')")
    page.reload()
    expect(surface).to_contain_text('Продолжить игру')
    if not args.baseline:
        expect(surface.locator('.gate-start')).to_have_attribute('href', '/kingdom?solo=1')
        expect(surface.locator('.north-rail button')).to_be_disabled()
    photo('20-4')
    activate(page.locator('#profile-menu summary'))
    photo('20-5')
    page.keyboard.press('Escape')
    expect(page.locator('#profile-menu summary')).to_be_focused()

    for group, (name, count) in GROUPS.items():
        print(engine, width, name, flush=True)
        go(name)
        tabs = page.locator('#heading nav a')
        expect(tabs).to_have_count(count)
        for idx in range(count):
            tab = tabs.nth(idx)
            if not tab.get_attribute('aria-current'):
                activate(tab)
                expect(tabs.nth(idx)).to_have_attribute('aria-current', 'page')
            photo(f'{group}-{idx+1}')
        if group == 21:
            go('worlds/world-' + WORLD)
            photo('21-6')
            go('worlds/observe-' + WORLD)
            photo('21-7')
        if group == 26:
            activate(page.get_by_role('link', name='Безопасность и способы входа'))
            expect(surface).to_contain_text('Активные сеансы')
            photo('47-1')

    go('sagas/profile')
    activate(surface.get_by_role('link', name='Публичный профиль'))
    expect(surface).to_contain_text('Публичный профиль')
    photo('47-2')
    go('friends/create')
    page.get_by_label('Название матча').fill('Горный рубеж')
    activate(page.get_by_role('button', name='Сохранить набор правил'))
    expect(surface).to_contain_text('Горный рубеж')
    photo('47-3')
    activate(page.get_by_role('link', name='Использовать'))
    expect(page.get_by_label('Название матча')).to_have_value('Горный рубеж')
    activate(page.get_by_role('button', name='Создать лобби'))
    expect(page.get_by_role('button', name='Начать матч')).to_be_disabled()
    photo('47-4')
    page.reload()
    expect(page.get_by_role('button', name='Начать матч')).to_be_disabled()
    go('continue')
    expect(surface).to_contain_text('Продолжить игру')
    if not args.baseline:
        go('book/lessons')
        lesson = surface.locator('.scenario-grid h2 a').last
        lesson.scroll_into_view_if_needed()
        lesson.focus()
        top = page.evaluate('scrollY')
        activate(lesson)
        expect(surface.locator('article.solo')).to_be_visible()
        page.go_back()
        expect(lesson).to_be_focused()
        assert abs(page.evaluate('scrollY') - top) <= 1, (top, page.evaluate('scrollY'))
        # Fail one read, then retry the very same page against the real server.
        context.set_offline(True)
        activate(page.locator('#phone-nav a' if mobile else '#hall-nav a').first)
        retry = page.locator('[data-retry]')
        expect(retry).to_be_visible()
        expect(surface).to_contain_text('Нет связи с сервером')
        context.set_offline(False)
        activate(retry)
        expect(surface).to_contain_text('Продолжить игру')
    assert not errors, errors
    print(engine, width, len(shots), 'passed', flush=True)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--server', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--node', default='node')
    parser.add_argument('--chromium')
    parser.add_argument('--output', type=Path)
    parser.add_argument('--baseline', action='store_true')
    parser.add_argument('--widths', type=int, nargs='+', default=list(SIZES))
    parser.add_argument('--engines', nargs='+', default=['chromium', 'webkit'])
    args = parser.parse_args()
    if args.output:
        args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as playwright:
        for engine in args.engines:
            options = {'executable_path': args.chromium} if engine == 'chromium' and args.chromium else {}
            with getattr(playwright, engine).launch(**options) as browser:
                for width in args.widths:
                    viewport = {'width': width, 'height': SIZES[width]}
                    with TemporaryDirectory() as root, shared_server(args, Path(root) / 'data') as origin:
                        with browser.new_context(viewport=viewport, locale='ru-RU', has_touch=width < 600,
                                                 is_mobile=width < 600, reduced_motion='reduce') as context:
                            tour(args, context, origin, width, engine)
