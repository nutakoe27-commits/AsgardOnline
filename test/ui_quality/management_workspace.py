"""Capture the management workspace in a real CRM-created public Midgard realm."""

import argparse
from contextlib import closing, contextmanager
from copy import copy
import json
import math
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
from tempfile import TemporaryDirectory
from unittest.mock import patch

from playwright.sync_api import expect, sync_playwright

from clan_development import (
    GAME_HOUR, GameClock, gain_title_requirements, game_state, map_session, order, screenshot,
    touch_drag, viewport_options,
)
from kingdom import choose_offset
from midgard_public_worlds import launch_world, local_servers


BASELINE = "9435370b4103a38a0c0d432d0de75df0785b603f"
PAIRS = ((1440, 900), (390, 844))
VIEWPORTS = ((1440, 900), (1366, 768), (390, 844), (360, 780))
SECTIONS = (
    ("city", "#capital", None),
    ("kingdom", "#kingdom-nav", "Королевство"),
    ("economy", "#commerce", "Торговля и договоры"),
    ("army", "#army-nav", "Армия"),
    ("diplomacy", "#diplomacy-nav", "Торговля и договоры"),
    ("pantheon", "#pantheon", "Пантеон"),
    ("knowledge", "#development", "Развитие клана"),
)


def archive_baseline(args, root):
    source = root / "baseline"
    source.mkdir()
    archive = root / "baseline.tar"
    subprocess.run(["git", "archive", "-o", str(archive), BASELINE], cwd=args.repo, check=True)
    subprocess.run(["tar", "-xf", str(archive), "-C", str(source)], check=True)
    return source


def open_nav(page, selector):
    entry = page.locator(selector)
    if not entry.is_visible():
        page.locator("#more-nav").click()
    entry.click()


def player_name(width):
    return f"ХранителиСеверныхРубежей-{width}" if width in (360, 1366) else f"Мореход-{width}"


def register_player(page, context, origin, realm, width):
    name = player_name(width)
    registration = context.request.post(origin + "/api/account/register",
                                        data={"name": name, "password": "temporary local player password"})
    assert registration.ok, registration.text()
    page.goto(origin + "/kingdom?mode=shared&world=" + realm)
    expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()


def baseline_views(page, output, width):
    observed = {}
    for section, nav, heading in SECTIONS:
        open_nav(page, nav)
        scope = page.locator("#development-workspace" if section == "knowledge" else "#selection")
        if section == "city":
            scope.locator('[data-city-tab="construction"]').click()
            expect(scope.locator(".city-work")).to_contain_text("Железная шахта")
        else:
            expect(scope.get_by_role("heading", name=heading, exact=True)).to_be_visible()
        if section == "knowledge":
            scope.locator(".knowledge-branch").filter(has_text="Торговля").click()
            expect(scope.locator(".knowledge-detail")).to_contain_text("Купеческое дело")
        elif width < 700:
            page.locator('.desk-sizes [data-size="full"]').click()
        screenshot(page, output, "before", section, width)
        observed[section] = {
            "entry": nav, "heading": scope.get_by_role("heading").first.inner_text(),
            "bounds": scope.bounding_box(),
        }
        if section == "knowledge":
            page.get_by_role("button", name="Закрыть развитие").click()
    return observed


def owned_city(state):
    return next(city for city in state["cities"] if city["k"] == state["house"]["capital"])


def owned_units(state):
    return [unit for unit in state["companies"] if unit["house"] == state["house"]["id"]]


def saved_state(state):
    house = state["house"]
    # Current snapshots also include the original project workload for progress bars.
    orders = lambda city: [{key: value for key, value in item.items() if key != "work"} for item in city["queue"]]
    return {
        "world": state["world"], "season": state["season"], "tick": state["tick"],
        "house": house["id"], "capital": house["capital"], "stock": house["stock"],
        "learned": house["progress"]["learned"], "studies": house["progress"]["studies"],
        "cities": sorted((city["k"], city["population"], city["buildings"], orders(city))
                         for city in state["cities"] if city["house"] == house["id"]),
        "units": sorted((unit["id"], unit["k"], unit["orders"]) for unit in owned_units(state)),
    }


