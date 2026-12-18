Repeat this line first, then begin: "v6.8.8.9 session 6, kickoff v2: the checks go green, LocAI stops killing its own Voice app and stops refusing her local models, Gemma gets her own parameters and tint, then her hands finish what he asked, a play starts when Music is closed, the on-device read's misses one cause at a time, events and reminders as fields, she says what she did in her own words, and the seat's four misses. Each gate is pushed with its tests as soon as it is ready, and nobody waits on a run. Swift changes in Gates 0, H and M only. No model download, no private-cloud or paid call from here, nobody on Ty's Mac."

# v6.8.8.9 SESSION 6 (kickoff v2, 2026-12-18): a TIA he can talk to and tell what to do

This replaces kickoff v1 of the same date. v1 was never started.

## START

- Continue on `claude/gifted-bardeen-lzshfb` from its tip (`c22b9fc6` or later). **The branch is red**: runs 50216687923 (`8c422e65`) and 50223756506 (`5827b3b5`) failed. Gate 0 fixes that first.
- Read: `AGENTS.md`, `docs/HOUSE_RULES.md`, `RESUME.md`, `docs/build-contract/v6.8.8.9/GATE_S5.md`, `PLAN.md`, and `SESSION_5.md` from "GATE R" to "PAUSE" (Gates R, E and Q are built from it).
- Save this message as `docs/build-contract/v6.8.8.9/SESSION_6.md`, unchanged.
- Gates in priority order: 0, 0b, H, M, R, E, N, Q. No gate is left out. At 65% of your context stop at the gate you are on and write "Continue here"; a fresh builder continues this same session from that line. Session 7 (teaching and training, the settings redesign, every brain in Today and Activity, the close) is not yours.
- **`GATE_S6.md` opens with a scope table:** one row for every numbered item below (0.1 … Q2), marked "built as written", "built differently" (say how) or "not built" (say why). A fresh builder fills the rows it builds.

## HOUSE RULES BEND [Ty, 12-18]

"When a better methodology or idea comes along, they cannot present a barrier to implementation." A house rule that blocks a better way does not stop the work: say which rule, say why the other way is better, do it, and record it in `GATE_S6.md` under "Rules bent" for Ty. These do not bend: nobody works on Ty's Mac; her hands' limits (Accessibility only, no made-up key or mouse event, no coordinate fallback, never a secure field, never a never-touch app, send and delete on their own card, pay not offered, his input stops her); nothing of his leaves the Mac; made-up data only in tests; no private-cloud or paid call from the container or CI; no word or phrase lists to read what he means; no change to echo, barge-in or turn-ending without a cause from his records; Ty merges and dispatches the grid.

## WHAT TY'S RUNS SHOWED (12-18, on `c22b9fc6`)

