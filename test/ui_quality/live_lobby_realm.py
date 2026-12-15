"""Play selected live realm scenarios in Chromium on PC and phone."""

import argparse
from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import subprocess
from tempfile import TemporaryDirectory
from uuid import uuid4

from kingdom import shared_server
from playwright.sync_api import expect, sync_playwright


WORLD = "kingdom-midgard"
HOUR = 3_600_000


def seed_atlas(args, data, epoch):
    """Only geography is fixed. Game accounts, places, and orders are real."""
    world = subprocess.check_output(
        [args.node, "--input-type=module", "-e",
         "import {newKingdomWorld} from './public/kingdom-engine.mjs'; "
         "process.stdout.write(JSON.stringify(newKingdomWorld(571, 180)));"],
        cwd=args.server, text=True,
    )
    data.mkdir()
    with sqlite3.connect(data / "world.sqlite") as db:
        db.execute(
            "CREATE TABLE kingdom_checkpoint (id INTEGER PRIMARY KEY CHECK(id=1), "
            "started INTEGER NOT NULL, state TEXT NOT NULL)"
        )
        db.execute("INSERT INTO kingdom_checkpoint VALUES(1,?,?)", (epoch, world))


def advance(clock, milliseconds):
    stage = clock.with_suffix(".next")
    stage.write_text(str(int(clock.read_text()) + milliseconds))
    stage.replace(clock)


def state(context, origin):
    response = context.request.get(origin + f"/api/kingdom/state?hub=1&world={WORLD}")
    assert response.ok, response.text()
    return response.json()


def command(context, origin, **order):
    snapshot = state(context, origin)
    response = context.request.post(origin + f"/api/kingdom/order?hub=1&world={WORLD}", data={
        "season": snapshot["season"], "request": str(uuid4()), "command": order,
    })
    assert response.ok, response.text()
    return response.json()


def register(context, origin, name):
    response = context.request.post(origin + "/api/account/register",
                                    data={"name": name, "password": "test-asgard-local-only"})
    assert response.ok, response.text()
    response = context.request.post(origin + f"/api/kingdom/session?world={WORLD}", data={})
    assert response.ok, response.text()
    return response.json()


def page_at(page, origin, fragment):
    page.goto(origin + "/lobby#" + fragment + "?world=" + WORLD)
    expect(page.locator("#surface")).not_to_contain_text("Не удалось открыть раздел")
    expect(page.locator("#surface")).not_to_contain_text("Загружаем данные…")


def scout_and_granary(page, context, origin, clock, output, width):
    initial = state(context, origin)
    scout = initial["companies"][0]
    page_at(page, origin, "armies/companies")
    expect(page.get_by_role("heading", exact=True, name="Армии")).to_be_visible()
    page.get_by_role("link", exact=True, name="На карте").first.click()
    selection = page.get_by_role("complementary", name="Выбранный объект")
    expect(selection.get_by_role("heading", name="Разведчики")).to_be_visible()
    selection.get_by_role("button", exact=True, name="Авторазведка").click()
    expect(selection.get_by_role("button", exact=True, name="Остановить авторазведку")).to_be_visible()
    page.locator("#capital").click()
    selection.get_by_role("button", exact=True, name="Стройка").click()
    selection.get_by_role("button", name="Добавить в очередь · Амбар", exact=True).click()
    expect(selection.locator(".city-work")).to_contain_text("Амбар")

    advance(clock, initial["pulseMilliseconds"] * 4)
    moved = next(unit for unit in state(context, origin)["companies"] if unit["id"] == scout["id"])
    assert moved["k"] != scout["k"], (scout, moved)
    # The full-height city sheet on phones replaces map controls with its own return button.
    return_unit = page.locator("#workspace-return" if width < 700 else "#return-unit")
    expect(return_unit).to_be_visible()
    return_unit.click()
    expect(selection.get_by_role("heading", name="Разведчики")).to_be_visible()
    expect(selection.get_by_role("button", exact=True, name="Остановить авторазведку")).to_be_visible()
    page.wait_for_function(
        "([id, k]) => Object.keys(localStorage).filter(key => key.startsWith('asgard.kingdom.session.'))"
        ".map(key => JSON.parse(localStorage.getItem(key)))"
        ".some(point => point.selectedUnit === id && point.selected === k)",
        arg=[scout["id"], moved["k"]],
    )
    page.reload()
    expect(selection.get_by_role("heading", name="Разведчики")).to_be_visible()
    expect(selection.get_by_role("button", exact=True, name="Остановить авторазведку")).to_be_visible()
    page.screenshot(path=output / f"scouting-{width}.png", animations="disabled")

    page_at(page, origin, "realm/construction")
    expect(page.locator("#surface")).to_contain_text("Амбар")
    expect(page.get_by_role("link", name="К заказу").first).to_be_visible()
    page.screenshot(path=output / f"construction-{width}.png", animations="disabled")


