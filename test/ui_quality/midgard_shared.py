"""Exercise the local practice scene, then two clients in a public Midgard realm.

No saved user data is read. The fixture changes only the server clock. Commands,
viewport selection, fog and the restoration of a moving unit use the shipped game.
"""

import argparse
from contextlib import ExitStack
from datetime import datetime, timezone
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from kingdom import shared_server
from playwright.sync_api import expect, sync_playwright


def move_clock(clock, when):
    new = clock.with_suffix(".next")
    new.write_text(str(when))
    new.replace(clock)


def state(player, center=None):
    query = {"radius": 12}
    if center is not None:
        query["center"] = center
    reply = player.context.request.get(player.origin + "/api/kingdom/state", params=query)
    assert reply.ok, reply.text()
    return reply.json()


def unit_of(snapshot, uid):
    return next(u for u in snapshot["companies"] if u["id"] == uid)


def atlas_loaded(page):
    page.wait_for_function("""() => {
      const m = document.querySelector('#map');
      return m.dataset.renderer === '3d' && m.atlas?.metrics()?.ratio > 0;
    }""")
    expect(page.locator("#map-3d")).to_be_visible()


def training(browser, origin, output, width, height):
    with browser.new_context(viewport={"width": width, "height": height},
                             has_touch=width < 700, is_mobile=width < 700, locale="ru-RU") as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text[:400]) if m.type == "error" else None)
        page.set_default_timeout(12000)
        page.goto(origin + "/kingdom?mode=training&inspect3d=1")
        atlas_loaded(page)
        expect(page.get_by_role("heading", name="Храфнхейм")).to_be_visible()
        page.screenshot(path=output / f"training-{width}.png", animations="disabled")
        page.locator("#practice-action").click()
        expect(page.get_by_role("heading", name="Железное месторождение")).to_be_visible()
        page.get_by_role("button", name="Строительство", exact=True).click()
        page.get_by_role("button", name="Железная шахта").click()
        expect(page.locator("#selection .plot-order")).to_contain_text("Железная шахта")
        page.screenshot(path=output / f"training-mine-{width}.png", animations="disabled")
        page.reload()
        atlas_loaded(page)
        expect(page.locator("#selection .plot-order")).to_contain_text("Железная шахта")
        assert not errors, errors
        print(f"Training {width}: mine and reload OK", flush=True)


def order(page, button):
    with page.expect_response(lambda r: "/api/kingdom/order" in r.url) as received:
        button.click()
    reply = received.value
    assert reply.ok, reply.text()
    return reply.request.post_data_json["command"], reply.json()


