#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
export DOCKER_CONFIG=/opt/outlett/.docker
umask 077
cd /opt/outlett
state=/var/lib/outlett-release
repository=ghcr.io/afterhoursbyg/outlett-api
run=$1
[[ "$run" =~ ^[0-9]+-[0-9]+$ ]]
exec 9>"$state/deploy.lock"
flock -w 30 9
read -r mode revision target expected token < "$state/request-$run"
read -r previous_revision previous < "$state/active"
result=failed
phase=preflight
write() {
  local file=$1
  shift
  printf '%s\n' "$*" > "$state/$file.tmp"
  sync -f "$state/$file.tmp"
  mv -T "$state/$file.tmp" "$state/$file"
  sync -f "$state"
}
finish() {
  echo "Outlett release $run: $result ($phase)"
  rm -f "$state/scheduled"
  write "result-$run" "$result"
}
trap finish EXIT
if [[ -e "$state/inflight" || "$previous" != "$expected" ]]; then
  echo 'Refusing release with unresolved state or a stale expected digest.' >&2
  exit 1
fi
if [[ "$mode" == deploy && -f "$state/hold" ]]; then
  echo 'Automatic deployment is on hold after a rollback.' >&2
  exit 1
fi
[[ "$target" =~ ^sha256:[0-9a-f]{64}$ && "$previous" =~ ^sha256:[0-9a-f]{64}$ ]]
compose() {
  API_IMAGE_TAG="candidate-$selected_revision@$selected" docker compose --project-name outlett \
    --env-file /opt/outlett/.env.production -f /opt/outlett/compose.production.yaml "$@"
}
selected=$previous selected_revision=$previous_revision
active_image=$(docker inspect --format '{{.Image}}' "$(compose ps -q app)")
[[ "$active_image" == "$(docker image inspect --format '{{.Id}}' "$repository@$previous")" ]]
[[ "$(docker inspect --format '{{.State.Health.Status}}' "$(compose ps -q postgres)")" == healthy ]]
if [[ "$mode" == deploy ]]; then
  [[ "$(docker inspect --format '{{.State.Health.Status}}' "$(compose ps -q app)")" == healthy ]]
fi
compose exec -T nginx nginx -t >/dev/null 2>&1
awk '/MemAvailable:/ { exit !($2 >= 262144) }' /proc/meminfo
for path in "$(docker info --format '{{.DockerRootDir}}')" "$state"; do
  df -Pk "$path" | awk 'NR == 2 { exit !($4 >= 2097152) }'
  df -Pi "$path" | awk 'NR == 2 { exit !($4 >= 10000) }'
done
phase=pulling
selected=$target selected_revision=$revision
if [[ "$mode" == rollback ]]; then
  [[ -f "$state/good-${target#sha256:}" ]]
  grep -Fxq "$revision $target" "$state/good-${target#sha256:}"
else
  # Resolve the immutable candidate tag and require the expected digest before using it.
  manifest=$(docker manifest inspect --verbose "$repository:candidate-$revision")
  jq -e --arg digest "$target" '.Descriptor.digest == $digest' <<< "$manifest" >/dev/null
