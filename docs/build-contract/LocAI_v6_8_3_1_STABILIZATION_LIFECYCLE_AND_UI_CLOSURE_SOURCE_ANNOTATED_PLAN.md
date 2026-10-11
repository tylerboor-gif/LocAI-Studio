# LocAI v6.8.3.1 — Stabilization, Lifecycle Closure & UI Debt

**Build contract / builder handoff**  
**Prepared:** 2026-10-10  
**Target:** `v6.8.3.1` corrective release, based on the **delivered, owner-running v6.8.3 final source**  
**Status:** **OWNER-APPROVED SCOPE / NOT IMPLEMENTED / NOT QUALIFIED**  
**Primary aim:** close as much known, reproducible functional and presentation debt as safely possible without introducing a new feature cycle or weakening evidence, cost, and permission integrity.

> **Owner correction locked:** Gemini Search tool/activity presentation is a **cross-surface Gemini conversation issue**, not a Roundtable-only issue. Fix the shared rendering/event path for **every surface that can host Gemini conversations and Gemini Search output**. Test all applicable hosts. Do not “fix” only Roundtable.

---

> **SOURCE-AUDIT SUPPLEMENT (2026-10-10):** The final owner-uploaded v6.8.3 ZIP was **subsequently inspected** (ZIP SHA-256 `f81dec31d5f8f25fdcafea3272f62296e1983e95a17b0636c13405b832c50ea5`). The original §0.1 disclaimer that final source was unavailable is **superseded**. The appended **Final-Source Audit Addendum** supplies actual source paths, proven causes, test obligations and explicit uncertainties. **Builder: do not restart a broad root-cause audit**; verify these mappings in your checkout, reproduce only unresolved causal links, and implement within the already-approved scope. The original §1 P0 instructions now mean *reconcile and record* these findings, not rediscover them from scratch.

## 0. Read this first: provenance and authority

### 0.1 Baseline and source limitation

The builder **must** start from the final v6.8.3 source ZIP actually delivered to and launched by the owner, not from v6.8.2.3, the v6.8.3 Gate D bundle, or a developer's uncommitted workspace. Record exact baseline SHA-256, git commit/history when available, version authorities, file count, package-lock status, and a clean-tree assertion. Preserve a read-only baseline reference.

**Evidence available for this plan:** owner-observed v6.8.2.3 and v6.8.3 smoke screenshots and terminal reports in project conversation; `docs/V6_8_2_3_ISSUE_STATUS.md` and `docs/V6_8_3_ISSUE_STATUS.md` inspected from **v6.8.3 Gate D** source; `LocAI_v6.8.3_GATE_D_SOURCE_AUDIT_CLOUD_SOL_HANDOFF_2026-10-10.md`; v6.8.3 `RESUME.md`; October 9 LocAI→TAI master handoff; current LocAI UI/UX and design guidance. The **latest final v6.8.3 source ZIP has not been directly inspected while authoring this plan**. Therefore, issue status here is a hypothesis/owner observation until reconciled with that final source; do not pass off these descriptions as a completed final-source audit.

**Precedence:** (1) observed current final-source behavior and durable receipts; (2) this owner-approved plan and explicit owner decisions; (3) current source contracts/shared component patterns; (4) recent accepted screenshots; (5) living design guides; (6) historical plans. Never erase historical results to obtain an apparent pass.

### 0.2 What is already accepted — preserve it

- v6.8.2.3 owner acceptance was granted with **explicit deferred defects and cosmetic limitations**, not a claim of perfect closure. Preserve working Roundtable financial policy, compact composer improvements, Hub contextual plan recommendations, reconciled planning, verification distinctions, bounded repair history, output package download, and improved prompts/handoff.
- v6.8.3 **Radial Send To** has owner visual acceptance in Test Lab: provider donut, glyph-first route ring, true positional source slots and correct route semantics. **Do not redesign, regress, or promote it to Gallery** in this release. Preserve keyboard/focus/list fallback and no Generate/submit side effects during rehearsal.
- v6.8.3 local Apple speech has **owner-live functional evidence**: native microphone capture, transcription, local fixture speech, interruption events and ongoing exchange. The fixture explicitly discloses that no conversational model is connected. Preserve this truth and do not relabel as a general assistant model.
- Laya checkpoint bytes/integrity were verified by owner, and the later Mac worker became ready. Do not reinstall/replace Laya weights as the default first response to an audition failure. An actual decision-quality pass has **not** been demonstrated.
- Prior Luna Decision Lab audition results are valuable historical evidence; preserve their identity, source and accuracy grading. They are **not** Laya's scores.
- TAI's reusable session-controller and event contracts must remain outside its Test Lab host, with no production navigation/spend/execution authority inside TAI visual components.

### 0.3 Required status vocabulary

For each issue/claim use one of: `SOURCE-CONFIRMED`, `OWNER-OBSERVED`, `DETERMINISTIC-PASS`, `OWNER-LIVE-PASS`, `OWNER-LIVE-PENDING`, `BLOCKED`, `PARTIAL`, `DEFERRED—OWNER-APPROVED`, or `UNKNOWN`. More than one evidence facet may apply. No fabricated `PASS`, `settled`, `verified`, successful model decision, or `RELEASE` when the required evidence does not exist.

### 0.4 Definition of the corrective build

This release repairs defects in existing paths, closes previously deferred presentation debt where possible, and improves testability. It **does not** add a new Governor model, promote the Governor into production routing, give TAI production authority, migrate Welcome to TAI-first v6.9, redesign the Radial wheel, or run unauthorized paid service calls. A larger feature may be proposed separately only with explicit owner approval.

---

## 1. Mandatory P0: source-first defect investigation, BEFORE patching

The owner explicitly requires source-level homework before implementation plans and fixes. Start with a **source audit and issue-to-test matrix**, not speculative changes based only on screenshots.

### P0 deliverables

1. Freeze the running v6.8.3 final baseline; capture package/dependency state, version/commit identifiers and baseline test results **without changing baseline code**. Prefer targeted baseline tests first. Full baseline grid only if its additional evidence is necessary; do not spend a half-day proving already-preserved results.
2. Read `docs/V6_8_2_3_ISSUE_STATUS.md`, `docs/V6_8_3_ISSUE_STATUS.md`, v6.8.3 owner-smoke documents, build state, release notes, qualification logs and the current test-suite registry. Build a **cumulative register** that preserves RT/HU/VV/NM/RD/FS/SW/LY/HX IDs and their prior dispositions. New issue IDs may be provisional; reconcile collisions against current docs before committing.
3. For every row in §2: identify entry point, actual shared owner, relevant file/line or function, evidence of the symptom, **root-cause confidence** (`proven`, `likely`, `unproven`), proposed minimal correction, regression test, and owner-live step if applicable.
4. Identify duplicate manifestations of common failures (notably launcher→Apple/Grok; shared conversation rendering→Gemini Search; shared viewport/popup geometry→Hub/TAI) before applying surface-specific patches.
5. Distinguish *already corrected in final source* from *owner-observed regression*, *functional defect*, *presentation-only issue*, and *future feature*. Do not redo passing changes without evidence.
6. Produce `docs/qualification/v6.8.3.1/P0_SOURCE_AUDIT.md` and `docs/V6_8_3_1_ISSUE_STATUS.md` **before** broad implementation; maintain them throughout.
7. Record all owner Mac / paid / hardware blockers honestly. No mock file count, synthetic decision scores, or fixture-only successful-provider claims as substitutes for integration evidence.

**Gate P0 exit:** traceability matrix complete, baseline frozen, root-cause leads recorded, no unauthorized scope change. Implementation may proceed once these artifacts exist; do not wait for cosmetic owner sign-off to begin deterministic corrective work.

---

## 2. Comprehensive issue register and workstream contracts

The following IDs are **tracking handles for this plan**, not an assertion that they already exist in the repository. Preserve original inherited IDs; add new mappings in P0.

### Workstream A — shared launcher reliability, native service lifecycle (P0 / release-blocking)

**A-01 / INFRA-01 — unhandled EPIPE terminates local-services launcher.** Owner Terminal proves this sequence: local launcher listening on `127.0.0.1:8890`; Laya worker startup and native Apple helper ready; Node emits an unhandled `EPIPE`; launcher exits; Vite remains up and reports repeated `ECONNREFUSED 127.0.0.1:8890` for `/tai/speech/status`, `/tai/xai/client-secret` and other local routes; Apple voice becomes unavailable and Grok credential request shows HTTP 502. Browser refresh alone does not restore service. Restarting `npm run dev` restores Apple voice and its fixture conversation. **What actually closed the stream is not yet proven.**

