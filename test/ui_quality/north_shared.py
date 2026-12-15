"""Living North. Uses a disposable CRM realm, three HTTP sessions and real Chromium.

Run from repository root with the same Python/Playwright setup as midgard_public_worlds.py.
The only forced state changes are isolated, offline fixture edits for a disconnected
scout start (when required) and a change of town owner while an offer is open.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import http.client
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
from tempfile import TemporaryDirectory
import time
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import sync_playwright
from kingdom import shared_server
from midgard_public_worlds import launch_world, local_servers

SIZES = [(360, 780), (390, 844), (430, 932), (768, 1024), (1366, 768),
         (1440, 900), (1920, 1080), (844, 390)]


def ok(response):
    assert response.ok, (response.status, response.text()[:300])
    return response.json()


def envelope(command):
    return {"season": 1, "request": str(uuid4()), "command": command}


def contact(state, clan):
    return next(c for c in state["north"]["contacts"] if c["id"] == clan)


def choice(items, key):
    action = next(a for a in items if a["id"] == key)
    assert not action.get("disabled"), action
    return action["command"]


def edit_fixture(directory, realm, change):
    """Only on a stopped copy with clean checkpoint. Never inject contacts, prices or rewards."""
    with sqlite3.connect(directory / "world.sqlite") as db:
        state, sequence = db.execute(
            "SELECT state,sequence FROM kingdom_world_checkpoints WHERE world=?", (realm,)).fetchone()
        assert not db.execute("SELECT 1 FROM kingdom_world_journal WHERE world=? AND sequence>?",
                              (realm, sequence)).fetchone()
        world = json.loads(state)
        change(world)
        db.execute("UPDATE kingdom_world_checkpoints SET state=? WHERE world=?", (json.dumps(world), realm))


def route_to_neighbor(args, seed, start, target, avoid):
    # Test planner only. Reads terrain from the disposable seed to make a repeatable march.
    script = """
        import { neighbours, distance, water } from './public/league-map.mjs';
        import { ground } from './public/kingdom-map.mjs';
        const [seed, start, target, avoid] = JSON.parse(process.argv[1]);
        const forbidden = k => avoid.includes(k) || water(ground(k,seed)) || ground(k,seed)==='Mountain';
        const queue=[start], previous=new Map([[start,null]]);
        let path = [];
        for (const k of queue) {
          if (distance(k,target) <= 2) {
            for(let at=k;at!==start;at=previous.get(at)) path.push(at);
            path.reverse();
            break;
          }
          for(const next of neighbours(k)) if (!previous.has(next) && !forbidden(next) && distance(start,next)<=43) {
            previous.set(next,k);
            queue.push(next);
          }
        }
        // Disconnected islands: place a party one real transition short of sight.
        let fixture;
        if(!path.length || path.length>42) {
          for (const near of neighbours(target)) for(const end of neighbours(near)) {
            if (distance(end,target)!==2 || forbidden(end)) continue;
            const source=neighbours(end).find(n=>distance(n,target)===3 && !forbidden(n));
            if(source) { fixture=source; path=[end]; }
          }
        }
        console.log(JSON.stringify({fixture,path}));
    """
    return json.loads(subprocess.check_output([args.node, "--input-type=module", "-e", script,
                      json.dumps([seed, start, target, avoid])], cwd=args.server, text=True))


def race(origin, endpoint, player, payload):
    """Two independent clients submit before either can update its offer."""
    cookie = "; ".join(c["name"] + "=" + c["value"] for c in player.cookies())
    return origin, endpoint, cookie, payload


def send(data):
    origin, endpoint, cookie, payload = data
    with closing(http.client.HTTPConnection(urlsplit(origin).netloc, timeout=10)) as conn:
        conn.request("POST", endpoint, body=json.dumps(payload),
                     headers={"Cookie": cookie, "Content-Type": "application/json", "Origin": origin})
        res = conn.getresponse()
        return res.status, json.loads(res.read())


def check_sizes(browser, output, state, link, clan):
    for w, h in SIZES:
        touch = w <= 844
        with browser.new_context(storage_state=state, viewport={"width": w, "height": h},
                                 is_mobile=touch, has_touch=touch, locale="ru-RU",
                                 timezone_id="Europe/Moscow", reduced_motion="reduce") as player:
            page = player.new_page()
            page.set_default_timeout(7500)
            errors, orders = [], []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("request", lambda r: orders.append(r) if "/api/kingdom/order" in r.url else None)
            page.goto(link)

            def shot(stage):
                page.wait_for_timeout(120)
                assert page.evaluate("""() => document.documentElement.scrollWidth <= innerWidth+1 &&
                  document.querySelector('#selection').scrollWidth <= document.querySelector('#selection').clientWidth+1 &&
                  ![...document.querySelectorAll('.north *')].some(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+3)
                  && [...document.querySelectorAll('.north button')].every(e=>e.offsetHeight>=44)"""), (stage, w)
                assert page.evaluate("""() => {
                  const bar=document.querySelector('.kingdom-bar').getBoundingClientRect();
                  if (bar.top < -1 || bar.right > innerWidth+1) return false;
                  const map=document.querySelector('#map-zone').getBoundingClientRect();
                  if (document.querySelector('main').dataset.screen) return true;
                  const a=document.querySelector('#practice-guide').getBoundingClientRect();
                  const b=document.querySelector('#events').getBoundingClientRect();
                  const c=document.querySelector('.map-tools').getBoundingClientRect();
                  return (!a.width || !b.width || a.right<=b.left || a.bottom<=b.top) &&
                    Math.max(a.bottom,b.bottom)<=c.top && c.right<=map.right;
                }"""), ("HUD clipped or overlapping", stage,w)
                page.screenshot(path=output / f"{stage}-{w}x{h}.png", animations="disabled")

            def press(selector):
                control = page.locator(selector).first
                if touch:
                    control.tap()
                else:
                    control.focus()
                    control.press("Enter")

            review = '[data-north="review"][data-ref="exchange"]'
            page.locator(review).first.wait_for()
            shot("meeting")
            for action in page.locator('[data-north="review"]:enabled').all():
                action.click(trial=True)
                assert action.get_attribute("aria-label")
            press(review)
            confirm = page.locator('[data-north="confirm"]')
            confirm.wait_for()
            confirm.click(trial=True)
            shot("terms")
            if touch:
                press('[data-north="back"]')
            else:
                page.keyboard.press("Escape")
            press('[data-north="tile"]')
            page.locator(".north-site").first.wait_for()
            assert page.locator("#map").is_visible()
            assert page.locator(".north-site").inner_text().find(clan["name"]) >= 0
            shot("map")
            press('.north-site [data-group="trade"]')
            page.locator(review).first.wait_for()
            assert not errors and not orders, (errors, orders)
            print(f"PASS {w}×{h} meeting → preview → back → map → trade")


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as temp, sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        root = Path(temp)
        tick_file = root / "clock"
        tick_file.write_text(str(int(time.time() * 1000)))

        def advance(ms):
            next_value = int(tick_file.read_text()) + ms
            staged = tick_file.with_suffix(".next")
            staged.write_text(str(next_value))
            staged.replace(tick_file)

        env = {"ASGARD_TEST_CLOCK_FILE": str(tick_file),
               "NODE_OPTIONS": "--import=" + (args.server / "test/fixtures/kingdom-clock.mjs").resolve().as_uri()}
        players = [browser.new_context() for _ in range(3)]
        with patch.dict(os.environ, env), local_servers(args, root) as (origin, crm, credentials):
            with browser.new_context(ignore_https_errors=True, locale="ru-RU",
                                     viewport={"width": 1440, "height": 900}) as admin:
                realm = launch_world(admin.new_page(), crm, credentials, "Земли Севера", args.output, 1440)
            endpoint = "/api/kingdom/{verb}?world=" + realm
            post = endpoint.format(verb="order")
            get = endpoint.format(verb="state")

            def state(index):
                return ok(players[index].request.get(origin + get))

            def order(index, command):
                return ok(players[index].request.post(origin + post, data=envelope(command)))

            for player, name in zip(players, ["Дом-Ясеня", "Дом-Сосны", "Дом-Берёзы"]):
                ok(player.request.post(origin + "/api/account/register",
                                        data={"name": name, "password": str(uuid4())}))
                ok(player.request.post(origin + endpoint.format(verb="session"), data={}))
            session = state(0)
            first = next(event for event in session["north"]["events"] if event.get("intro"))
            order(0, choice(first["actions"], "guide"))
            pulse = session["pulseMilliseconds"]
            advance(3 * pulse)
            a, b, blind = map(state, range(3))
            farm = next(c for c in a["north"]["contacts"] if c["kind"] == "farm")
            clan, k = farm["id"], farm["k"]
            assert all(clan not in json.dumps(s["north"]) for s in [b, blind])
            with sqlite3.connect(root / "data/world.sqlite") as db:
                seed = db.execute("SELECT seed FROM kingdom_public_worlds WHERE id=?", (realm,)).fetchone()[0]
            scout = next(u for u in b["companies"] if u["kind"] == "scout")
            route = route_to_neighbor(args, seed, scout["k"], k, [first["k"], a["house"]["capital"], k])
            assert route["path"]

        copy = root / "journey"
        shutil.copytree(root / "data", copy)
        if "fixture" in route:
            print("SETUP disconnected or distant route, moving the second scout only in a stopped test copy")
            edit_fixture(copy, realm, lambda w: w["companies"][scout["id"]].update(k=route["fixture"]))
        with shared_server(args, copy, tick_file) as origin:
            path = route["path"]
            for i in range(0, len(path), 12):
                segment = path[i:i+12]
                order(1, {"action": "march", "unit": scout["id"], "path": segment})
                advance(pulse * len(segment))
                for _ in range(len(segment) + 1):
                    party = next(u for u in state(1)["companies"] if u["id"] == scout["id"])
                    if not party["orders"]:
                        break
                    advance(pulse)
                assert party["k"] == segment[-1], (segment, party)
            before = [state(i) for i in range(2)]
            views = [contact(s, clan) for s in before]
            assert views[0]["k"] == views[1]["k"] == k
            assert not any(key in c for c in views for key in ["stock", "warriors", "buildings"])
            assert all(any(e["id"] == "meet-" + clan for e in s["north"]["events"]) for s in before)
            unseen = ok(players[2].request.get(origin + get + "&center=" + str(k) + "&radius=8"))
            assert clan not in json.dumps(unseen["north"])
            assert not any(site["k"] == k for site in unseen["north"]["sites"])
            inspection = players[2].request.get(origin + endpoint.format(verb="inspect") + "&tile=" + str(k))
            assert inspection.status == 404
            print(f"PASS 3 actors, same location for 2 independent encounters after {len(path)} transitions, third blind")
            link = origin + f"/kingdom?mode=shared&world={realm}&north=meet-{clan}&tile={k}"
            check_sizes(browser, args.output, players[0].storage_state(), link, farm)

            plans = [envelope(choice(c["actions"], "exchange")) for c in views]
            for i in range(2):
                assert contact(state(i), clan)["relation"] == views[i]["relation"]
            jobs = [race(origin, post, players[i], plans[i]) for i in range(2)]
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(send, jobs))
            codes = [status for status, _ in results]
            assert sorted(codes) in [[200, 400], [200, 409]], codes
            winner = codes.index(200)
            other = 1 - winner
            after = [state(i) for i in range(2)]
            old = before[winner]["house"]["stock"]
            current = after[winner]["house"]["stock"]
            assert old["timber"] - current["timber"] == 30 and current["provisions"] - old["provisions"] == 60
            assert contact(after[winner], clan)["relation"] == views[winner]["relation"] + 12
            assert contact(after[other], clan)["relation"] == views[other]["relation"]
            assert after[other]["house"]["stock"] == before[other]["house"]["stock"]
            assert contact(after[other], clan)["offers"] != views[other]["offers"]
            replay = ok(players[winner].request.post(origin + post, data=plans[winner]))
            assert replay["house"]["stock"] == current and replay["revision"] == after[winner]["revision"]
            assert players[2].request.post(origin + post, data=plans[other]).status in [400, 409]
            unused = envelope(choice(contact(state(other), clan)["actions"], "gift"))
            print(f"PASS concurrent orders {codes}, one settlement, repeat did not duplicate, outsider rejected")

        with shared_server(args, copy, tick_file) as origin:
            replay = ok(players[winner].request.post(origin + post, data=plans[winner]))
            assert replay["house"]["stock"] == current
            assert replay["revision"] == after[winner]["revision"]
        # Simulate another clan taking over between quote and confirmation.
        changed = root / "changed"
        shutil.copytree(copy, changed)
        def transfer(world):
            owner = next(c["id"] for c in world["north"]["clans"].values() if c["kind"] == "iron")
            world["north"]["sites"][str(k)]["owner"] = owner
            world["revision"] += 1
        edit_fixture(changed, realm, transfer)
        with shared_server(args, changed, tick_file) as origin:
            rejected = players[other].request.post(origin + post, data=unused)
            assert rejected.status in [400, 409], rejected.status
            assert state(other)["house"]["stock"] == after[other]["house"]["stock"]
            print("PASS receipt after restart, simulated owner change before confirmation rejected", rejected.json())
        for player in players:
            player.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    run(parser.parse_args())
