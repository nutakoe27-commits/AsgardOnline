#!/usr/bin/env bash
# Stage a committed public/ build in the running Asgard container.
set -euo pipefail
cd "$(dirname "$0")/.."
commit=$(git rev-parse --verify --end-of-options "${1:-HEAD}^{commit}")
label="${2:-$(git show -s --format='%h %s' "$commit")}"
git archive "$commit" public | docker compose -f compose.shared.yaml exec -T asgard-online-game sh -ec '
  stage=$(mktemp -d)
  trap '\''rm -rf "$stage"'\'' EXIT
  tar -xf - -C "$stage"
  node crm/stage-release.mjs "$stage/public" "$1"
' stage "$label"