def markets(seller, buyer, page, buyer_page, origin, clock, output, width):
    for context in (seller, buyer):
        before = state(context, origin)
        command(context, origin, action="workers", city=before["house"]["capital"], job="craft", count=3)
    advance(clock, 24 * HOUR)
    for context in (seller, buyer):
        before = state(context, origin)
        if "logistics" not in before["house"]["progress"]["learned"]:
            command(context, origin, action="learn", kind="logistics")
        command(context, origin, action="build", city=before["house"]["capital"], kind="market")
    advance(clock, 48 * HOUR)
    seller_before, buyer_before = [state(context, origin) for context in (seller, buyer)]
    assert seller_before["trade"]["open"] and buyer_before["trade"]["open"]
    page_at(page, origin, "trade/orders")
    form = page.locator("#surface form").filter(has=page.get_by_role("button", name="Разместить заявку"))
    form.get_by_label("Ресурс", exact=True).select_option("timber")
    form.get_by_label("Количество").fill("10")
    form.get_by_label("Общая цена в серебре").fill("20")
    form.get_by_role("button", name="Разместить заявку").click()
    expect(page.get_by_role("button", name="Снять заявку")).to_be_visible()
    listed = state(seller, origin)
    assert listed["house"]["stock"]["timber"] == seller_before["house"]["stock"]["timber"] - 10

    page_at(buyer_page, origin, "trade/market")
    buyer_page.on("dialog", lambda dialog: dialog.accept())
    buyer_page.get_by_role("row", name="Древесина", exact=False).get_by_role("button", name="Купить", exact=True).click()
    expect(buyer_page.get_by_text("На рынке пока нет заявок.")).to_be_visible()
    after = state(buyer, origin)
    assert after["house"]["stock"]["timber"] == buyer_before["house"]["stock"]["timber"] + 10
    assert after["house"]["stock"]["silver"] == buyer_before["house"]["stock"]["silver"] - 20
    assert state(seller, origin)["house"]["stock"]["silver"] == seller_before["house"]["stock"]["silver"] + 20
    assert after["trade"]["history"]["timber"][-1]["price"] == 20
    page_at(buyer_page, origin, "trade/analytics")
    expect(buyer_page.locator(".realm-chart")).to_contain_text("Древесина")
    buyer_page.screenshot(path=output / f"market-{width}.png", animations="disabled")

    page_at(buyer_page, origin, "trade/orders")
    form = buyer_page.locator("#surface form").filter(has=buyer_page.get_by_role("button", name="Разместить заявку"))
    form.get_by_label("Тип заявки").select_option("bid")
    form.get_by_label("Ресурс", exact=True).select_option("stone")
    form.get_by_label("Количество").fill("5")
    form.get_by_label("Общая цена в серебре").fill("14")
    form.get_by_role("button", name="Разместить заявку").click()
    expect(buyer_page.get_by_role("button", name="Снять заявку")).to_be_visible()
    assert state(buyer, origin)["house"]["stock"]["silver"] == after["house"]["stock"]["silver"] - 14
    buyer_page.get_by_role("button", name="Снять заявку").click()
    expect(buyer_page.get_by_text("Своих заявок пока нет.")).to_be_visible()
    assert state(buyer, origin)["house"]["stock"]["silver"] == after["house"]["stock"]["silver"]


