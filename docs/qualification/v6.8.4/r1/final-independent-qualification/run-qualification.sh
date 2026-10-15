#!/usr/bin/env bash
set +e
out=/tmp/locai-v684-r1-final-qualification
checkout="$out/checkout"
cd "$checkout" || exit 98
date -u '+%Y-%m-%dT%H:%M:%S.%NZ' > "$out/started-at.txt"
printf '%s\n' 'LOCAI_QUALIFICATION_ARTIFACT_DIR=/tmp/locai-v684-r1-final-qualification/generated-artifacts node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/locai-v684-r1-final-qualification/grid' > "$out/command.txt"
git rev-parse HEAD > "$out/run-source-commit.txt"
git rev-parse 'HEAD^{tree}' > "$out/run-source-tree.txt"
git status --porcelain=v1 > "$out/status-before-run.txt"
export LOCAI_QUALIFICATION_ARTIFACT_DIR="$out/generated-artifacts"
node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir "$out/grid" > "$out/console.log" 2>&1
rc=$?
printf '%s\n' "$rc" > "$out/exit-code.txt.tmp"
mv "$out/exit-code.txt.tmp" "$out/exit-code.txt"
date -u '+%Y-%m-%dT%H:%M:%S.%NZ' > "$out/finished-at.txt"
git status --porcelain=v1 > "$out/status-after-run.txt"
printf 'exit=%s\nsource=%s\ntree=%s\nfinished=' "$rc" "$(cat "$out/run-source-commit.txt")" "$(cat "$out/run-source-tree.txt")" > "$out/completion-receipt.txt"
cat "$out/finished-at.txt" >> "$out/completion-receipt.txt"
exit "$rc"
