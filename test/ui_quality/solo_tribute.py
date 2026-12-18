"""Validate real solo sessions on isolated local SQLite. Never touches a live game.
Usage from repository root: python test/ui_quality/solo_tribute.py --out /tmp/tribute-ui
Fixtures cover year five, mixed payment in year 21 and very large debts.
"""
import argparse
import os
from pathlib import Path
import subprocess
from uuid import uuid4
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]

# Build deterministic cases in this script's private temporary database. This is
# not a backup or an import API. These states are excluded from balance metrics.
FIXTURE = """
import { DatabaseSync } from 'node:sqlite';
import { deflateSync,inflateSync } from 'node:zlib';
import { soloAdvance } from './solo-engine.mjs';
import { tributeCommand,tributeRequirement } from './public/tribute-rules.mjs';
import { indexKingdom } from './public/kingdom-index.mjs';
import { cityInfluence } from './public/kingdom-engine.mjs';
const [path,game,scenario] = process.argv.slice(1);
const db = new DatabaseSync(path);
const slot = db.prepare('SELECT state FROM solo_runs WHERE game=?').get(game);
const w = JSON.parse(inflateSync(slot.state));
indexKingdom(w,cityInfluence);
const pay = amounts => tributeCommand(w,{type:'tribute', year:w.tribute.year, action:'pay', amounts});
if (scenario==='mixed') {
  Object.assign(w.tribute.bill,tributeRequirement(21));
  Object.assign(w.tribute,{year:21,turn:11,winters:20});
  w.tribute.bill.remaining=w.tribute.bill.target;
  Object.assign(w.houses.solo.stock,{provisions:377.1,silver:876});
  w.tick=251; w.pulse=w.tick*12;
} else if (scenario==='long') {
  Object.assign(w.tribute.bill,tributeRequirement(501));
  w.tribute.year = 501;
  w.tribute.bill.remaining = w.tribute.bill.target;
  w.tick = 6000; w.pulse = 72000;
} else {
  for (const cost of [24,60,96,132]) {
    for (let i=0; i<12; i++) soloAdvance(w);
    const key = cost===96 ? 'silver' : 'timber';
    pay({[key]:cost===96 ? 48 : cost});
  }
  const due = scenario !== 'shortage';
  for (let i=0; i<(due?12:10); i++) soloAdvance(w);
  pay({timber:120});
  Object.assign(w.houses.solo.stock,{timber:due?120:24, iron:due?12:8, provisions:190, stone:55, silver:64});
  w.tribute.anger=20;
}
db.prepare('UPDATE solo_runs SET state=? WHERE game=?').run(deflateSync(JSON.stringify(w)),game);
db.close();
"""


