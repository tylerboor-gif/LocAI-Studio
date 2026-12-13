# v6.8.8.8 session 9A: at its PAUSE, waiting on your run (NOT RELEASED; CI on the PAUSE push)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7. Gate A's CI run (49142875502, on `f2c99dd0`) is green. CI runs on the PAUSE push; its SHA and result are filled in here after it (a Sonnet agent reads the run). Session 9A repairs her hands (she finds the app, brings it forward, types, reads the page and not the tabs), lets the read hear names as you say them, answers plain questions without a web look-up, lets Cloud Pro answer without a second call, and makes the receipts say what ran. Nothing of it has been tried on your Mac.

## Ty's steps (about 25 minutes in all; each step says its minutes, private-cloud calls and dollars first)

Never type a SHA. You edit no file. If a step shows something not written here, stop and send a screenshot. Total: 6 to 7 private-cloud calls, 2 Cloud Pro calls, $0. `turn-1` is left to session 10.

1. **Pull and restart (about 8 minutes; no private-cloud call; $0).**
   - GitHub Desktop, branch `claude/keen-faraday-rs7esi`: "Fetch origin", then "Pull origin". The top History line starts "v6.8.8.8 s9A".
   - Terminal, in the LocAI folder: `npm run dev`. LocAI Senses and LocAI Voice rebuild ("Building LocAI's Mac apps (...)..."); wait until it is gone. If "LocAI's Mac apps need building (...)" stays, stop and send a screenshot.
   - Abilities › This Mac › "Use my Music library's names": turn it on. macOS asks once for Media & Apple Music for LocAI Senses: allow it. Write down any other macOS prompt, in the order it came.
   - System Settings › Privacy & Security › Accessibility: LocAI Senses must be on (she cannot read or type without it). Screen Recording for LocAI Senses is optional: only for pictures.
