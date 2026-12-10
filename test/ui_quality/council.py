"""Measure the shared council frame and its keyboard/touch navigation on a running game."""
import argparse
import json
import shutil
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


SIZES = [(1440, 900), (1280, 720), (390, 844), (360, 740), (844, 390),
         (800, 700), (801, 700), (900, 520), (900, 521)]
SECTIONS = ["science", "governors", "science", "empire", "menu", "policy", "faith",
            "ranking", "settings", "book", "governors"]


def measure(origin, directory, engine, executable, verify):
    directory.mkdir(parents=True, exist_ok=True)
    records = []
    failures = []
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=executable)
        for width, height in SIZES:
            touch = width <= 844
            ctx = browser.new_context(viewport={"width": width, "height": height},
                                      locale="ru-RU", has_touch=touch, is_mobile=touch,
                                      reduced_motion="reduce")
            page = ctx.new_page()
            page.on("pageerror", lambda error: failures.append(str(error)))
            page.goto(origin + "/?training=realm")
            page.locator("#empire").click()
            sheet = page.locator("#sheet")
            baseline = None
            for index, view in enumerate(SECTIONS):
                select = page.locator("#council-section")
                if select.is_visible():
                    select.select_option(view)
                else:
                    page.locator(f'#council-nav button[data-act="{view}"]').click()
                expect(sheet).to_have_attribute("data-view", view)
                expect(page.locator("#sheet-title")).not_to_be_empty()
                positions = {}
                for part in ["#sheet", "#sheet-title", "#council-nav", "#close"]:
                    box = page.locator(part).bounding_box()
                    assert box, (width, height, view, part)
                    positions[part] = [round(box[k], 2) for k in ("x", "y", "width", "height")]
                records.append(dict(width=width, height=height, view=view, geometry=positions))
                if verify and height <= 520 and width >= 540 and view == "science":
                    tree = page.locator(".tree-scroll").bounding_box()
                    detail = page.locator(".study-inspector").bounding_box()
                    assert tree["height"] >= height * .30 and tree["width"] >= width * .37
                    assert detail["x"] >= tree["x"] + tree["width"] - 1
                if width in (1440, 390, 844) and index < 2:
                    page.screenshot(path=directory / f"{engine}-{width}-{view}.png",
                                    animations="disabled")
                if verify and index == 0:
                    page.locator("#study-jump").select_option("Sailing")
                    tree = page.locator(".tree-scroll")
                    tree.evaluate("el => el.scrollTo(560, 60)")
                    study_position = tree.evaluate("el => [el.scrollLeft, el.scrollTop]")
                if verify and view == "governors" and index > 2:
                    queue = page.locator('.city-record [data-act="cityQueue"]').last
                    queue.scroll_into_view_if_needed()
                    city_args = queue.get_attribute("data-args")
                    city_scroll = page.locator("#sheet-body").evaluate("el => el.scrollTop")
                    queue.tap() if touch else queue.click()
                    page.locator("#map-city-return").click()
                    expect(sheet).to_have_attribute("data-view", "governors")
                    expect(page.locator(":focus")).to_have_attribute("data-args", city_args)
                    assert abs(page.locator("#sheet-body").evaluate("el => el.scrollTop") - city_scroll) <= 1
                if verify and index == 2:
                    expect(page.locator("#study-jump")).to_have_value("Sailing")
                    assert page.locator(".tree-scroll").evaluate("el => [el.scrollLeft, el.scrollTop]") == study_position
                if baseline and verify:
                    for part, rect in positions.items():
                        # Title text may have a different intrinsic width.
                        count = 2 if part == "#sheet-title" else 4
                        if any(abs(a-b) > 1 for a, b in zip(rect[:count], baseline[part][:count])):
                            failures.append((width, height, view, part, baseline[part], rect))
                else:
                    baseline = positions
            page.keyboard.press("Escape")
            expect(sheet).to_be_hidden()
            ctx.close()
        browser.close()
    (directory / f"{engine}-geometry.json").write_text(json.dumps(records, ensure_ascii=False))
    if failures:
        raise AssertionError(failures[:15])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin")
    parser.add_argument("directory", type=Path)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--executable")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    binary = args.executable or (shutil.which("chromium") if args.engine == "chromium" else None)
    measure(args.origin.rstrip("/"), args.directory, args.engine, binary, args.check)
