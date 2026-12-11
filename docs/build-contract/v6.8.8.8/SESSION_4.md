LocAI v6.8.8.8, session 4 kickoff, version 1 of 12-11 13:30: her Mac commands work, whichever brain reads them.

Fresh Opus builder with Sonnet sub-agents. Branch claude/keen-faraday-rs7esi, tip a366fcca (session 3: Gates A, R, C; CI green on 5aab2d44; Gate L not started). Read docs/HOUSE_RULES.md (it wins), RESUME.md, docs/build-contract/v6.8.8.8/PLAN.md, SESSION_3.md with its addendum, GATE_S3.md, docs/DESIGN_RULES.md. Save this document as docs/build-contract/v6.8.8.8/SESSION_4.md. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

## Why this session exists

Session 3 built the commands and its runs were green, and on Ty's Mac two of the new commands could not run at all and the on-device read was worse than before. He has now spent two sessions on commands. After this session a command he says must happen, correctly, on both deep brains, and it must cost no private-cloud call if and only if an on-device read has earned that by its number. Nothing here is "improved"; each item is either proven by a test that goes through the real gate, or measured on his Mac.

## What Ty's run showed (tip a366fcca, 12-11; conversation tai-mxj7g30y-wu71rz with the read on by his trial switch; receipt on issue #101 of 15:53 UTC; replay export 16:38 UTC)

- The private cloud's replay under its live settings: 29 of 30 (the one miss: a web search for the tallest mountain). Session 3's Gate A holds: A1, A3 and A4 are visible in the export.
- "Play … in Apple Music": "Play 'dance' in Music didn't happen: media has no governed operation play." The launcher's ledger allows media only control and apps only open and find (scripts/tai-native/consent.mjs:174-175), so media.play, apps.openURL and apps.browsers, which session 3 added to LocAI Senses, are refused on a real Mac. The tests passed because the stand-in Senses (scripts/tai-native/fixture-senses.mjs) lists the operations and never asks the ledger. This is the third fault of this kind in two builds (a number field decide refuses; a schema the tests' stand-in accepted; now this).
- "Cancel the timer." (after "Set a timer for 30 seconds." and "How long is left on my timer?"): the read answered none; the private cloud then called on_this_mac three times, set_timer, time_left and a third that was not run. A new 30-second timer was set. The two commands it issued are the two things LocAI's notes of the earlier turns said it did (session 3's C6: [LocAI, not TIA, did this on that turn and said: "Timer set for 30 seconds."]). Said again, the private cloud cancelled it. In session 2's list measurement the short list also missed "cancel it".
- "Open Chrome and Google Projectors.": the read named open_app with the name "Chrome and Google Projectors"; "There is no app named …" and the turn ended there.
- The read, measured (97 made-up sentences, replay-commands):

| candidate | commands right of 51 | false starts of 34 | pairs of 12 | first question | whole command |
|---|---|---|---|---|---|
| plain | 20 | 7 | 4 | 621 ms | 1,117 ms |
| with examples | 18 | 10 | 3 | 665 ms | 1,348 ms |

  Plain, by kind: open an app 6 of 6; media 3 of 12; timer 7 of 11; shortcut 0 of 5; browser 0 of 9; calendar event 2 of 4; reminder 2 of 4. The receipt does not say whether a miss was the kind or its details.
- Right live: "Set a timer for 30 seconds." and "How long is left on my timer?" (read on device, done, 1.5 to 1.8 s).

## How the session runs

