"""Publish an already fast-forwarded server build. Rollback never restores a database."""
from contextlib import closing
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import signal
import sqlite3
import subprocess
import sys
import tempfile
from time import sleep

ROOT = Path(__file__).resolve().parents[1]
# Use the shared VPS's existing online SQLite and release-library backup,
# Docker and HTTPS checks. Do not call migrate() or touch Caddy.
shared = runpy.run_path(str(ROOT / "deploy/migrate-domain.py"))
COMPOSE, SERVICE, GAME, BACKUPS = (shared[k] for k in ("COMPOSE", "SERVICE", "GAME", "BACKUPS"))
run, output, backup, volume, https, wait_for_sites = (
    shared[k] for k in ("run", "output", "backup", "volume", "https", "wait_for_sites"))
DATA = "/var/lib/asgard"
LAST = BACKUPS / ".last-game-update"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def verify_checkout(sha):
    require(re.fullmatch("[0-9a-f]{40}", sha) and output("git", "branch", "--show-current") == "main" and
            output("git", "rev-parse", "HEAD") == sha == output("git", "rev-parse", "refs/remotes/origin/main"),
            "Нужны main, HEAD и origin/main с указанным SHA.")
    changed = output("git", "status", "--porcelain", "--untracked-files=normal", "--",
                     "public", "crm", "deploy/update_game.py", "deploy/update-game.sh", "deploy/migrate-domain.py",
                     ":(glob)*.mjs", "Dockerfile", ".dockerignore",
                     "compose.yaml", "compose.shared.yaml", "RELEASE_NAME")
    require(not changed, "В исходниках сборки есть локальные изменения.")


def client_id():
    # Match the ASCII paths and compact JSON manifest in crm/release-builds.mjs.
    root = ROOT / "public"
    files = sorted((p.relative_to(root).as_posix(), p) for p in root.rglob("*") if p.is_file())
    manifest = [[key, hashlib.sha256(path.read_bytes()).hexdigest()] for key, path in files]
    return hashlib.sha256(json.dumps(manifest, separators=(",", ":")).encode()).hexdigest()[:32]


def configuration():
    config = json.loads(output(*COMPOSE, "config", "--format", "json"))
    require(config["name"] == "asgard-online" and list(config["services"]) == [SERVICE],
            "Ожидается только игровой сервис проекта asgard-online.")
    service = config["services"][SERVICE]
    mounts = [v for v in service["volumes"] if v["target"] == DATA]
    require(len(mounts) == 1 and mounts[0]["type"] == "volume" and mounts[0]["source"] == "world",
            "Нужен именованный том world для /var/lib/asgard.")
    name = config["volumes"]["world"]["name"]
    require(name and output("docker", "volume", "inspect", "-f", "{{.Name}}", name) == name,
            "Исходный том игры не найден.")
    require(service["environment"].get("ASGARD_CRM_HOST") == shared["CRM"], "Неожиданный домен панели.")
    return name, output(*COMPOSE, "config", "--images", SERVICE)


def container(expected, *, optional=False):
    cid = output(*COMPOSE, "ps", "-q", SERVICE)
    if optional and not cid:
        return None, None
    require(cid and volume(cid) == expected, "Игра не запущена или отличается том действующего мира.")
    # A broken replacement may be restarting and unable to accept docker exec.
    if not optional:
        require(output("docker", "exec", cid, "printenv", "ASGARD_DATA") == DATA, "Другой каталог данных.")
        run("docker", "exec", cid, "test", "-s", DATA + "/world.sqlite")
    return cid, output("docker", "inspect", "-f", "{{.Image}}", cid)


def verify_sites(build, *, landing=False, staged=None):
    wait_for_sites()  # Includes HTTPS for the CRM, its 401 guard and the public hall.
    require(https(GAME, "/api/account/profile", status=True) == "401", "Профиль доступен гостю.")
    marker = f'name="asgard-release" content="{build}"'
    # A proxy may finish a request against the previous upstream during cutover.
    for attempt in range(3):
        try:
            release = json.loads(https(GAME, "/api/release"))
            require(isinstance(release, dict) and release.get("build") == build and marker in https(GAME, "/"),
                    "Главное меню раздаёт другой билд.")
            catalogue = json.loads(https(GAME, "/api/lobby-world/catalogue"))
            # Owners can remove every public world, including the built-in ones.
            require(catalogue["account"] is None and isinstance(catalogue["worlds"], list) and
                    all(isinstance(w, dict) and w["id"] and w["start"] < w["end"] for w in catalogue["worlds"]),
                    "Не удалось получить гостевой каталог Мидгарда.")
            if staged or landing:
                require(catalogue["landing"] is None and json.loads(https(GAME, "/api/lobby-account/landing")) is None and
                        "loadLanding" in https(GAME, f"/_build/{staged or build}/landing-save.mjs"),
                        "Нет учебного API или файлов сборки.")
            if landing:
                course = https(GAME, "/kingdom?course=landing")
                require(marker in course and 'id="landing-course"' in course, "Не удалось открыть «Первую высадку».")
            break
        except (RuntimeError, ValueError, TypeError, KeyError, subprocess.CalledProcessError):
            if attempt == 2:
                raise
            sleep(2)
    print(f"HTTPS, CRM, вход, Мидгард и сборка {build} проверены.", flush=True)


def switch(folder, plan, target):
    require(configuration() == (plan["volume"], plan["name"]), "Изменились параметры Compose.")
    # Compose must fail closed instead of creating an empty replacement volume.
    run(*COMPOSE, "-f", str(folder / "volume.json"), "up", "-d", "--no-deps", "--no-build",
        "--pull", "never", "--wait", "--wait-timeout", "120", SERVICE)
    cid, image = container(plan["volume"])
    require(image == target, "В контейнере другой образ.")
    return cid


