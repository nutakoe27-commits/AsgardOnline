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

DOMAIN = "asgardmmo.online"
UPSTREAM = "asgard-online-game:3000"
CRM_DOMAIN = "admin.asgardmmo.online"
CRM_UPSTREAM = "asgard-online-game:3102"
CRM_BLOCK = f"\n# Asgard CRM\n{CRM_DOMAIN} {{\n\treverse_proxy {CRM_UPSTREAM}\n}}\n".encode()
CONFIG = "/etc/caddy/Caddyfile"
SNAPSHOT = "/config/caddy/autosave.json"
GAME_SITE = f"{DOMAIN} {{\n\treverse_proxy {UPSTREAM}\n}}".encode()
MARKER = b"\n# Asgard Online\n"
BLOCK = MARKER + GAME_SITE + b"\n"


# Previous installer output, recognized solely for upgrading the existing route.
RETIRED_ROUTES = """	@asgard_admin path /admin /admin/*
	handle @asgard_admin {
		reverse_proxy asgard-online-game:3101 {
			header_up X-Asgard-Admin-Client {http.request.remote.host}
		}
	}
	handle {
		reverse_proxy asgard-online-game:3000
	}""".encode()
OLD_DOMAIN = "attackdefence.online"
RETIRED_SITE = OLD_DOMAIN.encode() + b" {\n" + RETIRED_ROUTES + b"\n}"


def legacy_routes():
    for host, new_block in ((DOMAIN, BLOCK), (CRM_DOMAIN, CRM_BLOCK)):
        alias = host.replace(DOMAIN, OLD_DOMAIN)
        old_block = new_block.replace(host.encode(), alias.encode(), 1)
        marker = old_block.split(alias.encode(), 1)[0]
        redirect = marker + f"{alias} {{\n\tredir https://{host}{{uri}} 308\n}}\n".encode()
        yield host, new_block, alias, old_block, redirect


def migrate_routes(contents, active, redirect):
    # Only replace complete Asgard-managed site blocks, preserving other sites byte-for-byte.
    config = json.dumps(active)
    result = contents
    for host, canonical, alias, legacy, moved in legacy_routes():
        if contents.count(canonical) > 1 or (canonical not in contents and f'"{host}"' in config):
            raise ValueError(f"Для {host} найден другой маршрут. Сверьте его владельца в Caddyfile.")
        variants = [legacy, moved]
        if host == DOMAIN:
            variants.append(MARKER + RETIRED_SITE + b"\n")
        count = sum(contents.count(block) for block in variants)
        if count > 1 or (not count and f'"{alias}"' in config):
            raise ValueError(f"Маршрут {alias} отличается от блока установщика. Проверьте Caddyfile.")
        if canonical not in contents:
            if redirect:
                raise ValueError(f"Сначала подключите {host} командой prepare-domains.")
            result += canonical
        if redirect:
            for block in variants:
                if block != moved and block in result:
                    result = result.replace(block, moved, 1)
    return result


def docker(*args, capture=False):
    result = subprocess.run(["docker", *args], check=True,
                            stdout=subprocess.PIPE if capture else None)
    return result.stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["add", "remove", "game-only", "crm-add", "crm-remove",
                                                   "prepare-domains", "redirect-domains"])
    parser.add_argument("--container", default="praktika-caddy-1")
    args = parser.parse_args()
    proxy = args.container
    domain = CRM_DOMAIN if args.action.startswith("crm-") else DOMAIN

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
        if args.action in ("prepare-domains", "redirect-domains"):
            new = migrate_routes(old, active, args.action == "redirect-domains")
            if new == old:
                print("Маршруты уже соответствуют этому этапу.")
                return
        elif args.action == "crm-add":
            html = caddy("wget", "-Y", "off", "-qO-", "--header", f"Host: {CRM_DOMAIN}",
                         f"http://{CRM_UPSTREAM}/", capture=True)
            if b'name="asgard-edition" content="crm"' not in html:
                sys.exit("Caddy не получил страницу CRM из контейнера Asgard.")
            if old.count(CRM_BLOCK) == 1:
                print("Домен CRM уже подключён.")
                return
            if f'"{CRM_DOMAIN}"' in json.dumps(active):
                sys.exit("Домен CRM уже есть в конфигурации Caddy. Проверьте существующий маршрут.")
            new = old + CRM_BLOCK
        elif args.action == "crm-remove":
            if old.count(CRM_BLOCK) != 1:
                sys.exit("Не найден единственный блок CRM, созданный установщиком.")
            new = old.replace(CRM_BLOCK, b"", 1)
        elif args.action == "game-only":
            if RETIRED_SITE in old and old.count(RETIRED_SITE) == 1:
                new = old.replace(RETIRED_SITE, GAME_SITE.replace(DOMAIN.encode(), OLD_DOMAIN.encode()), 1)
            elif "asgard-online-game:3101" in json.dumps(active):
                sys.exit("В Caddy найден нестандартный маршрут панели. Существующий файл сохранён без правок.")
            else:
                print("Старый маршрут панели отсутствует.")
                return
        elif args.action == "add":
            if BLOCK in old:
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

        if args.action in ("remove", "crm-remove"):
            for host, _, _, _, moved in legacy_routes():
                if domain == host and new.count(moved) == 1:
                    new = new.replace(moved, b"", 1)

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
        except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError, KeyboardInterrupt):
            write(old)
            # A rejected configuration leaves the live server running its old routes.
            # If reload reached Caddy before a transport error, reapply the saved file.
            if reload_started:
                print("Исходный файл восстановлен. Проверяем повторное применение.", file=sys.stderr)
                reload_config(active)
            raise
        method = "SIGUSR1" if signal_mode else "caddy reload"
        print(f"Изменение применено через {method}: {domain}.")


if __name__ == "__main__":
    try:
        main()
    except (subprocess.CalledProcessError, ValueError, RuntimeError, OSError) as exc:
        sys.exit(f"Не удалось завершить операцию Caddy: {exc}")
