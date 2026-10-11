# Qualification — LocAI-studio_v6.7.8 (v6.7.8)

**Generated 2026-10-05T14:02:06.385Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 1 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_7_8.zip | 18364468 B | `febe92fab731b686` |
| candidate | LocAI-studio_v6.7.8 (v6.7.8) | working tree | `b574492dda6e4863` |
| build-plan | LocAI_v6_7_8_HUB_RELIABILITY_ALIBABA_PROVIDER_ACCOUNTS_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md | 78954 B | `b19eef0d0db4f227` |
| build-plan-addendum | V6_7_8_CHANGELOG.md | 9905 B | `be74799aa559a278` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| package.json and APP_VERSION agree | `PROVEN` | command: `node scripts/check-version.mjs` (Actual command 2026-10-05T13:57:38.934Z → 2026-10-05T13:57:39.088Z; exit 0; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/version-final.log / docs/qualification/v6.7.8-corrective-targeted/version-final.assertions.jsonl) |
| TypeScript typecheck passes | `PROVEN` | command: `npx tsc -b --pretty false` (Actual command 2026-10-05T13:57:39.153Z → 2026-10-05T13:57:59.713Z; exit 0; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/typecheck-final.log / docs/qualification/v6.7.8-corrective-targeted/typecheck-final.assertions.jsonl) |
| Production build succeeds | `PROVEN` | command: `npm run build` (Actual command 2026-10-05T14:01:15.559Z → 2026-10-05T14:01:40.173Z; exit 0; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/build-final.log / docs/qualification/v6.7.8-corrective-targeted/build-final.assertions.jsonl) |
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated hub-execution subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated planner-routing subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated provider-wire subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated model-discovery subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated exact-models subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated pricing subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated ui-honesty subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated surface-parity subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated storage-integrity subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated artifact-contracts subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated recovery-review subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated artifact-runtime subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated work-queue subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated mounted-ui subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated benchmark-canaries subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test` (Actual command 2026-10-05T13:58:14.092Z → 2026-10-05T14:00:47.297Z; exit 0; populated bench-integrity subset of single full npm test; receipts reused without rerunning constituents. docs/qualification/v6.7.8-corrective-targeted/full-tests-final.log / docs/qualification/v6.7.8-corrective-targeted/full-tests-final.assertions.jsonl) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_7_8_HUB_RELIABILITY_ALIBABA_PROVIDER_ACCOUNTS_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md` · plan SHA `b19eef0d0db4f227` · claim manifest `3161fb4964565919` · parser `locai-owner-acceptance-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `owner.24.01` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.02` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.03` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.04` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.05` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.06` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.07` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.08` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.09` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `owner.24.10` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request |
| `owner.24.11` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior |
| `owner.24.12` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.13` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior |
| `owner.24.14` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request, production-mount |
| `owner.24.15` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `owner.24.16` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request, production-mount |
| `owner.24.17` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.18` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.19` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.20` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.21` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.22` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.23` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.24` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.25` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.26` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `owner.24.27` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.28` | yes | `PROVEN` | production-behavior | production-behavior, production-mount, wire-request |
| `owner.24.29` | yes | `PROVEN` | production-behavior | production-behavior, production-mount, wire-request |
| `owner.24.30` | yes | `PROVEN` | production-behavior | production-behavior, production-mount, wire-request |
| `owner.24.31` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior |
| `owner.24.32` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.33` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.34` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.35` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.36` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.37` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.38` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.39` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.40` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.41` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.42` | yes | `PROVEN` | production-behavior | production-behavior |
| `owner.24.43` | yes | `PROVEN` | production-behavior | wire-request, production-behavior, production-mount |
| `owner.24.44` | yes | `PROVEN` | production-behavior | wire-request, production-behavior, production-mount |
| `owner.24.45` | yes | `PROVEN` | production-behavior | wire-request, production-behavior, production-mount |
| `owner.24.46` | yes | `PROVEN` | production-behavior | wire-request, production-behavior, production-mount |
| `owner.24.47` | yes | `PROVEN` | production-behavior | production-mount, wire-request, production-behavior |
| `owner.24.48` | yes | `PROVEN` | production-behavior | production-mount, wire-request, production-behavior |
| `owner.24.49` | yes | `PROVEN` | production-behavior | production-mount, wire-request, production-behavior |
| `owner.24.50` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `owner.24.51` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `owner.24.52` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `owner.24.53` | yes | `PROVEN` | production-behavior | wire-request, production-behavior |
| `owner.24.54` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior |
| `owner.24.55` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior, production-mount |
| `owner.24.56` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request, production-mount |
| `owner.24.57` | yes | `PROVEN` | artifact | artifact |
| `owner.24.58` | yes | `PROVEN` | artifact | artifact |
| `corrective.01` | yes | `PROVEN` | production-behavior | production-behavior |
| `corrective.02` | yes | `PROVEN` | production-behavior | production-behavior, production-mount, production-callsite |
| `corrective.03` | yes | `PROVEN` | production-mount | production-behavior, production-mount |
| `corrective.04` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `corrective.05` | yes | `PROVEN` | production-mount | production-behavior, production-mount |
| `corrective.06` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `corrective.07` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `corrective.08` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `corrective.09` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, wire-request, production-mount |
| `corrective.10` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `corrective.11` | yes | `PROVEN` | production-behavior | production-behavior, production-mount, wire-request, production-callsite |

**Grader integrity failures — these block RELEASE:**

- Required claim `corrective.01` (plan line 46) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.02` (plan line 49) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.03` (plan line 52) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.04` (plan line 55) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.05` (plan line 58) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.06` (plan line 61) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.07` (plan line 64) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.08` (plan line 67) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.09` (plan line 70) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.10` (plan line 73) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `corrective.11` (plan line 76) is declared by no bench case at all. Nothing in this run was capable of proving it.

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **69/69 accounted · 0 deferred**
  - Integrity: Required claim `corrective.01` (plan line 46) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.02` (plan line 49) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.03` (plan line 52) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.04` (plan line 55) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.05` (plan line 58) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.06` (plan line 61) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.07` (plan line 64) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.08` (plan line 67) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.09` (plan line 70) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.10` (plan line 73) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `corrective.11` (plan line 76) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Lanes still ran: 19 proven, 0 contradicted, 0 unproven.

## Needs a person

- Owner smoke: Owner visual/live promotion pending; Self-Build remains UNEARNED.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._


## Build contract
- Primary plan: LocAI_v6_7_8_HUB_RELIABILITY_ALIBABA_PROVIDER_ACCOUNTS_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md · SHA b19eef0d0db4f227dfb43516ffe4cbfe3b48801334490e96871a187a44c1ee92
- Corrective addendum 1: V6_7_8_CHANGELOG.md · SHA be74799aa559a2780b94e80bcb235a8a53175dc9201534a823b57ebafe3ef4df
