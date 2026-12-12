"""Verify the same short session in the autonomous build on a large and narrow display."""

import argparse
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

from kingdom import choose_offset, shared_server
from playwright.sync_api import expect, sync_playwright


def journey(page, html, output, width):
    mobile = width < 700
    panel = page.locator("#selection")
    page.clock.install(time=datetime(2026, 12, 11, 12, 0, tzinfo=timezone.utc))
    page.goto(html.resolve().as_uri())
    expect(panel.get_by_role("heading", name="Храфнхейм")).to_be_visible()
    if mobile:
        expect(panel.locator("..")).to_have_attribute("data-size", "compact")
        expect(page.get_by_role("button", name="К железной жиле")).to_be_visible()
    panel.get_by_role("button", name="Набор", exact=True).click()
    levy = panel.locator(".project-choice", has=page.get_by_role("button", name="Ополчение", exact=False))
    expect(levy).to_contain_text("Нужно 6 свободных жителей. Сейчас свободны 3.")
    levy.get_by_role("button", name="К работникам").click()
    expect(panel.get_by_role("heading", name="Работники")).to_be_visible()
    panel.get_by_role("button", name="Стройка", exact=True).click()
    panel.locator('[data-city-category="trade"]').click()
    market = panel.locator('[data-building-preview="market"]')
    expect(market).to_contain_text("Нужно знание «Купеческое дело».")
    market.get_by_role("button", name="К изучению").click()
    development = page.locator("#development-workspace")
    expect(development.locator(".knowledge-detail")).to_be_focused()
    expect(development.locator('[data-progress="learn"][data-kind="logistics"]')).to_be_visible()
    development.get_by_role("button", name="Закрыть развитие").click()

    page.locator("#practice-action").click()
    panel.get_by_role("button", name="Строительство", exact=True).click()
    panel.get_by_role("button", name="Железная шахта").click()
    mine = panel.locator(".plot-order")
    expect(mine).to_contain_text("В очереди · Железная шахта")
    expect(mine.locator("[data-eta]")).to_contain_text(":")

    page.locator("#army-nav").click()
    panel.get_by_role("button", name="К дружине", exact=True).first.click()
    expect(panel.get_by_role("heading", name="Разведчики")).to_be_visible()
    panel.get_by_role("button", name="Авторазведка", exact=True).click()
    expect(panel.get_by_role("button", name="Остановить авторазведку")).to_be_visible()
    page.clock.fast_forward(5_000)

    page.get_by_role("button", name="К столице", exact=True).click()
    panel.get_by_role("button", name="Стройка", exact=True).click()
    panel.locator('[data-city-category="economy"]').click()
    panel.locator('[data-order="build"][data-kind="granary"]').click()
    expect(panel.locator(".city-work")).to_contain_text("Амбар")
    page.clock.fast_forward(5_000)
    return_unit = page.locator("#workspace-return")
    (return_unit if return_unit.is_visible() else page.locator("#return-unit")).click()
    expect(panel.get_by_role("heading", name="Разведчики")).to_be_visible()
    expect(panel.get_by_role("button", name="Храфнхейм", exact=True)).to_have_count(0)
    expect(panel.get_by_role("button", name="Остановить авторазведку")).to_be_visible()
    page.reload()
    expect(panel.get_by_role("heading", name="Разведчики")).to_be_visible()
    expect(panel.get_by_role("button", name="Остановить авторазведку")).to_be_visible()
    if mobile:
        panel.locator(".scout-controls").scroll_into_view_if_needed()
    page.screenshot(path=output / f"scouting-{width}.png", animations="disabled")

    page.locator("#kingdom-nav").click()
    expect(panel.get_by_role("heading", name="Ближайшие завершения")).to_be_visible()
    item = panel.locator("li", has_text="Амбар")
    expect(item.locator("[data-eta]")).to_contain_text(":")
    page.screenshot(path=output / f"overview-{width}.png", animations="disabled")
    item.get_by_role("button", name="К заказу").click()
    expect(panel.get_by_role("heading", name="Храфнхейм")).to_be_visible()
    expect(panel.locator(".city-work")).to_contain_text("Амбар")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def advance_hours(clock, hours):
    next_clock = clock.with_suffix(".next")
    next_clock.write_text(str(int(clock.read_text()) + hours * 3_600_000))
    next_clock.replace(clock)


