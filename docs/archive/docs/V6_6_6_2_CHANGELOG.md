# v6.6.6.2 — Three-Path Smoke Closure

v6.6.6.2 is a tightly scoped Hub reliability release for Tablature, Self-Building and Self-Healing. It introduces no provider integration and the builder made no paid provider call.

## Hub truth

- Standalone is one durable Project-binding state across selection, remount and reload.
- Return to Plan, Stop/Reopen, runnable-task estimates, typed blocker actions and Manage presets navigation all use explicit production authorities.
- Audio estimates use semantic duration/tokens instead of base64 length; the GPT-Audio duration conversion is explicitly a conservative preflight assumption, provider usage settles actual audio tokens once, and spend-policy refusals make zero requests and do not enter transport recovery.
- Registered repository staging is ignored by Vite's watcher, preserves root identity, mutates only the contained copy and leaves hardened ZIP intake intact.
- Owner-smoke correction: selected audio derivatives now live in the generic Hub job workspace for Standalone, Project-bound and code-enabled jobs alike; audio no longer requires or creates a repository/code workspace.
- Start Over clears plan/approval but preserves inputs visibly. A retained repository is reconstructed in Draft and has an explicit `Remove Repository` action that clears durable source identity together.
- GPT-Audio routing is now evaluated per task payload. The Tablature planner marks both analysis and playable-tab drafting as audio-consuming, reuses the same materialized clip for both turns, and moves genuinely text-only work to a text-capable worker. A stale/manual text-only GPT-Audio assignment is rejected before provider dispatch. Only the task that explicitly owns drafting may create `tablature.md`.
- Stop is now distinct from a scheduler pause: a blocked paused job exposes a job-level `Stop job`, owner Stop preserves the blocker/evidence while removing the job from active attention, and Reopen restores attention only when the blocker still exists. Archive remains organizational and no competing Close lifecycle was added.
- Corrective reissue: deterministic file checks now resolve from the job's durable output authority. Standalone `output: job` checks and Review read the generic job workspace, Project output reads Project files, and contained code jobs read their staged workspace. Approval rejects stale hidden check metadata that points at a different authority.
- Review now includes a Job Files/Outputs surface with open and download actions, even when verification failed. Scoped recovery tasks are re-evaluated against their actual payload, so a text-only repair cannot inherit GPT-Audio and reach a provider.
- Mission Control now has one Stop control. The fixed job header keeps the title, state, spend/headroom and Draft → Complete strip visible, with a restrained activity pulse while the Lead is planning.
- Final presentation reissue: job title/status and the slim Draft → Complete strip now live only in Mission Control's sticky translucent job header; the global cost scoreboard no longer repeats job state. Job Files/Outputs moved from the full-width Board flow into the existing right-side job rail and now reuse the Project file-card pattern without changing its output resolver, preview or download behavior.

## Current workflows

**Self-Building = repository + external Build Plan.** The `Build LocAI from Plan` preset selects the registered `self` source intent, requires a Build Plan, uses contained output and expects qualification/package handback.

**Self-Healing = bounded Work Queue ticket repair.** `Repair with Hub` has a distinct workflow identity from generic Hub build routing, opens an editable Repair Bundle with a real ticket edit action, preserves the structured WorkContextPacket, local diagnosis/attachment lineage and relevant non-secret Provider Ops snapshots, then stages the chosen root into the job's contained workspace. Planning stays disabled until staging succeeds and until every selected ticket has mapped work. Only tickets with passed mapped-task evidence move to Review or respond to owner Accept/Request revision.

## Presets

- Job preset settings now pass through one portable allowlist on save and migration.
- Audio bytes, build-plan receipts, source snapshots, repository IDs, ticket/job IDs and other instance state cannot persist in a reusable preset.
- Legacy live-repository `Diagnose & patch`, repository smoke and obsolete partial-read memory presets are retired.
- The preset editor supports job-workspace output and workflow requirements; migration removals are visible on affected custom presets.

## Verification boundary

Deterministic production-path suites, retained v6.6.6.1 suites, typecheck, production build, Full Release Test Bench against the owner-supplied 863-file v6.6.6.1 candidate (`e347e64c…`) and exact ZIP fingerprint comparison are the builder gates. The three real browser/provider workflows remain the owner's post-delivery smokes in `docs/V6_6_6_2_OWNER_SMOKE.md`.
