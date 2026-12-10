"""Run with Python Playwright, a local test server URL and optional CHROMIUM_PATH."""
import os
import sys
from playwright.sync_api import sync_playwright

origin = sys.argv[1].rstrip('/')
sizes = [(320, 844), (390, 844), (720, 1024), (721, 1024), (844, 390), (850, 1024), (1440, 900)]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width, height in sizes:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page.goto(origin + '/?training=realm')
        page.locator('#projects-toggle:enabled').click()
        tabs = page.locator('.city-mobile-tabs button')
        tabs.first.click()
        page.evaluate('document.fonts.ready')
        metrics = page.locator('.city-plotbox').evaluate("""panel => {
            const box = panel.getBoundingClientRect();
            const tiles = [...panel.querySelectorAll('.city-hex')].map(e => e.getBoundingClientRect());
            const clipped = tiles.filter(r => !r.width || r.left < box.left-1 || r.right > box.right+1 ||
                r.top < box.top-1 || r.bottom > box.bottom+1);
            const out = [...document.querySelectorAll('.city-navigation button,#close')].some(e=>{
                const r=e.getBoundingClientRect();return r.left < 0 || r.right > innerWidth+1;
            });
            return [tiles.length, clipped.length, out];
        }""")
        assert metrics == [37, 0, False], (width, height, metrics)
        tabs.last.focus()
        tabs.last.press('Enter')
        assert tabs.last.evaluate('el => document.activeElement === el')
        page.context.close()
    browser.close()
