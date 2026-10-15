LOCAI v6.8.4 — R1 SURGICAL CORRECTIVE REISSUE
COMPLETE OWNER-SMOKE CORRECTION CONTRACT
2026-10-14

TO: CLOUD-SOL 6.1
FROM: LOCAI OWNER / PLANNING

============================================================
MISSION
============================================================

Complete a surgical corrective reissue of LocAI v6.8.4.

The owner has finished the initial functional and visual
smoke of the completed v6.8.4 implementation.

OVERALL OWNER VERDICT:

MAJOR FUNCTIONAL SUCCESS.
CORRECTIVE REISSUE AUTHORIZED.
NO FULL REBUILD.
NO VERSION BUMP.
NO FULL QUALIFICATION GRID.
NO BASELINE PROMOTION YET.

This is an accepted architecture requiring bounded
lifecycle, presentation, receipt and capability corrections.

Preserve the original implementation and all passing evidence.

Do not reinterpret the requested corrections as authorization
for a new feature build or unrelated architectural redesign.

============================================================
0. BASELINE AND BRANCH SAFETY
============================================================

Repository:
tylerboor-gif/LocAI-Studio

Completed implementation branch:
feat/v6.8.4-tai-local-intelligence-gemini-live

Expected final Gate F head:
a79178caf784500d84a2b35da6d3d63d5f1458e1

FIRST:

1. Verify the remote branch and exact source identity.
2. Inspect the completed Gate B, D, E and F handoffs.
3. Preserve all existing qualifications, receipts, manifests,
   owner-pending items and historical failures.
4. Do not repeat already completed investigations or tests
   without a demonstrated need.
5. Create a dedicated corrective branch:

   fix/v6.8.4-r1-owner-smoke

6. Work from the completed v6.8.4 implementation,
   not the older v6.8.3.5 baseline.
7. Keep the application version at v6.8.4.

Do not modify the stable baseline branch.

Do not merge, tag RELEASE, force-push, rewrite history or
discard historical evidence.

Inspect existing source before changing any behavior.

Clearly distinguish:
- Owner-observed failures.
- Source-confirmed defects.
- Plausible RCA leads.
- Verified corrective results.
- Owner Mac/browser/provider validation still pending.

============================================================
1. PRESERVE OWNER-ACCEPTED FUNCTIONALITY
============================================================

The owner has personally smoke-tested:

PASS — Genuine local Qwen3.5-4B MLX inference.
PASS — Qwen conversational responses.
PASS — Qwen spoken through Apple's native speech helper.
PASS — Gemini 3.8 Live Paid conversation.
PASS — Gemini 3.8 Live Free conversation.
PASS — Separate Free/Paid Gemini credential profiles.
PASS — Genuine Gemini native listening/speaking visuals.
PASS — Gemini session countdown displayed in the siderail.
PASS — Existing Event Horizon appearance and neural visuals.
PASS — New contextual settings siderail architecture.
PASS — Locally retained conversation/export capability exists.

Gemini Free initially failed after switching from Paid,
but connected and conversed successfully after a browser
refresh. This is a confirmed successful Free-profile transport
smoke with a separate profile-switch lifecycle defect.

Owner-reported successful Free conversation is NOT independent
verification of actual Free-project billing entitlement.

Owner-reported successful Paid conversation is NOT an
independently reconciled Google invoice.

Keep those distinctions intact.

DO NOT:

- Replace the Qwen inference architecture.
- Replace the Apple speech helper.
- Rebuild the Gemini Live transport.
- Replace the Event Horizon renderer.
- Change financial or Governor authority to make tests pass.
- Merge the Gemini Free and Paid credential paths.
- Add automatic Free-to-Paid fallback.
- Make paid provider calls.
- Perform another full implementation cycle.
- Requalify unrelated successful functionality.

The objective is to preserve this successful build.

============================================================
2. FUNC-04 — GEMINI FREE/PAID PROFILE SWITCHING
============================================================

PRIORITY: HIGH
OWNER FAIL
SOURCE-IDENTIFIED LIFECYCLE DEFECT

Owner reproduction:

1. Successfully connected using Gemini Live Paid.
2. Changed selection to Gemini Live Free.
3. Free profile was visibly selected.
4. UI incorrectly displayed:

   "Resume approved Google session"

5. Attempt to start failed with:

   "No compatible current resumption handle."

