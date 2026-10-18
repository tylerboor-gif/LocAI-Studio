# v6.8.5 permanent qualification claim mapping

Engineering claims for the v6.8.5 TAI native nervous system build, added milestone by milestone. Deterministic evidence runs against fixture twins (the fixture broker); it does not settle anything that only the owner's Mac can show: native compile, permission identity, Apple frameworks, audio, timing or owner acceptance. Those are recorded by the Mac loops (`docs/build-contract/v6.8.5/OWNER_ACCEPTANCE.md`). Prior release declarations and historical receipts are unchanged.

```yaml
release: "6.8.5"
schema: "locai-build-claims-v1"
claims:
  - id: v685.gate_d4_fail_closed
    required: true
    evidence: [production-behavior]
  - id: v685.broker_protocol
    required: true
    evidence: [production-behavior]
  - id: v685.broker_supervision
    required: true
    evidence: [production-behavior]
  - id: v685.voice_app_speech_path
    required: true
    evidence: [production-callsite]
  - id: v685.native_client_trace
    required: true
    evidence: [production-callsite]
  - id: v685.native_build_signing
    required: true
    evidence: [production-behavior]
  - id: v685.stall_monitor
    required: true
    evidence: [production-behavior]
  - id: v685.acceptance_report
    required: true
    evidence: [production-behavior]
  - id: v685.test_lab_native_rail
    required: true
    evidence: [production-mount]
  - id: v685.session_end_cause
    required: true
    evidence: [production-behavior]
  - id: v685.persona_single
    required: true
    evidence: [production-behavior]
  - id: v685.instruction_registry
    required: true
    evidence: [production-mount]
  - id: v685.apple_brain
    required: true
    evidence: [production-behavior]
  - id: v685.hybrid_routing
    required: true
    evidence: [production-behavior]
  - id: v685.selector
    required: true
    evidence: [production-behavior]
  - id: v685.telemetry_store
    required: true
    evidence: [production-behavior]
  - id: v685.telemetry_record
    required: true
    evidence: [production-behavior]
  - id: v685.typed_routing
    required: true
    evidence: [production-behavior]
  - id: v685.adaptation
    required: true
    evidence: [production-behavior]
  - id: v685.benchmarks
    required: true
    evidence: [production-behavior]
  - id: v685.voice_bargein_reply_scope
    required: true
    evidence: [production-behavior]
  - id: v685.senses_consent
    required: true
    evidence: [production-behavior]
  - id: v685.vision_sources
    required: true
    evidence: [production-behavior]
  - id: v685.camera_policy
    required: true
    evidence: [production-behavior]
  - id: v685.calendar
    required: true
    evidence: [production-behavior]
  - id: v685.spotlight
    required: true
    evidence: [production-behavior]
  - id: v685.native_capabilities_lab
    required: true
    evidence: [production-mount]
  - id: v685.memory_store
    required: true
    evidence: [production-behavior]
  - id: v685.memory_embeddings
    required: true
    evidence: [production-behavior]
  - id: v685.memory_learned
    required: true
    evidence: [production-behavior]
  - id: v685.memory_import
    required: true
    evidence: [production-behavior]
  - id: v685.memory_packing
    required: true
    evidence: [production-behavior]
  - id: v685.memory_recall_all_brains
    required: true
    evidence: [production-behavior]
  - id: v685.apple_governor
    required: true
    evidence: [production-behavior]
  - id: v685.governor_preferences
    required: true
    evidence: [production-behavior]
  - id: v685.ambient_listening
    required: true
    evidence: [production-behavior]
  - id: v685.always_on_background
    required: true
    evidence: [production-behavior]
  - id: v685.ambient_expression
    required: true
    evidence: [production-behavior]
  - id: v685.perf_harness
    required: true
    evidence: [production-behavior]
  - id: v685.voice_closure_aligned_gate
    required: true
    evidence: [production-behavior]
  - id: v685.voice_closure_live_tuning
    required: true
    evidence: [production-behavior]
  - id: v685.voice_closure_transcript_semantics
    required: true
    evidence: [production-behavior]
  - id: v685.voice_calibration_persistence
    required: true
    evidence: [production-behavior]
  - id: v685.tai_tuning_workspace
    required: true
    evidence: [production-mount]
```

