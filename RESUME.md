# v6.8.8.8 session 3: closed at its PAUSE, waiting on Ty's measurement (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (about 20 minutes in all; about 31 private-cloud calls; no dollars unless you try her on the paid card)

Never type a SHA: commands fill it in. You edit no file. Each step names the page, the tab, the control and the line on screen that proves the right thing is selected. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 5 min; $0; no calls).**
   - In GitHub Desktop, the top bar's "Current Branch" box must read `claude/keen-faraday-rs7esi`.
   - Press "Fetch origin", then "Pull origin".
   - In the History tab, the top line starts "v6.8.8.8 s3 paperwork". No `npm install` is needed.
   - In Terminal, in the LocAI folder:
     ```bash
     npm run dev
     ```
   - One Mac app changed: LocAI Senses (it gained "play something you name" and "open a page or a search"). `npm run dev` rebuilds it on its own at start; wait until the stage no longer says "Building LocAI's Mac apps (LocAI Senses). She can listen and look once they are built."
   - The first time she plays something in Music, macOS may ask to let LocAI Senses control Music: press Allow.
   - Proof: LocAI's top bar still reads **v6.8.8.7** (no version change this session).
2. **The read (about 8 min; on this Mac only; no private-cloud calls; $0).** In Terminal, in the LocAI folder:
   ```bash
   npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
   ```
   - It says "Command read: 51 commands, 12 sentences with two, and 34 sentences that must not act, under plain and examples …".
   - When it asks "Post it?", type `y`.
3. **Try her (about 8 min; one private-cloud call, for the last sentence; $0).**
   - Open TIA. In the brain cards, press **Apple + Private Cloud**.
   - Open **Check-up**, then the tab **Skills**, and turn on **Your Mac commands, read on this Mac first: try it**.
   - Proof: the line under it begins "On until LocAI restarts", and the chip at the top ends "· trying commands read on this Mac".
   - Open **Companion**. If the line above the conversation shows **Start fresh**, press it (it shows only while the conversation carries on from your last one).
   - Say these, one at a time, and wait for her answer each time:
     1. "Set a timer for 30 seconds." She should say "Timer set for 30 seconds."
     2. "How long is left?"
     3. "Cancel the timer."
     4. "Play" and then an artist you really have in your Music library, by name. She should say "Playing “…” by … in Music."
     5. "Pause."
     6. "Open Chrome and google projectors." She should say "Searched Google for “projectors” in Google Chrome."
     7. "Open Notes and set a timer for two minutes."
     8. One sentence that is not a command (a question). This is the one that uses a private-cloud call.
   - Open TIA, then **Activity**, and in the Conversations card press **Export conversation**.
   - Then turn the switch off again (or restart LocAI).
4. **The private cloud's replay under its live settings (about 10 min; about 30 private-cloud calls; $0).**
   - Open TIA. In the brain cards, press **Apple + Private Cloud**.
   - Open **Check-up**, then the tab **Skills**, then the pill **As she is**.
   - Proof: the line directly above the Conversation replay button, in teal, reads "This run: Apple's private cloud · As she is · about 30 private-cloud calls".
   - Press **Conversation replay** (or **Run it anyway** beside it, if the account line says the checks' budget is spent).
   - When it is done, press **Export** beside the result. It measures this session's four fixes (a look-up that reads nothing, no false correction after a keep, the made-up calendar, no keep you did not ask for).

Then stop. Send the read's receipt, the conversation's export and the replay's export to the planner, who reads the numbers with you (Gate L).

## Questions for Ty

None this session. Gate L waits for your ruling on the bar in [SESSION_3](docs/build-contract/v6.8.8.8/SESSION_3.md): at least 9 in 10 single commands right, no false start, at least 9 of 12 two-command sentences, and no more than half a second added to a turn that is not a command.

## Status

- Session 3 is closed at its PAUSE. Gate A (the private cloud live on deep brain first with the short list, and four faults by cause) is `b68f4641`, green; Gate R (the command read as two small questions; the trial switch turns it on) is `f1076b47`, green; Gate C (timers in his unit, a named play, his browser, adds as commands, LocAI's own deeds to the deep brain) is `44b9f81c`, green; its follow-up (the trial switch never colours a replay) is `5aab2d44`, green, the code tip. Results are in [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md). Kickoff [SESSION_3](docs/build-contract/v6.8.8.8/SESSION_3.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); earlier reports [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- One live setting changed, on your ruling of 12-10: the private cloud is on deep brain first with the short list. The command read stays off. Not tested on your Mac: everything in this session.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the phrase rules for an event and a reminder (they stay until Gate L); dates worded with a short weekday in twelve places; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. Closed so far: session 1 (B1, B4, D1 to D3), session 2 (test runs teaching her, the Memory count, a reminder in the replay, three-item answers), session 3 (the private cloud live on deep brain first; the command read redesigned and measured next; timers in seconds; a named play; the browser; adds as commands; LocAI's own deeds sent to the deep brain).

## Continue here (for the next builder)

- Gate L starts only after Ty's measurements and his ruling. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Gate L's switch, if Ty's bar is met: in `router/commandRead.ts`, `LIVE_COMMAND_READ` = the winner (the step names it). Remove `calendarCreateRequest` and `reminderCreateRequest` (and `withCalendarRequests` and `withReminderRequests`' word rules) and their tests, keeping the drafts (`addEventFromWords`, `addReminderFromWords`). The trial switch then reads true for what is left to try, or goes. If the bar is not met, change nothing and say in GATE_S3 what missed, per kind.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
