"""Record Living North decisions from two copies of a disposable public realm.

Only the test clock and explicitly marked, offline fixture arrangements differ
from a normal CRM game. The browser reads the real state and sends real orders.
"""
import argparse
import os
from pathlib import Path
import shutil
import json
import subprocess
from tempfile import TemporaryDirectory
import time
from unittest.mock import patch
from uuid import uuid4

from playwright.sync_api import sync_playwright
from kingdom import shared_server
from midgard_public_worlds import launch_world, local_servers
from north_shared import ok, edit_fixture, contact, envelope


def station(world, kind=None, k=None):
    """Fixture: place the current, supplied scout at one northern site."""
    h = next(iter(world["houses"].values()))
    n = world["north"]
    p = n["players"][h["id"]]
    region = n["regions"][str(p["seat"])]
    site = n["sites"][str(k)] if k is not None else next(
        n["sites"][str(k)] for k in region["sites"] if n["sites"][str(k)]["kind"] == kind)
    u = next(u for u in world["companies"].values() if u["house"] == h["id"] and u["kind"] == "scout")
    u.update(k=site["k"], supply=3, orders=[])
    h["seen"][str(site["k"])] = True
    n["dirty"][h["id"]] = True  # Let discover() run on the next pulse.


def threat(world):
    """Fixture: a camp has sent an ultimatum after the protected period."""
    h = next(iter(world["houses"].values()))
    n = world["north"]
    p = n["players"][h["id"]]
    c = n["clans"]["north-" + str(p["seat"]) + "-raven"]
    assert c["id"] in p["contacts"] and world["tick"] >= n["rules"]["safeHours"]
    c.update(warriors=6, supply=3, pressure=h["id"])
    p["threat"] = {"clan": c["id"], "issued": world["tick"],
                   "deadline": world["tick"] + 12, "strength": 5, "big": False}


def harbour(world, side):
    """Fixture: scout visits each port rival. Stage a dispute only if the AI has no active one."""
    h = next(iter(world["houses"].values()))
    n = world["north"]
    p = n["players"][h["id"]]
    region = n["regions"][str(p["seat"])]
    conflict = region.get("conflict")
    if not conflict or conflict["phase"] == "peace":
        clans = {n["clans"][i]["kind"]: n["clans"][i] for i in region["clans"]}
        region["conflict"] = conflict = {
            "id": f'harbour-{p["seat"]}-{world["tick"]}', "attacker": clans["iron"]["id"],
            "defender": clans["port"]["id"], "k": clans["port"]["k"], "phase": "claim",
            "started": world["tick"], "deadline": world["tick"] + 24, "ends": world["tick"] + 36,
            "choices": {}, "pressure": 0}
    c = n["clans"][conflict[side]]
    station(world, k=c["k"])


def conflict_fixture(args, world):
    """Fixture: expired lease, prior border ultimatum and two supplied forces. No war or points yet."""
    h = next(iter(world["houses"].values()))
    n = world["north"]
    p = n["players"][h["id"]]
    c = n["clans"]["north-" + str(p["seat"]) + "-iron"]
    claim = next(s for s in n["sites"].values() if s.get("owner") == c["id"] and s["kind"] == "mine")
    assert not claim.get("controller")
    k = claim["k"]
    p["disputes"][str(k)] = "claim"
    p["contacts"][c["id"]]["dispute"] = {"k": k, "stage": 3, "at": world["tick"] - 2, "goal": "border"}
    c.update(warriors=3, supply=3)
    script = """
        import { neighbours, water, distance } from './public/league-map.mjs';
        import { ground } from './public/kingdom-map.mjs';
        const [k,seed,home,sites] = JSON.parse(process.argv[1]);
        console.log(neighbours(k).sort((a,b)=>distance(a,home)-distance(b,home)).find(v=>v!==home &&
          !sites.includes(v) && !water(ground(v,seed)) && ground(v,seed)!=='Mountain'));
    """
    fixture = json.dumps([k, world["seed"], h["capital"], list(map(int, n["sites"]))])
    adjacent = int(subprocess.check_output([args.node, "--input-type=module", "-e", script, fixture], cwd=args.server))
    world["outposts"][str(adjacent)] = {"k": adjacent, "kind": "camp", "house": h["id"],
                                        "city": h["capital"], "supply": 100}
    capital = world["cities"][str(h["capital"])]
    capital["recruited"] += 6
    world["serial"] += 1
    uid = "company-" + str(world["serial"])
    world["companies"][uid] = {"id": uid, "house": h["id"], "origin": h["capital"], "k": adjacent,
        "kind": "spears", "people": 6, "maximum": 6, "morale": 80, "supply": 3, "experience": 0,
        "formation": "line", "commander": None, "orders": []}
    h["seen"][str(k)] = h["seen"][str(adjacent)] = True
    h["stock"]["provisions"] = 180
    n["dirty"][h["id"]] = True


