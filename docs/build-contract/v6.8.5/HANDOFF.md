# LocAI v6.8.5 handoff — TAI native nervous system

Status: ENGINEERING CANDIDATE IN PROGRESS / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.

- **Branch:** `claude/gallant-volta-kh743c`
- **Starting baseline (`origin/main`):** `de3a459fedb370fd32a548bbc31a0e2fc594ea8b` (v6.8.4.3). Never pushed to, merged into or changed.
- **Inputs commit:** `4c5ed2c` from `v6.8.5-inputs` (this plan and the Gate D patch), fast-forwarded.
- **Version:** 6.8.5.
- **Cloud builder environment:** Linux, Node 22.22.0 (`node:sqlite` loads with the experimental warning), no Swift toolchain, so no `swiftc -parse` is possible here; Swift is compiled only on the owner's Mac. Dependencies installed with `npm ci --ignore-scripts` because the `onnxruntime-node` install script's binary download is cut off by the network proxy; no test used ONNX.

## Baseline measurements on main (before any v6.8.5 change)

| Check | Result |
| --- | --- |
| Whole-source lint (`eslint src`) | FAIL, 295 errors / 194 warnings (same as the last v6.8.4.3 measurement). v6.8.5 adds none. |
| `git apply --check` of the Gate D patch | Refused: the patch is already applied (see M0) |

## Owner toolchain (owner step 1, October 17, 2026)

macOS 26.5.2 (25F84); Command Line Tools only; Swift 6.3.3 (swiftlang-6.3.3.1.3), target arm64-apple-macosx26.0; macOS SDK 26.5 with FoundationModels, Speech, Vision, NaturalLanguage, EventKit, ScreenCaptureKit; Apple model probe compiled and reported `available`; Node 24.14.0 with `node:sqlite`; no code-signing identities yet (owner step 2 pending).

## M0 — Land Gate D and record decisions

**Finding and decision (recorded, not a stop).** The plan expected `main` without Gate D. In fact `main` already carries it: commit `bd8cd93` ("import owner-supplied remote Gate D lane") is this exact patch. Applying the patch to `bd8cd93~1` and comparing with `bd8cd93` shows all 17 patched files byte-identical; `bd8cd93` additionally touched four bookkeeping documents. Gate D was then integrated further by `a367cde` (coordinator, recoverable publishing) and `25eb126` (Gate III tests). So `git apply --check` refuses because the change is already present, not because the source drifted. The plan's stop rule exists to keep an unverified patch off unexpected source; verifying the patch is already landed byte-for-byte satisfies its purpose, so M0 continued (the owner asked builders to take the default and record why rather than stop between owner stop points). Re-applying is impossible and would be wrong. The original patch's direct `/heal/remote-*` routes were later replaced by `POST /github/remote`; the D4 tests target the integrated code.

**D4 tests.** `tests/work-queue/gate-d4-adversarial.ts` names each of the twelve D4 cases from `docs/build-contract/v6.8.4.3/GATE_D_REMOTE_LANE.md`:

| D4 | Check | Result |
| --- | --- | --- |
| 1 | Remote job: session verify/prepare/runCheck/`workspace_run_check`, runner `runProfileScript`/`prepareOffline`, generic `runWorkspaceScript` refused; a marker proves nothing spawned | PASS |
| 2 | Forged publisher calls for a local job, every action but status/revoke → `publisher_blocked` | PASS |
| 3 | `ownerApproved:true` with native presence denied → forbidden for authorize and approve-pr; journal unchanged; no PR write | PASS (label downgraded to static: the helper reads repository files) |
| 4 | Publisher refuses during a tracked local run and inside the 2 s quiet window, accepts after | PASS |
| 5 | Transfer: 33 MiB file, archive over 32 MiB, over 2,000 entries, symlink, `ghp_` token refused with measurement; `.env` never transferred; limits frozen and unchanged | PASS (downgraded label) |
| 6 | Checkpoint: traversal, absolute, symlink entry, undeclared entry, missing `files/` bytes, `.github/`, `docs/qualification/`, `.locai/`, foreign deletion, token, oversize, wrong gate/transferId/transferFingerprint → refused, workspace untouched, no GitHub write; honest checkpoint still lands afterwards | PASS (downgraded label) |
| 7 | pre≠post and bytes edited after hashing → recorded FAILED, `applied:false`, workspace untouched | PASS (downgraded label) |
| 8 | `package.json`, lockfile, `scripts/x.mjs`, `vite.config.ts` without `dependencyChanges` → `CHECKPOINT_DEPENDENCY` | PASS (downgraded label) |
| 9 | Crafted grant naming a non-`locai/issue-*` branch → forbidden before any ref write | PASS |
| 10 | Crash at persisted / half-applied / applied-without-receipt → recovery reaches one bound receipt; same bytes idempotent | PASS (downgraded label) |
| 11 | Hub `runTaskChecks` on a remote job never calls local verify or script run; `remoteLaneProblem` rejects non-approved environments, missing egress approval, empty allowlist, non-fix mode | PASS |
| 12 | Local lane: local Self-Heal verify still runs; production publishing stays `publisher_blocked` | PASS |

Existing Gate D tests re-run on this branch: `tests/work-queue/remote-lane.ts`, `tests/work-queue/remote-lane-ui.tsx`, `tests/provider-wire/remote-lane-hosted.ts`: all PASS.

**D5** (live publisher) not run; needs separate owner authorization.

