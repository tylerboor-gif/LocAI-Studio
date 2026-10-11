# Qualification — . (v6.6.6.2)

**Generated 2026-09-20T21:10:30.781Z from a Test Bench run. Not hand-authored.**

`35 Proven · 4 Contradicted · 0 Unproven · 0 Owner Smoke · 2 Live Canary`

+35 newly proven · 4 true regressions · 0 baseline defects resolved · 0 inherited

**Regressions introduced by this candidate:**
- NEW → CONTRADICTED: interact-nav
- NEW → CONTRADICTED: planner-contract
- NEW → CONTRADICTED: build-from-plan
- NEW → CONTRADICTED: finalization-recovery

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6.6.6.zip | 15875276 B | `4c83b90d45ae2d93` |
| candidate | . (v6.6.6.2) | working tree | `a9c4e636d906ba53` |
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
| Interact navigation grammar and ticket policy | `CONTRADICTED` | command: `npm run test:v6653` (exit 1) |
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
| Planner Output Contract: deterministic recovery, schema validation, no hidden paid retry | `CONTRADICTED` | command: `npm run test:v6661-planner` (exit 1) |
| Build From Plan: frozen plan as planner context, claim→task coverage, Build Input Receipt | `CONTRADICTED` | command: `npm run test:v6661-bfp` (exit 1) |
| Test Bench: candidate intake, run lifecycle, Send to Hub for Fix, Baseline Candidate | `PROVEN` | command: `npm run test:v6661-loop` (exit 0) |
| Build Crew: the master gates recovery behaviour and never rewrites child preferences | `PROVEN` | command: `npm run test:v6661-buildcrew` (exit 0) |
| Standalone is an explicit, durable Hub identity through one shared Project-binding transition | `PROVEN` | command: `npm run test:v6661-standalone` (exit 0) |
| Candidate package is the self-build product boundary; tasks settling is not Complete | `PROVEN` | command: `npm run test:v6661-package` (exit 0) |
| Audio Clip Source, local decode + contained WAV, exact preflight, GPT-Audio-1.5 catalog/wire/guard, tablature readiness | `PROVEN` | command: `npm run test:v6661-audio` (exit 0) |
| Test Bench visual contract (deterministic half) and three separate telemetry settlement fixtures | `PROVEN` | command: `npm run test:v6661-benchui` (exit 0) |
| Self-build golden fixture: intake → receipt → Build From Plan → contained fix → grader RELEASE → package → original unchanged; same-lineage resume | `PROVEN` | command: `npm run test:v6661-selfbuild` (exit 0) |
| One promoted manifest drives Test Bench, Releases, Markdown and the summary with identical values | `PROVEN` | command: `npm run test:v6661-releases` (exit 0) |
| v6.6.6.2 Gate A/B: lifecycle and button honesty, Standalone owner path through the real Composer | `PROVEN` | command: `npm run test:v6662` (exit 0) |
| Recovery: repair handoff binding, durable baseline + promotion, audio CDA fallback, planner audio truth, production package route, release hygiene + shipped fingerprint gate | `CONTRADICTED` | command: `npm run test:v6661-recovery` (exit 1) |

## Release claims (frozen build plan)

Authority: `LocAI_v6_6_6_2_THREE_PATH_SMOKE_CLOSURE_BUILD_PLAN.md` · plan SHA `37533af12612f163` · claim manifest `1a8c946150d40037` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `hub.standalone_owner_path` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
| `hub.return_to_plan` | yes | `UNPROVEN` | production-mount, production-behavior | production-behavior |
| `hub.stop_job` | yes | `UNPROVEN` | production-mount, production-behavior | production-behavior |
| `hub.stopped_phase` | yes | `PROVEN` | production-behavior | production-behavior |
| `hub.run_action_truth` | yes | `UNPROVEN` | production-mount, production-behavior | production-behavior |
| `hub.blocker_action_truth` | yes | `UNPROVEN` | production-mount, production-behavior | production-behavior |
| `hub.stage_navigation_truth` | yes | `UNPROVEN` | production-mount, production-behavior | production-mount |
| `hub.manage_presets_navigation` | yes | `UNPROVEN` | production-mount, production-behavior | production-mount |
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
| `selfheal.workqueue_repair_action` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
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
| `smoke.tablature_end_to_end` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.selfbuild_end_to_end` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `smoke.selfheal_end_to_end` | yes | `UNPROVEN` | production-mount, production-callsite | — |
| `tablature.musical_accuracy` | no | `LIVE_CANARY` | — | — |

**Why claims are not settled:**

- `hub.return_to_plan` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `hub.stop_job` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `hub.run_action_truth` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `hub.blocker_action_truth` — the plan requires production-mount for this claim and no passed assertion emitted it.
- `hub.stage_navigation_truth` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `hub.manage_presets_navigation` — the plan requires production-behavior for this claim and no passed assertion emitted it.
- `smoke.tablature_end_to_end` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.tablature_end_to_end` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.selfbuild_end_to_end` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.selfbuild_end_to_end` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.
- `smoke.selfheal_end_to_end` — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- `smoke.selfheal_end_to_end` — No assertion anywhere in this run names this claim, so nothing attempted to prove it.

**Grader integrity failures — these block RELEASE:**

