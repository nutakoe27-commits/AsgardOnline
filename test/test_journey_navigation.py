"""Check the city return path and two reversible choices on a touch viewport."""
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


@unittest.skipUnless(sync_playwright and shutil.which("chromium"), "requires Playwright and Chromium")
class JourneyNavigationTest(unittest.TestCase):
    def test_return_to_city_and_preview_belief(self):
        with tempfile.TemporaryDirectory() as data, sync_playwright() as playwright:
            server = subprocess.Popen(
                ["node", "server.mjs"], cwd=Path(__file__).resolve().parents[1],
                env={**os.environ, "HOST": "127.0.0.1", "ASGARD_DATA": data, "PORT": "0"},
                stdout=subprocess.PIPE, text=True,
            )
            try:
                port = re.search(r"port (\d+)", server.stdout.readline())[1]
                browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
                page = browser.new_page(viewport={"width":390, "height":844}, has_touch=True)
                page.goto(f"http://127.0.0.1:{port}/?training=realm")
                sheet = page.locator("#sheet")
                page.locator("#map-controls-toggle").click()
                page.locator("#home").click()
                expect(page.locator("#map-controls-toggle")).to_have_attribute("aria-expanded", "false")
                page.locator('[data-act="city"]:visible').first.click()
                sheet.get_by_role("button", name="Горожане", exact=True).click()
                sheet.locator('[data-act="governor"]').click()
                sheet.locator("#sheet-back").click()
                expect(sheet.locator(".city-view")).to_have_attribute("data-tab", "stats")
                sheet.locator("#close").click()
                page.locator("#faith").click()
                choice = sheet.locator("#pantheon-choice")
                choice.select_option(index=1)
                expect(sheet.locator(".belief-choice h4")).to_have_text(choice.locator("option:checked").inner_text())
                sheet.locator("#close").click()
                page.locator("#faith").click()
                expect(choice).to_be_visible()
                sheet.get_by_role("button", name="Принять за 10 веры").click()
                expect(sheet.locator("#faith-name")).to_be_visible()
                browser.close()
            finally:
                server.terminate()
                server.wait(timeout=10)
                server.stdout.close()
