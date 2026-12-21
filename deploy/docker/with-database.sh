#!/bin/sh
set -eu
if [ -z "${DATABASE_URL:-}" ]; then
  DATABASE_URL=$(node "$(dirname "$0")/database-url.mjs")
fi
export DATABASE_URL
unset PGPASSWORD
exec "$@"
