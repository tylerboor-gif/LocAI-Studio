# LocAI v6.8.3.2 — Gate E qualification checkpoint

**Disposition: CANDIDATE / BLOCKED. Gate E is incomplete. This is not RELEASE.** GATEE-01 was resolved as an outdated test locator, and GATEE-02 was investigated with a bounded test-only heap setting. The final-candidate full-grid run stopped at two unexpected nested-process failures in storage-integrity. No retry was made.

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

`gate-e-stop/attempt-1/summary.json`, `timing.json`, `results.ndjson` and `logs/` preserve all attempted per-test records and the original failure. GATEE-01 is resolved below as an outdated locator. Gate E remains BLOCKED pending review of GATEE-02 and authorization for further qualification.

## Gate E continuation — corrected candidate and stop

The failed mounted test selected `r.root.findAll(n => n.type === 'textarea')[0]` as the Hub goal. Gate C mounted `HubBatchWork` before the composer, and its first textarea is “Independent requests”. The test typed there, leaving Goal blank, so the existing readiness formula correctly stayed `blocked`. Gate D and the corrected candidate have identical production readiness and financial logic; the v6.8.3.1 baseline predates the extra Batch textarea. The test now targets the Goal textarea using its existing placeholder.

Correction commit: `b591797ff083f2a2a4e0f61484533ce88de91c9e` (`v6.8.3.2-gateE-candidate2`). Targeted checks passed before freezing: draft-header-pill 1/1, mounted Batch UI 2/2, provider-wire Batch lifecycle 1/1. No production code changed.

The one corrected-candidate grid was run with `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/v6832-final-grid-candidate2` against a clean tree. Candidate fingerprint: `5f6c746d5d4d86c14668e6bfac0f0c74ae423e57f66af02d6d17d48d8d2fde86`; runner `tqe-1`, Node v24.19.0, Linux x64, esbuild 0.28.2; started `2026-10-11T19:07:58.305Z`.

### Stop condition: GATEE-02

`tests/hub-execution/v6821-contained-profile.ts` ran 82.7 seconds, then its Node child terminated with `SIGABRT`. The runner captured a V8 fatal error: “Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory”, at about 2,027 MB heap usage. No assertion was reported. This is recorded as UNKNOWN, not PASS. At stop, 48 tests had executed: 47 PASS, 0 FAIL, 1 UNKNOWN. The run was manually interrupted (exit 130); remaining release suites were not executed and the test was not retried.

`gate-e-stop/attempt-2/summary.json`, `timing.json`, `results.ndjson`, and logs preserve the original candidate identity, OOM excerpt, completed results and incomplete status (`complete: false`). The prior attempt-1 evidence remains unchanged at 178 PASS / 1 FAIL. Browser geometry, provider-live compatibility, paid discount qualification and owner acceptance remain PENDING. No provider or paid call was made; no RELEASE claim is made.

Process note: during investigation, `node scripts/run-suites.mjs --help` was mistakenly issued even though this runner does not implement a help flag and therefore enters its default selection. That invocation had no report directory and is excluded from all qualification claims. The frozen-candidate grids are separately recorded in attempt-2 and attempt-3.

## GATEE-02 memory investigation

The default runtime had no `NODE_OPTIONS`; Node v24.19.0 reported a V8 heap limit of 2,348,810,240 bytes (2,240 MiB). The original SIGABRT excerpt showed old-space exhaustion around 2,027 MiB. The sandbox cgroup limit was 8,589,934,592 bytes (8 GiB); at inspection it used 3.67 GB, with 9.50 GB available host memory. `memory.events` showed no `max`, `oom`, or `oom_kill` events. This was a V8 per-process heap ceiling, not the cgroup reaching its host limit.

The same unchanged contained-profile test had already passed in attempt-1 at 49.6 seconds and 408,452 KiB RSS. It then passed isolated with the default heap (56.9 seconds, 404,128 KiB RSS), passed isolated with `--max-old-space-size=3072` (52.6 seconds, 404,128 KiB RSS), and passed through the new test-specific runner setting (54.4 seconds, 404,020 KiB RSS). No assertion or compatibility requirement was weakened. One intermediate 3 GiB diagnostic was anomalous: it exited 1 after 229.6 seconds at 3,726,832 KiB RSS without capturing assertion output; subsequent default and bounded runs passed. Raw diagnostic receipts are preserved in `gate-e-stop/memory-diagnostics/`.

