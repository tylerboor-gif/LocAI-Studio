# v6.8.6 Gate 0 — baseline, inventory, branch

Builder: Claude Opus, Claude Code cloud session (Linux container). Date: 2026-10-27.

## Baseline (confirmed)

| Fact | Value |
|---|---|
| Owner-designated baseline | `5130637` → `51306371d2905cb96e11fc3efa49dbebb02e8ec1` |
| Tree hash | `fe6535888db5b4ca6bbf8b9cceb178506d94eaa6` |
| Commit | Merge of PR #73 (`feat/v6.8.5.4-refinement`), 2026-10-26 10:50:58 -0400 |
| Head of `origin/main` | yes (`origin/main` = `5130637` at session start) |
| Package version | `6.8.5.4` |
| Qualification record | `d10f0d2` "docs: record complete v6.8.5.4 qualification pass" is an ancestor. `docs/qualification/v6.8.5.4/FINAL_QUALIFICATION.md` says **QUALIFIED — PENDING OWNER RELEASE AUTHORIZATION**; `recovery/full-grid/done.json` = 334 executed / 334 passed / 0 failed, reused / skipped / unknown / not run all 0, exit 0, on corrective commit `3ed53d2`. |

STOP condition not triggered.

Note: the top of `BUILD_STATE.md` still shows the earlier failed-run banner ("QUALIFICATION FAILED / NOT RELEASED"). The qualification record is the authority; Gate H rewrites `BUILD_STATE.md`.

## Branch (decision logged)

The plan names the branch `feat/v6.8.6-apple-cloud-shortcuts`. This cloud session can only push to `claude/inspiring-goodall-ph6z3n`, and that branch starts exactly at `5130637`. On 2026-10-27 the owner chose to **build on the session branch** (decision D-01 in `PROGRESS.md`). In every v6.8.6 document, `feat/v6.8.6-apple-cloud-shortcuts` is the logical name, and `claude/inspiring-goodall-ph6z3n` is the git ref that holds the work. Ancestry is preserved; nothing is force-pushed.

## Swift toolchain (cloud environment) — pinned

**Pin: Swift 6.2 release, `swift-6.2-RELEASE`, Ubuntu 24.04 archive.** Every Swift simulation in v6.8.6 runs on this exact release, and every simulation result records its version. Earlier notes that said "6.2.1" (v6.8.5 cross-model handoff) and the 6.0.3 toolchain used in the 2026-10-27 corrective session are not the pin. Results obtained with them are labelled as such. The procedure replaces the earlier one copied from `v6.8.5.4/reissue/HANDOFF.md`.

Steps. Work in a scratch directory outside the repository and do not commit the toolchain.

1. **Archive.** `https://download.swift.org/swift-6.2-release/ubuntu2404/swift-6.2-RELEASE/swift-6.2-RELEASE-ubuntu24.04.tar.gz`. Size **1,007,380,084 bytes**. SHA-256 **`8e3d63a3371caad495e694414b9b9a22c5f68c6473077406c7296472a41bc077`**.
2. **Signature.** The same URL with `.sig` appended.
3. **Key.** `https://swift.org/keys/release-key-swift-6.x.asc`. Fingerprint **`52BB 7E3D E28A 71BE 22EC 05FF EF80 A866 B47A 981F`** (long ID `EF80A866B47A981F`). Import into an isolated keyring: `gpg --homedir <dir>/gnupg --batch --import release-key-swift-6.x.asc`.
4. **Verify before extracting.** `sha256sum` must print the SHA-256 in step 1. `gpg --homedir <dir>/gnupg --batch --status-fd 1 --verify <tar>.sig <tar>` must print `GOODSIG` and `VALIDSIG 52BB7E3DE28A71BE22EC05FFEF80A866B47A981F`. "not certified with a trusted signature" is expected in an isolated keyring. Any other result: stop, and do not extract.
5. **Extract** with `tar -xzf`. Then `<dir>/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc --version` must print `Swift version 6.2 (swift-6.2-RELEASE)`, target `x86_64-unknown-linux-gnu`.
6. **Point the simulations at it:** `export LOCAI_SWIFTC=<dir>/swift-6.2-RELEASE-ubuntu24.04/usr/bin/swiftc`.

Verified 2026-10-27 (corrective): the archive size and SHA-256 match step 1, the signature verifies with the fingerprint in step 3, and `swiftc --version` prints the pin. Logs: `docs/qualification/v6.8.6/evidence/pin-swift-6.2/`.

