LocAI v6.8.4.1 — Implementation Build Plan
TAI Stabilization · Gemini Free Workflow · Gemini 4 Argon · Hub UX Closure · Design-System Consistency
Date: October 15, 2026
Implementation owner: Cloud-Sol
Owner acceptance: Mac/browser visual and live smoke
Independent qualification: Cloud-Luna
Target version: 6.8.4.1
Disposition until qualification: CANDIDATE / NOT QUALIFIED / NOT RELEASED
1. Authoritative baseline
Cloud-Sol must begin from the qualified, integrated v6.8.4 R1 baseline.
Property	Required value
Repository	tylerboor-gif/LocAI-Studio
Stable development branch	v6.8.3.2
Baseline commit	c2669433193e2313464ae45b61180feda8bd6362
Baseline Git tree	f74a7f0fd5f2ae53390a38951afaa48b63cb936d
Application version	6.8.4
Qualified source entries	1,022
Qualified source fingerprint	63faff8264489b764f42b00e073e334250809d3fe4b7b119f26356e09121a1c6
Qualification	239/239 PASS · 17/17 permanent suites
Owner disposition	Accepted with documented exceptions


Create a new feature branch:
feat/v6.8.4.1-tai-stabilization-argon-hub-ux
Verify exact baseline ancestry before implementation.
Do not rebuild from the previous corrective branch, substitute an older archive, or reconstruct the qualified source.
The v6.8.4 historical branch and qualification evidence must remain preserved.
Governing architecture: TAI owns conversational presentation and intelligence orchestration. LocAI retains deterministic authority for provider eligibility, permissions, privacy, financial admission, execution, evidence, and durable state.
The existing canonical LocAI project direction remains authoritative. Do not create another master roadmap or competing architectural constitution.
2. Release objectives
This release contains six implementation lanes.
Lane	Priority	Scope
A	P1	Mini-TAI flicker, pinned-sidebar-aware docking, FLIP stability, Black point effectiveness
B	P1	Native Apple voice discovery, real interruption integrity, microphone feedback
C	P1	Gemini Free/Paid workflow correction, provider isolation, voice selection placement, Gemini 4 Argon integration
D	P1	Hub artifact presentation corrections #6 and #7
E	P1	Worker Inspector and transient close-control consistency #35
F	P2	TAI design-system consistency: compact pills, toggles, selectors, composer controls


