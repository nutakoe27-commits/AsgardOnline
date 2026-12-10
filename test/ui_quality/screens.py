"""Capture player-facing views and check their layout, contrast and browser errors."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import Error as BrowserError
from playwright.sync_api import expect, sync_playwright

SIZES = {
    "pc": (1440, 900),
    "laptop": (1280, 720),
    "phone": (390, 844),
    "narrow": (360, 740),
    "landscape": (844, 390),
}
EXPECTED = {
    "home",
    "worlds",
    "hall-honour",
    "hall-profile",
    "hall-boosters",
    "hall-settings",
    "friends",
    "archive",
    "map",
    "council",
    "empire",
    "army",
    "governor",
    "governors",
    "science",
    "policy",
    "faith",
    "diplomacy",
    "trade",
    "ranking",
    "settings",
    "book",
    "city",
    "build",
    "recruit",
    "project",
    "guide",
    "chronicles",
    "saga",
    "siege",
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("origin")
parser.add_argument("directory", type=Path)
parser.add_argument("size", choices=SIZES)
parser.add_argument("--executable")
args = parser.parse_args()
out, key = args.directory, args.size
root = args.origin.rstrip("/")
out.mkdir(parents=True, exist_ok=True)
width, height = SIZES[key]
mobile = key in {"phone", "narrow", "landscape"}
failures = []
screens = []
errors = []
http_errors = []
audit = {}
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=args.executable)
    context = browser.new_context(
        viewport={"width": width, "height": height},
        locale="ru-RU",
        timezone_id="Europe/Moscow",
        is_mobile=mobile,
        has_touch=mobile,
        reduced_motion="reduce",
    )
    page = context.new_page()
    page.set_default_timeout(7000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "response",
        lambda res: (
            http_errors.append([res.status, res.url]) if res.status >= 400 else None
        ),
    )

    def click(control):
        control.tap() if mobile else control.click()

    def visit(path):
        page.goto(root + path)
        page.wait_for_load_state("load")
        page.wait_for_timeout(120)

    def shot(name):
        page.mouse.move(1, 1)
        page.wait_for_timeout(550 if mobile else 90)
        body = page.evaluate(
            """() => [document.documentElement.clientWidth,document.documentElement.scrollWidth, getComputedStyle(document.documentElement).getPropertyValue('--ui-deep').trim()]"""
        )
        assert body[1] <= body[0] + 1, body
        assert body[2], body
        audit[name] = page.evaluate((Path(__file__).parent / "contrast.js").read_text())
        page.screenshot(path=str(out / f"{key}-{name}.png"), animations="disabled")
        screens.append(name)
        print(key, name, flush=True)

    def capture_route(name, route):
        try:
            route()
        except (AssertionError, BrowserError) as e:
            failures.append([name, str(e)])
            print("FAIL", name, str(e)[:600], flush=True)

    def hall():
        visit("/#home")
        expect(page.locator("#sections")).to_be_visible()
        shot("home")
        click(page.locator('#sections a[href="/#worlds"]'))
        expect(page.locator("#content .card").first).to_be_visible()
        shot("worlds")
        for route in ["honour", "profile", "boosters", "settings"]:
            click(page.locator('#hall-sections a[href="/#' + route + '"]'))
            expect(page.locator("#hall-sections a[aria-current]")).to_have_attribute(
                "href", "/#" + route
            )
            shot("hall-" + route)
        visit("/#friends")
        expect(page.locator("#page-title")).to_contain_text("друзьями")
        shot("friends")
        visit("/#archive")
        expect(page.locator("#page-title")).to_contain_text("Архив")
        shot("archive")

    def train():
        visit("/?training=realm")
        page.locator("#projects-toggle:enabled").wait_for()

    def open_map(name):
        click(page.locator("#" + name))
        expect(page.locator("dialog[open]")).to_be_visible()

    def switch(view):
        if page.locator("#council-section").is_visible():
            page.locator("#council-section").select_option(view)
        else:
            click(page.locator('#council-nav button[data-act="' + view + '"]'))
        expect(page.locator("#sheet")).to_have_attribute("data-view", view)

    def council():
        train()
        shot("map")
        open_map("menu")
        shot("council")
        click(page.locator("#close"))
        open_map("empire")
        shot("empire")
        click(page.locator(".empire-totals button").filter(has_text="Войска"))
        expect(page.locator(".overview-report")).to_contain_text("Воин")
        shot("army")
        for view in [
            "governors",
            "science",
            "policy",
            "faith",
            "ranking",
            "settings",
            "book",
        ]:
            switch(view)
            if view == "faith":
                if page.locator("#pantheon-select").is_visible():
                    page.locator("#pantheon-select").select_option(index=1)
                else:
                    click(page.locator(".pantheon-list button").first)
                expect(page.locator(".belief-detail")).to_be_visible()
            if view == "governors":
                click(
                    page.locator(".city-record").first.get_by_role(
                        "button", name="Наместник"
                    )
                )
                expect(page.locator("#sheet")).to_have_attribute(
                    "data-view", "governor"
                )
                shot("governor")
                click(page.get_by_role("button", name="Все назначения", exact=True))
            if view == "ranking":
                diplomacy = page.locator("#sheet-body button[data-act=diplo]").first
                if diplomacy.count():
                    click(diplomacy)
                    shot("diplomacy")
                    click(page.get_by_role("button", name="Торговля", exact=True))
                    shot("trade")
                    click(page.locator("#close"))
                    open_map("ranking")
            if view == "book":
                page.locator("#index-search").fill("амбар")
                page.locator("#index-results button[data-act=article]").first.wait_for()
                click(page.locator("#index-results button[data-act=article]").first)
            shot(view)
        click(page.locator("#close"))
        expect(page.locator("#sheet")).to_be_hidden()

    def city():
        train()
        open_map("empire")
        click(page.locator("#sheet-body [data-act=city]").first)
        shot("city")
        click(page.locator("#close"))
        click(page.locator("#projects-toggle"))
        click(page.locator("#map-city-details"))
        expect(page.locator(".build-catalog")).to_be_visible()
        shot("build")
        click(page.get_by_role("button", name="Обучить", exact=True))
        shot("recruit")
        click(page.locator(".build-catalog [data-act=projectPick]").first)
        expect(page.locator(".build-detail")).to_be_visible()
        shot("project")

    def tutorial():
        visit("/?training=guide")
        expect(page.locator("#guide-title")).to_be_visible()
        shot("guide")

    def legacy(mode):
        visit("/" + mode)
        expect(page.locator("#help")).to_be_visible()
        if not page.locator("#guide").is_visible():
            click(page.locator("#help"))
        expect(page.locator("#guide")).to_be_visible()
        shot(mode)

    def siege():
        visit("/?training=siege")
        page.locator("#projects-toggle:enabled").wait_for()
        if not page.locator("#sheet[open]").is_visible():
            open_map("fronts")
        shot("siege")

    capture_route("hall", hall)
    capture_route("council", council)
    capture_route("city", city)
    capture_route("tutorial", tutorial)
    capture_route("chronicles", lambda: legacy("chronicles"))
    capture_route("saga", lambda: legacy("saga"))
    capture_route("siege", siege)

    summary = {
        "screens": screens,
        "failed": failures,
        "pageErrors": errors,
        "httpErrors": http_errors,
        "missing": sorted(EXPECTED - set(screens)),
        "contrast": {
            name: row["findings"] for name, row in audit.items() if row["findings"]
        },
    }
    (out / f"{key}-contrast.json").write_text(json.dumps(audit, ensure_ascii=False))
    (out / f"{key}-results.json").write_text(json.dumps(summary, ensure_ascii=False))
    browser.close()
    if failures or errors or http_errors or summary["missing"] or summary["contrast"]:
        raise SystemExit(json.dumps(summary, ensure_ascii=False))
    print(f"{key}: {len(screens)} screens passed")
