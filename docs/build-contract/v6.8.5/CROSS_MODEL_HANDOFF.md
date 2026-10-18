# LocAI v6.8.5 — cross-model handoff (for the next builder)

**Status: v6.8.5 CANDIDATE / NOT RELEASED.** Engineering for M0–M10 is complete against fixtures. Owner acceptance is incomplete. Qualification and promotion need separate authorization. `main` has never been changed by this build.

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

Do **not** rerun owner-passed Mac checks. Results stand as recorded in OWNER_ACCEPTANCE: loop A, loop B's Apple/hybrid/control/benchmarks, and loop C's seven passes.

## 4. Acceptance state (as recorded; never converted)

| Loop | State |
| --- | --- |
| A | **PASSED** (owner, 5/5) |
| B | **PARTIAL / NOT FULLY ACCEPTED**: natural barge-in failed (all local modes) |
| C (first run) | PARTIAL: 4 PASS / 6 FAIL / 3 NEEDS OWNER |
| C (re-check) | **PARTIAL: 7 PASS / 3 FAIL / 3 NEEDS OWNER** (latest export) |
| Final | not started (speed pass and Final checks deliberately deferred by the owner) |

Loop C re-check passes (preserve): Vision fixture, NaturalLanguage, Calendar read, Calendar preview, Spotlight, screen capture with large text, camera safeguards. Memory works (Apple recall in the check; the owner saw Qwen recall); the check's Qwen step was skipped only because Qwen was not running.

## 5. Known defects and unfinished requirements (the complete list at this checkpoint)

**Open defects, corrected in source, needing one owner Mac run** (steps: OWNER_ACCEPTANCE → "Loop C re-check 2"):
1. **Natural barge-in** fails in Apple Intelligence · on-device and the Qwen control: 0/70 energy-qualified on the owner's Mac.
   - Corrected in Gate D (HANDOFF D1): syllable-dip tolerance, plus a minimum relative to the owner's measured voice.
   - If it still fails, the new scalar counts in the loop C check say which gate held it (`nq.*`, `owner.levelMilli.*`).
2. **Ambient wake** is recognized via the explicit "Hey Ty" opt-in (owner experiment). Not yet shown: TAI answering aloud after the wake (export: 1 wake, 0 addressed turns). HANDOFF D2.
3. **Screen capture of ordinary interface text** reads 0 lines on a 6880×2880 display. Tiled recognition added (HANDOFF D3); Vision is only verifiable on the Mac.
4. **Calendar confirmed create** failed on timestamps; parser fixed (HANDOFF D4). A real write happens only with the owner's separate authorization.
5. **Apple Governor audition**: with all providers connected, 19 of 25 seed cases exceed Apple's on-device budget. Admission is now explicit (HANDOFF D5). An audition on fitting cases is still owner-pending.

**Not tested (never report as pass or fail):** Logic Pro recording with ambient armed; Always on (background reminders); memory surviving a Chrome site-data clear (step withdrawn by owner rule); the M10 speed pass on the Mac (baselines for 25F84); the Final checks.

**Open owner decisions:**
- An on-device-specific evidence projection for Apple (would let chat and coding cases fit, but changes evidence parity across candidates).
- Biasing SpeechAnalyzer toward "TAI" (contextual strings; API unverified on SDK 26.5) as an alternative to the "Hey Ty" opt-in.
- The barge-in tuning values (0.5 fraction, 0.006 floor, 180 ms dip): confirm with the next counts.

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
- Acceptance results are lost when navigating away from Test Lab.

**Later governed work (not a defect):** Qwen cannot write memories from conversation. Memory-writing authority belongs to future tool-access work.

## 6. If the owner's next Mac run …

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
