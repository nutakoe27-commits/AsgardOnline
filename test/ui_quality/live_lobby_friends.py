"""Verify two real browser sessions configuring, starting and finishing a match."""

import argparse
from datetime import datetime, timezone
from pathlib import Path
import re
from tempfile import TemporaryDirectory

from kingdom import shared_server
from playwright.sync_api import expect, sync_playwright


PASSWORD = "test-asgard-local-only"
HOUR = 3_600_000


def register(page, origin, name):
    page.goto(origin + "/lobby#account/register")
    page.get_by_label("Имя игрока").fill(name)
    page.get_by_label("Пароль").fill(PASSWORD)
    page.get_by_role("button", name="Создать аккаунт").click()
    expect(page.locator("#account-chip")).to_contain_text(name)


def api(context, origin, path):
    response = context.request.get(origin + "/api/" + path)
    assert response.ok, response.text()
    return response.json()


def configure(page, origin):
    page.goto(origin + "/lobby#friends/create")
    page.get_by_label("Название матча").fill("Горный рубеж")
    page.get_by_label("Тип карты").select_option("valleys")
    page.get_by_label("Размер карты").select_option("small")
    page.get_by_label("Участники").select_option("2")
    page.get_by_label("Лимит времени").select_option("1")
    page.get_by_label("Скорость экономики").select_option("5")
    page.get_by_label("Скорость передвижения").select_option("15")
    page.get_by_label("Дипломатия", exact=True).select_option("open")
    page.get_by_label("Мифология").select_option("false")
    page.get_by_label("Случайные события").select_option("off")
    page.get_by_role("button", name="Создать лобби").click()
    expect(page.locator("#notice")).to_contain_text("Для победы контролем проливов")
    page.get_by_label("Условие победы").select_option("fame")
    page.get_by_role("button", name="Сохранить набор правил").click()
    expect(page.get_by_role("heading", exact=True, name="Горный рубеж")).to_be_visible()
    page.get_by_role("link", name="Использовать").click()
    expect(page.get_by_label("Скорость передвижения")).to_have_value("15")
    expect(page.get_by_label("Название матча")).to_have_value("Горный рубеж")
    page.get_by_role("button", name="Создать лобби").click()
    expect(page.get_by_role("heading", exact=True, name="Горный рубеж")).to_be_visible()
    expect(page.get_by_role("button", name="Начать матч")).to_be_disabled()
    return page.get_by_label("Код приглашения").input_value(), page.url.split("#friends/room-")[1]