Required source investigation:

- Trace process ownership in `scripts/dev-local.mjs`, `scripts/locai-local-services.mjs`, `scripts/locai-tai-services.mjs`, Swift-helper spawn/streams, child exit handlers, proxy, shutdown and signal cleanup. Use the **current final source**, not stale Gate D line numbers.
- Identify and reproduce the exact triggering write/closed pipe; distinguish child stdout/stderr/stdin failures, normal session teardown, fatal launcher failure, user stop, and a Vite-only frontend reload. Avoid a blanket `try/catch` or ignored exception that merely hides the defect.
- A failed speech-helper stream **must not terminate unrelated local services**. Correct shutdown ordering, stream backpressure/close handling, expected `EPIPE` transitions, child exit ownership and explicit bounded recovery (without microphone resurrection or a paid reconnect).
- Preserve loopback/origin/CSRF guards and launcher authorization; do not weaken security to make proxy calls pass. Do not blanket-restart a paid Grok session.
- Provide meaningful server-down / helper-down / checking / ready states and actionable recovery guidance in the UI; no optimistic `available` that becomes false only after stale probing.

Acceptance: repeated local voice start→interrupt→stop→restart; switch Apple↔Rehearsal↔Type; unexpected helper exit; a backend launcher restart; navigation teardown; one `EPIPE`-fixture/fault-injection scenario; and a health check of **unrelated** launcher routes after a speech failure. No unhandled process crash, orphaned microphone or duplicate helper; any failure is visible and recoverable. Preserve original raw errors and child exit status in test reports, redacted of secrets.

**A-02 / TAI-03 — Grok HTTP 502/client-secret retrieval.** This was observed while the launcher had crashed and may be **downstream**, not an independent broker bug. After A-01, test a **read-only/broker preflight** that distinguishes launcher unavailable, missing xAI key, upstream xAI refusal, authorization/entitlement, and successful ephemeral-secret minting. Keep secrets out of browser logs, URL query, test snapshots and diagnostics. Reconcile the actual v6.8.3 credential ownership flow with documentation; historical browser-held key behavior must not be falsely described as a new leak. **Do not make a paid Grok call during deterministic qualification.** Real paid Grok protocol, interruption and provider charges remain an explicitly consented owner-live gate.

**A-03 / TAI-04/05 — mode/availability synchronization.** Fresh refresh initially appeared to help, then the adapter showed unavailable; subsequent screenshot explicitly said “The LocAI launcher is not running.” Treat mode switching as a **confounded observation**, not a proven cause. Verify readiness is checked against actual launcher/helper state, async responses are epoch-guarded (no stale result overwriting a later state), and frontend does not equate network failure with model incompatibility. Distinguish `checking`, `helper building`, `ready`, `helper unavailable`, `launcher disconnected`, `permission denied`, `session active`, `stopped`, and `recovery required` as appropriate.

**A-04 / SW-01 — Swift warnings.** The native helper compiled/signed/launched on owner's macOS 26.5.2, but emitted `Sendable`/closure-capture warnings in Swift 5 mode. Audit the actual warning list, apply justified actor/sendability/ownership corrections, run an appropriate Swift 6 compatibility check, and **do not** reclassify compiling with warnings as a proven runtime failure. Owner hardware compilation and actual permissions/audio tests remain separately evidenced.

### Workstream B — Decision Lab / local Governor compatibility and result truth (P1)

**B-01 / DL-03 — Laya audition cannot execute representative evidence/questions.** Owner export shows three scenarios, **zero completed, one blocked, two interrupted**, and no valid decision-quality score. First scenario evidence projection approximately **3,277 tokens versus Laya's 1,024-token window**, despite Compact selected. Other question constructions supply one choice or 22/39 choices outside Laya's documented 2–20 option range. The observed first failure and two interruption reasons must be separately investigated. The earlier Gate D schema error (`Question ... missing in instructions`) had a surgical correction later; don't resurrect that failure without source evidence.

Required behavior:

- Separate canonical *complete evidence*, the provider-neutral decision case, and an explicitly labelled candidate-compatible **projection**. Provenance must list included/omitted/summarized material, eligibility and impact. Do not silently truncate, distort model choices, delete difficult questions or make a false parity comparison.
- Resolve deterministic questions (e.g. zero/one-choice questions) in deterministic policy code **when legally unambiguous**, not by sending invalid questions to Laya. Record why the model did not decide. Candidate sets >20 require a documented **policy-preserving** selection/chunking approach and a clear rule for when true parity cannot be achieved. If no faithful projection fits 1,024 tokens, produce `UNSUPPORTED / INCONCLUSIVE` with reason; do not soften the grading rubric to force success.
- Validate each generated question against actual runtime schema: natural-language keys and instructions, question type, allowed option count, token estimate **including instructions/options**, and supported answer mapping. Keep a regression for the historical bad schema. Fake runtime must reject invalid outbound schema instead of accepting everything.
- Make timeouts, cancellation, interrupted status and stage timing distinct. Identify cause of the two owner-export interruptions before treating them as environmental; retain retries and receipts where applicable.
- Audit Luna↔Laya case/evidence parity; distinguish latency, cost ($0 local), memory, model revision, confidence, refusal/abstention and **grading evidence**. Do not promote Laya to routing authority.

**B-02 — results/candidate isolation.** Decision Lab Overview, Cases, Run, Results and Compare must never show Luna's prior 100% as Laya's grade. Candidate, run ID, time, case count, completed/blocked/interrupted, scoring denominator and unavailable metrics must be prominent; unmatched or invalid cases do not contribute a fabricated accuracy percentage. Switching candidates must not leave stale rendered stats.

**B-03 — candidate research is out of implementation scope.** Investigate Qwen MLX and Apple Foundation Models only in a separate, non-blocking research note if evidence is readily available. **No** new Governor model or local model download is authorized by v6.8.3.1; current Governor remains advisory/audition-only.

### Workstream C — Hub lifecycle, verification, recovery, receipts (P1)

**C-01 — reopen owner-observed Tesseract recovery deficiencies without undoing verified safety.** Owner actually ran and viewed a functional 16-vertex/32-edge interactive Tesseract with rotation, Play/Pause and Reset, but failed verification and bounded repair left job `blocked`, preventing a truthful successful completion/Global Ledger model-success outcome. Preserve actual failed receipts, workspace artifacts, repair lineage and all prior verifier findings; do **not** mark it passed merely because it looks good. Reproduce root failure using the saved Tesseract export/artifact when present, classify artifact bug vs criterion mismatch vs unsupported execution vs verification engine bug. Decide whether a currently authorized **narrow, non-fabricating owner acceptance** is applicable; if not, supply a bounded legitimate next step and reason. Historical revision 2 bytes were noted unavailable; do not reconstruct them and claim authenticity.

**C-02 — V&V semantics.** Preserve typed criteria, native file checks vs assembled DOM, real JavaScript syntax parser, unsupported browser/runtime behavioral checks labelled `UNVERIFIED`, independent read-only V&V role and the limited owner exception contract. Investigate fixture/model instructions that repeatedly read unsupported checks as failed, or treat unchanged native code as new failed code. Add evidence categories `PASS`, `FAIL`, `UNVERIFIED`, `INVALID`, `NOT RUN` with reason and provenance; never make “passed” out of unsupported checks or delete failure history. Role should own the independent V&V stage rather than vague preemptive “repair” work.

**C-03 — task names and DAG repairs.** First unrun task must not be called **“Verify and repair”** as if a defect is predetermined; use a neutral verification title and spawn targeted, accurately named repair only **after** a failure. Preserve root identity, upstream dependency, chronological source failure, bounded attempts, cost and durable lease. Avoid endless `Verifier repair: Verifier repair` title chaining.

**C-04 — attention versus blocked.** Topbar attention bounce and “Needs your attention” should fire **only when execution has stopped and owner action is actually required to resume** (approval, permission, missing source, exhausted repair, etc.). A job actively repairing or waiting on an autonomous worker must not be represented as stopped or blocked merely because a verifier raised an issue. Preserve genuine blocked/owner gates and safely clear attention after resume.

**C-05 — real actions, not dead labels.** `Inspect Files`, `Verification`, `Lineage`, revision actions and recover output must open accessible real destinations/panels populated from durable data, with visible empty/unavailable explanations. No inert click handlers. Respect the current task/DAG, avoid hidden scroll positions and preserve keyboard operation.

