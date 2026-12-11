# v6.8.8.8 session 5: closed at its PAUSE, waiting on Ty's measurement (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (about 30 minutes in all; 8 private-cloud calls; a few cents on the paid card; no other dollars)

Never type a SHA: commands fill it in. You edit no file. Each step names the page, the tab, the control and the line on screen that proves the right thing is selected. If a step shows something not written here, stop and send a screenshot.

0. **First, "Stretch your legs" (1 minute; $0).** It is a real automation of yours, switched on. An old test step (v6.8.6.3, in November) had you make it, and nothing told you to remove it. Open TIA, then **Abilities**, then the tab **Automations**. Under "Your automations", choose **Stretch your legs**. Press **Pause** to keep it but stop it, or **Delete** then **Delete** again to remove it. LocAI no longer lets an automation a test makes speak in your conversations, but this one is yours, so the choice is yours.
1. **Get the new code and restart (about 5 min; $0; no calls).**
   - In GitHub Desktop, the top bar's "Current Branch" box must read `claude/keen-faraday-rs7esi`.
   - Press "Fetch origin", then "Pull origin".
   - In the History tab, the top line starts "v6.8.8.8 s5". No `npm install` is needed.
   - In Terminal, in the LocAI folder:
     ```bash
     npm run dev
     ```
   - LocAI Senses changed this session, so it rebuilds on its own when LocAI starts. For a minute or two the stage reads "Building LocAI's Mac apps (LocAI Senses). She can listen and look once they are built." Wait until that line is gone.
   - Proof: LocAI's top bar still reads **v6.8.8.7** (no version change this session).
2. **The read, four ways (about 11 minutes; on this Mac only; no private-cloud call; $0).** In Terminal, in the LocAI folder:
   ```bash
   npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
   ```
   - It says "Command read, plain: 51 commands, 12 sentences with two, and 34 sentences that must not act …", then the same for fewer, tools and gated, each with its own time and a line "acted … right, … wrong". The last one names the winner and the kinds with no wrong action, or says none meets the bar.
   - The other steps of the stage read "not selected"; that is expected.
   - When it asks "Post it?", type `y`.
   - If the whole step runs past 12 minutes, let it finish and say so.