def priorities_and_blessings(page, context, origin):
    page_at(page, origin, "realm/cities")
    panel = page.get_by_role("region", name="Владения королевства")
    expect(panel).to_be_visible()
    form = page.locator("form[data-kingdom-order]")
    form.locator("input[name=cities]").check()
    form.get_by_label("Приоритет", exact=True).select_option("trade")
    form.get_by_role("button", name="Назначить выбранным").click()
    expect(panel).to_contain_text("Торговля и серебро")
    page.reload()
    expect(panel).to_contain_text("Торговля и серебро")
    snapshot = state(context, origin)
    home = next(city for city in snapshot["cities"] if city["k"] == snapshot["house"]["capital"])
    assert home["automation"]["priority"] == "trade"

    page_at(page, origin, "pantheon/blessings")
    page.get_by_role("checkbox", name="Вороны Одина").check()
    page.get_by_role("checkbox", name="Ветер Ньёрда").check()
    page.get_by_role("button", name="Сохранить набор").click()
    expect(page.get_by_text("Сохранено.", exact=True)).to_be_visible()
    page.reload()
    expect(page.get_by_role("checkbox", name="Вороны Одина")).to_be_checked()
    expect(page.get_by_role("checkbox", name="Ветер Ньёрда")).to_be_checked()
    assert state(context, origin)["house"]["pantheon"]["plan"] == ["odin", "njord"]


def tab_views(page, origin, output, width):
    pages = {
        "realm": ("Моё королевство", ["overview", "cities", "villages", "outposts", "construction", "population", "government"]),
        "armies": ("Армии", ["companies", "fleet", "garrisons", "commanders", "mobilization", "reports"]),
        "trade": ("Торговля", ["market", "orders", "routes", "contracts", "storage", "analytics"]),
        "development": ("Знания и традиции", ["knowledge", "traditions", "titles", "heroes", "saga", "mastery", "queue"]),
        "pantheon": ("Пантеон", ["gods", "blessings", "rites", "shrines", "trials"]),
    }
    for section, (heading, tabs) in pages.items():
        for index, tab in enumerate(tabs):
            route = f"{section}/{tab}"
            page.evaluate("(hash) => location.hash = hash", f"{route}?world={WORLD}")
            exact = page.locator("#heading .tabs a[aria-current=page]")
            expect(exact).to_have_attribute("href", f"#{route}?world={WORLD}")
            expect(page.locator("#surface .realm-panel").first).to_be_visible()
            expect(page.get_by_role("heading", level=1, exact=True, name=heading)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), route
            assert page.evaluate("""() => [...document.querySelectorAll('#section-nav, #heading .tabs')].every(
                t=>t.scrollWidth <= t.clientWidth+1 && [...t.children].every(a=>a.offsetHeight>=44)
            )"""), route
            if index == 0:
                page.mouse.move(0, 0)
                page.screenshot(path=output / f"{section}-{width}.png", animations="disabled")


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright, playwright.chromium.launch(executable_path=args.chromium) as browser:
        for width, height in ((1440, 900), (390, 844)):
            with TemporaryDirectory() as temp:
                root = Path(temp)
                data, clock = root / "data", root / "clock"
                epoch = int(datetime.now(timezone.utc).timestamp() * 1000)
                clock.write_text(str(epoch))
                seed_atlas(args, data, epoch)
                with shared_server(args, data, clock) as origin:
                    viewport = {"width": width, "height": height}
                    options = {"viewport": viewport, "has_touch": width < 600, "is_mobile": width < 600,
                               "locale": "ru-RU", "reduced_motion": "reduce"}
                    with browser.new_context(**options) as seller, browser.new_context(**options) as buyer:
                        register(seller, origin, "Гавань-Ворона")
                        register(buyer, origin, "Берег-Рыси")
                        page, buyer_page = seller.new_page(), buyer.new_page()
                        errors = []
                        for item in (page, buyer_page):
                            item.on("pageerror", lambda error: errors.append(str(error)))
                        scout_and_granary(page, seller, origin, clock, args.output, width)
                        markets(seller, buyer, page, buyer_page, origin, clock, args.output, width)
                        priorities_and_blessings(page, seller, origin)
                        tab_views(page, origin, args.output, width)
                        assert not errors, errors
                        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                        assert buyer_page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                        print(f"Live realm {width}×{height}: scout, granary, trade and prices, priority and blessing plan, 31 tabs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--node", default="node")
    parser.add_argument("--chromium")
    run(parser.parse_args())
