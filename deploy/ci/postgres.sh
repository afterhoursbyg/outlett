#!/usr/bin/env bash
set -euo pipefail
image=$1
prefix="outlett-ci-$RANDOM-$$"
network=$prefix
trap 'docker rm -f "$prefix-db" "$prefix-api" >/dev/null 2>&1 || true; docker network rm "$network" >/dev/null 2>&1 || true' EXIT
docker network create "$network" >/dev/null
docker run -d --name "$prefix-db" --network "$network" --network-alias postgres \
  -e POSTGRES_PASSWORD=ci-owner-password -e POSTGRES_DB=postgres postgres:17-alpine >/dev/null
for attempt in {1..30}; do
  if docker exec "$prefix-db" pg_isready -h localhost >/dev/null 2>&1; then break; fi
  sleep 1
done
migrate() {
  docker run --rm --network "$network" -e OUTLETT_RELEASE_MIGRATION=1 \
    -e DATABASE_URL=postgresql://postgres:ci-owner-password@postgres/postgres \
    -e MIGRATION_DATABASE_URL=postgresql://postgres:ci-owner-password@postgres/postgres \
    -e POSTGRES_APP_PASSWORD=ci-runtime-password "$@"
}
if [[ -n "${2:-}" ]]; then
  migrate "$2" sh /outlett/migrate.sh
  docker exec "$prefix-db" psql -X -v ON_ERROR_STOP=1 -U postgres -c \
    "INSERT INTO users (name, email) VALUES ('CI fixture', 'ci@example.invalid')"
fi
migrate "$image" sh /outlett/migrate.sh
migrate "$image" sh /outlett/migrate.sh
[[ "$(migrate "$image" node /outlett/migrate.cjs --status)" == current ]]
# Test the same trusted inspector with the disposable PostgreSQL container.
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"; docker rm -f "$prefix-db" "$prefix-api" >/dev/null 2>&1 || true; docker network rm "$network" >/dev/null 2>&1 || true' EXIT
docker exec -i "$prefix-db" psql -X -v ON_ERROR_STOP=1 -U postgres < deploy/vps/create-journal-role.sql
docker exec "$prefix-db" psql -X -v ON_ERROR_STOP=1 -U postgres -c \
  "ALTER ROLE outlett_journal PASSWORD 'ci-journal-password'"
printf 'ci-journal-password\n' > "$scratch/password"
sed "s|/opt/outlett/journal-password|$scratch/password|;s|/usr/local/lib/outlett/verify-journal.py|$PWD/deploy/vps/verify-journal.py|" \
  deploy/vps/inspect-journal.sh > "$scratch/inspect.sh"
cat > "$scratch/compose" <<'SH'
#!/bin/bash
set -euo pipefail
[[ "$1 $2 $3" == 'exec -T postgres' ]]
shift 3
exec docker exec -i "$CI_POSTGRES" "$@"
SH
chmod +x "$scratch/compose"
[[ "$(CI_POSTGRES="$prefix-db" bash "$scratch/inspect.sh" "$image" "$scratch/compose")" == current ]]
if docker exec -e PGPASSWORD=ci-journal-password "$prefix-db" psql -X -v ON_ERROR_STOP=1 \
  -h localhost -U outlett_journal -d postgres -c 'SET transaction_read_only=off; SELECT * FROM public.users'; then
  echo 'Journal role unexpectedly reads application data.' >&2
  exit 1
fi
if [[ -n "${2:-}" ]]; then
  docker exec "$prefix-db" psql -XAtq -U postgres -c \
    "SELECT name FROM users WHERE email='ci@example.invalid'" | grep -Fxq 'CI fixture'
fi
docker exec "$prefix-db" psql -U postgres -Atqc \
  "SELECT NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb) FROM pg_roles WHERE rolname='outlett_app'" | grep -qx t
if docker exec -e PGPASSWORD=ci-runtime-password "$prefix-db" psql -X -v ON_ERROR_STOP=1 \
  -h localhost -U outlett_app -d postgres -c 'CREATE TABLE public.ci_forbidden(id int)'; then
  echo "Runtime role unexpectedly has DDL privileges" >&2
  exit 1
fi
if [[ -z "${2:-}" ]]; then
  docker exec "$prefix-db" pg_dump --format=custom --no-owner --no-acl \
    -U postgres -d postgres -f /tmp/outlett-ci.dump
  docker exec "$prefix-db" createdb -U postgres outlett_restore
  docker exec "$prefix-db" pg_restore --exit-on-error --no-owner --no-acl \
    -U postgres -d outlett_restore /tmp/outlett-ci.dump
  docker exec "$prefix-db" psql -XAtq -U postgres -d outlett_restore -c \
    'SELECT count(*) > 0 FROM drizzle.__drizzle_migrations' | grep -qx t
fi
docker run -d --network "$network" --name "$prefix-api" \
  -e DATABASE_URL=postgresql://outlett_app:ci-runtime-password@postgres/postgres \
  -e JWT_SECRET=ci-only-not-a-production-secret-123456789 \
  -e BETTER_AUTH_URL=https://api.outlett.in \
  -e ALLOWED_ORIGINS=https://dashboard.outlett.in,https://billing.outlett.in,https://captain.outlett.in \
  "$image" >/dev/null
for attempt in {1..30}; do
  if docker exec "$prefix-api" node -e 'fetch("http://127.0.0.1:3000/readyz").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'; then exit 0; fi
  sleep 1
done
exit 1
