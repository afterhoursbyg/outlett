#!/bin/bash
set -euo pipefail
umask 077
options=()
if [[ "${1:-}" == --report ]]; then options=(--report); shift; fi
image=$1
shift
scratch=$(mktemp -d)
container=
trap 'if [[ -n "$container" ]]; then docker rm -v "$container" >/dev/null; fi; rm -rf "$scratch"' EXIT
# Extract SQL from an unstarted container. Only the existing PostgreSQL
# container receives the journal reader password.
container=$(docker create --pull never --entrypoint /bin/false "$image")
docker cp "$container:/outlett/migrations" "$scratch/"
"$@" exec -T postgres sh -ec '
  IFS= read -r PGPASSWORD
  export PGPASSWORD
  exec psql -XAtq -v ON_ERROR_STOP=1 -h 127.0.0.1 -U outlett_journal -d "$POSTGRES_DB" \
    -c "BEGIN READ ONLY; SELECT json_build_object(
      '\''applied'\'', COALESCE((SELECT json_agg(json_build_array(hash, to_jsonb(m)->>'\''name'\'') ORDER BY id)
        FROM drizzle.__drizzle_migrations m), '\''[]'\''::json),
      '\''runtime_ok'\'', EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '\''outlett_app'\''
        AND rolcanlogin AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
        AND NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = '\''public'\''
          AND NOT (has_table_privilege('\''outlett_app'\'', format('\''%I.%I'\'', schemaname, tablename), '\''SELECT'\'')
            AND has_table_privilege('\''outlett_app'\'', format('\''%I.%I'\'', schemaname, tablename), '\''INSERT'\'')
            AND has_table_privilege('\''outlett_app'\'', format('\''%I.%I'\'', schemaname, tablename), '\''UPDATE'\'')
            AND has_table_privilege('\''outlett_app'\'', format('\''%I.%I'\'', schemaname, tablename), '\''DELETE'\'')))); COMMIT"
' < /opt/outlett/journal-password > "$scratch/journal.json"
python3 /usr/local/lib/outlett/verify-journal.py "$scratch/migrations" "$scratch/journal.json" "${options[@]}"