fi
compose pull app >/dev/null 2>&1
[[ "$(docker image inspect --format '{{index .Config.Labels "in.outlett.release-protocol"}}' "$repository@$selected")" == 1 ]]
[[ "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$repository@$selected")" == "$revision" ]]
migration_status() {
  /usr/local/lib/outlett/inspect-journal.sh "$@" "$repository@$selected" docker compose \
    --project-name outlett --env-file /opt/outlett/.env.production -f /opt/outlett/compose.production.yaml
}
probe() {
  for attempt in {1..12}; do
    if /usr/local/lib/outlett/health.sh; then return 0; fi
    sleep 5
  done
  return 1
}
activate() {
  compose up -d --no-build --pull never --no-deps --wait --wait-timeout 90 app >/dev/null 2>&1 &&
    probe
}
phase=checking-journal
status=$(migration_status)
if [[ -n "$token" ]]; then
  [[ "$mode" == manual && "$status" == pending && "$token" =~ ^[0-9a-f]{32}$ ]] || exit 1
  grep -Fxq "$run $token" "$state/approval-claim-$revision" || exit 1
fi
[[ "$status" == current || "$status" == pending ]]
if [[ "$status" == pending ]]; then
  [[ "$mode" != rollback && -f "$state/approve-$revision" ]]
  read -r approved policy approved_token expires reviewed_revision reviewed_digest reviewed_journal < "$state/approve-$revision"
  [[ "$token" == "$approved_token" ]] || { echo "The migration approval is bound to a different request." >&2; exit 1; }
  if [[ -n "$token" ]]; then
    [[ "$expires" =~ ^[0-9]{10}$ && "$reviewed_journal" =~ ^[0-9a-f]{64}$ ]] || exit 1
    [[ "$previous_revision $previous" == "$reviewed_revision $reviewed_digest" ]] || exit 1
    (( $(date +%s) <= expires )) || exit 1
    migration_status --report | jq -e --arg journal "$reviewed_journal" \
      '.journal == $journal and .status == "pending" and (.pending | length) > 0' >/dev/null
  fi
  [[ "$approved" == "$target" && ( "$policy" == compatible || "$policy" == maintenance ) ]]
  [[ "$policy" != maintenance || "$mode" == manual ]]
  bytes=$(compose exec -T postgres sh -ec 'psql -XAtq -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select pg_database_size(current_database())"')
  [[ "$bytes" =~ ^[0-9]+$ ]]
  for path in "$(docker info --format '{{.DockerRootDir}}')" /var/lib/outlett-backup; do
    df -Pk "$path" | awk -v required="$(( 2097152 + 2 * bytes / 1024 ))" 'NR == 2 { exit !($4 >= required) }'
  done
  [[ -f "$state/restore-verified" ]]
  now=$(date +%s)
  restore_time=$(stat -c %Y "$state/restore-verified")
  (( now - restore_time <= 30 * 86400 ))
  if [[ "$policy" == maintenance ]]; then
    phase=maintenance
    write inflight "$run $phase $previous $target"
    compose stop app >/dev/null 2>&1
  fi
  # Require a dump started strictly after the write freeze or preflight.
  backup_boundary=$(date +%s)
  sleep 1
  before=$(cat /var/lib/outlett-backup/verified 2>/dev/null || true)
  phase=backup
  systemctl start outlett-postgres-backup.service
  read -r stamp archive checksum < /var/lib/outlett-backup/verified
  [[ "$stamp $archive $checksum" != "$before" && "$archive" =~ ^outlett-[a-zA-Z0-9-]+\.dump$ ]]
  [[ "$stamp" =~ ^[0-9]{10}$ && "$checksum" =~ ^[0-9a-f]{64}$ ]]
  (( stamp > backup_boundary && stamp <= $(date +%s) ))
  [[ "$(migration_status)" == pending ]]
  if [[ -n "$token" ]]; then
    migration_status --report | jq -e --arg journal "$reviewed_journal" '.journal == $journal' >/dev/null
  fi
  write "backup-$run" "$stamp $archive $checksum"
  echo "Verified pre-migration backup $archive"
fi
if [[ "$mode" == rollback ]]; then write hold "$run"; fi
phase=switching
write inflight "$run $phase $previous $target"
if [[ "$status" == pending ]]; then
  phase=migrating
  write inflight "$run $phase $previous $target"
  compose run --rm --name "outlett-migrate-$run" --no-deps --pull never \
    --env-from-file .env.migrate -e OUTLETT_RELEASE_MIGRATION=1 app sh /outlett/migrate.sh >/dev/null 2>&1
  [[ "$(migration_status)" == current ]]
  rm -f "$state/approve-$revision"
  phase=switching-after-migration
  write inflight "$run $phase $previous $target"
fi
if ! activate; then
  if [[ "$status" == current && "$mode" != rollback ]]; then
    selected=$previous selected_revision=$previous_revision
    if activate; then
      rm "$state/inflight"
      result=rolled-back
    fi
  fi
  exit 1
fi
write "good-${target#sha256:}" "$revision $target"
write active "$revision $target"
if [[ "$mode" == manual ]]; then rm -f "$state/hold"; fi
if [[ -n "$token" ]]; then rm "$state/approval-claim-$revision"; fi
rm "$state/inflight"
result=success
phase=verified
# Keep the active image, its immediate predecessor and the newest three known-good digests.
if [[ -x /usr/local/lib/outlett/prune-images.sh ]]; then
  /usr/local/lib/outlett/prune-images.sh "$target" "$previous" || echo 'API image cleanup incomplete.'
fi
