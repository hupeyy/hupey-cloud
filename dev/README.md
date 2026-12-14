# Dev environment

`dev.hupey.cloud` runs the `dev` branch beside prod on the same Pi. Only Tailscale and the home
network can open it (D-363).

- **Stack:** `dev/compose.yml` (project `hupey-cloud-dev`), run from the `~/hupey-cloud-dev`
  worktree. It holds only web apps under change. Prod nginx and Authentik serve it.
- **Names:** dev services start with `dev-`. They share `hupey_network` with prod, and a second
  `frontend` there would answer for the prod one.
- **Budget:** each service sets `mem_limit`, 1 GB in total. `dev/check-budget.sh` fails over it.
- **Data:** bind mounts go under `./dev-data/<app>` in the dev worktree, never prod folders.
- **Sign-in:** `authentik/blueprints/hupey-cloud-dev.yaml` makes a separate client
  (`hupey-cloud-frontend-dev`). Its secret is `AUTH_AUTHENTIK_DEV_SECRET` in prod secrets (the
  Authentik worker reads it) and `AUTH_AUTHENTIK_SECRET` in dev secrets.
- **Access:** `nginx/conf.d/snippets/dev-only.inc` allows Tailscale and the LAN. The ACME
  challenge stays public so the cert can renew.

## Add an app to dev

1. Write `dev/apps/<app>/compose.yml` with `dev-` service names, a `mem_limit`, and
   `hupey_network` as an external network.
2. List it under `include:` in `dev/compose.yml`, then run `dev/check-budget.sh`.
3. Add `nginx/conf.d/dev-<app>.hupey.cloud.conf` that includes `snippets/dev-only.inc`. The
   shared certificate takes its names from every `server_name` there (the certbot command that
   `bin/new-app` prints).

## One-time steps (Alex)

| When | Step |
| --- | --- |
| Before the first dev deploy | Namecheap: A record `dev` → the home public IP (Let's Encrypt needs it for HTTP-01). |
| After the dev site is served | Expand the shared certificate with `dev.hupey.cloud` (the certbot command that `bin/new-app` prints). |
| Before the first dev deploy | Pi-hole local DNS: `dev.hupey.cloud` → the Pi, so home and Tailscale clients reach it without hairpin NAT. Which address (LAN or Tailscale `100.75.91.82`) is a decision. |
| Before Authentik loads the blueprint | Add `AUTH_AUTHENTIK_DEV_SECRET` to prod secrets and the same value as `AUTH_AUTHENTIK_SECRET` to dev secrets. Prod compose refuses to start Authentik without it. |
| Once | `git worktree add ~/hupey-cloud-dev dev` on the Pi (or deploy.sh does it). |
| Each new `dev-<app>` host | The same Namecheap and Pi-hole records. |
| Turning on Renovate (D-370) | Install the Mend Renovate GitHub app on `hupeyy/hupey-cloud` only. It runs Monday before 09:00. |