6. Owner refreshed the browser.
7. Selected Gemini Live Free.
8. A new session connected and conversed successfully.

SOURCE LEAD:

TaiConversation.tsx maintains a local resume boolean.

The current profile-switch flow clears some approval state
but does not consistently reset the stale resume selection.

The Gemini Live adapter correctly rejects a resumption
handle belonging to another profile.

PRESERVE THAT BACKEND SAFETY GUARD.

REQUIRED CORRECTION:

- Reset resumption state when Free/Paid profile changes.
- Clear stale session approval on profile change.
- Clear or revalidate approval on credential revision changes.
- Reset consent when applicable privacy terms, rates,
  duration or relevant financial settings change.
- Never retain a hidden stale Resume selection.
- Offer Resume only for a compatible current handle,
  credential profile and revision.
- Start a fresh session when no valid compatible
  resumption handle exists.
- No silent reconnect.
- No automatic Paid/Free credential substitution.
- No Free-to-Paid fallback.
- Preserve explicit session approval.

REQUIRED TESTS:

Paid -> Free -> fresh session.
Free -> Paid -> fresh session.
Same-profile compatible resume.
Cross-profile resume rejection.
Stale/expired resume rejection.
Credential revision replacement.
Consent invalidation.
Browser reload persistence.

EXPECTED RESULT:

Switching profiles must not require a browser refresh.

============================================================
3. VIS-01 — APPLE VOICE SELECTOR POPUP
============================================================

PRIORITY: MEDIUM
OWNER VISUAL FAIL
SPECIFIC CSS CONFLICT IDENTIFIED

The native Apple voice chooser distorts the contextual
settings siderail when opened.

Observed symptoms:

- Menu disrupts surrounding controls.
- Voice options reflow the layout.
- Menu labels wrap awkwardly.
- Popup presentation does not fit the narrow rail.

SOURCE LEAD:

src/styles/62-v684-tai-context.css

The new contextual stylesheet overrides the earlier
voice popup with:

position: relative

The established voice component was designed around
an anchored, absolutely positioned popup.

Investigate the interaction with the earlier stylesheet
and its minimum-width contract.

REQUIRED:

- Restore a properly anchored compact voice popover.
- No reflow of surrounding settings.
- No clipping outside the intended viewport.
- Preserve keyboard navigation.
- Preserve Escape dismissal and focus behavior.
- Preserve actual Mac voice discovery.
- Preserve selected voice identity.
- Handle long lists and long voice names gracefully.

Do not replace the native speech adapter to fix CSS.

============================================================
4. VIS-02 — SETTINGS SIDERAIL DESIGN CONSISTENCY
============================================================

PRIORITY: MEDIUM
OWNER VISUAL FAIL

The new contextual settings siderail is structurally
accepted and is a substantial improvement.

PRESERVE ITS ARCHITECTURE.

However, the owner observed:

- Transparent or unfinished-looking buttons.
- Large square native dropdowns.
- Controls not conforming to LocAI's design system.
- Detached checkbox indicators.
- Text wrapping into narrow fragments.
- Clipped labels and descriptions.
- Inconsistent spacing and visual hierarchy.
- Misaligned controls.
- Excessive exposed option rows.
- Settings competing for limited horizontal space.

REQUIRED:

Apply the existing LocAI design language consistently.

Use:
- Compact pill controls.
- Segmented controls where appropriate.
- Intentional disclosure groups.
- Consistent button hierarchy.
- Consistent spacing and typography.
- Clear selected/hover/disabled/focus states.
- Properly aligned labels and values.
- Accessible hit areas.

GENERAL UI RULE:

Prefer LocAI-style toggle switches over raw checkboxes
for Boolean settings.

Explicit financial/privacy consent must remain an
unambiguous, affirmative owner action regardless of its
visual presentation.

No consent can become preapproved merely because its
control is represented as a toggle.

Do not globally use overflow-wrap:anywhere in places
where it breaks normal control labels into fragments.

VERIFY:

Light and dark themes.
Pinned and unpinned settings rail.
Narrow and wide desktop viewports.
Expanded and collapsed settings groups.
Long labels and option lists.
Keyboard and pointer interaction.

Do not redesign unrelated LocAI surfaces.

============================================================
5. VIS-05 — UNIVERSAL INTELLIGENCE/VOICE MODE SELECTOR
============================================================

