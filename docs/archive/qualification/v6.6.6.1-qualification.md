# Qualification — . (v6.6.6.1)

**Generated 2026-09-20T14:31:41.946Z from a Test Bench run. Not hand-authored.**

`38 Proven · 0 Contradicted · 0 Unproven · 2 Owner Smoke · 2 Live Canary`

+38 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | baseline.zip | 15875276 B | `4c83b90d45ae2d93` |
| candidate | . (v6.6.6.1) | working tree | `e347e64c19fd8612` |
| build-plan | LocAI_v6_6_6_1_BOOTSTRAP_CLOSURE_BUILD_PLAN.md | 46374 B | `e59fd6258540bf6c` |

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
| Recovery: repair handoff binding, durable baseline + promotion, audio CDA fallback, planner audio truth, production package route, release hygiene + shipped fingerprint gate | `PROVEN` | command: `npm run test:v6661-recovery` (exit 0) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_6_6_1_BOOTSTRAP_CLOSURE_BUILD_PLAN.md` · plan SHA `e59fd6258540bf6c` · claim manifest `553ee644364d65d7` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `plan.machine_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `plan.build_input_receipt` | yes | `PROVEN` | production-callsite, artifact | production-callsite, artifact |
| `bench.assertion_derived_evidence` | yes | `PROVEN` | production-behavior | production-behavior, production-callsite |
| `planner.structured_output` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `planner.no_hidden_paid_retry` | yes | `PROVEN` | production-behavior | production-callsite, production-behavior, production-mount |
| `planner.claim_task_mapping` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.build_from_plan` | yes | `PROVEN` | production-mount, production-behavior | production-callsite, production-mount, production-behavior |
| `hub.buildcrew_state` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-callsite, production-mount |
| `hub.standalone_identity` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `bench.fix_pass.candidate_binding` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `bench.fix_pass.plan_binding` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `bench.fix_pass.evidence_binding` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `bench.baseline_candidate.persistence` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `bench.baseline_candidate.promotion` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount, artifact |
| `audio.cda_fallback` | yes | `PROVEN` | production-callsite, production-behavior, artifact | production-behavior, production-callsite, artifact |
| `planner.audio_capability_context` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `selfbuild.production_package_route` | yes | `PROVEN` | production-behavior, artifact | artifact, production-behavior |
| `release.package_hygiene` | yes | `PROVEN` | artifact, production-behavior | production-behavior, artifact |
| `release.shipped_fingerprint_match` | yes | `PROVEN` | artifact, production-behavior | artifact, production-behavior |
| `selfbuild.registered_repo_source` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `bench.candidate_intake` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `bench.fix_pass` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `bench.baseline_candidate` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `bench.visual_contract` | yes | `OWNER_SMOKE` | production-mount | production-mount |
| `audio.source_ui` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `audio.selection_playback` | yes | `PROVEN` | production-behavior | production-behavior |
| `audio.range_policy` | yes | `PROVEN` | production-behavior | production-behavior |
| `audio.decode_materialize` | yes | `PROVEN` | production-callsite, artifact | production-callsite, artifact |
| `audio.browser_codec_decode` | yes | `OWNER_SMOKE` | production-callsite | production-callsite |
| `audio.contained_file` | yes | `PROVEN` | production-callsite, artifact | artifact, production-callsite |
| `audio.worker_preflight` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `openai.gpt_audio_15_hub` | yes | `PROVEN` | production-callsite, wire-request | wire-request, production-callsite |
| `openai.gpt_audio_15_squad` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `openai.gpt_audio_15_planner` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `openai.gpt_audio_responses_guard` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `telemetry.interact` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `telemetry.projects` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `telemetry.roundtable` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `selfbuild.product_path` | yes | `PROVEN` | production-behavior, artifact | production-behavior, artifact |
| `selfbuild.resume` | yes | `PROVEN` | production-behavior | production-behavior |
| `selfbuild.candidate_package` | yes | `PROVEN` | artifact | production-behavior, artifact, production-callsite |
| `releases.single_authority` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `tablature.transport_readiness` | yes | `PROVEN` | production-callsite, wire-request, artifact | production-callsite, wire-request, artifact |
| `tablature.musical_accuracy` | no | `LIVE_CANARY` | — | — |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **44/44 accounted · 0 deferred**

## Needs a person

- Owner smoke: bench.visual_contract
- Owner smoke: audio.browser_codec_decode
- Live canary: tablature.musical_accuracy
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
