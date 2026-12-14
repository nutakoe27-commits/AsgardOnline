"""Compare the two Midgard map projections on copies of one real public save.

Run from the checkout with Python Playwright, e.g.
python3 test/ui_quality/fjord_shared.py /tmp/asgard-public
"""
import argparse
import json
import math
from pathlib import Path
import shutil
import sqlite3
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from clan_development import GameClock, game_state, map_session, viewport_options
from kingdom import choose_offset, shared_server
from management_workspace import open_nav, owned_city, owned_units, post_from_ui


REALM = 'kingdom-midgard'
NAME = 'Вестфьорд'
WIDTH = 1024


def observe_board(page):
    """Use Chromium's queryObjects as in map_samples. Read the actual board, no JS patches."""
    cdp = page.context.new_cdp_session(page)
    try:
        proto = cdp.send('Runtime.evaluate', {'expression': """
          (async () => {
            const url = performance.getEntriesByType('resource').find(e => e.name.includes('/league-board.mjs'));
            return (await import(url.name)).Chart.prototype;
          })()""", 'awaitPromise': True})['result']['objectId']
        objects = cdp.send('Runtime.queryObjects', {'prototypeObjectId': proto})['objects']['objectId']
        cdp.send('Runtime.callFunctionOn', {'objectId': objects, 'functionDeclaration': """
          function(){ window.qualityChart = this.find(c => c.el === document.getElementById('map')); }
        """})
    finally:
        cdp.detach()
    page.wait_for_function('() => qualityChart.kingdomAtlas && !!qualityChart.fjord')


def check_projection(page, relief):
    page.wait_for_function('mode => Boolean(qualityChart.relief) === mode', arg=relief)
    pitch = page.evaluate('qualityChart.pitch')
    expected = .8 if relief else 1
    assert pitch == expected, pitch
    return expected


def input_at(page, dx, dy, pitch):
    choose_offset(page, map_session(page)['zoom'], dx, dy, pitch=pitch, touch=page.viewport_size['width'] < 700)


def seed_save(args, root, browser):
    data = root / 'seed'
    data.mkdir()
    clock = GameClock(root / 'start')
    with shared_server(args, data, clock.path) as origin, browser.new_context() as context:
        response = context.request.post(origin + '/api/account/register',
                                        data={'name': NAME, 'password': 'local-only-asgard-test'})
        assert response.ok, response.text()
        page = context.new_page()
        page.goto(origin + '/#worlds/open')
        page.get_by_role('link', name='Условия высадки', exact=True).click()
        page.locator('#surface a[href$="world=kingdom-midgard"].primary').click()
        expect(page.get_by_role('heading', name=NAME)).to_be_visible()
        page.screenshot(path=args.output / 'public-landing.png', animations='disabled')
        return context.cookies(), clock.now, game_state(context, origin, REALM)


def verify_navigation(page, relief, width):
    old = map_session(page)
    assert old['mapView'] == 'unit'
    for layer in ['resources', 'territory', 'war', 'supply', 'trade', 'standard', 'resources']:
        button = page.locator('#layer [data-layer=' + layer + ']')
        button.click()
        expect(button).to_have_attribute('aria-pressed', 'true')
    for test in (not relief, relief):
        toggle = page.locator('#fjord-switch')
        toggle.tap() if width < 700 else toggle.click()
        check_projection(page, test)
        assert old == map_session(page)
        expect(button).to_have_attribute('aria-pressed', 'true')
        assert page.evaluate('qualityChart.unit') == old['selectedUnit']
    page.locator('#layer [data-layer=standard]').click()
    if width >= 700:
        mini = page.locator('#mini')
        expect(mini).to_be_visible()
        mini.click(position={'x': 73, 'y': 41})
        moved = map_session(page)
        assert moved['x'] > old['x'] and moved['y'] < old['y']
        mini.press('ArrowDown')
        assert abs(map_session(page)['y'] - moved['y'] - 1.5) < .001
        page.wait_for_function("""() => {
            const c=qualityChart, m=c.miniExtent;
            return Math.abs(m.cx*Math.sqrt(3)-c.x)<.001 && Math.abs(m.cy*1.5-c.y)<.001 &&
              Math.abs(m.halfHeight-c.el.clientHeight/(3*c.pitch*c.z))<.001;
        }""")
        page.locator('#capital').click()
        page.locator('#return-unit').click()
        assert old == map_session(page)
    else:
        expect(page.locator('#mini')).to_be_hidden()
    open_nav(page, '#commerce')
    expect(page.locator('main')).to_have_attribute('data-screen', 'commerce')
    page.go_back()
    expect(page.locator('#selection [data-action=march]')).to_be_visible()
    assert old == map_session(page)
    page.reload()
    expect(page.locator('#selection [data-action=march]')).to_be_visible()
    observe_board(page)
    check_projection(page, relief)
    assert old == map_session(page)
    return old


