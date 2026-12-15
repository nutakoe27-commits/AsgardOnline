"""Verify account settings, collection, book, and real season archives in the browser."""

import argparse
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from kingdom import shared_server
from live_lobby_realm import advance, seed_atlas
from playwright.sync_api import expect, sync_playwright


HOUR = 3_600_000
WORLD = "kingdom-midgard"


def verify_device_controls(page, origin, width):
    root = origin + "/lobby#settings/"
    page.goto(root + "graphics")
    page.get_by_label("Детализированные текстуры", exact=False).uncheck()
    page.locator('input[name="zoom"]').fill("125")
    page.get_by_role("button", name="Сохранить настройки").click()
    page.goto(root + "interface")
    page.get_by_label("Режим панелей").select_option("expanded")
    page.get_by_label("Контекстные подсказки", exact=False).uncheck()
    page.get_by_role("button", name="Сохранить настройки").click()
    page.goto(root + "controls")
    page.get_by_label("Управление камерой").select_option("keyboard")
    page.locator('input[name="key-kingdom-nav"]').fill("R")
    page.get_by_role("button", name="Сохранить настройки").click()
    page.goto(root + "sound")
    page.locator('input[name="alerts"]').fill("17")
    page.get_by_role("button", name="Сохранить настройки").click()
    assert page.evaluate('JSON.parse(localStorage.getItem("asgard.sound.1")).alerts') == 17
    page.goto(origin + "/kingdom?lesson=territory")
    expect(page.locator("#practice-guide")).to_contain_text("Освоение территорий")
    assert not page.evaluate('import("/settings.mjs").then(({ detailedGraphics }) => detailedGraphics)')
    session = 'JSON.parse(localStorage.getItem("asgard.kingdom.session.territory"))'
    renderer = page.locator("#map").get_attribute("data-renderer")
    base_zoom = {"2d": (35, 31), "3d": (69, 43)}[renderer]
    assert page.evaluate(session + ".zoom") == base_zoom[0 if width > 700 else 1] * 1.25
    if width < 700:
        expect(page.get_by_role("complementary", name="Выбранный объект")).to_have_attribute("data-size", "half")
    page.locator("#resources button").first.focus()
    expect(page.get_by_role("tooltip")).not_to_be_visible()
    page.locator("#map").focus()
    page.keyboard.press("r")
    expect(page.get_by_role("heading", exact=True, name="Королевство")).to_be_visible()
    page.locator("#map").focus()
    bounds = page.locator("#map").bounding_box()
    initial = page.evaluate(session + ".x")
    page.mouse.move(bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2)
    page.mouse.down()
    page.mouse.move(bounds["x"] + bounds["width"] / 4, bounds["y"] + bounds["height"] / 2, steps=4)
    page.mouse.up()
    assert page.evaluate(session + ".x") == initial


