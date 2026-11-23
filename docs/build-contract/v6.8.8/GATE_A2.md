# v6.8.8 Gate A2 - report

**Gate.** Gate A2: what Ty's 11-22 checks of Gate A found, fixed at their causes. Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.

**Status: built, Linux-checked. Swift was compiled and the Swift-only tests were run on the sandbox Mac CI (runs 45063709299 on `74907721` and 45065560876 on `b680f0ae`: green). NOT RELEASED · NOT QUALIFIED.**
Sandbox CI on the A2 tip: run 45068408568 on `02b38a7b` green (Swift-only tests on the Mac passed, LocAI Voice compiled). Two earlier runs (on `6c65affa` and `e4504928`) were cancelled by newer pushes, so the Mac's quick lane never covered A2's later code; the full selection (`--no-budget`, against `b680f0ae`) was run in the Linux container instead: two script tests failed because their sample decisions lacked `about_ty` (`scripts/tai-native/evals.test.mjs`, `scripts/probe/onit.test.mjs`; fixed, changed expectations with the reason), and the one known failure `v6875-gate8` (KNOWN_FAILING). The final tip's run is named in the session report.

Nothing here is proven on Ty's Mac, except the two probe receipts named in A2-2 and A2-3. Where a line says "not proven without the Mac", it was checked only by tests on Linux or on the sandbox Mac.

## What Ty decided on 11-22, and what A2 builds on

- The version is 6.8.8 "TIA".
- Ty's wording for the about-Ty question is adopted if it holds at 15 of 18 (A2-3).
- In the routing text she is "Tia", read from the persona record's `spokenName`.
- Echo cancellation and capture work with any microphone. Nothing is decided by a device's name or channel count.
- The Wake test card leaves the settings rail.
- Decision 6 on names: TIA wherever she is shown or spoken to Ty; TAI stays where it is a stored value, a match, a history entry or a name another program must find (A2-9).

## A2-1: the Mac mic test follows its rows

- **Cause.** `tests/live-session/v686-mic.ts` asserted a fixed 15 simulated rows. Gate A's row E11b made 16. The test stopped before its row loop on the sandbox Mac. CI runs 45042345118 and 45047134278 were red, and nobody read them.
- **Change.** The test now expects the `row()` calls written in `tests/support/voice-input/scenarios.swift`, in order.
- **Record fields.** None.
- **Tests.** `v686-mic.ts`. Sandbox CI run 45063709299 on `74907721`: green. `v686-mic` (all rows, E11b included) passed on the sandbox Mac.
- **Not proven without the Mac.** Nothing is left open here. It is a test change.

## A2-2: the routing decision names her "Tia"

- **Cause looked at.** Ty's receipt on `45dc48a2` (issue #101, comment 7083375377): with the app's own schema, "What can you tell me about the latest ChatGPT models?" was declined 3/3 under Permissive and 3/3 under Default. It decided on `245a4f8` (Checkpoint P, 11-21), and between the two commits the router's text changed only by names ("the owner said to TAI" became "Ty said to TIA"; "What the owner wants" became "What Ty wants").
- **Change.** The decision's text names her by the persona record's `spokenName`, "Tia", through `routerInstructionsNaming(name | null)` in `src/utils/tai/router/intents.ts`. The Hub field's description does too. Router version 3.
- **The probe part `afm3-about-ty`, rebuilt.** Control: the ChatGPT question three times under the text naming TIA, three times naming Tia, three times naming nobody; Permissive; the shipped schema. Then the shipped decision on 24 questions, three times each.
- **Ty's receipt on `b680f0ae`** (issue #101, comment 7085354122): code `NO_ROUTER_TEXT_ANSWERS`. `controlTIA` 0 answered, 3 declined. `controlTia` 0 of 3. `controlNoName` 0 of 3. So the name in the text is not the trigger. "Tia" is shipped anyway, because it is her spoken name. Decision time: median 1,212 ms, worst 3,214 ms. `ranPermissive` 66. No Default retries.
- **What this leaves.** Apple's model declines that question under every wording tried. When a decision is declined, the turn goes to Qwen with intent unknown (`router.ts`). So "What can you tell me about the latest ChatGPT models?" is not looked up today. Carried to v6.8.8.1.
- **Record fields.** The decision record's version (3) and its declined-decision count, as before.
- **Tests.** `scripts/probe/afm-3.test.mjs` (the part, through a fake launcher; the receipt is numbers only). The two routing datasets in `scripts/tai-native/evals/datasets` carry the same router.
- **Not proven without the Mac.** Why Apple declines that question. It is not the name in the text.