PRIORITY: MEDIUM
OWNER UX CORRECTION

The settings rail currently exposes too many individual
response-mode buttons.

Replace this arrangement with ONE compact mode selector.

Suggested label:

Intelligence & Voice ▾

It should communicate the currently selected mode and
group the existing eligible options.

Include:

LOCAL:
- Qwen text only.
- Qwen + Apple speech.

CLOUD:
- Grok native voice.
- Gemini Live Free.
- Gemini Live Paid.

REHEARSAL:
- Apple fixture dialogue.
- Rehearsal without audio.
- Any existing notes-only mode that remains applicable.

Preserve actual transport availability and eligibility.

Where possible, indicate:
- Local vs provider.
- Free-eligible vs paid.
- Microphone/content egress.
- Readiness and required approval.

IMPORTANT:

Selecting a mode must NEVER automatically:

- Start microphone capture.
- Connect to a provider.
- Resume a previous paid session.
- Authorize financial exposure.
- Send user data.

Mode selection and session authorization remain separate.

Do not create a new transport registry.

============================================================
6. VIS-03 — GEMINI ACCOUNT WIDGET PRESENTATION
============================================================

PRIORITY: MEDIUM
OWNER VISUAL FAIL
CREDENTIAL INTAKE FUNCTIONALLY ACCEPTED

The new Gemini Free/Paid credential separation works.

The owner saved the dedicated Free key through the new
Accounts widget, while preserving the existing Paid key.

The layout is visually unacceptable.

Observed:

- Oversized dark rectangular panels.
- Tiny low-contrast labels.
- Excessive empty horizontal space.
- Raw-looking form controls.
- Poor grouping of credentials and disclosures.
- Weak Free/Paid visual distinction.
- Controls inconsistent with LocAI Accounts design.

REQUIRED:

Reuse the design conventions of existing provider
Accounts settings, especially Alibaba's established
multi-profile pattern where appropriate.

Present clear, compact configuration groups:

GEMINI LIVE PAID
GEMINI LIVE FREE

Each profile should have:

- Clearly identified project/profile.
- Credential configured/not configured status.
- Validation and entitlement status.
- Relevant privacy disclosure.
- Relevant pricing disclosure.
- Appropriate save/remove controls.
- Compact and readable field arrangement.

PRESERVE:

Separate credential storage.
Existing Paid Gemini key.
Dedicated Free Gemini key.
Trust boundaries and launcher routing.
No exposed secrets.
No automatic provider request on page render.
No changes to unrelated Gemini surfaces.

Do not change credential architecture for visual reasons.

============================================================
7. VIS-07 / VIS-08 — GEMINI PROFILE-SPECIFIC TERMS
============================================================

PRIORITY: HIGH FOR ACCURACY
OWNER FAIL

The owner observed that Paid and Free disclosure content
bleeds across the profile-specific UI.

CURRENT DEFECTS:

- Paid display includes Free-tier data-use warnings.
- Free display includes Paid-style financial controls.
- Mixed Free and Paid pricing paragraphs.
- Controls and disclaimers are visually overwhelming.
- Free eligibility is not adequately distinguished
  from independent billing verification.

SOURCE LEAD:

Current pricing/disclosure copy combines Paid and Free
information into a shared label.

CORRECT PRESENTATION:

GEMINI PAID:

- Show applicable Paid-tier privacy terms.
- Do not display the Free-tier product-improvement warning.
- Show Paid usage rates and required owner consent.
- Preserve explicit Unknown-billing disclosures.
- Preserve all financial safeguards.

GEMINI FREE:

- Show eligible Free model rates.
- Clearly identify the dedicated Free project/profile.
- Show Free-tier-specific privacy/data-use disclosures.
- Explain that current billing entitlement is unverified.
- Do not show Paid Tier 1 prices as Free charges.
- Do not expose irrelevant Paid-style advisory controls
  as the normal Free-tier experience.

BOTH:

- Disclose that microphone audio and content leave the Mac.
- Require explicit owner approval.
- Preserve exact selected credential/profile.
- Preserve provider billing uncertainty.
- Never imply a guaranteed $0 invoice without evidence.
- Never allow automatic Free-to-Paid fallback.
- Never misrepresent a duration cap as a billing ceiling.

IMPORTANT FINANCIAL AUTHORITY RULE:

