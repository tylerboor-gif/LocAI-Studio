# v6.8.5.4 Gate A — implemented; native execution and owner smoke pending

Latest source commit: `1dff606ed1e06bde89d443fd1d959127643bf2f1`; Git tree: `dc186f4b86e078f6badb30395628d410ad1d5322`. Gate S: `2dc1a4db69515f798ad152927f36e73ad0f9d28a`. Branch `feat/v6.8.5.4-refinement`. Version remains **6.8.5.3**. Not release-qualified or released.

## Root cause and changes

The ambient engine previously opened an eight-second window only after a bare wake. Wake + question had no continuation path. Native engagement now begins on accepted wake and lasts at most five minutes. Actual native synthesizer completion plus browser closure of the entire reply opens a 20-second follow-up window. Valid follow-up exchanges use the same controller/transcript/history and renew that window. Bare wake retains its eight-second question window. All timing is bounded by native engagement/capture lifetimes.

The launcher validates/forwards ambient turn IDs on existing speak/replyEnd operations. Native playback callbacks must match the pending turn; stale utterance callbacks, recognition epochs, browser streams and timer epochs cannot reopen capture. Stop/disarm, native failure, device loss and consent/capture timeout retain existing teardown. “That's all” returns to armed ambient; “Stop listening” also stops native capture and disarms consent through the existing path. No new microphone session or visual authority.

Wake-qualified/follow-up/unaddressed counters stay separate. Native engagement facts drive the existing ambient/conversational scene and status; transcript receipts retain origin and native ambient authorization. Ambient follow-up look requests retain visible confirmation (they are not promoted to active-speech authority). Provisional ambient recognition stays native until final recognition; revisions of closed audio are discarded rather than becoming duplicate model turns. Music rejection remains. Own-voice rejection remains during playback; delayed echo uses the existing ordered-phrase matcher for 1.5 seconds after playback.

## Changed source/test inventory

```text
scripts/locai-tai-services.mjs
scripts/tai-native/Voice/Ambient.swift
scripts/tai-native/Voice/VoiceModule.swift
src/components/TaiAppHost.tsx
src/components/tai/TaiCompanion.tsx
src/utils/tai/ambient/ambient.ts
src/utils/tai/appleSpeechAdapter.ts
src/utils/tai/senses/lookDirect.ts
src/utils/tai/sessionProtocol.ts
tests/live-session/v6854-ambient-continuation.ts
tests/support/voice-ambient/scenarios.swift
```

## Focused verification at source 4c38da57464949bcb59abad70e4d9e6f3c2cc6d2

- `node scripts/run-suites.mjs --suite live-session v6854-ambient-continuation tai-ambient v6853-speech-turn-integrity v684-r1-lifecycle apple-interruption-boundary tai-ended-by tai-voice-bargein tai-voice-yield tai-native-launcher v6853-direct-look --no-cache --report-dir /workspace/artifacts/LocAI-v6854/final-live` — **10/10 files PASS, exit 0**.
- `node scripts/run-suites.mjs --suite mounted-ui decision-lab.tsx export-button-portal v6831-controls roundtable-presentation-scope tai-rail-rehome v6853-tai-host-lifecycle --no-cache --report-dir /workspace/artifacts/LocAI-v6854/final-mounted` — **6/6 files PASS, exit 0**.
- `npm run build` — version/typecheck/build PASS, exit 0. Existing dynamic-import chunk warnings retained. Separate typecheck PASS.
- `npm run tai:ambient-sim` — **NOT RUN: no Swift toolchain** (script exits 0 for unavailable tooling; this is not a simulator pass). Existing embedded Swift barge-in simulations likewise NOT RUN. Sixteen new native scenarios cover continuation, playback-vs-generation, expiry, five-minute cap, reset, cancellation, own voice, music, end commands, re-wake, provisional revisions and delayed echo.

Raw final reports/logs are in [evidence](evidence/). Runner receipts report a clean source checkout. Earlier development failures are retained externally: test fixture initially exercised the unstreamed reply path without turn propagation; lifecycle test exposed stale events after disposal; a barge-in test caught an unnecessary replyEnd on ordinary active speech, narrowed back to the existing active-speech behavior. Final tests exercise both streamed and complete ambient responses. Initial npm install failed on an unwritable default cache; explicit workspace cache succeeded. No full release grid was run.

## Final deadline correction

After the 16-file frozen run, `1dff606ed1e06bde89d443fd1d959127643bf2f1` changes only Ambient.swift and its scripted scenarios: timely speech cancels the inactivity timer so it can finish naturally under the hard engagement cap; stalled provisional recognition fails closed. No application TypeScript, build inputs or maintenance source changed. Focused `tai-ambient` and `v6854-ambient-continuation` then PASS 2/2, exit 0, on the clean latest source; receipts in evidence/deadline-followup. Native Swift scenarios still NOT RUN; no newer native execution claim. The 16-file/build receipts apply to 4c38da5, not a rerun on the native-only follow-up.

## Limits and required stop

**STOP for real-Mac speech smoke before Gate B.** The attached PLAN.md explicitly requires this Gate A stop. No native macOS compilation, acoustic recognition, audio playback, or new owner acceptance is claimed. Existing ambient policy ignores speech overlapping TAI playback; the separately qualified active-speech barge-in engine and policies remain unchanged. Deliberate interruption, speaker echo, ASR finalization latency and effective deadline edges need native smoke. Speech received before the inactivity deadline may finish after it, bounded by the five-minute cap. Stalled provisional recognition returns to ambient after the existing 1.6-second closure delay plus a six-second settlement cap. These timing edges require native evaluation.

On the Mac, check out this feature branch and run the usual launcher/native build. Arm ambient explicitly; say “Hey TAI” plus a question; after real audio finishes ask two or three follow-ups without a wake. Check retained context and listening/thinking/speaking states. Wait 20 seconds after audio and verify ordinary speech is ignored and the ambient perimeter returns; wake again. Check bare wake/delayed question, “That's all”, “Stop listening”, visible Stop, disarm, consent expiry, visibility loss, music and speaker echo. Record helper build and any failure before proceeding.

B/C/D/E, lint reduction and final version/qualification handoff remain unimplemented. The independent read-only maintenance verification below was completed under the owner's explicit closure direction; it does not waive the feature gates.
