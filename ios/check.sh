#!/bin/bash
# Her rules on this machine, held to LocAI's own and tried on a pretend Mac: ios/check.sh
set -euo pipefail
cd "$(dirname "$0")/.."; T=$(mktemp -d); trap 'kill $P 2>/dev/null || true; rm -rf "$T"' EXIT
node ios/harness/golden.mjs "$T/golden.json"
if [ -f "${LOCAI_ROOT:-.}/src/pocket/firstLight.ts" ]; then node ios/harness/film-golden.mjs "$T/film.json"; export TIA_FILM="$T/film.json"; fi
node ios/harness/home.mjs "$T/golden.json" 8941 > "$T/home.log" 2>&1 & P=$!
for _ in $(seq 40); do grep -q control "$T/home.log" && break; sleep 0.25; done; cat "$T/home.log"
[ -z "${TIA_PICTURES:-}" ] || mkdir -p "$TIA_PICTURES"
TIA_GOLDEN="$T/golden.json" TIA_HARNESS=http://127.0.0.1:8941 NO_PROXY=127.0.0.1 no_proxy=127.0.0.1 ${SWIFT:-swift} test --package-path ios/TIAKit "$@"
