#!/usr/bin/env bash
set -euo pipefail
umask 077

backup_dir=${BACKUP_DIR:-/var/lib/outlett-backup}
retention_days=${BACKUP_LOCAL_RETENTION_DAYS:-2}
healthchecks_url=${HEALTHCHECKS_URL:-}
compose=(docker compose --project-name outlett --env-file /opt/outlett/.env.production
  -f /opt/outlett/compose.production.yaml)

if [[ ! "$retention_days" =~ ^[1-9][0-9]*$ ]]; then
  echo "BACKUP_LOCAL_RETENTION_DAYS must be a positive integer." >&2
  exit 1
fi
if [[ -n "$healthchecks_url" && ! "$healthchecks_url" =~ ^https://hc-ping\.com/[a-zA-Z0-9-]+$ ]]; then
  echo "HEALTHCHECKS_URL must be a Healthchecks.io UUID ping URL." >&2
  exit 1
fi

install -d -m 0700 -- "$backup_dir"
exec 9>"$backup_dir/.lock"
if ! flock -n 9; then
  echo "Another Outlett backup is running." >&2
  exit 1
fi

ping_healthchecks() {
  [[ -n "$healthchecks_url" ]] || return 0
  # Read the secret URL from stdin to keep it out of process arguments.
  if ! printf 'url = "%s%s"\n' "$healthchecks_url" "$1" |
    curl -q --config - --fail --silent --retry 2 --retry-max-time 20 --max-time 10 >/dev/null; then
    echo "Outlett backup could not notify Healthchecks.io." >&2
  fi
}

partial=
finish() {
  local status=$?
  if [[ -n "$partial" ]]; then
    rm -f -- "$partial" || status=1
  fi
  if (( status != 0 )); then
    ping_healthchecks /fail
    echo "Outlett backup failed." >&2
  fi
  exit "$status"
}
trap finish EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

: "${R2_ENDPOINT:?Set the HTTPS Cloudflare R2 S3 endpoint}"
: "${R2_BUCKET:?Set the private Cloudflare R2 bucket name}"
: "${AWS_ACCESS_KEY_ID:?Set the bucket-scoped access key ID}"
: "${AWS_SECRET_ACCESS_KEY:?Set the bucket-scoped secret access key}"
if [[ ! "$R2_ENDPOINT" =~ ^https://[a-z0-9]+(\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com$ ]]; then
  echo "R2_ENDPOINT must be the Cloudflare R2 S3 endpoint." >&2
  exit 1
fi
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_EC2_METADATA_DISABLED=true
ping_healthchecks /start

# Clear abandoned temporary files under the lock before creating a new archive.
find "$backup_dir" -maxdepth 1 -type f -name '.outlett-*.partial' -delete
started_at=$(date +%s)
timestamp=$(date -u +%Y%m%dT%H%M%SZ)
partial=$(mktemp "$backup_dir/.outlett-$timestamp-XXXXXXXX.partial")
archive="outlett-${partial##*/.outlett-}"
archive="${archive%.partial}.dump"
"${compose[@]}" exec -T postgres sh -ec '
  exec pg_dump --format=custom --no-owner --no-acl --no-password \
    --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"
' > "$partial"
"${compose[@]}" exec -T postgres pg_restore --list < "$partial" >/dev/null

aws --endpoint-url "$R2_ENDPOINT" --region auto s3 cp \
  "$partial" "s3://$R2_BUCKET/postgres/$archive" --only-show-errors
checksum=$(sha256sum "$partial" | cut -d ' ' -f1)
remote_checksum=$(aws --endpoint-url "$R2_ENDPOINT" --region auto s3 cp \
  "s3://$R2_BUCKET/postgres/$archive" - --only-show-errors | sha256sum | cut -d ' ' -f1)
if [[ "$checksum" != "$remote_checksum" ]]; then
  echo "Off-site PostgreSQL backup checksum mismatch." >&2
  exit 1
fi
mv -- "$partial" "$backup_dir/$archive"
receipt=$(mktemp "$backup_dir/.receipt-XXXXXXXX")
printf '%s %s %s\n' "$started_at" "$archive" "$checksum" > "$receipt"
mv -- "$receipt" "$backup_dir/verified"
partial=
find "$backup_dir" -maxdepth 1 -type f -name 'outlett-*.dump' \
  -mtime "+$((retention_days - 1))" -delete
echo "Uploaded PostgreSQL backup postgres/$archive."
ping_healthchecks ''
