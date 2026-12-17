#!/usr/bin/env bash
# Must-pass and must-fail cases for dev/check.py. Each case adds one service to the real dev stack.
set -euo pipefail
# On a copy of dev/, so a case can add a symlink. pwd -P: the macOS temp folder is behind a symlink.
tmp=$(cd "$(mktemp -d)" && pwd -P)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/repo/dev-data"
cp -R "$(dirname "$0")" "$tmp/repo/dev"
dev=$tmp/repo/dev
data=$tmp/repo/dev-data
printf 'A=1\n' > "$tmp/case.env"
printf 'services:\n  base:\n    image: alpine:3.20\n    env_file: [case.env]\n' > "$tmp/base.yml"
bad=0

check() {
  local want=$1 label=$2 service_lines=$3 top_level_lines=${4:-} included=${5:-'services: {}'} got
  printf '%s\n' "$included" > "$tmp/extra.yml"
  {
    printf 'name: hupey-cloud-dev\ninclude:\n  - %s/compose.yml\n  - extra.yml\n' "$dev"
    printf 'services:\n  dev-case:\n    image: alpine:3.20\n%s\n%s\n' "$service_lines" "$top_level_lines"
  } > "$tmp/compose.yml"
  if "$dev/check.py" "$tmp/compose.yml" > "$tmp/out" 2>&1; then got=pass; else got=fail; fi
  if [ "$got" = "$want" ]; then mark=ok; else mark=WRONG; bad=1; fi
  printf '%-5s want %-4s %-30s %s\n' "$mark" "$want" "$label" "$(tail -1 "$tmp/out" | cut -c1-90)"
}

limit='    mem_limit: 16m'
devnet='networks:
  hupey_dev_net: {external: true, name: hupey_dev_network}'

check pass "dev network"             "$limit
    networks: [hupey_dev_net]" "$devnet"
check pass "own internal network"    "$limit
    networks: [inner]" 'networks:
  inner: {internal: true}'
check pass "bind under dev-data"     "$limit
    volumes: [\"$data/case:/data\"]"
check pass "own named volume"        "$limit
    volumes: [\"casevol:/data\"]" 'volumes:
  casevol: {}'
check fail "no mem_limit"            "    restart: unless-stopped"
check fail "over budget"             "    mem_limit: 700m"
check fail "service without dev-"    "$limit
    container_name: frontend"
check fail "alias without dev-"      "$limit
    networks:
      hupey_dev_net: {aliases: [authentik-server]}" "$devnet"
check fail "external prod network"   "$limit
    networks: [p]" 'networks:
  p: {external: true, name: hupey_network}'
check fail "prod network by name"    "$limit
    networks: [hupey_net]" 'networks:
  hupey_net: {name: hupey_network}'
check fail "network_mode host"       "$limit
    network_mode: host"
check fail "pid host"                "$limit
    pid: host"
check fail "privileged"              "$limit
    privileged: true"
check fail "cap_add"                 "$limit
    cap_add: [SYS_ADMIN]"
check fail "devices"                 "$limit
    devices: [\"/dev/null:/dev/x\"]"
check fail "ports (skips nginx)"     "$limit
    ports: [\"8080:80\"]"
check fail "scale"                   "$limit
    scale: 3"
check fail "volumes_from"            "$limit
    volumes_from: [\"container:nginx\"]"
check fail "env_file"                "$limit
    env_file: [$tmp/case.env]"
check fail "env_file via extends"    "$limit
    extends: {file: $tmp/base.yml, service: base}"
check fail "env_file via include"    "$limit" "" 'services:
  dev-inc:
    image: alpine:3.20
    mem_limit: 16m
    env_file: [case.env]'
check fail "docker socket bind"      "$limit
    volumes: [\"/run/docker.sock:/s\"]"
check fail "dev-data escape"         "$limit
    volumes: [\"$data/../secrets:/s\"]"
check pass "apps-proxy read-only"    "$limit
    volumes: [\"$dev/apps-proxy:/etc/nginx/conf.d:ro\"]"
check fail "apps-proxy writable"     "$limit
    volumes: [\"$dev/apps-proxy:/etc/nginx/conf.d\"]"
check fail "other dev/ path ro"      "$limit
    volumes: [\"$dev:/d:ro\"]"
check fail "apps-proxy name prefix"  "$limit
    volumes: [\"$dev/apps-proxy-x:/d:ro\"]"
check fail "apps-proxy escape"       "$limit
    volumes: [\"$dev/apps-proxy/../../secrets:/s:ro\"]"
check fail "apps-proxy parent"       "$limit
    volumes: [\"$dev/apps-proxy/..:/d:ro\"]"
mkdir -p "$dev/apps-proxy"
ln -s / "$dev/apps-proxy/host"
check fail "apps-proxy symlink out"  "$limit
    volumes: [\"$dev/apps-proxy/host/etc:/s:ro\"]"
ln -s / "$data/host"
check fail "dev-data symlink out"    "$limit
    volumes: [\"$data/host/etc:/s\"]"
check fail "external volume"         "$limit
    volumes: [\"pv:/d\"]" 'volumes:
  pv: {external: true, name: hupey-cloud_data}'
check fail "volume with driver_opts" "$limit
    volumes: [\"pv:/d\"]" 'volumes:
  pv: {driver_opts: {type: none, o: bind, device: /etc}}'
check fail "volume with prod name"   "$limit
    volumes: [\"pv:/d\"]" 'volumes:
  pv: {name: hupey-cloud_data}'
check fail "secrets file"            "$limit
    secrets: [s]" 'secrets:
  s: {file: /etc/hosts}'

exit "$bad"
