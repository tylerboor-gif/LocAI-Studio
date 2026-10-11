# Qualification — LocAI-studio_v6.8.2 (v6.8.2)

**Generated 2026-10-08T15:00:48.022Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 1 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-v6.8.1-corrective-baseline (v6.8.1) | working tree | `aa72b1e9232e43f4` |
| candidate | LocAI-studio_v6.8.2 (v6.8.2) | working tree | `f47a810645f4ef38` |
| build-plan | V6_8_2_QUALIFICATION_CLAIM_DELTA.md | 8334 B | `949e55e5d08da445` |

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

Authority: `V6_8_2_QUALIFICATION_CLAIM_DELTA.md` · plan SHA `949e55e5d08da445` · claim manifest `e457189e22e7ad10` · parser `locai-plan-claim-parser-2`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `v682.surface_header.decision_lab.canonical` | yes | `PROVEN` | production-mount | production-mount |
| `v682.surface_header.test_lab.canonical` | yes | `PROVEN` | production-mount | production-mount |
| `v682.surface_header.about.canonical` | yes | `PROVEN` | production-mount | production-mount |
| `v682.topbar.about.nav_pill` | yes | `PROVEN` | production-mount | production-mount |
| `v682.workspace_shell.full_height` | yes | `PROVEN` | production-mount | production-mount |
| `v682.workspace_shell.hub.full_height` | yes | `PROVEN` | production-mount | production-mount |
| `v682.decision_lab.progressive_disclosure` | yes | `PROVEN` | production-mount | production-mount |
| `v682.decision_lab.controls.consistent` | yes | `PROVEN` | source-static | source-static |
| `v682.decision_lab.preferences.explained` | yes | `PROVEN` | production-mount | production-mount |
| `v682.decision_lab.preferences.retention_copy` | yes | `PROVEN` | production-mount | production-mount |
| `v682.decisions.pricing.service_specific` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.decisions.pricing.forecast_input_only` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.decisions.pricing.settlement` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.test_lab.layout.no_header_overlap` | yes | `PROVEN` | production-mount | production-mount |
| `v682.test_lab.bundle_action.visible` | yes | `PROVEN` | production-mount | production-mount |
| `v682.radial.nested_spatial_menu` | yes | `PROVEN` | production-mount | production-mount |
| `v682.radial.provider_accents` | yes | `PROVEN` | production-mount | production-mount |
| `v682.radial.generate_family_complete` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.radial.provider_visibility` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.tai.first_frame_liveness` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `v682.tai.controls.observable` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.roundtable.composer.economics_compact` | yes | `PROVEN` | production-mount | production-mount |
| `v682.roundtable.composer.unknown_price_pill` | yes | `PROVEN` | production-mount | production-mount |
| `v682.roundtable.policy.unknown_price_not_tool_authority` | yes | `PROVEN` | production-behavior | wire-request, production-callsite, production-behavior |
| `v682.pricing.roundtable.canonical_text_rates` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.pricing.unknown_semantics` | yes | `PROVEN` | production-behavior | production-behavior |
| `v682.popover.adaptive_size` | yes | `PROVEN` | production-mount | production-callsite, production-behavior, production-mount |
| `v682.popover.recovery.form_fit` | yes | `PROVEN` | production-mount | production-callsite, production-behavior, production-mount |
| `v682.hosted_shell.qualification.honest` | yes | `PROVEN` | production-behavior | wire-request, production-behavior |
| `v682.ui.disclosure_rule` | yes | `PROVEN` | production-mount | production-mount |
| `v682.governor.v681_integrity_preserved` | yes | `PROVEN` | production-behavior | production-behavior, production-mount |
| `v682.roundtable.shared_admission_preserved` | yes | `PROVEN` | production-behavior | wire-request, production-callsite, production-behavior |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **32/32 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending; Self-Build remains UNEARNED.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