def returning_visit(context, origin, clock, width):
    name = f"Хранитель-{width}"
    registered = context.request.post(origin + "/api/account/register",
                                      data={"name": name, "password": "test-asgard-local-only"})
    assert registered.ok, registered.text()
    page = context.new_page()
    page.goto(origin + "/kingdom?mode=shared")
    expect(page.get_by_role("heading", name=name)).to_be_visible()
    choose_offset(page, 31 if width < 700 else 35, 1, 0)
    page.get_by_role("button", name="Строительство", exact=True).click()
    page.get_by_role("button", name="Железная шахта").click()
    expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.close()

    advance_hours(clock, 3)
    page = context.new_page()
    page.goto(origin + "/kingdom?mode=shared")
    expect(page.get_by_role("heading", name="Железная шахта")).to_be_visible()
    page.locator("#kingdom-nav").click()
    page.get_by_role("button", name="С прошлого визита", exact=False).click()
    journal = page.locator("#journal")
    completion = journal.locator("li", has_text="Готово: Железная шахта")
    expect(completion).to_contain_text("Новое")
    completion.get_by_role("button", name="На карте").click()
    expect(page.get_by_role("heading", name="Железная шахта")).to_be_visible()
    panel = page.locator("#selection")
    page.locator("#capital").click()
    panel.get_by_role("button", name="Набор", exact=True).click()
    levy = panel.locator(".project-choice", has=page.locator('[data-order="recruit"][data-kind="levy"]'))
    levy.get_by_role("button", name="К работникам").click()
    for job in ("trade", "logging", "logging"):
        worker = panel.locator(f'[data-job="{job}"][data-delta="-1"]')
        count = int(worker.locator("..").locator("b").inner_text())
        worker.click()
        expect(worker.locator("..").locator("b")).to_have_text(str(count - 1))
    panel.get_by_role("button", name="Набор", exact=True).click()
    levy.locator('[data-order="recruit"]').click()
    recruitment = panel.locator(".city-work li", has_text="Ополчение")
    expect(recruitment.locator("[data-eta]")).to_contain_text("ч")
    advance_hours(clock, 2)
    page.reload()
    expect(recruitment).to_contain_text("Ждёт, пока дружина освободит гекс города.")
    recruitment.get_by_role("button", name="К дружине на гексе").click()
    expect(panel.get_by_role("heading", name="Разведчики")).to_be_visible()


def paired_scouts(page, html, width):
    panel = page.locator("#selection")
    page.clock.install(time=datetime(2026, 12, 11, 12, 0, tzinfo=timezone.utc))
    page.goto(html.resolve().as_uri())
    page.locator("#army-nav").click()
    panel.get_by_role("button", name="К дружине", exact=True).first.click()
    panel.get_by_role("button", name="Движение", exact=True).click()
    choose_offset(page, 31 if width < 700 else 35, 1, 0)
    page.get_by_role("button", name="Отправить", exact=True).click()
    page.clock.fast_forward(5_000)

    page.locator("#capital").click()
    panel.get_by_role("button", name="Набор", exact=True).click()
    panel.get_by_role("button", name="К работникам", exact=True).first.click()
    panel.locator('[data-job="trade"][data-delta="-1"]').click()
    panel.get_by_role("button", name="Набор", exact=True).click()
    panel.locator('[data-order="recruit"][data-kind="scout"]').click()
    expect(panel.locator(".city-work")).to_contain_text("Разведчики")
    page.clock.fast_forward(4 * 60_000)

    goals = []
    for index in range(2):
        page.locator("#army-nav").click()
        companies = panel.get_by_role("button", name="К дружине", exact=True)
        expect(companies).to_have_count(2)
        companies.nth(index).click()
        panel.get_by_role("button", name="Авторазведка", exact=True).click()
        expect(panel.locator(".scout-controls")).to_contain_text("В пути")
        goals.append(panel.locator(".scout-controls").get_by_text("Цель ·", exact=False).inner_text())
    assert goals[0] != goals[1], goals


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--chromium")
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--node", default="node")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=args.chromium) as browser:
            for width, height in ((1440, 900), (390, 844)):
                with browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 700,
                                         is_mobile=width < 700, offline=True, locale="ru-RU") as context:
                    errors = []
                    page = context.new_page()
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    journey(page, args.html, args.output, width)
                    assert not errors, errors
                    print(f"daily session {width}×{height} OK", flush=True)
                with browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 700,
                                         is_mobile=width < 700, offline=True, locale="ru-RU") as context:
                    paired_scouts(context.new_page(), args.html, width)
                    print(f"two recruited scouts {width}×{height} OK", flush=True)
            with TemporaryDirectory() as path:
                root = Path(path)
                clock = root / "clock"
                clock.write_text(str(int(datetime.now(timezone.utc).timestamp() * 1000)))
                with shared_server(args, root / "data", clock) as origin:
                    for width, height in ((1440, 900), (390, 844)):
                        with browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 700,
                                                 is_mobile=width < 700, locale="ru-RU") as context:
                            returning_visit(context, origin, clock, width)
                            print(f"returning to the shared world {width}×{height} OK", flush=True)
