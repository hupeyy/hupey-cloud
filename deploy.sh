#!/usr/bin/env bash
# Usage: deploy.sh <prod|dev> <40-char commit sha>
#
# Deploys one commit of this repo to the prod or dev compose project on the Pi:
# lock, pre-deploy restic snapshot, checkout, decrypt secrets, pull, up, nginx test
# and reload, health checks. On a failure after the checkout it redeploys the last
# good commit and still exits non-zero, so the GitHub check goes red.
#
# The whole script is one function, called on the last line. Bash then parses all
# of it before it runs, so the checkout below can rewrite this file safely.
set -euo pipefail

main() {
  local env=${1:-} sha=${2:-}
  [[ $env =~ ^(prod|dev)$ ]] || die "usage: deploy.sh <prod|dev> <sha>"
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || die "sha must be a full 40-character commit id"

  configure "$env"
  mkdir -p "$STATE_DIR"
  start_log
  take_lock

  cd "$CHECKOUT"
  require_clean_tree
  git fetch --quiet origin "$BRANCH"
  git cat-file -e "$sha^{commit}" 2>/dev/null || die "commit $sha is not on GitHub"
  git merge-base --is-ancestor "$sha" "origin/$BRANCH" ||
    die "commit $sha is not on origin/$BRANCH, so it cannot deploy to $env"

  local last_good
  last_good=$(cat "$STATE_DIR/last-good" 2>/dev/null || git rev-parse HEAD)
  log "deploy $env $sha (last good: $last_good)"

  snapshot "$last_good" "$sha"

  if release "$sha"; then
    echo "$sha" > "$STATE_DIR/last-good"
    log "ok: $env is at $sha"
    return 0
  fi

  log "FAILED: $env $sha. Rolling back to $last_good."
  if [[ $last_good != "$sha" ]] && release "$last_good"; then
    log "rolled back to $last_good. Data changes, if any, stay: restore with restic tag pre-${sha:0:12}."
  else
    log "ROLLBACK FAILED: $env needs a hand fix (last good: $last_good)."
  fi
  return 1
}

configure() {
  local env=$1
  ENV_NAME=$env
  PROD_DIR=${HUPEY_PROD_DIR:-$HOME/hupey-cloud}
  if [[ $env == prod ]]; then
    CHECKOUT=$PROD_DIR BRANCH=main COMPOSE_FILE_REL=compose.yml
  else
    CHECKOUT=${HUPEY_DEV_DIR:-$HOME/hupey-cloud-dev} BRANCH=dev COMPOSE_FILE_REL=dev/compose.yml
  fi
  STATE_DIR=${HUPEY_STATE_DIR:-$HOME/.local/state/hupey-deploy}/$env
  LOCK_FILE=${HUPEY_STATE_DIR:-$HOME/.local/state/hupey-deploy}/deploy.lock
  RESTIC_ENV=${HUPEY_RESTIC_ENV:-$HOME/.config/hupey-deploy/restic.env}
  RESTIC_IMAGE=${HUPEY_RESTIC_IMAGE:-restic/restic:0.18.0}
  HEALTH_WAIT=${HUPEY_HEALTH_WAIT:-180}
  PROD_PROJECT=$(basename "$PROD_DIR")
}

# GitHub sees the same lines over ssh. GNU tee -p keeps writing the Pi log when a
# cancelled job closes the ssh pipe, and the HUP/PIPE trap keeps the deploy running.
start_log() {
  trap '' HUP PIPE
  local tee_flags=(-a)
  tee --version >/dev/null 2>&1 && tee_flags=(-p -a)
  exec > >(tee "${tee_flags[@]}" "$STATE_DIR/deploy.log") 2>&1
}

# One lock for both envs: they share nginx and hupey_network.
take_lock() {
  if command -v flock >/dev/null; then
    exec 9>"$LOCK_FILE"
    flock -w 300 9 || die "another deploy has held the lock for 5 minutes"
  else
    local waited=0
    until mkdir "$LOCK_FILE.d" 2>/dev/null; do
      (( waited++ < 300 )) || die "another deploy has held the lock for 5 minutes"
      sleep 1
    done
    trap 'rmdir "$LOCK_FILE.d"' EXIT
  fi
}

require_clean_tree() {
  git diff --quiet HEAD -- ||
    die "$CHECKOUT has uncommitted changes to tracked files; commit or revert them first"
}

release() {
  local sha=$1
  log "release $sha"
  git checkout --quiet --detach "$sha" || return 1
  decrypt_secrets || return 1
  export FRONTEND_TAG
  FRONTEND_TAG=$(git rev-parse "$sha:frontend") || return 1
  compose pull --quiet || return 1
  compose up -d --remove-orphans || return 1
  wait_for_services || return 1
  reload_nginx || return 1
  check_health
}

