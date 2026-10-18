# LocAI v6.8.5 Build Plan — TAI's Eyes, Ears, Spine and Nervous System (for Opus 5.5)

Oct 17, 2026 · @Ty Boor

## How to use this plan

Opus 5.5: this is your complete brief for the v6.8.5 branch. Build everything in it, in milestone order, stopping only at the four owner stop points. Where it is silent, follow the engineering rules in this plan and the LocAI constitution (`docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md`).

- **Who you work for.** Ty, the owner, is not a programmer. Write every owner-facing message, UI label and handoff in plain language. Never ask him to edit code.
- **Where you work.** A Claude Code cloud session on the GitHub repo `tylerboor-gif/LocAI-Studio`, on the branch the session provides (often named `claude/…`). Write that branch name at the top of `RESUME.md` in M0. Your environment runs Linux: you cannot compile or run Swift against Apple frameworks. The owner's Mac does that (the Mac loop section).
- **Status words used here.**
  - REQUIRED: must ship in v6.8.5.
  - DEFAULT: what to do unless a finding forces otherwise; record why if you deviate.
  - VERIFY: a platform fact you must confirm on the owner's Mac before relying on it.
  - OUT: explicitly not in this build.
- **Stop points.** Four owner stop points (Mac loops A, B and C, then final acceptance). At each one: push, write a short owner note, and wait. Between stop points, do not stop to ask permission for things this plan already decides.
- **Credits matter.** This session spends a protected credit pool. Push your branch at every gate and at least every 30–45 minutes (see Process), keep `RESUME.md` current, and batch native work so the owner's Mac loops stay few. A session that ends mid-milestone must be resumable from the repo alone.
- **What success means.** At the end, the owner can pick an Apple Intelligence option in Test Lab's selector, watch TAI answer quickly when Apple's on-device model can handle it, see exactly when and how it is helping Qwen, smoke-test every new native capability one by one, and compare benchmark records before and after any future macOS upgrade.

## Mission

v6.8.5 gives TAI a native nervous system: Apple's on-device frameworks become his eyes, ears and fast reflexes, wired through one consented, measured, swappable Swift layer. Every native call must make TAI faster, cheaper or more capable, and the telemetry must prove which.

**REQUIRED outcomes**

1. **A native spine.** A Swift capability broker with its own macOS identity: a versioned protocol, per-capability consent, receipts for every call, and a fixture twin for every capability so the cloud test grid still runs.
2. **Apple Intelligence in TAI's intelligence**, three ways:
   1. A standalone brain option in the Test Lab selector.
   2. A hybrid fast lane with Qwen, which becomes the default local option.
   3. A Governor candidate auditioned in Decision Lab.
3. **Typed, recorded decisions.** Typed decisions replace TAI's keyword routing. Every decision is recorded with its rationale. TAI never narrates it aloud.
4. **Measurement everywhere.** Telemetry and benchmarks answer, at any moment, "is Apple Intelligence helping Qwen right now, and by how much?" Records stay comparable across macOS versions.
5. **Senses, each independently smoke-testable:**
   - Speech, migrated into the broker.
   - Vision: text recognition, read-only screen capture, and a swappable image-source layer whose camera source is built and owner-smoke-testable but not yet used by TAI.
   - NaturalLanguage embeddings.
   - Calendar read, with event creation behind preview and confirm.
   - Spotlight file search.
6. **One persona, one memory, every instruction visible.** A single persona spec for every brain. An instruction registry shown in settings. TAI's memory moved out of the browser into a launcher-side store.
7. **Always-on, testable in Test Lab.** Presence, a background layer, and a distinct ambient-listening expression, armed only through LocAI's consent ledger.
8. **Speed as a discipline.** An in-app main-thread stall monitor and per-stage latency measurement. The owner has set no numeric targets: establish baselines, then flag regressions against them.

It starts with milestone M0, which lands the already-written Gate D remote-lane patch.

**OUT of v6.8.5**

- HomeKit, Home Assistant, or controlling other apps (Accessibility).
- TAI using the camera. The camera source is built so it can be enabled later, but no selector option, setting, consent card, tool or route lets TAI see through it; only the owner's one-shot smoke opens it.
- Meeting-minutes capture; mini-TAI outside Test Lab (v6.9).
- The local container sandbox.
- GitHub work-loop parity: ticket fields, self-heal from issues, the add-ticket popover, new-model integration.
- Desktop-app packaging; an Apple Developer account.
- Any dependency on macOS 27-only APIs.
- A full qualification grid run.
- Any paid provider call, or any GitHub write made by LocAI itself (issue comments, the Gate D publisher, a live publish), without a separate owner authorization. This does not cover your own git pushes to the v6.8.5 branch; those are required (Delivery).

## Ground truth

You start from main, the qualified v6.8.4.3 baseline, without Gate D, and you build on what exists rather than beside it. Read every file named below before changing its area.

**Starting source**

- **Branch.** `main` holds the qualified v6.8.4.3 baseline and nothing else. The owner added one commit on top of it, on branch `v6.8.5-inputs`: this plan as `docs/build-contract/v6.8.5/BUILD_PLAN.md` and the Gate D patch beside it. Bring that commit into your session's branch first (`git fetch origin v6.8.5-inputs`, then `git merge --ff-only origin/v6.8.5-inputs`); everything else builds on top.
- **Baseline.** `main` is the qualified baseline. Never push to it, merge into it or change it. In M0 you record its exact commit yourself; the owner supplies no hashes.
- **Gate D.** The remote-verified lane is written but not yet in the repo. The owner placed it in docs/build-contract/v6.8.5/: `LocAI-v6.8.4.3-D-remote-lane.patch` (17 files; verified against the v6.8.4.3 source before promotion, so check it in M0 before applying). Its handoff, inside the patch, is `docs/build-contract/v6.8.4.3/GATE_D_REMOTE_LANE.md`.

**What already exists (build on these)**

