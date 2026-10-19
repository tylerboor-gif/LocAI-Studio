#!/bin/bash
set -u
OUT=/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/gate-4/frozen
run() {
 local name="$1"
 shift
 "$@" > "$OUT/$name.console.log" 2>&1
 local rc=$?
 printf '%s\n' "$rc" > "$OUT/$name.exit-code.txt"
 return "$rc"
}
git rev-parse HEAD HEAD^{tree} > "$OUT/source.txt"
git status --porcelain=v1 > "$OUT/clean-before.txt"
run mounted node scripts/run-suites.mjs --suite mounted-ui tai-companion.tsx tai-vision-evidence.tsx --full --no-cache --timeout 300 --report-dir "$OUT/mounted" || exit $?
run authority node scripts/run-suites.mjs --suite bench-integrity v6842-engineering-handoff.ts --full --no-cache --timeout 300 --report-dir "$OUT/authority" || exit $?
run version npm run check:version || exit $?
run typecheck npm run typecheck || exit $?
run build npm run build || exit $?
git status --porcelain=v1 > "$OUT/clean-after.txt"
