#!/bin/sh
# Reloads nginx when routes/ changes, so a new or removed test app needs no restart.
# The container exits when nginx does, and its restart policy brings it back.
set -eu
routes=/etc/nginx/conf.d/routes
fingerprint() { { ls -A "$routes"; cat "$routes"/*.conf; } 2>/dev/null | md5sum; }
# The nginx image stops with SIGQUIT (its STOPSIGNAL), docker kill sends TERM
trap 'nginx -s quit; exit 0' QUIT TERM INT
nginx
last=$(fingerprint)
while sleep 3; do
  kill -0 "$(cat /run/nginx.pid)" 2>/dev/null || exit 1
  now=$(fingerprint)
  [ "$now" = "$last" ] && continue
  last=$now
  # A broken route keeps the last good config
  if nginx -t -q; then nginx -s reload; fi
done
