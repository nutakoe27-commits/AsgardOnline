"""Verify the shipped Midgard pilot's map projection, trusted input and fog of war.

Only instrument a disposable copy of the offline file. No test hooks are needed
in either the client or the simulation.
"""
import argparse
import base64
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright


# Fixed positions in the pilot save. The camera, click targets and expected cell
# IDs below do not depend on the client's projection or neighbour helpers.
STRIDE = 1024
CAPITAL = 496 * STRIDE + 496
CELLS = [y * STRIDE + x for y in range(492, 502) for x in range(492, 502)]
PITCH = 0.80
SQ = math.sqrt(3)
CHROMIUM_SIZES = [(1440, 900, 1), (390, 844, 3)]
WEBKIT_SIZES = [(1366, 768, 2), (360, 780, 2)]


def instrument(source, destination):
    data = source.read_bytes()
    html = data.decode("utf-8")
    prefix = '"atlas/kingdom":"data:text/javascript;base64,'
    start = html.index(prefix) + len(prefix)
    end = html.index('"', start)
    code = base64.b64decode(html[start:end]).decode()
    # Observe the real target from onPick just before it would open a new card.
    constructor = "new Chart($('map'), pick,"
    assert code.count(constructor) == 1, "Changed chart constructor, check the test instrumentation"
    code = code.replace(constructor, """new Chart($('map'), (k, standard, city) => {
      window.hexPicks.push(k);
      window.objectPicks.push({k, unit:standard?.lead?.id ?? null, city:!!city});
    },""")
    code += """
window.hexPicks = [];
window.objectPicks = [];
window.probe = {chart, world, mapSnapshot};
"""
    payload = base64.b64encode(code.encode()).decode()
    destination.write_text(html[:start] + payload + html[end:], encoding="utf-8")
    return hashlib.sha256(data).hexdigest()


def settle(page):
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")


def center_checks(page):
    # For each of the 100 cells check the projection itself, its inverse and
    # their round trip. A mutually cancelling pair of errors must still fail.
    return page.evaluate("""keys => {
      const c = probe.chart, cases = [];
      const actual = Object.keys(probe.world.rules.trainingTiles).map(Number).sort((a,b) => a-b);
      if (String(keys) !== String(actual)) throw Error('Not the expected 10 × 10 training scene');
      if (!c.relief) throw Error('2.5D is off');
      for (const pitch of [.85, .8, .75]) {
        c.fjord.pitch = pitch;
        for (const z of [16, 35, 80]) {
          c.z = z;
          let maxError = 0;
          for (const k of keys) {
            const row = Math.floor(k / 1024), col = k % 1024;
            const x = c.el.clientWidth / 2 + ((col + (row % 2) / 2) * Math.sqrt(3) - c.x) * z;
            const y = c.el.clientHeight / 2 + (row * 1.5 - c.y) * z * pitch;
            const p = c.screenPoint(k);
            const error = Math.hypot(p[0] - x, p[1] - y);
            if (!(error <= .001) || c.hit(...p) !== k || c.hit(x,y) !== k)
              throw Error(JSON.stringify({k,z,pitch,x,y,p,error}));
            maxError = Math.max(maxError, error);
          }
          cases.push({pitch,z,centers: keys.length,maxError});
        }
      }
      c.fjord.pitch = .8;
      c.z = 35;
      c.paint();
      return cases;
    }""", CELLS)


def camera(page):
    return page.evaluate("""() => {
      const c = probe.chart, r = c.el.getBoundingClientRect();
      return {x:c.x, y:c.y, z:c.z, left:r.left, top:r.top, width:c.el.clientWidth,
              height:c.el.clientHeight, dpr:devicePixelRatio, pitch:c.pitch};
    }""")


def aim(cam, x, y):
    return (cam["left"] + cam["width"] / 2 + (x - cam["x"]) * cam["z"],
            cam["top"] + cam["height"] / 2 + (y - cam["y"]) * cam["z"] * PITCH)


