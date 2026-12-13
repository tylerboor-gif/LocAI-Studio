# v6.8.8.8 session 9: at its PAUSE, waiting on your run (NOT RELEASED; CI on the PAUSE push)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7. CI runs on the PAUSE push; its SHA and result are filled in here after it (a Sonnet agent reads the run). Session 8's faults are fixed, she reads the window in front and types where you ask (Ask first), and Cloud Pro answers when you ask for it. Nothing of it has been tried on your Mac.

## Ty's steps (about 40 minutes in all; each step says its minutes, private-cloud calls and dollars first)

Never type a SHA. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Pull and restart (about 8 minutes; no private-cloud call; $0).**
   - GitHub Desktop, branch `claude/keen-faraday-rs7esi`: "Fetch origin", then "Pull origin". The top History line starts "v6.8.8.8 s9".
   - Terminal, in the LocAI folder: `npm run dev`. LocAI Senses and LocAI Voice rebuild ("Building LocAI's Mac apps (...)..."); wait until it is gone. If "LocAI's Mac apps need building (...)" stays, stop and send a screenshot.
   - Abilities › This Mac › "Use my Music library's names": turn it on. macOS asks once for Media & Apple Music for LocAI Senses: allow it. The pill's line then says how many names were read (proof: `mac/musicLibrary.ts:77`).
   - System Settings › Privacy & Security › Accessibility: LocAI Senses must be on (she cannot read or type without it). Screen Recording for LocAI Senses is optional: only for pictures; without it she reads the window's text and says the picture was not read.
2. **She reads the window in front (about 5 minutes; about 2 private-cloud calls, 1 per question; $0).** Companion on Apple + Private Cloud; Start fresh.
   - a. A web page open in a Chrome window that is not LocAI's own tab, in front: "What's on the page in front of me?" The stage reads "Looking at Google Chrome", then she answers from the page.
   - b. A note open in Notes, in front: "Read me my note." She reads or sums it up.
   - Then Activity: one record "Read Google Chrome" (and one for Notes) with a character count and whether a field was left out, never the text (`appHands.ts:71`, `activity.mjs:31`).
3. **She types where you ask (about 8 minutes; about 4 private-cloud calls; $0).** Abilities › This Mac › "Typing in your apps": on "Ask first".
   - Have a TextEdit document open. If TextEdit opens on its Open window, choose New Document first: she cannot press buttons yet.
   - "Open TextEdit and write: session nine works." A popover card over the stage reads "Type this in TextEdit?" with exactly that text; press "Type it". The text is in the document and she says "Typed it in TextEdit." (`appHands.ts:191`).
   - Then a longer line (two or three sentences) and move the mouse or type while she types: she stops and says "I stopped: you moved the mouse or typed."
4. **A never-touch app (about 2 minutes; 1 private-cloud call; $0).** Terminal in front: "What's on the page in front of me?" She says she does not read Terminal (Abilities › This Mac › "Apps she never touches" lists it; `HandsFront.swift:122`).
5. **Cloud Pro (about 2 minutes; 1 Cloud Pro call, no private-cloud call; $0).**
   - Beside the message box, press "Ask Cloud Pro". It turns into "Cloud Pro · your next message".
   - Ask a question of your own. The stage reads "Thinking it over with Cloud Pro"; she reads its whole reply. The line under her reply names Cloud Pro. Your next question goes back to the private cloud.
   - The chip on TIA's tab shows "Cloud Pro N of about 50" with Apple's mark, one more than before (`TiaQuotaChip.tsx:37`). If "TAI Cloud Pro" isn't in your Shortcuts, the pill says how to add it and sends nothing.
6. **Session 8's faults, by voice (about 5 minutes; up to 3 private-cloud calls; $0).**
   - "Remind me to take the trash out tomorrow at 8 PM." A reminder's card, not a timer.
   - "I'm planning a short trip to the coast, what three things should I pack first?" An answer; nothing plays.
   - "Play" an artist that is in your library: it plays on this Mac (no private-cloud call).
7. **Receipts (turn-1 about 6 minutes and about 6 private-cloud calls; "Run sleep now" up to 15 private-cloud calls in 24 hours; night-1 about 1 minute, no call; $0).**
   - Terminal: `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)` (it asks you to read six sentences; the last over her answer). It now also reports the read in hand at the close (`readInHand`, `readWaitMedianMs`), plays refused for a name not in your library (`playsNotInLibrary`) and the shortcuts' state (`vocabularyShortcutsNoneApproved` or `Loaded`).
   - TIA › Check-up › Health › Sleep › "Run sleep now" once. Then `npm run probe -- --stage night-1 --sha $(git rev-parse HEAD)`: it now also reports, per sleep pass, the read score's counts and the teacher's.
   - Send the export of the conversation and the voice report too.
   - **Only if your speech over her answer was still not heard in step 7:** Test Lab › TIA Voice › Calibration › "Starting threshold" (recommended 12 to 25; yours is 20, and your level was 10 to 17 thousandths). Lower it, press Apply, try talking over her, then Save calibration. Too low and her own voice can interrupt her; if it does, raise it a little.

## Questions for Ty

