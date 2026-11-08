# v6.8.6.5 Knowing II — resume pointer

**IN DEVELOPMENT · NOT RELEASED · NOT FULLY QUALIFIED.** Branch `claude/brave-allen-ypz9mu`, based on the merged v6.8.6.4 development baseline (`main` at `becc3319db901ef10202a13df76e0d2cee115a92`). Plan and references: [build folder](docs/build-contract/v6.8.6.5/). House rules win: [HOUSE_RULES](docs/HOUSE_RULES.md); test budget: [TESTING](docs/TESTING.md).

## Status

| Gate | State |
|---|---|
| 1–5 | **Done** — [gate reports](docs/build-contract/v6.8.6.5/GATE_REPORTS.md) |
| Owner Checkpoint A | **Passed** (2026-11-08): both `knowing-a` receipts VALID 8/0/0 on `3efa1d0`; visual smoke PASS; Hub/Roundtable stay by kind; continue to B ([results](docs/build-contract/v6.8.6.5/GATE_REPORTS.md#owner-checkpoint-a--results-and-decisions-2026-11-08)) |
| Checkpoint A follow-up | **Done** — model context linked to usage receipts and the Hub Ledger |
| 6 The Shelf | **Done** |
| 7 Close | **Done** — [close notes](docs/build-contract/v6.8.6.5/CLOSE_NOTES.md): coverage matrix, stored data, rollback, exceptions |
| **Owner Checkpoint B** | **Waiting for Ty** (below). Not merged. |

## Owner Checkpoint B — what Ty does

Candidate SHA: the head of `claude/brave-allen-ypz9mu` (the commit that adds this note).

1. Get the exact commit:
```bash
git fetch origin && git checkout <sha>
```
2. Quit LocAI and start it again, so the launcher has the Shelf routes:
```bash
npm run dev
```
3. Run the stage. It runs the Mac checks, the 14 Knowing II fixture files, the Shelf launcher check and the speed measurement, shows you the comment and asks before posting:
```bash
npm run probe -- --stage knowing-b --sha <sha>
```
4. Start the one milestone grid on GitHub (Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow), with the 40-character SHA and `AUTHORIZE_FULL_GRID`. Or from a terminal:
```bash
gh workflow run milestone-full-grid.yml --ref claude/brave-allen-ypz9mu -f sha=<sha> -f authorization=AUTHORIZE_FULL_GRID
```
5. Use the Shelf for real (What TAI can do › **Shelf**):
   1. Type the path of a small folder of your own documents and press **Preview**. Check what will be read and what's left out, then **Add to Shelf and index**.
   2. Ask TAI, with the word "Shelf": "Check my Shelf: …". Open the citations (Shelf screen › Citations from recent answers).
   3. Change one of the documents and ask again. The old citation should say unavailable; the new answer cites the new text.
   4. **Remove** the folder; ask again (TAI should say the Shelf has no folders).
6. Confirm "What the model saw" is understandable, including the new "Context" line under a Chat, Projects or Roundtable receipt and in the Hub Ledger's record detail. Confirm TAI stays responsive throughout.
7. Then the merge decision.

## Questions for Ty

1. **Shelf search is by words in this build.** Meaning-based search needs a local embedder that doesn't download anything (the in-tab one fetches weights on first use). Use the launcher's embedder in v6.8.6.6, or keep words?
2. **Regression budget:** the `knowing-a` load was light (no index yields), so neither run shows contention. Suggested budget: recall p95 under load ≤ 300 ms with no keyword fallbacks. Or ask for a heavier probe load first.
3. **Roadmap document still missing.** The audit register you supplied is now in the build folder, but it has no R64 cards (those are in `LocAI_v6_8_6_5_Knowing_II_Integrity_Shelf_and_Roadmap.md`). The R64 rows stay checked against the plan's one-liners.
4. **Rollback cost:** going back to v6.8.6.4 makes it re-embed Gallery vectors written by this build when they're searched (paid with the OpenAI backend). Details in the close notes.
5. Still open from Checkpoint A: the notice says "What TAI can do › Automations" (the tab's real name), and it shows only in the browser where the switch was on.

## Escalations (for the one milestone run; not acted on)

- **Candidate quick lane** (`npm run test:quick` vs `origin/main`, 99 changed files) escalated:
  - E1: `suites.ts`.
  - E2: `ModelSawPanel.tsx`, `TaiCapabilitiesWorkspace.tsx`, `toolBridge.ts` and others.
  - E3: `inferenceBroker.ts`, `billingReceipt.ts`, `requestTrace.ts`, `tai-store/telemetry.mjs`, `activity/client.ts`.
  - E4: 758 s selected; 216 protected tests ran, 115 deferred.
  - Deleted code: Gate 1b.
- **Results:** every executed test passed except the expected environment failures:
  - `gallery-radial-preview.tsx` needs git object `94815e9` (shallow clone).
  - Swift simulations (`tai-senses.ts`, `v686-mic.ts`) report NOT RUN without `swiftc`.
- The 55 deferred files that directly import a changed file were then run one by one: see [the Gate 7 report](docs/build-contract/v6.8.6.5/GATE_REPORTS.md#gate-7--close).
- Earlier gates' escalations are batched into the same milestone run.

## Carried exceptions

See [close notes](docs/build-contract/v6.8.6.5/CLOSE_NOTES.md#exceptions-and-follow-ups-carried-not-fixed-here) and [v6.8.6.4 close notes](docs/build-contract/v6.8.6.4/CLOSE_NOTES.md).
