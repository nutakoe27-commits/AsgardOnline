#!/usr/bin/env bash
# Run after the caller has fetched and fast-forwarded main on the shared VPS.
set -euo pipefail
if [[ $# != 1 || ( $1 != rollback && ! $1 =~ ^[0-9a-f]{40}$ ) ]]; then
  echo 'Usage: bash deploy/update-game.sh <full-main-sha|rollback>' >&2
  exit 2
fi
if [[ "$(pwd -P)" != /root/AsgardOnline ]]; then
  echo 'Ожидается рабочий каталог /root/AsgardOnline.' >&2
  exit 2
fi
exec python3 -I deploy/update_game.py "$1"
