"""Exercise player commands, delayed responses, keyboard focus and rotation against a local test server."""

import argparse
import uuid
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def post(ctx, origin, path, data):
    response = ctx.request.post(origin + "/api/" + path, data=data)
    assert response.ok, (response.status, response.text())
    return response.json()


def run(origin, dest, engine, binary, baseline):
    dest.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=binary)
        for width, height, touch in [(1440, 900, False), (390, 844, True)]:
            ctx = browser.new_context(
                viewport={"width": width, "height": height},
                is_mobile=touch,
                has_touch=touch,
                locale="ru-RU",
                reduced_motion="reduce",
            )
            guest = browser.new_context(locale="ru-RU")
            page = ctx.new_page()
            page.set_default_timeout(6500)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))

            def press(loc):
                if touch:
                    loc.tap()
                else:
                    loc.click()

            def shot(slug):
                assert page.evaluate(
                    "document.documentElement.scrollWidth <= document.documentElement.clientWidth+1"
                )
                page.screenshot(
                    path=dest / f"{engine}-{width}-{slug}.png", animations="disabled"
                )

            def section(view):
                select = page.locator("#council-section")
                if select.is_visible():
                    select.select_option(view)
                else:
                    press(page.locator(f'#council-nav button[data-act="{view}"]'))
                expect(page.locator("#sheet")).to_have_attribute("data-view", view)

            for context, name in [(ctx, "Ясень"), (guest, "Сосна")]:
                post(
                    context,
                    origin,
                    "account/register",
                    dict(name=name + uuid.uuid4().hex[:8], password="AtlasPrivateQA"),
                )
            room = post(
                ctx, origin, "lobby/create", dict(title="Последний фьорд", hours=1)
            )
            post(guest, origin, "lobby/join", dict(invite=room["invite"]))
            post(ctx, origin, "lobby/start", dict(id=room["id"]))
            page.goto(origin + "/play?world=" + room["id"])
            press(page.locator("#empire"))
            held = []

            def delay(route):
                held.append(route)

            pattern = "**/api/season/ranking?*"
            page.route(pattern, delay)
            section("ranking")
            expect(page.locator("#sheet-body")).to_contain_text("Загрузка")
            section("science")
            assert len(held) == 1
            held.pop().fulfill(status=503, json={"error": "Проверка соединения"})
            page.wait_for_timeout(120)
            shot("запоздавшая-ошибка")
            if baseline:
                expect(page.locator("#sheet-body")).to_have_text("Проверка соединения")
            else:
                expect(page.locator("#study-jump")).to_be_visible()
                expect(page.locator("#sheet-body")).not_to_contain_text(
                    "Проверка соединения"
                )
            section("ranking")
            expect(page.locator("#sheet-body")).to_contain_text("Загрузка")
            assert len(held) == 1
            held.pop().fulfill(status=503, json={"error": "Проверка соединения"})
            expect(page.locator("#sheet-body")).to_contain_text("Проверка соединения")
            shot("повтор-рейтинга")
            page.unroute(pattern, delay)
            if not baseline:
                press(page.get_by_role("button", name="Повторить загрузку"))
                expect(page.locator("#sheet-body table")).to_be_visible()
            section("book")
            search = page.locator("#index-search")
            search.fill("амбар")
            expect(
                page.locator("#index-results button[data-act=article]").first
            ).to_be_visible()
            if touch:
                page.set_viewport_size({"width": 844, "height": 390})
                expect(search).to_have_value("амбар")
                page.set_viewport_size({"width": 360, "height": 510})
            else:
                page.add_style_tag(content="html { font-size: 125% !important }")
            search.focus()
            expect(search).to_be_focused()
            search.press("Enter")
            shot("поиск-и-клавиатура")
            page.keyboard.press("Escape")
            expect(page.locator("#sheet")).to_be_hidden()
            page.set_viewport_size({"width": width, "height": height})
            page.goto(origin + "/?training=scout-city")
            press(page.locator("#city-notice"))
            granary = page.locator('#map-city-projects li[aria-label="Амбар"] button')
            # Queue two immediate activations, as when a player taps again during feedback.
            granary.evaluate("b=>{b.click(); b.click()}")
            expect(page.locator(".city-receipt")).to_contain_text("Амбар")
            press(page.locator("#map-city-return"))
            expect(page.locator("#title")).to_have_text("Разведчик")
            page.reload()
            saved = page.evaluate(
                "JSON.parse(localStorage.getItem('asgard.training.league.1.scout-city'))"
            )
            house = saved["w"]["houses"][saved["w"]["members"]["practice"] - 1]
            town = saved["w"]["cities"][str(house["cities"][0])]
            assert town["queue"].count("Granary") == 1, town["queue"]
            shot("разведка-после-повтора")
            assert not errors, errors
            guest.close()
            ctx.close()
            print(engine, width, "OK", flush=True)
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin")
    parser.add_argument("directory", type=Path)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--executable")
    parser.add_argument("--baseline", action="store_true")
    args = parser.parse_args()
    run(
        args.origin.rstrip("/"),
        args.directory,
        args.engine,
        args.executable,
        args.baseline,
    )
