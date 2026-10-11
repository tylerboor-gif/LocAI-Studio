# Qualification — LocAI-studio_v6.7.1 (v6.7.1)

**Generated 2026-10-01T16:20:53.787Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 2 Owner Smoke · 1 Live Canary`

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_7_0.zip | 16636925 B | `d7eb17870273d509` |
| candidate | LocAI-studio_v6.7.1 (v6.7.1) | working tree | `b1f9cf483339b962` |
| build-plan | V6_7_1_CHANGELOG.md | 5127 B | `f6e939e36f8ec545` |
| build-plan-addendum | LocAI_v6_7_1_COST_RUNTIME_INTERACT_HARDENING_BUILD_PLAN_2026-10-01.md | 67830 B | `7783241a396bcb46` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite hub-execution executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite planner-routing executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite provider-wire executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite model-discovery executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite exact-models executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite pricing executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite ui-honesty executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite surface-parity executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite storage-integrity executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite artifact-contracts executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite recovery-review executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite artifact-runtime executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite work-queue executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite mounted-ui executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite benchmark-canaries executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full command; suite bench-integrity executed. Full log: /workspace/LocAI-v671-final-tests.log) |
| package.json and APP_VERSION agree | `PROVEN` | command: `npm run check:version` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `npm run typecheck` (exit 0) |
| Production build succeeds | `PROVEN` | command: `npm run build` (exit 0) |

## Release claims (frozen build plan)

Authority: `V6_7_1_CHANGELOG.md` · plan SHA `f6e939e36f8ec545` · claim manifest `76d5cc6eb126c3bf` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `spend.openai_settlement` | yes | `PROVEN` | production-behavior, wire-request | wire-request, production-behavior, production-callsite |
| `models.frontier_exact` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite |
| `runtime.verify.selftest_truth` | yes | `PROVEN` | production-behavior | production-behavior |
| `hub.owner_decision` | yes | `PROVEN` | production-behavior, production-mount | production-behavior, production-mount |
| `artifact.package` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `artifact.runtime_website_preview` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount, helper-unit |
| `interact.navigation` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `gemini.interactions.builtin_tools` | yes | `PROVEN` | wire-request | wire-request, production-callsite |
| `parity.exact_contracts` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `gemini.model.thinking_level` | yes | `PROVEN` | production-mount, wire-request | production-behavior, wire-request, production-callsite, production-mount |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **10/10 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending; see V6_7_1_OWNER_SMOKE.md.
- Owner smoke: Self-Build UNEARNED/DEFERRED.
- Live canary: No paid provider or browser smoke performed.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
