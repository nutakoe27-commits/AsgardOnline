"""Queue production from scouting and recover the same selection on both input layouts."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


@unittest.skipUnless(sync_playwright, "requires Python Playwright and Chromium")
class ScoutCityBrowserTest(unittest.TestCase):
    def test_return_from_capital_queue(self):
        with tempfile.TemporaryDirectory() as data, sync_playwright() as playwright:
            server = subprocess.Popen(
                ["node", "server.mjs"], cwd=Path(__file__).resolve().parents[1],
                env={**os.environ, "ASGARD_DATA": data, "PORT": "0", "HOST": "127.0.0.1"},
                stdout=subprocess.PIPE, text=True,
            )
            self.addCleanup(server.stdout.close)
            self.addCleanup(server.wait)
            self.addCleanup(server.terminate)
            port = re.search(r"port (\d+)", server.stdout.readline()).group(1)
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
            for width, height, touch in [(1440, 900, False), (390, 844, True)]:
                with self.subTest(width=width):
                    page = browser.new_page(viewport={"width": width, "height": height},
                                            is_mobile=touch, has_touch=touch)
                    try:
                        def choose(locator):
                            if touch:
                                locator.tap()
                            else:
                                locator.click()

                        page.goto(f"http://127.0.0.1:{port}/?training=scout-city")
                        expect(page.locator("#title")).to_have_text("Разведчик")
                        choose(page.locator("#city-notice"))
                        granary = page.locator('#map-city-projects li[aria-label="Амбар"]')
                        choose(granary.get_by_role("button"))
                        expect(page.locator(".city-receipt")).to_contain_text("Амбар")
                        choose(page.locator("#map-city-return"))
                        expect(page.locator("#map-production")).to_be_hidden()
                        expect(page.locator("#title")).to_have_text("Разведчик")

                        page.reload()
                        expect(page.locator("#title")).to_have_text("Разведчик")
                        choose(page.locator("#projects-toggle"))
                        expect(page.locator("#map-city-projects .city-current")).to_contain_text("Амбар")
                    finally:
                        page.close()
            browser.close()
