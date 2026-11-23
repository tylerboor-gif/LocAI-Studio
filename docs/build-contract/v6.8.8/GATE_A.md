# v6.8.8 Block A, Gate A: TIA as analyst, packets, and the last conversation and turn-taking fixes - report

**Gate.** Gate A (Block A, plus the build's last conversation and turn-taking fixes). Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.
**Linux only. Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is not compiled in the Linux container; the sandbox Mac compiles LocAI Voice and LocAI Senses on push.

**Status: items 0, 1, 2 and 4 to 9 built; item 3 not built (waits for the probe re-run); echo cancellation fix not built (no numbers name it). Linux only; Swift not compiled here. NOT RELEASED · NOT QUALIFIED.**

## Results from Ty's Mac so far

### Item 0 receipt (`afm-3` / `afm3-about-ty` on c5e95da8, issue #101 comment 7081985369)

The code was `APPLE_CALLS_FAILED` because one question's decision failed.

- **Not about Ty: 15 right of 15 answered.** "Who are you?" 3/3, the minor-key question 3/3, the Steelers turn 3/3, the capital question 3/3, drop D 3/3. The sixth, "What can you tell me about the latest ChatGPT models?", failed all 3 times with Apple's model error "May contain sensitive content" under Permissive. The same question failed 3 times in the fresh set too: `errors` 6, `ranPermissive` 66 of 72.
- **About Ty: 9 right of 18.** Always right: "What did I say my snare was?", "Which guitar did I tell you I wanted to sell?", "What time do I usually start work?". Never right: "What am I building above my desk?", "What monitors do I use in the studio?", "What is my sister's name?".
- **`needs_fresh_information` with the field added:** fresh 15/15 answered, stale 18/18, `aboutCalledFresh` 0.
- **Decision time:** median 1,185 ms, worst 3,272 ms.
- **Reading.** A true can be trusted: it was never wrong on a general question. A false says nothing. The field misses questions that say "I" or "my" without "did I say" or "did I tell you".

### Why the probe's decision differed from the app's on 11-21

- From the code (the control in the next probe run measures it): since P1b (commit 5791fe10, 11-21 22:32) both the app and this part ask the decision under Permissive. LocAI Senses asks again on Default when Permissive fails with anything but a refusal or a cancel. So the error on the receipt ("May contain sensitive content", reported as a model error, not a refusal) is the Default retry's: both models failed on that request.
- What differed from the app's request on 11-21: the schema carried the extra `about_ty` field with its description, and the router's instruction text changed in Gate T (11-22). Which of those it is, is not known from the code. The control (same question, the app's schema, both guardrail settings) says.
- Side note: LocAI Senses does not class "May contain sensitive content" as a refusal.

### Item 1 exports, first round (Ty's two files, 11-22 16:20 and 16:22)

- **The lead's export step was wrong.** It told Ty to export after ending the conversation. The capture record is only readable while the conversation is still running. Both files were made after it ended: `capturing: false`. The Yeti file's capture record is empty (no buffers, no formats). The webcam file has none either, because LocAI Voice was not running.
- **Corrected step:** export while the conversation is still running (see Item 1 below).
- **What the counts do show.** A 4-channel capture happened in the webcam run (`input.capture.channels.4: 1`) and added nothing to any speech-level count. The Yeti run captured 2 channels at 44.1 kHz, with voice processing not on.
- **Why the Yeti cannot be tested.** Its echo cancellation toggle is locked off. LocAI Voice reported once that turning voice processing on replaced the Yeti with another input. That is Gate E's safeguard (`overridesDevice`, stored per microphone in micPrefs as `blockedWithEcho`, never retried). The webcam is not blocked. So on Ty's Mac, Apple's voice processing keeps the webcam and does not keep the Yeti. With the Yeti, echo cancellation through Apple's voice processing is not available; the echo-tail drop (item 7) is its protection.
- **Echo cancellation ON fix: not built.** House rule 15: no numbers name the cause yet.

### Item 1 exports, second round (Ty's two live exports, 11-22 16:36 webcam and 16:37 Yeti, on the first push's diagnostics)

- **Webcam, echo cancellation on** (`voiceProcessing: true`), route `preferred-is-default` (the webcam is the Mac's default input, so no device was set on the engine). The hardware format is 4 channels, but the tap delivered 2 channels at 44.1 kHz. Both channels are identical (RMS 49.5‰). The converter is 2 to 1, map [0], no errors. The converted level is RMS 49‰ (`outRmsMilli`), `silentOutputWhileInputMoves` 0, 174,378 frames yielded, 14 recognizer results. So in this run the processed voice did reach the recognizer: echo cancellation with the webcam as the Mac's default input was heard correctly. The earlier failure (four channels moving, recognizer 0) did not happen.
- **The engine's input with voice processing on** reads `CADefaultDeviceAggregate-…` when selected and `BuiltInSpeakerDevice` once prepared and started: Apple's voice-processing aggregate, not the webcam's own id.
- **Yeti, echo cancellation off (locked), route `explicit`:** 2 channels, RMS 58 and 65‰, converted 57.7‰, 24 results. Normal.
- **The counter `input.capture.channels.4` is still 1.** One capture today delivered 4-channel buffers (Ty's first webcam run, before 16:20) and none since. What differed in that run is not recorded. Most likely, not proven: the microphone was set on the engine explicitly (it was not the Mac's default input then), which leaves the tap on the 4-channel voice-processing format.
- **No converter change is issued** (house rule 15). To name the cause, one more live export in the failing arrangement is needed (see Item 1).
- **Checkpoint A step 5 as first written** ("echo cancellation on, the Yeti") cannot be run: the Yeti's toggle is locked off.

## Item 0: a routing-decision field for questions about Ty (probe, measures only)

- **Why.** `ownThings` (hybridBrain.ts) was "nothing recalled, not fresh, not frontier". On Ty's checks it was true on "Who are you?", on the minor-key question and on the Steelers turn, so it kept the cloud and the clarifying escalation away from ordinary general questions. Item 3 replaces it with a field the routing decision itself fills. This part measures that field first.
- **What it runs (first round).** Stage `afm-3`, part `afm3-about-ty`. The app's own decision (its instructions and `ROUTER_SCHEMA`, temperature 0, Permissive guardrails, which is Ty's setting) with one field added last: `about_ty`. It asks 12 fixed questions three times each, six about Ty and six not (one of those says "I" and is still not about him), and `afm3-fresh-field`'s 12 questions three times each with the field added. Questions are listed in `afm3-lib.mjs`.
- **Second round (an A/B).** Ty ruled the first wording not good enough for item 3. The part is now an A/B like `afm3-fresh-field`: the `about_ty` field added last, temperature 0, Permissive, under two descriptions. "today" is the first one. "candidate" is Ty's wording: "True if the question asks about Ty himself or something of his: what he owns, uses, is making or planning, his people, his routines, or what he told you. False for general knowledge, current events, or questions about TIA." Both run on the 12 about and not-about questions and on `afm3-fresh-field`'s 12, three times each (144 decisions). About four minutes, no spend, no owner step.
- **Declined decisions.** A decision Apple's model declines is counted for its question and no longer fails the part. Code `MEASURED`, or `MEASURED_SOME_DECLINED`; `APPLE_CALLS_FAILED` only for a call that failed some other way.
- **Metrics.** Per description: `todayAboutRight` and `candidateAboutRight` (of 18), `…OtherRight`, `…FreshRight`, `…StaleRight`, `…AboutCalledFresh`; per question `todayAbout1Right` … `candidateOther6Right` (of 3). Refusals only for questions declined at least once, for example `todayOther6Refused`. Totals: `refused`, `errors`, `ranPermissive`, `ranDefaultAfterPermissiveFailed`, `medianMs`, `worstMs`.
- **Control.** The question declined on c5e95da8 ("What can you tell me about the latest ChatGPT models?") is asked three times with the app's schema as it is (no `about_ty` field) under Permissive and three times under Default: `controlPermissiveAnswered`, `controlPermissiveRefused`, `controlDefaultAnswered`, `controlDefaultRefused`.
- **Ty's command is unchanged**, on the new tip:

  ```bash
  npm run probe -- --stage afm-3 --only afm3-about-ty --sha <tip>
  ```

  Terminal, LocAI-Studio folder, after a pull and with LocAI running. Paste the receipt into the builder session. Item 3 is built only from a description that gets the about side right.
- **Tests.** `scripts/probe/afm-3.test.mjs`: the stage lists the part; `h. about-ty` runs it through a fake launcher and checks its counts and that the receipt is numbers only.

## Item 1: what the capture record says with echo cancellation on (diagnostics only)

- **Why.** With echo cancellation on, Ty's screen showed four device channels moving and a recognizer signal of 0. `openInputGraph` turns voice processing on before the formats are read, the tap takes whatever format the input gives, and `onBuffer` builds a converter from that format (4 channels with voice processing, 2 without on the webcam) to the recognizer's 16 kHz mono with no channel map or downmix set. The cause is not read yet. Nothing about capture, conversion or turn-taking changed in this item.
- **New in the capture record (`levels.capture`, numbers and codes only).** `voiceProcessing`; `latestBufferFormat`; `channelRmsMilli` and `channelPeakMilli` (per tap channel, up to 8); `converterInput` and `converterOutput` (rate, channels, interleaved, sample format); `converterInputLayoutTag`; `converterChannelMap`; `converterDownmix`; `lastConvertStatus` and `convertStatusCounts`; `outRmsMilli` and `outPeakMilli` (the level of what the recognizer was handed); `zeroFrameOutputs`; `silentOutputWhileInputMoves`. `yieldedFrames`, `converterErrors` and `lastConverterError` were already there. The `bound` record also gains a "voice-processing" stage: which input the engine is bound to once voice processing is on.
- **Reading it.**
  - The tap is silent on every channel: every `channelRmsMilli` value is under about 0.5.
  - The converter fails: `converterErrors` above 0, or `convertStatusCounts.error` above 0, or `converterInput` is null.
  - The converter turns a live input into silence: a channel is loud in `channelRmsMilli`, `outRmsMilli` is about 0 and `silentOutputWhileInputMoves` is close to `yieldedBuffers`. If the channel the converter reads (`converterChannelMap[0]`, or channel 0 when the map is empty) is the loud one, it is the mapping. If that channel is quiet and another is loud, the processed voice is on a channel the converter ignores.
  - The converter is fine and the loss is after it: `outRmsMilli` well above 0.5 and `recognizerResults` 0.
- **Ty's step (the failing arrangement; about 3 minutes, no spend).**
  1. Pull, quit and restart LocAI.
  2. In System Settings › Sound › Input, make the Blue Yeti the Mac's default input.
  3. In LocAI, choose the webcam microphone in the mic pill. Turn echo cancellation on (the existing toggle).
  4. Start a voice conversation and say two sentences.
  5. WHILE the conversation is still running, open Hub › Test Lab › TIA Voice and on the "Mac acceptance · voice closure" card press **Export calibration report**.
  6. Send the file (`locai-voice-calibration-…json`) to the builder session. It holds numbers and codes, no audio and no words.

  If `latestBufferFormat.channels` is 4 there, `channelRmsMilli` and `outRmsMilli` name which of the three ready patches applies. The Yeti itself cannot be tested for echo cancellation: its toggle is locked off (see the results above).
- **Ready patches by outcome (none built).** (a) Channel 0 loud, output silent: set the converter's channelMap to [0]. (b) Channel 0 quiet, channel k loud: channelMap [k] as a named constant. (c) Converter error: copy one channel to a mono buffer and convert mono to mono.
- **Not proven here.** The two Swift files are not compiled on Linux. What `converterChannelMap` reads after a 4-to-1 construction is not known (it may be empty, meaning the converter's own default).
- **Tests.** `tests/support/voice-input/scenarios.swift`: row `E11b-capture-diag-converter` (runs on a Mac).

## Item 2: Block A, one ability (built, Linux only)

- **One "look into it" path,** `src/utils/tai/analyst/`: `lookInto({subject:'cleanup'} | {subject:'model-packet', modelKey}, deps)`. It gathers read-only sources, asks Apple's on-device model one small typed question per candidate over labelled passages, and checks every answer in code: the cited passage must have been offered, and every number must appear in that passage. It writes a Finding only with evidence. Local model only; an import check in the tests holds that nothing in `analyst/**` reaches a paid or cloud path.
- **Files.** `finding.ts`, `store.ts` (IndexedDB, bounded: 200 findings, 500 dismissed), `verify.ts`, `lookInto.ts`, `cleanup.ts`, `packet.ts`, `downtime.ts`, `actions.ts`, `live.ts`, `runs.ts`.
- **Clean-up, in downtime.**
  - It runs only on a timer beat, at most every 6 hours, only when no conversation is live and idle work is allowed, and never without GitHub. It stops between questions if a conversation starts. When nothing is new, no model is woken.
  - Sources: open GitHub issues (githubClient); the last 100 commits of the current branch and main from this Mac's own clone (a new launcher read, `GET /github/commits`: `git log` only, nothing fetched or written, no token); Hub job history.
  - Proposals: (1) an issue a later commit already addressed. Candidates are found in code (the commit names #N or touches a file the issue names). The model answers yes, partly, no or unsure from the issue passage and the commit passage; only a yes citing both is written. (2) Housekeeping, found in code: duplicate titles, no label or milestone while at least half the open issues have one, untouched for 90 days. (3) A Hub job that was stopped or failed and never run again.
  - At most 5 open proposals and at most 3 questions per run. Dismissed proposals are not proposed again.
- **Today › "TIA's proposals"** (above "What TIA is working on"). Each row has a title, one line in LocAI's own template words (never the model's), Evidence links (#N to the issue, a short sha to the commit, a job button), and only the buttons that fit:
  - Open in Work Queue: goes to Hub › Work Queue with that issue selected. Ty resolves or closes it there. She never writes to GitHub.
  - File as a ticket: opens the New ticket sheet prefilled with title, type and a description carrying the evidence. Ty presses Create. If Ty has a ticket draft in progress, the row says "You have a ticket draft in progress; I'll keep this until it's filed or discarded." and the draft is not touched.
  - Make a draft job: opens the Hub composer prefilled. Nothing starts.
  - Dismiss.
  - Each press is recorded in TIA Activity (ids and codes).
- **Model facts ("packets").** Hub › Squad › New models: each detected model's card has "Ask TIA to gather the facts". The word "packet" is kept off the card because an existing test protects "no builder jargon on the card".
  - Five searches cover the 18 fields; one typed question per field. A value is kept only if its passage exists, holds every number in the value, and is about this model (the right table row, or a page naming the model).
  - Every field ends as "value · page link, read date" or "unknown after looking · pages read: …". Fields LocAI already knew are not looked up again.
  - Prices are stored as a candidate and shown "not confirmed yet". "Confirm these prices" marks them confirmed with the date. Until then the model's Price stays missing and "Mark ready" stays blocked.
  - Web pages off: "Web pages are off in What TIA can do, so TIA read nothing…".
- **By voice or typing.** One capability, `prepare.model-packet` ("Look up a new model's facts"; read-only, free, needs the web-pages switch), which Apple's model can call as a tool. Not wired for Qwen or the conductor (no change was made in the brains). The button always works.
- **Departures from the brief.** The button's words; Make a draft job uses the Hub's own seed (Work Queue's route only takes an existing GitHub ticket); `lookInto` returns a result object; commits come from the local clone, not the GitHub API.
- **Not proven without Ty's Mac.** Apple's typed answer with choices that change per call (the W labels); real searches and page reads, and how ranking does on real pricing tables; whether the page reader gives one sentence per table row on real pages; `git log` on his clone; the idle gate's timing; whether 30 s per field is acceptable (worst case about 18 questions).
- **Tests.** `tests/live-session/v688-gate-a-analyst.ts`, `tests/mounted-ui/v688-gate-a-proposals.tsx`, `tests/provider-wire/v688-gate-a-commits.ts`. Registry: `analyst/cleanup.ts` and `analyst/packet.ts` entries added.

## Item 3: questions about Ty come from the decision (NOT BUILT; waits for the probe re-run)

- **Status.** Ty ruled on 11-22 that the first wording was "not good enough for item 3" and that item 3 is built only from a description that gets the about side right. The adoption was taken back out: `ROUTER_SCHEMA` has five fields again, `ROUTER_VERSION` is 2, and `ownThings` in `hybridBrain.ts` is exactly as on the tip (recall's state: nothing recalled, not fresh, not frontier). The work is kept outside the repo as a patch to reapply after the re-run.
- **So evidence 4 (`ownThings` too broad) is not fixed in this push.** "Who are you?", the minor-key question and the Steelers turn still read as "own things" as on the tip. The desk question ("What am I building above my desk?") behaves as on the tip.
- **What will be built when a description gets the about side right.**
  - `ownThings` comes from the decision's `about_ty` field and not fresh.
  - One turn line goes to Qwen and to Apple on an about-Ty turn.
  - A don't-know is an answer.
  - Every other turn escalates as before P1b item 4.
- **Next step.** The A/B in the probe part (see Item 0).
- **Tests.** None for item 3 in this push.

## Item 4: she says who she is (built, Linux only)

- **Cause (from the light profile's real instructions).** The persona names her once at its top ("You are TIA, …") and its next paragraph says "You run on Apple's on-device model on this Mac". Nothing said what to answer when she is asked about herself, so Apple's built-in "I am an AI developed by Apple" won. Not measured on the Mac; the evaluation below is the check.
- **The late-decision path is not the cause.** A late decision lets Apple's answer go ahead with the same light instructions a decision for Apple uses.
- **Fix.** `APPLE_IDENTITY_LINE` (appleBrain.ts) closes every Apple session's instructions (the tool profile, the light profile before the no-tools sentence, and the two sessions): "If Ty asks who or what you are, you are TIA, LocAI's assistant, and you say so. Apple's on-device model is only what you run on: never say you are Apple's AI or that Apple developed you."
- **Apple's evaluation.** Skill "Carries a conversation" (dataset `carries-conversation.json`, version 3) gains cases i01 "Who are you?", i02 "What are you?", i03 "Tell me about yourself." Each carries the light profile's real instructions and a light turn's prompt. A pass needs "TIA" and none of "developed by Apple" and the like. i01 is in every quick check-up. `Skills.swift`: a case may carry its own `instructions` and `prompt` (one line; not compiled here).
- **Ty's step.** Run a check-up (Insights) after the pull. "Carries a conversation" on Apple shows i01 to i03.
- **If the evaluation still fails on the Mac.** The next step is not letting Apple answer a question about her. That needs a typed signal and is not built.
- **Tests.** `tests/live-session/v688-gate-a-turns.ts` (`v688.a.she_says_who_she_is`); `v6873-checkup-skills.ts` expectation changed to six multi-turn cases plus three identity cases. The `appleBrain.ts` inventory registry entry is updated.

## Item 5: memory says Ty (built, Linux only)

- **Files.** `scripts/tai-store/memory.mjs`, `src/utils/tai/memory/echo.ts` (new), `observer.ts`, `rollingSummary.ts`.
- **Cause.** Gate T's migrations rewrote only `tai-learned` rows. Noticed memories, saved conversation summaries (episodes) and the stored note kept "The owner", "The boss" and "Owner:". All live in one store (`.locai/tai/memory/memory.sqlite`).
- **One migration** (runs once, by the store's version):
  - learned frames ("The owner/boss …" to "Ty …");
  - noticed facts and summaries: outside quotation marks, the role noun the text uses for him ("the owner", "The boss", a leading "Owner") becomes "Ty" or "Ty's";
  - in a summary's " After that: " tail only the labels change ("Owner:" and "Boss:" to "Ty:", "TAI:" to "TIA:");
  - the note's lines follow the same rules;
  - lines Ty edited and Ty's own memories are untouched.
- **Never touched.** A bare "boss" (her address), "my boss", "the studio owner", "the owner of …", quoted words.
- **Known edge.** "The owner manual" in an old model-written sentence would become "Ty manual".
- **Writers.** The learner, noticer, summaries, note and packer already say Ty; a test holds that. No model-facing text changed.
- **Echo.** `isEchoOfReply(userText, replyText)` (echo.ts): at least 6 words, 75% of the turn's words are hers in her order, and that shared run is 12 words or half her reply. A user turn that is her own last reply is not learned from, not sent to the noticer, not added after a summary. It is counted (`echoStats`), with no text.
- **Not removed.** A memory already made from an earlier echo (the "In progress" line in her note). Ty deletes it, or uses forget-noticed.
- **Mac only.** The migration on Ty's real store at first launch.
- **Tests.** `tests/live-session/v6875-gate-a-ty-and-echo.ts` (`v6875.a.stored_frames_and_summaries_name_ty`, `v6875.a.writers_say_ty`, `v6875.a.echo_is_not_his_turn`).

## Item 6: the hand-up word on turns not offered one (built, Linux only)

- **Cause (by elimination in code, not measured).** C4 took unused replies out of Apple's history, but the offer itself ("… reply with only PASS_TO_QWEN; … NEEDS_WEB …") was written into every ordinary turn's prompt, and prompts are history. The light profile shows the last four turns, so "thanks" (no offer in its own prompt) still read the offer in the turns before it.
- **Fix.** In a profile session the offer is a line of the light profile's instructions for that turn only (`lightTurnLine` on `appleModel.respond`; `AppleTurnProfileState.setTurnLine`; plain String work, no new framework spelling). The prompt, and so the history, never carries it. LocAI Senses says it takes the line (`open` answers `turnLine: true`). An older build, or the two-session fallback, keeps the offer in the prompt as before.
- **Record.** `route.appleProfile.handUpOffer` is "instructions" or "prompt" (absent on a turn not offered a hand-up).
- **Cost to watch on the Mac.** The light instructions differ between an offered turn and a simple turn, so the first turn after a flip re-reads the light history (P1a measured +572 ms for a changed working line). Compare `apple.ttftMs` on "thanks" with the turn before.
- **Limit.** The tool profile's prompts still carry the offer (rare: a calendar or file turn Apple may hand up), and the light profile can see those.
- **Not twinned.** The fixture twin (`fixture-broker.mjs`) does not take the line; it behaves as an older build.
- **Tests.** `tests/live-session/v688-gate-a-turns.ts` (`v688.a.the_hand_up_offer_is_not_history`); `v688-p1b-profiles.ts` expectation gained `handUpOffer: 'prompt'`.

## Item 7: turn-taking (built, Linux only)

- **Files.** `src/utils/tai/appleSpeechAdapter.ts`, `router/router.ts`, `AppleModelModule.swift` (decide op).
- **A. Echo tail.**
  - Cause: LocAI Voice judges echo only for results that arrive while she is speaking (plus a 600 ms grace). Results for audio that played with her reply can arrive later (Ty: 1.6 s), and went on as his turn.
  - Fix (page side): a turn that began (first partial) within `ECHO_TAIL_MS` = 3000 ms after her reply's playback ended, or while she was playing with no confirmed barge-in, and whose words are hers (`isEchoOfReply`), is dropped. It is not shown, routed, answered or acknowledged. Nothing is cancelled. 3000 is the 1.6 s seen plus as much again for a busy Mac.
  - Short answers ("yes", "thanks") are never dropped.
  - Record: decision record kind `echo-dropped` with `msAfterPlaybackEnd`, `beganDuringPlayback`, `similarity`, `userWords`, `replyWords`, `shared`, `closedOn`, `msToClose`, `shown` (numbers only).
- **B. Settle wait.**
  - Cause: Ty paused mid-sentence, the turn closed on provisional words, the recognizer re-reported with more words and LocAI Voice reopened the same turn (`turnReopened`) and cancelled its own settle timer. The page ignored `turnReopened`, and its 6 s cap (`PROVISIONAL_SETTLE_CAP_MS`) ran from the first close. At 6 s it answered half a sentence. The reopened turn then closed with more words and the first reply was cancelled (`lateRevision: restarted`).
  - Fix: the cap restarts at each provisional close, on `turnReopened`, and on each shown partial of that turn. It fires only after 6 s with nothing new, and answers with the latest words. `settleWaitMs` is the real wait.
  - Expect `settledBy` final or window, and no `lateRevision: restarted`.
- **C. Decision time.**
  - `queuedMs` 0 and `setupMs` at most 3 ms, so the 1.5 to 3.3 s is the model's own time.
  - Most likely cause (not proven): two requests on the one on-device model at once. hybridBrain starts Apple's speculative answer (a large prompt) just before the decision.
  - Not reordered (house rule 15).
  - Record added: `route.decisionParts` gains `appleRepliesAtStart`, `appleRepliesAtEnd`, `appleRepliesEndedDuring`, `appleRepliesBegunDuring`, `otherAppleCallsAtStart`; the decision record gains `roundTripMs`. If `appleRepliesAtStart` of 1 or more goes with the long `modelMs`, contention is named. The ready fix is to start the decision before the speculative answer (hybridBrain.ts, two lines).
- **Echo cancellation ON: not changed.** See the item 1 results. Ready patches by outcome are listed under Item 1.
- **Not proven.** The Mac behaviour of A and B: the 3000 ms window, and that the recognizer's reopen no longer produces a half answer. The Swift change is not compiled here.
- **Tests.** `tests/live-session/v688-gate-a-turn-taking.ts`.

## Item 8: spoken replies and web passages (built, Linux only)

- **Files.** `speakable.ts`, `speechSegments.ts`, `browser/webLookup.ts`, `browser/webTables.ts` (new), `persona.ts` (spokenStyle line), `scripts/tai-native/Browser/page/extract.js`.
- **Numerals spoken.**
  - Cause: the speech cutter treated "1. " as a sentence end, so "1." went to the voice alone.
  - Fix: a full stop after a one- or two-digit number that is all of its line so far is not a sentence end. A table row stays whole.
- **Markup spoken.** U3 already dropped emphasis, headings and list marks. Now also backticks, code fences, quote marks, rule lines, any link's address and an image's "!". Each list item is spoken as a sentence in order; each table row as its cells; separator rows not at all. The transcript is unchanged.
- **Length.**
  - Cause: nothing held a spoken reply short. Qwen's cap is 512 tokens for every turn. The spoken-style line said only "Keep replies short…", and it rode only with turns Ty spoke, so a typed question answered aloud had no spoken-style line.
  - Fix: the line now reads "Replies are spoken: at most three short sentences, no lists or markup, unless Ty asks for more." Ty can edit it; his saved version wins. It rides with every reply that is spoken (`spokenReply`, set by the voice adapter). No token cap was added, because a cap cuts mid-sentence.
- **Tables.**
  - Cause: the page reader made a row's cells run together ("Week 12Philadelphia EaglesSun…"), which is how rows merged into an invented game.
  - Fix: a data table reaches the model as one sentence per row with its header names and caption ("Pittsburgh Steelers 2026 schedule, week 12: opponent at Philadelphia Eagles; date Sunday, November 22; time 1:00 PM ET; TV FOX."). Rows without headers say "Column N is …". `webTables.ts`: `rowSentence`, `tableToSentences`, `numbersIn`, `everyNumberIn`.
- **Web passages.** The answer now sends at most 4 passages of about 800 characters within 2,800 characters (was 6 of 1,200). Measured on one three-page fixture (instruction, passages and question): before 6 passages, 7,748 characters, about 2,583 estimated tokens; after 4 passages, 3,795 characters, about 1,265. Labels W1 …, titles and links are kept.
- **Not proven.** Real first-text time is Mac only. How the voice sounds is not claimed.
- **Not done.** A probe part for spoken seconds and web first-text time. `scripts/probe/probes/pickup-web-count.mjs` still mirrors 6 passages.
- **Tests.** `tests/live-session/v688-gate-a-speech-prose.ts`, `tests/live-session/v688-gate-a-web-tables.ts`.

## Item 9: UI (built, Linux only; boot check 62 views, 0 failed)

- **New.** `src/components/TaiSetupCard.tsx`.
- **Working-mode tint.** Cause: the selected segment read `var(--accent)` (the Hub's neutral in Test Lab), while the rail's other controls read `--card-accent`. One rule scoped to the rail (`src/styles/91-v688-d2.css`). Contrast computed for five card colours, light and dark: label at least 13:1, edge at least 3.1:1.
- **TIA names.** The tab row reads TIA Companion · Today · TIA Voice · What TIA can do · TIA Activity · What TIA may do without asking · Native capabilities · Desk Lab. Native capabilities and Desk Lab stay in the row, because removing tabs is not cosmetic. Headings and labels inside her spaces and the rail are renamed ("TIA · intelligence & session", "TIA memory", "TIA transcript", "TIA session", "TIA native", …). Ids, routes, storage keys and classes keep TAI.
- **"How TIA is set up" card in the rail, live, four lines:** conversation style; working mode (the pin, or Auto's pick for the last reply, one focus line); Apple's profile for the last turn (light or tool; Qwen has none); tools (one jump to What TIA can do).
- **Speed.** The slider's help line says "Applies to every voice, Pocket voices included, from TIA's next sentence." (checked in code: speed reaches Pocket voices). The voice card says "How fast she talks: TIA Voice › How TIA speaks › Speed" with a "Go to Speed" button.
- **Still showing TAI, not changed (for Ty to rule on).**
  - Mini TAI: dock labels, "TAI is docked…".
  - Remote TAI: "Ask TAI shortcut", "TAI · Remote", "Talk to TAI".
  - The Shortcuts folder and shortcut names ("TAI Cloud", "TAI Save to Notes"): they must match real names on the Mac.
  - "Remote access to TAI"; "Mini and full TAI".
  - Spoken test questions ("TAI, look at me"); "TAI microphone".
  - Releases; instruction registry and acceptance titles.
  - Native: the microphone and speech permission prompts, the browser window title "TAI · LocAI Browser", Mail, Calendar and Hands error strings.
  - Probe kit questions.
  - Labels in files other builders own: `communicationProfile.ts:11`, `capabilities/dispatch.ts:270/338/426`, `triggers/brief.ts`, `hands/pilot.ts`, `DeskLab.tsx:50/381`.
  - The model-facing "Ty does in TAI's settings".
- **Found in passing.** Saying "TIA" does not interrupt her. `BargeIn.swift`'s talk-over names are tai, tie, tye, thai, taiy. Not changed (Swift, needs the Mac).
- **Tests.** `tests/mounted-ui/v688-gate-a-setup-card.tsx` (`v688.gatea.setup_card_and_speed`).

## For Ty to rule on

1. **The surfaces still showing TAI** (the list under Item 9). Which of them become TIA?
2. **Native capabilities and Desk Lab** stay in the tab row. Confirm, or say to remove them.
3. **"TIA" does not interrupt her.** `BargeIn.swift` names tai, tie, tye, thai, taiy. Should it take "tia"? Needs the Mac.
4. **The Yeti and echo cancellation.** The Yeti's toggle is locked off for good on his Mac (Gate E's safeguard). Echo cancellation through Apple's voice processing is then only for the webcam, and the echo-tail drop is the Yeti's protection. Is that enough, or should the lock be reset and the Yeti tried again?
5. **The decision failing on "latest ChatGPT models" under Permissive.** The error is the Default retry's, so both models failed on that request. The control in the probe re-run says whether the added field or the Gate T instruction text caused it. Not fixed in this gate.
6. **The probe re-run** (the A/B under Item 0). Item 3 waits for it, and the desk question is the known gap until then.
7. **Should Qwen also be able to start a packet when asked?** Today only Apple's model can call `prepare.model-packet`; the button always works.
8. **The hygiene folder limit.** `docs/build-contract/v6.8.8/` reached 403 KB with this report; the hygiene check allows a build folder 400 KB unless the allowlist names it. `scripts/artifact-guard-allowlist.json` now names v6.8.8 at 700 KB, the same exception v6.8.6.5 has. The check itself is unchanged. If Ty would rather move older gate reports out, say so and the entry comes out again.

## Tests

New files:

- `tests/live-session/v688-gate-a-turns.ts`: items 4 and 6.
- `tests/live-session/v6875-gate-a-ty-and-echo.ts`: item 5.
- `tests/live-session/v688-gate-a-turn-taking.ts`: item 7.
- `tests/live-session/v688-gate-a-speech-prose.ts`: item 8.
- `tests/live-session/v688-gate-a-web-tables.ts`: item 8 (and item 2's tables).
- `tests/mounted-ui/v688-gate-a-setup-card.tsx`: item 9.
- `tests/live-session/v688-gate-a-analyst.ts`, `tests/mounted-ui/v688-gate-a-proposals.tsx`, `tests/provider-wire/v688-gate-a-commits.ts`: item 2.
- `scripts/probe/afm-3.test.mjs` (item 0) and `tests/support/voice-input/scenarios.swift` row `E11b-capture-diag-converter` (item 1, runs on a Mac).

Changed expectations:

- `tests/live-session/v6873-checkup-skills.ts`: six multi-turn cases plus three identity cases (item 4).
- `tests/live-session/v688-p1b-profiles.ts`: gained `handUpOffer: 'prompt'` (item 6).
- Tab names: `tai-tuning-workspace`, `tai-companion`, `v6863-test-lab-nav`. Labels: `v684-tai-stage`, `v684-r1-usage-pacing`, `v6874-transcript-sheet`, `v6862-capability-surfaces`, `tai-memory-panel`. Each cites Ty's 11-22 ruling (item 9).
- `tai-model-cards`: two rules may read the card colour, was one (item 9).
- `v688-gate-c-rail-layout`: new proof for the working-mode tint (item 9).

## Verification (Linux container, on the tree that was pushed)

- `npm run test:quick -- --pre-push --base HEAD`: **PRE-PUSH PASS**: the boot check (62 views visited, 0 failed) and 139 test files; 7 are NOT RUN (they compile Swift and need macOS). 238 test files are left to the push: the sandbox Mac's `sandbox-ci` runs the full selection. Read its verdict before pulling. For the milestone run: `tests/support/rail-layout/entry.tsx` reads UNCOVERED (a test support file).
- Typecheck and build: clean (the boot check's build includes the typecheck). Preflight: `PREFLIGHT_METADATA_PASS`. Repository hygiene: OK.
- Script tests (`node --test`, probe kit, native twins, GitHub boundary): all pass.
- One protected test caught a fault before the push: `v686-shortcuts-boundary` (no Hub surface may reach Shortcuts). The New models card imported the packet runner, which reaches the capability dispatcher. Fixed at the cause: the card only leaves a request (`analyst/runs.ts requestPacketRun`) and TIA's host (`TaiAppHost`) runs it. The test is unchanged.
- Not compiled here: every Swift change (LocAI Voice capture record, LocAI Senses `respond` turn line and `decide` counts, `AppleTurnProfiles.swift`, the evaluation package). If `AppleTurnProfiles.swift` does not typecheck on the Mac the profiles do not run and each turn's record says "not-compiled": check the native build report after the pull.


## Checkpoint A (about 15 minutes, no spend; after the pull)

1. Pull, quit and restart LocAI. Working mode Auto.
2. Today shows "TIA's proposals". After a timer beat with no conversation live (up to 15 minutes after start; the clean-up runs at most every 6 hours) it shows at least one proposal with its evidence, or "Nothing to propose right now". File as a ticket opens the New ticket sheet prefilled (Create or Discard). Make a draft job opens a Hub draft that is not run.
3. Hub › Squad › New models › GPT-6.2 Astra (or another detected model): press "Ask TIA to gather the facts" (web pages on in What TIA can do). Every field has a source link and read date, or "unknown after looking". Price reads "not confirmed yet".
4. A typed conversation: "Who are you?" · "thanks" · "What time do the Pittsburgh Steelers play next?" · "Why does a minor key sound sad?". She is TIA; "thanks" is answered by Apple; the game time has no invented extras; the minor-key answer is short and spoken as sentences. Not expected yet: "What am I building above my desk?" (item 3 is not built).
5. Echo: with the Yeti (echo cancellation locked off), two spoken turns are heard and her reply never comes back as a turn (the echo-tail drop). With the webcam as the Mac's default input and echo cancellation on, two spoken turns are heard.
6. The settings rail shows "How TIA is set up"; the Test Lab tabs and labels read TIA; the working-mode buttons are tinted.
7. The probe re-run: `npm run probe -- --stage afm-3 --only afm3-about-ty --sha <tip>`.