The existing broker currently requires Advisory approval
for Gemini because billing entitlement and eventual charges
are not independently established.

DO NOT bypass that safeguard merely to simplify the UI.

Create a concise, truthful Free-specific admission
presentation while preserving the necessary backend
authority and Unknown-exposure controls.

If a backend authority change is genuinely unavoidable,
stop and explain it before making that change.

No silent financial-semantic changes.

============================================================
8. VIS-06 — CONVERSATION HISTORY AND EXPORT
============================================================

PRIORITY: MEDIUM
OWNER VISUAL / USABILITY FAIL

The retained transcript feature is accepted as a valuable
new capability, but the settings rail presentation is poor.

Observed:

- Transcript rows cramped into the narrow rail.
- Long messages clipped or awkwardly wrapped.
- Conversation metadata too dense.
- Session selection not visually obvious.
- Multiple exposed export buttons.
- Poor distinction between different Qwen/Gemini sessions.

REQUIRED:

A. ONE EXPORT SELECTOR

Replace separate exposed download buttons with:

Export ▾

Available options should include:

- Markdown.
- JSON diagnostics.

Use actual existing export implementations.

B. CLEAR SESSION IDENTITY

Show enough metadata to distinguish:
- Qwen local sessions.
- Gemini Free sessions.
- Gemini Paid sessions.
- Grok sessions where applicable.
- Current vs historical conversations.

Do not let a historical Qwen export be mistaken for the
current Gemini session.

C. BETTER TRANSCRIPT PRESENTATION

- Properly contained readable transcript rows.
- Expand or inspect long messages.
- No arbitrary loss of displayed text.
- Compact but readable timestamps and sources.
- Preserve generated versus heard distinctions.
- Preserve interruption and delivery evidence.

D. PRESERVE DATA

Do not change the retention architecture unnecessarily.

Preserve existing IndexedDB provenance, export formats,
session identity and local-first privacy.

============================================================
9. FUNC-02 — TRANSCRIPT COMPLETENESS
============================================================

PRIORITY: HIGH FOR DATA INTEGRITY
OWNER-OBSERVED
RCA PARTIALLY IDENTIFIED

Original observation:

User speech can appear in full while being recognized,
but after submission some displayed text appears shorter.

INITIAL SOURCE LEADS:

A. The floating streamer has presentation clipping.
B. Final recognition replaces earlier partial recognition.

UPDATED OWNER EVIDENCE:

A later Mac screenshot shows the user's complete recognized
turn appearing in the conversation display.

This supports a PRESENTATION-CLIPPING explanation for at
least part of the problem.

DO NOT assume recognized text is actually being lost.

REQUIRED INVESTIGATION:

Compare, for the same session and turn:

1. Live partial recognition.
2. Final ASR result.
3. Session reducer state.
4. Floating transcript display.
5. Retained IndexedDB record.
6. Markdown export.
7. JSON diagnostics export.
8. Retained record after reload.

Determine whether any loss is:

- Presentation-only clipping.
- Legitimate partial-to-final ASR correction.
- Incorrect finalization replacement.
- Actual retained data loss.
- Export-selection confusion.
- Delayed persistence.

Only fix defects established by evidence.

Preserve final recognized text accurately.

Do not automatically treat provisional words as confirmed
speech when Apple revises its final recognition.

Preserve available diagnostic evidence when partial and
final text differ.

TEST:

Long utterance.
Multiple partial updates.
Final ASR correction.
Interrupted user turn.
Interrupted TAI reply.
Export and reload.
Session switching.

Preserve generated, spoken, heard and interrupted
attribution honestly.

============================================================
10. FUNC-01 — QWEN STARTUP / SESSION CLEANUP
============================================================

PRIORITY: HIGH
SOURCE-IDENTIFIED STATE DEFECT

Owner observed:

- "No live session"
- "Start session"
- "Stop speaking"

appearing simultaneously after a failed Qwen session.

SOURCE LEAD:

An error path can clear the playback marker while
retaining activeResponseId.

TaiConversation.tsx treats the presence of that ID
as sufficient reason to display Stop speaking.

REQUIRED:

Correct terminal session-state ownership.

On error, stop, cancellation or failed connection:

