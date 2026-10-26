# LocAI v6.8.5.4 — THE REFINEMENT PASS
## Cloud-Sol Engineering Build Plan

**Planning date:** October 24, 2026  
**Owner:** LocAI  
**Builder:** Cloud-Sol  
**Release type:** Product refinement, maintenance and bounded corrective work  
**Status:** BUILD PLAN — ready for owner-directed execution  
**Starting baseline:** `main` at `d0d916d83069d12d6ed760fd1b15cea0585031ba`  
**Inherited version:** `6.8.5.3`  
**Target version:** `6.8.5.4`  
**Qualification baseline:** v6.8.5.3, 324/324 PASS, 17/17 blocking suites  
**Release authority:** Not granted by the existence of this plan

## Executive direction

v6.8.5.3 successfully established TAI as an app-wide persistent companion, with a shared Universal Composer, local visual understanding, refined state visualization and functional workspace navigation.

v6.8.5.4 must **stabilize and refine what already exists**.

The flagship enhancement is natural conversational continuation after a wake phrase. The rest of the build removes redundant controls, corrects layout ownership, improves one irritating Roundtable presentation problem, and makes measurable progress on longstanding maintenance issues.

This is not authorization for v6.9 TAI-first navigation, macOS 27 compatibility, native desktop packaging, new intelligence providers or expanded agent autonomy.

### Delivery tracks

| Track | Included work | Priority |
|---|---|---|
| A — Conversation | Wake-to-live-conversation continuation | P0 |
| B — TAI presentation | #71 header, greeting rotation, stage spacing | P1 |
| C — Composer cleanup | Redundant Destinations/Stop; safe access | P1 |
| D — Roundtable | #63 compact ticket context | P2 |
| E — Hub performance | #53 measured first-entry RCA; conditional fix | P1 investigation |
| F — Maintenance | #56 bounded lint; #25/#61/#24/#54 verification | P2 |

Each track must remain separately reviewable. Findings that require substantial unrelated redesign are deferred, not silently absorbed.

---

# Gate S — Baseline freeze and contract audit

## Starting authority

Use the exact GitHub development baseline:

`tylerboor-gif/LocAI-Studio`  
`main` → `d0d916d83069d12d6ed760fd1b15cea0585031ba`

This is the merge commit for PR #72, which integrated the independently qualified v6.8.5.3 source.

The tested application/test commit was:

`b869676fd9caa50faacc36a2e95b322bba992f8d`

Qualified source/test fingerprint:

`5fbce0aa009673f8bad75eaa075fa0ed132b929a48cf97998dd7e2234e3dc36e`

The merge preserved the entire PR history, and the final changes after qualification were documentation-only.

**Required:** Resolve current `main` before starting. If it has moved, identify the delta and confirm the same qualified ancestry rather than blindly resetting it.

Create a dedicated `feat/v6.8.5.4-refinement` branch/workspace. Do not share a working directory with another active agent.

Read the current `BUILD_STATE.md`, `RESUME.md`, v6.8.5.3 Gate F recovery report, amendment history, owner-accepted UI receipts, and relevant current issue comments.

## Preservation rules

- One TAI application host, session controller, memory path, composer model and Event Horizon.
- No new provider routing, financial authority, budget or Governor semantics.
- No cloud egress of raw camera, screen or native microphone sensory data.
- No change to local Qwen/Apple model weights, engine or defaults.
- No changes to historical qualification evidence.
- No unauthorized Test Lab fullscreen/Hub redesign.
- No loss of pending draft, active session, transcript, consent or receipt evidence across navigation.
- No new permanent UI clutter, extra canvas, stacked composer row or viewport-wide toggle card.
- Preserve Full/Mini geometry, Hex Tunnel, camera aperture, ambient indicator and current owner-approved styling.

### Gate S output

Commit/push a short source inventory and acceptance matrix. Identify tests and affected modules before implementation. No full qualification grid.

---

# Gate A — Conversational Wake Continuation

**Priority:** P0  
**Complexity:** Medium  
**Owner symptom:** Ambient listening detects “Hey TAI,” answers the first question, then requires another wake phrase for each subsequent question.

## Confirmed RCA

In `scripts/tai-native/Voice/Ambient.swift`:

- Ambient recognition normally forwards only addressed utterances.
- `addressedUntil` currently opens an eight-second follow-up window **only after a bare wake phrase**.
- For a wake phrase followed by an actual question, `closeTurn()` emits the addressed turn but does not preserve an engagement window after the answer.
- The engine therefore returns to wake-word filtering.

