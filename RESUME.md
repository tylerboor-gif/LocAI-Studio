# v6.8.8.8 session 7: at its PAUSE, waiting on Ty's run (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (PAUSE: about 30 minutes; at most 8 private-cloud calls)

Minutes and private-cloud calls are named first in each step. Never type a SHA: the commands fill it in. You edit no file. If a step shows something not written here, stop and send a screenshot. Step 4 is not written yet: the builder writes it after reading what you send.

1. **Get the code and restart (about 5 minutes; no private-cloud call).**
   - In GitHub Desktop, the "Current Branch" box must read `claude/keen-faraday-rs7esi`. Press "Fetch origin", then "Pull origin". In the History tab the top line starts "v6.8.8.8 s7" (it may be "v6.8.8.8 s7 Gate O" or a later "v6.8.8.8 s7 paperwork" line; either is right).
   - In Terminal, in the LocAI folder: `npm run dev`.
   - The build script changed, so all of LocAI's Mac apps rebuild. The stage reads "Building LocAI's Mac apps (…). She can listen and look once they are built." Wait until that line is gone. If, once the building stops, the stage reads "LocAI's Mac apps need building (…); it starts on its own." and it stays, the build failed: stop and send a screenshot. The top bar still reads v6.8.8.7.
2. **The probe (about 14 minutes in all; on this Mac only; no private-cloud call).** It is two commands, in a second Terminal window, in the LocAI folder. A command that runs past 15 minutes: let it finish and say so.
   - a. The held set first (about 6 minutes):
     ```bash
     npm run probe -- --stage replay-1 --only replay-commands-held --sha $(git rev-parse HEAD)
     ```
     The line it prints first is "Command read, the held set (never tuned on): 51 commands, 12 sentences with two, and 34 sentences that must not act…". Then four blocks: "simple, held set: …", "simpleRequired, held set: …", "strict, held set: …", "strictRequired, held set: …", and a last line "the held set took … s". When it asks "Post it?", type `y`.
   - b. Then the first set (about 8 minutes):
     ```bash
     npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
     ```
     The same four blocks for the first set, then "Command read, A4's arms on the first set: …", then "the bar on both sets, per form: …", then a line that names the form ("the rule names …" or "no form had no false start…") and says the held set's numbers came from its own receipt. When it asks "Post it?", type `y`.
   - c. Send the two answer files. In Terminal: `open -R "$(ls -t .locai/probe/logs/*/command-read.jsonl | head -1)"`, then `open -R "$(ls -t .locai/probe/logs/*/command-read.jsonl | sed -n 2p)"`. Each opens Finder with one file selected. Drag both into this builder's chat and into the planner's. They hold made-up sentences' ids and Apple's answers only, nothing of yours.
3. **Gate T, never yet tried (about 8 minutes; about 5 private-cloud calls: 4 sentences and 1 at the launcher's start).**
   - Open TIA, then Check-up, then the tab Skills. The switch "Your Mac commands, read on this Mac first: try it" must be Off. Its line begins "Off.".
   - In the brain cards press "Apple + Private Cloud". The chip at the top shows no dollar figure.
   - Open Companion. In the line above the conversation press "Start fresh".
   - Say these one at a time, waiting for her answer each time: (1) "Play" and the name of an artist you have in your Music library. (2) The very same sentence again: she plays it again (a request made again is new) and does not only repeat her line. (3) "Open Chrome and google projectors.": one Chrome window on a search for projectors, nothing else. (4) "Play" and an artist whose tracks will not play on this Mac (for example one in Apple Music that is not downloaded or not available): she says Music found it but it did not start, and does not say "Playing".
   - Then TIA › Activity › Conversations card › "Export conversation".
5. **Gate S's look (can be done right after step 3; 1 private-cloud call).** Still on Apple + Private Cloud, say once "What's on my calendar tomorrow?". She names the day in full (for example "Sunday, December 13"), not "Sun" or "Dec".

Then stop and send: the two receipts are posted; the two answer files; the export. The builder reads them, sets `TRIAL_COMMAND_KINDS` to the kinds that passed on both sets with the form the rule named, pushes, and writes step 4 here: trial switch on, Start fresh, one sentence per passing kind, then two that must not act (a question about a timer, a remark about music); the chip's private-cloud count should move only on the last two; export.

## Questions for Ty

1. The bar as built: a kind passes when, on both sets, no false start and no wrong action named it, the yes or no's median on sentences that must not act is under 500 ms, and (the builder's addition) it was acted on at least once. Yours to change.
2. The saved conversation's file name now says the date in full words (it follows its heading). Keep it, or keep the old file name form?
3. Still true from session 4: Gemini on the paid card is given what LocAI did as one plain line; Claude and the private cloud get the calls.

