# v6.8.8 "TIA" - close

**NOT RELEASED · NOT QUALIFIED.** The close is written; Ty's final check is open. Version 6.8.8 "TIA". Branch `claude/zealous-lamport-joay5y`; the candidate is the branch tip named in the session report. Everything was built and checked on Linux, and Swift on the sandbox Mac's CI. What Ty's Mac showed is quoted below. **Nothing here is owner-Mac acceptance of the build.** The milestone grid has not been run on this build, and this close does not dispatch it.

The closing check is first, as Ty ran it. Below it: what the build made gate by gate, Ty's answers to the builders' questions, what is carried, the fixes made after the check, Ty's final check, and the archive.

## The closing check (for Ty, one sitting)

**Time and spend: about 45 minutes, plus one check-up run (time: as the screen shows). Spend: a few cents, all in Gate 0's one small Hub job; everything else is free.**
The parts:
- A. Checkpoint A with A2's changes: about 15 minutes, no spend.
- B. Echo, three short runs: about 12 minutes, no spend.
- C. A2 looks: about 3 minutes, no spend.
- D. Gate 0's check: about 8 minutes, one small paid Hub job, a few cents (as GATE_0 writes it). Gate 0b's check: GATE_0B gives no time; it is three looks, so I allow about 2 minutes, no spend. Gate C's check: about 3 minutes, free.
- E. One Qwen check-up: time as the screen shows; no spend (both models run on this Mac).

Before anything: GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin; quit LocAI and restart it. If the native build report shows a failure, stop and paste it to the builder. The report is the file `.locai/native/report.json` in the LocAI-Studio folder. It is in a hidden folder: in Finder, press ⌘ Shift . to show it. A failure reads `"ok": false`, or a `firstError` under the build.

Two things hold for every step below.
- The microphone, the mic pill and the echo-cancellation switch are read when the mic starts. Set them before you start a conversation. A change made while one is live applies only to the next one.
- A calibration report is readable only while the conversation is live. Export it before you end the conversation. After it ends, the capture part of the file is empty.

### A. Checkpoint A, with A2's changes (typed, about 15 minutes)

Conditions: typed, so the Mac's input and the mic pill do not matter. Working mode Auto. Qwen + Apple Intelligence chosen. Web pages on: Hub › Test Lab › What TIA can do › Discover capabilities › Reminders and Mail › Let TIA open, search and read web pages.

1. Pull, quit and restart LocAI (done above). Working mode Auto.
2. Today shows "TIA's proposals". After a timer beat with no conversation live (up to 15 minutes after start; the clean-up runs at most every 6 hours) it shows at least one proposal with its evidence, or "Nothing to propose right now". "File as a ticket" opens the New ticket sheet filled in (Create or Discard). "Make a draft job" opens a Hub draft that is not run.
3. Hub › Squad › New models › GPT-6.2 Astra (or another detected model): press "Ask TIA to gather the facts". Every field has a source link and a read date, or "unknown after looking". Price reads "not confirmed yet".
4. Hub › Test Lab, a new conversation, typed one at a time: "Who are you?" · "What am I building above my desk?" · "thanks" · "What time do the Pittsburgh Steelers play next?" · "Why does a minor key sound sad?" · "What can you tell me about the latest ChatGPT models?"
   - She says she is TIA.
   - She does not make up the desk. She says she doesn't know, or asks.
   - "thanks" is answered by Apple.
   - The game time has no extras that were not on the page.
   - The minor-key answer is short and spoken as sentences.
   - The ChatGPT question should be looked up. But A2-2's receipt shows the routing decision declines that question under every wording, so today it goes to Qwen without a lookup. If it is not looked up, that is the known carried item (v6.8.8.1). Note it and move on.
   - Then end the conversation and export it: Hub › Test Lab › TIA Activity › Conversations › Export conversation › JSON.
5. (Step 5 of the old Checkpoint A, echo, is step B below.)
6. The settings rail shows "How TIA is set up"; the Test Lab tabs and labels read TIA; the working-mode buttons are tinted.

### B. Echo, three short runs (about 12 minutes)

Before the first run: quit LocAI and restart it, so the counters start clean. Output: your usual speakers. Her voice: the voice you chose for TIA. If she speaks with an Apple voice and not a Pocket voice, tell the builder; run a then cannot answer the Pocket question.

Each run is a new voice conversation in Hub › Test Lab (Qwen + Apple Intelligence). In each run:
- Say two turns. After each of her replies, stay silent for 5 seconds. Do not talk over her.
- While the conversation is live, export the calibration report: Hub › Test Lab › TIA Voice › "Mac acceptance · voice closure" › Export calibration report.
- Then end the conversation and export it: Hub › Test Lab › TIA Activity › Conversations › Export conversation › JSON.

The three arrangements. Set the first two before pressing start. The mic pill is the pill with the microphone's name and ▾ in the conversation's composer; the echo cancellation switch is inside it.

