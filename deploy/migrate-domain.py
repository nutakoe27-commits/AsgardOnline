"""Publish the installed build and migrate the existing shared Asgard installation."""
import fcntl
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
COMPOSE = ["docker", "compose", "-f", "compose.shared.yaml"]
SERVICE = "asgard-online-game"
GAME = "asgardmmo.online"
CRM = "admin." + GAME
CADDY = os.environ.get("ASGARD_CADDY_CONTAINER", "praktika-caddy-1")
BACKUPS = Path(os.environ.get("ASGARD_BACKUP_DIR") or Path.home() / "asgard-backups")


def run(*args, capture=False, **kwargs):
    return subprocess.run(args, cwd=ROOT, check=True, capture_output=capture, **kwargs)


def output(*args):
    return run(*args, capture=True).stdout.decode().strip()


def routes(action):
    run(sys.executable, "deploy/caddy-site.py", action, "--container", CADDY)


def backup(container, folder):
    # VACUUM INTO includes committed WAL pages while the game continues serving requests.
    script = """
      const { DatabaseSync } = require('node:sqlite'), fs = require('node:fs');
      const db = new DatabaseSync(process.env.ASGARD_DATA + '/world.sqlite', {readOnly:true, timeout:10000});
      const file = fs.mkdtempSync('/tmp/asgard-backup-') + '/world.sqlite';
      (async () => {
        try {
          db.prepare('VACUUM INTO ?').run(file);
          await require('node:stream/promises').pipeline(fs.createReadStream(file), process.stdout);
        } finally { db.close(); fs.rmSync(require('node:path').dirname(file), {recursive:true, force:true}); }
      })().catch(error => { console.error(error.message); process.exitCode = 1; });
    """
    snapshot = folder / "world.sqlite"
    with snapshot.open("xb") as dest:
        run("docker", "exec", container, "node", "-e", script, stdout=dest)
    with sqlite3.connect(snapshot.as_uri() + "?mode=ro", uri=True) as db:
        if db.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
            raise RuntimeError("Проверка копии мира не пройдена.")
        builds = {row[0] for row in db.execute("SELECT id FROM release_builds")}
    archive = folder / "releases.tar.gz"
    with archive.open("xb") as dest:
        run("docker", "exec", container, "tar", "--exclude=releases/.install-*",
            "-C", "/var/lib/asgard", "-czf", "-", "releases", stdout=dest)
    # Ensure that every release referenced by the database has its rules in the backup.
    entries = set(output("tar", "-tzf", str(archive)).splitlines())
    if not builds or any(f"releases/{build}/league-engine.mjs" not in entries for build in builds):
        raise RuntimeError("Копия библиотеки выпусков неполна.")
    print(f"Копия мира и выпусков проверена: {folder}", flush=True)


def https(host, path, *, status=False):
    args = ["curl", "--noproxy", "*", "--silent", "--show-error", "--max-time", "8"]
    args += ["-o", "/dev/null", "-w", "%{http_code}"] if status else ["--fail"]
    return output(*args, f"https://{host}{path}")


def wait_for_sites(*, before_switch=False):
    deadline = time.monotonic() + 180
    while True:
        try:
            # With the old image, the CRM deliberately rejects the new Host until cutover.
            if before_switch and https(CRM, "/", status=True) == "404":
                sites = [(GAME, "hall")]
            else:
                sites = [(GAME, "hall"), (CRM, "crm")]
            for host, edition in sites:
                if f'name="asgard-edition" content="{edition}"' not in https(host, "/"):
                    raise RuntimeError(f"{host} возвращает другую страницу.")
            if not before_switch and https(CRM, "/api/me", status=True) != "401":
                raise RuntimeError("Закрытый API CRM должен отвечать HTTP 401.")
            if not isinstance(json.loads(https(GAME, "/api/hall")).get("worlds"), list):
                raise RuntimeError("Игра не вернула список миров.")
            return
        except (ValueError, RuntimeError, subprocess.CalledProcessError) as exc:
            if time.monotonic() >= deadline:
                raise RuntimeError(f"Проверка новых адресов по HTTPS не прошла: {exc}") from exc
            time.sleep(3)


