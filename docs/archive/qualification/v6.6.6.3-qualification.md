# Qualification — . (v6.6.6.3)

**Generated 2026-09-22T13:58:00.209Z from a Test Bench run. Not hand-authored.**

`5 Proven · 0 Contradicted · 0 Unproven · 5 Owner Smoke · 2 Live Canary`

+5 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | LocAI-studio_v6.6.6.2.zip | 16477101 B | `86fab6f9f15e0d4b` |
| candidate | . (v6.6.6.3) | working tree | `e74b6e4833689df4` |
| build-plan | 01-LocAI_v6_6_6_3_THREE_SMOKE_CLOSURE_BUILD_PLAN.md | 54505 B | `1ab2848b87f247f9` |

## Claims and evidence

| Claim | Verdict | Strongest evidence |
|---|---|---|
| package.json and APP_VERSION agree | `PROVEN` | command: `node scripts/check-version.mjs` (exit 0) |
| TypeScript typecheck passes | `PROVEN` | command: `npm run typecheck` (exit 0) |
| Production build succeeds | `PROVEN` | command: `npm run build` (exit 0) |
| v6.6.6.2 Gate A/B: lifecycle and button honesty, Standalone owner path through the real Composer | `PROVEN` | command: `npm run test:v6662` (exit 0) |
| v6.6.6.3 execution truth, recovery, planner discipline, artifact authority and Runtime II bridge kernel | `PROVEN` | command: `npm run test:v6663-closure` (exit 0) |

## Release claims (frozen build plan)

Authority: `01-LocAI_v6_6_6_3_THREE_SMOKE_CLOSURE_BUILD_PLAN.md` · plan SHA `1ab2848b87f247f9` · claim manifest `498cfb3786d10481` · parser `locai-plan-claim-parser-1`

| Claim | Required | Verdict | Evidence required | Evidence emitted |
|---|---|---|---|---|
| `hub.active_request_truth` | yes | `PROVEN` | production-callsite, production-behavior | production-callsite, production-behavior |
| `hub.live_burn_truth` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.resume_queued_semantics` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `hub.recovery_worker_visibility` | yes | `PROVEN` | production-mount, production-behavior | production-mount, production-behavior |
| `hub.execution_policy_does_not_stale_plan` | yes | `PROVEN` | production-callsite, production-behavior | production-behavior, production-callsite |
| `hub.spend_ceiling_in_place` | yes | `PROVEN` | production-mount, production-behavior | production-behavior, production-mount |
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
| `regression.v6662_closure_suite` | yes | `PROVEN` | production-behavior | production-behavior |
| `release.package_hygiene` | yes | `PROVEN` | artifact, production-behavior | production-behavior, artifact |
| `smoke.tablature_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `smoke.selfbuild_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `smoke.selfheal_end_to_end` | yes | `OWNER_SMOKE` | production-mount, production-callsite | production-mount, production-callsite |
| `tablature.musical_accuracy` | no | `LIVE_CANARY` | — | — |

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**
- Plan coverage: **30/30 accounted · 0 deferred**

## Needs a person

- Owner smoke: hub.sticky_chrome_polish
- Owner smoke: hub.lead_activity_visible
- Owner smoke: smoke.tablature_end_to_end
- Owner smoke: smoke.selfbuild_end_to_end
- Owner smoke: smoke.selfheal_end_to_end
- Live canary: tablature.musical_accuracy
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