def journey(browser, origin, clock, output, width, height):
    profile = {"viewport": {"width": width, "height": height}, "has_touch": width < 600, "is_mobile": width < 600, "locale": "ru-RU"}
    with browser.new_context(**profile) as host, browser.new_context(**profile) as guest:
        page = host.new_page()
        friend = guest.new_page()
        errors = []
        for item in (page, friend):
            item.set_default_timeout(10_000)
            item.on("pageerror", lambda error: errors.append(str(error)))
        register(page, origin, "Свен" + str(width))
        invite_code, match = configure(page, origin)
        invitation = "/?invite=" if width > 600 else "/lobby#friends/invite?invite="
        friend.goto(origin + invitation + invite_code)
        friend.locator("#surface").get_by_role("link", name="Войти", exact=True).click()
        friend.locator("#surface").get_by_role("link", name="Создать аккаунт").click()
        friend.get_by_label("Имя игрока").fill("Ивар" + str(width))
        friend.get_by_label("Пароль").fill(PASSWORD)
        friend.get_by_role("button", name="Создать аккаунт").click()
        expect(friend.get_by_label("Код приглашения")).to_have_value(invite_code)
        assert all(room["id"] != match for room in api(guest, origin, "lobby/rooms")["open"])
        private_reply = guest.request.get(origin + "/api/lobby/room?id=" + match)
        assert private_reply.status == 404

        friend.goto(origin + "/lobby#friends/invite?invite=" + invite_code)
        expect(friend.get_by_label("Код приглашения")).to_have_value(invite_code)
        friend.get_by_role("button", name="Войти в лобби").click()
        expect(friend.get_by_role("heading", exact=True, name="Горный рубеж")).to_be_visible()
        expect(friend.get_by_role("row", name="Свен" + str(width), exact=False)).to_be_visible()
        friend.get_by_role("button", exact=True, name="Я готов").click()
        expect(friend.get_by_role("button", name="Снять готовность")).to_be_visible()
        page.get_by_role("button", exact=True, name="Я готов").click()
        expect(page.get_by_role("button", name="Начать матч")).to_be_enabled()
        page.screenshot(path=output / f"friends-room-{width}.png", animations="disabled")
        page.get_by_role("button", name="Начать матч").click()
        page.get_by_role("link", name="К карте матча").click()
        friend.get_by_role("link", name="К карте матча").click()
        selection = page.get_by_role("complementary", name="Выбранный объект")
        expect(selection.get_by_role("heading", name="Свен" + str(width))).to_be_visible()
        expect(friend.get_by_role("complementary").get_by_role("heading", name="Ивар" + str(width))).to_be_visible()
        assert "world=" + match in page.url

        a = api(host, origin, "kingdom/state?world=" + match)
        b = api(guest, origin, "kingdom/state?world=" + match)
        assert a["match"]["radius"] == 14 and a["rules"]["mapType"] == "valleys"
        assert a["house"]["capital"] != b["house"]["capital"]
        assert a["pulseMilliseconds"] == 20_000 and a["step"] == 12 * 60_000
        assert a["end"] - a["started"] == HOUR
        page.goto(origin + "/kingdom?mode=shared&world=" + match + "&pane=pantheon")
        pantheon = page.get_by_role("complementary", name="Пантеон")
        expect(pantheon).to_contain_text("Мифология выключена правилами матча.")

        next_time = clock.with_suffix(".next")
        next_time.write_text(str(a["end"]))
        next_time.replace(clock)
        final = api(host, origin, "kingdom/state?world=" + match)
        assert final["finished"] and final["result"]["match"]["mode"] == "fame"
        page.goto(origin + "/lobby#friends/room-" + match)
        expect(page.get_by_text("Завершён", exact=False)).to_be_visible()
        page.get_by_role("link", name="Открыть итоги матча").click()
        development = page.get_by_role("region", name="Развитие клана")
        expect(development.get_by_role("heading", name="Итоги матча")).to_be_visible()
        expect(development.get_by_text("Первое место разделили", exact=False)).to_be_visible()
        page.screenshot(path=output / f"friends-results-{width}.png", animations="disabled")
        assert re.search(r"pane=saga", page.url)

        page.goto(origin + "/lobby#friends/presets")
        page.get_by_role("link", name="Использовать").click()
        public_title = "Открытый рубеж " + str(width)
        page.get_by_label("Название матча").fill(public_title)
        page.get_by_label("Видимость лобби").select_option("public")
        page.get_by_role("button", name="Создать лобби").click()
        expect(page.get_by_role("heading", exact=True, name=public_title)).to_be_visible()
        friend.goto(origin + "/lobby#friends/lobbies")
        preview = friend.get_by_role("row", name=public_title, exact=False)
        room_id = preview.get_by_role("link", name="Открыть лобби").get_attribute("href").split("room-")[1]
        guest.clear_cookies()
        friend.goto(origin + "/?room=" + room_id)
        friend.locator("#account-chip").click()
        friend.get_by_label("Имя игрока").fill("Ивар" + str(width))
        friend.get_by_label("Пароль").fill(PASSWORD)
        friend.get_by_role("button", name="Войти", exact=True).click()
        expect(friend.get_by_role("heading", exact=True, name=public_title)).to_be_visible()
        expect(friend.get_by_label("Код приглашения")).to_have_count(0)
        friend.get_by_role("button", name="Присоединиться").click()
        expect(friend.get_by_role("row", name="Ивар" + str(width), exact=False)).to_be_visible()
        assert not errors, errors


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as temporary, sync_playwright() as runtime:
        root = Path(temporary)
        clock = root / "clock"
        clock.write_text(str(int(datetime(2026, 12, 12, tzinfo=timezone.utc).timestamp() * 1000)))
        with shared_server(args, root / "data", clock) as origin, runtime.chromium.launch(executable_path=args.chromium) as browser:
            for width, height in ((1440, 900), (390, 844)):
                journey(browser, origin, clock, args.output, width, height)
                print(f"friends match {width}×{height} OK", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--chromium")
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--node", default="node")
    run(parser.parse_args())
