#!/bin/sh
set -eu

[ "${RENEWED_LINEAGE:-}" = /etc/letsencrypt/live/api.outlett.in ] || exit 0

cd /opt/outlett
set -- docker compose --project-name outlett --env-file .env.production -f compose.production.yaml
"$@" exec -T nginx nginx -t
exec "$@" exec -T nginx nginx -s reload