- Gates W, X, R, then a PAUSE for Ty's measurement, then Gates L and Z. One code push per gate, code and its tests together, no skip marker, after npx tsc -b, node scripts/preflight.mjs --runs-ci, the tests you wrote or edited, every test that reads the command samples, the tool lists or the replay script, the model-facing registry and completeness tests, the Accounts and Abilities composition tests, the three host tests that list local reads, and the decide-kinds test. A Sonnet agent watches each run to green; push the next gate only after the last run has finished.
- No item may be left out, thinned or carried by you. If you cannot finish one, stop there, push what is whole, and say so.
- Rule 19: code you remove takes its tests with it, in the same push.
- No merge, no grid dispatch, no claim of acceptance on Ty's Mac. No call to a paid provider or Apple's cloud from the container or CI. Made-up data only. Nobody but the CI VM is on Ty's Mac.
- No bolted-on patches (rule 21). No word or phrase lists to read what Ty means. No baked replies.
- New standing rule, to add to docs/HOUSE_RULES.md in Gate W: a stand-in for anything outside the page (LocAI Senses, the launcher's ledger, Apple's decide, a cloud) takes its allowed operations, kinds and limits from the same file the real thing reads; it may not hold its own list. A test that passes against a stand-in which the real gate would refuse is a defect in the test.
- Scope honesty: docs/build-contract/v6.8.8.8/GATE_S4.md, one row per numbered item.
- Ty is not a programmer. Plain words; each step names the page, the tab, the control and the line on screen that proves the right thing is selected, with minutes, private-cloud calls and dollars. His measurement in this session may spend at most 10 private-cloud calls.

## GATE W: a command that is built can run

