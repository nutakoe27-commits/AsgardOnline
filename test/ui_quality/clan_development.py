"""Verify the development screen in a real CRM-created public Midgard realm."""

import argparse
from copy import copy
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from time import time
from unittest.mock import patch
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from midgard_public_worlds import launch_world, local_servers


BASELINE = "4ef7bb3"
PAIRS = ((1440, 900), (390, 844))
VIEWPORTS = ((1440, 900), (1366, 768), (390, 844), (360, 780))
WORKSPACE = "#development-workspace"
PLAN = ["shieldWall", "fortification"]
GAME_HOUR = 360_000  # The test creates a ×10 public realm through the usual CRM form.


def new_player(page, context, origin, realm, width):
    registration = context.request.post(origin + "/api/account/register",
                                        data={"name": f"Мореход-{width}", "password": "temporary local player password"})
    assert registration.ok, registration.text()
    page.goto(origin + "/kingdom?mode=shared&world=" + realm)
    expect(page.get_by_role("heading", name=f"Мореход-{width}", exact=True)).to_be_visible()
    return context.request.get(origin + f"/api/kingdom/state?world={realm}").json()


def screenshot(page, output, phase, screen, width):
    page.mouse.move(1, 1)
    page.screenshot(path=output / f"{phase}-{screen}-{width}.png", animations="disabled")


def show_knowledge(page):
    if not page.locator("#development").is_visible():
        page.locator("#more-nav").click()
    page.locator("#development").click()
    expect(page.get_by_role("heading", name="Развитие клана", exact=True)).to_be_visible()


def game_state(context, origin, realm):
    response = context.request.get(origin + f"/api/kingdom/state?world={realm}")
    assert response.ok, response.text()
    return response.json()


def order(context, origin, realm, **command):
    response = context.request.post(origin + f"/api/kingdom/order?world={realm}",
                                    data={"season": 1, "request": uuid4().hex, "command": command})
    assert response.ok, response.text()
    return response.json()


class GameClock:
    def __init__(self, path):
        self.path = path
        self.now = int(time() * 1000)
        path.write_text(str(self.now))

    def advance(self, hours):
        self.now += GAME_HOUR * hours
        next_time = self.path.with_suffix(".next")
        next_time.write_text(str(self.now))
        next_time.replace(self.path)


def gain_title_requirements(context, origin, realm, clock):
    """Build a market and a settlement through the real engine to unlock Jarl."""
    snapshot = game_state(context, origin, realm)
    capital = snapshot["house"]["capital"]
    settlement = None
    for tile in snapshot["region"]["visible"]:
        inspection = context.request.get(origin + f"/api/kingdom/inspect?world={realm}&tile={tile}")
        details = inspection.json()
        if details.get("cityId") == capital and "settlement" in details["plans"]:
            settlement = tile
            break
    assert settlement is not None, "Capital needs a buildable settlement site"
    order(context, origin, realm, action="develop", city=capital, kind="settlement", k=settlement)
    clock.advance(40)
    state = game_state(context, origin, realm)
    assert state["house"]["progress"]["practice"]["settlements"] >= 1
    order(context, origin, realm, action="learn", kind="logistics")
    order(context, origin, realm, action="learn", kind="assembly")
    order(context, origin, realm, action="build", city=capital, kind="market")
    clock.advance(8)
    progressed = game_state(context, origin, realm)
    assert progressed["house"]["accounts"]["glory"] >= 20
    assert progressed["house"]["accounts"]["influence"] >= 6
    return progressed


