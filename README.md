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
