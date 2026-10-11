#!/bin/sh
set -eu
cd /workspace
node scripts/preview.mjs stop || true
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
# Hosted preview must bind 0.0.0.0:8080. LocAI's `npm run dev` is the Windows/
# desktop launcher (Comfy/Forge + Vite on 5173 for IndexedDB origin). Sandbox
# uses the dedicated script that goes through with-app-env.mjs.
npm run dev:sandbox >>/tmp/app-startup.log 2>&1 &
