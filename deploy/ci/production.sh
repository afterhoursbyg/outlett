#!/usr/bin/env bash
set -euo pipefail
[[ "$GITHUB_REF" == refs/heads/main ]]
export DOCKER_CONFIG
DOCKER_CONFIG=$(mktemp -d)
ssh_dir=$(mktemp -d)
trap 'rm -rf "$DOCKER_CONFIG" "$ssh_dir"' EXIT
umask 077
printf '%s\n' "$DEPLOY_KEY" > "$ssh_dir/key"
printf '%s\n' "$DEPLOY_KNOWN_HOSTS" > "$ssh_dir/known_hosts"
unset DEPLOY_KEY DEPLOY_KNOWN_HOSTS
[[ "$DEPLOY_HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]
remote() {
  ssh -F /dev/null -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
    -o ConnectTimeout=10 -o ServerAliveInterval=10 -o ServerAliveCountMax=2 \
    -o UserKnownHostsFile="$ssh_dir/known_hosts" -o GlobalKnownHostsFile=/dev/null \
    -i "$ssh_dir/key" "outlett-deploy@$DEPLOY_HOST" "$1"
}
fresh() {
  [[ "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)" == "$GITHUB_SHA" ]] ||
    { echo 'Production request superseded on main.' >&2; exit 1; }
}
select_apps() {
  node deploy/ci/selection.mjs "$1" "$2" "$3" | sed -n 's/^apps=//p'
}
api() {
  curl -qfsS --max-time 15 --config - "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/$1" \
    <<< "header = \"Authorization: Bearer $CLOUDFLARE_API_TOKEN\""
}
worker_version() {
  api "workers/scripts/outlett-$1/deployments" |
    jq -er 'select(.success) | .result.deployments[0].versions | select(length == 1) | .[0] | select(.percentage == 100) | .version_id'
}
domain_guard() {
  api "workers/workers/outlett-$1" | jq -e --arg name "outlett-$1" '.success and .result.name == $name' >/dev/null
  if [[ "$1" == dashboard || "$1" == dinein ]]; then
    [[ "$DINEIN_DOMAIN_READY" == true ]]
    api 'workers/domains?hostname=dinein.outlett.in' |
      jq -e '.success and ([.result[] | select(.hostname == "dinein.outlett.in") | .service] == ["outlett-dinein"])' >/dev/null
  fi
}
candidate_evidence() {
  local sha=$1 digest=$2 prefix="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/" url run
  url=$(gh api "repos/$GITHUB_REPOSITORY/commits/$sha/statuses" --paginate |
    jq -rs --arg digest "$digest" 'add | map(select(.context == "outlett/candidate-digest" and
      .creator.login == "github-actions[bot]")) | first |
      select(.state == "success" and .description == $digest) | .target_url // empty')
  [[ "$url" == "$prefix"* ]] || return 1
  run=${url#"$prefix"}
  [[ "$run" =~ ^[0-9]+$ ]] || return 1
  gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run" |
    jq -e --arg sha "$sha" --arg repo "$GITHUB_REPOSITORY" '
      .path == ".github/workflows/ci.yml" and .head_branch == "main" and
      .head_sha == $sha and .head_repository.full_name == $repo and
      (.event == "push" or .event == "workflow_dispatch") and .conclusion == "success"' >/dev/null
}
run_api() {
  local mode=$1 sha=$2 digest=$3
  local run="$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
  fresh
  remote "$mode $run $sha $digest $live_digest${APPROVAL_NONCE:+ $APPROVAL_NONCE}"
  for attempt in {1..465}; do
    sleep 10
    if ! job_status=$(remote "status $run"); then continue; fi
    case "$job_status" in
      success) return ;;
      activating|active|reloading) ;;
      *) echo "API release $run failed or stopped. Inspect the host journal." >&2; return 1 ;;
    esac
  done
  return 1
}
pinned=false
if [[ -n "${APPROVED_SHA:-}${APPROVED_DIGEST:-}${APPROVAL_NONCE:-}" ]]; then
  [[ "$RELEASE_MODE" == manual && "$GITHUB_RUN_ATTEMPT" == 1 ]] || exit 1
  [[ "$APPROVED_SHA" == "$GITHUB_SHA" && "$APPROVED_SHA" =~ ^[0-9a-f]{40}$ ]] || exit 1
  [[ "$APPROVED_DIGEST" =~ ^sha256:[0-9a-f]{64}$ && "$APPROVAL_NONCE" =~ ^[0-9a-f]{32}$ ]] || exit 1
  pinned=true
