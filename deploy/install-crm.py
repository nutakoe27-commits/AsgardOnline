"""Install the CRM alongside the running Asgard game on a shared VPS."""
from pathlib import Path
import os
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
COMPOSE = ["docker", "compose", "-f", "compose.shared.yaml"]
SERVICE = "asgard-online-game"
HOST = "admin.attackdefence.online"


def run(*args, capture=False):
    return subprocess.run(args, cwd=ROOT, check=True, text=True,
                          stdout=subprocess.PIPE if capture else None).stdout


def main():
    proxy = os.environ.get("ASGARD_CADDY_CONTAINER", "praktika-caddy-1")
    run(*COMPOSE, "config", "--quiet")
    run("docker", "inspect", "-f", "{{.Name}}", proxy)
    run(*COMPOSE, "up", "-d", "--build", "--no-deps", "--wait", SERVICE)
    run(*COMPOSE, "exec", "-T", SERVICE, "node", "crm/provision.mjs")
    run(sys.executable, "deploy/caddy-site.py", "crm-add", "--container", proxy)
    # ACME can finish a few seconds after a successful configuration reload.
    for attempt in range(16):
        try:
            page = run("curl", "-fsS", "--max-time", "8", f"https://{HOST}/", capture=True)
            if 'name="asgard-edition" content="crm"' not in page:
                sys.exit("Адрес CRM отвечает другой страницей. Проверьте DNS и маршрут.")
            break
        except subprocess.CalledProcessError:
            if attempt == 15:
                sys.exit("HTTPS CRM пока недоступен. Проверьте DNS и журнал Caddy, затем повторите установку.")
            time.sleep(3)
    status = run("curl", "-sS", "--max-time", "10", "-o", "/dev/null", "-w", "%{http_code}",
                 f"https://{HOST}/api/me", capture=True)
    if status != "401":
        sys.exit(f"Проверка закрытого API CRM вернула HTTP {status}, ожидался 401.")
    run("curl", "-fsS", "--max-time", "10", "-o", "/dev/null", "https://attackdefence.online/")
    print(f"Игра отвечает. Панель доступна по https://{HOST}/")


if __name__ == "__main__":
    try:
        main()
    except (OSError, subprocess.CalledProcessError) as exc:
        sys.exit(f"Установка остановлена: {exc}")