**C-06 — recovery/provenance and cost estimates.** No duplicate paid work or lost artifacts during resume; receipts and settlement remain truthful. Compare planned versus settled at matching task/model/stage with sufficient independent samples and raw precision, not overfit to one job. Owner observed Claude ~3 cents and GPT ~1 cent estimate errors; rounding to cents may explain part of GPT's difference. Improve calibrated UI display only with evidentiary support; Unknown remains Unknown. Do not rewire spending authority or quietly change Full Send behavior.

**C-07 — hosted execution/large-build compatibility.** The inherited register explicitly left large-file Hosted Shell provider compatibility `Unknown`; local/mock file-count success is not a proof. Audit existing provider capability path, disclosure and test coverage. Implement bounded repairs **only if supported and verifiable without provider access**. Otherwise retain an explicit owner/provider-live pending test—never claim closure by mock.

### Workstream D — Hub workspace/interaction polish (P1/P2)

**D-01 / HU-05/HU-06/HU-07 — viewport and scroll root cause.** Hub draft, board, inspector and artifact should use available viewport space without clipping or sticky nested scrolling. Compare parent sizing/min-height/overflow/flex/grid/portal architecture with **Decision Lab's proven full-height workspace** and capture actual scroll owners. Fix shared structural cause; no blind `height:100vh` or wheel interception that breaks child content. Preserve intentional pinned artifact iframe and task history scroll.

**D-02 / HU-02 — Add Role and popover geometry.** Role selector should size to its content/available viewport instead of spanning the full workspace; task popovers/inspectors should open **adjacent to selected DAG node or within the visible viewport**, flip/reposition for edges, and remain usable with focus, keyboard, scrolling and resize. The owner reports currently having to scroll down to find task inspectors.

**D-03 — artifact controls.** Preserve working expand/collapse, nested artifact scrolling and package download from v6.8.2.3. Consolidate the ugly busy top button array into one clear primary action and contextual secondary actions; buttons must actually function. Download from artifact stage remains visible/discoverable. Keep artifact provenance, revision label, raw verification and no false success claim.

**D-04 — Hub plan/layout.** Preserve v6.8.2.3 improved contextual recommendations, distinct Run Settings / Execution, visible budgets, durable Save & Reconcile blocking while revision processes, and role-ceiling authority. Improve only demonstrated density/readability issues. Use compact pills/menus for simple alternatives, not stretched native selects.

### Workstream E — Roundtable and Gemini conversation rendering (P2)

**E-01 — Roundtable compactness and state.** Address remaining oversize name-editor check/cancel controls, any stale/ambiguous spending chip while maintaining the correct financial totals, overly dense response/tool regions and contextual panel geometry. Preserve independent-seat partial completion, Hard Stop versus Advisory and no one-seat cascade. No second financial truth source, false settled total or silent provider failure.

**E-02 / GEM-01 — Gemini Search presentation is a GLOBAL conversation-rendering issue. OWNER CORRECTION / MUST FIX CROSS-SURFACE.** Gemini Search/tool activity has been observed **outside** the Gemini response bubble. The patch **must originate in the shared Gemini tool-event normalization, transcript/activity ownership and/or shared message renderer as source investigation dictates**, and appear correctly **everywhere LocAI hosts Gemini conversations**. Audit applicable host surfaces including **Interact, Projects, Compare, Roundtable, Hub conversation/report views, and any other reusable chat/transcript surface capable of rendering Gemini Search**. The exact applicable set is determined from final-source call sites; a surface that has no Gemini Search support need not invent it. Test each applicable host, including historical persisted transcripts and streaming live/in-progress states.

Acceptance for E-02:

- Gemini Google Search events/tool chips/sources are visually **associated with the correct Gemini assistant turn/bubble**, not orphaned outside it or attached to another seat/turn.
- Streaming, completion, tool error, citation/source links, time ordering, memory/activity expansion, reload and history replay retain correct ownership; no duplicated or lost tool results.
- Compare/Gemini/Project/Roundtable hosts share canonical event semantics; differences in layout are fine but renderer truth must be consistent.
- Preserve Kimi tool/memory activity and other providers' known-good renderers; avoid a Gemini-only Roundtable CSS patch that masks a shared data defect.
- Add a cross-surface mounted/render regression matrix with at least one live-shaped streaming fixture and one persisted replay fixture per supported host. Do **not** make paid Gemini calls just to prove DOM placement.

**E-03 — financial and control design continuity.** Maintain existing canonical provider pricing, unknown handling and financial presentation; optimize only contradictory/stale visual states proven by source/audition.

### Workstream F — New-model qualification and research→Hub handoff (P2)

**F-01 / NM-01/NM-02 — research packet placement.** “Learn & Integrate” from newly discovered models should place a real editable, exact-identity research prompt in the destination's existing composer/draft and preserve source evidence/Unknowns. Do **not** create an ugly duplicate full-width package placeholder/panel when the prompt is already in place. Prior v6.8.2.3 implemented packet routing and owner approved much of it; audit current final source before rewriting.

**F-02 — contextual handoff from research.** In Interact/Projects/Roundtable, the resulting research draft/qualified packet should offer **Send to Hub** / **Use in Model Integration draft** as appropriate. Hub should prepopulate its actual Model Integration preset, goal, exact provider/model ID, unresolved facts and qualified crew settings, without silently starting a job or asserting registry promotion.

**F-03 — session creation (future).** Owner wants LocAI/TAI eventually able to create appropriate new Interact/Projects/Roundtable sessions automatically. **Do not add autonomous cross-surface session creation to this corrective build** unless it already exists and is broken. Leave explicit user action and safe draft handoff intact; carry future requirement forward.

**F-04 — model identity/qualification honesty.** `anthropic/claude-haiku-5-5` and all other discovered unknowns remain unqualified until official source facts, provider-runtime transport and capability constraints are proven. No model-family inference or auto-promotion; maintain research/version/history provenance and stable destination selection.

### Workstream G — TAI voice UI and bounded Test Lab spatial presentation (P2)

**G-01 — TAI center stage.** Owner requests the Test Lab TAI Companion to be **unboxed at the central visual stage**, not trapped in a rectangle. Move explanatory/Companion lifecycle text to left contextual pane; floating composer beneath stage; settings/tools/config/voice readout in surrounding panes. Preserve test identity, functional continuity and the reusable session controller; this is **a bounded Test Lab presentation correction**, not the v6.9 global TAI-first Welcome migration. Prevent clipping of orb at top and maintain readable overlays.

**G-02 — paid consent affordance.** Owner found the Grok paid-session checkbox almost invisible and far from the text, with unclear disabled Start state. Create an obvious compact, keyboard-accessible consent row tightly associated with the exact one-session rate/cap/tool-off disclosure. Select/dropdown changes do **not** constitute consent; Start is disabled with a meaningful explanation until explicit checkbox action. No hidden paid start or automatic paid reconnect.

**G-03 / TAI-06 — voices and compact controls.** Apple Tools→voice selector currently showed only “System default” in the owner UI. Audit Swift helper voice enumeration, bridge `voices()` payload, UI cache and supported installed voices separately; don't assume more voices are available without evidence. Expose actual supported voices when present, truthful fallback otherwise. Use compact pill/popover selectors instead of full-width native dropdowns with a single option. Separate Apple and Grok settings, preserve session choice and, if safe within scope, remember TAI's preferred voice; voice previews only if fully wired and truthful. Avoid promising a permanent voice preference when persistence is not implemented.

**G-04 — statuses/visibility.** Show precise `RESTING`, `LISTENING`, `SPEAKING`, `INTERRUPTED`, `CHECKING`, `HELPER BUILDING`, `LAUNCHER OFFLINE`, `ERROR`, etc., driven by actual session events rather than decorative animation. No hidden listening; leaving Test Lab/unmount/close/minimize contracts must stop or visibly expose the microphone per established session protocol. Reduced motion and dark/light/keyboard layouts remain usable.

**G-05 — Apple owner smoke.** Existing integrated Apple fixture smoke was demonstrated. Owner still needs a **controlled navigate-away-while-mic-on** check if not already completed and a post-fix repeated switching/crash recovery smoke. Don't overclaim exact heard audio latency from screenshots; distinguish `synthesizer-reported-range` and human-observed audible behavior.

**G-06 — Grok paid compatibility.** Keep under owner-approved ≤1 minute tool-off test initially; if paid session is not started, leave live provider-negotiation, transcript, interruption, silence charges and xAI invoice confirmation `OWNER-LIVE-PENDING`. A 502 caused by crashed local launcher is **not** evidence xAI itself failed. Verify rate-source date, derived vs settled receipts, session timer, no auto reconnect, and no hidden extra tool charges. Do not promise xAI itself enforces LocAI's local time cap.

