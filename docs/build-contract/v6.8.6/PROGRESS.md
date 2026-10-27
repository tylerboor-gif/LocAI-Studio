# v6.8.6 — Apple Cloud, Shortcuts & Senses Parity · PROGRESS

Plan: `LocAI_v6_8_6_APPLE_CLOUD_SHORTCUTS_SENSES_BUILD_PLAN_2026-10-26.md` (owner upload; scope locked).
Logical branch `feat/v6.8.6-apple-cloud-shortcuts`, git ref **`claude/inspiring-goodall-ph6z3n`** (D-01).
Baseline `51306371d2905cb96e11fc3efa49dbebb02e8ec1` (v6.8.5.4, qualified 334/334).

## Current gate

**Round 5 (final iPhone microphone corrective) complete — STOP.** Frozen source `b49b58ad2d00015518475563622cc12153643353` (tree `ed290062…`, source fingerprint `a0b1bcc4…ad44`); the qualification head is the docs-only commit right after it ([HANDOFF.md](HANDOFF.md#frozen-identity)). The temporary smoke panel has been removed again. No grid, qualification or owner-Mac smoke round was run (corrective §4/§5). The explicit-iPhone capture fix is **owner-Mac VERIFY**: it is written and Linux-checked, but has not been heard on a Mac.

### Round 5 — final iPhone microphone corrective (planner instruction, 2026-10-27)
- **Baseline:** `5a6f1ca7843ef50e18f977c6c8aebe3061264065` (branch HEAD = origin, verified).
- **Evidence:** [smoke/round-4-5a6f1ca-summary.md](smoke/round-4-5a6f1ca-summary.md).
  - Working: System default with the iPhone as macOS's input (67 tap buffers, 107,148 frames, 21 results).
  - Failing: the explicit iPhone (bound correctly; hardware 48 kHz against the node at 44.1 kHz; zero tap callbacks).
- **Root cause, established by evidence:** the failure is in the explicit device-selection and capture-initialisation path, not in the hardware, the recognizer or the conversion. No tap callbacks means nothing downstream can work.
- **Leading hypothesis (VERIFY):** after the device switch on an engine whose input node was created for the default device, the node kept the previous device's 44.1 kHz client rate against the iPhone's 48 kHz hardware. An AVAudioEngine input node cannot resample, so the tap never fired.
- **Not established:** whether aligning the client rate on a fresh engine is enough on macOS 26.5.2 for a Continuity microphone. If it is not, the next step is an isolated Core Audio (AUHAL) input adapter feeding the same SpeechAnalyzer pipeline. That was not built: the smaller fix comes first, per the corrective's "smallest correct implementation".
- **A. Route before engine** (`InputChoice.swift` `resolveCaptureRoute`):
  - **system-default:** no preference; follows macOS.
  - **preferred-is-default:** the preferred mic is macOS's current default input, so the proven default path is used with no `kAudioOutputUnitProperty_CurrentDevice` write.
  - **explicit:** a non-default preferred mic.
  - **unavailable:** the preference is kept; this capture uses System default, reported as a fallback.
  - The route is reported as `micStarted.input.route` and recorded in `MicCapture.route`.
- **B. A fresh engine for every capture graph** (`VoiceModule.swift` `openInputGraph`):
  - An explicit device is set before anything reads the node, and its binding is checked (else `input-not-bound`).
  - The node's client rate is aligned to the hardware rate (`AudioInputs.swift` `alignInputClientRate`, which never asks for more channels than the device has).
  - Then prepare, read both formats and validate the rates are equal (else `input-format-unsupported`, explained). Then tap with format nil.
  - The converter comes only from genuine buffers.
- **C. Streaming is claimed only after real PCM** (`micStreaming`, once per graph after a yield; `MicCapture.streaming`).
  - The silence watchdog makes one recovery on a fresh graph (`reopenInput`, which re-resolves the SAME preferred mic, so it takes the default path if that mic is now the default). Then the plain "no audio" message.
  - A default-matched route whose macOS default moves elsewhere is re-routed to the same mic (at most `MAX_REROUTES` = 2), never to the new default.
  - Explicit-route settle restarts use a fresh, validated graph; default-route restarts re-tap in place (round 4).
  - Observers: one at a time, after start, removed on stop and on reopen.
- **D. Preference continuity:**
  - `noteMicFallback` keeps `inputUID` (D-40), so TAI retries the preferred mic at every start and uses it again when the iPhone is back, without a restart.
  - The Mic pill shows "fallback" only while it is still true ("…isn't available, so TAI is using the system default for now…").
  - macOS's system input is never changed (D-41).
- **Panel removed again:**
  - `TaiSmokePanel.tsx`, `smoke686.ts`, the host mount, the CSS and the round-4 panel tests are deleted; `v686-closeout.ts` passes again.
  - Kept as bounded production telemetry: `CaptureDiag` via `levels.capture`, the `micStreaming` / `inputRecovered` / `input-silent` events, and route reporting.
- **Tests (Linux, with `LOCAI_SWIFTC` set):**
  - `tai:voice-input-sim` E1–E15 all correct (new: E12 routes, E13 format validation, E14 streaming only with PCM, E15 bounded recovery on the same device).
  - `v686-mic.ts` PASS. New: `preferred_iphone_that_is_default_uses_default_path` (fixture `mic-iphone-default`), `route_fresh_graph_validated_bounded_recovery` (static), and the loss / return / kept-preference flow. The silent test asserts no streaming.
  - All 8 v6.8.6 live-session files PASS. Also PASS: `tai-native-build-stall`, `tai-ambient`, the `tai-voice*` files (3), the `tai-native*` files (3), mounted-ui `v686-deliberating`, `tai-companion`, `tai-void-composer` and `taui-stage`.
  - `node scripts/check-version.mjs` → 6.8.6 ✓; `npm run typecheck` exit 0; `npm run build` exit 0 (✓ built in 7.50s).
  - Not supported here: `npm run tai:native-build` / `tai:native-check` (Linux, no Apple SDK). The Swift changes are VERIFY on the Mac.

### Owner-Mac round 4 — planner corrective (iPhone microphone)
- **Owner result on `25b203c`:** native build v6.8.6, echo cancellation off. iPhone Mirroring PASS. iPhone mic: the phone's mic is held, but no transcript, level 0, and TAI never responds.
- **Planner's review:**
  1. A tap delivers its INSTALL format, so round 3's converter rebuild could never fire.
  2. `node.outputFormat` was read right after the device switch and before `engine.prepare()`, so it could still be the previous device's format. The tap was installed with that format.
  3. The restart path never re-checked the bound device.
- **Changes (Voice only):**
  - **A.** `Listener.start`:
    - order: select device → `engine.prepare()` → read `node.inputFormat` (hardware) and `node.outputFormat` → `converter = nil` → `installTap(format: nil)` → start;
    - the converter is built from the tap's first real buffer.
  - **B.** The config-change restart follows `settleRestartPlan`:
    - remove the tap; re-read `engineInputUID`; re-apply `chosenInputUID` if macOS moved it; prepare; read formats; reset the converter; re-tap with format nil; start;
    - `inputSettled` reports the bound UID and both formats.
  - **C.** `onBuffer` builds the converter from the buffer's actual format; the comparison stays only as a cheap guard (it rebuilds after a reset).
  - **D.** `CaptureDiag` (InputChoice.swift) records:
    - the requested UID, and the bound UID at selected / prepared / started / config-N / restarted-N;
    - the hardware and node formats at tap install, and the first buffer format;
    - tap buffers and raw peak/RMS;
    - converter builds, output frames and errors;
    - frames and buffers yielded to the analyzer, and recognizer results;
    - whether `input-silent` fired, and the number of config changes.
    - It is exposed via `levels.capture` and in `micStarted` / `input-silent`.
  - **E.** Linux sim E9–E11 cover `captureStartPlan`, `settleRestartPlan` and `CaptureDiag`. The Core Audio and AVAudioEngine behaviour itself is VERIFY on the owner's Mac.
- **Check 9 restored (check 9 only):**
  - It captures 6.5 s each from System default and every non-virtual input (the Yeti, the iPhone …), with the owner counting aloud.
  - Pass needs tap buffers > 0 and frames yielded > 0 for every capture.
  - It reports whether the "no audio" message fired (`noAudioMessageInConversation`) and an event timeline.
  - The report replaces device UIDs with stable aliases `dev-N` and omits names (D-39).
- **Not touched:** SoundGate. Its buffer-lifetime issue is logged in `docs/V6_8_6_ISSUE_STATUS.md`.
- **Tests:** `v686-mic.ts` (sim E1–E11, `prepare_then_tap_nil_converter_from_buffer`, `round4_check9_pass` / `round4_check9_fail` (fixture `mic-iphone-silent`), `round4_report_aliases_device_ids`) PASS.
  - Typecheck clean. live-session: every file passes except `v686-closeout.ts`, which fails by design (D-38). mounted-ui 86/86.

### Gate H summary
- **Smoke panel removed:** `TaiSmokePanel.tsx`, `smoke686.ts`, `components/tai/visualOverride.ts` and `v686-smoke-panel.ts` are deleted.
  - Its host mount, CSS and containment/camera-policy allowances are gone too.
  - `TaiCompanion` again draws only the live session; it differs from the baseline only by the MacGPT label.
- **Probe code kept, because real features use it:** launcher status `source` / compiler output / `rebuildReason` / `warnings`, `horizonDebug` readings, the Shortcuts manifest `exchangeLeftovers`, and Voice `levels.yieldedBuffers` / `formatChanges`.
- **New test:** `tests/live-session/v686-closeout.ts` (the panel is gone; smoke evidence kept, with no images or device UIDs).
- **Docs:**
  - new: `docs/V6_8_6_CHANGELOG.md`, `docs/V6_8_6_ISSUE_STATUS.md`, `HANDOFF.md`, `CLAIM_MATRIX.md`, `OWNER_MAC_SMOKE.md`, `SONNET_QUALIFICATION_RUNBOOK.md`;
  - updated: `BUILD_STATE.md` / `RESUME.md` / `docs/LocAI_START_HERE.md` (6.8.6 status prepended, history verbatim);
  - marked historical: `SMOKE_PANEL.md` and `screens/capture.cjs`.
- **Version 6.8.6:**
  - bumped in `package.json`, `package-lock.json` (both fields), `src/types.ts` `APP_VERSION` and the `src/pages/Releases.tsx` current row;
  - added the `RELEASE_MANIFESTS` 6.8.6 entry (17 blocking suites + nine focused files);
  - added the `tai:screen-geometry-sim` script;
  - `node scripts/check-version.mjs` → `6.8.6 ✓`.
- **Version-coupled contracts:**
  - `app-root.tsx` now accepts the current row's stated qualification lifecycle (D-36);
  - added the `docs/qualification/v6.8.6/FINAL_QUALIFICATION.md` placeholder (D-36);
  - these three files failed for exactly this reason in the 6.8.5.4 qualification.
- **Verification:**
  - `npm run typecheck` exit 0; `npm run build` exit 0 (`✓ built in 7.26s`).
  - All v6.8.6 focused files and the version-coupled contracts PASS.
  - On the committed freeze: bench-integrity 19/19, mounted-ui 86/86 and live-session 52/52 files PASS (Linux, fixture, `LOCAI_SWIFTC` set).

### Owner-Mac smoke results, round 3 (on `2b11237`, the owner-approved extra round, D-32) — `smoke/round-3-2b11237.json`, `smoke/round-3-senses-crash.txt`
- **Passed:** 7 Escalation (answer "391", receipt complete); 9 Microphones (iPhone mic started in 3.3 s). The Mini composer fix is confirmed by the owner.
- **Still failing:**
  - **12:** LocAI Senses aborted again. The crash report shows `__assert_rtn` in SkyLight `SLSGetDisplaysWithRect`, called from `SCContentFilter initWithDesktopIndependentWindow:` in `screenCapture(target:)`.
  - **iPhone mic in a real conversation:** the phone's microphone stayed on all session, but no words and no answer. Check 9's iPhone run read level exactly 0, the same symptom.
- **Fixes (Linux-checked; owner-Mac VERIFY):**
  - **12:** new `Senses/ScreenGeometry.swift` (Foundation only, sim G1–G5): `displayIndexHolding`, `windowCropOnDisplay`, `preferredWindowIndex`.
    - `screenCapture` finds the window's display itself and refuses a window on none.
    - The iPhone Mirroring window never goes through `desktopIndependentWindow`. It is captured as `SCContentFilter(display:including:[w])` with `sourceRect` = the window's crop.
    - Targets offer one Mirroring window: the largest on a display.
    - Tests: `v686.f.screen_geometry_sim`, `v686.f.mirroring_avoids_window_filter`. `v6853` geometry pin updated for `crop ??`.
  - **iPhone mic:** `onBuffer` converted with the converter built at start. Once the iPhone mic was running at its own format, every `convert` failed, so nothing reached the level meter or SpeechAnalyzer while audio flowed.
    - The converter is rebuilt from the buffer's format (`inputFormatChanged`).
    - A settle restart re-taps with the fresh format.
    - A 5 s watchdog emits `error` `input-silent` ("…received no audio from it…"), so a silent session is reported, never hidden.
    - `levels` reports `yieldedBuffers` / `formatChanges`; check 9 now requires `yieldedBuffers > 0`.
    - Fixture behave `mic-iphone-silent`.
    - Tests: `v686.e.silent_input_is_said_not_hidden`, `v686.e.converter_follows_device_format`.
- Owner instruction (round 3): "If you think you've got a concrete fix, go ahead and patch it and continue through Gate H (stop before full grid or qual)."
  - The builder judged both fixes concrete: the crash site is exactly the initializer now avoided, and level 0 with the device held matches the converter failure.
  - Both are carried as owner-Mac VERIFY items in `OWNER_MAC_SMOKE.md`.
- D-33: the builder redacted the unscrubbed CoreAudio UID (the report's `requested` key) in the committed round-3 report.

### Owner-Mac smoke results, round 2 (on `ff91508`) — `smoke/round-2-ff91508.json` (owner-Mac evidence) · the plan's LAST re-run round
- **Now passing:**
  - 3 Apple Cloud: "PCC test complete." in 2.4 s, so the RTF fix works on the Mac.
  - 4 MacGPT: 1.8 s.
  - 6 Cancel: cancelled cleanly, nothing left behind.
  - 8 Deliberating visual: owner answered Pass on both.
- **Still failing:** 7, 9 and 12. Owner-reported context:
  - 9: the iPhone's microphone indicator came on and stayed on.
  - 12: run again with Qwen loaded.
  - The iPhone mic also failed in a real conversation the night before.
- **Owner UI note:** the Mini TAI composer truncated its pills (Voice · Mic · Check).

Diagnosis and fixes (built and checked on Linux only; **not verified on the Mac** because the round limit is reached):
- **9, a real defect (Gate E), also behind the failed real conversation.** `AVAudioEngineConfigurationChange` observers were added with a block, but `stop()` called `removeObserver(self)`, which does not remove block observers. Each capture left one behind. The observer was also registered before `engine.start()`. So choosing the iPhone mic, which changes the engine's device, fired the stale observers and the new one; each treated the change as "device lost" and stopped the capture being started. That produced `deviceChanged` ×2, `kAUStartIO` 'stop' and `micStopped` ×3.
  - Fix in `VoiceModule.swift`:
    - the observer token is kept and removed in `stop()`; one observer at a time, registered after the engine runs;
    - a change during the first 4 s, with the chosen device still present, restarts the engine (at most 3 times) instead of stopping;
    - `engine.start()` is retried for an owner-chosen input that is still present: up to 5 attempts, about 6 s;
    - new events `inputSettling` / `inputSettled`; `micStarted.startAttempts`.
  - The decisions live in `InputChoice.swift` (`configurationChangeAction`, `engineStartRetryDelayMs`), covered by sim E7/E8.
  - Static guard: `v686.e.config_observer_one_at_a_time_after_start`.
- **12, LocAI Senses stopped during the Mirroring window capture (cause unconfirmed; the crash report was requested).** The only Mirroring-specific input is the window's `SCContentFilter.contentRect`. A non-finite or absurd size there traps in `screenCaptureSize` / geometry `Int(...)` conversions, which the Linux check confirms for `CGRect.infinite`. `screenCapture` now refuses an unusable rect (`screenRectUsable`) with an "unavailable" message instead of trapping.
- **7, a test-criterion defect.** Inside TAI's full prompt, "Reply with exactly … PCC test complete" drew a refusal from Apple's model ("as a language model created by Apple, I can't … run tests"). The receipt was complete and the answer was plain words, which meets the plan's criterion. My round-1 exact-text rule was stricter than the plan. The check now asks an ordinary question (`ESCALATION_PROMPT`) and requires a complete receipt plus a non-empty plain-text answer. Observation for the planner: the lane answer spoke as "a language model created by Apple" rather than as TAI.
- **Mini composer:** below 620 px the Voice and Mic pills become a glyph and caret (speaker / microphone ▾), with the full label kept as the accessible name and title, the same pattern as Check Readiness → Check. Wider pills now end long names in "…" instead of spilling both ways. Evidence: `screens/round2-composer-{mini,full}-{light,dark}.png`.
- Suites after these fixes (Linux, fixture, with `LOCAI_SWIFTC`): mounted-ui 86/86 files, live-session 52/52 files. Typecheck clean.
- D-32: the round limit is reached with 7, 9 and 12 fixed but unverified on the Mac. Owner to choose: a third verification round outside the plan, or Gate H with these three recorded as owner-Mac VERIFY items in the qualification runbook.

### Owner-Mac smoke results, round 1 (on `3936eec`) — `smoke/round-1-3936eec.json` (owner-Mac evidence)
Both apps built and native-check passed. Results:
- **Passed (10):** 1 build, 2 folder, 5 failure handling, 7 escalation (receipt), 10 echo A/B, 11 Desk View (owner: shows the desk), 13 context fallback, 14 retained state.
- **Failed:** 3 Apple Cloud and 4 MacGPT, both answered in about 2 s. 9 Microphones: the iPhone mic gave no `micStarted` within 8 s, yet it started fine in check 10.
- **Unknown:** 6 Cancel (the run finished in under 1 s, before the cancel) and 12 Mirroring (iPhone Mirroring was not open).
- **Owner look still open:** 8 (both Pass/Fail chips unanswered).

Diagnosis and fixes:
- **3 / 4 / 7, a real defect:**
  - "Use Model" answers come back as rich text, and `shortcuts run -o` writes them as RTF. LocAI passed the RTF markup through as the answer, so TAI would have spoken it. Check 7 passed only because it checked the receipt, not the words.
  - Fix: `ShortcutsRunner.swift` `shortcutsPlainText(fromRTF:)` (Foundation only; sim A22 uses the exact macOS 26.5.2 shape). The twin port `plainTextFromRTF` in `fixture-senses.mjs` gets the new behave `cloud-rtf`, covered by test `v686.a.rtf_answer_is_plain_text`.
  - Check 7 now also requires the plain answer text.
  - I did not add `--output-type`: its stdout behaviour is unverified, and a wrong flag would fail every run.
- **9, a test-timing defect:** the iPhone (Continuity) mic can take more than 8 s to connect the first time it is chosen. TAI's real voice path waits for `micStarted` with no 8 s limit. The check now waits up to 30 s, and reports `startMs` and the event types if the start still fails. Echo A/B also shows the iPhone mic capturing; with echo cancellation on it was correctly declined (D-25).
- **6:** the cancel run now asks for a longer answer (`CANCEL_PROMPT`), so it is still running at 2 s.
- **12:** the check note now says to open iPhone Mirroring first.
- **8:** the readings match Gate C. The mic marker is 0 for listening by design, because the whole ring is mic-red then (`liveMicMarker`). Ambient shows `hot` = 1. Waiting on the owner's two answers.
- D-31: although the plan sends a check-3 failure to the planner, this one was fixed in scope because PCC answered correctly and the defect was LocAI's text handling. If check 3 fails again after this fix, it goes to the planner.

### Owner-Mac round 1 (2026-10-27) — native build failed (owner-Mac evidence)
- Owner ran S2 on `c9c160d`. `npm run tai:native-build`: **senses built (11.7 s); voice FAILED (Swift compile)**. `tai:native-check` FAIL for the same reason. Report seen as a Terminal screenshot; compiler output not pasted.
- Cause found by review: Gate E's block in `Listener.start` (`Voice/VoiceModule.swift`) declared `let target`. `target` is already the analyzer audio format bound by `guard let target = await SpeechAnalyzer.bestAvailableAudioFormat(...)` in the same scope, so this is an invalid redeclaration. Linux cannot compile AVFoundation, so the error only showed on the Mac.
- Fix: renamed to `inputTarget`. Also gave the `audioInputDevices()` `compactMap` closure an explicit labelled-tuple return type, so it doesn't depend on type inference.
- Guard: `v686.e.listener_start_binds_each_name_once` (static). It fails on `c9c160d` and passes on the fix.
- If voice still fails, the next step needs the `compilerOutput` from `.locai/native/report.json` (`apps.voice.compilerOutput`).

### Gate S summary
- `src/utils/tai/smoke686.ts` (14 checks, plan S3, real TAI paths) + `src/components/TaiSmokePanel.tsx`, mounted in the Test Lab rail under Shortcuts. Pass / Fail / Unknown / Needs owner look; per-check Run pills; Stop; Copy results / Save results (Downloads). Results kept in `localStorage['locai:tai:smoke686:v1']` (convenience only).
- Report (`locai-v686-smoke/1`): branch commit, source identity, OS, toolchain, results + diagnostics; images dropped; device names and device UIDs scrubbed (D-28).
- Launcher `GET /launcher/tai/native/status` gains `source` (git commit, branch, dirty), the failed build's compiler output, `rebuildReason` and `warnings` so check 1 can show them verbatim. LocAI Senses' Shortcuts manifest reports `exchangeLeftovers` (check 14).
- `src/components/tai/visualOverride.ts` (TEMPORARY): presentation-only store that check 8 uses to drive TAI's real renderer through the five states (D-27).
- **Containment fixes found while running the wider suites (regressions from Gates D–F, now fixed):**
  - `MicPill` moved out of `components/tai` to `src/components/TaiMicPill.tsx`. It asks LocAI Voice for inputs, and `components/tai` may not import transports.
  - The recipe card's "Open in Shortcuts" and the Ask-first chips now take host-supplied `shortcutAsk` / `onOpenShortcuts` props.
  - The Shortcuts panel no longer checks the folder when it renders, because it lives in the rail and the rendering-reads-nothing tests caught it. The folder is checked on Refresh, or when TAI is asked to run a shortcut (D-30).
  - `tai-senses.ts` camera-policy requesters list adds `lookDirect.ts` (Gate F) and `smoke686.ts`. Both capture only through `look.ts`, which holds the camera-look consent grant, and the test now asserts that.
- UI evidence (real Chromium + SwiftShader WebGL against the Vite dev server; fixture answers for the Shortcuts and microphone lists): `screens/` — 70 captures listed in `screens/index.json`, made by `screens/capture.cjs`.
  - Surfaces: model cards and settings, Apple Cloud and MacGPT settings, Shortcuts panel, smoke panel, Mic popover, Test Lab — light/dark × 1440/800/390.
  - Gate C states: listening/processing/deliberating/speaking-hot and ambient, Full and Mini TAI, light/dark, plus reduced motion.
  - No page errors.
- Not captured in a browser: the recipe card and Ask-first chips. They only appear after a live turn. Mounted coverage is the Gate D logic tests; the chips reuse existing pill classes.
- Suites re-run after these fixes (with `LOCAI_SWIFTC`): mounted-ui 86/86 files PASS, live-session 52/52 files PASS (Linux, fixture). Typecheck clean.
- Tests: `tests/live-session/v686-smoke-panel.ts` (all 14 checks against the fixture twins; report scrub) PASS. This proves wiring, **not** a Mac pass.

### Gate G summary
- `build.mjs`: JSON build stamp `{sourceHash, macOSBuild, sdkVersion, swiftVersion}`; `staleReason` (sources / os / sdk / compiler; a pre-6.8.6 stamp rebuilds once); `currentPlatformStamp()` (darwin, cached 30 s) used by `freshness`; `rebuildReason` per app and `OS_UPGRADE_PERMISSION_WARNING` in the build report, copied into the `tai:native-check` report with the platform facts.
- `sdkCompileFlags`: `-D LOCAI_SDK_27` only for SDK major ≥ 27.
- `AppleModelModule.swift`: one `#if LOCAI_SDK_27` block reading `SystemLanguageModel.default.contextSize` (**VERIFY-ON-27**; cannot compile here or on 26.5.2); reported in the manifest and `availability`. TS `governor/apple.ts`: `appleContextTokens()` uses the reported value, else 4,096; `appleContextBasis()` = `runtime-reported` / `fallback`.
- Tests: `tests/live-session/v686-macos27-readiness.ts` (4 PASS); `tai-native-build-stall.ts` re-run PASS.

### Gate F summary
- Native (VERIFY): `cameraDeviceTypes()` adds `.deskViewCamera`; `cameraKind` → `desk-view`, label "Desk View (iPhone)"; screen targets mark the iPhone Mirroring window (`com.apple.ScreenContinuity`, VERIFY) as `named: iphone-mirroring`, labelled "iPhone Mirroring" (no window title).
- TS: `look.ts iphoneLookHint` ("desk"/"desk view" → Desk View camera; "phone screen"/"iPhone Mirroring" → the window; "my phone" → asks between iPhone camera / Desk View / Mirroring through the existing choice flow, answers like "the screen" or "the camera" understood); `lookDirect.directLook` plain unavailable sentences; a Continuity conflict is reported once with LocAI Senses' own reason, never retried. Ordinary "look at my screen" is unchanged (displays only).
- Fixture twin: `iphone-continuity`, `continuity-conflict` behaviours.
- Tests: `tests/live-session/v686-iphone-senses.ts` (5 PASS); existing look suites (`v6853-direct-look`, `v6853-look-choice-recovery`, `tai-qwen-vision`, `tai-look-intents`) re-run PASS.

### Gate E summary
- Native: `Voice/InputChoice.swift` (Foundation only; resolution, kinds, voice-processing override report, lost detection) — **Linux simulation 6/6** (`scripts/tai-native/voice-input-sim.mjs`). `Voice/AudioInputs.swift` (Core Audio VERIFY adapters: enumerate inputs, read the system default, set the device on LocAI Voice's own engine input unit only, read back the actual device, `setVoiceProcessingEnabled`). `VoiceModule.swift`: `inputs` op; `start {inputUID, voiceProcessing}` selects before reading the tap format; if voice processing replaces the chosen device, voice processing is turned off for that capture and the combination is reported; `inputFallback` / `inputLost` events. `build.mjs` Voice source list updated.
- Launcher `VERBS.start` validates `inputUID` / `voiceProcessing`; fixture `simulate {deviceLost}`. Fixture twin: inputs (USB interface + iPhone mic; a Mac mini has no built-in mic), `mic-vp-override`, `mic-iphone-gone`.
- TS: `micPrefs.ts` (choice, echo test off by default, blocked combinations, last capture, fallback log), `appleSpeechAdapter` sends both at each mic start; a chosen mic lost mid-session → recorded fallback and restart on the system default without ending the session; `micIntent.ts` ("use my iPhone mic" / "the default mic" / "the Mac mic" / by name; ambiguous → asks); `MicPill` popover (same placement rules as the voice picker) with "Echo cancellation · Test".
- `docs/build-contract/v6.8.6/ECHO_AB_PROTOCOL.md` written.
- Tests: `tests/live-session/v686-mic.ts` (7 PASS).

### Gate D summary
- `src/utils/tai/shortcutIntents.ts` (run / use-on-this / refresh / recipe phrases; `matchShortcut` against approved names, ambiguous → TAI asks which; yes/no answers).
- `src/utils/tai/ownerShortcuts.ts`: `discoverTaiShortcuts` (lane shortcuts excluded; discovered unapproved; Missing; rename = new), `withShortcuts` (outside withMemory; Run freely runs; Ask first asks and only the owner's next "yes" in the same session runs it once; non-text reported by size; failure said plainly with the shortcut's own error, iPhone-only detected, never retried; recipes via Apple Cloud → local brain, marked `route.recipe`). Runs use `route.cloud` lane `shortcut` → deliberating look "Running ⟨name⟩ · 6s".
- UI: `TaiShortcutsPanel.tsx` in the Test Lab rail (folder status chip, Refresh, Open in Shortcuts, brain rows, approval pills, Open/Remove; long names truncate with the full name in `title`); "Draft recipe" card with Open in Shortcuts pill and Ask-first Run / Not now chips in `TaiConversation` turn extras (chips send the owner turn through the same deterministic path).
- Tests: `tests/live-session/v686-owner-shortcuts.ts` (7 PASS); boundary test still green.

### Gate B summary
- Brains `apple-cloud` / `macgpt` in `BRAIN_MANIFESTS` (new residencies `apple-cloud`, `third-party-cloud-via-apple`; metering `free-daily-limit`; `brainManifestProblems` keeps "a paid cloud brain is metered").
- `brains/cloudIntents.ts` (the one phrase list), `brains/cloudPrompt.ts` (per-lane data policy, budget 24,000 chars: oldest turns → compact memory → no memory; sensory-turn detection; data-URI/capture-path scrub; bridge lines stripped), `brains/cloudLane.ts` (`runCloudLane`, `withCloudLanes`, `createMacGptBrain`, `laneReadiness`, failure labels incl. "Apple Cloud unavailable (may be the daily limit)").
- Hybrid calls `context.cloudAuto(decision)` (auto rule: `deep` or `needs_frontier`, never `needs_fresh_information`, tier `apple-model` only).
- New session mode `macgpt` (model card "MacGPT · ChatGPT via Apple Intelligence", Apple voice, fallback = Qwen + Apple hybrid, loaded only on failure). Every local mode carries `withCloudLanes` inside `withMemory`.
- Receipts: `TaiTurnRoute.cloud` (`TaiCloudRoute`: lane, shortcut, state, trigger, ms, outcome, reason, rawError, leftThisMac, destination, memory/sensory flags, promptChars, droppedTurns…); `routeChip` names the destination and never says "local" for a cloud answer.
- Settings: `TaiCloudLanes.tsx` (Apple Cloud on/off + automatic on/off on local cards; MacGPT "Share memory and what TAI has seen with MacGPT", default off), `cloudPrefs.ts`, CSS `72-v686-cloud-shortcuts.css` (existing tokens only).
- Tests: `tests/live-session/v686-cloud-lanes.ts` (11 PASS). Updated expectations for the new mode/card: `tai-apple-brain.ts`, `tai-qwen-vision.ts`, `tests/mounted-ui/tai-model-cards.tsx`.

### Gate C summary
- Hot-mic precedence: `ringTint` red only for listening/rest; new `liveMicMarker` → `u_mic` (12 o'clock dot only) in shader and dock ring; `taiScene` red core and glow only for listening. Ambient (`ambientHot`, `u_hot`) unchanged.
- Finding (C1): the core's motion (energy from the existing `deliberate` reaction, speech pulse from `runtime.speaking`) never depended on `micOn`; only colour was masked. Deliberating now also slows spin (0.4×) and swaps the speech pulse for a slow swell.
- `deliberating` in `HorizonState`/`TaiRuntimeVisual` with its own `STATE_PROFILES` entry; driven by the active reply's `route.cloud.state === 'running'`; failure → `error` + reason. Footer label via `taiSessionPresentation` ("Thinking in Apple’s cloud · 14s", "Asking MacGPT · 9s", "Running ⟨name⟩ · 6s").
- Bridge: voice only, 1.5 s, rotating fixed lines per lane (in `runCloudLane`).
- Tests: `tests/mounted-ui/v686-deliberating.tsx` (6 PASS). **Screenshots for Gate C are deferred to the UI evidence pass after Gate F** (one browser session for all changed surfaces).

### Environment observations
- `tai-ambient.ts` `v685.m9.consent_end_stops_capture_and_says_why` failed once during a full live-session run while compiles ran concurrently; passed on immediate re-run alone (intermittent under load; not changed).
- The session clone was shallow; `gallery-radial-preview.tsx` needs a historical commit. Fixed by `git fetch --unshallow origin main` (environment only).

### Gate A summary
- `scripts/tai-native/Senses/ShortcutsRunner.swift` (Foundation only) + `ShortcutsModule.swift` (module `shortcuts`: list/run/cancel/open), registered in `SensesModules.swift`.
- `scripts/tai-native/shortcuts-sim.mjs` + `tests/support/shortcuts-runner/scenarios.swift`: **Linux simulation, 21/21 scenarios correct** (Swift 6.2, real child processes against `scripts/tai-native/fixture-shortcuts.mjs`).
- Fixture twin `createShortcutsTwin` in `fixture-senses.mjs` (same ops, heartbeats, deadline, SIGTERM→SIGKILL, busy rule, temp files, classification), wired into `fixture-broker.mjs`.
- Launcher: `MODULE_MAX_DEADLINE_MS.shortcuts = 310000` (`supervisor.mjs`); all other modules stay at 120 s.
- `src/utils/tai/senses/shortcuts.ts`: `runShortcut` (lane / owner / smoke-missing authorization checked at execution), `listTaiShortcuts`, `cancelShortcut`, `openShortcut`; 5 s watchdog → `runner-lost`; deadline → `timed-out`; AbortSignal → `cancel`; one active + one waiting; stderr redacted with `redactText`.
- `src/utils/tai/shortcutPrefs.ts`: approvals by exact name (discovered → unapproved; Missing; rename = new).
- Tests: `tests/live-session/v686-shortcuts.ts` (10 checks PASS), `tests/live-session/v686-shortcuts-boundary.ts` (4 checks PASS, source-static). `tai-native-broker.ts` module-list expectation updated for the new module.
- Found and fixed while testing: a run sent right after a cancel got `busy` because the old process was still exiting. The runner now lets one run wait for a run that is already stopping, and the adapter calls `cancel` explicitly on abort before releasing its queue. Covered by sim A21 and the queue test.

### Corrective — A22 RTF output and toolchain pin (2026-10-27)

- **A22-rtf-output-is-plain-text (`v686-shortcuts`, 21/22 since `348faa7`).** Output was `Caf ’s {ok}`: the é was dropped.
- **Cause: platform difference, not a logic defect.** The RTF path is `shortcutsPlainText(fromRTF:)` in `scripts/tai-native/Senses/ShortcutsRunner.swift` (Foundation only, no AppKit). It decoded each `\'hh` byte with `String(data:encoding: .windowsCP1252)`. A probe on Swift 6.2, Linux: `windowsCP1252 decode of 0xE9: nil`, while `isoLatin1` decodes it to `é`. swift-corelibs-foundation has no Windows-1252 decoder, so the byte was dropped without error. Mac Foundation supports Windows-1252, so the platforms differed. The parser logic is right on both: the same bytes decode identically through a table. (The Mac result is inferred from API support; it was not run here.)
- **Fix:** `windows1252Scalar` maps each byte explicitly: 0x80–0x9F through the Windows-1252 table, every other byte as its Latin-1 code point. No encoding lookup. Commit `e2c0e90`.
- **Not added:** the AppKit (`NSAttributedString`) branch proposed in the corrective brief. The runner never used AppKit, so adding one would change Mac behaviour and could not be verified on Linux.
- **Evidence:** `shortcuts-sim` 22/22 on Swift 6.2 and `live-session v686-shortcuts` PASS (`docs/qualification/v6.8.6/evidence/pin-swift-6.2/`). A22's expectation is unchanged.
- **Toolchain pin:** Swift 6.2 release, archive SHA-256 and GPG check in `GATE_0_INVENTORY.md` § Swift toolchain. All Swift simulations in this entry were run on that pin.
- **ONNX:** the documented `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` works under the proxy with postinstall enabled (exit 0, `onnxruntime-node` loads). Recorded in `GATE_0_INVENTORY.md` § Dependency install.

## Resume (fresh session)

1. `git fetch origin claude/inspiring-goodall-ph6z3n && git checkout claude/inspiring-goodall-ph6z3n`
2. Toolchain (not committed): repeat the pinned download, SHA-256, GPG check and extract steps from `GATE_0_INVENTORY.md` § Swift toolchain into `/workspace/.locai-swift`; then `export LOCAI_SWIFTC=/workspace/.locai-swift/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc`.
3. `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci`
4. Continue at the first gate whose box below is unchecked.

## Gates

- [x] Gate 0 — baseline, inventory, branch, toolchain (`GATE_0_INVENTORY.md`)
- [x] Gate A — Shortcuts native module and adapter
- [x] Gate B — Apple Cloud and MacGPT brain lanes
- [x] Gate C — deliberating state, spoken bridge, hot-mic precedence (screenshots in `screens/state-*`)
- [x] Gate D — owner shortcuts: discovery, approval, run, recipes
- [x] Gate E — microphone picker and echo cancellation
- [x] Gate F — iPhone-assisted senses
- [x] Gate G — macOS 27 readiness
- [x] Gate S — temporary smoke panel → owner results, three rounds (D-32)
- [x] Gate H — closeout; refrozen after the round-5 iPhone microphone corrective (see HANDOFF)

## Decision register

Decisions the plan did not settle. Owner decisions are marked; builder decisions were logged here because the owner was not available to ask.

| ID | Decision | By | Why |
|---|---|---|---|
| D-00 | **Cloud-lane data policy (plan §3) amends the earlier "derived sensory outputs stay local" invariant.** Apple PCC may receive persona, memory recall, current-epoch conversation including sensory-derived text, and the turn. MacGPT receives persona, conversation and turn; memory and sensory-derived text only with "Share memory and what TAI has seen with MacGPT" (off by default). No raw pixels to either lane. | Owner (plan, 2026-10-26) | Explicit owner decision recorded as required. |
| D-01 | Work is pushed to `claude/inspiring-goodall-ph6z3n`, not `feat/v6.8.6-apple-cloud-shortcuts`. | Owner (2026-10-27) | The session can push only to its designated branch. |
| D-02 | MacGPT is a new `TaiSessionMode` `macgpt` with its own model card (Apple voice). | Builder | The model selector is made of model cards that own session modes, and `apple-intelligence` was added the same way. |
| D-03 | Live escalation state travels through the existing `response.route` merge (`route.cloud`), not a new session field. | Builder | Smaller than the plan's suggested field, and it keeps the frozen `sessionController.ts` untouched. |
| D-04 | The launcher deadline cap is 300 s for the `shortcuts` module only. | Builder | The plan sets a 300 s maximum for runs; every other module keeps 120 s. |
| D-05 | Typed run failures (empty, non-UTF-8, non-zero exit, timed-out) come back as a **result** frame carrying `outcome`, stderr and timing, with the receipt class set to error or deadline. Only busy, invalid, launch-failed and cancelled use error frames. | Builder | An error frame carries only a code and a message, so the stderr and timing the receipt needs would be lost. |
| D-06 | Output classification: valid UTF-8 → text (whitespace only → empty); NUL bytes or a media signature (PNG/JPEG/GIF/PDF/ZIP/ISO-BMFF) → non-text; anything else → `non-utf8`. VERIFY what `shortcuts run -o` writes for non-text results. | Builder | The plan lists both "non-text" and "non-UTF-8" outcomes without defining the boundary between them. |
| D-07 | Approval kinds at execution: `lane` (only that lane's reserved name), `owner` (Run freely, or Ask first plus a single-use 2-minute confirmation bound to that name), and `smoke-missing` (only the constant nonexistent name, used by Gate S check 5). | Builder | Satisfies "approval enforced at the point of execution" while still letting Gate S see a real typed failure. |
| D-08 | The executable override `LOCAI_SHORTCUTS_EXECUTABLE` (absolute path to an executable) is honoured by LocAI Senses and reported in the manifest as `executable: override`. | Builder | The plan asks for an overridable path. Reporting it in the manifest keeps the override visible rather than silent. |
| D-09 | MacGPT's fallback is the default local brain (Qwen + Apple hybrid), prepared lazily on the first failure. | Builder | "Answered by the default local brain" without loading Qwen while MacGPT works. |
| D-10 | The bridge line is part of the reply's text (spoken and shown) and is stripped from history sent to a lane. | Builder | Keeps one speech path; transcript stays truthful about what was said. |
| D-11 | When a lane fails, TAI says one short line ("Apple’s cloud didn’t come through…", "MacGPT is unavailable right now…") before the local answer. | Builder | "Never silent." |
| D-12 | Deliberating outranks speaking while the lane runs (a bridge line may be playing). | Builder | Otherwise the 1.5 s bridge would end the deliberating look. |
| D-13 | A failed lane shows `error` until the fallback's playback starts (voice) or the reply completes (typed). | Builder | The renderer state is a pure function of the session (no timers). |
| D-14 | A turn that is a look request never goes to a cloud lane, even with "think harder"; the local brain takes it. | Builder | No pixels leave the Mac. |
| D-15 | The MacGPT card uses the existing Apple accent. | Builder | No new design tokens. |
| D-16 | Lane status chips show "Not checked" until the owner presses Check. | Builder | Viewing settings never launches LocAI Senses. |
| D-17 | Local cards' egress copy now says "Stays on this Mac unless Apple Cloud answers (text only)"; adapter disclosure says text may go to PCC / OpenAI. | Builder | Honesty: the old "Nothing leaves this Mac" became untrue. |
| D-18 | The reducer keeps Qwen receipts for `macgpt` turns too. | Builder | A look answered by MacGPT's local fallback must keep its sensory marker. |
| D-19 | "Discovery at startup" = when TAI's Test Lab rail first shows the Shortcuts panel (it lists on open), plus Refresh and "check for new shortcuts". | Builder | Listing launches LocAI Senses; starting it at LocAI launch with no TAI surface visible would be a surprise launch. |
| D-20 | Ask-first confirmation is a pending question bound to session + name for 2 minutes; the Run chip says "Yes, run ⟨name⟩." through the same turn path. Any other turn drops the question. | Builder | One deterministic confirmation path for voice, chat and chip. |
| D-21 | A bare "run X" with no approved match passes through to the brain (e.g. "run a mile"); "run my X shortcut" with no match gets a plain "I don't have an approved shortcut called X." | Builder | Avoids hijacking ordinary speech. |
| D-22 | Owner-shortcut receipts record `leftThisMac: null` (unknown): what a shortcut's actions do is not visible to LocAI. | Builder | Honesty rule. |
| D-23 | A lost chosen mic is announced visibly (Mic pill "· fallback" and popover notice) and recorded, not spoken. | Builder | A spoken line outside a reply would confuse playback tracking in the frozen session model. VERIFY with the owner whether a spoken line is wanted. |
| D-24 | A device chosen by voice or picker applies at the next mic start, like the echo test. | Builder | Changing the device mid-capture needs a restart; one consistent rule. |
| D-25 | When voice processing replaces the chosen device, LocAI Voice keeps the owner's mic and turns voice processing off for that capture; TS then stops requesting that combination and shows the reason. | Builder | "Disable that combination with the reason instead of pretending." |
| D-26 | "Look at my phone" offers every iPhone source present (iPhone camera, Desk View, iPhone Mirroring); a single one is used without asking. | Builder | Plan names camera vs Mirroring; Desk View is also an iPhone camera, so it's listed rather than silently preferred. |
| D-27 | Check 8 drives TAI's real renderer through a temporary presentation-only override store (`components/tai/visualOverride.ts`). It never touches the session or the mic. It is allowed in the containment test with a TEMPORARY note and is removed in Gate H. | Builder | The plan asks for the real visual state on the Mac without a live session; faking a session would touch authority. |
| D-28 | The smoke report replaces device names and device UIDs (CoreAudio UIDs can carry serials) with placeholders, and keeps kinds plus a `systemInputUnchanged` boolean. | Builder | Plan S4 says "no personal data". |
| D-29 | Whole-page screenshots are JPEG (quality 82); element screenshots are PNG. | Builder | The WebGL scene made PNG captures 36 MB; 7.6 MB as JPEG. |
| D-30 | The rail Shortcuts panel shows the last listing and checks the folder only on **Refresh**, not on render. | Builder | The panel is always mounted in the rail, and existing contracts require that rendering Test Lab asks the native apps nothing. |
| D-31 | Check 3's round-1 failure was fixed in scope instead of going to the planner: PCC answered in 1.9 s and the defect was LocAI reading the RTF output as text. A failure after the fix goes to the planner. | Builder | The plan's escalation is for Apple Cloud not working; here it worked. |
| D-32 | After round 2, checks 7, 9 and 12 have fixes that only a Mac can verify, and the plan allows no third round. **Owner chose a third verification round (checks 7, 9 and 12 only) on `719a2a0`** before Gate H. | Owner (2026-10-27) | The plan's two-round limit versus unverified native fixes. |
| D-33 | The builder redacted the one unscrubbed device UID in the committed round-3 report: the smoke report's scrub missed the `requested` key, and the panel is removed in Gate H. | Builder | D-28: no device identifiers in committed evidence. |
| D-34 | After round 3, the builder proceeds to Gate H with the check-12 and iPhone-conversation fixes unverified on the Mac, under the owner's round-3 instruction. Both are listed as owner-Mac VERIFY items. | Owner instruction + builder judgment | The owner preferred closeout over a fourth round when the fix is concrete. |
| D-35 | The native app `Info.plist` versions stay 6.8.5, the convention kept through 6.8.5.x. `tai-native-build-stall.ts` pins it; the bump covers package, lockfile, `APP_VERSION`, the Releases row and the release manifest. | Builder | "Mechanical bump of package, lockfile, app constants and manifest"; changing the bundle version would also edit a permanent test. |
| D-36 | Version-coupled contracts: `app-root.tsx` accepts `qualification (failed\|in progress\|blocked)` in the current Releases row instead of the 6.8.5.4-specific "failed". The builder added a `docs/qualification/v6.8.6/FINAL_QUALIFICATION.md` placeholder ("QUALIFICATION IN PROGRESS: not started") that the handoff contracts read. | Builder | These failed the 6.8.5.4 qualification for the same reason. The placeholder makes no claim; Sonnet replaces it. |
| D-37 | Frozen identity in two commits: the source freeze, then one docs-only commit recording its SHA, tree and source fingerprint in HANDOFF.md (plus PROGRESS and the runbook). Sonnet verifies the head, checks that the diff from the freeze touches only those docs, and recomputes the fingerprint. | Builder | A commit cannot contain its own SHA. |
| D-38 | For round 4 the builder restored the smoke panel with check 9 only (the other checks have passed; check 8 needed the removed visual override). `v686-closeout.ts` is left failing on purpose while the panel is present, so the tree cannot be frozen with it. The panel is removed again before the refreeze. | Builder (planner corrective) | The planner asked for "smoke check 9 … Copy results" after Gate H had removed the panel. |
| D-39 | The round-4 report replaces device UIDs with stable per-report aliases (`dev-1`, `dev-2` …) instead of blanking them, so "bound" can still be compared with "requested"; names are omitted and kinds kept. | Builder | D-28 privacy, and the planner's bound-vs-requested diagnostics. |
| D-40 | A microphone preference survives a fallback. The capture that falls back is labelled as one, and TAI retries the preferred microphone at every start, so it returns to the iPhone without the owner re-choosing it. This replaces Gate E's "fallback clears the choice". | Planner corrective §2D | "Preserve microphone preference independently of the effective implementation route." |
| D-41 | LocAI never changes macOS's system-wide input. A preferred microphone that is already the default uses the default path; anything that changes the system input would need a separate owner decision. | Planner corrective §2C | It affects other applications. |
| D-42 | The explicit-route fix is "fresh engine + align the client rate + validate", not an AUHAL capture adapter. If the owner's Mac shows the tap still silent on the explicit route, the next step is the isolated Core Audio adapter, and the default-matched route keeps working meanwhile. | Builder | The corrective asks for the smallest correct implementation supported by the SDK, without speculative API calls. |
