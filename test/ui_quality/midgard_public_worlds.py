"""Launch a public Midgard realm through CRM and play it in desktop and mobile Chromium."""

import argparse
from contextlib import closing, contextmanager
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import socket
import ssl
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


def unused_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


@contextmanager
def local_servers(args, root):
    data = root / "data"
    cert = root / "cert.pem"
    key = root / "key.pem"
    crm_port = unused_port()
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                    "-subj", "/CN=localhost", "-keyout", str(key), "-out", str(cert)], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    class Proxy(BaseHTTPRequestHandler):
        def relay(self):
            with closing(HTTPConnection("127.0.0.1", crm_port, timeout=10)) as target:
                size = int(self.headers.get("Content-Length", "0"))
                target.request(self.command, self.path, self.rfile.read(size) if size else None,
                               headers=dict(self.headers))
                response = target.getresponse()
                content = response.read()
                self.send_response(response.status)
                for name, value in response.getheaders():
                    if name.lower() not in {"connection", "transfer-encoding", "content-length"}:
                        self.send_header(name, value)
                self.send_header("Content-Length", str(len(content)))
                self.end_headers()
                self.wfile.write(content)

        do_GET = do_POST = relay

        def log_message(self, *_args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Proxy) as proxy:
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert, key)
        proxy.socket = tls.wrap_socket(proxy.socket, server_side=True)
        server_host = "localhost:" + str(proxy.server_port)
        env = {**os.environ, "ASGARD_DATA": str(data), "HOST": "127.0.0.1", "PORT": "0",
               "ASGARD_CRM_HOST": server_host, "ASGARD_CRM_PORT": str(crm_port)}
        thread = Thread(target=proxy.serve_forever, daemon=True)
        thread.start()
        server = subprocess.Popen([args.node, "server.mjs"], cwd=args.server, env=env,
                                  stdout=subprocess.PIPE, text=True)
        try:
            ready = server.stdout.readline().strip()
            assert "Asgard Online on port " in ready, ready
            origin = "http://127.0.0.1:" + ready.rsplit(" ", 1)[-1]
            setup = """
                import {DatabaseSync} from 'node:sqlite';
                import {provision} from './crm/access.mjs';
                const db = new DatabaseSync(process.argv[1]);
                try { console.log(JSON.stringify(await provision(db, 'operator', 'owner'))); } finally { db.close(); }
            """
            credentials = json.loads(subprocess.check_output([args.node, "--input-type=module", "-e", setup,
                                                               str(data / "world.sqlite")],
                                                              cwd=args.server, text=True))
            yield origin, "https://" + server_host, credentials
        finally:
            server.terminate()
            server.wait(timeout=10)
            proxy.shutdown()
            thread.join(timeout=5)


def launch_world(admin, crm, credentials, title, output, width):
    admin.goto(crm + "/#worlds")
    admin.get_by_label("Имя сотрудника").fill(credentials["login"])
    admin.get_by_label("Пароль").fill(credentials["password"])
    admin.get_by_role("button", name="Войти", exact=True).click()
    admin.get_by_role("link", name="Новый сервер", exact=True).click()
    expect(admin.get_by_role("heading", name="Публичный мир Мидгарда")).to_be_visible()
    admin.get_by_label("Название", exact=True).fill(title)
    admin.get_by_label("Скорость мира").select_option("10")
    expect(admin.get_by_text("30 игровых суток", exact=False)).to_contain_text("7 ч 12 мин")
    modal = admin.get_by_role("dialog")
    opening = admin.get_by_label("Начало сезона")
    opening.select_option("scheduled")
    date_field = admin.get_by_label("Дата и время открытия")
    expect(date_field).to_be_visible()
    tomorrow = admin.evaluate("""() => {
      const date = new Date();
      date.setDate(date.getDate() + 1);
      return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(value => String(value).padStart(2, '0')).join('-') + 'T13:30';
    }""")
    date_field.fill(tomorrow)
    admin.get_by_role("button", name="Проверить настройки").click()
    expect(modal).to_contain_text("13:30")
    expect(modal).not_to_contain_text("сразу после запуска")
    modal.get_by_role("button", name="Назад").click()
    opening.select_option("now")
    expect(date_field).to_be_hidden()
    admin.get_by_role("button", name="Проверить настройки").click()
    expect(modal).to_contain_text("Мидгард · ×10")
    expect(modal).to_contain_text("сразу после запуска")
    expect(modal).to_contain_text("Принимать новые кланы · да")
    admin.screenshot(path=output / f"01-crm-launch-{width}.png", animations="disabled")
    with admin.expect_response(lambda r: r.request.method == "POST" and r.url.endswith("/api/worlds")) as request:
        modal.get_by_role("button", name="Запустить сервер").click()
    response = request.value
    assert response.ok, response.text()
    realm = response.json()["id"]
    expect(admin.get_by_role("heading", name="Участники сезона")).to_be_visible()
    expect(admin.get_by_text("В этом сезоне пока нет кланов.")).to_be_visible()
    return realm