- Reconcile active response identity.
- Reconcile playback state.
- Preserve accurate interruption receipts.
- Preserve generated/heard text evidence.
- Reject stale events from older sessions.
- Allow clean restart.
- Avoid duplicate stop/interrupt operations.

Do not merely hide the inconsistent controls with CSS.

TEST:

Failed start.
Error during generation.
Error during speech playback.
Stop before first audio.
Natural interruption.
Repeated Start/Stop.
Error -> restart.
Late helper events.
Concurrent Qwen request rejection.

Do not modify Qwen inference or queue semantics
beyond demonstrated lifecycle needs.

============================================================
11. FUNC-05 — QWEN APPLE VOICE SELECTION
============================================================

PRIORITY: HIGH
NEW FINAL OWNER-SMOKE FINDING

OWNER REPORT:

The selected macOS voice in the Qwen + Apple speech
dropdown does NOT reliably change the audible voice.

This previously worked when using Apple's fixture-dialogue
voice mode.

This finding was discovered after the original R1 scope
was drafted and is explicitly included here.

SOURCE INVESTIGATION ALREADY ESTABLISHED:

- TestLab.tsx stores voice IDs by transport.
- Qwen and Apple fixture have distinct preference entries.
- sessionController.ts passes voiceId when connecting.
- appleSpeechAdapter.ts stores voiceId at connection time.
- Native speech commands include voiceId.
- TaiSpeechHelper.swift resolves voiceId through
  AVSpeechSynthesisVoice(identifier:).
- The helper silently falls back to default if a supplied
  identifier cannot be resolved.

These are known code paths, NOT a confirmed final RCA.

POSSIBLE CAUSES TO INVESTIGATE:

A. User changes voice while an existing Qwen session
   is active, but the adapter retains its original voiceId.

B. Separate fixture/Qwen voice preferences become stale
   or appear to reference the wrong transport.

C. Voice IDs are persisted correctly but do not reach
   the currently active native helper session.

D. Native macOS voice resolution fails and silently
   substitutes the system default.

E. Another demonstrated lifecycle or UI issue.

DO NOT GUESS WHICH ONE IS RESPONSIBLE.

REQUIRED:

1. Trace selected voice identity end to end:
   - Settings dropdown.
   - Local voice preferences.
   - Test Lab start operation.
   - Session controller.
   - Apple speech adapter.
   - Native speech command.
   - AVSpeechSynthesizer voice selection.

2. Compare Apple fixture and Qwen on the same Mac
   using identical installed voice identifiers.

3. Test voice selection BEFORE session startup.

4. Test changing selection DURING an active session.

5. Test Stop -> Restart with the new selection.

6. Test persistence after a browser reload.

7. Detect unavailable or invalid voice identifiers
   rather than silently claiming the requested voice
   is active.

8. Preserve separate voice preferences where appropriate.

9. Make the UI accurately indicate when changes take effect.

If a voice change applies ONLY to the next session,
state that clearly.

If safely supported during a live session, ensure that
voice changes affect subsequent utterances without
interrupting active speech or corrupting receipts.

CRITICAL:

Do not replace Apple's working speech architecture.

Preserve:
- Sequential Qwen speech segmentation.
- Native TTS playback.
- Heard-text receipts.
- Cancellation.
- Genuine natural barge-in.
- Existing microphone privacy.
- No paid provider involvement.

Provide targeted regression evidence.

Actual audible voice identity remains an OWNER MAC test.

============================================================
12. VIS-04 — IDLE HORIZON HEX BREATHING
============================================================

PRIORITY: MEDIUM
OWNER VISUAL FAIL
SPECIFIC FRAME-PACING LEAD

Owner observation:

The external hex lattice is jerky when TAI is resting.

During genuine listening and speaking, the surrounding
hex animation becomes smooth.

SOURCE LEAD:

horizonBus.ts uses approximately:

REST: 30 FPS
ACTIVE: 60 FPS

This is a plausible contributor to the observed
difference in smoothness.

It is NOT proof that the shader is otherwise correct.

REQUIRED:

Investigate frame cadence, frame pacing and shader
sampling while preserving the existing visual design.

FIRST:

Perform a bounded comparison of resting 30 FPS
versus resting 60 FPS with stable animation timing.

Investigate whether improved pacing removes the
visible stutter before changing shader geometry.