# CRM's restore keeps the complete previous distribution (including pins and
# rollout). Do not undo another administrator's later actions.
RESTORE = """
import { releaseStore } from './crm/releases.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
const [revision, build, stable, mode] = process.argv.slice(1), target = Number(revision);
const dir = process.env.ASGARD_DATA;
const db = new DatabaseSync(dir+'/world.sqlite', {readOnly:mode === 'check', timeout:5000});
try {
  const past = db.prepare('SELECT policy FROM release_history WHERE rev=?').get(target);
  const row = db.prepare('SELECT rev,policy,actor,change FROM release_history ORDER BY rev DESC LIMIT 1').get();
  if (!past || JSON.parse(past.policy).stable !== stable)
    throw Error('В текущей базе нет прежней политики раздачи.');
  if (row.policy !== past.policy) {
    if (row.rev !== target+1 || row.actor !== 'deploy' ||
        JSON.parse(row.change).action !== 'publish' || JSON.parse(row.policy).stable !== build)
      throw Error('Раздачу изменил другой оператор. Проверьте раздел «Версии».');
    if (mode !== 'check') {
      const store = releaseStore(db, dir+'/releases', '/app/public', process.env.ASGARD_BUILD_REF);
      store.change('deploy', {action:'restore', revision:row.rev, target,
        request:randomUUID(), reason:'Возврат предыдущей сборки и назначений после обновления'});
    }
  }
} finally { db.close(); }
"""


def rollback(folder):
    plan = json.loads((folder / "rollback.json").read_text())
    require(configuration() == (plan["volume"], plan["name"]), "Изменились параметры Compose.")
    running, current = container(plan["volume"], optional=True)
    require(current in (None, plan["image"], plan["candidate"]), "На сервере уже другой образ.")
    restore = ["node", "--input-type=module", "-e", RESTORE, str(plan["revision"]), plan["build"], plan["stable"]]
    if running and output("docker", "inspect", "-f", "{{.State.Health.Status}}", running) == "healthy":
        run("docker", "exec", running, *restore, "check")
    print(f"Возвращаю образ и раздачу из {folder}. Действующий том остаётся подключён.", flush=True)
    try:
        run("docker", "image", "inspect", plan["image"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except subprocess.CalledProcessError:
        run("docker", "image", "load", "-i", str(folder / "image.tar"))
    run("docker", "image", "tag", plan["image"], plan["name"])
    cid = switch(folder, plan, plan["image"])
    run("docker", "exec", cid, *restore)
    verify_sites(plan["stable"])


def update(sha):
    verify_checkout(sha)
    data, name = configuration()
    cid, image = container(data)
    folder = Path(tempfile.mkdtemp(prefix="game-", dir=BACKUPS))
    backup(cid, folder)
    with closing(sqlite3.connect((folder / "world.sqlite").as_uri() + "?mode=ro", uri=True)) as db:
        rev, policy = db.execute("SELECT rev,policy FROM release_history ORDER BY rev DESC LIMIT 1").fetchone()
    policy = json.loads(policy)
    stable = policy["stable"]
    verify_sites(stable)
    tag = "asgard-online-game:" + folder.name
    run("docker", "image", "tag", image, tag)
    run("docker", "image", "save", "-o", str(folder / "image.tar"), tag)
    run(*COMPOSE, "build", SERVICE)
    verify_checkout(sha)
    require(container(data) == (cid, image), "За время сборки активный контейнер изменился.")
    build = client_id()
    candidate = output("docker", "image", "inspect", "-f", "{{.Id}}", name)
    if candidate == image and stable == build and not (policy.get("rollout") or policy.get("pins")):
        verify_sites(build, landing=True)
        return  # Keep the previous rollback target on a repeated workflow run.
    plan = dict(sha=sha, volume=data, image=image, name=name, candidate=candidate, build=build,
                revision=rev, stable=stable, policy=policy)
    (folder / "rollback.json").write_text(json.dumps(plan))
    (folder / "volume.json").write_text(json.dumps(dict(services={SERVICE: {"image": name}},
        volumes={"world": {"name": data, "external": True}})))
    (folder / "pointer").write_text(folder.name)
    (folder / "pointer").replace(LAST)
    try:
        active = switch(folder, plan, candidate)
        verify_sites(stable, staged=build)
        published = output("docker", "exec", active, "node", "crm/publish-installed.mjs", str(rev), build)
        require(published == build, "Идентификатор установленной сборки не совпадает с файлами main.")
        verify_sites(build, landing=True)
    except BaseException:
        rollback(folder)
        raise
    print(f"Опубликовано {sha} · {build}. Копия и данные отката в {folder}.")


def main(action):
    require(ROOT == Path("/root/AsgardOnline") == Path.cwd(), "Ожидается каталог /root/AsgardOnline.")
    os.umask(0o077)
    BACKUPS.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (BACKUPS / ".domain.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if action == "rollback":
            name = LAST.read_text().strip()
            require(re.fullmatch("game-[a-z0-9_]+", name), "Неверное имя каталога отката.")
            rollback(BACKUPS / name)
        else:
            update(action)


if __name__ == "__main__":
    def interrupted(*_):
        raise KeyboardInterrupt
    for sig in (signal.SIGHUP, signal.SIGTERM):
        signal.signal(sig, interrupted)
    try:
        main(sys.argv[1])
    except (Exception, KeyboardInterrupt) as error:
        sys.exit(f"Обновление остановлено. {error}")
