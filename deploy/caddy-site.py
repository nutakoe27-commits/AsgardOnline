"""Add or remove the Asgard site in an existing single-file Caddy bind mount."""
import argparse
import fcntl
import json
import os
import re
from pathlib import Path
import subprocess
import sys
import tempfile
import time

DOMAIN = "attackdefence.online"
UPSTREAM = "asgard-online-game:3000"
CONFIG = "/etc/caddy/Caddyfile"
SNAPSHOT = "/config/caddy/autosave.json"
GAME_SITE = f"{DOMAIN} {{\n\treverse_proxy {UPSTREAM}\n}}".encode()
MARKER = b"\n# Asgard Online\n"
BLOCK = MARKER + GAME_SITE + b"\n"


# Caddy replaces this header even when the visitor supplies one. The listener
# trusts it only on connections from Caddy's exact Docker address.
ADMIN_ROUTES = """	@asgard_admin path /admin /admin/*
	handle @asgard_admin {
		reverse_proxy asgard-online-game:3101 {
			header_up X-Asgard-Admin-Client {http.request.remote.host}
		}
	}
	handle {
		reverse_proxy asgard-online-game:3000
	}""".encode()
ADMIN_SITE = DOMAIN.encode() + b" {\n" + ADMIN_ROUTES + b"\n}"
ADMIN_BLOCK = MARKER + ADMIN_SITE + b"\n"


def admin_config(old, active):
    if re.search(rb"(?m)^" + re.escape(ADMIN_SITE) + rb"$", old):
        return old
    # Accept the standard single proxy site even if caddy fmt changed whitespace.
    site = re.compile(rb"(?m)^" + re.escape(DOMAIN.encode()) +
                      rb"[ \t]*\{\s*reverse_proxy[ \t]+" + re.escape(UPSTREAM.encode()) +
                      rb"[ \t]*\r?\n[ \t]*\}[ \t]*\r?$")
    matches = list(site.finditer(old))
    if len(matches) == 1:
        # Keep the rest of the shared file (including adjacent comments) byte-for-byte.
        return old[:matches[0].start()] + ADMIN_SITE + old[matches[0].end():]
    if f'"{DOMAIN}"' in json.dumps(active):
        raise ValueError(f"У {DOMAIN} уже есть собственные маршруты. Автоматическая замена невозможна.")
    return old + ADMIN_BLOCK


def docker(*args, capture=False):
    result = subprocess.run(["docker", *args], check=True,
                            stdout=subprocess.PIPE if capture else None)
    return result.stdout