def baseline_journey(page, context, origin, realm, width, output):
    state = new_player(page, context, origin, realm, width)
    show_knowledge(page)
    if width < 700:
        page.locator(".desk-grip").click()
    panel = page.locator("#selection")
    tabs = panel.locator("[data-development-tab]")
    expect(tabs).to_have_count(5)
    screenshot(page, output, "before", "directions", width)
    tabs.filter(has_text="Титул").click()
    expect(panel.get_by_role("heading", name="Титулы правителя")).to_be_visible()
    screenshot(page, output, "before", "01-titles", width)
    tabs.filter(has_text="Знания").click()
    panel.locator(".knowledge-branch").filter(has_text="Торговля").click()
    panel.locator("[data-knowledge-node='logistics']").click()
    viewport = panel.locator("[data-knowledge-viewport]")
    expect(viewport).to_contain_text("Торговые договоры")
    viewport.scroll_into_view_if_needed()
    screenshot(page, output, "before", "02-commerce", width)
    tabs.filter(has_text="Титул").click()
    screenshot(page, output, "before", "03-titles", width)
    tabs.filter(has_text="Герои").click()
    expect(panel.get_by_role("heading", name="Руна Щитница")).to_be_visible()
    screenshot(page, output, "before", "04-heroes", width)
    tabs.filter(has_text="Традиции").click()
    screenshot(page, output, "before", "traditions", width)
    tabs.filter(has_text="Сага").click()
    screenshot(page, output, "before", "saga", width)
    page.goto(origin + "/#development/knowledge?world=" + realm)
    hub = page.locator("#surface")
    expect(hub.locator(".knowledge-branch")).to_have_count(6)
    return {
        "build": context.request.get(origin + "/api/release").json(),
        "mapEntry": "/kingdom?mode=shared&world=" + realm,
        "sidebar": ".kingdom-desk[data-pane=development] #selection",
        "hubEntry": "/#development/knowledge?world=" + realm,
        "world": state["world"],
    }


def run_baseline(args):
    with TemporaryDirectory() as directory:
        root = Path(directory)
        source = root / "baseline"
        source.mkdir()
        archive = root / "baseline.tar"
        subprocess.run(["git", "archive", "-o", str(archive), BASELINE], cwd=args.server, check=True)
        subprocess.run(["tar", "-xf", str(archive), "-C", str(source)], check=True)
        baseline_args = copy(args)
        baseline_args.server = source
        evidence = []
        with local_servers(baseline_args, root) as (origin, crm, credentials):
            with sync_playwright() as playwright, playwright.chromium.launch(executable_path=args.chromium) as browser:
                for width, height in PAIRS:
                    options = {"viewport": {"width": width, "height": height}, "locale": "ru-RU",
                               "timezone_id": "Europe/Moscow", "has_touch": width < 700,
                               "is_mobile": width < 700, "reduced_motion": "reduce"}
                    with browser.new_context(**options, ignore_https_errors=True) as staff, browser.new_context(**options) as player:
                        realm = launch_world(staff.new_page(), crm, credentials, f"Северная гавань {width}", args.output, width)
                        evidence.append(baseline_journey(player.new_page(), player, origin, realm, width, args.output))
                        print(f"PASS baseline {width}×{height}", flush=True)
        (args.output / "baseline.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n")


def viewport_options(width, height):
    return {"viewport": {"width": width, "height": height}, "locale": "ru-RU",
            "timezone_id": "Europe/Moscow", "has_touch": width < 700,
            "is_mobile": width < 700, "reduced_motion": "reduce"}


def map_session(page):
    return page.evaluate("""() => {
      const key = Object.keys(localStorage).find((key) => key.startsWith('asgard.kingdom.session.'));
      const {selected, selectedUnit, mapView, x, y, zoom} = JSON.parse(localStorage.getItem(key));
      return {selected, selectedUnit, mapView, x, y, zoom};
    }""")


def touch_drag(page, target, delta, two_fingers=False):
    box = target.bounding_box()
    session = page.context.new_cdp_session(page)
    if two_fingers:
        x = box["x"] + box["width"] / 2
        y = box["y"] + box["height"] / 2
        start = [{"x": x - 30, "y": y, "id": 0}, {"x": x + 30, "y": y, "id": 1}]
        finish = [{"x": x - delta, "y": y, "id": 0}, {"x": x + delta, "y": y, "id": 1}]
    else:
        x = box["x"] + box["width"] / 2
        y = box["y"] + box["height"] / 2
        start = [{"x": x, "y": y, "id": 0}]
        finish = [{"x": x, "y": y + delta, "id": 0}]
    try:
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": start})
        session.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": finish})
        session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    finally:
        session.detach()


