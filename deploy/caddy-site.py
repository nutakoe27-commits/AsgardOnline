"""Add or remove the Asgard site in an existing single-file Caddy bind mount."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

DOMAIN = "attackdefence.online"
UPSTREAM = "asgard-online-game:3000"
CONFIG = "/etc/caddy/Caddyfile"
BLOCK = f"\n# Asgard Online\n{DOMAIN} {{\n\treverse_proxy {UPSTREAM}\n}}\n".encode()


def docker(*args, capture=False):
    result = subprocess.run(["docker", *args], check=True,
                            stdout=subprocess.PIPE if capture else None)
    return result.stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["add", "remove"])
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
        active = json.loads(caddy("wget", "-Y", "off", "-qO-", "http://127.0.0.1:2019/config/", capture=True))
        adapted = json.loads(caddy("caddy", "adapt", "--config", CONFIG, capture=True))
        if active != adapted:
            sys.exit("Файл отличается от активной конфигурации Caddy. Требуется сверка администратором.")
        if args.action == "add":
            if BLOCK in old:
                print("Домен уже подключён.")
                return
            if f'"{DOMAIN}"' in json.dumps(active):
                sys.exit(f"Домен {DOMAIN} уже упоминается в конфигурации. Проверьте существующий маршрут.")
            html = caddy("wget", "-Y", "off", "-qO-", f"http://{UPSTREAM}/", capture=True)
            if b"<title>Asgard Online" not in html:
                sys.exit("Из контейнера Caddy не получена страница Asgard Online.")
            new = old + BLOCK
        else:
            if old.count(BLOCK) != 1:
                sys.exit("Точный блок Asgard не найден в единственном экземпляре. Файл сохранён без правок.")
            new = old.replace(BLOCK, b"", 1)

        # Keep backups outside the source tree so Caddy imports cannot include them.
        backup_dir = Path.home() / "asgard-backups"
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
            reload_started = True
            caddy("caddy", "reload", "--config", CONFIG)
        except (OSError, subprocess.CalledProcessError, KeyboardInterrupt):
            write(old)
            # A rejected configuration leaves the live server running its old routes.
            # If reload reached Caddy before a transport error, reapply the saved file.
            if reload_started:
                caddy("caddy", "reload", "--config", CONFIG)
            raise
        print(f"Изменение применено через caddy reload: {DOMAIN}.")


if __name__ == "__main__":
    main()