## Status

- Session 7 is at its PAUSE. Gate V (a second set nobody tunes on), Gate A (one reader, four forms, LocAI's checks), Gate O (two commands in his order, the paid engine keeps both calls) and Gate S (one way of saying a date) are built and pushed; the push before the pause ran CI (run 48997211178 failed only on a document-size check, fixed by `aa852729`, run 48998988911 green: the green tip). PAUSE step 4 and Gate L are NOT DONE: they wait on your files and your word.
- The command read stays off live; the trial switch acts on no kind yet. Not tested on your Mac: everything in this session.
- Session 7: kickoff [SESSION_7](docs/build-contract/v6.8.8.8/SESSION_7.md); report [GATE_S7](docs/build-contract/v6.8.8.8/GATE_S7.md). Session 6 is closed ([GATE_S6](docs/build-contract/v6.8.8.8/GATE_S6.md)); earlier: [GATE_S5](docs/build-contract/v6.8.8.8/GATE_S5.md), [GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the phrase rules for an event and a reminder (they stay until Gate L); the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain; the Hub as its own build after v6.8.8.8. Dates in full words are done (Gate S, session 7). Carried, not in session 7: the teacher (Gates M, M2); her hands in apps; the rest of how she speaks (speed) and the close; `triggers/nextConversation.ts`'s four patterns; a local-model audition on the probe's kept arms (the lean yes or no, its time-left arm and the kind question). Closed so far: sessions 1 to 6 (see their reports), and in session 7 the read's reader, checks and order, the held set, and dates.

## Continue here (for the next builder)

- Session 7 is at its PAUSE (SESSION_7, GATE_S7). Fill the CI result in GATE_S7 once the run on the push before the pause ends (a Sonnet agent reads it). Then read Ty's two answer files and receipts: set `TRIAL_COMMAND_KINDS` (`router/commandRead.ts`), push `[skip ci]`, write step 4 above. Gate L only on Ty's word after step 4. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, session 7's `tests/live-session/v6888-s7-gate-a.ts`, `v6888-s7-gate-o.ts`, `v6888-s7-gate-o2.ts` and `v6888-s7-date-words.ts`, session 6's `v6888-s6-gate-d.ts`, `v6888-s6-gate-t.ts` and `v6888-s6-gate-g.ts`, the Gate W, X and R files (`v6888-s4-gate-w.ts`, `v6888-s4-gate-x.ts`, `v6888-s4-gate-r.ts`), session 5's `v6888-s5-gate-h.ts`, `v6888-s5-gate-h-parts.ts`, `v6888-s5-gate-f.ts`, `v6888-s5-gate-z.ts`, `scripts/tai-native/required-tools.test.mjs`, `scripts/tai-native/tool-order.test.mjs`, `evals-gate-a.test.mjs`, `evals-no-result.test.mjs`, `evals-pcc-subject.test.mjs`, `node --test scripts/probe/replay-commands.test.mjs scripts/probe/command-samples-held.test.mjs scripts/probe/replay-pcc-history.test.mjs` (the held-set guard is the middle one), every test that reads the command samples, the tool lists, the replay script or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. Run one test file with `node scripts/run-suites.mjs --suite live-session <name> --no-cache`. A fresh container needs `npm ci --ignore-scripts` (onnxruntime's install script fetches from a blocked host). In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. Pushes (house rule 20): "done" for a gate is its push; a gate's push carries `[skip ci]` unless the kickoff says it runs CI; CI runs on the push before each pause and at the end; a red run is read once and fixed; while a run is going keep building and hold the next push, since a push cancels it. A paperwork commit on top carries `[skip ci]`.
- The probe run is two commands (held set, then first set), no private-cloud call. No gate files were deleted this session, so the older gate test files above still exist.
- Gate L, only after Ty's ruling. If a form meets the bar: in `router/commandRead.ts`, `LIVE_COMMAND_READ` = that form and `LIVE_COMMAND_KINDS` the kinds he rules; the other forms and their code and tests go (rule 19); the word rules for event and reminder adds go (`calendarCreateRequest`, `reminderCreateRequest`, and `withCalendarRequests` and `withReminderRequests`' word rules, keeping the drafts) only if those kinds are live; the trial switch and the chip's note go. If none does: the kinds stay on the deep brain; GATE_S7 says per kind what missed.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
