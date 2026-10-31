# v6.8.6.1 — Phase 2 qualifier runbook (separate session, lower-tier model)

**Role: run, observe, record. The qualifier fixes nothing.** Plan §14. The frozen identity is in [HANDOFF.md § Frozen identity](HANDOFF.md#frozen-identity).

## Hard rules

- Edit nothing outside `docs/qualification/v6.8.6.1/`. The builder left `FINAL_QUALIFICATION.md` there as a placeholder ("QUALIFICATION IN PROGRESS: not started") for the permanent handoff contracts.
- No changes to tests, assertions, fixtures, manifests, configuration or dependencies. No skipping, disabling, retry-until-green or reordering.
- No workarounds except environment ones already documented in earlier qualification reports. The known one: the invocation-scoped proxy install recovery for the Linux ONNX native binding (`docs/qualification/v6.8.5.3/gate-f/QUALIFICATION-REPORT.md`, line 84). Record any such workaround verbatim, next to the failed attempt.
- No paid provider calls, merge, tag, release or push to `main`.
- Anything ambiguous is **UNKNOWN**, with the reason. NOT RUN is FAIL. Environment-blocked suites are BLOCKED, never PASS.

## Steps

1. **Identity.**
   - `git fetch origin claude/nifty-cerf-p7z76x && git checkout claude/nifty-cerf-p7z76x` (logical `feat/v6.8.6.1-scribe-voice`).
   - `git rev-parse HEAD^` must equal the frozen source SHA in HANDOFF.md.
   - `git diff --stat HEAD^ HEAD` must list only `docs/build-contract/v6.8.6.1/HANDOFF.md`.
   - Recompute the source fingerprint (command in HANDOFF.md) and compare it with the recorded value.
   - Any mismatch: STOP and record it.
2. **Environment.**
   - `git status --porcelain` must be empty.
   - Record `node --version`, `npm --version` and the OS.
   - Run `npm ci`. In the claude.ai cloud container the builder used `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci`; record what you used.
   - If the clone is shallow, run `git fetch --unshallow origin main` (the gallery contract needs full history).
3. **Swift 6.2.**
   - Install the official `swift-6.2-RELEASE` toolchain as in `docs/build-contract/v6.8.6.1/GATE_0_INVENTORY.md` § Swift toolchain (archive SHA-256 plus GPG fingerprint `52BB7E3DE28A71BE22EC05FFEF80A866B47A981F`).
   - `export LOCAI_SWIFTC=<toolchain>/usr/bin/swiftc` for the rest of the run. Several grid files compile the native sims and print `NOT RUN` without it.
   - If the toolchain can't be obtained, the sims are **BLOCKED (environment)**.
4. **Run.** For each command record the command, exit code, duration and the output tail:
   1. `node scripts/check-version.mjs` → `check-version: 6.8.6.1 ✓`
   2. `npm run typecheck`
   3. `npm run build`
   4. `node scripts/run-suites.mjs --release current --no-cache --report`: the 6.8.6.1 manifest, all 17 permanent suites release-blocking, uncached, per-suite receipts. Record the wall time per suite (it feeds `QUALIFICATION_SPEED_OPTIONS.md`).
   5. The native sims: `npm run tai:scribe-sim`, `tai:playback-sim`, `tai:bargein-sim`, `tai:ambient-sim`, `tai:shortcuts-sim`, `tai:voice-input-sim` and `tai:screen-geometry-sim`.
5. **Failures.** For each failing test, record the suite, file, test name, exact error and an output excerpt. Re-run that file once, unchanged (`node scripts/run-suites.mjs --suite <suite> <file stem>`). It is deterministic if it fails twice, intermittent if once.
6. **Lint (information only).** Run `npm run lint`.
   - The #56 baseline, measured at `9b9152c`, is 273 errors and 204 warnings.
   - The builder measured 279 errors and 205 warnings at the freeze (PROGRESS D-32). Report your count and flag any rise beyond that.
7. **Mac-only items.** Cite the committed Gate S evidence without re-judging it:
   - `docs/build-contract/v6.8.6.1/smoke/round-1-060924d.json`
   - `docs/build-contract/v6.8.6.1/smoke/round-2-6ee1cd5.json`
   - `docs/build-contract/v6.8.6.1/smoke/round-3-2fe8dc7-minutes.md`
   - `SMOKE_ROUND2.md`, which covers all three rounds and the owner's acceptance.
   - Record every item in `OWNER_MAC_SMOKE.md` as **OWNER-MAC PENDING** unless the owner has reported it.

## The 6.8.6.1 manifest

In `src/utils/bench/suites.ts`, the `RELEASE_MANIFESTS` entry for version `6.8.6.1`:

- **releaseBlocking:** all 17 `PERMANENT_SUITES`.
- **newRegressions:** 16 focused files:
  - `tests/live-session/v6861-scribe-capture.ts`
  - `tests/live-session/v6861-scribe-session.ts`
  - `tests/live-session/v6861-minutes-pipeline.ts`
  - `tests/live-session/v6861-minutes-delivery.ts`
  - `tests/mounted-ui/v6861-scribe-ui.tsx`
  - `tests/live-session/v6861-tts-host.ts`
  - `tests/live-session/v6861-tts-runtime.ts`
  - `tests/live-session/v6861-tts-discovery.ts`
  - `tests/live-session/v6861-tts-cache-resolution.ts`
  - `tests/live-session/v6861-tts-preview-path.ts`
  - `tests/live-session/v6861-tts-playback.ts`
  - `tests/live-session/v6861-managed-setup.ts`
  - `tests/live-session/v6861-dev-startup.ts`
  - `tests/mounted-ui/v6861-voice-engines.tsx`
  - `tests/mounted-ui/v6861-voice-studio.tsx`
  - `tests/live-session/v6861-closeout.ts`
- Known nondeterministic: `KNOWN_NONDETERMINISTIC` in `suites.ts`; always executed, never reused.

## Deliverable

Write `docs/qualification/v6.8.6.1/QUALIFICATION_REPORT.md` with:
- the SHA;
- the environment;
- per-suite totals (executed / passed / failed / unknown / skipped / reused, where reused must be 0) and wall times;
- the failure register;
- the claim-matrix cross-check (`CLAIM_MATRIX.md`: test evidence, fixture-only or owner-pending);
- a disposition of **PASS**, **FAIL** or **BLOCKED**.

Update `FINAL_QUALIFICATION.md` to the same disposition. Commit only `docs/qualification/v6.8.6.1/`, push to the same branch, report the SHA and STOP.