def assert_saved_state(state, previous):
    actual = saved_state(state)
    differences = {key: (expected, actual.get(key)) for key, expected in previous.items() if actual.get(key) != expected}
    assert not differences, differences


def record_fixture(root, name, clock, player, state):
    fixture = root / name
    fixture.mkdir()
    with closing(sqlite3.connect(root / "data/world.sqlite")) as source, \
            closing(sqlite3.connect(fixture / "world.sqlite")) as destination:
        source.backup(destination)
    shutil.copytree(root / "data/releases", fixture / "releases")
    fixture_clock = GameClock(fixture / "clock")
    fixture_clock.now = clock.now
    fixture_clock.advance(0)
    return fixture, fixture_clock, player.cookies(), saved_state(state)


@contextmanager
def upgraded_server(args, fixture, clock, activate=True):
    env = {**os.environ, "ASGARD_DATA": str(fixture), "HOST": "127.0.0.1", "PORT": "0",
           "NODE_OPTIONS": f"--import={args.server / 'test/fixtures/kingdom-clock.mjs'}",
           "ASGARD_TEST_CLOCK_FILE": str(clock.path)}
    server = subprocess.Popen([args.node, "server.mjs"], cwd=args.server, env=env,
                              stdout=subprocess.PIPE, text=True)
    try:
        ready = server.stdout.readline().strip()
        assert "Asgard Online on port " in ready, ready
        if activate:
            subprocess.run([args.node, "crm/publish-installed.mjs"], cwd=args.server, env=env,
                           check=True, stdout=subprocess.DEVNULL)
        yield "http://127.0.0.1:" + ready.rsplit(" ", 1)[-1]
    finally:
        server.terminate()
        server.wait(timeout=10)


def setup_mine(page, context, origin, realm):
    page.locator("#practice-action").click()
    scope = page.locator("#selection")
    scope.get_by_role("button", name="Строительство", exact=True).click()
    scope.get_by_role("button", name="Железная шахта").click()
    expect(scope).to_contain_text("В очереди · Железная шахта")
    state = game_state(context, origin, realm)
    assert any(job["kind"] == "mine" for job in owned_city(state)["queue"])
    return state


def progress_player(page, context, origin, realm, clock, output, width, fresh, paired):
    scout = next(unit for unit in owned_units(fresh) if unit["kind"] == "scout")
    mine = next(job for job in owned_city(fresh)["queue"] if job["kind"] == "mine")
    order(context, origin, realm, action="march", unit=scout["id"], path=[mine["plot"]])
    clock.advance(26)
    grown = gain_title_requirements(context, origin, realm, clock)
    capital = owned_city(grown)
    free = capital["population"] - capital["recruited"] - sum(capital["workers"].values())
    if free < 4:
        order(context, origin, realm, action="workers", city=capital["k"], job="farming",
              count=capital["workers"]["farming"] - (4 - free))
    order(context, origin, realm, action="recruit", city=capital["k"], kind="scout")
    clock.advance(5)
    order(context, origin, realm, action="workers", city=capital["k"], job="trade", count=4)
    clock.advance(10)
    order(context, origin, realm, action="queue-study-path", kind="fortification")
    order(context, origin, realm, action="build", city=grown["house"]["capital"], kind="granary")
    grown = game_state(context, origin, realm)
    own = [city for city in grown["cities"] if city["house"] == grown["house"]["id"]]
    assert len(own) >= 2, own
    assert "logistics" in grown["house"]["progress"]["learned"]
    assert "fortification" in grown["house"]["progress"]["studies"]
    assert owned_city(grown)["queue"][0]["kind"] == "granary"
    assert len(owned_units(grown)) >= 2, grown["companies"]
    if paired:
        page.reload()
        open_nav(page, "#kingdom-nav")
        expect(page.get_by_role("heading", name="Королевство", exact=True)).to_be_visible()
        if width < 700:
            page.locator('.desk-sizes [data-size="full"]').click()
        screenshot(page, output, "before", "kingdom-progressed", width)
    return grown