class Player:
    def __init__(self, browser, origin, output, width, height):
        self.origin = origin
        self.output = output
        self.width = width
        self.url = origin + "/kingdom?mode=shared&inspect3d=1"
        self.context = browser.new_context(viewport={"width": width, "height": height},
                                           has_touch=width < 700, is_mobile=width < 700, locale="ru-RU")
        self.name = f"Север-{width}"
        registered = self.context.request.post(origin + "/api/account/register",
                                                data={"name": self.name, "password": "test-asgard-local-only"})
        assert registered.ok, registered.text()
        self.page = self.context.new_page()
        self.page.set_default_timeout(12000)
        self.page.add_init_script("""localStorage.setItem('asgard.sound.1',JSON.stringify({music:0,effects:0}));""")
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("console", lambda m: self.errors.append(m.text[:400]) if m.type == "error" else None)
        self.panel = self.page.locator("#selection")
        self.info = {"width": width, "height": height}
        self.page.goto(self.url)
        atlas_loaded(self.page)
        snapshot = state(self)
        self.home = snapshot["house"]["capital"]
        self.scout = next(u["id"] for u in snapshot["companies"] if not u.get("foreign") and u["kind"] == "scout")
        self.iron = self.home + 1
        assert snapshot["region"]["tiles"][str(self.iron)]["resource"] == "Iron"
        self.info.update(world=snapshot["world"], season=snapshot["season"], home=self.home, scout=self.scout)
        expect(self.panel.get_by_role("heading", name=self.name)).to_be_visible()
        self.capture("landed")

    def capture(self, tag):
        expect(self.page.locator("#map")).to_have_attribute("data-renderer", "3d")
        assert self.page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        self.page.screenshot(path=self.output / f"{tag}-{self.width}.png", animations="disabled")

    def hit(self, k):
        # The target key comes from the server. Also check the rounded touch coordinate.
        page = self.page
        xy = page.locator("#map").evaluate("""(m,k) => {
            const [px,py]=m.atlas.point(k), r=m.getBoundingClientRect();
            const x=Math.round(px+r.left), y=Math.round(py+r.top);
            return {x,y,hit:m.atlas.pick(x-r.left,y-r.top),top:document.elementFromPoint(x,y)?.id};
        }""", k)
        assert xy["hit"] == k and xy["top"] == "map", (xy, k)
        if self.width < 700:
            page.touchscreen.tap(xy["x"], xy["y"])
        else:
            page.mouse.click(xy["x"], xy["y"])
        return xy

    def privacy(self, other):
        snapshot = state(self, other.home)
        region = snapshot["region"]
        assert other.home not in region["known"] and other.home not in region["visible"]
        assert str(other.home) not in region["tiles"] and str(other.home) not in region["claims"]
        assert not any(c["k"] == other.home for c in snapshot["cities"])
        assert not any(c["id"] == other.scout for c in snapshot["companies"])
        assert not any(post["k"] == other.iron for post in snapshot["outposts"])
        assert self.context.request.get(self.origin+"/api/kingdom/inspect", params={"tile":other.home}).status == 404
        self.page.goto(self.url + f"&tile={other.home}")
        atlas_loaded(self.page)
        expect(self.panel.get_by_role("heading", name="Неизведанная земля")).to_be_visible()
        expect(self.panel.locator("[data-company]")).to_have_count(0)
        expect(self.page.locator("body")).not_to_contain_text(other.name)
        assert self.page.locator("#map").evaluate("m=>m.atlas.center()") == other.home
        metrics = self.page.locator("#map").evaluate("m=>m.atlas.metrics()")
        # Only the full-screen parchment background (one rectangle) may be rendered.
        assert (metrics["shown"], metrics["calls"], metrics["triangles"]) == (0, 1, 2), metrics
        self.info["private_view"] = metrics
        self.capture("unknown")

    def mine_and_march(self):
        p = self.page
        p.bring_to_front()
        p.locator('#layer [data-layer=resources]').click()
        expect(p.locator('#layer [data-layer=resources]')).to_have_attribute("aria-pressed", "true")
        self.info["mine_hit"] = self.hit(self.iron)
        expect(self.panel.get_by_role("heading", name="Железное месторождение")).to_be_visible()
        self.panel.get_by_role("button", name="Строительство", exact=True).click()
        cmd, result = order(p, self.panel.get_by_role("button", name="Железная шахта"))
        assert cmd["k"] == self.iron, cmd
        assert any(item.get("plot") == self.iron and item["kind"] == "mine" for item in result["cities"][0]["queue"])
        expect(self.panel.locator(".plot-order")).to_contain_text("Железная шахта")
        self.capture("mine")
        p.locator('#layer [data-layer=war]').click()
        expect(p.locator('#layer [data-layer=war]')).to_have_attribute("aria-pressed", "true")
        p.locator("#capital").click()
        expect(self.panel.locator(".hex-objects [data-view=city]")).to_have_attribute("aria-pressed", "true")
        self.panel.locator(f'.hex-objects [data-company="{self.scout}"]').click()
        expect(self.panel.get_by_role("heading", name="Разведчики")).to_be_visible()
        self.panel.locator("[data-action=march]").click()
        self.info["march_hit"] = self.hit(self.iron)
        expect(self.panel.locator("#route-preview")).to_contain_text("около")
        self.capture("route")
        cmd, result = order(p, self.panel.locator("[data-action=confirm-march]"))
        assert cmd == {"action": "march", "unit": self.scout, "path": [self.iron]}, cmd
        accepted = unit_of(result, self.scout)["orders"][0]
        assert accepted["action"] == "march" and accepted["k"] == self.iron, accepted
        self.info["accepted"] = accepted

    def start_scout(self):
        p = self.page
        p.bring_to_front()
        # Confirm both server arrival and automatic client follow, without a reload.
        assert unit_of(state(self), self.scout)["k"] == self.iron
        p.wait_for_function("k=>document.querySelector('#map').atlas.center()===k", arg=self.iron)
        cmd, result = order(p, self.panel.locator("[data-action=auto-scout-start]"))
        assert cmd == {"action": "auto-scout", "unit": self.scout, "enabled": True}
        plan = unit_of(result, self.scout)["autoScout"]
        assert plan["status"] == "moving", plan
        self.info["first_route"] = plan["path"]
        p.locator("#capital").click()
        self.panel.get_by_role("button", name="Стройка", exact=True).click()
        self.panel.locator('[data-city-category="economy"]').click()
        cmd, result = order(p, self.panel.locator('[data-order="build"][data-kind="granary"]'))
        assert cmd["kind"] == "granary"
        assert any(item["kind"] == "granary" for item in result["cities"][0]["queue"])
        expect(self.panel.locator(".city-work")).to_contain_text("Амбар")
        self.capture("granary")

    def return_and_reload(self):
        p = self.page
        p.bring_to_front()
        now = state(self)
        scout = unit_of(now, self.scout)
        assert scout["k"] != self.iron
        # Exercise the actual return control after the city received the new position.
        expect(self.panel.locator(".city-work")).to_contain_text("Амбар")
        p.locator("#workspace-return").click()
        self.check_selected(scout)
        self.capture("return")
        # Both views must use the live scout's location, including the orders panel.
        for mode in ("2d", "3d"):
            p.locator("#open-settings").click()
            p.locator("#display-mode").select_option(mode)
            expect(p.locator("#map")).to_have_attribute("data-renderer", mode)
            p.locator("#kingdom-settings header button").click()
            p.wait_for_function("k=>document.querySelector('#map').centerHex()===k", arg=scout["k"])
            expect(self.panel.locator("[data-action=auto-scout-stop]")).to_be_visible()
            if mode == "3d":
                atlas_loaded(p)
                self.check_selected(scout)
            else:
                expect(p.locator("#map-3d")).to_have_count(0)
                p.screenshot(path=self.output / f"classic-{self.width}.png", animations="disabled")
        self.capture("switched")
        p.reload()
        atlas_loaded(p)
        self.check_selected(scout)
        expect(p.locator('#layer [data-layer=war]')).to_have_attribute("aria-pressed", "true")
        self.capture("reload")
        self.info["returned"] = scout["k"]
        self.info["renderer"] = p.locator("#map").evaluate("m=>m.atlas.metrics()")
        assert self.info["renderer"]["shown"] > 0 and self.info["renderer"]["triangles"] > 0

    def check_selected(self, unit):
        expect(self.panel.get_by_role("heading", name="Разведчики")).to_be_visible()
        expect(self.panel.locator(f'.hex-objects [data-company="{self.scout}"]')).to_have_attribute("aria-pressed", "true")
        expect(self.panel.locator("[data-action=auto-scout-stop]")).to_be_visible()
        self.page.wait_for_function("k=>document.querySelector('#map').atlas.center()===k", arg=unit["k"])


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as path, sync_playwright() as pw:
        root = Path(path)
        clock = root / "clock"
        move_clock(clock, int(datetime.now(timezone.utc).timestamp()*1000))
        with shared_server(args, root / "data", clock) as origin, pw.chromium.launch(
                executable_path=args.chromium, args=["--enable-gpu"]) as browser:
            players = []
            try:
                for width, height in ((1440,900), (args.phone_width,844)):
                    training(browser,origin,args.output,width,height)
                    players.append(Player(browser,origin,args.output,width,height))
                for player in players:
                    player.mine_and_march()
                print("Shared realm. Mine and confirmed march on PC and phone OK", flush=True)
                snap = state(players[0])
                move_clock(clock, snap["nextPulseAt"] + 1)
                for player in players:
                    player.start_scout()
                print("Shared realm. Auto-scout and granary OK", flush=True)
                snap = state(players[0])
                after = snap["nextPulseAt"] + 2*snap["pulseMilliseconds"]

                def refreshed(reply):
                    return ("/api/kingdom/state?" in reply.url and reply.ok and
                            reply.headers.get("x-asgard-time") == str(after))

                with ExitStack() as waits:
                    received = [waits.enter_context(p.page.expect_response(refreshed)) for p in players]
                    move_clock(clock, after)
                for player, response in zip(players, received):
                    arrived = unit_of(response.value.json(), player.scout)
                    assert arrived["k"] != player.iron
                    player.info["city_received"] = arrived["k"]
                for player in players:
                    player.return_and_reload()
                print("Shared realm. Scout returned and reloaded OK", flush=True)
                for player in players:
                    player.privacy(next(other for other in players if other is not player))
                    assert not player.errors, player.errors
                report = [p.info for p in players]
                (args.output / "result.json").write_text(json.dumps(report,indent=2,ensure_ascii=False))
                print("No unseen player geometry on either client", flush=True)
            except Exception:
                for player in players:
                    print(player.width, player.info, player.errors, flush=True)
                    player.page.screenshot(path=args.output / f"failure-{player.width}.png")
                raise
            finally:
                for player in players:
                    player.context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--chromium")
    parser.add_argument("--phone-width", type=int, default=390)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--node", default="node")
    run(parser.parse_args())