### Workstream H — inherited/adjacent unresolved items: audit and disposition, no silent loss

- **RT-01..RT-04, HU-01..HU-14, VV-01..VV-05, RD-01..RD-05, NM-01..NM-03, FS-01, SW-01/02, LY-01, HX-502**: keep all original IDs and old evidence; mark a fresh revalidation state, not “absent” simply because this plan groups work differently. Owner-live screenshot defects reopen only the relevant acceptance facet of already implemented source changes.
- **HX-502**: prior `hub-execution/502-complete-job` test was nondeterministic on untouched v6.8.2.3 baseline and v6.8.3 builder machine. The observed 20–50 ms verifier timing may contribute, **root cause not proven**. Reproduce in isolation with a deterministic wait-on-condition rather than hard-coded 50ms as appropriate; avoid changing Hub production behavior to quiet a flaky test without causal proof. Keep raw pass/fail runs.
- **FS-01 / three-way spending selector:** financially sensitive design was explicitly deferred. Preserve existing Advisory/Hard Stop/Full Send semantics. Builder may submit a compact researched proposal, but no new authority semantics or selector unless owner approves a separate change.
- **Kimi model identity/speaker-impersonation story:** deferred as previously agreed; do not conflate provider model self-description with proven traffic routing or rewrite Kimi transport on speculation. Existing functional Kimi activity must not regress.
- **Hosted Shell large-build / native-browser execution limits:** maintain precise provider capability and genuine owner/provider-live pending labels. No mocked acceptance.
- **Self-Build, Governor production promotion, Gallery radial promotion, v6.9 Welcome** remain explicitly out of this corrective scope.
- **Cross-surface UI parity:** audit shared popovers/viewport/modal overflow only where there are owner-observed defects. Avoid unrelated re-skinning of accepted screens.

---

## 3. Implementation gates, checkpoints, and stop conditions

### Gate P0 — Source audit and baseline ledger (FIRST; no broad fixes)

**Outputs:** frozen baseline identity; full cumulative issue traceability; owner-symptom-to-function map; test baseline/known failures; explicit change list ordered by shared root causes; `P0_SOURCE_AUDIT.md` + new issue ledger. For high-impact assumptions (EPIPE culprit, Gemini shared renderer, Laya interrupted cases), record **what has not been proved**. Inform owner of any unexpectedly major root cause before widening scope.

**STOP:** do not claim final-source coverage from the older Gate D bundle. Obtain correct current ZIP first if missing.

### Gate A — Reliability and Governor contracts

Scope: A-01 through A-04 and B-01/B-02. Fix launcher process death and truthful readiness/secret error propagation; align native warning fixes where possible; enforce question schema, option/window compatibility, case interruptions and Luna/Laya result attribution.

**Tests before claiming exit:** unit/fault-injection of unexpected helper pipe closure; local route survival; readiness race; Apple mode switch; secure Grok broker stub; no paid reconnect; malformed schema rejection; too-small/too-large choice sets; over-window evidence and explicit unsupported outcome; interrupted runs; persisted candidate switch/results; no false $0/cloud receipts.

**Checkpoint:** clean committed tree and **full-history self-contained Git bundle delivered inline** (and SHA-256, commit, short acceptance table). Include P0 evidence and latest issue ledger in tree. If local macOS/paid live remains unproved, state it.

### Gate B — Hub functional lifecycle, V&V, handoff

Scope: C-01..C-07 and F-01..F-04, plus D-02/D-03 dead action fixes where they block workflow. Verify saved Tesseract recovery path and correctly distinguish verified failures from owner-acceptable visible behavior; finish legitimate navigation actions; avoid false success/duplicate spend. Preserve all original durable job roots/receipts. Hub testing must inspect real outputs as well as fixtures.

**Acceptance:** (1) blocked final job can be inspected and has a bounded truthful route to repair/review/acceptance, **or** a documented irreducible block with owner evidence; (2) attention only when stopped awaiting user; (3) active autonomous repair never bounces attention; (4) dead buttons resolve real content; (5) exact model research draft transfers to Hub without duplicate panel or auto-run; (6) no new paid request or erased failure to complete tests.

### Gate C — Global Gemini rendering and UI stabilization

Scope: D-01..D-04, E-01..E-03, G-01..G-04. **Gemini Search must be audited and fixed across ALL Gemini conversation hosts**, with mounted UI tests for each applicable host, not just Roundtable. TAI remains Test Lab-bounded and unboxed center stage; Hub/viewport/popovers use actual available area.

**Acceptance:** owner screenshot baselines and responsive layouts; viewport-height/scroll ownership trace; DAG popover visible without scrolling; active artifact scroll usable; button array compact and functional; Roundtable controls sized properly; Gemini tool activity anchored to correct turn across every applicable surface and historical replay; TAI microphone/consent/readiness remain visible, accessible and truthful. Default light/dark and keyboard; targeted narrow viewport, focus and reduced-motion checks. No visual claims based only on a test that counts DOM nodes.

**Checkpoint:** clean committed tree, **full-history Git bundle inline**, SHA-256, regression/test matrix, screenshot/evidence index, updated cumulative ledger. Owner visual acceptance remains separate from deterministic proof.

### Gate D — Final qualification and release packaging (one full grid)

1. Targeted regressions for every modified seam first, with exact pass/fail and raw outputs. Reuse earlier passing results for untouched seams; don't rerun 17 suites after every edit.
2. `npm run typecheck`, all **current permanent suites** (17 in v6.8.3; count may change in final source), build, CSS/import hygiene and version consistency checks from a clean final candidate. Run the full suite grid **once** after targeted green unless an actual correction necessitates repetition. Do not conceal a failing suite or recast baseline nondeterminism as PASS.
3. Verify no regressions in provider-wire pricing, Roundtable policy, Hub authority and receipts, native verification, Laya no routing authority, Apple one-mic/one-speaker ownership, Grok explicit consent and zero-tool default, Radial rehearsal-only, and saved historical model results.
4. Build/update release docs: `CHANGELOG`, in-app release notes/About as applicable, `BUILD_STATE`, updated `V6_8_3_1_ISSUE_STATUS`, owner smoke checklist, root-cause map, raw test evidence/logs, cumulative deferred register, regression matrix, release-state qualification.
5. Version bump **only after** build and docs are reconciled. Patch current `6.8.3` → `6.8.3.1` across canonical authorities, and verify no stale `6.8.2.3`/`6.8.3` claims are incorrectly shown as current. Do not rewrite historical dates/claims.
6. Deliver **inline final `LocAI-studio_v6.8.3.1.zip`**, clean committed full-history bundle, manifests/hashes, and concise version/install instructions (`npm ci` then `npm run dev`, subject to platform prerequisites). Verify final ZIP contents match the tested tree; fresh restore/build if feasible; no secrets, machine-specific caches, node_modules or unrelated archived data in ZIP.

**Release state:** mark `RELEASE` only if all required deterministic gates pass **and** all contractual owner-live/visual acceptance is actually met; otherwise `CANDIDATE / OWNER-LIVE-PENDING` with exact unverified items and usable artifacts. Existing v6.8.3 owner-live success does not automatically prove new post-fix behavior. Do not block implementation on a paid provider check, but do not falsely claim paid compatibility.

---

## 4. Owner-live smoke sheet (minimal, sequenced; no redundant expensive smokes)

The owner cannot be expected to read code or diagnose process internals. Give concise, copy/pasteable, safe steps, what to look for, and how to capture failure without showing API keys. A builder's deterministic fixture is not a substitute for these observations.

