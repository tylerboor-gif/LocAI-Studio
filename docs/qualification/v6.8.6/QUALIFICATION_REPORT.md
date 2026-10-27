> **SUPERSEDED FOR THE NEXT CANDIDATE (historical FAIL evidence, kept unchanged).** This qualification ran on `4c90cb2`. Corrective work is in `CORRECTIVE_REQUALIFICATION_HANDOFF.md` (source `1bdda6c`). The FAIL result and its receipts are not withdrawn.

# v6.8.6 — independent qualification report (Phase 2)

**Disposition: FAIL.**

The release grid ran to completion on the frozen round-5 source. Two release-blocking assertions failed deterministically (failed on the grid run and again on the unchanged single re-run). One of them is a new 6.8.6 regression. The ambient native simulation does not compile. Owner-Mac items were not re-judged here and remain pending. The build is not qualified.

## Verified identity (runbook step 1)

| Check | Result |
|---|---|
| `HEAD` (qualification head) | `348faa7d3e8288b20bc7846b6a489ec49890a139` |
| `HEAD^` = frozen source SHA | `b49b58ad2d00015518475563622cc12153643353` — matches |
| Frozen tree | `ed2900622dfeeb3d0b329db73e68c4686f74a5bb` — matches |
| `git diff --stat b49b58a HEAD` | only `HANDOFF.md`, `PROGRESS.md`, `SONNET_QUALIFICATION_RUNBOOK.md` — matches |
| Source fingerprint (`git ls-tree -r HEAD -- src tests scripts server migrations public …`, sha256) | `a0b1bcc4843c9d62200ac624d03ae8b806d338da0380c940a5c2838dc7e6ad44`, 1,330 blobs — matches HANDOFF.md |
| `git status --porcelain` before run | empty |

## Environment (runbook step 2)

- OS: Ubuntu 24.04.5 LTS (Linux 6.18.44-fc-v165, x86_64)
- Node v22.22.0; npm 10.9.4
- Install: `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` (the documented invocation; exit 0)
- Clone was shallow; `git fetch --unshallow origin main` was run (exit 0).
- Swift 6.2: archive SHA-256 `8e3d63a3…a41bc077` matches the record; `.sig` verified GOODSIG / VALIDSIG `52BB7E3DE28A71BE22EC05FFEF80A866B47A981F`; `swiftc --version` → `Swift version 6.2 (swift-6.2-RELEASE)`. `LOCAI_SWIFTC` was set for the simulations and the grid. No workaround was needed beyond the documented `npm ci` invocation.

## Commands (runbook step 3)

| Command | Exit | Duration | Tail of output |
|---|---|---|---|
| `node scripts/check-version.mjs` | 0 | <1 s | `check-version: 6.8.6 ✓` |
| `npm run typecheck` | 0 | 55 s | `tsc -b --pretty false` (no errors) |
| `npm run build` | 0 | 60 s | `✓ built in 4.32s` (INEFFECTIVE_DYNAMIC_IMPORT warnings only) |
| `node scripts/run-suites.mjs --release current --no-cache --report --report-dir <scratch>/grid/receipts` (`npm test` equivalent, uncached, per-suite receipts) | 1 | 1347 s (wall) | `EXECUTED 343 (PASS 341) · REUSED 0 · SKIPPED 0 · FAILED 2 · UNKNOWN 0 · NOT RUN 0` |

Known nondeterministic `tests/hub-execution/502-complete-job.tsx` (HX-502) was executed, not reused, and passed.

## Per-suite totals (grid)

| Suite | Files | Pass | Fail | Unknown | Skipped | Reused |
|---|---|---|---|---|---|---|
| hub-execution | 16 | 16 | 0 | 0 | 0 | 0 |
| planner-routing | 8 | 8 | 0 | 0 | 0 | 0 |
| provider-wire | 52 | 52 | 0 | 0 | 0 | 0 |
| model-discovery | 8 | 8 | 0 | 0 | 0 | 0 |
| exact-models | 5 | 5 | 0 | 0 | 0 | 0 |
| pricing | 8 | 8 | 0 | 0 | 0 | 0 |
| ui-honesty | 7 | 7 | 0 | 0 | 0 | 0 |
| surface-parity | 22 | 22 | 0 | 0 | 0 | 0 |
| storage-integrity | 16 | 14 | **2** | 0 | 0 | 0 |
| artifact-contracts | 12 | 12 | 0 | 0 | 0 | 0 |
| recovery-review | 8 | 8 | 0 | 0 | 0 | 0 |
| artifact-runtime | 9 | 9 | 0 | 0 | 0 | 0 |
| work-queue | 9 | 9 | 0 | 0 | 0 | 0 |
| mounted-ui | 86 | 86 | 0 | 0 | 0 | 0 |
| benchmark-canaries | 6 | 6 | 0 | 0 | 0 | 0 |
| live-session | 52 | 52 | 0 | 0 | 0 | 0 |
| bench-integrity | 19 | 19 | 0 | 0 | 0 | 0 |
| **Total** | **343** | **341** | **2** | **0** | **0** | **0** |