class Scenes:
    def __init__(self, args, folder, realm, player, width):
        self.args = args
        self.data = folder / str(width)
        self.clock = folder / f"{width}-clock"
        shutil.copytree(folder / "data", self.data)
        shutil.copyfile(folder / "clock", self.clock)
        self.realm = realm
        self.player = player
        self.page = player.new_page()
        self.page.set_default_timeout(8000)
        self.errors = []
        self.page.on("pageerror", lambda err: self.errors.append(str(err)))
        self.width = width
        self.page.on("request", self.track)
        self.requests = 0

    def track(self, req):
        if "/api/kingdom/order" in req.url:
            self.requests += 1

    def step(self, ms):
        staged = self.clock.with_suffix(".next")
        staged.write_text(str(int(self.clock.read_text()) + ms))
        staged.replace(self.clock)

    def state(self):
        return ok(self.player.request.get(self.origin + "/api/kingdom/state?world=" + self.realm))

    def show(self, params, selector):
        self.page.goto(self.origin + "/kingdom?mode=shared&world=" + self.realm + params)
        self.page.locator(selector).first.wait_for()

    def press(self, selector):
        target = self.page.locator(selector).first
        if self.width == 390:
            target.tap()
        else:
            target.click()

    def capture(self, name):
        self.page.wait_for_timeout(200)
        assert not self.errors, self.errors
        assert self.page.evaluate("""() => document.documentElement.scrollWidth <= innerWidth+1 &&
          ![...document.querySelectorAll('.north *')].some(el=>el.clientWidth>0 && el.scrollWidth>el.clientWidth+3)"""), name
        self.page.screenshot(path=self.args.output / f"{name}-{self.width}.png", animations="disabled")

    def decide(self, action, name):
        before = self.requests
        selector = f'[data-north="review"][data-ref="{action}"]'
        self.press(selector)
        assert self.requests == before
        confirm = f'[data-north="confirm"][data-ref="{action}"]'
        self.page.locator(confirm).wait_for()
        self.capture(name + "-terms")
        with self.page.expect_response(lambda r: "/api/kingdom/order" in r.url) as reply:
            self.press(confirm)
        ok(reply.value)
        self.page.locator(confirm).wait_for(state="detached")
        assert self.requests == before + 1
        self.capture(name + "-result")
        print("PASS", self.width, name, flush=True)
        return self.state()

    def event(self, prefix, action, name):
        data = self.state()
        item = next((e for e in data["north"]["events"] if e["id"].startswith(prefix)), None)
        assert item, (prefix, data["tick"], [e["id"] for e in data["north"]["events"]])
        self.show(f'&north={item["id"]}&tile={item["k"]}', '[data-north="review"]')
        self.capture(name)
        return self.decide(action, name)

    def play(self):
        with shared_server(self.args, self.data, self.clock) as self.origin:
            self.show("", "#events[data-north-event]")
            start = self.state()
            pulse, hour = start["pulseMilliseconds"], start["step"]
            guide = next(e for e in start["north"]["events"] if e.get("intro"))
            self.press("#events")
            self.decide("guide", "01-scout")
            self.step(3 * pulse)
            found = self.state()
            farm = next(c for c in found["north"]["contacts"] if c["kind"] == "farm")
            paid = self.event("meet-" + farm["id"], "exchange", "02-exchange")
            assert paid["house"]["stock"]["timber"] == start["house"]["stock"]["timber"] - 30
            assert paid["house"]["stock"]["provisions"] == start["house"]["stock"]["provisions"] + 60
            assert contact(paid, farm["id"])["relation"] == farm["relation"] + 12
            def back_to_scout(data):
                current = next(u for u in data["companies"] if u["id"] == guide["unit"])
                self.press("#workspace-return")
                self.page.locator(".unit-heading").first.wait_for()
                selected = self.page.evaluate("history.state.asgard")
                assert selected["selectedUnit"] == current["id"] and selected["selected"] == current["k"]
                return current["k"]

            scout_k = back_to_scout(paid)
            self.capture("03-return")
            for _ in range(10):
                self.step(hour)
                if any(e["id"].startswith("granary-") for e in self.state()["north"]["events"]):
                    break
            self.event("granary-", "news", "04-granary")
            mine = self.event("mine-", "split", "05-mine")
            assert any(s.get("controller") == "self" and "50%" in s["detail"] for s in mine["north"]["sites"])
            self.step(hour)
            assert any("Получено 1." in s["detail"] for s in self.state()["north"]["sites"])
            self.page.goto("about:blank")

        edit_fixture(self.data, self.realm, lambda w: station(w, "barrow"))
        self.step(pulse)
        with shared_server(self.args, self.data, self.clock) as self.origin:
            before = self.state()["house"]["accounts"]["knowledge"]
            studied = self.event("barrow-", "scout", "06-barrow")
            assert studied["house"]["accounts"]["knowledge"] == before + 5
            ritual = self.event("barrow-", "ritual", "07-relic")
            assert any(item["name"] == "Фибула предков" for item in ritual["house"]["relics"].values())
            self.step(hour * (24 - ritual["tick"]))
            assert self.state()["tick"] == 24
            self.page.goto("about:blank")

        edit_fixture(self.data, self.realm, lambda w: station(w, "camp"))
        self.step(pulse)
        with shared_server(self.args, self.data, self.clock) as self.origin:
            assert any(c["kind"] == "raven" for c in self.state()["north"]["contacts"])
        edit_fixture(self.data, self.realm, threat)
        self.step(3 * hour)  # Return to the warning with under an hour left at ×10.
        with shared_server(self.args, self.data, self.clock) as self.origin:
            initial = self.state()
            stock = initial["house"]["stock"]
            # Restart uses a fresh localhost port (separate browser storage).
            # Select the scout on this origin before following a lobby warning.
            self.show("&unit=" + guide["unit"], ".unit-heading")
            self.page.goto(self.origin + "/lobby#continue")
            self.page.locator("[data-warning]").first.wait_for()
            self.capture("08-alert")
            self.press("[data-warning]")
            self.page.locator('[data-ref="defer"]').first.wait_for()
            self.capture("09-ultimatum")
            assert "мин " in self.page.locator(".north-time").first.inner_text()
            assert " с" in self.page.locator(".north-time").first.inner_text()
            assert back_to_scout(initial) != scout_k
            self.capture("09-threat-return")
            self.press("#events[data-north-event]")
            peace = self.decide("defer", "09-ultimatum")
            assert not any(e["id"].startswith("raid-") for e in peace["north"]["events"])
            assert peace["house"]["stock"] == stock
            assert any("укрыты" in e["text"] for e in peace["house"]["events"])
            self.show("&pane=diplomacy", "[data-north=policy]")
            self.press("[data-north=policy]")
            assert self.decide("guard", "10-policy")["north"]["policy"] == "guard"
            self.show("&pane=saga", "#development-content")
            self.capture("11-saga")
            self.step(13 * hour)
            voted = self.event("thing-", "mediation", "12-thing")
            assert any("Ваше решение · Посредничество" in e["body"] for e in voted["north"]["events"])
            assert any("Великий тинг" in e["text"] for e in voted["house"]["events"])
            self.step(14 * hour)
            assert self.state()["tick"] == 54
            self.page.goto("about:blank")

        for side in ("attacker", "defender"):
            edit_fixture(self.data, self.realm, lambda w: harbour(w, side))
            self.step(pulse)
            with shared_server(self.args, self.data, self.clock) as self.origin:
                before = self.state()
                if side == "defender":
                    port = self.event("harbour-", "mediate", "13-port")
                    assert port["house"]["stock"]["silver"] == before["house"]["stock"]["silver"] - 20
                    assert not any(e["id"].startswith("harbour-") for e in port["north"]["events"])
                    self.page.goto("about:blank")

        with shared_server(self.args, self.data, self.clock) as self.origin:
            self.step(30 * hour)
            assert self.state()["tick"] == 84

        def scout_iron(w):
            p = next(iter(w["north"]["players"].values()))
            station(w, k=w["north"]["clans"]["north-" + str(p["seat"]) + "-iron"]["k"])
        edit_fixture(self.data, self.realm, scout_iron)
        self.step(pulse)
        with shared_server(self.args, self.data, self.clock) as self.origin:
            iron = next(c["id"] for c in self.state()["north"]["contacts"] if c["kind"] == "iron")
        edit_fixture(self.data, self.realm, lambda w: conflict_fixture(self.args, w))
        self.step(pulse)
        with shared_server(self.args, self.data, self.clock) as self.origin:
            def war_actions():
                self.show("&north=" + iron, '[data-group="war"]')
                self.press('[data-group="war"]')

            war_actions()
            declared = self.decide("declare", "14-declare")
            rival = contact(declared, iron)
            assert rival["atWar"] and rival["score"].startswith("0 ")
            battle = self.decide("strike", "15-battle")
            assert contact(battle, iron)["score"].startswith("20 ")
            combatant = next(u for u in battle["companies"] if u["kind"] == "spears")
            k = rival["goalK"]
            ok(self.player.request.post(self.origin + "/api/kingdom/order?world=" + self.realm,
                data=envelope({"action": "march", "unit": combatant["id"], "path": [k]})))
            self.step(pulse)
            assert next(u["k"] for u in self.state()["companies"] if u["id"] == combatant["id"]) == k
            war_actions()
            self.decide("hold", "16-hold")
            self.decide("blockade", "16-blockade")
            self.step(6 * hour)
            scored = contact(self.state(), iron)
            assert scored["score"].startswith("65 "), scored["score"]
            self.show("&north=" + iron, ".north-facts")
            self.capture("17-score")
            self.press('[data-group="war"]')
            peace = self.decide("peace-mine", "18-peace")
            assert not contact(peace, iron)["atWar"]
            assert any(s["k"] == k and "100%" in s["detail"] for s in peace["north"]["sites"])
            self.page.goto("about:blank")

        self.archive()

    def archive(self):
        with shared_server(self.args, self.data, self.clock) as self.origin:
            play = self.state()
            self.step(int(play["end"] - play["now"]))
            ended = self.state()
            assert ended["finished"] and ended["result"] and ended["day"] == 30
            self.page.goto(self.origin + "/lobby#sagas/chronicle")
            self.page.get_by_role("link", name="Читать сагу").first.click()
            self.page.get_by_role("heading", name="Итоговая карта").wait_for()
            self.page.get_by_role("heading", name="Живой Север", exact=True).wait_for()
            self.capture("19-archive")
            assert "Передача шахты" in self.page.locator("body").inner_text()
            results = self.page.get_by_role("heading", name="Рейтинги Севера")
            results.wait_for()
            results.evaluate("el => el.closest('section').scrollIntoView({block:'start'})")
            self.capture("20-ratings")
            assert " · ИИ" in self.page.locator("body").inner_text()
            print("PASS", self.width, "20-archive", flush=True)


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as temp, sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        root = Path(temp)
        tick_file = root / "clock"
        tick_file.write_text(str(int(time.time() * 1000)))
        env = {"ASGARD_TEST_CLOCK_FILE": str(tick_file),
               "NODE_OPTIONS": "--import=" + (args.server / "test/fixtures/kingdom-clock.mjs").resolve().as_uri()}
        with patch.dict(os.environ, env), local_servers(args, root) as (origin, crm, credentials):
            with browser.new_context(ignore_https_errors=True, locale="ru-RU") as admin:
                realm = launch_world(admin.new_page(), crm, credentials, "Земли Севера", args.output, 1280)
            with browser.new_context() as first:
                ok(first.request.post(origin + "/api/account/register",
                                      data={"name": "Дом-Ясеня", "password": str(uuid4())}))
                ok(first.request.post(origin + "/api/kingdom/session?world=" + realm, data={}))
                storage = first.storage_state()
        for width, height in ((1440, 900), (390, 844)):
            with browser.new_context(storage_state=storage, viewport={"width": width, "height": height},
                                     has_touch=width < 700, is_mobile=width < 700, locale="ru-RU",
                                     timezone_id="Europe/Moscow", reduced_motion="reduce") as player:
                Scenes(args, root, realm, player, width).play()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    run(parser.parse_args())