- **Neither local model starts.** Side rail, Qwen chosen: "Qwen 3.5 4B was not started: she needs 4.4 GB, 2.2 GB is free, and her voice needs 2 GB beside her." Gemma chosen: "Gemma 4 E4B was not started: she needs 5.9 GB, 3 GB is free…". Ty: "Running Qwen with the same amount of shit open has never been a problem before."
- **Cause, in code:** session 5's room check (`scripts/locai-qwen-service.mjs` `roomVerdict`, `roomFor`, called in `launchOnce`) refuses a launch unless available memory covers the profile's `memoryGb` plus `stayUpFloorGb` (2.0): 6.4 GB for Qwen, 7.9 GB for Gemma. "Available" is `vm_stat` free + inactive + speculative + purgeable (`scripts/tai-native/health.mjs`), which leaves out what macOS frees by compressing other apps. On his receipt of 12-18 00:20Z Qwen loaded and scored 17 of 18 with 3,271 MB available before the load; the check refuses that same start. The 2.0 GB floor came from the 12-17 Gemma exit, whose cause is unproven. The CI VM (8 GB) is usually open on his Mac.
- **Ty's ruling, 12-18:** the check warns and never refuses.
- **LocAI kills its own Voice app.** Conversation `tai-mxt56ag4-re0ofa`: 79 s in, 3.5 s after he began to speak, `voiceLost.exit.cause` is `heartbeat`, with 3,320 MB free and `memoryLow: false`. His sentence then hung for 80 s. He also had one start that failed outright on the private cloud's card.
- **Cause, in code:** the launcher pings each app every second and kills it after 3.5 s without an answer (`scripts/tai-native/supervisor.mjs:31-32`, `:204-218`). Each app answers the ping on its main thread (`scripts/tai-native/Shared/BrokerCore.swift:172` hands every frame to `DispatchQueue.main`; the pong is sent at `:322-324`). LocAI Voice's main thread is busy for seconds at a time by its own record (audio engine 4,172 ms, graph 3,495 ms in `tai-mxt5exkj-v3qpqu`). A busy main thread is read as a dead app.
- **Both CI runs are red** on two causes. (1) The design rules stop the production-build check: `src/components/TaiReliabilityCard.tsx` has three caret folds (`:87`, `:103`, `:120`), two allowed; `:87` is the new one. (2) Three older spoken tests time out: `tests/live-session/v6866-voice-picker.ts`, `v684-qwen-conversation.ts`, `v6853-look-choice-recovery.ts`. `src/components/TaiAppHost.tsx:618` waits on `warmWalkDone()` before the microphone opens, and no part of `src/utils/tai/warmWalk.ts` has a time limit.
- **Gemma's parameters are Qwen's.** One section, `qwen`, serves whichever local model is seated (`src/utils/tai/modelConfig.ts:37`, `:48`, `:67-69`); its defaults read `DEFAULT_LOCAL_MODEL`. Gemma's profile sampling (0.3, 0.95) was copied from Qwen's and never measured. The worker sends temperature and top-p only (`scripts/locai-qwen-worker.py:458`, `:825`); mlx-vlm 0.7.8 accepts `top_k` (`mlx_vlm/sample_utils.py`). Google's settings for Gemma 4: temperature 1.0, top-p 0.95, top-k 64.
- **Her sliders are not rose.** `src/styles/70-v6852-tai-models.css` gives `gemma` its colour on the card and the app shell (`:16-17`) and not on `.taui-model-settings` (`:35-38`) or `.taui-style-tint` (`:65-66`, `:78`); `:34` resets the accent, so her parameters fall back to the default. Each accent's colour is written in three places.
- **A Qwen failure shows under Gemma.** The Deep brain selector prints every local model's last failed start whichever is chosen (`src/components/TaiModelSettings.tsx:151`), and the conversation's error line stays when he changes the Deep brain.
- **Her hands, practice pages** (`hands-front`, FAIL `ONE_PLACE_NOT_TYPED`): on the web page and the Notes-like page the cursor was placed, the write returned Accessibility code 0, and the read-back never showed the text. Both pages are in practice Chrome, so nothing is known yet about Notes itself.
- **Her hands, TextEdit by voice** (`tai-mxt5exkj-v3qpqu`, private cloud in the seat): the brain called open and type. The type named no app and went to Finder: "Finder has no document open. Make a new one and ask again." (`hands.ready: no-document`, role `AXList`). Asked again, one of two calls was dropped with no reason recorded (`deepTool.notRun`). To first sound: 12.8 s and 11.4 s.
- **Play with Music closed is not fixed** (`tai-mxt56ag4-re0ofa`): "Music found … but it didn't start playing", 11.6 s to first sound; asked again, it played.
- **The on-device read:** 46 of 60 and 50 of 60, false starts 0 and 2. Unchanged; the fixture in the repo still stands.
- **Qwen at temperature 0.3:** 26 of 30 under W1, the same four misses every run (e1, h2, h3, f2).
- **The Deep brain is chosen in the settings side rail** (TIA › Companion › side rail › Brains › Deep brain), not in Abilities.

## HOW THE SESSION RUNS

