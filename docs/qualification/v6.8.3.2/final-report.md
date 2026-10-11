# LocAI v6.8.3.2 — Gate E qualification checkpoint

**Disposition: CANDIDATE / BLOCKED. Gate E is incomplete. This is not RELEASE.** The single full-grid attempt was stopped at the first unexpected substantive regression, as the frozen plan requires. No retry was made.

## Frozen candidate and run identity

| Field | Value |
|---|---|
| Graded candidate commit | `d9c3d771aba1a5339dbdd75c206571bb15806260` |
| Candidate tree | Clean at run start (`dirty: false`) |
| Runner | `tqe-1` |
| Command | `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/v6832-final-grid` |
| Release manifest | 6.8.3.2; 17 blocking permanent suites; 11 manifest regressions |
| Environment | Node v24.19.0, Linux x64, esbuild 0.28.2, `TZ=America/Denver` |
| Runner start | 2026-10-11T18:39:24.679Z |
| Runner completion | Interrupted by the stop-on-failure instruction; summary `complete: false`, no finish timestamp or final runner wall time |
| Partial per-test time | 354,780 ms total as accumulated in the report; compile 37,809 ms, run 316,820 ms |

The source and docs-only candidate commit were clean and frozen before this run. No provider was called. No browser geometry or owner acceptance was performed.

The stable delivery checkpoint is tagged `v6.8.3.2-gateE-stopped`; it adds the stopped-run evidence and truthful docs only. No production source was changed after the graded commit.

## Observed results before stop

179 files executed: **178 PASS, 1 FAIL, 0 UNKNOWN**, with no reuse or skipped files among those executed. The runner was stopped during `mounted-ui`, immediately after the failure. The three later manifest suites (`benchmark-canaries`, `live-session`, `bench-integrity`) were not reached. Five remaining `mounted-ui` files were also not reached. These are omissions due to the stop, not passes.

| Suite reached | Executed | PASS | FAIL | Suite timing total |
|---|---:|---:|---:|---:|
| hub-execution | 15 | 15 | 0 | 83,834 ms |
| planner-routing | 7 | 7 | 0 | 4,631 ms |
| provider-wire | 44 | 44 | 0 | 57,871 ms |
| model-discovery | 5 | 5 | 0 | 1,740 ms |
| exact-models | 5 | 5 | 0 | 1,569 ms |
| pricing | 6 | 6 | 0 | 2,933 ms |
| ui-honesty | 7 | 7 | 0 | 5,037 ms |
| surface-parity | 20 | 20 | 0 | 78,448 ms |
| storage-integrity | 6 | 6 | 0 | 5,606 ms |
| artifact-contracts | 11 | 11 | 0 | 25,962 ms |
| recovery-review | 8 | 8 | 0 | 16,677 ms |
| artifact-runtime | 9 | 9 | 0 | 7,153 ms |
| work-queue | 3 | 3 | 0 | 1,418 ms |
| mounted-ui (partial) | 33 | 32 | 1 | 61,901 ms |

### Stop condition: GATEE-01

`tests/mounted-ui/draft-header-pill.tsx` failed its `reissue.p.draft_actions_in_pill` assertion. It expected a draft with a goal and default crew to be `ready`, but the observed state was `blocked` (`'blocked' !== 'ready'`). The root cause and relationship to this release have not been established. This is not recast as an environmental flake or a pass. Raw per-test log and timing row are preserved in `gate-e-stop/attempt-1/`.

The runner had just entered the next mounted UI file when stopped. The partial runner summary records `complete: false` and the current counts; it has no final `done.json`. The process exit from the instructed stop was 130.

## Required non-regression grid

The plan requires full release qualification across each row below. The partial run does not establish the grid as a whole. A few related cases did execute: the partial grid recorded PASS for `provider-wire/batch-lifecycle.ts`, `mounted-ui/batch-offer.tsx`, `mounted-ui/hub-batch-work.tsx` and `mounted-ui/economics-readouts.tsx`. That does not qualify provider-live execution, savings, browser geometry or owner acceptance.

| Required gate | Gate E result |
|---|---|
| HUB-P0 | INCOMPLETE — full manifest stopped before completion; GATEE-01 needs review. |
| RT-P0 | INCOMPLETE — full manifest stopped before completion. |
| PRICE-TRUTH | INCOMPLETE — full manifest stopped before completion. |
| LEDGER-PARITY | INCOMPLETE — full manifest stopped before completion. |
| CACHE-WIRE | INCOMPLETE — full manifest stopped before completion. |
| BATCH-LIFECYCLE | Related deterministic files listed above PASS in the partial run; full-grid qualification remains INCOMPLETE. Provider-live eligibility and discounts remain unverified. |
| EVIDENCE-PARITY | INCOMPLETE — full manifest stopped before completion. |
| TAI-LAYOUT | INCOMPLETE for owner/browser geometry; mounted tests executed before the stop are not pixel or owner evidence. |
| TQE-INTEGRITY | INCOMPLETE — `bench-integrity` suite was not reached. |
| INHERITED OPEN | HX-502 remains OPEN because the single run did not complete. C-01, C-06, C-07, D-01, LY-02, GEM-01c, paid Grok, Swift and owner-live items retain their documented open/pending states. |

## Pre-freeze checks

On the same source candidate before commit: `node scripts/check-version.mjs` passed at 6.8.3.2; package and both lockfile versions agreed; `npm run typecheck` passed; `npm run build` passed; `git diff --check` passed. The production build emitted existing dynamic-import and large-chunk warnings. Preflight targeted checks passed: `bench-integrity` 14/14 and updated `mounted-ui/app-root.tsx` 1/1. One earlier preflight run of the app-root test exposed missing inherited release-note wording; that documentation assertion was corrected before the candidate commit and the final targeted run passed.

## Owner and provider gates

Browser geometry, provider-live compatibility, paid cache/Batch calls and owner acceptance remain PENDING. No paid call was made. The owner procedure is `../../V6_8_3_2_OWNER_SMOKE.md`; no in-app Release Bench promotion was performed.

## Evidence files

`gate-e-stop/attempt-1/summary.json`, `timing.json`, `results.ndjson` and `logs/` preserve all attempted per-test records and the failure. Since execution stopped by instruction, this is a failure checkpoint rather than a completed 17-suite qualification report. The final deliverable remains CANDIDATE / BLOCKED until GATEE-01 is reviewed and the owner authorizes continuation.
