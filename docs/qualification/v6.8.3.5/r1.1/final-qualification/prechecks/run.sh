#!/usr/bin/env bash
set +e
cd /workspace/LocAI-v634-corrective || exit 98
out=/tmp/locai-v635-r11-recovery/prechecks-final
git status --porcelain=v1 > "$out/source-before.txt"
node scripts/check-version.mjs > "$out/version.log" 2>&1
rc=$?
printf '%s\n' "$rc" > "$out/version.exit"
if [ "$rc" -ne 0 ]; then exit "$rc"; fi
npm run typecheck > "$out/typecheck.log" 2>&1
rc=$?
printf '%s\n' "$rc" > "$out/typecheck.exit"
if [ "$rc" -ne 0 ]; then exit "$rc"; fi
npm run build > "$out/build.log" 2>&1
rc=$?
printf '%s\n' "$rc" > "$out/build.exit"
exit "$rc"