## Dependency install (ONNX) under the proxy

- **Qualification install:** `NODE_USE_ENV_PROXY=1 GLOBAL_AGENT_HTTPS_PROXY='' NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm ci`. Run it exactly like this, with postinstall scripts enabled. Verified 2026-10-27: exit 0, and `onnxruntime-node` loads. No TLS bypass and no lockfile change. This is the invocation recorded in the `v6.8.5.3/GATE-F.md` workaround and in the v6.8.6 qualification report.
- **Do not use `npm ci --ignore-scripts` for qualification.** Without the postinstall, the ONNX native binding is missing and ONNX-dependent suites cannot run.
- **Plain `npm ci`** fails at `onnxruntime-node`'s postinstall download (`ECONNRESET`) under this proxy. If the invocation above also fails, record the ONNX-dependent suites as **BLOCKED (environment)**, never PASS.
- Node v22.22.0 in the cloud container.

## Inventory

Legend: **R** = exists and reusable · **E** = exists, needs extension · **M** = missing.

| Area | Status | Finding (planner finding confirmed unless noted) |
|---|---|---|
| Native transport | **R** | `src/utils/tai/nativeClient.ts` `nativeInvoke(app, module, op, args, opts)`; `InvokeOptions.onChunk(chunk, seq)` receives each `stream` frame. Path: browser → `/launcher/tai/native/invoke` (`scripts/tai-native/services.mjs`) → `supervisor.mjs` → app socket. **Correction:** the launcher caps every call at `MAX_DEADLINE_MS = 120000` (`supervisor.mjs`). Gate A needs 300 s for shortcuts, so the cap gets a per-module extension. |
| Launcher module policy | **E** | `services.mjs` `policy(app, module)` refuses a module that the app's manifest does not list. `consent.mjs` `capabilityFor()` maps governed ops to consent; it returns `null` for ungoverned modules. |
| Senses module registry | **E** | `scripts/tai-native/Senses/SensesModules.swift` = `[SystemModule, AppleModelModule, ImageSourceModule, VisionModule, LanguageModule, CalendarModule, SpotlightModule]`, as planned. `build.mjs` compiles **every** `Senses/*.swift`, so a new file is picked up automatically. |
| Broker core | **R** | `Shared/BrokerCore.swift`: `BrokerCall.chunk/finish/fail`, `onCancel`, a deadline watchdog (2 s tick), and `.cancelled/.deadline` result classes. Foundation + Darwin. |
| Fixture broker | **E** | `scripts/tai-native/fixture-broker.mjs` + `fixture-senses.mjs` (twins with the same ops and refusals). The shortcuts twin is added here (Gate A3). |
| On-device Apple model | **R** | `AppleModelModule.swift` uses `SystemLanguageModel` / `LanguageModelSession(instructions:)` only (on-device). No PCC. |
| Router | **R** | `src/utils/tai/router/{router.ts,intents.ts}`. The typed route includes `reasoning_depth` (light/moderate/deep), `needs_frontier` and `needs_fresh_information`. Explicit "ask/use qwen\|apple" rules already exist (style to follow). |
| Hybrid brain | **E** | `src/utils/tai/brains/hybridBrain.ts`. `AnsweredBy = 'apple'\|'qwen'\|'apple-then-qwen'\|'cloud'\|'none'`. `'cloud'` is already in `TaiTurnRoute.answeredBy` (`sessionProtocol.ts`) and is unused, so it is reused with a lane field. Escalations are recorded through `onRoute` and `HybridEvent`. |
| Brain manifests | **E** | `src/utils/tai/brains/manifests.ts`. The `BrainResidency` / `metering` types are in `contracts/brain.ts`. **Note:** `brainManifestProblems()` rule "a cloud brain is metered". The new lanes use new residency values (`apple-cloud`, `third-party-cloud-via-apple`) and the new metering value `free-daily-limit`, so the rule stays true for paid cloud brains. |
| Brain composition | **E** | `src/utils/tai/host.ts` factories: each local mode = `withNavigation(withMemory(brain))` inside `createAppleSpeechAdapter` / `createLocalTextAdapter`. `TRANSPORT_ORDER`, `TRANSPORT_LABEL` and `DEFAULT_LOCAL_MODE = 'qwen-apple'`. |
| Speech segmentation | **R** | `src/utils/tai/speechSegments.ts` (`push/finish`). `appleSpeechAdapter.ts` already runs every streaming `onText` delta through `SpeechSegments` and calls `finish()` on completion. A whole cloud answer delivered as one `onText` call is therefore spoken first sentence first, with no new speech path. |
| Visual state | **E** | `src/components/tai/taiModel.ts` `taiRuntimeVisual()` precedence: error > speaking > interrupted > transcribing > processing > listening (it does **not** check `micOn` first). `horizon/horizonBus.ts`: `HorizonState`, `STATE_PROFILES` (the `ambient` profile shows the format), `ringTint(state, micOn)` checks **`micOn` before every other state** (bug confirmed), `ambientHot` + shader `u_hot`. `taiScene.ts` ~line 566: the core colour `rc` checks `runtime.micOn` first (bug confirmed), and the glow does too. `horizon/dockRing.ts` mirrors the state. `horizon/useTaiHorizon.ts` has `horizonStateFor`. |
| Session states | **R** | `src/utils/tai/sessionProtocol.ts` `TaiSessionState` (`deciding`, `responding`, …). The `response.route` event **merges** `route` into the assistant turn (`{...t.route, ...e.route}`). Gate C uses this as the minimal live escalation hook: the cloud lane reports `route.cloud = { lane, state, startedAt, lastHeartbeatAt, elapsedMs }` through the existing `onRoute`. There is no new session field and no reducer event, and the frozen `sessionController.ts` is not touched. |
| Frozen authority | note | `sessionController.ts` and `taiScene.ts` appear in `docs/build-contract/v6.8.4.2/PRESERVED_AUTHORITY_HASHES.json`. The test (`v6842-engineering-handoff.ts`) checks the **historical** snapshot `3770582`, not the live file. `taiScene.ts` has changed since then, and the controller stays untouched in v6.8.6. |
| Composer footer status | **E** | `src/components/tai/sessionPresentation.ts` `taiSessionPresentation()` → `label`, used as `liveStatus` by `LabComposer` (`TaiAppHost.tsx`). The deliberating label goes here. |
| Mic capture | **E** | `scripts/tai-native/Voice/VoiceModule.swift` `Listener.start`: `engine.inputNode`, `outputFormat(forBus: 0)` read **before** the tap, `installTap`, then `engine.start()`. No device selection and no voice processing. `AVAudioEngineConfigurationChange` → `stop(reason: "device-lost")`. |
| Barge-in evidence | **R** | `Voice/BargeIn.swift`, `Voice/SoundGate.swift`, `bargeInStats` op (also `levels`). |
| Cameras / screens | **E** | `Senses/ImageSources.swift`: `cameraDeviceTypes()` = `[.builtInWideAngleCamera, .external, .continuityCamera]`. `cameraKind()` maps the kinds. Screen targets from `SCShareableContent`, with window capture via `SCContentFilter(desktopIndependentWindow:)` and ids `window-<id>`. `owningApplication?.bundleIdentifier` is available for iPhone Mirroring. |
| Device picking by voice | **E** | `src/utils/tai/senses/lookDirect.ts`. The `GENERIC` word set includes `phone`, `camera`, `continuity` (confirmed); also `distinctiveWords()`. |
| Native build | **E** | `scripts/tai-native/build.mjs`. `sourceHash` covers sources + plist + build scripts only (no OS/SDK). `toolchainFacts()` already reads `swiftc --version`, `xcrun --show-sdk-version`, `sw_vers -productVersion/-buildVersion`. Target `arm64-apple-macosx26.0`. |
| Apple context budget | **E** | `src/utils/governor/apple.ts`: `APPLE_CONTEXT.tokens = 4096` frozen const, and `APPLE_PROMPT_BUDGET_CHARS` derived from it. |
| Build stamp / regrade | **R** | `src/utils/tai/appleBuild.ts`, `governor/protocol.ts` `appleRunNeedsRegrade`. |
| Tool approval | **R** (not used) | `src/utils/toolApproval.ts` serves the agent tool loop. Shortcut approval is TAI-only, so it uses its own TAI prefs and is enforced in the run path. |
| Redaction | **R** | `src/utils/redact.ts` `redactText()` (TS). The Swift runner only bounds stderr to 4 KB; the TS adapter applies `redactText`. |
| Agent tool loop | **R** (boundary) | `src/utils/toolLoop.ts`, `src/utils/hub*.ts`, Roundtable/Hub components. The boundary test scans these. |
| Likely UI homes | **E** | `TaiModelSettings.tsx` (settings rail, per-card), `TaiTuningWorkspace.tsx`, `TaiNativeRail.tsx`, `tai/TaiConversation.tsx`, `TaiLookConsent.tsx`, `LabComposer` footer status. |
| Settings siderail model selector | **E** | The **curated model cards**: `TAI_CARDS` in `TaiAppHost.tsx`, built from `MODEL_CARDS` in `src/utils/tai/modelConfig.ts` (`TaiModelCardView`, `family: local\|hybrid\|cloud`), rendered by `TaiConversation.tsx` in the settings rail (`renderSettings` portal). A card owns one or more `TaiSessionMode`s. MacGPT therefore becomes a model card owning a new session mode `macgpt` (Apple voice), following the precedent of how `apple-intelligence` was added in v6.8.5 M3. |
| Siderail panel pattern | **R** | Rail panels are sections like `TaiAlwaysOnPanel`, `TaiSessionUsage` and `TaiRailStatus`, portalled into `facts.usageRailEl` / `facts.settingsRailEl`. TAI Tuning cards use `ttune-card`. The Gate S panel follows the `ttune-card` diagnostics group inside TAI Tuning (`TaiAppHost.tsx` diagnostics). |
| Swift toolchain procedure | **R** | As above. |
| Prefs | **R** | `voicePrefs.ts`, `behaviorPrefs.ts`, `cameraPolicy.ts`, `appearancePrefs.ts` (localStorage with try/catch). New `cloudPrefs.ts` and `shortcutPrefs.ts` follow `voicePrefs.ts`. |
| Design documents | **M** | `LOCAI_UI_UX_SKILL.md` and `LOCAI_DESIGN_SYSTEM.md` are not in the repository or the container (the same finding is recorded in `docs/build-contract/v6.8.5.1/HANDOFF.md`). Per the authority order, current product reality and the existing tokens/components govern: `locai-pill`, `locai-pill-group`, `ttune-card`, `taui-model-*`, `tai-fine`, the glass surfaces. |

