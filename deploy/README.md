# Deploys

A push to `dev` deploys the dev stack; a push to `main` deploys prod
(`.github/workflows/deploy.yml`). The workflow builds the frontend image for arm64,
joins the tailnet as an ephemeral `tag:ci` node, and runs
`ssh deploy@<pi> "deploy <env> <sha>"`.

On the Pi, `deploy/ssh-gate` is the forced command of that key. It accepts only
`deploy <prod|dev> <40-char sha>` and runs that env's `deploy.sh` as `hupi`.

## What deploy.sh does

1. Takes one lock for both envs (they share nginx), and refuses a dirty checkout or a
   commit that is not on `origin/main` (prod) or `origin/dev` (dev). Dev only: runs the
   last deployed `dev/check.py` on a copy of the new commit and refuses it when the check fails.
2. Prod only: snapshots every path in `deploy/snapshot-paths.txt` (read from the new
   commit), plus a `pg_dump` of Authentik, to the local restic repo, tag `pre-<sha12>`.
   No restic config means no prod deploy. Mealie's SQLite file and the game worlds are
   copied while live, so a snapshot can be torn; the weekly backup (phase 8) copies them safely.
3. Checks out the commit, runs `bin/secrets-decrypt <env>`, adds `FRONTEND_TAG` to
   `.env` (so cron and hand-run `docker compose` work), pulls, `up -d`, waits for
   every service with a restart policy to run (and be healthy, if it has a healthcheck).
4. `nginx -t`, reload, then each URL in `deploy/health-<env>.txt` must answer 2xx or 3xx.
5. Success: writes `~/.local/state/hupey-deploy/<env>/last-good`. Failure: releases
   `last-good` again and exits 1, so the GitHub check is red. Data is not rolled back:
   `restic restore --tag pre-<sha12>` does that by hand.

Switches: a push deploys only when the repo variable `DEPLOY_DEV_ENABLED` or
`DEPLOY_PROD_ENABLED` is `true`; both are off until set. The image still builds.
"Run workflow" on the Actions tab, from `dev` or `main`, deploys that env either way.
Turn on: `gh variable set DEPLOY_DEV_ENABLED --body true`. Off: `gh variable delete DEPLOY_DEV_ENABLED`.

Log: `~/.local/state/hupey-deploy/<env>/deploy.log` on the Pi. It keeps going if the
GitHub run is cancelled mid-deploy, so read it after a grey (cancelled) run.

By hand on the Pi: `~/hupey-cloud/deploy.sh prod <sha>`. Rollback: the same, with an
older sha from `main`, or re-run an older workflow run.

## One-time setup

Order: merge the SOPS PR (`bin/secrets-decrypt`) first. Dev deploys also need the dev
stack (`dev/compose.yml`, its nginx site) on `dev` and a checkout at `~/hupey-cloud-dev`;
until then deploy.sh refuses dev before it changes anything.

Between pulling this into `~/hupey-cloud` and the first deploy, `.env` has no
`FRONTEND_TAG`, so compose commands there (including the cert renewal) need
`FRONTEND_TAG=$(git rev-parse HEAD:frontend)` in front. Run the first deploy soon after.

The prod checkout ends up on a detached HEAD at the deployed commit. Edit on a branch
and merge through GitHub, not on the Pi: a dirty checkout stops the next deploy.

### On the Pi (needs sudo)