def check_far_grid(page, url, capital, width, output, capture):
    """A hex outside the server's 20-ring response gets a neutral grid, never invented terrain."""
    page.goto(url + f'&tile={capital + 21 * WIDTH}')
    observe_board(page)
    page.wait_for_function('qualityChart.data.size === 1 + 3*20*21')
    page.locator('#close-desk').click()
    for _ in range(6):
        page.locator('#zoom-out').click()
    assert map_session(page)['zoom'] == 16
    capture('far')
    stats = page.evaluate("""cap => {
        const c = qualityChart, el = c.el, w = el.clientWidth, h = el.clientHeight;
        const dpr = el.width / w, image = c.a.getImageData(0,0,el.width,el.height).data;
        const red = (x,y) => image[(Math.floor(y*dpr) * el.width + Math.floor(x*dpr))*4];
        const out = {w,h,loaded:c.data.size,centres:0,unloaded:0,sampled:0,grid:0,
                     capitalInData:c.data.has(cap),capitalPoint:c.screenPoint(cap)};
        const mid = c.hit(w/2,h/2), half = c.z*Math.sqrt(3)/2;
        for (let dy=-40;dy<=40;dy++) for (let dx=-40;dx<=40;dx++) {
            const k = mid + dy*1024 + dx, [x,y] = c.screenPoint(k);
            if (x<0 || y<0 || x>=w || y>=h) continue;
            out.centres++;
            if (c.data.has(k)) continue;
            out.unloaded++;
            // Compare the vertical hex edge against paper on either side.
            const edge = x < w/2 ? x+half : x-half;
            out.sampled++;
            const ink = Math.min(red(edge-1/dpr,y),red(edge,y),red(edge+1/dpr,y));
            if ((red(edge-4,y)+red(edge+4,y))/2 - ink > 2) out.grid++;
        }
        return out;
    }""", capital)
    (output / f'after-{width}-far.json').write_text(json.dumps(stats, indent=2)+'\n')
    assert not stats['capitalInData'], stats
    if width == 1440:
        assert stats['unloaded'] > 0, stats
    assert stats['grid'] >= .99 * stats['unloaded'], stats
    page.locator('#capital').click()
    page.wait_for_function('k => qualityChart.data.get(k)?.c?.capital', arg=capital)
    assert map_session(page)['selected'] == capital
    capture('recentered')


