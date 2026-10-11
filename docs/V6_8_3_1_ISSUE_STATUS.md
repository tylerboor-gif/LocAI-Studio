# LocAI v6.8.3.1 — issue status (cumulative)

Vocabulary: SOURCE-CONFIRMED · OWNER-OBSERVED · DETERMINISTIC-PASS · OWNER-LIVE-PASS · OWNER-LIVE-PENDING · BLOCKED · PARTIAL · DEFERRED—OWNER-APPROVED · UNKNOWN. This table is updated at every gate. The inherited v6.8.3 register follows verbatim; no inherited ID is dropped.

## New in v6.8.3.1
| ID | Issue | Root confidence | State |
|---|---|---|---|
| INFRA-01 | Unhandled stream `EPIPE` kills the shared launcher | unguarded writes proven; injected helper-stdin EPIPE reproduces the crash on baseline and is contained by the fix; exact pipe on owner Mac unproven | DETERMINISTIC-PASS (launcher-resilience 3/3; baseline-vs-fix evidence) · OWNER-LIVE-PENDING (O-01) |
| TAI-03 | Grok client-secret HTTP 502 | a classless proxy 502 is now reported as the launcher, never xAI; broker answers carry launcher/broker/transport/upstream/malformed classes | DETERMINISTIC-PASS (grok-broker-taxonomy 4/4) · paid Grok OWNER-LIVE-PENDING (O-08) |
| TAI-04/05 | Readiness/mode availability confusion; "launcher not running" | readiness conflated network failure with unavailability; no epoch guard | DETERMINISTIC-PASS (TAI side: checking/ready/build-required/building/launcher-offline/helper-unavailable; epoch-guarded; reset on leave) · OWNER-LIVE-PENDING (O-01/O-02) |
| TAI-06 | Apple voice picker shows only System default | likely: voices were requested only on a native select's `focus`, which WebKit does not fire on mouse click, so the list was never fetched; the Swift helper enumerates all installed voices via `AVSpeechSynthesisVoice.speechVoices()` | DETERMINISTIC-PASS (compact pill requests on click; truthful empty state) · OWNER-LIVE-PENDING (O-09) |
| TAI-07 | TAI boxed; orb clipped; wide selects; faint paid consent (G-01/G-02) | design | DETERMINISTIC-PASS (immersive stage, rails, floating composer, explicit consent row, limit change clears consent) · OWNER-VISUAL-PENDING (O-06) |
| DL-01 | Luna's latest grade shown beside Laya selection | proven (`runs.at(-1)`) | DETERMINISTIC-PASS (candidate-scoped latest; other candidate named separately; Luna→Laya→Luna mounted) |
| DL-02 | Preview counts raw supported questions; cloud admission copy on local worker | proven | DETERMINISTIC-PASS (adapter `answerable()` on the frozen plan; local admission copy) |
| DL-03a | Compact projection still exceeds Laya window; generic "try compact" advice | proven | DETERMINISTIC-PASS (readiness analysis; UNSUPPORTED with size attribution; worker enforces 2–20 options; no request when incompatible) · useful real decision OWNER-LIVE-PENDING (O-03) |
| DL-03b | Unattempted cases labelled "interrupted" | proven | DETERMINISTIC-PASS (not-started/skipped/interrupted with immutable dispatch facts; legacy uncertainty label) |
| LY-02 | Laya decision QUALIFICATION (a useful, answered, graded real decision) — distinct from DL-01..03b audition-reporting corrections | not demonstrated | **NOT QUALIFIED · OWNER-LIVE-PENDING (O-03)**. Corrected reporting ≠ decision quality: unsupported cases stay UNSUPPORTED; no performance score exists for Laya. |
| HU-15 | Inspect Files / Verification / Lineage dead for standalone jobs | proven (`inspector && project`) | DETERMINISTIC-PASS (inspector mounts for standalone jobs; job Files panel reads retained bytes via `readJobOutputFile`; unreadable files say so) · OWNER-LIVE-PENDING (O-04 on the real Tesseract job) |
| HU-16 | Task inspector anchored to board bottom | proven (CSS) | DETERMINISTIC-PASS (viewport-contained drawer; focus moves in and returns to the opener) · OWNER-VISUAL-PENDING (O-06) |
| HU-17 | "Verify and repair" names / repair title chaining (C-03) | planner instruction already forbade it; model-authored titles were accepted verbatim; nested repair prefixes were already stripped by `hubRepair` | DETERMINISTIC-PASS (unrun titles normalized to neutral verification at plan acceptance with a recorded warning; Self-Heal titles kept) |
| HU-18 | Attention bounce while autonomous repair continues (C-04) | proven: two `hubRepair` paths raised attention without a stopped-job guard | DETERMINISTIC-PASS (`attentionIfHalted`: running and owner-stopped jobs never bounce; a stopped job awaiting the owner does) |
| NM-04 | Duplicate qualification panel after successful insertion | proven | DETERMINISTIC-PASS (compact receipt after insertion; exact-ID Send to Hub; edit one click away; failure keeps full editor) · OWNER-LIVE-PENDING (O-07) |
| C-01 | Tesseract recovery route | the saved Tesseract export is not in the builder environment | **OPEN · OWNER-LIVE-PENDING (O-04).** Not closed by the Gate B inspector or the Gate C evidence badges. Failed verifier stays failed; no revision bytes reconstructed. |
| C-02 | V&V evidence categories PASS/FAIL/UNVERIFIED/INVALID/NOT RUN | derivation layer over stored records | DETERMINISTIC-PASS (history never mutated; completion ≠ pass; legacy unsupported → UNVERIFIED labelled legacy; explicit INVALID respected; panel badges; compat regressions 3/3). Producers do not yet emit INVALID on their own — PARTIAL for producer coverage. |
| C-05 | Other dead Hub actions | Inspect Files/Verification/Lineage proven for standalone; no other dead handler proven in this pass | PARTIAL — artifact control consolidation (D-03) in Gate C |
| C-06 | Planned vs settled estimate calibration | needs sufficient independent samples; none available to the builder | **OPEN · UNKNOWN** — no change made; not closed by any UI fix. |
| C-07 | Hosted Shell large-build compatibility | provider capability not provable offline | **OPEN · UNKNOWN · PROVIDER-LIVE-PENDING** — no mocked acceptance; not closed by any UI fix. |
| D-01 | Hub viewport / nested scroll owners (HU-05/06/07) | likely mixed scroll owners (16-hub `.hub-main overflow:hidden` vs 55 `overflow-y:auto`); root needs browser measurement | **OPEN — by owner direction no speculative fix**; awaiting owner maximized/narrow screenshots and layout measurements (HU-05/HU-07 inherited BLOCKED retained) |
| D-02 | Add Role selector / popover geometry | `.nj-add-row select` already bounded to 240 px (55); the OS draws the native flyout; task popover fixed by HU-16 | PARTIAL — task inspector DETERMINISTIC-PASS; role selector OWNER-VISUAL-PENDING |
| D-03 | Artifact control consolidation | result card showed up to five equal primary buttons | DETERMINISTIC-PASS (one state-chosen primary: Accept while the owner decides, else Open artifact; follow-ups contextual; all handlers preserved) · OWNER-VISUAL-PENDING |
| E-01 | Roundtable compactness | proven: shared name editor wrapped full-size ✓/× onto their own row | PARTIAL — name editor DETERMINISTIC-PASS (one row, 28 px controls, 44 px on touch); stale spending chip not reproduced from source, no financial-state change made · OWNER-VISUAL-PENDING |
| F-02 | Research → Hub handoff from Interact/Projects/Roundtable | receipt offers exact-ID Send to Hub (explicit, never auto-run) | DETERMINISTIC-PASS · OWNER-LIVE-PENDING (O-07) |
| F-03 | Autonomous cross-surface session creation | future requirement | DEFERRED—OWNER-APPROVED (not added) |
| GEM-01 | Gemini Search evidence outside the assistant bubble | proven on Interact (bubble 1919–2036, evidence after it) and Roundtable (sibling of seat bubble); **Projects was already inside its bubble in this checkout** (the audit's Projects claim did not reproduce) | DETERMINISTIC-PASS on Interact, Projects, Roundtable (matrix 3/3; fails 2/3 on baseline placement — Interact and Roundtable — proving detection) · OWNER-VISUAL-PENDING (O-05). **Not claimed across all surfaces: Compare is GEM-01c, deferred.** |
| SW-01 (A-04) | Swift Sendable/closure-capture warnings | ownership made explicit (main-queue confinement documented, weak captures across thread hops); `npm run tai:speech:swift6-check` added | PARTIAL — source corrections applied; warning removal OWNER-LIVE-PENDING (Mac compile) |
| TST-01 | Bench runner reported a signal-killed test as a generic failure | proven (`run-bundled-test.mjs` mapped null status to 1 silently) | DETERMINISTIC-PASS (now reports the signal) |
| HX-502 | `502-complete-job` nondeterminism | pre-existing (fails on untouched v6.8.2.3 baseline); in v6.8.3.1: passed at 845d66d, failed in final grid at a24a440, isolated 1/3 then 3/3 | **OPEN** — Hub untouched by owner direction; not claimed passing |
| GEM-01c | Compare Gemini path drops tool events | proven data omission | **DEFERRED—OWNER-APPROVED** (2026-10-11: skip all Compare work; Compare is marked for broader modernization). GEM-01 is therefore **not** claimed closed across every surface; release notes state this. |


## Inherited register (v6.8.3, verbatim)

# LocAI v6.8.3 — issue status (new in this release)

All inherited findings and deferrals are carried forward below. No owner-live or visual claim is inferred from fixtures.

| ID | Finding | Disposition |
|---|---|---|
| SW-01 | Owner Mac preflight (2026-10-10): `TaiSpeechHelper.swift` compiles, signs and starts on macOS 26.5.2 / Swift 6.3.3 with **several Sendable / concurrency warnings** under `-swift-version 5`. | **Recorded for cleanup.** Planned fix: annotate the main-actor-bound `Speaker`/`Listener` state (`@MainActor`), make cross-task closures `@Sendable`, and move result handling onto the main actor, then build under Swift 6 language mode. Not a v6.8.3 gate; functional behavior has not yet been established by integrated owner smoke. Needs the owner's verbatim warning list. |
| SW-02 | Integrated Apple speech (live capture, synthesizer-reported heard ranges, barge-in, redirect) | **OWNER LIVE PENDING** — owner smoke Steps 0.2, 0.3 and 1. |
| LY-01 | Owner real-runtime self-check failed: missing question instructions. | Source corrected against published laya_mlx 0.3.0: nonempty instructions for all kinds, noul field and indexed score/legend mapping. Offline regression passes. **OWNER LIVE RERUN PENDING**; existing checkpoint is not corrupt and must not be redownloaded. |
| HX-502 | `hub-execution/502-complete-job` nondeterministic on this builder (fails on the untouched v6.8.2.3 baseline too) | Documented in `docs/qualification/v6.8.3/502-isolated/README.md`; Hub untouched by owner direction. |

| VO-01 | Paid voice observations lacked durable receipts | Implemented: host persists one canonical derived base-charge row on connection teardown; scoped by stable session economic ID with timing, rate/source, cap, consent and egress. Global Ledger sum includes the estimate; never settled. Abrupt browser/process termination can prevent teardown receipt; provider reconciliation remains unavailable. |
| SE-01 | Credential and launcher guard claims overstated source behavior | Documentation corrected: existing browser-held key may be POSTed to loopback broker unless launcher XAI_API_KEY is configured. Static client header plus Host/Origin checks; worker token is per-spawn. No key in socket URL/logs. No historical credential migration or per-launch client-token claim. |
| PLAN-01 | Longer October 10 master plan not available | Explicit qualification limit. Supplied audit and committed contract used; no exhaustive missing-plan closure claimed. |

## Inherited v6.8.2.3 register (unabridged)

# v6.8.2.3 issue disposition

Final candidate; not RELEASE. Proof refers to deterministic production paths, not live compatibility or real browser geometry. The attached frozen plan lists FS-01 only; Gate G additionally requires precedence and an owner-choice matrix, both included in the audit.

| Issue | Status | Result / limit |
| --- | --- | --- |
| RT-01 | Implemented / mounted proof | Duplicate lower spending control removed; right rail and receipts retained. |
| RT-02 | Implemented / mounted proof | Compact accessible create/cancel; Enter/Escape; shared Projects preserved. |
| RT-03 | Implemented / production replay proof | Session and target scoped presentation; old receipts retained. |
| RT-04 | Preserved / regression proof | Economic and Kimi Web/memory paths unchanged; owner accepted live checks not repeated. |
| HU-01 | Implemented / mounted proof | Contextual recommendations with explicit apply. |
| HU-02 | Implemented / owner geometry pending | Bounded role menu; real viewport approval pending. |
| HU-03 | Implemented / mounted proof | Output, parallel workers, review and ceiling visible; Execution separate. |
| HU-04 | Implemented / mounted proof | Fresh $2 Advisory; saved/approved legacy intent retained. |
| HU-05 | Implemented / owner geometry BLOCKED | Measured viewport chain; no real pixel proof. |
| HU-06 | Implemented / formula proof, owner pending | Measured expansion preserves pinned iframe; actual visible size approval pending. |
| HU-07 | Partial / owner measurement BLOCKED | Scoped scroll ownership CSS; no blind wheel interception. Wheel/touch measurement remains owed. |
| HU-08 | Implemented / production shared export | Pinned artifact package download exposed. |
| HU-09 | Implemented / mounted proof | Reconcile modal remains busy until processing ends. |
| HU-10 | Implemented / production proof | Native verification distinguished from hosted execution; reconciliation required for correction. |
| HU-11 | Implemented / production proof | Stopped-only attention; active helper readiness is Self-repairing. |
| HU-12 | Implemented / production proof | Root-linked names and bounded two attempts. |
| HU-13 | Implemented / deterministic proof, owner pending | Narrow stopped native acceptance with exact bytes, fresh native checks and durable scheduler lease; raw failures remain. |
| HU-14 | Implemented / regression proof | Unrounded stage-matched history, at least five samples and five independent jobs; no one-job calibration. |
| VV-01 | Implemented / production proof | Property/expected type validation before approval; genuine failure retained. |
| VV-02 | Implemented / captured fixture proof | Native file presence differs from assembled inline DOM; original export preserved. |
| VV-03 | Implemented / negative proof | Motion labels remain UNVERIFIED; pure syntax parser does not execute code. |
| VV-04 | Implemented / negative proof | No owner bypass for active work, archive, broken bytes, security, runtime or code gates. |
| VV-05 | Implemented / production proof | Independent read-only V&V with observability preflight and evidence categories. |
| RD-01 | Implemented / mounted proof | Valid image immediately opens interaction. |
| RD-02 | Implemented / mounted proof, owner touch pending | Rendered source slots including source 2, references and video endpoints. |
| RD-03 | Implemented / mounted proof, owner geometry pending | Five providers, 22 routes; optional slots replace route fan. |
| RD-04 | Implemented / mounted proof | Compact icon routes with accessible full names and selected labels. |
| RD-05 | Implemented / mounted proof | Real picker/error/list/key/focus/Escape paths; rehearsal only, zero Generate or Gallery writes. |
| NM-01 | Implemented / actual App proof | Visible editable per-surface prompts; explicit append preserves existing draft; no auto-send. |
| NM-02 | Implemented / storage and App proof | One exact canonical packet, durable route/edit history, source facts and Unknowns; Hub integration preset. |
| NM-03 | Implemented / negative proof, owner live V&V pending | Exact anthropic/claude-haiku-5-5 remains unqualified with unknown facts; no target inference or registry promotion. |
| FS-01 | Audit complete / selector deferred | Decision matrix and recommendation in financial audit; no financial redesign. |

Evidence: Gate A baseline six desired-behavior failures, Gate B and D immutable checkpoints, captured Tesseract owner export, permanent verification-truth/owner-exceptions/stabilization-controls/roundtable-presentation-scope/radial-slot-closure/qualification-drafts/typed-estimates and actual App tests. Raw attempted test logs remain alongside passing follow-up logs; the final fresh grid alone determines final deterministic qualification.

Deferred: Kimi speaker impersonation, three-way selector, unsupported model promotion, Governor promotion and Self-Build acceptance. Blocked: real browser localhost access (`net::ERR_BLOCKED_BY_CLIENT`) prevented geometry, wheel and touch evidence; no pixel acceptance is inferred from mounted tests. Hosted Shell large-file compatibility is still Unknown. Original revision 2 Tesseract source bytes are unavailable; the head-placement fixture is explicitly reconstructed, while revision 3 and original failure receipts are retained byte-for-byte.
