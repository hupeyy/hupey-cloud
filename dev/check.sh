#!/usr/bin/env bash
# Fails when the dev stack breaks its limits (dev/README.md "Isolation" and "Budget").
# Usage: dev/check.sh [compose file], default dev/compose.yml. Cases: dev/check-cases.sh.
set -euo pipefail
file=$(realpath "${1:-$(dirname "$0")/compose.yml}")
cd "$(dirname "$0")"
budget=$((1024 * 1024 * 1024))
data_dir="$(cd .. && pwd)/dev-data/"
# config inlines env_file into environment, so only the source files show it.
if grep -nE '^[[:space:]]*env_file[[:space:]]*:' "$file" apps/*/compose.yml; then
  echo "env_file can load prod secrets; set environment instead" >&2
  exit 1
fi
# Placeholder for every ${VAR} the dev apps use, so compose renders without real secrets.
placeholders=()
while read -r var; do
  placeholders+=("$var=placeholder")
done < <(grep -ohE '\$\{[A-Z_][A-Z0-9_]*' "$file" apps/*/compose.yml | sort -u | cut -c3-)
env "${placeholders[@]}" docker compose -f "$file" config --format json |
  jq -e --argjson budget "$budget" --arg data_dir "$data_dir" '
    def fail(why; names): if (names | length) > 0 then error("\(why): \(names | join(", "))") else . end;
    def dev: startswith("dev-");
    def own: startswith("hupey-cloud-dev_");
    def service_keys: ["image", "command", "entrypoint", "environment", "labels", "mem_limit",
      "networks", "restart", "volumes", "healthcheck", "depends_on", "user", "working_dir",
      "read_only", "tmpfs", "expose", "init", "stop_grace_period"];
    . as $root
    | .services | to_entries as $s
    | ($s | map(.value.mem_limit // empty | tonumber) | add // 0) as $total
    | fail("top-level key not allowed in dev"; $root | keys - ["name", "services", "networks", "volumes"])
    | fail("service key not allowed in dev (ports, cap_add, devices, scale, ...)";
        $s | map(.key as $k | .value | keys - service_keys | map("\($k).\(.)")) | add // [])
    | fail("no mem_limit"; $s | map(select(.value.mem_limit == null) | .key))
    | fail("name without dev- (nginx resolves names on both networks)";
        $s | map(.key, (.value.container_name // empty), (.value.networks // {} | .[]? | .aliases // [] | .[])) | map(select(dev | not)))
    | fail("network other than hupey_dev_network or the project'"'"'s own";
        $root.networks // {} | to_entries | map(select(.value.name | (. == "hupey_dev_network" or own) | not) | .key))
    | fail("volume not owned by the dev project (external, driver_opts or a foreign name)";
        $root.volumes // {} | to_entries | map(select(.value.external == true or .value.driver_opts != null or (.value.name | own | not)) | .key))
    | fail("mount outside dev-data/ or a dev volume";
        $s | map(select(.value.volumes // [] | any(
          if .type == "bind" then .source | (startswith($data_dir) and (contains("/../") | not)) | not
          else .type != "volume" and .type != "tmpfs" end)) | .key))
    | if $total > $budget then error("dev uses \($total / 1048576) MiB of \($budget / 1048576) MiB")
      else "dev ok: mem_limit total \($total / 1048576) MiB of \($budget / 1048576) MiB" end'
