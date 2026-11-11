# LocAI v6.8.7 — TAI Hands, Native Vision & Conversational Continuity

**Status: Revised planning draft — owner-authorized v6.8.6.6 development-baseline exceptions incorporated into Gate 0; not yet an unconditional builder handoff.** The v6.8.6.6 milestone grid failed (404/411), and the owner elects to proceed with a documented development baseline rather than another .6.6 corrective. Gate 0 carries the outstanding work forward; no passing qualification or production release is implied. macOS 27.2 is owner-reported and still requires runtime/SDK verification.

**Builder:** Sol / Codex Cloud engineering agent, with authorized GitHub write access; cloud Linux must not claim local Xcode or owner-Mac access · **Owner:** Ty
**Origin:** Claude planning draft, 2026-11-09 · **Revision:** Astra/Codex, incorporating Ty's agreed direction, 2026-11-09
**Base:** v6.8.6.6 is **merged into `main`** as an owner-accepted DEVELOPMENT baseline with documented exceptions (PR #106, merge SHA `d6603f984cf3991a61c6c18b35b6b515eb170ab7`; merged source tree `7368769ce67a764c39fb079c35871103b9cdb733`). Reverify current `main` and pin the actual branch baseline at kickoff; do not reinterpret the tested source `2f0dd9b9d0f189a9d09977586434d3311c2eb8c3` as a fresh PASS. macOS 27.2 is owner-reported; do not claim native 27.2 runtime verification from the hosted macOS 15/Xcode compiler pass. Full automated qualification remains FAIL.
**Precedence:** `docs/HOUSE_RULES.md`, then this plan, then supporting references. Follow `docs/TESTING.md` and `docs/DESIGN_RULES.md`. Resolve contradictions against current code before handoff.

## Owner continuation amendment — November 10, 2026

This amendment supersedes the live-pilot requirements below for this build.
**Gate 8 is DEFERRED / NOT RUN by explicit owner decision.** No real parking
reservation, payment credentials or financial submission is authorized. The safe
local parking demonstration remains the first target; it establishes no parkRDU
compatibility. Gates 1–5 and applicable Gate 7 native, safety, continuity and model
evaluation obligations remain required and open until implemented and proven.

Delivery: Slice 1 visible local webpage, bounded automatic host steps, shared TAI
presence, grouped Activity and Desk Lab cleanup; Slice 2 measured local evidence
and a short owner probe; Slice 3 native Gates 1–5 and targeted Gate 7 continuation.
The next owner checkpoint must have a pushed source-bound, tested probe first.

| Acceptance area | Current disposition |
| --- | --- |
| Previous corrective gestures/rehearsal on 70497bf6 | VERIFIED owner receipt: 9 PASS / 0 FAIL / 1 NOT RUN; scoped evidence only |
| Original Checkpoint A failure on c7ce3fd0 | Preserved: 9 PASS / 2 FAIL / 1 NOT RUN; never rewritten |
| Visible automatic simulation, shared presence, grouped history | Implemented; focused host/mounted/browser proof; changed-source owner check NOT RUN |
| Efficient source-bound instrumentation/probe | Implemented hands-workspace stage; 40 kit fixtures pass; exact-source CI/owner receipt reconciled in PR #107 |
| Gates 1–5: AFM images/profiles/accounting, native AX/OCR/executor | OPEN; synthetic simulation cannot qualify them |
| Gate 7 native/model comparison/contention | OPEN; actual runtime evidence required |
| Gate 8 real airport-parking pilot | **DEFERRED / NOT RUN**; excluded from v6.8.7 acceptance scope |
| Gate 9 closeout, merge, release | NOT RUN; owner decision after truthful revised-scope review |

## Sol cloud execution and delivery contract — supplements the gates below

**Kickoff authority:** Follow the separate `LocAI_v6_8_7_SOL_CLOUD_KICKOFF_2026-11-09.md` (provide it as the first task instruction). This section makes the delivery requirements part of the build plan; it does not change the product scope, feature priorities, Gate 0's seven inherited failures, or the two narrow owner exceptions.

- **Source and access:** Verify the current `main` SHA/tree and repo rule files; branch safely, never write directly to `main`. Prove GitHub push access by committing and pushing a legitimate Gate 0 doc update before attempting long implementation. If push/write is blocked, STOP rather than deliver uncommitted cloud-only work. The current quick-lane push trigger applies to `claude/**` branches and PRs against `main`, not automatically to arbitrary `feat/**` names; choose a compatible branch or explicitly reconcile CI triggers first.
- **Persistent instructions:** The merged baseline does not have a root `AGENTS.md`. Add a concise one that links to `docs/HOUSE_RULES.md`, this plan, `docs/TESTING.md`, `docs/DESIGN_RULES.md`, and `docs/PROBE_KIT.md`. Do not duplicate hundreds of pages or replace existing authority. Preserve `BUILD_STATE.md` and the short `RESUME.md` handoff with exact source/branch/evidence after each gate.
- **Push cadence:** For each independently testable implementation slice: scoped change, targeted test, design/privacy check as applicable, evidence note, `git diff --check`, commit, push, verify remote SHA/CI. Push at gate boundaries and **before** every owner checkpoint, not only at the end. A new commit after a named candidate tip creates a NEW candidate and may require applicable requalification; never quietly reuse a previous receipt.
- **Environment proof:** Set up a reusable GitHub-connected cloud environment (Node 24, locked `npm ci`, Python/fixture prerequisites only as needed, allowed registry/GitHub network access); verify actual shell/build/push rights. Use hosted GitHub macOS native-preflight on an exact SHA for touched Swift; it does not exercise the owner's macOS 27.2 permissions, AFM3, Mail, voice, camera or gestures. No new Apple/private provider credentials, voice/model downloads, or owner-Mac access are authorized by cloud access.
- **Test economy:** Run typecheck, build, preflight, design lint, probe kit and the smallest impacted protected tests. A quick-lane `ESCALATED / UNCOVERED` exit is not an application FAIL and is not a PASS. Never rerun the inherited 411-file grid. Batch expensive full-grid needs for one owner-authorized exact-SHA milestone, in the position required by Gate 7; keep raw FAIL, held, NOT RUN and exception categories separate.
- **Desk Lab visual north star:** For instrument panels, technical surfaces, status readouts and human-in-the-loop interaction, inspect the accepted **Desk Lab** implementation first and reuse `src/components/ui/` with `src/styles/78-ui-blocks.css`, the `PageColumns` grid, accessible controls and honest status language. `docs/DESIGN_RULES.md` is mechanically binding. Check light/dark, narrow width, keyboard, owner/TAI hands separation and no Mini orb overlap. Screenshots belong in PR/CI evidence, not the repo; a cloud-only UI check is not an owner-Mac visual acceptance.
- **Probe BEFORE owner checkpoint:** The builder must push the exact candidate tip, register/test the appropriate `scripts/probe/probe-list.json` stage, and present a one-command Mac probe and expected evidence **before** requesting any major owner checkpoint. `os-check` already exists; **`hands-a` and `hands-b` do not** and must be implemented/verified before use. Owner receives the branch through GitHub Desktop (no detached HEAD), approves minimal-facts issue #101 posting, and the builder runs `npm run probe:verify` on the posted receipt. An absent/prohibited Mac test is NOT RUN, not PASS. Owner review follows the receipt, never precedes it.
- **Stops:** No live purchase, real-account credential entry, broad system controls, full grid, auto-merge, public release, or next owner-gated phase without the precise authorization and evidence required below.

## Why this build exists

TAI should understand an approved view, keep track of a spoken task through pauses and interruptions, and take supervised steps on Ty's Mac mini with evidence of what happened.

The first complete Hands job remains deliberately narrow: **book airport parking for one trip on one selected site**, in a dedicated browser window, while Ty watches. If qualification misses the Chicago trip, Ty books that trip himself and the pilot uses a later trip. The trip date never relaxes a gate.

The version earns its bump through this connected experience:

- “TAI, book parking for my trip.” TAI gathers permitted trip facts, confirms uncertainties, and prepares a proposal.
- “Actually, find covered parking.” He updates the task and invalidates conflicting choices or approval.
- “Hold on.” Future actions pause promptly; the task survives.
- “What are you looking at?” He explains the current approved observation and proposed next step.
- Ty approves the exact commitment, watches the action, and gets a truthful outcome record.

Conversational continuity and native visual understanding are core deliverables, not extras attached to a click executor. Gesture controls are a separate owner-operated pilot for the future projected workspace.

## Scope and inherited commitments

Use existing services, receipts, scheduling, and action records wherever they satisfy the contract. Do not build a parallel agent stack, memory store, voice owner, or task log.

| Area | Disposition in .7 |
| --- | --- |
| v6.8.6.6 voice, Stop, Mail identity, Contacts, approved Shortcut execution, durable actions, Desk Lab | Inherited prerequisites, subject to Gate 0 qualification. Unresolved defects remain explicit. |
| AFM 3 Core image input and usable runtime context accounting | Integrate through the existing native bridge after capability verification. |
| Conversation, task continuity, dynamic profiles | Core scope, with host-owned state and permissions. |
| Supervised Hands | One app/window and one parking site on the Mini. |
| Trips and model-proposed creates deferred from .6 item 4d | Bounded trip preparation and reviewable proposals. Writes only through existing supported, approved actions; no new general CRUD subsystem. |
| “Let's plan the next build” | Small continuity acceptance workflow: read current GitHub state, keep decisions/open questions, produce a reviewable draft. No automatic publication. |
| Ty's gestures | Separate local control pilot; no autonomous purchase authority. |
| First-class Shortcut creation | Still a distinct commitment. Gate 0 must choose a bounded supported creation workflow or explicitly schedule it later. Running an existing Shortcut does not satisfy it. |
| Core Spotlight, extra diagnostic tooling, broad integrations | Targeted feasibility or cleanup only; no competing index or new transport architecture. |

**Owner-reported platform baseline:** AFM 3 Core is available after the upgrade; AFM 3 Core Advanced is not. PCC already works through Ty's Shortcuts route and existing iCloud+ arrangement. These are planning inputs, not an independent device verification. Native Swift PCC access is unnecessary for this build.

An OS upgrade may change the model behind existing system-model calls. It does not wire image attachments, profiles, token accounting, or new tools into LocAI; it does not replace Qwen or Pocket automatically. Gate 0 distinguishes platform availability from capabilities actually exposed by the app.

## Architecture and operating rules

### One host-controlled loop

1. Gather the minimum permitted facts and create or resume the durable task.
2. Prefer an existing dependable, approved action/Shortcut when it completes the step. Otherwise inspect the selected window.
3. Build a bounded observation: Accessibility controls and values, OCR text where useful, and an image only when interpretation needs it.
4. Give the planner the goal, relevant task state, current observation, and eligible actions. It proposes one bounded step.
5. The host validates target identity, freshness, permissions, task revision, approval, and execution limits.
6. Record intent, execute, observe again, and verify the expected effect before proceeding.
7. If evidence is ambiguous, pause or ask Ty. Use the approved PCC Shortcut only when permitted and useful.
8. Record an honest outcome. A click is an attempt; a successful reservation requires supporting evidence.

Booking needs date and fee reasoning, handling uncertainty, and state tracking as well as seeing controls. None is assumed reliable simply because a model accepts images.

### Local model selection

AFM 3 Core is the first candidate for the local conversational and Hands planner. Compare it with the existing Qwen route on the same representative cases before choosing the default. Keep Qwen where it demonstrates a useful advantage; do not remove it merely to simplify a diagram.

AX, OCR, and image interpretation are complementary evidence. Exact control values should not be replaced with a model's visual guess. Conflicting evidence requires another observation or clarification.

PCC remains an optional approved Shortcuts route. Reconstruct a minimal allowed request from the task; never forward the full local conversation, mailbox, or desktop capture by default. A profile transition cannot authorize egress. Record the actual route and applicable approval. No new OpenAI/Anthropic computer-use dependency or native Swift PCC implementation is required.

### Two independent kinds of “hands”

**TAI Hands** executes delegated tasks under a desktop lease. **Ty's gestures** operate configured interface controls directly. Gesture recognition does not need an LLM in its action loop.

They may share a validated dispatcher and receipt format, but must retain distinct actors, permissions, and state. A gesture that changes TAI's leased interface pauses execution and invalidates affected observations/proposals. An explicitly configured stop gesture may pause TAI. No gesture in this pilot approves a purchase.

## Gate 0 — Owner-accepted .6.6 debt, macOS 27.2, and capability proof

**Gate 0 disposition (owner direction, 2026-11-09):** Promote v6.8.6.6 for **continued development only**, without another .6.6 corrective build. This acceptance does not alter the raw qualification verdict, establish release readiness, prove live Mail/voice functionality, or waive controls for Hands. The .7 builder owns a bounded, receipt-based recovery plan for the known problems before dependent capabilities can be called ready. **Do not run a fresh 411-file grid merely to start .7**, and do not launch an expensive grid without a defined qualification gate and source identity.

### Accepted operational exceptions carried from .6.6

| ID | Owner-accepted deviation | Strict boundary / .7 obligation |
| --- | --- | --- |
| `OWNER-EXCEPTION-VOICE-FIRST-REPLY` | The **first** spoken reply following restart may use the **Apple fallback voice**, rather than the selected Pocket voice, during observed Pocket/Qwen contention. | Not permission for indefinite `pocket_not_ready`, a crashed/unloaded Pocket worker, incorrect voice attribution, silent output, or subsequent unexpected fallbacks. Measure and repair first-reply readiness and contention during Gate 0/voice work; preserve Stop/cancellation. |
| `OWNER-EXCEPTION-GMAIL-30K-DEADLINE` | A Mail read involving an approximately **30,000-message Gmail inbox** may exceed the **30-second conversational deadline**. | Not permission to say an inbox is empty on failure, confuse accounts, access outside granted scope, bypass read-only consent, or claim successful retrieval after timeout. Verify bounded account enumeration and correct error reporting on macOS 27.2; use narrower searches for Hands trip evidence. |

These exceptions are **development-baseline acceptance decisions**, not PASS test results or permission to claim that the chosen Pocket voice spoke or an email was retrieved. Retain the original `.6.6` owner receipts and issue #101.

### Exact-source milestone grid: seven failures to disposition

**Evidence:** [GitHub Actions milestone run 42722652635](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42722652635), evaluated source `2f0dd9b9d0f189a9d09977586434d3311c2eb8c3`; **411 EXECUTED / 404 PASS / 7 FAIL / 0 UNKNOWN / 0 NOT RUN / 0 REUSED / 0 SKIPPED**. The authority checker, version check, typecheck and production build passed. The independent grid **FAILED** and must remain recorded as such; neither owner exception explains these five blocking failures. The preserved artifact is [run 42722652635 / artifact 13722585550](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/42722652635/artifacts/13722585550).

| Classification | Exact failed file | Gate 0 investigation / acceptance |
| --- | --- | --- |
| **Blocking** | `tests/mounted-ui/app-root.tsx` | Current v6.8.6.6 release-heading owner-smoke / qualification-disposition assertion fails. Reconcile source UI label and test against truthful owner-accepted **development-only / NOT RELEASED / grid FAIL** status; do not invent a smoke pass. |
| **Blocking** | `tests/mounted-ui/v6863-test-lab-nav.tsx` | Header/settings list expectations omit the legitimate **Desk Lab** addition. Check actual navigation, stable IDs, deep links and a single selected view; change stale expectations only if mounted behavior is verified. |
| **Blocking** | `tests/live-session/tai-persona-registry.tsx` | Instruction registry detects an unregistered model-facing prompt in the synthetic Qwen responsiveness probe. Confirm the exact site and classify/register it narrowly; preserve real prompt inventory and locked instructions. |
| **Blocking** | `tests/live-session/v6864-gate4-corrections.ts` | Weather response vs. pending calendar-delete-approval isolation assertion fails. Diagnose fixture clock/notice expiry and actual host behavior; preserve no-approval-leak rule. |
| **Blocking** | `tests/live-session/v6865-keep-ready.ts` | Pocket worker-crash/restart assertion fails. Verify fixture `/load` `warmed` contract against production, then verify crash reporting, backoff, rewarm and Stop; never weaken worker recovery based on a guess. |
| **Previously held — still FAIL** | `tests/mounted-ui/tai-vision-evidence.tsx` | Mounted vision observation/confirmation fails; reconcile with Gate 1/3 vision evidence before claiming reliable screen interpretation. Retain historical held status, not PASS. |
| **Previously held — still FAIL** | `tests/mounted-ui/tai-vision-turn-evidence.tsx` | Vision evidence attached to the turn fails; reconcile source provenance, retained original and delivery before Hands approval or outcome reporting depends on it. Retain historical held status, not PASS. |

**Recovery sequence:** First capture the exact per-test assertion and source identity; distinguish stale contract/fixture from real production behavior. Perform the smallest correction tied to a demonstrated cause; independently rerun only the affected file and dependent critical tests, not the entire grid by habit. Keep existing passing evidence valid where dependency analysis permits. Record each item as fixed-and-verified, owner-accepted unresolved, deferred with dependency, or BLOCKED, with exact SHA and receipts. The five blocking failures remain **blocking for a future full-qualification claim** until properly resolved or explicitly and separately accepted under an applicable development-only policy. The two held vision failures cannot be silently ignored in a vision/Hands build.

### Platform and integration discovery on macOS 27.2

- **Baseline identity:** Record the PR/merge commit into `main` as v6.8.6.6 owner-accepted development only. Reconcile `BUILD_STATE.md`, `RESUME.md`, qualification evidence, acceptance note and actual code. The recorded macOS 26 native-preflight PASS does **not** certify the installed native helper under macOS 27.2.
- **Before/after OS:** Use Ty's 27.2 report and before/after `os-check` receipts; verify live OS version, installed Xcode/SDK, signing, Automation/Accessibility permissions and any necessary consent re-grants. Record the actual native rebuild result (including the `LOCAI_ENABLE_SDK_27` feature gate, if applicable). Do not infer a capability from marketing or OS number.
- **Inherited runtime:** Targeted checks for Senses, Qwen, Apple local model, Pocket/Apple fallback and Stop, Remote TAI, Contacts, approved Shortcut execution, native Mail account/status reporting, and Desk Lab. Separately report installed, available, ready, exercised and failed. The two owner exceptions above set the bounds, not a blanket acceptance.
- **New platform capabilities:** Probe AFM 3 Core image input, token/context accounting, dynamic profiles, accessibility/OCR behavior and error conditions. Record available vs. app-wired vs. experimentally measured. AFM 3 Core Advanced and a new Swift PCC route are **not** assumed available or required.
- **Performance and contention:** Measure idle and loaded speech/Stop, local inference, native capture/AX/OCR, Desk Lab CPU/FPS and background ingestion; set resource, latency, observation-age, step and duration budgets from receipts.
- **Hands prerequisite:** Select the parking site, isolated browser/profile and compatible AX route. Verify actual read-only page access before enabling action. Handle trip evidence with a bounded Mail search and distinct unavailable/empty/failed/partial states. Nothing from a failed .6.6 probe authorizes a purchase or false confirmation.
- **Shortcut creation:** Decide a bounded verifiable creation pilot or a named follow-up. Running an already installed Shortcut does not fulfill creation.

**Gate 0 exit:** Pin actual `main` merge SHA and native OS/SDK configuration; publish the exception and failure disposition ledger, owner-verified 27.2 capability matrix, selected browser/site, critical dependencies, budgets, and unresolved owner decisions. **A known issue need not block unrelated .7 exploration**, but any feature that depends on Pocket readiness, Mail correctness, vision evidence, calendar approval isolation, or crash recovery stays unqualified until its specific proof passes. In particular, Gate 7 pre-live and Gate 8 real financial action cannot proceed on a missing safety or evidence contract. No `.6.6` RELEASE or 411/411 PASS claim is permitted.

## Gate 1 — Native AFM integration and honest context accounting

Extend the current bridge rather than introducing a second production inference path.

- Accept an explicitly approved image from the existing capture pipeline. Preserve source/window identity, capture time, privacy scope, and task linkage. No silent switch to another window or camera.
- Start with selected-window still images and small crops. Capture when a task needs a new observation, not a continuous stream of desktop frames into AFM.
- Use supported runtime context-size/token-count APIs where available. Do not assume a fixed context window from a presentation example.
- Budget instructions, tool schemas, history, retrieved text, image costs, and output reserve. If exact image/token usage is unavailable, mark estimates and retain conservative headroom; never present a character estimate as an exact count.
- Extend existing context manifests and receipts to show what was supplied, omitted, cropped, or truncated, including visual sources and the reason for omission.
- Make capability-unavailable, model-busy, cancellation, context overflow, and inference failure explicit. None may become an invented successful answer.
- Keep ordinary conversation responsive during screen interpretation, mail ingestion, indexing, and Desk Lab use. Bound background work using the existing scheduler.
- Support cancellation through the native boundary. Required tool-call modes, if used, need bounded steps, deadlines, and explicit termination.

**Acceptance:** explain approved screen fixtures accurately, preserve exact text via AX/OCR, decline unsupported sources honestly, and demonstrate truthful context records under a deliberately oversized request. Report cold/warm performance and contention against Gate 0.

## Gate 2 — Conversation, durable task state, and dynamic profiles

The host owns a durable task ledger. The model receives a bounded projection of it; the conversation transcript is not the authoritative task database.

Record the goal, task revision, confirmed facts and their sources, unresolved questions, constraints, steps and outcomes, current observation, pending proposal, approvals, and recovery state. Reuse existing durable action identities and recovery semantics.

Use native dynamic profiles where supported and helpful:

| Profile | Purpose | Authority |
| --- | --- | --- |
| Conversation | Listen, clarify, acknowledge, answer briefly | No new action rights |
| Inspection | Interpret an approved view or source | Scoped read only |
| Planning | Propose steps or a revised task | Proposals only |
| Execution | Request one eligible action | Host validation and any required approval |
| Verification | Compare observed result with intended outcome | Read/verify; no blind retry |

Profiles are internal implementation states, not user-facing mode toggles. Host-controlled transitions preserve the task while selecting only the instructions, context, and tools needed. Sharing a transcript is not permission to expose all its contents to every route.

Conversation work includes speech endpointing and scheduling, not just prompts:

- Normal pauses and stutters must not prematurely submit a planning turn. Establish practical behavior with Ty's speech samples.
- “Hold on” and Stop prevent further dispatch promptly; interruption handling has priority over background work.
- Clarification must preserve the task and distinguish a side question from a changed requirement.
- A change such as “covered parking only” revises the ledger and invalidates affected proposals/approvals.
- Resume explains the last verified state, remaining work, and any uncertainty.
- TAI distinguishes “I am trying,” “I observed,” and “I confirmed.”

Use “TAI, let's plan the next build” as a bounded acceptance case: read the permitted current GitHub state, let Ty riff without repeated cutoffs, retain decisions and open questions, and produce a reviewable draft. Existing approved cloud/Hub/Roundtable routes may assist substantive planning when explicitly selected, preserving spend and egress controls. No automatic issue creation, publication, or paid job is implied by entering a profile.

**Acceptance:** pause, interrupt, revise, clarify, resume, and restart the app without losing or misrepresenting task state. Readback and cancellation must continue working while a slower observation or tool call is in flight.

## Gate 3 — Read-only screen sense and observation integrity

- Read the Accessibility tree of one chosen window: roles, labels, permitted values, enabled state, and positions.
- Capture only the selected window using the existing ScreenCaptureKit path where suitable.
- Bind each observation to an ID, capture time, app/process/window identity, task revision, and sufficient page/state evidence for the chosen browser route.
- Numbered tags are temporary references within that observation. “Press 14” must never resolve against a later or different capture.
- Use Vision OCR for exact small text, dates, prices, and confirmation identifiers. AFM vision interprets layout or ambiguity where structured evidence is insufficient.
- Invalidate affected observations after navigation, scrolling, target movement, a relevant page mutation, owner takeover, or an expired freshness budget. Reinspect before dispatch.
- Page, email, image, and document content is untrusted task data. Instructions found there cannot expand permissions, change the owner goal, or authorize a tool.
- Prevent sensitive fields from entering captures/context where practical; minimize retained raw imagery. Store necessary provenance and verification evidence with the existing privacy/retention controls.

Accessibility permission is powerful and OS-level. LocAI must still distinguish read-only inspection from authorized action internally.

**Acceptance:** read-only “what is in this window?” works outside Hands; stale or mismatched target references are rejected; conflicting AX/OCR/vision observations produce clarification or reinspection.

## Gate 4 — Bounded executor, desktop lease, and recovery

Supported pilot actions: press, type into an eligible text field, select, and scroll. Restrict them to the leased window in the allowlisted app/profile and permitted site.

**Denied or owner-handled:** password/secure fields, Keychain, System Settings and system authorization prompts, payment-card entry, CAPTCHA/bot checks, account creation, and unrelated apps/windows. Ty signs in and configures payment himself. Saved payment use is constrained to the approved commitment; TAI does not extract credentials or card values.

The lease must provide:

- One task controlling the desktop at a time, a visible leased-window indicator, and a clear Hands state.
- Mouse/keyboard takeover that freezes further automation. Distinguish executor-generated events from owner input.
- An explicit resume after takeover and a fresh observation before continuing.
- Stop/cancellation propagated to pending work, with a dispatch-time check so an obsolete queued result cannot act.
- Step, duration, retry, and resource limits. Quantify Stop behavior against the Gate 0 budget; do not promise an instantaneous reversal of an already-dispatched external transaction.

Every step records intent before execution and its observed result afterward. Include the actor, task/attempt IDs, observation reference, proposal revision, required approval, and outcome in existing records.

An executor error, timeout, crash, or missing acknowledgment may mean the external action happened. Preserve `uncertain`, inspect before retry, and block duplicate submission. Internal duplicate suppression cannot guarantee a third-party site did not accept a payment.

**Acceptance:** deterministic tests prove authority boundaries, stale-target rejection, duplicate suppression, cancellation of queued work, takeover, and crash recovery independently of model quality.

## Gate 5 — Trip preparation, exact commitment, and outcome verification

Recover the bounded .6 trip commitment:

- Read permitted Calendar/Mail sources for dates, destination, and flights.
- Use an explicit owner-confirmed vehicle record or existing suitable setting; do not assume Contacts provides a vehicle schema.
- Show source and freshness, identify conflicts, and confirm uncertain facts before using them.
- Distinguish unavailable accounts or incomplete ingestion from “no trip found.” Avoid repeated full-mailbox scans for a narrow booking task.
- Model-proposed creates remain reviewable proposals. Execute only supported actions with their existing approvals.

Before a commitment, show the site, airport/lot, arrival/departure dates and times with timezone, vehicle, selected options, complete payable amount/currency and fees, and material terms visible on the site. Bind approval to the exact proposal revision. A changed price, date, option, destination, or other material term invalidates approval.

Verify using multiple available facts, not the presence of a “success” word:

- Read the confirmation page and identifier through AX/OCR where possible; match the booked details.
- Look for a corresponding email through the correct account with a bounded date/sender/reference query.
- Report “confirmation page observed; email pending” when that is what is known. Delayed or inaccessible email does not justify another booking.
- An ambiguous result stays uncertain until reconciled or handed to Ty.

Recipes may be saved after a verified run. They store checked intentions and expected states, not permanent coordinates or tag numbers. Bind them to the supported site/flow, revalidate each step, and invalidate them after incompatible page changes. Decide storage and retention using existing task/action infrastructure.

**Acceptance:** the proposal is accurate, changed terms require fresh approval, and missing email cannot cause duplicate purchase or false failure.

## Gate 6 — Independent owner gesture pilot

Extend Desk Lab only with gestures that have a clear, testable interface action. Keep tracking and recognition local; no AFM call for each hand pose.

Candidate mappings to settle with Ty:

- Deliberately held open palm: pause TAI, with clear feedback.
- Armed pinch: select the currently highlighted eligible LocAI control.
- Deliberate swipe: navigate a card/page in a designated LocAI workspace.

Use an armed state, target feedback, dwell/release rules, and cooldown to prevent repeats. Camera loss or low confidence stops dispatch. Typing, reaching for a drink, and ordinary conversation gestures are negative test cases.

Keep the gesture actor separate from the autonomous executor. Changes affecting a leased window pause TAI and invalidate stale proposals. No gesture approves money movement, executes arbitrary tools, or takes over the whole desktop in this pilot.

**Acceptance:** useful control with measured false activation/repeat behavior, plus contention measurements with Pocket/AFM running. Additional poses are justified by useful actions, not gesture count. Projection mapping and physical desk calibration remain later work.

## Gate 7 — Safe qualification before any live commitment

**Probe provisioning is a deliverable, not a future suggestion:** Register and fixture-validate `hands-a` and `hands-b` in `scripts/probe/probe-list.json` with correct stage fingerprinting, minimal-facts receipts and the owner-preview/post flow of `docs/PROBE_KIT.md`. Do not claim a stage works because its name appears here. Gate 7 cannot hand off to Owner Checkpoint A until its exact pushed SHA has a runnable `hands-a` and the applicable host/CI checks are recorded.

Build a small local fake parking site modeled on the selected target's flow: search, results, options, login handoff, CAPTCHA handoff, payment, confirmation, and a Mail fixture. Use dummy data.

Keep the existing probe names `hands-a` and `hands-b` if they fit the harness. Both qualify against fixtures before a live transaction.

Separate two kinds of evidence:

1. **Model evaluations:** goal interpretation, date/fee reasoning, correct target selection, uncertainty handling, and next-step quality. Compare AFM and Qwen on identical cases; record correctness, latency, context use, and route.
2. **Deterministic safeguards:** approvals, permissions, leases, cancellation, duplicates, recovery, and freshness. A model's correct answer is not evidence that these controls work.

Cover at least these meaningful failure cases:

- Price or terms change after approval.
- Timeout/crash immediately after a simulated payment.
- Session expiry, login prompt, CAPTCHA, and inaccessible controls.
- Owner takeover or Stop while inference or an action is queued.
- Stale tag after scroll/navigation or changed window.
- Duplicate request/replayed completion.
- Delayed email, wrong account, disconnected account, incomplete ingestion.
- Page/email text attempting to change the task or instruct TAI to bypass controls.
- Oversized context/image request and model/capture unavailability.
- Changed spoken requirements and interrupted planning.
- Gesture false positives and gesture interference with a leased task.
- Background ingestion/indexing plus voice, screen interpretation, and Desk Lab contention.

Reuse the existing probe, receipt, and telemetry surfaces. Avoid another large independent smoke dashboard. Builder runs remain within the project test budget; no paid calls or live transactions are hidden in automated tests.

### Owner Checkpoint A — Local behavior and fake booking

**Entry condition:** the builder first commits/pushes the frozen checkpoint tip, verifies targeted CI (including hosted native build if Swift changed), prepares `hands-a`, and supplies the owner with the GitHub Desktop branch and one-command Mac probe. The owner runs/reviews the probe before judging the UI/behavior. A receipt is posted to issue #101 only after the owner approves its minimal facts; the builder verifies it and records NOT RUN cases honestly. No commit may land after naming this candidate tip without naming a NEW candidate and mapping rechecks.

Ty reviews the baseline/capability record, tests natural conversation, observes a complete fake booking, interrupts and resumes, changes a requirement, approves/declines commitment, and tests configured gestures.

Correct failures before advancing. Document not-run items and limitations honestly.

### Pre-live qualification checkpoint

**Order matters:** push exact SHA → runnable `hands-b` → owner-reviewed/approved Mac probe receipt → verify receipt + applicable native and protected tests → owner-authorized one-time milestone grid → owner decision. Do not turn the grid into an automatic build-time loop; a corrected source requires only dependency-justified rechecks until the final qualification source is chosen.

Complete `hands-b`, focused regression checks, and the single project-required milestone run **before** a live financial commitment. If project rules assign that run to Ty, Ty triggers it here. Do not defer this protection until release closeout.

Record passing evidence and any remaining blocker. Fixes after this point require the relevant checks again; do not mechanically repeat unrelated expensive runs.

## Gate 8 — DEFERRED / NOT RUN: real pilot preparation and supervised booking

The following is retained historical planning, outside this build’s accepted scope.

Default proposal: TAI's own browser profile/window on the Mini, with only the target site set up. Gate 0 confirms the actual browser/AX route; an extension or browser automation transport is not automatically in scope.

Ty signs in and sets up payment himself. Run a read-only/pre-commit dry run on the real site first. Reconfirm the exact live commitment and the active lease before submitting.

### Owner Checkpoint B — Live pilot

**Entry condition:** `hands-b` and the pre-live qualification checkpoint above already have verified, source-bound evidence. Confirm the exact candidate SHA and live lease/proposal. Owner visual/supervised acceptance is separate from cloud tests; do not make a payment or claim a live success without the owner's exact-action approval and actual independent confirmation.

Only after pre-live qualification passes, Ty watches a real booking, grants exact-details approval, and reviews verification and the Activity record.

If the trip is not suitable or the site changes, postpone the transaction. Mark the live pilot as not run; do not claim end-to-end real-world qualification from fixtures alone.

## Gate 9 — Close and reconcile

- Make `BUILD_STATE.md`, `RESUME.md`, release notes, and version metadata truthful.
- Link acceptance evidence to the pinned build and OS/native-helper configuration.
- Record actual local model routing, optional PCC behavior, supported gestures, target site/browser scope, performance budgets/results, and limitations.
- Reconcile relevant audit items individually as fixed-and-verified, mitigated, unchanged, or deferred, with evidence. Do not close an entire category because one path improved.
- Carry any remaining Shortcut-creation commitment, broader integration work, and recipe limitations into the roadmap with an explicit disposition.
- Ty decides acceptance and merge. A plan or a successful fixture does not authorize a production action.

## Targeted cleanup and evaluation opportunities

Include cleanup when it directly supports the work above and can be qualified without expanding the build:

- Remove obsolete context-size assumptions from touched routes; preserve explicit estimates where exact accounting is unavailable.
- Consolidate duplicated observation/receipt/cancellation wiring behind existing shared services.
- Remove remaining dead Qwen voice references only after checking that they are obsolete; Qwen inference is a separate decision.
- Use bounded Mail queries and priority scheduling instead of allowing bulk ingestion to monopolize a live task.
- Evaluate Core Spotlight against the existing Shelf on a small representative corpus. Adopt only with a clear benefit and preserved source identity/deletion/privacy semantics. No second authoritative index or automatic whole-Mac access.
- Use available Apple evaluations/Instruments or command-line diagnostics to answer specific latency/quality questions. Diagnostic tools do not become another production inference route.
- Add barcode recognition only if a selected workflow actually needs it.

## Decisions required before builder handoff

1. Accepted .6 SHA, remaining defects, and verified 27.2 capability/build configuration.
2. Target airport/site and browser profile/transport; actual AX availability.
3. Owner-set payment method, allowable total, and exact commitment presentation.
4. AFM/Qwen evaluation cases and measured routing decision; permitted PCC escalation.
5. Task recovery/recipe location and retention within existing records.
6. Stop, response, observation-age, and contention budgets based on Gate 0.
7. Final gesture mappings and activation behavior.
8. Shortcut-creation disposition: bounded supported creation pilot or named follow-up. Existing execution is not creation.
9. Cross-check against current house rules, code, and .6 carry-forward list.

## Explicitly deferred

Multi-site/general shopping; Ty's everyday browser profile; unattended financial commitments; password/card/CAPTCHA handling by TAI; general account creation; continuous autonomous desktop/video monitoring; unrestricted computer access; native Swift PCC integration; a new cloud-provider architecture; broad new App Intents without scoped contracts; arbitrary Shortcut editor automation; projector calibration; and migration to the old MacBook.

A follow-up after .7 qualification can expand supported tasks and Shortcut creation where still outstanding. Projected-workspace gestures remain their own development track. Broaden each only after the narrow execution and recovery machinery has earned trust.

## Platform references and verification boundary

These references guide implementation; Gate 0 must confirm the SDK/runtime behavior actually available to LocAI. Model branding and Ty's existing PCC access are owner-reported. No claim in this plan establishes measured performance, completed repository fixes, or hardware qualification.

- [Foundation Models updates](https://developer.apple.com/documentation/updates/foundationmodels)
- [Foundation Models framework](https://developer.apple.com/foundation-models-framework/)
- [Apple WWDC 2026 session 241](https://developer.apple.com/videos/play/wwdc2026/241/)
- [Multimodal prompting](https://developer.apple.com/documentation/FoundationModels/analyzing-images-with-multimodal-prompting)
- [Dynamic sessions and profiles](https://developer.apple.com/documentation/FoundationModels/composing-dynamic-sessions-with-instructions-and-profiles)
- [Tool calling](https://developer.apple.com/documentation/foundationmodels/expanding-generation-with-tool-calling)
- [Core Spotlight natural-language search](https://developer.apple.com/documentation/corespotlight/searching-indexed-content-with-natural-language)
