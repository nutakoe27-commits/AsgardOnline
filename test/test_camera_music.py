"""Verify the score follows visible map contacts with the real audio graph and game camera."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None


@unittest.skipUnless(sync_playwright, "requires Python Playwright and Chromium")
class CameraMusicTest(unittest.TestCase):
    def test_move_camera_away_from_visible_enemy(self):
        with tempfile.TemporaryDirectory() as data, sync_playwright() as pw:
            server = subprocess.Popen(
                ["node", "server.mjs"], cwd=Path(__file__).resolve().parents[1],
                env={**os.environ, "ASGARD_DATA": data, "PORT": "0", "HOST": "127.0.0.1"},
                stdout=subprocess.PIPE, text=True,
            )
            try:
                port = re.search(r"port (\d+)", server.stdout.readline()).group(1)
                browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
                page = browser.new_page(viewport={"width": 1200, "height": 820})
                # Observe the real, decoded loop and its gain without exporting gameplay internals.
                page.add_init_script("""
                    window.loops = [];
                    const original = AudioBufferSourceNode.prototype.connect;
                    AudioBufferSourceNode.prototype.connect = function(node, ...args) {
                        if (this.loop && this.buffer && node instanceof GainNode)
                            loops.push({duration:this.buffer.duration, gain:node.gain});
                        return original.call(this, node, ...args);
                    };
                """)
                page.goto(f"http://127.0.0.1:{port}/?training=skirmish")
                page.locator("#map").press("Shift")
                page.wait_for_function("loops.some(t => t.duration > 50 && t.gain.value > .97)")
                for _ in range(22):
                    page.locator("#map").press("ArrowDown")
                page.wait_for_function("""loops.some(t => t.duration < 50 && t.gain.value > .97)
                    && loops.some(t => t.duration > 50 && t.gain.value < .03)""")
                self.assertEqual(page.evaluate("loops.length"), 2)
                browser.close()
            finally:
                server.terminate()
                server.wait()
                server.stdout.close()
