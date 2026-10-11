# v6.8.3.2 Gate B — checkpoint record (DEVELOPMENT ONLY — NOT QUALIFIED)

Disposition: **DEV CHECKPOINT**. Not a qualification, not a release. HX-502 is **OPEN** with a recorded increase in failure frequency (below).
Frozen authority: `LocAI_v6_8_3_2_SOURCE_ANNOTATED_EFFICIENCY_ECONOMICS_EVIDENCE_AND_TAI_STAGE_BUILD_PLAN_2026-10-11.md` (sha256 9a56c3f4…a844ae). Baseline: v6.8.3.1 ZIP (sha256 82047164…6d91447) → `c99de3e`.

## What Gate B delivers
- **B1 optimization-OFF reference.** `tests/support/economicsBattery.ts` runs the standard economic path (broker admission → wire → settlement → durable budget → trace → ledger projection, plus Roundtable/Hub estimators and exact pricing). Golden generated on the untouched baseline `c99de3e`: `tests/provider-wire/fixtures/economics-v6831-golden.json` (sha256 d1edb5af09de2ef563ec1247901d7cc6e14937a5c7592f18be60efd3b3fb1757), deterministic over two runs. `tests/provider-wire/economics-optimization-off.ts` asserts byte-identity (only the listed additive diagnostic keys stripped) under optimizer **off / advisory / apply / apply + optimizer forced to fail**, and an approved Hub job (worker → closing review) through production `runJob` identical across off / failing / advisory.
- **B2 pure, nonblocking `src/utils/executionEconomics.ts`.** Lane inventory (exact provider + API family + endpoint, per-strategy status with exact-model exceptions, explicit `unmapped` lane), quote comparison that always returns the standard price and never auto-queues interactive work, settlement waterfall. Owns no budget, dispatch, consent or ledger writes. Optimizer setting: `off | advisory (default) | apply`.
- **B3 additive receipt economics.** Broker attaches `usage.economics` after reservation/settlement facts, fail-open. `billingReceiptFields` no longer drops `cacheSavedUsd` / hit ratio; `combineBillingReceipts` counts each request once and recomputes hit ratio from tokens. No historical backfill. Malformed Batch rows return an explicit reason instead of NaN.
- **B4 readouts in existing surfaces.** Spend: one expandable Optimization line (recorded spend · derived comparable benefit · partly-unknown count · cache reads / write premium / mode delta · **provider-confirmed discount: none reported** · optimizer setting). Published Pricing expanded row: mode labels + legend ("Rate only = a published rate LocAI does not dispatch"), no buttons. Request Trace: per-request waterfall incl. provider-confirmed line.

## Vocabulary held
Rate-only ≠ dispatch support (`RATE_ONLY` never `dispatchable`). Derived comparable benefit ≠ provider-confirmed discount (the latter only when a provider reports it; none do today). Unknown ≠ $0. Status of every lane: `src/utils/executionEconomics.ts ECONOMIC_LANES`. No lane is `IMPLEMENTED_DETERMINISTIC` or `OBSERVED_PROVIDER_LIVE` yet (Gate C).

## Targeted impacted regressions (not a full grid)
Changed modules reach 193 of 205 test files transitively (broker and `billingReceipt.ts` sit under `App.tsx`/`hub.ts`). Executed: critical finance suites in full (provider-wire, pricing, hub-execution) + every test reached for a reason other than transitive `billingReceipt` reachability + plan §9 anchors (`targeted/executed-files.txt`). **99 reachable files were NOT run at this gate and are NOT claimed** (`targeted/reachable-not-run.txt`); they run in the single final grid.

| suite | executed | pass | fail | unknown |
|---|---|---|---|---|
| bench-integrity | 9 | 9 | 0 | 0 |
| hub-execution | 15 | 14 | 1 | 0 |
| live-session | 1 | 1 | 0 | 0 |
| mounted-ui | 13 | 13 | 0 | 0 |
| pricing | 6 | 6 | 0 | 0 |
| provider-wire | 42 | 42 | 0 | 0 |
| storage-integrity | 4 | 4 | 0 | 0 |
| surface-parity | 4 | 4 | 0 | 0 |
| ui-honesty | 2 | 2 | 0 | 0 |
| **total** | **96** | **95** | **1** | **0** |

Plus targeted: `tests/provider-wire/economics-optimization-off.ts` 6/6, `tests/mounted-ui/economics-readouts.tsx` 4/4, typecheck exit 0.

## HX-502 — OPEN (not weakened, not deleted, never reused)
`tests/hub-execution/502-complete-job.tsx` → `FAIL hub.complete_502-same`. Identical failure mode in every variant: the 502 retry completes and the artifact is produced; AC-counter step 9 (click Ask → fixed `wait 50 ms` → assert `#answer` = "Ready.") observes a different state ("Repair ceiling reached (0/0)", failureClass transport after verification fail).

File pass counts (isolated runs, same machine, 1 CPU):
| variant | pass / runs |
|---|---|
| baseline v6.8.3.1 `c99de3e` | 5/9 |
| Gate B tree (two batches) | 3/15 |
| Gate B minus settlement-economics call | 2/6 |
| economics computed, never attached | 0/6 |
| economics attached after durable reconcile | 3/6 |

Reading: failure frequency appears higher than baseline (Gate B variants ≈ 8/33 vs 5/9), but no variant isolates a cause; the never-attached variant did worst, which contradicts the payload-size hypothesis. Settlement compute ≈ 0.14 ms/request. Owner direction (2026-10-11): sampling stopped; one bounded instrumented investigation is permitted later to distinguish delayed successful recovery from missing/failed recovery; if the 50 ms fixed sleep is shown invalid, replace it with bounded condition-based waiting that preserves the functional requirement. No further statistical comparison without a falsifiable hypothesis.

## Gate A timing (clean, isolated clone of 81df0d8; 4 suites / 44 files; 1 CPU)
| run | wall |
|---|---|
| original runner path | 102.9 s |
| new runner, first run (cold) | 99.1 s (noise) |
| unchanged tree, `--reuse-passes` | 1.3 s (44 prior passes reused; nothing re-executed — development only) |
| edit `src/utils/pricingProvenance.ts`, `--impacted --reuse-passes` | 88.2 s (−14%; 40 executed, 4 skipped-not-claimed) |
Compile ≈ 17 s of ~99 s; execution dominates. Central-file edits invalidate most tests. Gate A remains development-only; final qualification is one plain full grid.
