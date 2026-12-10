"""Check the council frame and city controls from an offline scout-city HTML."""

import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def exercise(browser, html, output, engine, width, height):
    desktop = width >= 900
    context = browser.new_context(
        viewport={"width": width, "height": height},
        locale="ru-RU",
        has_touch=not desktop,
        is_mobile=not desktop,
        reduced_motion="reduce",
    )
    context.set_offline(True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5500)
    page.goto(html)

    def press(locator):
        locator.click() if desktop else locator.tap()

    def shot(name):
        page.mouse.move(0, 0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.screenshot(
            path=output / f"{engine}-{width}-{name}.png", animations="disabled"
        )

    def section(name):
        select = page.locator("#council-section")
        if select.is_visible():
            select.select_option(name)
        else:
            press(page.locator(f'#council-nav [data-act="{name}"]'))
        expect(page.locator("#sheet")).to_have_attribute("data-view", name)

    def geometry():
        return [
            page.locator(selector).bounding_box()
            for selector in ["#sheet", "#close", "#council-nav"]
        ]

    expect(page.locator("#title")).to_have_text("Разведчик")
    press(page.locator("#menu"))
    expect(page.locator("#council-nav")).to_be_visible()
    expect(page.locator("#council-nav button[aria-current]")).to_have_text("Совет дома")
    expect(page.locator(".council-business li").first).to_be_visible()
    initial = geometry()
    shot("совет")
    press(page.locator(".council-business li button").first)
    expect(page.locator("#sheet")).to_have_attribute("data-view", "outfit")
    expect(page.locator("#review-bar")).to_contain_text("Хедебю")
    press(page.locator("#close"))
    press(page.locator("#menu"))
    for name in ["empire", "menu", "science", "menu", "governors"]:
        section(name)
        for before, after in zip(initial, geometry()):
            assert all(abs(after[k] - before[k]) <= 1 for k in before), (
                name,
                before,
                after,
            )
    press(page.locator('.city-record [data-act="city"]').first)
    expect(page.locator("#sheet-title")).to_have_text("Хедебю")
    body = page.locator("#sheet-body")
    if desktop:
        expect(body.locator(".city-mobile-tabs")).to_have_count(0)
        for pane in [".build-catalog", ".build-queue", ".city-map-area", ".city-stats"]:
            expect(body.locator(pane)).to_be_visible()
    else:
        expect(body.locator(".city-mobile-tabs")).to_be_visible()
    shot("город")
    plot = body.locator(".city-hex.owned:not(.chosen)").first
    press(plot)
    lock = body.locator(".land-choice").get_by_role("button", name="Закрепить жителя")
    press(lock)
    expect(body.locator(".land-choice")).to_contain_text("Освободить жителя")
    if not desktop:
        press(body.locator('[data-act="cityTab"]').filter(has_text="Горожане"))
    press(body.locator(".city-stats").get_by_role("button", name="Молотки", exact=True))
    expect(body.locator(".city-stats button.active")).to_have_text("Молотки")
    if not desktop:
        press(body.locator('[data-act="cityTab"]').filter(has_text="Производство"))
    press(body.get_by_role("button", name="Обучить", exact=True))
    expect(
        body.locator('.build-catalog [data-act="projectPick"]').first
    ).to_be_visible()
    press(body.get_by_role("button", name="Построить", exact=True))
    if not desktop:
        shot("производство")
    press(
        body.locator('.build-catalog [data-act="projectPick"]').filter(has_text="Амбар")
    )
    expect(body.locator("#build-preview .build-estimate button")).to_be_visible()
    shot("проект")
    press(body.locator("#build-preview .build-estimate button"))
    if not desktop and not body.locator(".build-queue").is_visible():
        press(body.locator('[data-act="buildPane"]'))
    expect(body.locator(".build-queue")).to_contain_text("Амбар")
    if desktop:
        expect(body.locator(".city-stats")).to_be_visible()
        second = body.locator("#build-city option").nth(1).get_attribute("value")
        body.locator("#build-city").select_option(second)
        expect(page.locator("#sheet-title")).to_have_text("Рибе")
        expect(body.locator(".city-hex.chosen small")).to_have_text("Рибе")
        expect(body.locator(".build-queue")).not_to_contain_text("Амбар")
        page.set_viewport_size({"width": 390, "height": 844})
        expect(body.locator(".city-mobile-tabs")).to_be_visible()
        page.set_viewport_size({"width": width, "height": height})
        expect(body.locator(".city-mobile-tabs")).to_have_count(0)
        expect(page.locator("#sheet-title")).to_have_text("Рибе")
    press(page.locator("#close"))
    page.reload()
    press(page.locator("#projects-toggle"))
    expect(page.locator("#map-city-projects .city-current")).to_contain_text("Амбар")
    assert not errors, errors
    context.close()
    print(f"{engine} {width}×{height} OK", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--engine", default="chromium", choices=["chromium", "webkit"])
    parser.add_argument("--executable")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch(executable_path=args.executable)
        for size in [(1440, 900), (1024, 768), (390, 844), (844, 390)]:
            exercise(
                browser, args.html.resolve().as_uri(), args.output, args.engine, *size
            )
        browser.close()