- W1. The ledger allows what LocAI Senses now does: media.play, apps.openURL, apps.browsers (scripts/tai-native/consent.mjs:174-175), governed as control and open are (the dispatcher's pill decides; the ledger only refuses an operation a module does not have).
- W2. One source for what a module may be asked. The operations each native module has are written once (beside the ledger, as scripts/tai-native/apple-decide-kinds.mjs holds decide's kinds); consent.mjs reads it, the stand-in Senses reads it, and a test fails if LocAI Senses' own manifests (the Swift modules' operations) name an operation the list lacks, or the list names one no manifest has. The stand-in's invoke asks the real ledger function before it answers, so a test can no longer pass on an operation the ledger refuses.
- W3. Every Mac command is proven through the real path up to the native boundary: for each command kind in mac/macCommand.ts (open an app, media control, play something named, a timer set, cancelled and asked about, a shortcut, a page, a search, an event add, a reminder add), one test from the command to mac/commands.ts, the dispatcher, the launcher's ledger and the stand-in that obeys it, asserting done or its honest reason, and her line. A command kind with no such test fails a completeness test.
- W4. Add the standing rule above to HOUSE_RULES and name the three earlier faults under it.

## GATE X: the deep brain's path is right on both brains

- X1. What LocAI did earlier is given to a deep brain the way a brain expects it: as an earlier tool call of hers with its result, in the history (the private cloud's and the paid model's own tool-call and tool-result messages), not as a bracketed sentence it can mistake for something to do. Replace session 3's deedNote text with this in its one place (hostText.ts, qwenResponder.ts history); a brain that is handed no tools on a turn gets one plain past-tense line instead. Tests with made-up history: after a timer set and a time-left, the request for "Cancel the timer." carries two completed calls with results and no instruction to repeat them.
- X2. On one turn LocAI runs a command once: two calls of the same kind with the same details are one; a set and a cancel of the same timer in one turn are not run and the turn's record says why. In the one place commands are run from a deep brain's calls (turn/deepTools.ts runMacCommands).
- X3. on_this_mac says each kind plainly in its own description (set a timer, cancel a timer, how long is left, and the rest), with the details each needs. No sentence from the samples or the replay in the wording.
- X4. The measurement for X1 to X3 fits Ty's allowance: replay-pcc-tools gains a list mac-history of eight made-up Mac sentences asked with a short made-up history that already holds a timer set and a time-left as X1 gives them (cancel the timer; pause the music; play an artist by name; open a browser and search; a 45-second timer; how long is left; open an app; one sentence that is not a command). Eight private-cloud calls. Reports: right of 8, commands repeated from the history, unwanted commands.

## GATE R: the on-device read, measured four ways before any is wired

The read stays off in the app through this gate. Build each candidate as a reader with the same result (the commands, in his order, or none), in the probe and behind one interface the app can later take; wire none into a conversation yet.

- R1. The receipt says where a miss came from: for every candidate, the kind right (first question) apart from the details right, per kind, and for false starts which kind was wrongly named. Numbers only.
- R2. The candidates:
  - two questions, as session 3 built (the baseline: 20 of 51, 7 false starts);
  - three questions: first a yes or no (is he telling her to do something on his Mac now), then the kind, then its details;
  - fewer kinds: opening an app, a page or a search is one kind ("open"), whose own question says which and what; with media, timer, shortcut, add to calendar, add a reminder;
  - Apple's on-device model with the commands as its own tools (the route the calendar read uses, Senses/AppleToolCalls.swift, at most eight tools): it calls one, two, or none.
- R3. The same 97 sentences for all four; a run under 12 minutes on his Mac, on device only. If four candidates cannot fit 12 minutes, say so in RESUME and give Ty two commands of at most 12 minutes each.
- R4. Whatever the read names, a command LocAI cannot carry out for lack of a match (no such app, a length it cannot read, nothing by that name and no search to open) never ends the turn: the turn goes on to the deep brain, which is told what was tried. Build this in the one place the read's command is run (it applies to any candidate), tested, and still off with the read.

## PAUSE: Ty's measurement (write in RESUME; about 25 minutes; at most 10 private-cloud calls; no dollars)

1. Get the new code and restart; say whether LocAI Senses rebuilds itself and what he will see while it does.
2. The read, four ways (about 12 min; on this Mac only; no private-cloud call); asks "Post it?":

   ```bash
   npm run probe -- --stage replay-1 --only replay-commands --sha $(git rev-parse HEAD)
   ```

   Tell him in one line that the other steps will read "not selected" and that this is expected.
3. The private cloud's Mac commands with history (about 2 min; 8 private-cloud calls); asks "Post it?":

   ```bash
   npm run probe -- --stage replay-1 --only replay-pcc-tools --only-list mac-history --with-calls --sha $(git rev-parse HEAD)
   ```
4. Try her, the read off (trial switch off; the chip must not say it is on), brain card "Apple + Paid Cloud" on Claude so no private-cloud call is spent (a few cents): a 30-second timer; how long is left; cancel it; play an artist from his library by name; pause; "open Chrome and google projectors". Export the conversation. Then stop. The planner reads the numbers with Ty.

## GATE L: after the pause, only what Ty rules

- Proposed bar for the read, his to change: at least 9 in 10 single commands right, no false start, at least 9 of 12 pairs, no more than 700 ms added to a turn that is not a command.
- If a candidate meets it: that reader is wired as the read (LIVE_COMMAND_READ), the others and their code go (rule 19), the word rules for event and reminder adds go (session 3's C5), the trial switch and the chip's note go.
- If none does: the read is removed from the app (its trial switch and the chip's note with it), the probe's candidates stay for a later audition of local models, and her commands run through the deep brain's tools, which Gates W and X made right. GATE_S4 says per candidate and per kind what missed.

## GATE Z: two smaller faults, by cause

- Z1. The check-up's three private-cloud subjects end "swift test exited 1 with no result" (scripts/tai-native/evals.mjs:281; the Swift result fix of v6.8.8.7 session 1 was never compiled on his Mac). Reproduce on the CI Mac, fix the cause, and until a subject can produce a result the check-up does not spend private-cloud calls on it and says so in plain words before it starts. The red box says what failed in words he can act on, or is not shown.
- Z2. When a replay withdraws a memory it kept, it withdraws that keep's own record of having run too; on 12-11 she told a replay "I remember what you asked me to keep on Wednesday, December 9, and Thursday, December 10 … but I don't know the facts" (the keeps were withdrawn; their records stayed).

If something above is wrong when you read the code, stop that item, report what you found, and carry on with the rest.
