#!/usr/bin/env bash
# Must-pass and must-fail cases for bin/new-app --dev. Each case runs on a fresh copy of the repo.
# Needs python3 with PyYAML and docker compose (dev/check.py). The last case compares prod mode
# with bin/new-app at $NEW_APP_BASE (default origin/dev).
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
base=${NEW_APP_BASE:-origin/dev}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
bad=0

fresh() {
  rm -rf "$tmp/repo" && mkdir "$tmp/repo"
  tar -C "$root" -cf - bin dev nginx apps compose.yml | tar -C "$tmp/repo" -xf -
  rm -rf "$tmp/repo/dev-data"
}

report() {
  local want=$1 got=$2 label=$3 detail=$4 mark=ok
  [ "$got" = "$want" ] || { mark=WRONG; bad=1; }
  printf '%-5s want %-4s %-34s %s\n' "$mark" "$want" "$label" "$(printf '%s' "$detail" | tail -1 | cut -c1-90)"
}

# Refused input must leave the copy unchanged. $setup runs in the copy first.
refuse() {
  local label=$1 got=fail out; shift
  fresh
  (cd "$tmp/repo" && eval "${setup:-}")
  cp -R "$tmp/repo" "$tmp/before"
  if out=$("$tmp/repo/bin/new-app" --dev "$@" 2>&1); then got=pass; fi
  if ! diff -r "$tmp/before" "$tmp/repo" > /dev/null; then got="pass"; out="refused, but changed files: $out"; fi
  rm -rf "$tmp/before"
  report fail "$got" "$label" "$out"
}

# Accepted input: each grep must match in its file, each "!" grep must not.
accept() {
  local label=$1 got=pass out problem=""; shift
  if ! out=$("$tmp/repo/bin/new-app" --dev "$@" 2>&1); then got=fail; problem=$out; fi
  report pass "$got" "$label" "${problem:-$out}"
}

expect() {
  local label=$1 file=$2 pattern=$3 got=pass
  if [ "${pattern:0:1}" = "!" ]; then
    grep -qE -- "${pattern:1}" "$tmp/repo/$file" 2>/dev/null && got=fail
  else
    grep -qE -- "$pattern" "$tmp/repo/$file" 2>/dev/null || got=fail
  fi
  report pass "$got" "$label" "$file: $pattern"
}

fresh
accept "dev app sample"                sample traefik/whoami:v1.10 80
expect "  service dev-sample"          dev/apps/sample/compose.yml '^  dev-sample:$'
expect "  image as given"              dev/apps/sample/compose.yml '^    image: traefik/whoami:v1\.10$'
expect "  mem_limit"                   dev/apps/sample/compose.yml '^    mem_limit: [0-9]+m$'
expect "  dev network"                 dev/apps/sample/compose.yml '^    name: hupey_dev_network$'
expect "  no prod network"             dev/apps/sample/compose.yml '!hupey_network'
expect "  route location"              dev/apps-proxy/routes/sample.conf '^location /apps/sample/ \{$'
expect "  route upstream"              dev/apps-proxy/routes/sample.conf 'http://dev-sample:80;$'
expect "  include in dev/compose.yml"  dev/compose.yml '^  - path: apps/sample/compose\.yml$'
expect "  prod compose untouched"      compose.yml '!sample'
got=pass; out=$("$tmp/repo/dev/check.py" "$tmp/repo/dev/compose.yml" 2>&1) || got=fail
report pass "$got" "  dev/check.py on the result" "$out"
accept "second dev app"                second-app traefik/whoami:v1.10 8080
expect "  both includes"               dev/compose.yml '^  - path: apps/second-app/compose\.yml$'
expect "  first include kept"          dev/compose.yml '^  - path: apps/sample/compose\.yml$'

refuse "uppercase name"                Sample traefik/whoami:v1.10 80
refuse "one-letter name"               a traefik/whoami:v1.10 80
refuse "name with a slash"             a/b traefik/whoami:v1.10 80
refuse "name with .."                  ../x traefik/whoami:v1.10 80
refuse "image without tag"             sample traefik/whoami 80
refuse "image :latest"                 sample traefik/whoami:latest 80
refuse "registry port, no tag"         sample registry:5000/whoami 80
refuse "image with a newline"          sample "$(printf 'whoami:v1\n    privileged: true')" 80
refuse "image with a space"            sample "whoami:v1 x" 80
refuse "port 0"                        sample traefik/whoami:v1.10 0
refuse "port 70000"                    sample traefik/whoami:v1.10 70000
refuse "port not a number"             sample traefik/whoami:v1.10 8o
refuse "existing dev app dir"          website traefik/whoami:v1.10 80
refuse "service name taken (frontend)" frontend traefik/whoami:v1.10 80
refuse "service name taken (proxy)"    apps traefik/whoami:v1.10 80
setup='printf "# left over\\n" > dev/apps-proxy/routes/orphan.conf' \
  refuse "route file left over"        orphan traefik/whoami:v1.10 80
refuse "three args with a subdomain"   sample sub traefik/whoami:v1.10 80
refuse "two args"                      sample traefik/whoami:v1.10

setup='mkdir -p dev/apps/fat
  printf "services:\n  dev-fat:\n    image: alpine:3.20\n    mem_limit: 600m\n    networks: [hupey_dev_net]\nnetworks:\n  hupey_dev_net: {external: true, name: hupey_dev_network}\n" > dev/apps/fat/compose.yml
  printf "  - path: apps/fat/compose.yml\n    project_directory: ..\n" >> dev/compose.yml' \
  refuse "over the 1 GB budget"        sample traefik/whoami:v1.10 80
setup='printf "#!/bin/sh\nkill -TERM \$PPID; sleep 1\n" > dev/check.py' \
  refuse "interrupted during the check" sample traefik/whoami:v1.10 80

fresh
out=$("$tmp/repo/bin/new-app" 2>&1 || true)
report pass "$(grep -q -- '--dev <name> <image> <port>' <<<"$out" && echo pass || echo fail)" "usage names --dev" "$out"

# Prod mode: same files as the base script on the same arguments.
fresh
cp -R "$tmp/repo" "$tmp/base"
git -C "$root" show "$base:bin/new-app" > "$tmp/base/bin/new-app"
chmod +x "$tmp/base/bin/new-app"
"$tmp/base/bin/new-app" wiki wiki ghcr.io/example/wiki:1.2.3 8080 > "$tmp/base.out" 2>&1
"$tmp/repo/bin/new-app" wiki wiki ghcr.io/example/wiki:1.2.3 8080 > "$tmp/head.out" 2>&1
got=pass; out=$(diff -r -x new-app "$tmp/base" "$tmp/repo" && diff "$tmp/base.out" "$tmp/head.out") || got=fail
report pass "$got" "prod output same as $base" "${out:-identical}"

exit "$bad"