def choose_tab(workspace, tab):
    workspace.locator(f'[data-development-tab="{tab}"]').click()


def check_full_queue(page, context, origin, realm, workspace):
    filler = ["assembly", "logistics", "navigation"]
    for kind in filler:
        order(context, origin, realm, action="queue-study", kind=kind)
    page.reload()
    if not workspace.is_visible():
        show_knowledge(page)
    choose_tab(workspace, "studies")
    # The current workspace restores the viewed branch when the page reloads.
    all_directions = workspace.locator("[data-knowledge-back]")
    if all_directions.is_visible():
        all_directions.click()
    workspace.locator(".knowledge-branch").filter(has_text="Торговля").click()
    workspace.locator('[data-knowledge-node="treaties"]').click()
    workspace.get_by_role("button", name="Запланировать путь", exact=True).click()
    plan = workspace.locator(".knowledge-plan")
    expect(plan.get_by_role("button", name="Поставить путь в очередь", exact=True)).to_be_disabled()
    expect(plan).to_contain_text("мало свободных мест")
    for kind in filler:
        order(context, origin, realm, action="cancel-study", kind=kind)
    page.reload()
    assert game_state(context, origin, realm)["house"]["progress"]["studies"] == PLAN
    if not workspace.is_visible():
        show_knowledge(page)


def check_knowledge(page, context, origin, realm, workspace, width, output):
    viewport = workspace.locator("[data-knowledge-viewport]")
    scope = workspace.locator(".knowledge-ui")
    tabs = workspace.locator("[data-development-tab]")
    expect(tabs).to_have_count(5)
    assert len({round(tab.bounding_box()["y"]) for tab in tabs.all()}) == 1
    expect(scope.locator(".knowledge-branch")).to_have_count(6)
    screenshot(page, output, "after", "directions", width)
    scope.locator(".knowledge-branch").filter(has_text="Торговля").click()
    scope.locator('[data-knowledge-node="logistics"]').click()
    logistics = scope.locator('[data-knowledge-node="logistics"]')
    treaty = scope.locator('[data-knowledge-node="treaties"]')
    detail = scope.locator(".knowledge-detail")
    expect(detail.get_by_role("heading", name="Купеческое дело", exact=True)).to_be_in_viewport()
    if width >= 700:
        assert detail.bounding_box()["x"] > viewport.bounding_box()["x"]
        expect(logistics).to_be_in_viewport(ratio=0.9)
        expect(treaty).to_be_in_viewport(ratio=0.9)
    screenshot(page, output, "after", "02-commerce", width)
    if width < 700:
        viewport.scroll_into_view_if_needed()
    scale = scope.locator("[data-knowledge-scale]")
    initial = scale.inner_text()
    if width < 700:
        touch_drag(page, viewport, 43, two_fingers=True)
    else:
        viewport.focus()
        viewport.press("Equal")
    expect(scale).not_to_have_text(initial)
    scope.locator("[data-knowledge-mode]").click()
    expect(viewport).to_have_count(0)
    expect(logistics).to_have_attribute("aria-pressed", "true")
    expect(detail).to_contain_text("Купеческое дело")
    scope.locator("[data-knowledge-mode]").click()
    expect(viewport).to_have_count(1)
    scope.locator("[data-knowledge-back]").click()
    scope.get_by_role("button", name="Оборона границ", exact=True).click()
    plan = workspace.locator(".knowledge-plan")
    expect(plan).to_contain_text("Стена щитов")
    expect(plan).to_contain_text("Пограничные укрепления")
    expect(plan).to_contain_text("Аванпосты")
    plan.scroll_into_view_if_needed()
    screenshot(page, output, "after", "plan", width)
    submit = plan.get_by_role("button", name="Поставить путь в очередь", exact=True)
    with page.expect_response(lambda response: response.request.method == "POST"
                              and "/api/kingdom/order?" in response.url) as reply:
        submit.click()
    response = reply.value
    assert response.ok, response.text()
    assert response.json()["house"]["progress"]["studies"] == PLAN
    replay = context.request.post(response.url, data=response.request.post_data_json)
    assert replay.ok and replay.json()["house"]["progress"]["studies"] == PLAN
    expect(submit).to_be_disabled()
    expect(plan).to_contain_text("в очереди")
    expect(plan).to_contain_text("Ждёт практики")
    page.reload()
    assert game_state(context, origin, realm)["house"]["progress"]["studies"] == PLAN
    if not workspace.is_visible():
        show_knowledge(page)
    check_full_queue(page, context, origin, realm, workspace)
    choose_tab(workspace, "traditions")
    expect(workspace.get_by_role("heading", name="Совет старейшин", exact=True)).to_be_visible()
    expect(workspace.get_by_role("heading", name="Воинское братство", exact=True)).to_be_visible()
    screenshot(page, output, "after", "traditions", width)
    sticky = workspace.get_by_role("heading", name="Развитие клана").bounding_box()["y"]
    workspace.locator("#development-content").evaluate("node => { node.scrollTop = node.scrollHeight; }")
    assert workspace.locator("#development-content").evaluate("node => node.scrollTop") > 0
    assert workspace.get_by_role("heading", name="Развитие клана").bounding_box()["y"] == sticky
    expect(workspace.get_by_role("button", name="Закрыть развитие")).to_be_in_viewport()
    choose_tab(workspace, "title")
    workspace.locator('[data-development-title="jarl"]').click()
    title = workspace.locator("[data-title-detail]")
    expect(title).to_contain_text("Слава")
    expect(title).to_contain_text("И хотя бы одно из условий ниже.")
    expect(workspace.locator('[data-development-title="highKing"]')).to_be_visible()
    screenshot(page, output, "after", "01-titles", width)
    screenshot(page, output, "after", "03-titles", width)
    choose_tab(workspace, "heroes")
    workspace.locator('[data-development-hero="guard"]').click()
    hero = workspace.locator("[data-hero-detail]")
    expect(hero.get_by_role("button", name="Пригласить · 6 влияния")).to_be_disabled()
    expect(hero).to_contain_text("Нужен титул ярла")
    screenshot(page, output, "after", "04-heroes", width)
    choose_tab(workspace, "saga")
    expect(workspace.locator(".clan-timeline")).to_contain_text("Основана столица")
    screenshot(page, output, "after", "saga", width)