| Area | Files | What v6.8.5 does with it |
| --- | --- | --- |
| Speech helper | `scripts/tai-speech/TaiSpeechHelper.swift`, `build.sh`, `Info.plist`, `fixture-helper.mjs` | Already uses SpeechAnalyzer, SpeechTranscriber and AVSpeechSynthesizer over newline-JSON commands (`hello`, `start`, `stop`, `speak`, `interrupt`, `voices`, `shutdown`). Rebuilt on source-hash change; Info.plist embedded via `-sectcreate`; ad-hoc signed. Becomes the broker's Voice process. |
| Launcher services | `scripts/locai-tai-services.mjs`, `scripts/dev-local.mjs` | Gain broker supervision, IPC and the native build step. |
| Qwen | `scripts/locai-qwen-service.mjs`, `locai-qwen-worker.py`, `src/utils/tai/qwenResponder.ts`, `qwenConductor.ts` | Qwen3.5-4B, MLX 4-bit, 16K context, text-only. The conductor routes by keyword regex (weather, model advice); typed decisions replace that. |
| TAI session | `src/utils/tai/sessionProtocol.ts` (`TaiSessionMode`), `host.ts` (`TRANSPORT_ORDER`, `TRANSPORT_LABEL`), `sessionController.ts`, `appleSpeechAdapter.ts`, `localTextAdapter.ts` | New modes for Apple Intelligence; the selector changes. |
| Persona | `src/utils/tai/behaviorContract.ts`, `xaiRealtimeProtocol.ts`, `qwenResponder.ts`, `scripts/gemini-live-wire.mjs`, `src/utils/systemPrompts.ts` | Three separate "You are TAI" bases today; one persona spec replaces them. `systemPrompts.ts` already states the visibility rule. |
| Governor | `src/utils/governor/*`, `src/pages/DecisionLab.tsx`, `src/components/GovernorPreferences.tsx` | Gains the Apple candidate and a native capability lab. |
| Test Lab | `src/pages/TestLab.tsx`, `src/utils/testLab/events.ts`, `experiments.ts`, `src/components/tai/*` | Gains telemetry views, the Apple probe and the acceptance panel. |
| Memory | `src/utils/memoryTool.ts`, `embeddings.ts`, `memorySourceRefs.ts` | Model-tagged embeddings with safe re-indexing already exist; authority moves launcher-side. |
| Evidence spine | `src/utils/telemetry.ts`, `ledger.ts`, `requestTrace.ts` | Every native call joins this spine as not-metered receipts. |

