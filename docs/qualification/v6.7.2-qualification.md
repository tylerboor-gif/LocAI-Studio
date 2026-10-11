# Qualification — LocAI-studio_v6.7.2 (v6.7.2)

**Generated 2026-10-01T23:25:35.323Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 2 Owner Smoke · 1 Live Canary`

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_7_1.zip | 16724329 B | `d6c59131180f9e55` |
| candidate | LocAI-studio_v6.7.2 (v6.7.2) | working tree | `c28856d762de2e7f` |
| build-plan | V6_7_2_CHANGELOG.md | 6508 B | `c2d11e3d8ada35ca` |
| build-plan-addendum | LocAI_v6_7_2_EXECUTION_ENVIRONMENTS_COST_GOVERNOR_TOOL_TRUTH_FINAL_CLOSURE_BUILD_PLAN_2026-10-01.md | 66987 B | `649c278b1cc2d670` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v672-final-tests.log) |
| package.json and APP_VERSION agree | `PROVEN` | command: `bash -c npm run check:version > /workspace/LocAI-v672-final-version.log 2>&1` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `bash -c npm run typecheck > /workspace/LocAI-v672-final-typecheck.log 2>&1` (exit 0) |
| Production build succeeds | `PROVEN` | command: `bash -c npm run build > /workspace/LocAI-v672-final-build.log 2>&1` (exit 0) |

## Release claims (frozen build plan)

Authority: `V6_7_2_CHANGELOG.md` · plan SHA `c2d11e3d8ada35ca` · claim manifest `66d190273f59dfab` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `pricing.canonical_registry` | yes | `PROVEN` | production-behavior | production-behavior |
| `pricing.cross_surface` | yes | `PROVEN` | production-behavior | production-behavior |
| `spend.execution_allowance` | yes | `PROVEN` | wire-request, production-behavior | wire-request, production-behavior |
| `execution.environment_wires` | yes | `PROVEN` | wire-request, production-behavior | wire-request, production-behavior |
| `artifact.execution_binary_roundtrip` | yes | `PROVEN` | production-behavior, artifact | production-callsite, artifact, production-behavior |
| `tools.current_native_wires` | yes | `PROVEN` | wire-request | wire-request, production-behavior |
| `tools.kimi_native_search` | yes | `PROVEN` | wire-request | wire-request, production-behavior |
| `gemini.interactions.builtin_tools` | yes | `PROVEN` | wire-request | wire-request, production-callsite |
| `hub.cost_aware_recovery` | yes | `PROVEN` | production-behavior | production-behavior |
| `cache.production_identity` | yes | `PROVEN` | wire-request | wire-request |
| `interact.navigation` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `parity.exact_contracts` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **12/12 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending: V6_7_2_OWNER_SMOKE.md.
- Owner smoke: Self-Build remains UNEARNED/DEFERRED.
- Live canary: No paid/provider calls or browser/computer-use smokes.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
