"""Playwright smoke test for committed solo events. Uses a disposable server.
python test/ui_quality/atlas_motion.py --browser chromium --out /tmp/atlas-frames
Use CHROME or WEBKIT_EXECUTABLE for system installations. --video captures real UI.
"""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import statistics
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


@contextmanager
def session(keys):
    with TemporaryDirectory(prefix="atlas-tests-") as folder:
        result = json.loads(subprocess.check_output([
            "node", Path(__file__).with_name("atlas_seed.mjs"), folder, *keys
        ], cwd=ROOT))
        proc = subprocess.Popen(["node", "server.mjs"], cwd=ROOT, stdout=subprocess.PIPE, text=True,
                                env=dict(os.environ, HOST="127.0.0.1", ASGARD_DATA=folder, PORT="0"))
        try:
            port = proc.stdout.readline().strip().split()[-1]
            yield "http://127.0.0.1:" + port, result["cookies"]
        finally:
            proc.terminate()
            proc.wait(timeout=10)


SAMPLE = """() => {
  window.sample = {frames:[], starts:0};
  const main = document.querySelector('main');
  new MutationObserver(() => {
    if (main.dataset.playing) {
      sample.starts++;
      sample.start = performance.now();
      const tick = () => {
        if (!main.dataset.playing) return;
        sample.frames.push(performance.now() - sample.start);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } else if (sample.start) sample.end = performance.now() - sample.start;
  }).observe(main, {attributes:true,attributeFilter:['data-playing']});
}"""


def run(browser, url, token, w, h, mode, scenario, speed, movie):
    mobile = w <= 700
    options = dict(viewport=dict(width=w, height=h), has_touch=mobile,
                   reduced_motion="reduce" if speed == "reduced" else "no-preference")
    if movie:
        options.update(record_video_dir=movie.parent, record_video_size=options["viewport"])
    ctx = browser.new_context(**options)
    ctx.add_cookies([dict(name="asgard_solo", value=token, url=url)])
    page = ctx.new_page()
    errors, posts = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: posts.append(r.post_data_json) if r.method == "POST" and "/api/solo" in r.url else None)
    page.set_default_timeout(8000)
    page.add_init_script("localStorage.setItem('asgard.diorama.view.1',JSON.stringify({mode:'" + mode + "'}));")
    page.goto(url + "/kingdom?solo=1")
    page.wait_for_function("!!document.querySelector('#map').centerHex && document.querySelector('#season b')")
    expect(page.locator("#display-mode")).to_have_value(mode)
    page.wait_for_timeout(700)
    page.evaluate(SAMPLE)
    click = page.tap if mobile else page.click
    if scenario == "defer":
        click('[data-solo="threads"]')
        click('[data-solo="verdandi"]')
    elif scenario == "final":
        click('[data-solo="refuse"]')
    elif scenario == "error":
        page.route("**/api/solo?*", lambda r: r.fulfill(status=503,json={"error":"Проверка недоступности"})
                   if r.request.method=="POST" else r.continue_())
        click("#solo-turn")
        expect(page.locator("#feedback")).to_contain_text("Проверка недоступности")
        assert page.evaluate("sample.starts") == 0 and len(posts) == 2 and posts[0] == posts[1]
        assert not errors
        ctx.close()
        return {}, {"network":"same request twice, no animation"}
    if movie:
        page.wait_for_timeout(480)
    with page.expect_response(lambda r: r.request.method == "POST" and "/api/solo" in r.url) as pending:
        if scenario == "double":
            page.dblclick("#solo-turn",delay=22)
        else:
            click('[data-solo="confirm"]' if scenario in ("defer","final") else "#solo-turn")
    reply = pending.value.json()
    events = reply["effects"]["events"]
    kinds = [e["kind"] for e in events]
    if scenario == "march":
        assert kinds.count("move")==3 and "completion" in kinds
        expect(page.locator("#turn-lines")).to_contain_text("Вместимость провизии +400")
    if scenario == "defer":
        assert "year" in kinds and "winter" not in kinds
        expect(page.locator("#turn-lines")).to_contain_text("Старый долг")
    if scenario == "due":
        assert "winter" not in kinds and "year" not in kinds
        expect(page.locator('[data-solo="refuse"]')).to_be_visible()
    if scenario == "winter":
        assert "winter" in kinds and "year" in kinds
        expect(page.locator("#turn-lines")).to_contain_text("Год 1 завершён")
    if scenario == "final":
        assert "saga" in kinds and reply["tribute"]["phase"] == "lost"
        expect(page.locator('[data-solo="new"]')).to_be_enabled()
        expect(page.locator(".turn-year")).to_have_count(0)
    if scenario == "stop":
        assert any(e.get("reason") for e in events)
    if scenario == "deed":
        assert "deed" in kinds
        expect(page.locator("#turn-lines")).to_contain_text("Слава")
    if speed == "skip":
        page.wait_for_timeout(140)
        if mobile:
            click("#turn-skip")
        else:
            page.locator("#map").focus()
            page.keyboard.press("Space")
        expect(page.locator("#turn-report")).to_be_hidden()
    page.wait_for_timeout(1650 if not movie else 2050)
    stats = page.evaluate("sample")
    assert stats["starts"] == (0 if speed == "reduced" else 1), stats
    frames = [0,*stats["frames"]]
    dt = sorted(b-a for a,b in zip(frames,frames[1:]))
    timing = dict(size=f"{w}x{h}",mode=mode,case=scenario,speed=speed,
                  events=kinds,frames=len(dt),median=round(statistics.median(dt),1) if dt else 0,
                  p95=round(dt[int((len(dt)-1)*.95)],1) if dt else 0,ms=round(stats.get("end",0)))
    assert len(posts)==1,posts
    if scenario == "double":
        duplicate=page.request.post(url+'/api/solo',data=posts[0]).json()
        assert "effects" not in duplicate and duplicate["revision"]==reply["revision"]
        page.reload()
        expect(page.locator("#solo-turn")).to_be_visible()
        expect(page.locator("#turn-report")).to_be_hidden()
        assert not page.locator("main").get_attribute("data-playing")
    assert not errors, errors
    latest = page.request.get(url+'/api/solo').json()
    assert "effects" not in latest and latest["revision"] == reply["revision"]
    world=latest["world"]
    state=dict(tribute=latest["tribute"],stock=world["house"]["stock"],glory=world["house"]["accounts"]["glory"],
               tick=world["tick"],pulse=world.get("pulse"),companies=world["companies"],cities=world["cities"])
    video = page.video
    ctx.close()
    if movie:
        video.save_as(movie)
        video.delete()
    return state,timing