**Owner decisions for v6.8.5 (authoritative; record them in the constitution's §7 register in M0)**

- No agents in the owner's local files that he cannot watch.
- Stay on macOS Tahoe 26.5.2; build so macOS 27 features plug in later without a redesign.
- No Apple Developer account before v6.8.5. Use a free self-signed code-signing identity.
- One master persona and one master memory for TAI, whichever brain runs.
- Every model-facing instruction visible in settings; load-bearing ones read-only with a stated reason.
- TAI does not explain himself aloud; every action leaves a record.
- Always-on is testable in Test Lab now, default in the web UI by v6.9. TAI's own expression shows that he is listening, not a separate light.
- The owner uses Chrome's "allow once" microphone posture; consent is part of the trust ladder.
- Telemetry keeps full prompt and response text locally only, with export and clear controls. Raw ambient audio is never stored.
- Selector: Apple Intelligence standalone; Qwen + Apple Intelligence hybrid as default local; Qwen + Apple voice kept as the control.
- Camera: built behind a swappable image-source layer and smoke-testable by the owner, but not usable by TAI in v6.8.5.

**Hardware and platform**

- **Machine.** Mac mini, M2 Pro, 16 GB, in a music studio with an always-hot microphone. Logic Pro sessions run alongside TAI.
- **OS.** macOS Tahoe 26.5.2, with Apple Intelligence turned on.
- **Toolchain.** Command Line Tools only (no full Xcode), Swift 6.3.3, macOS SDK 26.5, Node 24.14.0 with \`node:sqlite\`; the Apple model compiled and reported available (full results in the appendix). Record them in `RESUME.md`.
- **Permissions today.** The speech helper's microphone access is attributed to Terminal, because the launcher spawns an ad-hoc-signed binary. v6.8.5 must not extend this pattern to new senses.
- **Constitution D03** ("avoid two resident models on 16 GB"). Apple's model is managed by macOS rather than loaded by LocAI, but its memory and latency cost must be measured and the decision recorded.

## Target architecture

The browser decides, the launcher governs, and two signed native apps do the sensing and speaking; every call on every layer lands on one evidence spine.

&#91;embedded content: v6.8.5 architecture · browser, launcher, two signed native apps, evidence spine\]

- **Browser (LocAI web app).**
  - TAI's session, the brain selector, the single persona and the instruction registry.
  - The router that writes decision records.
  - The stall monitor, Test Lab and Decision Lab.
  - It never talks to native code directly; `nativeClient.ts` goes through the launcher.
- **Launcher (Node).** Supervises the native apps, holds the consent ledger, and owns the telemetry, benchmark and TAI memory stores. It also runs the Qwen service and, after M0, the Gate D remote lane.
- **LocAI Voice.app and LocAI Senses.app.** Each has its own signed macOS identity, so permissions are granted to TAI rather than Terminal. Voice is separate because it is latency-critical.
- **What swaps where.**
  - A brain swap changes one adapter behind the Brain contract.
  - A macOS upgrade adds capabilities to a manifest.
  - A new sense adds one Senses.app module, or a new app later (for example, a Mac Catalyst helper for HomeKit).

## Engineering rules (apply to every milestone)

Optimize for felt speed first, then efficiency, then breadth: a native capability that makes TAI slower or less predictable is a regression even if it works.

**Speed**

- **Never block the browser's main thread.** Native work is asynchronous. Telemetry writes are batched off the render path. Nothing parses large payloads synchronously. The Gemini freeze earlier this month was a main-thread fan-out; the stall monitor (M1) exists so that class of bug announces itself.
- **Stream everything.** Apple model replies stream token by token (`streamResponse`); Qwen already streams. First words reach speech synthesis as soon as a clause is complete.
- **Overlap, don't serialize.** Start the routing decision while speech finalizes the transcript. Prewarm Apple's model session (`prewarm()`) when TAI becomes active and again at end of user speech. Keep Qwen warm while the hybrid lane is selected.
- **Speculate safely.** When a turn is ambiguous, the fast lane may start drafting while Qwen loads context; cancel the loser and record the race.
- **Cancel within one frame.** Every request carries an id and an abort path end to end (browser → launcher → broker → framework). Barge-in cancels speech, Apple model and Qwen immediately.
- **Bound everything.** IPC frames have a maximum size, queues have a maximum depth, and per-call timeouts are explicit and recorded.

**Efficiency**

- **Lazy-load native modules;** release Vision and NaturalLanguage models after idle.
- **Event-driven, not polling.** Record the broker's memory footprint and the system's memory pressure with every benchmark run.
- **New code lives in new, focused modules.** Do not grow `hub.ts` or `App.tsx`. Use one new area stylesheet (for example `styles/68-tai-native.css`), not a new per-version override layer.

**Adaptable intelligence**

- **Decisions are typed and data-driven.** Routing rules read their thresholds from recorded outcomes (owner re-asks, corrections, escalations, fast-lane acceptance per intent), not from constants buried in code.
- **Adaptation is transparent.** When a rule changes a route because of evidence (for example, "Apple fast-lane answers about calendar get re-asked 40% of the time, so calendar now routes to Qwen"), it writes a decision record and appears in Decision Lab. The owner can pin or override any route.
- **Never invent confidence.** Apple's model reports none. Use typed abstention (an `unknown` choice) and recorded outcomes instead.

**Honesty and evidence**

- **Every native call returns a receipt:** module, operation, timings, OS build, result class, and consent reference. Receipts join the existing ledger and request-trace spine as not-metered.
- **Fail closed and say so.** An unavailable capability reports its exact readiness state. No silent fallback to another provider. Explicit fallback chains are allowed but logged.
- **Use the existing honest labels:** measured on this Mac, not metered, Unknown, remote environment evidence.

**Consent and trust**

- **A macOS permission is not consent.** LocAI's consent ledger decides whether a granted capability may run now. Arming is explicit; disarming is automatic (close, timeout, end of day).
- **No new macOS permissions go to Terminal.** New senses run under the broker's own signed identity (M1).
- **Studio safety.** Never change the audio interface's sample rate, buffer size or aggregate devices. Music and TAI's own voice are never treated as commands.
- **No paid provider call, and no GitHub write made by LocAI itself** (issue comments, the Gate D publisher, a live publish) without a separate owner authorization naming that run. This never limits your own git pushes to the v6.8.5 branch, which are required.

**Contracts and future-proofing**

- **Every swappable piece sits behind a versioned contract with a manifest:** brain, governor candidate, broker capability, memory store, persona.
- **LocAI sees capabilities, never OS versions.** macOS 27 features are additive only, behind `if #available(macOS 27, *)` with an unavailable state on Tahoe.
- **Every native capability ships a fixture twin** that speaks the same protocol deterministically, so the cloud test grid runs without a Mac.

**Process**

- **Commit and push** to your own branch early and often: after every completed step, at every gate, before any long-running command, and at least every 30–45 minutes of work. Small work-in-progress commits are fine. Your environment can be reset and your budget can run out mid-task: anything unpushed may be lost, anything pushed can be resumed. Keep `RESUME.md` current. Never rewrite history, merge, tag or touch the qualified baseline.
- **Focused tests only;** no full grid. Do not add screenshots or historical evidence to the repo; keep evidence in session artifacts and reference it.

## Milestones

Build M0 through M10 in order. Telemetry (M4) comes early on purpose: everything after it is measured from its first day.

### M0 — Land Gate D and record decisions

- Start from `main`. Before changing anything, record its exact commit (`git rev-parse origin/main`) and the whole-source lint counts in `RESUME.md` and `docs/build-contract/v6.8.5/HANDOFF.md`. Then run `git apply --check` on the patch; if it does not apply cleanly, push what you have, write the owner a short note and stop.
- Apply `LocAI-v6.8.4.3-D-remote-lane.patch`. Write the twelve D4 adversarial tests listed in its `GATE_D_REMOTE_LANE.md` as focused tests; all must fail closed.
- The live publisher stays off until the owner authorizes D5 separately. Do not run D5.
- Add the owner decisions from Ground truth to the constitution's §7 register, and refresh its stale §1 checkpoint. That checkpoint, OWNER\_PLAN.md and DECISION\_LAB\_AUDIT.md (both under docs/build-contract/v6.8.4.3/) still name Fable as the v6.8.5 builder; Opus 5.5 holds that role now. Correct the constitution's sentence, leave the other two as historical records, and leave LocAI's claude-fable-5-1 model entries alone, because Fable is still a model the app supports.
- **Done when:** the patch is applied, all D4 tests pass, and typecheck and build pass.

### M1 — Native spine (broker identity, protocol, supervision, stall monitor)

- **Two app bundles, built by script with no Xcode project:**
  - `LocAI Voice.app` (`local.locai.voice`) is the migrated speech helper. It stays separate because it is latency-critical.
  - `LocAI Senses.app` (`local.locai.senses`) holds Apple's model, Vision, NaturalLanguage, EventKit, Spotlight, ScreenCaptureKit and a camera source TAI cannot use yet (see M6).
  - Both run as background agents (`LSUIElement`) with full Info.plist usage strings. This gives TAI its own permission identity instead of Terminal's.
- **Build.** `scripts/tai-native/build.sh` compiles with `swiftc`, assembles each bundle and signs it.
  - Sign with the self-signed identity `LocAI Local Code Signing` when present. Otherwise sign ad-hoc and report "permissions may not persist".
  - It rebuilds only when sources change, and writes `.locai/native/report.json`: compiler output, Swift and SDK versions, OS build and signing identity.
- **Launch and IPC.**
  - The launcher starts each bundle through LaunchServices (`open -g -j -n -a <bundle> --args ...`), so macOS treats it as its own app.
  - Traffic runs over a Unix domain socket in a short `0700` directory under `$TMPDIR` (paths must stay under 104 bytes).
  - Each launch gets a per-launch token file (`0600`) and a version handshake.
  - The supervisor sends a 1-second heartbeat and restarts with backoff.
  - Honest limit: any process running as the owner can still reach that socket.
- **Protocol v1** (`docs/architecture/TAI_BROKER_PROTOCOL.md`), newline-delimited JSON with a 1 MiB frame cap:
  - `hello` and `capabilities`: a per-module manifest of id, version, operations, readiness, permission state and OS gating.
  - `invoke` (id, module, op, args, deadline); `stream` (id, sequence, chunk); `result` (id, receipt); `cancel`; `error` (id, code).
  - Large binaries such as images travel through a `0700` exchange directory, never inline.
- **Launcher side:**
  - `scripts/tai-native/supervisor.mjs` and `/tai/native/*` routes stream results to the browser.
  - `src/utils/tai/nativeClient.ts` is the only browser entry point.
  - `scripts/tai-native/fixture-broker.mjs` speaks the same protocol deterministically for every module.
- **Stall monitor.** `src/utils/perf/stallMonitor.ts` uses `PerformanceObserver` for long tasks and long animation frames, with script attribution. Stalls over 50 ms are recorded; over 250 ms they show a Test Lab badge.
- **Native check.** `npm run tai:native-check` builds, launches both bundles, runs `hello` and `capabilities`, and writes the report the owner uploads.
- **Done when (Mac loop A):**
  - Both bundles build and sign.
  - Voice.app speech works end to end in Test Lab.
  - System Settings → Privacy & Security → Microphone lists LocAI Voice.
  - Permissions survive a rebuild.
  - Senses.app answers `capabilities`.
  - The stall panel shows data.
  - The old helper path stays behind a switch until this loop passes.

### M2 — Contracts, one persona, instruction registry

- **Contracts.** `src/utils/tai/contracts/` holds `BrainContract`, `CapabilityContract`, `MemoryContract` and `PersonaContract`, each versioned with a manifest. A brain manifest declares streaming, context size, typed output, tool support, image input (false for every v6.8.5 brain), languages and residency.
- **One persona.** `src/utils/tai/persona.ts` is the single master persona: identity, personality, the owner's style overlay (`behaviorPrefs`), mandatory boundaries, and capability facts generated from live manifests; disabled capabilities are left out, so TAI never implies he can use one. It has three renderers:
  - full (Qwen, Gemini, Grok);
  - compact (Apple's model; small context window);
  - realtime-voice.
  - Delete the three hardcoded "You are TAI" bases. A test fails if one reappears outside `persona.ts`.
- **Instruction registry.** `src/utils/instructions/registry.ts` gives every model-facing instruction an entry: id, template, editable or locked (with reason), version and last edit.
  - Migrate all TAI, Governor and router instructions fully.
  - Inventory every other site (about 40 files) as read-only entries with source references.
  - Surface it in settings by extending the existing Core System Prompts card.
- **Done when:** every brain renders the same persona, and every TAI and Governor instruction is visible and editable or locked with a stated reason.

### M3 — Apple Intelligence as a brain

- **The Apple model module** (Senses.app, `FoundationModels`):
  - Readiness mapping: available; device not eligible; Apple Intelligence off; model not ready.
  - One conversational session per TAI session, with automatic compaction on context overflow (summarize, restart, record the event).
  - Separate stateless sessions for typed decisions.
  - `prewarm()`, streaming, `GenerationOptions`.
  - Runtime schemas via `DynamicGenerationSchema`.
  - Guardrail refusals recorded as their own result class.
- **Brain adapters** in `src/utils/tai/brains/`:
  - `appleBrain.ts`;
  - `qwenBrain.ts`, wrapping the existing responder unchanged;
  - `hybridBrain.ts`, router-driven (M5).
- **Selector** (`sessionProtocol.ts`, `host.ts`):
  - Add `apple-intelligence` ("Apple Intelligence · on-device") in place of the fixture-dialogue option; the fixture stays reachable as Rehearsal.
  - Add `qwen-apple` ("Qwen + Apple Intelligence") as the default local option.
  - Relabel `qwen-local` as "Qwen + Apple voice (control)".
  - Stored sessions with old modes must stay readable.
- **Done when (part of Mac loop B):** standalone Apple answers stream with the compact persona, the hybrid runs, and the control is byte-for-byte unchanged in behavior.

### M4 — Telemetry and benchmarks

- **The telemetry store, the live assist indicator, the Apple probe and the benchmark runner,** exactly as specified in the Telemetry section.
- **Done when:** every TAI turn in every mode writes a record, the indicator is live, and a benchmark run exports a comparable record.

### M5 — Typed decisions and the fast lane

- **The router.**
  - Deterministic rules run first: consent, readiness, explicit owner commands.
  - Then one typed Apple-model call per turn returns:
    - `intent` (enum, including `unknown`);
    - `fast_lane_ok` (boolean);
    - `needs_fresh_information` (boolean);
    - `reasoning_depth` (light, moderate, deep);
    - `needs_frontier` (boolean).
  - When Apple's model is unavailable, the existing keyword rules run as a labelled fallback tier.
- **The fast lane.** Apple's model answers directly when the intent is in the fast set and `fast_lane_ok` is true; otherwise Qwen answers.
  - Apple's model may also assist Qwen by compacting older turns and extracting entities for memory lookup. Each assist is recorded and measured against the control.
- **Fresh information** routes only through TAI's existing tools and approval cards (`TaiRetrievalApprovals`). No new automatic egress.
- **Decision records.** `src/utils/tai/decisionRecords.ts` writes one record per decision (inputs, choice, alternatives, timings, outcome) to the launcher store, viewable in a TAI Activity panel in Test Lab.
- **Adaptation.** Outcome signals (a re-ask within 30 seconds, an owner correction, an owner rating) adjust routing per intent through transparent, logged rules the owner can pin or override.
- **Done when:** routing is typed and recorded, fast-lane answers stream, and an adaptation event appears in Decision Lab.

### M6 — Senses

Each sense ships with its consent ledger entry, receipts, fixture twin, Decision Lab capability card and smoke button.

- **Vision.** Text recognition on images TAI receives (the existing image drop), and on a single screen capture of an owner-chosen window or display via ScreenCaptureKit, with consent for each capture. No continuous capture.
- **Swappable image sources.** All image analysis goes through one versioned `ImageSourceContract` (in `src/utils/tai/contracts/`, with its Swift counterpart in Senses.app). A source declares an id, a kind (`drop`, `screen` or `camera`), its consent requirement and readiness, and `still()` and `frames()` operations. Vision, and any future image-capable brain, consumes only that contract and never knows where the pixels came from. v6.8.5 ships three sources: `drop` (the existing image drop), `screen` (the single ScreenCaptureKit capture above) and `camera` (next bullet). Adding a source later changes one adapter, not Vision.
- **Camera source (built).** Implement the camera as an `ImageSourceContract` source in Senses.app with AVFoundation, plus its fixture twin: discovery of built-in, USB and Continuity Camera devices; one still; and a bounded frame stream of at most 2 frames per second, held in memory only and never written to disk or telemetry. It feeds the same Vision path as every other source, so enabling it later does not change that path.
- **TAI cannot use the camera in v6.8.5; the owner can smoke-test it.** One policy, `taiCameraUse = false`, is defined once in the Swift source and once in `src/utils/tai/cameraPolicy.ts` (a test asserts they agree), and is enforced in both Senses.app and the launcher: no brain, router output, tool, persona fact, selector option, setting or Hub worker can reach the camera. The single exception is the Acceptance panel's camera smoke, which runs only on an explicit owner click. macOS asks for camera permission the first time and lights its camera indicator; one still is captured, Vision reports what it found, and the frame is discarded. Elsewhere the UI shows the camera as built but not enabled for TAI. Letting TAI use it is later work, with its own visible-seeing expression and an arm-and-auto-disarm consent like ambient listening.
- **NaturalLanguage.** Sentence embeddings, language identification and entity tagging, feeding memory (M7) and router features.
- **Calendar** (EventKit). Read upcoming events. Create an event only through a preview card the owner confirms. No edits or deletes.
- **Spotlight.** Metadata search over owner-chosen folders, returning paths and metadata. Reading file contents is a separate consent.
- **Done when (Mac loop C):** every sense passes its smoke.

### M7 — Memory out of the browser

- **A launcher-side store** at `.locai/tai/memory/`: `node:sqlite` (confirmed on the owner's Node 24.14.0; it is still flagged experimental, so cover its behavior with focused tests and keep an append-only JSONL export as a fallback).
- **TAI's own memory family,** independent of any brain. A one-time copy imports existing TAI memory from IndexedDB; the browser copy stays as a read-only view for rollback.
- **An `apple-nl` embedding backend** alongside the existing ones, model-tagged, with automatic re-indexing on backend change.
- **A "TAI learned" log** with correct and delete.
- **A context packer** gives each brain memory within its budget: compact for Apple's model, full for Qwen.
- **Done when:** memory survives clearing Chrome's site data, and all three local options recall the same facts.

### M8 — Decision Lab additions

- **The Apple Governor candidate and the native capability lab,** exactly as specified in the Decision Lab section.

### M9 — Always-on in Test Lab

- **An Always-on toggle.** TAI's runtime keeps running while LocAI is open: brain warm, background layer active.
- **Background layer** (launcher-side). Calendar watching that queues reminders for TAI to raise the next time Test Lab is visible.
- **Ambient listening** (Voice.app):
  - Continuous on-device transcription with a configurable wake phrase (default "TAI" or "Hey TAI").
  - Ignored while TAI is speaking.
  - Speech-versus-music gating using Apple's built-in sound classifier (`SoundAnalysis`).
  - Never changes the audio device's configuration.
- **Consent and the allow-once posture:**
  - Arming is an explicit owner act each time.
  - Auto-disarm when Test Lab is hidden, when LocAI closes, after an owner-chosen timeout (default 30 minutes), and at end of day.
  - Unaddressed speech is discarded immediately, never stored, not even in telemetry.
- **A distinct `ambient` expression** for TAI's orb and horizon, different from live-session listening.
- **Done when (Mac loop C):** the owner can arm, see and disarm ambient listening, and a Logic Pro recording shows no dropouts while it is armed.

### M10 — Speed pass, acceptance and handoff

- **A performance harness** times end-to-end turns per mode, cold and warm. It records baselines and flags regressions relative to them.
- **The Test Lab Acceptance panel** with per-capability smoke (Smoke and acceptance section) and an exportable report.
- **Handoff document, `RESUME.md`, and the final owner acceptance stop.**

## The Mac loop

Your cloud environment cannot compile Swift against Apple's frameworks, so the owner's Mac compiles and verifies native work in four batched loops. Design for at most two compile-fix iterations per loop.

**How Opus writes Swift blind, safely**

- **Syntax-check where you can.** If a Linux Swift toolchain is available, run `swiftc -parse` on every Swift file. It checks syntax without resolving Apple frameworks.
- **Prefer APIs present in macOS 26.0.** Put every API marked VERIFY behind a small adapter function, so a compile error is a one-function fix.
- **One Swift file per module,** plus one shared protocol file. Keep each file self-contained so errors stay local.
- **Batch all native changes for a loop** into one push; never ask the owner to compile half a milestone.
- **Make the report do the talking.** `npm run tai:native-check` and the Acceptance panel must capture everything you need (compiler output, versions, readiness, timings, permission states) and must contain no secrets or personal content.

**What the owner does at each loop (write these steps into the owner note, in plain language)**

1. **Get the code.** In GitHub Desktop: Fetch origin, switch to the build's branch (its name is at the top of `RESUME.md` and in the stop note), Pull.
2. **Restart LocAI.** Quit it and start it again.
3. **Run the native check.** In Terminal, from the LocAI folder, run one copy-pastable line that you provide.
4. **Run the loop's checks.** In LocAI, open Test Lab → Acceptance and run the checks for this loop.
5. **Hand back the results.** Upload `.locai/native/report.json` and the exported acceptance report to the session.

If the build fails, only steps 1, 3 and 5 repeat.

| Loop | After | The owner confirms |
| --- | --- | --- |
| A | M1 | Both bundles build and sign with `LocAI Local Code Signing`; Microphone settings list LocAI Voice; permissions survive a forced rebuild; speech works through Voice.app; Senses.app reports capabilities; the stall panel shows data |
| B | M3–M5 | Apple's model reads Ready; standalone and hybrid both stream; the control is unchanged; telemetry records every turn; the assist indicator is live; the first benchmark run is exported as the Tahoe 26.5.2 baseline |
| C | M6–M9 | Each sense passes its smoke; memory survives clearing Chrome's site data; an Apple-candidate audition has run in Decision Lab; ambient listening arms, shows and disarms; a Logic Pro recording shows no dropouts while armed |
| Final | M10 | The full Acceptance panel runs clean; performance baselines are recorded; the owner reviews the handoff |

## Telemetry and benchmarks

Every TAI turn in every mode writes a measured record, and the owner can see live whether Apple Intelligence is routing, answering or assisting. Every record carries an environment fingerprint, so results stay comparable before and after any macOS upgrade.

**Store.** Launcher-side at `.locai/tai/telemetry/`, using the same storage technology as memory (M7).

- **Text and audio.** Full prompt and response text is kept locally only (owner decision). Raw ambient audio and unaddressed ambient speech are never stored.
- **Controls.** The owner can export (JSON and CSV), set retention, and clear benchmark data with one click.
- **Write path.** Writes are batched and never on the render path.

**Turn record (one per TAI turn)**

| Field group | Contents |
| --- | --- |
| Identity | turn id, session id, mode (`apple-intelligence`, `qwen-apple`, `qwen-local` control, others), environment fingerprint id |
| Stage timestamps | speech end, transcript final, route start and end, brain first token, first audio out, turn end |
| Route | tier (rules, Apple model, keyword fallback), intent, `fast_lane_ok`, `needs_fresh_information`, `reasoning_depth`, `needs_frontier`, route ms, schema valid, refusal, context overflow |
| Answered by | apple, qwen, apple-then-qwen (escalated mid-turn), cloud, none |
| Assists | each Apple assist to Qwen: kind (compaction, entities, recall), ms, characters saved, est. Qwen tokens saved (labelled estimate) |
| Apple metrics | time to first token, total ms, output characters, est. tokens (no public token count on Tahoe; VERIFY), prewarmed, session turn count, overflow events |
| Qwen metrics | time to first token, tokens per second, prompt and output tokens, context tokens |
| Outcome | re-asked within 30 s, owner correction, owner rating, cancelled by barge-in |
| Resources | broker memory footprint, system memory pressure, thermal state |
| Text | prompt and response (local only) |

**"Is Apple Intelligence helping Qwen right now?"**

- **A live indicator in the Test Lab rail, with one of six states:**
  - Unavailable, with the reason.
  - Idle: the current mode doesn't use it.
  - Ready: warm.
  - Routing: deciding this turn.
  - Answering: fast lane.
  - Assisting: preparing context for Qwen.
- **A per-turn chip in the transcript,** for example "Apple routed in 140 ms → Qwen" or "Apple answered · first word 0.6 s".
- **An Intelligence panel over the last 50 turns:**
  - The share of turns answered by Apple and the share assisted.
  - Median route time.
  - Median first-word time by mode.
  - Re-ask rate by who answered.
  - Estimated Qwen time saved versus the control mode's measured medians, labelled as an estimate with sample counts.

**Testing Apple's model outside Decision Lab: the Apple probe (Test Lab)**

- **What it is.** A panel that sends a prompt straight to Apple's model, with choices for: compact persona on or off; a schema from the registry or none; temperature; maximum tokens; and prewarm.
- **What it shows.** Streamed output, raw timings and readiness. Each run writes a probe record to the benchmark store.

**Benchmark suites (runnable from Decision Lab and Test Lab)**

Each suite is versioned by id and content hash, and runs the same way on any macOS version.

1. **Routing accuracy.** About 60 labelled utterances across all intents. Accuracy per intent, abstention rate and latency.
2. **Typed-output reliability.** About 50 runs. Schema validity, enum adherence and ordinal integrity.
3. **Fast-lane quality.** Blind A/B short answers, Apple versus Qwen, rated by the owner.
4. **Latency micro-bench.** Cold versus warm, prewarm effect and time to first token. p50 and p90 with n.
5. **Context behavior.** A growing transcript until overflow; compaction success rate.
6. **Guardrail false refusals.** A benign question set.
7. **Resource cost.** Footprint and memory pressure with and without Qwen loaded concurrently. This is the evidence for constitution D03.

**Environment fingerprint (on every record and run)**

- **macOS:** version and build.
- **Apple Intelligence:** state and Apple model readiness.
- **Hardware:** model and memory.
- **LocAI:** version and commit.
- **Broker:** build id, Swift and SDK versions.
- **Qwen:** model id and quantization.
- **Runtime:** thermal and power state.

**macOS upgrade comparability**

- **Exports** are named `locai-afm-bench-<os-build>-<date>.json` and include suite hashes.
- **A Compare view** shows per-metric deltas between two exports, with sample counts.
- **When the OS build changes,** LocAI prompts the owner to re-run the baseline suites and marks earlier Apple-candidate grades as needing a regrade.

## Decision Lab additions

Decision Lab gains the Apple model as an auditioned Governor candidate, plus a native-capabilities lab where every new sense can be exercised and benchmarked in isolation.

**Apple Governor candidate** (`src/utils/governor/apple.ts`, registered in `protocol.ts`)

- **Record.** id `local-apple-foundation-models`, provider `local-apple`, location local, adapter `apple-fm-typed`. Its `model` field records the macOS build, because Apple does not expose a separate model version.
- **Answers.** Boolean, categorical and ordinal answers come through runtime schemas, so fractional ordinals and invented choices are impossible.
- **No invented confidence.** `nativeConfidence` and `nativeProbabilities` are false. Guardrail refusals are recorded with basis "Apple guardrail", never as policy abstention.
- **`answerable()`.** It measures each question against the context window (VERIFY the size on Tahoe and whether a token-count API exists; otherwise use a conservative character estimate with a safety margin). Oversize questions are marked unsupported with that reason: Laya was retired for exactly this problem.
- **Audition** on the existing seed corpus plus the routing suite, against Qwen. Luna joins only when the owner authorizes that paid run.
  - Metrics: accuracy, latency, coverage, escalation quality, false refusals and OS stability.
  - Promotion path: advisory → shadow (decides beside the live router without acting) → default first pass. Each step needs owner acceptance.

**Native capabilities lab (new Decision Lab tab)**

- **One card per broker module,** showing readiness, macOS permission state, LocAI consent state, last smoke result and recent receipts. The camera card shows its status (built, not enabled for TAI) and its last smoke result; the smoke itself runs from the Acceptance panel.
- **Run smoke and run micro-bench per module:**
  - OCR latency on a bundled fixture image.
  - Embedding throughput.
  - Spotlight query latency.
  - Calendar read latency.
  - Apple model time to first token.
- **Compose test:** ask a typed question about a capability's output (for example, "does this screenshot show an error?" using Vision text plus the Apple model) and record both stages.

**Routing lab**

- **History.** Router decisions with their records, the current adaptation rules and every rule change.
- **Pins and overrides.** Owner pins and overrides per intent.
- **Replay.** Re-run any past turn through the router with today's rules as a dry run.

**Governor preferences** (extend `GovernorPreferences.tsx`, stored in the existing policy)

- **First pass:** Apple on-device, Qwen, Luna or rules only.
- **When unsure:** escalate to Qwen, to Luna, or ask.
- **Fresh-information source:** existing tools only.
- **Apple data access:** per source (Calendar, Screen, Files).

Every value has a stated default and stays editable.

## Smoke and acceptance

Every native capability gets its own smoke check in Test Lab's Acceptance panel (and on its Decision Lab card), runnable alone, non-destructive by default, and recorded in an exportable report.

| Capability | What the smoke does | Pass means |
| --- | --- | --- |
| Broker supervision | `hello` and `capabilities` on both bundles; kill Senses.app and watch the supervisor restart it | Both answer; restart within backoff; receipts written |
| Voice | Speaks a fixed sentence; transcribes a phrase the owner reads aloud; owner interrupts mid-sentence | Speech heard; transcript matches; interrupt stops audio within one frame |
| Apple model | Readiness; one typed decision on a fixed input; one short streamed answer; cancel mid-stream | Ready; schema-valid answer; tokens stream; cancel confirmed |
| Vision text | Recognizes text in a bundled fixture image | Expected string found |
| Screen capture | One capture of an owner-chosen window (consent each time), then text recognition on it | Capture taken only after consent; nothing kept unless saved |
| Camera source | Owner clicks Camera smoke: macOS asks permission the first time, one still is captured, Vision reports what it found, and the frame is discarded. A second check confirms a TAI-side capture request is refused | Capture happens only on the owner's click; Vision result shown; frame not kept; TAI-side request refused. No camera connected: recorded as not applicable |
| NaturalLanguage | Embeds three fixed sentences; identifies the language of a fixture | Similarity order correct; language correct |
| Calendar read | Lists the next three events | Events shown on screen; the report records counts only |
| Calendar create | Builds a preview card for "LocAI smoke test"; writes only if the owner ticks "create a real test event" and confirms | Preview correct; optional write confirmed |
| Spotlight | Finds a file the smoke writes into `.locai/native/smoke/` | Found with metadata |
| Memory store | Writes, recalls (through Apple and Qwen) and deletes a test memory | Both brains recall it; delete confirmed |
| Ambient listening | Arm; owner says the wake phrase; owner leaves Test Lab; owner plays music while armed | Ambient expression shows; TAI responds; auto-disarm fires; music triggers nothing |
| Stall monitor | Runs a synthetic 300 ms task | Badge appears with attribution |
| Telemetry | Checks the last turn record and runs an export | Record has fingerprint and stage timings; export opens |

**Report.** `locai-native-acceptance-<date>.json` holds per-check status, timings, versions and the environment fingerprint. Personal content such as calendar titles, transcripts or screen text is never included; checks record counts and hashes instead.

## Testing

Run focused tests for what each milestone changes, against fixture twins; never the full grid. Register every new claim in `src/utils/bench/planIntent.ts`, the v6.8.5 claim delta document and the release manifest, following the existing pattern.

| Milestone | Focused tests (fixtures only) |
| --- | --- |
| M0 | The twelve D4 adversarial tests from `GATE_D_REMOTE_LANE.md` |
| M1 | Protocol conformance against the fixture broker: frame cap, cancel, error codes, version-mismatch fails closed. Supervisor restart and backoff. Stall monitor from synthetic performance entries |
| M2 | Persona renders for every brain. No "You are TAI" text outside `persona.ts`. Every TAI and Governor instruction is registered. Locked entries reject edits |
| M3 | Old stored session modes stay readable. Selector order and labels. Apple brain via fixture: streaming, cancel, overflow compaction, guardrail classification |
| M4 | Record completeness per mode. No synchronous writes on the render path. Export and clear. Fingerprint present |
| M5 | Typed router outputs. Keyword fallback when Apple is unavailable. Decision records written. Adaptation rule changes logged. No request to any new network domain |
| M6 | Each sense refuses to run without consent. Receipts written. Calendar writes need preview and confirm. Spotlight stays in its scopes. Screen capture needs consent each time. Image sources share one contract. TAI's camera policy is false in both languages and blocks every brain, router, tool, persona and selector path; only the Acceptance smoke can request a capture (one still, discarded after analysis); the fixture camera feeds the same Vision path |
| M7 | Memory create, read, update and delete. Import is idempotent. Rollback view stays readable. Re-index on backend change. Budgeted packing per brain |
| M8 | Oversize questions become unsupported. Audition records. Promotion requires owner acceptance |
| M9 | Disarm on hidden, timeout and end of day. Unaddressed speech never reaches any store. Ambient expression state |
| M10 | Performance harness writes baselines and flags relative regressions |

**Static checks on every milestone.** Typecheck (`tsc -b`), production build, and lint on new and changed files. The repo carries pre-existing lint debt (295 errors at the last v6.8.4.3 measurement; re-measure on main in M0 and record it); add none.

**Do not run.**

- The full qualification grid.
- Paid provider calls, GitHub writes made by LocAI itself (issue comments, the publisher) or a live publish.
- Anything needing Apple frameworks (that is the Mac loop).

## Risks, verifications and known limits

The biggest risks are platform behaviors that only the owner's Mac can confirm; each has a fail-closed fallback, so no risk is allowed to widen permissions or hide a failure.

| Risk | Mitigation and fallback |
| --- | --- |
| Swift written blind causes compile churn | API adapters, one file per module, batched loops, rich native reports |
| A LaunchServices-launched bundle doesn't get its own permission identity | VERIFY in Loop A. Fallback: Voice keeps the current spawn path; new senses needing permissions stay disabled (fail closed). Never grant them to Terminal |
| The self-signed identity doesn't keep grants across rebuilds | VERIFY in Loop A. Fallback: ad-hoc signing, and the owner is told plainly to expect re-prompts |
| Apple's model has a small context window and no token count | Compact persona, `answerable()` measurement, overflow compaction; all recorded |
| Apple's model plus Qwen strain 16 GB (constitution D03) | Benchmark suite 7 measures it. Fallback: the hybrid loads Qwen only on escalation. The owner records the decision |
| Guardrail false refusals | Recorded as their own class; that turn routes to Qwen |
| A macOS update changes the model | Readiness states, regrade prompt, comparable exports |
| Ambient listening disturbs studio audio | Device configuration never touched; Logic acceptance test. Fallback: ambient disabled, nothing else affected |
| Music triggers the wake phrase | Sound-classifier gating; owner music test |
| Memory migration loses data | Copy rather than move; browser view kept read-only; export before migrating |
| Telemetry volume or privacy | Local only, retention control, one-click clear |
| The session runs out of credits mid-build | Commit and push at milestones and safe points; `RESUME.md` always current |

**Verify on the owner's Mac before relying on these**

- [ ] Confirmed: toolchain, SDK and Node versions (appendix, owner step 1)
- [ ] A LaunchServices-launched bundle gets its own permission identity
- [ ] A self-signed identity keeps permission grants across rebuilds
- [ ] The Apple model's context window on Tahoe 26.5.2, and whether a token-count API exists
- [ ] Vision text and document recognition API names on macOS 26
- [ ] Which NaturalLanguage sentence-embedding API is available on macOS 26
- [ ] EventKit full-access request behavior on macOS 26
- [ ] SoundAnalysis built-in classifier labels for speech versus music
- [ ] `node:sqlite` on the owner's Node (confirmed: loads on 24.14.0 with an experimental warning)
- [ ] Whether voice-processing audio input changes the audio device's configuration (if it does, don't use it)
- [ ] Camera device-type names on macOS 26 (built-in, external, Continuity Camera), and that the camera indicator turns off as soon as the smoke's still is captured

**Honest limits to keep stating**

- **Same-user processes** can reach the broker socket; the boundary is the owner's user account.
- **Apple's model reports no confidence;** abstention and outcomes stand in for it.
- **Remote-lane receipts** (Gate D) are evidence from the provider environment, not qualification.

## Delivery and handoff

Deliver only on the branch your session provides, pushed early and often, with documents that let anyone resume from the repo alone. The build ends at owner acceptance; qualification and promotion are separate owner decisions.

**Repository**

- Use your session's branch (main plus the inputs commit) and set the version to 6.8.5 following the existing version-check conventions.
- Make at least one commit per milestone, with messages like `v6.8.5 M3: Apple Intelligence brain`. Push after each, and in between as the Process rule says.
- Pushing your own branch is required, and it is the only GitHub write you make. Never push to main, merge, tag, release, or touch the qualified baseline.

**Documents**

| Document | Contents |
| --- | --- |
| `RESUME.md` (top banner) | Current milestone, status words, the next owner action. Earlier history stays below, untouched |
| `docs/build-contract/v6.8.5/HANDOFF.md` | Per milestone: what changed, files, focused tests and results, VERIFY outcomes, open items |
| `docs/build-contract/v6.8.5/OWNER_ACCEPTANCE.md` | The owner's checks for each loop, in plain language, with copy-pastable commands |
| `docs/architecture/TAI_BROKER_PROTOCOL.md` | Protocol v1: messages, framing, receipts, errors, versioning |
| `docs/build-contract/V6_8_5_QUALIFICATION_CLAIM_DELTA.md` | Every new claim, registered as the existing claim tests require |
| Constitution (`LOCAI_PROJECT_STATE_AND_DIRECTION.md`) | Refreshed §1 checkpoint; owner decisions added to §7 |

**At every stop point, write the owner a short note** that says what was built, what to do in numbered steps, the exact command to paste, what to upload back, and what "pass" looks like.

**Final state**

- **Status line.** ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.
- **Then stop.** Running independent qualification, promoting, and authorizing D5 are each the owner's separate call.

## Appendix: owner setup and API reference

The owner does two one-time things before Loop A: share his toolchain preflight output, and create a free code-signing identity so macOS remembers TAI's permissions across rebuilds.

**Owner step 1: toolchain preflight (done October 17, 2026).** Opus copies these into `RESUME.md`.

| Item | Result |
| --- | --- |
| macOS | 26.5.2 (build 25F84) |
| Developer tools | Command Line Tools only (`/Library/Developer/CommandLineTools`); no full Xcode |
| Swift | 6.3.3 (swiftlang-6.3.3.1.3), target `arm64-apple-macosx26.0` |
| macOS SDK | 26.5, containing FoundationModels, Speech, Vision, NaturalLanguage, EventKit and ScreenCaptureKit |
| Apple model probe | Compiled with `swiftc` and reported `available` |
| Node | 24.14.0; `node:sqlite` loads (prints Node's experimental-feature warning) |
| Code-signing identities | None yet (expected until owner step 2) |

What this means for Opus: build both app bundles with `swiftc` and a script (no Xcode project, no asset catalogs, no `xcodebuild`). Apple's model framework is confirmed present and working on this Mac.

**Owner step 2: create the signing identity (about two minutes)**

1. Press Command-Space, type **Keychain Access**, press Return.
2. Menu bar: **Keychain Access → Certificate Assistant → Create a Certificate…**
3. **Name:** `LocAI Local Code Signing`. **Identity Type:** Self-Signed Root. **Certificate Type:** Code Signing. Click **Create**, then **Continue** and **Done**.
4. In Terminal, confirm it exists: `security find-identity -p codesigning | grep "LocAI Local Code Signing"`.
5. The first time LocAI's build signs with it, macOS asks whether `codesign` may use the key. Click **Always Allow**.

**API reference for Opus** (VERIFY marks names to confirm against the owner's SDK in Loop A)

| Module | Framework | Key APIs |
| --- | --- | --- |
| Apple model | FoundationModels | `SystemLanguageModel.default`, `.availability`, `LanguageModelSession(instructions:)`, `respond(to:)`, `streamResponse(to:)`, `prewarm()`, `GenerationOptions`, `DynamicGenerationSchema` / `GenerationSchema`, generation errors for context overflow and guardrails |
| Voice | Speech, AVFoundation | `SpeechAnalyzer`, `SpeechTranscriber` (already in use), `AVSpeechSynthesizer`, `AVAudioEngine` |
| Vision text | Vision | `RecognizeTextRequest`, `RecognizeDocumentsRequest` (VERIFY) |
| Screen | ScreenCaptureKit | `SCShareableContent`, `SCContentFilter`, `SCScreenshotManager.captureImage` |
| Camera source | AVFoundation | AVCaptureDevice.DiscoverySession (built-in, external and Continuity Camera device types; VERIFY names on macOS 26), AVCaptureDevice.authorizationStatus(for: .video) (requestAccess only from the owner's camera smoke), AVCaptureSession with AVCapturePhotoOutput and AVCaptureVideoDataOutput (the smoke uses a single still) |
| Language | NaturalLanguage | `NLEmbedding.sentenceEmbedding(for:)`, `NLContextualEmbedding` (VERIFY), `NLLanguageRecognizer`, `NLTagger` |
| Calendar | EventKit | `EKEventStore.requestFullAccessToEvents()`, `events(matching:)`, event save only after owner confirmation |
| Files | Foundation | `NSMetadataQuery` with owner-chosen `searchScopes` |
| Sound gating | SoundAnalysis | `SNClassifySoundRequest` with the built-in classifier (VERIFY labels) |

**Info.plist keys the bundles need.** `LSUIElement`, `NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription`, `NSCalendarsFullAccessUsageDescription`, `NSCalendarsWriteOnlyAccessUsageDescription`, `NSDesktopFolderUsageDescription`, `NSDocumentsFolderUsageDescription`, `NSDownloadsFolderUsageDescription`. NSCameraUsageDescription is required, because the owner's camera smoke requests access. Screen recording has no usage key; macOS shows its own prompt.

Write every usage description in plain words that name TAI and the exact purpose.

---

## Addendum (October 18, 2026) — separately authorized follow-on: voice closure + TAI Tuning MVP

Not part of the original M0–M10 scope above and not backdated into it. The owner authorized one bounded follow-on on the same branch: close natural barge-in (aligned audio measurement, safe live calibration) and a first TAI Tuning workspace (Voice Calibration; GitHub #60) that reuses the one TAI. Its contract, results and limits are recorded in `HANDOFF.md` ("Mac loop C round 3", "Voice closure + TAI Tuning MVP"), its owner steps in `OWNER_ACCEPTANCE.md` ("Voice closure check"), its claims in `V6_8_5_QUALIFICATION_CLAIM_DELTA.md`. Every constraint above still applies (frozen session controller, unchanged legacy helper, consent, no paid calls, no merge, no RELEASE, no version bump).
