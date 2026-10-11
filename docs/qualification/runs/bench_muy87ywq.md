# Qualification — LocAI-studio_v6.7.9.2-corrective (v6.7.9.2)

**Generated 2026-10-07T14:52:18.938Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 10 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6.7.9.2.zip | 21230349 B | `4dfe877c9673a3d7` |
| candidate | LocAI-studio_v6.7.9.2-corrective (v6.7.9.2) | working tree | `cd6089bff7c1f352` |
| build-plan | LocAI_v6_7_9_2_HUB_OWNER_FLOW_CONVERSATIONAL_PARITY_BUILD_PLAN_FROZEN_2026-10-07.md | 57519 B | `32d3db06a7ccd4e7` |
| build-plan-addendum | LocAI_v6_7_9_1_HUB_ECONOMIC_RECOVERY_PRODUCT_POLISH_CORRECTIVE_BUILD_PLAN_AMENDED_2026-10-06.md | 93663 B | `e97bfb6555db9229` |
| build-plan-addendum | LocAI_v6_7_9_1_OWNER_VERIFICATION_SUPPLEMENT_2026-10-06.md | 1542 B | `f517ac03aab50ecc` |
| build-plan-addendum | LocAI_v6_7_9_1_CORRECTIVE_REISSUE_ADDENDUM_2026-10-06.md | 940 B | `4b93eb1625f38f1d` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| package.json and APP_VERSION agree | `PROVEN` | command: `node scripts/check-version.mjs` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `npm run typecheck` (exit 0) |
| Production build succeeds | `PROVEN` | command: `npm run build` (exit 0) |
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `node scripts/run-suites.mjs --suite hub-execution` (exit 0) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `node scripts/run-suites.mjs --suite planner-routing` (exit 0) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `node scripts/run-suites.mjs --suite provider-wire` (exit 0) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `node scripts/run-suites.mjs --suite model-discovery` (exit 0) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `node scripts/run-suites.mjs --suite exact-models` (exit 0) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `node scripts/run-suites.mjs --suite pricing` (exit 0) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `node scripts/run-suites.mjs --suite ui-honesty` (exit 0) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `node scripts/run-suites.mjs --suite surface-parity` (exit 0) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `node scripts/run-suites.mjs --suite storage-integrity` (exit 0) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `node scripts/run-suites.mjs --suite artifact-contracts` (exit 0) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `node scripts/run-suites.mjs --suite recovery-review` (exit 0) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `node scripts/run-suites.mjs --suite artifact-runtime` (exit 0) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `node scripts/run-suites.mjs --suite work-queue` (exit 0) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `node scripts/run-suites.mjs --suite mounted-ui` (exit 0) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `node scripts/run-suites.mjs --suite benchmark-canaries` (exit 0) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `node scripts/run-suites.mjs --suite bench-integrity` (exit 0) |

## Release claims (frozen build plan)

Verdicts below describe deterministic implementation evidence. Owner visual acceptance remains PENDING until separately recorded by the owner.