def run_baseline(args, browser, source, root, width, height):
    baseline = copy(args)
    baseline.server = source
    clock = GameClock(root / "clock")
    clock_env = {"NODE_OPTIONS": f"--import={source / 'test/fixtures/kingdom-clock.mjs'}",
                 "ASGARD_TEST_CLOCK_FILE": str(clock.path)}
    options = viewport_options(width, height)
    with patch.dict("os.environ", clock_env), local_servers(baseline, root) as (origin, crm, credentials):
        with browser.new_context(**options, ignore_https_errors=True) as staff, browser.new_context(**options) as player:
            realm = launch_world(staff.new_page(), crm, credentials, f"Северная гавань {width}", args.output, width)
            page = player.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            register_player(page, player, origin, realm, width)
            state = setup_mine(page, player, origin, realm)
            paired = (width, height) in PAIRS
            views = baseline_views(page, args.output, width) if paired else {}
            fresh_fixture = record_fixture(root, "fresh", clock, player, state) if args.upgrade else None
            grown = progress_player(page, player, origin, realm, clock, args.output, width, state, paired)
            grown_fixture = record_fixture(root, "grown", clock, player, grown) if args.upgrade else None
            assert not errors, errors
            print(f"PASS baseline {width}×{height}, {len(views)} sections and progressed clan", flush=True)
            return ({"viewport": [width, height], "build": player.request.get(origin + "/api/release").json()["build"],
                     "world": state["world"], "views": views, "progressed": saved_state(grown)}, fresh_fixture, grown_fixture)


def workspace(page, name):
    expect(page.locator("main")).to_have_attribute("data-screen", name)
    panel = page.locator("#development-workspace" if name == "development" else "#selection")
    expect(panel).to_be_visible()
    return panel


def verify_width(page, name, width):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), name
    desk = page.locator(".kingdom-desk")
    if name == "city":
        expect(desk).to_have_attribute("data-format", "expanded")
        if width >= 700:
            assert 480 <= desk.bounding_box()["width"] <= 640, desk.bounding_box()
    else:
        panel = page.locator("#development-workspace") if name == "knowledge" else desk
        if name != "knowledge":
            expect(desk).to_have_attribute("data-format", "wide")
        bounds = panel.bounding_box()
        if width >= 700:
            nav = page.locator(".kingdom-nav").bounding_box()
            assert bounds["x"] >= nav["x"] + nav["width"] - 3, (name, nav, bounds)
            assert bounds["x"] + bounds["width"] >= width - 18, (name, bounds)
        else:
            viewport = page.evaluate("innerHeight")
            assert bounds["width"] >= width - 4 and bounds["height"] >= viewport * .78, (name, bounds)


def updated_views(page, output, width, paired):
    observed = {}
    headings = {"kingdom": "Королевство", "economy": "Экономика", "army": "Армия",
                "diplomacy": "Дипломатия", "pantheon": "Пантеон", "knowledge": "Развитие клана"}
    screens = {"economy": "commerce", "knowledge": "development"}
    for section, nav, _ in SECTIONS:
        open_nav(page, nav)
        scope = page.locator("#selection") if section == "city" else workspace(page, screens.get(section, section))
        if section == "city":
            expect(scope.locator(".city-work")).to_contain_text("Железная шахта")
            expect(scope.locator(".building-preview")).to_contain_text("Амбар")
        elif section == "knowledge":
            expect(scope.get_by_role("heading", name=headings[section], exact=True)).to_be_visible()
        else:
            expect(page.locator("#workspace-heading")).to_have_text(headings[section])
        if section == "knowledge":
            scope.locator(".knowledge-branch").filter(has_text="Торговля").click()
            expect(scope.locator(".knowledge-detail")).to_contain_text("Купеческое дело")
        verify_width(page, section, width)
        if paired:
            screenshot(page, output, "after", section, width)
        observed[section] = scope.bounding_box()
    return observed