**Decisions recorded.** Constitution §7 gains D14–D24 (the owner decisions from the plan's Ground truth); §1 checkpoint refreshed to 2026-10-17; its sentence naming Fable as v6.8.5 builder corrected to Opus 5.5. `OWNER_PLAN.md` and `DECISION_LAB_AUDIT.md` under `docs/build-contract/v6.8.4.3/` left unchanged as historical records; LocAI's `claude-fable-5-1` model entries untouched.

**Version.** 6.8.5 in `package.json`, `package-lock.json`, `src/types.ts`; release manifest entry and release note added; two historical handoff tests that pin "the current version" updated from 6.8.4.3 to 6.8.5.

**M0 static checks.** Version check PASS (6.8.5). `tsc -b` exit 0. `npm run build` PASS (existing chunk/dynamic-import warnings only). Whole-source lint 295 errors / 194 warnings, unchanged; the new test file lints clean. Version-affected focused tests PASS: `bench-integrity/owner-plan-authority`, the three `bench-integrity/v6842*` handoff files, `mounted-ui/app-root`.

## M1 — Native spine (broker identity, protocol, supervision, stall monitor)

**What changed**

| Area | Files |
| --- | --- |
| Swift (compiled only on the Mac) | `scripts/tai-native/Shared/BrokerCore.swift` (socket client, framing, handshake, calls, receipts, `system` module), `Voice/VoiceModule.swift` + `Voice/main.swift` (LocAI Voice.app), `Senses/main.swift` + `Senses/SensesModules.swift` (LocAI Senses.app), both `Info.plist`s |
| Build | `scripts/tai-native/build.sh` → `build.mjs`: swiftc per bundle (`-swift-version 5`, `-target <arch>-apple-macosx26.0`), bundle assembly, signing with `LocAI Local Code Signing` or ad-hoc with the "permissions may not persist" note, rebuild only on source change (`--force` to rebuild), `build` section of `.locai/native/report.json` with the home folder shortened to `~` |
| Launcher | `scripts/tai-native/supervisor.mjs` (socket, token, version check, heartbeat, backoff restarts, deadlines, cancel, receipts), `services.mjs` (`/tai/native/*` routes and the single `policy()` gate), `fixture-broker.mjs` (deterministic twin), `native-check.mjs` (`npm run tai:native-check`); `scripts/locai-tai-services.mjs` serves `/tai/speech/*` through LocAI Voice.app by default on macOS, legacy helper behind `LOCAI_TAI_VOICE_PATH=legacy` |
| Browser | `src/utils/tai/nativeClient.ts` (only entry point), `src/utils/perf/stallMonitor.ts`, `src/utils/tai/acceptance.ts`, `src/components/TaiNativeRail.tsx` mounted in the Test Lab right rail, `src/styles/68-tai-native.css` |
| Docs | `docs/architecture/TAI_BROKER_PROTOCOL.md`, `docs/build-contract/v6.8.5/OWNER_ACCEPTANCE.md` (loop A), `docs/build-contract/V6_8_5_QUALIFICATION_CLAIM_DELTA.md` |

**Decisions taken by default (recorded, not stops)**

- *Voice.app source.* The speech logic is copied into `VoiceModule.swift` with only its input/output changed (broker frames instead of stdin/stdout). The legacy `TaiSpeechHelper.swift` stays untouched behind the switch until loop A passes, then it is retired. A test keeps their R2 barge-in/echo policy blocks byte-identical meanwhile. Reason: a shared source file would need restructuring the legacy helper (multi-file Swift forbids its top-level code), which risks the fallback path.
- *Which path is default.* LocAI Voice.app is the default macOS speech path; the old helper is the switch. Reason: the plan says the old path "stays behind a switch". No silent fallback: if Voice.app fails, the speech status says so and the owner note gives the one-line switch.
- *The app is the socket client.* The launcher owns the socket and authenticates each launch's token; the app connects out. Reason: the launcher must refuse unknown peers, and LaunchServices gives no stdio.
- *Build script.* `build.sh` is a thin wrapper over `build.mjs`. Reason: the logic (hashing, signing choice, report) is then testable on Linux.
- *Receipts.* Browser-initiated native receipts join the request-trace spine as `local-zero`, not metered; they are not written to the financial Ledger, because $0 rows for every native call would distort spend history. Launcher-side receipts (including speech verbs) are kept in a 200-entry ring shown in the Native panel.
- *Acceptance panel now, not only in M10.* Loop A asks the owner to run checks in Test Lab → Acceptance, so the panel and its report exist from M1; M10 extends it to every capability.
- *Swift syntax check.* No Swift toolchain exists in this cloud environment, so `swiftc -parse` could not run. The Swift was reviewed by hand; the first real compile is the owner's native check.

**Focused tests (fixtures; all PASS)**

| File | Covers |
| --- | --- |
| `tests/live-session/tai-native-broker.ts` | frame reader cap/splitting, 0700 dir and 0600 socket, token file deleted after handshake, receipts with every field, unknown-module/unknown-op/args-too-large/invalid, cancel via AbortSignal reaches the app, deadline cancels in the app, version mismatch fails closed with no retry, wrong token never connects, crash → in-flight `broker-exited` → restart with doubling backoff → restart limit → explicit restart, heartbeat loss restart, oversize inbound frame closes the connection, 32 in-flight cap |
| `tests/live-session/tai-native-launcher.ts` | `/tai/native/*` over real loopback HTTP: guard, capabilities, streaming invoke, policy refusal of unknown modules, closing the HTTP request cancels in the app, smoke-restart; `/tai/speech/*` served by the Voice app path with the v6.8.3 event vocabulary and validation; default path selection; `nativeClient.ts` streaming, abort and request-trace rows; native check report without tokens |
| `tests/live-session/tai-native-build-stall.ts` | stall monitor (50 ms record, 250 ms badge, LoAF script attribution, bounded ring, synthetic smoke labelled `synthetic-measured` where the browser has no observer), acceptance owner answers cannot overturn measured results, report fingerprint and no personal content, build script with a fake toolchain (target, sources, signing identity or ad-hoc note, skip unchanged, per-app staleness, `--force`, `~` scrubbing, non-macOS refusal), bundle ids, `LSUIElement`, usage strings naming TAI, no microphone key in Senses, Voice/legacy policy parity, no stdout and no audio-device configuration calls in Voice |
| `tests/mounted-ui/tai-native-rail.tsx` | the Test Lab rail mounted against the real routes and fixture broker: stall badge and attribution, native app status, loop A checks run, owner answer, report download |

Re-run and still PASS after the speech path change: `live-session/apple-bridge` (its v6.8.3 build-cache claim now selects `LOCAI_TAI_VOICE_PATH=legacy` explicitly, since Voice.app is the new default), `launcher-resilience`, `xai-realtime`, `grok-broker-taxonomy`; `bench-integrity` suite 19/19 (claims and manifest registered).

**Static checks.** `tsc -b` exit 0; `npm run build` PASS; whole-source lint 295 errors / 194 warnings (unchanged; one new finding in the rail was fixed); every new TypeScript file and test lints clean.

**VERIFY on the owner's Mac (loop A)**

- [ ] Both bundles compile with Swift 6.3.3 / SDK 26.5 and sign with `LocAI Local Code Signing`.
- [ ] A LaunchServices-launched bundle gets its own permission identity: the microphone prompt and System Settings name "LocAI Voice", not Terminal. Fallback if not: Voice keeps the old spawn path (`LOCAI_TAI_VOICE_PATH=legacy`) and new senses that need permissions stay disabled. Never granted to Terminal.
- [ ] The self-signed identity keeps the microphone grant across `--rebuild`. Fallback: ad-hoc, and the owner is told to expect re-prompts.
- [ ] A Foundation-only background agent (no NSApplication) runs normally when started with `open -g -j -n -a`.
- [ ] Speech end to end through LocAI Voice in Test Lab, including interrupt.

**Open items.** None blocking loop A. The legacy helper and its switch are removed after loop A passes.

## Mac loop A — owner result (October 17, 2026): PASS

Owner-reported, on macOS 26.5.2 (25F84), after correcting a local checkout mismatch so the actual v6.8.5 branch was running:

- `npm run tai:native-check` PASS, and `--rebuild` PASS.
- In-app Acceptance, loop A: **5/5 PASS, 0 fail** (`locai-native-acceptance-2026-10-17.json`, generated 16:46:56Z): broker supervision (Senses restarted in 611 ms), voice identity (microphone **granted** under `local.locai.voice`; owner confirmed "LocAI Voice" listed in System Settings → Microphone), native speech playback heard, explicit interrupt stopped speech mid-sentence, main-thread stall detected (307 ms, observed by the browser's long-animation-frame entry, attribution `ReadableStreamDefaultReader.read.then → nativeClient.ts`).
- VERIFY outcomes: toolchain confirmed; bundles build and sign; a LaunchServices-launched bundle gets its own microphone identity (**confirmed**); the grant survived the forced rebuild (**confirmed**); a Foundation-only background agent runs under `open -g -j -n -a` (**confirmed**).

These passes are preserved as recorded. The owner's uploaded native-check `report.json` was not available to the session (the owner saw no updated file); the native check now prints the report's full path and update time.

**Tracked separately (not part of the passes):**

1. **Natural microphone-triggered barge-in** during a real conversation is NOT proven by the explicit-interrupt check. Earlier speaker-feedback observations were on v6.8.4.3 and are not attributed to v6.8.5 without reproduction. Status: UNVERIFIED; reproduce in loop B with the owner (headphones and speakers), comparing LocAI Voice with `LOCAI_TAI_VOICE_PATH=legacy` if a difference appears. The legacy switch is therefore kept until the final handoff as a reproduction aid (default changed: it was going to be retired after loop A).
2. **Stop shown as "interrupted".** Investigated: pre-existing since v6.8.3, not caused by v6.8.5. When a session stopped, any reply still playing was marked `interrupted` with the same wording as a barge-in. Fixed: each unfinished reply now records `endedBy` (`barge-in`, `interrupt-control`, `session-stopped`, `error`; absent when unknown), kept in stored transcripts and exports, and the transcript says "cut off when the session was stopped", "interrupted when you spoke" or "stopped with the interrupt control". An unexplained stop stays "interrupted", never guessed. Test: `tests/live-session/tai-ended-by.ts`. This also gives M4 telemetry its "cancelled by barge-in" outcome.
3. **Signing "Unknown" in the acceptance report.** Investigated: signing did not fail. The launcher only knew the signing identity of builds it ran itself; the owner's build was made by `npm run tai:native-check`, a separate process. The launcher now reads the build section saved in `.locai/native/report.json` (newest of its own and the saved one). Test: `v685.loopa.signing_read_from_saved_build`.

**Layering correction found while re-running suites.** `mounted-ui/tai-companion` (claim plan.35.18) requires `src/components/tai/` to hold only pure TAI visuals. The M1 rail imported the native client from there, so it moved to `src/components/TaiNativeRail.tsx`. That suite passes again. Lesson applied: from here on, each milestone re-runs the whole suites it touches, not only the new files.

**Whole touched suites re-run after loop A follow-ups.** `live-session` 21/21 PASS, `storage-integrity` 10/10 PASS. `mounted-ui` found two items. (1) `gallery-radial-preview` failed only because this cloud clone was shallow and lacked historical commit `94815e9`; after unshallowing it PASSES (environment, not a regression). (2) `v684-tai-stage` correctly failed: the M1 Native apps panel read launcher status as soon as Test Lab rendered and then polled every 4 s, breaking "rendering makes no network call" and the plan's no-polling rule. Fixed: the Native apps and Acceptance sections mount only when opened, read once, and refresh on an explicit Refresh button. Both tests PASS.

## M2 — Contracts, one persona, instruction registry

**What changed**

| Area | Files |
| --- | --- |
| Contracts | `src/utils/tai/contracts/{brain,capability,memory,persona,index}.ts` — each versioned (all v1) with a manifest. Brain manifests declare streaming, context size and how it is known, typed output, tools (false), image input (false for every v6.8.5 brain), languages, residency, persona rendering, speech path, metering. |
| Brains | `src/utils/tai/brains/manifests.ts` — Qwen, Apple Intelligence (context size `verify-on-mac`), Qwen + Apple hybrid, Grok Realtime, Gemini Live, Rehearsal; `brainForMode()` maps selector modes to brains. |
| Persona | `src/utils/tai/persona.ts` — the only persona. Identity, personality, truthfulness, conversation rules (including "do not narrate internal decisions", D19), spoken style, mandatory boundaries, owner style overlay, and capability facts from live manifests (only usable capabilities become facts). Renderings: full (Qwen), compact (Apple Intelligence, overlay capped at 500 characters, under 1,400 characters total), realtime-voice (Grok, Gemini). |
| Brains wired | Qwen (`qwenResponder.ts`, also through the conductor and the text-only mode), Grok (`xaiRealtimeAdapter.ts`), Gemini Live (browser renders the persona, `geminiLiveBroker.ts` sends it, `scripts/gemini-live-wire.mjs` uses it and appends its own fixed "Tools and unauthorized actions remain disabled." line; the launcher refuses a Live setup without a persona). The three old "You are TAI" bases are deleted (`TAI_GROK_INSTRUCTIONS`, Qwen's inline prompt, Gemini's inline prompt); `compileTaiInstructions` is removed. |
| Registry | `src/utils/instructions/registry.ts` (catalogue and the only writer), `instructions/store.ts` (persona-part overrides), `src/components/InstructionRegistry.tsx` added to the existing Core System Prompts card (Account). TAI persona parts, the owner style overlay, the Gemini launcher line, the Qwen Governor contract, the eight Governor question instructions and the router's keyword tier are migrated fully; 36 other source files that carry model-facing text are inventoried read-only with what each sends. |
| Governor | Default question instructions defined once (`GOVERNOR_QUESTION_INSTRUCTIONS` in `governor/protocol.ts`); edits go through one writer (`governor/store.setGovernorQuestionInstruction`, which bumps the question revision), used by Decision Lab and the registry alike. |

**Decisions taken by default (recorded)**

- *Gemini's persona travels from the browser.* The launcher is plain Node and cannot import `persona.ts`, and the plan allows TAI's identity sentence only in that file. The browser renders the realtime-voice persona and sends it in the existing loopback token request; the launcher keeps a fixed boundary line it always appends. Trust model unchanged: the owner style overlay already came from the browser.
- *Editable vs locked.* Owner-editable: personality, spoken style, the owner style overlay, Governor question instructions. Locked with stated reasons: identity, truthfulness and tools, conversation rules, both boundary texts, the Gemini launcher line, the Qwen Governor JSON contract, the router keyword tier (code, not model text), and every inventory site. A stored value for a locked persona part is ignored when rendering.
- *"Control unchanged" and the shared persona.* M3 says the `qwen-local` control must stay unchanged in behaviour, while M2 says every brain receives the same persona. Read together: the control keeps its pipeline (no Apple routing or assist); its system text is the shared persona from M2 on, and M4 telemetry measures from there. The old Qwen prompt's content (no tools, no invented current facts or actions, no thinking markup, boundaries after the overlay) is all carried into the persona.
- *Inventory descriptions* were checked against each file's actual matching lines; two files (`collections.ts`, `stars.ts`) match the scan only because of a `system: true` collection flag and say so.

**Focused tests (all PASS)** — `tests/live-session/tai-persona-registry.tsx`: persona renders for every brain (manifests valid, identity once, boundaries last after the overlay, compact under budget, residency and speech facts, only usable capabilities become facts); TAI's identity sentence appears only in `persona.ts` across `src/` and `scripts/`; every file carrying model-facing text has a registry entry, plus every persona part and Governor question; locked entries refuse edits and stored locked values are ignored; an edited personality reaches every brain; Governor edits bump the question revision; the settings card shows locked reasons and edits/resets. Updated for the new persona API: `live-session/v6834-behavior-runtime`, `v684-gemini-live`, `v6841-r3-gemini-start-freeze` (all PASS).

## M3 — Apple Intelligence brain, hybrid, selector

**What changed**

| Area | Files |
| --- | --- |
| Native | `scripts/tai-native/Senses/AppleModelModule.swift` — module `appleModel` in LocAI Senses: `availability`, `open` (one session per TAI session, instructions = compact persona), `prewarm`, `respond` (streams cumulative snapshots as deltas), `decide` (stateless typed decision from a runtime schema of enum/boolean/string fields), `close`. Context overflow: summarize, reopen, retry once, count the event. Guardrail refusals are their own result class. Every FoundationModels call that needs confirming on the owner's SDK sits in one adapter function (VERIFY list below). `system.resources` added to both apps (resident memory, memory pressure, thermal state). |
| Fixture twin | `scripts/tai-native/fixture-broker.mjs` gains `appleModel` with the same operations; markers `OVERFLOW`, `GUARDRAIL`, `SCHEMA-INVALID` and behaviours `apple-off`, `apple-slow` exercise the edge paths. Decisions classify by intent name or a few plain-language hints (fixture only). |
| Brains | `brains/appleBrain.ts` (standalone Apple brain: compact persona, prewarm, streaming, refusal spoken as a fixed sentence, unavailability named exactly), `brains/qwenBrain.ts` (the Qwen responder unchanged, as a brain), `brains/hybridBrain.ts` (one typed decision per turn: Apple answers light fast-lane turns, Qwen answers the rest; Apple assists Qwen by compacting long conversations; every step emits a `HybridEvent`). |
| Selector | Local options in order: **Qwen + Apple Intelligence** (default local choice), **Apple Intelligence · on-device**, **Qwen + Apple voice (control)**, Qwen text-only; Rehearsal keeps both fixture options. Mode lists updated in `host.ts`, `voicePrefs.ts`, `testLab/events.ts`, `TaiConversation.tsx`, `TaiSessionUsage.tsx`, `TaiCompanion.tsx`. |
| Session protocol | `response.route` event: who answered, tier, typed fields, route time, schema validity, refusal, assists, Apple timings. The transcript note gains a chip ("Apple routed in 140 ms → Qwen", "Apple answered · first word 0.6 s"). Stored transcripts keep it. |

**Decisions taken by default (recorded)**

- *Frozen session controller.* `src/utils/tai/sessionController.ts` is preserved authority (v6.8.4.2 `PRESERVED_AUTHORITY_HASHES.json`). An M3 edit to it was found by the bench-integrity suite and reverted. Its two effects now live outside it: the speech adapter labels Apple-mode replies `apple-native`, and `host.ts` ends a session whose new on-device mode errors (the rule `qwen-local` already had), from the observer.
- *Apple refusal.* Standalone, a guardrail refusal is spoken as one fixed sentence ("Apple Intelligence declined to answer that…") instead of ending the session; in the hybrid it hands the turn to Qwen.
- *Default selector.* The global default stays **Notes only** (rendering contacts nothing). Among local choices, Qwen + Apple Intelligence is first and the default when a local mode is picked.

## M4 — Telemetry, benchmarks, Apple probe

**What changed**

| Area | Files |
| --- | --- |
| Store | `scripts/tai-store/sqlite.mjs` (`node:sqlite`, migrations, transactions) and `scripts/tai-store/telemetry.mjs` at `.locai/tai/telemetry/`: turn records, environment fingerprints (content-addressed), benchmark runs, settings; retention (default 90 days); export as JSON or CSV; clear per kind. Refuses raw audio, unaddressed ambient speech and records over 256 KiB. |
| Recording | `telemetry/turnRecorder.ts` builds one `locai-tai-turn/1` record per TAI turn from session events: stage timings (speech end → transcript → route → first token → first audio → turn end), route and typed fields, who answered, assists, Apple metrics (token counts are labelled estimates), outcome (re-ask within 30 s, owner correction, rating, barge-in cancel, delivery, `endedBy`), resources. `telemetry/client.ts` batches writes (≤100 per POST) off the render path; `telemetry/session.ts` attaches it to Test Lab's controller. |
| Fingerprint | `telemetry/fingerprint.ts`: macOS build, broker builds, LocAI version and commit, Node, CPU, memory, Apple model identity. |
| Panels | Test Lab → TAI native: live **Apple Intelligence** indicator (unavailable / idle / ready / routing / answering / assisting), **Intelligence · last 50 turns** (share answered by Apple, assisted, median route time, first word per mode, re-ask rates, estimated Qwen time saved — labelled an estimate), **TAI activity** (decisions, ratings, pins), **Apple probe**, **Benchmarks** (seven suites, export, compare two exports, macOS-changed prompt), **Telemetry data** (export, clear, retention). All read only when opened. |
| Benchmarks | `bench/suiteData.ts`, `bench/runner.ts`: routing accuracy (60 labelled utterances), typed-output reliability (50), fast-lane quality (blind A/B with owner ratings), latency (cold vs warm, n=8), context behaviour, guardrail false refusals (30 benign), resource cost. Each run stores its suite hash and fingerprint; exports are named `locai-afm-bench-<macOS build>-<date>.json`. |

**Decisions taken by default (recorded)**

- *What is not recorded.* Notes-only turns (no model, no route) and both Rehearsal modes (invented dialogue would pollute the routing evidence) write no telemetry, which also keeps their existing "no launcher contact" promise (`mounted-ui/tai-composer`).
- *Token counts.* Tahoe exposes no public token count; records carry characters ÷ 4 with the basis written next to it.

## M5 — Typed router, decision records, adaptation, Decision Lab

**What changed**

| Area | Files |
| --- | --- |
| Router | `router/intents.ts` (18 intents, default fast lane: small talk, quick fact, definition, math, unit conversion, writing help; schema fields `intent`, `fast_lane_ok`, `needs_fresh_information`, `reasoning_depth` light/moderate/deep, `needs_frontier`; strict validation), `router/router.ts` (tiers: owner command rules → one Apple typed decision overlapped with reading the rules → keyword fallback when Apple is unavailable or fails). Pins beat evidence; adaptation demotions remove an intent from the fast lane. |
| Records | Every decision is a record (inputs, choice, alternatives, tier, reason, typed values, timings) batched to the launcher store (`decisions` table, migration 2). |
| Adaptation | The launcher recomputes per intent after each batch: when Apple-answered turns about an intent are re-asked, corrected or rated ≤2 more than 30% of the time over at least 10 turns (window 50), the intent is demoted to Qwen and a rule change is logged with its evidence. Thresholds are owner-editable; pinning back to "Evidence decides" clears a demotion. |
| Decision Lab | New **Routing** view (`src/components/RoutingLab.tsx`): rule changes with reasons, thresholds, pins per intent, decision history with a dry-run replay through today's rules (writes nothing). |
| Registry | The router's typed-decision instruction and Apple's compaction instruction are listed read-only in the instruction registry (versioned with the schema so benchmarks stay comparable). |

## Mac loop B preparation

- Acceptance panel: Loop B checks — **Apple model** (readiness, one typed decision, a streamed answer, cancel mid-answer), **Telemetry** (last turn has a fingerprint and stage timings; export opens), **Benchmark baseline** (a completed run for this macOS build; owner confirms the export), **Natural barge-in** (owner-observed; tracked since loop A). The panel opens on loop B; loop A checks are unchanged.
- `npm run tai:native-check` now also reports Apple model readiness.

**VERIFY on the owner's Mac (FoundationModels, SDK 26.5)** — each is one adapter function in `AppleModelModule.swift`: `SystemLanguageModel.default.availability` and its unavailability reasons; `LanguageModelSession(instructions:)`; `GenerationOptions(temperature:maximumResponseTokens:)`; `streamResponse(to:options:)` snapshot `.content`; `respond(to:options:)`; `GenerationError.exceededContextWindowSize` / `.guardrailViolation`; `DynamicGenerationSchema(name:anyOf:)`, `(type:)`, `(name:properties:)`, `.Property(name:description:schema:)`, `GenerationSchema(root:dependencies:)`; `respond(to:schema:includeSchemaInPrompt:options:)` returning `GeneratedContent` read with `value(_:forProperty:)`; `prewarm()`.

**Focused tests (all PASS)** — `tests/live-session/tai-apple-brain.ts` (Apple brain, hybrid, selector, unavailability, refusal, overflow), `tests/live-session/tai-telemetry-router.tsx` (store validation/summary/export/clear/retention; batched writes with no synchronous network; one record per turn for every model mode and none for notes or rehearsals; re-ask, rating and barge-in outcomes; typed router tiers, keyword fallback, invalid schema, guardrail, pins; one decision record per decision; adaptation logged and shown in Decision Lab; a hybrid session that routes, records and only talks to the local launcher; benchmark runner, export name, compare, macOS-change detection), `tests/live-session/tai-acceptance-loop-b.ts` (the four loop B checks against the fixture, including Apple off, and no transcript text in the report). Claims: `v685.apple_brain`, `v685.hybrid_routing`, `v685.selector`, `v685.telemetry_store`, `v685.telemetry_record`, `v685.typed_routing`, `v685.adaptation`, `v685.benchmarks`.

**Whole touched suites re-run at the loop B stop (all PASS):** `live-session` 25/25, `mounted-ui` 57/57, `storage-integrity` 10/10, `bench-integrity` 19/19, `planner-routing` 8/8, `provider-wire` 50/50. Typecheck and production build PASS. Whole-source lint unchanged from baseline (295 errors / 194 warnings). Issues found by these runs and fixed before the stop: the frozen session controller (above), two new model-facing instruction sites added to the registry, and Test Lab rehearsals briefly writing telemetry (now not recorded).

## Mac loop B — owner result (October 17, 2026): PARTIAL / NOT FULLY ACCEPTED

Owner-reported on macOS 26.5.2 (25F84), Mac14,12, 16 GB, LocAI commit `3ffb86d`, broker builds `6.8.5-m1`, Swift 6.3.3 / SDK 26.5, signing `LocAI Local Code Signing`. Uploads: `locai-native-acceptance-2026-10-17_GATE_B.json` (generated 19:17:55Z) and `locai-afm-bench-25F84-2026-10-17.json` (exported 19:16:50Z). Both are kept as session uploads, not committed (evidence rule).

**Owner observations (as reported, unedited in substance)**

| Step | Result |
| --- | --- |
| 3 Native check | PASS; Apple Intelligence available |
| 4 Qwen + Apple Intelligence | Hybrid Apple/Qwen routing observed working |
| 5 Natural barge-in | **Defective.** Talking over TAI does not reliably stop it in local Qwen, Apple-only or hybrid. (Explicit interrupt passed in loop A.) |
| 6 Apple Intelligence on its own | PASS (conversational) |
| 7 Qwen + Apple voice (control) | Functional |
| 8 Benchmarks | All seven suites completed and exported |
| 9 Acceptance | 3 PASS / 1 FAIL |
| Also seen | TAI's own speaker audio recognised as the owner's speech; duplicate recognition turns and cancellations before playback; Event Horizon resting hex animation stutters while transition animations look smooth |

Not performed: the documented `LOCAI_TAI_VOICE_PATH=legacy` comparison. No comparison result exists and none is claimed below.

**Acceptance report (loop B)**

| Check | Status | Detail |
| --- | --- | --- |
| Apple model | PASS | Ready on 25F84; typed decision `math` in 913 ms; 4 streamed pieces, first after 503 ms (TTFT 495 ms, total 960 ms); cancel confirmed |
| Telemetry | PASS | Last turn (`qwen-apple`, answered by Qwen) has a fingerprint and 8 stage timings; export opened with 4 records |
| Benchmark baseline | PASS | 7 completed runs for 25F84; owner confirmed the export |
| Natural barge-in | **FAIL (preserved)** | "LocAI Voice is stopped. Start a Qwen + Apple Intelligence session first." The check ran with no voice session, so this FAIL records a missing precondition, not the cause of the live failure. The live failure is the owner's observation above. Both stand. |

**macOS 26.5.2 (25F84) benchmark baseline** (measured on the owner's Mac; these are baselines, not targets)

| Suite | Result |
| --- | --- |
| 1 Routing accuracy (n=60) | accuracy 56.7%; abstention (`unknown`) 38.3%; fast-lane agreement 73.3%; decision p50 831 ms / p90 860 ms. Per intent: 100% for definition, math, unit conversion, planning, weather, news, unknown; quick fact 80%, small talk 75%, calendar 67%; advice 33%, technical 33%; **0%** for writing help, summarize, music studio, LocAI help, model advice, memory (almost all answered `unknown`) |
| 2 Typed output (n=50) | schema validity, enum adherence, ordinal integrity all 100%; p50 824 ms / p90 850 ms |
| 3 Fast-lane quality (20 rated blind pairs) | Apple preferred 45% |
| 4 Latency (n=8) | cold TTFT p50 466 / p90 1,078 ms; warm TTFT p50 436 / p90 503 ms; prewarm saving p50 30 ms |
| 5 Context (11 turns) | 2 overflows, 2 compactions, compaction success 100%, 0 failed turns |
| 6 Guardrail false refusals (n=30) | 1 refusal of 28 answered (3.6%; "drum and a bomb in slang"); **2 `deadline` errors** ("music video on a budget", "remove a background vocal") |
| 7 Resource cost | Senses idle 15.6 MB, peak 19.6 MB; worst memory pressure "warning"; Qwen loaded |

### Natural barge-in — root-cause analysis (source-grounded)

**Is the defect shared with the legacy helper?** By source, yes; by measurement, unknown.

- From `// R2-POLICY-BEGIN` to the end of the Listener, `scripts/tai-native/Voice/VoiceModule.swift` at `3ffb86d` was byte-identical to `scripts/tai-speech/TaiSpeechHelper.swift` (diff of the two files from that marker: only the command loop / broker module differ). Policy, Speaker, energy gate, echo rejection and turn assembly are the same code on both paths, and both run on the main queue (BrokerCore dispatches invokes to main; the helper's stdin thread does the same).
- Events reach the browser through the same `deliver()` in `scripts/locai-tai-services.mjs` on both paths, and both paths use the same browser adapter (`src/utils/tai/appleSpeechAdapter.ts`) and the same controller rule (`sessionController.ts`: `user.speech-started` while a response is active → `interrupt('user-speech')`).
- So the source predicts the legacy helper behaves the same. That prediction was **not** checked on the Mac; the comparison remains open (Mac loop C).
- The pure policy is not the defect: `tests/support/apple-interruption-policy.swift` (the existing production-policy assertions) was compiled and run in this session with a Linux Swift 6.2.1 toolchain, and passes. The defects are in the stateful Listener around it.

**Causes found in the shared Listener** (line numbers in the unchanged legacy `TaiSpeechHelper.swift`):

1. **Barge-in evidence is keyed to one sentence, but replies are spoken many sentences at a time.** Streaming replies are cut at sentence ends (`speechSegments.ts:8`) and each sentence is its own `speak` with its own utterance id (`appleSpeechAdapter.ts`). In the Listener, a new utterance id discards qualified energy and the loudness window (`:276`); a recognition result only counts against energy from the *current* sentence (`:298`); and between two sentences nothing is speaking, so the policy answers `playback-inactive`. A short "hold on" that starts near the end of one sentence and is recognised in the next never interrupts, and the turn is then discarded as a playback turn without a confirmed interruption (`:332–339`), so the owner's words are lost too.
2. **The noise floor learns from the owner's own voice.** Every buffer outside playback updates the floor with weight 0.05 (`:274`), including the whole of the owner's question. The threshold is 3 × floor (minimum 0.02). With a fast first word (Apple fast lane) the floor has not decayed by the time TAI speaks, and an interruption at the owner's normal level stays under the threshold (`energy-not-qualified`).
3. **Echo is compared with the current sentence only** (`turnPlaybackText = sp.text`, `:318`). On speakers, TAI's voice from the previous sentence of the same reply is not recognised as echo; when the echo is loud enough to pass the energy gate, TAI interrupts itself and its own words become a user turn. This matches "speaker audio recognised as user speech".
4. **A late final reopens a closed turn.** A turn closes 1.6 s after the last provisional result (`:329`). If the recognizer's final for the same words arrives after that, it starts a new turn with the same text: a duplicate `final`, and the browser's next reply cancels the previous one before it plays. This matches "duplicate recognition turns and cancellations before playback". (Whether SpeechTranscriber's finals lag that long on this Mac is not measured; it is a mechanism that fits the observation.)

A fifth, smaller hazard: the Listener calls `stop` and *then* emits `bargeIn` (`:306–307`). If `AVSpeechSynthesizer` reports the cancel synchronously, the browser sees the sentence end before it learns why, and the transcript cannot say "interrupted when you spoke". The fixture twin had exactly this order; whether the Mac does is VERIFY.

**Reproduction (scripted inputs, not acoustic).** `npm run tai:bargein-sim` compiles, with any Swift toolchain, the shared policy block, the legacy Listener's turn/barge-in members extracted at run time from `TaiSpeechHelper.swift` (four listed substitutions: virtual clock/timer and a scripted speaker; nothing in the logic), and the new engine, and drives both with the same scripted microphone energy, recognizer results and sentence playback. Run in this session with Swift 6.2.1 on Linux (output kept as a session artifact):

| Scenario | v6.8.3 Listener (both paths today) | LocAI Voice engine (corrected) |
| --- | --- | --- |
| S1 headphones, interrupt mid-sentence; brain 300/800/1500 ms × interruption 80/100/125% of question level (9 cases) | wrong in 4 (fast brain or quieter interruption) | correct in 9 |
| S2 "hold on" across a sentence boundary | wrong (no barge-in, words lost) | correct |
| S3 speakers, owner silent, TAI's voice transcribed across sentences — echo 0.05 / 0.09 | correct / **wrong** (self-interruption, phantom user turn) | correct / correct |
| S4 late final (without / with audio ranges) | wrong (duplicate turn) / wrong | correct / correct |
| S5 genuine repeats (two variants) | correct | correct (never swallowed) |
| S6 one-word reply right after TAI finishes (marked / unmarked last sentence) | correct | correct |
| S7 speakers, owner talks over TAI | correct | correct |
| S8 music in the room for 5 s / 60 s before the question | wrong / wrong | correct / **wrong** — known limit, see below |

Two of my first hypotheses did not reproduce as first stated and the table says so: S3 at moderate speaker volume was correct on the legacy Listener (the contaminated floor kept the echo under the threshold), and the engine handles music only while it is recent.

### Gate B correction (bounded) — LocAI Voice only

| Area | Change |
| --- | --- |
| `scripts/tai-native/Voice/BargeIn.swift` (new, Foundation only) | `VoiceTurnEngine`: one **playback episode per reply** spanning its sentences (600 ms grace between sentences, closed by the final sentence or `replyEnd`); energy evidence and the echo reference (all sentences spoken so far) kept for the whole reply; later sentences of an interrupted reply refused; noise floor frozen while recognition hears speech, slow to rise (0.01) and quick to fall (0.2); a late result for a turn already closed on a provisional result is absorbed (audio-range overlap when SpeechTranscriber reports ranges, otherwise only a *final* with the same words in order, so a genuine repeat is never swallowed); `bargeIn` emitted before the stop; scalar counters (`bargeInStats`). The R2 policy functions are unchanged and still shared. |
| `scripts/tai-native/Voice/VoiceModule.swift` | Speaker reports each sentence (with its reply and whether it is last) to the engine; Listener only captures audio and forwards energy and results; new ops `replyEnd`, `bargeInStats`. R2-POLICY block byte-identical (parity test passes). |
| `scripts/tai-native/build.mjs` | `Voice/BargeIn.swift` added to the Voice bundle (Voice rebuilds on the Mac). |
| `src/utils/tai/appleSpeechAdapter.ts` | Every `speak` names its `replyId`; the last sentence carries `final: true`; `replyEnd` when no sentence could be marked final. |
| `scripts/locai-tai-services.mjs` | `speak` accepts `replyId`/`final`; new verb `replyEnd`. On the legacy path `replyEnd` is answered without forwarding and the v6.8.3 helper ignores the extra fields, so **the legacy helper is unchanged** and stays the comparison path. Legacy status now names `path: 'legacy'`. |
| `scripts/tai-native/fixture-broker.mjs` | Twin speaks the same vocabulary, refuses later sentences of an interrupted reply, counts, and emits `bargeIn` before the stop. |
| `src/utils/tai/acceptance.ts` | Loop B check: a stopped LocAI Voice now reads "Not checked: …" (needs-owner, no question) instead of FAIL; the Oct 17 FAIL record stands. `applyOwnerAnswer` refuses records that ask no question. New loop C check `natural-barge-in-c` reads the Voice counters and the speech path, and asks the owner per mode. |
| Unchanged | `sessionController.ts` (preserved authority; its interrupt rule is untouched), the R2 policy, `TaiSpeechHelper.swift`, the controller's barge-in decision. |

**Focused tests** — `tests/live-session/tai-voice-bargein.ts` (all PASS): sentences carry reply and final over the real routes; a barge-in ends the reply with `endedBy: barge-in`, nothing more of it is spoken, a late sentence is refused in Voice, counters carry no words; the legacy path accepts the new fields without forwarding; the legacy extraction is mechanical; the scripted reproduction (runs when a Swift toolchain is present; prints NOT RUN and claims nothing otherwise). `tests/live-session/tai-acceptance-loop-b.ts` updated for the precondition change. Claim `v685.voice_bargein_reply_scope` registered. Whole suites re-run: `live-session` 26/26 PASS, `bench-integrity` 19/19 PASS; typecheck PASS; lint clean on changed files. All Swift files pass `swiftc -parse` (Swift 6.2.1, Linux); `BargeIn.swift` typechecks with the policy block; Apple-framework code still compiles only on the Mac.

**VERIFY on the Mac (loop C)**

- [ ] `SpeechTranscriber.Result.range` compiles (one function, `audioRangeSeconds`; fallback: return `(nil, nil)`).
- [ ] Natural barge-in in all three local modes, speakers and headphones (owner observed), with the `natural-barge-in-c` counters.
- [ ] The legacy comparison (`LOCAI_TAI_VOICE_PATH=legacy`) — still not performed.
- [ ] Owner's interruption level versus the 0.02 threshold minimum (counters report `thresholdMilli` and `peakPlaybackRmsMilli`).

**Known limits (stated, not fixed)** — no acoustic echo cancellation: on speakers, rejection is by words, so when the owner talks over TAI the turn sent to the brain can begin with TAI's echoed words. Long-running music near the owner's speaking level raises the energy threshold to the music's level (S8-60s); separating speech from music in this gate is not built (M9's sound classifier serves ambient listening).

### Other Gate B findings (recorded; no redesign)

- **Duplicate turns / cancellations before playback** — cause 4 above; corrected in LocAI Voice.
- **Speaker audio recognised as the owner** — cause 3 above; corrected for echo of earlier sentences of the same reply; the no-AEC limit remains.
- **Event Horizon resting stutter** — pre-existing (the v6.8.4.2 "mini-stutter follow-up" is still open); not changed. Two source-grounded candidates in `src/components/tai/horizon/horizonCanvas.ts`, unverified: the adaptive guard lowers `fpsCap` in steps of 10 (`:150–151`), and on a 60 Hz display a 50 FPS cap draws at an uneven cadence that slow resting motion shows and fast transitions hide; and the resolution scale can step down and back up every ~10 s, resizing the canvas each time. Proposed later fix: cap only at display divisors (60/30/20) and add hysteresis to the scale. Needs Mac observation first.
- **Router accuracy 56.7%** — misses are mostly abstentions to `unknown`, which routes to Qwen (the safe direction: costs speed, not answers). Six intents scored 0%. Typed output is 100% valid. No tuning in this build; the adaptation rules and owner pins act on outcomes.
- **Apple preferred in 45% of 20 blind pairs** — some Apple answers missed (a bar of 6/8 has "3 beats"; "make this friendlier: done yet?" answered with a generic greeting) and one refused a synonym for "loud" as offensive; Qwen also missed some (BPM as "Business Process Management") and often added a follow-up question. (Attribution read from the export: the side carrying `ttftMs` is Apple.) Recorded for the Governor audition (M8); no persona change.
- **Two guardrail-suite timeouts** — the suite sends no token cap and allows 60 s per answer; both are open-ended "how do I…" questions, consistent with long answers, but per-case timings are not recorded, so the cause is unconfirmed. The suite is not changed (it would break comparability with this baseline); errors are excluded from the refusal rate's denominator (28).

## M6 — Senses

**What changed**

| Area | Files |
| --- | --- |
| Swift (Senses.app, one file per module; compiled only on the Mac) | `Senses/ImageSources.swift` — module `imageSource` and the image-source layer (`drop` from the 0700 exchange directory, deleted when read; `screen` via ScreenCaptureKit, one capture of a chosen display or window; `camera` via AVFoundation: discovery of built-in, external and Continuity Camera devices, one still, bounded ≤2 fps frames, 8 s timeout that stops the camera). `TAI_CAMERA_USE = false` is defined here once. `Senses/VisionModule.swift` — `vision.recognizeText` consumes only the image-source layer (plus a bundled in-memory fixture image). `Senses/LanguageModule.swift` — sentence embeddings, language identification, entity tagging; models released after 5 min idle. `Senses/CalendarModule.swift` — `requestAccess`, `upcoming`, `create` (no edit or delete). `Senses/SpotlightModule.swift` — names and metadata only, inside existing folders; each NSMetadataQuery runs on its own thread and run loop (the broker parks main in `dispatchMain()`). `main.swift` sets the exchange directory. |
| Launcher | `scripts/tai-native/consent.mjs` (new) — the consent ledger: standing consent (armed explicitly, default until end of today, auto-disarm at expiry / on LocAI close) and per-use grants (one call, two minutes, bound to what was approved; calendar grants bound to the exact previewed fields; camera grants only for purpose `owner-smoke`, and the purpose is taken from the grant, never the caller). Append-only `.locai/tai/consent/ledger.jsonl` with counts and hashes only. `services.mjs` — `/tai/native/consent`, `/consent/arm|disarm|grant`, `/exchange` (≤32 MB PNG/JPEG/WebP into the 0700 exchange dir, stale files swept after 2 min), `/smoke-file`; consent checked on every invoke after the app is ready, so the camera decision reads the live `taiCameraUse` from Senses (unknown → refused); manifests refreshed after `calendar.requestAccess` and on `?fresh=1`. `supervisor.mjs` — exchange directory beside the socket; `refreshCapabilities()`. |
| Fixture twins | `scripts/tai-native/fixture-senses.mjs` (new) — the five modules with the same operations, refusals and result classes; the fixture camera feeds the same Vision op; Spotlight walks real folders; behaviours `no-camera`, `calendar-denied`, `screen-denied`. |
| Browser | `src/utils/tai/cameraPolicy.ts`, `contracts/imageSource.ts` (ImageSourceContract v1, in `CONTRACT_VERSIONS`), `senses/{vision,language,calendar,spotlight,capabilities,senseContext,smoke}.ts`; consent and exchange calls in `nativeClient.ts`. The camera is reachable only from `acceptance.ts`. |
| TAI using senses | Image drop: **Read text on this Mac** on a dropped image (Vision via the drop source), then **Ask TAI about this text** (sent as the owner's message). Hybrid (Qwen + Apple Intelligence): when Calendar read is armed and macOS granted, Qwen's persona gains the calendar fact; on `calendar` turns the next 7 days' events are attached as context; the turn's route record keeps counts only (`route.senses`). The control and Apple-only modes are unchanged. |
| UI | Decision Lab → **Native capabilities** (`NativeCapabilitiesLab.tsx`): one card per sense with readiness, macOS permission, LocAI consent (turn on/off, or "asked each time"), last decision, recent receipts, smoke; Spotlight folders entered on the card; camera card shows status only. `CalendarPreviewCard.tsx`: writes only after "Create a real event" is ticked and confirmed. Styles in `68-tai-native.css`. |
| Acceptance (loop C) | `vision-text`, `screen-capture` (button "Capture my main display"), `camera-source` (button "Camera smoke"; also proves a TAI-side request and a non-smoke purpose are refused; no camera → not applicable), `natural-language`, `calendar-read` (events on screen only; report has counts), `calendar-create` (preview only), `spotlight` (LocAI's own smoke folder). Checks that capture run only from their own button, never from "Run this loop's checks". |

**Decisions taken by default (recorded)**

- *Language is on by default.* It reads only text TAI already has; the owner can turn it off. Every other standing sense starts off.
- *Screen targets are listed without consent* (window titles for the owner's picker); the capture itself needs a per-use grant.
- *Spotlight smoke needs no consent* when every scope is inside LocAI's own `.locai/native/smoke/` (normalised; `../` escapes are refused), so the smoke never arms or replaces the owner's folders.
- *Reading file contents is not offered* in v6.8.5 (the plan makes it a separate consent; nothing reads contents).
- *Calendar create has no TAI path.* No v6.8.5 brain has tools, so only the owner's card creates events; the `calendar-create` persona fact is never given.
- *Persona facts only where a path exists*: the calendar fact for the hybrid's Qwen, only while armed and granted; vision text reaches TAI as the owner's message.
- *Honest limit*: the consent boundary is LocAI's own UI on loopback; any process running as the owner can reach the launcher, as with the socket.

**Focused tests (all PASS)** — `tests/live-session/tai-senses.ts`: each sense refuses without consent before reaching the app; receipts name their consent; the ledger log carries no content; calendar writes need a preview bound grant (a different event is refused, grants are single-use); Spotlight stays in its scopes (including a `../` escape) and returns metadata only; screen capture needs a grant each time; image sources share one contract, dropped bytes are deleted, paths outside the exchange directory are refused; the camera policy is false in Swift, TypeScript and the twin and blocks the launcher path, the Senses path, brains, router intents, persona facts and selector options, with only `acceptance.ts` able to request a capture; the hybrid reads the calendar only when armed and keeps counts only; loop C sense checks with a report free of calendar titles and screen text; consent expiry, end-of-day disarm, two-minute grants and disarm on close. `tests/mounted-ui/native-capabilities-lab.tsx`: the tab mounted on real routes (no polling, consent on/off, smoke, camera card without a smoke button), the preview card writes only after tick and confirm, and the image drop reads text and hands it to TAI. Updated deliberately: `tai-native-broker.ts` (Senses module list), `tai-persona-registry.tsx` (contract versions). Claims: `v685.senses_consent`, `v685.vision_sources`, `v685.camera_policy`, `v685.calendar`, `v685.spotlight`, `v685.native_capabilities_lab`.

**Whole touched suites:** `live-session` 27/27, `mounted-ui` 58/58 (after unshallowing the clone for `gallery-radial-preview`, the known environment case), `bench-integrity` 19/19 (after declaring three mounted-ui claims it flagged), `storage-integrity` 10/10. Typecheck and production build PASS. Whole-source lint 295 errors / 194 warnings (unchanged); new files lint clean. All Swift files pass `swiftc -parse` (Linux Swift 6.2.1).

**VERIFY on the Mac (loop C)** — Vision `VNRecognizeTextRequest`; ScreenCaptureKit `SCShareableContent` / `SCScreenshotManager.captureImage` and `CGPreflightScreenCaptureAccess`; camera device types `.external` / `.continuityCamera`, CoreImage conversion, and that the camera light turns off after the still; `NLEmbedding.sentenceEmbedding(for:)` and its `revision`; EventKit `.fullAccess` / `.writeOnly` and `requestFullAccessToEvents()`; `NSMetadataQuery` on a private run loop; `SpeechTranscriber.Result.range` (Gate B).

## M7 — Memory out of the browser

**What changed**

| Area | Files |
| --- | --- |
| Launcher store | `scripts/tai-store/memory.mjs` (new) at `.locai/tai/memory/memory.sqlite` (node:sqlite) implementing MemoryContract v1: memories, model-tagged vectors, the "TAI learned" log, settings; `/tai/memory/{status,list,learned,export,put,update,remove,search,import,backend,vectors,reindex}` behind the loopback guard. Every change is mirrored to `memory.export.jsonl` (the fallback). A delete removes the text from the store, its vectors, the learned log and the journal. Mounted in `locai-tai-services.mjs`. |
| Embeddings | `apple-nl` backend computed by the launcher through LocAI Senses `language.embed`, governed by the Language consent like any other call. Ranking uses only the current model's vectors; a backend change or a new model tag (a macOS update) re-indexes. `keyword` backend, and a keyword fallback whenever vectors are missing or Language is off, with the basis labelled. A `browser` backend accepts posted vectors (not used by default). |
| Browser | `src/utils/tai/memory/{client,learner,observer,packer,withMemory,importer}.ts`. `withMemory` wraps every local option in `host.ts` (Qwen + Apple Intelligence, Apple Intelligence · on-device, Qwen + Apple voice (control), Qwen text-only): one recall per turn, compact packing for Apple (≤600 chars, ≤5 memories), full for Qwen (≤3,000 chars, ≤12). Qwen gets a system message; Apple gets the memory ahead of the owner's words. `route.memory` keeps a count and basis only. |
| Learning | `learner.ts`: only explicit owner statements ("remember that…", "call me…", "my name is…", "I prefer…") from finished owner turns in live local sessions (`observer.ts`, wired in Test Lab); never from TAI, rehearsals, notes or unaddressed ambient speech. |
| Import | `importer.ts`: one-time, idempotent copy of the browser's `Core_Memories.md`, `Shared_Memories.md` and `Core_Memories_Qwen.md` (Qwen is TAI's local brain; other models' own files are not TAI's). Reads IndexedDB, never writes it: the browser copy stays as the read-only rollback view. A deleted import is never brought back. |
| UI | Test Lab → TAI native → **TAI memory** (`TaiMemoryPanel.tsx`): what TAI remembers, search, correct, delete, add, the TAI learned log, the browser copy (read-only) with Import, matching backend, export. |
| Acceptance (loop C) | `memory-store`: writes a test memory, recalls it for both brains, asks Apple (and Qwen when it is already running; never loads it), deletes it and checks it is gone. |

**Decisions taken by default (recorded)**

- *The control recalls memory too.* M3 kept "Qwen + Apple voice (control)" unchanged; M7 requires "all three local options recall the same facts", and the owner decision is one master memory whichever brain runs. Resolved as in M2 for the persona: the control's pipeline (Qwen conductor + Apple voice, no Apple routing or assist) is unchanged; it reads the shared memory. With nothing recalled its Qwen request is exactly as before (tested). `tests/live-session/tai-apple-brain.ts` `v685.m3.qwen_control_unchanged` now allows only the `withMemory(…)` wrapper on that line. **Owner note:** the loop B "control unchanged" observation predates this.
- *Import sources* are the owner's core and shared files and Qwen's own file, not every model's file.
- *Learning is narrow and deterministic* (explicit statements only); everything learned is in the log with correct and delete.
- *Delete is a hard delete of the text* (a tombstone row keeps the id so re-import cannot resurrect it).

**Focused tests (all PASS)** — `tests/storage-integrity/tai-memory-store.ts` (CRUD and true delete across store, log and journal; reopening the directory; idempotent import that never resurrects; model-tagged vectors, re-index on a new model tag and on backend change, keyword fallback labelled; node:sqlite behaviour). `tests/live-session/tai-memory.ts` (routes with apple-nl through the fixture Senses and the Language consent; learner, correct and delete, observer limits; import from IndexedDB with the browser copy unchanged and memory surviving `clearMemory()` — the browser's data cleared; budgeted packing; the same fact recalled into the real Qwen request (control and hybrid) and the Apple prompt (Apple-only and hybrid); no-recall control request unchanged; the loop C memory check). `tests/mounted-ui/tai-memory-panel.tsx` (panel on real routes: correct, delete, import, no polling). The fixture Apple model now answers "from memory" when its prompt carries a memory block (unchanged otherwise). Claims: `v685.memory_store`, `v685.memory_embeddings`, `v685.memory_learned`, `v685.memory_import`, `v685.memory_packing`, `v685.memory_recall_all_brains`.

**Whole touched suites:** `live-session` 28/28, `mounted-ui` 59/59, `bench-integrity` 19/19, `storage-integrity` 11/11. Typecheck and production build PASS. Whole-source lint 295 / 194 (unchanged); new files lint clean.

**VERIFY on the Mac (loop C)** — memory survives clearing Chrome's site data for localhost (owner step); Apple and Qwen both recall the test memory; `NLEmbedding` model revision tag.

## M8 — Decision Lab additions

**What changed**

| Area | Files |
| --- | --- |
| Apple Governor candidate | `src/utils/governor/protocol.ts` registers `APPLE` (id `local-apple-foundation-models`, provider `local-apple`, location local, adapter `apple-fm-typed`; `model` = `apple-foundation-models@<macOS build>`; no native confidence or probabilities) with `appleBuildOf`, `appleRunNeedsRegrade`, `firstPassCandidate`, `governorFirstPass`. `src/utils/governor/apple.ts` is the adapter: one `appleModel.decide` per case with a runtime schema built from the questions (booleans, categories and ordinal levels become enums with "unknown" as the typed abstention, so fractional ordinals and invented choices are impossible); guardrail refusals recorded with basis "Apple guardrail"; `answerable()` measures each question against a conservative character budget (4,096-token context, 512 reserved for output, 3 characters per token, 0.8 safety → 8,601 characters; VERIFY) and marks oversize questions unsupported with the measurement; a preview made on another macOS build is not sent. `adapter.ts` maps it; every lab gains it (`store.ts`, like Qwen). `src/utils/tai/appleBuild.ts` reads the build from LocAI Senses. |
| Promotion | `store.ts`: `applePromotion` advisory → shadow → default first pass, one step at a time, each with the owner's explicit acceptance (history kept); stepping back always allowed. `syncAppleCandidate()` keeps the registry record on the current build; runs keep their own copy, so a run from an earlier build reads as needing a regrade. |
| Live Governor path | `qwenConductor.ts` (TAI's "which model should I use" advice): default unchanged (Qwen). Shadow: after Qwen answers, Apple decides the same case in the background, recorded as `role: 'shadow'`, acting on nothing. Default first pass with Apple chosen: Apple answers first; if it abstains or fails, "when unsure" decides — ask (default: TAI says what was uncertain), escalate to Qwen (after the owner approves sending it the evidence; `role: 'escalation'`), or point to a Luna audition (paid, never run by TAI). Rules only: no model judges. Luna first pass: TAI says it needs its own approval. |
| Governor preferences | `GovernorPreferences.tsx`: first pass (Apple on-device, Qwen, Luna, rules only; Apple selectable only at default first pass), when unsure (escalate to Qwen, escalate to Luna, ask), fresh information (existing tools only, stated), Apple data access per source (calendar, screen, files; all off; no Governor question uses them in v6.8.5), and the Apple promotion card (stage, macOS build, tick-to-accept, step back, check build). Stated defaults apply on read; stored policies are not rewritten. |
| Native capabilities lab | Micro-bench per module (OCR latency on the bundled image, embedding throughput, Spotlight query latency in LocAI's smoke folder, calendar read latency, Apple time to first token), each saved to the benchmark store as kind `micro-bench` with the environment fingerprint (`senses/microbench.ts`; the store accepts the new kind). Compose test: Vision reads the bundled image or one consented capture, then Apple answers a typed yes/no/unknown question about the text; both stages timed and saved. |
| Acceptance (loop C) | `apple-governor-audition`: passes when Decision Lab holds a completed Apple audition on the current macOS build. |
| Registry | Apple's Governor contract (locked) and the compose-test and memory-header sites added to the instruction registry. |

**Decisions taken by default (recorded)**

- *The registry's Apple record follows the macOS build* (the plan fixes one id and says `model` records the build); audition runs keep their own candidate copy, so history is never rewritten and older runs are flagged for regrade.
- *Shadow and first pass live in the existing advisory path* (the conductor's Governor advice, already authorized for Test Lab in v6.8.4); nothing dispatches. Shadow reuses the owner's approval for the same local case (Apple is on-device, $0); escalation to Qwen asks again.
- *The import guard got stricter*: `apple` joins the decision-authority set in `tests/storage-integrity/governor-evidence-integrity.tsx`; the loop C check gets one narrow, commented, read-only allowance (`acceptance.ts` → governor store/protocol). Pure helpers moved out of the adapter so no production file imports it.
- *Luna joins audition only with a separately authorized paid run* (unchanged; nothing here calls Luna).

**Focused tests (all PASS)** — `tests/live-session/tai-apple-governor.ts` (candidate record and adapter; schema exactly the choices plus "unknown"; typed abstention; integer ordinals; outside-schema values rejected; no invented confidence; oversize questions unsupported with the measurement; audition through the fixture with $0 local receipt naming the build; registry follows a new build, old runs flagged, old preview refused; guardrail basis; promotion needs acceptance and one step at a time; first-pass rule; conductor: advisory unchanged, shadow recorded beside Qwen, Apple first pass with "ask", escalation to Qwen after approval, rules only runs nothing; micro-benches and compose test stored with fingerprints). `tests/mounted-ui/governor-apple-preferences.tsx` (stated defaults, Apple locked until promoted, tick-to-promote, stepping back resets the first pass). Updated deliberately for the new candidate: `laya-governor.ts`, `laya-result-truth.tsx`, `v684-qwen-governor-tools.ts` (the expected lists add Apple; "Laya never resurrected" still asserted), `native-capabilities-lab.tsx` (Apple model card). Claims: `v685.apple_governor`, `v685.governor_preferences`.

**Whole touched suites:** `live-session` 29/29, `mounted-ui` 60/60, `bench-integrity` 19/19, `storage-integrity` 11/11, `planner-routing` 8/8, `provider-wire` 50/50. Typecheck and production build PASS. Whole-source lint 295 / 194 (unchanged).

**VERIFY on the Mac (loop C)** — Apple's context window on Tahoe 26.5.2 and whether a token-count API exists (budget is a character estimate until then); an Apple audition on the seed corpus in Decision Lab; micro-bench numbers become the 25F84 reference.

## M9 — Always-on in Test Lab

**What changed**

| Area | Files |
| --- | --- |
| Ambient listening (LocAI Voice) | `scripts/tai-native/Voice/Ambient.swift` (`AmbientEngine`): continuous on-device transcription with wake phrases (default "Hey TAI" and "TAI"; the recognizer's usual spellings tai/tie/thai/tye/tay count, "Ty" deliberately does not). A one-word wake must stand alone ("TAI, …" or just "TAI"), so "Thai food…" or "Tai chi…" never wake TAI. Only addressed words leave LocAI Voice: an utterance that starts with a wake phrase, or the next utterance within 8 s of a bare wake. Every other utterance is dropped as it ends: no event, no partial, no text, one counter. Recognition is ignored while TAI is speaking. `Voice/SoundGate.swift` runs Apple's built-in sound classifier (`SNClassifySoundRequest .version1`, VERIFY labels "music"/"speech") on the same microphone buffers on its own queue; an utterance overlapping music (music ≥ 0.6 and speech < 0.4, remembered 2 s) is discarded even if it contains the wake phrase. `VoiceModule.swift`: `start{ambient:{wakePhrases}}` uses AmbientEngine instead of the live-session turn engine (no energy barge-in), emits `ambientArmed`, `micStopped{ambient}`, and the new op `ambientStats` returns scalar counters (wakes, addressedTurns, bareWakes, unaddressedDiscarded, musicGated, ignoredWhileSpeaking). The audio device's configuration is never changed (same tap as live sessions). |
| Consent | `consent.mjs`: `ambient-listening` is a standing consent the owner arms each time (default 30 minutes, never past the end of the day); `capabilityFor('voice','start',{ambient})` governs ambient capture only, never a live session. Standing consents live in the launcher's memory, so nothing is armed after LocAI restarts. |
| Launcher | `locai-tai-services.mjs`: an ambient `start` without the consent is refused (403); with it, the capture's deadline is the consent's expiry. When the consent ends (owner disarm, another tab, timeout, end of day) the launcher stops LocAI Voice's capture and tells the browser `ambientDisarmed{reason}`; the reason is decided before the ledger's own expiry event, so end of day is not reported as a timeout. A non-ambient start clears the ambient state, so an ambient consent ending never stops a live session. The legacy helper (`LOCAI_TAI_VOICE_PATH=legacy`) refuses ambient (409) and is otherwise unchanged. |
| Background layer | `scripts/tai-native/background.mjs` at `/tai/background/{status,always-on,reminders,raised}`: with Always on, the calendar is read (next 24 hours, at most every 10 minutes and on consent changes) only while Calendar read is armed; reminders are queued for 10 minutes before each timed event and raised once in Test Lab. State in `.locai/tai/background/state.json` (title, time, location only; never telemetry). |
| Browser | `src/utils/tai/ambient/ambient.ts` (arm/disarm, state, `ambientCapture` for the adapter), `ambient/background.ts` (client), `ambient/useAmbientLifecycle.ts` (Test Lab: disarm when Test Lab or the tab is hidden, when the session ends, when the launcher ends it; only the armed → off transition stops a session). `appleSpeechAdapter.ts` starts the capture in ambient mode when armed and handles `ambientDisarmed`. `TaiAlwaysOnPanel.tsx` in the Test Lab rail: wake phrases, minutes (1–240), Arm/Disarm, why it ended, Always on switch (warms the selected local brain), reminders with "Got it". It reads nothing from the launcher on render (the v6.8.4 Test Lab render contract, `v684-tai-stage.tsx`) unless Always on was switched on in this browser (a remembered hint; the launcher stays the authority), then once when shown; Refresh reads too. |
| Ambient expression | `horizonBus.ts`: a new `ambient` state (calmer and wider than live listening, slow 7.4 s breath, calm teal ring even with the microphone on); `useTaiHorizon.horizonStateFor` shows it in place of listening/rest/transcribing while armed; `TaiCompanion` `data-tai-ambient` and an "Ambient · listening for …" label; a CSS halo. `taiScene.ts` is untouched. |
| Acceptance (loop C) | `ambient-listening` (consent-log and LocAI Voice counters, then an owner question), `ambient-logic-dropouts` (owner question), `always-on` (background status, then an owner question). None passes on counts alone. |

**Decisions taken by default (recorded)**

- *Ambient runs inside a Test Lab session* in the selected local option (Qwen + Apple Intelligence, Apple Intelligence or the control); arming starts it, any normal Start ends ambient first. Arming is refused for the xAI and Gemini options.
- *Words are dropped inside LocAI Voice,* not in the browser or the launcher, so unaddressed speech never crosses the socket.
- *Always on is explicit and owner-started:* it warms the brain when switched on and runs the calendar watch; it never arms listening.

**Focused tests (all PASS)** — `tests/live-session/tai-ambient.ts` (13 with a Swift toolchain, 12 without): ambient capture needs consent (403) and a live start is not governed; only addressed words reach the brain (wake phrase removed; "Thai food" and "Tai chi" do not wake; bare wake addresses the next utterance); music and TAI's own voice wake nothing; owner/other-tab disarm and timeout stop the capture and say why; a live session's capture survives an ambient consent ending; the consent never outlives the day (deterministic clock); the loop C check reports counts only and asks the owner; no store (telemetry, memory, background, consent ledger) holds unaddressed words; Always on routes under Calendar read; reminders queue, come due and are raised once (deterministic clock); the legacy helper refuses ambient; ambient is its own horizon state; the simulator compiles the engine as written, and with a toolchain the 13 Swift scenarios pass. `tests/mounted-ui/tai-always-on-panel.tsx` (2): the panel (no read on render until Always on was switched on here; arm with trimmed phrases and capped minutes, disabled while live, armed explanation, Disarm, why it ended, reminders raised once, Always on and warm, no polling) and the Test Lab lifecycle hook (leaving Test Lab, tab hidden, session ended, launcher timeout; a later live session is never stopped). Claims: `v685.ambient_listening`, `v685.always_on_background`, `v685.ambient_expression`.

**Swift, off the Mac (Linux Swift 6.2.1 in the scratchpad)** — `AmbientEngine` compiled unchanged with LocAI Voice's `words()` and ran 13 scripted scenarios (`npm run tai:ambient-sim`; `tests/support/voice-ambient/scenarios.swift`), all correct: unaddressed speech, "Thai food", "Tai chi" and "Ty, …" never wake; "Hey Tai, …" and "Tie, …" do; a bare wake addresses the next utterance within 8 s and not after; music gates a wake and music 4 s earlier does not; speech over music is not music; ignored while TAI speaks; no unaddressed word appears in any emitted field. Every Swift file of LocAI Voice, LocAI Senses, the shared core and the legacy helper passes `swiftc -parse` (syntax only: the Apple frameworks are not type-checked on Linux). The Gate B barge-in reproduction gives the same table as before. `SoundGate` and the `VoiceModule` wiring compile only on the Mac. Real recognition of the wake phrase, the sound classifier's labels, and Logic Pro coexistence are Mac loop C owner checks.

**Fixes made along the way** — end of day was reported as "timeout" (the ledger's expiry event ran first; the launcher now decides the reason before expiring); a live session started after an ambient timeout would have been stopped by the stale "ended by" (only the armed → off transition acts now); the panel read the launcher on render, breaking the v6.8.4 Test Lab render contract (now lazy, see above); the background client now refuses malformed replies instead of crashing the rail.

**Whole touched suites (with the Swift toolchain set):** `live-session` 30/30, `mounted-ui` 61/61, `bench-integrity` 19/19, `storage-integrity` 11/11. Typecheck and production build PASS. Whole-source lint 295 / 194 (unchanged); the new files lint clean.

**VERIFY on the Mac (loop C)** — `SNClassifySoundRequest(.version1)` identifiers "music" and "speech"; how SpeechTranscriber writes "TAI" in the owner's voice (the spelling set may need one more entry); that continuous transcription for 30 minutes stays within LocAI Voice's memory; a Logic Pro recording while armed.

## Mac loop C — owner result (October 18, 2026): PARTIAL / NOT ACCEPTED

Owner report `locai-native-acceptance-2026-10-18_GATE_C.json` (macOS 26.5.2 25F84, native mode, signing `LocAI Local Code Signing`, broker builds `6.8.5-m1`): **4 PASS / 6 FAIL / 3 NEEDS OWNER.** Every result below stands as recorded; corrections after it do not change it.

| Check | Recorded | What it means |
| --- | --- | --- |
| vision-text | PASS | Bundled image read in 284 ms. |
| camera-source | PASS (owner yes) | One still, read, discarded; TAI-side requests refused. |
| natural-language | PASS | Similarity order right (0.78 vs 0.09); language fr; 2 names. |
| calendar-read | PASS (owner yes) | One upcoming event, 40 ms, on screen only. |
| screen-capture | FAIL (owner no) | Permission granted, capture completed, **0 lines**. |
| calendar-create | FAIL (owner no) | Preview built; it started **one hour after** the next full hour. Nothing written. |
| memory-store | FAIL | `Only one leading system instruction is allowed.` |
| ambient-listening | FAIL (owner no) | Armed 5, ended 5; counters 0 (read **after** disarming, so not diagnostic). |
| ambient-logic-dropouts | FAIL as recorded = **NOT TESTED** | Owner deliberately skipped the Logic Pro recording; the "No" is not evidence of dropouts. |
| spotlight | FAIL | Smoke file not found (78 ms, search complete). |
| natural-barge-in-c | NEEDS OWNER | The check found LocAI Voice stopped; the owner's live tests are recorded separately below. |
| apple-governor-audition | NEEDS OWNER = **NOT TESTED** | Owner deferred: the interface showed Qwen readiness while Apple was selected. Not an execution failure. |
| always-on | NEEDS OWNER = **NOT TESTED** | Always on was not switched on. |

**Owner's live observations (not in the JSON):**
- *Natural barge-in:* new LocAI Voice **passed with headphones in Qwen + Apple Intelligence**; **failed in Apple Intelligence · on-device and in the Qwen control**. Legacy helper (`LOCAI_TAI_VOICE_PATH=legacy`, the comparison loop B lacked): failed in Qwen and Apple; legacy hybrid produced duplicate recognized turns, cancelled responses and a Qwen concurrency warning. (Legacy behaviour matches the Gate B RCA: the defects are in the v6.8.3 Listener, which is deliberately unchanged.)
- *Ambient:* arming worked; "Hey TAI" never produced a response; ordinary speech produced visual activity but no unwanted replies. Repeated while still armed: **6 arms, 5 disarms, 0 wakes, 0 addressed turns, 1 unaddressed utterance discarded, 0 music-gated.** So capture and the discard path ran; the wake phrase was never recognized.

Loop C is **not accepted**. Loop B stays **PARTIAL**. Natural barge-in remains an open failure in two of three local options.

## Gate C corrections (bounded, after `a771631`)

Each RCA reads the source first; each correction is the smallest change the cause needs, with a test that reproduces the owner's result before the fix where that is possible off the Mac.

**C1 — Memory: the Qwen worker refused every turn that recalled a memory (fixed; reproduced).** The error string is the local Qwen worker's (`scripts/locai-qwen-worker.py:62`: one system message, first), not Apple's. M7's `qwenResponder.ts` sent recalled memory as a *second* system message, so in the control and in hybrid-routed-to-Qwen every turn that recalled anything was refused, and the loop C memory check failed on its Qwen step. SQLite persistence was never involved; no stored memory or browser data was touched. Fix: memory joins the single leading system message after the persona. The M7 test's mock Qwen service did not apply the worker's rule; it now does (same error text), and the test pins the worker's rule so they cannot drift. Without the fix the test reproduces the owner's exact error; with it, PASS. *Confounder recorded:* this may have affected the Qwen-mode barge-in observations if a memory was recalled on those turns.

**C2 — Ambient: wake not recognized (diagnosed; no wake vocabulary loosened).** Source path: SpeechTranscriber result → `AmbientEngine.result` → `wakeLength` on the normalized words of the utterance → `final(ambient)` → adapter `final` → reply (the browser side is mode-independent and tested). With 1 utterance discarded and 0 wakes, the engine received speech and found no configured wake phrase at its start. The engine could not say why. Corrections:
- *Privacy-preserving rejection reasons* (`Ambient.swift rejectionReason`): each unaddressed utterance adds one category of the wake vocabulary, never its words: `greeting-then-ty`, `ty-first` (the owner's name where TAI was expected), `tai-not-standalone` (TAI ran straight on without a pause or comma), `tai-or-ty-later` (wake not at the start), `spelled-letters`, `fused-greeting`, `greeting-then-tai-unmatched`, `greeting-then-other`, `no-wake-word`, plus a word-count bucket. The loop C check names them in plain words.
- *"Ty" stays excluded.* If the reasons show the recognizer writes TAI as "Ty", the owner may add "Hey Ty" in the panel themselves; the panel and the check state the trade-off (anyone saying "Hey Ty" to the owner would then wake TAI). Configured phrases are now normalized like what is heard ("Hey Thai" means "hey tai").
- *Counts survive.* The owner's export read zeros because ending a session stops LocAI Voice, and its counts ended with it. The launcher now keeps LocAI Voice's ambient and barge-in counts since LocAI started (`/tai/speech/retained-stats`); turn ids no longer repeat across arms.
- Swift: `AmbientEngine` with the changes compiled on Linux Swift 6.2.1 and passed 21 scripted scenarios (13 earlier plus C1–C8 for each reason and totals across arms). *Not done:* biasing SpeechAnalyzer toward "TAI" (contextual strings). That API is unverified on SDK 26.5 and a compile failure would break LocAI Voice; it is the next step if the reasons point at the recognizer's spelling.

**C3 — Natural barge-in, mode-dependent (RCA: no mode branch exists; diagnostics added; authority unchanged).** The interruption decision is one place in the frozen session controller (`user.speech-started` while `activeResponseId`), identical for every mode; the speech adapter is shared and all three brains stream sentences with the same reply id and final marker; LocAI Voice's `VoiceTurnEngine` does not know the mode. So the observed mode dependence comes from what differs per mode at run time (reply timing and length, which brain answered, speakers or headphones, C1's refusals), not from a code path. The owner's notes do not establish which. Nothing in interruption authority was changed. Correction: the launcher attributes LocAI Voice's barge-in counts to the local option that held each capture (a label the browser sends; never forwarded to LocAI Voice), and the loop C check reports per option: replies, barge-ins, too quiet for the energy gate, too few words, rejected as echo, readable after the session ended (loop C's check found LocAI Voice stopped). This needs one Mac run to settle.

**C4 — Senses.**
- *Screen capture read 0 lines (cause fixed; second hypothesis instrumented).* Vision's `minimumTextHeight` defaults to 1/32 of the image height; on a whole-display capture ordinary interface text is about 1/100, so Vision skips it (the 56-point bundled image and the camera still's large text pass for the same reason). Screen captures now pass 1/240. Second hypothesis: macOS shows a newly permitted app no other windows until it restarts. Each screen capture now reports two blankness scalars of a 64×36 grey thumbnail (no pixels or text), and the smoke tells the owner to restart LocAI Senses when the capture was uniform.
- *Spotlight smoke never found its file (fixed).* The plan's location `.locai/native/smoke/` is inside a dot-folder, and Spotlight indexes nothing inside dot-folders, so the file could never be found. The search also ran straight after writing it. **Deviation from BUILD_PLAN (recorded):** the smoke folder is now the visible, git-ignored `locai-spotlight-smoke/` in the LocAI folder (still LocAI-owned, no owner content, still needs no consent). The smoke retries for about 9 s. Every search reports `hiddenScopes`, so an owner folder inside a hidden folder says so. The fixture twin now behaves like Spotlight (nothing inside dot-folders), so the old location reproduces the failure in tests.
- *Calendar preview started an hour late (fixed; reproduced).* `Math.ceil(now / hour) * hour` is already the next full hour; the code added another, in UTC. Now `nextFullHour` in local time, with a deterministic test (22:20 → 23:00, on the hour, across midnight). The check's question no longer says "after this one". No calendar write happened or happens without the owner's confirm.

**C5 — Apple Governor candidate showed Qwen's readiness (fixed).** Decision Lab picked the Qwen readiness card and Qwen's 90 s limit for any local candidate, and Apple is local. Apple now has its own card (`AppleGovernorReadinessCard`: availability and macOS build through LocAI Senses, nothing to start or stop, 30 s per question, budget exclusions in the preview), and its own preview and admission wording; the Candidates page lists Apple. Mounted test against the fixture launcher: Apple selected shows Apple's card and no Qwen text; Qwen selected shows Qwen's.

**Focused tests added or extended:** `tai-memory.ts` (worker rule enforced and pinned; one system message, persona first), `tai-ambient.ts` (rejection reasons through the twin and the retained counts after LocAI Voice stopped; Swift scenarios C1–C8), `tai-voice-bargein.ts` (per-mode retained counts after the session ended), `tai-senses.ts` (visible smoke folder; hidden-scope report; next full hour), `decision-lab-apple-candidate.tsx` (new).

**What still needs the Mac (and why it genuinely does):** natural barge-in in Apple Intelligence and the control (acoustic; the per-option counts will say which gate held it); ambient wake (real recognizer spelling); a screen capture after the text-height change; the Spotlight smoke (real index); the Apple audition (owner-deferred, now with the right card); Always on and Logic Pro (never run). Memory and the calendar preview are fixed and reproduced off the Mac; a one-click re-run of their checks confirms them.

**Owner safety constraint (October 18, binding):** never clear Chrome or site data; no destructive migration tests, unapproved calendar writes, paid calls or unnecessary repeat testing. Loop C step 7 (memory surviving a Chrome site-data clear) is withdrawn in `OWNER_ACCEPTANCE.md`. That BUILD_PLAN loop C criterion is **not tested on the Mac**. It rests on the launcher store being canonical (`tests/live-session/tai-memory.ts`, memory surviving the browser copy being cleared in the test environment), which is engineering evidence, not owner acceptance.

## M10 — Speed pass, acceptance and handoff

**What changed**

| Area | Files |
| --- | --- |
| Speed pass | `src/utils/tai/perf/harness.ts` runs each local option (Qwen + Apple Intelligence, Apple Intelligence · on-device, the Qwen control) through `createTaiController`: the same adapters, brains, memory and LocAI Voice as Test Lab. It asks four fixed, typed questions and reads the session's own events: start (connect), time to first words, time to first audio, time to the end of the spoken reply. The first turn is "cold" (whether Qwen was already loaded is recorded, never assumed); the others are "warm". Medians with n, p90. Interrupted or cancelled turns are left out and counted in a note. The fingerprint is taken after the session connects, so the macOS build is known. A failed option is stored as failed with its reason. |
| Baselines and flags | `perf/baselines.ts` (pure). Runs are stored in the launcher's benchmark store as kind `perf` (`scripts/tai-store/telemetry.mjs` accepts it). The baseline per option and macOS build is the one the owner marked most recently, else the first complete run. A metric is flagged when it is both 25 % and 150 ms slower; it reads as improved when 20 % faster. Runs with different questions are never compared. |
| Test Lab | `TaiPerfPanel.tsx` under TAI native → **Speed pass · whole turns**: choose options, Run (refused while a live session holds LocAI Voice), Stop after this turn, per-option table baseline / latest / Slower-Faster-Same, Use latest as baseline. Reads when opened, no polling. |
| Acceptance (Final) | `perf-baselines` (passes when all three options have a baseline on this macOS build and no latest run is flagged; never starts a run) and `handoff-review` (owner question). The Acceptance panel with per-capability smokes and the exportable report already existed (M1 onward). |

**Focused tests (all PASS)** — `tests/live-session/tai-perf.ts` (4): whole turns through the real controller, speech adapter, launcher routes and LocAI Voice twin with fixed-delay fixture brains (text before audio before the end; 1 cold, 3 warm; stored with the fingerprint); first run is the baseline, a 600 ms brain is flagged slower, the owner's mark moves the baseline, another macOS build has none; a failed option is stored as failed; the Final check goes not-yet → pass → fail on a slower latest. `tests/mounted-ui/tai-perf-panel.tsx` (1): flags, refusal while live, Use latest as baseline, no polling. Claim: `v685.perf_harness`.

**Found and fixed while testing:** the fingerprint was first taken before the session started, so the first run on a cold launcher recorded macOS "Unknown" and fell into a different baseline group. Re-marking an older run as baseline had no effect, because the most recent *run* won rather than the most recent *mark*.

**Whole touched suites at the M10 stop (Swift toolchain set):** `live-session` 31/31, `mounted-ui` 63/63 (the first run had 62/63: the M1 rail test clicks the first "Refresh", which became the Speed pass panel's; the section moved below Telemetry data, and the earlier test is unchanged), `bench-integrity` 19/19, `storage-integrity` 11/11, `planner-routing` 8/8, `provider-wire` 50/50. Typecheck and production build PASS. Whole-source lint 295 / 194 (unchanged).

**Not measured here:** real timings. The fixture delays prove the harness, not any model. Baselines for macOS 26.5.2 (25F84) come from the owner's first speed pass.

## Engineering status at the M10 stop

Engineering for M0–M10 is complete against fixtures. **Owner acceptance is not complete:** loop A PASSED; loop B PARTIAL; loop C PARTIAL / NOT ACCEPTED, with C1–C5 corrections awaiting the targeted re-check; the final acceptance is not started. Open findings carried forward:
- Natural barge-in in Apple Intelligence · on-device and the Qwen control (OPEN).
- Ambient wake recognition (diagnostics in place).
- The Event Horizon resting stutter (Gate B, pre-existing, unchanged).
- Router accuracy 56.7 % and fast-lane agreement 73.3 % (measured baselines, no redesign authorized).
- 2 guardrail-suite timeouts (unconfirmed).
- Whole-source lint 295 / 194 (inherited, issue #56).

Not released; `main` unchanged; no full qualification grid run.

## Mac loop C re-check — owner result (October 18, 2026): 7 PASS / 3 FAIL / 3 NEEDS OWNER (still PARTIAL)

Owner report `locai-native-acceptance-2026-10-18.json` (14:50 UTC, macOS 26.5.2 25F84, native, broker builds `6.8.5-m1`), plus two deliberately isolated owner experiments. Recorded as is; earlier loop C results stand beside it.

| Check | Recorded | Notes |
| --- | --- | --- |
| vision-text | PASS | Bundled image, 240 ms. |
| natural-language | PASS | Unchanged from loop C. |
| calendar-read | PASS (owner yes) | 2 events, 13 ms. |
| calendar-create | PASS (owner yes) | **Preview** now correct (next full hour). The owner's confirmed **write** then failed: `create needs a title and a start before its end (ISO 8601)` (see D4). |
| spotlight | PASS | Found after 4 searches, 4,949 ms, `hiddenScopes` 0. |
| screen-capture | PASS (owner yes) | Owner experiment: 6880×2880 display of oversized `LOCAI VISION TEST`, 2 lines, capture 51 ms, recognize 377 ms, kept false. Ordinary interface text still read 0 lines (see D3). |
| camera-source | PASS (owner yes) | Safeguards intact. |
| memory-store | NEEDS OWNER | Apple recalled the test fact; packed for both; deleted and gone; Qwen step skipped (Qwen not running). Separately the owner saw Qwen recall a manually added memory. **Memory works; preserved.** Qwen cannot save memories from conversation by itself; that is later governed tool-access work, not a store defect. |
| apple-governor-audition | NEEDS OWNER | Owner ran one Apple audition: PARTIAL, 1 case failed ("no question fits Apple's on-device context budget"), 2 cases not run, 0 completed (see D5). |
| always-on | NEEDS OWNER = NOT TESTED | |
| natural-barge-in-c | FAIL (owner no) | Headphones: Apple Intelligence · on-device FAIL, Qwen control FAIL (hybrid passed once in loop C; not universally qualified). LocAI Voice over 10 replies: **0 barge-ins, 0 energy-qualified, 70 energy-not-qualified, 9 too few words, 7 echo rejections** (see D1). |
| ambient-listening | FAIL (owner no) | This export **predates** the owner's successful experiment. It counted 5 `greeting-then-ty`, 1 `ty-first`, 1 wake, 0 addressed turns. **Owner experiment: configuring "Hey Ty" as the wake phrase worked** (see D2). |
| ambient-logic-dropouts | FAIL as recorded = **NOT TESTED** | The owner skipped the Logic Pro recording; the "No" is not evidence of dropouts. |

## Gate D corrections — final bounded pass (after `924a15b`)

**D1 — Natural barge-in: the energy gate never qualified (RCA; corrected; reproduced off the Mac).** Path: microphone buffer (4,096 frames, ~85 ms) → `VoiceTurnEngine.energy(rms)` → during playback, `threshold = max(noiseFloor × 3, 0.02)`; the 200 ms hold starts at the first loud buffer and **reset on any single buffer below the threshold**; recognition results then call `interruptionDecision`, which needs energy evidence no older than 1.5 s. With headphones the floor stays near its start (0.005), so the threshold is the **0.02 minimum** (3 × floor = 0.015). Source-level causes, each reproduced with scripted levels (`tests/support/voice-bargein/scenarios.swift`, Q1–Q4; the speech model now dips between syllables like real speech, which the Gate B scenarios did not):
1. *Syllable dips reset the hold.* Speech is not a steady tone. A quieter buffer between syllables (about every third) restarted the 200 ms window, so even an owner at **0.03 RMS (1.5 × the minimum) never qualified** (Q2). The pre-correction engine fails Q2.
2. *The fixed 0.02 minimum can sit above the owner's speaking level.* A studio interface at conservative gain gives roughly 0.01–0.02 RMS for normal speech. Q1 (0.016) fails on the pre-correction engine, steady or syllabic.

Correction (`Voice/BargeIn.swift`): dips of up to 180 ms (two buffers) inside the hold no longer restart it. The 0.02 minimum may fall to half the owner's *own measured speaking level*, learned from the owner's voiced buffers while recognition hears them **outside** playback. It is bounded to 0.006–0.02, applies only after 6 such buffers, and never undercuts 3 × the room floor. **Unchanged:** the 200 ms hold, the 3 × floor rule, the two-word rule, echo-text rejection, stop-command handling, `interruptionDecision` (R2 policy, shared with the legacy helper) and the session controller's interruption authority. Q3 (speakers, quiet owner, TAI's own voice transcribed: no barge-in) and Q4 (a cough with no words: no barge-in) pass. All Gate B scenarios keep their results; the 60 s music known limit stays reported.
Scalar diagnostics for the next Mac run (no audio, no words), retained by the launcher across LocAI Voice restarts and shown by the loop C check:
- `nq.below-half-threshold`, `nq.below-threshold`, `nq.loud-not-sustained`: why each refusal happened, from the loudest buffer in the last 1.5 s of playback;
- `nq.peakMilli.<bucket>` and `nq.thresholdMilli.<bucket>`: that peak and the threshold, in 0.001 RMS buckets;
- `owner.levelMilli.<bucket>`: the owner's speaking level, per turn;
- live only: `ownerLevelMilli`, `thresholdInUseMilli`.

These answer, on one Mac run, whether ordinary speech is too quiet or not sustained, and at what level. *Not established off the Mac:* the owner's real microphone level, and whether the correction is enough. The 0.006 floor and the 0.5 fraction are engineering choices to confirm with those counts.

**D2 — Ambient wake: "TAI" is transcribed as the owner's name "Ty" (explicit opt-in added; no vocabulary widened).** Evidence: 5 of 6 rejected utterances began "Hey Ty" and 1 began "Ty"; configuring "Hey Ty" woke TAI. Correction:
- Test Lab → Ambient · always on gets **"Also answer to 'Hey Ty'"**: off by default, remembered per browser, with the trade-off stated (anyone saying "Hey Ty" to the owner also wakes TAI).
- **"Ty" alone is refused** in three places: the panel, the launcher (`isOwnerNameAlone`) and LocAI Voice.
- LocAI Voice counts which phrase woke it (`wake.hey-tai`, `wake.tai`, `wake.hey-ty`, `wake.custom`) and whether "Hey Ty" was armed (`armedWithHeyTy`).
- The loop C check now separates **wakes recognized** from **addressed turns sent to TAI**, and asks whether TAI answered aloud.
- Music gating, ignoring speech while TAI talks, disarm rules and the privacy boundary are unchanged (Swift scenarios D1–D5; twin tests).

*Remaining owner verification:* with "Hey Ty" on, say "Hey Ty, what time is it?". `wake.hey-ty` and `addressedTurns` should each rise by one, and **TAI must answer aloud**. The export recorded 1 wake with 0 addressed turns, so the downstream answer is not yet shown on the Mac. *Alternative not taken:* biasing SpeechAnalyzer toward "TAI" (contextual strings). It is unverified on SDK 26.5, and a compile failure would break LocAI Voice.

**D3 — Screen capture: oversized text reads, ordinary interface text does not (corrected; Mac verification pending).** The 6880×2880 capture took 377 ms of recognition, very short for about 20 megapixels at "accurate". Vision analyses a large image at reduced internal resolution: large glyphs survive, interface-size text does not. Gate C's lower `minimumTextHeight` alone could not help. Correction:
- `Senses/VisionTiles.swift`: a whole-image pass (unchanged; keeps the large-text case) plus, for captures over 2,700 px on a side, overlapping 1,800 px tiles read at full resolution (480 px overlap, so any line up to about 480 px wide is whole in at least one tile).
- Merge: overlapping lines whose text matches or is contained are deduplicated; the longer, then the more confident, is kept.
- Tiles are cropped in memory and never written; capture consent and discard are unchanged; the result reports `tiles`.
- The owner's 6880×2880 display → 10 tiles. The plan and merge compile and pass on Linux Swift (`tests/support/vision-tiles/main.swift`): coverage, whole-line containment, and the large-text line kept as a regression fixture.

*Not runnable off the Mac:* Vision itself, and the timing (about 11 passes; the 30 s call deadline applies).

**D4 — Calendar write: browser timestamps refused by LocAI Senses (fixed; reproduced).** `CalendarModule.swift` parsed `start`/`end` with a default `ISO8601DateFormatter` (whole seconds only). The browser's preview sends `Date.toISOString()` (`…T11:00:00.000Z`). Reproduced with Linux Swift: the default formatter returns nil for the millisecond form. `Senses/ISODate.swift` `parseISODate` accepts fractional seconds, whole seconds and offsets, and still refuses garbage. Compiled and tested on Linux with timestamps produced by the production preview code. Owner confirmation, the grant's field binding and Calendar permission are unchanged. **No event was created.** *Remaining owner verification:* one confirmed "LocAI smoke test" create, only if the owner separately chooses to.

**D5 — Apple Governor audition: evidence over budget before any question (admission made explicit; limits unchanged).** Measured with LocAI's own catalogs (59 text models with qualified prices across 7 providers, all connected): **19 of 25 seed cases** project evidence of about 8,900–10,200 characters, against Apple's 8,601-character budget (4,096 tokens − 512 output, × 3 characters per token × 0.8; VERIFY on Tahoe). So no question fits. `sendApple` then fails the case, and `runAudition` stops at the first failure by design, so later cases are skipped. That is the owner's 1 failed / 2 not run.

Correction: Decision Lab decides Apple's admission at preview, per case (`withoutUnanswerableCases`). Cases with no answerable question are left out and listed with their measured evidence size and reason. If none fits, nothing is prepared and the screen says why. The budget, the projection (shared by every candidate, for parity) and the questions are unchanged; nothing is shortened. The 6 cases that fit are mostly image cases (few eligible models). Mounted test with LocAI's priced catalogs.

*Open owner decision (not taken):* an on-device-specific evidence projection would let Apple audition chat and coding cases, but it changes evidence parity between candidates.

**Preserved and not changed:** native memory, and every PASS above.

**UI debt recorded for immediate post-v6.8.5 cleanup** (owner screenshots; no redesign in this pass):
- the TAI Test Lab settings rail compresses its controls into a narrow column;
- Acceptance results are lost when navigating away from Test Lab (the panel state is not persisted).

**Focused tests:**
- `tai-voice-bargein.ts`: Q1–Q4, pre-correction Q1/Q2 failure recorded here, twin `quiet` refusals, and the check's level wording;
- `tai-ambient.ts`: Hey Ty opt-in end to end, "Ty" alone dropped, wake vs addressed turn; Swift D1–D5;
- `tai-senses.ts`: ISO parsing on Linux Swift, preview timestamp format, vision tiles;
- `decision-lab-apple-candidate.tsx`: admission before execution;
- `tai-always-on-panel.tsx`: the opt-in switch.

Pre-correction reproductions were run once and are recorded here, not kept as tests: Q1/Q2 against the Gate C `BargeIn.swift`, and the default `ISO8601DateFormatter` on milliseconds.

**Gate D whole touched suites (Swift toolchain set):** `live-session` 31/31, `mounted-ui` 63/63, `bench-integrity` 19/19, `storage-integrity` 11/11, `planner-routing` 8/8, `provider-wire` 50/50. Typecheck and production build PASS. Whole-source lint 295 / 194 (unchanged; one new fast-refresh warning was fixed by moving `armedPhrases` into `ambient/ambient.ts`). Every Swift file of LocAI Voice, LocAI Senses, the shared core and the legacy helper passes `swiftc -parse`; the Foundation-only parts (barge-in engine, ambient engine, ISO dates, vision tiles) compile and pass their scripted checks on Linux Swift 6.2.1. This is the **v6.8.5 candidate checkpoint**: not released, not qualified.

**Next builder:** `docs/build-contract/v6.8.5/CROSS_MODEL_HANDOFF.md`.

## Mac loop C round 3 — owner result (October 18, 2026): 8 PASS / 1 FAIL / 4 NEEDS OWNER (still PARTIAL)

Owner export `locai-native-acceptance-2026-10-18_GATE_C_ROUND_3.json` (generated 16:46:04Z; macOS 26.5.2 25F84; native; broker builds `6.8.5-m1`; signing `LocAI Local Code Signing`; candidate `f9167c6`). Kept as a session upload, not committed (evidence rule). **This supersedes the re-check summary above (7 PASS / 3 FAIL / 3 NEEDS OWNER) as the latest export; both records stand.**

| Check | Recorded | Notes |
| --- | --- | --- |
| vision-text | PASS | "LOCAI VISION SMOKE" in 223 ms. |
| natural-language | PASS | Similar 0.78 vs far 0.09; language fr; 2 names. |
| calendar-read | PASS (owner yes) | 3 events, 7 ms. |
| calendar-create | PASS (owner yes) | Preview only (`written: false`), next full hour. **Separately, the owner confirmed one real, explicitly authorized event was created after the D4 ISO fix.** Both kept, separately. |
| apple-governor-audition | PASS | 1 completed Apple audition on 25F84. |
| spotlight | PASS | Found with metadata (3 searches, 3,336 ms). |
| screen-capture | PASS (owner yes) | **Ordinary text now reads:** 202 lines, 6880×2880, whole image plus 10 full-resolution tiles (D3 works on the Mac). Long OCR output overflows the right rail horizontally: tracked in #54, not changed here. |
| camera-source | PASS (owner yes) | One 1920×1080 still, discarded; TAI-side and non-smoke requests refused. |
| memory-store | NEEDS OWNER | Apple recalled; Qwen step `not-running` (Qwen was not active at that moment). **Owner separately saw Qwen recall a fact entered manually into native memory.** |
| ambient-listening | NEEDS OWNER | 1 `wake.hey-ty`, 1 addressed turn, 1 bare wake, 1 unaddressed discarded. **Owner heard TAI answer aloud after "Hey Ty"**: wake → spoken response shown on one real attempt. The full ambient suite (music, disarm, leave Test Lab) is **not** shown. |
| ambient-logic-dropouts | NEEDS OWNER = **NOT TESTED** | Owner deferred the Logic Pro recording; no dropout evidence either way. |
| always-on | NEEDS OWNER = **NOT TESTED** | Off-state readings are not failure evidence. |
| natural-barge-in-c | **FAIL (owner no)** | All three local modes, headphones. 8 replies, **0 barge-ins, 0 energy-qualified, 87 energy-not-qualified, 87/87 `nq.below-half-threshold`**, peaks 84 × 0–5 ‰ and 3 × 5–10 ‰, 0 echo, 12 playback turns suppressed, 19 late results absorbed, 10 too few words. Per option: Apple-only 2 replies / 20 too quiet; control 1 / 18; hybrid 5 / 49. The earlier single hybrid pass is not repeatable and is not resolution. |

Also from the owner: `npm run tai:native-check` passed all native checks; microphone authorized, broker path active; **Blue Yeti Pro over direct USB**, Logic Pro not running during any voice test; pickup pattern not established. M10 speed pass and Final: NOT TESTED / NOT RUN (owner deferral). Qualification: NOT RUN, NOT AUTHORIZED.

## Voice closure + TAI Tuning MVP (after `f9167c6`) — separately authorized follow-on

Owner instruction of October 18, 2026 ("v6.8.5 voice closure + TAI Tuning MVP"; GitHub #60). This is a bounded follow-on to the v6.8.5 contract, **not** backdated into `BUILD_PLAN.md`'s original scope (see the addendum note there). Checkpoints: Gate A `c97f40b`, Gate B `e1caabb`, Gate C (final candidate; its SHA is in the GitHub status comments and `git log`).

### RCA — natural barge-in, round 3 (source-level; confirmed facts separated from hypotheses)

**Confirmed from source and the round 3 export:**
1. **The gate and the recognizer measured different signals.** At `f9167c6`, `VoiceModule.swift onBuffer` computed barge-in RMS from `buffer.floatChannelData[0]` of the *device* buffer: channel 0 only, read as non-interleaved Float32, DC offset included. SpeechAnalyzer received the `AVAudioConverter` output. Nothing guaranteed these were the same signal or level.
2. **The owner's own speaking level was never measured.** `owner.levelMilli.*` is bumped once per finalized owner turn whenever any buffer during recognized speech (outside playback) exceeded 2 × the noise floor. The round 3 export contains **no `owner.levelMilli` key at all** across at least seven owner turns that produced replies. So the gate's own measurement of the owner's voice never rose above twice its floor, while the recognizer transcribed every one of those turns. Consequence: the threshold stayed at its starting 0.02 (it falls only once the owner level is known), and every refusal was under 0.01 ("below half").
3. **The noise floor could not fall in a normal conversation.** The floor starts at 0.005 and was updated only outside playback *and* outside the owner's speech (1.5 s after the last recognition result). A reply that starts within that window (Apple fast lane; typical local replies) leaves no such moment, so the floor stayed at 0.005 and "2 × floor" stayed at 0.010: a voice under 0.010 RMS (−40 dBFS, ordinary for a desk condenser at conservative gain) could never set the owner level. Reproduced: scenario `Y11-quiet-voice-fast-reply` (mono, voice on channel 0, no DC, 0.008 RMS): the unmodified `f9167c6` engine fails; the corrected engine passes with either measurement.
4. **Floor and owner-level rates were per buffer, not per time.** A device at another rate (the Yeti Pro supports up to 192 kHz) changes buffer duration and so the speed of both.
5. **Provisional words were shown before any interruption was authorized.** `BargeIn.swift result()` emitted `partial` for words heard during playback; the adapter showed them as the owner's speech; `closeTurn` later dropped the turn (`playbackTurnsSuppressed` 12). This matches "provisional user speech appearing while TAI keeps talking".

**Hypotheses (consistent with the export; which one holds is measured by the next Mac run, not here):**
- H1 the owner's voice is weaker on device channel 0 than in the converter's output (stereo routing) — scenario Y3;
- H2 a DC offset dominates a raw RMS at low gain — Y4;
- H3 the Yeti's gain is genuinely low (≈ −46 dBFS or lower) — Y5;
- H4 "TAI answers before I finish" is the 900 ms final-turn delay after a mid-utterance recognizer final (now tunable; default unchanged).

The corrections below remove 1–5 regardless of which hypothesis holds; the new diagnostics (`input.speechMilli.asr.*` vs `input.speechMilli.ch<N>.*`, live levels in TAI Tuning) settle H1–H3 on the Mac. If the voice is genuinely quiet (H3), the starting and lowest thresholds are now calibratable live.

### Gate A — audio correction and native contract (`c97f40b`)

| Area | Change |
| --- | --- |
| `Voice/SignalMeter.swift` (new, Foundation only) | Per-channel level of any buffer layout (interleaved or not; Float32, Int16, Int32), DC removed (variance, not raw mean square), non-finite samples ignored, at most 8 channels; recognizer channels combined by power, never "loudest channel". |
| `Voice/VoiceModule.swift` | The gate now measures **the converted buffer handed to SpeechAnalyzer** (one signal for both). Device channels are measured too, as diagnostics only. No second capture stream, no device change, SoundGate input unchanged. `micStarted` reports interleaving and sample formats. New ops `tuning` and `levels`. Speaker reports the audible stop of a barge-in to the engine. |
| `Voice/BargeIn.swift` | Floor may always **fall** toward a quieter buffer (between words, or while TAI speaks into headphones); it still **rises** only in quiet outside speech and playback. Floor and owner-level rates normalized to an 85.3 ms reference buffer. Runtime tuning: allowlist `VoiceTurnEngine.parameters` (9 values), validation with ranges and cross-rules, applied only at a safe boundary (`safeToRetune`: owner not mid-utterance, no pending interruption evidence, no energy hold running). Held partials. Counters: `input.capture.*`, `input.analyzer.*`, `input.speechMilli.{asr,ch<N>}.*`, `input.speechNotAboveFloor`, `nq.ch<N>.peakMilli.*`, `align.*`, `stop.requested/acknowledged/latencyMs.*`, `tuning.accepted/refused/applied`, `partialsHeldDuringPlayback`. |
| Launcher `locai-tai-services.mjs` | `GET/POST /tai/speech/tuning` (apply · revert · defaults · save) and `GET /tai/speech/levels`; neither ever starts LocAI Voice. Active values are re-sent before **every** capture start, so a restarted LocAI Voice gets them back. Legacy path refuses tuning (comparison path unchanged). |
| `tai-native/supervisor.mjs` (Gate C) | `invoke(…, { launch: false, record: false })`: TAI Tuning's reads (levels at 4 Hz, tuning state, retained counts) never start a stopped LocAI Voice (closes a check-then-invoke race) and are not recorded in the 200-entry receipt ring, so a meter poll cannot push real receipts out. Every operation (Apply, capture start, calls through `/tai/native/invoke`) is recorded as before. |
| `tai-store/calibration.mjs` (new) | One versioned file `.locai/tai/calibration/voice-calibration.json` (`locai-tai-voice-calibration/1`), written only on Save, atomically, previous kept as `.previous.json`; unreadable or out-of-range → recommended values, file left untouched; unknown later-build keys ignored. Not a general settings system. |
| `voice-tuning.mjs` (new), fixture twin | Shared allowlist/validation for launcher and twin; twin answers `tuning`/`levels` and emits held partials. |
| `appleSpeechAdapter.ts` | `partial` with `held: true` is not shown. |
| `acceptance.ts` | The loop C barge-in check exports the new counters. |
| **Unchanged** | `sessionController.ts` (interruption authority), the R2 policy block (byte-identical), echo rejection, two-word and stop rules, the 1.5 s recognition window, duplicate/late-final handling, playback episodes, consent and microphone authorization, the legacy helper, ambient engine and wake rules, all Senses code. |

**Tunable values** (key · range · default): speech energy hold `speechHoldMs` 80–600 · 200; quiet-gap tolerance `dipToleranceMs` 0–400 · 180 (≤ hold); relative threshold `relativeThreshold` 0.2–0.9 · 0.5; noise-floor multiplier `noiseFloorMultiplier` 1.5–6 · 3; starting threshold `startThresholdMilli` 4–40 · 20; lowest threshold `minimumThresholdMilli` 2–20 · 6 (≤ starting); partial-turn delay `partialTurnDelayMs` 800–4000 · 1600; final-turn delay `finalTurnDelayMs` 400–3000 · 900; between-sentence grace `sentenceGraceMs` 200–1500 · 600. Defaults equal the `f9167c6` values. Requires a capture restart, therefore **not** adjustable live: input device, sample rate/format, buffer size.

**Scripted reproduction (Linux Swift 6.2.1; scripted inputs, not acoustic evidence).** Harness now models device channels → converter → recognizer. New scenarios Y1–Y11, columns: v6.8.3 Listener · engine measuring device channel 0 · corrected engine:
- Y1 mono / Y2 stereo equal / Y3 voice on ch 0 / Y9 192 kHz: corrected ✓ (ch-0 engine ✓, legacy ✗ from syllable dips).
- **Y3 voice on ch 1 (converter mixes): ch-0 measurement ✗, corrected ✓.**
- **Y4 DC offset 0.004 + quiet speech 0.008: ch-0 measurement ✗, corrected ✓.**
- **Y11 quiet voice + fast reply (floor only): `f9167c6` engine ✗, corrected ✓.**
- Y5 very quiet mic 0.005: ✗ at recommended values (reported known limit, calibration case); ✓ calibrated (start 5, lowest 3).
- Y6 loud room noise, no words; Y7 stereo speakers echo transcribed, calibrated low thresholds; Y8 calibrated cough with no words: no barge-in ✓ (safeguards hold).
- Y10 retune to a 600 ms hold 150 ms into an interruption: the interruption is decided with the values it started with; the new value applies after the utterance ✓.
- All Gate B/D scenarios keep their results; S8-60 s music stays a reported known limit.
- One-off (recorded here, not kept as a test): the unmodified `f9167c6` `BargeIn.swift` run against the new scenarios fails Y3-ch1, Y4, Y5-defaults and Y11 and passes the rest.
- Meter checks with known sine answers: interleaved left/right, non-interleaved, Int16 scaling, DC removal, power combination, 8-channel bound, non-finite samples.
- The AVFoundation-side functions (`levels(of:)`, `layout`) were type-checked on Linux against a shim with AVFoundation's signatures; **they compile for real only on the Mac.**

### Gate B — TAI Tuning MVP (#60) (`e1caabb`)

- **Navigation:** Test Lab header (LocalSurfaceHeader) now shows `TAI Companion | TAI Tuning`. TAI Tuning is a *view*, not an experiment: no lifecycle record, the experiments store is unchanged (earlier builds still read it).
- **One TAI:** same `TaiSessionController`, same `TaiCompanion` instance (its host element is created once; the mounted test counts it), same session, transcript, model context and visual settings. Opening TAI Tuning docks TAI (still live; speaking continues); returning restores him to full size if he was docked only by the switch. Leaving Test Lab still stops live capture (privacy authority unchanged; tested).
- **Workspace** (`TaiTuningWorkspace.tsx`, styles in `68-tai-native.css`): status strip (session · LocAI Voice · calibration source with hash); *Live readings* (recognizer-signal meter on a −70…−10 dBFS scale with floor, threshold, owner level and peak marks; device channels as diagnostics; interruption hold progress; input and recognizer formats; LocAI Voice counts since LocAI started; this session's interruptions from the controller's own events; "while you spoke, the recognizer's signal was mostly X ‰; channel 1 …"); *Calibration* (three groups, nine sliders with units, descriptions, recommended band and "Experimental" tag, sticky Apply · Discard · Revert · Restore defaults · Save calibration, applied-revision readback, "waiting for a pause" when pending); *Mac acceptance* (seven yes/no/not-tested answers) and **Export calibration report** (`locai-tai-voice-calibration-report/1`: scalars and answers only).
- Unsaved slider changes live in Test Lab (`createTuningSession`) and survive tab switches. Apply never saves; Save stores only the applied values. Reads happen only while the view is open (4 Hz levels while LocAI Voice runs), never start LocAI Voice, and stop while Test Lab is hidden.
- Future areas (Personality, Senses, Intelligence, Appearance) appear only as "planned" labels. Nothing was added to the right settings rail (#54).
- **Real-browser check** (Chromium via Playwright, Vite dev build, scripted launcher answers): 1440×900 and 1000×800, light and dark: no horizontal overflow of the page or the workspace, no clipped labels, no page errors. It found and fixed a StrictMode defect (tuning reads were dropped after React's dev double-mount) and three layout defects (a broader Test Lab `dl` rule collapsing the grids, a bottom-sticky action bar overlapping its heading, area pills stacking at 1000 px). Screenshots are session artifacts, not committed. TAI's docked orb floats over the lower-left of the workspace; the workspace has bottom room to scroll content clear of it.

### Gate C — stabilization and delivery

**Focused regression (this cloud container; fixture twins; not owner Mac evidence):**
- `live-session` **32/32** (Swift toolchain unset for the whole-suite run, so the Swift proofs of `tai-voice-bargein.ts` and `tai-senses.ts` print NOT RUN there); with the toolchain, `tai-voice-bargein.ts` passes all its proofs, including the Y1–Y11 capture paths, meter checks, the retune boundary and Swift = launcher = UI allowlist parity. After the Gate C supervisor change: `tai-voice-tuning.ts`, `tai-native-broker.ts`, `tai-native-build-stall.ts`, `tai-native-launcher.ts` re-run, all PASS.
- `mounted-ui` **64/64**, `bench-integrity` **19/19**, `storage-integrity` **11/11**, `planner-routing` **8/8**, `provider-wire` 49/50 in the whole-suite run: `runtime-ii-network-edge.tsx` (Hub artifact runtime replay, untouched by this build) failed one run and passed the next, failing different cases each time while a production build and a lint run loaded the machine; it passed once on `f9167c6`. Re-run with the machine idle: candidate 3/3 PASS, `f9167c6` 3/3 PASS. So it is a load-sensitive test, not a regression from this build.
- Typecheck PASS; production build (`npm run build`: version check, `tsc -b`, `vite build`) PASS, exit 0.
- Lint: no new findings in modified files (line-for-line comparison with `f9167c6`); new files clean; whole-source count not re-measured (a full `eslint src` timed out at 15 minutes in this container); inherited 295/194 per `f9167c6`.
- Proof sensitivity checked by reverting each fix once: the held-words proof fails without the adapter change; the receipt-ring proof fails without `record: false`.
- Real-browser render (Chromium, Vite dev, scripted launcher): 1440×900 and 1000×800, light and dark, no horizontal overflow or clipped labels, no page errors.

**Pre-existing environment issues (reproduced on the untouched `f9167c6` worktree; not caused by this build; suggested as separate tasks):**
- `tai-senses.ts` with `LOCAI_SWIFTC` set: three unrelated proofs fail ("fetch failed") because the file's synchronous `swiftc` compile blocks the in-process launcher. Without the toolchain it passes.
- `tai-ambient.ts` `consent_end_stops_capture_and_says_why`: a 600 ms consent races session start. Runs: candidate fail, fail, pass, pass; baseline pass, fail, pass.
- `gallery-radial-preview.tsx` `git show`s a historical commit, which a shallow clone lacks; after fetching that object it passes.

**VERIFY on the Mac (owner's voice closure check):**
- [ ] `npm run tai:native-check` builds LocAI Voice with `SignalMeter.swift` and the new `VoiceModule.swift` code (shim-type-checked only).
- [ ] TAI Tuning shows the Yeti Pro's real layout, and the recognizer-signal meter moves with the owner's voice.
- [ ] Natural barge-in stops TAI audibly in Apple-only, the Qwen control and hybrid (headphones), with `bargeIn`, `stop.acknowledged` and the controller's interruption counted.
- [ ] Apply / Revert during a session without reload, restart or microphone reconnection; Companion ↔ Tuning continuity.
- [ ] Save calibration survives a LocAI restart.
- [ ] No self-interruption while silent (`echoSuppressed`, `playbackTurnsSuppressed` meaningful, no barge-in).

**Remaining defects and owner decisions:**
- Natural barge-in stays OPEN (FAIL in round 3) until the owner's run.
- If the voice is genuinely quiet (H3), the owner chooses calibration values in TAI Tuning; recommended values are unchanged.
- Whether to raise the 900 ms final-turn default if early answers persist (H4).
- Rail rehome, OCR overflow and the Hey Ty switch legibility stay with #54. The other TAI Tuning areas stay with #60, the evidence artifact with #65, conversations in Gallery with #66.
- Not tested: Logic Pro, Always on, the M10 speed pass, Final.
- Qualification and release are not authorized.
