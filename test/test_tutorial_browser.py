"""Walk the same house from first landing to independent play through the real atlas controls."""
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import tempfile
import unittest

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


@unittest.skipUnless(sync_playwright, "requires Python Playwright and Chromium")
class TutorialBrowserTest(unittest.TestCase):
    def test_fjord_campaign_on_the_atlas(self):
        done = ["Основать первый город", "Разведка и очередь марша", "Вид карты", "Снарядить первую экспедицию"]
        progress = {"current": done[-1], "done": done, "success": True, "confirmed": 2}
        with tempfile.TemporaryDirectory() as data, sync_playwright() as playwright:
            server = subprocess.Popen(
                ["node", "server.mjs"], cwd=Path(__file__).resolve().parents[1],
                env={**os.environ, "ASGARD_DATA": data, "PORT": "0", "HOST": "127.0.0.1"},
                stdout=subprocess.PIPE, text=True,
            )
            try:
                port = re.search(r"port (\d+)", server.stdout.readline()).group(1)
                origin = f"http://127.0.0.1:{port}"
                browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
                for width in (390, 1400):
                    with self.subTest(width=width):
                        page = browser.new_page(viewport={"width": width, "height": 844}, has_touch=width == 390)
                        try:
                            page.goto(origin + "/#home")
                            page.evaluate("s => localStorage.setItem('asgard.course.v1', JSON.stringify(s))", progress)
                            page.goto(origin + "/#lessons")
                            expect(page).to_have_url(origin + "/?training=guide")
                            expect(page.locator("#guide-title")).to_have_text("Берег для будущей столицы")
                            marker = page.locator("#guide-land")
                            expect(marker).to_be_visible()
                            self.assertGreater(page.locator("#map").bounding_box()["height"], 422)
                            expect(page.locator(".tutor-ring")).to_have_class(re.compile(r"\bhex\b"))
                            page.emulate_media(reduced_motion="no-preference")
                            expect(page.locator(".tutor-arrow")).to_have_css("animation-name", "tutor-glow")

                            initial_width = marker.bounding_box()["width"]
                            rect = marker.bounding_box()
                            x, y = rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2
                            if width == 390:
                                session = page.context.new_cdp_session(page)
                                for event, span in [("touchStart", 45), ("touchMove", 75)]:
                                    session.send("Input.dispatchTouchEvent", {
                                        "type": event, "touchPoints": [{"x": x, "y": y}, {"x": x+span, "y": y}],
                                    })
                                session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                            else:
                                page.mouse.move(x, y)
                                page.mouse.wheel(0, -150)
                            page.wait_for_function(
                                "w => document.querySelector('#guide-land').getBoundingClientRect().width > w + 1",
                                arg=initial_width,
                            )
                            for _ in range(16):
                                page.locator("#map").press("ArrowRight")
                            expect(page.locator(".tutor-arrow")).to_be_hidden()
                            expect(page.locator(".tutor-warning")).to_be_hidden()
                            page.locator("#guide-recenter").click()
                            expect(page.locator(".tutor-arrow")).to_be_visible()
                            page.locator("#menu").click()
                            expect(page.locator(".tutor-warning")).to_be_visible()
                            expect(page.locator("dialog[open]")).to_have_count(0)
                            key = "asgard.training.fjord.v1"
                            def save():
                                return page.evaluate("key => JSON.parse(localStorage.getItem(key))", key)

                            page.emulate_media(reduced_motion="reduce")
                            expect(page.locator(".tutor-ring")).to_have_css("animation-name", "none")
                            returned = False
                            for _ in range(65):
                                control = page.locator(".tutor-target:visible")
                                expect(control).to_have_count(1)
                                step = page.locator("#landing-guide").get_attribute("data-step")
                                if control.get_attribute("data-act") == "confirmFound":
                                    page.locator("#city-name").fill("Вестхавн")
                                if step == "study" and not returned:
                                    before = save()
                                    self.assertEqual(len(before["w"]["cities"]), 1)
                                    page.locator("#guide-exit").click()
                                    page.locator("#gate-learn").click()
                                    expect(page.locator("#landing-guide")).to_have_attribute("data-step", "study")
                                    resumed = save()["w"]
                                    self.assertEqual(before["w"]["start"], resumed["start"])
                                    self.assertEqual(before["w"]["members"], resumed["members"])
                                    self.assertEqual(before["w"]["houses"][0]["units"], resumed["houses"][0]["units"])
                                    returned = True
                                    continue
                                if width == 390:
                                    control.tap()
                                else:
                                    control.click()
                                if step == "home":
                                    break
                            self.assertTrue(returned)
                            checkpoint = save()
                            self.assertTrue(checkpoint["story"]["free"])
                            page.wait_for_function(
                                "!Object.keys(localStorage).some(k => k.startsWith('asgard.tutorial.report.1.'))"
                            )
                            with sqlite3.connect(Path(data) / "world.sqlite") as db:
                                run = db.execute(
                                    "SELECT id,guest,finished FROM crm_tutorial_runs WHERE world=?",
                                    (checkpoint["w"]["start"],),
                                ).fetchone()
                                self.assertIsNotNone(run)
                                self.assertEqual(run[1], 1)
                                self.assertIsNotNone(run[2])
                                self.assertEqual(db.execute(
                                    "SELECT count(*),sum(exited) FROM crm_tutorial_opens WHERE run=?", (run[0],),
                                ).fetchone(), (2, 1))
                                self.assertGreater(db.execute(
                                    "SELECT sum(warnings) FROM crm_tutorial_marks WHERE run=?", (run[0],),
                                ).fetchone()[0], 0)
                            world = checkpoint["w"]
                            house = world["houses"][0]
                            city = world["cities"][str(house["home"])]
                            self.assertEqual(city["name"], "Вестхавн")
                            self.assertIn("Granary", city["buildings"])
                            self.assertIn("Pottery", house["tech"])
                            self.assertGreater(house["villagePoints"], 0)
                            self.assertTrue(any(u["xp"] > 0 and u["k"] == house["home"] for u in world["units"].values()))
                            self.assertEqual(page.evaluate("JSON.parse(localStorage.getItem('asgard.course.v1'))"), progress)
                            page.goto(origin + "/?training=course")
                            expect(page).to_have_url(origin + "/?training=guide")
                            expect(page.locator("#guide-slot")).to_be_hidden()
                            page.locator("#empire").click()
                            expect(page.locator("#sheet")).to_have_attribute("data-view", "empire")
                            expect(page.locator("#landing-guide")).to_be_hidden()
                        finally:
                            page.close()
                browser.close()
            finally:
                server.terminate()
                server.wait()
                server.stdout.close()


if __name__ == "__main__":
    unittest.main()