def click_sample(page):
    page.evaluate("window.asgardManagementClicks = 0")


def sampled_clicks(page):
    return page.evaluate("window.asgardManagementClicks")


def post_from_ui(page, button):
    with page.expect_response(lambda response: response.request.method == "POST"
                              and "/api/kingdom/order?" in response.url) as reply:
        button.click()
    assert reply.value.ok, reply.value.text()
    return reply.value


def wait_for_trader(page, context, origin, realm, clock):
    for _ in range(7):
        state = game_state(context, origin, realm)
        fair = state["trade"]["fair"]
        if fair and not fair["bought"] and state["house"]["stock"]["silver"] >= fair["price"]:
            material = fair["material"]
            # A generated world can offer the same full resource for days.
            # Reserve room using a real sell order in this isolated test world.
            need = state["house"]["stock"][material] + fair["amount"] - state["forecast"]["capacity"][material]
            if need > 0:
                order(context, origin, realm, action="sell", material=material, amount=math.ceil(need), price=100)
                state = game_state(context, origin, realm)
            assert state["forecast"]["capacity"][material] >= state["house"]["stock"][material] + fair["amount"]
            break
        clock.advance((4 - state["tick"] % 24) % 24 or 24)
    else:
        raise AssertionError("No affordable fair with room to receive the resources")
    page.reload()
    open_nav(page, "#commerce")
    display = workspace(page, "commerce")
    display.locator('[data-commerce-tab="market"]').click()
    expect(display.get_by_role("heading", name="Продать ресурсы", exact=True)).to_be_visible()
    post_from_ui(page, display.locator('[data-market="buy-fair"]'))
    purchased = game_state(context, origin, realm)
    assert purchased["trade"]["fair"]["bought"]
    assert purchased["house"]["stock"][fair["material"]] == state["house"]["stock"][fair["material"]] + fair["amount"]
    return fair["material"]


