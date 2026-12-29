#!/bin/bash
# Builds the app, and tries it in an iPhone simulator against the pretend Mac: ios/ci-app.sh <folder for logs and pictures>
set -euo pipefail
OUT=${1:?where to put the logs and pictures}; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd); cd "$(dirname "$0")/.."; P=; B=
trap 'kill $P $B 2>/dev/null || true' EXIT
SIM=$(xcrun simctl list devices available -j | node -e '
  const d = Object.entries(JSON.parse(require("fs").readFileSync(0)).devices).filter(([k]) => /iOS-2[6-9]/.test(k)).sort(([a], [b]) => b.localeCompare(a, "en", { numeric: true })).flatMap(([, v]) => v);
  const x = d.find(x => / Pro Max$/.test(x.name)) ?? d.find(x => /^iPhone/.test(x.name)); if (!x) { console.error("There is no iPhone simulator here."); process.exit(1); } console.error(`On ${x.name}`); console.log(x.udid);')
X=(-project ios/TIA.xcodeproj -scheme TIA -destination "id=$SIM" -derivedDataPath "$OUT/../dd" -skipPackagePluginValidation COMPILER_INDEX_STORE_ENABLE=NO)
if ! xcodebuild build-for-testing "${X[@]}" > "$OUT/build.txt" 2>&1; then grep -E "error:|BUILD FAILED" "$OUT/build.txt" | grep -v swiftmacro | sort -u | head -90; grep swiftmacro "$OUT/build.txt" | grep error: | sort -u | head -8; exit 1; fi
xcrun simctl bootstatus "$SIM" -b > "$OUT/boot.txt" 2>&1 & B=$!
echo "Built in ${SECONDS} s. Warnings: $(grep -cE 'ios/.*warning:' "$OUT/build.txt" || true)"
node ios/harness/golden.mjs "$OUT/../golden.json"; node ios/harness/home.mjs "$OUT/../golden.json" 8931 > "$OUT/home.txt" 2>&1 & P=$!
wait $B || true; B=
for _ in $(seq 60); do grep -q control "$OUT/home.txt" && break; sleep 0.25; done; grep -q control "$OUT/home.txt" || { cat "$OUT/home.txt"; echo "The pretend Mac did not start."; exit 1; }
xcrun simctl status_bar "$SIM" override --time 9:41 --batteryState charged --batteryLevel 100 || true
xcrun simctl spawn "$SIM" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true || true
rm -rf "$OUT/../r.xcresult"; code=0; TEST_RUNNER_TIA_HARNESS=http://127.0.0.1:8931 xcodebuild test-without-building "${X[@]}" -resultBundlePath "$OUT/../r.xcresult" > "$OUT/test.txt" 2>&1 || code=$?
grep -E "error:|Test Case .*(passed|failed)|TEST .*(SUCCEEDED|FAILED)" "$OUT/test.txt" | sort -u | head -60 || true
echo "How fast it opens here (a debug build in a simulator, on the same machine as the pretend Mac):"
xcrun simctl spawn "$SIM" log show --last 15m --style compact --predicate 'subsystem == "tia.opened"' 2>/dev/null | grep -oE "(screen|home) [0-9]+ ms" | tee "$OUT/opened.txt" || true
xcrun xcresulttool export attachments --path "$OUT/../r.xcresult" --output-path "$OUT/../raw" > /dev/null || true
node -e '
  const fs = require("fs"), [raw, out] = process.argv.slice(1); if (!fs.existsSync(`${raw}/manifest.json`)) process.exit(0); fs.mkdirSync(out, { recursive: true });
  for (const t of JSON.parse(fs.readFileSync(`${raw}/manifest.json`))) for (const a of t.attachments ?? []) { const n = String(a.suggestedHumanReadableName ?? a.exportedFileName).replace(/_\d+_[0-9A-F-]{36}(?=\.)/, "").replace(/[^\w.-]/g, "-"); fs.copyFileSync(`${raw}/${a.exportedFileName}`, `${out}/${n}`); }' "$OUT/../raw" "$OUT/pictures" || true
ls "$OUT/pictures" 2>/dev/null || true
# With TIA_PRINT the pictures also stand in the log, small: for a reader that cannot fetch the artifacts. They show the pretend Mac's made-up data.
if [ -n "${TIA_PRINT:-}" ]; then for f in "$OUT"/pictures/*.png; do [ -f "$f" ] || continue; sips -s format jpeg -s formatOptions 60 --resampleWidth 620 "$f" --out "$OUT/../small.jpg" > /dev/null 2>&1 && echo "PICTURE $(basename "$f" .png) $(base64 -i "$OUT/../small.jpg" | tr -d '\n')"; done; fi
exit $code
