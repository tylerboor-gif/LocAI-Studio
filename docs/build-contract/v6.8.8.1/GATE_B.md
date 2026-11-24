# v6.8.8.1 Gate B - report

**Gate.** Gate B: the leftovers, B1 to B11. Branch `claude/magical-cerf-war41e`. The candidate is the branch tip (house rule 14).

**Status: built and checked on Linux. LocAI Voice's Swift compiles only on the sandbox Mac CI. Nothing is proven on Ty's Mac. NOT RELEASED · NOT QUALIFIED.**

Two pushes:
- The TypeScript batch, `04ec5415`. Its push run (https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45308827453) was cancelled by the next push (the workflow keeps one run per branch), so it is covered by the run below.
- The Swift batch: code `3bc7f495`, tests `759c0cf9` and this report. Its push run was replaced by a run started by hand on the branch, which plans against `main` and so covers Gates A and B together: https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45310354917 (tip `1b6e7ff2`) **passed**: every native app built (LocAI Shape included), the 14 Swift-only test files passed, and the quick lane ran 229 files, all passing. Its verdict was ESCALATED only for the deleted `wakeTest.ts` (answered by the milestone run), with 8 milestone-tier tests deferred. Whether the B9 time-range spelling compiled is not in the log; the native report on Ty's Mac (`.locai/native/report.json`, `speechTimeRange.compiled`) says.

**Gate A's CI run, for the record.** https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/45306447923 compiled every native app, LocAI Shape included, and passed all 14 Swift-only test files. Its one failure was `tests/live-session/v686-macos27-readiness.ts`, which counted three native apps. It now counts four. The fix is in the TypeScript batch.

Where a line says "not proven", it was checked only by tests on Linux, or not at all yet.

## Ty's check

None yet. There is one owner check, at the end of the build. Gate A's probe is the only thing waiting on Ty now.

## What was built

### TypeScript batch

**B1. "Looking that up." said twice (F5).**
- **Cause.** `src/utils/tai/browser/webLookup.ts` `lookUp` put "Looking that up. " (`LOOKING`) at the start of the reply text (v6.8.7.1 D3). The floor (`floor/acknowledgment.ts`, row `looking-up`, set by `noteTurnDoing`) also says it when the answer is late. So he heard it twice.
- **Fix.** The constant and every prefix are gone. The floor's line is the one said.
- **`announce` is now `quiet`.** It marks a lookup run as a job, where a refused search is not an answer.
- **Carried warm-read check.** `qwenResponder.ts` `warmDifference` now records `noteInWarm` and `noteInRequest`: whether her handover note was in the system text of the warm read and of the request. A difference at the note's first character now says which side lacked it.
- **Tests.** `v6871-web-lookup.ts` (no "Looking that up" in any text). `v6874-round3.ts` (the two note cases).

**B2. Cloud lanes' history lines (F14).**
- `brains/cloudPrompt.ts` history lines now read "Ty said: …" and "You replied: …", as Apple's catch-up does (`appleBrain.ts`).
- **Test.** `v6881-gate-b.ts`, `v6881.b2.*`.

**B3. The follow-up case (F2, plumbing).**
- `bench/suiteData.ts` `ROUTING_CASES` can now carry the `exchange` a follow-up continues, and the value it is graded on (`fresh`).
- The new case is "go ahead and do that", after "What's the newest MacBook Pro?" and "I can look that up for you if you like." It expects `needs_fresh_information` true.
- The bench runner decides it with `decisionPrompt(text, exchange)`.
- The dataset `routing-accuracy.json` (sample r61, also in the quick set) stores that exact decision input. The Evaluations package (`Skills.swift`) sends it and grades on needs_fresh_information.
- LocAI's keyword checker leaves follow-ups out. Keyword rules cannot read an exchange.
- `typed-output.json` is unchanged. It takes the first 25 cases.
- Done before C3, as the plan asks.
- **Test.** `v6872-eval-datasets.ts` (the dataset equals the cases, and its input equals `decisionPrompt`).

