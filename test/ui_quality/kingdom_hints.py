"""Verify mouse, keyboard and touch help in the autonomous Midgard build."""

import argparse
from kingdom import tile_offset
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def desktop(browser, path, output=None):
    with browser.new_context(viewport={"width": 1440, "height": 900}, offline=True) as context:
        page = context.new_page()
        page.goto(path.as_uri())
        expect(page.get_by_role("heading", name="Храфнхейм")).to_be_visible()
        tip = page.get_by_role("tooltip", include_hidden=True)
        provisions = page.locator("#resources [data-material=provisions]")
        provisions.hover()
        expect(tip).to_contain_text("Запас")
        expect(tip).to_contain_text("потребляют жители и дружины")
        expect(provisions).to_have_attribute("aria-describedby", "game-tooltip")
        assert tip.evaluate("(tip) => getComputedStyle(tip).pointerEvents") == "none"
        page.keyboard.press("Escape")
        expect(tip).to_be_hidden()
        page.locator("#resources [data-material=iron]").focus()
        page.keyboard.press("Tab")
        expect(tip).to_contain_text("Городская торговля")
        page.keyboard.press("Escape")
        expect(tip).to_be_hidden()

        canvas = page.locator("#map")
        bounds = canvas.bounding_box()
        point = tile_offset(page, 35, 1, 0)
        x, y = bounds["x"] + point["x"], bounds["y"] + point["y"]
        page.mouse.move(x, y)
        expect(tip).to_contain_text("Железное месторождение")
        expect(tip).to_contain_text("Железная шахта")
        if output:
            page.screenshot(path=output / "Подсказка-ПК.png")
        page.mouse.click(x, y)
        expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
        expect(tip).to_be_hidden()


def touch(browser, path, output=None):
    with browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, offline=True) as context:
        page = context.new_page()
        page.goto(path.as_uri())
        expect(page.get_by_role("heading", name="Храфнхейм")).to_be_visible()
        tip = page.get_by_role("tooltip", include_hidden=True)
        canvas = page.locator("#map")
        bounds = canvas.bounding_box()
        point = tile_offset(page, 31, 1, 0)
        x, y = bounds["x"] + point["x"], bounds["y"] + point["y"]
        session = context.new_cdp_session(page)
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        expect(tip).to_contain_text("Железное месторождение")
        session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(tip).to_contain_text("Железная шахта")
        expect(page.get_by_role("heading", name="Храфнхейм")).to_be_visible()
        if output:
            page.screenshot(path=output / "Подсказка-телефон.png")
        page.touchscreen.tap(x, y)
        expect(tip).to_be_hidden()
        expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        session.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x + 65, "y": y}]})
        session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(tip).to_be_hidden()
        expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("--chromium")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright, playwright.chromium.launch(executable_path=args.chromium) as browser:
        desktop(browser, args.html.resolve(), args.screenshots)
        touch(browser, args.html.resolve(), args.screenshots)
    print("Midgard help: mouse, keyboard, touch hold and ordinary tap OK")
