# Qualification — . (v6.6.6.3)

**Generated 2026-09-22T13:51:07.790Z from a Test Bench run. Not hand-authored.**

`29 Proven · 11 Contradicted · 0 Unproven · 5 Owner Smoke · 2 Live Canary`

+29 newly proven · 11 true regressions · 0 baseline defects resolved · 0 inherited

**Regressions introduced by this candidate:**
- NEW → CONTRADICTED: intake
- NEW → CONTRADICTED: projects
- NEW → CONTRADICTED: projects-nav
- NEW → CONTRADICTED: audio
- NEW → CONTRADICTED: audio-wire
- NEW → CONTRADICTED: telemetry
- NEW → CONTRADICTED: tablature-artifact
- NEW → CONTRADICTED: audio-gptaudio
- NEW → CONTRADICTED: self-build
- NEW → CONTRADICTED: hub-lifecycle
- NEW → CONTRADICTED: finalization-recovery

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6.6.6.2.zip | 16477101 B | `86fab6f9f15e0d4b` |
| candidate | . (v6.6.6.3) | working tree | `03a46713abfd7827` |
| build-plan | 01-LocAI_v6_6_6_3_THREE_SMOKE_CLOSURE_BUILD_PLAN.md | 54505 B | `1ab2848b87f247f9` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| package.json and APP_VERSION agree | `PROVEN` | command: `node scripts/check-version.mjs` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `npm run typecheck` (exit 0) |
| Production build succeeds | `PROVEN` | command: `npm run build` (exit 0) |
| Contained source intake, self-heal fixture, original immutable | `CONTRADICTED` | command: `npm run test:v666` (exit 1) |
| Build Crew continuity and checkpoint durability | `PROVEN` | command: `npm run test:v6642` (exit 0) |
| Contained self-heal core (real execution) | `PROVEN` | command: `npm run test:v6631` (exit 0) |
| Sibling conversations, reload isolation, delete, mode isolation | `PROVEN` | command: `npm run test:v665-interact` (exit 0) |
| Interact navigation grammar and ticket policy | `PROVEN` | command: `npm run test:v6653` (exit 0) |
| Projects share the Interact conversation grammar without a second store | `CONTRADICTED` | command: `npm run test:v666` (exit 1) |
| Projects navigation behaves: select, create, rename, archive, delete | `CONTRADICTED` | command: `npm run test:v666` (exit 1) |
| Audio Clip Source: range model, provenance, contained materialization | `CONTRADICTED` | command: `npm run test:v666` (exit 1) |
| Audio clip bytes reach the real outbound Gemini worker request | `CONTRADICTED` | command: `npm run test:v666` (exit 1) |
| Cross-space outcome telemetry normalized into the existing schema | `CONTRADICTED` | command: `npm run test:v666` (exit 1) |
| Provider offers vs transport vs UI exposure | `PROVEN` | command: `npm run test:v665-capabilities` (exit 0) |
| Actual request serialization reaches the wire | `PROVEN` | command: `npm run test:v665` (exit 0) |
| Production Projects workspace mounts bounded conversation navigation | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs projects` (exit 0) |
| Repository intake activates a durable contained code job without changing output | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs repository` (exit 0) |
| Controlled Dependency Access policy refuses unsafe acquisition | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs cda-policy` (exit 0) |
| Controlled Dependency Access performs only approved bounded acquisition | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs cda-runtime` (exit 0) |
| Mission Control mounts an owner-facing Audio Clip source | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs audio-source` (exit 0) |
| Hub sends the scoped clip on proven Gemini and GPT Audio transports | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs audio-wire` (exit 0) |
| Interact, Projects, and Roundtable settlements emit normalized outcomes | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs telemetry` (exit 0) |
| Test Bench profiles, staged intake, controller, and report use the shared authority | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs bench-ui` (exit 0) |
| Changed UI obeys token, theme, wrapping, semantics, and production-mount contracts | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs ui-contract` (exit 0) |
| A scoped audio task registers tablature.md with source lineage | `CONTRADICTED` | command: `node scripts/run-v666-corrective-tests.mjs artifact` (exit 1) |
| Releases and generated summary follow the current promoted manifest | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs release-authority` (exit 0) |
| The frozen build plan is the claim authority and evidence derives from assertions | `PROVEN` | command: `npm run test:v6661` (exit 0) |
| Planner Output Contract: deterministic recovery, schema validation, no hidden paid retry | `PROVEN` | command: `npm run test:v6661-planner` (exit 0) |
| Build From Plan: frozen plan as planner context, claim→task coverage, Build Input Receipt | `PROVEN` | command: `npm run test:v6661-bfp` (exit 0) |
| Test Bench: candidate intake, run lifecycle, Send to Hub for Fix, Baseline Candidate | `PROVEN` | command: `npm run test:v6661-loop` (exit 0) |
| Build Crew: the master gates recovery behaviour and never rewrites child preferences | `PROVEN` | command: `npm run test:v6661-buildcrew` (exit 0) |
| Standalone is an explicit, durable Hub identity through one shared Project-binding transition | `PROVEN` | command: `npm run test:v6661-standalone` (exit 0) |
| Candidate package is the self-build product boundary; tasks settling is not Complete | `PROVEN` | command: `npm run test:v6661-package` (exit 0) |
| Audio Clip Source, local decode + contained WAV, exact preflight, GPT-Audio-1.5 catalog/wire/guard, tablature readiness | `CONTRADICTED` | command: `npm run test:v6661-audio` (exit 1) |
| Test Bench visual contract (deterministic half) and three separate telemetry settlement fixtures | `PROVEN` | command: `npm run test:v6661-benchui` (exit 0) |
| Self-build golden fixture: intake → receipt → Build From Plan → contained fix → grader RELEASE → package → original unchanged; same-lineage resume | `CONTRADICTED` | command: `npm run test:v6661-selfbuild` (exit 1) |
| One promoted manifest drives Test Bench, Releases, Markdown and the summary with identical values | `PROVEN` | command: `npm run test:v6661-releases` (exit 0) |
| v6.6.6.2 Gate A/B: lifecycle and button honesty, Standalone owner path through the real Composer | `CONTRADICTED` | command: `npm run test:v6662` (exit 1) |
| v6.6.6.3 execution truth, recovery, planner discipline, artifact authority and Runtime II bridge kernel | `PROVEN` | command: `npm run test:v6663-closure` (exit 0) |
| Recovery: repair handoff binding, durable baseline + promotion, audio CDA fallback, planner audio truth, production package route, release hygiene + shipped fingerprint gate | `CONTRADICTED` | command: `npm run test:v6661-recovery` (exit 1) |

