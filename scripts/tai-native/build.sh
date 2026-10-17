#!/usr/bin/env bash
# LocAI v6.8.5 — build LocAI Voice.app and LocAI Senses.app on the owner's Mac (Command Line Tools, no Xcode).
# Usage: bash scripts/tai-native/build.sh [--force] [voice|senses]
# The work is in build.mjs (testable without a Mac); this wrapper keeps the documented entry point.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
exec node "$here/build.mjs" "$@"
