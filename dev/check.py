#!/usr/bin/env python3
"""Fails when the dev stack breaks its limits (dev/README.md "Isolation" and "Budget").

Usage: dev/check.py [compose file], default dev/compose.yml. Needs PyYAML and docker compose.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import yaml

DEV = Path(__file__).resolve().parent
DATA_DIR = f"{DEV.parent}/dev-data/"
APPS_PROXY_DIR = f"{DEV}/apps-proxy/"
BUDGET = 1024**3
MIB = 1024**2
TOP_KEYS = {"name", "services", "networks", "volumes"}
SERVICE_KEYS = {
    "image", "command", "entrypoint", "environment", "labels", "mem_limit", "networks",
    "restart", "volumes", "healthcheck", "depends_on", "user", "working_dir", "read_only",
    "tmpfs", "expose", "init", "stop_grace_period",
}


def source_files(path, seen):
    """Every compose file the render reads, following include."""
    path = path.resolve()
    if path in seen:
        return
    seen[path] = yaml.safe_load(path.read_text()) or {}
    for entry in seen[path].get("include") or []:
        targets = entry if isinstance(entry, str) else entry["path"]
        for target in [targets] if isinstance(targets, str) else targets:
            source_files(path.parent / target, seen)


def source_problems(sources):
    # config merges env_file and extends into the result, so only the source files show them.
    return [
        f"{path.name}: {name}.{key} can load prod files"
        for path, doc in sources.items()
        for name, service in (doc.get("services") or {}).items()
        for key in ("env_file", "extends")
        if key in (service or {})
    ]


def render(path, sources):
    names = {m for p in sources for m in re.findall(r"\$\{([A-Z_][A-Z0-9_]*)", p.read_text())}
    env = os.environ | {name: "placeholder" for name in names}
    out = subprocess.run(
        ["docker", "compose", "-f", str(path), "config", "--format", "json"],
        env=env, check=True, capture_output=True, text=True,
    ).stdout
    return json.loads(out)


def mount_outside(mount):
    if mount["type"] == "bind":
        source = mount["source"]
        # A symlink or .. in the commit could point the bind anywhere on the host
        if os.path.realpath(source) != source:
            return True
        apps_proxy = (source + "/").startswith(APPS_PROXY_DIR) and mount.get("read_only")
        return not (source.startswith(DATA_DIR) or apps_proxy)
    return mount["type"] not in ("volume", "tmpfs")


def config_problems(config):
    own = config["name"] + "_"
    services = config.get("services") or {}
    problems = [f"top-level {key}" for key in sorted(set(config) - TOP_KEYS)]
    total = 0
    for name, service in services.items():
        problems += [f"{name}.{key} not allowed" for key in sorted(set(service) - SERVICE_KEYS)]
        if service.get("mem_limit") is None:
            problems.append(f"{name}: no mem_limit")
        else:
            total += int(service["mem_limit"])
        aliases = [a for n in (service.get("networks") or {}).values() for a in (n or {}).get("aliases") or []]
        # nginx resolves names on both networks, so a bare "frontend" would answer for prod's.
        problems += [
            f"{label}: needs dev- prefix"
            for label in [name, service.get("container_name"), *aliases]
            if label and not label.startswith("dev-")
        ]
        if any(mount_outside(m) for m in service.get("volumes") or []):
            problems.append(f"{name}: mount outside {DATA_DIR}, a read-only {APPS_PROXY_DIR} or a dev volume")
    problems += [
        f"network {key} ({net.get('name')}) is not hupey_dev_network or the project's own"
        for key, net in (config.get("networks") or {}).items()
        if net.get("name") != "hupey_dev_network" and not net.get("name", "").startswith(own)
    ]
    problems += [
        f"volume {key} is not the project's own (external, driver_opts or another name)"
        for key, vol in (config.get("volumes") or {}).items()
        if vol.get("external") or vol.get("driver_opts") or not vol.get("name", "").startswith(own)
    ]
    if total > BUDGET:
        problems.append(f"dev uses {total // MIB} MiB of {BUDGET // MIB} MiB")
    return problems, total


def main():
    path = Path(sys.argv[1] if len(sys.argv) > 1 else DEV / "compose.yml").resolve()
    sources = {}
    source_files(path, sources)
    problems = source_problems(sources)
    if not problems:
        problems, total = config_problems(render(path, sources))
    if problems:
        print("dev check failed:\n  " + "\n  ".join(problems), file=sys.stderr)
        sys.exit(1)
    print(f"dev ok: mem_limit total {total // MIB} MiB of {BUDGET // MIB} MiB")


main()
