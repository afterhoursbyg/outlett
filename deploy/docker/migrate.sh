#!/bin/sh
set -eu

: "${MIGRATION_DATABASE_URL:?Set the PostgreSQL owner URL}"
: "${POSTGRES_APP_PASSWORD:?Set the restricted runtime role password}"
export DATABASE_URL="$MIGRATION_DATABASE_URL"
node /outlett/migrate.cjs
node /outlett/configure-runtime-role.cjs