def check_progressed(page, context, origin, realm, workspace, clock, output, width):
    progressed = gain_title_requirements(context, origin, realm, clock)
    assert progressed["house"]["title"] == "chieftain"
    assert progressed["house"]["progress"]["studies"] == PLAN  # Hours and knowledge accrued, but the practice is still missing.
    page.reload()
    if not workspace.is_visible():
        show_knowledge(page)
    choose_tab(workspace, "title")
    workspace.locator('[data-development-title="jarl"]').click()
    workspace.get_by_role("button", name="Принять титул", exact=True).click()
    expect(workspace.locator('[data-development-title="jarl"]')).to_contain_text("Текущий")
    assert game_state(context, origin, realm)["house"]["title"] == "jarl"
    choose_tab(workspace, "traditions")
    workspace.locator('button[data-progress="tradition"][data-kind="elders"]').click()
    expect(workspace.locator("[data-tradition-active]")).to_contain_text("Совет старейшин")
    assert game_state(context, origin, realm)["house"]["progress"]["traditions"]["society"] == "elders"
    choose_tab(workspace, "heroes")
    workspace.locator('[data-development-hero="guard"]').click()
    hero = workspace.locator("[data-hero-detail]")
    with page.expect_response(lambda response: response.request.method == "POST"
                              and "/api/kingdom/order?" in response.url) as reply:
        hero.get_by_role("button", name="Пригласить · 6 влияния").click()
    invite = reply.value
    assert invite.ok, invite.text()
    hero.get_by_label("Поселение", exact=True).select_option(str(progressed["house"]["capital"]))
    hero.get_by_role("button", name="Назначить наместником", exact=True).click()
    expect(hero).to_contain_text(f"Наместник · Мореход-{width}")
    state = game_state(context, origin, realm)
    capital = next(city for city in state["cities"] if city["k"] == state["house"]["capital"])
    assert capital["governor"] == "guard" and state["house"]["heroes"]["guard"]["name"] == "Руна Щитница"
    screenshot(page, output, "after", "hero-assigned", width)
    choose_tab(workspace, "saga")
    deed = workspace.locator(".clan-timeline li").filter(has_text="Руна Щитница")
    expect(deed).to_contain_text("+4 славы")
    deed.get_by_role("button", name="На карте", exact=True).click()
    expect(workspace).to_be_hidden()
    assert map_session(page)["selected"] == progressed["house"]["capital"]


