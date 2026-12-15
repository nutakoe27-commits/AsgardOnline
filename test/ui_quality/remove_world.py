"""Verify CRM deletion against disposable game and CRM servers in desktop and mobile Chromium."""

import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from time import time
from uuid import UUID, uuid4

from playwright.sync_api import expect, sync_playwright

from midgard_public_worlds import launch_world, local_servers


def post(context, host, path, **data):
    response = context.request.post(host + "/api/" + path, headers={"Origin": host}, data=data)
    assert response.ok, response.text()
    return response.json()


def remove(page, realm, title, action, warning, evidence=None):
    expect(page.locator("#title")).to_have_text(title)
    card = page.locator(".world-removal")
    expect(card).to_contain_text(warning)
    start = card.get_by_role("button", name=action)
    start.scroll_into_view_if_needed()
    if evidence:
        page.screenshot(path=evidence / f"system-world-{page.viewport_size['width']}.png")
    start.click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_contain_text(warning)
    apply = dialog.get_by_role("button", name=action)
    name = dialog.get_by_role("textbox")
    expect(apply).to_be_disabled()
    name.fill(title.lower())
    expect(apply).to_be_disabled()
    name.fill(title)
    expect(apply).to_be_enabled()
    dialog.get_by_role("button", name="Назад").click()
    start.click()
    expect(name).to_have_value("")
    expect(apply).to_be_disabled()
    name.fill(title)
    expect(apply).to_be_enabled()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth")
    if evidence:
        page.screenshot(path=evidence / f"remove-confirm-{page.viewport_size['width']}.png")
    with page.expect_response("**/api/lifecycle") as request:
        apply.click()
    response = request.value
    assert response.ok, response.text()
    payload = response.request.post_data_json
    assert UUID(payload.pop("request")).version == 4
    assert payload == dict(world=realm, season=1, type="removeWorld", before=title, confirmed=True)
    expect(page.get_by_role("heading", name="Публичные миры")).to_be_visible()
    expect(page.locator(f'a[href="#world/{realm}"]')).to_have_count(0)


def check(browser, args, width, height):
    with (
        TemporaryDirectory() as temporary,
        local_servers(args, Path(temporary)) as (origin, crm, credentials),
        browser.new_context(ignore_https_errors=True, viewport=dict(width=width, height=height),
                            locale="ru-RU", timezone_id="Europe/Moscow", is_mobile=width < 700,
                            has_touch=width < 700) as owner,
        browser.new_context(ignore_https_errors=True) as viewer,
        browser.new_context(viewport=dict(width=width, height=height), is_mobile=width < 700,
                            has_touch=width < 700) as first,
        browser.new_context() as second,
    ):
        errors = []
        page = owner.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        managed = "Северная гавань"
        manual_id = launch_world(page, crm, credentials, managed, args.output, width)
        reader = dict(login="observer", password=str(uuid4()))
        post(owner, crm, "staff", role="viewer", **reader)
        post(viewer, crm, "login", **reader)
        observer = viewer.new_page()
        observer.goto(crm + "/#world/kingdom-midgard")
        expect(observer.get_by_role("heading", name="Участники сезона")).to_be_visible()
        expect(observer.get_by_role("button", name="Удалить мир")).to_have_count(0)

        for context, clan in ((first, "Вестник"), (second, "Охотник")):
            post(context, origin, "account/register", name=clan, password=str(uuid4()))
        post(first, origin, "kingdom/session?world=kingdom-midgard")
        upcoming = "Дальний берег"
        scheduled = post(owner, crm, "worlds", title=upcoming, startsAt=int(time() * 1000) + 86400000,
                         request=str(uuid4()))["id"]
        private = "Пристань"
        room = post(first, origin, "lobby/create", title=private, hours=2, configured=True)
        post(second, origin, "lobby/join", invite=room["invite"])
        for context in (first, second):
            post(context, origin, "lobby/ready", id=room["id"], ready=True)
        post(first, origin, "lobby/start", id=room["id"])
        post(first, origin, "lobby/create", title="Сбор команды", hours=2, configured=True)

        remove(page, manual_id, managed, "Удалить мир", "Завершённые сезоны и их саги сохранятся")
        page.locator(f'a[href="#world/{scheduled}"]').click()
        expect(page.get_by_text("Ожидает открытия", exact=True)).to_be_visible()
        remove(page, scheduled, upcoming, "Удалить мир", "записи на высадку")
        page.locator('a[href="#world/kingdom-midgard"]').click()
        expect(page.get_by_text("Вестник", exact=True)).to_be_visible()
        player = first.new_page()
        player.on("pageerror", lambda error: errors.append(str(error)))
        player.goto(origin + "/kingdom?mode=shared&world=kingdom-midgard")
        expect(player.locator("#resources button").first).to_be_visible(timeout=12000)
        remove(page, "kingdom-midgard", "Мидгард", "Удалить мир", "системный мир", args.output)
        expect(player.locator("#world-unavailable")).to_be_visible(timeout=15000)
        expect(player.get_by_role("dialog")).to_contain_text("Мир удалён")
        player.reload()
        expect(player.locator("#world-unavailable")).to_be_visible()
        player.get_by_role("link", name="К списку миров").click()
        expect(player.get_by_text("Северный поход", exact=True).first).to_be_visible()
        catalogue = first.request.get(origin + "/api/lobby-world/catalogue").json()
        worlds = {world["id"] for world in catalogue["worlds"]}
        assert "kingdom-north" in worlds and not {manual_id, scheduled, "kingdom-midgard"} & worlds
        page.get_by_role("link", name=private, exact=True).click()
        remove(page, room["id"], private, "Удалить матч", "результаты матча")
        page.get_by_role("button", name="Удалить лобби").click()
        expect(page.get_by_role("dialog").get_by_role("textbox")).to_have_count(0)
        page.get_by_role("dialog").get_by_role("button", name="Удалить игру").click()
        expect(page.get_by_text("Сбор команды", exact=True)).to_have_count(0)
        expect(page.get_by_text("Лобби появятся здесь", exact=False)).to_be_visible()
        assert not errors, errors
        print(f"PASS {width}×{height} — owner, viewer, exact title, managed, scheduled, system, match and lobby")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    options = parser.parse_args()
    options.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw, pw.chromium.launch(executable_path=options.chromium) as browser:
        for size in [(1440, 900), (390, 844)]:
            check(browser, options, *size)