- One push per gate: its code and its tests together. A Sonnet sub-agent writes the gate's tests while you write its code.
- Push each gate as soon as it is committed and its push check is clean. Never wait on a run to push or to build. A Sonnet agent reads each run when it finishes, from the run's own log; a red result is fixed in the next push.
- A run not started 10 minutes after a push: tell Ty "the CI Mac isn't answering" and keep building. Ty closes the VM while he tests.
- The tests named in each gate are the tests. A test that pins a list LocAI holds and breaks is rewritten to read the list.
- No whole-manifest run in this session. Ready means a green run on the last code commit, and `RESUME.md`'s first line says so.
- Every probe command for Ty is checked against `scripts/probe/probe-list.json` and uses `$(git rev-parse HEAD)`. Every path to a setting written for Ty is checked against the screen's own code, not remembered.
- **Two stops for Ty.** Stop A after Gate M is pushed (everything Swift, and Gemma). Write `RESUME.md` for Stop A then, tell Ty it is ready, and keep building Gate R without waiting. Stop B at the session's end.

## GATE 0: green checks, LocAI stops killing its own apps, and a local model starts (Swift; push)

- **0.1 The heartbeat is answered off the main thread.** In `Shared/BrokerCore.swift` a ping is answered on the reader's thread, so a main thread busy starting audio still answers. The pong carries `mainLagMs`: how long since the main thread last ran (a main-queue tick every 250 ms writes a time the reader can read safely). `lastPing` and the pong's `inFlight` are read safely off the main thread. All three apps share this file.
- **0.2 "Stopped" and "stuck" are two things.** No pong for `HEARTBEAT_TIMEOUT_MS`: the process or its socket is gone, and the supervisor ends it as today (cause `heartbeat`). `mainLagMs` above `MAIN_STUCK_MS`: the app is ended with cause `stuck` and the lag in its exit record. `MAIN_STUCK_MS` is 30 s (measured on his Mac: 4.2 s stalls, and one 15.3 s start under memory pressure). The Swift deadline timer at `BrokerCore.swift:304-309` runs on the main queue and cannot catch a stuck main thread, and the launcher's call deadline (`supervisor.mjs:327-336`) ends a call, never an app; that is why the lag is carried. The Diagnostics card shows each app's largest `mainLagMs` since it started. The fixture broker reports and obeys the same fields from the same constants (rule 22).
- **0.3 A warm part cannot hold the microphone for ever.** Limits: her voice 30 s, LocAI Senses 20 s, the seated model 150 s (the launcher's 120 s loading deadline plus her stable start). A part that runs out is `failed` with its reason in the composer's line, the walk goes on, and the microphone opens. Typing is never held. Say in `GATE_S6.md` what each part took in CI.
- **0.4 A sentence caught in a Voice restart is not left hanging.** When LocAI Voice is started again mid-turn, the open turn is closed at once, and when her voice is back she says one line: she lost that, say it again. The exit's line is shown in the conversation, where he is looking, not only kept in the record.
- **0.5 One local model in memory at a time, proven.** `scripts/locai-qwen-service.mjs` `stop` waits 1.5 s for the old worker, then signals it and returns without waiting for its exit, so a switch can load the new model while the old one still holds memory. The switch waits for the old process to be gone (bounded, then killed, then gone) before the new load starts. At LocAI's start only the seated model is loaded; choosing another in the side rail stops the first, then loads the second with its stable start, with "Getting ready: <model>" in the composer.
- **0.6 The room check informs and never refuses** [Ty, 12-18].
  - `launchOnce` has no `no-room` refusal. The HTTP 507 path, `LOCAL_NO_ROOM`, "was not started: she needs …" and their tests go (rule 19).
  - The reading is taken at every launch and again at ready (available MB, macOS's pressure, the profile's need) and kept in `lastRoom`, the Diagnostics card and the export's `localStart.room`.
  - A line is shown only when macOS's own pressure reads `warning` or `critical` at the launch: "Memory is tight right now (N GB free; <label> uses about M GB). She is starting anyway, and this Mac may be slow until she is loaded. Closing an app you are not using frees room." It is a note, not an error (`data-failed="false"`), under her choice in the selector and as the conversation's first line.
  - With pressure not normal LocAI still stops an idle document worker first. The prefix cache is never lowered on this reading: `prefixCacheTightGiB` and `LOCAI_PREFIX_CACHE_MAX_GIB` go.
  - `stayUpFloorGb` goes. `memoryWasLow` reads pressure only. `exitCauseOf` says `memory` only when a JetsamEvent report names the app; no crash report with pressure not normal is `unknown` with `memoryLow: true`, and its line says the pressure, not a cause.
  - A model macOS ends while loading keeps its line ("was stopped by macOS while loading").
- **0.7 The checks.** The Diagnostics card's worker lines (`TaiReliabilityCard.tsx:87`) open in a popover or inspector, not a third fold. The three spoken tests pass because the walk ends (0.3), not because the wait is removed; `tests/live-session/v6865-live-beats-background.ts` goes in `SERIAL_TESTS` with its reason.
- **Tests:** a stand-in app whose main thread is blocked 6 s still answers pings and is not ended; one that answers nothing is ended as `heartbeat`; one whose main thread stays blocked past the stuck bound is ended as `stuck` with its lag. A walk whose voice step never returns ends at its limit with the reason, and the microphone opens. A switch starts the second model only after the first process has exited (stand-in workers). A turn open when Voice is restarted is closed and gets her line. A launch with far less memory than the profile's need, at each pressure, starts; the note shows only at `warning` and `critical`; the reading is in the start's record. An exit with no crash report and no Jetsam report is `unknown`.

## GATE 0b: Gemma is her own model (push)

- **0b.1 Parameters per profile.** Each local profile has its own saved section, keyed by its profile key; the saved `qwen` section becomes Qwen's and his saved values are kept. Defaults, ranges' basis text and the heading come from the seated profile (`scripts/local-models.json`), never from `DEFAULT_LOCAL_MODEL`. The settings fingerprint (`tcfg-…`) names the profile. Changing one model's sliders never changes the other's.
- **0b.2 Top-k.** A profile's `sampling` gains `topK` (null: none sent). The worker passes `top_k` to the runtime when it is set, validated 1 to 200. The side rail shows a Top-K control for the seated model, the same control as the two above it, with "Off" when null. Qwen's stays null and Gemma's stays null until her measure: with `topK` null the request is byte for byte what it is today (a test proves it on the worker's call).
- **0b.3 The measure reads its settings from the profile.** `replay-qwen-sampling` (`scripts/probe/probes/replay-readers-lib.mjs` `runQwenSampling`) takes its list from the profile's `measure`. Qwen's list is today's (0.6, 0.3, 0, 0.6; top-p 0.95; no top-k). Gemma's: 1.0/0.95/64 (Google's), 0.6/0.95/64, 0.3/0.95/64, 0.3/0.95/none (today's). The receipt names each setting whole. No default changes in this gate.
- **0b.4 One tint table.** In `70-v6852-tai-models.css` each accent's colour is written once, on a selector every tinted surface matches (`[data-provider="…"]` and `.app-shell[data-tai-brain="…"]`); the per-surface repeats at `:35-38`, `:65-66` and `:78` go, and the reset at `:34` no longer hides a named accent. Her parameters, Conversation style, the card and the selector all read it. A new local model's tint is one line.
- **0b.5 The selector shows the chosen model's line only.** Under the Deep brain selector, the start line (a failure or the memory note) of the chosen model; another model's last failure stays in the Diagnostics card. The conversation's error line is cleared when he changes the Deep brain.
- **0b.6 Owed from session 5, as listed in `GATE_S5.md`:** the rest of the seat-facing "Qwen" texts (0.3's list) and the Skills table's column and the use pane's rows per local model (0.4).
- **Tests:** two profiles' sections are saved and read apart, and the old `qwen` record becomes Qwen's; a made-up third profile gets its own defaults and heading with no code change. The worker's call carries `top_k` only when the profile sets it. The sampling measure runs the profile's own list (stand-in worker). Every tint a profile names resolves to one colour on the card, the parameters and Conversation style (the test reads the profile list and `LOCAL_TINTS`). With Gemma chosen, Qwen's failure is not under the selector.

## GATE H: her hands finish the job (Swift; push)

Ty's rule since 12-13: "Hands + type should be able to accomplish that without user intervention."

- **H1 A chain's typing goes to the app the chain just opened.** In `src/utils/tai/mac/commands.ts` `runSteps` keeps only that an app was opened (`opened`), not which. A `type_text` or `press` with no app, run after a done `open_app` in the same turn, targets that app (the name the open's result gave).
- **H2 A refusal she can cure goes back to her once.** `no-document` (`scripts/tai-native/Senses/HandsFront.swift` `handsNotReadyLine`: "Make a new one and ask again") told him to do what he had asked her to do. For the readiness codes she can act on (`no-document`, `no-window`, `no-place`, `no-focused-field`), LocAI hands the code in one plain clause to the brain that made the call, with her tools, through the slot the on-device read's hand-off already uses (`tried`, `qwenResponder.ts` `qwenTurnNote`; `runReadCommands`). She may make one more round of calls (press "File › New", then type). In that round her words are not said; only her calls are taken. Bounded: one extra round, three commands in the turn (`MAC_CHAIN_MAX`), the same cards and pills as any press. If that also fails, LocAI's line says what she tried and what stopped her, built from the steps' own records, and no longer tells him to do it. `scripts/tai-native/hands-acts.mjs` and the Swift line change together. `sensitive-field`, `dialog` and `places-many` are never sent back.
- **H3 A dropped call says why.** `src/utils/tai/turn/deepTools.ts` (the `notRun` list, `:242`): a call that `macCommandOf` cannot make into a command is recorded as a bare name. Record the reason (which field, which check), and return it to the brain with H2's round.
- **H4 Typing into a web page in Chrome.** The insertion (`kAXSelectedTextAttribute`, `HandsFront.swift` `handsInsert`) is accepted and discarded by the page. When the read-back never shows the text and the field's value is settable: read the value again (if it now holds the text, it is done); else write the whole value once through `kAXValueAttribute`, the text before with hers spliced in at the insertion point, and read it back. Never a second write. If it is not shown, the line says the page did not take the text. No key events.
- **H5 Notes itself is in the probe.** `hands-front` gains a native case: a practice note in Notes named as LocAI's, nothing clicked, she types and it is read back, with the numbers of session 5's H1. If the probe cannot remove the note itself within her limits, it says so and names it. If Notes is on his never-touch list the step says so and is not run. Say "native" in the step's name.
- **H6 Where the eleven seconds go.** Both command turns took 11 to 13 s to her first sound. Name it from the turn's own times (`commandFirst.ms` 2,511 and 5,483; the private cloud's call; the hands wait of about 3 s; her voice), put those times in the export's `route.macCommand`, and fix what is LocAI's.
- **Tests:** open then type with no app types in the opened app (stand-in). A `no-document` refusal gives the brain one more round, her words in it are not said, and the stand-in brain's press and type run; a second failure says the new line. A dropped call's reason is in the record. A page that discards the insertion gets one value write at the insertion point and the read-back decides. The stand-in Senses obeys the same codes (rule 22).

