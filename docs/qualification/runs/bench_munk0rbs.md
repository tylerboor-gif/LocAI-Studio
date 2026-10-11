# Qualification — LocAI-studio (v6.7.0)

**Generated 2026-09-30T03:37:09.976Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 7 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_6_6_9.zip | 16162917 B | `fc54c5fa0ffab917` |
| candidate | LocAI-studio (v6.7.0) | working tree | `0bc409ba08d2d2d1` |
| build-plan | V6_7_BUILD_PLAN_REV1.md | 95802 B | `22cab4cf297bad7b` |
| build-plan-addendum | V6_7_ERRATA_1.md | 3109 B | `c3dab856cf7bdf1a` |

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

Authority: `V6_7_BUILD_PLAN_REV1.md` · plan SHA `22cab4cf297bad7b` · claim manifest `8b87748181360b73` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `gemini.transport.resolver` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `gemini.transport.interactions_default` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.transport.generatecontent_fallback` | yes | `PROVEN` | production-callsite, wire-request | production-behavior, wire-request, production-callsite |
| `gemini.transport.veo_preserved` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite |
| `gemini.transport.api_version` | yes | `PROVEN` | production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.interactions.store_false_default` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.interactions.stateful_optin` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.interactions.step_parser` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.interactions.streaming` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.interactions.function_ids` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.interactions.builtin_tools` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite |
| `gemini.interactions.structured_output` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite |
| `gemini.legacy.function_ids` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite |
| `gemini.model.3_8_profile` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.model.thinking_level` | yes | `PROVEN` | production-mount, production-behavior, wire-request | production-behavior, wire-request, production-callsite, production-mount |
| `gemini.model.sampling_guard` | yes | `PROVEN` | production-behavior, wire-request | production-behavior, wire-request, production-callsite |
| `gemini.surface.interact` | yes | `PROVEN` | production-mount, production-callsite | production-mount, production-behavior, wire-request, production-callsite |
| `gemini.surface.projects` | yes | `UNPROVEN` | production-mount, production-callsite | production-callsite, production-behavior, wire-request |
| `gemini.surface.roundtable` | yes | `UNPROVEN` | production-mount, production-callsite | wire-request, production-callsite |
| `gemini.surface.hub` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.surface.compare_preserved` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.receipt.transport_truth` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite, production-mount |
| `gemini.image.interactions_route` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.image.local_state_default` | yes | `PROVEN` | production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.image.search_grounding` | yes | `UNPROVEN` | production-callsite, production-behavior, wire-request | — |
| `gemini.image.video_input` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.image.reference_contract` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, wire-request |
| `gemini.files.shared_service` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.files.egress_receipt` | yes | `UNPROVEN` | production-callsite, artifact | — |
| `gemini.omni.ga_default` | yes | `PROVEN` | production-mount, wire-request | wire-request, production-callsite, production-behavior, production-mount |
| `gemini.omni.current_controls` | yes | `UNPROVEN` | production-mount, production-behavior, wire-request | — |
| `gemini.omni.state_policy` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.omni.local_lineage` | yes | `UNPROVEN` | production-callsite, artifact | — |
| `gemini.veo.duration_contract` | yes | `UNPROVEN` | production-mount, production-behavior, wire-request | — |
| `gemini.veo.constraint_validation` | yes | `PROVEN` | production-behavior | production-behavior |
| `gemini.catalog.discovery_support_split` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.pricing.current_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.usage.interactions` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.local_canonical_state` | yes | `PROVEN` | production-callsite, production-behavior | wire-request, production-callsite, production-behavior |
| `gemini.interactions.local_continuation_envelope` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `model.discovery.live_not_support` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `model.discovery.error_honesty` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `model.discovery.provider_metadata` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `model.discovery.frontier_transition` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `anthropic.sonnet_5_5.profile` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `anthropic.sonnet_5_5.thinking_contract` | yes | `PROVEN` | production-behavior, wire-request | wire-request, production-behavior |
| `anthropic.sonnet_5_5.tool_contract` | yes | `UNPROVEN` | production-behavior, wire-request | — |
| `anthropic.sonnet_5_5.pricing` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `runtime.verify.production_browser_path` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `runtime.verify.receipt_diagnostics` | yes | `UNPROVEN` | production-behavior, artifact | production-behavior |
| `runtime.verify.selftest_truth` | yes | `PROVEN` | production-behavior | production-behavior |
| `runtime.repair.exact_failure_evidence` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `hub.diagnostics.runtime_receipt_summary` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `hub.action_reachability.critical` | yes | `UNPROVEN` | production-mount, production-behavior | — |
| `hub.selfbuild.uiux_crew` | yes | `UNPROVEN` | production-mount, production-behavior | production-behavior |
| `selfbuild.gemini.registered_root` | yes | `DEFERRED` | — | — |
| `selfbuild.gemini.original_immutable` | yes | `DEFERRED` | — | — |
| `selfbuild.gemini.product_path` | yes | `DEFERRED` | — | — |
| `release.package_hygiene` | yes | `UNPROVEN` | production-behavior, artifact | source-static |
| `release.shipped_fingerprint_match` | yes | `UNPROVEN` | production-behavior, artifact | source-static |
| `anthropic.sonnet_5_5.effort_lock` | yes | `PROVEN` | production-behavior, wire-request | production-behavior, wire-request |
| `anthropic.family_rules.exact_precedence` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite, wire-request |
| `gemini.alias.dynamic_never_inherits` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, wire-request, production-callsite |
| `gemini.defaults.pinned_stable` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, source-static |
| `gemini.authority.every_surface` | yes | `PROVEN` | production-mount, production-callsite, production-behavior | production-behavior, wire-request, production-callsite, production-mount, source-static |
| `gemini.authority.fallback_parity` | yes | `PROVEN` | production-behavior | production-behavior |
| `pricing.every_consumer_shared_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, source-static |
| `pricing.supported_requires_price` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.pricing.omni_ga` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite |
| `model.integration.rules_in_learn_and_integrate` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `runtime.verify.emulated_dom_label` | yes | `UNPROVEN` | production-behavior, artifact | production-behavior |
| `smoke.gemini.interactions` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.multimodal_tools` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.image` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.omni` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.veo` | yes | `OWNER_SMOKE` | — | — |
| `smoke.frontier_model.sonnet_5_5` | yes | `OWNER_SMOKE` | — | — |
| `smoke.selfbuild.runtime_reliability` | yes | `OWNER_SMOKE` | — | — |

**Why claims are not settled:**

- `gemini.surface.projects` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `gemini.surface.roundtable` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `gemini.surface.compare_preserved` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.surface.compare_preserved` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.image.search_grounding` — the plan requires production-callsite, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.image.search_grounding` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.image.video_input` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.image.video_input` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.files.shared_service` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.files.shared_service` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.files.egress_receipt` — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
- `gemini.files.egress_receipt` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.omni.current_controls` — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.omni.current_controls` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.omni.local_lineage` — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
- `gemini.omni.local_lineage` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.veo.duration_contract` — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.veo.duration_contract` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `model.discovery.provider_metadata` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `model.discovery.provider_metadata` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `anthropic.sonnet_5_5.tool_contract` — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
- `anthropic.sonnet_5_5.tool_contract` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `runtime.verify.receipt_diagnostics` — the plan requires artifact for this claim and no passed assertion emitted it.
- `hub.diagnostics.runtime_receipt_summary` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `hub.diagnostics.runtime_receipt_summary` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `hub.action_reachability.critical` — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
- `hub.action_reachability.critical` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `hub.selfbuild.uiux_crew` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `release.package_hygiene` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `release.package_hygiene` — Only source-static evidence was emitted. Static inspection and helper calls cannot satisfy production-behavior, artifact.
- `release.shipped_fingerprint_match` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `release.shipped_fingerprint_match` — Only source-static evidence was emitted. Static inspection and helper calls cannot satisfy production-behavior, artifact.
- `runtime.verify.emulated_dom_label` — the plan requires artifact for this claim and no passed assertion emitted it.

