# v6.8.6.1 — Scribe Mode, Minutes Delivery & TAI Voice Pilot · PROGRESS

Plan: `LocAI_v6_8_6_1_SCRIBE_MINUTES_TAI_VOICE_PILOT_BUILD_PLAN_2026-10-27.md` (owner upload; scope locked).
Logical branch `feat/v6.8.6.1-scribe-voice`, git ref **`claude/nifty-cerf-p7z76x`** (D-01).
Baseline `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (v6.8.6, requalified PASS 344/344).

## Current gate

**Gates A–D complete and pushed. Gates E/F in progress (WIP checkpoint, paused at the owner's request for budget).** See "Builder handoff — resume here" below.

**Resume step:** install Swift 6.2 per `GATE_0_INVENTORY.md`, `export LOCAI_SWIFTC=…/usr/bin/swiftc`, install npm with the documented proxy invocation, then continue at the first unchecked gate below.

## Gates

- [x] Gate 0 — baseline, inventory, branch, toolchain ([GATE_0_INVENTORY.md](GATE_0_INVENTORY.md))
- [x] Gate A — Scribe capture
- [x] Gate B — Session, storage, retention
- [x] Gate C — Minutes pipeline
- [x] Gate D — Delivery and the scribing UI (screenshots pending, taken before Gate S)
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
- **D-10 Scribe transport.** LocAI Voice has one event stream subscriber, so a voice session's adapter attaches itself as the scribe transport (it lends the microphone, forwards scribe events, speaks host lines, resumes live capture afterwards). With no voice session, `scribeSession` opens LocAI Voice itself (Start pill, text sessions). The live capture's stop is awaited before `scribeStart` (one capture at a time); the session sees `mic.stopped` reason `switch`, which keeps audio ownership.
- **D-11 No conversation while scribing.** `withScribe` wraps every local responder (outermost). While scribing it answers every turn itself (stop / cancel-with-confirmation / status / "I'm only listening"); spoken turns never become turns because LocAI Voice emits segments, not finals.
- **D-12 Confirmation before capture.** `startScribe` waits for TAI to finish speaking the confirmation (`whenQuiet`) before the microphone switches, so "Taking minutes…" is not transcribed.
- **D-13 Grounding is deterministic.** An action item's owner stands only when said aloud *assigning* the work in its source segment (or the next): "Dana will…", "Dana, can you…", "assigned to Dana". A mention ("Priya said the venue…") or an "I'll" (no name) is Unassigned. A date stands only as a stated deadline ("by Friday") or with an assigned owner. The trap test caught the first, weaker rule (name merely present); it was tightened before commit. The Apple Cloud polish passes through the same rules.
- **D-14 Qwen for minutes is called directly.** `minutesBrains.ts` calls the launcher's Qwen worker with one system and one user message, not the conversational responder, which interprets look phrases inside a transcript as requests.
- **D-15 Rolling notes on the transcript clock.** A note is scheduled when the transcript passes each interval boundary, and covers exactly the segments up to that boundary (plus any missed chunk). Notes are Apple-sized (≤ 7,000 characters per prompt); the final Qwen input stays within ~34,000 characters, condensing notes first when they would take more than 60% of it.
- **D-16 Minutes storage.** Structured minutes live under `tai:minutes:*` (never expire) for the card; the Markdown is a project file (`source: 'model'`, written by TAI) in the minutes project through `projectStore.setProjects`, the same path as other project files.
- **D-17 Notes lane.** `NOTES_SHORTCUT = "TAI Save to Notes"`, auth kind `notes` (runs only that name); owner/general runs of it are refused and it is filtered from owner shortcut listings (`isReservedShortcut`).
- **D-18 Scribing visual state.** `HorizonState` `scribing` (own profile: 9.6 s breath, minimal motion; own rose tint; hot-mic marker). `withScribing` (taiModel) maps rest/listening/transcribing/processing to scribing; speaking (a status line), deliberating, interrupted and error keep their look. Power: the horizon draws at `SCRIBING_FPS` = 12 (static under reduced motion), and TaiScene goes near-static (reduced-motion rendering) with the same 12 fps cap (`setFrameCap`). TaiCompanion receives `scribing` as a prop (its containment test forbids session/sender imports).
- **D-19 Strip and pane.** The strip replaces the composer footer's status slot (`LabComposer scribeStrip`), so it is never stage text and the bar keeps its one row; Full and the Mini whisper composer both get it. The preview pane is a 44 px-row virtualized list anchored above the strip, opening only on tap.
- **D-20 Open = minutes viewer.** The existing `ArtifactViewer` is the sandboxed HTML-artifact stage bound to Project/Hub artifact records; minutes are Markdown, so the card's Open shows a read-only minutes viewer (same Markdown as the project file).
- **D-21 No probe on render.** "Polish with Apple Cloud" is offered while the owner's Apple Cloud lane setting is on (D-02: it works from LocAI Senses); the lane is exercised only when minutes are written, and a failure is recorded on the minutes. A first version probed `laneReadiness` on render and broke the "nothing touches the network on render" contract (`tai-vision-evidence`, `tai-composer`); fixed before commit.
- **D-22 Retention start is deferred 5 s.** Running the retention transaction at mount delayed the Projects load in `test-lab.tsx` (route names not ready within the test's settle window). Production still runs it at startup, 5 s in, then hourly.
- **D-23 mlx-audio pin.** `mlx-audio==0.5.9` (uploaded 2026-10-13, the newest version ≥ 14 days old on 2026-10-27; MIT per its METADATA). It needs `mlx>=0.31.1` and `transformers>=5.14`, unlike the Qwen worker's pinned mlx-vlm 0.7.8, so TTS runs as a **sibling worker in its own venv** (`LOCAI_TTS_PYTHON`, default `~/locai-tts/.venv/bin/python`), managed by the same launcher. No Swift package system was added.
- **D-24 Hugging Face unreachable from the container** (proxy 403). Preset speaker names come from the mlx-audio 0.5.9 README bundled in the wheel (`PRESET_SOURCE`); repo ids in `TTS_MODELS` and the Qwen3-TTS model license are **VERIFY on the owner's Mac**. Sizes are read from disk or Hub metadata at query time, never hard-coded (the fixture has its own labelled sizes).
- **D-25 Saved voices live in the launcher's TAI store** (`.locai/tai/voices/<id>/ref.wav + meta.json`, `scripts/tai-store/voices.mjs`), beside calibration/appearance, never expiring: the worker needs file paths, and B2 keeps the browser `taiLibrary` to transcripts only.
- **D-26 Generated speech is launcher-piped.** The browser sends `speakGenerated` (one sentence, ≤ 400 chars); the launcher synthesizes (queued, one at a time) and streams chunks to LocAI Voice `playAudio`; no first audio within `firstAudioMs` (1.5 s) or any failure → the owner's fallback Apple voice speaks it and a `ttsFallback` event records why. `ttsPrefetch` gives the one-sentence lookahead. Heard text for generated audio is a proportional, whole-word estimate (basis `proportional-estimate`).
- **D-27 Build list fix.** Gate A never added `Voice/Scribe.swift` to the Voice source list in `scripts/tai-native/build.mjs`, so the Mac build would have failed. Fixed in this checkpoint together with `Voice/GeneratedPlayback.swift`. Add a test that every `Voice/*.swift` (except tests) is in that list.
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

### Gates B and C (2026-10-27)
- `src/utils/tai/library/taiLibrary.ts`: transcripts in chunks of 200 segments on the idb KV store; index + tombstones; retention 7 / 30 (default) / 90 / Forever, hourly and at startup.
- `src/utils/tai/scribe/`: `scribeIntent.ts` (phrases), `scribePrefs.ts` (settings), `scribeSession.ts` (controller, transports, `withScribe`), `minutes.ts` (shape, grounding, Markdown, validator), `minutesPipeline.ts` (rolling + final + polish), `minutesBrains.ts` (Apple/Qwen/Apple Cloud), `minutesDelivery.ts` (record, project, Notes, export).
- `appleSpeechAdapter.ts` attaches the scribe transport; `host.ts` wraps every local responder with `withScribe`; `artifactShapes.ts` registers `meeting-minutes`; `senses/shortcuts.ts` adds the Notes lane.
- Tests (Linux, fixture): `storage-integrity/v6861-tai-library.ts` 5/5, `live-session/v6861-scribe-session.ts` 5/5, `live-session/v6861-minutes-pipeline.ts` 7/7, `live-session/v6861-scribe-capture.ts` 5/5. Regression: `v686-shortcuts*`, `v686-owner-shortcuts`, `v686-cloud-lanes` PASS. Typecheck exit 0.

### Gate D (2026-10-27)
- `src/components/TaiMinutes.tsx` (ScribeStrip, ScribePreview, MinutesCard, MinutesCards, MinutesViewer, TaiMinutesSettings), `src/components/ProjectMinutesNote.tsx`, `src/styles/73-v6861-scribe-voice.css` (existing tokens only).
- Wiring: `LabComposer` (`scribeStrip`), `TaiConversation` (`afterTurns`, "Listening & minutes" fold, `voiceEnginesPanel` slot), `TaiAppHost` (configureScribe with production brains, delivery, retention schedule, minutes index, viewer), `TaiCompanion` (`scribing` prop), horizon bus / TaiScene (scribing state, frame cap), `ProjectPanels` (read-only note), `TaiShortcutsPanel` (Notes lane row).
- Tests: `mounted-ui/v6861-scribe-ui.tsx` 8/8; `live-session/v6861-minutes-delivery.ts` 3/3. Full `mounted-ui` suite: all files pass once the clone has full history (`gallery-radial-preview` runs `git show` on a historical commit and fails in a shallow clone, on the baseline too; `git fetch --unshallow` fixes it). Typecheck exit 0.

## Builder handoff — resume here (WIP checkpoint, 2026-10-27)

**Pushed state.** Gates 0, A, B, C, D are complete, tested and pushed (last gate commit `4548a0f`). This checkpoint commit adds Gate E/F work in progress. **Nothing in E/F is verified end to end yet**; do not treat it as complete. Typecheck was exit 0 just before the checkpoint.

**Environment setup (fresh session).**
1. `git fetch --unshallow origin` (one mounted-ui test needs full history).
2. Swift 6.2 per `GATE_0_INVENTORY.md` (verify SHA-256 + GPG), `export LOCAI_SWIFTC=<dir>/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc`.
3. `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` (no `--ignore-scripts`).
4. Check the checkpoint still holds: `npx tsc -b --pretty false`; `npm run tai:scribe-sim`; `npm run tai:playback-sim`; `node scripts/run-suites.mjs --suite live-session v6861`; `--suite mounted-ui v6861`; `--suite storage-integrity v6861`.

**What exists for E/F (in this checkpoint).**
- `scripts/locai-tts-worker.py` — Python worker (mlx-audio 0.5.9): /health, /models, /download (NDJSON), /delete, /synthesize (NDJSON PCM16 chunks + metrics, ≤ 400 chars), /unload, /cancel, /shutdown; injectable runtime. **Not yet exercised**: write a Linux test that runs it with a fake runtime (`runtime_factory`) through its HTTP API (`python3 -m py_compile` at least).
- `scripts/locai-tts-service.mjs` — catalog (`TTS_MODELS`), presets, fixture backend (`LOCAI_TTS_FIXTURE=1`, `LOCAI_TTS_FIXTURE_BEHAVE`: not-installed, all-downloaded, base-downloaded, slow-first-audio, fail, fail-mid, download-fails), worker backend, consent-gated downloads, voices, design/preview WAV, metrics/fallback rings, idle unload, serialized synthesis queue. Mounted at `/tai/tts/*` from `scripts/locai-tai-services.mjs`.
- `scripts/tai-store/voices.mjs` — saved voices (WAV validation 1–45 s, exact transcript required).
- `scripts/locai-tai-services.mjs` — verbs `speakGenerated`, `ttsPrefetch`; generated-speech jobs, first-audio fallback, abort on interrupt/stop and on a stopped `ttsEnded`; legacy helper refuses them.
- `scripts/tai-native/Voice/GeneratedPlayback.swift` (Foundation; sim `npm run tai:playback-sim` 6/6) and `Speaker.playGenerated` + `playAudio` op in `VoiceModule.swift` (AVAudioPlayerNode on Voice.app's own engine; hold/resume, barge-in refusal, stop with estimate). **Cannot compile on Linux: review by eye; owner-Mac VERIFY.**
- Fixture twin `playAudio` in `scripts/tai-native/fixture-broker.mjs` (joins the same `speaking` state as `speak`).
- Browser: `src/utils/tai/ttsPrefs.ts` (engines Apple/Qwen/Both, fallback Apple voice, first-audio bound, fallback receipts); `TaiVoice.engine` in `voiceAdapter.ts`; `appleSpeechAdapter.ts` sends `speakGenerated` + `ttsPrefetch` for `qwen:` voices, merges Qwen voices into `voices()` by engine selection, records `ttsFallback`, skips the Apple roster check for Qwen voices.

**Next steps, in order.**
1. **Unfinished edit:** in `appleSpeechAdapter.ts` `answer()`, the NON-streaming, non-ambient branch still sends one `speak` with the whole reply and the voice id. For a `qwen:` voice it must split with `SpeechSegments` and go through `enqueue`/`speakSegment` (one sentence per call), then `replyEnd` and `playback.ended` (basis `proportional-estimate`). The ambient branch calls `speakSegment` for the whole text: also split for Qwen voices (≤ 400 chars).
2. Gate E tests: `tests/live-session/v6861-tts-host.ts` (launcher + `LOCAI_TTS_FIXTURE=1`): models/sizes, consent refusal, download progress, delete, voices save/rename/delete (empty transcript refused, active-voice delete refused), design/preview WAVs, metrics, idle unload; worker HTTP layer with a fake runtime.
3. Gate F tests: `tests/live-session/v6861-tts-playback.ts`: playback-fact parity with Apple (`ttsStarted/Progress/Ended`), barge-in during generated speech, hold/resume, fallbacks (not-downloaded, slow-first-audio, fail, fail-mid), lookahead ordering (prefetch of n+1 while n plays), dropdown filtering by engine (`voicesForEngines`/`effectiveEngines`); `provesRan` on `runPlaybackSim`; a static test that every `Voice/*.swift` is in the build list (D-27).
4. UI F2: "Voice engines" fold in the settings rail (`TaiConversation` already has the `voiceEnginesPanel` slot; wire from `TaiAppHost`): Apple / Qwen3-TTS / Both, fallback Apple voice picker, first-audio bound. `VoicePill` in `TaiConversation.tsx`: show an engine badge (`tai-chip`) per voice and mark the active one.
5. `THIRD_PARTY_NOTICES.md`: mlx-audio 0.5.9 MIT (verified); Qwen3-TTS model license VERIFY on the Mac. Voice-ethics line in the studio UI.
6. Gate D2 voice studio in `TaiTuningWorkspace` Voice calibration area (plan §10); Gate S smoke panel (plan §10a) and `SMOKE_PANEL.md` with owner steps (incl. `python3 -m venv ~/locai-tts/.venv && ~/locai-tts/.venv/bin/pip install mlx-audio==0.5.9`); browser screenshots of every changed surface (§11, still pending for Gate D too); **STOP for the owner**. Then Gate H.
7. Update this file and push at the end of each gate. Never run the full grid (plan §12 STOP).

**Known observations.** `tai-ambient.ts` failed once under load (600 ms consent-expiry timing), passed on reruns and on the baseline. `gallery-radial-preview.tsx` needs a non-shallow clone.
