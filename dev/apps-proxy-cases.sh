#!/usr/bin/env bash
# End-to-end cases for test apps under dev.hupey.cloud/apps/<name>/, in local Docker:
# prod nginx's dev site -> dev-apps (dev/apps-proxy) -> a dev app. Runs on a copy of the repo.
# Needs docker, and python3 with PyYAML (bin/new-app --dev runs dev/check.py).
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
# Under the repo: Docker Desktop shares /Users, not the macOS temp folder.
mkdir -p "$root/dev-data"
tmp=$(mktemp -d "$root/dev-data/apps-proxy-cases.XXXXXX")
p=apps-proxy-case-$$
image=$(sed -n 's/^ *image: \(nginx:.*\)$/\1/p' "$root/apps/nginx/compose.yml")
bad=0

cleanup() {
  docker rm -f "$p-nginx" "$p-redir" > /dev/null 2>&1 || true
  docker compose -p "$p" --project-directory "$tmp/repo" -f "$tmp/repo/dev/apps-proxy/compose.yml" \
    -f "$tmp/repo/dev/apps/sample/compose.yml" -f "$tmp/net.yml" down -t 1 > /dev/null 2>&1 || true
  docker network rm "$p-dev" "$p-lan" "$p-wan" > /dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

report() {
  local want=$1 got=$2 label=$3 mark=ok
  [ "$got" = "$want" ] || { mark=WRONG; bad=1; }
  printf '%-5s want %-28s got %-28s %s\n' "$mark" "$want" "$got" "$label"
}

# Status line, Location and the request line whoami echoes, from a client on network $1.
fetch() {
  docker run --rm --network "$p-$1" "$image" curl -sk -o /dev/stderr -D - --max-time 5 \
    --resolve "dev.hupey.cloud:443:$(nginx_ip "$1")" "https://dev.hupey.cloud$2" 2> "$tmp/body" |
    tr -d '\r' > "$tmp/head" || true
}
nginx_ip() { docker inspect -f "{{(index .NetworkSettings.Networks \"$p-$1\").IPAddress}}" "$p-nginx"; }
status() { awk 'NR == 1 { print $2 }' "$tmp/head"; }
location() { sed -n 's/^[Ll]ocation: //p' "$tmp/head"; }
echoed() { grep -m1 -E "^$1" "$tmp/body" | tr -d '\r' || true; }

mkdir "$tmp/repo"
tar -C "$root" -cf - bin dev nginx apps compose.yml | tar -C "$tmp/repo" -xf -
"$tmp/repo/bin/new-app" --dev sample traefik/whoami:v1.10 80 > /dev/null

docker network create "$p-dev" > /dev/null
docker network create --subnet 192.168.1.0/24 "$p-lan" > /dev/null
docker network create --subnet 172.31.250.0/24 "$p-wan" > /dev/null
printf 'networks:\n  hupey_dev_net: {external: true, name: %s}\n' "$p-dev" > "$tmp/net.yml"
docker compose -p "$p" --project-directory "$tmp/repo" -f "$tmp/repo/dev/apps-proxy/compose.yml" \
  -f "$tmp/repo/dev/apps/sample/compose.yml" -f "$tmp/net.yml" up -d --quiet-pull > /dev/null 2>&1

# Prod nginx with only the dev site, its allow rule, the shared map and a throwaway certificate.
mkdir -p "$tmp/conf/snippets" "$tmp/le/live/hupey.cloud"
cp "$tmp/repo/nginx/conf.d/dev.hupey.cloud.conf" "$tmp/conf/"
cp "$tmp/repo/nginx/conf.d/snippets/dev-only.inc" "$tmp/conf/snippets/"
sed -n '/^map \$http_upgrade/,/^}/p' "$tmp/repo/nginx/conf.d/auth.hupey.cloud.conf" > "$tmp/conf/map.conf"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=dev.hupey.cloud \
  -keyout "$tmp/le/live/hupey.cloud/privkey.pem" -out "$tmp/le/live/hupey.cloud/fullchain.pem" 2> /dev/null
nginx_t=$(docker run --rm -v "$tmp/conf:/etc/nginx/conf.d:ro" -v "$tmp/le:/etc/letsencrypt:ro" \
  --network "$p-dev" "$image" nginx -T 2>&1)
report "syntax is ok" "$(grep -o 'syntax is ok' <<<"$nginx_t" || echo failed)" "prod nginx -t with the dev site"
report "location /apps/ {" "$(grep -o 'location /apps/ {' <<<"$nginx_t" || echo missing)" "  the /apps/ rule is loaded"
docker run -d --name "$p-nginx" -v "$tmp/conf:/etc/nginx/conf.d:ro" -v "$tmp/le:/etc/letsencrypt:ro" \
  --network "$p-dev" "$image" > /dev/null
docker network connect "$p-lan" "$p-nginx"
docker network connect "$p-wan" "$p-nginx"
sleep 2

fetch lan /apps/sample/x/y?q=1
report 200 "$(status)" "LAN: /apps/sample/x/y answers"
report "GET /x/y?q=1" "$(echoed GET | cut -d' ' -f1-2)" "  prefix stripped"
report "Host: dev.hupey.cloud" "$(echoed 'Host:')" "  Host kept"
report "X-Forwarded-Prefix: /apps/sample" "$(echoed X-Forwarded-Prefix)" "  prefix header"
fetch lan /apps/sample
report 301 "$(status)" "LAN: /apps/sample adds the slash"
report /apps/sample/ "$(location)" "  relative Location, no :8080"
fetch lan /apps/nope/
report 404 "$(status)" "LAN: unknown app"
fetch lan /apps/
report 404 "$(status)" "LAN: /apps/ itself"
fetch wan /apps/sample/
report 403 "$(status)" "outside Tailscale and LAN"

# A new route is picked up without a restart, and an app's own redirect keeps the prefix.
mkdir "$tmp/redir"
printf 'server { listen 80; absolute_redirect off;\n  location /aware { return 302 /apps/redir/ok; }\n  location /bare { return 302 /apps/redir; }\n  location /cookie { add_header Set-Cookie "t=1; Domain=.HUPEY.cloud; Path=/"; return 204; }\n  location / { return 302 /login; } }\n' > "$tmp/redir/default.conf"
docker run -d --name "$p-redir" --network "$p-dev" --network-alias dev-redir \
  -v "$tmp/redir:/etc/nginx/conf.d:ro" "$image" > /dev/null
"$tmp/repo/bin/new-app" --dev redir "$image" 80 > /dev/null
for _ in $(seq 1 20); do
  fetch lan /apps/redir/x
  [ "$(status)" = 302 ] && break
  sleep 1
done
report 302 "$(status)" "new route live within 20 s"
report /apps/redir/login "$(location)" "  app redirect keeps the prefix"
fetch lan /apps/redir/aware
report /apps/redir/ok "$(location)" "  prefix-aware redirect not doubled"
fetch lan /apps/redir/bare
report /apps/redir "$(location)" "  redirect to the bare prefix not doubled"
fetch lan /apps/redir/cookie
report "t=1; Domain=dev.hupey.cloud; Path=/" "$(sed -n 's/^[Ss]et-[Cc]ookie: //p' "$tmp/head")" "  a hupey.cloud cookie stays on dev"

# A broken route is skipped and named; the other routes keep working, also after a restart.
apps=$(docker compose -p "$p" --project-directory "$tmp/repo" -f "$tmp/repo/dev/apps-proxy/compose.yml" \
  -f "$tmp/repo/dev/apps/sample/compose.yml" -f "$tmp/net.yml" ps -q dev-apps)
routes=$tmp/repo/dev/apps-proxy/routes
printf 'location /apps/broken/ { proxy_pass; }\n' > "$routes/broken.conf"
sed 's#/apps/redir#/apps/late#g' "$routes/redir.conf" > "$routes/late.conf"
for _ in $(seq 1 20); do
  fetch lan /apps/late/x
  [ "$(status)" = 302 ] && break
  sleep 1
done
report 302 "$(status)" "route added beside a broken one goes live"
# grep -c reads to the end: grep -q would stop early and fail the pipe under pipefail
skips=$(docker logs "$apps" 2>&1 | grep -c "skipped broken route broken.conf" || true)
report yes "$( (( skips > 0 )) && echo yes || echo no)" "  the broken route is named in the log"
docker restart -t 5 "$apps" > /dev/null
for _ in $(seq 1 15); do
  fetch lan /apps/sample/
  [ "$(status)" = 200 ] && break
  sleep 1
done
report 200 "$(status)" "apps answer after a restart with a broken route"
rm "$routes/broken.conf" "$routes/late.conf"

# dev-apps exits when nginx dies, so its restart policy brings it back, and stops at once on docker stop.
sleep 4
restarts=$(docker inspect -f '{{.RestartCount}}' "$apps")
docker exec "$apps" nginx -s quit
for _ in $(seq 1 15); do
  [ "$(docker inspect -f '{{.RestartCount}}' "$apps")" -gt "$restarts" ] && break
  sleep 1
done
report yes "$( (( $(docker inspect -f '{{.RestartCount}}' "$apps") > restarts )) && echo yes || echo no)" "dev-apps restarts when nginx dies"
sleep 4
start=$SECONDS
docker stop -t 30 "$apps" > /dev/null
report yes "$( (( SECONDS - start < 8 )) && echo yes || echo "no, $((SECONDS - start)) s")" "dev-apps stops on docker stop within 8 s"

exit "$bad"
