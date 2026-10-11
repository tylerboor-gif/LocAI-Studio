# Qualification — . (v6.6.6)

**Generated 2026-09-19T19:44:49.163Z from a Test Bench run. Not hand-authored.**

`25 Proven · 1 Contradicted · 0 Unproven · 5 Owner Smoke · 1 Live Canary`

+25 newly proven · 1 true regressions · 0 baseline defects resolved · 0 inherited

**Regressions introduced by this candidate:**
- NEW → CONTRADICTED: interact-nav

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | 02-LocAI-studio_v6.6.6.zip | 15782005 B | `26866a0fe2009a7b` |
| candidate | . (v6.6.6) | working tree | `946570a9813b54c6` |
| build-plan | LocAI_v6_6_6_RELEASE_INTEGRITY_UI_WIRING_TABLATURE_READINESS_BUILD_PLAN.md | 73550 B | `c82c9ea30314f84f` |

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

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **CHECKPOINT**
- Release gate: **FAIL**
- Plan coverage: **21/24 accounted · 3 deferred**
  - Contradicted: Interact navigation grammar and ticket policy.
- Lanes still ran: 25 proven, 1 contradicted, 0 unproven.

## Explicit deferments

- Gemini Interactions migration, shared streaming transport and provider-side storage policy (plan §1).
- Folder source intake: the directory picker yields a flat file list, and packaging it client-side would duplicate archive/traversal rules that belong to scripts/heal/intake.mjs (plan §3B).

## Needs a person

- Owner smoke: Smoke A — repository intake and the full live self-heal run.
- Owner smoke: Smoke B — Test Bench report legibility and Releases deep-link.
- Owner smoke: Smoke C — Projects conversation navigation.
- Owner smoke: Smoke D — Audio clip selection and source summary.
- Owner smoke: Smoke E — telemetry appears without changing ordinary behaviour.
- Live canary: Provider-facing behaviour: no paid call was made by the builder.

_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._
