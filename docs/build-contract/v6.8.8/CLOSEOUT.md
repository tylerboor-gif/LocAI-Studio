# v6.8.8 "TIA" - close

Only the closing check is written so far. The rest of the close is written after it.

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
- **Gate 0:** Ty's check at the end of [GATE_0](GATE_0.md#owner-check): about 8 minutes, one small paid job, a few cents. Its spoken job is an ordinary Hub job.
- **Gate 0b:** Ty's check at the end of [GATE_0B](GATE_0B.md#owner-check). Its item 4 (the `hub-tai` probe) is heard on your next natural Hub job. It is not asked for here.
- **Gate C:** Ty's check at the end of [GATE_C](GATE_C.md#owner-check): about 3 minutes, free.

### E. One Qwen check-up, after the last prompt change

Conditions: no conversation open, Qwen and Apple Intelligence both ready. Leave the Mac alone until it says "Check-up finished." A voice conversation pauses it.

Hub › Decision Lab › TIA's models › Overview › "Run a check-up · <time>". The button shows the time. The same run is also under Skills › Quick check-up. "Carries a conversation" on Apple should show the three identity cases (i01 to i03).

Paste your results (receipts, the exported files' names, what you saw) into the builder session.

## What happens next

Small, bounded fixes go in at their cause, from what the closing check shows. Anything else is carried to v6.8.8.1. Then the close itself: version 6.8.8 "TIA", the archive branch, the pull request.
