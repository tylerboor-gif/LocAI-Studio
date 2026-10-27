# v6.8.6 — Phase 2 qualification runbook (Claude Sonnet, separate session)

> **Round 5:** qualify the round-5 freeze recorded in HANDOFF.md, from the start. The earlier Gate H freeze `25b203c` is withdrawn.

**Role: run, observe, record. Sonnet fixes nothing.** This follows the build plan's §14; frozen identity is in [HANDOFF.md § Frozen identity](HANDOFF.md#frozen-identity).

## Hard rules (§14.1)

- Do **not** edit product source, tests, test assertions, fixtures, suite manifests, configuration or dependencies.
- The only files Sonnet may create or change are under `docs/qualification/v6.8.6/`. That includes `FINAL_QUALIFICATION.md`, which the builder left as a placeholder ("QUALIFICATION IN PROGRESS: not started") so the permanent handoff contracts can read the lifecycle.
- Do not skip, disable, retry-until-green or reorder tests to get a pass.
- No workarounds, except environment workarounds already documented in earlier qualification reports. The one known: the invocation-scoped proxy install recovery for the Linux ONNX native binding (`docs/qualification/v6.8.5.3/gate-f/QUALIFICATION-REPORT.md`, line 84). Record any such workaround verbatim, next to the failed attempt.
- No paid provider calls, no merge, no tag, no release, no push to `main`.
- Record anything ambiguous as **UNKNOWN**, with the reason. Do not guess.

## Steps (§14.2)

1. **Identity.**
   - `git fetch origin claude/inspiring-goodall-ph6z3n && git checkout claude/inspiring-goodall-ph6z3n` (logical name `feat/v6.8.6-apple-cloud-shortcuts`).
   - `git rev-parse HEAD` must equal the qualification head the builder reported, the commit right after the freeze.
   - `git rev-parse HEAD^` must equal the frozen source SHA `b49b58ad2d00015518475563622cc12153643353`.
   - `git diff --stat b49b58a HEAD` must list only `docs/build-contract/v6.8.6/HANDOFF.md`, `docs/build-contract/v6.8.6/PROGRESS.md` and this runbook.
   - Recompute the source fingerprint (command in HANDOFF.md) and compare it with the value in HANDOFF.md.
   - If any of these differ: STOP and record the mismatch.
2. **Environment.**
   - `git status --porcelain` must be empty.
   - Record `node --version`, `npm --version` and the OS.
   - Install with `npm ci`. In the claude.ai cloud container the builder used `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci`; record what you used.
   - The gallery contract needs full history: `git fetch --unshallow origin main` if the clone is shallow (an environment step).
3. **Run.** For each command record the command, exit code, duration and the tail of its output:
   - `node scripts/check-version.mjs` → expect `check-version: 6.8.6 ✓`
   - `npm run typecheck`
   - `npm run build`
   - `npm test`: the release grid (`run-suites.mjs --release current`, i.e. the 6.8.6 manifest). Run it uncached, with per-suite receipts. All 17 permanent suites are release-blocking.
4. **Failures.** For each failing test, record the suite, file, test name, exact error and output excerpt. Re-run that file once, unchanged (`node scripts/run-suites.mjs --suite <suite> <file stem>`). It is **deterministic** if it fails twice, **intermittent** if it fails once. Change nothing.
5. **Lint.** Run `npm run lint` as information only. The #56 baseline is a known FAIL, last inventory 272 errors and 204 warnings; report both counts and flag only a rise.
6. **Native Swift simulations.**
   - Install the official Swift 6.2 toolchain following `GATE_0_INVENTORY.md` § Swift toolchain: the archive SHA-256 and GPG signature check (fingerprint `52BB7E3DE28A71BE22EC05FFEF80A866B47A981F`), then `export LOCAI_SWIFTC=<toolchain>/usr/bin/swiftc`.
   - Run `npm run tai:shortcuts-sim`, `npm run tai:voice-input-sim`, `npm run tai:screen-geometry-sim`, `npm run tai:bargein-sim` and `npm run tai:ambient-sim`.
   - Several grid files also compile these sims when `LOCAI_SWIFTC` is set (otherwise they print `NOT RUN`). Run the grid with it set, and say so.
   - If the toolchain can't be obtained, record the sims as **BLOCKED (environment)**.
7. **Mac-only items.**
   - Cite the committed Gate S results as owner-Mac evidence; do not re-judge them: `docs/build-contract/v6.8.6/smoke/round-1-3936eec.json`, `round-2-ff91508.json`, `round-3-2b11237.json`, `round-3-senses-crash.txt` and `round-4-5a6f1ca-summary.md`.
   - Also cite the round-4 summary `smoke/round-4-5a6f1ca-summary.md`. iPhone Mirroring and the default-route iPhone microphone are owner-verified.
   - Record as **OWNER-MAC PENDING** the explicit iPhone microphone route (round 5) and every item in `OWNER_MAC_SMOKE.md`, unless the owner has reported them. Never simulate them as passes.

## The 6.8.6 suite manifest

`src/utils/bench/suites.ts` → `RELEASE_MANIFESTS` → version `6.8.6`:

- **releaseBlocking:** all 17 `PERMANENT_SUITES`.
- **newRegressions** (the nine focused v6.8.6 files):
  - `tests/live-session/v686-shortcuts.ts`
  - `tests/live-session/v686-shortcuts-boundary.ts`
  - `tests/live-session/v686-cloud-lanes.ts`
  - `tests/mounted-ui/v686-deliberating.tsx`
  - `tests/live-session/v686-owner-shortcuts.ts`
  - `tests/live-session/v686-mic.ts`
  - `tests/live-session/v686-iphone-senses.ts`
  - `tests/live-session/v686-macos27-readiness.ts`
  - `tests/live-session/v686-closeout.ts`

Known nondeterministic: `KNOWN_NONDETERMINISTIC` in `suites.ts` (HX-502), always executed and never reused. The builder also saw `tests/live-session/tai-ambient.ts` fail once under concurrent compile load in Phase 1 and pass alone (PROGRESS, Environment observations); classify it by step 4 if it fails.

## Deliverable (§14.3)

Write `docs/qualification/v6.8.6/QUALIFICATION_REPORT.md` with:
- the verified SHA;
- the environment;
- per-suite totals (executed / passed / failed / unknown / skipped / reused, where reused must be 0);
- the failure register;
- the claim-matrix cross-check: each claim in `CLAIM_MATRIX.md` → test evidence, fixture-only, or owner-pending;
- a final disposition of **PASS**, **FAIL** or **BLOCKED**, stated plainly.

Update `docs/qualification/v6.8.6/FINAL_QUALIFICATION.md` to the same disposition. Commit only `docs/qualification/v6.8.6/` files, push to the same branch, report the SHA and stop.
