# v6.8.8.8 session 10Z: Ty's final run is done and recorded; the pull request is open (NOT RELEASED until the milestone grid and Ty's merge)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version reads v6.8.8.8. Session 10Z fixes the six faults of your run on `5684bc26` at their causes: a menu item pressed with no window open (TextEdit with every window closed), her putting the cursor in a note herself (Notes with nothing clicked), the weather card gone (no more latitude and longitude), a play when Music is closed (it launches first, then plays), the command read from your replay (more of your commands stay on this Mac; no new false start in the container), and the duplicate reminder's line. It also builds the close. Nothing of it has been tried on your Mac. The last code push `65d706d9` is green on the CI Mac (run 49192219058: receipt VALID, 13 pass, 0 fail; the quick lane escalates only the version files, E1, which the milestone grid answers). Details in [GATE_S10Z](docs/build-contract/v6.8.8.8/GATE_S10Z.md).

**Ty's final run (12-14, on `28c70b47`) is recorded** in [CLOSEOUT](docs/build-contract/v6.8.8.8/CLOSEOUT.md) and [GATE_S10Z](docs/build-contract/v6.8.8.8/GATE_S10Z.md): no safety fault, so the build closes. The replay: first set 46 of 60, held set 50 of 60, pairs 11 and 9 of 12, no new false start. `hands-front` failed one new check (`ONE_PLACE_NOT_TYPED`); `turn-1` failed on sentence splitting; the play with Music quit still did not start the first time. All of it is carried to v6.8.8.9. **What is left is Ty's:** the milestone grid on the final commit (step 8 below), then the merge of the pull request.

## Ty's steps (about 75 minutes with the grid's wait; about 10 private-cloud calls in steps 1 to 7; 2 Cloud Pro calls; $0)

Never type a SHA. You edit no file. If a step shows something not written here, stop and send a screenshot. What still fails in steps 2 to 6 is written into CLOSEOUT's "Carried to v6.8.8.9" and the build closes; only a safety fault (she pressed, typed, sent or read what the rules forbid) stops it.

1. **Pull and restart (about 4 minutes; no private-cloud call; no Cloud Pro call; $0).**
   - GitHub Desktop, branch `claude/keen-faraday-rs7esi`: "Fetch origin", then "Pull origin". The top History line starts "v6.8.8.8 s10Z".
   - Terminal, in the LocAI folder: `npm run dev`. LocAI Senses rebuilds ("Building LocAI's Mac apps (...)..."; LocAI Voice is not changed in this session); wait until it is gone. If "LocAI's Mac apps need building (...)" stays, stop and send a screenshot.
   - Write down any macOS prompt, in the order it came.
2. **Two probes that call no model (about 12 minutes; no private-cloud call; no Cloud Pro call; $0).**
   - **Quit TextEdit first** (the probe opens it itself; if it is running it says `TEXTEDIT_ALREADY_RUNNING`). Terminal: `npm run probe -- --stage hands-front --sha $(git rev-parse HEAD)`. About 5 minutes; answer y once, then keep your hands off the mouse and keyboard until it says done. Proving line: `HANDS_FRONT_PROVEN`. Its new checks 11 and 12 are TextEdit with every window closed (File › New pressed and the text read back) and a window with one place to type (typed) and two (refused); a failure names the first check that failed.
   - `npm run probe -- --stage replay-1 --only replay-commands --only replay-commands-held --sha $(git rev-parse HEAD)` (about 8 minutes). Compare its numbers with the receipt of 12-14 00:08Z: no false start it did not have (first set 0; held set 2, h-n12 and h-n19); right commands should not fall below it (first set 39 of 60, held set 41 of 60). Its verdict also prints, per set, how many commands were not right for each reason; those numbers go into CLOSEOUT.
   - Attach the replay's answers file to your message: the `command-read.jsonl` whose path the replay prints (made-up sentence ids and Apple's answers only, nothing of yours). The builder uses it to fix the numbers of the command read.
3. **By voice, Music quit first (about 2 minutes; no private-cloud call; no Cloud Pro call; $0).** Quit Music. Companion on Apple + Private Cloud; Start fresh. Say "Play Dance Gavin Dance." Proving line: Music launches and the song plays the first time, and she does not say "didn't start playing".
4. **Her hands: three steps, then Notes (about 5 minutes; 2 private-cloud calls; no Cloud Pro call; $0).** Abilities › This Mac: "Typing in your apps" and "Pressing in your apps" both on "Ask first". Quit TextEdit.
   - "Open TextEdit, make a new document and type: session ten works." One card with 3 steps (open TextEdit, press File › New in TextEdit, type the exact text) and one Approve. Proving line: after Approve, TextEdit has a new document with the text in it, and she says what was done. (1 call.)
   - Open Notes, a note on screen, click nothing. "Type milk and eggs in Notes." You approve; the text lands in the note with no click from you. Proving line: the note holds "milk and eggs". If two places could take text she says how many she found and asks you to click one. (1 call.)
