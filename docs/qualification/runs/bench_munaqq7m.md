# Qualification — LocAI-studio (v6.7.0)

**Generated 2026-09-29T23:17:25.426Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 0 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_6_6_9.zip | 16162917 B | `fc54c5fa0ffab917` |
| candidate | LocAI-studio (v6.7.0) | working tree | `ea4ba4c2c1810f47` |
| build-plan | V6_7_BUILD_PLAN_REV1.md | 95802 B | `22cab4cf297bad7b` |
| build-plan-addendum | V6_7_ADDENDUM_B.md | 2589 B | `c8bc2c1028fb8ce3` |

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
| `gemini.transport.interactions_default` | yes | `UNPROVEN` | production-callsite, wire-request | wire-request, production-behavior |
| `gemini.transport.generatecontent_fallback` | yes | `UNPROVEN` | production-callsite, wire-request | production-behavior |
| `gemini.transport.veo_preserved` | yes | `UNPROVEN` | production-callsite, wire-request | — |
| `gemini.transport.api_version` | yes | `UNPROVEN` | production-behavior, wire-request | production-behavior |
| `gemini.interactions.store_false_default` | yes | `UNPROVEN` | production-callsite, wire-request | wire-request, production-behavior |
| `gemini.interactions.stateful_optin` | yes | `UNPROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-behavior |
| `gemini.interactions.step_parser` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior |
| `gemini.interactions.streaming` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior |
| `gemini.interactions.function_ids` | yes | `UNPROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-behavior |
| `gemini.interactions.builtin_tools` | yes | `UNPROVEN` | production-callsite, wire-request | wire-request |
| `gemini.interactions.structured_output` | yes | `UNPROVEN` | production-callsite, wire-request | wire-request |
| `gemini.legacy.function_ids` | yes | `UNPROVEN` | production-callsite, wire-request | — |
| `gemini.model.3_8_profile` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.model.thinking_level` | yes | `UNPROVEN` | production-mount, production-behavior, wire-request | — |
| `gemini.model.sampling_guard` | yes | `UNPROVEN` | production-behavior, wire-request | — |
| `gemini.surface.interact` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `gemini.surface.projects` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `gemini.surface.roundtable` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `gemini.surface.hub` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.surface.compare_preserved` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.receipt.transport_truth` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior, production-mount |
| `gemini.image.interactions_route` | yes | `UNPROVEN` | production-callsite, wire-request | — |
| `gemini.image.local_state_default` | yes | `UNPROVEN` | production-behavior, wire-request | — |
| `gemini.image.search_grounding` | yes | `UNPROVEN` | production-callsite, production-behavior, wire-request | — |
| `gemini.image.video_input` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.image.reference_contract` | yes | `UNPROVEN` | production-mount, production-behavior | — |
| `gemini.files.shared_service` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.files.egress_receipt` | yes | `UNPROVEN` | production-callsite, artifact | — |
| `gemini.omni.ga_default` | yes | `UNPROVEN` | production-mount, wire-request | — |
| `gemini.omni.current_controls` | yes | `UNPROVEN` | production-mount, production-behavior, wire-request | — |
| `gemini.omni.state_policy` | yes | `UNPROVEN` | production-callsite, production-behavior, wire-request | — |
| `gemini.omni.local_lineage` | yes | `UNPROVEN` | production-callsite, artifact | — |
| `gemini.veo.duration_contract` | yes | `UNPROVEN` | production-mount, production-behavior, wire-request | — |
| `gemini.veo.constraint_validation` | yes | `UNPROVEN` | production-behavior | — |
| `gemini.catalog.discovery_support_split` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.pricing.current_authority` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.usage.interactions` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior |
| `gemini.local_canonical_state` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `gemini.interactions.local_continuation_envelope` | yes | `UNPROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-behavior |
| `model.discovery.live_not_support` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `model.discovery.error_honesty` | yes | `UNPROVEN` | production-mount, production-behavior | — |
| `model.discovery.provider_metadata` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `model.discovery.frontier_transition` | yes | `UNPROVEN` | production-mount, production-behavior | — |
| `anthropic.sonnet_5_5.profile` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `anthropic.sonnet_5_5.thinking_contract` | yes | `UNPROVEN` | production-behavior, wire-request | — |
| `anthropic.sonnet_5_5.tool_contract` | yes | `UNPROVEN` | production-behavior, wire-request | — |
| `anthropic.sonnet_5_5.pricing` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `runtime.verify.production_browser_path` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `runtime.verify.receipt_diagnostics` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `runtime.verify.selftest_truth` | yes | `UNPROVEN` | production-behavior | — |
| `runtime.repair.exact_failure_evidence` | yes | `UNPROVEN` | production-callsite, production-behavior | — |
| `hub.diagnostics.runtime_receipt_summary` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `hub.action_reachability.critical` | yes | `UNPROVEN` | production-mount, production-behavior | — |
| `hub.selfbuild.uiux_crew` | yes | `UNPROVEN` | production-mount, production-behavior | — |
| `selfbuild.gemini.registered_root` | yes | `UNPROVEN` | production-callsite, artifact | — |
| `selfbuild.gemini.original_immutable` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `selfbuild.gemini.product_path` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `release.package_hygiene` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `release.shipped_fingerprint_match` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `anthropic.sonnet_5_5.effort_lock` | yes | `PROVEN` | production-behavior, wire-request | production-behavior, wire-request |
| `anthropic.family_rules.exact_precedence` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior, wire-request |
| `gemini.alias.dynamic_never_inherits` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior, wire-request |
| `gemini.defaults.pinned_stable` | yes | `UNPROVEN` | production-mount, production-behavior | production-behavior, wire-request, source-static |
| `gemini.authority.every_surface` | yes | `UNPROVEN` | production-mount, production-callsite, production-behavior | production-behavior, wire-request, production-mount, source-static |
| `gemini.authority.fallback_parity` | yes | `UNPROVEN` | production-behavior | — |
| `pricing.every_consumer_shared_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, source-static, production-mount |
| `pricing.supported_requires_price` | yes | `UNPROVEN` | production-callsite, production-behavior | production-behavior |
| `gemini.pricing.omni_ga` | yes | `UNPROVEN` | production-behavior | — |
| `model.integration.rules_in_learn_and_integrate` | yes | `UNPROVEN` | production-mount, production-behavior | production-mount |
| `runtime.verify.emulated_dom_label` | yes | `UNPROVEN` | production-behavior, artifact | — |
| `smoke.gemini.interactions` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.gemini.multimodal_tools` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.gemini.image` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.gemini.omni` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.gemini.veo` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.frontier_model.sonnet_5_5` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.selfbuild.runtime_reliability` | yes | `UNPROVEN` | production-mount, production-callsite, artifact | — |

**Why claims are not settled:**

- `gemini.transport.interactions_default` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.transport.generatecontent_fallback` — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
- `gemini.transport.veo_preserved` — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
- `gemini.transport.veo_preserved` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.transport.api_version` — the plan requires wire-request for this claim and no passed assertion emitted it.
- `gemini.interactions.store_false_default` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.interactions.stateful_optin` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.interactions.step_parser` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.interactions.streaming` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.interactions.function_ids` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.interactions.builtin_tools` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.interactions.structured_output` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.legacy.function_ids` — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
- `gemini.legacy.function_ids` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.model.3_8_profile` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.model.3_8_profile` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.model.thinking_level` — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.model.thinking_level` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.model.sampling_guard` — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.model.sampling_guard` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.surface.interact` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `gemini.surface.interact` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.surface.projects` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `gemini.surface.projects` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.surface.roundtable` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `gemini.surface.roundtable` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.surface.hub` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.surface.hub` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.surface.compare_preserved` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.surface.compare_preserved` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.receipt.transport_truth` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.image.interactions_route` — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
- `gemini.image.interactions_route` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.image.local_state_default` — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.image.local_state_default` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.image.search_grounding` — the plan requires production-callsite, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.image.search_grounding` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.image.video_input` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.image.video_input` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.image.reference_contract` — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
- `gemini.image.reference_contract` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.files.shared_service` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.files.shared_service` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.files.egress_receipt` — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
- `gemini.files.egress_receipt` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.omni.ga_default` — the plan requires production-mount, wire-request for this claim and no passed assertion emitted them.
- `gemini.omni.ga_default` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.omni.current_controls` — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.omni.current_controls` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.omni.state_policy` — the plan requires production-callsite, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.omni.state_policy` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.omni.local_lineage` — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
- `gemini.omni.local_lineage` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.veo.duration_contract` — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
- `gemini.veo.duration_contract` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.veo.constraint_validation` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `gemini.veo.constraint_validation` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.catalog.discovery_support_split` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.catalog.discovery_support_split` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.pricing.current_authority` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.pricing.current_authority` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.usage.interactions` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.local_canonical_state` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `gemini.local_canonical_state` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `gemini.interactions.local_continuation_envelope` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `model.discovery.live_not_support` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `model.discovery.live_not_support` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `model.discovery.error_honesty` — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
- `model.discovery.error_honesty` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `model.discovery.provider_metadata` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `model.discovery.provider_metadata` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `model.discovery.frontier_transition` — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
- `model.discovery.frontier_transition` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `anthropic.sonnet_5_5.profile` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `anthropic.sonnet_5_5.profile` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `anthropic.sonnet_5_5.thinking_contract` — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
- `anthropic.sonnet_5_5.thinking_contract` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `anthropic.sonnet_5_5.tool_contract` — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
- `anthropic.sonnet_5_5.tool_contract` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `anthropic.sonnet_5_5.pricing` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `anthropic.sonnet_5_5.pricing` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `runtime.verify.production_browser_path` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `runtime.verify.production_browser_path` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `runtime.verify.receipt_diagnostics` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `runtime.verify.receipt_diagnostics` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `runtime.verify.selftest_truth` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `runtime.verify.selftest_truth` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `runtime.repair.exact_failure_evidence` — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
- `runtime.repair.exact_failure_evidence` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `hub.diagnostics.runtime_receipt_summary` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `hub.diagnostics.runtime_receipt_summary` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `hub.action_reachability.critical` — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
- `hub.action_reachability.critical` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `hub.selfbuild.uiux_crew` — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
- `hub.selfbuild.uiux_crew` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `selfbuild.gemini.registered_root` — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
- `selfbuild.gemini.registered_root` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `selfbuild.gemini.original_immutable` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `selfbuild.gemini.original_immutable` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `selfbuild.gemini.product_path` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `selfbuild.gemini.product_path` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `release.package_hygiene` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `release.package_hygiene` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `release.shipped_fingerprint_match` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `release.shipped_fingerprint_match` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `anthropic.family_rules.exact_precedence` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.alias.dynamic_never_inherits` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.defaults.pinned_stable` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `gemini.defaults.pinned_stable` — Only source-static evidence was emitted. Static inspection and helper calls cannot satisfy production-mount.
- `gemini.authority.every_surface` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.authority.every_surface` — Only source-static evidence was emitted. Static inspection and helper calls cannot satisfy production-callsite.
- `gemini.authority.fallback_parity` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `gemini.authority.fallback_parity` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `pricing.supported_requires_price` — the plan requires production-callsite for this claim and no passed assertion emitted it.
- `gemini.pricing.omni_ga` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `gemini.pricing.omni_ga` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `model.integration.rules_in_learn_and_integrate` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `runtime.verify.emulated_dom_label` — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
- `runtime.verify.emulated_dom_label` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.gemini.interactions` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.gemini.interactions` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.gemini.multimodal_tools` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.gemini.multimodal_tools` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.gemini.image` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.gemini.image` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.gemini.omni` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.gemini.omni` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.gemini.veo` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.gemini.veo` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.frontier_model.sonnet_5_5` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.frontier_model.sonnet_5_5` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.selfbuild.runtime_reliability` — the plan requires production-mount, production-callsite, artifact for this claim and no passed assertion emitted them.
- `smoke.selfbuild.runtime_reliability` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.

**Grader integrity failures — these block RELEASE:**

- Required claim `gemini.transport.resolver` (plan line 2282) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.transport.interactions_default` (plan line 2286) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.transport.generatecontent_fallback` (plan line 2290) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.transport.veo_preserved` (plan line 2294) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.transport.api_version` (plan line 2298) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.store_false_default` (plan line 2302) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.stateful_optin` (plan line 2306) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.step_parser` (plan line 2310) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.streaming` (plan line 2314) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.function_ids` (plan line 2318) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.builtin_tools` (plan line 2322) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.structured_output` (plan line 2326) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.legacy.function_ids` (plan line 2330) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.model.3_8_profile` (plan line 2334) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.model.thinking_level` (plan line 2338) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.model.sampling_guard` (plan line 2342) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.surface.interact` (plan line 2346) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.surface.projects` (plan line 2350) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.surface.roundtable` (plan line 2354) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.surface.hub` (plan line 2358) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.surface.compare_preserved` (plan line 2362) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.receipt.transport_truth` (plan line 2366) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.image.interactions_route` (plan line 2370) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.image.local_state_default` (plan line 2374) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.image.search_grounding` (plan line 2378) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.image.video_input` (plan line 2382) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.image.reference_contract` (plan line 2386) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.files.shared_service` (plan line 2390) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.files.egress_receipt` (plan line 2394) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.omni.ga_default` (plan line 2398) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.omni.current_controls` (plan line 2402) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.omni.state_policy` (plan line 2406) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.omni.local_lineage` (plan line 2410) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.veo.duration_contract` (plan line 2414) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.veo.constraint_validation` (plan line 2418) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.catalog.discovery_support_split` (plan line 2422) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.pricing.current_authority` (plan line 2426) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.usage.interactions` (plan line 2430) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.local_canonical_state` (plan line 2434) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.interactions.local_continuation_envelope` (plan line 2438) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.discovery.live_not_support` (plan line 2442) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.discovery.error_honesty` (plan line 2446) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.discovery.provider_metadata` (plan line 2450) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.discovery.frontier_transition` (plan line 2454) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `anthropic.sonnet_5_5.profile` (plan line 2458) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `anthropic.sonnet_5_5.thinking_contract` (plan line 2462) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `anthropic.sonnet_5_5.tool_contract` (plan line 2466) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `anthropic.sonnet_5_5.pricing` (plan line 2470) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `runtime.verify.production_browser_path` (plan line 2474) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `runtime.verify.receipt_diagnostics` (plan line 2478) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `runtime.verify.selftest_truth` (plan line 2482) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `runtime.repair.exact_failure_evidence` (plan line 2486) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `hub.diagnostics.runtime_receipt_summary` (plan line 2490) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `hub.action_reachability.critical` (plan line 2494) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `hub.selfbuild.uiux_crew` (plan line 2498) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.gemini.registered_root` (plan line 2502) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.gemini.original_immutable` (plan line 2506) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.gemini.product_path` (plan line 2510) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `release.package_hygiene` (plan line 2514) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `release.shipped_fingerprint_match` (plan line 2518) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `anthropic.sonnet_5_5.effort_lock` (plan line 2523) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `anthropic.family_rules.exact_precedence` (plan line 2527) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.alias.dynamic_never_inherits` (plan line 2531) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.defaults.pinned_stable` (plan line 2535) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.authority.every_surface` (plan line 2539) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.authority.fallback_parity` (plan line 2543) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `pricing.every_consumer_shared_authority` (plan line 2547) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `pricing.supported_requires_price` (plan line 2551) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.pricing.omni_ga` (plan line 2555) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.integration.rules_in_learn_and_integrate` (plan line 2559) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `runtime.verify.emulated_dom_label` (plan line 2563) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.gemini.interactions` (plan line 2567) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.gemini.multimodal_tools` (plan line 2572) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.gemini.image` (plan line 2577) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.gemini.omni` (plan line 2582) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.gemini.veo` (plan line 2587) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.frontier_model.sonnet_5_5` (plan line 2592) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.selfbuild.runtime_reliability` (plan line 2597) is declared by no bench case at all. Nothing in this run was capable of proving it.

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **3/78 accounted · 0 deferred**
  - Integrity: Required claim `gemini.transport.resolver` (plan line 2282) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.transport.interactions_default` (plan line 2286) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.transport.generatecontent_fallback` (plan line 2290) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.transport.veo_preserved` (plan line 2294) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.transport.api_version` (plan line 2298) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.store_false_default` (plan line 2302) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.stateful_optin` (plan line 2306) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.step_parser` (plan line 2310) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.streaming` (plan line 2314) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.function_ids` (plan line 2318) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.builtin_tools` (plan line 2322) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.structured_output` (plan line 2326) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.legacy.function_ids` (plan line 2330) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.model.3_8_profile` (plan line 2334) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.model.thinking_level` (plan line 2338) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.model.sampling_guard` (plan line 2342) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.surface.interact` (plan line 2346) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.surface.projects` (plan line 2350) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.surface.roundtable` (plan line 2354) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.surface.hub` (plan line 2358) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.surface.compare_preserved` (plan line 2362) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.receipt.transport_truth` (plan line 2366) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.image.interactions_route` (plan line 2370) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.image.local_state_default` (plan line 2374) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.image.search_grounding` (plan line 2378) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.image.video_input` (plan line 2382) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.image.reference_contract` (plan line 2386) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.files.shared_service` (plan line 2390) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.files.egress_receipt` (plan line 2394) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.omni.ga_default` (plan line 2398) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.omni.current_controls` (plan line 2402) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.omni.state_policy` (plan line 2406) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.omni.local_lineage` (plan line 2410) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.veo.duration_contract` (plan line 2414) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.veo.constraint_validation` (plan line 2418) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.catalog.discovery_support_split` (plan line 2422) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.pricing.current_authority` (plan line 2426) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.usage.interactions` (plan line 2430) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.local_canonical_state` (plan line 2434) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.interactions.local_continuation_envelope` (plan line 2438) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.discovery.live_not_support` (plan line 2442) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.discovery.error_honesty` (plan line 2446) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.discovery.provider_metadata` (plan line 2450) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.discovery.frontier_transition` (plan line 2454) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `anthropic.sonnet_5_5.profile` (plan line 2458) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `anthropic.sonnet_5_5.thinking_contract` (plan line 2462) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `anthropic.sonnet_5_5.tool_contract` (plan line 2466) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `anthropic.sonnet_5_5.pricing` (plan line 2470) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `runtime.verify.production_browser_path` (plan line 2474) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `runtime.verify.receipt_diagnostics` (plan line 2478) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `runtime.verify.selftest_truth` (plan line 2482) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `runtime.repair.exact_failure_evidence` (plan line 2486) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `hub.diagnostics.runtime_receipt_summary` (plan line 2490) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `hub.action_reachability.critical` (plan line 2494) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `hub.selfbuild.uiux_crew` (plan line 2498) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.gemini.registered_root` (plan line 2502) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.gemini.original_immutable` (plan line 2506) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.gemini.product_path` (plan line 2510) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `release.package_hygiene` (plan line 2514) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `release.shipped_fingerprint_match` (plan line 2518) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `anthropic.sonnet_5_5.effort_lock` (plan line 2523) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `anthropic.family_rules.exact_precedence` (plan line 2527) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.alias.dynamic_never_inherits` (plan line 2531) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.defaults.pinned_stable` (plan line 2535) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.authority.every_surface` (plan line 2539) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.authority.fallback_parity` (plan line 2543) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `pricing.every_consumer_shared_authority` (plan line 2547) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `pricing.supported_requires_price` (plan line 2551) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.pricing.omni_ga` (plan line 2555) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.integration.rules_in_learn_and_integrate` (plan line 2559) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `runtime.verify.emulated_dom_label` (plan line 2563) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.gemini.interactions` (plan line 2567) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.gemini.multimodal_tools` (plan line 2572) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.gemini.image` (plan line 2577) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.gemini.omni` (plan line 2582) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.gemini.veo` (plan line 2587) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.frontier_model.sonnet_5_5` (plan line 2592) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.selfbuild.runtime_reliability` (plan line 2597) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Unimplemented required claim: gemini.transport.interactions_default (plan line 2286) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.transport.generatecontent_fallback (plan line 2290) — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.transport.veo_preserved (plan line 2294) — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.transport.api_version (plan line 2298) — the plan requires wire-request for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.interactions.store_false_default (plan line 2302) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.interactions.stateful_optin (plan line 2306) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.interactions.step_parser (plan line 2310) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.interactions.streaming (plan line 2314) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.interactions.function_ids (plan line 2318) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.interactions.builtin_tools (plan line 2322) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.interactions.structured_output (plan line 2326) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.legacy.function_ids (plan line 2330) — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.model.3_8_profile (plan line 2334) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.model.thinking_level (plan line 2338) — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.model.sampling_guard (plan line 2342) — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.surface.interact (plan line 2346) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.surface.projects (plan line 2350) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.surface.roundtable (plan line 2354) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.surface.hub (plan line 2358) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.surface.compare_preserved (plan line 2362) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.receipt.transport_truth (plan line 2366) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.image.interactions_route (plan line 2370) — the plan requires production-callsite, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.image.local_state_default (plan line 2374) — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.image.search_grounding (plan line 2378) — the plan requires production-callsite, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.image.video_input (plan line 2382) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.image.reference_contract (plan line 2386) — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.files.shared_service (plan line 2390) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.files.egress_receipt (plan line 2394) — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.omni.ga_default (plan line 2398) — the plan requires production-mount, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.omni.current_controls (plan line 2402) — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.omni.state_policy (plan line 2406) — the plan requires production-callsite, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.omni.local_lineage (plan line 2410) — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.veo.duration_contract (plan line 2414) — the plan requires production-mount, production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.veo.constraint_validation (plan line 2418) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.catalog.discovery_support_split (plan line 2422) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.pricing.current_authority (plan line 2426) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.usage.interactions (plan line 2430) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.local_canonical_state (plan line 2434) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: gemini.interactions.local_continuation_envelope (plan line 2438) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: model.discovery.live_not_support (plan line 2442) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: model.discovery.error_honesty (plan line 2446) — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: model.discovery.provider_metadata (plan line 2450) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: model.discovery.frontier_transition (plan line 2454) — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: anthropic.sonnet_5_5.profile (plan line 2458) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: anthropic.sonnet_5_5.thinking_contract (plan line 2462) — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: anthropic.sonnet_5_5.tool_contract (plan line 2466) — the plan requires production-behavior, wire-request for this claim and no passed assertion emitted them.
  - Unimplemented required claim: anthropic.sonnet_5_5.pricing (plan line 2470) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: runtime.verify.production_browser_path (plan line 2474) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: runtime.verify.receipt_diagnostics (plan line 2478) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: runtime.verify.selftest_truth (plan line 2482) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: runtime.repair.exact_failure_evidence (plan line 2486) — the plan requires production-callsite, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: hub.diagnostics.runtime_receipt_summary (plan line 2490) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: hub.action_reachability.critical (plan line 2494) — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: hub.selfbuild.uiux_crew (plan line 2498) — the plan requires production-mount, production-behavior for this claim and no passed assertion emitted them.
  - Unimplemented required claim: selfbuild.gemini.registered_root (plan line 2502) — the plan requires production-callsite, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: selfbuild.gemini.original_immutable (plan line 2506) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: selfbuild.gemini.product_path (plan line 2510) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: release.package_hygiene (plan line 2514) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: release.shipped_fingerprint_match (plan line 2518) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: anthropic.family_rules.exact_precedence (plan line 2527) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.alias.dynamic_never_inherits (plan line 2531) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.defaults.pinned_stable (plan line 2535) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.authority.every_surface (plan line 2539) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.authority.fallback_parity (plan line 2543) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: pricing.supported_requires_price (plan line 2551) — the plan requires production-callsite for this claim and no passed assertion emitted it.
  - Unimplemented required claim: gemini.pricing.omni_ga (plan line 2555) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: model.integration.rules_in_learn_and_integrate (plan line 2559) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: runtime.verify.emulated_dom_label (plan line 2563) — the plan requires production-behavior, artifact for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.gemini.interactions (plan line 2567) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.gemini.multimodal_tools (plan line 2572) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.gemini.image (plan line 2577) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.gemini.omni (plan line 2582) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.gemini.veo (plan line 2587) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.frontier_model.sonnet_5_5 (plan line 2592) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.selfbuild.runtime_reliability (plan line 2597) — the plan requires production-mount, production-callsite, artifact for this claim and no passed assertion emitted them.
- Lanes still ran: 19 proven, 0 contradicted, 0 unproven.

## Needs a person

- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