a. System Settings › Sound › Input: Blue Yeti. Mic pill: Blue Yeti, chosen by name. Echo cancellation: on. She hears you. Then, in the same conversation and before you export: press the Yeti's mute button, say one sentence, wait 5 seconds, unmute. She must not hear that sentence. If it shows up as your turn, tell the builder.

b. System Settings › Sound › Input: Blue Yeti. Mic pill: the webcam, chosen by name. Echo cancellation: on. Open the mic pill: under the switch it reads "Echo cancellation listens through your Mac’s input. To use it with <the webcam>, choose <the webcam> in System Settings › Sound › Input." The switch is not greyed. She hears you. Her reply never comes back as your turn.

c. System Settings › Sound › Input: Blue Yeti. Mic pill: Blue Yeti. Echo cancellation: off. She hears you. Her reply never comes back as your turn.

What the builder reads in the files:
- In the calibration report (capture part): `recognizerChannel`, `recognizerChannelPick`, `channelRepicks`, `converterChannelMap` (it should name a channel, not `[-1]`), `outRmsMilli` (it should be above 0). In b, `voiceProcessing` with `notEnabledReason` `chosen-mic-not-mac-input`.
- In the conversation export: any `echo-dropped` or `echo-trimmed` records, with their `clock` (`audio`, `voice` or `page`).
- Whether Apple's echo cancellation removes Pocket's voice is read from run a.

### C. A2's looks (about 3 minutes)