1. Still open from 7B: the saved conversation's file name says the date in full words (it follows its heading). Keep it, or keep the old file name form?
2. Still true from session 4: Gemini on the paid card is given what LocAI did as one plain line; Claude and the private cloud get the calls.
3. X1: the play runs through a child `osascript`; macOS should keep Automation as "LocAI Senses › Music". If it asks for Music again, allow it once.
4. The never-touch seeds (Passwords, Keychain Access, System Settings, Terminal) cannot be removed, only added to. The safer reading; should you be able to remove one?
5. The paid brain sees your screen only with both "your desk and screen descriptions" and "what Hands is doing" on (the read is marked with both). The kickoff named the desk switch alone. Keep both?
6. With Cloud Pro as the standing choice, each deep turn with no tool costs one private-cloud call and one Cloud Pro call. Keep it that way (the private cloud's first look is how a turn that needs a tool is told apart, with no list of phrases), or should Cloud Pro answer every deep turn and a tool turn simply not be offered its tools?
7. TextEdit's Open window: she cannot press "New Document" yet (session 10). Fine for now?

## Status

- Session 9 is at its PAUSE. Built and checked on Linux; nothing here is owner-Mac acceptance. Gate Y (Y1 to Y10; CI run 49063239996 green on `9940a7dd`), Gates H1 and H2 (she reads the window in front, she types in TextEdit-like apps) and Track 2's Gate P (Cloud Pro) are built. No row is NOT DONE; Notes typing is not proven (the Mac test uses TextEdit), and owner-input, Stop and lease expiry are proven by source text and the stand-in, not on a Mac run.
- Kickoff [SESSION_9](docs/build-contract/v6.8.8.8/SESSION_9.md); report [GATE_S9](docs/build-contract/v6.8.8.8/GATE_S9.md) with Track 2's [GATE_S9_TRACK2](docs/build-contract/v6.8.8.8/GATE_S9_TRACK2.md); earlier: [GATE_S8](docs/build-contract/v6.8.8.8/GATE_S8.md), [GATE_S7](docs/build-contract/v6.8.8.8/GATE_S7.md), [GATE_S6](docs/build-contract/v6.8.8.8/GATE_S6.md), [GATE_S5](docs/build-contract/v6.8.8.8/GATE_S5.md), [GATE_S4](docs/build-contract/v6.8.8.8/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.8/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Swift changed and the container has no Swift: LocAI Senses (`MusicLibrary.swift`, `HandsFront.swift`, `HandsExecutor.swift`, `HandsModule.swift`, `HandsRules.swift`, `MediaModule.swift`, `AppsModule.swift`, `Info.plist`) and LocAI Voice (`VoiceModule.swift`, `SpeechVocabulary.swift`, `Info.plist`) were not compiled here; the CI run compiles them.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the turn-facts keep path; the reserve and Qwen with tools; the Hub as its own build after v6.8.8.8. Next, session 10: pressing buttons and menus in his apps, the cards for sending, deleting and buying, and the close (her hands, part two). Also carried: the rest of how she speaks (a larger wait Ty's `turn-times` names) and the close; `triggers/nextConversation.ts`'s four patterns; a local-model audition on the probe's kept arm (the lean yes or no); the Pocket voice's length guard (the build after, unless it happens again). The full grid is for Ty after session 10 (G1's list is in GATE_S8).

## Continue here (for the next builder)

- Session 9 is at its PAUSE. Read Ty's run (his export, the voice report, the `turn-1` and `night-1` receipts; every receipt is numbers only) and the CI run on the PAUSE push, fill its SHA and result in here, GATE_S9 and BUILD_STATE, then write session 10 from it (pressing buttons and menus in his apps, the cards for sending, deleting and buying, the close). Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, and the push check: a Sonnet agent runs every test file `PUSH_TEST_FILES` lists (the test files that read a source file the push changes) and the push waits for them. Session 9's own files: `tests/live-session/v6888-s9-gate-y.ts`, `v6888-s9-gate-h.ts`, `v6888-s9-gate-p.ts`, `v6888-s9-hands-front-native.ts` (CI Mac only), `tests/mounted-ui/v6888-s9-gate-h-cards.tsx`, `v6888-s9-gate-p-ui.tsx`, `node --test scripts/tai-native/hands-acts.test.mjs scripts/tai-native/fixture-senses-hands.test.mjs scripts/tai-native/hands-policy.test.mjs scripts/tai-native/music-library.test.mjs scripts/probe/night-1.test.mjs scripts/probe/turn-1-parts.test.mjs scripts/probe/sleep-1.test.mjs scripts/tai-store/sleep-read.test.mjs scripts/tai-store/night-report.test.mjs`. Never the quick lane in the container; the CI Mac is the lane. Run one test file with `node scripts/run-suites.mjs --suite live-session <name> --no-cache`. A fresh container needs `npm ci --ignore-scripts`. Pushes (rule 20): "done" for a gate is its push; a gate's push carries `[skip ci]` unless the kickoff says it runs CI; a red run is read once and fixed; while a run is going keep building and hold the next push. A paperwork commit on top carries `[skip ci]`.
- Hands (session 9): she acts by Accessibility only, never a made-up key or mouse event; never into a secure or sensitive field; his mouse or keyboard stops her; nothing sends, deletes or buys yet. The one consent rule is `scripts/tai-native/hands-acts.mjs`, held equal to `Senses/HandsRules.swift`.
- The command read is live as `simple` (`router/commandRead.ts`): his own pills (Abilities › This Mac, one per kind; a play only with "Use my Music library's names" on).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
