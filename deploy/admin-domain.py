#!/usr/bin/env python3
"""Install the LiveOps panel at the existing game domain on the shared VPS."""
import argparse
import fcntl
import ipaddress
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SETTINGS = ROOT / "deploy/.admin-domain.env"
SITE = "attackdefence.online"
SERVICE = "asgard-online-game"
COMPOSE = ["docker", "compose", "-f", "compose.shared.yaml"]


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def output(*args):
    return run(*args, stdout=subprocess.PIPE, text=True).stdout.strip()


def replace_file(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(data)
            tmp.flush()
            os.fsync(tmp.fileno())
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def pairs(lines):
    return dict(line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))


def allowed_networks(previous):
    saved = pairs(previous.splitlines()).get("ASGARD_ADMIN_CLIENT_NETWORKS", "")
    source = "explicit"
    if os.getenv("ASGARD_ADMIN_CIDRS"):
        value = os.environ["ASGARD_ADMIN_CIDRS"]
    elif saved and "# access: explicit" in previous:
        value = saved
    elif os.getenv("SSH_CONNECTION"):
        source, value = "ssh", os.environ["SSH_CONNECTION"].split()[0]
    elif saved:
        source, value = "ssh", saved
    else:
        value = input("Укажите внешний IP или VPN-подсеть компьютера, с которого откроете панель: ")
    networks = [ipaddress.ip_network(v.strip(), strict=False) for v in value.split(",")]
    if any(n.prefixlen == 0 for n in networks):
        raise ValueError("Для панели укажите адрес оператора или подсеть офиса/VPN.")
    return source, ",".join(str(n) for n in networks), str(networks[0].network_address)


def backup(container):
    # VACUUM INTO includes committed WAL data. Stream the snapshot outside Docker.
    folder = Path(os.environ.get("ASGARD_BACKUP_DIR") or Path.home() / "asgard-backups")
    folder.mkdir(mode=0o700, exist_ok=True)
    script = """
      const { DatabaseSync } = require('node:sqlite'), fs = require('node:fs'), os = require('node:os');
      const dir = fs.mkdtempSync(os.tmpdir()+'/asgard-'), file = dir+'/world.sqlite';
      (async () => {
        try {
          const source = process.env.ASGARD_DATA+'/world.sqlite';
          if (!fs.existsSync(source)) return;
          const db = new DatabaseSync(source, {readOnly:true});
          db.exec('PRAGMA busy_timeout=10000');
          db.prepare('VACUUM INTO ?').run(file);
          db.close();
          await require('node:stream/promises').pipeline(fs.createReadStream(file), process.stdout);
        } finally { fs.rmSync(dir, {recursive:true}); }
      })().catch(e => {console.error(e.message); process.exitCode=1;});
    """
    with tempfile.NamedTemporaryFile(prefix="world-admin-", suffix=".sqlite", dir=folder, delete=False) as tmp:
        try:
            command = ["docker", "exec", container] if container else [
                *COMPOSE, "run", "--rm", "--no-deps", "-T", SERVICE]
            run(*command, "node", "-e", script, stdout=tmp)
            size = os.fstat(tmp.fileno()).st_size
            if not container and not size:
                Path(tmp.name).unlink()
                return
            if size < 100:
                raise RuntimeError("Не удалось получить копию SQLite.")
        except BaseException:
            Path(tmp.name).unlink(missing_ok=True)
            raise
    print("Копия мира:", tmp.name, flush=True)