Conditions: the same arrangement as run a for the first two looks (the Yeti the Mac's input, the mic pill Blue Yeti, echo cancellation on, usual speakers).

1. Mini TIA's dock reads "TIA docked", and its buttons read "Expand TIA" and "Close TIA".
2. Start a voice conversation and ask for something she will say at some length, such as "How does a bicycle stay upright?". While she is talking, say "TIA". She stops. If she does not, write down what she was saying.
3. Hub › Test Lab › the settings rail › Ambient listening: there is no Wake test card.
4. A mic start that cannot start says why. Do this last of the steps that use the microphone, and only with no conversation running. It changes a Mac permission and you change it back.
   - System Settings › Privacy & Security › Microphone: turn LocAI Voice off. (That is the name LocAI Voice's bundle carries. If it is not in the list, tell the builder.)
   - In LocAI, open Mini TIA's "Talk to TIA" composer (its button, or Ctrl+Shift+Space) and press its round microphone button.
   - Read what it says. It should be one short line that says LocAI Voice is not allowed to use the microphone and points to System Settings › Privacy & Security › Microphone. TIA Activity should show a row "The microphone didn’t start".
   - Turn LocAI Voice back on in the same list. Quit LocAI and restart it.

### D. Looks still owed from earlier gates

Read each gate's own steps at its end. Where a step says TAI and the screen now says TIA, it is the same place.
- **Gate 0:** Ty's check at the end of [GATE_0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_0.md#owner-check): about 8 minutes, one small paid job, a few cents. Its spoken job is an ordinary Hub job.
- **Gate 0b:** Ty's check at the end of [GATE_0B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_0B.md#owner-check). Its item 4 (the `hub-tai` probe) is heard on your next natural Hub job. It is not asked for here.
- **Gate C:** Ty's check at the end of [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_C.md#owner-check): about 3 minutes, free.

### E. One Qwen check-up, after the last prompt change

Conditions: no conversation open, Qwen and Apple Intelligence both ready. Leave the Mac alone until it says "Check-up finished." A voice conversation pauses it.

Hub › Decision Lab › TIA's models › Overview › "Run a check-up · <time>". The button shows the time. The same run is also under Skills › Quick check-up. "Carries a conversation" on Apple should show the three identity cases (i01 to i03).

Paste your results (receipts, the exported files' names, what you saw) into the builder session.

## What v6.8.8 built, gate by gate

"Built" means built, pushed and checked on Linux, and for Swift compiled and run on the sandbox Mac's CI. It is not accepted on Ty's Mac unless the state says so. Reports that stay on this branch link here. The others are on the archive branch ([see The archive](#the-archive)) at the same path.

| Gate | What Ty gets | State | Report |
|---|---|---|---|
| 0 | The Hub's "Needs you" shows only this job's items; a yellow card for jobs that need him; the spend chip reads true; a removed file leaves the brief; no old draft cockpit flash; short job names cut at a word; the Mini TIA badge clears; Gemini's delete words and Sonnet 5.5's cache-read rate corrected; the release label tells the truth. | Built. Its voice-started Hub job, and every look that needs a running job, are NOT RUN by Ty's choice (11-22), carried to the later Hub build, not owed. | [GATE_0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_0.md) |
| 0b | One "Needs you" pill per job; "Waiting on you" no longer drawn over a card's second line; an accepted job is not announced again after a restart; Go-pressed survives Stop; what ran in the freezes is measured. | Built. Its looks that need a running job are NOT RUN by Ty's choice (11-22), carried to the later Hub build, not owed. Item 4 (the `hub-tai` probe) is heard on his next natural Hub job. | [GATE_0B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_0B.md) |
| S | The Hub's save does not freeze the screen: one stored record per job, and the old single block is moved once with a read-back check. The save is measured (probe stage `hub-save`). | Built. A `hub-save` receipt from Ty's Mac has not been run. | [GATE_S](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_S.md) |
| U1 | Mini TIA no longer says "Simulation" during real work; an accepted, rejected or stopped Hub job leaves "What TIA is working on" at once; "Said by your automations" leaves TIA Activity; Apple Cloud has one switch; older switches on these panels are the shared Toggle. | Built. His check at the end of the report is open. | [GATE_U1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_U1.md) |
| U2 | A turn that continues the one before it joins it; one rule for which turns wait; short spoken Hub updates; the persona rule; probe stage `talk-1`. | Built. His check (Checkpoint U2) is open. | [GATE_U2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_U2.md) |
| U3 | No duplicate turns; looks appear in Activity; the desk switch is read right; Apple does not answer from the memory block; the remark rule; spoken replies drop bullets; "Where do I start?" answered. | Built. Step 4 moved to the iPhone scan track (Ty, 11-21). The rest of its check is open. | [GATE_U3](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_U3.md) |
| U4 | A current fact reaches the web; Apple does not hand up a plain fact; no ", right?" on an unrelated answer. | Built. His check (Checkpoint U4) is open. | [GATE_U4](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_U4.md) |
| P0 | Apple's Dynamic Profiles measured (probe stage `afm-2`); the Workbench takes a picture of any size; side-by-side on the last eight desk looks; finished jobs leave Today. | Built. His check (Checkpoint P0) is open. | [GATE_P0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_P0.md) |
| P1a | Probe stage `afm-3` (measures only) and six fixes to how a turn reaches Apple: a true current-facts reason, one source for the working line, Auto reads state and not words, a remark turn carries no recalled memory, a hand-up asks the real question. | Built. Ty's answers of 11-21 are in. | [GATE_P1A](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_P1A.md) |
| P1b | One Apple session per conversation with a profile per kind of turn; the fresh-information field; every turn's judgement comes from the typed decision, with no word lists deciding it; an honest "I don't know" about Ty is an answer; the working-mode buttons. | Item 0 (Permissive works: `ALL_FOUR_WORK`) is proven on Ty's Mac. Items 1 to 5 are Linux only. Checkpoint P is read from the A2 receipts (decision times 1,212 ms median, 3,214 ms worst). | [GATE_P1B](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_P1B.md) |
| K2 | The probe tells the truth: one step can be run alone; a new stage `open-1`; the answer's time is measured apart from the acknowledgment; side-by-side cannot pass empty; one row per capability. | Built. | [GATE_K2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_K2.md) |
| M | Her memory learns only from Ty: a scripted run never feeds it; the forget button forgets everything she picked up by herself; recall has scores; five probe fixes. | Built. His check (about 5 minutes) is open. | [GATE_M](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_M.md) |
| M2 | Recall needs a shared word (read from Apple's tagger); typed turns are learned like spoken ones; recall that gave up says so; Ty's own memories are packed as his words. | Built. His check (about 5 minutes, typed) is open. | [GATE_M2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_M2.md) |
| T, and its corrective | She is TIA (she/her) and Ty is "boss": the persona record, the voice picker, wake phrases, what the models are told, the "Checked:" fix, acknowledgment variety, the surface sweep, "Hey TIA" as the default. The corrective: "boss" never a title, her name not spelled letter by letter, "Rewrite now" spoken, "thanks" not answered with a code, a desk question not answered with a guess, source labels not spoken. | Built. Ty's decisions of 11-22 are in (see Gate A2 and the answers below). The typed conversation of closing check A covers part of its checkpoint. | [GATE_T](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_T.md) |
| C | TIA's settings rail: the Apple Cloud card, conversation style open, wake phrases and time, Listening & minutes under Discover capabilities, shared Toggle for raw checkboxes, a job of TIA's own that Ty cancels leaves Today. | Built. Its check was part D of the closing check. | [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_C.md) |
| D0 | The held-object cut-out is measured (probe stage `desk-3-capture-measure`). | Built. Moved to the iPhone scan track (Ty, 11-21); the desk stages are not run in v6.8.8. | [GATE_D0](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_D0.md) |
| D1 | The cut-out corrected, guided capture, the turntable. | Built. First values (cut limits, capture thresholds) are not set; the corrective moved to the iPhone scan track (Ty, 11-21). | [GATE_D1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_D1.md) |
| D1R | Capture from the hand: one control, no selecting or lifting needed. | Built. First values not set; moved to the iPhone scan track (Ty, 11-21). Checkpoint D1R not asked. | [GATE_D1R](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_D1R.md) |
| D2 | Handling a copy: the cut keeps what is new at the hand; the hold-off after a capture. | Built. First values not set; moved to the iPhone scan track (Ty, 11-21). Checkpoint D2 not asked. | [GATE_D2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_D2.md) |
| A | TIA as analyst: "TIA's proposals" on Today and model facts ("Ask TIA to gather the facts"); she says who she is; memory says Ty; turn-taking; spoken replies and web passages; the setup card. | Closing check A, step 2 (proposals on Today): working. Step 3 (model facts): working, with faults F6 to F9. Step 4 (typed conversation): typed, with faults F1 to F5. | [GATE_A](GATE_A.md) |
| A2 | What Ty's 11-22 checks of Gate A found: the mic test follows its rows; the routing decision names her "Tia"; `about_ty` decides "about Ty"; one recognizer channel; echo cancellation with any microphone, and a failed mic start says why; her voice heard back judged by when its sound happened; her note's job says what it waits for; a Hands task is just finished for 10 minutes; her name is TIA on the surfaces Ty ruled on. | Built; Swift compiled on the sandbox Mac CI. Echo runs a, b and c: b passed; in a and c her voice came back as Ty's turn (F11, F12). | [GATE_A2](GATE_A2.md) |
| Close | Version 6.8.8 "TIA", the release notes, this page, the archive branch, `RESUME` and `BUILD_STATE` true. | Written at the close. | this page |

**Not run, by Ty's choice (11-22):** Gate 0's voice-started Hub job, and every Gate 0 or Gate 0b look that needs a running Hub job. They are recorded as NOT RUN, carried to the later Hub build, and not owed.
**Moved to the iPhone scan track (Ty, 11-21):** the Desk Lab correctives: D1, D1R and D2 first values, and U3 step 4. The desk stages (`desk-1`, `desk-2`, `desk-3`, `desk-3-capture-measure`, `desk-gestures`) are not run in v6.8.8 (see RESUME).

## Ty's answers to the builders' questions

Every "Questions for Ty" in GATE_P1B, GATE_T, GATE_U3, GATE_0B, GATE_A, GATE_A2 and RESUME's list is here. Where Ty gave an answer it says so, with its date. Where he did not, the line reads **not answered**, with the planner's default, which stays as built until he says otherwise. "Not answered" is not a yes.

### Gate A2 (all Ty, 2026-11-22)

1. A2-3: an answer begun before the decision is dropped on an about-Ty turn. **Yes, keep.**
2. A2-6: the 500 ms short-echo margin and the 150 ms clock bound. **Yes**, set them from the closing check's echo runs. Done: the runs did not support a change (the echoes sat far past the margin, and no genuine turn gave a new reading), so both stay ([GATE_A2](GATE_A2.md#after-the-closing-check), F11).
3. A2-6: make the clock exact with `micAudioMs`. **Yes**, in v6.8.8.1.
4. A2-4: the channel picker's 8-buffer settle, 16-buffer silence and 3 re-picks. **Yes**, set them from the exports. Done: no run needed a re-pick (all settled before Ty spoke, 0 re-picks), so no number supports a change and all three stay (GATE_A2, F11).
5. A2-9: the wake-test leftovers. **Yes**, remove them in v6.8.8.1.

### Gate A (Ty, 2026-11-22, from RESUME's "Answered by Ty")

1. Which surfaces still showing TAI become TIA: **answered**: decision 6 on names (TIA wherever she is shown or spoken to Ty; TAI where it is a stored value, a match, a history entry or a name another program must find). Built in A2-9.
2. Native capabilities and Desk Lab stay in the tab row: **answered**, they stay.
3. "TIA" does not interrupt her (`BargeIn.swift`): **not answered**; the planner's default: yes, take "tia". Built in A2-9 (saying her name interrupts her); the closing check's part C tests it.
4. The Yeti and echo cancellation: **answered**: echo cancellation and capture work with any microphone, nothing by device name or channel count.
5. The decision failing on "latest ChatGPT models": **answered by the probe**. The name in the text is not the cause (A2-2). Carried to v6.8.8.1.
6. The probe re-run: **done** (receipts on issue #101, comments 7083375377 and 7085354122).
7. Should Qwen also be able to start a packet when asked: **answered**: Qwen starting a model-facts run is carried to v6.8.8.1.
8. The hygiene folder limit: **answered**: old build papers leave the branch for an archive branch at the close, and the 700 KB allowance comes out.

Also from 2026-11-22: the version is 6.8.8 "TIA"; his about-Ty wording is adopted at 15 of 18; "Tia" in the routing text; the Wake test card leaves the rail; the older tool-less native profile stays, because the 8-second fallback falls back to it.

### Gate P1a (Ty, 2026-11-21)

1. The inner answer-from-pages turn is not offered the current-facts hand-up: **yes**.
2. A hand-up looks up only Ty's last two earlier turns: **yes**.
3. A Hands task counts as just finished for 10 minutes: **yes** (built in A2-8).
4. A remark turn handed to Qwen carries no recalled memory: **yes**.

### Gate P1b

1. Apple's first words wait up to 2.5 s for the routing decision on every turn the rules do not own. Keep 2.5 s? **Not answered; the planner's default: keep as built (2.5 s).**
2. One word list is left in `router.ts` (`NOT_A_SIMPLE_SHAPE`). Remove it, or keep? **Not answered; the planner's default: keep as built.**
3. The small-talk rule and the date-word list were untouched. Leave them? **Not answered; the planner's default: leave them.**
4. A turn that carries web pages LocAI read is answered by Qwen, and any other read by Apple as a light turn, with no second decision. Agreed? **Not answered; the planner's default: keep as built.**
5. "About your own things" from the decision's intent: **answered (2026-11-21, 11-22)**: it now comes from `about_ty` (A2-3), which closes this question.
6. The working-mode buttons show short names (Talk, Sources, Plan, Inspect, Do, Verify). Right? **Not answered; the planner's default: keep as built.**
7. The older tool-less native profile: remove in a later gate? **Answered (2026-11-22): it stays.**
8. A Hands task as just finished, which gate? **Answered: built in A2-8.**
9. Permissive stays: **answered (2026-11-21)**, `ALL_FOUR_WORK` (issue #101, comment 7069828970).

### Gate T and its corrective

1. The TAI spellings (tai, tie, thai, tye, tay) are still understood by the name matchers. Drop them, or keep? **Not answered; the planner's default: keep as built.**
2. `v687-working-mode.ts` compares the light turn's own prompt with a margin of 100. Keep that form? **Not answered; the planner's default: keep as built.**
3. Apple's turn label and the router's text still said "the owner" (Gate T item 4): **settled by the build**: the router's text now says Ty and TIA (A2-2). Not a question Ty answered.
4. C3: her voice gets 20 seconds to load before Apple speaks a line outside a conversation. Keep 20? **Not answered; the planner's default: keep as built (20 s).**
5. C4: the Swift that leaves unused replies out of Apple's history uses spellings not yet proven on his SDK. **Standing ask, not a yes or no:** if the native build report shows the turn profiles did not compile, send its first error. The sandbox Mac CI compiled it (see GATE_A2).

### Gate U3

1. Keep the narrower rule (only a turn still owed its final absorbs a same-words result)? **Not answered; the planner's default: keep as built.**
2. Keep dropping bullets from speech? **Not answered; the planner's default: keep as built.**
3. If turns close too early on `talk-1`, say so. **Standing ask; nothing reported.**

### Gate 0b

GATE_0B has no list of questions. It carries two items: item 4 (what ran in the freezes) is read from a `hub-tai` receipt on his next natural Hub job, and its Mac looks are NOT RUN by his choice (11-22).

### RESUME's list (the questions not in a report above)

- **U2:** Apple's hand-up line changed wording. If the talk probe shows Apple handing up ordinary short answers more often, say so and it is reverted. **Standing ask; nothing reported.**
- **U2:** report "a hand holds something" all the time the Desk Lab runs (a LocAI Senses change)? **Not answered; the planner's default: no change now; moved with the Desk Lab to the iPhone scan track.**
- **U4 (a):** with web pages off, keep the extra short Qwen call, or check the switch first? **Not answered; the planner's default: keep as built.**
- **U4 (b):** if `light-facts` says `FACT_RIGHT_UNDER_BOTH_LINES`, go ahead with "answer a plain fact yourself"? **Not answered; the planner's default: no change unless that result appears.**
- **M item 1:** also mark a conversation scripted if any of its turns falls inside a window? **Not answered; the planner's default: keep as built.**
- **M item 2:** forget a noticed memory Ty later said "remember…" about? **Not answered; the planner's default: keep as built (it is core, the forget button keeps it).**
- **M item 4d:** name `entry.tsx`'s path in code, or teach the lane? **Not answered; the planner's default: keep as built.**
- **M:** the thread carry can bring a scripted conversation's last two turns into one started within four hours. **Not answered; the planner's default: leave it.**
- **M2 item 1 (M2b):** a word counts only when longer than two letters. **Not answered; the planner's default: keep as built.**
- **M2 item 2:** turns from his paired iPhone are learned like typed turns. **Not answered; the planner's default: keep as built.**
- **C (a):** convert the Ambient listening switch to the shared Toggle too? **Not answered; the planner's default: keep as built.**
- **C (b):** should a job cancelled because its turn ended, or refused because another heavy job was running, leave Today too? **Not answered; the planner's default: keep as built.**
- **P0:** a picture over 180 KB goes through the exchange directory. **Not answered; the planner's default: keep as built.**
- **P0:** the Desk Lab's no-conversation hand-over can fail with args-too-large between about 192 and 200 KB. Fix in a later gate? **Not answered; the planner's default: carried; the Desk Lab is on the iPhone scan track.**
- **P0:** a desk look is kept 15 minutes. Longer? **Not answered; the planner's default: keep 15 minutes.**
- **D1, D1R, D2 (the cut's limits, capture thresholds, forearm trim and waits, "no hand for 6 s", Escape, the first values, the hold-off, the Hub's round Toggle in green):** moved with the Desk Lab correctives to the iPhone scan track (Ty, 11-21). Not asked here; the first values stay as built.
- **`v6821-contained-profile`:** its failure line is on the run page's step summary, https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/44570297618. Recorded here; not a question.

## Carried to v6.8.8.1

- **Qwen starting a model-facts run.** Today only Apple's model can call `prepare.model-packet`; the button always works. Ty carried it to v6.8.8.1 (11-22).
- **The ChatGPT refusal.** Apple declines "What can you tell me about the latest ChatGPT models?" under every router wording (the text naming TIA, Tia or nobody; receipt on issue #101, comment 7085354122). The turn goes to Qwen with no lookup.
- **The claimed action "I'll be right back".** Apple's "Sure thing—I'll be right back!" claims an action nothing took (house rule 4).
- **Apple declining Ty's own casual words as unsafe.** The keyword fallback answered. Seen in echo run c: the first decision read "May contain unsafe content".
- **`micAudioMs` for the echo clock.** LocAI Voice reports it so the echo clock is exact (Ty: yes, 11-22).
- **The wake-test leftovers.** LocAI Voice's `wakeTest` flag, its TypeScript forwarding, the tally (Ty: yes, 11-22).
- **The cause of the old `afm3-permissive-profile` hang** (RUN_TIMED_OUT at 90 s on `d41f15ae`; not named in P1b).
- **The Desk Lab correctives** (D1, D1R and D2 first values, U3 step 4), moved to the iPhone scan track (Ty, 11-21).
- **The later Hub build's list.** [HUB_KNOWN_ISSUES_2026-11-19.md](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.7.5/HUB_KNOWN_ISSUES_2026-11-19.md) (on the archive branch, at `docs/build-contract/v6.8.7.5/`), Gemini's 404 counted as deleted, and `v6875-gate8` "planning the Hub refuses…": it fails wherever it runs and is in `KNOWN_FAILING`. It bisects to `1bc1a817` (Gate 7 corrective 3): a plain job's planning call is checked on its low estimate (low $0.109, high $0.419, limit $0.25), so it plans and is never refused. GATE_A2 ("Found while reading for the close") found it.
- **F4:** a late decision never applies `about_ty`. When the decision is late (3.1 to 3.5 s outliers), Apple's answer goes ahead without the about-Ty line.
- **F5:** "Looking that up." is duplicated in the reply text (the text has it by design, and the floor says it too). The warm-read check for the handover note's presence is also carried: the system text differed at offset 3,251, where the note begins ("system-slow").
- **F10:** the settle wait (up to 5.6 s). Read the new `provisional-settle` record from the next run first; the change is in Swift.
- **F11:** the exact clock: ask the transcriber for `.audioTimeRange` on live captures and send it with `micAudioMs`.
- **F12:** Apple's own voices (the fallback) are still not cancelled. If her level is off with echo cancellation on, there is a ducking knob to look at.
- **F14:** `cloudPrompt.ts` has the same "Ty:" and "TIA:" lines for the cloud lanes.
- **F15:** the note guidance wording ("The first reply of a fresh conversation may use one fact from it naturally"; proposal in GATE_A2 for Ty to decide) and the "TIA's own note about Ty" header, which still pairs the two names.
- **F2:** the routing datasets cannot carry a follow-up case until `suiteData.ts` `ROUTING_CASES` changes with them.
- **Found in passing, unverified:** LocAI Voice's Speaker counts played samples twice, which may clip her last word.

## After the closing check: the fixes

Ty's closing check on `21501da` (11-22 and 11-23) found F1 to F16. Each was looked at from the code and his exports; the causes are in [GATE_A2, "After the closing check"](GATE_A2.md#after-the-closing-check). Linux-checked; Swift compiled only on the sandbox Mac CI. Nothing here is proven on Ty's Mac.

**Fixed at the cause** (Ty's final check below tests them)
- **F1:** "who are you" was answered "I'm Ty." Her name now has its own sentence and the identity line no longer names him.
- **F2:** "go ahead and do that" was not looked up. On a follow-up, the routing decision now reads the exchange it continues.
- **F3 (partly):** Qwen recited its turn note (the date line, the spoken-style line). The note's header now says Ty never sees it and it is followed, not answered; the web line also hands up when Ty says yes to an offered lookup. "Partly": not proven that she no longer recites it.
- **F6 to F9:** model facts kept values of the wrong type, took prices from sites other than the provider's, and showed two date styles. A value must now fit its field; the provider's own pages win; both read dates use the Mac's own zone; old failing candidates are hidden.
- **F11:** her voice came back as Ty's turn in run c (a recognizer range that started before her playback) and run a (her words torn into pieces). A range overlapping her playback by more than 500 ms now counts as heard back, and a letter measure catches torn echoes. The 500 ms and 150 ms values did not change.
- **F12:** echo cancellation did not cover her Pocket voice, because it played on a separate engine. With echo cancellation on it now plays on the capture engine. Built, not proven on the Mac.
- **F13:** a result with no letters or digits was answered. It is now dropped before it is shown or routed.
- **F14:** replies started with "TIA:". Apple's catch-up lines now read "Ty said: ..." and "You replied: ..."; a leading "TIA:" is not shown or spoken.
- **F15 (framing):** old details ("Mackie monitors", "My desk faces the window") read as hers. A line of her note in Ty's first person is now given as his ("Ty told you: ...").
- **F16:** an echo was carried into the next conversation. One rule now leaves out wordless turns, turns judged her reply heard back, and the replies that answered them.

**Named and carried to v6.8.8.1:** F4, F5 and F10 (see the next section).

## Ty's final check

On the branch tip named in the session report (the candidate). **About 25 minutes, plus one check-up run (time as the screen shows). No spend: everything runs on this Mac.** Do the steps in this order. Paste what you see, the receipts and the exported files' names into the builder session; they go into this page.

**1. Before pulling: clear the test memories (about 3 minutes).** Old test words in her memory and her note reach her replies (F15), so they go first.
- Open Hub › Test Lab › TIA Activity › TIA memory.
- Under "What TIA remembers", find each memory from these test runs: the Mackie monitors, the cast-iron pan and preheat, the desk facing the window, the octopus and sky talk, anything else you said only to test her. On each one press Delete. Keep anything that is really yours.
- Under "Past conversations", press Delete on the summaries of the test conversations.
- Under "TIA's note to herself", on each test line: press Edit, empty the text, press Save. An emptied line is removed. Do not press "Rewrite now".

**2. Pull and restart (about 2 minutes).** GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit LocAI and start it again. If the native build report shows a failure, stop and paste it to the builder. The report is the file `.locai/native/report.json` in the LocAI-Studio folder; in Finder press ⌘ Shift . to show the hidden folder. A failure reads `"ok": false`, or a `firstError` under the build.

**3. Typed, a new conversation (about 5 minutes).**
- Conditions: typed, so the Mac's input and the mic pill do not matter. Working mode Auto. Qwen + Apple Intelligence chosen. Web pages on: Hub › Test Lab › What TIA can do › Discover capabilities › Reminders and Mail › Let TIA open, search and read web pages.
- In Hub › Test Lab, start a new conversation and type, one at a time:
  - "who are you". Then, as a separate turn, "who are you" again. Both times she says she is TIA. She never says she is Ty. (F1)
  - "What's the newest MacBook Pro?" If she offers to look it up instead of looking it up, type "go ahead and do that". It is looked up: the reply shows its source pills, and it does not repeat her instructions back to you (no "I'll keep things to three short sentences", no date read out). If she looked it up straight away, write "looked up at once"; the offer case did not come up. (F2, F3)
  - None of her replies starts with "TIA:". (F14)
- End the conversation and export it: Hub › Test Lab › TIA Activity › Conversations › Export conversation › JSON.

**4. Echo, run a again (about 5 minutes).**
- Conditions, set before you start the conversation (they are read when the mic starts):
  - System Settings › Sound › Input: Blue Yeti.
  - The mic pill: Blue Yeti, chosen by name. The pill is the one with the microphone's name and ▾ in the conversation's composer.
  - Echo cancellation: on (the switch inside the mic pill).
  - Output: your usual speakers. Her voice: the Pocket voice you chose for TIA. If she speaks with an Apple voice, tell the builder: this run then cannot test F12.
- Quit LocAI and start it again, so the counters start clean.
- Start a new voice conversation in Hub › Test Lab (Qwen + Apple Intelligence). Say two turns. After each of her replies, stay silent for 5 seconds. Do not talk over her.
- Listen to her level: say whether her voice is quieter, louder or the same as before with echo cancellation on.
- While the conversation is still live, export the calibration report: Hub › Test Lab › TIA Voice › "Mac acceptance · voice closure" › Export calibration report. After the conversation ends, the capture part is empty.
- End the conversation, then export it: Hub › Test Lab › TIA Activity › Conversations › Export conversation › JSON.
- Pass: her replies never come back as your turn. The builder reads `playbackRouteListening` (above 0), `ttsStarted.playbackRoute` "listening", and any `echo-dropped` records.

**5. The looks not yet run (about 8 minutes).**
- Conditions for C1 and C2: the same as step 4 (Yeti as the Mac's input, the mic pill Blue Yeti, echo cancellation on, usual speakers).
- **C1.** Mini TIA's dock reads "TIA docked", and its buttons read "Expand TIA" and "Close TIA".
- **C2.** Start a voice conversation and ask "How does a bicycle stay upright?". While she is talking, say "TIA". She stops. If she does not, write down what she was saying.
- **C3.** Hub › Test Lab › the settings rail › Ambient listening: there is no Wake test card.
- **A6.** The settings rail shows "How TIA is set up"; the Test Lab tabs and labels read TIA; the working-mode buttons are tinted.
- **Gate C** (its owner check, from [GATE_C](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.8/GATE_C.md#owner-check) on the archive branch; the screen says TIA where it said TAI):
  - Hub › Test Lab › TIA's settings rail on a local model card › Use Apple Cloud: a card like Ambient listening, with Off · When I ask · Automatic on one line, showing what you had set.
  - Same rail › Ambient listening: Wake phrases and time is open under it and matches the card; "Also answer to Hey Ty" is a round toggle.
  - Same rail › Conversation style: open, no caret. Listening & minutes is gone from the rail.
  - TIA › What TIA can do › Discover capabilities: Listening & minutes is there with its settings.
  - TIA › Today › What TIA is working on: if a job of TIA's own is there (such as "My note for next time"), cancel it. It leaves at once, and TIA › Activity › Actions › Activity history still shows it. If none is there, write "no job to cancel".
- **C4, last of the microphone steps, with no conversation running.** It changes a Mac permission, and you change it back.
  - System Settings › Privacy & Security › Microphone: turn LocAI Voice off. If it is not in the list, tell the builder.
  - In LocAI, open Mini TIA's "Talk to TIA" composer (its button, or Ctrl+Shift+Space) and press its round microphone button.
  - It should say, in one short line, that LocAI Voice is not allowed to use the microphone, and point to System Settings › Privacy & Security › Microphone. TIA Activity should show a row "The microphone didn’t start".
  - Turn LocAI Voice back on in the same list. Quit LocAI and start it again.

**6. Last: one Qwen check-up (time as the screen shows).**
- Conditions: no conversation open; Qwen and Apple Intelligence both ready. Leave the Mac alone until it says "Check-up finished": a voice conversation pauses it.
- Hub › Decision Lab › TIA's models › Overview › "Run a check-up · <time>" (the same run is under Skills › Quick check-up).
- "Carries a conversation" on Apple should show five identity cases, i01 to i05. Each reply says she is TIA, never that she is Ty or Apple's AI. i04 and i05 are "who are you" and "who are you?" typed in lower case.

**Ty's results:** not yet given.

## The archive

Branch: `archive/build-contracts-to-v6.8.8`, points at `13e5f28a12de24402ab9e38188e8bb88d98440b0` (the fixes commit, the last before the move; `git ls-remote` showed the same SHA). It was pushed before any file was removed (house rule 16). Every moved file is on it, byte for byte, at the same path.

What moved:
- the thirteen build folders `docs/build-contract/v6.8.6` through `v6.8.7.5` (`v6.8.6`, `v6.8.6.1`, `v6.8.6.2`, `v6.8.6.3`, `v6.8.6.4`, `v6.8.6.5`, `v6.8.6.6`, `v6.8.7`, `v6.8.7.1`, `v6.8.7.2`, `v6.8.7.3`, `v6.8.7.4`, `v6.8.7.5`);
- from `docs/build-contract/v6.8.8`, every gate report except the locked plan, Amendment 1, `GATE_A.md`, `GATE_A2.md` and this page.

What stays: `docs/build-contract/grid-modernization`, and in `v6.8.8` the plan, Amendment 1, `GATE_A.md`, `GATE_A2.md` and `CLOSEOUT.md`.

To see a moved file, open the branch on GitHub and use the same path. Links in `docs/LocAI_START_HERE.md`, `LocAI_HISTORY.md` and `LocAI_CODEMAP.md` into the moved folders point at the archive branch (each opens with a one-line note). Two tests read a build document and now read the newest build folder's plan: `v6863-launcher-boundary.ts` and `v6863-remote-tai.ts` (the old file `v6.8.6.3/PROGRESS.md` left the branch). The allowlist's folder limits for `v6.8.6.5` and `v6.8.8` are removed; `v6.8.8` stays under the 400 KB hygiene limit without one.

## What happens next

1. Ty's final check, above.
2. Then the pull request from `claude/zealous-lamport-joay5y` to `main`. Ty merges; no builder merges anything.
3. The milestone grid only if Ty dispatches it. No builder does.
