#!/usr/bin/env bash
set +e
cd /workspace/LocAI-v634-corrective || exit 98
out=/tmp/locai-v635-r11-recovery/final-grid
printf '%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$out/start-utc.txt"
git status --porcelain=v1 > "$out/source-before-status.txt"
git rev-parse HEAD > "$out/source-sha.txt"
git rev-parse HEAD^{tree} > "$out/source-tree.txt"
if [ -s "$out/source-before-status.txt" ]; then printf 'checkout dirty before grid\n' > "$out/preflight-error.txt"; exit 97; fi
node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir "$out/report" > "$out/console.log" 2>&1
rc=$?
printf '%s\n' "$rc" > "$out/exit-code.txt"
printf '%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$out/finish-utc.txt"
git status --porcelain=v1 > "$out/source-after-status.txt"
git rev-parse HEAD > "$out/source-after-sha.txt"
git rev-parse HEAD^{tree} > "$out/source-after-tree.txt"
exit "$rc"