**Grader integrity failures — these block RELEASE:**

- Required claim `gemini.surface.compare_preserved` (plan line 2362) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.image.search_grounding` (plan line 2378) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.image.video_input` (plan line 2382) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.files.shared_service` (plan line 2390) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.files.egress_receipt` (plan line 2394) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.omni.current_controls` (plan line 2402) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.omni.local_lineage` (plan line 2410) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.veo.duration_contract` (plan line 2414) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.discovery.provider_metadata` (plan line 2450) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `anthropic.sonnet_5_5.tool_contract` (plan line 2466) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `hub.diagnostics.runtime_receipt_summary` (plan line 2490) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `hub.action_reachability.critical` (plan line 2494) is declared by no bench case at all. Nothing in this run was capable of proving it.

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **56/78 accounted · 3 deferred**
  - Integrity: Required claim `gemini.surface.compare_preserved` (plan line 2362) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.image.search_grounding` (plan line 2378) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.image.video_input` (plan line 2382) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.files.shared_service` (plan line 2390) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.files.egress_receipt` (plan line 2394) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.omni.current_controls` (plan line 2402) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.omni.local_lineage` (plan line 2410) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.veo.duration_contract` (plan line 2414) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.discovery.provider_metadata` (plan line 2450) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `anthropic.sonnet_5_5.tool_contract` (plan line 2466) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `hub.diagnostics.runtime_receipt_summary` (plan line 2490) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `hub.action_reachability.critical` (plan line 2494) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Unimplemented required claim: gemini.surface.projects (plan line 2350) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.surface.roundtable (plan line 2354) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.surface.compare_preserved (plan line 2362) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.image.search_grounding (plan line 2378) — the plan requires production-callsite, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.image.video_input (plan line 2382) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.files.shared_service (plan line 2390) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.files.egress_receipt (plan line 2394) — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.omni.current_controls (plan line 2402) — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.omni.local_lineage (plan line 2410) — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.veo.duration_contract (plan line 2414) — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: model.discovery.provider_metadata (plan line 2450) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: anthropic.sonnet_5_5.tool_contract (plan line 2466) — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: runtime.verify.receipt_diagnostics (plan line 2478) — the plan requires artifact for this claim and no passed assertion emitted it.
  - Unimplemented required claim: hub.diagnostics.runtime_receipt_summary (plan line 2490) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: hub.action_reachability.critical (plan line 2494) — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: hub.selfbuild.uiux_crew (plan line 2498) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: release.package_hygiene (plan line 2514) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: release.shipped_fingerprint_match (plan line 2518) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: runtime.verify.emulated_dom_label (plan line 2563) — the plan requires artifact for this claim and no passed assertion emitted it.