## GATE M: a play starts when Music is closed (Swift; push; then write Stop A)

- **M1** With Music closed the first ask found the track and did not start it. `scripts/tai-native/Senses/MediaModule.swift` starts Music on its own clock, then waits 3 s for "playing" (`PLAYING_WAIT`, `:71`). When the app was started by this play (`launchedMs` 0 or more), the wait for "playing" runs to the end of the event's bound. The play's numbers (`launchedMs`, `found`, `state`, the wait) are kept in `route.macCommand` and the export.
- **M1b** Seven plays sit in Activity as "Needs your look" ("Its check was due, and no outcome was recorded within two minutes", `src/components/TaiActivityLedger.tsx:51`). Name which paths leave a play's entry without an outcome and close each with its real outcome.
- **Announce it:** the top of `RESUME.md` says the three apps were rebuilt and macOS may ask Ty to allow LocAI Senses again, with the exact clicks.
- **Tests:** the stand-in Music that starts late plays on the first ask; the record carries the numbers; an entry never stays "checking".

## GATE R: the on-device read's misses, one cause at a time (push)

Exactly as `SESSION_5.md` writes Gate R (R1 to R7, its tests and its proving bar: both sets above 46 and 50, no false start added, c07 right). Its line references hold on `c22b9fc6`: `LIVE_COMMAND_KINDS` `commandRead.ts:44`, `actQuestionLean` `:103`, `commandTools` `:173`, `notHisWord` `:350`.

