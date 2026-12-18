Repeat this line first, then begin: "v6.8.8.9 session 7, kickoff v1: her voice holds through a restart, Gemma is fast and measured under her own name, Notes takes her typing and every brain may cure a refusal, a play starts when Music is closed, she says what she did in her own words, the seat's four misses, and a first measure of Gemma hearing a clip. Each gate's tests start the moment its code compiles and I start the next gate at once. Gates are pushed as they finish with no run; the session's last code push runs the checks once. Swift changes in Gates V and H. No model download, no private-cloud or paid call from here, nobody on Ty's Mac."
v6.8.8.9 SESSION 7 (kickoff v1, 2026-12-18): what his runs found, and the two gates session 6 left
START

* Continue on `claude/gifted-bardeen-lzshfb` from its tip (`8a837a98` or later). The branch is green: run 50361424276 on `16def6b8`.
* Read: `AGENTS.md`, `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.9/GATE_S6.md` (its "Continue here"), `SESSION_6.md` (Gate N), `SESSION_5.md` (Gate Q), `PLAN.md`.
* Save this message as `docs/build-contract/v6.8.8.9/SESSION_7.md`, unchanged.
* Gates in priority order: V, G, H, N, Q, A. No gate is left out. At 65% of your context stop at the gate you are on, push what is done as the session's last code push (so one run covers it), and write "Continue here"; a fresh builder continues this same session.
* `GATE_S7.md` opens with a scope table: one row for every numbered item below, marked "built as written", "built differently" (say how) or "not built" (say why).
* If Ty pasted a block headed "Local status" under this kickoff, it is his Mac's own numbers for Gate G2. Read it before Gate G.

