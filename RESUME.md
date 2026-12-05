# v6.8.8.6 "Errand": session 2 built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 23 minutes in all; $0; 0 private-cloud calls)

1. **Pull and restart (about 3 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. **No `npm install`**: `package.json` and `package-lock.json` are unchanged since `main`. Quit LocAI and start it again with `npm run dev`. LocAI Senses rebuilds once: its Swift changed.
2. **Session 4's "before" (about 4 min; $0; 0 private-cloud calls).** Dry reads; they change nothing. In Terminal, in the LocAI-Studio folder:
   - `npm run probe -- --stage memory-1 --sha $(git rev-parse HEAD)` (about 2 min)
   - `npm run probe -- --stage sleep-1 --sha $(git rev-parse HEAD)` (about 1 min)
   - `npm run probe -- --stage recall-0 --sha $(git rev-parse HEAD)` (under a minute)
3. **Make one reminder by asking her (about 2 min; $0; 0 private-cloud calls: a LocAI rule, no model).** Pick a time about 20 minutes from now. Say or type "Remind me to stretch at <that time>". The review card appears in TIA's approvals: exactly the reminder, its due time, your default list. Press "Make this reminder". She says whether she read it back. Open the Reminders app and see it there. If she says Reminders access is not granted, turn on "Read your reminders" in Native capabilities first (macOS asks once).
4. **See one notification (about 12 min, mostly waiting; $0; 0 private-cloud calls).** With "Read your reminders" on and speaking-up not Off (and not in quiet hours): reload LocAI in the browser, wait one minute (her start-up check reads today's reminders and schedules the ten-minute mark), then close LocAI's browser tab. About nine minutes before the reminder's time, a macOS notification from LocAI Senses says "Stretch is due at <time>." (With the tab open she says it aloud instead.)
5. **What to look at on Today (about 2 min; $0; 0 private-cloud calls).**
   - Still open shows this week's closed items with Done, Failed, Cancelled or "Ended, outcome not recorded", and a "Why it's here" pill.
   - Since last time lists only what changed since you last opened Today.
   - Suggestions and ideas each have a "Why" pill.
   - A Mail line says "At least N" when she couldn't see everything.

## Questions for Ty

Each gate report lists its own, with the default the build took: [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939` (v6.8.8.5 "Intake", PR #124). Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); session 2's kickoff: [SESSION_2](docs/build-contract/v6.8.8.6/SESSION_2.md).
- Session 2 built Gate H (with your Mini fix: opening her ideas or changes list no longer makes her jump), Gate A (Today and her records tell the truth) and Gate B (ten-minute marks, real notifications, making a reminder). Gate by gate, and the CI Mac's run: [BUILD_STATE](BUILD_STATE.md).

## Carried

From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.

From session 1: `turn-1` at `0f9c92b5` failed `MORE_THAN_ONE_REPLY_PER_SENTENCE` (session 3's).

From session 2:
- The "not found" read-back pattern in `calendarIntent.ts:65` is the same one Gate B fixed for reminders. Not fixed there.
- Clicking a macOS notification does not open Today (GATE_B, question 1).
- The capability list her brains see has no line for reminders; "Remind me to ..." works anyway (GATE_B, question 4; for session 3).

## Continue here

- Session 3 is a new session with its own kickoff. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
