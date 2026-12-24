#!/bin/bash
set -euo pipefail
request=${SSH_ORIGINAL_COMMAND:-}
[[ "$request" != *$'\n'* && "$request" != *$'\r'* ]]
exec /usr/bin/sudo -n /usr/local/lib/outlett/approval.sh <<< "$request"
