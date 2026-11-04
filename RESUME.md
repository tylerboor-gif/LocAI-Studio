# v6.8.6.3 — resume

**v6.8.6.3 QUALIFICATION IN PROGRESS / NOT RELEASED (NOT QUALIFIED; builder phase, staged) · Stage 1 carried forward with documented exceptions · Stage 2 owner-accepted as a development baseline with exceptions (Nov 4: D.5 fixed in F0; D.10 persistent private Serve kept) · Stage 3 (F0, F, G, U) candidate pushed · owner final smoke PENDING ([STAGE3_HANDOFF.md](docs/build-contract/v6.8.6.3/STAGE3_HANDOFF.md)) · Gate H not authorized.**

1. Check out `claude/elegant-bell-w7ohxz` (logical `feat/v6.8.6.3-reach`). The development baseline is `d7af9b9da1c6afc23cc87af0cd10392aa0e9401a` (v6.8.6.2 `main`, owner-accepted with exceptions).
2. Read [PROGRESS.md](docs/build-contract/v6.8.6.3/PROGRESS.md) first. It names the current gate and the exact next step.
3. Toolchain: Swift 6.2 release, pinned and GPG-verified as in `docs/build-contract/v6.8.6/GATE_0_INVENTORY.md` (`export LOCAI_SWIFTC=…/usr/bin/swiftc`). Install dependencies with `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` (never `--ignore-scripts`). Run `git fetch --unshallow` before the handoff tests.
4. At the end of every gate, `node scripts/preflight.mjs` must be green; then commit and push.
5. Stages end at owner smoke stops. Do not run the full grid, release suites, `npm test` or paid calls from a builder session.