In `src/utils/tai/appleSpeechAdapter.ts`, ambient capture is selected when native recognition starts and remains part of the existing local voice session.

In `scripts/tai-native/Voice/VoiceModule.swift`, ambient recognition and ordinary conversational turn recognition follow different handling paths.

**Confidence:** High. This explains the observed behavior by design. Actual response-to-follow-up timing still requires native-Mac validation.

## Target interaction

1. Ambient is explicitly armed by the owner.
2. Owner says: “Hey TAI, what's on my screen?”
3. TAI enters an **engaged conversation**.
4. Visualization transitions from ambient monitoring to active conversation.
5. TAI listens, processes and responds through the same local session.
6. After TAI finishes speaking, the owner may ask a follow-up without another wake phrase.
7. Subsequent valid turns renew the bounded engagement.
8. An explicit end command, Stop, disarm, expired permission or inactivity returns TAI to ambient or stops capture as appropriate.

The wake phrase initiates the interaction, not merely a single answer.

## Proposed state machine

`AMBIENT_ARMED → WAKE_ACCEPTED → ENGAGED_LISTENING → THINKING → SPEAKING → ENGAGED_LISTENING → AMBIENT_ARMED`

The owner-selected design defaults for the first implementation are:

- **20-second follow-up inactivity window**, beginning after actual answer playback finishes.
- Window resets after a valid conversational exchange.
- **Five-minute maximum continuous engagement** before requiring renewed wake or explicit owner interaction.
- Explicit “That's all,” “Stop listening,” and visible Stop/disarm terminate engagement through existing authority. Ambiguous conversational farewells should not cause surprising native permission changes.

These are proposed initial UX limits, not measured optimal values. Reuse existing timing and session mechanisms; record actual effective state/timeouts. Do not redesign the separate voice calibration controls.

## Implementation

Make the engaged state a bounded extension of the **already owner-authorized local ambient capture**, not a second microphone session.

Native engine responsibilities:

- Track ambient/engaged state and the engagement epoch.
- Accept unprefixed follow-ups only while genuinely engaged.
- Preserve distinct wake-qualified, engaged-follow-up and discarded-unaddressed counters.
- Require actual completion of native TTS, not merely completion of Qwen text generation, before opening the post-response follow-up window.
- Handle barge-in according to existing qualified interruption policies.
- Ignore TAI's own speech and retain the music/echo rejection rules.
- Revoke engagement immediately on native stop, permission expiry, device loss, session failure or owner disarm.
- Ensure old timers cannot reactivate a newer, unrelated session or grant.

Browser/controller responsibilities:

- Expose actual engagement state to existing session/state visualization.
- Preserve one transcript and the same conversation history for follow-ups.
- Keep engaged speech origin and native authorization visible in receipts.
- Never infer engagement solely from color, model output text or a simulated animation.

## Visualization

Preserve the approved v6.8.5.3 design.

- **Ambient waiting:** restrained red perimeter and actual hot-mic indicator.
- **Engaged listening:** existing stronger conversational-listening visual language.
- **Thinking:** existing real processing state.
- **Speaking:** existing active speech animation, only when audio playback is genuinely active.
- **Return:** visually settle back to ambient once the follow-up window expires.

No new renderer, lens or elaborate animation.

## Required regressions

- Wake + question → answer → follow-up without wake succeeds.
- Bare wake + delayed question still works.
- Multiple valid follow-ups preserve conversational context.
- Follow-up after expiry is discarded unless reawakened.
- Unaddressed unrelated speech outside engagement never enters transcript/model.
- Music, echo, TAI's own voice, ambiguous recognition and partial ASR revisions remain safely handled.
- A deliberate interruption is not mistaken for a duplicate turn.
- Stop/disarm/visibility loss/consent expiry cancels engagement and capture correctly.
- No native capture, provider spend or new session is initiated by visual transitions.
- Scalar diagnostic events are bounded and private.

Reuse and extend:

- `scripts/tai-native/ambient-sim.mjs`
- `tests/support/voice-ambient/scenarios.swift`
- `tests/live-session/tai-ambient.ts`
- Existing speech-turn, native-consent and session lifecycle tests.

**Mac acceptance:** Real “Hey TAI” → two or three natural follow-ups → silence timeout, with visible changes through listening/thinking/speaking/ambient. Simulated Swift recognition is necessary but not sufficient proof.

