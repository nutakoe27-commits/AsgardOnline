"""Play the rebuilt main loop in an offline training file and a local server."""

import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import math
import os
import re
import sqlite3
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def tile_offset(page, zoom, dx, dy):
    # Derive the target independently in odd-row atlas coordinates. The renderer
    # only provides its elevation-aware projection, never the expected result.
    canvas = page.locator("#map")
    return canvas.evaluate("""(el,[zoom,dx,dy])=>{
      if (el.projectHex && el.centerHex) {
        const c=el.centerHex(), row=Math.floor(c/1024);
        const y=row+dy, x=Math.round(c%1024+(row&1)*.5+dx-(y&1)*.5);
        const k=y*1024+x, [u,v]=el.projectHex(k);
        return {x:u,y:v,k};
      }
      return {x:el.clientWidth/2+dx*Math.sqrt(3)*zoom,y:el.clientHeight/2+dy*1.5*zoom,k:null}
    }""", [zoom,dx,dy])


def choose_offset(page, zoom, dx, dy):
    pt = tile_offset(page, zoom, dx, dy)
    page.locator("#map").click(position={"x":pt["x"], "y":pt["y"]})
    return pt["k"]


def open_army(page):
    page.locator("#army-nav").click()
    page.get_by_role("button", name="Без приказов").click()
    page.get_by_role("button", name="К дружине").first.click()

HOUR = 60_000
PULSE = 5_000

def offline_journey(page, path, width, zoom):
    start = datetime(2026, 12, 10, 12, 0, tzinfo=timezone.utc)
    page.clock.install(time=start)
    page.goto(path.as_uri())
    expect(page.get_by_role("heading", name="Храфнхейм")).to_be_visible()
    page.locator("#practice-action").click()
    expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
    page.get_by_role("button", name="Строительство", exact=True).click()
    page.get_by_role("button", name="Железная шахта").click()
    expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
    page.clock.fast_forward(3 * HOUR)
    expect(page.get_by_role("heading", name="Железная шахта")).to_be_visible()
    page.locator("#resources [data-material=iron]").click()
    expect(page.locator("#selection dd").nth(1)).to_have_text("5")
    page.reload()
    open_army(page)
    page.get_by_role("button", name="Добавить", exact=True).click()
    page.get_by_role("button", name="Ждать", exact=True).click()
    expect(page.locator(".unit-queue li")).to_have_count(1)
    page.get_by_role("button", name="Удалить приказ 1").click()
    expect(page.locator(".unit-queue li")).to_have_count(0)
    for _ in range(3):
        page.get_by_role("button", name="Движение", exact=True).click()
        target = choose_offset(page, zoom, 1, 0)
        expect(page.locator("#route-preview")).to_contain_text("около")
        page.get_by_role("button", name="Отправить", exact=True).click()
        expect(page.locator(".unit-queue li")).to_have_count(1)
        order = page.evaluate("""() => Object.values(JSON.parse(localStorage['asgard.kingdom.training.1']).companies)
                               .find(c=>c.house==='raven').orders[0]""")
        assert order['k']==target, (order, target)
        page.clock.fast_forward(PULSE)
    choose_offset(page, zoom, 0.5, -1)
    expect(page.get_by_role("heading", name="Прогноз боя · Налётчики")).to_be_visible()
    page.get_by_role("button", name="Подтвердить атаку").click()
    page.clock.fast_forward(PULSE)
    page.locator("#events").click()
    expect(page.locator("#journal").get_by_text("Потери в бою:", exact=False)).to_be_visible()
    page.get_by_role("button", name="Закрыть", exact=True).click()
    page.clock.fast_forward(4 * HOUR)
    if width < 600:
        # Atlas keeps every section in the header even on a narrow screen.
        expect(page.locator(".kingdom-bar #development")).to_be_visible()
    page.locator("#development").click()
    page.locator('[data-knowledge-goal="treaties"]:not([data-plan])').click()
    page.locator('[data-knowledge-node="logistics"]').click()
    page.locator("[data-progress=learn][data-kind=logistics]").click()
    expect(page.locator(".knowledge-detail .knowledge-status")).to_contain_text("Изучено")
    page.get_by_role("button", name="Закрыть развитие").click()
    page.locator("#capital").click()
    page.locator('[data-city-category="trade"]').click()
    page.locator('[data-order="build"][data-kind="market"]').click()
    page.clock.fast_forward(3 * HOUR)
    page.locator("#commerce").click()
    page.get_by_role("button", name="Рынок", exact=True).click()
    page.locator('[data-commerce-tab="market"]').click()
    page.get_by_role("button", name="Купить", exact=True).click()
    expect(page.get_by_role("heading", name="Последние цены за единицу")).to_be_visible()
    expect(page.get_by_text("На рынке пока нет предложений.")).to_be_visible()
    page.get_by_role("button", name="Вернуться на карту", exact=True).click()
    # On return the city is restored, including a full-height phone sheet.
    expect(page.get_by_role("button", name="Приоритет", exact=True)).to_be_visible()
    page.get_by_role("button", name="Приоритет", exact=True).click()
    page.get_by_label("Назначать свободных работников").check()
    page.get_by_role("button", name="Сохранить приоритет").click()
    expect(page.get_by_label("Назначать свободных работников")).to_be_checked()
    page.clock.fast_forward(60 * HOUR)
    expect(page.get_by_role("heading", name="Итоги сезона")).to_be_visible()
    expect(page.get_by_text("Изучено: Купеческое дело", exact=False)).to_be_visible()
    expect(page.get_by_text("Первая поставка с домом", exact=False)).to_be_visible()


