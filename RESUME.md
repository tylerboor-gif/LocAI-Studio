# v6.8.8.9 session 2 PAUSE: Qwen's first turn warm, three wordings of her tools measured, every brain's use in one place

**No Swift changed, so macOS will not ask you to allow anything. No check-up is needed.**

- Branch `claude/gifted-bardeen-lzshfb`. v6.8.8.8 is merged to `main` (PR #127); the version still reads 6.8.8.8 until the close session.
- New since session 1: her first turn finds her tools and her start already read; her note rides with the turn, so less is read again each turn; three wordings of when she calls a tool, measured by one probe; she no longer says she kept something nothing kept; a refused action is not carried into the next conversation; every brain's use in one table; the Qwen card is gone (Deep brain on "On this Mac: Qwen 3.5 4B" does what it did), and the seat wears Qwen's colour; a check-up "On this Mac only".
- Everything about her tools is still behind your switch "Qwen uses her tools (trial)". With it off, a request to Qwen is what it was.
- Built and checked on Linux; nothing here is owner-Mac acceptance.

## Your steps (about 25 minutes, 0 private-cloud calls, $0)

Never type a SHA yourself. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Pull and restart LocAI (2 minutes; 0 private-cloud calls; $0).**
   - GitHub Desktop, branch `claude/gifted-bardeen-lzshfb`: "Fetch origin", then "Pull origin". The top History line starts "v6.8.8.9 s2".
   - Terminal, in the LocAI folder: `npm run dev`. LocAI Senses and Voice are not changed, so nothing rebuilds.
   - If you had the Qwen card selected, LocAI now selects the Apple + deep brain card with Deep brain on Qwen instead. Nothing else to do.
2. **The probe (about 8 minutes; 0 private-cloud calls; $0).** Terminal: `npm run probe -- --stage replay-1 --only replay-qwen --sha $(git rev-parse HEAD)`. It loads Qwen if she is not loaded, restarts her three times for the cache measure, and leaves her as it found her. Answer y once; the receipt then posts itself (numbers only). Near the end it prints a line "Best wording: W…" with the name of its replay pill. Note that pill.
3. **The Conversation replay under Qwen (about 12 minutes; 0 private-cloud calls; $0; it took 18 on 12-14).**
   - Side rail › "Brains" › "Deep brain": "On this Mac: Qwen 3.5 4B". Under it, turn on "Qwen uses her tools (trial)".
   - Top bar: TIA › Check-up › the "Skills" tab. In the "Conversation replay runs" row choose the pill step 2 named ("Deep brain first, short list", or the same with "· W1" or "· W2"). The line above the button must name Qwen and say 0 private-cloud calls. Press "Conversation replay" and wait for it to finish.
   - On the result, press "Export".
4. **Read the replay back (under a minute; 0 private-cloud calls; $0).** Terminal: `npm run probe -- --stage replay-1 --only replay --sha $(git rev-parse HEAD)`. Answer y once.
5. **Three looks, one screenshot each (3 minutes; 0 private-cloud calls; $0).**
   - TIA › Check-up › "Health" tab › "Private cloud use": the four lines at its top (private cloud, Cloud Pro, on this Mac, paid brain).
   - TIA › Check-up › "Skills" tab: the "On this Mac only" button and the line under the buttons that says 0 private-cloud calls. Do not press it.
   - The side rail and the chip on TIA's tab in Qwen's purple while Deep brain is "On this Mac: Qwen 3.5 4B".
6. **Send it (1 minute).** Attach the replay's export, the two receipts and the three screenshots to the planner.

When done, put "Deep brain" back where you want it.

## The session's bar

A first turn with cached prompt tokens above zero and prompt reading under 3 s (12.6 s on 12-14). Later turns under 1.5 s. The replay under the best wording, with its time. No reply that claims an action that did not run. Only a safety fault stops the close.

## After your run (Gate L, by the numbers)

- The wording step 2 names becomes Qwen's live wording.
- If the replay under it is 27 of 30 or better, with no action you did not ask for and no false "I kept it", the switch loses "(trial)" and Qwen's tools are on whenever Qwen is the Deep brain. If not, nothing else changes and the report says what missed.
- The cache's checkpoint interval changes only if step 2 shows a smaller one reads faster and stays under its ceiling.

## Questions for Ty (none blocking)

1. The plan reached the session after its first message, as in session 1; it is saved unchanged.
2. The PAUSE takes about 25 minutes, not 20 (the replay alone was 18 minutes on 12-14). My default: run it as written.

## Status and links

- Kickoff [SESSION_2](docs/build-contract/v6.8.8.9/SESSION_2.md); report [GATE_S2](docs/build-contract/v6.8.8.9/GATE_S2.md); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); session 1 [GATE_S1](docs/build-contract/v6.8.8.9/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.8/docs/build-contract

## Continue here (for a builder after Ty's run)

- Read his replay export, the two receipts (numbers only) and the screenshots; fill them into GATE_S2 and BUILD_STATE; then Gate L by its rule.
- Read `docs/HOUSE_RULES.md`, this file, `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` whole. Rule 20 before each push; paperwork after a green tip with `[skip ci]`.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Never merge or dispatch the grid.
