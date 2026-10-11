# Qualification — LocAI-studio_v6.7.7 (v6.7.7)

**Generated 2026-10-04T18:55:43.264Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 1 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-v677-original-release.zip | 17798524 B | `28ec0caaa48ee721` |
| candidate | LocAI-studio_v6.7.7 (v6.7.7) | working tree | `d1c484e37a8d596d` |
| build-plan | LocAI_v6_7_7_HUB_AUTONOMY_PROVIDER_EXECUTION_ACCOUNTS_MODERNIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md | 59018 B | `9ac2594d4d4d8f60` |
| build-plan-addendum | V6_7_7_CHANGELOG.md | 13900 B | `9aff6b0d5163df76` |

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

Authority: `LocAI_v6_7_7_HUB_AUTONOMY_PROVIDER_EXECUTION_ACCOUNTS_MODERNIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md` · plan SHA `9ac2594d4d4d8f60` · claim manifest `d7a21d056eb4ad35` · parser `locai-owner-acceptance-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `owner.01.01` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-callsite |
| `owner.01.02` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-callsite |
| `owner.01.03` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-callsite, production-mount |
| `owner.01.04` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-callsite |
| `owner.01.05` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.02.01` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.02.02` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.02.03` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.02.04` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.02.05` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.02.06` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.02.07` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.02.08` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `owner.03.01` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-mount |
| `owner.03.02` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-mount |
| `owner.03.03` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.03.04` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-mount |
| `owner.03.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.03.06` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.03.07` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.04.01` | yes | `PROVEN` | production-behavior | production-mount, production-callsite, production-behavior |
| `owner.04.02` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request, production-mount |
| `owner.04.03` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request, production-mount |
| `owner.05.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.05.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.05.03` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite, production-mount |
| `owner.05.04` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite, production-mount, wire-request |
| `owner.05.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.05.06` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite, production-mount |
| `owner.05.07` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.05.08` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.05.09` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.05.10` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.05.11` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.06.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.06.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.06.03` | yes | `PROVEN` | production-behavior | production-behavior, production-mount |
| `owner.06.04` | yes | `PROVEN` | production-behavior | production-behavior, production-mount |
| `owner.07.01` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `owner.07.02` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `owner.07.03` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `owner.07.04` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `owner.07.05` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `owner.07.06` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `owner.07.07` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `owner.07.08` | yes | `PROVEN` | artifact | artifact, production-mount, production-behavior |
| `reissue.accounts.credentials` | yes | `PROVEN` | production-mount, production-behavior, wire-request | production-mount, production-behavior, wire-request |
| `reissue.alibaba.inspection_only` | yes | `PROVEN` | production-mount, production-behavior, wire-request | production-mount, production-behavior, wire-request |
| `reissue.accounts.global_instances` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `reissue.accounts.canonical_prompts` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `reissue.accounts.glass_and_layout` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `reissue.accounts.viewport` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `reissue.hub.failover_copy` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `reissue.alibaba.read_only_regional_catalog` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **54/54 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending; Self-Build remains UNEARNED.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._


## Build contract
- Primary plan: LocAI_v6_7_7_HUB_AUTONOMY_PROVIDER_EXECUTION_ACCOUNTS_MODERNIZATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md · SHA 9ac2594d4d4d8f60d309c4f1568fdaca7083a9ec924967b3fe29e1cfe28eac7a
- Corrective addendum 1: V6_7_7_CHANGELOG.md · SHA 9aff6b0d5163df76b47d3ed3076a5c23eafe45e00f4abc616d27079c9d24f629