def shared_journey(page, context, origin, name, zoom):
    registered = context.request.post(origin + "/api/account/register",
                                      data={"name": name, "password": "test-asgard-local-only"})
    assert registered.ok, registered.text()
    page.goto(origin + "/#worlds/open")
    page.get_by_role("link", name="Условия высадки", exact=True).click()
    page.locator('#surface a[href$="world=kingdom-midgard"].primary').click()
    expect(page.get_by_role("heading", name=name)).to_be_visible()
    choose_offset(page, zoom, 1, 0)
    expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
    page.get_by_role("button", name="Строительство", exact=True).click()
    page.get_by_role("button", name="Железная шахта").click()
    expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.reload()
    expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.goto(origin + "/#sagas/chronicle")
    expect(page.get_by_role("heading", name="Завершённые сезоны")).to_be_visible()


@contextmanager
def shared_server(args, data, clock=None):
    env = {**os.environ, "ASGARD_DATA": str(data), "HOST": "127.0.0.1", "PORT": "0"}
    argv = [args.node]
    if clock:
        env["ASGARD_TEST_CLOCK_FILE"] = str(clock)
        argv.extend(["--import", "./test/fixtures/kingdom-clock.mjs"])
    server = subprocess.Popen([*argv, "server.mjs"], cwd=args.server, env=env, stdout=subprocess.PIPE, text=True)
    try:
        line = server.stdout.readline().strip()
        assert " on port " in line, line
        yield "http://127.0.0.1:" + line.rsplit(" ", 1)[-1]
    finally:
        server.terminate()
        server.wait(timeout=10)