| ID | When | Manual check | Pass conditions | Cost / caveat |
|---|---|---|---|---|
| O-01 | After Gate A | `npm run dev`; use Apple voice, interrupt, stop, switch Rehearsal↔Apple, repeat; optionally kill helper via documented safe test harness, **not** production process | Launcher survives or fails gracefully; voice readiness truthful and recoverable; no hidden mic/orphaned helper | Free, Mac-native |
| O-02 | After Gate A/C | Start Apple voice; navigate away while mic is active, then return | Mic stops on leaving Test Lab; Apple availability correct on return; no phantom listening | Free |
| O-03 | After Gate A | Decision Lab select Laya and run one explicitly compatible bounded decision, then inspect Luna vs Laya Results/Compare | Actual answered output and matched provenance or honest unsupported; no transferred Luna score | Free/local; may require CPU/memory |
| O-04 | After Gate B | Open **existing Tesseract** job, inspect artifact, V&V, lineage, recovery/owner review | Working actions, correct root/task state and legitimate completion/review route; no fabricated verifier pass | Free until owner authorizes new work |
| O-05 | After Gate C | Open Gemini Search conversations in **every applicable host**, including Interact, Projects, Compare, Roundtable and other source-confirmed hosts | Search/tool UI belongs inside correct Gemini turn; no orphan activity or doubled results | Use saved fixtures/transcripts first; provider call only with owner consent |
| O-06 | After Gate C | View Hub and TAI at desktop maximized and narrower viewport; open task inspector/role selector; scroll artifact | No hidden popovers, sticky nested scroll or clipped TAI orb; controls usable | Free |
| O-07 | After Gate B/C | Send research result to Hub Model Integration preset | Correct exact-ID prompt in actual draft, no duplicate giant panel or auto-run | Free |
| O-08 | Only when owner opts in | One Grok realtime session, 1 minute, tools OFF, explicit consent | Actual connection, speech and barge-in, stop, receipts and billed vs derived basis labelled correctly | **Paid ($0.08/min base indicated at owner screenshot; reverify rate), no automatic retry** |
| O-09 | If warranted | Apple voice selector after corrected helper enumerate | Real voices offered if reported by Mac; truthful System Default otherwise | Free |

Owner screenshot of a moving orb or an interrupted transcript **does not alone prove** the audible stop latency; record the owner's observed audio result. External paid-provider proof stays unverified until actually executed. Do not require repeating the accepted Radial wheel rehearsal absent a regression signal.

---

## 5. Required acceptance matrix / tests by contract

| Contract | Automated evidence required | Owner/live evidence limit |
|---|---|---|
| Shared launcher failure isolation | Fault-injected `EPIPE`/helper exit and post-failure unrelated route health | Real macOS process and session recovery |
| Apple adapter lifecycle | Async availability/epoch, mic ownership, teardown, stop/interruption assertions | Device permission, heard audio, hardware change |
| Grok broker/adapter | Fake WebSocket and broker error taxonomy; no auto-reconnect, no tool activation, clear derived receipts | Actual paid connection/xAI usage and invoice |
| Laya schema/evidence | Actual outbound schema fixture (reject bad), 1/2/20/21/39 choices, 1,024-token window, matched-case parity, interruptions | Real model inference and measured local memory/latency |
| Decision Lab candidate attribution | Switch/reload Results/Compare; incomplete score denominator and run identifiers | Owner spot-check UI |
| Hub verifier and exception | Bad bytes, unsupported checks, accepted narrow case, denied unsafe override, saved revision lineage, no duplicate settlement | Existing Tesseract realistic browser artifact and recovery |
| Hub attention and task navigation | stopped-owner vs active-repair state machine; action handlers/panel destinations | Task popover inside viewport on owner display |
| Cross-surface Gemini Search | Fixture/live-shaped stream + persisted replay in **every supported Gemini host**, bubble/citation/event ownership | User visual smoke with real historical conversation where available |
| Research→Hub | Exact-ID packet composer/handoff; draft history; explicit manual run | Owner navigation and layout |
| Responsive UI | Layout/scroll/focus behavioral assertions; a11y keyboard and reduced motion | Owner pixels, narrower viewport, macOS wheel/trackpad |
| Original v6.8.3 authority | No production TAI/Laya authority; radial Test Lab only; no new provider side-effects | Owner visual/paid checks never inferred |

Test naming may follow existing conventions. Prefer adding focused tests inside `tests/live-session`, `tests/hub-execution`, `tests/recovery-review`, `tests/mounted-ui`, `tests/surface-parity`, `tests/provider-wire` and the existing registry rather than spinning up disconnected test harnesses. Every new permanent test must have a real failure on the uncorrected behavior where feasible, and should run in the correct suite automatically.

---

## 6. Explicit acceptance/rejection rules

### 6.1 Reject the build if any of these occur

- A crashed local speech child kills the shared launcher and unrelated routes, or leaves ghost listening.
- Grok consent is bypassed; a paid session is auto-retried/reconnected; usage is labelled provider-settled without a provider receipt.
- Laya gets fake success after evidence truncation, invalid choice counts, ungraded interruptions, or Luna grades displayed as Laya's.
- Hub marks a failing or unsupported verifier check `PASS`, invents historical revision bytes, duplicates charges or ignores an owner intervention gate.
- Any visible task/file/verification/lineage action remains dead without a documented unavailable explanation.
- Gemini Search is fixed **only in Roundtable** while other supported Gemini host surfaces still orphan the tool block.
- Old provider capability/pricing or Radial behavior regresses; Gallery promotion or production Governor/TAI authority silently appears.
- Final docs/version/ZIP do not match the qualified tree; build is called RELEASE despite unverified required live acceptance.

### 6.2 Permitted pending or deferral (must be named, justified, and owner-approved)

- Paid Grok live compatibility, owner visual geometry or specific Mac device tests that cannot be executed in the builder environment: label `OWNER-LIVE-PENDING`, provide ready-to-run instructions, do not infer a pass.
- No actual provider/HOSTed Shell large-file compatibility proof: label `UNKNOWN / PROVIDER-LIVE-PENDING`, not a locally simulated success.
- Kimi speaker impersonation, financial three-way selector, new local Governor candidate, v6.9 Welcome, new autonomous session creation: preserved in deferred/future ledger; **not silently dropped**.
- Source audit demonstrates a seemingly cosmetic request requires a substantial unapproved security/authority redesign: document the root cause, scoped correction option, and cost/risk; ask owner before broadening. Favor correcting safe shared root causes in this build.

**The owner asked to close everything reasonably closable.** The builder must not use `deferred` as a generic escape hatch for in-scope defects. Each remaining item must have exact evidence, why closure is unsafe or impossible with current resources, and a proposed follow-up acceptance gate.

---

## 7. Handoff package and communication rules

At every milestone give an owner-readable 5–12 line report: **changed**, **tested**, **known limits**, **what you need from owner**, **checkpoint link/commit**. Owner does not read code; explain the behavior, not merely file names. No generic “probably fixed” or surprise release declaration.

Deliverables:

- `docs/qualification/v6.8.3.1/P0_SOURCE_AUDIT.md`
- `docs/V6_8_3_1_ISSUE_STATUS.md` with a **preserved cumulative** RT/HU/VV/RD/NM/FS/SW/LY/HX register plus new INFRA/TAI/DL/GEM issues
- `docs/qualification/v6.8.3.1/` exact test grid/targeted results/failed attempts/raw logs and owner-smoke sheet
- Update relevant build state, release notes, changelog, version authority and in-app About/release listing
- **Gate A and Gate C** inline self-contained Git bundles, clean committed source, hashes and resume pointers
- **Final** `LocAI-studio_v6.8.3.1.zip` **and** self-contained Git bundle inline, manifest/checksums, tested commit, restore/launch instructions

If tool/budget/window limits interrupt work, **checkpoint and deliver the bundle before stopping**. A Git bundle is not a normal extracted folder: provide clear instructions for cloning/restoring it, while the final release should also have the owner-friendly ZIP used for `npm ci && npm run dev`. Never require owner to browse a builder-only `/mnt/user-data/outputs` directory.

### Suggested work ordering under time pressure

1. Freeze current final source and issue map; resolve `EPIPE`/readiness first.
2. Correct Laya contract/result truth while launcher tests run; save Gate A.
3. Fix Hub lifecycle actions and research draft data path; avoid unnecessary paid calls.
4. Fix global Gemini Search rendering in shared components; then Hub/TAI/Roundtable sizing and controls; save Gate C.
5. Targeted regressions → one full current suite grid → truthful docs/version → final ZIP + bundle.

---

## 8. Compact owner decision ledger

| Decision | Status |
|---|---|
| v6.8.3.1 is **corrective closure**, not feature expansion | **APPROVED** |
| Latest owner-running v6.8.3 is authoritative baseline | **REQUIRED** |
| Audit roots before patching; do not fix symptoms by guesswork | **REQUIRED** |
| Gemini Search fixes apply to **all Gemini conversation hosts**, not just Roundtable | **APPROVED, EXPLICIT OWNER CORRECTION** |
| Preserve owner-accepted Radial wheel; Test Lab only; no Gallery | **LOCKED** |
| TAI test-stage can be unboxed; v6.9 Welcome migration remains later | **APPROVED BOUNDED CHANGE** |
| Preserve Apple/local fixture disclosure and reusable session/authority boundary | **LOCKED** |
| Laya remains advisory and truthful, no success/accuracy without an answered case | **LOCKED** |
| Hub artifact success and verifier acceptance remain separate truths | **LOCKED** |
| No unapproved paid Grok/Gemini/provider calls | **LOCKED** |
| Full expensive regression grid after surgical fixes; preserve prior evidence | **LOCKED** |
| Inline Gate A, Gate C bundles and final ZIP + full bundle | **REQUIRED** |
| Deferred issues get exact dispositions; none silently erased | **REQUIRED** |

