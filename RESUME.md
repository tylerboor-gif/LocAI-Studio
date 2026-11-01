# v6.8.6.2 — resume

**v6.8.6.2 QUALIFICATION IN PROGRESS / NOT RELEASED · Track M Gate S Round 3 · OWNER SMOKE ROUND 3 PENDING.**

1. Check out `claude/charming-lamport-pm1y90` (logical `feat/v6.8.6.2-capability-contract`). The development baseline is `fd4606cb3467e008a59b5f21d89c79712e9e57e5` (v6.8.6.1 `main` + Track I).
2. Read [PROGRESS.md](docs/build-contract/v6.8.6.2/PROGRESS.md) first: it names the current gate and the exact next step.
3. Toolchain: Swift 6.2 release, pinned and verified as in `docs/build-contract/v6.8.6/GATE_0_INVENTORY.md` (`export LOCAI_SWIFTC=…/usr/bin/swiftc`); dependencies via `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` (never `--ignore-scripts`); `git fetch --unshallow` before the handoff tests.
4. At every gate end: `node scripts/preflight.mjs` must be green; then commit and push.
5. Do not run the full grid, release suites, `npm test` or paid calls. Now STOPPED for the owner's Gate S Round 3 results (the final, owner-authorized corrective round); then Gate H only on the owner's acceptance, and STOP again there.
