# v6.8.6.1 — Scribe Mode, Minutes Delivery & TAI Voice Pilot · PROGRESS

Plan: `LocAI_v6_8_6_1_SCRIBE_MINUTES_TAI_VOICE_PILOT_BUILD_PLAN_2026-10-27.md` (owner upload; scope locked).
Logical branch `feat/v6.8.6.1-scribe-voice`, git ref **`claude/nifty-cerf-p7z76x`** (D-01).
Baseline `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (v6.8.6, requalified PASS 344/344).

## Current gate

**STOP AT GATE S — Gates 0, A–F and D2 are implemented and pushed. The temporary smoke panel, owner instructions and browser evidence are ready. OWNER-MAC ACCEPTANCE PENDING.**

**Current corrective:** owner reports discovery regression after `248dc65`. Fixed positive-preserving Node/worker merge with separate provenance and retained last verified results during errors; nested shard indexes resolve relative to their own directory. Saved voices/preset definitions no longer depend on discovery completing. Voice Studio refreshes each surface independently, retains successful results and shows sanitized resolver errors; an installed engine is not offered reinstall for worker/discovery failure. See [CACHE_PREVIEW_REPAIR.md](CACHE_PREVIEW_REPAIR.md). **Gate S remains pending actual generated audible speech.**

**Owner step:** one ordinary in-app Ryan Preview as described in [CACHE_PREVIEW_REPAIR.md](CACHE_PREVIEW_REPAIR.md). Report audible generated speech or the displayed error; Gate S acceptance remains pending. Builder resumes only from those results. H/version bump/qualification remain pending.

**2026-10-30 Voice Studio repair:** independent RCA and minimal repair in [VOICE_STUDIO_RCA.md](VOICE_STUDIO_RCA.md) (discovery hid loadable models; unknown discovery blocked Preview before the worker; Preview playback exceeded the 256 KiB per-call cap). Owner Mac: Preview speaks (060924d).

**2026-10-30 smoke round 2:** fixes for the owner's round-1 findings and a simpler smoke panel in [SMOKE_ROUND2.md](SMOKE_ROUND2.md). Round 2 results and round 3 fixes in the same file (Qwen 422 = token limit; scribing frame cap removed; transcript in the minutes card; strip/pill lifecycle; discard-only power test). Owner accepted round 3 with two findings (fixed in 51ffc0e); Gate H done. STOP: ready for qualification.

## Gates

- [x] Gate 0 — baseline, inventory, branch, toolchain ([GATE_0_INVENTORY.md](GATE_0_INVENTORY.md))
- [x] Gate A — Scribe capture
- [x] Gate B — Session, storage, retention
- [x] Gate C — Minutes pipeline
- [x] Gate D — Delivery and the scribing UI (browser screenshots committed at Gate S)
- [x] Gate E — Qwen3-TTS host
- [x] Gate F — Playback, engine selection, fallback
- [x] Gate D2 — Voice Calibration voice studio
- [x] Gate S — Temporary panel; three owner-Mac rounds; **owner accepted round 3** (2026-10-30, [SMOKE_ROUND2.md](SMOKE_ROUND2.md))
- [x] Gate H — Closeout: panel removed, version 6.8.6.1, docs, runbook → **STOP; ready for qualification** ([HANDOFF.md](HANDOFF.md))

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
- **D-18 amended (owner Mac).** Scribing no longer caps frames or forces reduced motion: a frozen look (round 1), then a chunky one at 12 fps (round 2). It draws at the owner's resting cadence and pulses once per heard update (≤ 2/s). `SCRIBING_FPS` is gone.
- **D-19 amended (owner Mac).** The composer strip shows only while capturing. The conversation has a TRANSCRIBING row (indicator, elapsed, words), then "Writing the minutes…", then one pill per meeting that opens the minutes window. The full minutes card lives in that window, where Full transcript is inline.
- **D-28 Owner decisions (recorded at Gate H).**
  - **Minutes home:** a Markdown file in a LocAI Project ("Meetings" by default, changeable per meeting), plus a pill in the conversation and Apple Notes one tap away.
  - **Transcript retention:** raw transcripts only, 30 days by default (owner setting), with a tombstone on the minutes. The Full transcript is viewed and exported from the minutes window and never copied into a project.
  - **TAI's storage:** transcripts are kept in the browser-side `taiLibrary`; saved voices in the launcher's TAI store.
  - **Voice design:** design → clone. VoiceDesign produces a clip and its exact words, and Base clones and locks that voice for new words.
  - **Engine selector:** Apple / Qwen3-TTS / Both. Both is the default once a voice is saved, and Apple falls back per sentence.
- **D-29 Command phrases as recognized (owner Mac).** Start: any sentence of a turn, TAI's spellings `tai/thai/tie/ty/tye/tay/todd` plus filler. Stop/cancel/status: TAI's spellings plus `ty` (Apple writes the owner's "TAI" as "Ty") without a comma, also at the end of a longer utterance. "Todd" never stops a meeting.
- **D-30 Minutes final pass ≤ 768 tokens** (the Qwen worker's `MAX_OUTPUT_TOKENS`; 1,600 was a 422 on every meeting). Without Qwen, action items are quoted from the transcript, and the Apple Cloud polish may only reword. Rolling intervals also close on the wall clock.
- **D-31 Gate H closeout.** The smoke panel, checks module and scalar hooks are removed (tail-rate stats, visual-state log, launcher process sampler, scoped retention clock), and `v6861-closeout.ts` proves it. Two v6.8.6 assertions this build had made stale were updated with the reason in place:
  - `v686-closeout`: the runtime is now wrapped by `withScribing`;
  - `v686-owner-shortcuts`: the reserved Notes row shifts the owner rows by one.
- **D-32 Lint.** Measured at the baseline `9b9152c`: 273 errors / 204 warnings (the runbooks' "272" was one stale). At the freeze: 279 / 205. The added errors are in this build's UI:
  - 2 `set-state-in-effect` and 1 `purity` in `TaiMinutes.tsx`;
  - 1 `refs` in `TaiAppHost.tsx`;
  - 2 `no-control-regex` (file-name sanitizers).
  Three `rules-of-hooks` reports were a false positive (a click handler named `useVoice`) and were cleared by renaming it `lockVoice`. Lint is information only per the plan; the rest is recorded for the planner and not fixed here.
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

## Builder handoff — resume here

Verified continuation base `91047a517fe6f5371a929bff7ff31785ad1f8efd`;
pre-development checkpoint `1b551d2` (clean branch/HEAD/remote verification).
E/F implementation and focused results: [E_F_CHECKPOINT.md](E_F_CHECKPOINT.md).

D2 voice studio complete: [D2_CHECKPOINT.md](D2_CHECKPOINT.md).
Gate S prepared: [S_CHECKPOINT.md](S_CHECKPOINT.md), [owner steps](SMOKE_PANEL.md),
91 browser captures in [screens/index.json](screens/index.json). **STOP for owner testing.**
H (including version bump and release closeout) requires separate owner acceptance.
No full grid or qualification. Version/release status remain 6.8.6 until H.
Gates 0 and A–D stay preserved; no merge or edit to main.

Environment: `npm ci` with install scripts, inherited proxy/CA and
`npm_config_cache=/workspace/.npm-cache`; Swift 6.2 archive SHA-256 and GPG
verified per Gate 0 (historical keyring used, exact fingerprint checked).
`LOCAI_SWIFTC=/tmp/locai-swift62/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc`
and `CLANG_MODULE_CACHE_PATH=/tmp/locai-swift62/module-cache` (home is read-only).
Use network-enabled execution for test subprocesses and loopback sockets.

Corrections to earlier decisions: Hugging Face metadata is reachable here;
all seven catalog repos and Apache-2.0 licenses verified, and all nine official
preset descriptions recorded. Mid-sentence failure repeats the sentence in
Apple with a partial-failure receipt; it no longer silently ends the reply.
No model weights downloaded. Actual MLX, AVFoundation, audio, power/heat and
the owner's reference clip are still owner-Mac inputs.