def main():
    cli=argparse.ArgumentParser()
    cli.add_argument("--browser",choices=["chromium","webkit"],default="chromium")
    cli.add_argument("--out",type=Path,required=True)
    cli.add_argument("--video",action="store_true")
    cli.add_argument("--cases",nargs="+")
    args=cli.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    results=[]
    with sync_playwright() as pw:
        exe=os.environ.get("CHROME" if args.browser=="chromium" else "WEBKIT_EXECUTABLE")
        flags=["--enable-gpu","--use-angle=metal"] if args.browser=="chromium" and os.uname().sysname=="Darwin" else []
        browser=getattr(pw,args.browser).launch(executable_path=exe,args=flags)
        common=["march","stop","winter","defer","deed","final","skip","reduced","flat"]
        cases=args.cases or (common if args.video else common+["multiple","loop","due","double","error"])
        for width,height in [(1440,900),(390,844)]:
            reference=None
            for key in cases:
                speed=key if key in ["skip","reduced"] else "normal"
                name="march" if key in ["skip","reduced","double","error","flat"] else key
                mode="2d" if key in ["flat","loop","multiple"] else "3d"
                film=args.out/f"{key}-{width}.webm" if args.video else None
                with session([name]) as (url,cookies):
                    state,timing=run(browser,url,cookies[name],width,height,mode,
                                     key if key in ["double","error"] else name,speed,film)
                if name=="march" and state:
                    if reference is None: reference=state
                    assert reference==state, [k for k in state if reference[k]!=state[k]]
                print(timing,flush=True)
                results.append(timing)
                (args.out/(args.browser+'.json')).write_text(json.dumps(results,ensure_ascii=False,indent=2))
        browser.close()


if __name__=="__main__":
    main()