The five owner-earmarked observations from v6.8.4 are explicitly incorporated.
The newly reported Gemini Free workflow defects are additional required acceptance conditions within Lane C, not another independent workstream.
Release success
v6.8.4.1 should leave TAI visibly stable, capable of selecting an available voice, able to distinguish real interruptions from audio feedback, and pleasant to operate using established LocAI interaction patterns.
Gemini Free must no longer require irrelevant provider-response and spending-control manipulation merely to recover the testing flow after an initial run.
Gemini 4 Argon must be integrated as a fully qualified exact model—not a superficial picker addition.
Hub's specified artifact and inspector defects must be corrected without reopening its broader execution or viewport architecture.
3. Gate 0 — Source Investigation and Contract Freeze
No production changes before completing this gate.
Cloud-Sol must inspect the qualified source, existing relevant GitHub issues, affected tests, and the accepted design references.
Produce a concise evidence-backed investigation covering:
1. Current behavior and owner-observed failure.
2. Actual owning component and source path.
3. Root cause where established.
4. Candidate correction and alternatives where meaningful.
5. Affected financial, provider, and lifecycle boundaries.
6. Required deterministic and owner-live acceptance evidence.
7. Any requirement whose root cause remains unproven.
Do not convert a plausible hypothesis into a confirmed RCA.
Specific investigation requirements
Mini-TAI: Distinguish dock flicker, elevated-volatility stutter, geometry/occlusion, FLIP transition defects, and renderer lifecycle behavior. These may have different causes.
Apple speech: Distinguish helper voice-enumeration failure, transport failure, an actual empty roster, stale preference identity, and voice-selector presentation defects.
Gemini: Reproduce Free → Stop → Free and Paid → Free → Paid, including the owner's reported need to change provider-response settings and financial controls before Test/Execute becomes available.
Important source boundary: The current TAI rail exposes Check readiness and session Start controls, but I have not identified the exact owner-described Test/Execute/provider-response controls in that component. Trace the real originating surface and event lifecycle before attributing the defect to TaiConversation.tsx. If reproduction depends on a separate Lab or provider-test flow, identify it explicitly.
Hub: Inspect the actual retained completed Tesseract artifact in collapsed and expanded presentations. Inspect sticky ancestors, stacking contexts, and existing header/action composition before modifying CSS.
Visual styling: Compare current TAI controls directly against the mature Interact/Grok interface and the existing LocAI design system.
Gate 0 must produce a bounded implementation matrix. Do not expand scope merely because neighboring code is imperfect.
4. Lane A — Mini-TAI Stability and Workspace-Aware Docking
A1 — Periodic mini flicker
Observed: Mini-TAI periodically fades or disappears despite otherwise functioning.
Determine whether the defect originates from renderer disposal/recreation, temporary canvas opacity, compact-mode state, FLIP lifecycle, animation cadence, or another demonstrated cause.
Correct the actual lifecycle or presentation fault.
Acceptance:
- Mini-TAI remains visible during sustained idle operation.
- No periodic disc or ring disappearance.
- Full ↔ mini transitions remain continuous.
- Live speaking/listening state changes do not remount or erase the visualization.
- No introduced GPU/context churn.
- Reduced-motion behavior remains valid.
Preserve the accepted full-sized Event Horizon appearance.
A2 — Pinned-sidebar-aware docking
NEW OWNER REQUIREMENT.
When the left navigation sidebar is pinned, mini-TAI currently docks behind it.
This is unacceptable for the eventual persistent-companion experience.
Mini-TAI must dock in the available workspace immediately to the right of the occupied left sidebar, with a consistent safe margin.
Required behavior:
- Pinned sidebar: dock fully visible to its right.
- Unpinned sidebar: use the normal corner destination.
- Pin/unpin while minimized: reposition smoothly.
- Resize: recalculate the destination.
- Minimize: FLIP must animate to the actual safe destination.
- Restore: FLIP must originate from that same position.
- The rendered position, interactive hit area, and animation geometry must agree.
Use the existing layout authority or measured sidebar boundary, not a magic fixed-width offset.
Do not build an application-wide collision-management framework.
This remains Test Lab-scoped workspace-aware docking.
A3 — Elevated-volatility stutter
Investigate the existing accepted mini stutter, particularly at high volatility.
Distinguish simulation pacing from CSS transitions, renderer throttling, and background compositing.
Preserve current adaptive-quality behavior and truthful visual telemetry.
Do not perform a speculative full shader rewrite.
A4 — Black point effectiveness
Owner observation: Black point slider appears to produce little or no perceptible change.
The current shader receives u_blackPoint, but its effect is limited to a particular depth/color contribution.
Investigate whether the mapping produces a meaningful visual result across the accepted Event Horizon.
Acceptance: At 0%, 50%, and 100%, Black point produces a visibly distinguishable, coherent change in the intended dark-region treatment.
Preserve ring luminosity, neural-core legibility, horizon behavior, and existing light/dark aesthetics.
A changing numeric label or shader uniform alone does not satisfy visual acceptance.
5. Lane B — Apple Speech, Voice Discovery, and Interruption Integrity
B1 — Repair Qwen/Apple voice enumeration
Owner observation: Installed Apple voice options are not appearing reliably.
The current Test Lab code catches failed voice enumeration and substitutes an empty array.
That can falsely present a discovery failure as an empty installed-voice roster.
Correct this behavior.
Required distinctions:
- Loading.
- Successfully enumerated voices.
- Successfully enumerated empty roster.
- Permission/helper/transport failure.
- Selected voice no longer available.
- System default.
Preserve actual native voice identity.
The selected installed voice must be passed to the helper and used on the next separately started session. An unavailable identifier must not silently become another voice.
Mac acceptance: Owner can view available installed voices, select one, restart Qwen speech, and hear the selected voice.
The selected next-session voice and currently active voice must remain distinguishable.
B2 — False barge-in from microphone/headphone bleed
Owner observation: A sensitive studio microphone sometimes interprets TAI's own audible speech as a new user interruption.
I confirmed a relevant source boundary:
appleSpeechAdapter.ts currently maps both preliminary speechStarted and confirmed bargeIn helper events into controller-level user.speech-started.
The session controller may interrupt active output on that event.
Implementation direction: Distinguish provisional speech detection from confirmed user interruption.
Do not treat every preliminary speech-start signal as sufficient interruption evidence.
Preserve genuine conversational barge-in.
Required checks:
- TAI speaking while ordinary headphone/speaker leakage is present.
- User intentionally interrupts TAI.
- User starts speaking immediately after TAI finishes.
- Partial recognition without confirmed interruption.
- Stop Speaking always works.
- Stop Session always works.
- Interrupted playback preserves generated-versus-heard truth.
Do not introduce a broad acoustic echo-cancellation subsystem unless the narrow signal-boundary correction demonstrably fails.
Do not discard genuine user speech merely to eliminate false interruptions.
B3 — Preserve speech lifecycle correctness
All changes must retain the accepted response ownership, epoch cancellation, final-transcript authority, streaming playback, and cleanup semantics qualified in v6.8.4.
No parallel speech controller.
6. Lane C — Gemini Workflow Integrity and Gemini 4 Argon
This lane has two distinct concerns. Do not conflate Gemini Live with Gemini 4 Argon.
C1 — Fix Gemini Free/Paid provider presentation
Owner observation: Gemini Free can display information associated with paid sessions or xAI.
Audit all relevant UI projections for:
- Selected transport and actual provider.
- Free/Paid credential identity.
- Model identity.
- Available voices.
- Privacy and audio-egress terms.
- Session duration limits.
- Rate and pricing disclosures.
- Financial approval controls.
- Readiness state and errors.
Gemini Free must not display Grok voice pricing or xAI-specific consent terms.
Gemini Paid must not inherit Free-tier disclosures.
Changing providers must update every dependent presentation consistently.
Include mounted tests for:
- Qwen → Gemini Free.
- Gemini Free → Gemini Paid.
- Gemini Paid → Grok.
- Grok → Gemini Free.
- Stop, restart, and profile change.
- Reload with persisted preferences.
Provider presentation is derived from the actual selected transport and its canonical contract, not retained copy from a previous mode.
Do not weaken credential, revision, or billing isolation to simplify the UI.
C2 — Correct Gemini Free post-run Test/Execute lifecycle
NEW OWNER REQUIREMENT — HIGH PRIORITY.
The owner reports that after the initial run, the Test control remains blocked until they navigate backward and change a provider-response setting.
They also report needing to configure spending settings that do not appear applicable to their intended Gemini Free operation before Execute becomes available.
This requires an actual workflow correction, not just different button styling.
Required investigation
Trace the real UI surface, response-mode selection, provider identity, readiness calculation, financial-admission state, and Test/Execute enabled conditions.
Determine whether the cause is:
- Stale response-provider selection.
- Incorrect derived eligibility after completion.
- A provider-specific form inheriting irrelevant settings.
- Outdated session or test state.
- An incorrect financial prerequisite.
- Another demonstrated lifecycle defect.
The cause must be supported by code and reproduction evidence.
Required behavior
After completing an eligible test or session:
1. The user can initiate another supported Free operation without navigating backward through unrelated configuration.
2. The applicable response provider remains correct.
3. Readiness is recalculated from the actual current mode and profile.
4. Irrelevant provider settings do not block execution.
5. If execution is legitimately prohibited, the interface states which authority blocks it and why.
6. No stale Paid/Grok approval or response selection can authorize a Free request—or vice versa.
Free-tier financial UX
Distinguish three facts:
Published Free eligibility: Google's documented Free-tier rates for a supported model.
Actual project entitlement: Whether the owner's selected credential is genuinely eligible under those terms.
Final billing: What the provider actually charges.
These are not interchangeable.
The current implementation treats Google Live billing as potentially unbounded and requires Advisory admission.
Do not simply remove those checks from the controller to make Execute clickable.
Instead:
- Show only controls applicable to the actual operation and verified billing state.
- Avoid presenting Grok-specific spending fields for Gemini Free.
- Where policy still requires approval for Unknown exposure, offer the smallest truthful provider-specific consent workflow.
- Do not silently switch financial posture from Hard Stop to Advisory.
- Do not automatically presume a Free credential guarantees a $0 invoice.
- Preserve fresh exact-profile and audio-egress authorization where required.
If the desired frictionless Free flow cannot be safely supported without changing a binding financial rule, report the precise conflict and proposed options for owner approval.
Acceptance: The owner can complete a Free run, stop, prepare another Free run, and reach an eligible Test/Execute action without unrelated backtracking. Any remaining required financial approval is clearly explained and genuinely applicable.
C3 — Move voice selection beside provider/model selection
NEW OWNER REQUIREMENT.
The active transport's voice selector must appear immediately below or beside the provider/model selector in the TAI settings rail.
It must not remain buried beneath session diagnostics, spending disclosures, and unrelated settings.
Recommended hierarchy:
Intelligence & Voice → Voice selection → Readiness/Start → Applicable consent → Advanced settings.
At narrow widths, stack the first two controls vertically.
At wider widths, a compact adjacent arrangement is acceptable if legible.
Preserve:
- Per-transport voice preferences.
- Free/Paid Gemini profile isolation.
- Provider defaults.
- Next-session-only changes.
- Active-session voice identity.
- Focus, keyboard interaction, Escape, and popover containment.
Changing the voice must not automatically reconnect or incur spending.
If the session is active, clearly indicate that a new choice applies to the next session.
C4 — Integrate Gemini 4 Argon through the full canonical model pipeline
Exact official model: gemini-4-argon
Google's October 2026 documentation confirms:
Capability / property	Official contract
Model ID	gemini-4-argon
Model class	Frontier reasoning, text-output, multimodal-input
Context	Unified 1,048,576 tokens
Default synchronous output	Up to 65,536 tokens
Long decode	Up to 1M tokens with supported continuation/background execution
Thinking levels	Low / Medium / High
Default thinking	Medium
Image generation	Not supported
Audio generation	Not supported
Live API	Not supported
Caching	Implicit only; explicit caching unsupported
API availability	Paid Gemini API