def verify_admin_https():
    # Use the actual TLS listener with production SNI, independent of hairpin DNS.
    args = ["curl", "--silent", "--show-error", "--noproxy", "*", "--max-time", "10",
            "--retry", "8", "--retry-all-errors", "--retry-delay", "2",
            "--resolve", f"{DOMAIN}:443:127.0.0.1", "--write-out", "\\n%{http_code}"]

    def response(path):
        data = subprocess.check_output([*args, f"https://{DOMAIN}{path}"], text=True)
        body, status = data.rsplit("\n", 1)
        try:
            return status, json.loads(body)
        except ValueError as exc:
            raise RuntimeError(f"Маршрут HTTPS {path} вернул HTTP {status} без ожидаемого JSON.") from exc

    status, hall = response("/api/hall")
    if status != "200" or not isinstance(hall, dict) or "worlds" not in hall:
        raise RuntimeError(f"Не подтверждено игровое лобби на домене (HTTP {status}).")
    status, payload = response("/admin/api/me")
    error = payload.get("error", "") if isinstance(payload, dict) else ""
    if not ((status == "401" and "одноразовым" in error) or
            (status == "403" and error == "Адрес посетителя вне списка доступа.")):
        raise RuntimeError(f"Не подтверждён защищённый HTTPS-маршрут панели (HTTP {status}).")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["add", "remove", "admin", "check-admin", "remove-admin"])
    parser.add_argument("--container", default="praktika-caddy-1")
    args = parser.parse_args()
    proxy = args.container

    def caddy(*command, capture=False):
        return docker("exec", proxy, *command, capture=capture)

    mounts = json.loads(docker("inspect", "--format", "{{json .Mounts}}", proxy, capture=True))
    paths = [Path(m["Source"]) for m in mounts if m["Type"] == "bind" and m["Destination"] == CONFIG]
    if len(paths) != 1 or not paths[0].is_file():
        sys.exit(f"Не найден файловый bind mount для {CONFIG}.")
    path = paths[0]
    with path.open("r+b") as file:
        fcntl.flock(file, fcntl.LOCK_EX)
        old = file.read()
        if old != caddy("cat", CONFIG, capture=True):
            sys.exit("Caddy видит другую версию файла. Проверьте файловое монтирование.")

        def adapted_config():
            return json.loads(caddy("caddy", "adapt", "--config", CONFIG, capture=True))

        adapted = adapted_config()
        signal_mode = adapted.get("admin", {}).get("disabled", False)
        if signal_mode:
            # SIGUSR1 reloads the last file in Caddy >= 2.11 when started via caddy run.
            version = caddy("caddy", "version", capture=True).decode()
            match = re.match(r"v2\.(\d+)\.\d+(?:\s|$)", version)
            executable = docker("inspect", "-f", "{{.Path}}", proxy, capture=True).decode().strip()
            argv = json.loads(docker("inspect", "-f", "{{json .Args}}", proxy, capture=True))
            options = argparse.ArgumentParser(add_help=False, allow_abbrev=False)
            options.add_argument("--config")
            options.add_argument("--adapter", default="caddyfile")
            run, _ = options.parse_known_args(argv[1:])
            if (not match or int(match[1]) < 11 or Path(executable).name != "caddy"
                    or argv[:1] != ["run"] or run.config != CONFIG or run.adapter != "caddyfile"
                    or any(arg.split("=")[0] in ("--resume", "--watch") for arg in argv)):
                sys.exit("Для SIGUSR1 нужен Caddy 2.11+ с запуском caddy run из этого Caddyfile.")
            if adapted["admin"].get("config", {}).get("persist") is False:
                sys.exit("Автосохранение Caddy отключено. Проверить применение по снимку невозможно.")
            active = json.loads(caddy("cat", SNAPSHOT, capture=True))
        else:
            active = json.loads(caddy("wget", "-Y", "off", "-qO-", "http://127.0.0.1:2019/config/", capture=True))

        def reload_config(expected):
            if not signal_mode:
                caddy("caddy", "reload", "--config", CONFIG)
                return
            previous = caddy("stat", "-c", "%y", SNAPSHOT, capture=True)
            docker("kill", "--signal=USR1", proxy, capture=True)
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                if caddy("stat", "-c", "%y", SNAPSHOT, capture=True) != previous:
                    try:
                        saved = json.loads(caddy("cat", SNAPSHOT, capture=True))
                    except ValueError:
                        continue  # Caddy may still be writing the snapshot.
                    if saved == expected:
                        return
                time.sleep(0.25)
            raise RuntimeError("Caddy не подтвердил применение ожидаемой конфигурации за 30 секунд.")

        if active != adapted:
            sys.exit("Файл отличается от активной конфигурации Caddy. Требуется сверка администратором.")
        if args.action in ("admin", "check-admin"):
            new = admin_config(old, active)
            if args.action == "check-admin" or new == old:
                if args.action == "admin":
                    verify_admin_https()
                print("Маршруты Caddy проверены.")
                return
        elif args.action == "remove-admin":
            if old.count(ADMIN_SITE) != 1:
                sys.exit("Не найден точный управляемый маршрут панели. Файл сохранён без правок.")
            new = old.replace(ADMIN_SITE, GAME_SITE, 1)
        elif args.action == "add":
            if BLOCK in old or ADMIN_SITE in old:
                print("Домен уже подключён.")
                return
            if f'"{DOMAIN}"' in json.dumps(active):
                sys.exit(f"Домен {DOMAIN} уже упоминается в конфигурации. Проверьте существующий маршрут.")
            html = caddy("wget", "-Y", "off", "-qO-", f"http://{UPSTREAM}/", capture=True)
            if not any(mark in html for mark in (b'name="asgard-edition" content="hall"', b'name="asgard-edition" content="season"', b"<title>Asgard Online")):
                sys.exit("Из контейнера Caddy не получена страница Asgard Online.")
            new = old + BLOCK
        else:
            if old.count(BLOCK) != 1:
                sys.exit("Точный блок Asgard не найден в единственном экземпляре. Файл сохранён без правок.")
            new = old.replace(BLOCK, b"", 1)

        # Keep backups outside the source tree so Caddy imports cannot include them.
        backup_dir = Path(os.environ.get("ASGARD_BACKUP_DIR") or Path.home() / "asgard-backups")
        backup_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=backup_dir, prefix="Caddyfile-", delete=False) as backup:
            backup.write(old)
        print(f"Резервная копия: {backup.name}", flush=True)

        def write(contents):
            # Retain the inode referenced by the running container's file bind mount.
            file.seek(0)
            file.write(contents)
            file.truncate()
            file.flush()
            os.fsync(file.fileno())

        file.seek(0)
        if file.read() != old:
            sys.exit("Файл был изменён параллельно. Повторите проверку.")
        reload_started = False
        try:
            write(new)
            caddy("caddy", "validate", "--config", CONFIG)
            expected = adapted_config() if signal_mode else None
            reload_started = True
            reload_config(expected)
            if args.action == "admin":
                verify_admin_https()
        except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError, KeyboardInterrupt):
            write(old)
            # A rejected configuration leaves the live server running its old routes.
            # If reload reached Caddy before a transport error, reapply the saved file.
            if reload_started:
                print("Исходный файл восстановлен. Проверяем повторное применение.", file=sys.stderr)
                reload_config(active)
            raise
        method = "SIGUSR1" if signal_mode else "caddy reload"
        print(f"Изменение применено через {method}: {DOMAIN}.")


if __name__ == "__main__":
    try:
        main()
    except (subprocess.CalledProcessError, ValueError, RuntimeError, OSError) as exc:
        sys.exit(f"Не удалось завершить операцию Caddy: {exc}")