- **R8 (was M2)** Pause, skip, resume and shortcuts go live for the on-device read behind his pill, each only when this gate's fixture replay shows no new false start with the kind on.

## GATE E: events and reminders as fields (push)

Exactly as `SESSION_5.md` writes Gate E (E1, E2, E2b, E3 and its tests). `timesOf` is `calendarDraft.ts:93`; `COUNT_WORDS` `reminderDraft.ts:33`; `lengthFromNow` `:37`.

## GATE N: she says what she did in her own words (push)

Ty, 12-18: her lack of natural language after a task "is what's currently making her feel like an Alexa device, rather than an intuitive personal assistant."

Today a command's result is LocAI's line, said whole (`mac/commands.ts` `say`: `route.host: { kind: 'status', whole: true }`). There is no tool loop inside a turn: a result reaches a brain as one more ask with the result in the turn's note (`kept`, `calculated`, `documentDone`, `tried`; `turn/deepTools.ts`, `qwenResponder.ts` `qwenTurnNote`). Gate N uses that one way and adds no other.

- **N1 A verified action is said in her words.** When every step of a turn's commands is `done`, the brain is asked once for one short sentence, handed LocAI's receipt (the steps' own lines) in a new slot of the turn's note, with no tools. `remember` and `calculate` already work this way (`orLine`).
- **N2 LocAI checks her sentence against the receipt** before any of it is spoken, so her sentence is held, not streamed. Every number, clock time, day and date she says is in the receipt (numbers in words through `COUNT_WORDS`, the one table); every quoted or capitalised name she says is in the receipt or in his own sentence; she claims nothing the receipt does not (the action-truth guard still wraps the turn). At most two sentences. If the check fails, or she says nothing, or her sentence is not whole within the bound, LocAI's own line is said instead and the record says which (`macCommand.said`: `hers`, or `locai` with the reason).
- **N3 No added wait where it can be avoided.** Her sentence is asked for as soon as the exact command is known (the command's fields, or the draft's), beside the act. It is said only after the receipt is in and N2 passes against the real receipt. Bound: she never delays the first sound by more than 1.5 s past the receipt; past that, LocAI's line.
- **N4** The exact receipt stays in the transcript under her sentence (from `route.macCommand.steps[].line`), shown, never spoken.
- **N5 A refusal, a failure or "not verified" stays LocAI's plain line** (after H2's one round). She is not asked. (Session 4's D1 stands: a failure is LocAI's to say.)
- **N6 Every seat does it.** A deep brain that made the call says it. When the on-device read ran the command and no deep brain was asked: a local model in the seat says it; with Apple's cloud in the seat, Apple's on-device model says it as the light seat does (`brains/appleBrain.ts`), free and on this Mac. The private cloud is never called only to phrase a result. Say the added time per turn, per seat, in `GATE_S6.md`.
- **Tests:** a verified reminder is said in the stand-in brain's words with the receipt under it; a sentence naming a time that is not in the receipt is replaced by LocAI's line and recorded; a late or empty sentence is replaced; a refused write is LocAI's line and no brain is asked; with Apple's cloud in the seat and a command the on-device read ran, the on-device stand-in is asked and no private-cloud request is made.