Google also documents that temperature, top_p, and top_k are ignored for this model. The new thinking_level setting must be handled using its actual wire contract, not by recycling another model's controls. Google AI for Developers
Pricing authority
Google currently publishes:
Period	Input / 1M tokens	Output / 1M tokens	Cached input / 1M
Through November 30, 2026	$2.00	$10.00	$0.10
Starting December 1, 2026	$4.00	$20.00	$0.20


Output rates include thinking tokens. Cached-input pricing applies to eligible implicit-cache hits, not every request. Argon is not available on the API Free tier. Google AI for Developers
These are research inputs dated October 2026. Reverify official sources at implementation time.
Implementation requirements
Follow the permanent model-intake authority established in GitHub issue #45.
Cloud-Sol must:
1. Register the exact model. Preserve exact requested/resolved IDs, lifecycle, limits, entitlement, provenance, and capability evidence.
2. Route through the existing Gemini Interactions transport wherever compatible. Do not introduce a duplicate Gemini API client or parallel provider identity.
3. Qualify every truly eligible LocAI surface. Audit Interact, Projects, Compare, Roundtable, Hub, tools/skills, TAI, and other registered surfaces, then explicitly distinguish supported and unsupported integrations.
4. Preserve modality truth. Argon accepts multimodal inputs and returns text; that does not authorize text-to-image, text-to-video, native speech, or Gemini Live selection.
5. Implement exact settings. Support legal thinking levels, valid output limits, applicable background execution, and supported tools. Reject unsupported configuration rather than silently dropping it.
6. Respect canonical financial authority. Include date-aware pricing, preflight estimates, conservative spend admission, usage receipts, cache treatment, history, and Global Ledger provenance.
7. Preserve request/response lineage. Requested model, resolved model, actual transport, effective configuration, response lifecycle, and usage source must remain inspectable.
8. Add supported negative cases. Particularly Free-tier ineligibility, Live API exclusion, explicit cache rejection, unsupported sampling controls, unauthorized tools, and insufficient financial admission.
Long-decode boundary
Argon's supported long-decode mode introduces potentially long-running background execution and higher output-token exposure.
If LocAI's existing Gemini transport can safely support that lifecycle, integrate it through the existing execution machinery.
If substantial new asynchronous orchestration is required, surface a bounded implementation proposal. Do not introduce an independent scheduler, invisible polling system, or unbounded cost exposure merely to claim the full context/output limit.
Full compatibility is the target. A partially qualified capability must remain explicitly unsupported or gated, never silently represented as complete.
7. Lane D — Hub Artifact UI Corrections #6 / #7
The owner's October 14 issue comments narrow this work considerably.
The earlier broad Hub-banner redesign was withdrawn. Do not revive it.
See #6 and #7.
D1 — Artifact-specific white action banner
In the retained completed Tesseract Mini Job Lifecycle, the artifact action area contains an oversized pale/white container behind:
Open artifact · Create revision · Chain a job · Inspect files · Verification · Lineage
Replace this with one compact, coherent action treatment using established Hub styling.
Do not eliminate valid actions or hide required evidence.
D2 — Collapsed artifact presentation
Remove redundant stacked title/action/header rows.
The collapsed artifact must communicate one coherent title, current status, relevant primary action, and contextual secondary actions.
Preserve open, revision, lineage, and verification behavior.
D3 — Expanded artifact sticky overlap
Correct the expanded artifact header's collision with Team, Board, Crew, Ledger, and neighboring navigation/actions.
Investigate actual DOM sticky ancestors, overflow ownership, stacking contexts, and hit boxes before implementing.
Do not alter Mission Control's global stage-height or scroll architecture.
GitHub #3 remains parked.
Acceptance
Use the retained Tesseract artifact with no newly executed Hub job or provider spending.
Verify collapsed/expanded, pinned/unpinned rail, desktop/narrow widths, light/dark, keyboard focus, and real action accessibility.
Preserve all verification exceptions and acceptance authority.
8. Lane E — Worker Inspector / Transient Close Controls #35
Follow GitHub issue #35.
All dismissible transient Hub cards and inspectors must use the established conspicuous red X close affordance in the upper-left corner.
Scope includes applicable Task Inspector, Artifact Inspector, Verification/Lineage overlays, and comparable transient Hub cards.
Do not apply this treatment indiscriminately to persistent settings rails, ordinary inline disclosures, or destructive operations.
Required behavior:
- Upper-left positioning inside card bounds.
- Consistent icon treatment and hit target.
- Accessible name “Close.”
- Escape dismissal.
- Logical focus restoration.
- No header obstruction or clipping.
- No accidental destructive action.
- No collision with pinned rails.
Preserve all underlying inspector functionality and state.
9. Lane F — TAI Design-System Consistency
This lane consolidates the owner's pill, toggle, and composer presentation observations.
The accepted LocAI design system favors compact pills, small buttons, inline toggles, grouped selectors, and progressive model-specific controls. 
F1 — Restore compact controls
Use mature Interact/Grok patterns as concrete references.
Correct excessively large or awkward selectors, segmented options, checkboxes, toggle treatments, and inconsistent spacing.
Prefer existing tokens/components where they fit.
F2 — Improve visual hierarchy
The TAI rail should prioritize the controls the owner most frequently uses:
- Provider/model and corresponding voice.
- Readiness and session Start/Stop.
- Relevant consent.
- Usage and diagnostics.
- Advanced visual settings.
Avoid making every minor control equally prominent.
F3 — Composer presentation
Correct inconsistent pill styling, spacing, and compact-option presentation in the existing Test Lab composer.
Preserve all working typing, attachment, destination, and unsent-draft behavior.
Do not redesign the Universal Composer in this release.
F4 — Explicit future reuse
Changes should be reusable by the eventual Universal Composer #37.
However, implementing its full-size final composition, mini quick-entry, or global routing is out of scope.
Acceptance
Owner comparison against the accepted Interact/Grok controls, including desktop/narrow layout, light/dark, selected/disabled/focus states.
Functional tests should protect actual interactions—not cosmetic details such as every border radius.
The established UI workflow calls for checking responsive behavior, overflow, light/dark, state coverage, accessibility, and accepted references before visual completion. 
10. Implementation gates and checkpoints
Cloud-Sol must preserve durable Git checkpoints and provide recoverable handoffs.
Gate	Required completion	Deliverable
0	Baseline/source audit, RCA, model contract, acceptance matrix	Investigation report
A	Mini-TAI stabilization, workspace docking, Black point	Committed source
B	Apple speech integrity, voice discovery, scoped TAI design corrections	Checkpoint B
C	Gemini provider/Free workflow repair, voice placement, canonical Argon integration	Committed source
D	Provider acceptance matrix, cost/receipt parity, focused compatibility checks	Checkpoint D
E	Hub artifact #6/#7 and Worker Inspector #35	Committed source
F	Final versioning, bounded checks, documentation, packaging	Final candidate


