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