def scouts_to_city(page, context, origin, realm, clock, width):
    open_nav(page, "#army-nav")
    army = workspace(page, "army")
    journey = {}
    start = game_state(context, origin, realm)
    scout = next(unit for unit in owned_units(start) if unit["kind"] == "scout")
    army.locator(f'[data-locate][data-company="{scout["id"]}"]').first.click()
    panel = page.locator("#selection")
    expect(panel.get_by_role("heading", name="Разведчики", exact=True)).to_be_visible()
    desk = page.locator(".kingdom-desk")
    expect(desk).to_have_attribute("data-format", "context")
    if width >= 700:
        assert 320 <= desk.bounding_box()["width"] <= 380, desk.bounding_box()
    if width < 700:
        grip = desk.get_by_role("button", name="Изменить высоту карточки")
        height = desk.bounding_box()["height"]
        grip.tap()
        assert abs(desk.bounding_box()["height"] - height) > 5
        touch_drag(page, grip, 135)
    page.locator("#zoom-in").click()
    old_camera = map_session(page)
    open_nav(page, "#commerce")
    workspace(page, "commerce")
    page.evaluate("history.back()")
    expect(panel.get_by_role("heading", name="Разведчики", exact=True)).to_be_visible()
    assert map_session(page) == old_camera

    click_sample(page)
    page.locator("#capital").click()
    preview = panel.locator(".building-preview")
    expect(preview).to_contain_text("Амбар")
    expect(preview).to_contain_text("400")
    build = panel.locator('[data-order="build"][data-kind="granary"]')
    response = post_from_ui(page, build)
    expect(panel.locator(".city-work")).to_contain_text("Амбар")
    replay = context.request.post(response.url, data=response.request.post_data_json)
    assert replay.ok, replay.text()
    assert sum(job["kind"] == "granary" for job in owned_city(game_state(context, origin, realm))["queue"]) == 1
    journey["city from scout incl. granary order"] = sampled_clicks(page)
    panel.locator('[data-city-category="military"]').click()
    panel.locator('[data-building="barracks"]').click()
    expect(panel.locator('[data-order="build"][data-kind="barracks"]')).to_be_disabled()
    expect(panel.locator(".building-preview")).to_contain_text("Не хватает")

    click_sample(page)
    page.get_by_role("button", name="Вернуться к дружине", exact=True).filter(visible=True).last.click()
    expect(panel.get_by_role("heading", name="Разведчики", exact=True)).to_be_visible()
    assert map_session(page)["selectedUnit"] == scout["id"]
    journey["return to scout"] = sampled_clicks(page)

    auto = panel.get_by_role("button", name="Авторазведка", exact=True)
    post_from_ui(page, auto)
    moving = next(unit for unit in owned_units(game_state(context, origin, realm)) if unit["id"] == scout["id"])
    assert moving["autoScout"]["status"] == "moving", moving["autoScout"]
    page.locator("#capital").click()
    city_url = page.url
    page.goto("about:blank")
    clock.now += GAME_HOUR // 12
    clock.advance(0)
    moved = next(unit for unit in owned_units(game_state(context, origin, realm)) if unit["id"] == scout["id"])
    assert moved["k"] != scout["k"]
    page.goto(city_url)
    page.get_by_role("button", name="Вернуться к дружине", exact=True).filter(visible=True).last.click()
    expect(panel.get_by_role("heading", name="Разведчики", exact=True)).to_be_visible()
    assert map_session(page)["selectedUnit"] == scout["id"] and map_session(page)["selected"] == moved["k"]
    post_from_ui(page, panel.get_by_role("button", name="Остановить авторазведку"))
    return journey


def check_empty_diplomacy(page):
    open_nav(page, "#diplomacy-nav")
    diplomacy = workspace(page, "diplomacy")
    expect(diplomacy.get_by_text("Соседи не обнаружены", exact=False).first).to_be_visible()
    click_sample(page)
    diplomacy.get_by_role("button", name="К разведчикам", exact=False).click()
    expect(page.locator("#selection").get_by_role("heading", name="Разведчики", exact=True)).to_be_visible()
    return sampled_clicks(page)


def economy_and_knowledge(page, context, origin, realm, clock, width):
    open_nav(page, "#commerce")
    economy = workspace(page, "commerce")
    overview = economy.locator('[data-commerce-tab="overview"]')
    overview.click()
    detail = economy.locator('[data-resource-detail="provisions"]')
    if width < 700:
        detail.tap()
        expect(economy.get_by_role("heading", name="Источники дохода")).to_be_visible()
    else:
        hint = page.get_by_role("tooltip")
        detail.hover()
        expect(hint).to_contain_text("Доход:")
        page.mouse.move(1, 1)
        for _ in range(4):
            page.keyboard.press("Tab")
        expect(detail).to_be_focused()
        expect(hint).to_contain_text("Расход:")
    click_sample(page)
    economy.get_by_role("button", name="К изучению", exact=True).click()
    knowledge = workspace(page, "development")
    expect(knowledge.locator(".knowledge-detail")).to_contain_text("Купеческое дело")
    assert sampled_clicks(page) <= 1
    page.goto(origin + f"/kingdom?mode=shared&world={realm}&pane=development&knowledge=logistics")
    expect(workspace(page, "development").locator(".knowledge-detail")).to_contain_text("Купеческое дело")
    clock.advance(26)
    page.reload()
    if not knowledge.is_visible():
        open_nav(page, "#commerce")
        workspace(page, "commerce").get_by_role("button", name="К изучению", exact=True).click()
    post_from_ui(page, knowledge.locator('[data-progress="learn"][data-kind="logistics"]'))
    expect(knowledge.locator(".knowledge-detail")).to_contain_text("Изучено")
    open_nav(page, "#commerce")
    market = workspace(page, "commerce")
    market.locator('[data-commerce-tab="market"]').click()
    click_sample(page)
    market.locator('[data-action="needed-building"][data-kind="market"]').click()
    panel = page.locator("#selection")
    expect(panel.locator(".building-preview")).to_contain_text("Рынок")
    post_from_ui(page, panel.locator('[data-order="build"][data-kind="market"]'))
    market_clicks = sampled_clicks(page)
    expect(panel.locator(".city-work")).to_contain_text("Рынок")
    clock.advance(24)
    state = game_state(context, origin, realm)
    assert state["trade"]["open"]
    page.reload()
    open_nav(page, "#commerce")
    economy = workspace(page, "commerce")
    expect(economy.locator('[data-commerce-tab="market"]')).to_have_attribute("aria-pressed", "true")
    expect(economy.get_by_text("Обмен между кланами ограничен", exact=True)).to_be_visible()
    expect(economy.get_by_text("Рынок недоступен", exact=True)).to_have_count(0)
    return {"market lock to knowledge": 1, "market lock to construction order": market_clicks}