The minimal runner correction applies `--max-old-space-size=3072` only to `tests/hub-execution/v6821-contained-profile.ts`, includes the setting in that test's execution fingerprint, and records `heapLimitMb` in results. The 3 GiB ceiling is below the 8 GiB cgroup limit and actual successful runs remained below 0.5 GiB RSS. Production behavior and other tests' heap settings are unchanged.

## Corrected-candidate qualification stop — GATEE-03

Candidate `8e3942d35f7d4ea6878759dd9bb9cf2d2bd985d4` (`v6.8.3.2-gateE-candidate3`) was clean and frozen before the one complete-grid attempt. Command: `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir /tmp/v6832-final-grid-candidate3`; runner `tqe-1`; start `2026-10-11T19:30:52.143Z`; tree hash `24516ba62e9f4ccd4a0b2260c0c4449da6477792d54029a5652b41ed3c0c5dfe`.

The contained-profile test passed under its 3 GiB per-test setting. At 121 files executed, 119 passed and two failed. `tests/storage-integrity/repository-intelligence.ts` received empty stdout from its nested `repo-intel` Node process and failed JSON parsing (`Unexpected end of JSON input`). `tests/storage-integrity/source-production-contract.ts` received `EPERM` from `spawnSync` when attempting to launch Node. Both tests passed in attempt-1. The run was stopped (exit 130); later tests are unqualified. These failures are preserved in `gate-e-stop/attempt-3/` and require review. No full-grid retry was made.

Gate E remains BLOCKED pending review of GATEE-03. Do not promote or claim RELEASE. Owner-live, browser geometry, provider-live and paid-discount qualification remain pending.

## Final bounded isolation checks

Per the final stabilization instruction, each of the two failing files was run once in isolation after the stopped full-grid attempt. No full grid was restarted. Both isolated runs reproduced the subprocess failure:

| Test | Result | Child-process evidence |
|---|---|---|
| `tests/storage-integrity/repository-intelligence.ts` | FAIL, exit 1; runner child duration 1,045 ms | The test's nested `repo-intel` process yielded empty stdout; the test then failed at `JSON.parse` with `Unexpected end of JSON input`. The test's own stderr contains the stack and Node v24.19.0. |
| `tests/storage-integrity/source-production-contract.ts` | FAIL, exit 1; runner child duration 783 ms | Nested `spawnSync`/`execFileSync` of `/opt/codex/runtimes/codex-primary-runtime/dependencies/node/bin/node` failed with `EPERM`; the error reported child status `0`, empty stdout/stderr, and pid `44`. |

Both were run with `node scripts/run-suites.mjs --suite storage-integrity <test-name> --timeout 60 --no-cache --report --report-dir <isolated-dir>`. Runner configuration was Node v24.19.0, Linux x64, esbuild 0.28.2, `tqe-1`; `timeoutMs: 60000`, no cache, no impacted selection, child output captured to logs. The runner launches each bundled test with `process.execPath`, optional per-test `--max-old-space-size`, optional `--import` rusage hook, the bundle path, cwd at repository root, piped stdio, UTF-8, and 256 MiB max buffer; test child environment inherits the parent plus `NO_COLOR=1` and `LOCAI_TEST_RUSAGE_FILE`. The nested tests also attempt to launch the same `process.execPath` using synchronous child-process APIs. The environment-level cause of the empty output / `EPERM` has not been established. No production code or financial authority was changed.

Receipts and exact stderr are in `gate-e-stop/isolated-storage-checks/`. The final candidate is **CANDIDATE / BLOCKED**. The three prior qualification attempts remain preserved; none is a complete qualification pass. A complete qualification run in a stable environment is required after these two subprocess failures are resolved. The remaining manifest suites, browser geometry, provider-live compatibility, paid-discount qualification, and owner acceptance remain unqualified or pending. No provider or paid call was made; no RELEASE claim is made.

During this stabilization turn an unsupported `--help` invocation was also issued against the runner; because the runner has no help handler, it began the default selection and was interrupted. It was not a qualification attempt, has no retained report, and is excluded from all result claims. The two bounded isolated invocations above are the only qualification evidence from this turn.


## Reissue qualification (same version, 2026-10-11) — deterministic grid complete

**Disposition: CANDIDATE / BLOCKED — deterministic release qualification COMPLETE (211/211); owner browser acceptance, provider-live savings and outstanding owner checks PENDING. This is not a production RELEASE.**

