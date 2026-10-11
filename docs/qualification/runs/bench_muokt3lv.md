# Qualification — LocAI-studio_v6.7.0 (v6.7.0)

**Generated 2026-09-30T20:46:58.435Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 7 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-v670-NOT_PROMOTED-baseline.zip | 16569775 B | `9c8e18ed459c601d` |
| candidate | LocAI-studio_v6.7.0 (v6.7.0) | working tree | `7beb30be5f2177eb` |
| build-plan | LocAI-v670-original-plan.md | 85039 B | `d60357fd8fe19fd5` |
| build-plan-addendum | V6_7_ERRATA_1.md | 3109 B | `c3dab856cf7bdf1a` |
| build-plan-addendum | V6_7_ERRATA_2.md | 1657 B | `1ebfb2ea78df4f44` |
| build-plan-addendum | LocAI_v6_7_0_FINALIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-09-30.md | 41944 B | `c27cc90627a20db7` |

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

Authority: `LocAI-v670-original-plan.md` · plan SHA `d60357fd8fe19fd5` · claim manifest `de972f32afbe0ea2` · parser `locai-plan-claim-parser-1`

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
| `gemini.surface.projects` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `gemini.surface.roundtable` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `gemini.surface.hub` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.surface.compare_preserved` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `gemini.receipt.transport_truth` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite, production-mount |
| `gemini.image.interactions_route` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.image.local_state_default` | yes | `PROVEN` | production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.image.search_grounding` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `gemini.image.video_input` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `gemini.image.reference_contract` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `gemini.files.shared_service` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite, artifact, wire-request |
| `gemini.files.egress_receipt` | yes | `PROVEN` | production-callsite, artifact | production-callsite, production-behavior, artifact, production-mount, wire-request |
| `gemini.omni.ga_default` | yes | `PROVEN` | production-mount, wire-request | wire-request, production-callsite, production-behavior, production-mount |
| `gemini.omni.current_controls` | yes | `PROVEN` | production-mount, production-behavior, wire-request | production-mount, production-behavior, wire-request, production-callsite, artifact |
| `gemini.omni.state_policy` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `gemini.omni.local_lineage` | yes | `PROVEN` | production-callsite, artifact | production-mount, production-behavior, wire-request, production-callsite, artifact |
| `gemini.veo.duration_contract` | yes | `PROVEN` | production-mount, production-behavior, wire-request | production-mount, production-behavior, wire-request |
| `gemini.veo.constraint_validation` | yes | `PROVEN` | production-behavior | production-behavior |
| `gemini.catalog.discovery_support_split` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.pricing.current_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.usage.interactions` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `gemini.local_canonical_state` | yes | `PROVEN` | production-callsite, production-behavior | wire-request, production-callsite, production-behavior |
| `gemini.interactions.local_continuation_envelope` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | wire-request, production-callsite, production-behavior |
| `model.discovery.live_not_support` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `model.discovery.error_honesty` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `model.discovery.provider_metadata` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `model.discovery.frontier_transition` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `anthropic.sonnet_5_5.profile` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `anthropic.sonnet_5_5.thinking_contract` | yes | `PROVEN` | production-behavior, wire-request | wire-request, production-behavior |
| `anthropic.sonnet_5_5.tool_contract` | yes | `PROVEN` | production-behavior, wire-request | production-behavior, wire-request |
| `anthropic.sonnet_5_5.pricing` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `runtime.verify.production_browser_path` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `runtime.verify.receipt_diagnostics` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `runtime.verify.selftest_truth` | yes | `PROVEN` | production-behavior | production-behavior |
| `runtime.repair.exact_failure_evidence` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `hub.diagnostics.runtime_receipt_summary` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `hub.action_reachability.critical` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.selfbuild.uiux_crew` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfbuild.gemini.registered_root` | yes | `DEFERRED` | — | — |
| `selfbuild.gemini.original_immutable` | yes | `DEFERRED` | — | — |
| `selfbuild.gemini.product_path` | yes | `DEFERRED` | — | — |
| `release.package_hygiene` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `release.shipped_fingerprint_match` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `smoke.gemini.interactions` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.multimodal_tools` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.image` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.omni` | yes | `OWNER_SMOKE` | — | — |
| `smoke.gemini.veo` | yes | `OWNER_SMOKE` | — | — |
| `smoke.frontier_model.sonnet_5_5` | yes | `OWNER_SMOKE` | — | — |
| `smoke.selfbuild.runtime_reliability` | yes | `OWNER_SMOKE` | — | — |
| `model.discovery.single_lifecycle_sweep` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `model.selectability.qualified_only` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `model.selectability.surface_lifecycle` | yes | `UNPROVEN` | production-mount, production-behavior | production-callsite, production-behavior |
| `gemini.hub.continuation_envelope` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `gemini.multimodal.video_pdf_wire` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `pricing.no_neighbor_frontier_fallback` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `gemini.ui.new_models_wrap` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `gemini.ui.interact_control_parity` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `gemini.ui.no_max_tokens` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `gemini.ui.system_presets_restored` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `gemini.pricing.exact_visible` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `gemini.pricing.alias_unknown_honest` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, production-callsite, wire-request |
| `gemini.generate.current_lifecycle_models` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, wire-request, production-callsite, artifact |
| `gemini.omni.guidance_truth` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, wire-request, production-callsite, artifact |
| `gemini.locai_file_tools` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `published_pricing.lifecycle_truth` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |

**Why claims are not settled:**

- `model.selectability.surface_lifecycle` — the plan requires production-mount for this claim and no passed assertion emitted it.

**Grader integrity failures — these block RELEASE:**

- Required claim `model.discovery.single_lifecycle_sweep` (plan line 1172) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.selectability.qualified_only` (plan line 1176) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `model.selectability.surface_lifecycle` (plan line 1180) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.hub.continuation_envelope` (plan line 1184) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.multimodal.video_pdf_wire` (plan line 1188) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `pricing.no_neighbor_frontier_fallback` (plan line 1192) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.ui.new_models_wrap` (plan line 1196) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.ui.interact_control_parity` (plan line 1200) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.ui.no_max_tokens` (plan line 1204) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.ui.system_presets_restored` (plan line 1208) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.pricing.exact_visible` (plan line 1212) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.pricing.alias_unknown_honest` (plan line 1216) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.generate.current_lifecycle_models` (plan line 1220) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.omni.guidance_truth` (plan line 1224) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `gemini.locai_file_tools` (plan line 1228) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `published_pricing.lifecycle_truth` (plan line 1232) is declared by no bench case at all. Nothing in this run was capable of proving it.

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **79/83 accounted · 3 deferred**
  - Integrity: Required claim `model.discovery.single_lifecycle_sweep` (plan line 1172) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.selectability.qualified_only` (plan line 1176) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `model.selectability.surface_lifecycle` (plan line 1180) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.hub.continuation_envelope` (plan line 1184) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.multimodal.video_pdf_wire` (plan line 1188) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `pricing.no_neighbor_frontier_fallback` (plan line 1192) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.ui.new_models_wrap` (plan line 1196) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.ui.interact_control_parity` (plan line 1200) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.ui.no_max_tokens` (plan line 1204) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.ui.system_presets_restored` (plan line 1208) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.pricing.exact_visible` (plan line 1212) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.pricing.alias_unknown_honest` (plan line 1216) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.generate.current_lifecycle_models` (plan line 1220) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.omni.guidance_truth` (plan line 1224) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `gemini.locai_file_tools` (plan line 1228) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `published_pricing.lifecycle_truth` (plan line 1232) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Unimplemented required claim: model.selectability.surface_lifecycle (plan line 1180) — the plan requires production-mount for this claim and no passed assertion emitted it.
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
- Primary plan: LocAI-v670-original-plan.md · SHA d60357fd8fe19fd5c44de14e2a0c8e0282bf36023899696044a505aa0024cd4a
- Corrective addendum 1: V6_7_ERRATA_1.md · SHA c3dab856cf7bdf1a9e8e44f8f2cefbbbbd4cdd75e76599111241f288ed65eab0
- Corrective addendum 2: V6_7_ERRATA_2.md · SHA 1ebfb2ea78df4f44d0aea647eb77cd2f49422234a06273a4a0ac09dec146945f
- Corrective addendum 3: LocAI_v6_7_0_FINALIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-09-30.md · SHA c27cc90627a20db7259badc4ada368fa99086abe65d80e593b55468402128906

### Overrides
- smoke.gemini.interactions: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- smoke.gemini.multimodal_tools: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- smoke.gemini.image: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- smoke.gemini.omni: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- smoke.gemini.veo: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- smoke.frontier_model.sonnet_5_5: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- smoke.selfbuild.runtime_reliability: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- selfbuild.gemini.registered_root: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- selfbuild.gemini.original_immutable: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- selfbuild.gemini.product_path: V6_7_ERRATA_1.md (#1) overrides LocAI-v670-original-plan.md (#0)
- gemini.surface.projects: V6_7_ERRATA_2.md (#2) overrides LocAI-v670-original-plan.md (#0)
- gemini.surface.roundtable: V6_7_ERRATA_2.md (#2) overrides LocAI-v670-original-plan.md (#0)
- hub.selfbuild.uiux_crew: V6_7_ERRATA_2.md (#2) overrides LocAI-v670-original-plan.md (#0)
