#!/bin/sh
set -eu

export DATABASE_URL="${MIGRATION_DATABASE_URL:-$DATABASE_URL}"
node /outlett/migrate.cjs
if [ -n "${POSTGRES_APP_PASSWORD:-}" ]; then
  node /outlett/configure-runtime-role.cjs
fi
