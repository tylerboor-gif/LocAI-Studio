# Qualification — LocAI-studio_v6.8.1 (v6.8.1)

**Generated 2026-10-08T00:48:00.170Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 1 Owner Smoke · 1 Live Canary`

+19 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-v6.8.0-imported-baseline (v6.8.0) | working tree | `358030bf977b2a70` |
| candidate | LocAI-studio_v6.8.1 (v6.8.1) | working tree | `ba65ae57cfbd85cd` |
| build-plan | V6_8_1_QUALIFICATION_CLAIM_DELTA.md | 7757 B | `b82a7506cdf61e39` |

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

Authority: `V6_8_1_QUALIFICATION_CLAIM_DELTA.md` · plan SHA `b82a7506cdf61e39` · claim manifest `8936421b51ee7f05` · parser `locai-plan-claim-parser-2`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `governor.production_authority.none` | yes | `PROVEN` | source-static | source-static |
| `plan.35.1` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.2` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.3` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.4` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.5` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `plan.35.6` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.7` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.8` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.9` | yes | `PROVEN` | source-static | source-static |
| `plan.35.10` | yes | `PROVEN` | source-static | source-static |
| `plan.35.11` | yes | `PROVEN` | production-mount | production-mount |
| `plan.35.12` | yes | `PROVEN` | production-mount | production-mount |
| `plan.35.13` | yes | `PROVEN` | production-mount | production-mount |
| `plan.35.14` | yes | `PROVEN` | production-mount | production-mount |
| `plan.35.15` | yes | `PROVEN` | production-mount | production-mount |
| `plan.35.16` | yes | `PROVEN` | production-mount | production-mount |
| `plan.35.17` | yes | `PROVEN` | production-behavior | production-mount, production-callsite, production-behavior |
| `plan.35.18` | yes | `PROVEN` | production-mount | production-behavior, production-mount, production-callsite, source-static |
| `plan.35.19` | yes | `PROVEN` | source-static | source-static |
| `plan.35.20` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.21` | yes | `PROVEN` | production-behavior | production-behavior |
| `plan.35.22` | yes | `PROVEN` | production-behavior | production-behavior |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **23/23 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending; Self-Build remains UNEARNED.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
