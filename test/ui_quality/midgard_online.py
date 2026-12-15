"""Exercise player presence in the real lobby, Midgard map and CRM on a disposable database."""

import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright
from midgard_public_worlds import local_servers


def check(browser, args, width, height):
    with (
        TemporaryDirectory() as temporary,
        local_servers(args, Path(temporary)) as (origin, crm, credentials),
        browser.new_context(ignore_https_errors=True, viewport=dict(width=width, height=height)) as owner,
        browser.new_context(viewport=dict(width=width, height=height), is_mobile=width < 700,
                            has_touch=width < 700) as player,
    ):
        errors = []
        admin = owner.new_page()
        admin.on("pageerror", lambda error: errors.append(str(error)))
        admin.clock.install()
        admin.goto(crm + "/#world/kingdom-midgard")
        admin.get_by_label("Имя сотрудника").fill(credentials["login"])
        admin.get_by_label("Пароль").fill(credentials["password"])
        admin.get_by_role("button", name="Войти", exact=True).click()
        online = admin.locator('[data-online-world="kingdom-midgard"]')
        expect(online).to_have_text("0")
        admin.locator("#search input").fill("Фьорд")
        p = player.new_page()
        p.set_default_timeout(10000)
        p.on("pageerror", lambda error: errors.append(str(error)))

        def report():
            return owner.request.get(crm + "/api/overview").json()

        def visit(area):
            return p.expect_response(lambda r: r.url.endswith("/api/visit") and
                                     r.request.post_data_json["area"] == area and r.status == 204, timeout=10000)

        with visit("hall"):
            p.goto(origin + "/#account/register")
        assert report()["online"] == {"browsers": 1, "players": 0}
        p.locator("input[name=name]").fill("Фьорд")
        p.locator("input[name=password]").fill(str(uuid4()))
        with visit("hall"):
            p.locator(".account-auth form button.primary").click()
        assert report()["online"] == {"browsers": 1, "players": 1}
        with visit("kingdom-midgard"):
            p.goto(origin + "/kingdom?mode=shared")
        assert report()["areas"] == [{"area": "kingdom-midgard", "browsers": 1, "players": 1}]
        admin.clock.fast_forward(46000)
        expect(online).to_have_text("1")
        expect(admin.locator("#search input")).to_have_value("Фьорд")
        admin.reload()
        expect(online).to_have_text("1")
        admin.screenshot(path=args.output / f"online-{width}.png", full_page=True)
        admin.get_by_role("link", name="Все миры").click()
        expect(online).to_have_text("1")
        with visit("kingdom-midgard"):
            p.goto(origin + "/#realm/overview?world=kingdom-midgard")
        with visit("hall"):
            p.evaluate("location.hash = 'continue'")
        admin.clock.fast_forward(46000)
        expect(online).to_have_text("0")
        with visit("training"):
            p.goto(origin + "/kingdom")
        assert report()["areas"] == [{"area": "training", "browsers": 1, "players": 1}]
        assert not errors, errors
        print(f"PASS {width} — guest, registration, Midgard, CRM refresh, world list, realm, lobby, training")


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
