#!/usr/bin/env bash
# Fails when the dev stack breaks its limits (dev/README.md "Isolation" and "Budget").
# Usage: dev/check.sh [compose file], default dev/compose.yml.
set -euo pipefail
cd "$(dirname "$0")"
file=${1:-compose.yml}
budget=$((1024 * 1024 * 1024))
data_dir="$(cd .. && pwd)/dev-data/"
# Placeholder for every ${VAR} the dev apps use, so compose renders without real secrets.
placeholders=()
while read -r var; do
  placeholders+=("$var=placeholder")
done < <(grep -ohE '\$\{[A-Z_][A-Z0-9_]*' "$file" apps/*/compose.yml | sort -u | cut -c3-)
env "${placeholders[@]}" docker compose -f "$file" config --format json |
  jq -e --argjson budget "$budget" --arg data_dir "$data_dir" '
    def fail(why; names): if (names | length) > 0 then error("\(why): \(names | join(", "))") else . end;
    def dev: startswith("dev-");
    .networks as $nets
    | .services | to_entries as $s
    | ($s | map(.value.mem_limit // empty | tonumber) | add // 0) as $total
    | fail("no mem_limit"; $s | map(select(.value.mem_limit == null) | .key))
    | fail("name without dev- (nginx resolves names on both networks)";
        $s | map(.key, (.value.container_name // empty), (.value.networks // {} | .[]? | .aliases // [] | .[])) | map(select(dev | not)))
    | fail("on a network other than hupey_dev_network or its own";
        $s | map(select(.value.networks // {} | keys | any($nets[.] | .external == true and .name != "hupey_dev_network")) | .key))
    | fail("shares the host or another container (network_mode, pid, ipc, privileged)";
        $s | map(select(.value.network_mode != null or .value.pid != null or .value.ipc != null or .value.privileged == true) | .key))
    | fail("binds a host path outside dev-data/";
        $s | map(select(.value.volumes // [] | any(.type == "bind" and (.source | startswith($data_dir) | not))) | .key))
    | if $total > $budget then error("dev uses \($total / 1048576) MiB of \($budget / 1048576) MiB")
      else "dev ok: mem_limit total \($total / 1048576) MiB of \($budget / 1048576) MiB" end'
