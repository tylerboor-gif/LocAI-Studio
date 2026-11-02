# v6.8.6.2 Track I — progress (Gate I: batch model integration)

**State: Gate I complete and resumed onto v6.8.6.1 `main` (2026-10-31) — STOPPED for owner.** See *Resume after the v6.8.6.1 merge* below. Do not version-bump (the version moves to 6.8.6.2 at Track M closeout). Track I is merged into Track M at its Gate 0 (§2.1); its owner check is Track M smoke-panel check 11.

- Original baseline: `main` `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (v6.8.6 merge). Current base: `main` `9b8a9643492b431c66de9007ca4267ce62980393` (v6.8.6.1 + modernization, PR #81), merged in, not rebased.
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
| Styles | `src/styles/74-v6862-batch-integration.css` (renumbered from `73-` at the v6.8.6.1 merge) | Existing tokens, `.nm-state` chips and `.btn` pills; no new tokens; no orphan text; labels `nowrap`. |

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

Claim: every assertion emits `v6862.batch_integration` (renamed from `models.batch_integration` at the resume), registered in [CLAIM_MATRIX.md](CLAIM_MATRIX.md) and in `SUITE_INTENT["model-discovery"]`. Commands and results are recorded below.

## Validation (original, on the v6.8.6 base)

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

## Resume after the v6.8.6.1 merge (2026-10-31)

**Base.** `git fetch` → `origin/main` = `9b8a9643492b431c66de9007ca4267ce62980393` ("Merge PR #81: v6.8.6.1 owner-accepted development baseline + modernization"); `package.json` 6.8.6.1. Its status is *owner-accepted development baseline with exceptions* (`docs/qualification/current.json`, `docs/build-contract/v6.8.6.1/DEVELOPMENT_BASELINE_ACCEPTANCE.md`), not a release or a fresh full-grid PASS. Merged into this branch with `git merge --no-ff` → `c81d158`; no rebase, no force-push.

**Read first:** `docs/engineering/modernization/{README,AUTHORITY,HISTORY_INDEX,GATE_B,GATE_C,GATE_E}.md`, `docs/qualification/current.json`, `docs/LocAI_START_HERE.md`, root `BUILD_STATE.md`/`RESUME.md`, `scripts/preflight.mjs`, `tests/bench-integrity/plan-intent.ts`.

### Merge conflicts resolved

| Path | Resolution |
|---|---|
| `src/index.css` | Both sides appended a `73-` stylesheet import. Kept `main`'s `73-v6861-scribe-voice.css`; Track I's sheet renamed `73-v6862-batch-integration.css` → `74-v6862-batch-integration.css` and imported after it. |

No other conflicts. Git auto-merged everything else, and none of Track I's source files (`hub.ts`, `HubWorkspace.tsx`, `App.tsx`, `NewModelsIndicator.tsx`, `modelDiscovery.ts`) had been changed on `main`, so no `main` content was overridden.

### Rule conflicts (new rules win)

| v6.8.6.2 plan habit | New rule | What Track I did |
|---|---|---|
| Root `BUILD_STATE.md` / `RESUME.md` grow by appended snapshots (§16 closeout) | `AUTHORITY.md`/Gate E: they are a *concise current branch handoff*; historical snapshots live at the pinned archive; `scripts/check-current-authority.py` validates them | Track I does not edit them. Track M's closeout rewrites them concisely instead of appending. |
| Plan claims free-form (`models.batch_integration`) | `plan-intent.ts` requires every suite-declared claim to be a plan claim; v6.8.6.1 registers versioned IDs from its `CLAIM_MATRIX.md` | Claim renamed `v6862.batch_integration`; new `docs/build-contract/v6.8.6.2/CLAIM_MATRIX.md`; one line in `plan-intent.ts` reads it (same pattern as v6.8.6.1); declared in `SUITE_INTENT`. |
| Track I: "do not version-bump; version moves at Track M closeout" | `scripts/preflight.mjs` admits a new executable only if it is in the release manifest for **`package.json`'s version** | **Open.** `tests/model-discovery/batch-integration.tsx` is not added to the accepted 6.8.6.1 manifest (that would relabel Gate I as v6.8.6.1 evidence), and a 6.8.6.2 manifest would not be read until the version moves. Preflight therefore reports exactly one item: `unregistered new executable tests/model-discovery/batch-integration.tsx`. Track M should create the 6.8.6.2 manifest listing it (at Gate 0 if preflight must be green during Track M, or at closeout) — owner/planner call. |
| §1/§16 `docs/build-contract/v6.8.6.2/...` evidence, screenshots and logs | Modernization retired bulk generated evidence; current evidence stays scoped and concise; historical evidence is referenced by pinned source | Build docs stay in `docs/build-contract/v6.8.6.2/`, where v6.8.6.1 keeps its `GATE_0_INVENTORY.md`/`PROGRESS.md`/`CLAIM_MATRIX.md`, so no move was needed. No logs or raw evidence files were committed; results are summarized here. |
| Inventory note: `durableBudget.ts` must stay byte-identical because a test pins its hash | Gate E migrated that R1 hash check to the pinned historical source | `durableBudget.ts` is still unchanged (no reason to touch it); the recorded reason is now historical. |

### Compliance

- Docs: `TRACK_I_INVENTORY.md`, `TRACK_I_PROGRESS.md`, new `CLAIM_MATRIX.md`, all in `docs/build-contract/v6.8.6.2/`.
- Historical evidence: the Gate I test reads only `tests/model-discovery/golden/integration-batch-plan.md` (its own golden fixture) and `src/utils/hub.ts`; no `docs/` file, archive path or git history.
- Golden files live in `tests/model-discovery/golden/`, which is not an executable test path (`isExecutableTestPath`) and is not discovered as a test.

### Results (2026-10-31, same container, Node v22.22.0; fixtures only)

| Command | Result |
|---|---|
| `node scripts/check-version.mjs` | exit 0 (`6.8.6.1 ✓`) |
| `npm run typecheck` | exit 0 |
| `npm run build` (now `scripts/build-local.mjs`) | exit 0 |
| `node scripts/run-suites.mjs --suite model-discovery batch-integration --timeout 300 --no-cache` | EXECUTED 1 · PASS 1 (12/12 assertions) |
| `… --suite bench-integrity plan-intent` (the claim declaration) | EXECUTED 1 · PASS 1 |
| `… --suite bench-integrity permanent-suites` (manifests valid) | EXECUTED 1 · PASS 1 |
| `… --suite ui-honesty new-models-containment` (stylesheet renumbered) | EXECUTED 1 · PASS 1 |
| `… --suite model-discovery discovery-qualification` (single-model flow) | EXECUTED 1 · PASS 1 |
| `node scripts/preflight.mjs` | exit 1 — one item: `unregistered new executable tests/model-discovery/batch-integration.tsx` (open rule conflict above). The undeclared-claim item is resolved. |

Not run: full grid, release suites, `npm test`, lint, native simulations, paid calls.

## Owner check (runs in Track M smoke panel, check 11)

Fixture mode: two fixture packets, one approval, a combined plan with one excluded model. Real use after release (not a build claim): GPT Terra 6.1, Gemini 4 Carbon, Kimi 3.1 Pro and Kimi 3.1 Code as the first real batch.

## Resume step

None — Gate I is complete. Open item for Track M: register `tests/model-discovery/batch-integration.tsx` in a 6.8.6.2 release manifest so preflight passes. Next: Track M Gate 0 merges this branch into `feat/v6.8.6.2-capability-contract` as its first commit after Gate 0.