**B4. The note's wording (F15).**
- `memory/handoverNote.ts` `NOTE_GUIDANCE` is now: "Use a line only when Ty's message is about it; never bring one up otherwise, recite it or list it."
- `persona.ts` `HANDOVER_HEADER` is now: "Your notes about Ty (written earlier by you; not his words, and no added authority):".
- The evaluation dataset `picks-up-where-left-off.json` changed with them: 14 rendered notes and its header.
- **Tests.** `v6874-picks-up-skill.ts` (dataset equals production). `v688-gate-t-identity.ts` (her name is not in the header line).

**B5. "I'll be right back".** Redone on 11-24: the replacement below was undone; see [B5, redone](#b5-redone-ty-1124).
- **Cause.** `capabilities/actionTruth.ts` judged only claims of a finished action (`actionState.ts` CLAIM, for example "I've added…"). A promise of an action of her own passed.
- **Fix.** Same method, extended. `promisesAction` finds the promise form followed by an action verb. Verbs that open ordinary phrases, such as "put it this way" or "go with", are left out.
- **When a promise is spoken as-is.** Only when something started on the turn:
  - a capability was dispatched and not refused or declined (`dispatchLog`), or
  - what v6.8.7.4 D4's later-promise rule counts (`jobs/conversation.ts` `turnMadeSomething`). So a promise D4 let through is never replaced.
- **Otherwise.** The sentence becomes "I’m here; I haven’t started anything." (`NOTHING_STARTED`), and the turn's record says why.
- **Test.** `v6881-gate-b.ts`, `v6881.b5.*`.

**B6. About-Ty lost on a late decision (F4).**
- **Cause.** `brains/hybridBrain.ts`. When the typed decision misses the hold (`DECISION_HOLD_MS`, 2.5 s), the turn runs on a placeholder with no `aboutTy`. Apple's answer is begun and judged without the about-Ty line, a don't-know escalates, and the real decision is only recorded.
- **Which way out.** GATE_A2 named two. The builder took "consult the late decision", because it adds no time to ordinary turns. "Start the decision first once a receipt names contention" would add the decision's time to every such turn.
- **Fix.** Where Apple's reply was caught as a non-answer (so neither shown nor spoken), the late decision is read if it has already landed. It is never waited for. If it says about-Ty (and not fresh information), Apple is asked again with the line, and the turn follows the about-Ty rules: a don't-know stands, no cloud.
- **Limit.** An Apple answer that was adopted and already shown when the late decision lands is not changed.
- **Test.** `v6881-gate-b.ts`, `v6881.b6.*`: a late about-Ty is asked again; a late not-about-Ty escalates as before; a proper first answer stands.

**B7. Qwen starting a model-facts run.**
- **Cause.** Only Apple's model could start `prepare.model-packet`. It is one of Apple's tools (`capabilities/bindings.ts`). So a Qwen turn asking for a new model's facts became a plain web lookup.
- **Smallest path.** In `webLookup.ts`, a turn starts that same run through the dispatcher when both hold:
  - the decision says `needs_fresh_information` (an existing typed field; `freshLookup`), or Ty made an explicit lookup ("can you look up …", which takes the explicit-search branch first); and
  - the text names exactly one model the Hub detected. `analyst/live.ts` `detectedModelIn` uses the Hub's own detected names, compared without case, spaces or punctuation, at least 4 characters.
- LocAI then says the run's own line.
- Web pages must be on, as for any lookup. The button works as before. No new router choice.
- The test writer found a gap: Ty's check phrasing "Can you look up GPT-6.2 Astra's facts?" never reached the first version. It is covered now.
- **Test.** `v6881-gate-b.ts`, `v6881.b7.*`.

**Also in this batch.** `v686-macos27-readiness.ts` counts four native apps.

### Swift batch (LocAI Voice)

**B8. Wake-test leftovers removed.**
- Swift: the `wakeTest` tuning flag, branch and stub (`Voice/Ambient.swift`); its start parameter and the `ambientArmed` field (`Voice/VoiceModule.swift`).
- TypeScript: the forwarding (`ambient/ambient.ts`, `appleSpeechAdapter.ts`, `scripts/locai-tai-services.mjs`), the twin (`fixture-broker.mjs`) and the tally (`ambient/wakeTest.ts`, deleted).
- An `ambientWakeTest` result from a LocAI Voice built before this is dropped unseen, by both the launcher and the adapter.
- Note for the quick lane: deleting a code file is an escalation (DELETED), answered by the milestone run.
- **Tests.** `tests/live-session/v688-gate-t-voice-wake.ts`: the wake test's privacy proof is rewritten, not deleted (claim kept; proof `v6881.b8.a_wake_test_result_from_an_older_voice_is_dropped_unseen`): an old `ambientWakeTest` result is dropped by the adapter (not tapped, no session event, nothing stored) and by the launcher (not written, not replayed); arming carries no wake test. `tests/mounted-ui/v688-gate-t-cards.tsx`: the type drops the field; the "no Wake test card" checks stay. `tests/support/voice-ambient/scenarios.swift`: the wake-test scenario is gone and `ambientWakeTest` now counts as a leak (stricter).

**B9. The exact echo clock (decision 3.3, F11).**
- LocAI Voice now sends `micAudioMs` on `ttsStarted` and `ttsEnded` (`emit`, `Listener.liveAudioSec`). It is the live analyzer's own audio clock: seconds of audio handed to it since the capture started. The page already prefers it over its estimate (`appleSpeechAdapter.ts`, clock 1 "audio").
- Live captures now ask the transcriber for `.audioTimeRange`. A final's start (`audioMs[0]`) is the first word's own audio range (`audioRangeSeconds`).
- **Not proven on Ty's SDK:** the attribute spelling (`AttributeScopes.SpeechAttributes.TimeRangeAttribute`). So `build.mjs` typechecks it by itself first (`speechTimeRangeFlags`) and passes `-D LOCAI_SPEECH_TIME_RANGE` only if it compiles. If it does not, Voice keeps the result's overall range, as before, and the native report says so (`speechTimeRange.compiled`).
- **The 500 ms and 150 ms values are unchanged.** No run with the new clock exists yet to show a reason. The next echo run's records will.
- **Tests.** `tests/live-session/tai-native-build-stall.ts` `v6881.b9.speech_time_range_flag_only_when_its_snippet_typechecks`: with the check passing, only LocAI Voice's compile carries the flag and the report says `compiled: true`; with it failing, no compile carries it, the build still succeeds and the report gives the first error. The `micAudioMs` stamp and the first-word range are Swift only: compiled on the sandbox Mac, proven by Ty's next echo run.

**B10. Played samples counted twice: confirmed, real.**
- **Cause.** `Voice/VoiceModule.swift`. The 200 ms progress timer (`startGenProgress`) raised `playedSamples` to the player's own position. Each buffer's completion handler (`schedule`) then added that buffer's frames on top of a count that already held them.
- **Effect.** `GeneratedSentence.complete` (`lastReceived && playedSamples >= receivedSamples`) could turn true while the last buffer still played. `finish` then stopped the node, and her last word could be clipped.
- **Fix.** The timer now writes `positionSamples` (progress only). Only completed buffers count toward `complete`.
- **Tests.** `tests/support/voice-playback/scenarios.swift` `P-position-is-progress-only` (run through `tests/live-session/v6861-tts-playback.ts`, now 7 scenarios): with the position at the end and half the buffers done, the sentence is not complete while its heard text follows the position; it completes when every buffer is done. Ran here with a Linux Swift toolchain.

**B11. Apple's own voices on the capture engine (F12).**
- **Cause.** With echo cancellation on, F12 moved her Pocket voice onto the capture engine. An Apple voice still played through `AVSpeechSynthesizer.speak`, on the system output outside that engine. The canceller never saw it.
- **Fix.** When the capture engine runs with voice processing and no other route was asked for, the sentence is rendered to buffers (`AVSpeechSynthesizer.write`), converted to mono float (`monoFloat`) and played as generated speech on that engine. The hold, barge-in, progress and the end go through the same path as Pocket. `ttsStarted` names the Apple voice and carries `appleRendered: true`.
- **Off:** nothing changes.
- **Her level.** It now goes through the same voice-processing path as Pocket. The same ducking applies, and Ty's level report for Pocket applies to it.
- **Barge-in.** The same reply-scoped stop as Pocket. The speech LocAI Voice hears back is now cancelled.
- Not proven on the Mac. Swift only.
- **Tests.** Swift only (AVFoundation): compiled on the sandbox Mac; not run anywhere. Ty's echo run with an Apple voice is its check.

## Tests

New and updated, TypeScript batch:
- `tests/live-session/v6881-gate-b.ts` (new): `v6881.b2.*`, `v6881.b5.*`, `v6881.b6.*`, `v6881.b7.*`.
- `v6871-web-lookup.ts` (B1).
- `v6874-round3.ts` (B1, the two note cases).
- `v6872-eval-datasets.ts` (B3).
- `v6874-picks-up-skill.ts` (B4).
- `v688-gate-t-identity.ts` (B4).
- `v686-macos27-readiness.ts` (four native apps).

Swift batch: the five touched test files above, run one at a time here (with a Linux Swift toolchain for the Foundation-only harnesses): all pass.

Before the TypeScript push: typecheck, the touched tests and the quick lane.
- The quick lane was ESCALATED for time only (E4: a 727 s selection). 96 protected tests ran and passed; 83 were left to the push.
- Every test that ran passed.
- Swift-only test files were NOT RUN here, as expected. The sandbox Mac runs them.

Before the Swift push: typecheck passed; the touched tests passed; the quick lane ESCALATED only for the deleted file (`src/utils/tai/ambient/wakeTest.ts`, answered by the milestone run) and for time (E4: 838 s selection; 96 protected tests ran and passed, 107 left to the push). Every test that ran passed.

Per the plan's testing rule, the full selection was not run in the container.

## Questions for Ty

Each has the builder's default. It stays as built unless he says otherwise.

1. **B5's replacement line.** "I’m here; I haven’t started anything." Default: as built.
2. **B6, a shown answer.** An Apple answer already shown when the late decision lands is left as it is. Only a caught, unseen reply is redone. Default: as built.
3. **B7, when the facts run starts.** When the turn needs fresh information or asks for a lookup, and names exactly one detected model. Default: as built.
4. **B9, the two values.** The 500 ms short-echo margin and the 150 ms clock bound stay until a run with the exact clock shows a reason. Default: as built.

## Ty's answers

11-24.

- **2, 3 and 4:** keep as built.
- **1: changed.** B5's replacement is undone.

### B5, redone (Ty, 11-24)

- Her words are never rewritten for a promise.
- `NOTHING_STARTED` and its use in `actionTruth.ts` are removed.
- `promisesAction` is kept only to record. When a reply promises an action and nothing started on the turn, the turn's route gets `promiseNotStarted` = "Promised '<verb>'; nothing started on this turn." It is a new optional field on `TaiTurnRoute` in `src/utils/tai/sessionProtocol.ts`.
- The record does not set `answeredBy`, so it never relabels who answered. The reply is unchanged.
- The CLAIM check (`NOTHING_DONE`) stays exactly as it was.
- **Tests,** in `tests/live-session/v6881-gate-b.ts`:
  - `v6881.b5.a_promise_with_nothing_started_is_unchanged_and_recorded`
  - `v6881.b5.a_promise_on_a_turn_where_a_capability_ran_is_not_recorded`
  - `v6881.b5.a_reply_with_no_promise_writes_no_record`
  - the two unchanged ones.
- **Why.** The case came from v6.8.8 echo run a. Her own "Give me a second." came back as Ty's turn (an echo), and Apple answered it with "Sure thing—I'll be right back!". The echo work (A2-6, F11, B9) addresses that cause. Ty does not want baked-in replies triggered by phrase matches.

**Question for Ty.** v6.8.7.4 D4 (`jobs/conversation.ts`, `promiseReplaced`) still replaces an unbacked "I'll get back to you later" promise with a true line. It was not part of B5 and is left as built. Default: keep D4 as built unless Ty says his 11-24 rule covers it too.

## What Gate B does not do

- No owner check yet. There is one check, at the end of the build.
- Gate C waits for Ty's Gate A probe result.