**Builder start instruction:** Obtain/freeze the **final v6.8.3 source**, do Gate P0 source audit and root-cause matrix, then implement against this plan. No further planning clarification required unless the current source reveals a material contract conflict or a needed paid/authority-expanding action. Do not ask owner to diagnose code.


---

# APPENDIX — FINAL-SOURCE AUDIT (binding supplement; supersedes old source-availability disclaimer)


**Prepared:** 2026-10-10  
**Companion to:** `LocAI_v6.8.3.1_STABILIZATION_LIFECYCLE_AND_UI_CLOSURE_BUILD_PLAN_2026-10-10.md`  
**Purpose:** Supply the **source-level homework** the owner requires **before** giving this build to an implementer. **Supplement, do not replace** the existing approved scope, gates, guardrails, and issue register.  
**Audit status:** Static inspection of the owner's uploaded final source; not a live Mac reproduction or a passing regression run. Source-level faults are distinguished from credible pathways and unresolved owner-live assertions.

## 0. Authoritative baseline and precedence

- **Owner-supplied source:** `LocAI-studio_v6.8.3-final.zip`.
- **SHA-256 (ZIP bytes):** `f81dec31d5f8f25fdcafea3272f62296e1983e95a17b0636c13405b832c50ea5`.
- **Source root within ZIP:** `LocAI-studio_v6.8.3/`. `package.json` declares `6.8.3`.
- **Status as delivered:** `BUILD_STATE.md` describes `CANDIDATE / BLOCKED — OWNER PENDING`; this audit does **not** promote it to RELEASE.
- **Inherited issue authorities:** `docs/V6_8_2_3_ISSUE_STATUS.md`, `docs/V6_8_3_ISSUE_STATUS.md`, `docs/qualification/v6.8.3/final-report.md`, then the original v6.8.3.1 scope plan and owner smokes. Maintain all IDs and their evidence state. Never silently replace prior accepted behavior with a newly inferred design.
- **Qualification truth:** The v6.8.3 final report records focused later passes but its full 17-suite final grid had three release-metadata failures before focused corrections/reruns. Do **not** state the entire full grid was green unless a clean rerun actually establishes it.

**Authority change to original plan §0.1 and §1:** The original plan said final-source inspection had not yet happened and assigned broad source investigation to Claude. **That limitation is superseded by this addendum.** Claude should start with these concrete verified seams, review the cited code to confirm the exact checkout, and validate the remaining uncertain causal links. Claude should **not spend a usage window repeating an open-ended root-cause expedition** or rewrite the scope. The narrow source-verification/fault-reproduction work listed here is still required for unproven causes. Existing passing tests and immutable artifacts remain authoritative.

## 1. High-confidence, source-confirmed corrections

### INFRA-01 — Speech stream writes can kill the shared launcher (`P0`)

**Owner observation:** After successful Apple native voice, Terminal displayed unhandled Node `EPIPE`/`write` and the local-services process disappeared; Vite then logged `ECONNREFUSED 127.0.0.1:8890` on `/tai/speech/status`, `/tai/xai/client-secret`, `/bench/runs`, and `/repo/status`. `npm run dev` restored Apple voice. That proves a local backend outage, **not** the exact pipe that broke.

**Source route:** `scripts/dev-local.mjs:343-345,1154-1165` owns local-service startup and Vite proxy; `scripts/locai-local-services.mjs:156-186` mounts the TAI handler. In `scripts/locai-tai-services.mjs`:

- `:99-110` starts speech helper as child with piped stdin/stdout/stderr; `:104-109` observes `exit` but does not make all process stream failures harmless.
- `:114-122` calls `helper.stdin.write(...)` on command, without writable/destroyed-state gating or an `'error'` listener.
- `:125-132,182` writes `shutdown` (the local `try/catch` does **not** handle subsequently emitted asynchronous stream `'error'` events).
- `:75-79` sends NDJSON via `subscriber.write(...)`; `:167-173` replaces subscribers and writes backlog without a stream `'error'` owner or comprehensive disconnect cleanup.

**Confirmed vulnerability:** These unhandled write paths can raise an asynchronous `EPIPE` if their peer closes. **Specific crashing write: UNPROVEN**. The observed stack is consistent with a broken process/socket pipe, so prioritize reproducing the helper-stdin path, then test subscriber disconnect.

**Prescribed fix:** Establish one explicit lifecycle owner for each helper process, stdin, and subscriber; attach stream and child `'error'`, `exit`/`close` handlers at creation; gate writes on actual writable state; handle asynchronous write callback errors and orderly closed-peer races; clean disconnected subscribers and stop/launch state coherently. Do not swallow unexpected errors, leak them to provider messages, globally crash the launcher, restart a paid session, or resurrect the microphone after navigation. Emit typed, redacted failure receipts distinguishing helper loss from launcher loss. Protect unrelated local-service routes and preserve loopback Host/Origin/`X-LocAI-Client` checks.

**Tests:** Fixture child terminates just before `command` and just before `shutdown`; socket subscriber disconnects during buffered replay and live NDJSON output; event stream reconnect; rapid start/interrupt/stop/restart; verify launcher stays alive, both TAI status and unrelated `/repo/status`/bench endpoints remain accessible, no leaked child, no unexpected mic; assert fault is surfaced. One owner-Mac repetition required. Zero paid network during deterministic tests.

### TAI-03/04/05 — Adapter readiness and Grok 502 are downstream until disproved (`P1`)

`src/utils/tai/appleSpeechAdapter.ts:141-146` emits the literal “The LocAI launcher is not running” on failed status; `src/pages/TestLab.tsx:80-115` probes readiness and enumerates voices from local routes; `src/utils/tai/xaiRealtimeAdapter.ts` requests `/launcher/tai/xai/client-secret`; `scripts/locai-tai-services.mjs:135-155` makes the xAI credential request if local backend is alive. **Source does not prove the real xAI mint logic failed:** a dead shared launcher is already an evidence-backed explanation of the observed proxy 502.

**Prescribed fix:** Surface `checking / ready / local-launcher-unavailable / helper-unavailable / broker-rejected` distinctly; invalidate optimistic availability across navigations and mode changes correctly, with explicit retry; never mask a server/proxy outage as provider unsupported. Test cold launch, failure/recovery, selected-mode transitions, navigational teardown and independent availability for Apple vs paid Grok. Broker fixture covers success, missing key, upstream denial, malformed secret, network error, stopped launcher, redacted logs. **Owner-live paid Grok connection remains pending**, subject to consent and authorized cap; no silent billed reconnect.

### DL-03a — Laya “compact” evidence may still exceed the hard limit (`P1`)

`src/utils/governor/projection.ts:46-100` makes compact exclusions aggregated and filters unknown observations, but `:54-65` **still sends the complete eligible-model list**, including ID, label, surfaces, capabilities, prices. `src/utils/governor/laya.ts:21-25,51-67` applies a ~1,024-token Laya window and question-option limits of **2–20**, refusing overlarge state or invalid choice counts. `:150-155` issues a generic **“Try compact scope”** recommendation even when the input was already compact. The owner-exported audition reported roughly **3,277** estimated tokens and 22/39 eligible model options; this is consistent with the actual projection code.

**Prescribed fix:** Introduce a **deterministic candidate-aware readiness/packing analysis** on the exact frozen decision packet, before owner admission. Provide transparent, auditable bounded evidence representations only if they preserve the question's decision-critical facts and canonical eligibility truth. Any model shortlist must include full-set provenance, omission reasons and an explicit statement when the full decision is **unsupported**, not pretend the chosen subset is the full eligible set. Single-option/too-many-option questions become genuinely unsupported or are handled by existing deterministic authority if already contractually permitted; never invent answers, hide options, silently truncate, weaken policy or quietly change the published eight-question rubric. Return accurate operator guidance when compact is **already** selected. Preserve canonical snapshots and receipts.

**Tests:** Exact snapshot including 1, 2, 20, 21, 22 and 39 choices; short and >1,024-token packets; standard and compact; unknown prices, capabilities and authority restrictions; snapshots/shortlist provenance unchanged; no Laya request when incompatible; valid small genuine decision reaches the worker. Preview and dispatch must evaluate the **same** frozen projection.

