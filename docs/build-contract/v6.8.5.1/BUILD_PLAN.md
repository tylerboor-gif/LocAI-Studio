# LOCAI v6.8.5.1 — IMPLEMENTATION BUILD CONTRACT

Surface Integrity, Conversation Evidence & Native Multimodal Intelligence

Owner contract as received on 2026-10-19 (Claude Code cloud session, builder Opus 5.5). Recorded verbatim below the line so a
later builder can resume from the repository alone. Builder notes on how each gate was met live in `HANDOFF.md` beside this
file; the capability audit is `GATE_A_AUDIT.md`.

---

```
OWNER AUTHORIZATION:
Implement the scoped v6.8.5.1 engineering candidate.
DO NOT independently qualify, merge or release it.

========================================================
SOURCE CONTROL — MANDATORY FIRST STEPS
========================================================

Repository:
tylerboor-gif/LocAI-Studio

QUALIFIED BASELINE:
main @ 0a557f3108c9a535645a1ad70fd67cb7c952b0c9

Version: 6.8.5
Qualification: 291/291 PASS, 17/17 suites.

1. Fetch the current remote state.
2. Verify main is exactly the qualified v6.8.5 baseline.
3. Establish a NEW isolated v6.8.5.1 working branch.
   Suggested: feat/v6.8.5.1-surface-multimodal
   If your Claude environment automatically assigns a different feature branch, use that provided branch,
   but verify its ancestry from the qualified baseline.
4. NEVER perform implementation work directly on main.
5. Bring the approved documentation-only architecture decision into your new feature branch:
   Commit: 328affecb6382c893bbbbc32a6fabdd650e2c7fb
   Source branch: docs/tai-governed-senses-direction-20261019
   Cherry-pick the documentation commit if not already included. Verify it changes only the Constitution D25 row.
6. Record the exact source and working SHAs.
7. Commit and PUSH to your own branch at every meaningful milestone, and approximately every 15–20 minutes of
   significant implementation work.
8. Preserve all history. No force pushes, rebases of published checkpoints or unauthorized merges.

IMPORTANT:
The qualified v6.8.5 source remains the baseline.
Your development commits are NEW engineering evidence, not automatically qualified evidence.

========================================================
AUTHORITATIVE PROJECT REFERENCES
========================================================

Canonical decision register: docs/architecture/LOCAI_PROJECT_STATE_AND_DIRECTION.md
Backlog: https://github.com/tylerboor-gif/LocAI-Studio/issues/1
v6.8.5 original engineering contract: docs/build-contract/v6.8.5/BUILD_PLAN.md
v6.8.5 cross-model handoff: docs/build-contract/v6.8.5/CROSS_MODEL_HANDOFF.md
v6.8.5 claim matrix: docs/build-contract/V6_8_5_QUALIFICATION_CLAIM_DELTA.md

PRIMARY WORK ISSUES:
#59  Qwen/TAI semantic vision
#65  TAI conversation diagnostic evidence
#61  Roundtable/shared conversation export
#62  Roundtable provider reliability
#45  Provider capability/receipt parity
#54  TAI Test Lab presentation cleanup
#60  TAI Tuning continuity
#57  Save Appearance

SECONDARY / NOT REQUIRED:
#63 Roundtable ticket handoff improvements
#64 Context costs/cache investigation
#66 Future Gallery conversation library

Do not duplicate existing GitHub issues.
Update the owning issues with findings, implementation SHAs, focused tests and unresolved limitations.

========================================================
CHUNK 1 — HEAVY IMPLEMENTATION
OWNER: CLAUDE OPUS / CLOUD-SOL
========================================================

MISSION
Complete bounded v6.8.5.1 surface repairs and make TAI capable of interpreting explicitly authorized camera/screen
images through the existing local Qwen model.
Extend existing architecture rather than creating a second TAI, second Governor, competing native broker, independent
memory or separate financial authority.

ARCHITECTURE DIRECTION — D25
TAI owns the conversation, persona, memory and provenance.
Apple Foundation Models and Qwen are complementary intelligence routes.
LocAI Voice and LocAI Senses provide native observations.
The existing LocAI host, consent ledger, Governor and deterministic authorization mechanisms control actions.
Qwen may consume Apple-native evidence as well as its own qualified image inputs.
AFM may consume compatible sense evidence, but native image capture does not automatically grant it pixel vision.
Model-generated tool requests are proposals, not permission.
This is owner-approved architecture direction, adaptable if technical evidence supports a better integration.

GATE A — SOURCE & CAPABILITY AUDIT
Inspect the real v6.8.5 production pathways:
scripts/locai-qwen-worker.py
scripts/locai-qwen-service.mjs
src/utils/tai/brains/manifests.ts
src/utils/tai/brains/hybridBrain.ts
src/utils/tai/senses/senseContext.ts
scripts/tai-native/Senses/ImageSources.swift
scripts/tai-native/Senses/VisionModule.swift
scripts/tai-native/Senses/AppleModelModule.swift
Identify exactly which capabilities are supported by:
A. The Qwen3.5-4B model family.
B. Our exact local Qwen3.5-4B-MLX-4bit checkpoint.
C. Our pinned mlx-vlm runtime.
D. Our existing production worker/protocol.
E. AFM on the owner's macOS 26.5.2.
F. Our current LocAI native capability broker.
Evaluate: Image understanding · Tool/function-call output · Thinking/reasoning mode · Video support · Audio support ·
Context-window limits · Structured responses · Memory and inference performance
Distinguish VERIFIED, SUPPORTED BUT UNWIRED, UNSUPPORTED, and NEEDS OWNER MAC VERIFICATION.
Do not enable every advertised Qwen-family capability merely because it appears in model documentation.
Owner Mac: M2 Pro / 16 GB / macOS 26.5.2.
No automatic runtime upgrades, model downloads or new resident models.
If exact-checkpoint native image inference cannot work within this environment, STOP that feature and report
evidence plus a bounded alternative before continuing.
Deliver a pushed Gate A audit/checkpoint.

GATE B — QWEN MULTIMODAL INPUT
Extend the EXISTING Qwen worker for one bounded image input while retaining text-only compatibility.
Requirements:
- Actual image pixels reach the qualified Qwen model.
- Existing text turns remain unchanged.
- Use trusted, bounded local image exchange.
- Never accept arbitrary filesystem paths or URLs.
- Validate format, size, dimensions and memory budget.
- Respect owner consent and cancellation.
- Discard transient image data after inference.
- No image or sensitive media in telemetry exports.
- Record model/runtime/modality/source/timing/memory.
- Surface unavailable/unsupported truthfully.
- Do not advertise image support before qualification.
Reuse existing image sources, broker and model process.
Keep the current 16K text context policy unless measured evidence justifies changing it.
Verify that one-image inference is actually feasible on the owner's hardware; cloud fixtures cannot establish this.

GATE C — TWO VISUAL-UNDERSTANDING TESTS (#59)
TEST 1: OWNER-CONSENTED CAMERA — "TAI, look at me. What am I holding?"
- Owner deliberately initiates the test.
- Camera selected explicitly.
- Owner approves ONE still capture.
- Qwen receives actual image pixels.
- TAI identifies the object or admits uncertainty.
- Camera stops and temporary image is discarded.
- Capture/inference provenance is inspectable.
Preserve the existing camera restriction except for a new, tightly scoped, consented owner-initiated operation.
Do not simply enable unrestricted TAI camera access.
TEST 2: OWNER-CONSENTED SCREEN — "TAI, inspect this LocAI screen. What's wrong?"
- Owner chooses a specific window/display.
- Owner authorizes ONE capture.
- Qwen analyzes visual layout, not only OCR text.
- TAI can identify observable clipping, overflow, positioning, alignment or spacing problems.
- Speculative explanations are distinguished from actual visible evidence.
- No retained screenshot or silent cloud egress.
Add distinct, restrained existing-photon-ring states: camera aperture/iris and screen frame/scan.
Animation must follow real capture/inference lifecycle.
Never visually claim TAI saw something he did not.
Include refusal, denied-consent, blank-image, unsupported-model and hallucination controls.

GATE D — GOVERNED MODEL CAPABILITIES
Audit native Qwen tool/function-call support.
Where reliable, implement a narrow host-mediated read-only capability request path using the existing
TAI/Governor/native broker.
Eligible scoped operations include: Already approved Calendar READ · Scoped Spotlight metadata retrieval · Native
Vision OCR · NaturalLanguage read/analysis operations · Existing permissioned memory RETRIEVAL
Each operation requires: Typed validated arguments · Specific allowed operation · Permission/consent verification ·
Bounded data scope and resource limits · Explicit host execution · Model/tool provenance · Truthful denial/error receipts
Do not interpret generated tool-call text as executable instructions.
NO: Shell execution · General filesystem access · Git writes · Calendar writes · Autonomous web/browser use · Purchases
or provider spend · Memory writes · Background camera or screen monitoring · Unrestricted MCP · Automatic cloud fallback
These require distinct future authorization.
If model-native tool calling is not sufficiently reliable, retain the host-controlled explicit capability routes and
report the missing work rather than faking tool support.

GATE E — EXISTING LOCAI CLEANUP
#61 EXPORT: Fix shared conversation export controls. Retain portal layout, keyboard access, correct download lifecycle
and complete Roundtable session evidence. Support Markdown, text and JSON where applicable. No dropped participants,
failures or usage receipts.
#62 / #45 PROVIDER RELIABILITY: Fix source-confirmed DeepSeek receipt propagation. Investigate GPT tool-call
continuation mismatch. Investigate Qwen incomplete/slow Roundtable responses. Reproduce before changing each pathway.
Do not invent an RCA or alter billing settlement. No unsolicited paid provider calls.
#65 TAI CONVERSATION EVIDENCE: Join conversation/session/turn identity to: Native voice and interruption decisions ·
Wake/ambient events · Microphone thresholds and tuning provenance · Model routing/usage · Consent and sense actions ·
Authorization/financial receipt references · Failure, cancellation and no-turn events. Preserve structured JSON and
readable Markdown exports. Respect existing deletion, retention and privacy policy. No raw audio/images stored for
diagnostics.
#54 / #60 TEST LAB: Retain model selection, system prompt, behavior preferences and essential live session controls.
Move diagnostic clutter into TAI Tuning/Decision Lab. Fix OCR horizontal overflow. Preserve acceptance results across
navigation. Preserve one TAI and the existing session controller.
#57 APPEARANCE: Implement explicit Save Appearance and automatic versioned restoration across restarts/upgrades. Share
settings between full and mini TAI. Do not confuse runtime adaptive quality with owner-selected appearance.

GATE F — IMPLEMENTATION CLOSEOUT
Version-bump the engineering candidate to 6.8.5.1 following repository version conventions.
Update: Release manifest · Qualification claim delta · Existing architecture/contracts where behavior changed ·
Existing issue status and release notes · BUILD_STATE.md and RESUME.md · Cross-model handoff · Plain-language owner
smoke instructions
At every gate: COMMIT + PUSH + EXACT SHA + focused receipts.
Tests during implementation: Only directly affected suites/files, necessary regression guards, typecheck and production
build. No independent full-grid qualification by Opus.
Preserve: Existing financial authority · Canonical session controller · Native consent restrictions · The owner's
existing memories/archives · Previous v6.8.5 passing evidence · Existing provider compatibility · v6.8.5 voice/barge-in
improvements
No Chrome data clearing. No destructive migrations. No unapproved native/provider-live tests.
STOP after final engineering delivery.
DELIVER: Pushed candidate branch and exact SHA · Per-gate commits · Changes and source-level RCA · Focused tests ·
Claim matrix · New capability matrix · Owner visual/native smoke instructions · Known limitations · Cross-model
qualification handoff
Status: ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION NOT RUN / NOT RELEASED.
DO NOT merge into main. DO NOT declare RELEASE. DO NOT start v6.8.5.2. DO NOT run the 17-suite full grid.

========================================================
CHUNK 2 — INDEPENDENT TESTING AND QUALIFICATION
OWNER: CLOUD-LUNA / SONNET
NOT AUTHORIZED TO START DURING OPUS IMPLEMENTATION
========================================================
(Recorded for the next role; not executed by the builder.)
1. Freeze the exact candidate source SHA.
2. Independently inspect source, manifest, changed files, issue scope, claim matrix and builder test receipts.
3. Verify all new requirements have correctly classified evidence, including native Mac-only requirements.
4. Independently test the two genuine image-input paths, consent/denial cases, modality mismatch, cancellation,
   privacy, resource bounds and text-only compatibility.
5. Verify host-mediated tool proposals cannot acquire unauthorized execution capability.
6. Verify conversation evidence, exports, receipts, Test Lab presentation and appearance persistence.
7. Run ONE complete uncached release qualification campaign across all required permanent suites.
8. Use the established runner with bounded parallel suite execution and durable evidence checkpoints.
9. On test failures: STOP scheduling further work. Preserve completed passes and raw failure receipts. Report exact
   errors to the owner/planning partner. DO NOT fix source/tests/fixtures without authorization.
10. After authorized corrections: Requalify the failed and demonstrably affected tests. Resume remaining coverage. Do
    not automatically restart the entire grid. Preserve original failures and all valid prior passes. Do not reuse
    passing evidence across changed inputs without a verified dependency/impact justification.
11. Require complete claim coverage, typecheck, version check, production build and exact source identity before
    recommending a PASS disposition.
12. Distinguish deterministic qualification from real owner-Mac/native vision acceptance.
13. Deliver independent report, per-file evidence, issue register and PASS/BLOCKED verdict.
NO qualification-model production fixes. NO paid calls. NO main merge, tag or release without owner approval.

POST-QUALIFICATION (only after owner authorization): Promote the exact qualified source to main. Preserve independent
evidence. Document any owner-accepted exceptions. Preserve original builder branch/history. Do not silently open the
next release.

BEGIN CHUNK 1 ONLY.
```

---

## Builder addendum — execution status (2026-10-19; the contract above is unchanged)

Chunk 1 (Gates A–F) is complete as an engineering candidate on `claude/modest-heisenberg-7qgcqn` and stops at GATE F REVIEW HOLD. Chunk 2 was not started.

- **Owner corrective directive and resume authorization:**
  - Gate A delta: `GATE_A_DELTA.md`, decisions in §7.
  - Gate B was approved with the Vision Evidence surface (not TaiImageDrop or Radial Send-To).
  - Gate D was approved as D1 (Spotlight through `qwenConductor`; no model-native function calling).
  - Dropped images are held by the owner and recorded as a recommendation only.
  - #65 follows the attribution correction (window-scoped counters are ATTRIBUTION UNKNOWN).
- **Gate SHAs:**
  - A `e1d03c0` · delta `ebb8e78` · B `d8297d0` · C `bbab56d` · D `e54a9cf`.
  - E: `f33f862`, `e625108`, `bd0a8ed`, `f87766b`, `9aaa8ac`.
  - F: see `HANDOFF.md`.
- **Not done, by contract:** merge into `main`, release, the 17-suite grid, paid provider calls, native/provider-live tests, v6.8.5.2.
