# Qualification — LocAI-studio_v6.7.4 (v6.7.4)

**Generated 2026-10-03T00:14:19.927Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 2 Owner Smoke · 1 Live Canary`

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_7_3.zip | 17140895 B | `7ab6496120203df5` |
| candidate | LocAI-studio_v6.7.4 (v6.7.4) | working tree | `cd7f3a832af9ea63` |
| build-plan | LocAI_v6_7_4_COST_AUTHORITY_EXECUTION_SOURCE_NAVIGATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-02.md | 48781 B | `f6ec036cb40c0320` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Single complete run, actual permanent suite packets. /workspace/LocAI-v674-final-tests.log) |
| package.json and APP_VERSION agree | `PROVEN` | command: `bash -c npm run check:version > /workspace/LocAI-v674-final-version.log 2>&1` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `bash -c npm run typecheck > /workspace/LocAI-v674-final-typecheck.log 2>&1` (exit 0) |
| Production build succeeds | `PROVEN` | command: `bash -c npm run build > /workspace/LocAI-v674-final-build.log 2>&1` (exit 0) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_7_4_COST_AUTHORITY_EXECUTION_SOURCE_NAVIGATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-02.md` · plan SHA `f6ec036cb40c0320` · claim manifest `6c4c339d497b03ba` · parser `locai-owner-acceptance-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `owner.01.01` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.01.02` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.01.03` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.01.04` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.01.05` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.01.06` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.01.07` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.02.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.02.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.02.03` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.02.04` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.02.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.02.06` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.02.07` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.02.08` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.03.01` | yes | `PROVEN` | production-behavior | production-behavior, wire-request, production-mount |
| `owner.03.02` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.03.03` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.03.04` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `owner.03.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.04.01` | yes | `PROVEN` | production-behavior | production-mount, production-callsite, production-behavior |
| `owner.04.02` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request |
| `owner.04.03` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request |
| `owner.04.04` | yes | `PROVEN` | production-behavior | production-mount, production-callsite, production-behavior |
| `owner.04.05` | yes | `PROVEN` | production-behavior | production-mount, production-callsite, production-behavior |
| `owner.04.06` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request |
| `owner.05.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.05.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.05.03` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite |
| `owner.05.04` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite |
| `owner.05.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.05.06` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite |
| `owner.06.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.06.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.06.03` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.06.04` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.06.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.06.06` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.03` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.04` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.06` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.07` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.08` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.07.09` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.03` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.04` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.06` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.07` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.08` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.09` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.10` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.11` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.08.12` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.09.01` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.09.02` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.09.03` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.09.04` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.09.05` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.09.06` | yes | `PROVEN` | production-behavior | production-mount, production-behavior, wire-request |
| `owner.10.01` | yes | `PROVEN` | artifact | production-behavior, artifact |
| `owner.10.02` | yes | `PROVEN` | artifact | production-behavior, artifact |
| `owner.10.03` | yes | `PROVEN` | artifact | artifact |
| `owner.10.04` | yes | `PROVEN` | artifact | artifact |
| `owner.10.05` | yes | `PROVEN` | artifact | artifact |
| `owner.10.06` | yes | `PROVEN` | artifact | artifact |
| `owner.10.07` | yes | `PROVEN` | artifact | artifact |
| `owner.10.08` | yes | `PROVEN` | artifact | artifact |
| `owner.10.09` | yes | `PROVEN` | artifact | production-mount, production-behavior, artifact |
| `owner.10.10` | yes | `PROVEN` | artifact | artifact |
| `owner.10.11` | yes | `PROVEN` | artifact | production-behavior, artifact |
| `owner.10.12` | yes | `PROVEN` | artifact | production-behavior, artifact |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **77/77 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending: V6_7_4_OWNER_SMOKE.md.
- Owner smoke: Self-Build remains UNEARNED.
- Live canary: No paid/provider calls, browser/dev-server or visual smoke by builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._

## Actual final validation wall times

| Check | Seconds |
| --- | ---: |
| typecheck | 22.768 |
| deterministicSuites | 137.227 |
| productionBuild | 24.098 |
| targetedCorrections | 8.109 |
| benchQualification | 0.008 |