def grown_management(page, context, origin, realm, clock):
    open_nav(page, "#kingdom-nav")
    kingdom = workspace(page, "kingdom")
    expect(kingdom.get_by_role("heading", name="Ближайшие завершения", exact=True)).to_be_visible()
    job = kingdom.locator("li").filter(has_text="Амбар").first
    click_sample(page)
    job.get_by_role("button", name="К заказу", exact=True).click()
    expect(page.locator("#selection .city-work")).to_contain_text("Амбар")
    counts = {"kingdom to active construction": sampled_clicks(page)}

    open_nav(page, "#pantheon")
    pantheon = workspace(page, "pantheon")
    expect(pantheon.get_by_text("Постройте святилище", exact=False).first).to_be_visible()
    click_sample(page)
    pantheon.locator('[data-action="needed-building"][data-kind="shrine"]').first.click()
    shrine = page.locator('#selection [data-order="build"][data-kind="shrine"]')
    place = post_from_ui(page, shrine).request.post_data_json["command"]["city"]
    counts["pantheon to shrine order"] = sampled_clicks(page)
    clock.advance(24)
    state = game_state(context, origin, realm)
    assert any(city["k"] == place and "shrine" in city["buildings"] for city in state["cities"])
    assert state["house"]["accounts"]["favour"] >= 5
    page.reload()
    open_nav(page, "#pantheon")
    pantheon = workspace(page, "pantheon")
    god = pantheon.get_by_role("button", name="Фрейр", exact=False).filter(visible=True).first
    god.click()
    post_from_ui(page, pantheon.locator('[data-ritual="freyr"]'))
    state = game_state(context, origin, realm)
    assert state["house"]["pantheon"]["active"]["freyr"]["until"] > state["tick"]
    expect(pantheon.get_by_text("Восстановление", exact=False).first).to_be_visible()
    expect(pantheon.locator(".blessing-slots li")).to_have_count(3)
    expect(pantheon.locator('[data-active-blessing="freyr"]')).to_contain_text("Благословение урожая")

    open_nav(page, "#army-nav")
    army = workspace(page, "army")
    idle_scout = next(unit for unit in owned_units(state) if unit["kind"] == "scout" and unit["k"] == state["house"]["capital"])
    click_sample(page)
    army.locator(f'[data-locate][data-company="{idle_scout["id"]}"]').first.click()
    counts["army to scout"] = sampled_clicks(page)
    panel = page.locator("#selection")
    movement = panel.get_by_role("button", name="Движение", exact=True)
    movement.click()
    expect(page.locator("#map")).to_be_visible()
    confirm = panel.get_by_role("button", name="Отправить", exact=True)
    assert not confirm.count()
    for dx, dy in ((-1, 0), (-.5, -1), (.5, -1), (1, 0), (.5, 1), (-.5, 1)):
        expected_key = choose_offset(page, map_session(page)["zoom"], dx, dy)
        if confirm.is_visible():
            break
    march_reply = post_from_ui(page, confirm)
    command = march_reply.request.post_data_json["command"]
    assert command["unit"] == idle_scout["id"]
    assert command["path"][-1] == expected_key, (command, expected_key)
    open_nav(page, "#army-nav")
    army = workspace(page, "army")
    army.locator('[data-army-tab="orders"]').click()
    army.locator(f'[data-army-company="{idle_scout["id"]}"]').click()
    expect(army.get_by_text("Переход", exact=False).first).to_be_visible()
    confirm_order = game_state(context, origin, realm)
    march = next(unit for unit in owned_units(confirm_order) if unit["id"] == idle_scout["id"])
    assert march["orders"][0]["action"] == "march"
    return counts


