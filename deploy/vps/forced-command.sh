#!/bin/bash
set -euo pipefail
exec /usr/bin/sudo -n /usr/local/lib/outlett/dispatch.sh <<< "${SSH_ORIGINAL_COMMAND:-}"
