#!/usr/bin/env bash
# Build the TAI speech helper on the owner's Mac (macOS 26+, Xcode 26 / Swift 6.3 toolchain).
# Output: .locai/bin/tai-speech-helper (git-ignored). Ad-hoc signed; Info.plist embedded so macOS shows
# the microphone purpose string. When started from Terminal, macOS attributes microphone access to the
# terminal app (the "responsible process"); that is the same path the owner's preflight proved.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
out="$root/.locai/bin"; mkdir -p "$out"
# v6.8.3.1 A-04: `build.sh --swift6-check` typechecks under Swift 6 language mode and prints every warning/error
# WITHOUT replacing the cached helper binary (owner Mac only; reports, never claims).
if [ "${1:-}" = "--swift6-check" ]; then
  swiftc -typecheck -swift-version 6 -Xfrontend -warn-concurrency "$here/TaiSpeechHelper.swift" && echo "Swift 6 typecheck: no errors (see warnings above, if any)"; exit $?
fi
swiftc -O -swift-version 5 -o "$out/tai-speech-helper" \
  -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker "$here/Info.plist" \
  "$here/TaiSpeechHelper.swift"
codesign --force --sign - --identifier local.locai.tai-speech-helper "$out/tai-speech-helper"
# Freshness stamp: the launcher rebuilds only when these sources change (never on ordinary launches).
cat "$here/TaiSpeechHelper.swift" "$here/Info.plist" "$here/build.sh" | shasum -a 256 | cut -d' ' -f1 > "$out/tai-speech-helper.source-sha256"
echo "built $out/tai-speech-helper"
[ "${1:-}" = "--no-smoke" ] && exit 0
# Smoke: the helper answers hello and exits on shutdown (no microphone is opened by hello).
printf '{"cmd":"hello"}\n{"cmd":"shutdown"}\n' | "$out/tai-speech-helper"
