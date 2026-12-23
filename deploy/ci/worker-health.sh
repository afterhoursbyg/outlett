#!/usr/bin/env bash
set -euo pipefail
worker=$1
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
url="https://$worker.outlett.in/"
if [[ "$worker" == dinein ]]; then
  url+="dine-in/00000000-0000-0000-0000-000000000000"
fi
if [[ "${WORKER_CHECK_RECORDED_VERSION:-false}" == true ]]; then
  printf 'src="/assets/' > "$work/entries"
else
  grep -Eio 'src="/assets/[^"]+\.js"' "apps/$worker/dist/index.html" > "$work/entries"
fi
for attempt in {1..12}; do
  if curl -qfsS --max-time 8 -D "$work/headers" -o "$work/page" -H 'Sec-Fetch-Mode: navigate' "$url" &&
    grep -qi '^content-type: text/html' "$work/headers" &&
    grep -Fqf "$work/entries" "$work/page"; then
    if [[ "$worker" != dinein ]]; then exit 0; fi
    if grep -qi "^content-security-policy:.*frame-ancestors 'none'" "$work/headers" &&
      grep -qi '^x-content-type-options: nosniff' "$work/headers" &&
      tr -d '\r' < "$work/headers" | awk -v origin="${VITE_API_URL%/}" '
        tolower($0) ~ /^content-security-policy:/ {
          for (i = 1; i <= NF; i++) if ($i == "connect-src") {
            for (j = i + 1; j <= NF; j++) {
              token = $j
              sub(/;$/, "", token)
              if (token == origin) found = 1
              if ($j ~ /;$/) break
            }
          }
        }
        END { exit !found }
      '; then exit 0; fi
  fi
  sleep 5
done
exit 1
