#!/bin/sh
# Runs restic in a container against the off-Pi repository.
# ~/.config/restic holds: repository (sftp:user@host:/path), password, known_hosts; the key is ~/.ssh/hupey_backup.
# Extra docker flags (mounts) come from RESTIC_MOUNTS.
set -eu
cfg="$HOME/.config/restic"
repo=$(cat "$cfg/repository")
host=${repo#sftp:}; host=${host%%:*}
exec docker run --rm -i --hostname hupi ${RESTIC_MOUNTS:-} \
  -v "$HOME/.ssh/hupey_backup:/root/.ssh/id:ro" \
  -v "$cfg/known_hosts:/root/.ssh/known_hosts:ro" \
  -v "$cfg/password:/pw:ro" \
  restic/restic:0.18.0 \
  -r "$repo" --password-file /pw \
  -o sftp.command="ssh -i /root/.ssh/id -o UserKnownHostsFile=/root/.ssh/known_hosts -o BatchMode=yes $host -s sftp" \
  "$@"
