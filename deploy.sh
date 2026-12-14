#!/usr/bin/env bash
# See deploy/README.md. The whole script is one function, called on the last line. Bash then parses all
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
  git cat-file -e "$sha^{commit}" 2>/dev/null || die "commit $sha was not found after fetching origin/$BRANCH"
  git merge-base --is-ancestor "$sha" "origin/$BRANCH" ||
    die "commit $sha is not on origin/$BRANCH, so it cannot deploy to $env"
  git cat-file -e "$sha:$COMPOSE_FILE_REL" 2>/dev/null ||
    die "commit $sha has no $COMPOSE_FILE_REL, so there is no $env stack to deploy"
  [[ $env == dev ]] && check_dev_stack_on_copy "$sha"

  local last_good
  last_good=$(cat "$STATE_DIR/last-good" 2>/dev/null || git rev-parse HEAD)
  log "deploy $env $sha (last good: $last_good)"

  local snapshot_tag=""
  snapshot "$sha"

  if release "$sha"; then
    echo "$sha" > "$STATE_DIR/last-good"
    log "ok: $env is at $sha"
    return 0
  fi

  if [[ $last_good == "$sha" ]]; then
    log "FAILED: $env $sha, which is also the last good commit, so there is nothing to roll back to."
    return 1
  fi
  log "FAILED: $env $sha. Rolling back to $last_good."
  if release "$last_good"; then
    log "rolled back to $last_good. Data changes, if any, stay${snapshot_tag:+: restore with restic tag $snapshot_tag}."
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
  local state_root=${HUPEY_STATE_DIR:-$HOME/.local/state/hupey-deploy}
  STATE_DIR=$state_root/$env
  LOCK_FILE=$state_root/deploy.lock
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

# On a copy, so a refused stack never reaches the checkout or a rollback. The check itself comes
# from the checkout (the last deployed commit), like deploy.sh, so a commit cannot loosen its own check.
check_dev_stack_on_copy() {
  local sha=$1 copy=$STATE_DIR/check-copy check=dev/check.py rc=0
  git cat-file -e "HEAD:$check" 2>/dev/null ||
    die "$CHECKOUT has no $check at HEAD, so the dev stack cannot be checked"
  python3 -I -c 'import yaml' 2>/dev/null ||
    die "python3 with PyYAML is missing on this host (apt install python3-yaml)"
  rm -rf "$copy" && mkdir -p "$copy"
  { git archive "$sha" | tar -x -C "$copy"; } || { rm -rf "$copy"; die "could not extract $sha to check it"; }
  # rm first: the commit's dev/check.py may be a symlink, and > would write through it.
  rm -rf "${copy:?}/$check"
  git show "HEAD:$check" > "$copy/$check"
  # -I: a dev/yaml.py in the commit cannot stand in for PyYAML.
  python3 -I "$copy/$check" "$copy/$COMPOSE_FILE_REL" || rc=$?
  rm -rf "$copy"
  (( rc == 0 )) || die "commit $sha fails $check (reasons above), so it cannot deploy to dev"
  log "dev check passed"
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
  # In .env, so cron jobs and hand-run compose commands in this checkout see it too.
  printf 'FRONTEND_TAG=%s\n' "$(git rev-parse "$sha:frontend")" >> .env || return 1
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
  compose_running_service nginx nginx -t -q || { log "nginx -t failed, or nginx is not running"; return 1; }
  compose_running_service nginx nginx -s reload || return 1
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
    if curl -fsS -o /dev/null --retry 3 --retry-delay 5 --retry-all-errors --max-time 10 \
        --resolve "$host:$port:$addr" "$url"; then
      log "health ok: $url"
    else
      log "health FAILED: $url"; failed=1
    fi
  done < "$list"
  return "$failed"
}

# RESTIC_ENV sets RESTIC_REPOSITORY and RESTIC_PASSWORD_FILE as host paths.
snapshot() {
  local to=$1 list path paths=() tmp
  [[ $ENV_NAME == prod ]] || { log "snapshot: skipped (dev data is disposable)"; return 0; }
  [[ -r $RESTIC_ENV ]] || die "snapshot: $RESTIC_ENV is missing, so prod does not deploy without a backup"
  list=$(git show "$to:deploy/snapshot-paths.txt") || die "snapshot: $to has no deploy/snapshot-paths.txt"

  while read -r path; do
    [[ -z $path || $path == \#* ]] && continue
    [[ $path == \~/* ]] && path=$HOME/${path:2}
    [[ $path == /* ]] || path=$CHECKOUT/$path
    [[ -e $path ]] && paths+=("$path")
  done <<<"$list"

  tmp=$(mktemp -d)
  if compose_running_service authentik-db true; then
    compose_running_service authentik-db pg_dump -U authentik authentik > "$tmp/authentik.sql" ||
      { rm -rf "$tmp"; die "snapshot: pg_dump of authentik failed"; }
    paths+=("$tmp/authentik.sql")
  else
    log "snapshot: authentik-db is not running, so no pg_dump"
  fi
  (( ${#paths[@]} > 0 )) || { rm -rf "$tmp"; log "snapshot: no listed data on disk"; return 0; }

  local tag=pre-${to:0:12} rc=0
  restic_backup --tag "$tag" --tag "$ENV_NAME" -- "${paths[@]}" || rc=$?
  rm -rf "$tmp"
  (( rc == 0 )) || die "snapshot: restic backup failed"
  snapshot_tag=$tag
  log "snapshot: tag $tag, ${#paths[@]} paths"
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
