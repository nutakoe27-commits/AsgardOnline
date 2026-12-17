"""Verify the hall against a real temporary server, including desktop/mobile routing."""
import argparse
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
from kingdom import shared_server
from live_lobby import advance


def check(browser, args, w, h):
    with TemporaryDirectory() as td:
        root = Path(td)
        clock = root / 'clock'
        clock.write_text(str(int(datetime.now().timestamp() * 1000)))
        with shared_server(args, root / 'data', clock=clock) as server:
            mobile = w <= 850
            ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=mobile, is_mobile=mobile, locale='ru-RU')
            p = ctx.new_page()
            p.set_default_timeout(7500)
            errors = []
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
            surface = p.locator('#surface')
            menu = p.locator('#phone-nav' if mobile else '#hall-nav')

            def press(locator):
                locator.tap() if mobile else locator.click()

            def loaded():
                expect(surface).not_to_have_attribute('aria-busy', 'true')
                expect(surface).not_to_contain_text('Не удалось открыть раздел')
                assert p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), p.url
                assert not errors, errors[:2]

            def photo(name):
                loaded()
                p.wait_for_timeout(175)
                p.screenshot(path=args.output / (name + '-' + str(w) + '.png'))

            def hall(name):
                expect(surface.locator('a.primary')).to_have_count(1)
                expect(surface.locator('a.primary')).to_have_text(name)
                assert surface.locator('a.primary').evaluate("""a => {
                  const r = a.getBoundingClientRect();
                  return r.top >= 0 && r.bottom <= innerHeight && a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                }"""), name
                loaded()

            p.goto(server)
            hall('Начать обучение')
            photo('welcome')
            press(surface.locator('.primary'))
            expect(p.locator('#landing-progress')).to_have_text('1 / 7')
            press(p.locator('#landing-go'))
            press(p.locator('#capital'))
            expect(p.locator('#landing-progress')).to_have_text('2 / 7')
            press(p.locator('#landing-help'))
            press(p.locator('#landing-lobby'))
            hall('Продолжить обучение')
            photo('resume')
            press(surface.locator('[data-skip-course]'))
            hall('К одиночной игре')
            photo('offer')
            press(surface.locator('.primary'))
            expect(surface.locator('.gate-new')).to_be_visible()
            # Existing network links and player saves remain valid.
            p.goto(server + '/#worlds/world-kingdom-midgard')
            expect(surface).to_contain_text('Условия высадки')
            press(surface.locator('a.primary'))
            press(surface.get_by_role('link', name='Создать аккаунт'))
            p.get_by_label('Имя игрока').fill('Карл-Северный')
            p.get_by_label('Пароль').fill('test-local-only-landing')
            press(surface.get_by_role('button', name='Создать аккаунт'))
            expect(surface).to_contain_text('Условия высадки')
            expect(surface.locator('a.primary')).to_have_text('Войти в мир')
            base = '/api/kingdom/session?world='
            assert ctx.request.post(server + base + 'kingdom-midgard', data={}).ok
            p.goto(server)
            hall('Продолжить игру')
            photo('reign')
            press(p.locator('#account-chip'))
            photo('account')
            p.keyboard.press('Escape')
            expect(p.locator('#account-chip')).to_be_focused()
            for item in ['sagas/profile','sagas/chronicle','sagas/achievements','sagas/collection','shop','settings']:
                press(p.locator('#account-chip'))
                press(p.locator('#profile-menu a[href="#' + item + '"]'))
                p.wait_for_url('**/#' + item)
                loaded()
            for i in [1, 2, 3, 4, 0]:
                press(menu.locator('a').nth(i))
                expect(menu.locator('a').nth(i)).to_have_attribute('aria-current', 'page')
                loaded()
            for i in range(6):
                a = surface.locator('.shortcuts a').nth(i)
                assert 'world=kingdom-midgard' in a.get_attribute('href')
                press(a)
                expect(p.locator('#heading')).to_be_visible()
                loaded()
                press(menu.locator('a').first)
                hall('Продолжить игру')
            press(menu.locator('a').last)
            expect(surface.locator('.scenario-grid article')).to_have_count(8)
            photo('lessons')
            for index in range(8):
                item = surface.locator('.scenario-grid h2 a').nth(index)
                label = item.inner_text()
                press(item)
                expect(surface.locator('article.solo h2')).to_have_text(label)
                assert '?lesson=' in surface.locator('a.primary').get_attribute('href')
                press(surface.get_by_role('link', name='К сценариям'))
                expect(surface.locator('.scenario-grid article')).to_have_count(8)
            press(menu.locator('a').first)
            hall('Продолжить игру')
            for n, key in [(0, 'unit='), (1, 'city=')]:
                a = surface.locator('.chores .sigil').nth(n)
                assert key in a.get_attribute('href')
                press(a)
                expect(p.locator('#selection')).to_be_visible()
                photo_element = p.locator('#selection')
                expect(photo_element).to_contain_text('Разведчик' if n == 0 else 'Карл-Северный')
                p.goto(server)
                hall('Продолжить игру')
            advance(clock, 32 * 86400000)
            p.reload()
            hall('Выбрать следующий мир')
            photo('archive')
            press(p.get_by_role('link', name='Полная история'))
            expect(surface).to_contain_text('Итоги королевства')
            loaded()
            ctx.close()
            print(w, h, 'navigation, skip, tasks and saga passed', flush=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--node', default='node')
    cli.add_argument('--server', type=Path, default=Path.cwd())
    cli.add_argument('--chromium', required=True)
    cli.add_argument('--output', type=Path, required=True)
    options = cli.parse_args()
    options.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=options.chromium)
        for size in [(1440, 900), (390, 844)]:
            check(browser, options, *size)
        browser.close()
