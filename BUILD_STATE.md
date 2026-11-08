# LocAI v6.8.6.5 Knowing II — build state NOT RELEASED

**Status: IN DEVELOPMENT · NOT RELEASED · NOT FULLY QUALIFIED.** Branch `claude/brave-allen-ypz9mu` from `main` `becc3319db901ef10202a13df76e0d2cee115a92`. The last merged baseline is v6.8.6.4 Foundations (owner-accepted development baseline, not released, not fully qualified; [v6.8.6.4 close notes](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md), [gate reports](docs/build-contract/v6.8.6.4/GATE_REPORTS.md)). Its failed milestone verdict (run 42428121738 on `4134d9a`: 389 executed, 386 PASS, 3 FAIL) and accepted exceptions stand unchanged.

Plan: [v6.8.6.5 build plan](docs/build-contract/v6.8.6.5/LocAI_v6_8_6_5_KNOWING_II_BUILD_PLAN_2026-11-07.md). Permanent rules: [HOUSE_RULES](docs/HOUSE_RULES.md).

| Gate | State | Evidence |
|---|---|---|
| 1a Findings ledger | Done | [FINDINGS_LEDGER.md](docs/build-contract/v6.8.6.5/FINDINGS_LEDGER.md): every card checked against `becc331` |
| 1b Remove Background presence | Done | `102f013`. Quick lane escalated (E1, deleted code, E4); all selected tests pass except Swift sims NOT RUN (no `swiftc` in the build container) |
| 1c `knowing-a` probe skeleton | Done | `41cd14e`; `npm run probe:test` 26/26 |
| 2 Source identity | Done | `src/utils/knowing/`, [SOURCE_IDENTITY.md](docs/build-contract/v6.8.6.5/SOURCE_IDENTITY.md); restore B01–B04 fixed; `v6865-source-identity.ts` 9/9, `v6865-restore-integrity.ts` 4/4 |
| 3 Integrity | Done | M01–M08, E01–E03, DOC01/02(DOCX)/04–06, Shelf extraction limits; [gate reports](docs/build-contract/v6.8.6.5/GATE_REPORTS.md) |
| 4 What the model saw, privacy | Done | R64-01/02/03/05/06, record for TAI/Chat/Projects, sourcePolicy replaces Mail containment; [gate reports](docs/build-contract/v6.8.6.5/GATE_REPORTS.md) |
| 5 Live beats background | Done | priority layer, bounded recall, parallel lookups, summary publish guard, `knowing-responsiveness` probe; [gate reports](docs/build-contract/v6.8.6.5/GATE_REPORTS.md) |
| Owner Checkpoint A | **Waiting for Ty** | `knowing-a` receipt, before/after numbers, Hub/Roundtable coverage and exit-ramp decisions ([RESUME](RESUME.md)) |
| 6 Shelf, 7 Close, Checkpoint B | Not started | — |

No milestone grid has been run for this build. One run, triggered by Ty on the final candidate SHA, answers every escalation.