Authority: `LocAI_v6_7_9_2_HUB_OWNER_FLOW_CONVERSATIONAL_PARITY_BUILD_PLAN_FROZEN_2026-10-07.md` · plan SHA `32d3db06a7ccd4e7` · claim manifest `a1fcac776af0de07` · parser `locai-plan-claim-parser-2`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `hub.plan.execution_intent_semantic` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.plan.revision_bundle_atomic` | yes | `PROVEN` | production-callsite, production-behavior, production-mount | production-callsite, production-behavior, production-mount |
| `hub.plan.derived_state_current` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `hub.approval.owner_level_resolution` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.diagnostics.blocker_not_invariant` | yes | `PROVEN` | production-behavior, production-mount | production-callsite, production-behavior, production-mount |
| `hub.recovery.owner_summary_truth` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.ui.prerun_progressive_disclosure` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount | production-callsite, production-behavior, production-mount |
| `hub.owner_flow.revision_to_approval` | yes | `PROVEN` | production-mount, production-callsite, production-behavior | production-callsite, production-behavior, production-mount |
| `conversation.markdown.single_semantic_document` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, production-callsite, wire-request |
| `conversation.presentation.shared_turn_contract` | yes | `PROVEN` | production-callsite, production-mount | production-mount, production-behavior, production-callsite |
| `conversation.tools.shared_disclosure` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, production-callsite |
| `conversation.tools.preview_bounded` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, production-callsite |
| `projects.tool_events.production_plumbed` | yes | `PROVEN` | production-callsite, production-mount, production-behavior | production-callsite, production-behavior, production-mount, wire-request |
| `roundtable.activity.reload_parity` | yes | `PROVEN` | production-behavior | production-behavior, production-mount, production-callsite |
| `conversation.failure.shared_grammar` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, production-callsite |
| `roundtable.participation.reconciles` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `roundtable.delivery.current_run_truth` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `projects.legacy_tool_dump.compatibility_only` | yes | `PROVEN` | production-behavior | production-behavior |
| `conversation.export.evidence_preserving` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `conversation.presentation.provider_surface_parity` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount, production-behavior | production-mount, production-behavior, production-callsite |
| `roundtable.overview.projects_visual_sibling` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount | production-mount, production-behavior |
| `hub.acceptance.goal_derived_contract` | yes | `PROVEN` | production-mount, production-callsite, production-behavior | production-mount, production-callsite, production-behavior |
| `hub.acceptance.owner_visible_before_approval` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-callsite, production-behavior |
| `hub.acceptance.verifier_uses_approved_contract` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact |
| `hub.acceptance.failed_criterion_drives_repair` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact, production-mount |
| `runtime.provider.network_edge_replay` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, wire-request, production-behavior, artifact |
| `runtime.provider.production_request_and_parser` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, wire-request, production-behavior, artifact |
| `runtime.provider.production_broker_and_receipt` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, wire-request, production-behavior, artifact |
| `runtime.provider.failure_matrix_typed` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior |
| `artifact.semantic_acceptance_behavior` | yes | `PROVEN` | production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact, production-mount |
| `artifact.provider_success_does_not_imply_artifact_success` | yes | `PROVEN` | production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact, production-mount |
| `qualification.deterministic_vs_live_evidence_separate` | yes | `PROVEN` | artifact | production-callsite, wire-request, production-behavior, artifact |
| `hub.budget.single_durable_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.budget.no_hidden_wallet` | yes | `PROVEN` | production-behavior | wire-request, production-callsite, production-behavior |
| `hub.budget.reload_invariant` | yes | `PROVEN` | production-behavior | wire-request, production-behavior |
| `hub.budget.failed_request_reconciliation` | yes | `PROVEN` | production-callsite, production-behavior | wire-request, production-callsite, production-behavior |
| `hub.budget.unresolved_exposure_truth` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.output.minimum_allowance_not_silently_shrunk` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request |
| `hub.recovery.coverage_preflight` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.recovery.pause_reasons_truthful` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.recovery.exact_502_seam` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.recovery.valid_alternate_continues` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.failure.execution_mismatch_not_transport` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `hub.execution.retry_reuses_runtime` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.ui.spend_details_reachable` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `accounts.billing.owner_entry_reachable` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `accounts.billing.telemetry_separate` | yes | `PROVEN` | production-behavior | production-callsite, production-mount, production-behavior |
| `ledger.spend.reconciliation_explained` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `ledger.spend.request_trace_composed` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `ledger.spend.chart_identified` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount | production-mount, production-behavior |
| `ledger.leaderboard.size_restore` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `ledger.leaderboard.controls_compact` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount | production-mount, production-behavior |
| `ledger.leaderboard.table_readable` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount | production-mount, production-behavior |
| `squad.capabilities.true_subspace` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `accounts.provider_chassis.visual_parity` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-mount | production-mount, production-behavior |
| `accounts.connections.surface_uniformity` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `alibaba.catalog.production_to_discovery` | yes | `PASS (deterministic) · PENDING (owner visual)` | production-callsite, production-behavior | production-callsite, production-mount, production-behavior, wire-request |
| `alibaba.generate.cost_line_concise` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `alibaba.generate.header_model_neutral` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `alibaba.generate.tips_model_aware` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `release.build_state_truth` | yes | `PROVEN` | artifact | artifact |
| `qualification.production_seam_no_proxy` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, artifact |
| `hub.completion.production_job_after_retry` | yes | `PROVEN` | production-mount, production-callsite, production-behavior, artifact | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.completion.production_job_after_replacement` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.recovery.production_reachable_crew` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.budget.atomic_concurrent_admission` | yes | `PROVEN` | production-behavior | wire-request, production-behavior |
| `hub.budget.idempotent_late_reconciliation` | yes | `PROVEN` | production-behavior | wire-request, production-behavior, production-callsite |
| `hub.budget.exposure_basis_and_policy` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.budget.existing_job_migration` | yes | `PROVEN` | production-behavior | production-behavior |
| `hub.lifecycle.crash_stop_resume_ownership` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, wire-request, helper-unit, production-callsite |
| `hub.recovery.bounded_persistent_attempts` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `hub.output.incomplete_is_not_complete` | yes | `PROVEN` | production-behavior, artifact | production-callsite, production-behavior, artifact, wire-request |
| `hub.execution.stale_runtime_checkpoint_restore` | yes | `PROVEN` | production-behavior, artifact | production-callsite, wire-request, production-behavior, production-mount, artifact |
| `hub.artifact.final_revision_verification_handoff` | yes | `PROVEN` | production-mount, production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact, production-mount |
| `hub.self_build.dependency_readiness` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.regression.non_code_deliverable` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, artifact |
| `hub.acceptance.blind_executable_checks` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact, helper-unit |
| `hub.acceptance.budgeted_reviewer_verdicts` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact |
| `hub.acceptance.uncheckable_owner_authority` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-callsite, production-behavior |
| `hub.acceptance.generic_unseen_fixture` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-callsite, wire-request, production-behavior, artifact |
| `hub.recovery.no_post_approval_authority_expansion` | yes | `PROVEN` | production-callsite, production-behavior, production-mount | production-callsite, production-behavior, production-mount |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **81/81 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending; Self-Build remains UNEARNED.
- Owner smoke: Roundtable Overview owner visual sibling parity: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Hub owner pre-run hierarchy visual acceptance: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Conversation owner visual/API smoke: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Account owner visual parity: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Leaderboard owner control density: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Leaderboard owner readability: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Ledger Spend owner visual acceptance: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Capabilities owner visual acceptance: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Owner smoke: Alibaba catalog owner visual acceptance: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._


## Build contract
- Primary plan: LocAI_v6_7_9_2_HUB_OWNER_FLOW_CONVERSATIONAL_PARITY_BUILD_PLAN_FROZEN_2026-10-07.md · SHA 32d3db06a7ccd4e73b9069fa387d90148d733177f3af123e4d178deed0e5cda1
- Corrective addendum 1: LocAI_v6_7_9_1_HUB_ECONOMIC_RECOVERY_PRODUCT_POLISH_CORRECTIVE_BUILD_PLAN_AMENDED_2026-10-06.md · SHA e97bfb6555db92290e9cc4f2d277d1ba99ed47cf578b75d0afbaea0bb3ac07e8
- Corrective addendum 2: LocAI_v6_7_9_1_OWNER_VERIFICATION_SUPPLEMENT_2026-10-06.md · SHA f517ac03aab50ecc94cca450b0df00d17433670fc305e4f58b72799fa88e5044
- Corrective addendum 3: LocAI_v6_7_9_1_CORRECTIVE_REISSUE_ADDENDUM_2026-10-06.md · SHA 4b93eb1625f38f1de2e756adf1c7e224353e823c99b7fda10b11ab2f12ec0dec