3. **Her, on the paid card, Claude (about 8 min; no private-cloud call; a few cents).**
   - Open TIA. Open **Check-up**, then the tab **Skills**. The switch **Your Mac commands, read on this Mac first: try it** must be Off (the line under it begins "Off.").
   - In the brain cards, press **Apple + Paid Cloud**. Under the list, Provider must be **Claude** (the Model line names a Claude model).
   - Proof: the chip at the top shows the paid part (its provider's mark and a dollar figure).
   - Open **Companion**. In the line above the conversation, press **Start fresh**.
   - Say these, one at a time, and wait for her answer each time:
     1. "Set a timer for 30 seconds."
     2. "How long is left?"
     3. "Cancel it."
     4. "Play" and then an artist you really have in your Music library, by name.
     5. "Pause."
     6. "Open Chrome and google projectors." One Chrome window should open on a search for projectors (not "google projectors"), and no timer.
     7. "What did you just do for me?" She should name what she did on the turns before.
   - Open TIA, then **Activity**, and in the Conversations card press **Export conversation**.
4. **Her, on the private cloud (about 8 min; 8 private-cloud calls: 7 sentences and 1 at the launcher's start; $0).**
   - In the brain cards, press **Apple + Private Cloud**. Proof: the chip at the top no longer shows a dollar figure.
   - Open **Companion**, press **Start fresh**, and say the same seven sentences as in step 3, one at a time.
   - Open TIA, then **Activity**, then **Export conversation**.

Then stop. Send the read's receipt and the two exports to the planner, who reads the numbers with you. Gate L (the read live for the kinds that earned it, or removed from the app with the probe kept) is your ruling on those numbers.

## Questions for Ty

1. The read's proposed bar, yours to change: no false start; no more than 1 wrong action in 20 acted; under 500 ms added to a turn that is not a command; and it must act on at least half of the 51 commands. A kind goes live only if it had no wrong action in the run.
2. The 11 seconds of a named play (Gate Z4) cannot be read from a turn's record today. It does not say how long the Mac command itself took (Music searching your library) apart from the deep brain's call. Do you want a mark added that times the Mac command on its own, so the next export says where the time went?
3. Still true from session 4: Gemini on the paid card is given what LocAI did as one plain line, not as its earlier calls (Gemini replays only steps it made itself); Claude and the private cloud get the calls. Nothing for you to do.

## Status

- Session 5 is closed at its PAUSE. Kickoff [SESSION_5](docs/build-contract/v6.8.8.8/SESSION_5.md); report as it is built [GATE_S5](docs/build-contract/v6.8.8.8/GATE_S5.md). Gates H (what LocAI did reaches the deep brain), F (the read, ready to be measured again) and Z (four faults by cause) are pushed; results and CI by run are in GATE_S5. The code tip `4ca50c26` is green (run 48896215229); Gate F's run escalated its quick lane (E1, a `suites.ts` comment edit), so a milestone run is the grid's. Session 4 closed at its PAUSE with Ty's measurement of 12-11 ([GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md); code tip `6409381f` green). Earlier: [SESSION_4](docs/build-contract/v6.8.8.8/SESSION_4.md), [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- No live setting changed: the command read stays off. Not tested on your Mac: everything in this session.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the phrase rules for an event and a reminder (they stay until Gate L); dates worded with a short weekday in twelve places; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. Closed so far: session 1 (B1, B4, D1 to D3), session 2 (test runs teaching her, the Memory count, a reminder in the replay, three-item answers), session 3 (the private cloud live on deep brain first; the command read redesigned and measured next; timers in seconds; a named play; the browser; adds as commands; LocAI's own deeds sent to the deep brain), session 4 (the ledger and the stand-ins read one list; LocAI's deeds given to a deep brain as earlier calls; a command runs once a turn; the read measured four ways; a command with no match goes on to the deep brain), session 5 (what LocAI did reaches the deep brain, proven at the request; the read fixed and ready to be measured four ways; the check-up's private-cloud subjects, a replay's keep records, an automation or timer a test makes, by cause). Gate L waits for Ty's ruling.

## Continue here (for the next builder)

- Session 5 closed at its PAUSE (SESSION_5, GATE_S5). Gate L starts only after Ty's measurements and his ruling. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the Gate W, X and R test files (`tests/live-session/v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts` and `v6888-s4-gate-r.ts`), session 5's Gate H and F files (`v6888-s5-gate-h.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-f.ts`, `v6888-s5-gate-z.ts`, `scripts/tai-native/required-tools.test.mjs`, `evals-gate-a.test.mjs`, `evals-no-result.test.mjs`, `evals-pcc-subject.test.mjs`), `node --test scripts/probe/replay-commands.test.mjs scripts/probe/replay-pcc-history.test.mjs`, every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. Run one test file with `node scripts/run-suites.mjs --suite live-session <name> --no-cache`. A fresh container needs `npm ci --ignore-scripts` (onnxruntime's install script fetches from a blocked host). In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Gate L, only after Ty's ruling. If a candidate meets the bar: in `router/commandRead.ts`, `LIVE_COMMAND_READ` = it; the other candidates and their code and tests go (rule 19); the word rules for event and reminder adds go (`calendarCreateRequest`, `reminderCreateRequest`, and `withCalendarRequests` and `withReminderRequests`' word rules, keeping the drafts); the trial switch and the chip's note go. If none does: the read is removed from the app with its trial switch and chip note, the probe's candidates stay, and her commands run through the deep brain's tools; GATE_S4 says per candidate and per kind what missed.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