fi
fresh
state=$(remote state)
read -r live_sha live_digest <<< "$state"
if [[ "$(wc -l <<< "$state" | tr -d ' ')" != 1 && "$RELEASE_MODE" == auto ]] ||
  grep -qE '^(inflight|scheduled) ' <<< "$state"; then
  echo 'Production has an unresolved deployment or rollback hold.' >&2
  exit 1
fi
[[ "$live_sha" =~ ^[0-9a-f]{40}$ && "$live_digest" =~ ^sha256:[0-9a-f]{64}$ ]]
if [[ "$RELEASE_MODE" == worker-rollback ]]; then
  [[ "$ROLLBACK_WORKER" =~ ^(dashboard|billing|captain|dinein)$ ]]
  [[ "$ROLLBACK_SHA" =~ ^[0-9a-f]{40}$ && "$ROLLBACK_VERSION" =~ ^[0-9a-f-]{36}$ ]]
  domain_guard "$ROLLBACK_WORKER"
  remote "worker-known $ROLLBACK_WORKER $ROLLBACK_SHA $ROLLBACK_VERSION"
  env -u CLOUDFLARE_API_TOKEN -u GH_TOKEN pnpm install --frozen-lockfile
  fresh
  remote hold
  remote "worker-pending $ROLLBACK_WORKER $ROLLBACK_SHA -"
  pnpm exec wrangler rollback "$ROLLBACK_VERSION" --yes \
    --config "apps/$ROLLBACK_WORKER/wrangler.toml"
  [[ "$(worker_version "$ROLLBACK_WORKER")" == "$ROLLBACK_VERSION" ]]
  CHECK_DINEIN=$DINEIN_DOMAIN_READY bash deploy/vps/health.sh "${VITE_API_URL%/}"
  WORKER_CHECK_RECORDED_VERSION=true bash deploy/ci/worker-health.sh "$ROLLBACK_WORKER"
  remote "worker-verified $ROLLBACK_WORKER $ROLLBACK_SHA $ROLLBACK_VERSION"
  exit