def edges(page, touch):
    """Press on opposite sides of all six edges of an even and an odd row."""
    page.evaluate("() => { probe.chart.onGround = probe.chart.targeting = true; window.hexPicks.length = 0; }")
    cam = camera(page)
    assert cam["pitch"] == PITCH
    # Directions in screen order: E, SE, SW, W, NW, NE. The two rows have
    # different neighbour indices, despite having identical hex shapes.
    pairs = [(CAPITAL, [1, 1024, 1023, -1, -1025, -1024]),
             (CAPITAL - STRIDE, [1, 1025, 1024, -1, -1024, -1023])]
    points, expected, borders = [], [], []
    for key, neighbours in pairs:
        row, col = divmod(key, STRIDE)
        x, y = aim(cam, (col + (row % 2) / 2) * SQ, row * 1.5)
        for i, offset in enumerate(neighbours):
            theta = math.pi * i / 3
            dx, dy = math.cos(theta), math.sin(theta) * PITCH
            radius = cam["z"] * SQ / 2
            borders.append([x + radius * dx - cam["left"], y + radius * dy - cam["top"], key, key + offset])
            # Leave enough margin for integer CSS coordinates and DPR rounding.
            for delta, target in [(-2.5, key), (2.5, key + offset)]:
                points.append([round(x + (radius + delta) * dx), round(y + (radius + delta) * dy)])
                expected.append(target)
    blocked = page.evaluate("""xy => xy.filter(([x,y]) => document.elementFromPoint(x,y) !== probe.chart.el)""", points)
    assert not blocked, ("map covered", blocked, cam)
    for x, y in points:
        (page.touchscreen.tap if touch else page.mouse.click)(x, y)
    picks = page.evaluate("window.hexPicks")
    assert picks == expected, {"points": points, "expected": expected, "observed": picks, "camera": cam}
    ties = page.evaluate("""borders => borders.map(([x,y,a,b]) => {
      const c = probe.chart;
      const keys = new Set(Array.from({length: 10}, () => c.pickAt(x,y).k));
      if (keys.size !== 1 || (!keys.has(a) && !keys.has(b))) throw Error('Unstable edge ' + [a,b,...keys]);
      return [...keys][0];
    })""", borders)
    return {"camera": cam, "input": "tap" if touch else "click", "verifiedEdges": len(ties),
            "verifiedPicks": len(picks), "ties": ties}


def gestures(page, chromium, touch):
    before = camera(page)
    x, y = [round(v) for v in aim(before, before["x"], before["y"])]
    page.evaluate("window.hexPicks.length = 0")
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 19, y + 23)
    # WebKit may coalesce pointermove into pointerup if the gesture completes
    # before its next frame. Keep the pointer down through a render.
    settle(page)
    page.mouse.up()
    settle(page)
    dragged = camera(page)
    actual = aim(dragged, before["x"], before["y"])
    assert math.dist(actual, [before["left"] + before["width"] / 2 - 19,
                              before["top"] + before["height"] / 2 + 23]) < 1, (before, dragged, actual)
    # Test the wheel's anchor independently of screenPoint.
    x, y = x + 47, y - 35
    focal = (dragged["x"] + (x - dragged["left"] - dragged["width"] / 2) / dragged["z"],
             dragged["y"] + (y - dragged["top"] - dragged["height"] / 2) / (dragged["z"] * PITCH))
    if touch and chromium:
        cdp = page.context.new_cdp_session(page)
        for kind, width in [("touchStart", 40), ("touchMove", 45), ("touchMove", 49), ("touchEnd", 0)]:
            fingers = [{"x": x + direction * width, "y": y, "id": index}
                       for index, direction in enumerate((-1, 1))] if width else []
            cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": fingers})
        cdp.detach()
        gesture = "pinch"
    elif touch:
        # Playwright's mobile WebKit has no mouse wheel or two-pointer driver.
        # Use the actual zoom control and verify the camera centre stays put.
        x, y = dragged["left"] + dragged["width"] / 2, dragged["top"] + dragged["height"] / 2
        focal = dragged["x"], dragged["y"]
        page.locator("#zoom-in").tap()
        gesture = "zoom button"
    else:
        page.mouse.move(x, y)
        page.mouse.wheel(0, -100)
        gesture = "wheel"
    page.wait_for_function("() => probe.chart.z > 35", timeout=2500)
    settle(page)
    after = camera(page)
    error = math.dist(aim(after, *focal), (x, y))
    assert error <= 1, (gesture, dragged, after, error)
    assert page.evaluate("window.hexPicks") == [], "gesture issued an order"
    return {"gesture": gesture, "anchorError": error}


