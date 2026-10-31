# v6.8.6.1 Gate 0 — baseline, inventory, branch

Builder: Claude Opus, Claude Code cloud session (Linux container). Date: 2026-10-27.
Plan: `LocAI_v6_8_6_1_SCRIBE_MINUTES_TAI_VOICE_PILOT_BUILD_PLAN_2026-10-27.md` (owner upload; scope locked).

## Record placeholders (filled)

| Field | Value |
|---|---|
| Baseline commit (`main` after the v6.8.6 merge) | `9b9152cf9db157c0ece2f2b65c2d00f630976d09` (merge of PR #74, v6.8.6 requalified) |
| Baseline tree hash | `074c5a5bb410383c89524a39024705bae2c42790` |
| v6.8.6 qualification report and disposition | `docs/qualification/v6.8.6/REQUALIFICATION_REPORT.md` / **PASS** (full uncached grid on `e4627cc`, 344/344, 0 NOT RUN, Swift 6.2). The earlier FAIL reports keep their banners. |
| Apple Cloud (PCC) reachable from LocAI Senses.app? | **yes** — smoke round 2 (`smoke/round-2-ff91508.json`): check `apple-cloud` "Apple Cloud from LocAI Senses (critical)" = pass; round 3 escalation end to end = pass. |
| iPhone microphone transcribes | **partial** — on the system-default route (iPhone as macOS's input) the owner held a real conversation (round 4). The explicit-route fix (round 5) is Linux-checked only and remains owner-Mac VERIFY. |

STOP condition not triggered: `main` = `origin/main` = `9b9152c`; `package.json` version 6.8.6; the requalification disposition is PASS. Note: the top banner of `BUILD_STATE.md` still says "QUALIFICATION IN PROGRESS"; the requalification report is the authority (the same situation the v6.8.6 Gate 0 recorded for 6.8.5.4). Gate H rewrites the banner.

## Branch (decision D-01)

The plan names `feat/v6.8.6.1-scribe-voice`. This cloud session may push only to **`claude/nifty-cerf-p7z76x`**, which starts exactly at `9b9152c`. Following the v6.8.6 precedent (its D-01), `feat/v6.8.6.1-scribe-voice` is the **logical** name in every v6.8.6.1 document and `claude/nifty-cerf-p7z76x` is the git ref that holds the work. Nothing is force-pushed. The qualifier fetches `claude/nifty-cerf-p7z76x`.

## Toolchain and dependencies (this session)

- **Swift 6.2** per the v6.8.6 pin (`docs/build-contract/v6.8.6/GATE_0_INVENTORY.md`): archive SHA-256 `8e3d63a3371caad495e694414b9b9a22c5f68c6473077406c7296472a41bc077` matched; GPG `GOODSIG` + `VALIDSIG 52BB7E3DE28A71BE22EC05FFEF80A866B47A981F`; `swiftc --version` → `Swift version 6.2 (swift-6.2-RELEASE)`, `x86_64-unknown-linux-gnu`. Installed in the session scratchpad, not committed.
- **npm:** `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci` → exit 0; `onnxruntime-node` loads. No `--ignore-scripts`.
- **Existing simulations on the pin (Linux simulation):** `tai:bargein-sim`, `tai:ambient-sim` (44 rows incl. N1/N2 negative controls), `tai:shortcuts-sim` (22), `tai:voice-input-sim` (E1–E15), `tai:screen-geometry-sim` (G1–G5): all exit 0, every row correct.

## Inventory

Legend: **R** = exists and reusable · **E** = exists, extend · **M** = missing (built here).

| Area | Status | Finding |
|---|---|---|
| Voice capture | **E** | `scripts/tai-native/Voice/VoiceModule.swift` `Listener.start(localeId:maxSeconds:ambientWake:inputUID:voiceProcessing:)`. Round-5 ordering: `resolveCaptureRoute` before any engine → `openInputGraph` on a **fresh** `AVAudioEngine` (device set, bound checked, client rate aligned, prepare, formats validated, tap with format nil) → `engine.start()` with settle retries → `micStarted` → `micStreaming` only after real PCM. Duration clamp: `max(10, min(maxSeconds, 1800))` (Swift) **and** `Math.max(10, Math.min(1800, …))` in the launcher's `VERBS.start` (`scripts/locai-tai-services.mjs`) — both must be widened for scribe mode only. `ambient: AmbientEngine?` selects the mode at the results hop: `if let a = self?.ambient { a.result(...) } else { self?.turns.result(...) }`. Scribe mode adds a third branch there. |
| Non-conversational capture pattern | **R** | `Voice/Ambient.swift` `AmbientEngine`: Foundation only, injected `now`/`schedule`/`emit`, `wakeLength()` (TAI spellings, standalone-word rule: "Thai food" never wakes), `taiSpellings`, `words()` from VoiceModule's R2-POLICY block. Simulated by `scripts/tai-native/ambient-sim.mjs` + `tests/support/voice-ambient/scenarios.swift`. `ScribeEngine` follows this exactly. |
| Timestamps | **E** | `audioRangeSeconds(_:)` reads `SpeechTranscriber.Result.range: CMTimeRange` (VERIFY note in source; it compiled on the owner's Mac in v6.8.5+). Ranges are seconds from the analyzer's input start, so wall time = capture wall start + audio offset. Time-indexed preset: the transcriber is built with `transcriptionOptions: [], reportingOptions: [.volatileResults], attributeOptions: []`. SDK 26.5 offers `attributeOptions: [.audioTimeRange]` (per-run timing) and a `.timeIndexedProgressiveTranscription` preset (VERIFY on the Mac). Scribe mode asks for `.audioTimeRange` only (the result range is already used), so live sessions are unchanged. |
| Turn path to bypass | **R** | `VoiceTurnEngine` (`Voice/BargeIn.swift`) receives `turns.result(...)` and `turns.energy(...)`; scribe mode routes results to `ScribeEngine` and skips `turns.energy` (barge-in off) exactly as ambient does. |
| Deterministic intents / phrase data | **E** | `src/utils/tai/navIntent.ts`, `shortcutIntents.ts`, `micIntent.ts` (the v6.8.6 phrase-data pattern: a small pure matcher module, consumed by `TaiAppHost` / the responder wrappers). New `src/utils/tai/scribe/scribeIntent.ts` follows it. |
| Visual states | **E** | `src/components/tai/horizon/horizonBus.ts` `HorizonState` = `rest · listening · transcribing · processing · deliberating · speaking · interrupted · error · ambient`; `STATE_PROFILES`, `ringTint`, `liveMicMarker`, `ambientHot`. `taiModel.ts` `taiRuntimeVisual()`; `horizon/useTaiHorizon.ts` `horizonStateFor`; `horizon/dockRing.ts` mirrors state. Quality tiers incl. Calm in `horizonCanvas.ts`. New state `scribing` is added to the union, the profiles and the tint. |
| Composer footer status | **E** | `src/components/tai/sessionPresentation.ts` `taiSessionPresentation()` → `label` used as `liveStatus` by `LabComposer` (the Full TAI status home `deliberating` uses). The scribing strip lives in the same footer slot. |
| Brains for summarizing | **R** | On-device Apple: `nativeInvoke('senses','appleModel','respond')` (about 4K context, `src/utils/governor/apple.ts` `APPLE_CONTEXT.tokens = 4096`). Qwen: `src/utils/tai/qwenResponder.ts` / `locai-qwen-service.mjs` (16K context per manifest). Apple Cloud lane: `src/utils/tai/brains/cloudLane.ts` via the owner's "TAI Cloud" shortcut — usable (`{{PCC_FROM_SENSES}}` = yes). |
| Artifact shapes | **E** | `src/utils/artifactShapes.ts` `ARTIFACT_SHAPES` registry (`validate(text) → {passed, detail}`). The `meeting-minutes` shape is added there; its structured validator lives in `src/utils/tai/scribe/minutes.ts`. |
| Projects | **E** | `src/utils/projectStore.ts` single writer (`ensureProjectsLoaded`, `setProjects`, `flushProjects`); `projectChat.ts` `newProject(name)`, `ProjectFile` (`source: 'upload'|'zip'|'model'`, `text`, `addedAt`). **Project memory ingestion** = project files ride every project turn as context (`projectFilesFingerprint`, files index/full mode); there is no separate digest-on-upload step. Minutes are saved as a `ProjectFile` through `setProjects`, the same write path as an upload, so they reach project context unchanged. |
| Retention | **R** | `src/utils/tai/lookMedia.ts`: IndexedDB KV via `idbAtomicUpdate`/`idbGetStrict` (`src/utils/idb.ts`), one JSON index key + per-item keys, days-based expiry, tombstones (bounded), `changed()` listeners. `taiLibrary` reuses exactly this backend and pattern (no new database). |
| Shortcuts | **E** | v6.8.6 adapter `src/utils/tai/senses/shortcuts.ts`; owner shortcuts `ownerShortcuts.ts`; prefs `shortcutPrefs.ts`; reserved lanes (`TAI Cloud`, `TAI MacGPT`) in `brains/cloudLane.ts` and the TAI folder rules. `TAI Save to Notes` is added as a reserved name. |
| Export | **R** | `src/utils/conversationExport.ts`, `src/utils/download.ts`. Minutes Markdown export uses `download.ts`. |
| TTS today | **E** | `Speaker` in `VoiceModule.swift`: `AVSpeechSynthesizer`, `willSpeakRange` → `heardText`, events `ttsStarted`/`ttsProgress`/`ttsEnded` (`utteranceId`, `heardText`, `heardMs`, `basis`, `cause`, `stopLatencyMs`), held-sentence `held`/`resumeHeld`/`dropHeld`, engine hooks `segmentStarted/segmentEnded/stopAcknowledged/shouldHold/segmentHeld`, ambient hooks. `playAudio` must emit the same facts. |
| Local model host | **E** | `scripts/locai-qwen-service.mjs` (Node launcher service) owns one Python worker `scripts/locai-qwen-worker.py` (stdlib HTTP server, per-spawn token, loopback). Python = `LOCAI_QWEN_PYTHON` (default `~/locai-qwen/.venv/bin/python`), runtime **mlx-vlm 0.7.8** pinned by version check; model path `LOCAI_QWEN_MODEL_PATH`. **No model download exists today:** the owner provisions the venv and model by hand, and the service says "nothing was installed or downloaded". The only consent-gated acquisition pattern is `scripts/dependency-acquire.mjs` (explicit approval object bound to the request, exact pinned version, fixed registry). TTS model downloads follow that approval pattern. |
| Voice UI | **E** | Test Lab → TAI Tuning (`src/components/TaiTuningWorkspace.tsx`, areas incl. `voice` "Voice calibration"); composer voice dropdown `VoicePill` in `src/components/tai/TaiConversation.tsx` (rosters `voices[mode]`); TAI settings siderail `TaiModelSettings.tsx` and rail panels portalled into `facts.settingsRailEl` (`TaiAppHost.tsx`); `voicePrefs.ts` (per-transport voice id, localStorage). |
| Versioning | **R** | 6.8.5.4 used the four-part string verbatim in `package.json`, both `package-lock.json` version fields, `src/types.ts` `APP_VERSION`, the `src/pages/Releases.tsx` current row and a `RELEASE_MANIFESTS` entry in `src/utils/bench/suites.ts`; `scripts/check-version.mjs` compares package.json with `APP_VERSION` only. 6.8.6.1 copies that exactly. |
| Test conventions | **R** | `tests/support/evidence.ts` `proves`/`provesAsync`/`provesRan`/`notRun`/`finishEvidenceSuite`; Swift sims compiled through `findSwiftc` (`bargein-sim.mjs`) with `LOCAI_SWIFTC`; CLIs `process.exit(1)` on NOT RUN. Launcher-backed tests use `createLocalServices` + the fixture broker (`LOCAI_TAI_NATIVE_FIXTURE=1`, `LOCAI_TAI_VOICE_PATH=broker`). |
| SoundGate buffer copy (v6.8.6 issue register) | note | `SoundGate.analyze(buffer)` is only called when `soundGate != nil` (ambient). Scribe mode does not create a SoundGate and passes no tap buffer to another queue, so B4's conditional fix does not apply; recorded as such. |
| Design documents | **M** | `LOCAI_UI_UX_SKILL.md` / `LOCAI_DESIGN_SYSTEM.md` are not in the repository or container (same finding as v6.8.5.1 and v6.8.6). Per the authority order, the current product's tokens and components govern (`locai-pill`, `ttune-card`, `taui-*`, `tai-fine`, glass surfaces). |

## Parallel audit notice

`main` at session start = `9b9152c`; no audit outputs have landed. Docs and evidence follow the existing `docs/build-contract/<version>/` convention; no test infrastructure is changed.
