#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js 20+ is needed: https://nodejs.org"; read -r _; exit 1; }
exec node server/server.js --open