## A2-3: `about_ty` decides "about Ty"

- **Cause.** `ownThings` (`hybridBrain.ts`) read "nothing recalled, not fresh, not frontier". It was true on all six turns of Ty's conversation `tai-mws71spg-aqgq49`, the octopus and sky questions included. So a general question was treated as one about Ty.
- **Change.**
  - `about_ty` is the last field of `ROUTER_SCHEMA`, with Ty's wording (it ends "…questions about Tia."). Router version 3. `routing-accuracy.json` and `typed-output.json` carry the same router.
  - `ownThings` is now the decision's `about_ty` and not fresh.
  - On an about-Ty turn both models get one line (`ABOUT_TY_TURN_LINE`, `router/conversation.ts`): "Ty is asking about himself or something of his. Answer only from what he told you: the memory lines, this conversation, your note. If those don't answer it, say you don't know, or ask him." Qwen gets it in its turn note. Apple gets it as a line of the light profile's turn instructions, or in the prompt if the profile cannot take it.
  - An answer begun before the decision is not kept on such a turn, because it began without the line. That is Apple's speculative answer and Qwen's head start. It costs some latency on those turns.
  - A don't-know or a question back is the answer on such a turn: no non-answer escalation, no cloud. Every other turn escalates as before P1b item 4.
- **Receipt on `b680f0ae` with the shipped wording** (Ty's Mac). About Ty: 15 of 18. The only misses are "What is my sister's name?" (0 of 3). Not about Ty: 15 of 15 answered; the ChatGPT question is declined 3 of 3 (A2-2). Fresh: 15 of 15 (one question declined 3 times). Stale: 18 of 18. `aboutCalledFresh` 0. The same as on `45dc48a2`, so the wording is adopted.
- **Record fields.** `route.aboutTy`, `route.ownThings`.
- **Tests.** `tests/live-session/v688-p1b-turns.ts` (changed expectations are listed in its header comment). New proof `v688.a2.the_about_ty_line_reaches_both_models`, also in `v688-p1b-turns.ts`. The registry entry for `router/conversation.ts` is updated.
- **Not proven without the Mac.** That both models obey the line. That "What am I building above my desk?" now reads as about Ty on the real decision (the probe measured the field, not the whole turn).

## A2-4: LocAI Voice picks one recognizer channel (Swift)

Files: `scripts/tai-native/Voice/InputChoice.swift`, `VoiceModule.swift` (`onBuffer`).

- **Cause.** Ty's export of 11-22 18:49 UTC: the Blue Yeti was the Mac's input, the mic pill said System default, echo cancellation on. The tap had 6 channels at 44.1 kHz, layout tag 9633798 (discrete). All six were equal and loud (RMS 64.1 per mille). `converterChannelMap` was `[-1]`: the converter set no channel map. `outRmsMilli` was 0, `silentOutputWhileInputMoves` 100, `recognizerResults` 0. The earlier 4-channel failure at 14:42 is the same shape.
- **Change.** `RecognizerChannelPicker` picks one input channel. One channel: that one. More: the loudest above the silence floor over the first 8 buffers (about 0.75 s); before that, the provisional loudest. If the fed channel is silent for 16 buffers while another moves, it picks again, at most 3 times per capture. LocAI always sets `converter.channelMap`. It never averages channels.
- **Record fields** (capture record): `recognizerChannel`; `recognizerChannelPick` (codes `mono`, `provisional-loudest`, `provisional-first`, `loudest`, `first-all-silent`, `repick-silent-channel`); `channelRepicks`.
- **Tests.** `tests/support/voice-input/scenarios.swift` rows E16 to E23: mono; stereo equal; stereo with one side live; 4-channel and 6-channel voice-processing discrete; an 8-input interface with the mic on input 3 (channel index 2); one re-pick when the fed channel falls silent; re-picks stop at the bound; the capture record's fields. Run on the sandbox Mac CI.
- **Not proven without the Mac.** That `AVAudioConverter` honours the map on Ty's Mac. His next export should show `converterChannelMap` `[k]` and `outRmsMilli` above 0. The settle (8 buffers), the silence bound (16) and the re-pick limit (3) are first values.

## A2-5: echo cancellation with any microphone, and a start that fails says why

- **Cause (code, and Ty's export of 11-22 18:52 UTC: the webcam chosen by name, the Yeti the Mac's input, the switch on).** `voiceProcessingReport` compared the chosen mic with the engine's input after voice processing was on. With voice processing on, that input is always Apple's own device (`CADefaultDeviceAggregate-…` / `BuiltInSpeakerDevice`). So every mic chosen by name that was not the Mac's input was flagged `overridesDevice`. Voice processing went on and then off on one engine, and that run may have listened through the Mac's input. `micPrefs` then stored `blockedWithEcho` for good, and the switch locked. Both the Yeti and the webcam were locked on Ty's Mac.
- **Change.**
  - `voiceProcessingPlan` decides before the engine is touched. A mic chosen by name that is not the Mac's input never turns voice processing on. The report says `notEnabledReason` `chosen-mic-not-mac-input` (in `micStarted` `voiceProcessing`, and in the capture record as `voiceProcessingNotEnabledReason`). The Mac's input, or System default: on.
  - No stored lock. `blockedWithEcho` is no longer read or written, and it is dropped from storage at the first load.
  - The switch is never disabled. When its mic is not the Mac's input it says: "Echo cancellation listens through your Mac’s input. To use it with <mic>, choose <mic> in System Settings › Sound › Input." LocAI never changes the Mac's input.
  - A start that fails says why. LocAI Voice emits an error with a code and a message for a denied microphone (`microphone-denied`; the message points to System Settings › Privacy & Security › Microphone), for a failed reopen (it keeps `openInputGraph`'s failure: `input-not-bound`, `input-not-available`, `engine-start`) and for a failed settle restart (before `device-lost`).
  - Mini TIA shows one bounded line by the mic (`micStartLine` in `TaiCompanion`: the host's start error, or the session's error reason). Test Lab shows the session error even when another transport is picked. TIA Activity records "The microphone didn’t start" (`voice.mic.start`, method `locai-voice`; codes only, plus the error's own one line; `src/utils/tai/voiceStartFailure.ts`, `scripts/tai-store/activity.mjs` `RECORDED_READS`).
  - "TAI microphone" now reads "TIA microphone".
- **The 11-22 failure itself.** The likely trigger was the on-then-off path. Not proven.
- **Not fixed.** A failed re-route after the default moved still falls through to the system-default switch without saying so. `watchForSilence` reports only `input-silent` when its recovery fails.
- **Record fields.** `micStarted.voiceProcessing` and `voiceProcessingNotEnabledReason`; Activity row `voice.mic.start`.
- **Tests.** `tests/live-session/v686-mic.ts` (rewritten echo test `v688.a2.echo_with_any_mic_no_stored_lock`, with decision 4's reason; source checks for the start failures). `tests/mounted-ui/v688-a2-mic-start-line.tsx` (`v688.a2.mic_start_says_why`, `v688.a2.mini_tia_shows_why_the_mic_did_not_start`). Scenario E4 changed, with its reason.
- **Not proven without the Mac.** That voice processing now stays on with the Mac's input and stays off with another chosen mic. That a denied microphone reaches Mini TIA's line. The closing check (CLOSEOUT, step B) asks for both.

## A2-6: her voice heard back is judged by when its sound happened (echo cancellation off)

Files: `src/utils/tai/memory/echo.ts`, `src/utils/tai/appleSpeechAdapter.ts`.

- **Evidence.** Ty's conversation `tai-mws71spg-aqgq49`, echo cancellation off. LocAI Voice's in-speech judge caught 28 echoes. Three got through:
  - u3 "Octopuses have 3 hearts.": 4 words, under the 6-word floor, and "3" against "three".
  - u7: 13 of 15 words were hers, but its text arrived 3,387 ms after her playback ended, past `ECHO_TAIL_MS` (3,000). Its audio began while she played.
  - u9: her sentence, then his real question. Similarity 0.5, so it was kept whole.
  - u14 was genuine, with about 170 ms of overlap.
- **Change.**
  - A final's `audioMs` (the mic-start audio clock) is compared with her playback put on that clock from LocAI Voice's own event times (`ttsStarted` and `ttsEnded` `at`, minus `micStarted` `at`). Error bound `VOICE_CLOCK_ERROR_MS` 150. The mapping is dropped after `inputRecovered` or `micStopped`, until the next `micStarted`. If times or `audioMs` are missing, Gate A's arrival rule is used.
  - Digits: a heard word that starts with a digit is set aside (neither shared nor unshared). In her reply a number token may match any one heard word at its place. There is no number-word list.
  - A short turn is echo only when all its words are hers, in order, and the overlap is above `ECHO_SHORT_OVERLAP_MS` (500). u14 reads at most 320 ms with the bound. u3 reads at least about 850.
  - Her words in front of his: `herLead` keeps his part only. u9 becomes "Why is the sky blue? Keep it short."
  - A confirmed barge-in is always his.
  - Partials that look like her words are held from the screen for up to `ECHO_HOLD_MS` (6 s) while the clock is known.
- **Record fields.** `echo-dropped` gains `rule`, `clock` (`audio`, `voice` or `page`), `overlapMs`, `soundAfterEndMs`, `numbers`. New record `echo-trimmed` with `removedWords`, `keptWords`.
- **Limits.** A one-word echo under about 650 ms is left to LocAI Voice's in-speech judge. A Bluetooth speaker's extra latency is not covered. One LocAI Voice change was not made, under house rule 15 (one change at a time): putting `micAudioMs` on `ttsStarted` and `ttsEnded` would make the clock exact.
- **Tests.** `tests/live-session/v688-gate-a-turn-taking.ts` (u3, u7, u9, u14, "yes" one second after, "add it", a barge-in kept, the 500 ms boundary) and `tests/live-session/v6875-gate-a-ty-and-echo.ts`.
- **Not proven without the Mac.** All of it. The 500 ms margin and the 150 ms bound are first values, set from the same four cases. Whether the clock mapping holds on Ty's Mac is read from the echo runs of the closing check.

## A2-7: her note's job says what it waits for

File: `src/utils/tai/memory/handoverNote.ts`.

- **Cause.** "Writing my note for next time" showed 7 minutes and more while it only waited in `noticerIdle` (it polls every 5 s, up to 5 minutes, and `again` repeats the pass). The noticer stayed busy (`scripts/tai-store/noticer.mjs`, `createNoticeQueue`) because every conversation start aborts the summary being made (it stays queued and is redone 20 s after that conversation ends), and each end adds a session. With several short test conversations in a row, as in Ty's echo runs, the queue was never empty for long, and `active` is true while any conversation is open. The wait never held a conversation up (`jobs/queue.ts`, rules 2 and 6).
- **Change.** The job's title is "My note for next time". While it waits it says "Waiting for the last conversation's summary to be saved." It says "Writing the note." only when it is writing.
- **Tests changed.** `tests/live-session/v6874-jobs.ts` and `v6874-close.ts` (the reasons are in their comments).
- **Not proven without the Mac.** How the wait reads on a real run of short conversations.

## A2-8: a Hands task just finished counts for ten minutes

File: `src/utils/tai/hands/taskContext.ts`.

- **What.** Ty's P1a answer 3. A Hands task counts as just finished for 10 minutes (`HANDS_JUST_FINISHED_MS`) from when LocAI saw it go from running to a result, or until it is dismissed or replaced. A result restored at start-up is not just finished.
- **Record fields.** None new.
- **Tests.** `tests/live-session/v688-a2-hands-finished.ts` (`v688.a2.hands_just_finished_is_ten_minutes`).
- **Not proven without the Mac.** A real Hands task.

## A2-9: names (decision 6)

**Changed to TIA.**
- Remote: "TIA · Remote", "Talk to TIA", "Remote access to TIA", "Remote TIA".
- Desk Lab buttons: "Ask TIA what this is", "Ask TIA to read the label", "Let TIA see the desk…".
- Spoken test and probe questions: "TIA, look at me", "TIA, wait".
- Every native permission prompt (the `Info.plist` of LocAI Voice, LocAI Senses and tai-speech).
- The browser window title: "TIA · LocAI Browser".
- Mail, Calendar, Hands and camera error lines.
- Model-facing "Ty does in TIA's settings" (`persona.ts`) and "TIA's settings" (`personaFacts`, `lc.truth`).
- Labels in `communicationProfile`, `dispatch`, `triggers/brief`, `hands/pilot`, `DeskLab`.
- Mini TIA (`TaiCompanion`): "TIA docked", "TIA is docked in the corner and still live.", "Mini TIA controls", "Expand TIA", "Close TIA", "Stop TIA session". Also "Mini and full TIA".
- Scribe hints, the notification title "TIA", the instruction registry titles, "No TIA conversation is running", the voice privacy note.

**Kept as TAI, with reasons.**
- Shortcuts: the shortcut names "TAI Cloud", "TAI ChatGPT", "TAI Save to Notes", "TAI Read Note", the TAI Shortcuts folder, the "Ask TAI" shortcut text, "TAI credential", and the Shortcuts panel lines. They must match real names on the Mac.
- History: `Releases.tsx`, suite descriptions, About "Road to TAI", the `experiments.ts` merge note, probe-list stage titles.
- Benchmark data: `suiteData` "hey TAI, how are you…" must match the eval dataset so results stay comparable.
- Stored or matched values: the model-saw labels "TAI · Qwen/Apple/<lane>" and the coverage keys matched by `\btai\b`; the "TAI Live" Gemini profile label; the `executionEconomics` surface tags.
- Ids, routes, storage keys, classes, `data-who="TAI"`, actor 'TAI', `systemName`, `formerWakePhrases`; technical prefixes in internal errors; the memory SQL migration; builder tools.
- Other model-facing text that is not shown or said: `legacyQwenPrompt`, the pointing-ask line, the `appleTools` refusal, evals `Skills.swift`, fixture mail.
- `cloudPrompt.ts`: the setting name "Share memory and what TAI has seen".

**Saying her name interrupts her.** `BargeIn.swift` `addressNames` is the system spellings plus `AmbientEngine.tiaSpellings`: one source, held equal to the persona record by `v688.t.voice_spelling_lists_are_the_records`. `bargein-sim` compiles `Ambient.swift` with it. The twin `interruption-words.mjs` adds "tia". Proofs: `v688.a2.her_talk_over_names_are_the_records` and `v688.a2.saying_tia_interrupts_her`, both in `tests/live-session/v688-gate-t-identity.ts`.

**The Wake test card left the rail** (`TaiAlwaysOnPanel`), with the page code only it used (`PERSONA_RECORD.wakeTestPhrase`, the `wakeTest` listeners). Left in place because nothing uses them now: LocAI Voice's `wakeTest` flag (`Ambient.swift`) and its TypeScript forwarding (`ambient.ts`, the adapter, `locai-tai-services`, the fixture twin), and the wake-test tally in `wakeTest.ts`, which `appleSpeechAdapter` still feeds.

- **Not proven without the Mac.** Each native permission prompt's new wording (macOS reads the `Info.plist` at the next prompt). That saying "TIA" stops her on Ty's Mac.

## Not in A2

- The older tool-less native profile (P1b question 7) stays. The 8-second fallback falls back to it.
- Apple's "Sure thing—I'll be right back!" (a claimed action) is carried to v6.8.8.1.
- Whether Apple's echo cancellation removes Pocket's voice is not built. Pocket has its own engine, route "separate". v6.8.6.4's listening-route experiment never concluded. The closing check's run a reads it.

## Found while reading for the close

`tests/hub-execution/v6875-gate8.ts` "planning the Hub refuses…" is not a Linux-only timeout. It is already in `KNOWN_FAILING` (`src/utils/bench/suites.ts`). It bisects to `1bc1a817` (Gate 7 corrective 3): a plain job's planning call is checked on its low estimate. Measured here: low $0.109, high $0.419, limit $0.25. So it plans and is never refused. It fails wherever it runs. `KNOWN_FAILING` keeps it from blocking, which is why the Mac CI looked green. This is a Hub behaviour change, not cosmetic, so it stays carried to the later Hub build.

## Questions for Ty

1. **A2-3.** An answer begun before the decision is dropped on an about-Ty turn. It is a little slower there, but it always carries the line. Keep that?
2. **A2-6.** The 500 ms short-echo margin and the 150 ms clock bound are first values. Set them from the echo runs of the closing check?
3. **A2-6.** Make the clock exact with `micAudioMs` from LocAI Voice in v6.8.8.1?
4. **A2-4.** The channel picker's 8-buffer settle, 16-buffer silence and 3 re-picks are first values. Set them from his next export?
5. **A2-9.** The wake-test leftovers (LocAI Voice's flag, the TypeScript forwarding, the tally): remove them in v6.8.8.1?

## Verification (Linux container, on the tree that was pushed)

- Typecheck (`tsc`): clean.
- Preflight: `PREFLIGHT_METADATA_PASS`.
- `npm run check:design`: PASS.
- Pre-push lane (`npm run test:quick -- --pre-push`): PRE-PUSH PASS on each push, the boot check included. Swift: NOT RUN here (no `swiftc` in the container).
- Swift compiled and Swift-only tests run on the sandbox Mac CI: run 45063709299 on `74907721` (green) and run 45065560876 on `b680f0ae` (green).
- Sandbox CI on the A2 tip: run 45068408568 on `02b38a7b` green (Swift-only tests on the Mac passed, LocAI Voice compiled). Two earlier runs (on `6c65affa` and `e4504928`) were cancelled by newer pushes, so the Mac's quick lane never covered A2's later code; the full selection (`--no-budget`, against `b680f0ae`) was run in the Linux container instead: two script tests failed because their sample decisions lacked `about_ty` (`scripts/tai-native/evals.test.mjs`, `scripts/probe/onit.test.mjs`; fixed, changed expectations with the reason), and the one known failure `v6875-gate8` (KNOWN_FAILING). The final tip's run is named in the session report.

## The closing check

Ty's steps for A2 are in the closing check, in [CLOSEOUT](CLOSEOUT.md#the-closing-check-for-ty-one-sitting).

## After the closing check

Ty's closing check on `21501da` (11-22 and 11-23) found F1 to F16. Each was looked at from the code and his exports. Linux-checked; Swift compiled only on the sandbox Mac CI. Nothing here is proven on Ty's Mac. His decisions of 11-22 (3.1 to 3.5) are applied as stated below.

**Fixed at the cause**
- **F1, "who are you" answered "I'm Ty."** The light profile carried her name and his side by side three times (the identity sentence's "TIA, … Ty's private workspace", the identity line "If Ty asks who … you are TIA", and the catch-up's "Ty:" / "TIA:" lines), and his was the last name read. Her name now has a sentence of its own: "You are TIA, the conversational voice of LocAI. You talk with Ty, whose private workspace it is, …" (`persona.ts`). The identity line no longer names him: "Asked who or what you are, you say you are TIA, LocAI's assistant. …" (`appleBrain.ts`). The written "TIA" is kept, not "Tia": the persona's text can reach the screen, and decision 6 shows her as TIA. The check-up's identity cases add i04 "who are you" and i05 "who are you?" (`carries-conversation.json`; i04 in the quick set).
- **F2, "go ahead and do that" not looked up.** The decision was given the message alone; the follow-up mark only chose who started alongside it. On a follow-up, the decision now reads the exchange it continues ahead of the message ("Ty said: …" up to 300 characters, "Tia replied: …" the last 500), then the message (`intents.ts decisionPrompt`, `hybridBrain.ts exchangeBefore`). Instructions and schema unchanged (router 3). Record: `inputs.exchangeChars`.
- **F3, Qwen recited its turn note.** It recited the date line, the spoken-style line and the web line of its turn note. Those sat right above "go ahead and do that", whose "that" pointed two messages back, and the note's header said only who wrote it. The header now says Ty never sees it and it is followed, not answered (`persona.ts QWEN_TURN_NOTE_HEADER`). The web line now also hands up when Ty says yes to a lookup she offered (`conversation.ts QWEN_CURRENT_FACTS_LINE`). The search then asks his earlier question.
- **F6 to F9, model facts.** A value is kept only when it fits its field's type: yes or no, one price, a number for a limit, names with no number (`modelDiscovery.ts fitsPacketField`; yes/no is asked as a choice). The provider's own pages win. Its sites come from what LocAI already holds for it: its API host, its price page and its model list's endpoint (`providerSites`). A price from any other site is dropped (`not-provider-page`). Both read dates use one formatter in the Mac's own zone (`localDay`). Old stored candidates that fail are hidden and cannot be confirmed.
- **F11, echoes let through.** Three causes:
  - **Run c u5.** The recognizer's audio range starts where its previous result ended, silence included: 7,800 against her playback at 18,740 to 27,467 on the voice clock. The judge asked only where the range began, so it was kept. Words matched (17 shared, similarity 0.85; overlap 8,727 ms). A range that overlaps her playback by more than 500 ms now counts as in her playback.
  - **Run a u6 and u9.** The recognizer tore her words: "creatureaptations", "ingating cre". A letter measure now catches a reply torn this way (`echo.ts isTornEchoOfReply`: three-letter pieces along one stretch of her reply, in her order; no word list), but only when the turn's sound overlapped her playback (rule `sound-letters`). Record: `letters`, `letterSimilarity`, `fragments`.
  - **Constants.** The 500 ms margin and the 150 ms bound are unchanged (decision 3.2). The echoes sat far past the margin, and no genuine turn in these runs gave a new reading. Because range starts are padded, a genuine turn's measured overlap is an upper bound.
- **F12, echo cancellation did not cover her voice.** Pocket played on LocAI Voice's separate engine, and Apple's voice processing cancels only what its own engine plays. With no route asked for, her generated speech now plays on the capture engine while voice processing is on, and on the separate engine when it is off (`InputChoice.swift generatedPlaybackRoute`, `VoiceModule.swift`). The engine's output path is made before it starts. A sentence playing there when the capture stops ends with cause `capture-ended`. Record: `playbackRouteLast`, `playbackRouteListening`, `playbackRouteSeparate`, `playbackRouteRefused`, `playbackEndedByCapture`. Scenario E24.
  - **What Ty may hear.** Her voice no longer counts as "other audio" while echo cancellation is on, so it should no longer be turned down. The exact level is not proven. Barge-in reads the echo-cancelled input. It may need him to speak up while she talks; not proven.
  - **Not covered.** Apple's own voices (the fallback) are not moved and are still not cancelled.
- **F13, a turn with no words was answered.** A result with no letter or digit is dropped before it is shown, routed or answered, and recorded (`turn-without-words`, code `no-letters-or-digits`). It is never noticed, carried or summarized.
- **F14, "TIA:" at the start of a reply.** Apple's catch-up wrote missed turns as a script ("Ty: …" / "TIA: …"), and the model went on with it. The lines are now "Ty said: …" / "You replied: …". As a guard, a reply that starts with her own name and a colon is shown and spoken without it (`speakable.ts withoutOwnSpeakerLabel`).
- **F15, old details and "My desk faces the window".** The Mackie monitors and the preheat came from her note's About and Lately lines, which sit on every turn. They did not come from recall (0) or the carried turns. A note line in Ty's first person ("My studio monitors…", "my studio desk faces the window") sat bare under "TIA's own note about Ty", so it read as hers. It is now given as his ("Ty told you: …"), when the note is rendered (`handoverNote.ts asHis`).
- **F16, an echo carried into the next conversation.** The carry took the last two turns blindly. Now one rule decides what is carried, summarized and noticed (`rollingSummary.ts leftOutTurns`). Left out:
  - a wordless turn;
  - a turn the word measure or the letter measure judges her reply heard back;
  - every reply that answered either.
  
  Text only, a turn of Ty's made of her words and one torn-looking piece can be left out of a carry or a summary. It is still answered.

**Named, not changed (carried to v6.8.8.1)**
- **F4.** One more boolean field costs about 130 ms. The 3.1 to 3.5 s outliers look like the one on-device model shared with Apple's own answer, which starts alongside the decision (Gate A item 7). When the decision is late, `about_ty` never applies: Apple's answer goes ahead without the about-Ty line, a don't-know can still escalate, and the late result is only recorded. Next: start the decision first, once a receipt names contention, or consult the late decision before escalating.
- **F5.**
  - **"[W1]".** It stays in the text for the source pills and never reaches speech (`speakable.ts`).
  - **"Looking that up."** It is in the text by design (D3) and is now also said by the floor. Dropping it from the text is carried.
  - **The ~23 s.** Its parts: the decision, the web search, reading three pages, ranking, and Qwen's 7.2 s prompt (only the first 512-token step of the system text was cached).
  - **Offset 3,251.** It is where the handover note begins, so the warm read and the request differed on whether her note was there at all. Two paths can leave it out. A check reporting the note's presence on each side is carried.
- **F10.** The 5.5 s wait is LocAI Voice's provisional close (1.6 s with volatile words), a reopen, then its 4 s late-final window from the latest close: at most 5.6 s. It is bounded. The page adds nothing after the settling final. A record `provisional-settle` (closes, reopens, waits) now names the step on the next run. The change itself is in Swift and waits for that record.
- **F11, exact clock.** Ask the transcriber for `.audioTimeRange` on live captures and send where speech began, as `audioMs[0]`. This goes with `micAudioMs` (decision 3.3).
- **F11/A2-4, channel picker (decision 3.4).** No value changed. Runs a and c settled `first-all-silent` before Ty spoke, run b on `loudest` channel 0. All had 0 re-picks and heard fine. No run exercised a re-pick, so no number supports changing 8, 16 or 3. A mic on input 3 is still found: after `first-all-silent`, about 1.5 s of continuous sound on it while channel 0 stays silent re-picks it. A pause where every channel drops below the floor restarts the count (scenario E25).
- **F14.** The cloud lanes' prompt has the same "Ty:" / "TIA:" lines (`cloudPrompt.ts`).
- **F15.**
  - **The note's guidance.** "The first reply of a fresh conversation may use one fact from it naturally" is the v6.8.7.4 plan's wording and is mirrored in an evaluation dataset. A proposal for Ty: "Use a line only when Ty's message is about it; never bring one up otherwise, recite it or list it."
  - **The note's header.** "TIA's own note about Ty" still pairs the two names in the light profile.

**Tests.** New proofs `v688.close.*`, in existing files: `v688-gate-a-turns.ts`, `v688-p1b-turns.ts`, `v688-gate-a-turn-taking.ts`, `v6875-gate-a-ty-and-echo.ts`, `v688-gate-a-analyst.ts`. Changed expectations carry their reason in a comment: the identity sentence and line, the catch-up labels, five identity cases, the price fixture on the provider's site, the local read date. Scenario rows E24 and E25 run on the sandbox Mac.