def after_journey(page, context, origin, realm, width, output, clock):
    state = new_player(page, context, origin, realm, width)
    panel = page.locator("#selection")
    panel.locator('[data-view="unit"]').click()
    expect(panel.get_by_role("heading", name="Разведчики", exact=True)).to_be_visible()
    page.locator("#zoom-in").click()
    before = map_session(page)
    assert before["selectedUnit"] and before["mapView"] == "unit"
    workspace = page.locator(WORKSPACE)
    show_knowledge(page)
    if width < 700:
        grip = workspace.get_by_role("button", name="Изменить высоту раздела")
        initial = workspace.bounding_box()["height"]
        grip.tap()
        assert workspace.bounding_box()["height"] != initial
        touch_drag(page, grip, -140)
        assert abs(workspace.bounding_box()["height"] - initial) <= 2
        workspace.get_by_role("button", name="Закрыть развитие").tap()
    else:
        page.keyboard.press("Escape")
    expect(workspace).to_be_hidden()
    assert map_session(page) == before
    expect(panel.get_by_role("heading", name="Разведчики", exact=True)).to_be_visible()
    show_knowledge(page)
    check_knowledge(page, context, origin, realm, workspace, width, output)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    assert workspace.evaluate("node => node.scrollWidth <= node.clientWidth + 1")
    workspace.get_by_role("button", name="Закрыть развитие").click()
    page.locator("#commerce").click()
    panel.get_by_role("button", name="К изучению").click()
    expect(workspace.locator(".knowledge-detail")).to_contain_text("Купеческое дело")
    workspace.get_by_role("button", name="Закрыть развитие").click()
    page.goto(origin + "/#development/commerce?world=" + realm)
    expect(page.locator("#surface .knowledge-detail")).to_contain_text("Купеческое дело")
    page.goto(origin + "/kingdom?mode=shared&world=" + realm)
    expect(page.locator("#map")).to_be_visible()
    check_progressed(page, context, origin, realm, workspace, clock, output, width)
    return {"build": context.request.get(origin + "/api/release").json(),
            "mapEntry": "/kingdom?mode=shared&world=" + realm,
            "hubEntry": "/#development/commerce?world=" + realm,
            "width": width, "world": state["world"]}


def run_after(args):
    evidence = []
    with TemporaryDirectory() as directory:
        root = Path(directory)
        clock = GameClock(root / "clock")
        clock_env = {"NODE_OPTIONS": f"--import={args.server / 'test/fixtures/kingdom-clock.mjs'}",
                     "ASGARD_TEST_CLOCK_FILE": str(clock.path)}
        with patch.dict("os.environ", clock_env), local_servers(args, root) as (origin, crm, credentials):
            with sync_playwright() as playwright, playwright.chromium.launch(executable_path=args.chromium) as browser:
                for width, height in VIEWPORTS:
                    options = viewport_options(width, height)
                    with browser.new_context(**options, ignore_https_errors=True) as staff, browser.new_context(**options) as player:
                        realm = launch_world(staff.new_page(), crm, credentials, f"Новая гавань {width}", args.output, width)
                        page = player.new_page()
                        errors = []
                        page.on("pageerror", lambda error: errors.append(str(error)))
                        proved = after_journey(page, player, origin, realm, width, args.output, clock)
                        assert proved["world"] == realm
                        evidence.append(proved)
                        assert not errors, errors
                        print(f"PASS development {width}×{height}", flush=True)
    (args.output / "after.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    parser.add_argument("--baseline", action="store_true")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    (run_baseline if args.baseline else run_after)(args)
