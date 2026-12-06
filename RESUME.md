# v6.8.8.6 "Errand": session 2B built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 19 minutes in all; $0; 0 private-cloud calls)

1. **Pull and restart (about 2 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. **No `npm install`**: `package.json` and `package-lock.json` are unchanged since `main`. Quit LocAI and start it again with `npm run dev`. No Swift changed in 2B, so LocAI Senses does not rebuild. TIA's memory store adds one column on start.
2. **Open Check-up (about 1 min; $0; 0 private-cloud calls).** Check-up > Health > Sleep renders. Each change shows its own proof line.
3. **"Remind me to stretch in 20 minutes" (about 2 min; $0; 0 private-cloud calls).** Say or type it. Approve the review card where you are talking: under the stage's composer, or beside Mini when she is docked. It shows the exact time it worked out. See it in Reminders.
4. **See the notification (about 12 min, mostly waiting; $0; 0 private-cloud calls).** Reload LocAI in the browser, wait a minute, then close LocAI's tab. About nine minutes before the reminder's time, a notification from LocAI Senses says "Stretch is due at <time>." (Needs "Read your reminders" on and speaking-up not Off.)
5. **Look (about 2 min; $0; 0 private-cloud calls).**
   - Mini's two nodes are solid.
   - The changes node is bright pink on the big orb and on Mini.
   - In the rail, "Conversations and history · Activity" is below Wake phrases, and the Diagnostics pill is below the TIA Native status.
   - Today has no "long-term commitment" to-do line and no offer to quit Chrome.

## Questions for Ty

Each gate report lists its own, with the default the build took: [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md), [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md) (the pink next to Generate's pink; a to-do noticed before this build closes).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939` (v6.8.8.5 "Intake", PR #124). Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); 2B's kickoff: [SESSION_2B](docs/build-contract/v6.8.8.6/SESSION_2B.md).
- Session 2 built Gates H, A and B. Session 2B built Gates H2, A2 and B2b (Check-up renders, pink changes node, only something owed is a loop, a length of time is a due time, the review card where you talk). Gate by gate, and the CI Mac's run: [BUILD_STATE](BUILD_STATE.md).

## Carried

From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.

From session 1: `turn-1` at `0f9c92b5` failed `MORE_THAN_ONE_REPLY_PER_SENTENCE` (session 3's).

From session 2:
- The "not found" read-back pattern in `calendarIntent.ts:65` is the same one Gate B fixed for reminders. Not fixed there.
- Clicking a macOS notification does not open Today (GATE_B, question 1).
- The capability list her brains see has no line for reminders; "Remind me to ..." works anyway (GATE_B, question 4; for session 3).

From session 2B:
- `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` still treats every commitment as in progress, owed or not (GATE_2B, item 5).
- `changePitch` assumes a lesson has `fields` (GATE_2B, item 1).

## Continue here

- Session 3 is a new session with its own kickoff. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
