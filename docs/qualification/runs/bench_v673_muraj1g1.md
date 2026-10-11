# Qualification — LocAI-studio_v6.7.3 (v6.7.3)

**Generated 2026-10-02T18:27:10.903Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 2 Owner Smoke · 1 Live Canary`

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_7_2.zip | 17045956 B | `18e72ef1c4429b1a` |
| candidate | LocAI-studio_v6.7.3 (v6.7.3) | working tree | `581f04f980ecf216` |
| build-plan | V6_7_3_CHANGELOG.md | 5253 B | `f49c9bbeadae2752` |
| build-plan-addendum | LocAI_v6_7_3_COST_GOVERNOR_SOURCE_ROUNDTABLE_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-02.md | 39694 B | `2fad48e7831c4c86` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single full run, actual permanent suite packets. /workspace/LocAI-v673-final-tests.log) |
| package.json and APP_VERSION agree | `PROVEN` | command: `bash -c npm run check:version > /workspace/LocAI-v673-final-version.log 2>&1` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `bash -c npm run typecheck > /workspace/LocAI-v673-final-typecheck.log 2>&1` (exit 0) |
| Production build succeeds | `PROVEN` | command: `bash -c npm run build > /workspace/LocAI-v673-final-build.log 2>&1` (exit 0) |

## Release claims (frozen build plan)

Authority: `V6_7_3_CHANGELOG.md` · plan SHA `f49c9bbeadae2752` · claim manifest `6db91d6aa3986ba7` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `execution.enforceable_reservation` | yes | `PROVEN` | wire-request, production-behavior | production-behavior, wire-request |
| `execution.receipt_parity` | yes | `PROVEN` | production-behavior | production-behavior |
| `execution.cost_aware_composition` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `source.iterative_authority` | yes | `PROVEN` | production-behavior | production-behavior |
| `source.surface_composition` | yes | `PROVEN` | production-mount, production-callsite, production-behavior | production-mount, production-callsite, production-behavior |
| `roundtable.route_state` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `roundtable.sacred_topbar` | yes | `PROVEN` | production-mount | production-mount |
| `ui.corrective_controls` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **8/8 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending: V6_7_3_OWNER_SMOKE.md.
- Owner smoke: Self-Build remains UNEARNED/DEFERRED.
- Live canary: No paid/provider calls or browser/computer-use smokes.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._

## Validation wall time

- typecheck: 27.13 seconds.
- deterministicSuites: 150.85 seconds.
- targetedCorrections: 3.19 seconds.
- productionBuild: 30.72 seconds.
- benchQualification: 0.01 seconds.

One complete deterministic run was preserved. Two affected test files were rerun after test-only corrections; application source from the passing typecheck was unchanged. No paid/provider/browser smokes.
