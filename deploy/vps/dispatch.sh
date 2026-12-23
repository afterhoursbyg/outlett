#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
state=/var/lib/outlett-release
install -d -m 0700 "$state"
read -r request
sha='[0-9a-f]{40}'
digest='sha256:[0-9a-f]{64}'
id='[0-9]+-[0-9]+'
worker='dashboard|billing|captain|dinein'
uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
case "$request" in
  state)
    cat "$state/active"
    if [[ -f "$state/inflight" ]]; then printf 'inflight '; cat "$state/inflight"; fi
    if [[ -f "$state/scheduled" ]]; then printf 'scheduled '; cat "$state/scheduled"; fi
    if [[ -f "$state/hold" ]]; then echo hold; fi
    exit ;;
esac
if [[ "$request" =~ ^status\ ($id)$ ]]; then
  run=${BASH_REMATCH[1]}
  if [[ -f "$state/result-$run" ]]; then cat "$state/result-$run"
  elif [[ -f "$state/request-$run" ]]; then
    systemctl show "outlett-release@$run.service" -p ActiveState --value
  else exit 1
  fi
  exit
fi
# Keep host requests and Worker ledger writes out of each other's critical section.
exec 9>"$state/dispatch.lock"
flock -w 10 9
if [[ "$request" =~ ^worker-state\ ($worker)$ ]]; then
  name=${BASH_REMATCH[1]}
  cat "$state/worker-$name"
elif [[ "$request" =~ ^worker-known\ ($worker)\ ($sha)\ ($uuid)$ ]]; then
  name=${BASH_REMATCH[1]} revision=${BASH_REMATCH[2]} version=${BASH_REMATCH[3]}
  grep -Fxq "$revision $version" "$state/worker-good-$name-$version"
elif [[ "$request" == hold ]]; then
  touch "$state/hold"
elif [[ "$request" =~ ^worker-(pending|verified)\ ($worker)\ ($sha)\ ($uuid|-)$ ]]; then
  phase=${BASH_REMATCH[1]} name=${BASH_REMATCH[2]} revision=${BASH_REMATCH[3]} version=${BASH_REMATCH[4]}
  if [[ "$phase" == verified ]]; then
    read -r old_phase old_revision _ < "$state/worker-$name"
    [[ "$old_phase" == pending && "$old_revision" == "$revision" && "$version" != - ]]
  fi
  printf '%s %s %s\n' "$phase" "$revision" "$version" > "$state/worker-$name.tmp"
  sync -f "$state/worker-$name.tmp"
  if [[ "$phase" == verified ]]; then
    printf '%s %s\n' "$revision" "$version" > "$state/worker-good-$name-$version.tmp"
    mv -T "$state/worker-good-$name-$version.tmp" "$state/worker-good-$name-$version"
  fi
  mv -T "$state/worker-$name.tmp" "$state/worker-$name"
  sync -f "$state"
elif [[ "$request" =~ ^(deploy|manual|rollback)\ ($id)\ ($sha)\ ($digest)\ ($digest)$ ]]; then
  mode=${BASH_REMATCH[1]} run=${BASH_REMATCH[2]} revision=${BASH_REMATCH[3]}
  target=${BASH_REMATCH[4]} expected=${BASH_REMATCH[5]}
  [[ ! -e "$state/request-$run" && ! -e "$state/inflight" && ! -e "$state/scheduled" ]]
  printf '%s %s %s %s\n' "$mode" "$revision" "$target" "$expected" > "$state/request-$run"
  printf '%s\n' "$run" > "$state/scheduled.tmp"
  mv -T "$state/scheduled.tmp" "$state/scheduled"
  sync -f "$state"
  systemctl start --no-block "outlett-release@$run.service" 9>&-
else
  echo "Unsupported Outlett release request." >&2
  exit 1
fi
