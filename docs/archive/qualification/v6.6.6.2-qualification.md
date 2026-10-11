# Qualification — . (v6.6.6.2)

**Generated 2026-09-20T23:03:56.621Z from a Test Bench run. Not hand-authored.**

`39 Proven · 0 Contradicted · 0 Unproven · 3 Owner Smoke · 2 Live Canary`

+39 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | 01-LocAI-studio_v6.6.6.1.zip | 16237065 B | `68949a020f573fab` |
| candidate | . (v6.6.6.2) | working tree | `a046e3c6300b1ce2` |
| build-plan | LocAI_v6_6_6_2_THREE_PATH_SMOKE_CLOSURE_BUILD_PLAN.md | 59482 B | `37533af12612f163` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| package.json and APP_VERSION agree | `PROVEN` | command: `node scripts/check-version.mjs` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `npm run typecheck` (exit 0) |
| Production build succeeds | `PROVEN` | command: `npm run build` (exit 0) |
| Contained source intake, self-heal fixture, original immutable | `PROVEN` | command: `npm run test:v666` (exit 0) |
| Build Crew continuity and checkpoint durability | `PROVEN` | command: `npm run test:v6642` (exit 0) |
| Contained self-heal core (real execution) | `PROVEN` | command: `npm run test:v6631` (exit 0) |
| Sibling conversations, reload isolation, delete, mode isolation | `PROVEN` | command: `npm run test:v665-interact` (exit 0) |
| Interact navigation grammar and ticket policy | `PROVEN` | command: `npm run test:v6653` (exit 0) |
| Projects share the Interact conversation grammar without a second store | `PROVEN` | command: `npm run test:v666` (exit 0) |
| Projects navigation behaves: select, create, rename, archive, delete | `PROVEN` | command: `npm run test:v666` (exit 0) |
| Audio Clip Source: range model, provenance, contained materialization | `PROVEN` | command: `npm run test:v666` (exit 0) |
| Audio clip bytes reach the real outbound Gemini worker request | `PROVEN` | command: `npm run test:v666` (exit 0) |
| Cross-space outcome telemetry normalized into the existing schema | `PROVEN` | command: `npm run test:v666` (exit 0) |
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
| A scoped audio task registers tablature.md with source lineage | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs artifact` (exit 0) |
| Releases and generated summary follow the current promoted manifest | `PROVEN` | command: `node scripts/run-v666-corrective-tests.mjs release-authority` (exit 0) |
| The frozen build plan is the claim authority and evidence derives from assertions | `PROVEN` | command: `npm run test:v6661` (exit 0) |
| Planner Output Contract: deterministic recovery, schema validation, no hidden paid retry | `PROVEN` | command: `npm run test:v6661-planner` (exit 0) |
| Build From Plan: frozen plan as planner context, claim→task coverage, Build Input Receipt | `PROVEN` | command: `npm run test:v6661-bfp` (exit 0) |
| Test Bench: candidate intake, run lifecycle, Send to Hub for Fix, Baseline Candidate | `PROVEN` | command: `npm run test:v6661-loop` (exit 0) |
| Build Crew: the master gates recovery behaviour and never rewrites child preferences | `PROVEN` | command: `npm run test:v6661-buildcrew` (exit 0) |
| Standalone is an explicit, durable Hub identity through one shared Project-binding transition | `PROVEN` | command: `npm run test:v6661-standalone` (exit 0) |
| Candidate package is the self-build product boundary; tasks settling is not Complete | `PROVEN` | command: `npm run test:v6661-package` (exit 0) |
| Audio Clip Source, local decode + contained WAV, exact preflight, GPT-Audio-1.5 catalog/wire/guard, tablature readiness | `PROVEN` | command: `npm run test:v6661-audio` (exit 0) |
| Test Bench visual contract (deterministic half) and three separate telemetry settlement fixtures | `PROVEN` | command: `npm run test:v6661-benchui` (exit 0) |
| Self-build golden fixture: intake → receipt → Build From Plan → contained fix → grader RELEASE → package → original unchanged; same-lineage resume | `PROVEN` | command: `npm run test:v6661-selfbuild` (exit 0) |
| One promoted manifest drives Test Bench, Releases, Markdown and the summary with identical values | `PROVEN` | command: `npm run test:v6661-releases` (exit 0) |
| v6.6.6.2 Gate A/B: lifecycle and button honesty, Standalone owner path through the real Composer | `PROVEN` | command: `npm run test:v6662` (exit 0) |
| Recovery: repair handoff binding, durable baseline + promotion, audio CDA fallback, planner audio truth, production package route, release hygiene + shipped fingerprint gate | `PROVEN` | command: `npm run test:v6661-recovery` (exit 0) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_6_6_2_THREE_PATH_SMOKE_CLOSURE_BUILD_PLAN.md` · plan SHA `37533af12612f163` · claim manifest `1a8c946150d40037` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `hub.standalone_owner_path` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.return_to_plan` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.stop_job` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.stopped_phase` | yes | `PROVEN` | production-behavior | production-behavior |
| `hub.run_action_truth` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.blocker_action_truth` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.stage_navigation_truth` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.manage_presets_navigation` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.audio_capability_badge` | yes | `PROVEN` | production-mount, production-callsite | production-callsite, production-mount |
| `presets.portable_settings` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `presets.core_selfbuild` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `presets.core_selfheal` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `presets.legacy_repo_retired` | yes | `PROVEN` | production-behavior | production-behavior |
| `presets.job_output_support` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `audio.modality_estimate` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `audio.base64_estimate_guard` | yes | `PROVEN` | production-behavior | production-behavior, wire-request |
| `audio.usage_settlement` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `audio.estimate_single_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `audio.spend_policy_block` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `audio.spend_policy_no_recovery` | yes | `PROVEN` | production-behavior | production-behavior |
| `selfbuild.runtime_watch_isolation` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `selfbuild.registered_root_staging` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfbuild.root_identity` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `selfbuild.live_root_immutable` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `selfbuild.zip_intake_preserved` | yes | `PROVEN` | production-behavior | production-behavior |
| `selfheal.work_context_persisted` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfheal.workqueue_repair_action` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior, production-callsite |
| `selfheal.bundle_authority` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `selfheal.related_scope_control` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `selfheal.diagnostics_context` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfheal.attachment_lineage` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfheal.contained_staging` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfheal.ticket_task_mapping` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfheal.ticket_evidence` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-behavior, production-callsite, artifact |
| `selfheal.owner_acceptance` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `regression.v6661_active_suite` | yes | `PROVEN` | production-behavior | production-behavior |
| `release.package_hygiene` | yes | `PROVEN` | artifact, production-behavior | production-behavior, artifact |
| `release.shipped_fingerprint_match` | yes | `PROVEN` | artifact, production-behavior | artifact, production-behavior |
| `smoke.tablature_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `smoke.selfbuild_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `smoke.selfheal_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `tablature.musical_accuracy` | no | `LIVE_CANARY` | — | — |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **42/42 accounted · 0 deferred**

## Needs a person

- Owner smoke: smoke.tablature_end_to_end
- Owner smoke: smoke.selfbuild_end_to_end
- Owner smoke: smoke.selfheal_end_to_end
- Live canary: tablature.musical_accuracy
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