def sprite_picks(page, touch):
    """Hit the capital's pennant and a transparent corner over the same NE cell."""
    page.evaluate("""() => {
      probe.chart.onGround = probe.chart.targeting = false;
      window.objectPicks.length = 0;
    }""")
    c = camera(page)
    x, y = aim(c, 496 * SQ, 496 * 1.5)
    width = SQ * c["z"]
    # Measured in hex widths on the near-scale plate. Neither the hit list
    # nor the sprite alpha mask is involved in choosing the test coordinates.
    targets = [
        (.29, -.398, CAPITAL, None, True),                  # flag over NE
        (.46, -.398, CAPITAL - STRIDE, None, False),       # immediately to its right
        (.30, .33, CAPITAL, None, True),                    # town name
        (-.58, -.72, CAPITAL - STRIDE - 1, "company-1", False),
    ]
    for dx, dy, *_ in targets:
        (page.touchscreen.tap if touch else page.mouse.click)(round(x + width * dx), round(y + width * dy))
    expected = [{"k": k, "unit": unit, "city": city} for _, _, k, unit, city in targets]
    actual = page.evaluate("window.objectPicks")
    assert actual == expected, {"targets": expected, "actual": actual}
    return actual


def minimap(page):
    """Check that the view rectangle includes the extra rows from projection."""
    c = camera(page)
    extent = page.evaluate("probe.chart.miniExtent")
    assert math.isclose(2 * extent["halfHeight"], c["height"] / (1.5 * PITCH * c["z"]), abs_tol=.001)
    assert math.isclose(2 * extent["halfWidth"], c["width"] / (SQ * c["z"]), abs_tol=.001)
    box = page.locator("#mini").bounding_box()
    if not box:
        return {"frame": extent, "drag": "hidden at this viewport"}
    x, y = round(box["x"] + box["width"]/2), round(box["y"] + box["height"]/2)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 9, y - 7)
    page.mouse.up()
    settle(page)
    after = camera(page)
    assert math.isclose(after["x"] - c["x"], 9 * SQ * extent["span"] / box["width"], abs_tol=.01)
    assert math.isclose(after["y"] - c["y"], -7 * 1.5 * extent["span"] / box["height"], abs_tol=.01)
    return {"frame": extent, "drag": [9, -7]}


