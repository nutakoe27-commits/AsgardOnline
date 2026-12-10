"""Verify the shipped HTML disconnected and the unpacked server with an empty database."""

import argparse
import os
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import unquote
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


def exercise(browser, engine, url, out, is_file):
    sizes = (
        [(1440, 900), (390, 844)] if is_file else [(1440, 900), (390, 844), (844, 390)]
    )
    for width, height in sizes:
        touch = width < 900
        ctx = browser.new_context(
            viewport={"width": width, "height": height},
            has_touch=touch,
            is_mobile=touch,
            locale="ru-RU",
            reduced_motion="reduce",
        )
        page = ctx.new_page()
        errors, extra = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on(
            "requestfailed", lambda req: errors.append((req.url[:100], req.failure))
        )
        page.on(
            "response",
            lambda res: (
                errors.append((res.url[:100], res.status))
                if res.status >= 400
                else None
            ),
        )
        if is_file:

            def inspect_request(req):
                remote = req.url.startswith(("http:", "https:"))
                local_asset = req.url.startswith("file:") and unquote(
                    req.url
                ) != unquote(url)
                if remote or local_asset:
                    extra.append(req.url[:120])

            page.on("request", inspect_request)
            ctx.set_offline(True)
            page.goto(url)
        else:
            page.goto(url + "/#home")
            expect(page.locator("#gate-learn")).to_be_visible()
            page.wait_for_load_state("networkidle")
            page.goto(url + "/?training=scout-city")
        expect(page.locator("#title")).to_have_text("Разведчик")

        def activate(loc):
            if touch:
                loc.tap()
            else:
                loc.click()

        activate(page.locator("#city-notice"))
        activate(page.locator('#map-city-projects li[aria-label="Амбар"] button'))
        expect(page.locator(".city-receipt")).to_contain_text("Амбар")
        activate(page.locator("#map-city-return"))
        expect(page.locator("#title")).to_have_text("Разведчик")
        # Let background artwork and music finish before intentionally unloading the page.
        page.wait_for_load_state("networkidle")
        page.reload()
        activate(page.locator("#projects-toggle"))
        expect(page.locator("#map-city-projects .city-current")).to_contain_text(
            "Амбар"
        )
        activate(page.locator("#map-city-return"))
        activate(page.locator("#empire"))
        view = page.locator("#council-section")
        slots = []
        for section in ["science", "governors", "science"]:
            if view.is_visible():
                view.select_option(section)
            else:
                activate(page.locator(f'#council-nav button[data-act="{section}"]'))
            expect(page.locator("#sheet")).to_have_attribute("data-view", section)
            rect = page.locator("#close").bounding_box()
            slots.append((rect["x"], rect["y"]))
        assert all(
            abs(a - b) <= 1 for point in slots for a, b in zip(point, slots[0])
        ), slots
        activate(page.locator("#close"))
        assert page.evaluate(
            "document.documentElement.scrollWidth <= document.documentElement.clientWidth+1"
        )
        page.screenshot(
            path=out / f"{'html' if is_file else 'zip'}-{engine}-{width}.png",
            animations="disabled",
        )
        assert not errors and not extra, (errors, extra)
        print("HTML" if is_file else "ZIP", engine, width, height, "OK", flush=True)
        ctx.close()


def verify(args):
    args.output.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        process = None
        try:
            if args.server:
                with ZipFile(args.server) as archive:
                    assert archive.testzip() is None
                    commit = subprocess.check_output(
                        ["git", "rev-parse", "HEAD"], text=True
                    ).strip()
                    assert archive.comment.decode() == commit
                    archive.extractall(root)
                process = subprocess.Popen(
                    [args.node, "server.mjs"],
                    cwd=root / "AsgardOnline",
                    env={
                        **os.environ,
                        "ASGARD_DATA": str(root / "database"),
                        "PORT": "0",
                        "HOST": "127.0.0.1",
                    },
                    stdout=subprocess.PIPE,
                    text=True,
                )
                port = re.search(r"port (\d+)", process.stdout.readline()).group(1)
            for engine in ["chromium", "webkit"]:
                browser = getattr(pw, engine).launch(
                    executable_path=args.chromium if engine == "chromium" else None
                )
                if args.html:
                    exercise(
                        browser, engine, args.html.resolve().as_uri(), args.output, True
                    )
                if args.server:
                    exercise(
                        browser, engine, "http://127.0.0.1:" + port, args.output, False
                    )
                browser.close()
        finally:
            if process:
                process.terminate()
                process.wait()
                process.stdout.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--html", type=Path)
    parser.add_argument("--server", type=Path)
    parser.add_argument("--node", default="node")
    parser.add_argument("--chromium")
    args = parser.parse_args()
    if not args.html and not args.server:
        parser.error("Pass --html or --server")
    verify(args)
