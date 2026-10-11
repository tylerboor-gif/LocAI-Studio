# Qualification — LocAI-studio_v6.6.5.3 (v6.6.6)

**Generated 2026-09-19T13:50:12.402Z from a Test Bench run. Not hand-authored.**

`15 Proven · 0 Contradicted · 0 Unproven · 5 Owner Smoke · 1 Live Canary`

+15 newly proven · 0 true regressions · 0 baseline defects resolved · 0 inherited

## Inputs

| Role | Identity | Size | SHA-256 |
|---|---|---|---|
| baseline | baseline.zip | 15667397 B | `a0d7115b402d6124` |
| candidate | LocAI-studio_v6.6.5.3 (v6.6.6) | working tree | `35e59fa131d66691` |
| build-plan | LocAI_v6_6_6_CONTROLLED_ACCESS_TEST_BENCH_REPOSITORY_INTAKE_AUDIO_TELEMETRY_BUILD_PLAN.md | 28973 B | `dedc2d8d600981e8` |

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

## Gates

- Typecheck: `pass`
- Production build: `pass`
- Qualification level: **RELEASE**
- Release gate: **PASS**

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
