# hupey-cloud
my personal cloud

## Secrets

Secrets are encrypted with [SOPS](https://github.com/getsops/sops) and an age key, and committed as
`secrets/prod.sops.env` and `secrets/dev.sops.env`. Only the Pi's key (`~/.config/sops/age/keys.txt`, with a
copy in Alex's password manager) can read them. `.env.example` lists the names.

- `bin/secrets-decrypt prod` writes `.env` (mode 600). On failure the old `.env` stays.
- `bin/secrets-edit prod` opens the decrypted file in `$EDITOR` and re-encrypts it on save.
- `ops/test-secret-scope` (needs Docker and jq) fails when a container gets a secret its compose file
  does not name. Run it by hand after editing an app's compose file.
- `ops/test-pihole-dns` (needs Docker, jq and dig) starts the pinned Pi-hole and checks that every
  hupey.cloud name answers the Pi's LAN IP and dev names the Tailscale IP. Run it by hand after
  editing `apps/pihole/compose.yml`.

## Outside down-alert (Healthchecks.io)

`ops/cron/heartbeat` runs every 5 minutes from `ops/crontab`. It pings a Healthchecks.io check, or
the check's `/fail` URL when hupey.cloud does not answer on the Pi. Healthchecks.io emails and
pushes to ntfy when a ping is a fail, or when no ping arrives for 40 minutes (Pi off, no network).
Failures go to `~/.local/state/hupey-cloud/heartbeat.log`. `ops/cron/test-heartbeat` runs the cases
with stub `sops` and `curl`; run it by hand after editing the script.

Set it up in this order, or the job runs with no URL and the check reports the Pi as down:

1. In Healthchecks.io, make a check with period 10 minutes and grace 30 minutes, and add the email
   and ntfy integrations.
2. `bin/secrets-edit prod`: add `HEALTHCHECKS_PING_URL` with the check's ping URL.
3. `crontab ~/hupey-cloud/ops/crontab`, then confirm the check turns green within 5 minutes.

## Host setup (once, needs sudo)

Pi-hole's admin port and the deploy sshd listen on the Tailscale address, which appears only after
Docker and sshd have started. Without this setting Pi-hole does not start at boot, and home DNS
goes down with it. `ops/host/test-boot-bind` passes with the file; move the file away to see the
boot failure.

The deploy setup writes the same file with the same value, so a Pi that ran it already has it.

```sh
sudo install -m 644 ops/host/60-hupey-deploy.conf /etc/sysctl.d/
sudo sysctl -p /etc/sysctl.d/60-hupey-deploy.conf
cat /proc/sys/net/ipv4/ip_nonlocal_bind   # expect 1
```