Checkpoint B
Provide:
- Exact commit/tree and changed-file manifest.
- Completed A/B/F-related correction status.
- Targeted test results.
- Relevant real-browser screenshots.
- Explicit Mac-owner smoke instructions.
- Known limitations.
- Recoverable Git checkpoint.
This is a development checkpoint, not release qualification.
Checkpoint D
Provide:
- Exact commit/tree and changed-file manifest.
- Gemini Free/Paid lifecycle results.
- Provider-isolation results.
- Voice placement screenshots.
- Gemini Argon exact-model capability and pricing matrix.
- Canonical request/receipt and financial-gate evidence.
- Targeted test results.
- Explicit unsupported and pending behaviors.
Final Gate F
Provide the fully version-bumped 6.8.4.1 candidate.
All approved lanes must be represented in the implementation report with specific statuses.
Do not silently defer requirements, mark an unperformed hardware test PASS, or substitute fixture execution for actual provider compatibility.
11. Test-efficiency protection — Binding requirement
This build must preserve the efficiency work already completed in LocAI's qualification system.
The existing 17 permanent suites remain authoritative.
No new version-named suite folders.
No second test runner.
No redundant snapshot framework.
No broad cosmetic assertion matrix.
During development
Use the existing targeted, impacted, and fingerprint-aware testing infrastructure appropriately.
Add only the minimum permanent regression coverage needed to protect meaningful functional contracts.
Examples of useful new coverage:
- Free/Paid provider isolation and post-run readiness.
- Voice discovery error versus confirmed empty result.
- Provisional versus confirmed interruption.
- Sidebar-aware docking geometry.
- Gemini Argon exact-model negative capability and pricing cases.
- Artifact action and dismissal behavior.
Owner-reviewed visual appearance is not established by a test asserting a CSS value.
At checkpoints
Run the affected deterministic tests and required build/type/version checks.
Preserve previous successful evidence wherever the runner's identity/fingerprint contract legitimately permits reuse.
Do not repeatedly execute the complete Full Release grid during engineering.
At final engineering freeze
Cloud-Sol must ensure:
- Version check PASS.
- Typecheck PASS.
- Production build PASS.
- Directly affected tests PASS.
- Required new regressions registered.
- Clean committed source.
- Source manifest recorded.
- Claim matrix and known limitations complete.
Then STOP for owner acceptance.
Independent qualification
Only after owner acceptance, Cloud-Luna executes the complete uncached release-blocking grid.
One authorized full run against exact frozen source.
If the grid fails or becomes incomplete, preserve all results, classify root cause, and request bounded owner authorization before correction/retry.
Do not modify financial authority or production behavior simply to satisfy a historical test.
No automatic release promotion.
12. Owner acceptance matrix
Cloud-Sol must provide an owner-smoke document covering the following.
Area	Owner acceptance
Mini dock	Stable visibility, no sidebar occlusion
FLIP	Correct warp destination and origin
Mini animation	No periodic flicker; no unacceptable high-volatility stutter
Black point	Perceptible effect at 0/50/100
Qwen voices	Installed roster visible and selected voice audible after restart
Local interruption	No false interruption from ordinary playback leakage; genuine interruption works
Gemini Free	Correct provider disclosures and voice roster
Gemini Free workflow	Test/Execute usable on supported second run without unrelated backtracking
Gemini Paid	Correct Paid terms and independent credentials/approval
Provider switching	No stale mode/voice/approval carryover
Voice placement	Adjacent to/below model/provider selection
Gemini Argon	Exact settings/eligibility/pricing displayed on supported surfaces; unsupported modes refused
Hub artifact	Compact white-banner correction, clean collapsed/expanded presentation
Hub sticky header	No navigation overlap
Inspector	Consistent functional red upper-left X
TAI styling	Mature LocAI pill/toggle/compact-control grammar


