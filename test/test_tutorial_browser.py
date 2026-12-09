"""Browser regression for resuming the old course, looking around and issuing the next order."""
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
class TutorialBrowserTest(unittest.TestCase):
    def test_continue_expedition_on_the_atlas(self):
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
                            expect(page).to_have_url(origin + "/?training=course")
                            expect(page.locator("#guide-title")).to_have_text("Самостоятельная разведка")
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
                            page.locator("#ranking").click()
                            expect(page.locator(".tutor-warning")).to_be_visible()
                            expect(page.locator("dialog[open]")).to_have_count(0)
                            marker.click()
                            page.reload()
                            command = page.locator(".tutor-target")
                            expect(command).to_have_text("Авторазведка")
                            page.emulate_media(reduced_motion="reduce")
                            expect(page.locator(".tutor-ring")).to_have_css("animation-name", "none")
                            command.click()
                            expect(page.locator("#landing-guide")).to_have_attribute("data-step", "result")
                            self.assertEqual(page.evaluate("JSON.parse(localStorage.getItem('asgard.course.v1')).done.length"), 5)
                        finally:
                            page.close()
                browser.close()
            finally:
                server.terminate()
                server.wait()
                server.stdout.close()


if __name__ == "__main__":
    unittest.main()