def queue_errors(page, context, origin, realm, clock):
    state = game_state(context, origin, realm)
    city = owned_city(state)
    if city["queue"]:
        clock.advance(24)
        state = game_state(context, origin, realm)
        city = owned_city(state)
    assert not city["queue"]
    reserves = {"timber": 230, "stone": 155, "silver": 80}
    hours = 0
    for kind, needed in reserves.items():
        shortage = needed - state["house"]["stock"][kind]
        if shortage > 0:
            hourly = state["forecast"]["production"][kind] - state["forecast"]["consumption"][kind]
            assert hourly > 0, (kind, shortage, hourly)
            hours = max(hours, math.ceil(shortage / hourly) + 1)
    if hours:
        clock.advance(hours)
        state = game_state(context, origin, realm)
        city = owned_city(state)
    capital = city["k"]
    initial_recruited = city["recruited"]
    free = city["population"] - city["recruited"] - sum(city["workers"].values())
    if free < 8:
        order(context, origin, realm, action="workers", city=capital, job="trade",
              count=city["workers"]["trade"] - (8 - free))
    for kind in ("well", "storehouse", "palisade", "treasury"):
        order(context, origin, realm, action="build", city=capital, kind=kind)
    for _ in range(2):
        order(context, origin, realm, action="recruit", city=capital, kind="scout")
    full = owned_city(game_state(context, origin, realm))["queue"]
    assert len(full) == 6
    check = context.request.post(origin + f"/api/kingdom/order?world={realm}", data={
        "season": state["season"], "request": "test-full-construction-queue",
        "command": {"action": "build", "kind": "workshop", "city": capital},
    })
    assert not check.ok and "очередь строительства заполнена" in check.text().lower(), check.text()
    page.reload()
    open_nav(page, "#map-nav")
    open_nav(page, "#capital")
    panel = page.locator("#selection")
    panel.locator('[data-city-tab="construction"]').click()
    expect(panel.locator(".city-work li")).to_have_count(6)
    panel.locator('[data-city-category="infrastructure"]').click()
    panel.locator('[data-building="workshop"]').click()
    expect(panel.locator('[data-order="build"][data-kind="workshop"]')).to_be_disabled()
    expect(panel.locator(".building-preview")).to_contain_text("Очередь")
    panel.locator('[data-action="project-edit"][data-index="2"]').click()
    move = panel.locator('[data-action="project-move"][data-index="2"][data-to="1"]')
    post_from_ui(page, move)
    reordered = owned_city(game_state(context, origin, realm))["queue"]
    assert [job["id"] for job in reordered] == [full[i]["id"] for i in [0, 2, 1, 3, 4, 5]]
    stale = context.request.post(origin + f"/api/kingdom/order?world={realm}", data={
        "season": state["season"], "request": "test-stale-construction-queue",
        "command": {"action": "cancel-project", "city": capital, "index": 1, "expected": {"id": full[1]["id"]}},
    })
    assert not stale.ok and "очередь уже изменилась" in stale.text().lower(), stale.text()
    panel.locator('[data-action="project-edit"][data-index="5"]').click()
    panel.locator('[data-action="project-confirm"][data-index="5"]').click()
    expect(panel.get_by_text("Вернётся на склад", exact=False).first).to_be_visible()
    post_from_ui(page, panel.locator('[data-action="project-cancel"][data-index="5"]'))
    updated = owned_city(game_state(context, origin, realm))
    assert len(updated["queue"]) == 5
    assert updated["recruited"] == initial_recruited + 4
    panel.locator('[data-city-category="infrastructure"]').click()
    panel.locator('[data-building="smithy"]').click()
    expect(panel.locator('[data-order="build"][data-kind="smithy"]')).to_be_disabled()
    expect(panel.locator(".building-preview")).to_contain_text("Нужно знание")
    return {"orders": len(updated["queue"]), "reservedForRecruitment": updated["recruited"]}