def volume(container):
    mounts = json.loads(output("docker", "inspect", "-f", "{{json .Mounts}}", container))
    return next((m.get("Name") for m in mounts if m["Destination"] == "/var/lib/asgard" and m["Type"] == "volume"), None)


def up(host):
    run(*COMPOSE, "up", "-d", "--no-deps", "--no-build", "--wait", "--wait-timeout", "120",
        SERVICE, env={**os.environ, "ASGARD_CRM_HOST": host})


def migrate():
    old = output(*COMPOSE, "ps", "-q", SERVICE)
    if not old:
        raise RuntimeError("Действующий игровой контейнер не найден в этом проекте Compose.")
    config = json.loads(output(*COMPOSE, "config", "--format", "json"))
    source = next(v["source"] for v in config["services"][SERVICE]["volumes"] if v["target"] == "/var/lib/asgard")
    data = volume(old)
    if not data or data != config["volumes"][source]["name"]:
        raise RuntimeError("Том действующего мира отличается от тома в Compose.")
    image = output("docker", "inspect", "-f", "{{.Image}}", old)
    old_host = output("docker", "exec", old, "printenv", "ASGARD_CRM_HOST")
    image_name = output(*COMPOSE, "config", "--images", SERVICE)
    folder = Path(tempfile.mkdtemp(prefix="domain-", dir=BACKUPS))
    backup(old, folder)
    run(*COMPOSE, "build", SERVICE)
    routes("prepare-domains")
    print("Жду TLS на новых доменах перед переключением игрового сервиса…", flush=True)
    wait_for_sites(before_switch=True)
    try:
        up(CRM)
        if volume(output(*COMPOSE, "ps", "-q", SERVICE)) != data:
            raise RuntimeError("Игровой сервис запущен с другим томом.")
        print("Проверяю игру и закрытый API CRM через публичный HTTPS…", flush=True)
        wait_for_sites()
    except (RuntimeError, subprocess.CalledProcessError, KeyboardInterrupt):
        print("Возвращаю предыдущий образ и домен CRM.", file=sys.stderr)
        run("docker", "image", "tag", image, image_name)
        up(old_host)
        raise
    # Publish only after verifying both sites. Repeated runs with this policy are idempotent.
    build = output(*COMPOSE, "exec", "-T", SERVICE, "node", "crm/publish-installed.mjs")
    if json.loads(https(GAME, "/api/release")).get("build") != build:
        raise RuntimeError("Общая версия на домене игры отличается от опубликованной.")
    routes("redirect-domains")
    caddyfile = output("docker", "exec", CADDY, "cat", "/etc/caddy/Caddyfile")
    for old, new in (("attackdefence.online", GAME), ("admin.attackdefence.online", CRM)):
        if f"{old} {{\n\tredir https://{new}{{uri}} 308\n}}" in caddyfile:
            path = "/play?world=classic"
            actual = output("curl", "--noproxy", "*", "-sS", "--max-time", "12", "-o", "/dev/null",
                            "-w", "%{http_code} %{redirect_url}", f"https://{old}{path}")
            if actual != f"308 https://{new}{path}":
                raise RuntimeError(f"Билд опубликован. Проверьте перенаправление {old}.")
    print(f"Общий билд {build} доступен на https://{GAME}/ · CRM https://{CRM}/")


if __name__ == "__main__":
    try:
        BACKUPS.mkdir(mode=0o700, parents=True, exist_ok=True)
        with (BACKUPS / ".domain.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            migrate()
    except (OSError, ValueError, RuntimeError, StopIteration, sqlite3.Error, subprocess.CalledProcessError) as exc:
        if isinstance(exc, subprocess.CalledProcessError) and exc.stderr:
            print(exc.stderr.decode(errors="replace").strip(), file=sys.stderr)
        sys.exit(f"Перенос остановлен. {exc}")
