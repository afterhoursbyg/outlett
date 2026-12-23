#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
state=/var/lib/outlett-release
repository=ghcr.io/afterhoursbyg/outlett-api
keep=" $1 $2 "
mapfile -t current < <(find "$state" -maxdepth 1 -type f -name 'good-*' -printf '%T@ %p\n' | sort -rn | awk 'NR <= 3 {print $2}')
for record in "${current[@]}"; do
  read -r revision digest < "$record"
  keep+="$digest "
done
while read -r tag digest; do
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || continue
  [[ "$keep" != *" $digest "* ]] || continue
  if [[ "$tag" =~ ^candidate-[0-9a-f]{40}$ ]]; then
    docker image rm "$repository:$tag" >/dev/null 2>&1 || continue
  elif [[ "$tag" != '<none>' || ! -f "$state/good-${digest#sha256:}" ]]; then
    continue
  fi
  docker image rm "$repository@$digest" >/dev/null 2>&1 || true
done < <(docker image ls --digests --format '{{.Tag}} {{.Digest}}' "$repository")
