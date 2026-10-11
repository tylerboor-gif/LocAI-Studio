# Qualification — LocAI-studio_v6.7.6 (v6.7.6)

**Generated 2026-10-03T23:15:39.379Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 2 Owner Smoke · 1 Live Canary`

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-v676-original-release.zip | 17467168 B | `11cdd38aa3b06604` |
| candidate | LocAI-studio_v6.7.6 (v6.7.6) | working tree | `d6a77edf4b2ef657` |
| build-plan | LocAI_v6_7_6_HUB_SPEND_RESILIENCE_EXECUTION_UI_ACCOUNT_BALANCE_BEHOLD_CLOSURE_BUILD_PLAN_2026-10-03.md | 74876 B | `3eada3d2a6af6a6e` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v676-reissue-final-tests.log) |
| package.json and APP_VERSION agree | `PROVEN` | command: `bash -c npm run check:version > /workspace/LocAI-v676-reissue-final-version.log 2>&1` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `bash -c npm run typecheck > /workspace/LocAI-v676-reissue-final-typecheck.log 2>&1` (exit 0) |
| Production build succeeds | `PROVEN` | command: `bash -c npm run build > /workspace/LocAI-v676-reissue-final-build.log 2>&1` (exit 0) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_7_6_HUB_SPEND_RESILIENCE_EXECUTION_UI_ACCOUNT_BALANCE_BEHOLD_CLOSURE_BUILD_PLAN_2026-10-03.md` · plan SHA `3eada3d2a6af6a6e` · claim manifest `19d03f9addf6c550` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `execution.reservation.request_shaped_input` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `execution.reservation.budget_shaped_agent_tokens` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `execution.reservation.no_full_context_preset_false_block` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `execution.reservation.known_over_budget_still_blocks` | yes | `PROVEN` | production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `execution.reservation.unknown_dimensions_preserved` | yes | `PROVEN` | production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `execution.reservation.dual_unknown_approval` | yes | `PROVEN` | production-mount, production-callsite, production-behavior | production-callsite, production-behavior, wire-request, production-mount |
| `execution.reservation.telemetry_preserved` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `execution.environment.functional_requirement_contract` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, wire-request, production-behavior |
| `execution.environment.claude_capability_aware_resolution` | yes | `PROVEN` | production-behavior, wire-request | production-callsite, wire-request, production-behavior |
| `execution.environment.gemini_antigravity_preserved` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, wire-request, production-behavior |
| `execution.ui.per_worker_environment_truth` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `recovery.cost_aware_unknown_execution_candidate` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `recovery.cost_aware_per_candidate_recalculation` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `recovery.functional_environment_equivalence` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `recovery.same_workspace_checkpoint_continuity` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `recovery.failover_evidence_known_vs_unknown` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `hub.plan.lead_tool_recommendations_non_authoritative` | yes | `PROVEN` | production-callsite, production-mount, production-behavior | production-callsite, production-behavior, production-mount |
| `hub.plan.postplan_worker_tool_edit` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `hub.plan.postplan_edit_preserves_paid_history` | yes | `PROVEN` | production-behavior | production-callsite, production-mount, production-behavior |
| `hub.ui.worker_inspector_left_singleton` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `hub.ui.worker_and_task_inspectors_coexist` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `hub.ui.setup_grid_2x2` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `hub.ui.revise_setup_revise_plan` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.artifacts.single_job_package_zip` | yes | `PROVEN` | production-mount, production-behavior, artifact | production-mount, production-behavior, artifact |
| `projects.ui.parent_action_pills` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `projects.ui.child_action_tooltips` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `projects.locai_source.composer_quick_mode` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `projects.ui.model_spend_right_align` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `roundtable.ui.parent_action_pills` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `roundtable.ui.session_action_tooltips` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `roundtable.locai_source.composer_quick_mode` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `roundtable.context.attached_files_source_separate` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `roundtable.ui.local_row_before_home` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `roundtable.ui.home_project_family_parity` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `accounts.balance.xai_existing_management_key` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `accounts.balance.xai_authoritative_total` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `accounts.balance.xai_does_not_mutate_inference_acl` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `accounts.balance.kimi_preserved` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `accounts.balance.deepseek_live` | yes | `PROVEN` | production-callsite, production-mount, production-behavior, wire-request | production-callsite, production-mount, production-behavior, wire-request |
| `accounts.balance.unsupported_never_fake_zero` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `accounts.balance_failure_never_blocks_inference` | yes | `PROVEN` | production-behavior | production-callsite, production-mount, production-behavior, wire-request |
| `release.interact_prospective_new_chat_preserved` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `release.locai_source_regression_preserved` | yes | `PROVEN` | production-callsite, production-behavior | production-mount, production-callsite, production-behavior |
| `release.cache_receipt_regression_preserved` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `release.package_hygiene` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `release.shipped_fingerprint_match` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **46/46 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending: V6_7_6_OWNER_SMOKE.md.
- Owner smoke: Self-Build remains UNEARNED.
- Live canary: No paid/provider calls, browser/dev-server or visual smoke by builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._

## Corrective owner acceptance

 - corrective.execution.mounted_context: PROVEN
 - corrective.failover.optional_tools: PROVEN
 - corrective.execution.containment_contract: PROVEN
 - corrective.execution.claude_build_environment: PROVEN
 - corrective.artifacts.revision_lineage: PROVEN
 - corrective.execution.runtime_once: PROVEN
Prior immutable run: bench_v676_musyhykp; original failures and test-only corrections retained there. This is a production corrective reissue with a fresh final command.

## Actual final validation wall times

| Check | Seconds |
| --- | ---: |
| typecheck | 19.695 |
| deterministicSuites | 132.346 |
| productionBuild | 20.683 |
| targetedCorrections | 0.000 |
| benchQualification | 0.009 |