- Bench case `grader-authority` declares intent for `plan.machine_authority`, which is not a claim in the frozen plan.
- Bench case `grader-authority` declares intent for `bench.assertion_derived_evidence`, which is not a claim in the frozen plan.
- Bench case `planner-contract` declares intent for `planner.structured_output`, which is not a claim in the frozen plan.
- Bench case `planner-contract` declares intent for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
- Bench case `build-from-plan` declares intent for `hub.build_from_plan`, which is not a claim in the frozen plan.
- Bench case `build-from-plan` declares intent for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Bench case `build-from-plan` declares intent for `plan.build_input_receipt`, which is not a claim in the frozen plan.
- Bench case `bench-loop` declares intent for `bench.candidate_intake`, which is not a claim in the frozen plan.
- Bench case `bench-loop` declares intent for `bench.fix_pass`, which is not a claim in the frozen plan.
- Bench case `bench-loop` declares intent for `bench.baseline_candidate`, which is not a claim in the frozen plan.
- Bench case `build-crew` declares intent for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Bench case `standalone-identity` declares intent for `hub.standalone_identity`, which is not a claim in the frozen plan.
- Bench case `candidate-package` declares intent for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `audio.source_ui`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `audio.selection_playback`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `audio.range_policy`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `audio.decode_materialize`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `audio.browser_codec_decode`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `audio.contained_file`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `audio.worker_preflight`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_15_hub`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_15_squad`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_15_planner`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_responses_guard`, which is not a claim in the frozen plan.
- Bench case `audio-gptaudio` declares intent for `tablature.transport_readiness`, which is not a claim in the frozen plan.
- Bench case `bench-visual-telemetry` declares intent for `bench.visual_contract`, which is not a claim in the frozen plan.
- Bench case `bench-visual-telemetry` declares intent for `telemetry.interact`, which is not a claim in the frozen plan.
- Bench case `bench-visual-telemetry` declares intent for `telemetry.projects`, which is not a claim in the frozen plan.
- Bench case `bench-visual-telemetry` declares intent for `telemetry.roundtable`, which is not a claim in the frozen plan.
- Bench case `self-build` declares intent for `selfbuild.product_path`, which is not a claim in the frozen plan.
- Bench case `self-build` declares intent for `selfbuild.resume`, which is not a claim in the frozen plan.
- Bench case `self-build` declares intent for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Bench case `self-build` declares intent for `selfbuild.production_package_route`, which is not a claim in the frozen plan.
- Bench case `self-build` declares intent for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
- Bench case `releases-authority` declares intent for `releases.single_authority`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `bench.fix_pass.evidence_binding`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `bench.baseline_candidate.persistence`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `audio.cda_fallback`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `planner.audio_capability_context`, which is not a claim in the frozen plan.
- Bench case `finalization-recovery` declares intent for `selfbuild.production_package_route`, which is not a claim in the frozen plan.
- Required claim `hub.audio_capability_badge` (plan line 1973) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `audio.modality_estimate` (plan line 1997) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `audio.base64_estimate_guard` (plan line 2001) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `audio.usage_settlement` (plan line 2005) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `audio.estimate_single_authority` (plan line 2009) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `audio.spend_policy_block` (plan line 2013) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `audio.spend_policy_no_recovery` (plan line 2017) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.runtime_watch_isolation` (plan line 2021) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.registered_root_staging` (plan line 2025) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.root_identity` (plan line 2029) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.live_root_immutable` (plan line 2033) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `selfbuild.zip_intake_preserved` (plan line 2037) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.tablature_end_to_end` (plan line 2093) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.selfbuild_end_to_end` (plan line 2098) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Required claim `smoke.selfheal_end_to_end` (plan line 2103) is declared by no bench case at all. Nothing in this run was capable of proving it.
- Assertion `plan.authority.frozen_before_any_lane_runs` reports evidence for `plan.machine_authority`, which is not a claim in the frozen plan.
- Assertion `plan.authority.graded_claims_are_exactly_the_plan_claims` reports evidence for `plan.machine_authority`, which is not a claim in the frozen plan.
- Assertion `bench.evidence.exit_code_alone_proves_nothing` reports evidence for `bench.assertion_derived_evidence`, which is not a claim in the frozen plan.
- Assertion `bench.evidence.channel_carries_real_packets_end_to_end` reports evidence for `bench.assertion_derived_evidence`, which is not a claim in the frozen plan.
- Assertion `planner.transport.capability_is_resolved_not_assumed` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
- Assertion `planner.transport.no_native_schema_is_claimed` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
- Assertion `planner.recovery.every_shape_in_5_3` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
- Assertion `planner.recovery.never_invents_a_plan` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
- Assertion `planner.schema.rejects_unrunnable_plans` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
- Assertion `planner.schema.role_fallback_is_surfaced_not_silent` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
- Assertion `planner.failure.raw_reply_is_preserved_by_production_planJob` reports evidence for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
- Assertion `planner.failure.no_automatic_second_turn` reports evidence for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
- Assertion `planner.failure.retry_is_an_owner_action_with_a_price` reports evidence for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
- Assertion `planner.prompt.strict_json_instruction_is_sent` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
- Assertion `bfp.planner.receives_the_claim_manifest_verbatim` reports evidence for `hub.build_from_plan`, which is not a claim in the frozen plan.
- Assertion `mapping.is_many_to_many_in_both_directions` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Assertion `mapping.61_shows_a_count_and_NAMES_what_is_unmapped` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Assertion `mapping.63_allowed_exceptions_are_exactly_the_plan_authorised_ones` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Assertion `mapping.invented_claim_ids_block_approval` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Assertion `mapping.role_substitution_is_recorded_and_coverage_follows_it` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Assertion `mapping.substitution_reaches_production_task_state_and_ui` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Assertion `mapping.approve_plan_is_unavailable_while_claims_are_unmapped` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
- Assertion `bir.minted_at_approval_by_production_approvePlanRevision` reports evidence for `plan.build_input_receipt`, which is not a claim in the frozen plan.
- Assertion `bir.binds_source_plan_and_claims_and_stops_execution_on_drift` reports evidence for `plan.build_input_receipt`, which is not a claim in the frozen plan.
- Assertion `bfp.is_a_first_class_hub_input_with_a_parsed_frozen_plan` reports evidence for `hub.build_from_plan`, which is not a claim in the frozen plan.
- Assertion `bfp.reuses_existing_continuation_machinery` reports evidence for `hub.build_from_plan`, which is not a claim in the frozen plan.
- Assertion `bench.candidate.is_not_hard_coded_to_the_current_tree` reports evidence for `bench.candidate_intake`, which is not a claim in the frozen plan.
- Assertion `bench.candidate.launcher_stages_it_through_the_existing_bounded_intake` reports evidence for `bench.candidate_intake`, which is not a claim in the frozen plan.
- Assertion `bench.run.has_an_id_a_state_and_an_end` reports evidence for `bench.candidate_intake`, which is not a claim in the frozen plan.
- Assertion `bench.fix.offered_only_when_something_is_fixable` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
- Assertion `bench.fix.packet_carries_the_evidence_not_a_description_of_it` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
- Assertion `bench.fix.repair_plan_is_bounded_to_the_failed_claims` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
- Assertion `bench.fix.creates_an_owner_approved_job_never_an_autonomous_loop` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
- Assertion `bench.baseline.only_a_run_that_passed_may_be_nominated` reports evidence for `bench.baseline_candidate`, which is not a claim in the frozen plan.
- Assertion `bench.baseline.nomination_does_not_replace_the_accepted_baseline` reports evidence for `bench.baseline_candidate`, which is not a claim in the frozen plan.
- Assertion `bench.baseline.action_is_mounted_and_says_it_is_a_nomination` reports evidence for `bench.baseline_candidate`, which is not a claim in the frozen plan.
- Assertion `buildcrew.134.off_then_on_restores_the_exact_child_configuration` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Assertion `buildcrew.132.turning_the_parent_on_does_not_force_children_on` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Assertion `buildcrew.legacy_jobs_open_with_the_behaviour_they_already_had` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Assertion `buildcrew.master_gates_behaviour_without_rewriting_the_preference` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Assertion `buildcrew.card_mounts_three_real_children_not_hard_coded_pills` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Assertion `buildcrew.reload_preserves_configuration_and_normalizes_legacy_once` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Assertion `buildcrew.a11y_semantics_match_operability` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
- Assertion `standalone.selection_is_immediately_durable_and_survives_remount` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
- Assertion `standalone.created_job_has_no_project_association_and_reload_preserves_it` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
- Assertion `standalone.rail_renders_standalone_and_job_output_truthfully` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
- Assertion `standalone.one_shared_transition_used_by_every_writer` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
- Assertion `package.tasks_settling_does_not_complete_a_build_from_plan_job` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Assertion `package.red_qualification_routes_to_fix_pass_and_stays_incomplete` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Assertion `package.partial_bundle_is_not_a_package` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Assertion `package.only_a_complete_green_package_completes_the_job` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Assertion `package.launcher_writes_it_over_existing_export_and_diff` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Assertion `audio.decode.injected_decoder_to_frame_exact_pcm` reports evidence for `audio.decode_materialize`, which is not a claim in the frozen plan.
- Assertion `audio.decode.failure_names_the_missing_capability_and_never_substitutes` reports evidence for `audio.decode_materialize`, which is not a claim in the frozen plan.
- Assertion `audio.contained.provenance_is_complete_and_hashes_are_real` reports evidence for `audio.contained_file`, which is not a claim in the frozen plan.
- Assertion `audio.contained.path_exists_only_because_bytes_were_written` reports evidence for `audio.contained_file`, which is not a claim in the frozen plan.
- Assertion `audio.ui.waveform_transport_handles_and_direct_controls_are_mounted` reports evidence for `audio.source_ui`, which is not a claim in the frozen plan.
- Assertion `audio.ui.range_changes_invalidate_the_derivative_and_summary_tracks_state` reports evidence for `audio.source_ui`, which is not a claim in the frozen plan.
- Assertion `audio.playback.play_selection_seeks_plays_and_stops_at_end` reports evidence for `audio.selection_playback`, which is not a claim in the frozen plan.
- Assertion `audio.policy.30s_to_3m_enforced_by_preflight_not_merely_displayed` reports evidence for `audio.range_policy`, which is not a claim in the frozen plan.
- Assertion `audio.preflight.blocks_unsupported_and_unknown_before_fetch` reports evidence for `audio.worker_preflight`, which is not a claim in the frozen plan.
- Assertion `audio.preflight.is_wired_before_the_sender_in_runHubWorkerTurn` reports evidence for `audio.worker_preflight`, which is not a claim in the frozen plan.
- Assertion `gptaudio.squad.sees_the_same_catalog_as_hub` reports evidence for `openai.gpt_audio_15_squad`, which is not a claim in the frozen plan.
- Assertion `gptaudio.catalog.capability_truth_is_complete` reports evidence for `openai.gpt_audio_15_squad`, which is not a claim in the frozen plan.
- Assertion `gptaudio.planner.eligibility_derives_from_the_catalog_not_the_family` reports evidence for `openai.gpt_audio_15_planner`, which is not a claim in the frozen plan.
- Assertion `gptaudio.exclusions.interact_and_projects_never_see_it` reports evidence for `openai.gpt_audio_15_planner`, which is not a claim in the frozen plan.
- Assertion `gptaudio.wire.real_hub_worker_emits_input_audio_with_the_derivative_only` reports evidence for `openai.gpt_audio_15_hub`, which is not a claim in the frozen plan.
- Assertion `gptaudio.wire.assembled_at_the_production_callsite_on_the_existing_sender` reports evidence for `openai.gpt_audio_15_hub`, which is not a claim in the frozen plan.
- Assertion `gptaudio.guard.non_chat_completions_route_blocked_before_fetch_zero_requests` reports evidence for `openai.gpt_audio_responses_guard`, which is not a claim in the frozen plan.
- Assertion `gptaudio.guard.is_a_production_callsite_not_a_test_only_check` reports evidence for `openai.gpt_audio_responses_guard`, which is not a claim in the frozen plan.
- Assertion `tablature.readiness.deterministic_chain_is_in_place` reports evidence for `tablature.transport_readiness`, which is not a claim in the frozen plan.
- Assertion `tablature.readiness.real_hub_request_sends_derivative_only_with_provenance` reports evidence for `tablature.transport_readiness`, which is not a claim in the frozen plan.
- Assertion `tablature.readiness.artifact_lineage_persists` reports evidence for `tablature.transport_readiness`, which is not a claim in the frozen plan.
- Assertion `audio.codec.production_decoder_is_the_browser_audiocontext` reports evidence for `audio.browser_codec_decode`, which is not a claim in the frozen plan.
- Assertion `bench.ui.one_page_title` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
- Assertion `bench.ui.structural_glass_from_tokens_only` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
- Assertion `bench.ui.wider_full_height_with_internal_scroll_and_no_clipping` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
- Assertion `bench.ui.height_chain_is_bounded_and_the_report_owns_the_scroll` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
- Assertion `bench.ui.information_hierarchy_preserved` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
- Assertion `telemetry.interact.settles_at_the_real_callsite` reports evidence for `telemetry.interact`, which is not a claim in the frozen plan.
- Assertion `telemetry.interact.normalizes_into_the_existing_schema` reports evidence for `telemetry.interact`, which is not a claim in the frozen plan.
- Assertion `telemetry.projects.settles_at_the_real_callsite` reports evidence for `telemetry.projects`, which is not a claim in the frozen plan.
- Assertion `telemetry.projects.carries_project_identity` reports evidence for `telemetry.projects`, which is not a claim in the frozen plan.
- Assertion `telemetry.roundtable.settles_per_seat_at_the_real_callsite` reports evidence for `telemetry.roundtable`, which is not a claim in the frozen plan.
- Assertion `telemetry.roundtable.seat_failure_is_its_own_class` reports evidence for `telemetry.roundtable`, which is not a claim in the frozen plan.
- Assertion `selfbuild.chain.intake_plan_receipt_planner_coverage_approval_and_bir` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
- Assertion `selfbuild.chain.contained_edit_failing_check_repair_passing_check` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
- Assertion `selfbuild.chain.grader_reaches_release_from_the_fixtures_own_evidence` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
- Assertion `selfbuild.chain.exportzip_sidecar_and_original_hash_unchanged` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
- Assertion `selfbuild.resume.same_job_same_workspace_same_ledger_after_interruption` reports evidence for `selfbuild.resume`, which is not a claim in the frozen plan.
- Assertion `selfbuild.package.production_route_produced_the_sidecar_artifact` reports evidence for `selfbuild.production_package_route`, which is not a claim in the frozen plan.
- Assertion `selfbuild.artifacts.receipt_plan_and_package_exist_on_disk` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
- Assertion `selfbuild.registered_root_is_staged_and_the_original_is_untouched` reports evidence for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
- Assertion `selfbuild.registered_root_is_offered_and_repair_does_not_restage_it` reports evidence for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
- Assertion `selfbuild.no_hard_coded_repair_engine` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
- Assertion `releases.one_summary_function_is_the_only_counter` reports evidence for `releases.single_authority`, which is not a claim in the frozen plan.
- Assertion `releases.identical_values_across_bench_markdown_and_releases` reports evidence for `releases.single_authority`, which is not a claim in the frozen plan.
- Assertion `fixpass.packet_survives_seed_creation_and_reload` reports evidence for `bench.fix_pass.evidence_binding`, which is not a claim in the frozen plan.
- Assertion `fixpass.handler_passes_the_packet_not_only_prose` reports evidence for `bench.fix_pass.evidence_binding`, which is not a claim in the frozen plan.
- Assertion `fixpass.plan_is_bound_not_reattached` reports evidence for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
- Assertion `fixpass.repair_planner_receives_structured_evidence` reports evidence for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
- Assertion `fixpass.repair_job_reuses_the_failed_candidate_lineage` reports evidence for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
- Assertion `fixpass.candidate_binding_is_a_production_callsite` reports evidence for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
- Assertion `fixpass.external_candidate_is_staged_from_the_exact_failed_file` reports evidence for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
- Assertion `fixpass.planning_is_blocked_until_candidate_and_plan_are_bound` reports evidence for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
- Assertion `selfbuild.root_id_survives_intake_snapshot_source_and_receipt` reports evidence for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
- Assertion `baseline.nomination_survives_reload` reports evidence for `bench.baseline_candidate.persistence`, which is not a claim in the frozen plan.
- Assertion `baseline.persistence_is_a_production_callsite_not_component_state` reports evidence for `bench.baseline_candidate.persistence`, which is not a claim in the frozen plan.
- Assertion `baseline.explicit_promotion_persists_and_red_cannot_overwrite` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
- Assertion `baseline.accept_action_is_mounted_and_owner_driven` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
- Assertion `baseline.production_freeze_route_archives_a_current_tree_candidate` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
- Assertion `baseline.accepted_baseline_is_usable_by_new_run` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
- Assertion `baseline.promotion_freezes_an_immutable_snapshot` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
- Assertion `squad.recommendation_can_evaluate_an_audio_task` reports evidence for `planner.audio_capability_context`, which is not a claim in the frozen plan.
- Assertion `audio.cda.real_package_api_is_driven_and_produces_a_real_wav` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
- Assertion `audio.cda.request_approval_acquisition_and_contained_cut` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
- Assertion `audio.cda.is_mounted_and_reuses_the_existing_authority` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
- Assertion `audio.cda.receipt_is_part_of_the_derivative_provenance` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
- Assertion `planner.audio.exact_profile_registered_and_roster_carries_truth` reports evidence for `planner.audio_capability_context`, which is not a claim in the frozen plan.
- Assertion `planner.audio.brief_names_eligible_workers_and_preflight_still_blocks` reports evidence for `planner.audio_capability_context`, which is not a claim in the frozen plan.
- Assertion `selfbuild.package.fixture_calls_the_production_route` reports evidence for `selfbuild.production_package_route`, which is not a claim in the frozen plan.

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **33/42 accounted · 0 deferred**
  - Integrity: Bench case `grader-authority` declares intent for `plan.machine_authority`, which is not a claim in the frozen plan.
  - Integrity: Bench case `grader-authority` declares intent for `bench.assertion_derived_evidence`, which is not a claim in the frozen plan.
  - Integrity: Bench case `planner-contract` declares intent for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Bench case `planner-contract` declares intent for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
  - Integrity: Bench case `build-from-plan` declares intent for `hub.build_from_plan`, which is not a claim in the frozen plan.
  - Integrity: Bench case `build-from-plan` declares intent for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Bench case `build-from-plan` declares intent for `plan.build_input_receipt`, which is not a claim in the frozen plan.
  - Integrity: Bench case `bench-loop` declares intent for `bench.candidate_intake`, which is not a claim in the frozen plan.
  - Integrity: Bench case `bench-loop` declares intent for `bench.fix_pass`, which is not a claim in the frozen plan.
  - Integrity: Bench case `bench-loop` declares intent for `bench.baseline_candidate`, which is not a claim in the frozen plan.
  - Integrity: Bench case `build-crew` declares intent for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Bench case `standalone-identity` declares intent for `hub.standalone_identity`, which is not a claim in the frozen plan.
  - Integrity: Bench case `candidate-package` declares intent for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `audio.source_ui`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `audio.selection_playback`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `audio.range_policy`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `audio.decode_materialize`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `audio.browser_codec_decode`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `audio.contained_file`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `audio.worker_preflight`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_15_hub`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_15_squad`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_15_planner`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `openai.gpt_audio_responses_guard`, which is not a claim in the frozen plan.
  - Integrity: Bench case `audio-gptaudio` declares intent for `tablature.transport_readiness`, which is not a claim in the frozen plan.
  - Integrity: Bench case `bench-visual-telemetry` declares intent for `bench.visual_contract`, which is not a claim in the frozen plan.
  - Integrity: Bench case `bench-visual-telemetry` declares intent for `telemetry.interact`, which is not a claim in the frozen plan.
  - Integrity: Bench case `bench-visual-telemetry` declares intent for `telemetry.projects`, which is not a claim in the frozen plan.
  - Integrity: Bench case `bench-visual-telemetry` declares intent for `telemetry.roundtable`, which is not a claim in the frozen plan.
  - Integrity: Bench case `self-build` declares intent for `selfbuild.product_path`, which is not a claim in the frozen plan.
  - Integrity: Bench case `self-build` declares intent for `selfbuild.resume`, which is not a claim in the frozen plan.
  - Integrity: Bench case `self-build` declares intent for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Bench case `self-build` declares intent for `selfbuild.production_package_route`, which is not a claim in the frozen plan.
  - Integrity: Bench case `self-build` declares intent for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
  - Integrity: Bench case `releases-authority` declares intent for `releases.single_authority`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `bench.fix_pass.evidence_binding`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `bench.baseline_candidate.persistence`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `audio.cda_fallback`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `planner.audio_capability_context`, which is not a claim in the frozen plan.
  - Integrity: Bench case `finalization-recovery` declares intent for `selfbuild.production_package_route`, which is not a claim in the frozen plan.
  - Integrity: Required claim `hub.audio_capability_badge` (plan line 1973) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `audio.modality_estimate` (plan line 1997) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `audio.base64_estimate_guard` (plan line 2001) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `audio.usage_settlement` (plan line 2005) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `audio.estimate_single_authority` (plan line 2009) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `audio.spend_policy_block` (plan line 2013) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `audio.spend_policy_no_recovery` (plan line 2017) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.runtime_watch_isolation` (plan line 2021) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.registered_root_staging` (plan line 2025) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.root_identity` (plan line 2029) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.live_root_immutable` (plan line 2033) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `selfbuild.zip_intake_preserved` (plan line 2037) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.tablature_end_to_end` (plan line 2093) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.selfbuild_end_to_end` (plan line 2098) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Required claim `smoke.selfheal_end_to_end` (plan line 2103) is declared by no bench case at all. Nothing in this run was capable of proving it.
  - Integrity: Assertion `plan.authority.frozen_before_any_lane_runs` reports evidence for `plan.machine_authority`, which is not a claim in the frozen plan.
  - Integrity: Assertion `plan.authority.graded_claims_are_exactly_the_plan_claims` reports evidence for `plan.machine_authority`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.evidence.exit_code_alone_proves_nothing` reports evidence for `bench.assertion_derived_evidence`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.evidence.channel_carries_real_packets_end_to_end` reports evidence for `bench.assertion_derived_evidence`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.transport.capability_is_resolved_not_assumed` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.transport.no_native_schema_is_claimed` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.recovery.every_shape_in_5_3` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.recovery.never_invents_a_plan` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.schema.rejects_unrunnable_plans` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.schema.role_fallback_is_surfaced_not_silent` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.failure.raw_reply_is_preserved_by_production_planJob` reports evidence for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.failure.no_automatic_second_turn` reports evidence for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.failure.retry_is_an_owner_action_with_a_price` reports evidence for `planner.no_hidden_paid_retry`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.prompt.strict_json_instruction_is_sent` reports evidence for `planner.structured_output`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bfp.planner.receives_the_claim_manifest_verbatim` reports evidence for `hub.build_from_plan`, which is not a claim in the frozen plan.
  - Integrity: Assertion `mapping.is_many_to_many_in_both_directions` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Assertion `mapping.61_shows_a_count_and_NAMES_what_is_unmapped` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Assertion `mapping.63_allowed_exceptions_are_exactly_the_plan_authorised_ones` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Assertion `mapping.invented_claim_ids_block_approval` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Assertion `mapping.role_substitution_is_recorded_and_coverage_follows_it` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Assertion `mapping.substitution_reaches_production_task_state_and_ui` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Assertion `mapping.approve_plan_is_unavailable_while_claims_are_unmapped` reports evidence for `planner.claim_task_mapping`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bir.minted_at_approval_by_production_approvePlanRevision` reports evidence for `plan.build_input_receipt`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bir.binds_source_plan_and_claims_and_stops_execution_on_drift` reports evidence for `plan.build_input_receipt`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bfp.is_a_first_class_hub_input_with_a_parsed_frozen_plan` reports evidence for `hub.build_from_plan`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bfp.reuses_existing_continuation_machinery` reports evidence for `hub.build_from_plan`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.candidate.is_not_hard_coded_to_the_current_tree` reports evidence for `bench.candidate_intake`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.candidate.launcher_stages_it_through_the_existing_bounded_intake` reports evidence for `bench.candidate_intake`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.run.has_an_id_a_state_and_an_end` reports evidence for `bench.candidate_intake`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.fix.offered_only_when_something_is_fixable` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.fix.packet_carries_the_evidence_not_a_description_of_it` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.fix.repair_plan_is_bounded_to_the_failed_claims` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.fix.creates_an_owner_approved_job_never_an_autonomous_loop` reports evidence for `bench.fix_pass`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.baseline.only_a_run_that_passed_may_be_nominated` reports evidence for `bench.baseline_candidate`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.baseline.nomination_does_not_replace_the_accepted_baseline` reports evidence for `bench.baseline_candidate`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.baseline.action_is_mounted_and_says_it_is_a_nomination` reports evidence for `bench.baseline_candidate`, which is not a claim in the frozen plan.
  - Integrity: Assertion `buildcrew.134.off_then_on_restores_the_exact_child_configuration` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Assertion `buildcrew.132.turning_the_parent_on_does_not_force_children_on` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Assertion `buildcrew.legacy_jobs_open_with_the_behaviour_they_already_had` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Assertion `buildcrew.master_gates_behaviour_without_rewriting_the_preference` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Assertion `buildcrew.card_mounts_three_real_children_not_hard_coded_pills` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Assertion `buildcrew.reload_preserves_configuration_and_normalizes_legacy_once` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Assertion `buildcrew.a11y_semantics_match_operability` reports evidence for `hub.buildcrew_state`, which is not a claim in the frozen plan.
  - Integrity: Assertion `standalone.selection_is_immediately_durable_and_survives_remount` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
  - Integrity: Assertion `standalone.created_job_has_no_project_association_and_reload_preserves_it` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
  - Integrity: Assertion `standalone.rail_renders_standalone_and_job_output_truthfully` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
  - Integrity: Assertion `standalone.one_shared_transition_used_by_every_writer` reports evidence for `hub.standalone_identity`, which is not a claim in the frozen plan.
  - Integrity: Assertion `package.tasks_settling_does_not_complete_a_build_from_plan_job` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Assertion `package.red_qualification_routes_to_fix_pass_and_stays_incomplete` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Assertion `package.partial_bundle_is_not_a_package` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Assertion `package.only_a_complete_green_package_completes_the_job` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Assertion `package.launcher_writes_it_over_existing_export_and_diff` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.decode.injected_decoder_to_frame_exact_pcm` reports evidence for `audio.decode_materialize`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.decode.failure_names_the_missing_capability_and_never_substitutes` reports evidence for `audio.decode_materialize`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.contained.provenance_is_complete_and_hashes_are_real` reports evidence for `audio.contained_file`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.contained.path_exists_only_because_bytes_were_written` reports evidence for `audio.contained_file`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.ui.waveform_transport_handles_and_direct_controls_are_mounted` reports evidence for `audio.source_ui`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.ui.range_changes_invalidate_the_derivative_and_summary_tracks_state` reports evidence for `audio.source_ui`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.playback.play_selection_seeks_plays_and_stops_at_end` reports evidence for `audio.selection_playback`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.policy.30s_to_3m_enforced_by_preflight_not_merely_displayed` reports evidence for `audio.range_policy`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.preflight.blocks_unsupported_and_unknown_before_fetch` reports evidence for `audio.worker_preflight`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.preflight.is_wired_before_the_sender_in_runHubWorkerTurn` reports evidence for `audio.worker_preflight`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.squad.sees_the_same_catalog_as_hub` reports evidence for `openai.gpt_audio_15_squad`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.catalog.capability_truth_is_complete` reports evidence for `openai.gpt_audio_15_squad`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.planner.eligibility_derives_from_the_catalog_not_the_family` reports evidence for `openai.gpt_audio_15_planner`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.exclusions.interact_and_projects_never_see_it` reports evidence for `openai.gpt_audio_15_planner`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.wire.real_hub_worker_emits_input_audio_with_the_derivative_only` reports evidence for `openai.gpt_audio_15_hub`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.wire.assembled_at_the_production_callsite_on_the_existing_sender` reports evidence for `openai.gpt_audio_15_hub`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.guard.non_chat_completions_route_blocked_before_fetch_zero_requests` reports evidence for `openai.gpt_audio_responses_guard`, which is not a claim in the frozen plan.
  - Integrity: Assertion `gptaudio.guard.is_a_production_callsite_not_a_test_only_check` reports evidence for `openai.gpt_audio_responses_guard`, which is not a claim in the frozen plan.
  - Integrity: Assertion `tablature.readiness.deterministic_chain_is_in_place` reports evidence for `tablature.transport_readiness`, which is not a claim in the frozen plan.
  - Integrity: Assertion `tablature.readiness.real_hub_request_sends_derivative_only_with_provenance` reports evidence for `tablature.transport_readiness`, which is not a claim in the frozen plan.
  - Integrity: Assertion `tablature.readiness.artifact_lineage_persists` reports evidence for `tablature.transport_readiness`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.codec.production_decoder_is_the_browser_audiocontext` reports evidence for `audio.browser_codec_decode`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.ui.one_page_title` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.ui.structural_glass_from_tokens_only` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.ui.wider_full_height_with_internal_scroll_and_no_clipping` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.ui.height_chain_is_bounded_and_the_report_owns_the_scroll` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
  - Integrity: Assertion `bench.ui.information_hierarchy_preserved` reports evidence for `bench.visual_contract`, which is not a claim in the frozen plan.
  - Integrity: Assertion `telemetry.interact.settles_at_the_real_callsite` reports evidence for `telemetry.interact`, which is not a claim in the frozen plan.
  - Integrity: Assertion `telemetry.interact.normalizes_into_the_existing_schema` reports evidence for `telemetry.interact`, which is not a claim in the frozen plan.
  - Integrity: Assertion `telemetry.projects.settles_at_the_real_callsite` reports evidence for `telemetry.projects`, which is not a claim in the frozen plan.
  - Integrity: Assertion `telemetry.projects.carries_project_identity` reports evidence for `telemetry.projects`, which is not a claim in the frozen plan.
  - Integrity: Assertion `telemetry.roundtable.settles_per_seat_at_the_real_callsite` reports evidence for `telemetry.roundtable`, which is not a claim in the frozen plan.
  - Integrity: Assertion `telemetry.roundtable.seat_failure_is_its_own_class` reports evidence for `telemetry.roundtable`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.chain.intake_plan_receipt_planner_coverage_approval_and_bir` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.chain.contained_edit_failing_check_repair_passing_check` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.chain.grader_reaches_release_from_the_fixtures_own_evidence` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.chain.exportzip_sidecar_and_original_hash_unchanged` reports evidence for `selfbuild.candidate_package`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.resume.same_job_same_workspace_same_ledger_after_interruption` reports evidence for `selfbuild.resume`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.package.production_route_produced_the_sidecar_artifact` reports evidence for `selfbuild.production_package_route`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.artifacts.receipt_plan_and_package_exist_on_disk` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.registered_root_is_staged_and_the_original_is_untouched` reports evidence for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.registered_root_is_offered_and_repair_does_not_restage_it` reports evidence for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.no_hard_coded_repair_engine` reports evidence for `selfbuild.product_path`, which is not a claim in the frozen plan.
  - Integrity: Assertion `releases.one_summary_function_is_the_only_counter` reports evidence for `releases.single_authority`, which is not a claim in the frozen plan.
  - Integrity: Assertion `releases.identical_values_across_bench_markdown_and_releases` reports evidence for `releases.single_authority`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.packet_survives_seed_creation_and_reload` reports evidence for `bench.fix_pass.evidence_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.handler_passes_the_packet_not_only_prose` reports evidence for `bench.fix_pass.evidence_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.plan_is_bound_not_reattached` reports evidence for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.repair_planner_receives_structured_evidence` reports evidence for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.repair_job_reuses_the_failed_candidate_lineage` reports evidence for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.candidate_binding_is_a_production_callsite` reports evidence for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.external_candidate_is_staged_from_the_exact_failed_file` reports evidence for `bench.fix_pass.candidate_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `fixpass.planning_is_blocked_until_candidate_and_plan_are_bound` reports evidence for `bench.fix_pass.plan_binding`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.root_id_survives_intake_snapshot_source_and_receipt` reports evidence for `selfbuild.registered_repo_source`, which is not a claim in the frozen plan.
  - Integrity: Assertion `baseline.nomination_survives_reload` reports evidence for `bench.baseline_candidate.persistence`, which is not a claim in the frozen plan.
  - Integrity: Assertion `baseline.persistence_is_a_production_callsite_not_component_state` reports evidence for `bench.baseline_candidate.persistence`, which is not a claim in the frozen plan.
  - Integrity: Assertion `baseline.explicit_promotion_persists_and_red_cannot_overwrite` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
  - Integrity: Assertion `baseline.accept_action_is_mounted_and_owner_driven` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
  - Integrity: Assertion `baseline.production_freeze_route_archives_a_current_tree_candidate` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
  - Integrity: Assertion `baseline.accepted_baseline_is_usable_by_new_run` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
  - Integrity: Assertion `baseline.promotion_freezes_an_immutable_snapshot` reports evidence for `bench.baseline_candidate.promotion`, which is not a claim in the frozen plan.
  - Integrity: Assertion `squad.recommendation_can_evaluate_an_audio_task` reports evidence for `planner.audio_capability_context`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.cda.real_package_api_is_driven_and_produces_a_real_wav` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.cda.request_approval_acquisition_and_contained_cut` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.cda.is_mounted_and_reuses_the_existing_authority` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
  - Integrity: Assertion `audio.cda.receipt_is_part_of_the_derivative_provenance` reports evidence for `audio.cda_fallback`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.audio.exact_profile_registered_and_roster_carries_truth` reports evidence for `planner.audio_capability_context`, which is not a claim in the frozen plan.
  - Integrity: Assertion `planner.audio.brief_names_eligible_workers_and_preflight_still_blocks` reports evidence for `planner.audio_capability_context`, which is not a claim in the frozen plan.
  - Integrity: Assertion `selfbuild.package.fixture_calls_the_production_route` reports evidence for `selfbuild.production_package_route`, which is not a claim in the frozen plan.
  - Contradicted: Interact navigation grammar and ticket policy.
  - Contradicted: Planner Output Contract: deterministic recovery, schema validation, no hidden paid retry.
  - Contradicted: Build From Plan: frozen plan as planner context, claim→task coverage, Build Input Receipt.
  - Contradicted: Recovery: repair handoff binding, durable baseline + promotion, audio CDA fallback, planner audio truth, production package route, release hygiene + shipped fingerprint gate.
  - Unimplemented required claim: hub.return_to_plan (plan line 1945) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: hub.stop_job (plan line 1949) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: hub.run_action_truth (plan line 1957) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: hub.blocker_action_truth (plan line 1961) — the plan requires production-mount for this claim and no passed assertion emitted it.
  - Unimplemented required claim: hub.stage_navigation_truth (plan line 1965) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: hub.manage_presets_navigation (plan line 1969) — the plan requires production-behavior for this claim and no passed assertion emitted it.
  - Unimplemented required claim: smoke.tablature_end_to_end (plan line 2093) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.selfbuild_end_to_end (plan line 2098) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
  - Unimplemented required claim: smoke.selfheal_end_to_end (plan line 2103) — the plan requires production-mount, production-callsite for this claim and no passed assertion emitted them.
- Lanes still ran: 35 proven, 4 contradicted, 0 unproven.

## Needs a person

- Live canary: tablature.musical_accuracy
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
