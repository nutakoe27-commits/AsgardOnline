"""Run the signed-in lobby with two real realms and a test-controlled wall clock."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright
from kingdom import shared_server


def advance(clock, milliseconds):
    stage = clock.with_suffix(".next")
    stage.write_text(str(int(clock.read_text()) + milliseconds))
    stage.replace(clock)


def browse(page, origin, fragment):
    page.goto(origin + "/lobby#" + fragment)
    expect(page.locator("#surface")).not_to_contain_text("Загружаем данные…")


def world_entry(page, code):
    if code == "kingdom-midgard":
        page.locator('#surface a[href="#worlds/world-' + code + '"].primary').click()
        expect(page.get_by_role("heading", name="Условия высадки", exact=True)).to_be_visible()
    page.locator('#surface a[href$="world=' + code + '"].primary').click()
    expect(page.locator("#selection h2")).to_be_visible()
    expect(page.locator("#map[data-renderer]")).to_be_visible()


def journey(browser, origin, clock, output, width, height):
    with browser.new_context(viewport={"width": width, "height": height}, locale="ru-RU",
                             has_touch=width < 700, is_mobile=width < 700) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        account = f"Лобби-{width}"
        browse(page, origin, "account/register")
        page.get_by_label("Имя игрока").fill(account)
        page.get_by_label("Пароль").fill("test-asgard-local-only")
        page.get_by_role("button", name="Создать аккаунт").click()
        expect(page.get_by_role("heading", name="Первая высадка")).to_be_visible()
        expect(page.get_by_role("button", name="Сетевая игра", exact=True)).to_be_disabled()
        browse(page, origin, "worlds/open")
        world_entry(page, "kingdom-midgard")

        advance(clock, 1)
        browse(page, origin, "worlds/open")
        world_entry(page, "kingdom-north")
        state = context.request.get(origin + "/api/kingdom/state?world=kingdom-north").json()
        iron = state["house"]["capital"] + 1
        page.goto(origin + f"/kingdom?mode=shared&world=kingdom-north&tile={iron}")
        expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
        expect(page.locator("#map[data-renderer]")).to_be_visible()
        page.get_by_role("link", name="Справка о железной шахте").click()
        expect(page.locator("#context")).to_contain_text("Северный поход")
        expect(page.get_by_role("heading", name="Книга знаний")).to_be_visible()
        page.get_by_role("link", name="К карте", exact=True).first.click()
        expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
        page.get_by_role("button", name="Строительство", exact=True).click()
        page.get_by_role("button", name="Железная шахта", exact=False).click()
        expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
        page.wait_for_load_state("networkidle")
        camera = """() => {
          const key = Object.keys(localStorage).find(k=>k.startsWith('asgard.kingdom.session.') && k.includes('.kingdom-north.'));
          const {x,y,zoom,selected} = JSON.parse(localStorage[key]);
          return [x,y,zoom,selected];
        }"""
        before = page.evaluate(camera)
        assert before[-1] == iron
        page.close()

        advance(clock, 45 * 60_000)
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        browse(page, origin, "continue")
        expect(page.get_by_role("heading", name=account)).to_be_visible()
        expect(page.locator(".resume")).to_contain_text("Северный поход")
        expect(page.get_by_text("Готово: Железная шахта").first).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        output.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=output / f"lobby-{width}.png", full_page=width >= 700, animations="disabled")
        page.get_by_role("link", name="Продолжить игру", exact=True).last.click()
        expect(page.locator("#selection h2")).to_be_visible()
        expect(page.locator("#map[data-renderer]")).to_be_visible()
        assert "world=kingdom-north" in page.url
        assert page.evaluate(camera) == before
        # The journal retains the same target once the away message is read.
        browse(page, origin, "continue/events")
        story = page.locator("a.event-row").filter(has_text="Готово: Железная шахта").first
        assert 'tile=' + str(iron) in story.get_attribute('href')
        story.tap() if width < 700 else story.click()
        expect(page.locator("#selection")).to_contain_text("Железная шахта")
        expect(page.locator("#map[data-renderer]")).to_be_visible()
        assert "world=kingdom-north" in page.url and page.evaluate(camera)[-1] == iron
        page.screenshot(path=output / f"mine-event-{width}.png", animations="disabled")
        other = context.request.get(origin + "/api/kingdom/state?world=kingdom-midgard").json()
        assert not other["outposts"], other["outposts"]

        browse(page, origin, "realm/overview?world=kingdom-north")
        page.get_by_role("combobox", name="Мир королевства").select_option("kingdom-midgard")
        expect(page.get_by_role("combobox", name="Мир королевства")).to_have_value("kingdom-midgard")
        expect(page.get_by_role("link", name="К карте", exact=True)).to_have_attribute("href", "/kingdom?mode=shared&world=kingdom-midgard")

        page.locator("#profile-menu summary").click()
        page.locator("#profile-menu").get_by_role("link", name="Настройки").click()
        page.get_by_role("link", name="Звук", exact=True).click()
        expect(page.get_by_role("link", name="К миру", exact=True)).to_have_attribute("href", "#realm/overview?world=kingdom-midgard")
        page.get_by_role("link", name="К миру", exact=True).click()
        expect(page.get_by_role("combobox", name="Мир королевства")).to_have_value("kingdom-midgard")
        page.goto(origin + "/?league=classic#boosters")
        expect(page.locator("html")).to_have_attribute("data-interface", "hall")
        expect(page.get_by_role("heading", name="Усиления", exact=True)).to_be_visible()
        assert "league=classic" in page.url and page.url.endswith("#boosters")
        browse(page, origin, "worlds/upcoming")
        northern = page.locator(".panel", has=page.get_by_role("heading", name="Северный поход", exact=True))
        northern.get_by_role("button", name="Записаться").click()
        expect(northern.get_by_role("button", name="Отменить запись")).to_be_visible()
        page.reload()
        expect(northern.get_by_role("button", name="Отменить запись")).to_be_visible()

        assert not errors, errors
        print(f"Lobby, scoped two worlds, knowledge round-trip, away event, preregistration {width}×{height} OK", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--chromium")
    parser.add_argument("--webkit", action="store_true")
    parser.add_argument("--node", default="node")
    parser.add_argument("--server", type=Path, default=Path.cwd())
    args = parser.parse_args()
    with sync_playwright() as runtime:
        engine = runtime.webkit if args.webkit else runtime.chromium
        with engine.launch(executable_path=None if args.webkit else args.chromium) as browser:
            for width, height in ((1440, 900), (390, 844)):
                with TemporaryDirectory() as path:
                    root = Path(path)
                    clock = root / "clock"
                    clock.write_text(str(int(datetime.now(timezone.utc).timestamp() * 1000)))
                    with shared_server(args, root / "data", clock) as origin:
                        journey(browser, origin, clock, args.output, width, height)
