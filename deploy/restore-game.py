"""Restore the game-only build on the shared VPS, retaining the existing world volume."""
import fcntl
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
COMPOSE = ["docker", "compose", "-f", "compose.shared.yaml"]
SERVICE = "asgard-online-game"
BACKUPS = Path(os.getenv("ASGARD_BACKUP_DIR") or Path.home() / "asgard-backups")
RETIRED_TABLES = {
    "ops_" + suffix for suffix in """
    staff sessions requests audit profile login presence sanction pool links platform_receipts
    native_devices native_jobs hardware report chat assets ledger policy events offers letters
    inbox receipts payments payment_events errors samples connect actions receivers push delivery
    flow keyring
    """.split()
}


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def output(*args):
    return run(*args, stdout=subprocess.PIPE, text=True).stdout.strip()


def snapshot():
    # The old writer is stopped. Back up the existing volume, including committed WAL pages.
    script = """
      const fs = require('node:fs'), os = require('node:os'), {DatabaseSync} = require('node:sqlite');
      const source = process.env.ASGARD_DATA + '/world.sqlite';
      if (!fs.existsSync(source)) process.exit(0);
      const dir = fs.mkdtempSync(os.tmpdir() + '/world-');
      (async () => {
        try {
          const db = new DatabaseSync(source, {readOnly:true}), file = dir + '/snapshot';
          db.prepare('VACUUM INTO ?').run(file);
          db.close();
          await require('node:stream/promises').pipeline(fs.createReadStream(file), process.stdout);
        } finally { fs.rmSync(dir, {recursive:true}); }
      })().catch(e => { console.error(e.message); process.exitCode = 1; });
    """
    with tempfile.NamedTemporaryFile(dir=BACKUPS, prefix="world-before-rollback-", suffix=".sqlite",
                                     delete=False) as backup:
        try:
            run(*COMPOSE, "run", "--rm", "--no-deps", "-T", SERVICE, "node", "-e", script, stdout=backup)
            if os.fstat(backup.fileno()).st_size == 0:
                Path(backup.name).unlink()
                return []
            os.fsync(backup.fileno())
            with sqlite3.connect(Path(backup.name).as_uri() + "?mode=ro", uri=True) as db:
                if db.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
                    raise RuntimeError("Не прошла проверка резервной копии мира.")
                archived = {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}
        except BaseException:
            Path(backup.name).unlink(missing_ok=True)
            raise
    print("Проверенная копия мира:", backup.name, flush=True)
    return sorted(archived & RETIRED_TABLES)


def verify_game():
    args = ["curl", "--noproxy", "*", "--resolve", "attackdefence.online:443:127.0.0.1",
            "--silent", "--show-error", "--max-time", "15"]
    site = "https://attackdefence.online"
    hall = json.loads(output(*args, "--fail", site + "/api/hall"))
    if not {"classic", "swift"} <= {w["id"] for w in hall["worlds"]}:
        raise RuntimeError("На домене не подтверждено лобби с двумя игровыми мирами.")
    for path in ("/admin", "/admin/api/me", "/api/live/feed"):
        if output(*args, "--output", "/dev/null", "--write-out", "%{http_code}", site + path) != "404":
            raise RuntimeError(f"Домен вернул неожиданный ответ для {path}.")


def restore():
    proxy = os.getenv("ASGARD_CADDY_CONTAINER", "praktika-caddy-1")
    old = output(*COMPOSE, "ps", "-q", SERVICE)
    old_image = output("docker", "inspect", "-f", "{{.Image}}", old) if old else None
    image = output(*COMPOSE, "config", "--images")
    BACKUPS.mkdir(mode=0o700, parents=True, exist_ok=True)
    run(*COMPOSE, "build", SERVICE)
    run(sys.executable, "deploy/caddy-site.py", "game-only", "--container", proxy)
    try:
        if old:
            run(*COMPOSE, "stop", SERVICE)
        tables = snapshot()
        run(*COMPOSE, "up", "-d", "--no-deps", "--no-build", "--wait", SERVICE)
        verify_game()
    except BaseException:
        if old:
            print("Восстанавливаю работу прежнего игрового образа.", file=sys.stderr)
            run("docker", "image", "tag", old_image, image)
            run(*COMPOSE, "up", "-d", "--no-deps", "--no-build", "--wait", SERVICE)
        raise
    if tables:
        # Only remove named tables that actually made it into the verified snapshot.
        cleanup = """
          const {DatabaseSync} = require('node:sqlite');
          const db = new DatabaseSync(process.env.ASGARD_DATA+'/world.sqlite');
          db.exec('PRAGMA busy_timeout=10000; BEGIN IMMEDIATE');
          try {
            for (const t of process.argv.slice(1)) {
              if (!/^ops_[a-z_]+$/.test(t)) throw Error('Unexpected table');
              db.exec('DROP TABLE IF EXISTS "'+t+'"');
            }
            db.exec('COMMIT');
          } finally { db.close(); }
        """
        run(*COMPOSE, "exec", "-T", SERVICE, "node", "-e", cleanup, *tables)
    settings = ROOT / "deploy/.admin-domain.env"
    if settings.exists():
        with settings.open("rb") as src, tempfile.NamedTemporaryFile(dir=BACKUPS, prefix="retired-settings-",
                                                                     delete=False) as dst:
            dst.write(src.read())
            dst.flush()
            os.fsync(dst.fileno())
        settings.unlink()
    print("Игра доступна на https://attackdefence.online/ · /admin возвращает 404.")


if __name__ == "__main__":
    os.chdir(ROOT)
    lock = os.open(ROOT / "deploy", os.O_RDONLY)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX)
        restore()
    except (OSError, ValueError, RuntimeError, sqlite3.Error, subprocess.CalledProcessError) as exc:
        sys.exit(f"Не удалось завершить откат: {exc}")
    finally:
        os.close(lock)
