#!/usr/bin/env bash
set -euo pipefail
url=${1:-https://api.outlett.in}
headers=$(mktemp)
trap 'rm -f "$headers"' EXIT
curl -qfsS --max-time 8 "$url/health" | jq -e '.status == "ready"' >/dev/null
preflight() {
  local origin=$1 path=$2
  curl -qsS --max-time 8 -D "$headers" -o /dev/null -w '%{http_code}' \
    -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: POST' \
    -H 'Access-Control-Request-Headers: content-type' "$url$path"
}
header() { tr -d '\r' < "$headers" | grep -Fxi -- "$1" >/dev/null; }
for worker in dashboard billing captain; do
  origin="https://$worker.outlett.in"
  [[ "$(preflight "$origin" /api/auth/get-session)" == 204 ]]
  header "access-control-allow-origin: $origin"
  header 'access-control-allow-credentials: true'
done
if [[ "${CHECK_DINEIN:-true}" == true ]]; then
  guest=https://dinein.outlett.in
  [[ "$(preflight "$guest" /api/dine-in/00000000-0000-0000-0000-000000000000/request)" == 204 ]]
  header "access-control-allow-origin: $guest"
  if grep -qi '^access-control-allow-credentials:' "$headers"; then exit 1; fi
  [[ "$(preflight "$guest" /api/auth/get-session)" == 403 ]]
  if grep -qiE '^access-control-allow-(origin|credentials):' "$headers"; then exit 1; fi
  [[ "$(curl -qsS --max-time 8 -o /dev/null -w '%{http_code}' -H "Origin: $guest" \
    "$url/socket.io/?EIO=4&transport=polling")" == 403 ]]
fi
origin=https://billing.outlett.in
body=$(curl -qfsS --max-time 8 -D "$headers" -H "Origin: $origin" "$url/socket.io/?EIO=4&transport=polling")
[[ "$body" == '0{'* ]]
header "access-control-allow-origin: $origin"
# Once upgraded, the connection stays open until the probe's deadline.
code=$(curl -qs --http1.1 --max-time 3 -o /dev/null -w '%{http_code}' \
  -H "Origin: $origin" -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  "$url/socket.io/?EIO=4&transport=websocket") || [[ $? == 28 ]]
[[ "$code" == 101 ]]
