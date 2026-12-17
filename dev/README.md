# Dev environment

`dev.hupey.cloud` runs the `dev` branch beside prod on the same Pi. Only Tailscale and the home
network can open it (D-363).

- **Stack:** `dev/compose.yml` (project `hupey-cloud-dev`), run from the `~/hupey-cloud-dev`
  worktree. It holds only web apps under change. Prod nginx and Authentik serve it.
- **Isolation:** dev apps join only `hupey_dev_network`, never `hupey_network`, and get no Docker
  socket. Dev code cannot reach prod services or read prod secrets. Prod nginx sits on both
  networks and answers `auth.hupey.cloud` on the dev one for sign-in.
- **Names:** dev services start with `dev-`. nginx sees both networks, and a second `frontend`
  would answer for the prod one.
- **Budget:** each service sets `mem_limit`, 1 GB in total.
- **Check:** `dev/check.py` (Python 3 with PyYAML) allows only known-safe service keys (no
  `ports`, `cap_add`, `devices`, `network_mode`, `volumes_from`, `scale`, ...), no `env_file` or
  `extends` in any included file, names and aliases with `dev-`, `hupey_dev_network` or the
  project's own networks and volumes, binds under `./dev-data` or read-only from
  `./dev/apps-proxy`, and 1 GB of `mem_limit`. `dev/check-cases.sh` proves each rule. Every dev
  deploy runs `dev/check.py` on a copy of the new commit first and stops there when it fails. The
  deploy uses the check from the last deployed commit, so a change to `dev/check.py` applies from
  the deploy after it. Run `dev/check.py` by hand before a dev push to find out sooner. Binds must
  be relative (`./dev-data/...`): the deploy checks a copy in another folder.
- **Data:** bind mounts go under `./dev-data/<app>` in the dev worktree, never prod folders.
- **Sign-in:** `authentik/blueprints/hupey-cloud-dev.yaml` makes a separate client
  (`hupey-cloud-frontend-dev`). Its secret is `AUTH_AUTHENTIK_DEV_SECRET` in prod secrets (the
  Authentik worker reads it) and `AUTH_AUTHENTIK_SECRET` in dev secrets.
- **Access:** `nginx/conf.d/snippets/dev-only.inc` allows Tailscale and the LAN. The ACME
  challenge stays public so the cert can renew.

## Add a test app

`bin/new-app --dev <name> <image> <port>` puts an app at `https://dev.hupey.cloud/apps/<name>/`,
open only from Tailscale and the home network, like the dev site. It writes `dev/apps/<name>/compose.yml`
(service `dev-<name>`, 128 MB) and the route `dev/apps-proxy/routes/<name>.conf`, adds the
include, and runs `dev/check.py`; when the check fails it takes them back out. No DNS record,
certificate or prod change is needed. To remove an app, delete both files and the include.

- **Route:** prod nginx sends `/apps/` to `dev-apps` (`dev/apps-proxy`, 32 MB), which strips
  `/apps/<name>` and passes `X-Forwarded-Prefix`. It reloads within a few seconds when `routes/`
  changes, and skips a route that fails `nginx -t` (its log names it), so the other apps keep
  working. The app's root-relative redirects get the prefix back. Links and assets must be relative
  or honour the prefix; an app that needs its own host takes the steps below.
- **Same origin:** every test app shares `dev.hupey.cloud` with the dev website, so its scripts
  can read the dev website's cookies and call it as the signed-in user. Prod nginx narrows a
  `Set-Cookie` header for all of `hupey.cloud` to `dev.hupey.cloud`, but the app's scripts can
  still set such a cookie for every site. Run only images you trust.
- **Cases:** `dev/new-app-cases.sh` (input and output of `--dev`, prod output unchanged) and
  `dev/apps-proxy-cases.sh` (prod nginx's dev site, `dev-apps` and an app in local Docker).

## Add an app to dev with its own host

1. Write `dev/apps/<app>/compose.yml` with `dev-` service names, a `mem_limit`, and
   `hupey_dev_network` as an external network.
2. List it under `include:` in `dev/compose.yml`, then run `dev/check.py`.
3. Add `nginx/conf.d/dev-<app>.hupey.cloud.conf` that includes `snippets/dev-only.inc`. The
   shared certificate takes its names from every `server_name` there (the certbot command that
   `bin/new-app` prints).

## Prod serves the dev site

Prod nginx reads `nginx/conf.d` and the Authentik worker reads `authentik/blueprints` from the prod
checkout (`main`). A dev site, its allow rule, the dev blueprint and `hupey_dev_network` take effect
only once they reach `main` and prod deploys. Turn on the dev deploy switch (deploy/README.md)
after that, or every dev deploy fails its health check. The `/apps/` rule also needs `main`: until
prod deploys it, `/apps/` goes to the dev website.

## One-time steps (Alex)

| When | Step |
| --- | --- |
| Before the first dev deploy | Namecheap: A record `dev` → the home public IP (Let's Encrypt needs it for HTTP-01). |
| After the dev site is on `main` | Expand the shared certificate with `dev.hupey.cloud` (the certbot command that `bin/new-app` prints). From then on the shared cert renews only while the `dev` A record exists. |
| Before the first dev deploy | Pi-hole local DNS: `dev.hupey.cloud` → the Pi, so home and Tailscale clients reach it without hairpin NAT. Which address (LAN or Tailscale `100.75.91.82`) is a decision. |
| Before the first dev deploy | Prod `.env` must hold `AUTH_AUTHENTIK_DEV_SECRET` (in prod secrets; deploy decrypts it). Without it Authentik still starts, but skips the dev client, and dev sign-in fails. |
| Once | `git worktree add ~/hupey-cloud-dev dev` on the Pi. deploy.sh refuses dev until it exists. |
| Each new `dev-<app>` host | The same Namecheap and Pi-hole records. |
| Turning on Renovate (D-370) | Install the Mend Renovate GitHub app on `hupeyy/hupey-cloud` only. It runs Monday before 09:00. |
