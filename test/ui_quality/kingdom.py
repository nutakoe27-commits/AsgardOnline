"""Play the rebuilt main loop in an offline training file and a local server."""

import argparse
import math
import os
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def choose_offset(page, zoom, dx, dy):
    canvas = page.locator("#map")
    bounds = canvas.bounding_box()
    canvas.click(position={
        "x": bounds["width"] / 2 + dx * math.sqrt(3) * zoom,
        "y": bounds["height"] / 2 + dy * 1.5 * zoom,
    })


def open_army(page):
    page.locator("#army-nav").click()
    page.get_by_role("button", name="Без приказов").click()
    page.get_by_role("button", name="К дружине").first.click()


def offline_journey(page, path, width, zoom):
    page.goto(path.as_uri())
    expect(page.get_by_role("heading", name="Храфнхейм")).to_be_visible()
    page.locator("#practice-action").click()
    expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
    page.get_by_role("button", name="Строительство", exact=True).click()
    page.get_by_role("button", name="Железная шахта").click()
    expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
    for _ in range(3):
        page.locator("#advance").click()
    expect(page.get_by_role("heading", name="Железная шахта")).to_be_visible()
    page.locator("#resources [data-material=iron]").click()
    expect(page.locator("#selection dd").nth(1)).to_have_text("5")
    page.reload()
    open_army(page)
    for _ in range(3):
        page.get_by_role("button", name="Движение", exact=True).click()
        choose_offset(page, zoom, 1, 0)
        expect(page.get_by_role("heading", name="В очереди")).to_be_visible()
        page.locator("#advance").click()
    choose_offset(page, zoom, 0.5, -1)
    expect(page.get_by_role("heading", name="Прогноз боя · Налётчики")).to_be_visible()
    page.get_by_role("button", name="Подтвердить атаку").click()
    page.locator("#advance").click()
    page.locator("#events").click()
    expect(page.get_by_text("Потери в бою:", exact=False)).to_be_visible()
    page.get_by_role("button", name="Закрыть", exact=True).click()
    if width < 600:
        page.locator("#more-nav").click()
    page.locator("#development").click()
    page.locator("[data-progress=learn][data-kind=logistics]").click()
    expect(page.get_by_text("Уже изучено.")).to_be_visible()
    page.locator("#capital").click()
    page.get_by_role("button", name="Рынок", exact=False).click()
    for _ in range(3):
        page.locator("#advance").click()
    page.locator("#commerce").click()
    page.get_by_role("button", name="Купить", exact=True).click()
    expect(page.get_by_role("heading", name="Последние цены за единицу")).to_be_visible()
    expect(page.get_by_text("На рынке пока нет предложений.")).to_be_visible()
    page.locator("#capital").click()
    page.get_by_role("button", name="Приоритет", exact=True).click()
    page.get_by_label("Назначать свободных работников").check()
    page.get_by_role("button", name="Сохранить приоритет").click()
    expect(page.get_by_label("Назначать свободных работников")).to_be_checked()
    while page.locator("#advance").is_enabled():
        page.locator("#advance").click()
    expect(page.get_by_role("heading", name="Итоги сезона")).to_be_visible()
    expect(page.get_by_text("Изучено: Купеческое дело", exact=False)).to_be_visible()
    expect(page.get_by_text("Первая поставка с домом", exact=False)).to_be_visible()


def shared_journey(page, context, origin, name, zoom):
    registered = context.request.post(origin + "/api/account/register",
                                      data={"name": name, "password": "test-asgard-local-only"})
    assert registered.ok, registered.text()
    page.goto(origin + "/#home")
    page.wait_for_load_state("networkidle")
    page.get_by_role("link", name="В Мидгард").click()
    expect(page.get_by_role("heading", name=name)).to_be_visible()
    choose_offset(page, zoom, 1, 0)
    expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
    page.get_by_role("button", name="Строительство", exact=True).click()
    page.get_by_role("button", name="Железная шахта").click()
    expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.reload()
    choose_offset(page, zoom, 1, 0)
    expect(page.get_by_text("В очереди · Железная шахта")).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.goto(origin + "/#profile")
    expect(page.get_by_role("heading", name="Саги Мидгарда")).to_be_visible()


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as data, sync_playwright() as pw:
        server = subprocess.Popen([args.node, "server.mjs"], cwd=args.server, env={
            **os.environ, "ASGARD_DATA": data, "HOST": "127.0.0.1", "PORT": "0",
        }, stdout=subprocess.PIPE, text=True)
        try:
            line = server.stdout.readline().strip()
            assert " on port " in line, line
            origin = "http://127.0.0.1:" + line.rsplit(" ", 1)[-1]
            for name in ("chromium", "webkit"):
                browser = getattr(pw, name).launch(executable_path=args.chromium if name == "chromium" else None)
                for width, height, zoom in ((1440, 900, 48), (390, 844, 31)):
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
                            page.on("requestfailed", lambda req: errors.append((req.url[:120], req.failure)))
                            if mode == "offline":
                                offline_journey(page, args.html.resolve(), width, zoom)
                            else:
                                shared_journey(page, context, origin, f"Дружина-{name}-{width}", zoom)
                            assert not errors, errors
                            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
                            page.screenshot(path=args.output / f"{mode}-{name}-{width}.png", animations="disabled")
                            print(mode, name, width, height, "OK", flush=True)
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    run(parser.parse_args())