**Gate A STOP:** Commit/push the bounded work, give exact SHA and focused results, and request real-Mac behavior smoke before calling this feature accepted.

---

# Gate B — Canonical Test Lab Header and TAI Stage

**Priority:** P1  
**Issue:** [#71](https://github.com/tylerboor-gif/LocAI-Studio/issues/71)

## Confirmed RCA

The greeting/date currently render from `TaiStage` inside `.taui-center` in `src/components/tai/TaiCompanion.tsx`.

The real Test Lab header is owned by:

- `TestLabShell.tsx`
- `LocalSurfaceHeader.tsx`
- `TipsSlot.tsx` and its singleton `BannerSlot`
- `StudioRail.tsx`, `.studio-pagehead-row`

A second header publisher can overwrite the existing Companion/Tuning navigation.

**Confidence:** High, source-confirmed.

## Required result

Move the time-of-day greeting and localized date into the existing canonical Test Lab header, alongside the title and local navigation.

Reuse **one** header publication. The greeting/date must be a semantic sibling to `PageHeaderNav`, outside its tablist.

Remove the original floating greeting/date from above the Event Horizon, but preserve the actual session/listening/speaking and microphone-status readout.

## Rotation

Extract the existing four `EYEBROW_LINES` from `WelcomeLauncher.tsx` into a shared pure source.

The Test Lab header:

1. Initially displays the correct local time-of-day greeting.
2. Waits seven seconds.
3. Displays the Welcome phrases, cycling at seven-second intervals.
4. Returns to the current time-of-day greeting and repeats.

The date remains visible and updates correctly over midnight and daypart changes.

**Welcome's existing 15-second rotation remains unchanged.**

Use a bounded, cleaned-up timer tied to the visible header. Do not remount TAI, duplicate the banner publisher, introduce global interval work or cause repeated screen-reader announcements.

## Stage spacing

Use the genuine space released by removing the greeting/date to let Full TAI rise slightly, preserving his scale and central alignment.

No hard-coded negative offsets, fake absolute-positioned header, clipping, sudden scene remount or composer displacement.

Test both Test Lab views, Full/Mini transitions, light/dark themes, 3440×1440 and narrower desktop widths.

**Gate B STOP:** Owner visual review of actual canonical-header screenshots and resulting Full-stage placement.

---

# Gate C — Composer and TAI Control Consolidation

**Priority:** P1  
**Issue:** #71 follow-up, related #37/#54

## C1 — Remove redundant Destinations pill

The owner has functionally accepted slash destination navigation and the `↗` action. The existing `Destinations` button remains in `LabComposer.tsx`, opening a portaled selector.

Before removing it, demonstrate:

- Slash commands are discoverable by keyboard and mouse.
- Destination choices can be found without memorizing route syntax.
- Enter/click operate deterministically.
- A route preserves its unsent draft.
- Cancel/Escape/focus recovery work.
- Route failures cannot report success.

If equivalent discoverability requires a small route-help hint inside the existing slash suggestions, implement that without adding a permanent toolbar matrix.

Preserve the canonical `mic / ↑ / ↗` primary-action grammar, attachment `+`, Radial Send-To and Mini/Full composer parity.

Retire the redundant button and associated popover only after the replacement behavior is demonstrated.

## C2 — Safely remove the duplicate Stop Session button

### Critical source finding

`LabComposer.tsx` currently displays its primary-slot Stop control when the composer is **empty** and a live session exists.

When text is entered, the primary action becomes the send arrow.

Therefore, **the composer does not yet provide a continuously visible Stop affordance in every active-session state**.

The above-stage Stop button must not be removed until this is corrected.

### Required behavior

Provide one compact, persistently reachable Stop affordance during an active session, including while typed text, slash commands, picker menus, consent UI or a pending inference occupy the composer.

It must remain clearly distinct from:

- Sending a turn.
- Cancelling an unsent draft.
- Interrupting playback.
- Disarming ambient listening.
- Closing or minimizing TAI.

The visual solution must stay inside the already-approved one-row composer language. No stacked Stop button, added footer or transparent oversized square.

Preserve accessible Stop in both Full and Mini and an emergency route if the composer temporarily cannot be reached.

Only then retire the duplicated Full-stage Stop control, leaving compact genuine listening/speaking and microphone status above TAI.

The native session, capture and paid-provider teardown must remain exactly as before.

## C3 — Retire obsolete rehearsal presentation

Source inspection finds the `Rehearse a reaction` disclosure still rendered in the TAI stage rail.

The owner previously approved retiring rehearsal buttons from the ordinary companion experience.

Inventory its remaining actions and determine whether equivalent diagnostics already exist under TAI Tuning/Diagnostics. If so, remove the redundant stage control without deleting underlying tests, diagnostic authority or the ability to reproduce graphics-state behavior.

Do not remove any unique live capability or receipt merely because its control looks experimental.

## C4 — Remaining #54 rail verification

Verify that previously implemented rail fixes remain sound:

- Long OCR content wraps within its local result panel.
- Acceptance results survive navigation.
- “Hey Ty” opt-in shows unmistakable ON/OFF.
- Tuning owns engineering diagnostics.
- Decision Lab owns model-quality experiments.
- Live model, behavior and prompt settings remain accessible while conversing.

Patch only independently reproduced defects. Do not restart the larger Gallery conversation-library project or per-session evidence redesign.

**Gate C STOP:** Owner Full/Mini visual acceptance and actual Stop/route functional smoke.

---

# Gate D — Roundtable Ticket Context

**Priority:** P2  
**Issue:** [#63](https://github.com/tylerboor-gif/LocAI-Studio/issues/63)

## Confirmed RCA

`src/components/HandoffBanner.tsx` currently renders a large ticket banner in the Roundtable workspace.

`RoundtableWorkspace.tsx` selects the last speaker-attributed transcript message and passes only that reply to `attachReplyAsDiagnosis()`.

**Confidence:** High.

This is why the current banner feels too prominent and why its diagnosis action is not the same thing as compiling the room's findings.

## v6.8.5.4 scope

Replace the large ticket strip with a compact, consistent linked-ticket context treatment.

Preserve essential information:

- Linked ticket number/title.
- Link status.
- Egress/attachment context.
- Pending unsent draft.
- Replace / Append / Dismiss.
- Unlink action.

Make the existing diagnosis action explicitly **latest reply / this reply**, naming its limited scope. Do not visually imply that attaching one reply summarizes the entire Roundtable.

Keep write-confirmation messages truthful; never claim a diagnosis was attached if the mutation failed.

Ensure the ticket context remains readable without stealing substantial transcript height.

### Explicit deferral

The **Prepare Roundtable findings** feature—whole-room evidence-aware synthesis, agreements, dissent, citations, missing seats and approval preview—is a larger separately governed task.

Do not implement automatic multi-model summarization, new provider calls, new GitHub publishing authority or a second ticket database under this compact-banner gate.

Do not mark all of #63 closed merely because its presentation portion passes.

## Tests

Linked/unlinked ticket; one/multiple tickets; pending-draft choices; long title; narrow rail; pinned/unpinned; keyboard, focus, light/dark, and no surprise writes.

**Gate D output:** Focused component tests, owner-review screenshots and honest issue-status update.

---

# Gate E — Hub Cold-Entry Performance RCA

**Priority:** P1 investigation  
**Issue:** [#53](https://github.com/tylerboor-gif/LocAI-Studio/issues/53)

## Known owner symptom

An earlier 8.96-second owner recording showed delayed first entry into Hub/Mission Control, followed by staged appearance of jobs/history and additional content.

The original recording predates the current qualified baseline, and no current representative owner-Mac performance profile has independently proven the bottleneck.

**Do not describe the original recording as an eight-second JavaScript stall.**

## Source findings

`HubWorkspace.tsx` mounts and requests jobs, projects, ledger and presets.

`hub.ts::ensureJobsLoaded()` performs:

- IndexedDB read and job decoding.
- Legacy job settings normalization.
- Wallet reference construction.
- Sequential budget hydration in groups of 32.
- Job-ready publication.
- One initial all-job economic projection.
- Ledger projection flush.

`hubStartupMetrics.ts` already provides bounded measurements for several of these phases and first useful frame.

`tests/hub-execution/v6842-cold-hydration.ts` verifies a 35-job synthetic hydration scenario and protection from unrelated/no-op wallet notifications.

**Source-grounded suspects:** serialized job decoding, wallet hydration waves, expensive economic projection, repeated render/list publication, and the separation between workspace arrival and first useful frame.

**Root cause:** Still unproven. These are investigation targets, not an accepted causal explanation.

## Investigation requirement

Use a non-destructive, representative populated profile and an empty/warm comparison. Never clear or mutate the owner's actual Hub history to make timings look better.

Capture:

- Navigation request and committed workspace arrival.
- Hub component mount.
- Jobs read/decode.
- Wallet reference count and hydration duration.
- Ledger/economic projection duration.
- First useful Hub frame.
- First job/history-list publication.
- Main-thread long tasks and frame gaps.
- Cold versus warm entry.

Separate intentional progressive hydration from actual main-thread blocking.

Use the existing bounded metrics rather than introducing continuous production profiling or logging private job contents.

## Conditional correction

Only implement a narrow performance change if repeatable measurements identify a specific unnecessary bottleneck.

Possible eligible corrections include redundant work, avoidable no-op publication or repeated derived projection, **provided deterministic economics and hydration ordering are preserved**.

Forbidden shortcuts:

- Publishing a job as financially ready before required wallet hydration.
- Deleting or truncating historical jobs.
- Replacing real owner data with synthetic counts.
- Disabling Ledger/economic evidence.
- Skipping historical cost reconciliation.
- Broad Hub viewport/stage redesign (#3).
- Modifying provider, wallet or spending authority for appearance.

If the measured cause is structurally complex, stop the Hub implementation subtask, document the exact RCA and move its correction to a future owner-approved project.

### Performance acceptance

Report same-environment, same-profile **before/after measurements** with median, variability and relevant frame-gap observations. Establish any numeric improvement target only after baseline measurement.

If the owner cannot reproduce the original symptom on current v6.8.5.3, record **NOT REPRODUCED / MONITOR** rather than manufacturing a fix.

**Gate E output:** Measured RCA and, conditionally, one small proven patch. No full Hub redesign.

---

# Gate F — Maintenance Debt and Verification

## F1 — #56 ESLint reduction

Existing historical measurement:

**346 errors / 194 warnings → 295 errors / 194 warnings** during previous debt work.

That prior reduction is real, but the numbers are not automatically the current 6.8.5.3 inventory.

Run one current baseline lint inventory using the repository's established ESLint configuration, capturing exit status, rule distribution and file counts.

Select a small bounded batch of fixes in modules outside the high-risk native, financial and provider-critical paths.

Prioritize safe mechanical or locally provable repairs, not broad React state architecture refactoring.

No blanket disabling, generic `any`, config relaxation, mass formatting or unexplained behavior changes.

Record before/after error and warning counts, changed files and remaining work. **Do not claim whole-source lint PASS unless it actually passes.**

This gate cannot silently turn inherited whole-source lint debt into a new, impossible blocking release requirement.

## F2 — #25 Decision Lab caret

Current `EvidenceDisclosure.tsx` explicitly renders:

- `▸` when collapsed.
- `▾` when expanded.
- Matching `aria-expanded` and `aria-controls`.

The prior defect already received focused correction. Verify browser rendering in the current app, including native marker suppression, keyboard behavior and candidate/history scope.

**Default disposition:** Verification only. Patch only if a defect reproduces.

## F3 — #61 Roundtable export parity

The original portaled-menu click bug was corrected in v6.8.5.1. The owner successfully downloaded a JSON transcript on the Mac.

Remaining checks:

- Markdown.
- Plain text.
- Long multi-seat transcripts.
- Missing/failed/stopped seat representation.
- Keyboard and focus.
- Correct filename, one download and truthful status.

Preserve complete JSON evidence fields. Do not rewrite the already working download path without a reproduced issue.

## F4 — #24 Roundtable density

The name-editor layout received an earlier compacting fix; the owner has not separately accepted every visual edge case.

Inspect the current layout before changing code. Stale financial-status presentation was not conclusively reproduced.

Restrict any correction to visual/editor behavior, not the underlying budget calculation or provider receipts.

## F5 — #54 TAI rail

Verification and small regression corrections only, after Gate C's control consolidation. Do not implement the larger Gallery Conversations #66 or evidence parity #65 under this release.

### Gate F output

A maintenance matrix listing each ticket as:

`REPRODUCED / CORRECTED`, `VERIFIED ALREADY FIXED`, `NOT REPRODUCED`, or `DEFERRED — REQUIRES OWNER EVIDENCE`.

Every classification requires supporting source/test/browser evidence. No automatic GitHub issue closure.

---

# Gate G — Integration, visual acceptance and build handoff

Integrate Gates A–F on one bounded v6.8.5.4 development branch after their individual checkpoints have passed.

## Required cross-surface checks

- TAI app-wide persistence across Test Lab, Hub, Generate, Projects, Roundtable and Gallery.
- One controller/session/composer; no new TAI canvas.
- Full and Mini visual, keyboard and focus parity.
- Live microphone/ambient/engaged status truth.
- No hidden microphone or provider activity.
- Universal Composer mic, text-send, slash navigation, attachment and Stop.
- Existing financial authorization and egress constraints.
- Test Lab Companion/Tuning switch without session reset.
- Camera and screen visual understanding unchanged.
- Hex Tunnel and Surface Field phase continuity unchanged.
- Existing light/dark and reduced-motion behavior.
- Roundtable ticket/data integrity and export evidence.
- Hub retained history and spending evidence intact.

## Owner-Mac acceptance gates

The owner must specifically review:

**A. Natural ambient conversation:** Wake once and complete genuine follow-up turns without repeated wake words.

**B. Header/stage composition:** Actual header relocation, seven-second greeting cycle, slightly raised Full TAI, accepted status spacing.

**C. Composer controls:** No redundant Destinations pill, no unnecessary above-stage Stop, and always-reachable Stop during live sessions.

**D. Roundtable compact context:** No oversized banner and no misleading whole-room diagnosis claim.

**E. Hub responsiveness:** Only if a measured performance patch was made.

Browser/Linux screenshots and Swift simulations do not replace native-Mac speech, audio or owner-visual acceptance.

## Versioning and qualification

Keep source, package and lockfile version at **6.8.5.3** during early implementation gates unless the owner-authorized release sequence explicitly provides otherwise.

After the owner accepts the bounded build candidate:

1. Authorize the mechanical 6.8.5.4 version bump.
2. Update the version authorities, release notes, issue status, Gate G handoff and release regression manifest.
3. Preserve all 17 blocking suites and original v6.8.5.3 evidence.
4. Freeze and record the exact candidate SHA, Git tree and source/test fingerprint.
5. Hand off to a **separate independent qualification session/agent** under explicit owner authorization.

Do not label focused tests as independent release qualification.

Do not run the complete release grid during ordinary builder gates or repeatedly rerun it to chase a green result.

**No automatic merge to `main`, release tag, public GitHub Release or official RELEASE designation.**

---

# Required checkpoints and stop rules

| Checkpoint | Deliverable | Required stop |
|---|---|---|
| S | Baseline audit and frozen source identity | Continue if qualified ancestry matches |
| A | Conversational ambient continuation + native tests | **Stop for owner-Mac speech smoke** |
| B | Canonical header/greeting/stage screenshots | **Stop for owner visual review** |
| C | Redundant-control retirement + Stop safety tests | **Stop for owner Full/Mini smoke** |
| D | Roundtable compact context | Continue after focused verification |
| E | Hub timing RCA / optional scoped correction | Stop subtask if cause not proven |
| F | Bounded lint and ticket verification matrix | Continue after evidence review |
| G | Integrated candidate, changelog, issue register, RESUME and release handoff | **Stop for owner acceptance and independent qualification authorization** |

Every completed gate requires:

- Commit and push to the dedicated feature branch.
- Exact commit SHA.
- Changed-file inventory.
- Focused test commands and exit codes.
- Source-derived RCA or explicitly labeled uncertainty.
- Known limits and owner-dependent checks.
- Accurate continuation instructions in `RESUME.md`.

Preserve intermediate checkpoints. Avoid a single uncommitted overnight change pile.

---

# Explicitly out of scope

- v6.9 Welcome/TAI-first redesign.
- macOS 27 compatibility and new AFM model/runtime adoption (planned separately for v6.8.6).
- Hub full-height stage #3.
- Whole-room automatic Roundtable findings synthesis.
- Gallery Conversations library #66.
- Full per-session evidence architecture expansion #65.
- New native sensory permissions or cloud sensory egress.
- Provider/financial authority redesign.
- Rebuilding camera/ambient visual effects already owner-accepted.
- A second TAI host, intelligence brain, transcript or composer.
- Unbounded Always On listening, automatic mic start or independent background agent autonomy.
- Global lint rewrite or an unsupported whole-source clean-lint claim.
- Product changes made solely to satisfy stale tests.

## Final build definition

**LocAI v6.8.5.4 is complete when TAI can wake into a natural bounded conversation, the Test Lab header/stage and composer have a clean hierarchy, Roundtable's ticket context no longer dominates the workspace, the Hub startup bottleneck has been measured and either safely corrected or honestly deferred, and the small maintenance-ticket claims have precise evidence-backed dispositions.**

The v6.8.5.3 qualified baseline must remain recoverable and untouched until owner approval and independent qualification of the new candidate.