### Sensory-derived content markers in turns (Gate B dependency)

- **Look answers:** an assistant `TaiAssistantTurnV1` whose `generationReceipt.image` (`TaiImageReceipt`) is present answered from one approved camera or screen still. That turn's `generatedText` is TAI's description of what he saw. This is the reliable marker.
- **Sense context:** calendar facts reach Qwen as synthetic user turns with ids `sense-<kind>` (`hybridBrain.withSenses`), and the Apple compaction summary as id `assist-summary`. These are never in session `turns`; they exist only inside one turn's responder context.
- **Read-image text:** `controller.say("Here is text read from an image I gave you: …")` (`TaiAppHost.tsx`) puts OCR text into an ordinary typed user turn. It carries no structural marker, so the MacGPT exclusion also matches that exact host prefix.
- The MacGPT "sharing off" policy excludes: assistant turns with `generationReceipt.image`; the user turn immediately before each of them (the look request that produced it); `sense-*` / `assist-summary` context turns; and user turns starting with the host OCR prefix.

### Memory injection (Gate B dependency)

- `src/utils/tai/memory/withMemory.ts` `withMemory(responder)` recalls once per turn (`memorySearch`, limit 12) and passes `context.memory = { full, compact, ms }` (`PackedMemory` from `packer.ts`). Apple reads `compact.text`, Qwen reads `full`. The `onRoute` memory note is `{ recalled, basis, ms, ids }`.
- Cloud lanes sit **inside** `withMemory` (`withNavigation(withMemory(withCloudLanes(brain)))`), so they receive the same recall as the local brains.

## Architecture decisions taken at Gate 0 (logged in PROGRESS.md decision register)

- D-01 Branch: session branch (owner, 2026-10-27).
- D-02 MacGPT = new `TaiSessionMode` `macgpt` + model card (Apple voice, non-streamed answer through the existing `SpeechSegments` path). This follows the precedent of how `apple-intelligence` was added.
- D-03 Live escalation state is carried through the existing `response.route` merge (`route.cloud`), so there is no new session field and no reducer event.
- D-04 Launcher deadline cap raised for the `shortcuts` module only (300 s); every other module keeps 120 s.