def journey(args, origin, context, clock, initial, width, relief):
    url = origin + f'/kingdom?mode=shared&world={REALM}&fjord=live&relief={int(relief)}'
    page = context.new_page()
    page.set_default_timeout(8_000)
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda req: requests.append(req.post_data_json['command'])
            if req.method == 'POST' and '/api/kingdom/order?' in req.url else None)
    page.add_init_script(f"Date.now = () => {clock.now};")
    page.add_init_script("if(location.hostname) localStorage.setItem('asgard.kingdom.hide-guide', '1');")
    prefix = f"{'after' if relief else 'before'}-{width}-"

    def capture(label):
        page.mouse.move(1, 1)
        page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
        page.screenshot(path=args.output / (prefix + label + '.png'), animations='disabled')

    def current():
        return game_state(context, origin, REALM)

    def scout(state):
        return next(u for u in owned_units(state) if u['kind'] == 'scout')

    page.goto(url)
    expect(page.get_by_role('heading', name=NAME)).to_be_visible()
    observe_board(page)
    pitch = check_projection(page, relief)
    start = current()
    for field in ('house', 'cities', 'companies', 'region', 'pulse', 'nextPulseAt'):
        assert start[field] == initial[field], field
    capital = owned_city(start)['k']
    vein = capital + 1
    assert (capital // WIDTH) % 2 == 0
    assert page.evaluate('k => qualityChart.data.get(k).n', vein) == 'Iron'
    input_at(page, 1, 0, pitch)
    panel = page.locator('#selection')
    expect(panel.get_by_role('heading', name='Железное месторождение')).to_be_visible()
    assert map_session(page)['selected'] == vein
    panel.locator('[data-action=plot-build]').click()
    post_from_ui(page, panel.locator('[data-order=develop][data-kind=mine]'))
    expect(panel.locator('.plot-order')).to_contain_text('Железная шахта')
    mine = owned_city(current())['queue'][0]
    assert mine['kind'] == 'mine' and mine['plot'] == vein
    mine_eta = int(panel.locator('.plot-order [data-eta]').get_attribute('data-eta'))
    capture('mine')
    open_nav(page, '#army-nav')
    uid = scout(start)['id']
    panel.locator(f'[data-locate][data-company="{uid}"]').first.click()
    expect(panel.get_by_role('heading', name='Разведчики', exact=True)).to_be_visible()
    saved = verify_navigation(page, relief, width)
    panel.locator('[data-action=march]').click()
    # North-east across two cells. The starting district of a public world is inland.
    destination = capital + 1 - WIDTH
    input_at(page, 1.5, -1, pitch)
    tip = panel.locator('#route-preview')
    expect(tip).to_contain_text('около')
    preview = tip.inner_text()
    route = page.evaluate('qualityChart.plan.path')
    assert route[-1] == destination and len(route) == 2, (route, destination)
    assert f'{destination%WIDTH} / {destination//WIDTH}' in preview
    for test in (not relief, relief):
        page.locator('#fjord-switch').click()
        check_projection(page, test)
        assert page.evaluate('qualityChart.plan.path') == route
        assert tip.inner_text() == preview and map_session(page) == saved
    capture('route')
    reply = post_from_ui(page, panel.locator('[data-action=confirm-march]'))
    tasks = scout(reply.json())['orders']
    assert [task['k'] for task in tasks] == route
    expect(panel.locator('.unit-queue li').first).to_be_visible()
    eta = int(panel.locator('.unit-queue [data-eta]').last.get_attribute('data-eta'))
    assert eta == start['nextPulseAt'] + start['pulseMilliseconds']
    assert '10:00' in preview, preview
    page.goto('about:blank')
    clock.now = eta - 1
    clock.advance(0)
    assert scout(current())['k'] == route[0]
    clock.now = eta
    clock.advance(0)
    arrived = current()
    assert scout(arrived)['k'] == destination and not scout(arrived)['orders']
    page.goto(url)
    auto = panel.locator('[data-action=auto-scout-start]')
    post_from_ui(page, auto)
    moving = scout(current())['autoScout']
    assert moving['status'] == 'moving'
    capture('scout')
    page.locator('#capital').click()
    post_from_ui(page, panel.locator('[data-order=build][data-kind=granary]'))
    assert [job['kind'] for job in owned_city(current())['queue']] == ['mine', 'granary']
    city_url = page.url
    page.goto('about:blank')
    clock.now += start['pulseMilliseconds']
    clock.advance(0)
    moved = current()
    new_k = scout(moved)['k']
    assert new_k != destination and new_k == moving['path'][0]
    gained = sorted(set(moved['region']['known']) - set(arrived['region']['known']))
    assert gained and set(gained) <= set(moved['region']['visible'])
    page.goto(city_url)
    page.get_by_role('button', name='Вернуться к дружине', exact=True).filter(visible=True).last.click()
    expect(panel.get_by_role('heading', name='Разведчики', exact=True)).to_be_visible()
    observe_board(page)
    assert map_session(page)['selectedUnit'] == uid and map_session(page)['selected'] == new_k
    assert page.evaluate('tiles => tiles.every(k => qualityChart.data.get(k)?.v)', gained)
    capture('return')
    page.goto('about:blank')
    clock.now = mine_eta
    clock.advance(0)
    assert any(p['kind'] == 'mine' and p['k'] == vein for p in current()['outposts'])
    page.goto(url + f'&tile={vein}')
    expect(panel.get_by_role('heading', name='Железная шахта')).to_be_visible()
    observe_board(page)
    assert page.evaluate('k => qualityChart.data.get(k).postKind', vein) == 'mine'
    assert map_session(page)['selected'] == vein
    capture('built')
    page.goto(url + '&tile=0')
    page.locator('#zoom-in').click()
    observe_board(page)
    check_projection(page, relief)
    edge = map_session(page)
    assert edge['x'] == edge['y'] == edge['selected'] == 0
    assert edge['zoom'] > saved['zoom']
    assert page.evaluate('qualityChart.data.get(0)?.g') == 'Fog'
    capture('edge')
    if relief:
        check_far_grid(page, url, capital, width, args.output, capture)
    assert len(requests) == 4 and [req['action'] for req in requests] == ['develop','march','auto-scout','build']
    assert not errors, errors
    return {'actions': requests, 'mine': mine['plot'], 'mineBuilt': mine_eta, 'preview': preview, 'route': route, 'eta': eta,
            'arrived': destination, 'autoScout': new_k, 'revealed': gained,
            'minimap': 'keyboard and click' if width >= 700 else 'hidden at mobile width',
            'camera': saved, 'edge': edge}



def coast_to_mountains(args, root, browser, cookies, initial, width, height, relief):
    """Exercise an explored district from the existing real relief fixture, isolated from the fresh save."""
    start = WIDTH * 662 + 735
    target = start + 9
    scout = next(unit for unit in owned_units(initial) if unit['kind'] == 'scout')
    world = json.loads(subprocess.check_output([args.node, 'test/fixtures/kingdom-atlas.mjs', scout['house']],
                                               cwd=args.server))
    capital = world['houses'][scout['house']]['capital']
    world['companies'][scout['id']] = {**scout, 'k': start, 'origin': capital}
    folder = root / f'atlas-{width}-{relief}'
    shutil.copytree(root / 'seed', folder)
    clock = GameClock(root / 'clock')
    clock.now = initial['now']
    clock.advance(0)
    with sqlite3.connect(folder / 'world.sqlite') as db:
        seq = db.execute('SELECT COALESCE(MAX(sequence), 0) FROM kingdom_journal').fetchone()[0]
        db.execute('UPDATE kingdom_checkpoint SET started=?, state=?, sequence=? WHERE id=1',
                   (clock.now - world['tick'] * 3600000, json.dumps(world), seq))
    db.close()
    with shared_server(args, folder, clock.path) as origin, browser.new_context(
            **viewport_options(width, height), device_scale_factor=3 if width == 390 else 1) as player:
        player.add_cookies(cookies)
        player.add_init_script(f"Date.now = () => {clock.now};")
        page = player.new_page()
        page.set_default_timeout(8_000)
        page.goto(origin + f'/kingdom?mode=shared&world={REALM}&fjord=live&relief={int(relief)}&unit=' + scout['id'])
        page.locator('#selection [data-action=march]').click()
        observe_board(page)
        pitch = check_projection(page, relief)
        if width < 700:
            for _ in range(4):
                page.locator('#zoom-out').tap()
        box = page.locator('#map').bounding_box()
        zoom = map_session(page)['zoom']
        # Centre the route by panning without changing the order.
        dist = 4.5 * math.sqrt(3) * zoom
        x, y = box['x'] + box['width']/2 + dist/2, box['y'] + box['height']/2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x-dist, y, steps=6)
        page.mouse.up()
        page.wait_for_function('k => Math.abs(qualityChart.x/Math.sqrt(3)-k)<.1', arg=739.5)
        assert page.evaluate('k => qualityChart.data.get(k).g', start-1) == 'Coast'
        assert page.evaluate('k => qualityChart.data.get(k).g', target + WIDTH) == 'Mountain'
        input_at(page, 4.5, 0, pitch)
        tip = page.locator('#route-preview')
        expect(tip).to_contain_text('около')
        preview = tip.inner_text()
        route = page.evaluate('qualityChart.plan.path')
        assert route == list(range(start+1, target+1)), route
        assert '45:00' in preview, preview
        page.mouse.move(1,1)
        prefix = 'after' if relief else 'before'
        page.screenshot(path=args.output / f'{prefix}-{width}-coast.png', animations='disabled')
        reply = post_from_ui(page, page.locator('#selection [data-action=confirm-march]'))
        actor = lambda state: next(u for u in owned_units(state) if u['id'] == scout['id'])
        assert [leg['k'] for leg in actor(reply.json())['orders']] == route
        eta = int(page.locator('.unit-queue [data-eta]').last.get_attribute('data-eta'))
        assert eta - clock.now == 9*initial['pulseMilliseconds']
        clock.now = eta
        clock.advance(0)
        arrived = actor(game_state(player, origin, REALM))
        assert arrived['k'] == target and not arrived['orders']
        return {'seed': world['seed'], 'from': start, 'arrived': target, 'route': route, 'eta': eta, 'preview': preview}


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as path, sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium) as browser:
        root = Path(path)
        cookies, now, initial = seed_save(args, root, browser)
        results = {}
        for width, height in ((1440,900), (390,844)):
            pair = {}
            for mode in ('classic', 'relief'):
                folder = root / f'{mode}-{width}'
                shutil.copytree(root / 'seed', folder)
                clock = GameClock(root / 'clock')
                clock.now = now
                clock.advance(0)
                with shared_server(args, folder, clock.path) as origin, browser.new_context(
                        **viewport_options(width,height), device_scale_factor=3 if width == 390 else 1) as player:
                    player.add_cookies(cookies)
                    pair[mode] = journey(args, origin, player, clock, initial, width, mode == 'relief')
                pair[mode]['coast'] = coast_to_mountains(args, root, browser, cookies, initial, width, height, mode == 'relief')
                print(f'PASS {width} {mode}', flush=True)
            assert pair['classic'] == pair['relief'], pair
            results[width] = pair
        (args.output / 'shared.json').write_text(json.dumps(results, ensure_ascii=False, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--node', default='node')
    parser.add_argument('--server', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--chromium')
    run(parser.parse_args())