2. **Two probes that call no model (about 5 minutes; 0 private-cloud calls for the first, 0 for the read score, 0 for the teacher with no paid turns, at most 1 for the night's housekeeping; $0).**
   - **Quit TextEdit first** (the probe opens it itself; if it is running the probe says `TEXTEDIT_ALREADY_RUNNING`). Terminal: `npm run probe -- --stage hands-front --sha $(git rev-parse HEAD)`. About 3 minutes; answer y once, then keep your hands off the mouse and keyboard until it says done. It opens LocAI's separate practice Chrome with made-up pages and its own TextEdit document, and closes them. Proving line: `HANDS_FRONT_PROVEN`; a failure names the first check that failed.
   - TIA › Check-up › Health › Sleep › "Run sleep now" once. Then `npm run probe -- --stage night-1 --sha $(git rev-parse HEAD)`. It now says, per pass, whether the read's score was planned, ran and how it ended (`readStepPlanned`, `readStepRan`, `p<n>ReadEnd…`); that names why the score ran in 0 of 7 passes.
3. **Commands on this Mac, by voice (about 2 minutes; 0 private-cloud calls; $0).** Companion on Apple + Private Cloud; Start fresh.
   - "Play Dance Gavin Dance." It plays on this Mac (proves the library names and the one name rule).
   - "Open TextEdit." It opens on this Mac, even if she hears "text edit".
   - "Remind me to take the trash out tomorrow at 8 PM." A reminder's card, not a timer.
4. **Her hands and two plain questions (about 4 minutes; 5 private-cloud calls; $0).** Abilities › This Mac › "Typing in your apps" on "Ask first".
   - A web page open in Chrome, in front: "What's on the page in front of me?" The scan look shows and names the app; she reads the page, not the tab strip. Activity then has one "Read Google Chrome" record with the page's share of the characters (never the text).
   - Terminal in front: "What's on the page in front of me?" She says she does not read Terminal, by name.
   - A TextEdit document open (open it after LocAI Senses started; if TextEdit shows its Open window, choose New Document first: she cannot press buttons yet). Say "Type session nine works in TextEdit." The card reads "Type this in TextEdit?"; press "Type it". She brings TextEdit forward, types, and says "Typed it in TextEdit."
   - "What is the tallest mountain in Europe?" then "Why does the sky look orange at sunset?" She answers each herself, with no web look-up.
5. **Cloud Pro as the standing choice (about 2 minutes; 1 private-cloud call and 2 Cloud Pro calls; $0).**
   - The "Deep brain" control (Private cloud · Cloud Pro · Qwen) in TIA's model settings: choose "Cloud Pro". If "TAI Cloud Pro" isn't in your Shortcuts, it says how to add it and changes nothing.
   - Ask one plain question: Cloud Pro answers alone (the chip on TIA's tab shows "Cloud Pro N of about 50", one more). Then "What's the weather today?" The stage reads "Apple's private cloud is handling this", and the private cloud answers (one more of each). Put "Deep brain" back on "Private cloud".
6. **Send it (about 2 minutes; no private-cloud call; $0).** Export the conversation (it now says which settings were on, as `settings.atStart`, and whether the early read was in hand), then send it with the voice report and the `hands-front` and `night-1` receipts.

## Questions for Ty

1. Still open from 7B: the saved conversation's file name says the date in full words (it follows its heading). Keep it, or keep the old file name form?
2. Still true from session 4: Gemini on the paid card is given what LocAI did as one plain line; Claude and the private cloud get the calls.
3. X1: the play runs through a child `osascript`; macOS should keep Automation as "LocAI Senses › Music". If it asks for Music again, allow it once.
4. TextEdit's Open window: she cannot press "New Document" yet (session 10). Fine for now?
5. Whether LocAI Senses may bring an app to the front from the background on macOS 26 is measured by the `hands-front` probe (`typingFront`, `frontByActivate`, `frontByAccessibility`). If neither works, she still types by Accessibility into the app's focused field without bringing it forward. Fine?
6. E2's cause (why the read's score ran in 0 of 7 nights) is named by your next `night-1`; nothing was changed for it without the cause.

## Status

- Session 9A is at its PAUSE. Built and checked on Linux; nothing here is owner-Mac acceptance. Every kickoff item has a row in the report; one is NOT DONE: E2's cause (its per-pass report is built). B1 (why she could not find the app) is named from code and proven only by the probe. Notes typing is still not proven.
- Kickoff [SESSION_9A](docs/build-contract/v6.8.8.8/SESSION_9A.md); report [GATE_S9A](docs/build-contract/v6.8.8.8/GATE_S9A.md) with Track 2's [GATE_S9A_TRACK2](docs/build-contract/v6.8.8.8/GATE_S9A_TRACK2.md); earlier: [GATE_S9](docs/build-contract/v6.8.8.8/GATE_S9.md), [GATE_S8](docs/build-contract/v6.8.8.8/GATE_S8.md), [GATE_S7](docs/build-contract/v6.8.8.8/GATE_S7.md), [GATE_S6](docs/build-contract/v6.8.8.8/GATE_S6.md), [GATE_S5](https://github.com/tylerboor-gif/LocAI-Studio/blob/286dd812c02384ecb8d7c6313644689a1bbaa2bb/docs/build-contract/v6.8.8.8/GATE_S5.md), [GATE_S4](https://github.com/tylerboor-gif/LocAI-Studio/blob/286dd812c02384ecb8d7c6313644689a1bbaa2bb/docs/build-contract/v6.8.8.8/GATE_S4.md), [GATE_S3](https://github.com/tylerboor-gif/LocAI-Studio/blob/286dd812c02384ecb8d7c6313644689a1bbaa2bb/docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](https://github.com/tylerboor-gif/LocAI-Studio/blob/286dd812c02384ecb8d7c6313644689a1bbaa2bb/docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/286dd812c02384ecb8d7c6313644689a1bbaa2bb/docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Swift not compiled in the container: LocAI Senses `HandsFront.swift`, `HandsExecutor.swift`, `HandsModule.swift`, `MediaModule.swift`, `AppsModule.swift`, `MailModule.swift`; LocAI Voice `VoiceModule.swift`, `SpeechVocabulary.swift`. Compiled and run on Linux (Foundation only): `MusicLibrary.swift`, `HandsRules.swift`, `BargeIn.swift` in its simulation. The CI run compiles the rest.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the turn-facts keep path; the reserve and Qwen with tools; the Hub as its own build after v6.8.8.8. Next, session 10: pressing buttons and menus in his apps (New Document first), the cards for sending, deleting and buying, the look for typing and pressing, the composer's "Ask Cloud Pro" pill removed and "Ask Cloud Pro" by voice, the full `turn-1`, and the close. Also carried: the rest of how she speaks (a larger wait Ty's `turn-times` names); `triggers/nextConversation.ts`'s four patterns; a local-model audition on the probe's kept arm (the lean yes or no); the Pocket voice's length guard (the build after, unless it happens again). The full grid is for Ty after session 10 (G1's list is in GATE_S8).

## Continue here (for the next builder)

- Session 9A is at its PAUSE. Read Ty's run (the `hands-front` and `night-1` receipts, his export with `settings.atStart`, the voice report; every receipt is numbers only) and the CI run on the PAUSE push, fill its SHA and result in here, GATE_S9A and BUILD_STATE, then write session 10 from it (pressing buttons and menus, New Document first; the cards for sending, deleting and buying; the look for typing and pressing; the composer's "Ask Cloud Pro" pill removed and "Ask Cloud Pro" by voice; the full `turn-1`; the close). Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, and the push check: a Sonnet agent runs every test file `PUSH_TEST_FILES` lists and the push waits for them. Session 9A's tests are listed in GATE_S9A ("Tests"); run one by its path: `node scripts/run-suites.mjs --suite live-session <name> --no-cache` (or `node --test <file>` for `.test.mjs`). Never the quick lane in the container; the CI Mac is the lane. A fresh container needs `npm ci --ignore-scripts`. A Linux Swift toolchain can be set with `LOCAI_SWIFTC` to run the Foundation-only Swift tests. Pushes (rule 20): "done" for a gate is its push; a gate's push carries `[skip ci]` unless the kickoff says it runs CI; a red run is read once and fixed; while a run is going keep building and hold the next push. A paperwork commit on top carries `[skip ci]`.
- Hands: she acts by Accessibility only, never a made-up key or mouse event; never into a secure or sensitive field; his mouse or keyboard stops her; nothing sends, deletes or buys yet. The one consent rule is `scripts/tai-native/hands-acts.mjs`, held equal to `Senses/HandsRules.swift`. His never-touch list is his: each seed can be paused, taken off and put back.
- The command read is live as `simple` (`router/commandRead.ts`): his own pills (Abilities › This Mac, one per kind; a play only with "Use my Music library's names" on). One name rule compares what he said with what LocAI holds (`nameFold`, Swift and JS held equal).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