HOUSE RULES BEND [Ty, 12-18]
"When a better methodology or idea comes along, they cannot present a barrier to implementation." A house rule that blocks a better way does not stop the work: say which rule, say why the other way is better, do it, and record it in `GATE_S7.md` under "Rules bent" for Ty. These do not bend: nobody works on Ty's Mac; her hands' limits (Accessibility only, no made-up key or mouse event, no coordinate fallback, never a secure field, never a never-touch app, send and delete on their own card, pay not offered, his input stops her); nothing of his leaves the Mac; made-up data only in tests; no private-cloud or paid call from the container or CI; no word or phrase lists to read what he means; no change to echo, barge-in or turn-ending without a cause from his records; Ty merges and dispatches the grid.
HOW THE SESSION RUNS (changed from session 6, for Ty's time)
Session 6 made four runs, 54 minutes on the CI Mac, and Ty could not close the VM to test while they ran.

* Tests in step with code. The moment a gate's code compiles, start its Sonnet test agent in the background and begin the next gate. Collect each agent when it reports. Do not sit waiting on agents while a gate is left to code, and never end your turn while one is working.
* One run for the session. Commit and push each gate when its push check is clean (`npx tsc -b`, `node scripts/preflight.mjs --runs-ci` in a clean worktree, the gate's tests), with the skip marker on that push's tip. The session's last code push carries no marker: its one run covers every skipped push since run 50361424276 (`.github/workflows/sandbox-ci.yml:183`). Say in `GATE_S7.md` the base the run's own plan line named. This bends rules 17 and 20 (a run per code push); record it under "Rules bent".
* A Sonnet agent reads the run from its own log. A red result is fixed in one push, which runs again. Copy the run's budget line (the lane's seconds and its five slowest files, `scripts/quick-lane.mjs` `budgetLine`) into `GATE_S7.md`.
* A run not started 10 minutes after the last push: tell Ty "the CI Mac isn't answering" and finish the paperwork. Ty closes the VM while he tests.
* The tests named in each gate are the tests. A test that pins a list LocAI holds and breaks is rewritten to read the list. No whole-manifest run in this session.
* Ready means a green run on the last code commit, and `RESUME.md`'s first line says so.
* Every probe command for Ty is checked against `scripts/probe/probe-list.json`, run through `scripts/probe/probe.mjs`'s own entry in a test where it takes a flag, and uses `$(git rev-parse HEAD)`. Every path to a setting written for Ty is checked against the screen's own code.
* One stop for Ty, at the end.

WHAT TY'S RUNS SHOWED (12-18 afternoon, on `8a837a98`)

* Every conversation starts (private cloud, Qwen, Gemma). `hands-front` passes (`HANDS_FRONT_PROVEN`): the Chrome page and the Notes-like page are typed and read back. The start brief was spoken at boot.
* LocAI Voice was ended once more (`tai-mxtevrk6-nh34xu`, Gemma in the seat): cause `heartbeat`, `mainLagMs` 210, 2,518 MB available, pressure unknown, as her first reply was about to be spoken. Her main thread was not the cause. `scripts/tai-native/supervisor.mjs:223` still ends an app after `HEARTBEAT_TIMEOUT_MS` (3.5 s) without a pong, by the launcher's own clock.
* After that restart his sentences overwrote earlier ones. `scripts/tai-native/Voice/BargeIn.swift:872` numbers turns from 1 in each helper (`apple-u\(turnSeq)`); the page already held `apple-u1` and `apple-u2`, so the new speech was "absorbed" as a late revision of the old turn, was not answered, and replaced the transcript's earlier text. His export reads as fragments.
* Gemma reads every prompt from nothing. `cachedPromptTokens` 0 on all three of her turns, `warmRead.state` "refused" each time, prompt reading 21.5 s, 10.4 s and 9.4 s for about 3,500 tokens. Qwen in `tai-mxtgcf3r-nkey52`: 2,990 to 3,368 tokens cached, 1.6 to 3.3 s. No "loaded without…" line shows under her choice, so her features report on. The refusal's code is not kept (`src/utils/tai/qwenResponder.ts:275` keeps only the status). Her profile's `prefixCacheMaxGiB` (1.0) was copied from Qwen, whose own cache sits at 1.05 to 1.07 of that at this prompt size; the load's cache probe reads 2,048 tokens, less than her real start.
* `--model` never reached the probe. `scripts/probe/probe.mjs:60` passes `localModel`; `scripts/probe/kit.mjs` `produceReceipt` (`:282`) and `runStage` (`:227`) never take it. Since session 4 a measure has run on whichever model the launcher had, with the default profile's settings list. His receipt of 20:15Z carries Qwen's keys: 24, 24, 29, 24 of 30 (temperature 0.6, 0.3, 0, 0.6; no top-k). It was most likely Gemma (seated just before; 4.5 s an ask against Qwen's 3.2 s), and the receipt does not say.
* Notes itself refuses (`hands-native-notes`, `NOTES_NATIVE_NOT_TYPED`): ready 5 (`no-document`), places 0, walk 0 ms, and the step took 242 s. `scripts/tai-native/Senses/HandsFront.swift:449` `handsHasDocument` looks for an `AXTextArea` within 400 elements and depth 18 a window, and `:517` refuses before the place walk runs when no field has focus. By voice the same: "Notes has no document open. Nothing was typed." It worked on 12-14 with the cursor already in the note.
* Only a local model gets the cure round. `src/utils/tai/brains/deepSeat.ts:383` passes the tools offer; `:678` (the private cloud) and `:411` (the paid brain) do not, and `src/utils/tai/turn/deepTools.ts:345` skips the round without `turnTools`. His private-cloud Notes turn has no `cure`; Qwen's has one (ran 1, not done).
* Music found the song and did not play it: `play.launchedMs` 1,800, found true, state "paused", wait 7 s. The longer wait was not the cause: Music took the track and not the play. `MediaModule.swift:88` sends `play want` once.
* "Resume." said next: the on-device read answered no act and Qwen said "I got that note." "What is the square root of 144.": the read named a play and took 5.2 s before its check refused it.
* TextEdit works on the private cloud (open, File › New, type) and on Qwen, said as "TextEdit is open. Pressed New in TextEdit. A new window is in front: Untitled. Typed it in TextEdit." (Gate N).
* He saw no loading sign. "Getting ready: <model>" is on the composer's status line only (`src/components/TaiAppHost.tsx:742`).
* The Top-K control shows a switch reading On beside a value reading Off.

GATE V: her voice holds through a restart (Swift, LocAI Voice; push, no run)

* V1 Silence under 30 s is never a kill. One bound in `scripts/tai-native/heartbeat.mjs`: an app is ended for silence only after `MAIN_STUCK_MS` (30 s) with no pong, as it is for a stuck main thread; `HEARTBEAT_TIMEOUT_MS` (3.5 s) stops being a kill. A process that exits or a socket that closes is still ended and restarted at once. A heartbeat tick that itself fired late (more than one interval) does not count the time before it as the app's silence, and its lateness is kept (`loopLagMs`).
* V2 What a silence was is in the record. A silence over 3.5 s that ends without a kill is kept with its length, the app's last `mainLagMs`, the launcher's `loopLagMs` and the memory reading, in the Diagnostics card and the export, so his next export says which side stalled.
* V3 A restarted Voice numbers his sentences on. A turn id is never used twice in one conversation: the page hands the helper the next number when capture starts, or the id carries the helper's launch. A sentence spoken after a restart is a new turn, is answered, and changes no earlier turn's text. No tunable of echo, barge-in or turn-ending changes.
* Tests: a stand-in app silent for 6 s then answering is not ended and its silence is recorded; one silent for the whole bound is ended as `heartbeat`; one that exits is restarted at once. A launcher tick fired 5 s late ends nothing. A conversation with two turns, a Voice restart, then a spoken sentence from a helper that starts counting again: three user turns, the third answered, the first two unchanged.

GATE G: Gemma is fast, and measured under her own name (push, no run)

* G1 A refused warm read says why. The warm read's code (`busy-generating`, `prime-busy`, `busy`, `not-ready`, `prime-interrupted`, `prime-unsupported` and the rest) is kept in the turn's `warmRead.code` and the export.
* G2 Her kept start works at her prompt's size. The load's prefix-cache probe reads the seat's real stable start (her system message and tools), not 2,048 tokens, and a model whose own start cannot be kept reports `prefixCache` off with the numbers in its reason, so the selector's "loaded without" line shows. Then, by his "Local status" block or, without it, by the code G1 records at the stop:
   * if her cache's peak is at its ceiling and little stays resident: her ceiling is too small for one snapshot of her prompt. Set Gemma's `prefixCacheMaxGiB` from the measured GiB a thousand tokens, to hold her pinned start and one 4,000-token conversation, at most 2.0. Qwen's stays 1.0.
   * if the refusals are the busy kind: a warm read refused as busy is asked again once when the worker goes idle (one waiting read, the newest), and is not dropped.
   * Bar on his Mac: Gemma's second turn in a conversation reuses more than 2,500 tokens and reads its prompt in under 3 s.
* G3 `--model` reaches the step. `kit.mjs` `produceReceipt` and `runStage` take `localModel` and hand it to the step. Every local-seat measure's result names the profile it measured (`modelProfile` and its key: `replay-qwen`, its wordings, sampling and cache steps). A step asked for one model that finds another seated loads the one asked for (as `withSeatQwen` does) or refuses with a code; it never measures the other silently. Gemma's `measure.sampling` gains temperature 0 (five settings).
* G4 Loading says so where he looks [Ty, 12-18]. In the composer's "Mic off · Resting", the word "Resting" is replaced by the loading text while a local model loads, in the same style: "Mic off · Loading Gemma 4 E4B" (the profile's label), back to "Resting" when she is ready, "Gemma 4 E4B did not load" with the reason in its title when she does not (`src/components/tai/TaiConversation.tsx:133` `POSTURE_COPY`, `sessionPresentation.ts:3`). The composer's status line keeps its own text.
* G5 Top-K reads one way. One control that reads "Off" or its number, never a switch reading On beside a value reading Off. Under the three sampling controls, one plain line each: Temperature (how adventurous her wording is), Top-P (only the likeliest words that together make up this share are considered), Top-K (only this many of the likeliest words are considered).
* Tests: a refused warm read's code is in the record. A stand-in worker whose cache holds 2,048 tokens and not 3,500 reports the kept start off with its reason. `probe.mjs` run with `--model` on a stand-in launcher measures that profile with its own settings list, and the receipt names it; with another model seated it does not measure that one. The posture word reads the loading text while the model part warms and "Resting" after.

GATE H: Notes, every brain's cure, and Music (Swift, LocAI Senses; push, no run)

* H1 The place walk decides, not a quick look. "no-document" is said only when the walk that finds places to type has finished, not cut short, and found no text area; a walk cut short is `walk-out-of-time` with its numbers. The walk goes level by level from the front window, so a long list does not use up the budget before the note's text is reached. Its numbers (seen, cut short, ms) are in the turn's `hands`. H6's early end of the wait uses the same finding, read at most twice a second.
* H2 A note that is showing takes her typing with nothing clicked, as the Notes-like page does: one place found, the cursor put there, the line typed and read back. `hands-native-notes` passes. Its 242 s: say what it waited on and bound it at 60 s.
* H3 Every brain gets the cure round. The private cloud (`deepSeat.ts:678`) and the paid brain (`:411`) are handed the turn's tools for the round as the local seat is (`:383`). Each seat's stand-in proves it.
* H4 A play that lands paused is played. In `MediaModule.swift`'s wait, when the player is paused or stopped on the wanted track, `play` is sent again, at most once a second, to the end of the bound. The play's numbers gain how many times it was sent.
* Announce it: the top of `RESUME.md` says LocAI Voice and LocAI Senses were rebuilt and macOS may ask Ty to allow LocAI Senses again, with the exact clicks.
* Tests: a stand-in window with 600 list rows before one text area is typed into; one with no text area says `no-document` after a whole walk; a walk cut short says `walk-out-of-time`. A `no-document` refusal gives the private cloud's and the paid brain's stand-ins the round. A stand-in Music that takes the track and stays paused until a second play plays on the first ask.

GATE N: she says what she did in her own words (push, no run)
Exactly as `SESSION_6.md` writes Gate N (N1 to N6 and its tests), from "Continue here" in `GATE_S6.md` (`runMacSteps` then `sayMacSteps` is where her sentence is asked for and checked).
GATE Q: the seat's four misses, and the word matches (push, no run)
As `SESSION_5.md` writes Q1, Q1b and Q2 (the word matches are at `src/utils/tai/qwenConductor.ts:46-47`, `:51` and `:141`). Add to the made-up sentences of the command sets: a bare "Resume." after a play that did not start, and a sum asked as a question ("What is the square root of 144."), which must name no play.
GATE A: Gemma hears a clip, measured only (the session's last code push: this one runs the checks)
Ty, 12-18: Gemma's audio input comes into v6.8.8.9. This gate measures it; a conversation does not use it yet.

* A1 The profile says who hears. `scripts/local-models.json` gains `audio` (Gemma true, Qwen false). The worker proves it at load with a one-second made-up clip and reports `features.audio`.
* A2 One clip on the current turn. The worker's request takes one optional clip (16 kHz mono, at most 30 s) beside the turn's text, as it takes one picture, rendered with `num_audios=1` (today every render passes `num_audios=0`, `scripts/locai-qwen-worker.py:957`). A profile without audio refuses it (`audio-unsupported`). Nothing in a conversation sends one in this session.
* A3 The measure. A new step `gemma-audio` in stage `replay-1`, run with `--only gemma-audio --model gemma4-e4b`: recordings made on his Mac at run time with macOS's own `say` and `afconvert` from made-up sentences and twenty made-up names, kept in the probe's temp folder and removed at its end. It reports: seconds to her first word with a 5, 15 and 30 s clip against the same words as text; MLX peak with a clip; cached prompt tokens on a second turn with and without a clip; made-up names she gets right of twenty from the sound alone; the same sentence as a statement and as a question, told apart of ten. About 10 minutes, 0 private-cloud calls, $0. Numbers only.
* Tests: a stand-in worker takes a clip for a profile with `audio` and refuses one without; the step's list entry and its receipt shape; no conversation request carries a clip.

STOP: for Ty, once the run is green
`RESUME.md` in plain words with exact clicks; every step states minutes, private-cloud calls and dollars. The first step is "close the CI VM" and the last "open the VM again". Two parts he can run apart; say the real minutes.
Part 1, Gemma and her voice (about 35 minutes; 0 private-cloud calls; $0):

1. Close the VM. Pull, restart, allow LocAI Senses if macOS asks. Watch the composer read "Mic off · Loading …" and then "Resting".
2. `npm run probe -- --stage replay-1 --only replay-qwen --only-list sampling-30 --model gemma4-e4b --sha $(git rev-parse HEAD)` (her five settings, about 12 minutes; the receipt names her).
3. Deep brain on Gemma 4 E4B (TIA › Companion › side rail › Brains › Deep brain): a spoken conversation of five turns. Export it.
4. `npm run probe -- --stage replay-1 --only gemma-audio --model gemma4-e4b --sha $(git rev-parse HEAD)`.

Part 2, her hands and her commands (about 40 minutes; under 15 private-cloud calls; $0): 5. `npm run probe -- --stage hands-front --sha $(git rev-parse HEAD)`. 6. With a note showing in Notes and nothing clicked: "Type milk and eggs in notes." on the private cloud and on a local model. Quit Music: "Play" something in his library, then "Pause." and "Resume." Listen to how she says each. Export. 7. Two events and two reminders, one with a time in words. Listen to how she says each. Delete them. 8. The on-device read, both sets (`replay-commands`, `replay-commands-held`). 9. The Conversation replay with the default local model, tools on, silent; then the read-back. 10. `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)`. 11. The documents card: attach a made-up file with "+", ask for one line shortened, "Choose a folder", open the copy. 12. Open the VM again.
AFTER THE STOP, by the numbers (whichever builder holds the build when his receipt arrives; never guessed)

* Gemma's default sampling is the setting with the most right of 30 under W1 with no action he did not ask for and no false claim; a tie goes to the lower temperature. Written to her profile.
* The default local profile is the model with the higher score of 30 under W1; a tie keeps Qwen. A model's tools go on by default only at 27 of 30 or better with no action he did not ask for and no false claim.

NOT IN THIS SESSION

* The paid brain as her teacher, for the local seat (session 8).
* Gemma hearing him in a conversation: the clip from LocAI Voice, its pill, when it is sent (session 8, by Gate A's numbers).
* The settings redesign with the calmer-TIA list, and every brain in Today, Activity and the Check-up (session 9, from the planner's mock-up, approved by Ty first).
* The version, the full manifest, the grid, the merge (the close).
* Weight training: v6.8.8.10 or later [Ty, 12-18].
* Tools for the realtime brains, the providers' own computer use, the Gallery's Timeline and Randomize, the readout drawer, the Welcome layout, the inbox, the desktop bridge, a kept sign-in in her browser (v6.8.8.10).

[Pasted under the kickoff: a screenshot of Ty's Mac, `curl -s -H 'x-locai-client: locai-app' http://127.0.0.1:8890/tai/local/status`, with model gemma4-e4b. Its numbers are copied into GATE_S7.md under "Local status".]