def install():
    os.chdir(ROOT)
    proxy = os.getenv("ASGARD_CADDY_CONTAINER", "praktika-caddy-1")
    network = os.getenv("ASGARD_PROXY_NETWORK", "praktika_default")
    route = [sys.executable, "deploy/caddy-site.py"]
    previous = SETTINGS.read_bytes() if SETTINGS.is_file() else None
    previous_text = (previous or b"").decode()
    stored = pairs(previous_text.splitlines())
    source, clients, probe = allowed_networks(previous_text)
    nets = json.loads(output("docker", "inspect", "-f", "{{json .NetworkSettings.Networks}}", proxy))
    if not nets.get(network, {}).get("IPAddress"):
        raise RuntimeError(f"Caddy {proxy} не имеет адреса IPv4 в сети {network}.")
    peer = ipaddress.IPv4Address(nets[network]["IPAddress"])
    run(*route, "check-admin", "--container", proxy)
    # Detect unsupported Compose versions before touching the service.
    run(*COMPOSE, "config", "--quiet")
    cid = output(*COMPOSE, "ps", "--all", "--quiet", SERVICE)
    old = json.loads(output("docker", "inspect", cid))[0] if cid else None
    before = pairs(old["Config"]["Env"]) if old else {}
    settings = {
        "ASGARD_ADMIN_PORT": "3101", "ASGARD_ADMIN_BIND": "0.0.0.0",
        "ASGARD_ADMIN_HTTPS": "1", "ASGARD_ADMIN_HOSTS": SITE,
        "ASGARD_ADMIN_NETWORKS": str(peer) + "/32", "ASGARD_TRUSTED_PROXY": str(peer) + "/32",
        "ASGARD_ADMIN_CLIENT_NETWORKS": clients, "ASGARD_BUILD": output("git", "rev-parse", "--short", "HEAD")
    }
    # Preserve optional integration secrets when migrating from the SSH overlay.
    for key in ("ASGARD_PROVIDER_SECRET", "ASGARD_PUSH_CONTACT", "ASGARD_REGION"):
        value = os.getenv(key, before.get(key, stored.get(key, "")))
        if "\n" in value or "\r" in value:
            raise ValueError(f"{key} должен занимать одну строку.")
        if value:
            settings[key] = value
    updated = ("# access: " + source + "\n" + "".join(f"{k}={v}\n" for k, v in settings.items())).encode()
    running = old and old["State"]["Running"]
    run(*COMPOSE, "build", SERVICE)
    image = output(*COMPOSE, "config", "--images")
    new_image = output("docker", "image", "inspect", "-f", "{{.Id}}", image)
    if not running or previous != updated or old["Image"] != new_image:
        backup(cid if running else None)
    replace_file(SETTINGS, updated)
    try:
        run(*COMPOSE, "up", "-d", "--no-deps", "--wait", "--wait-timeout", "120", SERVICE)
        html = output("docker", "exec", proxy, "wget", "-Y", "off", "-qO-", "--header", f"Host: {SITE}",
                      "--header", f"X-Asgard-Admin-Client: {probe}", f"http://{SERVICE}:3101/admin")
        if "<title>Асгард · Управление игрой</title>" not in html:
            raise RuntimeError("Caddy не видит страницу панели.")
    except BaseException:
        if previous is None:
            SETTINGS.unlink(missing_ok=True)
        else:
            replace_file(SETTINGS, previous)
        if old:
            print("Восстанавливаю предыдущий образ Asgard.", file=sys.stderr)
            files = COMPOSE.copy()
            env = {**os.environ, **{k: v for k, v in before.items() if k.startswith("ASGARD_")}}
            ports = (old["HostConfig"].get("PortBindings") or {}).get("3101/tcp")
            if ports:
                files += ["-f", "compose.admin.yaml"]
                env["ASGARD_ADMIN_HOST_PORT"] = ports[0]["HostPort"]
            with tempfile.NamedTemporaryFile(mode="w", suffix=".json") as rollback:
                json.dump({"services": {SERVICE: {"image": old["Image"], "pull_policy": "never"}}}, rollback)
                rollback.flush()
                restore = ["up", "-d", "--no-build", "--no-deps", "--wait"] if running else ["create", "--no-build"]
                run(*files, "-f", rollback.name, *restore, SERVICE, env=env)
        raise
    run(*route, "admin", "--container", proxy)
    run(*COMPOSE, "exec", "-T", SERVICE, "node", "ops/bootstrap-owner.mjs")
    print(f"Панель готова: https://{SITE}/admin\nДоступ для: {clients}")


if __name__ == "__main__":
    argparse.ArgumentParser(description=__doc__).parse_args()
    try:
        # The file itself is atomically replaced. Lock a stable directory descriptor across the installation.
        lock = os.open(ROOT / "deploy", os.O_RDONLY)
        try:
            fcntl.flock(lock, fcntl.LOCK_EX)
            install()
        finally:
            os.close(lock)
    except (EOFError, ValueError, RuntimeError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(f"Установка панели остановлена: {exc}")
