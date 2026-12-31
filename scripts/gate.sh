#!/usr/bin/env bash
# Everything that must pass before a change lands. Needs npm, not a Stellar RPC.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n== %s\n' "$*"; }

step "install"
npm ci --no-audit --no-fund
step "build core and cli"
npm run build
step "types"
npm run typecheck
step "unit tests"
npm test
step "replay recorded measurements"
node packages/cli/dist/main.js verify --offline
step "figures in the texts"
npm run check:numbers
step "the command without the clone"
npm run --silent pack:cli
step "build the site"
npm run build --workspace @wira/web

echo "GATE PASSED"