| Field | Value |
|---|---|
| Graded candidate commit | `32785570642b7d849a33624bd1a7336f20584afe` (tag `v6.8.3.2-reissue-candidate`) |
| Tree at start | clean (`dirty: false`) |
| Command | `node scripts/run-suites.mjs --release current --full --no-cache --report --report-dir <report-dir>` |
| Release manifest | 6.8.3.2 · 17 release-blocking suites · 11 new regressions |
| Environment | Node v22.22.2, Linux x64, runner `tqe-1`; preflight: nested Node launch **ok** |
| Started / finished | 2026-10-11T22:15:45Z / 2026-10-11T22:25:51Z (wall 606 s) |
| Result | **211 executed · 211 PASS · 0 FAIL · 0 UNKNOWN · 0 NOT RUN · 0 reused · 0 skipped**; complete; no safety stop; exit 0 |

| Suite | Executed | PASS | FAIL | Time |
|---|---:|---:|---:|---:|
| hub-execution | 15 | 15 | 0 | 151.5 s |
| planner-routing | 7 | 7 | 0 | 7.8 s |
| provider-wire | 44 | 44 | 0 | 81.4 s |
| model-discovery | 5 | 5 | 0 | 4.0 s |
| exact-models | 5 | 5 | 0 | 3.3 s |
| pricing | 6 | 6 | 0 | 6.9 s |
| ui-honesty | 7 | 7 | 0 | 10.2 s |
| surface-parity | 20 | 20 | 0 | 106.9 s |
| storage-integrity | 6 | 6 | 0 | 7.6 s |
| artifact-contracts | 11 | 11 | 0 | 32.2 s |
| recovery-review | 8 | 8 | 0 | 22.7 s |
| artifact-runtime | 9 | 9 | 0 | 11.3 s |
| work-queue | 3 | 3 | 0 | 3.3 s |
| mounted-ui | 38 | 38 | 0 | 111.8 s |
| benchmark-canaries | 6 | 6 | 0 | 10.6 s |
| live-session | 7 | 7 | 0 | 6.7 s |
| bench-integrity | 14 | 14 | 0 | 26.7 s |

Receipts (complete, unedited except local-path sanitization): `reissue/final-grid/summary.json`, `timing.json`, `results.ndjson`, `done.json`, `runner-console.log`, `logs/` (211 per-file logs).

This is the ONE full qualification of the reissue candidate. It was not retried. Documentation committed after it is docs-only (`git diff --stat 32785570 HEAD -- . ':(exclude)docs' ':(exclude)BUILD_STATE.md'` is empty).

### Inherited items resolved by this grid
- **HX-502 — CLOSED.** `tests/hub-execution/502-complete-job.tsx` PASS in the frozen grid (4.2 s run) with the bounded condition wait from the owner-approved investigation (`gate-c/hx502/report.md`). Historical failure evidence is preserved unchanged (`gate-b/`, `gate-c/`, `gate-e-stop/attempt-*`). It remains listed on the runner's never-reuse list in source (no source change was made for closure).
- **GATEE-03a/b — PASS in this environment.** repository-intelligence.ts PASS, source-production-contract.ts PASS. Both spawn `process.execPath`; the prior environment's Node (`/opt/codex/runtimes/…`) was denied (EPERM / empty stdout). The environmental explanation is **strongly supported, not universally proven**. Prior failure evidence preserved in `gate-e-stop/attempt-3/` and `gate-e-stop/isolated-storage-checks/`.
- **GATEE-01/02** — remain resolved as recorded (test locator; per-test heap setting, which the contained-profile test used and passed under).

### Non-regression grid
| Gate | Reissue result |
|---|---|
| HUB-P0 / RT-P0 | Deterministic PASS (hub-execution 15/15, mounted Hub/Roundtable, optimization-OFF golden) |
| PRICE-TRUTH / LEDGER-PARITY | Deterministic PASS (pricing, provider-wire, ledger mounts) |
| CACHE-WIRE / BATCH-LIFECYCLE | Deterministic PASS; provider-live eligibility and savings **PENDING** (paid, owner approval) |
| EVIDENCE-PARITY | Deterministic PASS |
| TAI-LAYOUT | Mounted PASS + real-browser screenshots (`reissue/visual/`); owner acceptance on owner hardware **PENDING** |
| TQE-INTEGRITY | PASS (bench-integrity 14/14 incl. runner continuation and safety-stop scenarios) |

### Still pending (explicitly not claimed)
Owner browser/visual acceptance on real hardware; provider-live cache and Batch checks and any derived-vs-confirmed savings (paid — owner approval required; menu in `gate-c/report.md` L1–L4); remaining owner checks in `docs/V6_8_3_2_OWNER_SMOKE.md`; inherited owner-live items (C-01, C-06, C-07, D-01, LY-02, GEM-01c, paid Grok, Swift). No provider or paid call was made. No in-app Release Bench promotion was performed.