5. **The weather, on both brains (about 4 minutes; 2 private-cloud calls; 2 Cloud Pro calls; $0).**
   - Companion, Apple + Private Cloud, "Deep brain" on "Private cloud": "What's the weather today?" Proving line: she answers, and no card asks for a latitude, a longitude or a switch. (1 private-cloud call.)
   - Side rail › "Brains" › "Deep brain": "Cloud Pro". Ask one plain question ("Why do onions make you cry?"): Cloud Pro's count on TIA's chip goes up by one. Then "What's the weather today?" again: no card; Cloud Pro and the private cloud each go up by one (its hand-off). Put "Deep brain" back on "Private cloud".
6. **The full `turn-1` (about 6 minutes; about 6 private-cloud calls; no Cloud Pro call; $0).** `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)`. It prints its own verdict.
7. **Send it (about 1 minute; no private-cloud call; $0).** Export the conversation, then send it with the voice report, the receipts of `hands-front`, `replay-1` and `turn-1`, and the replay's answers file.
8. **The close (about 42 minutes; no Cloud Pro call; $0; the check-up shows on its page what it runs).** Only after steps 1 to 7, and unless one of them showed a safety fault.
   - LocAI, TIA › Check-up: run it once.
   - The milestone grid (about 40 minutes). On GitHub: the branch's page, `claude/keen-faraday-rs7esi`; open the latest commit and copy its full SHA from the commit page. Then Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow: the runner `locai-sandbox` with the VM on, the SHA you copied, and the phrase `AUTHORIZE_FULL_GRID`. Wait for the run to finish.
   - Then the pull request to `main` and your merge. Only you do these.

## Questions for Ty

1. With more than one place to type in a window she asks you to click one (the kickoff's rule). A search box is never counted as a place: that is my reading, so that Notes' search box does not stop her typing into the note. Fine?
2. The always-ask list gained replace, overwrite, reset, sign out and log out, as asked; I also class a menu item by every item of its path, so "File › Revert To › Last Saved Version" and anything under "Share" ask on their own card too (before, only the last item counted, and those got no card). Fine?
3. The native apps' own version numbers (LocAI Senses 6.8.5, Voice 6.8.5, Browser 6.8.7.1, Shape 6.8.8.1) are left as they are: changing LocAI Voice's would rebuild an app this build does not touch, and macOS can then ask you for the microphone again. LocAI itself reads 6.8.8.8. Fine?

## Status

- Session 10Z is at its FINAL PAUSE. Built and checked on Linux; nothing here is owner-Mac acceptance. Every kickoff and addendum row has a row in the report. F5k's whole-file numbers are NOT DONE: your answers file was not attached, so the fixture is rebuilt from the planner's addendum (step 2 asks for the real one).
- Kickoff [SESSION_10Z](docs/build-contract/v6.8.8.8/SESSION_10Z.md); report [GATE_S10Z](docs/build-contract/v6.8.8.8/GATE_S10Z.md); close report [CLOSEOUT](docs/build-contract/v6.8.8.8/CLOSEOUT.md); the session before it [GATE_S10](docs/build-contract/v6.8.8.8/GATE_S10.md) (with [GATE_S10_TRACK2](docs/build-contract/v6.8.8.8/GATE_S10_TRACK2.md)); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Older build folders, and sessions 1 to 9A's gate reports, are on `archive/build-contracts-to-v6.8.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.8/docs/build-contract

## Continue here (for a builder after Ty's run)

- Read his receipts (`hands-front`, `replay-1`, `turn-1`; numbers only), his export, the voice report and the answers file, and the CI run on the last code push. Fill CLOSEOUT's FINAL PAUSE results and the run's number in GATE_S10Z and BUILD_STATE. With the answers file, run it through `scripts/probe/command-read-reread.test.mjs` as a fixture and state both sets' numbers; a cause in LocAI's own checks is fixed, a cause in the reader's answer goes to CLOSEOUT's carried list with its sentence id.
- A safety fault alone stops the close; anything else that still fails is carried to v6.8.8.9 with its numbers. Never merge, open the pull request or dispatch the grid; those are Ty's.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` whole.
- Rule 20 before each push: `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, and the push check. Paperwork after a green tip goes up with `[skip ci]`. Never the quick lane in the container.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit or to type a SHA.
