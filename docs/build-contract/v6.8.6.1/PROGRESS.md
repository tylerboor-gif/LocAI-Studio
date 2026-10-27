# v6.8.6.1 — Scribe Mode, Minutes Delivery & TAI Voice Pilot · PROGRESS

Plan: `LocAI_v6_8_6_1_SCRIBE_MINUTES_TAI_VOICE_PILOT_BUILD_PLAN_2026-10-27.md` (owner upload; scope locked).
Logical branch `feat/v6.8.6.1-scribe-voice`, git ref **`claude/nifty-cerf-p7z76x`** (D-01).
Baseline `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (v6.8.6, requalified PASS 344/344).

## Current gate

**Gate A complete.** Next: Gate B (session, storage, retention).

**Resume step:** install Swift 6.2 per `GATE_0_INVENTORY.md`, `export LOCAI_SWIFTC=…/usr/bin/swiftc`, install npm with the documented proxy invocation, then continue at the first unchecked gate below.

## Gates

- [x] Gate 0 — baseline, inventory, branch, toolchain ([GATE_0_INVENTORY.md](GATE_0_INVENTORY.md))
- [x] Gate A — Scribe capture
- [ ] Gate B — Session, storage, retention
- [ ] Gate C — Minutes pipeline
- [ ] Gate D — Delivery and the scribing UI
- [ ] Gate E — Qwen3-TTS host
- [ ] Gate F — Playback, engine selection, fallback
- [ ] Gate D2 — Voice Calibration voice studio
- [ ] Gate S — Temporary smoke panel → STOP for owner
- [ ] Gate H — Closeout → STOP

## Decision register

- **D-01 Branch.** Session ref `claude/nifty-cerf-p7z76x` holds the work; `feat/v6.8.6.1-scribe-voice` is the logical name (v6.8.6 D-01 precedent). It starts exactly at the baseline.
- **D-02 Placeholders.** PCC from Senses = yes (smoke round 2); iPhone microphone = partial (default route owner-proven; explicit route owner-Mac VERIFY). So "Polish minutes with Apple Cloud" is shown and defaults on.
- **D-04 Scribe is a Listener mode.** `Listener.start(…, scribeMode: true)` reuses the round-5 capture route, fresh graph and mic picker. Results go to `ScribeEngine`; no `VoiceTurnEngine` energy (barge-in off), no AmbientEngine, no SoundGate. `ScribeEngine` borrows `AmbientEngine.wakeLength` through a non-scheduling instance, so `Ambient.swift` is unchanged.
- **D-05 Duration.** Live/ambient keep their 30-minute clamp (Swift and launcher). Scribe has its own: default 3 h, 4 h maximum, warning 10 minutes before (`ScribeLimits`, `SCRIBE_DEFAULT_SECONDS`/`SCRIBE_MAX_SECONDS`).
- **D-06 Stop keeps the last words.** A scribe stop (not cancel) removes the tap, finishes the input, awaits `finalizeAndFinishThroughEndOfInput` and the results task, then drains the main queue before `scribeStopped`, so the sentence before "that's a wrap" is kept.
- **D-07 Rollover (VERIFY).** A recognizer failure while scribing starts a fresh analyzer on a new stream (next buffer goes there), continues the audio clock via an offset, and records an `interruption` segment (reason `rollover`); bounded to 3. No proactive rollover interval: whether SpeechAnalyzer needs one for 3–4 h is unknown and owner-Mac smoke check 6 / the 20-minute meeting will show it.
- **D-08 Device loss while scribing.** The v6.8.6 fallback rule is applied in place (system default), an `interruption` segment records the time, `scribeInterrupted` lets TAI announce it once; the meeting continues.
- **D-09 Time-indexed option (VERIFY).** Scribe mode asks the transcriber for `attributeOptions: [.audioTimeRange]`; live sessions are unchanged. If SDK 26.5 rejects it, `makeTranscriber` is the one place to change.
- **D-03 B4 SoundGate.** Scribe mode creates no SoundGate and passes tap buffers to no other queue, so the SoundGate buffer-copy fix is not in scope (plan §B4 condition not met).

## Log

### Gate 0 (2026-10-27)
- Baseline confirmed and recorded; the STOP condition is not triggered.
- Swift 6.2 pinned toolchain installed and verified (SHA-256 + GPG VALIDSIG); all five existing simulations exit 0 on it.
- `npm ci` with the documented proxy invocation, postinstall enabled; ONNX loads.
- Inventory written.

### Gate A (2026-10-27)
- `scripts/tai-native/Voice/Scribe.swift` (`ScribeEngine`, `ScribeLimits`), Foundation only.
- `VoiceModule.swift`: scribe mode in `Listener` (D-04 to D-09); ops `scribeStart`/`scribeStop`/`scribeCancel`/`scribeStatus`; events `scribeStarted`, `scribeSegment`, `scribeTail`, `scribeGap`, `scribeWarning`, `scribeStatus`, `scribeCancelPending`, `scribeCancelExpired`, `scribeStopRequested`, `scribeInterrupted`, `scribeRollover`, `scribeStopped({reason, segments, words, durationSec, discarded})`.
- Launcher allowlist (`locai-tai-services.mjs`): the four scribe verbs; `scribeStatus` returns LocAI Voice's answer; the legacy helper refuses them.
- Fixture twin (`fixture-broker.mjs`): scribe ops and phrase sets (checked equal to Scribe.swift); `--behave scribe-fast` scales the cap for tests.
- `npm run tai:scribe-sim` (Linux simulation, Swift 6.2): 16/16 correct, including N1/N2 negative controls; exits 1 on NOT RUN.
- Test `tests/live-session/v6861-scribe-capture.ts`: 5/5 PASS (Linux simulation + fixture + source-static for the Listener wiring).
- Regression (fixture, Linux): `tai-voice*`, `tai-native*`, `tai-ambient`, `tai-senses`, `tai-apple*`, `v6854-ambient-continuation`, `v686-mic`: PASS. Observation: `tai-ambient.ts` failed once (`consent_end_stops_capture_and_says_why`, a 600 ms consent-expiry timing check) during a grouped 12-file run, then passed twice on this tree and once on the clean baseline. Recorded as intermittent and pre-existing; not changed.
