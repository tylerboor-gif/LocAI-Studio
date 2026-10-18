# LocAI v6.8.5 — cross-model handoff (for the next builder)

**Status: v6.8.5 CANDIDATE / NOT RELEASED.** Engineering for M0–M10 is complete against fixtures, plus the separately authorized **voice closure + TAI Tuning MVP** follow-on (October 18, owner instruction; GitHub #60). Owner acceptance is incomplete. Qualification and promotion need separate authorization. `main` has never been changed by this build.

**Latest owner Mac evidence: loop C round 3 = 8 PASS / 1 FAIL / 4 NEEDS OWNER** (not the older 7/3/3). The one FAIL is natural barge-in in all three local modes. Next owner step: the "Voice closure check" in `OWNER_ACCEPTANCE.md` (about 15–20 minutes).

This document lets a builder resume from the committed tree without the build conversation. It points into the per-milestone record (`HANDOFF.md`) rather than repeating it. Read it first, then `OWNER_ACCEPTANCE.md` (what the owner does and has done) and `BUILD_PLAN.md` (the contract).

## 1. Where things are

| Item | Value |
| --- | --- |
| Branch | `claude/gallant-volta-kh743c` (all work; push only here) |
| Baseline | `main` = `de3a459fedb370fd32a548bbc31a0e2fc594ea8b` (v6.8.4.3, independently qualified 266/266). Inputs commit `4c5ed2c`. |
| Version | 6.8.5 (candidate) |
| Contract | `docs/build-contract/v6.8.5/BUILD_PLAN.md` (milestones M0–M10, Mac loops A–C and Final) |
| Record | `docs/build-contract/v6.8.5/HANDOFF.md`: per milestone and per gate (Gate B, C, D): what changed, RCAs, decisions, tests, VERIFY items |
| Owner steps | `docs/build-contract/v6.8.5/OWNER_ACCEPTANCE.md`: plain-language loops, recorded results, the current re-check |
| Claims | `docs/build-contract/V6_8_5_QUALIFICATION_CLAIM_DELTA.md`; per-suite claim lists `src/utils/bench/planIntent.ts`; the 6.8.5 manifest's `newRegressions` in `src/utils/bench/suites.ts` |
| Banners | `RESUME.md` and `BUILD_STATE.md` (top section is current; older sections are history) |
| Voice closure / TAI Tuning | HANDOFF → "Mac loop C round 3" and "Voice closure + TAI Tuning MVP" (RCA with confirmed facts vs hypotheses, Gates A–C, VERIFY list) |
| Tracking issue | [#48](https://github.com/tylerboor-gif/LocAI-Studio/issues/48) (status comments per gate); related [#18](https://github.com/tylerboor-gif/LocAI-Studio/issues/18) voice, [#15](https://github.com/tylerboor-gif/LocAI-Studio/issues/15) Decision Lab, [#54](https://github.com/tylerboor-gif/LocAI-Studio/issues/54) TAI UX, [#56](https://github.com/tylerboor-gif/LocAI-Studio/issues/56) lint debt |

## 2. Architecture in one page (decisions already taken; do not rediscover)

- **Two native apps, one broker.** LocAI Voice (`scripts/tai-native/Voice/`: speech recognition, synthesis, barge-in `BargeIn.swift`, ambient `Ambient.swift`, `SoundGate.swift`) and LocAI Senses (`scripts/tai-native/Senses/`: Apple model, image sources, Vision with `VisionTiles.swift`, NaturalLanguage, Calendar with `ISODate.swift`, Spotlight).
  - They talk NDJSON protocol v1 over a Unix socket (`Shared/BrokerCore.swift`), behind the launcher's supervisor (`scripts/tai-native/supervisor.mjs`, `services.mjs`).
  - They are built with `swiftc` only (no Xcode) by `scripts/tai-native/build.mjs`, signed with the owner's `LocAI Local Code Signing` identity, and rebuilt when a source hash changes.
  - Each app has a JavaScript twin used by every test (`fixture-broker.mjs` for Voice, `fixture-senses.mjs` for Senses). The twins mirror rules, not Apple frameworks.
- **The browser talks to native code only through `src/utils/tai/nativeClient.ts`** (launcher `/tai/native/*`, `/tai/speech/*`, `/tai/background/*`, `/tai/memory/*`, `/tai/telemetry/*`).
- **Consent ledger** (`scripts/tai-native/consent.mjs`).
  - Standing consents are armed by the owner and end at end of day or after N minutes. They live in launcher memory only.
  - Per-use grants last two minutes, are single use, and are bound to what was approved.
  - The ledger log keeps counts and hashes only. Ambient capture needs `ambient-listening`.
- **Voice closure (Gate A).** The barge-in gate measures the buffer handed to SpeechAnalyzer (`Voice/SignalMeter.swift`, DC removed, any layout); device channels are diagnostics only. `VoiceTurnEngine` has an allowlisted runtime tuning (`VoiceTurnEngine.parameters`, mirrored by `scripts/tai-native/voice-tuning.mjs` and `src/utils/tai/tuning/voiceTuning.ts`; a test compares all three) applied only at a safe boundary. The launcher owns active/previous/saved values (`/tai/speech/tuning`, `/tai/speech/levels`; never starts LocAI Voice) and re-sends the active set before every capture. Saved calibration: `.locai/tai/calibration/voice-calibration.json` (`scripts/tai-store/calibration.mjs`). Words heard during playback are `held` until an interruption is confirmed.
- **TAI Tuning (Gate B).** A second Test Lab view (`TAI_TUNING_VIEW` in `src/pages/TestLab.tsx`, not an experiment record) of the same TAI: same controller, session and `TaiCompanion` (docked while the view is open, restored on return). Workspace `src/components/TaiTuningWorkspace.tsx`; drafts/answers/evidence in `src/utils/tai/tuning/tuningSession.ts` (owned by Test Lab). Nothing in the right rail (#54).
- **The session controller is frozen authority** (`src/utils/tai/sessionController.ts`, v6.8.4.2 hashes). Interruption is decided in one place: `user.speech-started` while a response is active. Do not change it to satisfy a test; the owner forbade that.
- **Speech paths.** `broker` (LocAI Voice, default on macOS) and `legacy` (`LOCAI_TAI_VOICE_PATH=legacy`, the v6.8.3 helper `scripts/tai-speech/TaiSpeechHelper.swift`). The legacy helper is **deliberately unchanged**: it is the comparison path.
- **Local brains** (`src/utils/tai/host.ts`):
  - Qwen + Apple Intelligence (hybrid, `brains/hybridBrain.ts`; the router `router/` decides who answers);
  - Apple Intelligence · on-device (`brains/appleBrain.ts`);
  - the Qwen control (`qwenResponder.ts`).

  All three recall memory (`memory/withMemory.ts`). The local Qwen worker (`scripts/locai-qwen-worker.py`) accepts **exactly one leading system message**: memory joins it (Gate C).
- **Memory** lives in the launcher (`scripts/tai-store/memory.mjs`, node:sqlite plus JSONL journal, true delete). The browser IndexedDB copy is a read-only rollback view. Embeddings are Apple NaturalLanguage under the Language consent, with a keyword fallback.
- **Telemetry and benchmarks** go in the launcher store (`scripts/tai-store/telemetry.mjs`). Run kinds are `benchmark`, `probe`, `micro-bench` and `perf`, each with an environment fingerprint.
- **Apple Governor candidate** (`src/utils/governor/apple.ts`, registered in `protocol.ts`).
  - Typed enums with "unknown" as the abstention; the macOS build is the model identity.
  - Promotion runs advisory → shadow → default first pass, each step only with owner acceptance.
  - A conservative 8,601-character budget applies (VERIFY on Tahoe).
  - Admission is decided at preview (Gate D, `withoutUnanswerableCases`).
- **Privacy rules that hold everywhere:**
  - no raw audio is stored, and no unaddressed ambient words leave LocAI Voice;
  - scalar diagnostics only;
  - TAI cannot use the camera (`TAI_CAMERA_USE=false` in Swift, TypeScript and the twin) except the owner's one-click camera smoke;
  - screen captures happen once per consent and are discarded.
- **Owner constraints (binding):**
  - never clear Chrome or site data;
  - no destructive migration tests;
  - no calendar writes without the owner's separate authorization;
  - no paid provider calls, no full qualification grid, no merge into `main`, no RELEASE without authorization;
  - no unnecessary repeat owner testing.

## 3. How to verify the tree (cheap, already green at this checkpoint)

```
npx tsc -b --pretty false                    # typecheck
npm run build                                # production build
node scripts/run-suites.mjs --suite live-session --timeout 600000
node scripts/run-suites.mjs --suite mounted-ui --timeout 600000
node scripts/run-suites.mjs --suite bench-integrity --timeout 600000
node scripts/run-suites.mjs --suite storage-integrity --timeout 600000
node scripts/run-suites.mjs --suite planner-routing --timeout 600000
node scripts/run-suites.mjs --suite provider-wire --timeout 600000
npx eslint src                               # inherited debt: 295 errors / 194 warnings (unchanged by v6.8.5; issue #56)
```
A single file: `node scripts/run-suites.mjs --suite live-session tai-ambient --timeout 300000` (the last argument is a substring filter).

**Swift off the Mac.**
- A Linux Swift 6.2.1 toolchain can be unpacked into a scratch directory (swift.org, `swift-6.2.1-RELEASE-ubuntu24.04.tar.gz`). Set `LOCAI_SWIFTC` to its `swiftc`.
- With it, every Swift file passes `swiftc -parse`, and the Foundation-only parts compile and run inside the suites:
  - `npm run tai:bargein-sim` (the barge-in engine against the v6.8.3 Listener);
  - `npm run tai:ambient-sim` (the ambient engine);
  - the ISO-date parser and the Vision tile plan, from `tests/live-session/tai-senses.ts`.
- Without it those proofs print NOT RUN; they never pass silently. Apple frameworks (AVFoundation, Speech, Vision, EventKit, FoundationModels, ScreenCaptureKit, SoundAnalysis) compile only on the owner's Mac.

Do **not** rerun owner-passed Mac checks. Results stand as recorded in OWNER_ACCEPTANCE: loop A, loop B's Apple/hybrid/control/benchmarks, and loop C round 3's eight passes.

Voice closure files: `node scripts/run-suites.mjs --suite live-session tai-voice-tuning`, `… live-session tai-voice-bargein` (runs the Y1–Y11 capture-path sim with a toolchain), `… mounted-ui tai-tuning-workspace`. Known environment notes (this cloud container, pre-existing, also on `f9167c6`): with `LOCAI_SWIFTC` set, `tai-senses.ts` fails three proofs because its synchronous `swiftc` compile blocks the in-process launcher ("fetch failed"); without the toolchain it passes and prints its two Swift proofs as NOT RUN. `tai-ambient.ts` `consent_end_stops_capture_and_says_why` races a 600 ms consent against session start and flakes on both trees. In a shallow clone, tests that `git show` historical commits need those objects fetched first.

## 4. Acceptance state (as recorded; never converted)

| Loop | State |
| --- | --- |
| A | **PASSED** (owner, 5/5) |
| B | **PARTIAL / NOT FULLY ACCEPTED**: natural barge-in failed (all local modes) |
| C (first run) | PARTIAL: 4 PASS / 6 FAIL / 3 NEEDS OWNER |
| C (re-check) | PARTIAL: 7 PASS / 3 FAIL / 3 NEEDS OWNER (superseded as latest) |
| C (round 3) | **PARTIAL: 8 PASS / 1 FAIL / 4 NEEDS OWNER** (latest export, Oct 18 16:46Z) |
| Voice closure check | not run yet (owner, next) |
| Final | not started (speed pass and Final checks deliberately deferred by the owner) |

Round 3 passes (preserve): Vision fixture, NaturalLanguage, Calendar read (3 events), Calendar preview, Apple Governor audition (1 completed on 25F84), Spotlight, **screen capture of ordinary text (202 lines, 10 tiles)**, camera safeguards. Owner-observed outside the JSON (preserve separately): Qwen recalled a manually entered native memory; one real, explicitly authorized calendar event was created after the ISO fix (the JSON records only the preview, `written:false`); "Hey Ty" produced an actual spoken answer (1 `wake.hey-ty`, 1 addressed turn). The check's automated Qwen recall step was not run (Qwen inactive). Not established: the full ambient suite (music, disarm, leaving Test Lab).

## 5. Known defects and unfinished requirements (the complete list at this checkpoint)

**Open defect, corrected in source, needing one owner Mac run** (steps: OWNER_ACCEPTANCE → "Voice closure check"):
1. **Natural barge-in** FAILED in all three local modes in round 3 (headphones, Blue Yeti Pro over USB): 0 of 87 energy-qualified, 87/87 below half the threshold, no owner level ever measured. RCA and corrections: HANDOFF → "Voice closure + TAI Tuning MVP". If it still fails, read TAI Tuning's live readings and the exported `input.speechMilli.{asr,ch<N>}.*`, `nq.*`, `owner.levelMilli.*` counts, adjust in TAI Tuning (no rebuild), and only change source for what the counts point to (add a sim scenario first, `tests/support/voice-bargein/scenarios.swift`).

Earlier defects now owner-verified on the Mac (round 3): screen text (202 lines), calendar create (owner's real write), Apple audition (1 completed), "Hey Ty" → spoken answer (one attempt; full ambient suite still not shown).

**New, not yet Mac-verified:** LocAI Voice compile of the new `VoiceModule.swift` functions (type-checked off the Mac against a shim only); TAI Tuning's live readings on real hardware; calibration persistence across a real LocAI restart.

**Not tested (never report as pass or fail):** Logic Pro recording with ambient armed; Always on (background reminders); memory surviving a Chrome site-data clear (step withdrawn by owner rule); the M10 speed pass on the Mac (baselines for 25F84); the Final checks.

**Open owner decisions:**
- Calibration values for the Yeti Pro (the owner sets and saves them in TAI Tuning; recommended values are the `f9167c6` ones).
- Whether to raise the default final-turn delay (900 ms) if "answers before I finish" persists (hypothesis H4; tunable now, default unchanged).
- An on-device-specific evidence projection for Apple (would let chat and coding cases fit, but changes evidence parity across candidates).
- Biasing SpeechAnalyzer toward "TAI" (contextual strings; API unverified on SDK 26.5) as an alternative to the "Hey Ty" opt-in.
- The barge-in tuning values (0.5 fraction, 0.006 floor, 180 ms dip): now owner-adjustable in TAI Tuning; confirm with the next counts.

**Pre-existing findings carried forward (measured baselines, no redesign authorized):**
- Event Horizon resting stutter (Gate B, `taiScene.ts` frozen);
- router accuracy 56.7 % and fast-lane agreement 73.3 % (typed validity 100 %);
- Apple preferred in 45 % of 20 blind pairs;
- 2 guardrail-suite timeouts (unconfirmed);
- whole-source lint 295/194 (#56);
- music in the room for 60 s defeats the energy gate (documented known limit);
- no acoustic echo cancellation (echo rejection is text-based).

**Immediate post-v6.8.5 UI cleanup** (owner screenshots; recorded on #54; not started):
- the TAI Test Lab settings rail compresses its controls into a narrow column;
- long screen-OCR results overflow the right rail horizontally;
- Acceptance results are lost when navigating away from Test Lab.

Tracked for later, not in this candidate: #37 universal composer / Mini-TAI presence, #57 save/restore TAI appearance, #58 adaptive personality and modes, #59 semantic webcam/screen understanding, the remaining TAI Tuning areas of #60 (personality, senses, intelligence, appearance), and GitHub-aware development assistance (future governed tool access). Hub viewport issue #3 stays parked.

**Later governed work (not a defect):** Qwen cannot write memories from conversation. Memory-writing authority belongs to future tool-access work.

## 6. If the owner's next Mac run (Voice closure check) …

- **…passes barge-in in all three local options:** record it as resolving the round 3 FAIL, keeping every earlier record. Then the owner may choose to run the speed pass and Final checks; that is still not qualification or release.
- **…still fails barge-in:** the export now says which signal carried the owner's voice (`input.speechMilli.asr.*` vs `input.speechMilli.ch<N>.*`), the threshold in use (`nq.thresholdMilli.*`), and whether the owner level was measured (`owner.levelMilli.*`, `input.speechNotAboveFloor`). Prefer a calibration change in TAI Tuning over a code change.
- **…shows TAI interrupting himself:** check `echoSuppressed`, the calibration in use (export hash) and Restore defaults; echo rejection itself is unchanged.
- **…LocAI Voice fails to compile:** the new code is in `Voice/SignalMeter.swift` (Foundation only, compiled here) and `VoiceModule.swift` (`levels(of:)`, `layout`, `onBuffer`, ops `tuning`/`levels`); fix the compile only, at most two rounds.

## 6a. Earlier guidance (loop C re-check 2; kept for history)

If the owner's next Mac run …

- **…passes barge-in in all three options:** loop B's failure can be recorded as resolved by loop C, with both records kept. Then the owner may run the speed pass and Final checks (OWNER_ACCEPTANCE → Final acceptance).
- **…still fails barge-in:** read the loop C check's `nq.*`, `nq.peakMilli.*`, `nq.thresholdMilli.*` and `owner.levelMilli.*` counts:
  - `below-*` with low `owner.levelMilli` → microphone level;
  - `loud-not-sustained` → hold or dip timing;
  - many `echo` → speakers.

  Change only what the counts point to, with a sim scenario reproducing it first (`tests/support/voice-bargein/scenarios.swift`). Keep the R2 policy and the controller unchanged.
- **…wakes on "Hey Ty" but TAI does not answer:** check `addressedTurns` against `bareWakes` in the ambient check, then the adapter's `final` path (`appleSpeechAdapter.ts` `onHelper` → `speakReply`).
- **…reads ordinary screen text:** keep the large-text case passing (merge keeps the longest line). If it is too slow, lower the tile count via `planTiles(maxSide:)`.

## 7. Rules the tests enforce that a change can trip

- `tests/mounted-ui/v684-tai-stage.tsx`: Test Lab render makes **no** launcher calls (panels read only when opened or when the owner opted in).
- `tests/mounted-ui/tai-native-rail.tsx`: clicks the first "Refresh" in the rail (Native apps). Keep new rail sections below Telemetry data.
- `tests/storage-integrity/governor-evidence-integrity.tsx`: production files must not import the Governor adapters directly; `acceptance.ts` has one narrow read-only allowance.
- Evidence framework (`tests/support/evidence.ts`): every proof names its claim. A new claim must be registered in `planIntent.ts`, the claim delta, and (for new test files) the 6.8.5 `newRegressions`.
- `tai-apple-brain` control test: the Qwen control's pipeline may differ from v6.8.4 only by the memory wrapper.
- `tests/mounted-ui/tai-tuning-workspace.tsx`: the Test Lab header has exactly `TAI Companion | TAI Tuning`; TAI's host element is created once across view switches (a remount is a failure); rendering Test Lab reads no tuning or levels; nothing of TAI Tuning renders into the settings rail; leaving Test Lab still stops the session.
- `tests/live-session/tai-voice-bargein.ts`: the Swift allowlist (`VoiceTurnEngine.parameters`) must equal `voice-tuning.mjs` and `voiceTuning.ts` key by key (ranges, defaults, integer flags).
- `tests/live-session/tai-voice-tuning.ts`: reading tuning/levels must never start LocAI Voice; Apply must not send a capture `start`/`stop` or change LocAI Voice's pid.

## 8. Status ladder for the voice closure (October 18 candidate)

| Item | Built | Fixture / Linux tested | Native Mac compiled | Owner Mac verified |
| --- | --- | --- | --- | --- |
| Gate measures the recognizer's signal (SignalMeter, VoiceModule) | yes | meter + capture-path sim (Linux Swift); AV parts shim-type-checked only | **no** (next native-check) | **no** |
| Floor may always fall; time-normalized rates | yes | sim Y11, Y9 + all earlier scenarios | no | no |
| Held provisional words | yes | sim + twin + adapter proof | no | no |
| Runtime tuning + safe boundary + launcher routes + calibration file | yes | live-session (twin), sim Y10 | no | no |
| TAI Tuning workspace (one TAI, two views) | yes | mounted (jsdom) + real Chromium render (scripted launcher), light/dark, 1440/1000 px | n/a (browser) | **no** |
| Natural barge-in, all three local modes | — | — | — | **FAILED** in round 3; re-check pending |

Nothing here is **qualified** or **released**; the build is a **candidate**. Logic Pro, Always on, the speed pass and the Final checks are **not tested**.