Preserve:
- Event Horizon's accepted darkness/depth.
- Neural core.
- Photon ring.
- External hex geometry.
- Genuine speaking/listening animations.
- Calm mode.
- Reduced-motion rules.
- Adaptive performance.
- FLIP minimize/restore transition.

Do not redesign the Event Horizon.

Do not use slow cloud WebGL performance as proof of
the owner's Mac GPU performance.

Provide an owner-testable comparison or clear
targeted smoke instructions.

IMPORTANT:

The separate MINI TAI dock-ring/disc flicker is
OUT OF SCOPE for this R1.

It belongs to v6.8.4.1.

============================================================
13. FUNC-03 — GEMINI NATIVE VOICE SELECTION
============================================================

PRIORITY: MEDIUM
PROVIDER CAPABILITY GAP

OWNER OBSERVATION:

Gemini Live Paid and Free both support genuine
native voice conversation.

However, no voice selector is offered.

SOURCE LEAD:

The existing Gemini adapter declares:

voiceSelection: false

and returns no voice roster.

Google Live provides native voice-selection controls,
subject to exact model and API compatibility.

REQUIRED INVESTIGATION:

- Verify supported voice IDs for the exact integrated
  Gemini Live model and current API.
- Verify voice-selection configuration requirements.
- Determine whether voice identity is controlled during
  ephemeral-token issuance or session initialization.
- Determine how choices are represented in LocAI's
  existing voice preference registry.

IF BOUNDED AND COMPATIBLE:

Implement a compact Gemini-native voice selector.

It must:
- Show only verified supported voices.
- Preserve provider default as a valid choice.
- Persist the selected preference locally.
- Apply the choice to the correct approved session.
- Work with both Free and Paid profiles.
- Preserve credential/profile isolation.
- Avoid silent reconnects.
- Avoid unauthorized paid calls.
- Preserve session approval and billing disclosures.

TEST configuration and profile identity deterministically.

Actual voice identity requires owner live smoke.

IF THIS REQUIRES SUBSTANTIAL TRANSPORT REDESIGN:

Do not destabilize the two owner-accepted Gemini routes.

Document the exact blocker and defer this specific
capability for owner decision.

Do not falsely mark voice selection implemented.

============================================================
14. FIN-01 — TAI SESSION USAGE ESTIMATOR
============================================================

PRIORITY: HIGH FOR PRODUCT ACCURACY
FINAL OWNER UX REQUEST

CURRENT PROBLEM:

The TAI settings siderail displays a generic
"Spend this session" section using Hub's $0.00 chip.

This is contextually wrong and potentially misleading.

REQUIRED:

Replace the Hub spend chip with a compact:

TAI SESSION USAGE

component.

This component must describe the CURRENT TAI session.

It must not use an unrelated Hub subtotal.

DATA SOURCE:

Use existing canonical pricing, telemetry, provider
usage observations and financial receipts.

Do not introduce a second billing ledger.

EXPECTED STATES:

A. NO ACTIVE SESSION

Display:
Idle / No current TAI usage.

Do not display a misleading Hub $0.00 cost.

B. LOCAL QWEN

Display:
- Local intelligence runtime.
- Zero external inference API charge.
- Available measured local tokens/timing.
- Memory/compute telemetry only if genuinely measured.

Do not imply local hardware energy is free.

C. GROK REALTIME

Display:
- Elapsed session time.
- Applicable rate-based estimate.
- Derived estimate versus actual invoice distinction.
- Tool costs separately where applicable.

D. GEMINI PAID

Display:
- Provider usage observations.
- Token/audio usage where actually reported.
- Defensible pricing-based estimates.
- Clear uncertainty and confidence labels.

Do not sum potentially cumulative usage snapshots
as though each were a separate charge.

If actual session total cannot be established:

SHOW UNKNOWN.

Do not invent an invoice.

E. GEMINI FREE

Display:
- Eligible Free-rate context.
- Actual provider-reported usage observations.
- Selected Free profile identity.
- Billing entitlement unverified where applicable.

Do not call conditional Free eligibility a proven $0 bill.

GENERAL RULES:

Distinguish:
- Known zero external API charge.
- Estimated.
- Derived.
- Provider-reported.
- Actual reconciled.
- Unknown.

Never present a duration limit as a provider billing ceiling.

Never present provider-generated usage metadata as a
reconciled Google invoice without supporting evidence.

Preserve all current financial and Governor authority.

The display should answer:

WHAT IS TAI USING?
WHAT DO WE KNOW IT COSTS?
WHAT REMAINS UNKNOWN?

============================================================
15. DESIGN SYSTEM AND VISUAL ACCEPTANCE
============================================================

This corrective reissue must follow the existing
LOCAI_DESIGN_SYSTEM.md and LOCAI_UI_UX_SKILL.md.

Do not create an isolated visual language for TAI.

Use the existing LocAI tokens and interaction patterns.

Preserve:

- Compact controls.
- Rounded pills.
- Clear hierarchy.
- Established light/dark treatment.
- Proper provider accents.
- Accessible state indications.
- Stable siderail layout.
- Consistent settings density.

The corrected TAI rail should visually belong to
the same application as the established Accounts,
Hub and provider settings surfaces.

Do not substitute one collection of generic forms
for another.

OWNER SCREENSHOTS ARE ACCEPTANCE EVIDENCE,
NOT A SOURCE OF INVENTED COMPONENT REQUIREMENTS.

Builder should inspect actual implemented components
and CSS before modifying them.

============================================================
16. IMPLEMENTATION SEQUENCING
============================================================

Recommended sequence:

GATE R1-A — FUNCTIONAL LIFECYCLE

- FUNC-04 Free/Paid profile switching.
- FUNC-01 Qwen error/restart cleanup.
- FUNC-05 Apple voice selection.
- FUNC-02 transcript integrity investigation.

Commit and push recovery checkpoint.

GATE R1-B — PRESENTATION

- VIS-01 voice popup.
- VIS-02 settings controls.
- VIS-05 compact mode selector.
- VIS-06 transcript/export controls.
- VIS-03 Gemini Accounts layout.
- VIS-07/08 profile-specific presentation.

Commit and push recovery checkpoint.

GATE R1-C — CAPABILITY AND RECEIPTS

- FIN-01 TAI session usage estimator.
- VIS-04 idle hex frame pacing.
- FUNC-03 Gemini native voice selection,
  if safely achievable within the bounded contract.

Commit and push recovery checkpoint.

This ordering is guidance, not authority to rewrite
unrelated code.

Preserve one coherent source history.

If a late correction invalidates earlier targeted
test results, rerun only the affected checks.

============================================================
17. DURABLE RECOVERY CHECKPOINTS
============================================================

NEW STANDING CLOUD-SOL RULE:

During extended implementation, commit and push
small coherent WIP checkpoints approximately every
15–20 minutes of meaningful source work.

Also checkpoint before lengthy or risky operations.

These checkpoints should be:

- Committed to the isolated corrective branch.
- Pushed to GitHub.
- Clearly labeled WIP or recovery.
- Free of generated files and secrets.
- Non-destructive.
- Recoverable by another Codex session.

A WIP commit is NOT:

- An implementation gate PASS.
- A completed qualification.
- An owner acceptance result.
- A release candidate declaration.

Do not run tests or builds merely to create
a recovery checkpoint.

Do not interrupt an active file edit solely because
the timer has reached 15 minutes.

Use coherent stopping points.

Before increasing push frequency, check whether
the repository triggers expensive automatic CI workflows.

Do not enable additional CI/qualification.

If the execution service disconnects, the most recent
pushed checkpoint should allow recovery without rework.

No force-push or history rewriting.

============================================================
18. TARGETED TESTING ONLY
============================================================

This is a SURGICAL corrective reissue.

DO NOT RUN THE FULL RELEASE QUALIFICATION GRID.

The completed original implementation evidence
must remain preserved.

Run only focused tests affected by modified code.

REQUIRED COVERAGE:

- Gemini profile switching.
- Free/Paid credential isolation.
- Consent invalidation.
- Resume handle identity.
- Qwen lifecycle error/restart.
- Apple voice ID routing and preference persistence.
- Native helper voice-command contract.
- Transcript finalization and export integrity.
- Settings rail interaction.
- Gemini Accounts rendering.
- Session usage estimator correctness.
- Honest Unknown-versus-zero semantics.
- Horizon frame-policy behavior.
- Gemini voice configuration if implemented.

Preserve previous targeted PASS evidence that remains
applicable to unchanged code.

Do not claim passing results for unexecuted tests.

On FINAL FROZEN CORRECTIVE SOURCE:

Run:
- Version consistency.
- Typecheck.
- Production build.
- Required directly affected regression tests.

