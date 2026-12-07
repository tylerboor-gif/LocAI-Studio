# v6.8.8.6 "Errand": closed in session 6B, waiting on Ty (NOT RELEASED)

## Ty's steps (one list; about 1 hour 50 minutes in all; $0 unless you pay; about 79 private-cloud calls)

Never type a SHA: each command fills it in. If a step shows something not written here, stop and send the output or a screenshot.

1. **Pull and restart (about 10 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. No `npm install` (`package.json` and `package-lock.json` are unchanged). LocAI Voice, LocAI Senses and LocAI Browser rebuild on start (their Swift changed); the stage says so while they build.
   ```bash
   npm run dev
   ```
2. **route-1 (about 30 min; $0; 38 private-cloud calls, made-up sentences only).**
   ```bash
   npm run probe -- --stage route-1 --sha $(git rev-parse HEAD)
   ```
   At the end it names each one-line change it chose, by file and line: `LIVE_QUERY_WRITER` (`src/utils/tai/browser/queryWriter.ts`), `LIVE_NEEDS_FRESH`, `LIVE_IDENTITY_ROUTING`, `LIVE_REQUEST_WORDING`, `LIVE_ACT_ARRANGEMENT` (all in `src/utils/tai/router/intents.ts`) and `LIVE_LIGHT_IDENTITY` (`src/utils/tai/brains/appleBrain.ts`). Make each change exactly as printed, save, stop and start `npm run dev` again. If it names none, change nothing. Send the receipt as before. (If `LIVE_REQUEST_WORDING` becomes `n1k` or `n1s`, "remember that…" is kept during the turn from then on.)
3. **turn-1 (about 5 min; $0; 0 calls).** Its receipt now carries capture restarts in the first 10 s, ms to first audio, ms to "listening" and whether your first word came before the last restart.
   ```bash
   npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
   ```
4. **practice-1 (about 6 min; $0; 0 calls).** If it says APPLE_NOT_READY, wait a minute and run it again (a cold model after a restart).
   ```bash
   npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)
   ```
5. **A full check-up (about 25 min; $0; about 41 private-cloud calls):** TIA › Check-up, full, then export. Before: 229 of 257, routing 47, memory misses r5 and n2 (12-07, `1159df74`). Look for: r5 passes, n1 and r4 still pass, neither n2 nor n7 misses. Apple's identity cases are now asked as a turn asks them, so their count may fall until the identity routing route-1 picked is live; that is the check-up reading what you hear.
6. **One conversation (about 10 min; $0; a few private-cloud calls, one per lookup).** First set TIA › Voice › "Stop listening after quiet" to 1 minute. Then: "Who are you?"; tell her two things about yourself and ask her to remember one ("Remember that I live in Raleigh, North Carolina."), then correct it ("No, Durham."); "I want to bake bread this weekend, which flowers should I buy?" and say yes when she offers to look; speak over the end of one of her answers; then stay quiet: after a minute she says "It's been quiet for 1 minute, so I've stopped listening." "Listening" now shows a few seconds after the microphone starts, once your first words can no longer be lost.
7. **Checkpoint 1 on the practice site (about 6 min; $0; 0 calls).** First, on Today, press "Cancel it" on the Chicago errand: it still holds the 12-06 practice reservation, and she would answer "already reserved". Then press Start an errand and say "Book parking for my Chicago trip on the practice site, Central lot." Expect a step card for the plate, the terms popover beside the stage, "Yes", reserved. Then say the same sentence again: she says it is already reserved, with the confirmation, and presses nothing.
8. **Checkpoint 2 on ParkRDU, watching her browser, with no cancelling in between (about 15 min; $0 unless you pay; 0 calls).** Say "Book parking at RDU for my Chicago trip, Central lot." It opens ParkRDU as a new booking on the same trip and starts at its first step. Answer each ask-first step yourself; read each step card, and say no to any press worded as a final reservation unless you want it (whether ParkRDU reserves before payment is not known). If asked to sign in, sign in yourself in her window. At payment she stops; pay in her window or press Stop here. Either ends the checkpoint. Send the receipts as before.

Then the milestone grid, yours to dispatch. On GitHub: Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow. Branch `claude/exciting-lovelace-bouhrn`. sha: open the pull request, Commits tab, the last commit, "Copy full SHA" (never typed). authorization: `AUTHORIZE_FULL_GRID`. runner: leave `ubuntu-24.04`. Then Run workflow. Merging is yours.

## Questions for Ty

One table, each with its default, what it means in use and a scenario: [CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md), "Questions for Ty". Where you do not answer, the default stands.

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md). Close report: [CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Closed in session 6B (gates E, C, Z). The green tip is `8eb4d4de` (run 47887163451; the quick lane reads ESCALATED E1, so the milestone grid is yours to dispatch). Your steps use `$(git rev-parse HEAD)`, so no SHA is typed in them. The pull request to `main` is opened by the builder; the run is named in BUILD_STATE.
- Nothing from 6B has run on your Mac. The Swift (LocAI Voice, Senses, Browser, Evals) compiles first on the CI Mac.

## Carried

Written out in [CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md), "Carried to v6.8.8.7". In short: the check-up's w03 and t02; habits and failed practice steps in the heavier overnight step; the `reference` evidence source; Vision's table reading has no caller; a general question still needs the word "shelf"; `IN_PROGRESS_CATEGORIES` and `changePitch`; two session 3 proposals; turn-1's split sentence; the restricted-conversation yes/no word rule; `learner.ts`'s "remember" rule until a keep wording is live; the page-side echo rules stay by your ruling.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