def settle(page, context, origin, realm, title, output, width):
    clan = f"Мореход-{width}"
    registration = context.request.post(origin + "/api/account/register",
                                        data={"name": clan, "password": "temporary local player password"})
    assert registration.ok, registration.text()
    page.goto(origin + "/#worlds/open")
    card = page.locator("#surface article").filter(has=page.get_by_role("heading", name=title, exact=True))
    expect(card).to_be_visible()
    expect(card).to_contain_text("День 1 / 30")
    card.scroll_into_view_if_needed()
    page.screenshot(path=output / f"02-public-catalogue-{width}.png", animations="disabled")
    card.get_by_role("link", name="Условия высадки").click()
    expect(page.get_by_role("heading", name="Условия высадки")).to_be_visible()
    page.get_by_role("link", name="Войти в мир", exact=True).click()
    expect(page.get_by_role("heading", name=clan, exact=True)).to_be_visible()
    expect(page.locator("#map")).to_be_visible()
    assert urlsplit(page.url).path == "/kingdom"
    assert parse_qs(urlsplit(page.url).query)["world"] == [realm]
    page.screenshot(path=output / f"03-midgard-map-{width}.png", animations="disabled")

    selection = page.locator("#selection")
    page.locator("#capital").click()
    selection.get_by_role("button", name="Стройка", exact=True).click()
    selection.locator('[data-order="build"][data-kind="granary"]').click()
    expect(selection.locator(".city-work")).to_contain_text("Амбар")
    page.goto(origin + "/#development/knowledge?world=" + realm)
    graph = page.locator("#surface")
    graph.get_by_role("button", name="Оборона границ", exact=True).click()
    expect(graph).to_contain_text("Путь исследования")
    expect(graph.locator('[data-knowledge-viewport]')).to_be_visible()
    graph.get_by_role("button", name="Поставить путь в очередь", exact=True).click()
    expect(graph).to_contain_text("В очереди")
    state = context.request.get(origin + f"/api/kingdom/state?world={realm}").json()
    assert state["world"] == realm and state["house"]["progress"]["studies"] == ["shieldWall", "fortification"]
    capital = next(city for city in state["cities"] if city["k"] == state["house"]["capital"])
    assert capital["queue"][0]["kind"] == "granary"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

    page.goto(origin + "/#worlds/mine")
    expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
    return clan


def run(args):
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as directory, local_servers(args, Path(directory)) as (origin, crm, credentials):
        with sync_playwright() as playwright, playwright.chromium.launch(executable_path=args.chromium) as browser:
            for width, height in ((1440, 900), (390, 844)):
                viewport = {"width": width, "height": height}
                options = {"viewport": viewport, "locale": "ru-RU", "timezone_id": "Europe/Moscow",
                           "has_touch": width < 700, "is_mobile": width < 700, "reduced_motion": "reduce"}
                with (
                    browser.new_context(**options, ignore_https_errors=True) as staff,
                    browser.new_context(**options) as player,
                ):
                    errors = []
                    admin, page = staff.new_page(), player.new_page()
                    for tab in (admin, page):
                        tab.on("pageerror", lambda error: errors.append(str(error)))
                    title = f"Северная гавань {width}"
                    realm = launch_world(admin, crm, credentials, title, args.output, width)
                    clan = settle(page, player, origin, realm, title, args.output, width)
                    admin.reload()
                    expect(admin.get_by_role("cell", name=clan)).to_be_visible()
                    assert admin.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                    assert not errors, errors
                    print(f"PASS {width}×{height}: CRM → каталог → карта → очередь амбара и знаний")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--server", type=Path, default=Path.cwd())
    parser.add_argument("--chromium")
    parser.add_argument("--node", default="node")
    run(parser.parse_args())
