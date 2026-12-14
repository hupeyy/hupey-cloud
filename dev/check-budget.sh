#!/usr/bin/env bash
# Fails when a dev service has no mem_limit or the dev stack is over its 1 GB budget.
set -euo pipefail
cd "$(dirname "$0")"
budget=$((1024 * 1024 * 1024))
FRONTEND_TAG=check AUTH_SECRET=x AUTH_AUTHENTIK_SECRET=x \
  docker compose -f compose.yml config --format json |
  jq -e --argjson budget "$budget" '
    .services | to_entries as $s
    | ($s | map(select(.value.mem_limit == null) | .key)) as $missing
    | ($s | map(.value.mem_limit | tonumber? // 0) | add) as $total
    | if ($missing | length) > 0 then error("no mem_limit: \($missing | join(", "))")
      elif $total > $budget then error("dev uses \($total / 1048576) MiB of \($budget / 1048576) MiB")
      else "dev mem_limit total: \($total / 1048576) MiB of \($budget / 1048576) MiB" end'
