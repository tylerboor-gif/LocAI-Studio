# Qualification — LocAI-studio_v6.7.5 (v6.7.5)

**Generated 2026-10-03T17:19:53.955Z from a Test Bench run. Not hand-authored.**

`19 Proven · 0 Contradicted · 0 Unproven · 2 Owner Smoke · 1 Live Canary`

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6_7_4.zip | 17287949 B | `dc391835b5e9c7a6` |
| candidate | LocAI-studio_v6.7.5 (v6.7.5) | working tree | `10ed3bfd6154f377` |
| build-plan | LocAI_v6_7_5_NAVIGATION_HUB_SPEND_AUTHORITY_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-03.md | 52697 B | `4a468ebc1112dfbf` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| Hub execution / scheduler truth — Parallel attempts, live burn, handoff, scheduler honesty | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Planner / capability routing — Plan normalization, capability gates, decisioning, causal repair routing | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Provider wire contracts — Exact outbound request shapes: auth, headers, body fields, transport details | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Model discovery / lifecycle — Raw catalog before curation, lifecycle registry, tombstones, New Models | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Exact-model contracts — Per-exact-id contract authority, census, Unknown semantics | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Pricing / cost settlement — Published rates, tiers, coverage vs freshness, spend settlement | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| UI / Button Honesty — Every rendered action is consumed by a real production route | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Surface parity / capability matrix — Provider/surface capability claims match the exact transport | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Storage / path / persistence integrity — Paths, fingerprints, persisted stores survive reload | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Artifact / file contracts — Owed files, shapes, lineage, scoped repairs, specialist acceptance | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Recovery / review / lifecycle semantics — Closing review, bounded repair, drafts, Mission Control lifecycle truth | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Artifact Runtime — Sandbox, CSP, state, revision isolation, capability manifest | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Work Queue lifecycle — Ticket actions, routing, resolution evidence | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Mounted UI behavior — Composition invariants of mounted screens | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Benchmark canaries — $0 fixture canaries for first-class Benchmarks (plumbing, not intelligence) | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| Bench integrity — Evidence is earned by mechanism; suites are permanent, never version piles | `PROVEN` | command: `npm test (scripts/run-suites.mjs --release current)` (Exact final source tree, complete permanent suite packets; /workspace/LocAI-v675-final-tests.log) |
| package.json and APP_VERSION agree | `PROVEN` | command: `bash -c npm run check:version > /workspace/LocAI-v675-final-version.log 2>&1` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `bash -c npm run typecheck > /workspace/LocAI-v675-final-typecheck.log 2>&1` (exit 0) |
| Production build succeeds | `PROVEN` | command: `bash -c npm run build > /workspace/LocAI-v675-final-build.log 2>&1` (exit 0) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_7_5_NAVIGATION_HUB_SPEND_AUTHORITY_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-03.md` · plan SHA `4a468ebc1112dfbf` · claim manifest `721d15e3016850e1` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `nav.interact.prospective_new_chat` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.workspace.parent_creation_preserved` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.workspace.single_parent_accordion` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.workspace.no_parent_carets` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `nav.workspace.no_legacy_generic_rows` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.workspace.sidebar_action_cleanup` | yes | `PROVEN` | production-mount | production-mount, production-behavior |
| `nav.projects.header_parent_actions` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.projects.local_chat_identity_actions` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.projects.home_chat_roundtrip` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.roundtable.header_parent_actions_meta` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.roundtable.local_session_spend_row` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.roundtable.home_visual_parity` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `nav.workspace.state_identity_preserved` | yes | `PROVEN` | production-behavior | production-mount, production-behavior |
| `hub.output_allowance.no_fixed_8192` | yes | `PROVEN` | production-callsite, production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `hub.output_allowance.budget_derived` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior, wire-request |
| `hub.output_allowance.native_limit` | yes | `PROVEN` | production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `hub.output_allowance.no_ceiling_no_artificial_cap` | yes | `PROVEN` | production-behavior, wire-request | production-callsite, production-behavior, wire-request |
| `hub.spend.strict_unknown_fail_closed` | yes | `PROVEN` | production-behavior, wire-request | production-mount, production-callsite, production-behavior, wire-request |
| `hub.spend.owner_authorized_unknown` | yes | `PROVEN` | production-mount, production-callsite, production-behavior, wire-request | production-mount, production-callsite, production-behavior, wire-request |
| `hub.spend.known_over_budget_still_blocks` | yes | `PROVEN` | production-behavior, wire-request | production-mount, production-callsite, production-behavior, wire-request |
| `hub.spend.execution_unknown_separate` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, wire-request, production-mount, production-callsite |
| `hub.spend.telemetry_preserved` | yes | `PROVEN` | production-callsite, production-behavior | production-mount, production-callsite, production-behavior, wire-request |
| `release.locai_source_regression_preserved` | yes | `PROVEN` | production-callsite, production-behavior | production-mount, production-callsite, production-behavior |
| `release.cache_receipt_regression_preserved` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `release.package_hygiene` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `release.shipped_fingerprint_match` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **26/26 accounted · 0 deferred**

## Needs a person

- Owner smoke: Owner visual/live promotion pending: V6_7_5_OWNER_SMOKE.md.
- Owner smoke: Self-Build remains UNEARNED.
- Live canary: No paid/provider calls, browser/dev-server or visual smoke by builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._

## Actual final validation wall times

| Check | Seconds |
| --- | ---: |
| typecheck | 19.918 |
| deterministicSuites | 133.057 |
| productionBuild | 20.907 |
| targetedTestCorrections | 5.280 |
| benchQualification | 0.005 |

## Test-only correction lineage

The complete run exited 1 before old version/header test expectations were updated. Production code stayed unchanged. Both affected permanent files were rerun; no regression was removed. All 16 suites are green from full-run plus bounded correction packets. This is not claimed as an exact-final-test-tree full-command PASS. See correctiveLineage and targetedCorrections in this manifest.