`v685.voice_bargein_reply_scope` (Gate B correction): the browser names the reply and its last sentence for every spoken sentence on both speech paths; LocAI Voice's twin refuses later sentences of an interrupted reply and reports scalar counters; the scripted reproduction (when a Swift toolchain is present) compares the v6.8.3 Listener with the new engine. It does not establish that natural barge-in works on the owner's Mac: that is Mac loop C.

M9 claims: `v685.ambient_listening` (ambient capture needs the owner's ambient-listening consent; only words addressed to TAI leave LocAI Voice; unaddressed speech, music and TAI's own voice are counts only and reach no store; the consent's end stops the capture and says why; the legacy helper refuses ambient), `v685.always_on_background` (the launcher's background layer reads the calendar only under Calendar read and queues reminders that Test Lab raises once), `v685.ambient_expression` (ambient is its own horizon state, presentation only). Evidence is the fixture LocAI Voice twin and the real launcher routes. With a Swift toolchain, LocAI Voice's `AmbientEngine` itself runs 13 scripted scenarios (`tai:ambient-sim`); `SoundGate` and the VoiceModule wiring compile only on the Mac. Real recognition, the sound classifier and Logic Pro coexistence are Mac loop C owner checks.

**Gate C (owner Mac loop C, October 18, 2026: 4 PASS / 6 FAIL / 3 NEEDS OWNER) — claim status.** No claim below is owner-accepted by a fixture pass. Corrections are engineering evidence only.
- `v685.memory_recall_all_brains`: owner FAIL (`Only one leading system instruction is allowed.`). Fixed and reproduced off the Mac: the Qwen worker's one-system-message rule is now enforced by the test mock and pinned to the worker source. Owner re-check pending.
- `v685.calendar`: read PASS (owner); preview start FAIL (owner) → fixed (`nextFullHour`, deterministic test). Owner re-check pending.
- `v685.spotlight`: owner FAIL → root cause in the plan's hidden smoke folder; deviation to the visible `locai-spotlight-smoke/`; twin now models Spotlight's dot-folder rule. Owner re-check pending (real index).
- `v685.vision_sources`: drop/fixture PASS, camera PASS (owner); screen capture FAIL (0 lines) → text-height floor for screen captures plus blankness scalars. Owner re-check pending.
- `v685.ambient_listening`: owner FAIL (wake never recognized) → privacy-preserving rejection reasons and retained counts; no wake vocabulary loosened ("Ty" excluded). Owner re-check pending. Logic Pro coexistence: NOT TESTED (owner skipped; the recorded "No" is not evidence).
- `v685.always_on_background`: NOT TESTED on the Mac.
- `v685.apple_governor`: registration works (owner); audition NOT TESTED (owner deferred: Qwen readiness was shown for Apple) → Apple's own readiness card. Owner audition pending.
- `v685.voice_bargein_reply_scope`: owner PASS in Qwen + Apple Intelligence with headphones; FAIL in Apple Intelligence · on-device and the Qwen control; legacy helper FAIL (comparison now performed). No mode branch in source; per-option retained counts added; interruption authority unchanged. OPEN.
- `v685.memory_store` survival of a Chrome site-data clear: owner step withdrawn (never clear Chrome data); NOT TESTED on the Mac.

M10 claim: `v685.perf_harness` (the speed pass times whole turns per local option through the real session controller, speech adapter and launcher speech routes; cold and warm medians with n; stored in the benchmark store with the environment fingerprint; the first complete run per option and macOS build is the baseline unless the owner marks another; a metric 25 % and 150 ms slower is flagged; the Final check reads baselines and never starts a run). Evidence: fixture brains with fixed delays and the LocAI Voice twin. The timings themselves are not evidence about any model or the owner's Mac until the owner runs it.