def journey(browser, origin, clock, output, width):
    context = browser.new_context(viewport={"width": width, "height": 900 if width > 700 else 844},
                                  has_touch=width < 700, accept_downloads=True)
    with context:
        context.add_init_script("""
          window.alertBusCues = 0;
          if (window.AudioContext) {
            const calls = new WeakMap();
            const channels = new WeakMap();
            const create = AudioContext.prototype.createGain;
            AudioContext.prototype.createGain = function () {
              const channel = create.call(this);
              const number = calls.get(this) ?? 0;
              if (number < 5) channels.set(channel, number);
              calls.set(this, number + 1);
              return channel;
            };
            const connect = AudioNode.prototype.connect;
            AudioNode.prototype.connect = function (target, ...args) {
              if (channels.get(target) === 4) window.alertBusCues++;
              return connect.call(this, target, ...args);
            };
          }
        """)
        player = f"Летописец-{width}"
        registered = context.request.post(origin + "/api/account/register",
                                          data={"name": player, "password": "test-asgard-local-only"})
        assert registered.ok, registered.text()
        initial = context.request.post(origin + f"/api/kingdom/session?world={WORLD}", data={})
        assert initial.ok, initial.text()
        initial = initial.json()
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        surface = page.locator("#surface")

        page.goto(origin + "/lobby#book/search")
        page.get_by_role("searchbox", name="Найти").fill("железная шахта")
        mine_link = surface.locator('[href="#book/article-mine"]')
        expect(mine_link).to_be_visible()
        mine_link.click()
        expect(surface.get_by_role("heading", name="Железная шахта", exact=True)).to_be_visible()
        expect(surface).to_contain_text("Древесина 100")
        page.get_by_role("link", name="Урок экономики").click()
        page.get_by_role("link", name="К тренировке").click()
        expect(page.locator("#practice-guide")).to_contain_text("Экономика королевства")
        expect(page.get_by_role("button", name="К железной жиле")).to_be_visible()

        verify_device_controls(page, origin, width)
        page.goto(origin + "/lobby#settings/accessibility")
        page.get_by_label("Повышенная контрастность", exact=False).check()
        page.get_by_label("Уменьшить анимации", exact=False).check()
        page.get_by_role("button", name="Сохранить настройки").click()
        expect(page.locator("html")).to_have_attribute("data-asgard-contrast", "high")
        expect(page.locator("html")).to_have_attribute("data-asgard-motion", "reduced")
        page.reload()
        expect(page.get_by_label("Повышенная контрастность", exact=False)).to_be_checked()
        page.goto(origin + "/lobby#settings/account")
        page.get_by_label("Видимость профиля").select_option("private")
        page.get_by_label("Язык дат и чисел").select_option("en-GB")
        page.get_by_role("button", name="Сохранить настройки").click()
        expect(page.locator("#notice")).to_contain_text("Сохранено")
        page.reload()
        expect(page.get_by_label("Видимость профиля")).to_have_value("private")
        expect(page.get_by_label("Язык дат и чисел")).to_have_value("en-GB")
        page.get_by_role("link", name="Безопасность и способы входа").click()
        expect(surface).to_contain_text("Активные сеансы")
        page.goto(origin + "/lobby#settings/account")
        page.get_by_label("Видимость профиля").select_option("public")
        page.get_by_role("button", name="Сохранить настройки").click()
        expect(page.locator("#notice")).to_contain_text("Сохранено")

        page.goto(origin + "/lobby#shop/preview-raven-crest")
        expect(surface.get_by_role("heading", name="Знак Ворона", exact=True)).to_be_visible()
        page.get_by_role("button", name="Применить").click()
        expect(surface.get_by_text("Применено", exact=True)).to_be_visible()
        page.goto(origin + "/lobby#sagas/collection")
        expect(surface.get_by_text("Применено", exact=True)).to_be_visible()
        if output:
            expect(page.locator("#notice")).not_to_have_attribute("data-open", "true", timeout=6500)
            page.screenshot(path=output / f"collection-{width}.png", animations="disabled")

        page.goto(origin + f"/kingdom?mode=shared&world={WORLD}")
        expect(page.get_by_role("complementary", name="Выбранный объект")).to_be_visible()
        page.locator("#capital").click()
        mine = next(int(k) for k, tile in initial["region"]["tiles"].items() if tile["resource"] == "Iron")
        order = context.request.post(origin + f"/api/kingdom/order?world={WORLD}", data={
            "season": initial["season"], "request": str(uuid4()),
            "command": {"action": "develop", "kind": "mine", "city": initial["house"]["capital"], "k": mine},
        })
        assert order.ok, order.text()
        advance(clock, 8 * HOUR)
        expect(page.locator("#event-teaser")).to_contain_text("Готово: Железная шахта", timeout=12000)
        page.wait_for_function("window.alertBusCues > 0", timeout=12000)
        muted = context.request.post(origin + "/api/lobby-account/settings", data={"construction": False})
        assert muted.ok, muted.text()
        with page.expect_response(lambda response: response.url.endswith("/api/lobby-account/settings")):
            page.reload()
        expect(page.locator("#event-teaser")).not_to_contain_text("Готово: Железная шахта")
        advance(clock, 721 * HOUR)
        page.goto(origin + f"/lobby#honour/glory?world={WORLD}&season={initial['season']}")
        surface.get_by_role("link", name=player, exact=True).click()
        expect(surface.get_by_role("heading", name=player, exact=True)).to_be_visible()
        expect(surface).to_contain_text("Публичный профиль")

        page.goto(origin + "/lobby#sagas/chronicle")
        page.get_by_role("link", name="Читать сагу").first.click()
        expect(surface.get_by_role("heading", name="Итоговая карта")).to_be_visible()
        expect(surface.get_by_role("img", name="Разведанные окрестности владений")).to_be_visible()
        expect(surface).to_contain_text("Готово: Железная шахта")
        if output:
            page.screenshot(path=output / f"saga-{width}.png", animations="disabled")
        page.get_by_role("link", name="Поделиться сагой").click()
        with page.expect_download() as downloaded:
            page.get_by_role("button", name="Скачать карточку PNG").click()
        assert downloaded.value.path().read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
        assert not errors, errors
    print(f"Account, Book, cosmetic, settings and saga PNG verified in Chromium at width {width}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--server", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output:
        args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as runtime, runtime.chromium.launch(executable_path=args.chromium) as browser:
        for width in (1440, 390):
            with TemporaryDirectory() as working:
                root = Path(working)
                clock = root / "clock"
                epoch = int(datetime.now(timezone.utc).timestamp() * 1000)
                clock.write_text(str(epoch))
                data = root / "data"
                seed_atlas(args, data, epoch)
                with shared_server(args, data, clock) as origin:
                    journey(browser, origin, clock, args.output, width)


if __name__ == "__main__":
    main()