fi
if [[ "$RELEASE_MODE" == rollback ]]; then
  [[ "$ROLLBACK_SHA" =~ ^[0-9a-f]{40}$ && "$ROLLBACK_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]]
  run_api rollback "$ROLLBACK_SHA" "$ROLLBACK_DIGEST"
  exit
fi
api_changes=$(select_apps "$live_sha" "$GITHUB_SHA" push)
if [[ "$pinned" == true ]]; then
  [[ " $api_changes " == *' api '* && "$APPROVED_DIGEST" != "$live_digest" ]] || exit 1
  candidate_evidence "$APPROVED_SHA" "$APPROVED_DIGEST" ||
    { echo 'The approved candidate no longer has matching validation evidence.' >&2; exit 1; }
  run_api manual "$APPROVED_SHA" "$APPROVED_DIGEST"
elif [[ " $api_changes " == *' api '* ]]; then
  if [[ "$AUTO_DEPLOY_API" != true && "$RELEASE_MODE" == auto ]]; then
    echo 'A newer API is required. Run Deploy Production to promote it and release dependent Workers.' >> "$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  printf '%s' "$GH_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
  repository="ghcr.io/${GITHUB_REPOSITORY_OWNER,,}/outlett-api"
  candidate=
  for sha in $(git rev-list --first-parent --max-count=100 "$GITHUB_SHA"); do
    changes=$(select_apps "$sha" "$GITHUB_SHA" pull_request)
    [[ " $changes " != *' api '* ]] || break
    if inspection=$(docker buildx imagetools inspect "$repository:candidate-$sha" 2>&1); then
      digest=$(awk '$1 == "Digest:" { print $2; exit }' <<< "$inspection")
      [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
      candidate_evidence "$sha" "$digest" || { echo "Candidate has no matching trusted validation evidence." >&2; exit 1; }
      candidate=$sha
      break
    elif [[ "$inspection" != *'not found'* && "$inspection" != *'manifest unknown'* ]]; then
      echo 'Could not resolve the validated API candidate.' >&2
      exit 1
    fi
  done
  if [[ -z "$candidate" ]]; then
    echo 'Run Outlett validation and candidates manually from current main, then retry.' >&2
    exit 1
  fi
  if [[ "$digest" != "$live_digest" ]]; then
    mode=deploy
    if [[ "$RELEASE_MODE" == manual ]]; then mode=manual; fi
    run_api "$mode" "$candidate" "$digest"
  fi
fi

workers=()
worker_evidence='{}'
for worker in dashboard billing captain dinein; do
  worker_state=$(remote "worker-state $worker")
  read -r phase base version <<< "$worker_state"
  [[ "$base" =~ ^[0-9a-f]{40}$ ]]
  if [[ "$phase" == pending ]]; then
    [[ "$version" == - ]]
  else
    [[ "$phase" == verified && "$version" =~ ^[0-9a-f-]{36}$ ]]
  fi
  current_version=$(worker_version "$worker")
  changes=$(select_apps "$base" "$GITHUB_SHA" push)
  if [[ "$phase" == verified && "$version" != "$current_version" ]]; then
    echo "Out-of-band deployment detected for $worker. Reconcile its production record." >&2
    exit 1
  fi
  if [[ "$phase" == pending || " $changes " == *" $worker "* ]]; then
    domain_guard "$worker"
    workers+=("$worker")
  elif [[ "$pinned" == true ]]; then
    worker_evidence=$(jq -c --arg name "$worker" --arg sha "$base" --arg version "$version" \
      '.[$name] = {affected:false,sha:$sha,version:$version}' <<< "$worker_evidence")
  fi
done
if (( ${#workers[@]} )); then
  CHECK_DINEIN=$DINEIN_DOMAIN_READY bash deploy/vps/health.sh "${VITE_API_URL%/}"
  env -u CLOUDFLARE_API_TOKEN -u GH_TOKEN pnpm install --frozen-lockfile
  filters=()
  for worker in "${workers[@]}"; do filters+=("--filter=@outlett/$worker"); done
  env -u CLOUDFLARE_API_TOKEN -u GH_TOKEN pnpm exec turbo run build "${filters[@]}"
  python3 deploy/validate-cloudflare.py "${workers[@]}"

  for worker in "${workers[@]}"; do
    fresh
    domain_guard "$worker"
    remote "worker-pending $worker $GITHUB_SHA -"
    pnpm exec wrangler deploy --config "apps/$worker/wrangler.toml" --keep-vars --tag "$GITHUB_SHA" --message "Outlett $GITHUB_SHA"
    version=$(worker_version "$worker")
    api "workers/scripts/outlett-$worker/versions/$version" |
      jq -e --arg sha "$GITHUB_SHA" '.success and .result.annotations["workers/tag"] == $sha' >/dev/null
    bash deploy/ci/worker-health.sh "$worker"
    remote "worker-verified $worker $GITHUB_SHA $version"
    printf '%s deployed and verified at %s\n' "$worker" "$version" >> "$GITHUB_STEP_SUMMARY"
    if [[ "$pinned" == true ]]; then
      worker_evidence=$(jq -c --arg name "$worker" --arg sha "$GITHUB_SHA" --arg version "$version" \
        '.[$name] = {affected:true,sha:$sha,version:$version}' <<< "$worker_evidence")
    fi
  done
fi
if [[ "$pinned" == true ]]; then
  jq -en --arg sha "$GITHUB_SHA" --arg digest "$APPROVED_DIGEST" \
    --arg run "$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" --argjson workers "$worker_evidence" \
    '{sha:$sha,digest:$digest,run:$run,workers:$workers} | select(.workers | length == 4)' \
    > "$RUNNER_TEMP/outlett-release-evidence.json"
fi