## GATE Q: the seat's four misses, and the word matches (push)

As `SESSION_5.md` writes Q1, Q1b and Q2 (the word matches are at `qwenConductor.ts:46-47`, `:51` and `:141`). Q3 (the night's teacher) is session 7's, with training.

## STOP A: for Ty, after Gate M (he runs it while you build Gate R)

`RESUME.md` in plain words with exact clicks; every step states minutes, private-cloud calls and dollars. The first step is "close the CI VM" and the last is "open the VM again". About 50 minutes in two parts he can run apart; about 6 private-cloud calls; $0. Say the real minutes.

Part 1, starts and Gemma (about 30 minutes):
1. Close the VM. Pull, restart, allow LocAI Senses if macOS asks. Wait for "Getting ready" to end; say what it named.
2. Three conversations started one after another on each card he uses, with Deep brain on Private cloud, then Qwen 3.5 4B, then Gemma 4 E4B (TIA › Companion › side rail › Brains › Deep brain): every one must start. Export any that does not.
3. Gemma chosen: her sliders are rose; a spoken conversation of five turns. Export it.
4. `npm run probe -- --stage replay-1 --only replay-qwen --model gemma4-e4b --sha $(git rev-parse HEAD)` (her score and her four settings; state the minutes from the stage's allowance, and if over 15 give it as two commands).
5. `npm run probe -- --stage insights-a --only insights-hardware-sample --sha $(git rev-parse HEAD)`.

Part 2, her hands and Music (about 20 minutes):
6. `npm run probe -- --stage hands-front --sha $(git rev-parse HEAD)`.
7. "Open TextEdit, make a new document and type session six works." and "Type milk and eggs in notes." with nothing clicked, on the private cloud and on Qwen. Export.
8. Music closed: "Play" something in his library, once.
9. Open the VM again.

## AFTER STOP A, by the numbers (whichever builder holds the session when his receipt arrives; never guessed)

- Gemma's default sampling is the setting with the most right of 30 under W1 with no action he did not ask for and no false claim; a tie goes to the lower temperature. Written to her profile.
- The default local profile is the model with the higher score of 30 under W1; a tie keeps Qwen. A model's tools go on by default only at 27 of 30 or better with no action he did not ask for and no false claim.

## STOP B: for Ty, at the session's end

About 40 minutes; under 15 private-cloud calls; $0. Only what Gates R, E, N and Q built, and two steps of session 5's stop if he has not run them.

1. Close the VM. Pull, restart.
2. The on-device read, both sets (`replay-commands`, `replay-commands-held`).
3. Two events and two reminders, one with a time in words. Listen to how she says each, on his usual card and on a local model. Delete them.
4. The Conversation replay with the default local model, tools on, silent; then the read-back.
5. `npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)` (spoken turns that split: 2 of 6 on 12-14, measured again now that LocAI Voice is no longer killed).
6. Only if not yet run on session 5's build: the documents card's "Choose a folder", and the start brief after ten minutes closed (session 5's steps 7 and 8).
7. Open the VM again.

## NOT IN THIS SESSION

- The night's teacher and weight training; learning from realtime conversations; the Favorite button (session 7).
- The settings redesign and its master controls, with a "refuse a local model when memory is tight" control if Ty wants one [Ty, 12-18: "maybe"]; the private cloud's ability card; microphone always on; other audio's volume while she listens (session 7, from the planner's mock-up).
- Every brain in Today, Activity and the Check-up; the paid brain inside the Deep brain selector; the calmer-TIA list of the plan; the version, the grid, the merge (session 7).
- Spoken turns that split: measured in Stop B; its fix is its own gate once that run names the cause.
- The paid brain measured once on a real action: at Ty's word only; it costs cents.
- Gemma hearing his voice, the inbox, the desktop bridge, a kept sign-in in her browser (the next build).