All nine focused v6.8.6 files passed: `v686-shortcuts`, `v686-shortcuts-boundary`, `v686-cloud-lanes`, `v686-deliberating` (mounted-ui), `v686-owner-shortcuts`, `v686-mic`, `v686-iphone-senses`, `v686-macos27-readiness`, `v686-closeout`.

## Failure register (runbook step 4)

Each failure was re-run once, unchanged, with `node scripts/run-suites.mjs --suite storage-integrity <stem>`. Both failed the same way again: **deterministic**.

| # | Suite · file | Test | Run 1 (grid) | Re-run | Classification |
|---|---|---|---|---|---|
| F1 | storage-integrity · `tests/storage-integrity/governor-evidence-integrity.tsx` | `v681.gov.no_production_authority` | FAIL | FAIL | Deterministic. Production code must not import Governor modules. Actual: `src/utils/tai/brains/appleBrain.ts → ../../governor/apple`; expected `[]`. The import was added in `7cfa519` (v6.8.6 Gate G), so this is a **new 6.8.6 regression**. |
| F2 | storage-integrity · `tests/storage-integrity/tai-model-config.ts` | `v6852.c2.cards_and_gemini_activity_fields_are_exact` | FAIL | FAIL | Deterministic. The expected model-card list omits `macgpt`; actual is `['apple-intelligence','qwen','qwen-apple','macgpt','xai-realtime','gemini-live-free','gemini-live-paid']`. The `macgpt` card is new in 6.8.6 and the 6.8.5.2 contract was not updated. |

Both failures are in release-blocking permanent suites. Per the instructions, nothing was changed to address them. Receipts: `docs/qualification/v6.8.6/evidence/rerun/`.

## Native Swift simulations (runbook step 6)

Run with `LOCAI_SWIFTC` set to the verified Swift 6.2 toolchain.

| Simulation | Result |
|---|---|
| `npm run tai:shortcuts-sim` | exit 0 — A1–A22 correct |
| `npm run tai:voice-input-sim` | exit 0 — E1–E15 correct |
| `npm run tai:screen-geometry-sim` | exit 0 — G1–G5 correct |
| `npm run tai:bargein-sim` | exit 0 — correct |
| `npm run tai:ambient-sim` | **exit 1 — FAIL (Swift compile)** |

**F3 (ambient simulation, not a grid file):** `tests/support/voice-ambient/scenarios.swift` defines `enum Step { partial, final, music, wait, speaking }`. Scenarios E15 and E16 use `.playbackStart`, `.playbackEnd(_)`, `.replyEnd`, `.echo(_)` and `.reset`, which the enum does not define. Introduced by `1dff606` (2026-10-25), before the 6.8.6 work. The grid's `live-session/tai-ambient.ts` passed (exit 0 in the grid), so the grid does not cover this sim's compile path. Not fixed, per the hard rules.

## Lint (runbook step 5, information only)

`npm run lint`: **273 errors, 204 warnings** (477 problems). The #56 baseline was 272 errors, 204 warnings. **Flag: +1 error over baseline.** I did not attribute the extra error; many of the reported errors are in files changed since the 6.8.5.4 baseline (for example `src/components/TaiAppHost.tsx`, `src/components/tai/TaiCompanion.tsx`).

## Owner-Mac evidence (runbook step 7)

Cited, not re-judged:
- `docs/build-contract/v6.8.6/smoke/round-1-3936eec.json`, `round-2-ff91508.json`, `round-3-2b11237.json`, `round-3-senses-crash.txt`, `round-4-5a6f1ca-summary.md` — present.
- Owner-verified per the builder's records: iPhone Mirroring (`25b203c`), default-route iPhone microphone (round 4).
- **OWNER-MAC PENDING:** the explicit (non-default) iPhone microphone route (round 5), and every item in `docs/build-contract/v6.8.6/OWNER_MAC_SMOKE.md`. Not simulated as passes.
- The macOS 27 `#if LOCAI_SDK_27` path cannot compile on Linux or macOS 26.5.2; **UNKNOWN** here.