### DL-03b — The two “interrupted” cases were never necessarily attempted (`P1`, **corrects previous hypothesis**)

**Source-proven labeling bug:** `src/utils/governor/audition.ts:44-74` initially assigns **every** preview case `status: "interrupted"` with no answers. `runAudition:105-145` processes cases sequentially and **breaks** on the first blocked response. The unattempted later cases retain that initialized status; `:146-153` then marks the overall run partial. Thus the owner's two `interrupted` rows are **not proof that either execution began**, and the prior idea of a five-minute timeout was speculation. This is a more direct explanation.

**Prescribed fix:** Represent not-started, blocked-before-dispatch, skipped-after-upstream-block, actively-interrupted and completed as distinct facts in the run ledger and owner-facing UI; avoid declaring interrupted execution when there was none. Backward-compatible migration/display for persisted legacy `interrupted` values must retain the underlying raw record and expose uncertainty rather than retroactively assert execution. Extend evidence receipts with **dispatchStartedAt / dispatchAttempted** or equivalent immutable events without altering historical records.

**Tests:** Case 1 blocked, case 2/3 not attempted; abort before first, mid-case abort, policy change, transport failure and actual completed run; no manufactured partial completion; no false “0/21 answered” success attribution.

### DL-01/DL-02 — Candidate attribution and preview honesty (`P1`)

`src/pages/DecisionLab.tsx:94-170` tracks selected `candidateId` separately from `lab.runs.at(-1)` and uses the latter for **Latest audition**, resulting in Laya selection beside Luna's historical 100%. The data isn't necessarily corrupted; the visual attribution is ambiguous. The preview `:613-665` counts supported questions via raw `kind !== "unsupported"`, not final candidate-aware compatibility, and displays a cloud-style “admission ceiling / output cannot be capped” note for the zero-provider-cost local worker.

**Prescribed fix:** Label *every* score and latest run with immutable actual candidate identity/model/adapter and distinguish **latest overall** from **latest selected candidate**; clearly report Laya's blocked/no-answer outcome with no invented grade. Derive supported-question count from the frozen candidate plan, not raw question labels, and make spend and output limitations candidate-specific (local computation still has resource limits, but isn't a cloud paid-request forecast).

**Tests:** Luna→Laya→Luna selection, historical result persistence/reload, local zero-charge, cloud admission warnings, blocked/partial and completed results, unsupported choice count; candidate-specific compare.

### HU — Standalone Hub artifact buttons look dead because the inspector cannot mount (`P1`, **proven root cause**)

`src/components/HubWorkspace.tsx:1147-1158` wires **Inspect Files / Verification / Lineage** to `setInspector({artifactId,tab})`; however `:1224-1227` mounts `<ArtifactInspector>` only if **`inspector && project`**. The owner used a standalone Tesseract job (no Project), so click state changes but nothing appears. `src/components/HubMissionControlUI.tsx:132-163` already accepts `project?` and looks up `jobArtifactRecords(job)` when absent, but `:158-160` renders the **Files** tab only when `project` is present, otherwise falls through to the lineage panel. `ArtifactFilesPanel:166+` assumes a Project.

**Prescribed fix:** Render the inspector for standalone and Project jobs; implement a proper standalone Files panel reading **authorized, retained job artifact/workspace manifest and revision records**, not fictitious Project state. Preserve Project file behavior, immutable revision source, verification receipts and download permissions. Give meaningful empty states when files cannot be inspected, never a dead control or mislabeled lineage.

**Tests:** Mounted standalone Tesseract fixture clicks each action and inspects correct content, focus/close/escape; Project case parity; missing and stale artifact IDs; no workspace-source expansion; package revisions remain stable. This issue is ready for a surgical source fix, not another discovery sprint.

### HU — Task popovers anchored to board bottom, not selected task (`P1/P2`, **proven placement reason**)

`src/components/HubWorkspace.tsx:2602-2704` renders the task inspector inside Board; `src/styles/16-hub.css:150-153` uses `position:absolute; right:0; bottom:0; max-height:min(90%,820px)`. Hence opening a task near the top can place its inspector near the lower board, outside current scroll. Correct by measuring selected-task position or using a stable viewport-contained portal/drawer with focus restoration, clipping and keyboard support. Reuse existing inspector semantics; don't rely on scrolling to reveal a clicked panel.

**Tests:** Click top/middle/bottom DAG task in long/short layouts, keyboard/zoom/narrow viewport, scroll owners, inspector opens visibly without body-jump and no lost selected-task context.

### GEM-01 — Gemini Search evidence is rendered outside assistant bubbles on several surfaces (`P1/P2`, **shared concern, not Roundtable-only**)

- Shared representation: `src/components/ConversationEvidence.tsx:15-19` renders orphan/unmatched tool events with `ToolDisclosure`; `src/components/TurnBody.tsx:41-47` and `src/components/WorkLogPanel.tsx:127-151` use work-log/evidence IDs for genuinely interleaved tool activity; `src/utils/senders.ts:104-181,971-973` normalizes Gemini tool events for supported send paths.
- **Interact:** `src/pages/Chat.tsx:2001` places `InterleavedTurn` inside assistant content, but `:2039` places `ConversationEvidence` separately outside the assistant message bubble.
- **Projects:** `src/components/ProjectWorkspace.tsx:1250` and `:1275` have the same split.
- **Roundtable:** `src/components/RoundtableWorkspace.tsx:1202` and `:1206` do likewise.
- **Compare has a distinct omission:** `src/pages/Compare.tsx:260,353,1055+` renders reply text with `InterleavedTurn` but its answer/round data do not carry a structured evidence/tool-event record through the Gemini Compare reply path. Rendering a shared component alone **will not fix Compare**; the send result, persistence and replay need normalized events with correct per-provider attribution.

**Prescribed fix:** Implement one canonical assistant-turn presentation/normalized event contract: Gemini Search activity belongs **inside that assistant's response bubble**, in chronological order when provenance permits; unmatched/orphan disclosures belong to the same turn and must never float as sibling UI detached from its message. Keep provider-generated search/query and any citations separate from fabricated claimed research; never duplicate tool events, display another provider's search as Gemini's, move tool evidence to a different turn, or change cost receipts. Wire Compare's Gemini send/storage/replay to this representation. Reuse for all actual Gemini-hosting surfaces (Interact, Projects, Compare, Roundtable and any others found by an ownership scan); do not claim all surfaces host tools if their transport is text-only. Existing `tests/surface-parity/gemini-search-widget.tsx` is insufficient as cross-host placement proof.

**Tests:** Mounted fixtures in each applicable host: grounded with sources, search without returned sources, streamed/final replay, multiple consecutive assistant messages, Gemini alongside non-Gemini in Roundtable/Compare, reload and saved history, receipts anchored to own turn, accessibility/focus. One owner visual replay check after deterministic tests.

### NM — Research packet is inserted but a separate oversized qualification panel is always mounted (`P2`)

`src/App.tsx:1870-1878,1977-1997` correctly prepares a model-qualification packet in the destination prompt/composer (including Hub integration preset); `:3898` still independently mounts the large `QualificationDraftPanel` (`src/components/QualificationDraftPanel.tsx:15-27`). That's the observed duplicated/ugly draft placeholder. Remove the redundant block **only when insertion succeeds** and retain a compact, contextual, lossless research status / canonical facts / Send-to-Hub action. On insertion failure preserve a recoverable manual fallback. Research in Interact/Projects/Roundtable can prepare Hub Model Integration draft; no automatic send, execution, provider qualification or missing-source fabrication.

**Tests:** Each destination insertion, Hub handoff, exact model ID, evidence URLs and unknown fields, retry/de-duplication, a failed insertion fallback, prior draft retained, history/owner navigation; no paid request.

## 2. Source-confirmed architectural seams but visual/live acceptance still required

### HU viewport, artifact scroll, Add Role native select (owner finding, root not fully proven)

`src/styles/16-hub.css:44` gives `.hub-main` flex and `overflow:hidden`; `src/styles/55-v6823-stabilization.css:3-9` overrides hub main to `overflow-y:auto` and selectively absolutely expands artifact stage while iframe and stage can also scroll. Multiple scroll owners explain plausible sticky nested behavior; **exact height and interrupted wheel-scroll root needs mounted browser reproduction**. Contrast working Decision Lab workspace `[data-workspace-scroll]` with Hub's app-shell flex/height chain and measure actual `clientHeight`, scroll container owner and parent min-height. Restore one intentional scroll owner per stage, test expanded/collapsed artifact, body/focus restoration, and stage download. `55-v6823-stabilization.css` already bounds `.nj-add-row select` (`min(100%,240px)`); the native popup itself can still be OS-controlled. Distinguish select element width from OS dropdown flyout before reworking.

