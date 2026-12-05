#!/usr/bin/env bash
# run.sh — start the PROJECT 18.0 server.
#
# Exists because the launcher calls `wsl.exe -e bash run.sh`, and a
# non-interactive login shell never sources ~/.bashrc, which is where nvm
# puts node on PATH. So this script loads nvm itself and only then execs
# node. Keep it dependency-free; it must work on a bare Bash.
set -e

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
fi

cd "$(dirname "$0")/.." || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "node not found. Install Node >= 18 or check \$NVM_DIR ($NVM_DIR)." >&2
  exit 127
fi

exec node server/server.js
