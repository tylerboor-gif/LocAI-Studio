Checkpoint 1 — Ty's steps (about 25 minutes, no money; private-cloud calls: about 12)

1. In GitHub Desktop pull the branch `claude/tender-brahmagupta-9an06v` (its tip is the commit to test), run `npm install` (package.json changed), restart LocAI (`npm run dev`).

```bash
npm install
```

2. Once. It downloads the 8 MB Smart Turn model from Hugging Face into `.locai/models/smart-turn/`. House rule 5: you run it.

```bash
npm run turn:setup
```

3. Turn the trial switch on. It takes effect when the microphone next starts. The switch is the file `.locai/tai/turn-trial/enabled`.

```bash
npm run turn:trial -- on
```

4. Run the voice probe and read the six sentences as it shows them. The stage rebuilds LocAI Voice first. About 6 minutes, about 6 private-cloud calls.

```bash
npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
```

5. With LocAI still running, score the clips and paste the five printed lines to the planner. It deletes the clips and turns the trial off.

```bash
npm run turn:trial
```

6. Practice (Gate B).

```bash
npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)
```

7. One free conversation with the TV on: one fact and one preference, with pauses. Afterwards Memory shows each once and nothing from the TV (Gate B).
8. Look at: the rail's Commands pill; the preview attached to the Mini composer; the Conversations row's brain label; the private-cloud line (Gate B).
9. Send the planner the two conversation exports and anything that looked wrong.

**The bar:** 0 of 6 sentences split; 1 reply per sentence; no host line on a fragment; speech end to first sound no more than 300 ms slower than the "before" run. Your "before" run is `turn-1` on the A1 commit `a0f19c28`. If you have not run it, the run on this build is only an "after": read it against the bar's first three lines.

# v6.8.8.4 Gate A - she lets him finish: built

**Status: built on Linux, not proven on Ty's Mac.** The fixtures are scripted inputs, not acoustic evidence. The Swift half builds off the Mac for the tests; LocAI Voice itself is rebuilt by the probe stage on your Mac. A1 is pushed alone as `a0f19c28`. A2 to A4 are in this gate's commit.

## What Ty's sessions showed

Sessions `tai-mx2bqb69-238a4c` and `tai-mx2bw3w7-3l413l`, 11-29. Counts only; no speech text is kept here (house rule 1).
- Both first sentences closed while he was still talking: 21 of 95 characters, then 64 of 138.
- No new words reached the page for about 3.7 s although the audio showed speech all the way.
- The rest came back as a revision and was refused the join: the join needed a spoken model reply, and the first reply was a hold or a host line.
- A hold dropped the turn. Three fragments were read as "what's waiting" and opened the drawer.
- Joined turns repeated words, because the native side opened a new turn that still carried the old audio's tail.
- Her "one moment" line counted as playback: `partialsHeldDuringPlayback` 16, `decision.yield` 13.
- Result: 8 replies for 5 turns, 3 cancelled, 2 empty.

## A1. Measure first