# Not "compose up --wait": it fails when a one-shot service such as certbot exits.
# A service with a restart policy must be running, and healthy if it has a healthcheck.
wait_for_services() {
  local deadline id line pending policy status health service
  deadline=$((SECONDS + HEALTH_WAIT))
  while :; do
    pending=()
    for id in $(compose ps -aq); do
      line=$(docker inspect -f \
        '{{.HostConfig.RestartPolicy.Name}} {{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}} {{index .Config.Labels "com.docker.compose.service"}}' \
        "$id")
      read -r policy status health service <<<"$line"
      [[ $policy == no || -z $policy ]] && continue
      [[ $status == running && $health =~ ^(healthy|none)$ ]] || pending+=("$service:$status/$health")
    done
    (( ${#pending[@]} == 0 )) && { log "services up"; return 0; }
    (( SECONDS < deadline )) || { log "not up after ${HEALTH_WAIT}s: ${pending[*]}"; return 1; }
    sleep 3
  done
}

decrypt_secrets() {
  [[ -x bin/secrets-decrypt ]] || { log "bin/secrets-decrypt is missing (SOPS, phase 3)"; return 1; }
  bin/secrets-decrypt "$ENV_NAME"
}

compose() {
  docker compose --env-file "$CHECKOUT/.env" -f "$CHECKOUT/$COMPOSE_FILE_REL" "$@"
}

# nginx runs in the prod project and serves both envs.
reload_nginx() {
  local nginx
  nginx=$(docker ps -q \
    --filter "label=com.docker.compose.project=$PROD_PROJECT" \
    --filter "label=com.docker.compose.service=nginx")
  [[ -n $nginx ]] || { log "nginx is not running"; return 1; }
  docker exec "$nginx" nginx -t -q || return 1
  docker exec "$nginx" nginx -s reload || return 1
  # The reload signal returns at once; old workers serve until the new ones start.
  sleep 3
}

# deploy/health-<env>.txt lists one https URL per line. The request goes to this
# Pi's Tailscale address, because the dev hosts answer only Tailscale and the LAN.
check_health() {
  local list=deploy/health-$ENV_NAME.txt addr url hostport host port failed=0
  [[ -f $list ]] || { log "no $list"; return 1; }
  addr=$(tailscale ip -4 2>/dev/null | head -1 || true)
  addr=${HUPEY_HEALTH_ADDR:-${addr:-127.0.0.1}}
  while read -r url; do
    [[ -z $url || $url == \#* ]] && continue
    hostport=${url#*://}; hostport=${hostport%%/*}
    host=${hostport%%:*}
    port=443; [[ $url == http://* ]] && port=80
    [[ $hostport == *:* ]] && port=${hostport##*:}
    if curl -fsS -o /dev/null --retry 6 --retry-delay 5 --retry-all-errors --max-time 10 \
        --resolve "$host:$port:$addr" "$url"; then
      log "health ok: $url"
    else
      log "health FAILED: $url"; failed=1
    fi
  done < "$list"
  return "$failed"
}

# Snapshot the data of each app whose compose folder changes, to the local restic
# repo. deploy/snapshot-paths.txt maps an app to its data paths. The env file sets
# RESTIC_REPOSITORY and RESTIC_PASSWORD_FILE (host paths).
snapshot() {
  local from=$1 to=$2 apps app paths=() tmp
  [[ $ENV_NAME == prod ]] || { log "snapshot: skipped (dev data is disposable)"; return 0; }
  if git diff --quiet "$from" "$to" -- compose.yml; then
    apps=$(git diff --name-only "$from" "$to" -- apps/ | cut -d/ -f2 | sort -u)
  else
    apps=$(ls apps)
  fi
  [[ -n $apps ]] || { log "snapshot: no app changes"; return 0; }

  tmp=$(mktemp -d)
  for app in $apps; do
    if [[ $app == authentik ]]; then
      compose_running_service authentik-db pg_dump -U authentik authentik > "$tmp/authentik.sql" ||
        die "snapshot: pg_dump of authentik failed"
      paths+=("$tmp/authentik.sql")
    fi
    while read -r name path; do
      [[ $name == "$app" && -e $CHECKOUT/$path ]] && paths+=("$CHECKOUT/$path")
    done < <(grep -v '^#' deploy/snapshot-paths.txt)
  done
  if (( ${#paths[@]} == 0 )); then
    log "snapshot: changed apps (${apps//$'\n'/ }) hold no listed data"
    rm -rf "$tmp"; return 0
  fi

  [[ -r $RESTIC_ENV ]] || die "snapshot: $RESTIC_ENV is missing, so prod does not deploy without a backup"
  restic_backup --tag "pre-${to:0:12}" --tag "$ENV_NAME" -- "${paths[@]}" ||
    die "snapshot: restic backup failed"
  rm -rf "$tmp"
  log "snapshot: tag pre-${to:0:12}, ${#paths[@]} paths"
}

# restic runs in its container, as root so it can read every app's files. Each path
# is mounted read-only at the same place, so snapshots carry the host paths.
restic_backup() {
  local args=() mounts=() p RESTIC_REPOSITORY RESTIC_PASSWORD_FILE
  while [[ $1 != -- ]]; do args+=("$1"); shift; done; shift
  # shellcheck source=/dev/null
  . "$RESTIC_ENV"
  for p in "$@"; do mounts+=(-v "$p:$p:ro"); done
  docker run --rm --hostname hupi \
    -v "$RESTIC_REPOSITORY:/repo" -v "$RESTIC_PASSWORD_FILE:/password:ro" \
    -e RESTIC_REPOSITORY=/repo -e RESTIC_PASSWORD_FILE=/password \
    "${mounts[@]}" "$RESTIC_IMAGE" backup --quiet --no-cache "${args[@]}" "$@"
}

compose_running_service() {
  local service=$1; shift
  local id
  id=$(docker ps -q --filter "label=com.docker.compose.project=$PROD_PROJECT" \
    --filter "label=com.docker.compose.service=$service")
  [[ -n $id ]] || return 1
  docker exec "$id" "$@"
}

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
die() { log "error: $*"; exit 1; }

main "$@"; exit $?
