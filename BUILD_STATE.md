# LocAI v6.8.6.5 Knowing II — build state NOT RELEASED

**Status: OWNER-REVIEW DEVELOPMENT BASELINE · AUTOMATED QUALIFICATION FAILED (397/403) · NOT RELEASED · NOT FULLY QUALIFIED.** Branch `claude/brave-allen-ypz9mu` from `main` `becc3319db901ef10202a13df76e0d2cee115a92`. The last merged baseline is v6.8.6.4 Foundations (owner-accepted development baseline, not released, not fully qualified; [v6.8.6.4 close notes](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md), [gate reports](docs/build-contract/v6.8.6.4/GATE_REPORTS.md)). Its failed milestone verdict (run 42428121738 on `4134d9a`: 389 executed, 386 PASS, 3 FAIL) and accepted exceptions stand unchanged.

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
| Owner Checkpoint A | Passed 2026-11-08 | Both `knowing-a` receipts VALID 8/0/0 on `3efa1d0` (layer on posted to #101; layer off attached by Ty); visual smoke PASS; Hub/Roundtable stay by kind; no merge at A ([results](docs/build-contract/v6.8.6.5/GATE_REPORTS.md)) |
| A follow-up | Done | "What the model saw" linked by shared reference (trace id, economic request id) to the usage receipts in Chat, Projects and Roundtable and to the Hub Ledger; `v6865-model-context-link.tsx` 4/4 |
| 6 Shelf | Done | Launcher `scripts/tai-store/shelf.mjs`, window `src/utils/knowing/shelf.ts`, TAI `senses/shelfReader.ts`, screen What TAI can do › Shelf; `v6865-shelf.ts` 13/13, `v6865-shelf-panel.tsx` 1/1 |
| 7 Close | Done | [Close notes](docs/build-contract/v6.8.6.5/CLOSE_NOTES.md) (coverage matrix, stored data, rollback, exceptions); `knowing-b` probe stage |
| Close touches | Done | Keep TAI ready (`keepReady.ts`, `taiReadiness` prepare, Pocket idle pause), version 6.8.6.5, notice in every browser, `knowing-ready` probe in `knowing-b`; `v6865-keep-ready.ts`, `probe:test` 28/28 |
| Checkpoint B fixes | Done | probe reads Apple `state`; one effective-voice resolver and Pocket roster at startup; Pocket worker atomic generation lock, crash notice/receipt/restart, no audio after Stop; house rule 14 ([RESUME](RESUME.md)) |
| Checkpoint B round 2 | Done | Pocket warm retried after a transient failure; keep-ready trace and last-warm facts on the launcher; refused voice leaves a receipt with the real fallback reason; probe measures the app's selected voice and fails fast (`knowing-ready-only` stage) ([RESUME](RESUME.md)) |
| Owner Checkpoint B | **Scoped owner acceptance** | Shelf live functionality reported proven; focused `knowing-ready-only` on `fadbdd9` VALID 3/0/0; real Pocket first-audio Apple fallback deferred to .6; [RCA and owner exceptions](docs/build-contract/v6.8.6.5/OWNER_EXCEPTION_RCA_2026-11-08.md). No new full `knowing-b` stage on that SHA. |

**Milestone grid COMPLETE and FAILED:** [run #42538010171](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42538010171) on tested SHA `fadbdd9a470d91033e6557c0818a160a9875f92b`: 403 executed, 397 PASS, 6 FAIL, 0 skipped/reused/unknown/not-run. Two explicitly held vision failures (#102) and four other blocking failures; GitHub verifier `verified: false`. [Preserved artifact](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42538010171/artifacts/13640682095) and [owner exception / RCA](docs/build-contract/v6.8.6.5/OWNER_EXCEPTION_RCA_2026-11-08.md). Owner requested a review PR for a **not-fully-qualified development baseline**. The review branch changes docs/visible release notes only; it is not the tested exact SHA. No merger or release designation is implied. Findings: [FINDINGS_LEDGER.md](docs/build-contract/v6.8.6.5/FINDINGS_LEDGER.md).
