# LocAI / TAI — Project State, Constitution & Owner Decision Register

**Canonical product/architecture continuity reference** · refreshed **2026-10-13**  
**Promoted from the owner-provided 2026-10-12 _LocAI — Project State & Architectural Direction_ (“the Constitution”).** This revision consolidates owner decisions without making a second roadmap or claiming all historical handoff text is reproduced verbatim. The original long-form Constitution and October 9 master/October 5 TAI handoffs remain historical rationale, not separate live instructions.  
**Source status:** DOCUMENTATION — owner decisions and verified/reported status, **not** code, RELEASE certification or authorization to implement.  
**Repository:** private [LocAI-Studio](https://github.com/tylerboor-gif/LocAI-Studio). **Current actionable issue register:** [Issue #1](https://github.com/tylerboor-gif/LocAI-Studio/issues/1) and linked component tickets.

> **North star:** LocAI owns the user's work, tools, evidence, permissions and execution. **TAI** is the persistent, conversational way to use those capabilities. **One conceptual Intelligence Governor** can make evidence-grounded judgments about what to do and where to do it; **deterministic LocAI** independently enforces what can actually happen and what can spend. Models are replaceable. The owner retains final consent and acceptance.

## 2026-10-17 remote Gate D integration continuity — STOP FOR OWNER REVIEW

On the existing v6.8.4.3 branch, the owner authorized authoritative patch integration from 2e2738b, preserving A–C/E–F and all earlier evidence. Gates I/II/III are independently pushed as bd8cd93/a367cde/25eb126. Remote-verified jobs perform executable work provider-hosted, transfer only an excluded/bounded source archive and return byte-bound checkpoints; native bounded grants cover ordered gates, WIP remains INCOMPLETE, failed publication is recoverable and visibly distinct from verification. Local-lane publishing remains denied because the unchanged Node guard is not OS isolation. Remote receipts are model-controlled environment evidence, not independent qualification. Real Mac/hosted provider smoke remains pending; no paid calls or live product PRs were made.

29 final focused files latest PASS; version/typecheck/clean build PASS. Lint debt remains inherited FAIL 295 errors/194 warnings, with no bounded path/rule increase. Exact source fingerprint, current issue dispositions, evidence and owner review gates are in the existing v6.8.4.3 HANDOFF.md, REMOTE_SOURCE_IDENTITY.json and V6_8_4_3_ISSUE_STATUS.md. No separate roadmap or policy authority is introduced. The qualified baseline and historical R1/R2 failures are preserved. STOP after engineering delivery; only the owner may subsequently authorize qualification/integration. v6.8.5 remains separately scoped, not implemented here.

## Historical 2026-10-16 engineering continuity — v6.8.4.3 partial candidate

Owner authorized the source-audited build plan under docs/build-contract/v6.8.4.3/OWNER_PLAN.md, from exact R2 delivery 3eabef2. This records implementation evidence, not new owner acceptance. Frozen source 85dbf84807ec656b6faa95e037786085db7fdfc5; qualified baseline c856114 unchanged. R1/R2 failed qualifications remain immutable. GitHub-native issues are fixture-tested; native Mac acceptance pending. Publisher lane is PARTIAL / LIVE BLOCKED: existing Node verification guard is not OS/filesystem isolation, so automatic publication cannot trust a host journal as immutable against untrusted verification. Owner-approved isolation follow-up or explicit scope disposition is required; no policy weakening or native v6.8.5 scope expansion implied.

See HANDOFF.md and scoped V6_8_4_3_ISSUE_STATUS.md for focused tests, lint debt (295 errors/194 warnings), review gates and remaining work. Decision Lab interface/quality separation is a versioned read-only interpretation, not historic regrading or proven rubric bias. v6.8.5 is the separately authorized native Capability Broker build; Opus 5.5 holds the v6.8.5 builder role (corrected 2026-10-17; this sentence previously named Fable, which remains a supported LocAI model). Issue #1 remains navigation only. Owner smoke, independent full qualification, baseline integration and official release are separate authorities; none is automatic.

## 0. There is only ONE live owner decision register

This document **is** the product/architecture decision register and standing future-state reference. Do **not** create `ROADMAP_vNext.md`, `MASTER_HANDOFF_latest.md`, `DECISIONS_FINAL.md`, a competing “Constitution”, or another global planning file every build.

**Different existing files have different jobs:**

| Canonical authority | What belongs there | What does NOT belong there |
|---|---|---|
| **This file** | Long-lived owner decisions, rationale, open product choices, short date-stamped current-state checkpoint and links | Full test logs, repeated release-by-release status, long implementation plans |
| [Issue #1](https://github.com/tylerboor-gif/LocAI-Studio/issues/1) and individual issues | Actionable backlog, scope, due sequencing, individual owner smoke/acceptance and RCA updates | Alternative product constitution or a detached architecture |
| [`docs/LocAI_ARCHITECTURE.md`](../LocAI_ARCHITECTURE.md) | Current *implemented* structural seams, source and controller boundaries | Parallel vision document |
| [`docs/LocAI_CONTRACTS.md`](../LocAI_CONTRACTS.md) | Code-level/financial/API invariants and implementation contracts | Independent roadmap |
| [`docs/LocAI_CODEMAP.md`](../LocAI_CODEMAP.md) | Files, owning modules, test pointers | Policy or owner acceptance |
| [`docs/LocAI_HISTORY.md`](../LocAI_HISTORY.md) | Historical chronology, version lineage | Latest-live-branch instructions |
| [`BUILD_STATE.md`](../../BUILD_STATE.md), [`RESUME.md`](../../RESUME.md) | Exact builder source, qualification and immediate handoff for **the branch you're reading** | Global TAI/Governor north star |
| `docs/build-contract/` and `docs/qualification/` | Immutable per-release scope, tests, source SHA, receipts | A second maintained roadmap or claim of owner PASS |

**Evidence precedence:** owner's actual observation and explicit acceptance → actual checked-out code and read-only source audits → frozen qualification/receipts and exact commit identity → latest owner decisions in the relevant GitHub issues → this architectural interpretation → dated historical handoffs. Differences must be **surfaced**, not silently reconciled. This is a documentation-priority rule, **not a way to override deterministic policy or economic authority**.

**Status words (never collapse them):** DECIDED (owner directive); OWNER-OBSERVED / OWNER ACCEPTED; SOURCE-VERIFIED; BUILDER-REPORTED / CANDIDATE; DESIGN-EXPLORATION; FUTURE / REQUIRES AUTHORIZATION; UNKNOWN / NOT RUN / PROVIDER-LIVE PENDING; RELEASE only after applicable gates. Newer decisions supersede older planning statements; old receipts stay intact.

## 0.5 Owner clarification — no dogmatic build contracts (2026-10-13)

**Owner preference / standing working agreement:** Requirements and written build plans communicate **intent, acceptance outcomes, and current evidence**, not a closed universe of implementation choices. Avoid treating every word such as “must,” “always,” or “never” as a self-executing technical design. Models, provider APIs, UI interaction patterns and project needs evolve. Where the owner's desired outcome can be met better by a different, evidence-supported approach, **the planner or builder should surface the reason, tradeoff, proposed adaptation, and actual proof to the owner**, rather than blindly complying with outdated wording or silently deviating. This includes correcting mistaken owner technical assumptions after independent RCA. Incomplete historical documentation may be amended or superseded *openly*.

**Distinguish flexible product/engineering decisions from real enforcement:** Specific owner consent, privacy/egress, actual permission and authorization checks, financial Hard Stops and model/provider constraints, immutable historical records and truthful qualification **remain binding until deliberately changed through the applicable authority**. “Flexible” does not license an agent to spend automatically, bypass a guard, reclassify untested work as passed, or erase evidence. Where those boundaries genuinely conflict with an objective, pause the affected action and request the smallest useful decision—don't halt unrelated safe investigation or manufacturing of an alternative proof.

**For builders:** state the outcome, constraints and acceptance evidence first; document reasonable options. Prefer targeted tests and measured tradeoffs. If a literal build-plan step becomes technically counterproductive, explain and propose a specific replacement. Amend this single decision register and the existing issue with the **approved** exception. Avoid spawning a new plan/handoff file or another version just to reconcile prose.

## 1. Short operational checkpoint — 2026-10-19 (dated, not perpetual)

The following is a **snapshot**, not guaranteed live state. Verify GitHub branch SHAs and actual Mac version before planning implementation.

- **Baseline:** `main` holds v6.8.5 at `0a557f3` (owner-reported qualified 291/291).
- **v6.8.5.1 (TAI sees one owner-approved image, and product cleanup):** an engineering candidate on `claude/modest-heisenberg-7qgcqn` per `docs/build-contract/v6.8.5.1/BUILD_PLAN.md`.
  - It stops at GATE F REVIEW HOLD for owner acceptance and separate qualification.
  - The owner's decisions for it are in that folder's `GATE_A_DELTA.md` §7: Vision Evidence surface, D1 Spotlight route, dropped images held, #65 attribution. The camera direction changed (D24 below).

### Earlier snapshot — 2026-10-17 (historical)

- **Baseline:** `main` holds the v6.8.4.3 baseline the owner designated as qualified for v6.8.5 work, at `de3a459fedb370fd32a548bbc31a0e2fc594ea8b`, including the remote-verified Gate D lane (imported at `bd8cd93`). Its D5 live publisher run is **not authorized**; local-lane publishing stays denied.
- **v6.8.5 (TAI native nervous system):** owner-authorized build per `docs/build-contract/v6.8.5/BUILD_PLAN.md`, builder Opus 5.5, on its own `claude/…` branch named in that branch's `RESUME.md`. ENGINEERING IN PROGRESS; owner Mac loops A/B/C and final acceptance, then separate qualification. Owner decisions for it are D14–D24 in §7.
- **Machine:** Mac mini M2 Pro 16 GB, macOS Tahoe 26.5.2 (25F84), Apple Intelligence on, Command Line Tools only, Swift 6.3.3, Node 24.14.0.

### Earlier snapshot — 2026-10-13 (historical)

- **v6.8.3.3:** Owner accepted mini TAI, Gallery radial preview, retained Tesseract/Global Ledger outcomes with actual verifier exceptions. Cloud-Luna's final qualified product commit `94815e9994ea1eb04b2b29730e02a56bacd049e9` passed **216/216** uncached mandatory tests; Cloud-Sol then integrated source into the stable GitHub branch, preserving matching tracked non-documentation files and historical receipts. GitHub's **default branch remains named `v6.8.3.2`**, even though its content is the newer integrated v6.8.3.3 baseline. Qualification, owner acceptance and official RELEASE are **distinct**; no release tag or unconditional provider-live proof is implied. Source checkpoint: [`BUILD_STATE.md`](../../BUILD_STATE.md) on appropriate branch and [final qualified evidence](../qualification/v6.8.3.3/final-qualified-grid/README.md).
- **v6.8.3.4:** Cloud-Sol's development branch `feat/v6.8.3.4-capability-tai-radial-hub` completed scoped Gates A–D (Haiku 5.5 + xAI Imagine Video 1.5 Lite, TAI Voice & Behavior/visual states, Gallery radial production promotion, Hub inspector changes). Final clean full grid at frozen source `ff03fbbd71f85de925f623a9b0473a52831ec160` reported **223 executed / 222 passed / 1 failed**, a frozen historical economics snapshot impacted by new-model pricing inventory. **CANDIDATE / BLOCKED**, not accepted release; there must be a scoped RCA/qualification correction without altering historical price truth. [Full report on candidate branch](https://github.com/tylerboor-gif/LocAI-Studio/blob/feat/v6.8.3.4-capability-tai-radial-hub/docs/qualification/v6.8.3.4/gate-e/FINAL_REPORT.md).
- **Owner smoke (2026-10-13):** **Apple local voice visualization OWNER ACCEPTED** for genuine microphone-on red neural indication and visibly distinct real Apple TTS playback activity, witnessed on owner's Mac. This is **not** proof Apple is running an LLM; its responder remains the disclosed local fixture. Grok Realtime **vocal visualization OWNER ACCEPTED** after a real owner-paid xAI voice session on 2026-10-13; this does not qualify every tool, entitlement or provider invoice. See [#30](https://github.com/tylerboor-gif/LocAI-Studio/issues/30), [#31](https://github.com/tylerboor-gif/LocAI-Studio/issues/31), [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46).
- **Owner smoke follow-up (2026-10-13, new evidence):** Grok Realtime actual speaking/mic neural visuals **OWNER PASS**; additional xAI voices absent from Test Lab because adapter returns only Eve, while one-minute consent cap and elapsed readout are present and client-enforced. Grok Imagine Video 1.5 Lite produced **one successful paid video** with owner-observed plausible price display (not every mode/tier or reconciled vendor invoice). Haiku 5.5 additional paid validation **deliberately deferred by owner** until its incomplete effort/tool controls and misleading temperature display are corrected. Gallery radial's new click currently builds a routing receipt; the existing real Gallery source handlers only run from a second “Open unsent draft” action; need completed draft handoff, not new radial design. Universal Composer future-state Start/Stop relocation is recorded under [#37](https://github.com/tylerboor-gif/LocAI-Studio/issues/37). Source RCA and dispositions: [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46), [#39](https://github.com/tylerboor-gif/LocAI-Studio/issues/39), [#19](https://github.com/tylerboor-gif/LocAI-Studio/issues/19). This does not promote the overall CANDIDATE/BLOCKED build.
- **Further v6.8.3.4 owner observations:** [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46) is the **running corrective intake**, not an implementation authorization: radial placement below Favorites/Collections, incorporate still-supported old xAI/OpenAI Gallery actions into shared radial and retire *only* legacy Forge/unComfy **Gallery controls**, restore Alibaba/Z.ai tints; pre-existing Hub returning to blank Board rather than existing Stage 1 draft; retire the obsolete Test Lab radial demo **after** corrected production Gallery acceptance. Keep the radial **design locked**. TAI image-drop was deliberately not part of v6.8.3.4.
- **Local models:** Laya and Llama retired from active application choices in v6.8.3.3, **not proven removed from the owner's Mac disk**. An owner-supervised exact-model/process/cache inventory must precede weight deletion. Reusable Ollama/MLX adapters, historical auditions and receipts survive. [#14](https://github.com/tylerboor-gif/LocAI-Studio/issues/14).

**Do not use this summary as a substitute for current Github source and owner findings.** Record the *next* short checkpoint in this same section when major owner decisions change, but leave release details in their existing versioned evidence folders.

## 2. Standing product principles and the Jev-era insight

**Standing / DECIDED:** private by default; local first and free first **when qualified**; provider neutral; user-owned archive/workspace; explicit data egress and tool/file/microphone/spend consent. Free-first is an optimizer preference, **not** an arbitrary prohibition on explicitly approved paid operations. “Unify plumbing, not personality.” “The tabs are replaceable. The spine is not.”

The Intelligence Governor idea accelerated around the Jev/decision-model discussion because LocAI already had something other assistants lack in one workspace: **actual model/provider/tool/skill capability registries, versioned pricing, preflight eligibility, request and settlement receipts, latency/usage telemetry, artifacts, verification/repair outcomes, owner grading and history**. These are valuable **decision-time evidence**, not decorative metadata.

The end-to-end ambition is to select and coordinate the eligible tools and models most likely to deliver the user's intent **at reasonable quality, elapsed time, privacy exposure and total cost**. This may involve deterministic reflexes, a local model, optional specialist judgment, or explicit cloud escalation—but no AI call for an obvious deterministic decision merely to demonstrate intelligence.

Do **not** paste all raw logs into every Governor prompt. Scope/retrieve relevant source-aware facts; distinguish provider-advertised capability, independently benchmarked claims, LocAI-observed outcomes and owner judgments; bound token budget and preserve as-of chronology. A future observed outcome cannot leak backward into a historical audition case.

## 3. Authority stack — one conceptual TAI/Governor, one deterministic LocAI

```text
Owner intent — type, speech, image/drop, expert workspace
       ↓
TAI interaction + one conceptual Intelligence Governor
       • recognize intent, choose appropriate evidence and eligible options
       • deterministic reflex where safe, replaceable model judgment where useful
       • weigh quality, latency, privacy, cost and actual outcome evidence
       • explain/recommend, abstain, ask, or escalate
       ↓
Existing LocAI deterministic execution / economic authority
       • exact model/tool/transport capability and auth; scope and consent
       • data egress, mic capture, Hub execution, provider and file permissions
       • approval, budgets, hard ceilings, reservation, request broker
       ↓
Existing LocAI Generate / Interact / Projects / Compare /
Roundtable / Hub / Gallery / tools / providers
       ↓
Actual outputs, verification, owner acceptance and canonical Ledger receipts
       ↓
TAI responds conversationally with traceable outcome and any uncertainty
```

**Binding invariants:**
- A model recommendation never grants extra permissions, provider spend, shell access, autonomous Hub execution or an otherwise ineligible tool. A persona/system prompt does not elevate authority.
- **Only one canonical** capability registry, pricing/source-of-truth, ledger, spending/broker/consent and evidence history. No parallel Governor payment subsystem or second unreviewable executive brain.
- Model uncertainty, unsupported input, unavailable worker, unknown charge, provider failure, incomplete verification and missing owner acceptance are truthful first-class states; **Unknown ≠ free, supported or PASS**.
- Advisory targets remain Advisory. Explicit Hard Stop and independently approved ceilings stay enforced. Full Send cannot override hard authority. Retained financial settlement **never changes** because the owner accepted an artifact.
- Decision Lab's Luna/OpenAI Decisions baseline remains a **reference**, not a permanent production Governor or blanket approval of its judgments.

## 4. Intelligence model strategy — keep the question open

**Owner direction toward v6.8.4:** prioritize a **capable local generative text model** as the first candidate for both natural TAI dialogue and structured Governor decisioning, on the Mac mini M2 Pro **16 GB**. **Two separate, honest qualifications** are required:

1. **Governor:** same authentic historical LocAI evidence projections, option counts, frozen Decision Lab rubric, exact candidate/protocol identity, abstention, speed, RAM and owner grade. Do not weaken the rubric to make a fluent conversational model win.
2. **TAI conversation:** on-device Apple STT → locally selected language model responder → coherent original answer → Apple TTS, with measurable time-to-first-audible-response, memory/CPU contention, barge-in and truthful tool/receipt claims. Apple STT/TTS alone has *no reasoning brain*.

**Not decided:** a specialist decision-only model that must live simultaneously alongside the conversational LLM. The Governor is an **architectural role, not a required second resident model**. Try the deterministic-first / one-language-model architecture, then add a specialist only if real workload evidence outweighs complexity and latency/memory cost. Laya's tiny evidence/choice envelope was a **workload compatibility failure**, not evidence that all typed decision models are inherently worse.

**Desired everyday behavior:** locally hosted, zero provider-call charges for ordinary conversation; current/free search and approved LocAI tools where actually available; selectively consented Grok realtime/API for premium demos or cases that earn cloud cost. No fabricated current-web knowledge, reminders, completed work, autonomous access or unrequested paid fallback. Full Alexa/Siri-class everyday capability plus genuine artifact-producing LocAI delegation is a **future objective**, not already implemented.

## 5. TAI presentation, voice and visual decisions

**Standing future target:** one persistent TAI session with full-stage and mini presentation of one coherent composer, available throughout LocAI, while expert surfaces remain independently usable. v6.9 is the **TAI-first Welcome/front door** milestone, **not** an automatic native Electron/Tauri packaging project. Preserve the existing Welcome's randomized Gallery images, metadata and rotating taglines until owner determines their destination.

**Voice / behavior prompt:** the v6.8.3.4 candidate introduces a Test Lab-only **Voice & Behavior / System prompt** editor **inside the existing Voice & Session rail**, with a bounded owner style overlay and immutable tool/privacy/financial restrictions. Saving text causes **no automatic API call, session reconnect, inference or spend**. Grok applies it on next separately authorized start; Apple helper does not consume prompts until a qualified local LLM responder exists. Owner has not automatically accepted every Grok live claim. [#44](https://github.com/tylerboor-gif/LocAI-Studio/issues/44).

**Accepted baseline visuals:** v6.8.3.4 **Local Apple and Grok Realtime actual Mac mic/listening and speech-active playback visual states owner PASS**; this is acceptance of the observed visuals, not every transport/tool/accounting scenario. Mic red means *actual capture*, not permission granted. Speaking uses real playback start/progress/end where available; no fake phoneme-level synchrony; simultaneous mic and playback may coexist.

**Future event-horizon study [#43](https://github.com/tylerboor-gif/LocAI-Studio/issues/43):** Owner currently favors **TAI visual concept 1**: restrained luminous neural core and legible listening/processing/speaking/interrupt/idle states, with subtle hex-background field response. Concept 2's environmental presence is inspiration, not blanket acceptance of denser animation; concept 3 was **too busy**. Explore **stronger truthful pulses and ripples while TAI audibly speaks**, fade naturally when playback stops, no hard square edge, no UI text/control distortion; preserve mini/full, dark/light and reduced-motion/GPU tiers. **No final mockup/implementation approval as of 2026-10-13.** This enhancement does **not reopen** the accepted Apple visualization.

**Global Ledger design [#41](https://github.com/tylerboor-gif/LocAI-Studio/issues/41):** Owner wants richer visual economics—spend over time, provider/model attribution, outcome/value per task and **estimate vs provider actual vs derived vs unknown**—using restrained glass/typography and **canonical provider color tints**. Reject loud rainbow/psychedelic generic B2B dashboard styling. These are exploratory presentation directions, **not** new settlement authority, model pricing, chart mockup implementation approval or a failure of accepted Tesseract financial truth.

**Voice state ≠ model authority.** TAI neural visualization describes observable application events, never exposes a fictional “literal train of thought”; speaking fluency cannot prove Governor judgment quality. User keeps mic, privacy, money and interruption control.

## 6. Radial Send-To — LOCKED visual primitive, distinct consumers

**Owner decision:** the existing approved **single shared Radial Send-To engine and interaction design are LOCKED. DO NOT redesign or clone it.** Provider sectors, destination ring, source slots, hover/keyboard/cancel and actual capability-filtered *unsent drafts* remain a common primitive. No selection auto-uploads, generates or spends.

**Gallery production candidate (v6.8.3.4):** Owner calls the promoted radial **“almost perfect”** but correction/acceptance remains open [#19](https://github.com/tylerboor-gif/LocAI-Studio/issues/19), [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46). Put dial **below Favorites/Collections**, keep image at top; migrate all supported old xAI/OpenAI Gallery actions to actual provider sectors, retire only legacy Forge/unComfy **Gallery buttons** (not underlying services/history), restore Alibaba and Z.ai previously accepted provider tints; keep distinct Favorites versus many-to-many Collections, real prompt/date pencil editing and real source media/provenance. Remove obsolete Test Lab Radial preview navigation **after corrected Gallery owner acceptance**, not before the reference has served its purpose.

**TAI drop [#33](https://github.com/tylerboor-gif/LocAI-Studio/issues/33):** separate work **before v6.8.4**, *not* a missing v6.8.3.4 implementation: drop validated local image onto TAI main stage, show **same dial** with condensed image at center (Gallery remains neutral center), route only to eligible actual destinations as **unsent drafts**; picker alternative, failure/cancel, no auto paid provider calls. Keep this feature separate from the obsolete Test Lab Radial preview.

## 7. Recorded owner decisions — compact register (latest directions)

**Purpose:** Stable decisions, not duplicate feature tickets. For implementation detail, open the linked issue. A DECIDED item does **not** mean SHIPPED.

| ID | Owner decision / rationale | State · next evidence |
|---|---|---|
| **D01 · spine** | Local-first, provider-neutral, user-owned artifacts and evidence; consent and spend truth above demos. | **STANDING.** Any model/provider onboarding must respect it. |
| **D02 · one Governor** | TAI is the interface to one conceptual evidence-grounded decisioning layer; LocAI deterministic authorization remains independent. | **STANDING.** Production decision authority requires separate proof/owner gate. |
| **D03 · dual-role local** | First v6.8.4 audition targets a local generative LLM for Governor judgments **and** true spoken dialogue; separately qualify each role; avoid default two resident models on 16 GB. | **DIRECTION / NOT YET QUALIFIED.** [#15](https://github.com/tylerboor-gif/LocAI-Studio/issues/15), [#18](https://github.com/tylerboor-gif/LocAI-Studio/issues/18). |
| **D04 · model intake** | Model is integrated only when exact provider ID, input/tools/settings, valid wire, every **eligible** selector, published/tiered pricing, authorization, receipts and Ledger are in truthful parity. Unknown never $0. | **RELEASE GATE.** [#45](https://github.com/tylerboor-gif/LocAI-Studio/issues/45). |
| **D05 · Voice & Behavior** | Test Lab's existing Voice & Session rail houses owner-editable system style; editing must not trigger billable actions; future local model inherits behavior layer. | **v6.8.3.4 BUILDER-REPORTED; owner-paid Grok smoke pending.** [#44](https://github.com/tylerboor-gif/LocAI-Studio/issues/44). |
| **D06 · radial frozen** | No new radial engine or visual redo. Gallery graduated dial needs owner-smoke corrections; TAI image drop reuses same engine with image-centered variant. | **GALLERY CORRECTIVE INTAKE.** [#19](https://github.com/tylerboor-gif/LocAI-Studio/issues/19), [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46); **pre-6.8.4** [#33](https://github.com/tylerboor-gif/LocAI-Studio/issues/33). |
| **D07 · Apple visuals** | Apple hot-mic red and distinct speech-active visualization approved on actual owner Mac; stronger speech-driven visual response is additive later. | **OWNER ACCEPTED (Apple and Grok observed realtime visuals); separate vendor-billing/tool coverage NOT fully verified.** [#30](https://github.com/tylerboor-gif/LocAI-Studio/issues/30), [#31](https://github.com/tylerboor-gif/LocAI-Studio/issues/31), [#43](https://github.com/tylerboor-gif/LocAI-Studio/issues/43). |
| **D08 · event horizon** | Prefer restrained TAI concept 1; optional subtle environmental hex distortion + stronger audio-grounded pulses. Concepts 2/3 not approved as implemented design. | **VISUAL STUDY / MOCKUP APPROVAL REQUIRED before implementation, pre-v6.8.4.** [#43](https://github.com/tylerboor-gif/LocAI-Studio/issues/43). |
| **D09 · Ledger visuals** | More meaningful evidence-rich charts, **authentic provider accents**, restrained glass, financial confidence clearly visible. No independent pricing/settlement changes. | **DESIGN EXPLORATION ONLY.** [#41](https://github.com/tylerboor-gif/LocAI-Studio/issues/41). |
| **D10 · Hub navigation** | Incomplete selected draft should reopen Stage 1 identity/goal configuration rather than blank Board; do not duplicate jobs or auto Plan/spend. | **OWNER OBSERVED PRE-EXISTING BUG, RCA PENDING.** [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46). |
| **D11 · local weights** | Retired Laya/Llama source choices ≠ deleted Mac files; inventory processes, exact Ollama and HF/MLX caches, then ask owner before targeted deletion; historical grades/receipts remain. | **OWNER MAC MAINTENANCE PENDING.** [#14](https://github.com/tylerboor-gif/LocAI-Studio/issues/14). |
| **D12 · v6.9** | TAI-first Welcome + one global composer/session, with voice recording Start/Stop presented by the canonical Universal Composer (full/mini as appropriate) and always-available Stop, truthful mic/paid consent; preserved Gallery/metadata/taglines, inspectable expert surfaces; native packaging separately gated. | **PRODUCT TARGET, NOT SHIPPED.** [#37](https://github.com/tylerboor-gif/LocAI-Studio/issues/37). |
| **D13 · scope rhythm** | Small independent Git checkpoints, targeted testing during development, one frozen full grid; preserve acceptance/evidence, no unapproved paid calls, no silent RELEASE promotion. Owner is PM/hobbyist, **not responsible for building/debugging code**. | **STANDING WORKING AGREEMENT.** Release reports and qualification receipts are distinct from this register. |
| **D14 · watchable agents** | No agents in the owner's local files that he cannot watch. | **DECIDED 2026-10-17 (v6.8.5 plan).** |
| **D15 · OS posture** | Stay on macOS Tahoe 26.5.2; build so macOS 27 features plug in later as additive capabilities, never a redesign. | **DECIDED 2026-10-17.** LocAI sees capabilities, not OS versions. |
| **D16 · signing** | No Apple Developer account before v6.8.5; native bundles sign with a free self-signed identity (`LocAI Local Code Signing`), ad-hoc fallback disclosed. | **DECIDED 2026-10-17.** Grant persistence is a Mac loop A VERIFY. |
| **D17 · one persona, one memory** | One master persona and one master memory for TAI, whichever brain runs. | **DECIDED 2026-10-17.** v6.8.5 M2/M7. |
| **D18 · visible instructions** | Every model-facing instruction visible in settings; load-bearing ones read-only with a stated reason. | **DECIDED 2026-10-17.** v6.8.5 M2 instruction registry. |
| **D19 · silent records** | TAI does not explain himself aloud; every action and decision leaves a record. | **DECIDED 2026-10-17.** v6.8.5 M5 decision records. |
| **D20 · always-on** | Always-on is testable in Test Lab now and default in the web UI by v6.9. TAI's own expression shows he is listening, not a separate light. | **DECIDED 2026-10-17.** v6.8.5 M9. |
| **D21 · consent ladder** | The owner uses Chrome's "allow once" microphone posture; a macOS permission is not consent, LocAI's consent ledger is, and it is part of the trust ladder. | **DECIDED 2026-10-17.** |
| **D22 · telemetry privacy** | Telemetry keeps full prompt and response text locally only, with export and clear controls. Raw ambient audio is never stored. | **DECIDED 2026-10-17.** v6.8.5 M4/M9. |
| **D23 · selector** | Apple Intelligence standalone; Qwen + Apple Intelligence hybrid is the default local option; Qwen + Apple voice kept as the control. | **DECIDED 2026-10-17.** v6.8.5 M3. Refines D03: Apple's model is OS-managed, its cost is measured (benchmark suite 7). |
| **D24 · camera** | Camera built behind a swappable image-source layer and smoke-testable by the owner, but not usable by TAI in v6.8.5. | **DECIDED 2026-10-17.** `taiCameraUse = false` in Swift and TypeScript. **AMENDED 2026-10-19 (v6.8.5.1 Gate B, owner-approved):** TAI may see one camera frame or window/display capture that the owner asked for, previewed and confirmed. It is SHA-256-bound, single use, discarded after one answer, and the receipt holds scalars only. TAI's own camera use stays off (`TAI_CAMERA_USE = false`). |
| **D25 · one TAI, governed brains and senses** | **Revisable architecture direction:** TAI owns one conversation/persona/memory/evidence thread; AFM and Qwen are complementary, replaceable intelligence routes; LocAI Voice/Senses provide consented native observations. Qwen may interpret eligible Apple-produced facts and, once proved for the exact checkpoint/runtime, authorized image pixels; AFM only receives supported compatible evidence. Model-proposed tool operations do not grant themselves authority: the existing LocAI Governor/broker and deterministic consent, privacy, financial and execution gates remain in charge. No second TAI, shadow tool substrate, ambient surveillance or implicit cloud egress. | **OWNER-APPROVED DIRECTION 2026-10-19, NOT IMMUTABLE OR IMPLEMENTED.** Exact model/runtime and owner-Mac evidence required; [#59](https://github.com/tylerboor-gif/LocAI-Studio/issues/59), [#65](https://github.com/tylerboor-gif/LocAI-Studio/issues/65), [#58](https://github.com/tylerboor-gif/LocAI-Studio/issues/58). |

## 8. Next milestones — precedence only; details live in issues and plans

**Now:** finish **v6.8.3.4** owner smoke and issue [#46](https://github.com/tylerboor-gif/LocAI-Studio/issues/46), source-RCA historical economics snapshot failure, one separately authorized final complete qualification when ready; **do not undo accepted Apple/Grok vocal visuals or redesign radial**. Do not silently merge an unaccepted candidate. [v6.8.3.4 contract](https://github.com/tylerboor-gif/LocAI-Studio/blob/feat/v6.8.3.4-capability-tai-radial-hub/docs/build-contract/LocAI_v6.8.3.4_CAPABILITY_TAI_RADIAL_HUB_BUILD_PLAN_2026-10-12.md).

**Before v6.8.4:** deliver TAI image-drop shared radial [#33](https://github.com/tylerboor-gif/LocAI-Studio/issues/33) and visual concept study → owner mockup approval → event-horizon implementation [#43](https://github.com/tylerboor-gif/LocAI-Studio/issues/43). Version suffixes are provisional; no scope smuggling into current correction.

**v6.8.4:** inventory/install eligible local text-model candidate through owner-controlled Mac steps, separately prove Decision Lab Governor choices versus Luna and *actual* local-model TAI conversation; preserve no-cost Apple path and measure real latency/memory/interruption. No assumption a new model can safely use every tool or control Hub.

**v6.9:** TAI-first product entry and shared interaction/presence with credible routing/permission/receipt visibility. Not a claim of complete autonomy or a native app milestone.

## 9. Maintenance / handoff protocol — prevent document sprawl

When a new owner decision is made:
1. **Update the relevant GitHub issue first** with exact observation and screenshot/evidence identity. Distinguish owner approval, builder fixtures and provider-live untested.
2. **Amend one row in §7** if and only if it changes standing architecture, owner direction, milestone dependency or durable acceptance. Add a short dated reason and link; don't create a new roadmap or repeat issue detail here.
3. **Refresh §1** only if the release/source checkpoint materially changes. Never replace frozen historical test results, prices, financial receipts or source SHA with a marketing status.
4. If a technical owning seam or invariant changes, amend the existing [architecture](../LocAI_ARCHITECTURE.md) or [contracts](../LocAI_CONTRACTS.md) file **in place**, not with another “master”.
5. Builders amend `BUILD_STATE.md`, `RESUME.md`, existing version changelog/issue-status and qualification evidence *on their own build branch*. This global document is not their scratchpad. Keep archival artifacts historical; do not delete or rewrite an old build's evidence.
6. Before approving a change, ask **what code/receipts prove it, what owner actually accepted, and what remains unknown?** Challenging the owner's assertion is expected when source facts disagree. Provide short plain-English findings, not a task list requiring the hobbyist owner to program.
7. If the GitHub write connector fails, **report UNSYNCED**, retain exact decision text in the conversation/approved handoff, and retry later. Never claim saved before receiving successful GitHub acknowledgment. Do not scatter alternate copies while waiting.

**Historical rationale (not parallel current roadmap):** owner-provided `LOCAI_PROJECT_STATE_AND_DIRECTION(1).md` (2026-10-12 original Constitution), `LocAI_to_TAI_MASTER_PROJECT_HANDOFF_2026-10-09.md`, `TAI_FUTURE_STATE_GOVERNOR_HANDOFF_2026-10-05.md`, and `LocAI v6.8.1_INTELLIGENCE_GOVERNOR_EVIDENCE_INTEGRITY.md`. These live as retained Project attachments / past planning materials; not claims that their paths already exist in this GitHub tree. Their deeper reasoning remains worth consulting before major architecture decisions. This current promoted, condensed edition is the sole actively maintained product decision register in GitHub.

**Closing principle:** *TAI makes LocAI feel like one intelligence. That intelligence can change models. The user's work, evidence, permissions, money and final acceptance never become somebody else's.*
