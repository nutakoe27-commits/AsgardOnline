"""Exercise the capital's ground card and its tooltip in the actual scout-city build."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def check(browser, width, height, args):
    touch = width < 800
    context = browser.new_context(
        viewport={"width": width, "height": height},
        locale="ru-RU",
        has_touch=touch,
        is_mobile=touch,
        reduced_motion="reduce",
    )
    page = context.new_page()
    if args.url.startswith("file:"):
        context.set_offline(True)
    page.goto(args.url)
    expect(page.locator("#title")).to_have_text("Разведчик")

    def press(control):
        control.tap() if touch else control.click()

    drawer = page.locator("#map-controls-toggle")
    if not page.locator("#home").is_visible():
        press(drawer)
    press(page.get_by_role("button", name="К столице", exact=True))
    if drawer.is_visible() and drawer.get_attribute("aria-expanded") == "true":
        press(drawer)
    ground = page.locator("#field-land")
    if ground.get_attribute("open") is None:
        press(ground.locator("summary"))
    expect(page.locator("#map-city-title")).to_contain_text("Хедебю")
    expect(ground.locator(".land-features")).to_contain_text("Прочность")
    expect(ground.locator(".land-income dd").first).to_have_text("+2")
    page.mouse.move(0, 0)
    ground.screenshot(
        path=args.output / f"{args.engine}-{width}-земля.png", animations="disabled"
    )
    scan = (Path(__file__).parent / "contrast.js").read_text()
    recorded = {
        "земля": page.evaluate(
            scan, "#field-land summary *, .land-columns :is(h4,dd,b,li span,svg path)"
        )
    }
    assert len(recorded["земля"]["samples"]) >= 8
    press(ground.get_by_role("button", name="Осмотреть землю"))
    expect(page.locator("#sheet")).to_have_attribute("open", "")
    recorded["осмотр"] = page.evaluate(scan)
    press(page.locator("#close"))
    stat = page.locator("#currency [data-stat]").first
    press(stat)
    tip = page.locator("#game-tooltip")
    expect(tip).to_be_visible()
    expect(tip.locator("strong")).not_to_be_empty()
    recorded["подсказка"] = page.evaluate(scan)
    tip.screenshot(
        path=args.output / f"{args.engine}-{width}-подсказка.png", animations="disabled"
    )
    press(stat)
    filters = page.locator("#army-filter")
    if not filters.is_visible():
        press(page.locator("#army-toggle"))
    filters.select_option("battle")
    expect(page.locator("#army-drawer .roster-empty")).to_be_visible()
    recorded["дружина без боя"] = page.evaluate(scan)
    press(page.locator("#army-toggle"))
    press(page.locator("#projects-toggle"))
    press(page.locator("#map-city-details"))
    granary = page.locator('.build-catalog [data-act="projectPick"]').filter(
        has_text="Амбар"
    )
    press(granary)
    expect(page.locator("#build-preview .project-effect")).not_to_have_count(0)
    recorded["влияние амбара"] = page.evaluate(scan)
    locked = page.locator('[data-act="buildLater"]')
    if locked.is_visible():
        press(locked)
        expect(page.locator("#build-locked")).to_be_visible()
        recorded["закрытые проекты"] = page.evaluate(scan)
    (args.output / f"{args.engine}-{width}.json").write_text(
        json.dumps(recorded, ensure_ascii=False)
    )
    problems = {
        key: result["findings"]
        for key, result in recorded.items()
        if result["findings"]
    }
    context.close()
    return problems


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="file URI or a local /?training=scout-city URL")
    parser.add_argument("output", type=Path)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--executable")
    parser.add_argument("--baseline", action="store_true")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch(executable_path=args.executable)
        failures = [check(browser, *size, args) for size in [(1440, 900), (390, 844)]]
        browser.close()
    if any(failures) and not args.baseline:
        raise AssertionError(failures)
