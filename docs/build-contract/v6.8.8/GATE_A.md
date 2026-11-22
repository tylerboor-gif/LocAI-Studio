# v6.8.8 Block A, Gate A: TIA as analyst, packets, and the last conversation and turn-taking fixes - report

**Gate.** Gate A (Block A, plus the build's last conversation and turn-taking fixes). Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.
**Linux only. Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is not compiled in the Linux container; the sandbox Mac compiles LocAI Voice and LocAI Senses on push.

**Status: first push (items 0 and 1) built. Items 2 to 9 are being built on top of it. NOT RELEASED · NOT QUALIFIED.**

## First push: two things Ty can run now

### Item 0: a routing-decision field for questions about Ty (probe, measures only)

- **Why.** `ownThings` (hybridBrain.ts) is "nothing recalled, not fresh, not frontier". On Ty's checks it was true on "Who are you?", on the minor-key question and on the Steelers turn, so it keeps the cloud and the clarifying escalation away from ordinary general questions. Item 3 replaces it with a field the routing decision itself fills. This part measures that field first; nothing in the app reads it yet.
- **What it runs.** Stage `afm-3`, new part `afm3-about-ty` (no owner step, under three minutes, no spend). The app's own decision (its instructions and `ROUTER_SCHEMA`, temperature 0, Permissive guardrails, which is Ty's setting) with one field added last: `about_ty`, "True if the question is about Ty's own life, things, plans, preferences or history: something only he, his memories or his own data could answer." It asks 12 fixed questions three times each, six about Ty and six not (one of those says "I" and is still not about him), and `afm3-fresh-field`'s 12 questions three times each with the field added.
- **Numbers on the receipt (counts and times only).** `aboutRight` and `otherRight` out of 18; `about1Right` … `about6Right` and `other1Right` … `other6Right` out of 3, in the order the questions are listed in `afm3-lib.mjs`; `freshRight` and `staleRight` out of 18 (does `needs_fresh_information` stay right with the field added); `aboutCalledFresh` (about-Ty questions the decision would send to the web); `ranPermissive` out of 72; `medianMs`, `worstMs`; `errors`.
- **Ty's step.** Terminal, LocAI-Studio folder, after a pull and with LocAI running:

  ```bash
  npm run probe -- --stage afm-3 --only afm3-about-ty --sha <tip>
  ```

  Paste the receipt into the builder session. Item 3 is built from it.

### Item 1: what the capture record now says with echo cancellation on (diagnostics only)

- **Why.** With echo cancellation on, Ty's screen showed four device channels moving and a recognizer signal of 0. `openInputGraph` turns voice processing on before the formats are read, the tap takes whatever format the input gives, and `onBuffer` builds a converter from that format (4 channels with voice processing, 2 without on the webcam) to the recognizer's 16 kHz mono with no channel map or downmix set. The cause is not read yet. Nothing about capture, conversion or turn-taking changed in this push.
- **New in the capture record (`levels.capture`, numbers and codes only).** `voiceProcessing`; `latestBufferFormat`; `channelRmsMilli` and `channelPeakMilli` (per tap channel, up to 8); `converterInput` and `converterOutput` (rate, channels, interleaved, sample format); `converterInputLayoutTag`; `converterChannelMap`; `converterDownmix`; `lastConvertStatus` and `convertStatusCounts`; `outRmsMilli` and `outPeakMilli` (the level of what the recognizer was handed); `zeroFrameOutputs`; `silentOutputWhileInputMoves`. `yieldedFrames`, `converterErrors` and `lastConverterError` were already there.
- **Reading it.**
  - The tap is silent on every channel: every `channelRmsMilli` value is under about 0.5.
  - The converter fails: `converterErrors` above 0, or `convertStatusCounts.error` above 0, or `converterInput` is null.
  - The converter turns a live input into silence: a channel is loud in `channelRmsMilli`, `outRmsMilli` is about 0 and `silentOutputWhileInputMoves` is close to `yieldedBuffers`. If the channel the converter reads (`converterChannelMap[0]`, or channel 0 when the map is empty) is the loud one, it is the mapping; if that channel is quiet and another is loud, the processed voice is on a channel the converter ignores.
  - The converter is fine and the loss is after it: `outRmsMilli` well above 0.5 and `recognizerResults` 0.
- **Ty's step (about 3 minutes, no spend).**
  1. Pull, quit and restart LocAI.
  2. Turn echo cancellation on (the existing toggle). Choose the Blue Yeti in the mic pill.
  3. Start a voice conversation, say two sentences, and end it.
  4. Open Hub › Test Lab › TAI Voice while LocAI Voice is still running, and on the "Mac acceptance · voice closure" card press **Export calibration report**.
  5. Do steps 2 to 4 again with the webcam microphone chosen.
  6. Send both files (`locai-voice-calibration-…json`) to the builder session. They hold numbers and codes, no audio and no words.
- **Not proven here.** The two Swift files are not compiled on Linux. What `converterChannelMap` reads after a 4-to-1 construction is not known (it may be empty, meaning the converter's own default).

## Tests (first push)

- `scripts/probe/afm-3.test.mjs`: the stage lists the new part; `h. about-ty` runs the part through a fake launcher (72 decisions, temperature 0, the app's instructions, Permissive, the field last) and checks its counts and that the receipt is numbers only.
- `tests/support/voice-input/scenarios.swift`: row `E11b-capture-diag-converter` (runs on a Mac).

## A hygiene limit raised (for Ty to know)

`docs/build-contract/v6.8.8/` reached 403 KB with this report; the hygiene check allows a build folder 400 KB unless the allowlist names it. `scripts/artifact-guard-allowlist.json` now names v6.8.8 at 700 KB, the same exception v6.8.6.5 has. The check itself is unchanged. If Ty would rather move older gate reports out, say so and the entry comes out again.
