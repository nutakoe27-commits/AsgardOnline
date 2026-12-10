"""Exercise the field inspector using the shipped offline scout-city campaign."""

import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def exercise(browser, args, width, height):
    touch = width < 960
    context = browser.new_context(
        viewport={"width": width, "height": height},
        has_touch=touch,
        is_mobile=touch,
        reduced_motion="reduce",
    )
    context.set_offline(True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.goto(args.html.resolve().as_uri())

    def press(control):
        control.tap() if touch else control.click()

    def shot(name):
        page.mouse.move(0, 0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.screenshot(
            path=args.output / f"{args.engine}-{width}-{name}.png",
            animations="disabled",
        )

    unit = page.locator("#unit-desk")
    city = page.locator("#map-production")
    terrain = page.locator("#field-land")
    picker = page.locator("#stack-switch")
    expect(unit.get_by_role("heading")).to_have_text("Разведчик")
    expect(terrain.locator("summary")).to_be_visible()
    shot("разведчик")
    press(page.locator("#city-notice"))
    expect(city).to_be_visible()
    expect(unit).to_be_hidden()
    expect(page.locator("#map-city-status")).not_to_contain_text("undefined")
    expect(terrain.locator("summary")).to_contain_text("496 / 496")
    expect(picker.get_by_role("button", name="Воин")).to_be_visible()
    shot("город")
    press(picker.get_by_role("button", name="Воин"))
    expect(unit.get_by_role("heading")).to_have_text("Воин")
    expect(city).to_be_hidden()
    expect(terrain.locator("summary")).to_contain_text("496 / 496")
    press(picker.get_by_role("button", name="Хедебю"))
    press(page.locator("#map-city-details"))
    expect(page.locator("#sheet")).to_have_attribute("data-view", "city")
    for selector in [
        ".city-map-title",
        ".plot-status",
        ".city-hex small",
        ".plot-mark",
    ]:
        node = page.locator("#sheet " + selector).first
        if node.count():
            expect(node).to_have_css("background-color", "rgba(0, 0, 0, 0)")
    if width >= 960:
        shot("земли")
    press(page.locator("#close"))
    expect(city).to_be_visible()
    # Arrange a busy garrison in this disposable browser save only.
    page.evaluate("""() => {
      const key = 'asgard.training.league.1.scout-city';
      const saved = JSON.parse(localStorage.getItem(key)), h = saved.w.houses[0];
      for (const u of Object.values(saved.w.units)) if (u.owner === saved.w.members.practice) {
        u.k = h.cities[0];
        if (u.type === 'Scout') u.type = 'Warrior';
      }
      localStorage.setItem(key,JSON.stringify(saved));
    }""")
    page.reload()
    press(page.locator("#projects-toggle"))
    select = picker.get_by_role("combobox")
    expect(select.locator("option")).to_have_count(5)
    assert select.locator("option").filter(has_text="Воин №").count() == 2
    archer = select.locator("option").filter(has_text="Лучник").get_attribute("value")
    select.select_option(archer)
    expect(city).to_be_hidden()
    expect(unit.get_by_role("heading")).to_have_text("Лучник")
    expect(unit.get_by_role("button", name="Атаковать")).to_be_visible()
    shot("гарнизон")
    press(unit.get_by_role("button", name="Атаковать"))
    expect(page.locator("#target-panel")).to_be_visible()
    press(page.locator('#target-panel [data-act="cancelTarget"]').first)
    expect(select).to_have_value(archer)
    worker = select.locator("option").filter(has_text="Рабочий").get_attribute("value")
    select.select_option(worker)
    expect(unit.get_by_role("button", name="Улучшить землю")).to_be_visible()
    press(terrain.locator("summary"))
    expect(page.locator("#land-facts .land-income")).to_be_visible()
    expect(unit.get_by_role("heading")).to_have_text("Рабочий")
    press(terrain.locator("summary"))
    # Use a real canvas pointer, distinct from selection via a roster or chip.
    centre = page.evaluate("""() => {
      window.dispatchEvent(new Event('pagehide'));
      const f=JSON.parse(localStorage[Object.keys(localStorage).find(k=>k.endsWith('.field'))]);
      const box=document.querySelector('#map').getBoundingClientRect(), col=496,row=496;
      return {x:(Math.sqrt(3)*(col+(row%2)/2)-f.x)*f.z+box.width/2,
              y:(1.5*row-f.y)*f.z+box.height/2, z:f.z};
    }""")
    canvas = page.locator("#map")

    def tap_map(x, y):
        point = {"x": x, "y": y}
        canvas.tap(position=point) if touch else canvas.click(position=point)

    tap_map(centre["x"], centre["y"])
    expect(city).to_be_visible()
    tap_map(centre["x"], centre["y"] - 0.70 * centre["z"])
    expect(unit).to_be_visible()
    expect(city).to_be_hidden()
    expect(terrain.locator("summary")).to_contain_text("496 / 496")
    tap_map(centre["x"] - 1.732 * centre["z"], centre["y"])
    expect(unit).to_be_hidden()
    expect(city).to_be_hidden()
    expect(terrain.locator("summary")).to_contain_text("495 / 496")
    expect(page.locator("#land-facts")).to_be_visible()
    assert not errors, errors
    context.close()
    print(f"{args.engine} {width}×{height} OK", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--executable")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        b = getattr(pw, args.engine).launch(executable_path=args.executable)
        for w, h in [(1440, 900), (390, 844), (844, 390)]:
            exercise(b, args, w, h)
        b.close()
