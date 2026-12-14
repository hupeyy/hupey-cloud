# hupey-cloud
my personal cloud

## Secrets

Secrets are encrypted with [SOPS](https://github.com/getsops/sops) and an age key, and committed as
`secrets/prod.sops.env` and `secrets/dev.sops.env`. Only the Pi's key (`~/.config/sops/age/keys.txt`, with a
copy in Alex's password manager) can read them. `.env.example` lists the names.

- `bin/secrets-decrypt prod` writes `.env` (mode 600). On failure the old `.env` stays.
- `bin/secrets-edit prod` opens the decrypted file in `$EDITOR` and re-encrypts it on save.
