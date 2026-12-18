Not ready: the last code commit is 5827b3b5 (Gate H); no run has finished since 038f7c74 (the CI Mac was not answering)
# v6.8.8.9 session 5: Gemma in the seat for real, the start brief, her hands in Notes (Gates R, E, Q and M open session 6)

**LocAI Senses was rebuilt in this session (Gate H).** When you start LocAI after pulling, macOS may ask you to allow it again. If it does, or if typing in an app says it is not allowed: open System Settings › Privacy & Security › Accessibility, find **LocAI Senses** in the list, switch it off and on again (or, if it is missing, press **+**, press Cmd-Shift-G, type the LocAI folder followed by `/.locai/native/LocAI Senses.app`, and add it), then quit and reopen LocAI.

- Branch `claude/gifted-bardeen-lzshfb`. v6.8.8.8 is merged to `main` (PR #127); the version still reads 6.8.8.8 until the close session.
- Gate 0: LocAI Voice's exit says why (memory, crash, or stopped answering) and does not end the conversation (the reply stays whole as text, typing works, it is started again once). Room is checked before a local model loads. At LocAI's start her voice, LocAI Senses and the seated model load in that order before the microphone opens. No reply or Say of hers is ever spoken in an Apple voice ("Load the voice" and "Use the Apple voice while warming up" are gone). A failed model start says the model, the step and the reason. Her name is the seated model's on the card, the selector, the deep-seat lines and Insights; each local model is counted apart. The documents card has a "Choose a folder" button.
- Gate B: the start brief delivers what you missed since you last looked at Today, once. It waits for her voice, and is shown on Today, the Companion page and Mini TIA when it cannot be said. A missed reminder no longer leads your next conversation.
- Gate H: a typing refusal carries its reason as a code and numbers; "I ran out of time looking for where to type"; a Notes-like practice page in `hands-front`.
- Built and checked on Linux; nothing here is owner-Mac acceptance.

## PAUSE: one stop for you (about 75 minutes; 0 private-cloud calls; $0)

Every command is typed in Terminal, in the LocAI folder. Each probe asks you once to answer **y**.

1. **Pull and restart (5 minutes; 0 calls; $0).** GitHub Desktop › Fetch origin › Pull. Quit LocAI and start it again. Allow LocAI Senses if macOS asks (above). Wait until the composer no longer says "Getting ready".
2. **Her hands, practice pages (5 minutes; 0 calls; $0).** `npm run probe -- --stage hands-front --sha $(git rev-parse HEAD)`. It opens TextEdit and made-up pages in LocAI's practice Chrome, one like Notes. Keep your hands off the mouse and keyboard while it runs.
3. **Notes by hand (5 minutes; 0 calls; $0).** Open a note in Notes and click nothing in it. In LocAI, type "Type milk and eggs in notes." Do it once with Qwen as Deep brain and once with Gemma (Abilities › Brains & Hub › Deep brain › On this Mac). Export each conversation (TIA › Activity › Conversations › Export).
4. **The on-device read, both sets (10 minutes; 0 calls; $0).** `npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)`, then `npm run probe -- --stage replay-1 --only replay-commands-held --sha $(git rev-parse HEAD)`. Against 46 and 50 (Gate R did not run this session, so the same numbers are expected).
5. **The conversation replay with Qwen, tools on (15 minutes; 0 calls; $0).** Deep brain: Qwen 3.5 4B, "Qwen uses her tools" on. TIA › Check-up › Conversation replay › Start (silent). Export it when it finishes. Then `npm run probe -- --stage replay-1 --only replay --sha $(git rev-parse HEAD)`.
6. **Two events and two reminders (5 minutes; 0 calls; $0).** By voice or typing, made-up: two events and two reminders, one with a time in words ("at ten tomorrow"). Then delete them in Calendar and Reminders.
7. **Documents (8 minutes; 0 calls; $0).** First switch "Your documents" off (Abilities). Attach a made-up resume with **+**, ask to shorten one bullet, press **Choose a folder** on the card, pick a folder, approve, and open the copy. Export the conversation.
8. **The brief (12 minutes, mostly waiting; 0 calls; $0).** Set a reminder for one minute from now ("Remind me in one minute to stretch"). Quit LocAI for ten minutes. Open it again and listen for the brief (it comes after "Getting ready" ends). Then start a conversation: the reminder must not lead it. TIA › Activity shows one row "The start brief was …".
9. **Gemma in the seat (15 minutes; 0 calls; $0).** Deep brain: Gemma 4 E4B. A spoken conversation of five turns by hand. Then `npm run probe -- --stage replay-1 --only replay-qwen --model gemma4-e4b --sha $(git rev-parse HEAD)` and `npm run probe -- --stage insights-a --only insights-hardware-sample --sha $(git rev-parse HEAD)` (the memory LocAI Voice and Senses hold, for the stay-up floor). With Music closed, say "Play" and something in your library, once. Export the conversation.
10. **Open the VM again.**

## Questions for Ty (none blocking)

1. The room LocAI keeps free beside a local model for her voice is 2.0 GB, set from your 12-17 record (her voice lived at 2.7 GB free beside Qwen and died near 1.3 GB beside Gemma). Step 9 measures it.

## Status and links

- Kickoff [SESSION_5](docs/build-contract/v6.8.8.9/SESSION_5.md); report [GATE_S5](docs/build-contract/v6.8.8.9/GATE_S5.md); plan [PLAN](docs/build-contract/v6.8.8.9/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders are on `archive/build-contracts-to-v6.8.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.8/docs/build-contract

## Continue here (for the next builder)

- Session 5 stopped at its context line after Gate H. **Gates R, E, Q and M open session 6, ahead of its own work, in that order**, exactly as `SESSION_5.md` writes them. Also owed from Gate 0: the rest of the seat-facing "Qwen" texts (the list in GATE_S5, 0.3), and the Skills table's column and the use pane per local model (0.4).
- The runs: Gate 0 `8c422e65` (run 50216687923), Gate B `d2421f91` (run 50220305829) and Gate H `5827b3b5` were queued while the CI Mac was not answering; the lane plans from the last green run (`038f7c74`), so the first run that starts covers all three. A Sonnet agent reads them when they finish; a red one is fixed in the next gate's push.
- Rules for the session: push each gate as soon as its code and tests are committed and its push check is clean; never wait on a run; a run not started 10 minutes after a push: tell Ty "the CI Mac isn't answering".
- Read `docs/HOUSE_RULES.md`, this file, `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` whole. Rule 20 before each push; paperwork after a green tip with `[skip ci]`.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Never merge or dispatch the grid.
