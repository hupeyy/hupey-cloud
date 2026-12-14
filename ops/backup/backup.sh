#!/bin/bash
# Usage: ops/backup/backup.sh <tag>
# Takes consistent copies of the live databases into a staging folder, then one restic snapshot.
# Tag "weekly" then keeps 8 weekly and 6 monthly "weekly" snapshots (D-388); other tags are never pruned.
set -euo pipefail
tag=${1:?usage: backup.sh <tag>}
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
staging=$HOME/backup-staging
restic=$here/restic.sh

mkdir -p "$staging"; chmod 700 "$staging"; rm -rf "${staging:?}"/*
trap 'exit 143' TERM INT

docker exec hupey-cloud-authentik-db-1 pg_dump -U authentik -d authentik | gzip > "$staging/authentik.sql.gz"
docker exec hupey-cloud-mealie-1 python3 -c 'import sqlite3; s=sqlite3.connect("/app/data/mealie.db"); d=sqlite3.connect("/app/data/.mealie-snapshot.db"); s.backup(d); d.close()'
mv "$root/mealie-data/.mealie-snapshot.db" "$staging/mealie.db"

docker exec hupey-cloud-mc-1 rcon-cli save-off >/dev/null
trap 'docker exec hupey-cloud-mc-1 rcon-cli save-on >/dev/null' EXIT
docker exec hupey-cloud-mc-1 rcon-cli save-all flush >/dev/null
sleep 5
cp -a "$root/mc-data/world" "$staging/mc-world"
docker exec hupey-cloud-mc-1 rcon-cli save-on >/dev/null
trap - EXIT

RESTIC_MOUNTS="-v $root:/src/hupey-cloud:ro -v $HOME/terraria-worlds:/src/terraria-worlds:ro -v $staging:/src/staging:ro" \
"$restic" backup --tag "$tag" /src/hupey-cloud /src/terraria-worlds /src/staging \
  --exclude /src/hupey-cloud/secrets/.env --exclude /src/hupey-cloud/.env --exclude '/src/hupey-cloud/.env.*' \
  --exclude /src/hupey-cloud/certbot --exclude /src/hupey-cloud/authentik/database \
  --exclude '/src/hupey-cloud/mealie-data/mealie.db*' --exclude /src/hupey-cloud/mc-data/world \
  --exclude node_modules --exclude .svelte-kit --exclude /src/hupey-cloud/frontend/build \
  --exclude venv --exclude '*.log' --exclude '*.log.*'


if [ "$tag" = weekly ]; then
  "$restic" forget --tag weekly --keep-weekly 8 --keep-monthly 6 --prune
fi
rm -rf "${staging:?}"/*