### Hub verification, repair and owner acceptance (preserve existing logic; correct evidenced gaps)

`src/components/HubWorkspace.tsx:1170-1179,1228` and `src/components/HubMissionControlUI.tsx:197-223` already implement an owner exception flow and readiness distinctions. Current source includes `tests/artifact-contracts/verification-truth.ts` plus recovery tests; this is not an empty subsystem. A Tesseract owner-successful animation with failed deterministic manifest/styling checks is **not automatically verified** and must not be forcibly marked passed. Preserve truth: allow owner-approved acceptance **with disclosed exceptions only under existing authority**; a failed mandatory verifier retains failure status; repair rounds bounded and attributable; avoid over-triggering global Needs Attention when autonomous work continues. First replay and inspect actual state-transition predicates; only change the implicated code and assertions. **Do not rewrite policy authority to make a blocked job look successful.**

### TAI stage and Apple voice picker (owner design direction; measured geometry pending)

`src/pages/TestLab.tsx:289-305`, `src/components/tai/TaiCompanion.tsx`, `src/components/tai/TaiConversation.tsx:90-145`, `src/styles/51-v681-tai.css:11-36`, and `src/styles/56-v683.css` own boxed central stage, wide select controls, and paid-consent layout. Move contextual explanation to left/adjacent pane, keep unboxed TAI central, position composer below, place settings/tools/readout peripherally, avoid clipped orb at normal/smaller size. Preserve the one-session/one-mic/controller authority and visible stop/paid consent. Voice options currently load lazily (`src/pages/TestLab.tsx:110-115`); verify Swift helper enumeration capability before promising additional installed voices. Apple fixture replay is not live Grok qualification; paid Grok needs separate owner authorization.

### RT and spending posture (respect accepted authority)

Roundtable responsive/composer/financial presentation cleanups and Hub spending copy/Full Send follow the inherited register and owner's acceptance limits. Do not change hard-stop, Advisory, or approved Full Send ceilings/meaning as a cosmetic maneuver; investigate the authority semantics if the UI adopts a three-choice control. Generic search layout must use **GEM-01 shared host strategy**, not a Roundtable-only CSS fix. Kimi model identity anecdotes are not sufficient evidence for rewriting provider attribution.

## 3. Issue → implementation → test matrix (builder starting queue)

| Rank | Owner symptom | Source locus / root confidence | Implementation | Concrete regression / residual owner gate |
|---|---|---|---|---|
| P0 | Launcher EPIPE and backend death | `scripts/locai-tai-services.mjs:75-79,114-132,167-173` **unhandled writes proven; crashing write unproven** | stream/process lifecycle safety; redacted health receipts | dead child and closed NDJSON socket fault injection, other route healthy; Mac restart/live check |
| P1 | Apple unavailable / Grok 502 | `TestLab.tsx:80-115`, adapters, launcher **dependent symptoms** | truthful availability/retry; broker fixture | dead launcher vs dead helper vs xAI errors; paid Grok owner-live pending |
| P1 | Laya packet 3,277 > 1,024 | `projection.ts:46-100`, `laya.ts:21-67` **confirmed** | candidate input plan & evidence truth | 1/2/20/21/22/39 choices, overflow and no silent omissions; live useful decision pending |
| P1 | Two “interrupted” cases | `audition.ts:44-74,105-150` **confirmed status initialization** | distinguish not-attempted from interrupted | case 1 blocked, later zero dispatch, actual abort replay |
| P1 | Luna 100% beside Laya | `DecisionLab.tsx:94-170` **confirmed attribution** | selected vs latest overall labels | Laya/Luna switching and reload; no false grade |
| P1 | Unsupported preview counted as supported | `DecisionLab.tsx:613-665` **confirmed counting mismatch** | compute from exact candidate plan | local blocked case truth / forecast |
| P1 | Hub Inspect/Verification/Lineage dead | `HubWorkspace.tsx:1155-58,1224-27`, `HubMissionControlUI.tsx:132-166` **confirmed standalone condition** | mount inspector and job-only files view | standalone + Project mounted click/contents/escape |
| P1 | DAG inspector appears below | `16-hub.css:150-153` **confirmed bottom anchor** | task/viewport-aware panel | long DAG and narrow screen geometry |
| P1 | Gemini Search outside response | `Chat.tsx:2001,2039`, `ProjectWorkspace.tsx:1250,1275`, `RoundtableWorkspace.tsx:1202,1206` **confirmed DOM placement** | shared inside-turn evidence | each Gemini-hosting surface replay; no unlinked float |
| P1/P2 | Compare Gemini tools absent | `Compare.tsx:260,353,1055+` **confirmed data omission** | normalize + retain compare tool events | independent provider/turn attribution and reload |
| P2 | Duplicate model research panel | `App.tsx:1977-1997,3898` **confirmed duplicated UI** | contextual inline receipt/fallback only | all destinations, Send-to-Hub, failure |
| P2 | Hub height/scroll/flyouts | `16-hub.css:44`, `55-v6823-stabilization.css:3-9` **likely mixed scroll; browser pending** | fix measured scroll owner/height chain | maximized/narrow, artifact expand/collapse, native flyout |
| P2 | TAI central stage clipped, wide selectors | `TestLab.tsx:289-305`, TAI components/styles **owner visual** | contained stage composition only | responsive voice/typing + owner visual; preserve stop |
| P2 | Roundtable polish / cost signals | inherited `V6_8_2_3_ISSUE_STATUS.md` **previously accepted with deferrals** | surgical remaining fixes | parity and status receipts, no hard-stop regression |

## 4. Gates and qualification changes to the approved plan

1. **P0 is already source-informed by this document.** Builder records source reconciliation, test baseline and only *unproven causal reproduction* (e.g. exact EPIPE stream and Mac UI geometry), rather than rediscovering known file/function mappings. Document any line drift.
2. **Gate A — launcher and Governor:** Start with stream protection, degraded availability and Laya admission/status semantics. Prove actual dispatched vs skipped metadata. Keep typed decision evidence/provenance intact. Check both death of helper and death of subscriber.
3. **Gate B — Hub/research functionality:** Surgical standalone inspector root fix and job-file source handling; DAG task placement; replay Hub acceptance and bounded repair semantics. Remove duplicate qualification UI without losing prompt or return path.
4. **Gate C — surface-wide presentation:** Implement GEM-01 across **Interact, Projects, Compare, Roundtable, and any additional actually supporting Gemini tool events**. Then measured Hub viewport/scroll, Roundtable density, TAI stage/controls. Owner visual gates remain pending until smoke.
5. **Gate D — release qualification:** Map new tests into existing suites rather than indiscriminately expanding global runtime. Targeted tests per gate, **one full final grid**, source hash, version/changelog, change receipts, build-state and ZIP. Do not claim owner-live Grok, new local Governor accuracy, or Mac Swift warnings cleared from Linux fixtures.
6. **Deliverables:** Preserve existing agreed checkpoint scheme—inline self-contained bundles after Gates A and C, final version-bumped source ZIP and bundle, root-cause/test ledger, docs and release notes. The final report must explicitly state any unclosed issue and the owner acceptance dependency. Leave original build plan and owner-approved scope intact.

## 5. Stop conditions / explicit non-goals

- No new Qwen, Apple Foundation Model, or other Governor candidate integration in 6.8.3.1.
- No shrinking the eight-question rubric or silently removing candidate options to make Laya score higher; no fake verified result or synthetic file-count provider success.
- No TAI production navigation, execution or spending authority; no v6.9 Welcome migration.
- No Radial Send To redesign or Gallery promotion. Its owner visual acceptance is retained.
- No paid xAI or other provider tests without explicit owner consent; no secret in browser logs/receipts; no auto billed reconnect.
- No source guessing about exact `EPIPE` triggering stream, frontend layout pixel root or provider broker beyond the proved evidence. Mark uncertainty and reproduce it narrowly.
- Keep already-passing v6.8.2.3/v6.8.3 regressions, accepted financial posture, artifact truth, model registry and owner ledger intact.

**Auditor's conclusion:** This addendum closes the *source-discovery* gap that made the previous build plan premature. It does **not** claim code fixes or final tests have already run. Claude's task is now to apply documented corrections, prove the few unconfirmed runtime links, run meaningful regressions, and honestly qualify the final package.
