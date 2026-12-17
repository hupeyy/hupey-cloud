#!/bin/sh
# Loads each route that passes nginx -t, so one broken route cannot stop the others, and
# reloads nginx when routes/ changes. The container exits when nginx does, and its restart
# policy brings it back.
set -eu
routes=/etc/nginx/conf.d/routes
live=/etc/nginx/routes
fingerprint() { { ls -A "$routes"; cat "$routes"/*.conf; } 2>/dev/null | md5sum; }
load_routes() {
  rm -rf "$live"
  mkdir -p "$live"
  for route in "$routes"/*.conf; do
    [ -e "$route" ] || continue
    cp "$route" "$live/"
    nginx -t -q || { rm "$live/${route##*/}"; echo "skipped broken route ${route##*/}" >&2; }
  done
}
# The nginx image stops with SIGQUIT (its STOPSIGNAL), docker kill sends TERM
trap 'nginx -s quit; exit 0' QUIT TERM INT
# Fingerprint first: a route written while they load is picked up by the next check
last=$(fingerprint)
load_routes
nginx
while sleep 3; do
  kill -0 "$(cat /run/nginx.pid)" 2>/dev/null || exit 1
  now=$(fingerprint)
  [ "$now" = "$last" ] && continue
  last=$now
  load_routes
  nginx -s reload
done
