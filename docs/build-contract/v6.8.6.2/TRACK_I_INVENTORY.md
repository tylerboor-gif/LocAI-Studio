# v6.8.6.2 Track I — inventory (Gate 0 rows "New models" and "Hub batch machinery" only)

Baseline `{{TRACK_I_BASELINE}}` = `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (`main`, the v6.8.6 merge, PR #74), tree `074c5a5bb410383c89524a39024705bae2c42790`. Checked against the live tree on 2026-10-30.

## New models

| What | Where | Status for Gate I |
|---|---|---|
| New Models popover (cards bounded per v6.6.6.8 NM-01) | `src/components/NewModelsIndicator.tsx`; layout in `src/styles/39-v6665.css` … `42-v6669.css`; containment test `tests/ui-honesty/new-models-containment.ts` | **Extend**: checkbox per Hub-candidate card, footer with one primary "Learn & Integrate selected". Containment rules untouched. |
| Discovery records | `src/utils/modelDiscovery.ts` (`recordRawCatalog`, `pendingDiscoveries`, `isHubCandidate`, localStorage) | **Reuse** as-is. |
| Learn & Integrate | `learnAndIntegrate()` in `modelDiscovery.ts`: one packet per model, reused if present | **Reuse**: the batch calls it once per selected model, so each model keeps its own packet. |
| Qualification packet storage | `modelDiscovery.ts` (`QualificationPacket`, localStorage `PACKETS_KEY`, `packetBrief`) | **Reuse**; packets never merge. |
| Single-model hand-off to Hub | `App.tsx` `routeQualificationPacket` → `insertQualificationDraft` → Hub composer seed with `presetId: 'model-integration'` | **Unchanged**. |
| `model-integration` preset | `src/utils/hub.ts` `BUILT_IN_JOB_PRESETS` (`maxParallel: 1`, `jobCeilingUsd: 1`, crew Lead / Engineer / V&V, output `job`) | **Reuse unchanged**; batch jobs are built from it exactly as the composer does (`roleFromPreset` + `defaultTextModel`). |
| Self-Build consumption | `HubWorkspace.tsx` Composer `attachBuildPlan` (parse `planClaims` → `verifyParserCompleteness` → `freezePlanReceipt` → `buildSelfBuildManifest` → optional launcher staging); `selfbuild-locai` preset requires a build plan | **Extend (refactor only)**: the attach body moved verbatim into `src/utils/bench/buildPlanIntake.ts` so a text plan uses the identical path; the composer accepts a seeded `buildPlan` for a non-repair seed. |

## Hub batch machinery

| What | Where | Finding |
|---|---|---|
| Durable budget | `src/utils/durableBudget.ts` | `admitBudgetRequest(refs[], …)` already admits one request against **several wallets atomically** (all validations before any write). One approval over several jobs = one extra shared wallet per batch. |
| Per-job wallets | `hub.ts` `runHubWorkerTurn` → `budgetRefs` (job wallet, role/override wallet, `extraBudget`) | Every paid Hub call (planning, worker, verifier, closing review, artifact review) goes through this one function. **Smallest extension**: append `hub:integration-batch:<id>` (hard, total ceiling) when the job carries `integrationBatch`. |
| Lease recovery | `durableBudget.recoverOwnedBudgetRequests` (called from `hub.ts claimController`) | Recovers every non-own-epoch hold in the wallets it is given; on a **shared** wallet that would release another live job's money. `durableBudget.ts` is **not edited**: its SHA-256 was pinned as v6.8.4.2 R1 hydration evidence (`tests/bench-integrity/v6842-r1-engineering-handoff.ts`; since the v6.8.6.1 modernization that check reads the pinned historical source instead). Instead `hub.ts recoverBatchWalletHolds` passes only this job's abandoned request ids to the existing `recoverBudgetRequests(refs, ids)`. |
| Inference broker | `src/utils/inferenceBroker.ts` (`budgetRefs(meta.budget)`) | Consumes the list as given. No change. |
| Spend posture | `src/utils/spendPosture.ts`, `fullSendAuthority.spendingAuthority` | New composer jobs default to **Advisory** (target only). Batch jobs are created **Hard** at the approved $1 so the ceiling binds. |
| Hub consent | `approvePlanRevision` (plan approval + `authorityEnvelope` + `consentAt`), `planApprovalBlockers` | Reused. The batch approval authorises the runner to call it only when the plan stays inside the approved scope (`batchScopeProblem`) and has no approval blockers; otherwise the job waits for the owner. |
| Job launch | `planJob(engine, id)` / `runJob(engine, id)`; engine (`HubEngineDeps`) lives in `HubWorkspace` | The batch runner is a hook mounted once in `HubWorkspace`. |
| Provider Batch API | `src/utils/batchLifecycle.ts`, `HubBatchWork.tsx` | Unrelated (provider-side batch requests). Gate I names everything "integration batch" to avoid the collision. |

## Decisions recorded

1. **Where the batch lives:** `src/utils/integrationBatch.ts` (localStorage `hub:integration-batches`, next to the packets it references). No new registry; packets, presets and jobs stay canonical.
2. **One approval:** the approval card lists each model, the unchanged $1 per-job hard stop and the batch total; the batch wallet enforces the total through the existing durable budget.
3. **What the approval covers:** plan with the preset's Lead, approve that plan inside scope, run it, once per model. A job that cannot finish is the owner's to look at, never an automatic paid retry.
4. **Combine:** pure code (`src/utils/integrationBatchPlan.ts`), output kept on the batch record and offered as Download / Send to Self-Build. Job notes are quoted so they cannot add claims.
5. **Branch:** this cloud session is pinned to `claude/charming-lamport-pm1y90`; it is the logical `feat/v6.8.6.2-batch-integration` (same convention as v6.8.6's `claude/inspiring-goodall-ph6z3n`).