Real Apple speech, microphone feedback, and GPU behavior require owner-Mac testing.
No actual paid provider call is authorized merely by this build plan.
Any paid validation must be separately approved with a specific spend bound.
13. Documentation and issue management
Update existing authoritative documents and issue records.
Required:
- BUILD_STATE.md
- RESUME.md
- Existing versioned changelog and issue-status files
- v6.8.4.1 build contract / claim matrix
- Versioned engineering qualification evidence
- Relevant LocAI_CODEMAP entries if ownership changes
- Existing GitHub issue statuses where evidence supports an update
Preserve the v6.8.4 owner exceptions and historical qualification evidence.
Do not rewrite the v6.8.4 239/239 result or the earlier 235/239 failed grid.
Do not create another master planning document or parallel architecture registry.
Issue #3 remains parked without new independently demonstrated root-cause evidence and explicit authorization.
Do not close #6, #7, #35, or other owner-observed issues merely because deterministic tests pass. Owner visual acceptance remains required.
14. Explicit exclusions
The following are not authorized in v6.8.4.1:
Universal Composer #37: Final global/full/mini composer and persistent entry experience.
Model-intake UX #38: Automatic generation of qualification packets into originating composers.
HomeKit implementation: Remains a future Apple-native capability initiative.
Broader native Apple research: Foundation Models, Vision, Sound Analysis, Translation, App Intents and other APIs remain separate research work.
Global Ledger #41: Full information-design modernization.
Luna-in-Hub #16: Owner-invoked Decisions API advisor.
New autonomous self-build: Requires a separately authorized, explicitly capped exercise.
Global TAI presence: This build establishes local geometry and reusable controls; it does not mount TAI throughout LocAI.
Mission Control #3: No speculative seventh viewport/scroll repair attempt.
Broad renderer replacement: Preserve the accepted Event Horizon.
No new financial authority, credential management architecture, unrestricted tool access, or provider fallback system.
15. Final deliverables
At completion, Cloud-Sol must provide:
1. Fully version-bumped source ZIP — LocAI-studio_v6.8.4.1.zip
2. Full-history Git bundle — preserving qualified baseline and all new checkpoints.
3. SHA-256 checksum manifest covering portable deliverables.
4. Final engineering report — source identity, changed files, implementation matrix, tests, limitations.
5. Issue register — resolved, partial, owner-pending, or blocked with evidence.
6. Owner smoke instructions — concise, actionable, Mac/browser-specific.
7. RESUME.md — exact checkpoint and next action.
8. GitHub branch and commit references — including Gate B, Gate D, and final source.
Package identity must match the final committed source.
Preserve all passed engineering evidence and historical failures.
If an unresolved requirement prevents completion, report CANDIDATE / BLOCKED rather than silently promoting it to RELEASE.
Final required disposition
LocAI v6.8.4.1 — ENGINEERING CANDIDATE / OWNER ACCEPTANCE PENDING / INDEPENDENT QUALIFICATION PENDING / NOT OFFICIALLY RELEASED
Do not merge into the stable baseline, create a release tag, or close unresolved issues.
Stop after delivering the completed candidate and evidence.
16. Required Cloud-Sol response
Before beginning implementation, Cloud-Sol should confirm:
- Exact baseline/source identity and clean starting branch.
- Understanding of all six implementation lanes.
- Gate 0 investigation boundaries, particularly Gemini Free Test/Execute and financial admission.
- Gemini 4 Argon's distinction from Gemini Live.
- The three delivery checkpoints: B, D, and final.
- No full-grid runs during engineering.
- No unauthorized paid provider calls.
- No automatic integration or RELEASE declaration.
Proceed through the authorized implementation gates after confirming these boundaries.
End of build plan.