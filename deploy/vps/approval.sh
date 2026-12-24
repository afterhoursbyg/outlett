#!/bin/bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
export DOCKER_CONFIG=/opt/outlett/.docker
umask 077
cd /opt/outlett
state=/var/lib/outlett-release
repository=ghcr.io/afterhoursbyg/outlett-api
sha='[0-9a-f]{40}'
digest='sha256:[0-9a-f]{64}'
hash='[0-9a-f]{64}'
nonce='[0-9a-f]{32}'
run_id='[0-9]+-[0-9]+'
read -r request
fail() { echo "$1" >&2; exit 1; }

# This forced command only accepts one line, with no shell evaluation.
if [[ "$request" =~ ^review\ ($sha)\ ($digest)$ ]]; then
  action=review revision=${BASH_REMATCH[1]} target=${BASH_REMATCH[2]}
elif [[ "$request" =~ ^approve\ ($sha)\ ($digest)\ ($sha)\ ($digest)\ ($hash)\ (compatible|maintenance)\ ($nonce)$ ]]; then
  action=approve revision=${BASH_REMATCH[1]} target=${BASH_REMATCH[2]}
  reviewed_revision=${BASH_REMATCH[3]} reviewed_digest=${BASH_REMATCH[4]} reviewed_journal=${BASH_REMATCH[5]}
  policy=${BASH_REMATCH[6]} confirmation=${BASH_REMATCH[7]}
elif [[ "$request" =~ ^verify\ ($run_id)\ ($sha)\ ($digest)$ ]]; then
  action=verify run=${BASH_REMATCH[1]} revision=${BASH_REMATCH[2]} target=${BASH_REMATCH[3]}
else
  fail 'Unsupported Outlett approval request.'
fi

exec 9>"$state/deploy.lock"
flock -w 10 9
exec 8>"$state/dispatch.lock"
flock -w 10 8
[[ ! -e "$state/scheduled" && ! -e "$state/inflight" && ! -e "$state/hold" ]] ||
  fail 'Production has an unresolved deployment or rollback hold.'
read -r live_revision live_digest < "$state/active"
[[ "$live_revision" =~ ^$sha$ && "$live_digest" =~ ^$digest$ ]]
export API_IMAGE_TAG="candidate-$live_revision@$live_digest"
compose=(docker compose --project-name outlett --env-file /opt/outlett/.env.production -f /opt/outlett/compose.production.yaml)
for service in app postgres; do
  [[ "$(docker inspect --format '{{.State.Health.Status}}' "$("${compose[@]}" ps -q "$service")")" == healthy ]] ||
    fail 'A production container is unhealthy.'
done
[[ "$(docker inspect --format '{{.Image}}' "$("${compose[@]}" ps -q app)")" == \
   "$(docker image inspect --format '{{.Id}}' "$repository@$live_digest")" ]] ||
  fail 'The running API image differs from the active release record.'

journal_report() {
  /usr/local/lib/outlett/inspect-journal.sh --report "$repository@$target" "${compose[@]}"
}

if [[ "$action" == verify ]]; then
  [[ "$live_revision $live_digest" == "$revision $target" ]]
  [[ "$(cat "$state/result-$run")" == success ]]
  [[ ! -e "$state/approve-$revision" && ! -e "$state/approval-claim-$revision" ]]
  read -r mode deployed deployed_digest _ token < "$state/request-$run"
  [[ "$mode $deployed $deployed_digest" == "manual $revision $target" && "$token" =~ ^$nonce$ ]]
  read -r stamp archive checksum < "$state/backup-$run"
  [[ "$stamp" =~ ^[0-9]+$ && "$archive" =~ ^outlett-[a-zA-Z0-9-]+\.dump$ && "$checksum" =~ ^$hash$ ]]
  journal=$(journal_report)
  jq -e '.status == "current" and .applied == .expected' <<< "$journal" >/dev/null
  workers='{}'
  for name in dashboard billing captain dinein; do
    read -r phase worker_revision version < "$state/worker-$name"
    [[ "$phase" == verified && "$worker_revision" =~ ^$sha$ &&
       "$version" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]
    grep -Fxq "$worker_revision $version" "$state/worker-good-$name-$version"
    workers=$(jq -c --arg name "$name" --arg sha "$worker_revision" --arg version "$version" \
      '.[$name] = {sha: $sha, version: $version}' <<< "$workers")
  done
  jq -cn --arg sha "$revision" --arg digest "$target" --arg run "$run" --arg archive "$archive" \
    --arg checksum "$checksum" --argjson stamp "$stamp" --argjson journal "$journal" --argjson workers "$workers" \
    '{sha:$sha,digest:$digest,run:$run,count:$journal.applied,approvalCleared:true,healthy:true,
      backup:{archive:$archive,checksum:$checksum,stamp:$stamp},workers:$workers}'
  exit
fi

[[ "$live_digest" != "$target" && "$live_revision" != "$revision" ]] || fail 'Candidate is already active.'
[[ ! -e "$state/approve-$revision" && ! -e "$state/approval-claim-$revision" ]] ||
  fail 'An approval already exists for this revision. Reconcile it before proceeding.'
if [[ "$action" == approve ]]; then
  [[ "$live_revision $live_digest" == "$reviewed_revision $reviewed_digest" ]] ||
    fail 'Production changed since review.'
fi
[[ "$(/usr/local/lib/outlett/inspect-journal.sh "$repository@$live_digest" "${compose[@]}")" == current ]] ||
  fail 'The active API image does not match the production migration journal.'
manifest=$(timeout 60 docker manifest inspect --verbose "$repository:candidate-$revision")
jq -e --arg digest "$target" '.Descriptor.digest == $digest' <<< "$manifest" >/dev/null ||
  fail 'Candidate tag does not resolve to the reviewed digest.'
# Pull immutable bytes for inspection only. No candidate entrypoint is started.
timeout 240 docker pull "$repository@$target" >/dev/null
[[ "$(docker image inspect --format '{{index .Config.Labels "in.outlett.release-protocol"}}' "$repository@$target")" == 1 ]]
[[ "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$repository@$target")" == "$revision" ]]
journal=$(journal_report)
jq -e '.status == "pending" and (.pending | length) > 0' <<< "$journal" >/dev/null ||
  fail 'There are no new SQL migrations to approve. Use the normal release or reconcile the journal.'
now=$(date +%s)
restore_time=$(stat -c %Y "$state/restore-verified")
(( restore_time <= now && now - restore_time <= 30 * 86400 )) ||
  fail 'Production needs a current restore verification.'
if [[ "$action" == review ]]; then
  jq -c --arg sha "$revision" --arg digest "$target" --arg liveSha "$live_revision" --arg liveDigest "$live_digest" \
    '. + {sha:$sha,digest:$digest,liveSha:$liveSha,liveDigest:$liveDigest}' <<< "$journal"
  exit
fi
[[ "$(jq -er '.journal' <<< "$journal")" == "$reviewed_journal" ]] ||
  fail 'The database journal changed since review.'
temporary=$(mktemp "$state/.approval.XXXXXXXX")
trap 'rm -f -- "$temporary"' EXIT
# Extended approvals are usable only by a matching pinned manual request.
printf '%s %s %s %s %s %s %s\n' "$target" "$policy" "$confirmation" "$(( $(date +%s) + 1800 ))" \
  "$live_revision" "$live_digest" "$reviewed_journal" > "$temporary"
sync -f "$temporary"
ln -T "$temporary" "$state/approve-$revision"
sync -f "$state"
echo approved
