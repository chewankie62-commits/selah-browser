#!/usr/bin/env bash
# Runs the real-browser UI QA. Installs playwright-core + @sparticuz/chromium
# into /tmp/selahqa on first use.
set -euo pipefail
if [ ! -d /tmp/selahqa/node_modules/playwright-core ]; then
  mkdir -p /tmp/selahqa
  npm install --prefix /tmp/selahqa --no-audit --no-fund playwright-core@1.58.2 @sparticuz/chromium@158.0.1 >/dev/null
fi
export NODE_PATH=/tmp/selahqa/node_modules
export SELAH_PREVIEW_URL="${SELAH_PREVIEW_URL:-http://127.0.0.1:8083}"
node scripts/test-ui.js
