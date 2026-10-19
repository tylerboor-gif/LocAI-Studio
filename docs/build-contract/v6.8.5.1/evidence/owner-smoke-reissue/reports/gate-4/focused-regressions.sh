#!/bin/bash
set -u
OUT=/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/gate-4
run() {
 local group="$1"
 shift
 node scripts/run-suites.mjs --suite "$group" "$@" --full --no-cache --timeout 300 --report-dir "$OUT/preserved-$group" > "$OUT/preserved-$group.console.log" 2>&1
 local rc=$?
 printf '%s\n' "$rc" > "$OUT/preserved-$group.exit-code.txt"
 return "$rc"
}
run live-session tai-native-broker.ts tai-native-launcher.ts tai-senses.ts tai-qwen-vision.ts v684-qwen-conversation.ts tai-apple-brain.ts tai-spotlight-conductor.ts || exit $?
run storage-integrity v684-tai-transcripts.ts tai-session-evidence.ts tai-appearance-store.ts || exit $?
run mounted-ui tai-companion.tsx tai-stabilization.tsx tai-tuning-workspace.tsx tai-appearance-save.tsx tai-retrieval-approvals.tsx app-root.tsx || exit $?
run provider-wire roundtable-seat-receipts.ts roundtable-tool-call-isolation.ts canonical-cost-authority.ts || exit $?