def run_upgraded(args, browser, fixtures, width, height):
    captures = (width, height) in PAIRS
    options = viewport_options(width, height)
    results = {"viewport": [width, height], "routes": {}}
    for label, (fixture, clock, cookies, previous) in zip(("new", "progressed"), fixtures):
        with upgraded_server(args, fixture, clock) as origin, browser.new_context(**options) as player:
            player.add_cookies(cookies)
            page = player.new_page()
            page.add_init_script("window.asgardManagementClicks = 0; addEventListener('click', () => ++window.asgardManagementClicks, true);")
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            realm = previous["world"]
            name = player_name(width)
            page.goto(origin + "/kingdom?mode=shared&world=" + realm)
            expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
            assert_saved_state(game_state(player, origin, realm), previous)
            results["build"] = player.request.get(origin + "/api/release").json()["build"]
            if label == "new":
                results["views"] = updated_views(page, args.output, width, captures)
                results["routes"]["empty diplomacy to scout"] = check_empty_diplomacy(page)
                results["routes"].update(scouts_to_city(page, player, origin, realm, clock, width))
                results["routes"].update(economy_and_knowledge(page, player, origin, realm, clock, width))
            else:
                open_nav(page, "#kingdom-nav")
                if captures:
                    screenshot(page, args.output, "after", "kingdom-progressed", width)
                results["routes"].update(grown_management(page, player, origin, realm, clock))
                results["trade"] = wait_for_trader(page, player, origin, realm, clock)
                results["queue"] = queue_errors(page, player, origin, realm, clock)
            assert not errors, errors
            results[label] = {"world": realm, "same_saved_state": True}
            final = saved_state(game_state(player, origin, realm))
        with upgraded_server(args, fixture, clock, activate=False) as origin, browser.new_context(**options) as player:
            player.add_cookies(cookies)
            assert_saved_state(game_state(player, origin, realm), final)
            results[label]["restart"] = True
        print(f"PASS upgrade {label} {width}×{height}", flush=True)
    assert all(1 <= count <= 3 for count in results["routes"].values()), results["routes"]
    return results


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as directory:
        root = Path(directory)
        source = archive_baseline(args, root)
        evidence, acceptance = [], []
        sizes = VIEWPORTS if args.upgrade or args.width else PAIRS
        with sync_playwright() as playwright, playwright.chromium.launch(executable_path=args.chromium) as browser:
            for width, height in sizes:
                if args.width and width != args.width:
                    continue
                world_root = root / str(width)
                world_root.mkdir()
                result, fresh, grown = run_baseline(args, browser, source, world_root, width, height)
                evidence.append(result)
                if args.upgrade:
                    acceptance.append(run_upgraded(args, browser, (fresh, grown), width, height))
        (args.output / "management-baseline.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n")
        if args.upgrade:
            (args.output / "management-acceptance.json").write_text(json.dumps(acceptance, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[2],
                        help="Git repository that contains the previous client commit")
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    parser.add_argument("--width", type=int, choices=[width for width, _ in VIEWPORTS])
    parser.add_argument("--upgrade", action="store_true", help="compare equivalent saved states on the rebuilt server")
    run(parser.parse_args())
