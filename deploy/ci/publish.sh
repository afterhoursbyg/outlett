#!/usr/bin/env bash
set -euo pipefail
image="ghcr.io/${GITHUB_REPOSITORY_OWNER,,}/outlett-api:candidate-$GITHUB_SHA"
export DOCKER_CONFIG
DOCKER_CONFIG=$(mktemp -d)
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
printf '%s' "$GH_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
if output=$(docker buildx imagetools inspect "$image" 2>&1); then
  printf '%s\n' "$output"
  digest=$(awk '$1 == "Digest:" { print $2; exit }' <<< "$output")
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
  docker pull "${image%:*}@$digest"
  [[ "$(docker image inspect --format '{{.Id}}' "${image%:*}@$digest")" == \
     "$(docker image inspect --format '{{.Id}}' outlett-ci:target)" ]] ||
    { echo 'Existing candidate differs from the tested image. Publish from a fresh commit.' >&2; exit 1; }
elif [[ "$output" == *'not found'* || "$output" == *'manifest unknown'* ]]; then
  docker tag outlett-ci:target "$image"
  docker push --platform linux/amd64 "$image"
  output=$(docker buildx imagetools inspect "$image")
  digest=$(awk '$1 == "Digest:" { print $2; exit }' <<< "$output")
else
  echo 'Could not establish whether the candidate already exists.' >&2
  exit 1
fi

[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
gh api "repos/$GITHUB_REPOSITORY/statuses/$GITHUB_SHA" --method POST \
  -f state=success -f context=outlett/candidate-digest -f description="$digest" \
  -f target_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID" >/dev/null