Avoid redundant repeated full builds.

No paid provider requests.

No live Gemini/xAI calls.

No autonomous Hub jobs.

No full release grid.

Real Mac speech and GPU behavior require separate
owner smoke and cannot be certified by Linux fixtures.

No source change may be made after freezing the tested
implementation without identifying which checks
became invalid and rerunning only those affected.

============================================================
19. DOCUMENTATION AND RELEASE HANDOFF
============================================================

Keep the application version:

v6.8.4

Designation:

v6.8.4 R1
SURGICAL CORRECTIVE REISSUE
OWNER ACCEPTANCE PENDING

Update applicable:

- BUILD_STATE.md
- RESUME.md
- Existing v6.8.4 qualification/claim registers
- Issue register
- Corrective release notes
- Source/evidence manifest

Record:

1. All owner-observed findings.
2. Each finding's initial state.
3. Source-confirmed RCA versus hypotheses.
4. Exact correction made.
5. Changed files and justification.
6. Passing original implementation evidence preserved.
7. Original failed receipts preserved.
8. New targeted tests and results.
9. Owner Mac/browser smokes still required.
10. Any unimplemented or deferred requirement.
11. Exact source SHA.
12. Source tree fingerprint.
13. Checksum manifest.
14. Remaining financial/provider Unknowns.

Preserve original Gate B/D/F evidence and all prior
passing regressions.

Do not retroactively edit earlier results to make
the correction appear successful.

Provide:

- Final pushed corrective branch.
- Source commit SHA.
- Recoverable full source ZIP.
- Full-history Git bundle.
- Checksum manifest.
- Corrective qualification report.
- Issue register.
- BUILD_STATE.md.
- RESUME.md.
- Owner-smoke checklist.

Any final documentation-only commit must be clearly
distinguished from the frozen tested application source.

Preserve non-documentation source equivalence.

============================================================
20. OWNER ACCEPTANCE HOLD
============================================================

STOP after delivering the R1 implementation,
targeted evidence and recovery artifacts.

Do not start Cloud-Luna's independent qualification.

Do not run the full 17-suite grid.

Do not merge into the qualified baseline.

Do not tag RELEASE.

Do not silently promote the corrective candidate.

Do not start v6.8.4.1.

Wait for the owner's Mac visual and functional smoke.

After owner acceptance, Cloud-Luna will handle
independent final qualification and integration.

============================================================
21. EXPLICITLY OUT OF SCOPE
============================================================

DO NOT ADD THE FOLLOWING:

- Mini TAI periodic dock-ring flicker correction.
- Full microphone echo-cancellation architecture.
- New wake-word or music-processing functionality.
- Gemini 4 Argon integration.
- Hub artifact UI #6/#7.
- Hub Worker Inspector #35.
- Universal TAI composer #37.
- Model qualification packet #38.
- Luna Decisions API Hub advisory.
- Global Ledger visual redesign.
- Apple native-capability research.
- New self-build execution.
- Broad Mission Control viewport changes.
- Unrelated design-system overhaul.
- New provider/tool financial permissions.

These are future v6.8.4.x or pre-v6.9 workstreams.

Do not turn this corrective reissue into a feature build.

============================================================
FINAL OWNER DIRECTIVE
============================================================

This was a highly successful v6.8.4 implementation.

The owner has personally confirmed:

- Local Qwen conversation.
- Native Apple speech.
- Gemini Live Paid.
- Gemini Live Free.
- Genuine native Live animation.
- Accepted Event Horizon visuals.
- Improved contextual settings organization.

Preserve all of it.

Correct the remaining:

- Gemini profile-switch/resume bug.
- Qwen session-state cleanup.
- Qwen/Apple selected voice fidelity.
- Transcript display and integrity.
- TAI settings siderail styling.
- Voice and intelligence selectors.
- Gemini Accounts design.
- Free/Paid disclosures.
- Native Gemini voice selection where bounded.
- TAI-specific session usage estimator.
- Idle Horizon hex pacing.

No speculative redesign.
No financial authority shortcuts.
No fabricated acceptance.
No unnecessary qualification reruns.

Deliver one clean, recoverable, version-preserving
v6.8.4 R1 corrective candidate.

STOP AT OWNER ACCEPTANCE HOLD.

LET'S LAND THIS PROPERLY.