def exercise(browser, base, database, node, out, width, height):
    out.mkdir(parents=True, exist_ok=True)
    mobile = width <= 700
    page = browser.new_page(viewport={"width": width, "height": height}, has_touch=mobile)
    page.set_default_timeout(10_000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    endpoint = base + '/api/solo'
    path = base + '/kingdom?solo=1'
    loc = page.locator
    page.request.get(endpoint)
    panel = loc('#selection')
    strip = loc('#open-offering')

    def click(selector):
        if mobile:
            # Consecutive intentional turns are distinct taps, not a double tap.
            if selector == '#solo-turn':
                page.wait_for_timeout(220)
            loc(selector).tap()
        else:
            loc(selector).click()

    def action(kind):
        click(f'[data-solo="{kind}"]')

    def screenshot(label):
        expect(loc('#solo-strip')).to_be_visible()
        page.wait_for_timeout(160)
        assert not errors, errors
        assert page.evaluate("""() => {
            const over = e => e.scrollWidth > e.clientWidth + 1;
            const tests = ['#selection','#offering-actions','#solo-strip','body','.kingdom-bar'];
            return !tests.some(s => over(document.querySelector(s)));
        }"""), label + ': horizontal overflow'
        page.screenshot(path=out/f'{width}-{label}.png')

    def new(scenario):
        snapshot = page.request.get(endpoint + '?summary=1').json()
        response = page.request.post(endpoint, data={
            'requestId': f'new-{scenario}-{uuid4().hex}', 'action': 'new', 'seed':571,
            'revision':snapshot['revision'], 'gameId':snapshot['gameId']})
        assert response.ok, response.text()
        state = response.json()
        if scenario in ['due', 'shortage', 'long', 'mixed']:
            subprocess.run([node, '--input-type=module', '-e', FIXTURE, str(database),
                            state['gameId'], scenario], cwd=ROOT, check=True)
        page.goto(path)
        expect(strip).to_be_visible()
        page.wait_for_function("!!document.querySelector('#map').centerHex")
        page.wait_for_timeout(300)

    new("fresh")
    expect(strip).to_contain_text("До дани 12 ходов")
    expect(loc('#practice-guide')).to_be_hidden()
    screenshot('map')
    print('  actual display',loc('#display-mode').input_value(),loc('#map-status').text_content(),flush=True)
    if mobile:
        click('#solo-layers')
        expect(loc('#layer')).to_be_visible()
        click('[data-layer="resources"]')
        expect(loc('#layer')).to_be_hidden()
        click('#solo-layers')
        click('[data-layer="standard"]')
    center = loc('#map').evaluate('e=>e.centerHex()')
    strip.focus()
    page.keyboard.press("Enter")
    expect(panel).to_contain_text("Дань Фрейру")
    loc('#give-provisions').fill("1")
    expect(loc('[data-solo="pay"]')).to_be_disabled()
    page.keyboard.press("Escape")
    expect(strip).to_be_focused()
    assert center == loc('#map').evaluate('e=>e.centerHex()')
    click('#open-settings')
    loc('#display-mode').select_option('2d')
    click('#kingdom-settings form button')
    screenshot('map-2d')
    if not mobile:
        loc('#solo-turn').hover()
        expect(loc('#game-tooltip')).to_contain_text("12 переходов")
    click('#open-settings')
    loc('#display-mode').select_option('3d')
    click('#kingdom-settings form button')

    new('mixed')
    click('#open-offering')
    action('fill-provisions')
    action('fill-silver')
    action('fill-silver')
    expect(loc('#give-provisions')).to_have_value('374')
    expect(loc('#give-silver')).to_have_value('63')
    expect(loc('[data-solo="pay"]')).to_contain_text('313')
    screenshot('mixed')
    loc('#give-provisions').fill('376')
    action('fill-silver')
    expect(loc('#give-provisions')).to_have_value('376')
    expect(loc('#give-silver')).to_have_value('62')
    action('fit')
    action('pay')
    action('confirm')
    expect(panel).to_contain_text('Дань покрыта')
    after = page.request.get(endpoint).json()['tribute']
    assert after['bill']['paid']=='313' and after['stock']['silver']==813
    assert abs(after['stock']['provisions']-3.1)<1e-6

    new('shortage')
    click('#open-offering')
    expect(panel).to_contain_text('Не хватает сейчас · 12 — 4 железа или 12 древесины')
    expect(loc('[data-solo="refuse"]')).to_have_count(0)
    expect(loc('[data-solo="threads"]')).to_have_count(0)
    action('fill-timber')
    action('fill-iron')
    expect(loc('[data-solo="pay"]')).to_contain_text('48')
    screenshot('shortage')
    action('pay')
    expect(panel).to_contain_text('168 / 180')
    action('confirm')
    expect(strip).to_contain_text('168 / 180')
    page.reload()
    expect(strip).to_contain_text('168 / 180')

    new('due')
    expect(panel).to_contain_text('Гнев 20 → 40')
    loc('#give-timber').fill('60')
    expect(loc('#gift-preview')).to_contain_text('60 древесины')
    expect(loc('#gift-preview')).to_contain_text('Гнев 20 → 10')
    screenshot('payment')
    loc('#give-timber').fill('24')
    loc('#give-iron').fill('12')
    action('pay')
    expect(panel).to_contain_text('96 древесины')
    page.keyboard.press('Escape')
    expect(strip).to_contain_text('120 / 180')
    action('threads')
    expect(panel).to_contain_text('Верданди')
    expect(panel).to_contain_text('Скульд')
    expect(panel).to_contain_text('Урд')
    if mobile:
        click('.desk-grip')
        expect(loc('.kingdom-desk')).to_have_attribute('data-size','full')
    screenshot('threads')
    action('skuld')
    expect(panel).to_contain_text('до 90')
    action('confirm')
    expect(strip).to_contain_text('0 / 46')

    new('due')
    action('threads')
    action('verdandi')
    action('confirm')
    expect(strip).to_contain_text('Отсрочка · 3 хода')
    page.reload()
    expect(strip).to_contain_text('Отсрочка · 3 хода')
    expect(loc('[data-solo="threads"]')).to_have_count(0)
    for i in range(3):
        click('#solo-turn')
        expect(loc('#season')).to_contain_text(f'Ход {i+1} / 12')
    expect(loc('[data-solo="threads"]')).to_have_count(0)
    action('fill-timber')
    action('pay')
    action('confirm')
    expect(strip).to_contain_text('До дани 9 ходов')

    new('long')
    click('#open-offering')
    screenshot('year-501')

    new('decline')
    for year in (1, 2):
        for i in range(12):
            click('#solo-turn')
            expect(loc('#season')).to_contain_text(f'Ход {i+1} / 12')
        expect(loc('[data-solo="refuse"]')).to_be_visible()
        action('refuse')
        action('confirm')
        expect(loc('#season')).to_contain_text(f'Год {year+1}')
    for i in range(3):
        click('#solo-turn')
        expect(loc('#season')).to_contain_text(f'Ход {i+1} / 12')
    expect(panel).to_contain_text('Последний срок')
    action('refuse')
    action('confirm')
    expect(panel).to_contain_text('Пережито зим · 1')
    expect(panel).to_contain_text('Отказ при достаточном запасе')
    page.reload()
    expect(panel).to_contain_text('Поражение')
    screenshot('saga')
    action('new')
    action('back')
    expect(panel).to_contain_text('Поражение')
    action('new')
    action('confirm')
    expect(strip).to_contain_text('До дани 12 ходов')
    # No WebGL 2 support. Exercise the normal fallback with the same save.
    page.add_init_script('''const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(kind,...args) {
            return kind === 'webgl2' ? null : get.call(this,kind,...args);
        }''')
    page.reload()
    expect(loc('#map-status')).to_contain_text('Включена классическая карта')
    expect(strip).to_contain_text('До дани 12 ходов')
    # A double-click on a fast local server must advance once.
    loc('#solo-turn').dblclick()
    expect(loc('#season')).to_contain_text('Ход 1 / 12')
    page.wait_for_timeout(250)
    assert page.request.get(endpoint + '?summary=1').json()['summary']['turn'] == 1
    assert not errors, errors
    page.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--node', default='node')
    ap.add_argument('--chromium')
    ap.add_argument('--webkit')
    ap.add_argument('--engine', choices=['chromium','webkit'])
    ap.add_argument('--width', type=int)
    args = ap.parse_args()
    with TemporaryDirectory() as temporary, sync_playwright() as pw:
        proc = subprocess.Popen([args.node, 'server.mjs'], cwd=ROOT, stdout=subprocess.PIPE,
                                text=True, env={**os.environ,'ASGARD_DATA':temporary,
                                                'HOST':'127.0.0.1','PORT':'0'})
        try:
            base = 'http://127.0.0.1:' + proc.stdout.readline().strip().split()[-1]
            for engine in ([args.engine] if args.engine else ['chromium','webkit']):
                browser = getattr(pw,engine).launch(executable_path=getattr(args,engine))
                try:
                    for width,height in [(1440,900),(1366,768),(390,844),(360,800)]:
                        if args.width and width != args.width:
                            continue
                        print(engine,width,height,flush=True)
                        exercise(browser,base,Path(temporary)/'world.sqlite',args.node,
                                 args.out/engine,width,height)
                finally:
                    browser.close()
        finally:
            proc.terminate()
            proc.wait(timeout=10)


if __name__ == '__main__':
    main()
