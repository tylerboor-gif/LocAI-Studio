# v6.8.8.6 session 3 — Gate C: conversation and voice

Base: `fd5b8f26`. Branch `claude/exciting-lovelace-bouhrn`. Built and checked on Linux; nothing here is owner-Mac acceptance.

## C1 design (written before the code)

### What it does
When LocAI Voice is about to close a turn (the recognizer has been quiet for Ty's delay, and the input is no longer voiced or the voiced ceiling ran out: `VoiceTurnEngine.closeWhenQuiet`), it first asks Smart Turn whether Ty sounded finished.
- **Finished** (P(complete) ≥ 0.5): the turn closes now, exactly as today.
- **Not finished** (P(complete) < 0.5): the close is **held**. The hold ends on the first of these:
  - **new speech**: a new recognizer result re-arms the close timer, as any result does today. The next quiet close is scored again.
  - **the bound**: `SMART_TURN_HOLD_MS` = **1,500 ms** after the score came back. The turn then closes without scoring again.
- **No answer** in time, or any failure: the turn closes now, as today, and the close records why it was not scored.

### Where the model runs
- **In the launcher (Node, on the Mac).** It is the same scorer `npm run turn:trial` uses (scripts/turn-trial.mjs `scorer`, moved to `scripts/smart-turn.mjs` and shared): onnxruntime-node on the CPU and the Whisper feature extractor from @huggingface/transformers. Both are already installed, so **no npm install is needed**.
- **Model:** `.locai/models/smart-turn/smart-turn-v3.2-cpu.onnx`, the pinned file from `npm run turn:setup` (house rule 5: LocAI never downloads it).
- **Why not in LocAI Voice:** Swift has no ONNX runtime, and a Core ML conversion is a new artifact that would need its own check. The launcher already has the runtime, and Ty's trial measured it there: median **43 ms** per score.
- **Never blocks:** LocAI Voice does not wait on a thread. It sends one broker event and arms a timer:
  1. LocAI Voice sends a `turnScoreAsk` event: the turn id, an ask id, and the last 8 s of what the recognizer heard (16 kHz mono, 16-bit, base64; at most 256 KB).
  2. The launcher scores it and answers with the `turnScore` op: `{askId, complete, ms}`, or `{askId, error}`.
  3. A `SMART_TURN_WAIT_MS` = **100 ms** timer in LocAI Voice closes the turn as today when no answer has come.
- **Added latency:** at most 100 ms per close, by construction. Typically the score time plus one local socket round trip.
- **What leaves LocAI Voice:** the audio goes over the launcher's private socket only. It is never written to disk, logged or sent off the Mac. Never the words.
- **Who sees the event:** the page never does. The launcher answers `turnScoreAsk` itself and does not deliver it.
- **The 8 s of audio:** kept in memory only, and only while the switch is on (`TurnTrialRecorder`'s ring, a second instance that never writes a file).

### Memory cost
- **The model file:** about 8 MB (pinned; `turn-setup.mjs` accepts 1–60 MB).
- **In the launcher:** the onnxruntime-node session, the model and the feature extractor. The estimate is **30–60 MB**.
  - It is loaded once, at the first capture start with the switch on, and kept while LocAI runs.
  - It cannot be measured here: there is no model in this container, and the model is never downloaded here.
  - The scorer therefore measures itself on the Mac: the resident-memory rise across loading (`loadRssMb`) and its warm-up time. `turn-1` prints both.
- **In LocAI Voice:** one 8 s ring of 16-bit samples, 256 KB.

### The switch
- **"Wait if I sound unfinished (Smart Turn)":** one Toggle beside the voice timing controls (TIA › Voice, beside Calibration), **on by default**.
- **Where it is kept:** the launcher keeps it in `.locai/tai/smart-turn.json`. It reaches LocAI Voice at each capture start and at once when it changes, through the `smartTurn` op, as the tuning values do.
- **Off is exactly today's behaviour:** no ring, no event, no timer. The close path is the old code path, and the close note only says `smartTurn: "off"`.
- **On, but the model is missing or failed to load:** LocAI Voice is told `available: false` with the reason. Every close is then today's close, and records `unscored: <reason>`. The card shows the reason in words, for example "The Smart Turn model is not installed: run npm run turn:setup".

### What each close records
These fields go in the voice log's `close` note (served at `/tai/speech/voice-log`; turn-1 reads it) and on the `final` event as `smartTurn`:
- `smartTurn`: off, scored, or unscored;
- `score`: P(complete), to two places;
- `scoreMs`: the time from the ask to the answer;
- `held`: true or false;
- `holdEnded`: speech, bound, or none;
- `unscored`: why it was not scored: unavailable, timeout, error, or playback-turn (a turn heard while she talks is never held).

`turn-1` reports, from these notes:
- the counts of closes scored, held, held then ended by speech, and held then ended by the bound;
- the counts of closes not scored, by reason;
- the median `scoreMs`;
- the scorer's `loadRssMb`.

### What keeps working
- The trial recorder (`turnTrial` op, `.locai/tai/turn-trial/`) and `npm run turn:trial` are unchanged. The trial ring is its own instance and still writes a clip at each close.
- Ty's calibration values (partial 2,200 ms and final 1,400 ms) are not touched. The hold is in addition to them, and only when the model says "not finished".

### The bound, in numbers
- **Worst case for a held turn:** Ty's delay (2.2 s after a partial), plus at most 100 ms of scoring, plus the 1.5 s hold. That is about **3.8 s of quiet** before she answers.
- **A turn scored "finished":** about 2.25 s, as today plus the score.
- **Proposal:** the 1.5 s hold matches the gap a speaker leaves mid-thought ("and then… the other one"). Question for Ty, with this as the default.

### C1 status
- **Built:** `scripts/smart-turn.mjs` (the launcher half; shared with `scripts/turn-trial.mjs`, whose `npm run turn:trial` is unchanged), the launcher's `GET/POST /tai/speech/smart-turn` and the `turnScoreAsk` → `turnScore` answer in `scripts/locai-tai-services.mjs`, the fixture broker's `smartTurn` (available: false) and `turnScore` ops, `scripts/probe/probes/turn-lib.mjs` (the close counts below), the switch in TIA Voice (`SmartTurnCard`, "Wait if I sound unfinished", a Toggle; `nativeClient.smartTurnState` / `smartTurnSet`), and the Swift half (`BargeIn.swift`, `VoiceModule.swift`).
- **The Swift half was not compiled here.** There is no Swift on Linux. The CI Mac compiles it and runs the native simulations; nothing about the hold itself (the 100 ms wait, the 1,500 ms bound, "speech ends the hold") has run anywhere yet. The tests below prove the launcher's side and the counts only.
- **turn-1 reports** (`turn-lib.mjs turnMetrics`, from the voice log's `close` notes): `smartTurnOffCloses`, `smartTurnScored`, `smartTurnHeld`, `smartTurnHoldEndedBySpeech`, `smartTurnHoldEndedByBound`, `smartTurnUnscored` and its causes (`Timeout`, `Error`, `Unavailable`, `PlaybackTurn`, `NotAsked`, `NoAudio`), `smartTurnScoreMedianMs`, `smartTurnAsks`; and from the launcher `smartTurnEnabled`, `smartTurnAvailable`, `smartTurnLoadRssMb`, `smartTurnWarmMs`. Counts and milliseconds only.
- **The launcher route is covered on the CI Mac, not here.** No test harness starts `createTaiServices` with the fixture broker and posts to `/tai/speech/smart-turn` without the ttsLauncher; bug 1 above made even that import a problem; it is fixed, but no such harness was written. The mounted card test scripts the launcher's answers.

## C2: one reply per sentence
With C1, a reply already started for a close that then reopens is still cancelled as today. What else starts a reply too early:
- **The acknowledgment segment** of a reply whose turn then reopens, or that he speaks over, was said at its deadline (`ACK_DEADLINE_MS` 1,200 ms, `floor/acknowledgment.ts:26`) even though his sentence went on. It is counted in turn-1 as `acksOnReopenedTurns`. **Fixed:** `quietAck` (`appleSpeechAdapter.ts:558`) withdraws an acknowledgment that has not sounded on `speechStarted` and on `turnReopened` of the reply's own turn. The reply is left to the one rule (a join, or a new turn). The diagnostic reason is `ack-withdrawn:speech` or `ack-withdrawn:reopened`. A reply that has sounded, or whose line was already said, is untouched.
- **Not built, proposed:**
  1. The native next-turn settle (`settleClosed("next-turn")`, `BargeIn.swift` closeTurn) answers the earlier close as a settled turn when a newer turn closes; it should reopen the earlier turn instead.
  2. Host lines (reminders, status) on turns LocAI Voice has not settled (`turnSettled: false`) should hold until the turn settles, as the acknowledgment and the lookup line now do.

## C3: an empty reply is never silent
"The link is on screen." is gone (`appleSpeechAdapter.ts`, the only place it was). A reply that is only a web address is shown, ends text-only and its route says `only-an-address`. The map of every way a reply ends with nothing said:

| Ending | What happens | Recorded as |
|---|---|---|
| Held by the voice layer (her voice failed, was not ready, or the reply was silenced: `ttsHeld`) | text shown, `response.text-only` | the voice layer's own reason (`j.held`, e.g. `voice-not-ready`) |
| Only a web address (all text removed for speech) | shown, never spoken | `only-an-address` |
| The model's text was empty | `response.text-only` | `empty-reply` |
| Text was sent to be spoken and no audio came | `response.text-only` | `no-audio` |
| Cancelled before first sound (Stop, talking over, a newer turn) | `response.cancelled`, already on the record | its delivery and cause, as before |

`silentCause` (`appleSpeechAdapter.ts:559`) chooses the reason; `sessionProtocol.ts` sets `TaiTurnRoute.silent` from `response.text-only`'s reason when the turn has a route (a turn without a route gets none invented). The diagnostic `reply-ended` says `text-only:<cause>`.

## C4: after an interruption
- **Follow-up carries the sources.** Cause (`browser/webLookup.ts` `webAnswerBefore`): while a turn is answered, its own reply already stands in the history (`response.started`) with no text and no route, so the newest assistant turn was that empty reply, and a follow-up was never offered the pages. It now skips assistant turns with no text and no route, and hold replies. A history ending [user, web reply, user, empty reply in progress] returns true when pages are held.
- **"Continue where you stopped".** The typed decision's `request` has a new choice, `resume` (`router/intents.ts` REQUESTS; no phrase list). On the apple-model tier, `hybridBrain.ts:710` says `unheardRest(history)` from `src/utils/tai/resumeReply.ts`: the last assistant turn with text that was interrupted or cancelled, from the start of the sentence he was cut off in (`generatedText` after `heardText`). The route is `{ request: 'resume', resumed: { responseId, fromChar } }` plus that reply's intent and lookup, so its pills show and a follow-up about the pages is still a web follow-up. Nothing to resume (no cut-off reply, he heard it all, a later reply finished): the route says `resumeNothing: true` and the turn is answered as any turn. Not on a turn LocAI Voice did not settle.
- Only the apple-model tier reads it (question 4).

## C5: the lookup line comes as the search starts
`floor/lookupBridge.ts`: Apple writes the line from the moment the lookup starts. It is said when both `LOOKUP_BRIDGE_MS` (2,000 ms, `lookupBridge.ts:18`) has passed and the text is written, so the line comes at 2 s, not at 2 s plus its writing time. It stays one line, hers, marked as host text, and is never said once the answer's words have started. `open` also needs `context.turnSettled !== false` (a turn he may not have finished gets no line).

## C6: "Ready" is true
`deepSeat.ts` `availability()` reports what is true: the private cloud only if cloud use is allowed and its check says ready; else Apple on device (or Qwen when no Apple responder was given), with the reason the cloud was passed over; nothing ready: `available: false` with a reason that starts "No deep brain is ready." The last answer is kept (`lastDeepNow` / `subscribeDeepNow`) and the Brains card shows it as "Deep turns now: <who>." (`TaiModelSettings.tsx` `DeepNowLine`, `data-tai-deep-now`). Before, the last line returned ready when nothing was.

## C7: "Ask Qwen" does not wait for the private cloud
`respond()` decides first: `chooseDeep` with no quota and no cloud readiness (its Qwen rules read neither) runs before any await; a Qwen pick calls `askQwen` at once. The quota read and `ensurePcc` follow only for a turn that may use the cloud.

## C8: where the wait goes on a spoken turn
From the code and the turn records' timing fields (`voiceTiming`: `closedOn`, `settleWaitMs`; the waits `closeMs`, `settleMs`, `decideMs`, `soundMs` that turn-1 reports per sentence).

| Wait | Where | Before | After |
|---|---|---|---|
| Close delay after a final / after a partial | Ty's calibration (`finalTurnDelayMs`, `partialTurnDelayMs`) | 1,400 / 2,200 ms | unchanged (Ty's calibration) |
| Smart Turn scoring | `SMART_TURN_WAIT_MS` | none | at most +100 ms on a close it does not hold (C1); a held close adds up to 1,500 ms more |
| Qwen turns: the quota read and `ensurePcc` before Qwen is chosen | `deepSeat.ts respond` | both awaited first (seconds when the private cloud is cold) | neither (C7) |
| Private cloud start when the quota is low or spent | `deepSeat.ts respond` | `ensurePcc` awaited, then Apple chosen anyway | skipped (C8) |
| The lookup line | `lookupBridge.ts` | 2 s + Apple's writing time | 2 s (C5) |
| Acknowledgment on a turn that reopens | `appleSpeechAdapter.ts` | said over his words | withdrawn (C2) |
| The decision beside Apple's answer | `hybridBrain.ts` `decisionAlongside` (:436) | the decision call runs beside Apple's speculative answer | unchanged; the answer is dropped when the decision says another brain |
| The voice's first segment | `SpeechSegments`, `FIRST_BREAK_MIN_CHARS` | as built | unchanged |

**The settle wait (9.3 s on one turn in his transcript) is a bound, not one constant.** A turn closed on provisional words waits for the recognizer's settling final: LocAI Voice's `lateFinalWindowMs` is 4,000 ms from its latest close (`BargeIn.swift:36`), its `provisionalSettleMs` is 1,400 ms (`BargeIn.swift:46`), and the page's own guard for a silent helper is `HELPER_SILENT_GUARD_MS` 6,000 ms from the latest word, reopen or close (`appleSpeechAdapter.ts:53`; the explanatory comment at `:1132`). Each reopen starts those again, so a turn that reopens twice can wait past 9 s. I did not find a single constant of 9.3 s.

**Proposals (nothing changed):**
- With Smart Turn on: close delays 1,400 → 1,000 ms and 2,200 → 1,600 ms, after a month of turn-1 records show Smart Turn holding the sentences that would have been cut. The hold is what makes them safe.
- `REVISION_SETTLE_MS` 700 → 500 ms (`appleSpeechAdapter.ts:264`).

## C9: two routes
- **Why was a general question looked up?** The typed decision's `needs_fresh_information` field (a model judgment, `decision.needsFreshInformation`) routes through `freshLookup` in `browser/webLookup.ts:445-446`; the question was read as needing current information. No word list is involved.
- **Why did the reply carry the Hands restriction?** The web answer asks the local model with the pages as `hostData` (`webLookup.ts:296`); `withHandsTaskContext` then read the question's words and `relevant` (`hands/taskContext.ts:6`, an existing keyword regex that predates this build) matched "trip", added the Hands projection and marked the reply as answered from it (`qwenResponder.ts:603`). **Fixed:** a context whose `hostData` has a `web-passage` item is returned unchanged: a web read is never marked Hands. The same question without web passages still gets the projection (`v687-trip-preparation.ts` pins it).
- **Question for Ty:** replace the `relevant` regex with the typed decision.
- **"Flours" heard as "flowers" (report only, nothing built).** The sentence itself ("bake bread… which flowers") has the baking context, and the turn the decision reads carries it. A typed `ambiguous_subject` field in the decision could let her ask before searching. Nothing was built.

## C10
No change: the five page-side echo rules (`appleSpeechAdapter.ts:183-217`), echo cancellation's default and the recogniser are unchanged.

## Tests
Register: `src/utils/bench/suites.ts` (the two new `tests/` files; node tests are selected by import). `planIntent.ts` needs no row: the new files use `claim: undefined`, so they declare no plan claim (`preflight.mjs` reads claims from the `claim` property; the Gate T and Gate N files are the same, and preflight passes with them absent).

| File | Proofs | Result |
|---|---|---|
| `scripts/smart-turn.test.mjs` (`node --test`) | The numbers; `lastEightSeconds`; `pcmFromBase64` round trip and refusals; switch on by default, off persists to the settings file in a temp root; model missing, load failure (once), switch off loads nothing; scores by the 0.5 line, warm-up and memory rise recorded; a throwing scorer, bad audio and a wrong rate give an error result; nothing is written | 11 pass |
| `scripts/probe/turn-1.test.mjs` (added case) | turn-1's Smart Turn counts from made-up close notes, each unscored cause, the median, notes from before this build count as nothing | with `turn-trial.test.mjs`: 27 pass, 1 skipped (needs swiftc) |
| `tests/live-session/v6886-s3-gate-c-conversation.ts` | `resumeReply`; the REQUESTS enum; the hybrid brain's resume and resumeNothing; `route.silent`; the lookup line with a scripted clock; deep-seat availability, early Qwen, quota-low skip; a web read is not Hands; `webAnswerBefore`; the adapter's withdrawn acknowledgment (speech, reopen), address-only, empty, held and silent endings | 16 pass |
| `tests/mounted-ui/v6886-s3-gate-c-cards.tsx` | The Smart Turn card (a toggle, on by default, posts the state once per click, the status line in each state) and "Deep turns now" | 3 pass |
| `tests/live-session/v6882-after-b.ts` | Rewritten (rule 19) | passes |

Existing pins run and still green: `v6882-gate-f`, `v687-trip-preparation`, `v6882-verify-fixes`, `v6882-gate-e-ask`, `v6882-gate-b`, `v688-gate-a-turns`, `v6883-corrective-g4`, `tai-apple-brain`, `v6884-host-waits`, `tai-telemetry-router`, `v688-u1`, `scripts/turn-trial.test.mjs`. Nothing pinned "The link is on screen."

Not tested, and why: the Swift hold (no Swift on Linux; the CI Mac); the launcher's `/tai/speech/smart-turn` route and the `turnScoreAsk` answer (see above); a real model or onnxruntime (none here, and never downloaded).

## Found and fixed in this gate
1. **A bundled test that imported the launcher tried to download the Smart Turn model.**
   - Cause: `scripts/smart-turn.mjs` imports `turnModelPath` from `scripts/turn-setup.mjs`, whose installer ran when `process.argv[1]` equalled the file's own path. In a bundled test the bundle is `argv[1]`, so every test that imported `locai-tai-services.mjs` printed "Downloading smart-turn-v3.2-cpu.onnx" and tried the network (house rule 5).
   - Fix (`scripts/turn-setup.mjs:55`): the installer runs only when `argv[1]` is the file itself and its basename is `turn-setup.mjs`.
   - Re-run: `v6882-gate-f`, `tai-apple-brain`, `tai-telemetry-router` and `v6886-s3-gate-c-conversation` pass and print no download line.
2. **A click poll with no `clicks` in the body rejected (from Gate N, fixed in Gate C).**
   - Cause: `src/utils/tai/standing/live.ts:244` read `r.clicks.length` inside `.then(ok, () => undefined)`; the second argument does not catch an error from the first, so a body with no `clicks` was an unhandled rejection. In Node it ended the test process: `tai-tuning-workspace.tsx`, `v6883-corrective-g2b.tsx` and `v6886-gate-r-rail-order.tsx` failed at the Gate N commit.
   - Fix: the poll reads `r?.clicks?.length` and ends in `.catch(() => undefined)`.
   - Proof: `v6886.s3n.a_clicks_body_with_no_clicks_neither_throws_nor_opens_today` in `tests/live-session/v6886-s3-gate-n-notify.ts` (bodies `{state}`, `null`, `{}` and `{clicks:null}`: Today is not opened, nothing rejects). The three mounted tests now pass.

## Questions for Ty
| # | Question | Default taken |
|---|---|---|
| 1 | The Smart Turn hold bound is 1,500 ms and the score wait 100 ms | Keep both |
| 2 | With Smart Turn on, shorten the close delays (1,400 → 1,000, 2,200 → 1,600) after a month of turn-1 records? | Not now; his calibration stands |
| 3 | `REVISION_SETTLE_MS` 700 → 500 ms? | Not now |
| 4 | "Continue where you stopped" is read only on the apple-model tier. Should Qwen's tier read `resume` too? | No; Apple is the tier that answers ordinary turns |
| 5 | Replace the Hands `relevant` regex (a word list) with the typed decision? | Not built; the web-read fix stands alone |
| 6 | A typed `ambiguous_subject` field so she can ask before searching (flours / flowers)? | Not built |
| 7 | Native next-turn settle should reopen the earlier turn; host lines on unsettled turns should hold | Not built; proposals only |