**Gate D (owner loop C re-check, October 18, 2026: 7 PASS / 3 FAIL / 3 NEEDS OWNER) — claim status after the final bounded pass.** Fixture and Linux-Swift evidence only; no claim is owner-accepted by it.
- `v685.voice_bargein_reply_scope`: owner FAIL (0 of 70 energy-qualified; Apple-only and control, headphones). RCA: syllable dips reset the 200 ms hold; the fixed 0.02 minimum can exceed an interface's speaking level. Corrected (dip tolerance; minimum relative to the owner's measured level, bounded 0.006–0.02); scripted Q1–Q4 pass, the pre-correction engine failed Q1/Q2; scalar level diagnostics retained. **OPEN until the owner's Mac run.**
- `v685.ambient_listening`: owner experiment: "Hey Ty" wakes TAI. Explicit opt-in added ("Ty" alone refused in panel, launcher and LocAI Voice); wake and addressed turn counted separately. Downstream spoken answer after the wake: owner verification pending. Logic Pro: NOT TESTED.
- `v685.vision_sources`: large-text screen capture PASS (owner); ordinary text 0 lines → tiled recognition (plan and merge compiled and tested on Linux Swift); owner verification pending.
- `v685.calendar`: preview PASS (owner); confirmed create failed on millisecond timestamps → `parseISODate` (reproduced and tested on Linux Swift). No event written; a real write only with separate owner authorization.
- `v685.apple_governor`: owner audition PARTIAL (1 failed, 2 not run). Measured: 19 of 25 seed cases exceed the 8,601-character budget with LocAI's priced catalogs; admission decided at preview with measurements; limits and projection unchanged. Audition on fitting cases: owner pending.
- `v685.memory_store`, `v685.memory_recall_all_brains`: owner evidence of Apple and Qwen recall; preserved unchanged.
- `v685.always_on_background`, `v685.perf_harness` (on the Mac): NOT TESTED.

**Loop C round 3 (owner, October 18, 2026: 8 PASS / 1 FAIL / 4 NEEDS OWNER) — claim status.** Recorded, not converted.
- `v685.vision_sources`: ordinary-text screen capture **owner PASS** (202 lines, 10 tiles). The rail overflow of long OCR output is UI debt (#54).
- `v685.calendar`: preview **owner PASS**; a real confirmed create was owner-observed outside the JSON (the JSON's `written:false` stands beside it).
- `v685.apple_governor`: one completed Apple audition on 25F84, **owner PASS**.
- `v685.ambient_listening`: "Hey Ty" → spoken answer owner-observed once; the full ambient check (music, disarm) **NEEDS OWNER**; Logic Pro **NOT TESTED**.
- `v685.memory_store`, `v685.memory_recall_all_brains`: Apple recall in the check; Qwen recall owner-observed; the check's Qwen step not run (Qwen inactive).
- `v685.always_on_background`, `v685.perf_harness` (Mac): **NOT TESTED**.
- `v685.voice_bargein_reply_scope`: **owner FAIL in all three local modes** (0/87 energy-qualified). Superseded in source by the voice-closure claims below; OPEN until the owner's voice closure check.

**Voice closure + TAI Tuning MVP (separately authorized follow-on, #60).** Fixture, Linux-Swift and real-browser evidence only; none of these claims is owner-accepted, Mac-compiled or qualified by it.
- `v685.voice_closure_aligned_gate`: the barge-in gate measures the converted buffer SpeechAnalyzer receives (DC removed; interleaved or not; Float32/Int16/Int32); device channels are diagnostics; the floor may fall during conversation; rates are time-normalized. Evidence: meter checks with known answers and the Y1–Y11 capture-path scenarios (`tai-voice-bargein.ts`, Swift toolchain present). Not established: the owner's real signal, the LocAI Voice compile on the Mac.
- `v685.voice_closure_live_tuning`: an allowlist of nine turn-engine values (Swift = launcher = UI, compared by test), validated on both sides, applied at a safe boundary (Y10), through launcher routes that never start LocAI Voice; Apply sends no capture start/stop and keeps LocAI Voice's process; Revert and Restore defaults; the legacy path refuses. Evidence: `tai-voice-tuning.ts` (twin) and the sim.
- `v685.voice_closure_transcript_semantics`: words heard during playback are held until an interruption is authorized; a refused interruption never appears as the owner's speech; an authorized one still interrupts. Evidence: sim (`unconfirmedShown` 0) and the adapter proof, which fails without the change.
- `v685.voice_calibration_persistence`: Save writes one versioned file atomically (previous kept), only on request; LocAI restarts load it; LocAI Voice restarts receive it at the next capture; unreadable files fall back to recommended values without being overwritten.
- `v685.tai_tuning_workspace`: Test Lab offers TAI Companion | TAI Tuning; one TAI across both (host element created once, same session and transcript while TAI speaks); unsaved changes survive switches; Apply/Revert/Save only on click; export of scalars and owner answers; no rail additions; leaving Test Lab still stops the session. Evidence: `tai-tuning-workspace.tsx` (jsdom) and a Chromium render at 1440/1000 px, light/dark, with no horizontal overflow. Owner visual acceptance pending.
