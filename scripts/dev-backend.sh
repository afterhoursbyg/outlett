#!/bin/sh
set -eu

if [ -f .env.local ]; then
  set -- --env-file .env.local
fi

exec docker compose "$@" up -d --build --wait