## Release claims (frozen build plan)

Authority: `01-LocAI_v6_6_6_3_THREE_SMOKE_CLOSURE_BUILD_PLAN.md` · plan SHA `1ab2848b87f247f9` · claim manifest `498cfb3786d10481` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `hub.active_request_truth` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `hub.live_burn_truth` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.resume_queued_semantics` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `hub.recovery_worker_visibility` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.execution_policy_does_not_stale_plan` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `hub.spend_ceiling_in_place` | yes | `UNPROVEN` | production-mount, production-behavior | production-mount |
| `hub.spend_ceiling_resume` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `planner.task_capability_preapproval` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `planner.repair_capability_preapproval` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `tablature.artifact_shape_guard` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `artifact.standalone_registry` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-behavior, production-callsite, artifact |
| `hub.closing_review_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfheal.handoff_first_render` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `selfbuild.source_target_versions` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-behavior, production-callsite, artifact |
| `package.canonical_diff_totals` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-callsite, production-behavior, artifact |
| `hub.standalone_binding_regression` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.sticky_chrome_polish` | yes | `OWNER_SMOKE` | production-mount | production-mount |
| `hub.lead_activity_visible` | yes | `OWNER_SMOKE` | production-mount | production-mount |
| `hub.verification_profile_guidance` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.tool_permission_guidance` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `model.registry_integrity` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `artifact.bridge_declared_capabilities` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `artifact.runtime_state_persistence` | yes | `PROVEN` | production-callsite, production-behavior, artifact | artifact, production-callsite, production-behavior |
| `artifact.bridge_fail_closed` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `regression.v6662_closure_suite` | yes | `UNPROVEN` | production-behavior | — |
| `release.package_hygiene` | yes | `PROVEN` | artifact, production-behavior | production-behavior, artifact |
| `smoke.tablature_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | wire-request, production-mount, production-callsite |
| `smoke.selfbuild_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `smoke.selfheal_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `tablature.musical_accuracy` | no | `LIVE_CANARY` | — | — |

**Why claims are not settled:**

- `hub.spend_ceiling_in_place` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `regression.v6662_closure_suite` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `regression.v6662_closure_suite` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **28/30 accounted · 0 deferred**
  - Contradicted: Contained source intake, self-heal fixture, original immutable.
  - Contradicted: Projects share the Interact conversation grammar without a second store.
  - Contradicted: Projects navigation behaves: select, create, rename, archive, delete.
  - Contradicted: Audio Clip Source: range model, provenance, contained materialization.
  - Contradicted: Audio clip bytes reach the real outbound Gemini worker request.
  - Contradicted: Cross-space outcome telemetry normalized into the existing schema.
  - Contradicted: A scoped audio task registers tablature.md with source lineage.
  - Contradicted: Audio Clip Source, local decode + contained WAV, exact preflight, GPT-Audio-1.5 catalog/wire/guard, tablature readiness.
  - Contradicted: Self-build golden fixture: intake → receipt → Build From Plan → contained fix → grader RELEASE → package → original unchanged; same-lineage resume.
  - Contradicted: v6.6.6.2 Gate A/B: lifecycle and button honesty, Standalone owner path through the real Composer.
  - Contradicted: Recovery: repair handoff binding, durable baseline + promotion, audio CDA fallback, planner audio truth, production package route, release hygiene + shipped fingerprint gate.
  - Unimplemented required claim: hub.spend_ceiling_in_place (plan line 892) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: regression.v6662_closure_suite (plan line 970) — the plan requires production-behavior for this claim and no passed assertion emitted it.
- Lanes still ran: 29 proven, 11 contradicted, 0 unproven.

## Needs a person

- Owner smoke: hub.sticky_chrome_polish
- Owner smoke: hub.lead_activity_visible
- Owner smoke: smoke.tablature_end_to_end
- Owner smoke: smoke.selfbuild_end_to_end
- Owner smoke: smoke.selfheal_end_to_end
- Live canary: tablature.musical_accuracy
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
