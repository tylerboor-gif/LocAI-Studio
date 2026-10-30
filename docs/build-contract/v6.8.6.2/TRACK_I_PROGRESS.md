# v6.8.6.2 Track I — progress (Gate I: batch model integration)

**State: Gate I complete — STOPPED for owner.** Do not version-bump (the version moves to 6.8.6.2 at Track M closeout). Track I is merged into Track M at its Gate 0 (§2.1); its owner check is Track M smoke-panel check 11.

- Baseline: `main` `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (v6.8.6 merge).
- Branch: `claude/charming-lamport-pm1y90` (session-pinned; logical `feat/v6.8.6.2-batch-integration`).
- Inventory: [TRACK_I_INVENTORY.md](TRACK_I_INVENTORY.md).
- No TAI file touched (`src/utils/tai/`, `scripts/tai-native/`, `scripts/tai-store/`, TAI UI components): verify with `git diff --stat 9b9152c -- src/utils/tai scripts/tai-native scripts/tai-store src/components/tai*` (empty).

## What was built

| §12 item | Where | Notes |
|---|---|---|
| 12.1 Multi-select discovery | `src/components/NewModelsIndicator.tsx` | A checkbox on each Hub-candidate card (non-chat models cannot be ticked); a footer with "N selected · one Hub job each, one approval", Clear, and the one primary pill **Learn & Integrate selected**. While a selection exists the per-card Learn & Integrate steps back to secondary (one primary per surface). Cards keep their NM-01 bounds. |
| 12.1 One packet per model | `src/utils/integrationBatch.ts` `prepareIntegrationBatch` | Calls the existing `learnAndIntegrate` per model; duplicates collapse; packets never merge. Creates an **unapproved** batch; nothing is paid. App routes to Hub. |
| 12.2 One approval card | `src/components/IntegrationBatchCard.tsx` (top of Hub's main column) | Lists each model with its hard stop ($1.00, from the preset), the batch total (models × $1), concurrency (default 3, 1–4), and plain terms. Discard before approval. Approve is disabled, with the reason inside the card, when a crew seat has no connected model. |
| 12.2 Budget/consent inside the existing machinery | `src/utils/hub.ts` (`HubJob.integrationBatch`, `runHubWorkerTurn` budget refs, `recoverBatchWalletHolds` called from `claimController`) | Each batch job admits every paid request against its own wallet AND `hub:integration-batch:<id>` (hard, total ceiling) through `admitBudgetRequest`'s existing multi-wallet transaction. Batch jobs are Hard at $1 (not the Advisory composer default) with Unknown-price spend off. A new scheduler recovers only its own job's abandoned holds in the shared wallet, by id, via the existing `recoverBudgetRequests`. `durableBudget.ts` is unchanged (its hash is pinned R1 evidence). |
| 12.2 Parallel jobs | `integrationBatch.ts` `tickIntegrationBatches` / `driveBatchJob`; hook `useIntegrationBatchRunner` mounted once in `HubWorkspace` | One `model-integration` job per packet, tagged with `batchId`, created only as slots open; up to `concurrency` at once; `maxParallel: 1` inside each job. Each job: `planJob` → `approvePlanRevision` only if `batchScopeProblem` is clear → `runJob`. Driven at most once; anything left needs the owner (never an automatic paid retry). Errors stay with that job. |
| 12.3 Combine | `src/utils/integrationBatchPlan.ts` (pure) + `combineIntegrationBatch` | Runs when nothing is left to run. One section per qualified model (contract JSON with sorted keys, quoted notes, Unknowns), cross-model checklist (census, pricing, tools/params, eligibility, telemetry, tests, release notes), **Excluded** with reason and Unknowns, and a `locai-build-claims-v1` appendix (7 required claims per qualified model). Qualified = Hub phase complete (owner accepted, not rejected) + valid JSON contract/mapping + non-empty `integration-notes.md`. Job text is quoted so it cannot inject claims. Kept on the batch record; Download plan; Combine again. |
| 12.3 Self-Build intake | `src/utils/bench/buildPlanIntake.ts`; `HubWorkspace` Composer | The Build From Plan attach code moved verbatim into `freezeBuildPlanText` + `stageBuildPlan`; the composer still uses it for files. **Send to Self-Build** freezes the batch plan through the same path and opens Build LocAI from Plan with the plan attached; the owner still picks the source, reviews and approves. Nothing is applied automatically. |
| Styles | `src/styles/73-v6862-batch-integration.css` | Existing tokens, `.nm-state` chips and `.btn` pills; no new tokens; no orphan text; labels `nowrap`. |

## Tests (fixtures only; no paid calls)

`tests/model-discovery/batch-integration.tsx` (golden: `tests/model-discovery/golden/integration-batch-plan.md`, fixture `golden/integration-batch-fixture.ts`):

| id | proves |
|---|---|
| `v6862.i.multi_select` | mounted popover: only chat candidates tickable; selection state; one primary; one batch for the selection; unapproved |
| `v6862.i.packet_per_model` | a packet per model, no merge, duplicates collapse, non-chat refused |
| `v6862.i.one_approval_totals` | $1 per job unchanged, total = $1 × N, concurrency default 3 and clamp 1–4, no job before approval, job is Hard / no Unknown / preset crew / `maxParallel 1`, scope check |
| `v6862.i.concurrency_limit` | 5 models at concurrency 3: 3 start, a finished job frees one slot, all complete, each plan approved once |
| `v6862.i.failing_job_isolated` | a failing plan blocks only its job; no automatic retry |
| `v6862.i.combine_deterministic_golden` | byte-identical output, order-independent, golden file |
| `v6862.i.excluded_section` | blocked and invalid-contract models excluded with reason and Unknowns; awaiting-review never qualifies |
| `v6862.i.self_build_accepts_plan` | the plan parses and freezes through the Build From Plan intake; injected fences are inert; an all-excluded plan stays parseable |
| `v6862.i.combine_from_jobs` | Combine over runner-driven jobs; plan kept on the batch; refuses while jobs remain |
| `v6862.i.batch_wallet_bounds_jobs` | the batch wallet refuses a third $0.90 request that its own $1 job wallet would allow; recovery never touches another job's hold |
| `v6862.i.batch_wallet_wired` (source-static) | `runHubWorkerTurn` adds the batch wallet |
| `v6862.i.single_model_flow_unchanged` | without `onBatch` no checkboxes; Learn & Integrate → destination → `onRoute`, as before |

Commands and results are recorded in the section below.

## Validation

All on 2026-10-30, Linux cloud container, Node v22.22.0, npm 10.9.4; dependencies via `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` (postinstall enabled). *Fixture* evidence only; no Swift involved in Track I.

| Command | Result |
|---|---|
| `node scripts/check-version.mjs` | exit 0 (`6.8.6 ✓`; no version bump in Track I) |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0 |
| `tests/model-discovery/batch-integration.tsx` (via `scripts/run-bundled-test.mjs` `runBundledTest`) | 12/12 PASS |
| Affected-file sweep: every test file importing/naming `durableBudget`, `recoverOwnedBudgetRequests`, `NewModelsIndicator`, `buildPlan`, `HubWorkspace`, `modelDiscovery`, `integrationBatch` or `App` (80 files, each through `runBundledTest`) | 80/80 PASS |

Notes:
- The first sweep found `tests/bench-integrity/v6842-r1-engineering-handoff.ts` failing because an earlier draft edited `src/utils/durableBudget.ts`, whose SHA-256 is pinned R1 evidence. The edit was reverted and replaced by `hub.ts recoverBatchWalletHolds`; the file now passes.
- `tests/bench-integrity/v6842-engineering-handoff.ts` needs full git history (`git show 3770582…`); the container clone was shallow. After `git fetch --unshallow` it passes. A qualifier on a shallow clone will see the same environment failure.
- Not run (by plan): the full grid, release suites, `npm test`, lint.

## Owner check (runs in Track M smoke panel, check 11)

Fixture mode: two fixture packets, one approval, a combined plan with one excluded model. Real use after release (not a build claim): GPT Terra 6.1, Gemini 4 Carbon, Kimi 3.1 Pro and Kimi 3.1 Code as the first real batch.

## Resume step

None — Gate I is complete. Next: Track M Gate 0 merges this branch into `feat/v6.8.6.2-capability-contract` as its first commit after Gate 0.