def shared_atlas(args, browser):
    """Capture a developed atlas district served through a genuine shared session."""
    with tempfile.TemporaryDirectory() as path:
        directory = Path(path)
        data = directory / "data"
        data.mkdir()
        clock = directory / "clock"
        now = int(datetime.now(timezone.utc).timestamp() * 1000)
        clock.write_text(str(now))
        with shared_server(args, data, clock) as origin, browser.new_context() as context:
            response = context.request.post(origin + "/api/account/register",
                                            data={"name": "Картограф", "password": "test-asgard-local-only"})
            assert response.ok, response.text()
            response = context.request.post(origin + "/api/kingdom/session", data={})
            assert response.ok, response.text()
            actor = response.json()["house"]["id"]
        world = subprocess.check_output([args.node, "test/fixtures/kingdom-atlas.mjs", actor], cwd=args.server, text=True)
        state = json.loads(world)
        started = now - state["tick"] * 3_600_000 - 20_000
        with sqlite3.connect(data / "world.sqlite") as db:
            sequence = db.execute("SELECT COALESCE(MAX(sequence), 0) FROM kingdom_journal").fetchone()[0]
            db.execute("UPDATE kingdom_checkpoint SET started=?, state=?, sequence=? WHERE id=1", (started, world, sequence))
        with shared_server(args, data, clock) as origin:
            for width, height in ((1320, 735), (390, 844)):
                with browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 700,
                                         is_mobile=width < 700, locale="ru-RU", reduced_motion="reduce") as context:
                    response = context.request.post(origin + "/api/account/login",
                                                    data={"name": "Картограф", "password": "test-asgard-local-only"})
                    assert response.ok, response.text()
                    context.add_init_script("localStorage.setItem('asgard.kingdom.hide-guide', '1');")
                    page = context.new_page()
                    errors = []
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    page.goto(origin + "/kingdom?mode=shared")
                    page.locator("#army-nav").click()
                    page.get_by_role("button", name="К дружине", exact=True).first.click()
                    expect(page.get_by_role("heading", name="Дружина Северного ворона")).to_be_visible()
                    expect(page.locator(".unit-queue li")).to_have_count(3)
                    expect(page.locator(".queue-time [data-eta]").first).to_have_text(re.compile(r"19:(3[7-9]|40)"))
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
                    if width < 700:
                        for item in page.locator(".kingdom-utilities button").all():
                            target = item.bounding_box()
                            assert target["width"] >= 44 and target["height"] >= 44, target
                    page.wait_for_load_state("networkidle")
                    page.screenshot(path=args.output / f"atlas-{width}.png", animations="disabled")
                    if width < 700:
                        page.get_by_role("button", name="Изменить высоту карточки", exact=True).click()
                        page.screenshot(path=args.output / f"queue-{width}.png", animations="disabled")
                    else:
                        page.locator("#layer [data-layer=resources]").click()
                        expect(page.locator("#layer [data-layer=resources]")).to_have_attribute("aria-pressed", "true")
                        page.screenshot(path=args.output / f"resources-{width}.png", animations="disabled")
                    assert not errors, errors
                    print("atlas shared chromium", width, height, "OK", flush=True)


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        if args.atlas:
            with pw.chromium.launch(executable_path=args.chromium) as browser:
                shared_atlas(args, browser)
            return
        with tempfile.TemporaryDirectory() as data, shared_server(args, data) as origin:
            for name in ("chromium", "webkit"):
                browser = getattr(pw, name).launch(executable_path=args.chromium if name == "chromium" else None)
                for width, height, zoom in ((1440, 900, 35), (390, 844, 31)):
                    for mode in ("offline", "shared"):
                        with browser.new_context(viewport={"width": width, "height": height}, locale="ru-RU",
                                                 has_touch=width < 600, is_mobile=width < 600,
                                                 offline=mode == "offline", reduced_motion="reduce") as context:
                            page = context.new_page()
                            errors = []
                            context.add_init_script("""try {
                              localStorage.setItem('asgard.sound.1', JSON.stringify({music: 0, effects: 0}));
                            } catch {}""")
                            page.on("pageerror", lambda error: errors.append(str(error)))
                            page.on("requestfailed", lambda req: errors.append((req.url[:120], req.failure))
                                    if not re.search(r"aborted|cancelled", req.failure or "", re.I) else None)
                            if mode == "offline":
                                offline_journey(page, args.html.resolve(), width, zoom)
                            else:
                                shared_journey(page, context, origin, f"Дружина-{name}-{width}", zoom)
                            assert not errors, errors
                            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
                            page.screenshot(path=args.output / f"{mode}-{name}-{width}.png", animations="disabled")
                            print(mode, name, width, height, "OK", flush=True)
                browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    parser.add_argument("--atlas", action="store_true", help="capture the expanded shared-world UI")
    run(parser.parse_args())
