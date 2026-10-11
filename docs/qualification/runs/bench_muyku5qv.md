# Qualification — LocAI-studio_v6.8.0 (v6.8.0)

**Generated 2026-10-07T20:45:29.623Z from a Test Bench run. Not hand-authored.**

`18 Proven · 1 Contradicted · 0 Unproven · 1 Owner Smoke · 1 Live Canary`

+18 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6.7.9.2-corrective.zip | 22357159 B | `8569a3665d4dd912` |
| candidate | LocAI-studio_v6.8.0 (v6.8.0) | working tree | `6bdf64382ddb5779` |
| build-plan | V6_8_0_QUALIFICATION_CLAIM_DELTA.md | 2231 B | `2ef771d07b421c89` |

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
| Mounted UI behavior — Composition invariants of mounted screens | `CONTRADICTED` | command: `node scripts/run-suites.mjs --suite mounted-ui` (exit 1) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `node scripts/run-suites.mjs --suite benchmark-canaries` (exit 0) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `node scripts/run-suites.mjs --suite bench-integrity` (exit 0) |

## Release claims (frozen build plan)

Verdicts below describe deterministic implementation evidence. Owner visual acceptance remains PENDING until separately recorded by the owner.

Authority: `V6_8_0_QUALIFICATION_CLAIM_DELTA.md` · plan SHA `2ef771d07b421c89` · claim manifest `eb54bf242587cadc` · parser `locai-plan-claim-parser-2`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `hub.protocol.structured_boundary` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite, wire-request |
| `hub.verifier.host_owned_identity` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite, wire-request |
| `hub.planning.bounded_format_repair` | yes | `PROVEN` | production-behavior | production-callsite, wire-request, production-behavior |
| `hub.planning.retry_action_real` | yes | `PROVEN` | production-mount | production-mount, production-callsite, production-behavior |
| `governor.protocol` | yes | `PROVEN` | production-behavior | production-behavior |
| `governor.economics` | yes | `PROVEN` | production-behavior | production-behavior |
| `governor.evidence` | yes | `PROVEN` | production-behavior | production-behavior |
| `governor.persistence` | yes | `PROVEN` | production-behavior | production-behavior |
| `decision_lab.owner_flow` | yes | `CONTRADICTED` | production-mount | — |
| `decision_lab.cases` | yes | `PROVEN` | production-mount | production-mount |
| `test_lab.owner_navigation` | yes | `PROVEN` | production-mount | production-mount |
| `test_lab.draft_preservation` | yes | `PROVEN` | production-mount | production-mount |
| `test_lab.lifecycle` | yes | `PROVEN` | production-mount | production-mount |
| `about_locai.owner_crash_course` | yes | `PROVEN` | production-mount | production-mount |
| `navigation.retired_forge_uncomfy` | yes | `PROVEN` | source-static | source-static |
| `governor.preferences` | yes | `PROVEN` | production-mount | production-mount |
| `ux.v68_light_dark_shared_primitives` | yes | `PROVEN` | source-static | source-static |

**Why claims are not settled:**

- `decision_lab.owner_flow` — assertion `v680.lab.mounted_preview_run_grade_reload` failed: Expected values to be strictly equal:

0 !== 1


## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **16/17 accounted · 0 deferred**
  - Contradicted: Mounted UI behavior — Composition invariants of mounted screens.
  - Unimplemented required claim: decision_lab.owner_flow (plan line 33) — assertion `v680.lab.mounted_preview_run_grade_reload` failed: Expected values to be strictly equal:

0 !== 1

- Lanes still ran: 18 proven, 1 contradicted, 0 unproven.

## Needs a person

- Owner smoke: Owner visual/live promotion pending; Self-Build remains UNEARNED.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
