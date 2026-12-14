#!/usr/bin/env bash
# Fails when the dev stack breaks its limits: a service without mem_limit, more than 1 GB in
# total, a service on the prod network, or access to the Docker socket.
set -euo pipefail
cd "$(dirname "$0")"
budget=$((1024 * 1024 * 1024))
# Placeholder for every ${VAR} the dev apps use, so compose renders without real secrets.
placeholders=()
while read -r var; do
  placeholders+=("$var=placeholder")
done < <(grep -ohE '\$\{[A-Z_][A-Z0-9_]*' compose.yml apps/*/compose.yml | sort -u | cut -c3-)
env "${placeholders[@]}" docker compose -f compose.yml config --format json |
  jq -e --argjson budget "$budget" '
    .networks as $nets
    | .services | to_entries as $s
    | ($s | map(select(.value.mem_limit == null) | .key)) as $missing
    | ($s | map(.value.mem_limit | tonumber) | add) as $total
    | ($s | map(select(.value.networks // {} | keys | any($nets[.].name == "hupey_network")) | .key)) as $on_prod
    | ($s | map(select(.value.volumes // [] | any(.source == "/var/run/docker.sock")) | .key)) as $socket
    | if ($missing | length) > 0 then error("no mem_limit: \($missing | join(", "))")
      elif ($on_prod | length) > 0 then error("on the prod network hupey_network: \($on_prod | join(", "))")
      elif ($socket | length) > 0 then error("mounts the Docker socket: \($socket | join(", "))")
      elif $total > $budget then error("dev uses \($total / 1048576) MiB of \($budget / 1048576) MiB")
      else "dev ok: mem_limit total \($total / 1048576) MiB of \($budget / 1048576) MiB" end'