- **Event log in LocAI Voice.** A ring of 4,000 events with LocAI Voice's own times and no words or audio. Kinds: `result`, `timerArmed`, `timerFired`, `close`, `closeWaited`, `settle`, `late`, `suppressed`, `bargeIn`, `boundary`, `yield`, `segmentStart`, `segmentEnd`, `replyEnd`, `level`. It survives captures; its counters reset, the log does not.
- **Launcher copy.** The launcher pulls the ring before each capture and before LocAI Voice stops, and keeps its own 4,000. Read it at `/tai/speech/voice-log?from=&to=`. It restarts its numbering when LocAI Voice restarts. Never posted.
- **Export.** The session export has a "LocAI Voice events" section: the event count, a tally by kind, and how many were dropped.
- **Probe stage `turn-1`.** Six scripted sentences: two short, two with a two-second pause, one long with two pauses, one said while she speaks. Metrics are counts: `sentences`, `sentencesSplit`, `repliesPerSentenceMilli`, `hostLineOnFragment`, `fragmentReplies`, the late outcomes (joined, restarted, newTurn, absorbed), `closesWhileVoiced`, `closesOnQuietFallback`, `speechEndToFirstSoundMedianMs`, `holds`, `holdsResumed`, `longestResultGapMs`. Codes: `LETS_HIM_FINISH` (pass), `SENTENCES_SPLIT`, `HOST_LINE_ON_FRAGMENT`, `MORE_THAN_ONE_REPLY_PER_SENTENCE`, `SOME_SENTENCES_NOT_FOUND`, `NO_SCRIPTED_TURNS_FOUND`, `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. The stage's parts: kit self-check, launcher, native build, turn.
- **Fixtures.** Native: `tests/live-session/v6884-turn-native.ts` (scenarios TT1 to TT5 in `tests/support/voice-bargein/scenarios.swift`). Page: `v6884-turn-taking.ts`, `v6884-host-waits.ts`. They used neutral sentences of the same length.

## A2. LocAI Voice owns the close

- **Voiced deferral.** The close timer (your 2,200 / 1,400 ms) no longer closes a turn whose input was voiced in the last 400 ms. It waits and re-checks, at most 6,000 ms from the first wait (`voicedCloseCeilingMs`). Counter `close.deferredVoiced`; the `close` event says `voiced`.
- **Quiet microphone.** If no buffer of the turn rose above twice the floor, today's timer is used. Counter `close.quietInputFallback`; the `close` event carries `fallback: "quiet-input"`.
- **Her acknowledgment is not a reply.** The `-ack` line does not set `responseStarted` and does not open the playback window. His words during it are not held and his turn is not suppressed. Her ack heard back is still dropped as echo.
- **Reopen over its own audio.** After a reply starts, a result whose audio starts inside the closed turn's audio is that turn, not a new one: `turnReopened`, same turn id, `afterResponse: true`. It is a reopen only when its words carry the turn's own (all of them with more, or their tail with more). Continuous capture reports cumulative ranges, so a distinct next question also "starts inside" the old audio (scenario III); a repeat of the same words over new audio is a genuine repeat. The `late` event records the outcome. `answeredWordsDropped` stays 0.
- **Re-reported finals inside an open turn.** A final that covers the turn from its start replaces it; one that starts inside it loses the words it repeats. Before, it was appended.
- **Settle on silence.** A turn closed on provisional words is settled by the recognizer's final, the next turn, the microphone stopping, or 1,400 ms of unvoiced input (`provisionalSettleMs`, `settledBy: "silence"`). It re-checks while voiced, at most `lateFinalWindowMs` (4,000, `settledBy: "window"`).
- **Reported.** `lateFinalWindowMs` and `provisionalSettleMs` go in the timing and tuning state with the calibration. `partialTurnDelayMs` and `finalTurnDelayMs` stay your tunables.

## A3. One rule for speech after she starts

- **The rule.** `CONTINUATION_MS` = 1,500 ms (`appleSpeechAdapter.ts`). Until her reply to a turn has been audible that long, more words from him extend the same turn: her reply is cancelled, the text is the whole sentence (a revision replaces, never appends), and it is answered once (`lateRevision` `joined`). If nothing of her reply was heard, the window is LocAI Voice's 4,000 ms. After that, his words are a new turn (`new-turn`) with only the words beyond the answered ones, and the brain is told what it continues. Words already answered are `absorbed`.
- **Guard.** `HELPER_SILENT_GUARD_MS` = 6,000 ms. Any event from LocAI Voice for the turn re-arms it. A turn it answers records `settledBy: "helper-silent"` and `turnSettled: false`.
- **Holds keep the turn open.** On a hold she says nothing and plays no ack. The next words (a new turn id or a revision) join it and the whole sentence is answered once. The context and route carry `resumedHold: true`. A hold with no speech in 4,000 ms ends quietly.
- **Host actions wait for a settled turn.** "What's waiting" and "save" on an unsettled turn are not acted on: no drawer, no host line, treated as a hold (route records `hostDeferred`). "Think harder" and "ask Qwen" are ignored there too. No phrase list.
- **No ack on an unsettled turn.** Before the decision, nothing is spoken.
- **New event.** `user.joined`: a turn of his joined into the one before it. It leaves the list of turns.
- **Removed.** `PROVISIONAL_SETTLE_CAP_MS`, `JOIN_AFTER_CAP_MS`, `maybeJoinAfterCap`, `plainAnswers`. Old `lateRevision` and `browser-cap` values stay readable in old exports.
- **Memory.** The live lesson waits `SPOKEN_TURN_SETTLE_MS` (6,000 ms) and reads the turn as it then stands.

## A4. The Smart Turn trial

- **Off by default.** Switch on with `npm run turn:trial -- on`; off with `-- off`, which also deletes the clips. LocAI Voice reads the switch file when the microphone starts.
- **How it works.** While on, LocAI Voice keeps the last 8 s of the input it gives the recognizer (16 kHz mono) in memory. At each close it writes that clip to `.locai/tai/turn-trial/<close ms>-<turn id>.wav`. `npm run turn:trial` scores each clip with the model in the launcher's Node and asks the event log: did a new recognizer result arrive within 3 s of the close?
- **It prints five lines:** closes scored; closes where you kept talking within 3 s; of those, the model would have held; closes the model would have delayed wrongly; scoring time (median). It adds a sixth line only when some clips had no matching close. Then it deletes the clips and turns the trial off.
- **Privacy.** Clips stay on the Mac, folder 0700, files 0600, git-ignored, deleted after scoring. Nothing is posted or committed. The model is not bundled.
- **[U] Not checked here.** Hugging Face's CDN is blocked in the builder's container, so the model could not be loaded. Its input and output names are read from the model at run time. The left-padding to 8 s follows Pipecat's description, not a test against the model.
- **Checked.** onnxruntime-node's darwin-arm64 binary and the Whisper feature extractor both load in Node. The feature shape is 1x80x800.
- **Pin.** `turn:setup` prints the model's sha256. The planner pins it.
- **Wiring.** Putting the model into the close is .5 at the earliest, and only on these numbers.

## Fixtures failed before the fix

Each was run on the old code and failed for the reason named.
- **Native TT1:** a provisional final at 5,200 ms while he was still voiced.
- **TT2:** no quiet-input counter.
- **TT3:** his partials were held and his turn suppressed (the ack counted as playback).
- **TT4:** a new turn id, and the answered words dropped.
- **TT5:** settled by the window at 7,200 ms, not by silence at 4,600.
- **Page P1:** the fragment was asked at about 1,400 ms.
- **P2b:** a host-line first reply made the rest a new turn.
- **P2c:** joined at 2,500 ms while her reply was audible.
- **P3:** the hold was dropped and the second half was answered alone.
- **P4 and P5:** `turnSettled` was undefined; an ack came before the decision.
- **Host waits:** the opener was called, the save ran, `routeRequest` went deeper.
- **Passed before, as expected:** P2a, P2d, P3b, TT3b.

## Retired tests (rule 19)

From the test owner's report. Full list in `docs/TEST_DISPOSITION.md`.
- **Deleted:** `tests/live-session/v6883-corrective-g3.ts` (G3's join after the browser's bound). Its promises moved to `v6884-turn-taking.ts` (`g3port_*`): continuation heard over her reply joins and is answered once; her opening words heard back are never joined; a join before she is audible leaves no stray partial; speech past `CONTINUATION_MS` is a new turn. "Memory learns the whole sentence, not the fragment" moved to `v6884-turn-memory.ts`.
- **One case retired, file kept:** `v6882-gate-c.ts` `v6882.c6.the_provisional_settle_cap_is_1400_ms`. Replaced by native `tt5` and page `p1`.
- **Rewritten:**
  - `v688-gate-a-turn-taking.ts`: `v688.a7` now uses `HELPER_SILENT_GUARD_MS` (`settledBy` helper-silent). Echo, short-answer and octopus cases: her scripted reply sounds past `CONTINUATION_MS`. One wait-for-reply added in `v688.close.a_final_without_words_is_never_a_turn`.
  - `v6853-speech-turn-integrity.ts`: the browser-cap case is now `provisional_turns_settle_by_final_silence_or_helper_guard`; a late revision with nothing heard expects joined (was restarted); the cancelled-request case asks the joined sentence.
  - `v6874-floor.ts`: `v688.u2` expects a join inside `CONTINUATION_MS`, a new turn with `continues` past it; `v6882.r6` skew 1,500 to 500 ms; `d1_3` waits past `CONTINUATION_MS`.
  - `tai-voice-bargein.ts` and `scenarios.swift`: K1 is one reopened turn with the whole sentence (renamed `v6874.k1.words_after_answered_turn_reopen_the_same_turn`); U3 settles by silence or window; U3 control renamed (one response, same turn reopened).
- **Four memory rewrites** (`tai-memory.ts` `v685.m7`, `v688-gate-m-memory.ts`, `v6875-gate-a-ty-and-echo.ts`, `v6873-memory-tiers.ts` `d2`): a spoken turn's lesson now waits `SPOKEN_TURN_SETTLE_MS`; each case shortens the wait. They failed on that wait first and were rewritten after.
- **New:** `v6884-turn-native.ts` (TT1 to TT6, including the 6 s ceiling), `v6884-turn-taking.ts`, `v6884-host-waits.ts`, `v6884-turn-memory.ts`, `scripts/turn-trial.test.mjs` (9 tests, including the Swift recorder), `scripts/probe/turn-1.test.mjs`.
- All pass on Linux, the Swift simulations with a Linux toolchain. Typecheck passes.

## Builder notes

- The native rule reopens a turn after her reply only when the result's words carry the turn's (all of them with more, or their tail with more). Continuous capture reports cumulative ranges, so audio position alone cannot tell a continuation from a next question (scenario III).
- A provisional close settled only by `next-turn` counts as unsettled for host actions.
- A reply shown as text with no sound counts as heard.
- Known effect of the one rule: a short answer within 1.5 s of her reply first sounding joins the turn before it. Ty can say if `CONTINUATION_MS` should change.
- The window ends when her reply finishes sounding. Wake-word turns never join.

## CI

- Sandbox CI run 46325283682 on bb86c843 failed: 9 quick-lane files and `tai-ambient.ts` in the Swift step. Causes and fixes:
  - (a) Production: the one rule's window did not end when her reply finished sounding. Her short question "Which camera?" had his answer joined to his previous turn. Ambient wake-word turns were also joined to each other. Now her finished reply ends the window, and only conversation turns join.
  - (b) Production: the Insights "Asked again within 30 seconds" tile now names the deep seat "Deep brain".
  - (c) Tests pinned to the old behaviour were rewritten under rule 19. The voice picker and the Apple bridge wait past `CONTINUATION_MS` before a second sentence, and the bridge adds a joined-redirect case. The label fixtures record the deep seat. The host-lifecycle test allows the preview stack; its old failure message dumped the whole tree and the process was OOM-killed.
  - Run 46333369971 on 6e245872: green (job `sandbox-ci` success). Receipt VALID: 7 pass, 0 fail, 2 not run. Quick lane: 322 files, 322 passed, 0 failed, 2 escalations (verdict ESCALATED, code E1), 10 deferred. Swift step: 15 files, 15 passed. Not run: `evals-package-build` (NEEDS_FULL_XCODE, runs in Ty's check-up probe) and the quick lane's ESCALATED verdict. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46333369971.
  - The earlier run for the A1 commit a0f19c28 (46319086053) passed.

## Questions for Ty

1. The turn trial uses a switch on the command line (`npm run turn:trial -- on`), not a toggle in the app. It is a measurement on your Mac only and is off by default. If you want a toggle, I can add one in .5.
2. A turn answered by the helper guard does not act on "what's waiting" or "save". If LocAI Voice ever stops answering, those two need a second ask.