- Lanes still ran: 19 proven, 0 contradicted, 0 unproven.

## Explicit deferments

- selfbuild.gemini.registered_root — Errata 1 (owner, 2026-09-29): v6.7 was built through the approved cloud-recovery path, not a Self-Build run. UNEARNED until a registered-root Self-Build of the finished product proves it. v6.7 does not claim the Self-Build benchmark.
- selfbuild.gemini.original_immutable — Errata 1 (owner, 2026-09-29): v6.7 was built through the approved cloud-recovery path, not a Self-Build run. UNEARNED until a registered-root Self-Build of the finished product proves it. v6.7 does not claim the Self-Build benchmark.
- selfbuild.gemini.product_path — Errata 1 (owner, 2026-09-29): v6.7 was built through the approved cloud-recovery path, not a Self-Build run. UNEARNED until a registered-root Self-Build of the finished product proves it. v6.7 does not claim the Self-Build benchmark.

## Needs a person

- Owner smoke: smoke.gemini.interactions
- Owner smoke: smoke.gemini.multimodal_tools
- Owner smoke: smoke.gemini.image
- Owner smoke: smoke.gemini.omni
- Owner smoke: smoke.gemini.veo
- Owner smoke: smoke.frontier_model.sonnet_5_5
- Owner smoke: smoke.selfbuild.runtime_reliability
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._


## Build contract
- Primary plan: V6_7_BUILD_PLAN_REV1.md · SHA 22cab4cf297bad7bd2805f582a7e10417d5d66f9378a94c8232925a9c88dfcec
- Corrective addendum 1: V6_7_ERRATA_1.md · SHA c3dab856cf7bdf1a9e8e44f8f2cefbbbbd4cdd75e76599111241f288ed65eab0

### Overrides
- smoke.gemini.interactions: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- smoke.gemini.multimodal_tools: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- smoke.gemini.image: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- smoke.gemini.omni: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- smoke.gemini.veo: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- smoke.frontier_model.sonnet_5_5: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- smoke.selfbuild.runtime_reliability: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- selfbuild.gemini.registered_root: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- selfbuild.gemini.original_immutable: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
- selfbuild.gemini.product_path: V6_7_ERRATA_1.md (#1) overrides V6_7_BUILD_PLAN_REV1.md (#0)
