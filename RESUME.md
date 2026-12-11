# v6.8.8.8 session 4: closed at its PAUSE, waiting on Ty's measurement (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (about 25 minutes in all; 8 private-cloud calls; a few cents on the paid card; no other dollars)

Never type a SHA: commands fill it in. You edit no file. Each step names the page, the tab, the control and the line on screen that proves the right thing is selected. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 5 min; $0; no calls).**
   - In GitHub Desktop, the top bar's "Current Branch" box must read `claude/keen-faraday-rs7esi`.
   - Press "Fetch origin", then "Pull origin".
   - In the History tab, the top line starts "v6.8.8.8 s4 paperwork". No `npm install` is needed.
   - In Terminal, in the LocAI folder:
     ```bash
     npm run dev
     ```
   - No Mac app changed this session: LocAI Senses does not rebuild, so the stage does not say "Building LocAI's Mac apps".
   - Proof: LocAI's top bar still reads **v6.8.8.7** (no version change this session).
2. **The read, four ways (about 10 minutes; on this Mac only; no private-cloud call; $0).** In Terminal, in the LocAI folder:
   ```bash
   npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
   ```
   - It says "Command read, plain: 51 commands, 12 sentences with two, and 34 sentences that must not act …", then the same for three, fewer and tools, each with its own time. The last one names the winner, or says none meets the bar.
   - The other steps of the stage read "not selected"; that is expected.
   - When it asks "Post it?", type `y`.
   - If the whole step runs past 12 minutes, let it finish and say so.
3. **The private cloud's Mac commands with a conversation behind them (about 2 min; 8 private-cloud calls; $0).** In Terminal, in the LocAI folder:
   ```bash
   npm run probe -- --stage replay-1 --only replay-pcc-tools --only-list mac-history --with-calls --sha $(git rev-parse HEAD)
   ```
   - It says "Her Mac commands with a conversation behind them: 8 made-up sentences …".
   - If it asks to run anyway because the account's budget is spent, type `y`.
   - When it asks "Post it?", type `y`.
4. **Try her, with the read off, on the paid card (about 8 min; no private-cloud call; a few cents).**
   - Open TIA. Open **Check-up**, then the tab **Skills**. The switch **Your Mac commands, read on this Mac first: try it** must be Off (the line under it begins "Off.").
   - In the brain cards, press **Apple + Paid Cloud**. Under the list, Provider must be **Claude** (the Model line names a Claude model).
   - Proof: the chip at the top shows the paid part (its provider's mark and a dollar figure) and does NOT end "· trying commands read on this Mac".
   - Open **Companion**. If the line above the conversation shows **Start fresh**, press it.
   - Say these, one at a time, and wait for her answer each time:
     1. "Set a timer for 30 seconds."
     2. "How long is left?"
     3. "Cancel the timer." She should cancel it, not set a new one.
     4. "Play" and then an artist you really have in your Music library, by name.
     5. "Pause."
     6. "Open Chrome and google projectors."
   - Open TIA, then **Activity**, and in the Conversations card press **Export conversation**.

Then stop. Send the read's receipt, the history step's receipt and the conversation's export to the planner, who reads the numbers with you (Gate L).

## Questions for Ty

1. Gate L's bar, yours to change: at least 9 in 10 single commands right, no false start, at least 9 of 12 two-command sentences, and no more than 700 ms added to a turn that is not a command.
2. Found while building: Gemini on the paid card is given what LocAI did as one plain line, not as its earlier calls, because Gemini replays only steps it made itself; Claude and the private cloud get the calls. Nothing for you to do unless you want Gemini measured too.

## Status

- Session 4 is closed at its PAUSE. Gate W (a command that is built can run: the ledger and the stand-ins from one list) is `867e43e8` and its fix; Gate X (LocAI's deeds as earlier calls, a command once a turn, the tool's plain description, the history step) is `3ff46107` and its fix `749b2423`; Gate R (the read, four candidates, a command with no match goes on to the deep brain) is `ae7dc32c` and its fix `6409381f`, the code tip, green (run 48850695003: receipt VALID 10 pass, 0 fail; quick lane PASS 29 of 29). Results, commits and CI by run are in [GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md). Kickoff [SESSION_4](docs/build-contract/v6.8.8.8/SESSION_4.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); earlier reports [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- No live setting changed: the command read stays off. Not tested on your Mac: everything in this session.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the phrase rules for an event and a reminder (they stay until Gate L); dates worded with a short weekday in twelve places; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. Closed so far: session 1 (B1, B4, D1 to D3), session 2 (test runs teaching her, the Memory count, a reminder in the replay, three-item answers), session 3 (the private cloud live on deep brain first; the command read redesigned and measured next; timers in seconds; a named play; the browser; adds as commands; LocAI's own deeds sent to the deep brain), session 4 (the ledger and the stand-ins read one list; LocAI's deeds given to a deep brain as earlier calls; a command runs once a turn; the read measured four ways; a command with no match goes on to the deep brain). Gate Z1 (the check-up's private-cloud subjects) and Z2 (a replay's withdrawn keeps leave their records) come after the pause.

## Continue here (for the next builder)

- Gate L starts only after Ty's measurements and his ruling; then Gate Z (Z1 the check-up's private-cloud subjects end "swift test exited 1 with no result", `scripts/tai-native/evals.mjs`; Z2 a replay's withdrawn keeps leave their records). Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the Gate W, X and R test files (`tests/live-session/v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts` and `v6888-s4-gate-r.ts`), `node --test scripts/probe/replay-commands.test.mjs scripts/probe/replay-pcc-history.test.mjs`, every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Gate L, only after Ty's ruling. If a candidate meets the bar: in `router/commandRead.ts`, `LIVE_COMMAND_READ` = it; the other candidates and their code and tests go (rule 19); the word rules for event and reminder adds go (`calendarCreateRequest`, `reminderCreateRequest`, and `withCalendarRequests` and `withReminderRequests`' word rules, keeping the drafts); the trial switch and the chip's note go. If none does: the read is removed from the app with its trial switch and chip note, the probe's candidates stay, and her commands run through the deep brain's tools; GATE_S4 says per candidate and per kind what missed.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
