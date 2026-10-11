# Qualification — LocAI-studio_v6.7.9 (v6.7.9)

**Generated 2026-10-05T20:39:47.616Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 1 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_7_8.zip | 19225522 B | `4df33b171facc286` |
| candidate | LocAI-studio_v6.7.9 (v6.7.9) | working tree | `4faa58fc28694e49` |
| build-plan | LocAI_v6_7_9_HUB_PRODUCT_TRUTH_STERLING_CLOSURE_BUILD_PLAN_2026-10-05.md | 61466 B | `fa9f9f166c85bb3f` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| package.json and APP_VERSION agree | `PROVEN` | command: `node scripts/check-version.mjs` (Actual command 2026-10-05T20:35:28.299Z → 2026-10-05T20:35:28.427Z; exit 0; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/version-release-final.log / docs/qualification/v6.7.9-final/version-release-final.assertions.jsonl) |
| TypeScript typecheck passes | `PROVEN` | command: `npm run typecheck` (Actual command 2026-10-05T20:35:28.502Z → 2026-10-05T20:35:50.817Z; exit 0; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/typecheck-release-final.log / docs/qualification/v6.7.9-final/typecheck-release-final.assertions.jsonl) |
| Production build succeeds | `PROVEN` | command: `npm run build` (Actual command 2026-10-05T20:39:11.085Z → 2026-10-05T20:39:35.701Z; exit 0; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/build-final.log / docs/qualification/v6.7.9-final/build-final.assertions.jsonl) |
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated hub-execution subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated planner-routing subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated provider-wire subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated model-discovery subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated exact-models subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated pricing subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated ui-honesty subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated surface-parity subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated storage-integrity subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated artifact-contracts subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated recovery-review subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated artifact-runtime subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated work-queue subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated mounted-ui subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated benchmark-canaries subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test` (Actual command 2026-10-05T20:36:18.222Z → 2026-10-05T20:39:00.393Z; exit 0; populated bench-integrity subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.9-final/full-tests-release-final.log / docs/qualification/v6.7.9-final/full-tests-release-final.assertions.jsonl) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_7_9_HUB_PRODUCT_TRUTH_STERLING_CLOSURE_BUILD_PLAN_2026-10-05.md` · plan SHA `fa9f9f166c85bb3f` · claim manifest `016500ea4a1a913b` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `hub.approval.typed_blockers` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior, production-mount |
| `hub.approval.resolver_reachability` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.approval.standalone_no_fake_claim_gate` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.action_reachability.semantic` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.execution.task_scoped_egress` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `hub.execution.offline_verification_isolated` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `hub.diagnostics.approval_truth` | yes | `PROVEN` | production-behavior | production-behavior |
| `hub.recovery.single_policy_authority` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior |
| `hub.ui.draft_columns_independent` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.ui.crew_information_hierarchy` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.ui.mission_action_hierarchy` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.ui.plan_spend_cluster` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `hub.files.single_authority` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `accounts.connections.shared_surface` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `accounts.provider_chassis.unified` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `alibaba.discovery.production_catalog_path` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-mount, production-behavior, wire-request |
| `pricing.alibaba.qwen_image_21_tokyo_exact` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `pricing.interact_generate.no_unknown_selectable` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `generate.alibaba.numeric_estimates` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `generate.alibaba.model_neutral_header` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `generate.alibaba.model_aware_tips` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `generate.alibaba.source_wells_stable` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `generate.negative_prompt.shared_behavior` | yes | `PROVEN` | production-mount, production-behavior, wire-request | production-mount, production-behavior, wire-request |
| `billing.reconciliation.separate_truth` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-mount, production-behavior |
| `squad.capability_query.existing_authority` | yes | `PROVEN` | production-callsite, production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `ledger.leaderboard.3d_evidence_truth` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `ledger.leaderboard.accessible_fallback` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `ledger.leaderboard.table_readability` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `qualification.no_proxy_pass` | yes | `PROVEN` | production-behavior | production-behavior |

**Why claims are not settled:**

- `hub.approval.typed_blockers` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `hub.recovery.single_policy_authority` — the plan requires production-callsite for this claim and no passed assertion emitted it.

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **27/29 accounted · 0 deferred**
  - Unimplemented required claim: hub.approval.typed_blockers (plan line 2140) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: hub.recovery.single_policy_authority (plan line 2168) — the plan requires production-callsite for this claim and no passed assertion emitted it.
- Lanes still ran: 19 proven, 0 contradicted, 0 unproven.

## Needs a person

- Owner smoke: Owner visual/live promotion pending; Self-Build remains UNEARNED.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