## Claim-matrix cross-check

Each claim in `docs/build-contract/v6.8.6/CLAIM_MATRIX.md`:

| Claim | Test evidence (grid / sim) | Owner-Mac status |
|---|---|---|
| `v686.shortcuts_runner` | `v686-shortcuts.ts` PASS; sim A1–A22 PASS | Checks 2, 5, 6, 14 PASS (rounds 1–2) |
| `v686.apple_cloud_lane` | `v686-shortcuts.ts`, `v686-cloud-lanes.ts` PASS | Check 3 PASS (round 2) |
| `v686.macgpt_selected` | `v686-cloud-lanes.ts` PASS; **but `tai-model-config.ts` F2 FAIL** on the card list | Check 4 PASS (round 2) |
| `v686.cloud_lanes` | `v686-cloud-lanes.ts` PASS | Check 7 PASS (round 3) |
| `v686.cloud_triggers` | `v686-cloud-lanes.ts` PASS | OWNER_MAC_SMOKE 1, 3 — pending |
| `v686.cloud_receipts` | `v686-cloud-lanes.ts` PASS | Check 7 PASS (round 3) |
| `v686.cloud_data_policy` | `v686-cloud-lanes.ts` PASS | fixture only |
| `v686.cloud_fallback` | `v686-cloud-lanes.ts` PASS | Check 5 PASS |
| `v686.cloud_speech` | `v686-cloud-lanes.ts` PASS | OWNER_MAC_SMOKE 1 — pending |
| `v686.deliberating_state` | `v686-deliberating.tsx` PASS | Check 8 owner PASS (round 2) |
| `v686.hot_mic_precedence` | `v686-deliberating.tsx` PASS | Check 8 owner PASS (round 2) |
| `v686.spoken_bridge` | `v686-deliberating.tsx` PASS | OWNER_MAC_SMOKE 1 — pending |
| `v686.owner_shortcuts` | `v686-owner-shortcuts.ts` PASS | OWNER_MAC_SMOKE 4 — pending |
| `v686.shortcut_approval` | `v686-owner-shortcuts.ts`, `v686-shortcuts.ts` PASS | OWNER_MAC_SMOKE 4 — pending |
| `v686.shortcut_recipes` | `v686-owner-shortcuts.ts` PASS | OWNER_MAC_SMOKE 5 — pending |
| `v686.synced_shortcuts` | `v686-owner-shortcuts.ts` PASS | fixture only |
| `v686.tai_only_boundary` | `v686-shortcuts-boundary.ts` PASS | source-static |
| `v686.mic_picker` | `v686-mic.ts` PASS; sim E1–E15 PASS | Default route: owner PASS (round 4). **Explicit route: OWNER-MAC PENDING** |
| `v686.echo_test` | `v686-mic.ts` PASS | Check 10 PASS (round 1) |
| `v686.iphone_senses` | `v686-iphone-senses.ts` PASS | Check 11 owner PASS; OWNER_MAC_SMOKE 6 — pending |
| `v686.iphone_mirroring` | `v686-iphone-senses.ts` PASS; sim G1–G5 PASS | Owner PASS on `25b203c` |
| `v686.macos27_readiness` | `v686-macos27-readiness.ts` PASS; **`governor-evidence-integrity.tsx` F1 FAIL** touches `appleBrain.ts` (added by Gate G) | Checks 1, 13 PASS. LOCAI_SDK_27 compile: UNKNOWN |
| `v686.closeout` | `v686-closeout.ts` PASS | — |

## Disposition

**FAIL.** Reasons, stated plainly:

1. F1 and F2: two deterministic failures in release-blocking permanent suites (`storage-integrity`). F1 is a new 6.8.6 regression (`appleBrain.ts` imports Governor code, which the Governor boundary forbids). F2 is a 6.8.6 model-card change that the existing contract does not expect.
2. F3: the ambient native simulation does not compile (pre-existing defect from `1dff606`; not in the grid).
3. Lint is +1 error over the #56 baseline.

Not qualified. The owner-Mac pending items are unresolved. No merge, tag, release or paid provider call was made.