```sh
# Run from ~/hupey-cloud after this branch is merged and pulled.
sudo apt install -y python3-yaml   # dev deploys run dev/check.py
sudo adduser --system --group --shell /bin/bash --home /home/deploy deploy
sudo install -o root -g root -m 755 deploy/ssh-gate /usr/local/bin/hupey-deploy-gate
echo 'deploy ALL=(hupi) NOPASSWD: /home/hupi/hupey-cloud/deploy.sh, /home/hupi/hupey-cloud-dev/deploy.sh' |
  sudo tee /etc/sudoers.d/hupey-deploy >/dev/null
sudo chmod 440 /etc/sudoers.d/hupey-deploy && sudo visudo -cf /etc/sudoers.d/hupey-deploy
# OpenSSH also on 2222, bound to the Pi's Tailscale address only (not open on the
# home LAN), and for the deploy user only. Port 22 keeps all addresses.
test "$(cat /proc/sys/net/ipv4/ip_nonlocal_bind)" = 1 || echo 'Run Host setup in README.md first'
printf '%s\n' 'ListenAddress 0.0.0.0:22' 'ListenAddress [::]:22' 'ListenAddress 100.75.91.82:2222' \
  'Match LocalPort 2222' '  AllowUsers deploy' '  PasswordAuthentication no' |
  sudo tee /etc/ssh/sshd_config.d/50-hupey-deploy.conf >/dev/null
# sshd -t first: a bad file never reaches the reload. Open sessions survive a reload,
# and Tailscale SSH on port 22 stays a way in even if OpenSSH fails.
sudo sshd -t && sudo systemctl reload ssh
sudo ss -ltnp | grep -E ':(22|2222) '   # expect 0.0.0.0:22, [::]:22, 100.75.91.82:2222
sudo install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
# deploy_key.pub comes from the Mac (see GitHub below).
printf 'restrict,from="100.64.0.0/10",command="/usr/local/bin/hupey-deploy-gate" %s\n' "$(cat deploy_key.pub)" |
  sudo tee /home/deploy/.ssh/authorized_keys >/dev/null
sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys && sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

### On the Pi (as hupi, no sudo): local restic repo for pre-deploy snapshots

restic runs in the `restic/restic:0.18.0` container, as for the Mac backups.

```sh
mkdir -p ~/.config/hupey-deploy ~/backup/restic-local
( umask 077; head -c 32 /dev/urandom | base64 > ~/.config/hupey-deploy/restic-local-password )
printf 'RESTIC_REPOSITORY=%s\nRESTIC_PASSWORD_FILE=%s\n' \
  ~/backup/restic-local ~/.config/hupey-deploy/restic-local-password > ~/.config/hupey-deploy/restic.env
chmod 600 ~/.config/hupey-deploy/restic.env
docker run --rm -v ~/backup/restic-local:/repo -v ~/.config/hupey-deploy/restic-local-password:/password:ro \
  -e RESTIC_REPOSITORY=/repo -e RESTIC_PASSWORD_FILE=/password restic/restic:0.18.0 init
```

### Tailscale admin console

- Tag owner: `"tagOwners": {"tag:ci": ["autogroup:admin"]}`.
- Grant, and nothing else for `tag:ci` (no `ssh` rule either):
  `{"src": ["tag:ci"], "dst": ["100.75.91.82"], "ip": ["tcp:2222"]}`.
- Why 2222: the Pi runs Tailscale SSH, which answers port 22 from the tailnet and
  skips `authorized_keys`, so the forced command would not apply there.
- OAuth client: Settings > OAuth clients > scope `auth_keys` (write), tag `tag:ci`.

### GitHub (repo settings)

```sh
ssh-keygen -t ed25519 -N '' -C hupey-cloud-gha-deploy -f deploy_key
gh secret set DEPLOY_SSH_KEY < deploy_key           # then delete deploy_key
gh secret set TS_OAUTH_CLIENT_ID                    # paste at the prompt
gh secret set TS_OAUTH_SECRET                       # paste at the prompt
gh variable set PI_SSH_HOST --body 100.75.91.82
gh variable set PI_HOST_KEY --body "$(ssh-keyscan -p 2222 -t ed25519 100.75.91.82 2>/dev/null | cut -d' ' -f2-)"
```

After the first image build: GitHub > Packages > `hupey-cloud-frontend` > settings >
visibility Public, so the Pi pulls without a login (the repo is public already).