def visibility(page, output, label, save):
    """The same rider goes from memory to view to fog, then returns unseen."""
    page.mouse.move(1, 1)
    page.evaluate("""() => {
      const c = probe.chart;
      c.onGround = c.targeting = false;
      c.go(507378);
      c.z = 30;
      c.paint();
    }""")
    settle(page)
    initial = page.evaluate("probe.world.companies['raiders-6'].k")
    assert initial == 507379
    frames = {}
    for state, key in [("remembered", initial), ("visible", 507378), ("unknown", 505333), ("returned", initial)]:
        result = page.evaluate("""k => {
          const {chart:c, world, mapSnapshot} = probe;
          const unit = world.companies['raiders-6'];
          unit.k = k;
          const snapshot = mapSnapshot();
          c.update(snapshot, true);
          c.paint();
          const t = c.data.get(k);
          const [x,y] = c.screenPoint(k);
          return {contact:snapshot.contacts.some(u => u.id === unit.id),
                  unit:t?.units?.some(u=>u.id===unit.id) ?? false,
                  known:t?.v ?? false, memory:t?.rememberedOnly ?? false,
                  inFrame:x>0 && x<c.el.clientWidth && y>0 && y<c.el.clientHeight};
        }""", key)
        assert result["contact"] == result["unit"] == (state == "visible"), (state, result)
        assert result["known"] == (state != "unknown") and result["inFrame"], (state, result)
        assert result["memory"] == (state in ("remembered", "returned")), (state, result)
        settle(page)
        if save:
            page.locator("#map-zone").screenshot(path=output / f"fog-{label}-{state}.png")
        # Compare canvas pixels only. The changing system clock and UI are not
        # part of the proof. Hash all overlays too, including the mini-map.
        layers = page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('#map-zone canvas')]
            .map(canvas => [canvas.id, canvas.toDataURL()]))""")
        digests = {name: hashlib.sha256(base64.b64decode(url.split(",")[1])).hexdigest()
                   for name, url in layers.items()}
        frames[state] = {"key": key, "snapshot": result, "layers": digests}
    old = frames["remembered"]["layers"]
    for field in ("map", "mini"):
        assert old[field] != frames["visible"]["layers"][field], (field, "positive control failed")
    for state in ("unknown", "returned"):
        changed = [name for name, digest in old.items() if frames[state]["layers"][name] != digest]
        assert not changed, ("hidden rider changed pixels", state, changed)
    return frames


def hidden_works(page):
    """Keep the other end of the road visible to catch dangling segments."""
    page.locator('#layer [data-layer=territory]').click()
    settle(page)
    result = page.evaluate("""() => {
      const {world, chart:c, mapSnapshot} = probe;
      const remembered = 506355, junction = 507378, visible = 507377;
      const house = 'silver-shore';
      const frame = () => {
        c.update(mapSnapshot(), true);
        c.paint();
        return Object.fromEntries([...document.querySelectorAll('#map-zone canvas')]
          .map(canvas => [canvas.id, canvas.toDataURL()]));
      };
      const occupied = [remembered, junction, visible].some(k => world.roads[k] || world.outposts[k]);
      if (occupied) throw Error('Expected unoccupied ground for the road test');
      try {
        world.roads[junction] = house;
        const base = frame();
        const territory = [...c.data.values()].some(t => t.overlay);
        const examine = k => {
          const current = frame(), tile = c.data.get(k);
          const [x,y] = c.screenPoint(k);
          return {
            key:k, inFrame:x>0 && y>0 && x<c.el.clientWidth && y<c.el.clientHeight,
            known:tile.v, remembered:tile.rememberedOnly, road:!!tile.work?.road,
            post:!!tile.postKind, outline:!!tile.owner, overlay:!!tile.overlay,
            changed:Object.keys(base).filter(id => base[id] !== current[id]),
          };
        };
        const exercise = k => {
          world.roads[k] = {house};
          const road = examine(k);
          world.outposts[k] = {house, k, kind:'watchtower', city:world.houses[house].capital, supply:100};
          const post = examine(k);
          delete world.roads[k]; delete world.outposts[k];
          return {road,post};
        };
        return {territory, hidden:exercise(remembered), visible:exercise(visible)};
      } finally {
        for (const k of [junction, remembered, visible]) {
          delete world.roads[k]; delete world.outposts[k];
        }
        c.update(mapSnapshot(), true);
        c.paint();
      }
    }""")
    assert result["territory"]
    for level in result["hidden"].values():
        assert level["known"] and level["remembered"] and level["inFrame"], level
        assert not any(level[k] for k in ("road", "post", "outline", "overlay", "changed")), level
    for level in result["visible"].values():
        assert not level["remembered"] and level["inFrame"] and level["road"] and "map" in level["changed"], level
    control = result["visible"]["post"]
    assert control["post"] and control["outline"] and control["overlay"], control
    return result


def burst_visibility(page):
    """Inject already queued effects, as if sight changed before the frame."""
    result = page.evaluate("""() => {
      const c = probe.chart, canvas = c.effects, ctx = canvas.getContext('2d');
      const start = 507378, seen = 507377, remembered = 507379;
      const sample = (from, to) => {
        const now = performance.now();
        c.bursts = [{from, to, born:now-350, hit:3, loss:2, seq:1}];
        c.paintEffects(now);
        cancelAnimationFrame(c.fxFrame);
        c.fxFrame = 0;
        const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
        let painted = 0;
        for (let i=3;i<pixels.length;i+=4) if (pixels[i]) painted++;
        return {from, to, retained:c.bursts.length, painted};
      };
      const result = {
        visible:sample(start,seen), hiddenTarget:sample(start,remembered),
        hiddenSource:sample(remembered,start)
      };
      c.bursts = [];
      c.paintEffects(performance.now());
      return result;
    }""")
    assert result["visible"]["retained"] == 1 and result["visible"]["painted"] > 0, result
    for endpoint in ("hiddenSource", "hiddenTarget"):
        assert result[endpoint]["retained"] == result[endpoint]["painted"] == 0, result
    return result


def scenario(page, name, width, height, output):
    touch = width < 600
    for selector in ("#close-desk", "#practice-dismiss"):
        if page.locator(selector).is_visible():
            page.locator(selector).click()
    page.evaluate("""k => {
      const c = probe.chart;
      c.fjord.enabled = true;
      c.fjord.pitch = .80;
      c.go(k);
    }""", CAPITAL)
    settle(page)
    result = {"viewport": [width, height], "browser": name, "centers": center_checks(page)}
    result["gesture"] = gestures(page, name == "chromium", touch)
    result["edges"] = [edges(page, touch)]
    resized = {"width": height, "height": width} if touch else {"width": width - 113, "height": height - 79}
    page.set_viewport_size(resized)
    settle(page)
    result["resized"] = resized
    result["edges"].append(edges(page, touch))
    page.set_viewport_size({"width": width, "height": height})
    for z in [16, 80]:
        page.evaluate("([k,z]) => { const c=probe.chart; c.go(k); c.z=z; c.paint(); }", [CAPITAL, z])
        settle(page)
        result["edges"].append(edges(page, touch))
    result["objects"] = sprite_picks(page, touch)
    result["minimap"] = minimap(page)
    result["visibility"] = visibility(page, output, f"{name}-{width}", width in (1440, 390))
    result["hiddenWorks"] = hidden_works(page)
    result["bursts"] = burst_visibility(page)
    return result


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as work, sync_playwright() as pw:
        file = Path(work) / "instrumented.html"
        digest = instrument(args.html, file)
        report = []
        for name, sizes in [("chromium", CHROMIUM_SIZES), ("webkit", WEBKIT_SIZES)]:
            with getattr(pw, name).launch(executable_path=args.chromium if name == "chromium" else None) as browser:
                for width, height, dpr in sizes:
                    with browser.new_context(offline=True, viewport={"width": width, "height": height},
                                             locale="ru-RU", reduced_motion="reduce", device_scale_factor=dpr,
                                             is_mobile=width < 600, has_touch=width < 600) as context:
                        page = context.new_page()
                        errors = []
                        page.on("pageerror", lambda error: errors.append(str(error)))
                        page.clock.set_fixed_time(datetime(2026, 12, 14, 14, tzinfo=timezone.utc))
                        page.goto(file.as_uri() + '?fjord=quiet&pitch=0.8&relief=1')
                        page.wait_for_function("() => window.probe?.chart?.fjord", timeout=5000)
                        try:
                            result = scenario(page, name, width, height, args.output)
                            result["htmlSha256"] = digest
                            assert not errors, errors
                        except Exception:
                            page.screenshot(path=args.output / f"geometry-{name}-{width}-error.png")
                            raise
                        report.append(result)
                        print("OK", name, width, "×", height, "DPR", dpr, flush=True)
                        (args.output / "fjord-geometry.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--chromium")
    run(parser.parse_args())
