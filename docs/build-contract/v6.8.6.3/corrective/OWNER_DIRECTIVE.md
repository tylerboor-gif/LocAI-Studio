# LocAI v6.8.6.3 — Stage 3 Corrective Reissue
## Sol 6.1 Cloud Codex Execution Directive

**Owner authorization:** Execute the bounded Stage 3 corrective reissue described below. Implement, verify, commit and deliver a reviewable candidate. **STOP before Gate H.**

**Repository:** `tylerboor-gif/LocAI-Studio`  
**Baseline branch:** `claude/elegant-bell-w7ohxz`  
**Pinned baseline SHA:** `6560822421b9def1573e3af207765870d0b007ca`  
**Target version:** `6.8.6.3` — unchanged  
**Suggested corrective branch:** `fix/v6.8.6.3-stage3-corrective-sol`

**Build designation:** Corrective candidate, not qualified release.

### 1. Execution environment and boundaries

Execute within the authorized cloud Codex environment using the connected GitHub repository.

- Work from the specified v6.8.6.3 candidate, **not `main`** and not an older build.
- Verify that the pinned commit and required source files are available before editing.
- Create a separate working branch. Preserve the existing Stage 3 branch and its evidence.
- Do not access the owner's Mac, local LocAI installation, iCloud, personal accounts, devices or credentials.
- Use GitHub-hosted checks and available cloud verification where appropriate. Hardware-specific owner acceptance remains explicitly pending.
- Do not merge, tag, publish or bump the version.
- Do not alter private Tailscale Serve exposure, introduce public Funnel, or invalidate the owner's working iPhone/Watch Shortcut credentials.
- Do not begin v6.8.6.4 Knowing, macOS 27 migration, AFM 3 integration, App Intents expansion or v6.8.7 Hands.

**If the repository or specified baseline cannot be verified, stop before implementation and report the blocker.**

### 2. Read and preserve existing project authority

Before modifying code, inspect:

- `docs/build-contract/v6.8.6.3/STAGE3_HANDOFF.md`
- `docs/build-contract/v6.8.6.3/PROGRESS.md`
- `docs/build-contract/v6.8.6.3/CLAIM_MATRIX.md`
- `docs/build-contract/v6.8.6.3/STAGE1_SMOKE_HANDOFF.md`
- The current versioned build plan and relevant owner decision records
- `LOCAI_DESIGN_SYSTEM.md` and `LOCAI_UI_UX_SKILL.md`, where supplied
- Existing GitHub issues **#86–#94**, plus relevant earlier issues and implementation comments

The owner has completed substantial Stage 3 live testing that has not yet been incorporated into the repository handoff.

The earlier Linux qualification results are **not evidence that hardware-specific Mac, iPhone, Watch or voice behavior passed**. Preserve both kinds of evidence and distinguish them.

Do not remove existing claim IDs, tests, receipts, qualification history or prior pass records.

### 3. Owner-accepted Stage 3 evidence — preserve

The following are accepted owner observations:

| Workstream | Owner result |
|---|---|
| F0 remote/calendar authority | 7/7 PASS, including duplicate prevention |
| F Ask TAI | Authenticated ping and conversation PASS |
| F hardware entry | iPhone and Apple Watch Action Buttons PASS |
| F calendar approval | Create/approve path PASS |
| G.1 scheduling | Trigger ran; Mac notification delivery failed |
| G.2 quiet hours | PASS |
| G.3 missed-run handling | PASS after full shutdown beyond 15 minutes |
| G.4 protected action | Owner declined delete and independently verified no calendar event was removed |
| G.6 morning brief | Delivered to iPhone; host-rule spoken retrieval works; content and Mac notification have defects |
| U.3 manual session controls | Core Stop/End behavior PASS, visual issues remain |
| Theme/responsive smoke | Owner reports section 9 PASS, subject to corrections below |
| Calendar reads | Owner verified functional correctness |

Siri invocation was intentionally not accepted as a primary owner interface.

**F.6 credential revocation remains deferred.** Never revoke the owner's everyday Shortcut merely to satisfy a test.

Preserve accepted results unless a particular corrective change genuinely invalidates a dependency.

### 4. Gate A — Authority, approval and lifecycle integrity

Investigate and correct the following narrow issues before undertaking UI restructuring.

**A1. Approval execution validity — Astra TAI02**

Independently verify the audit's reported possibility that a stale, expired, resolved or cancelled approval can reach dispatch before server-side authorization is revalidated.

Where reproduced, enforce the required validity check and atomic/idempotent claim before performing the governed side effect.

Preserve existing per-use authorization, exact reviewed arguments, origin provenance, and approval ceilings. Do not broaden permissions.

**A2. Trigger approval synchronization — GitHub #94**

When a pending action is declined, the authoritative pending record, originating trigger run, latest-run summary, and Activity ledger must agree.

The previous owner smoke recorded **Declined** in TAI Activity while Triggers indefinitely displayed **Waiting for your approval**.

Correct the durable transition and its display. Test approve, decline, expiry, failure, cancellation, and duplicate decisions as applicable.

**A3. Paused queued triggers — Astra TAI03**

Verify whether pausing a trigger fails to suppress work already queued but not dispatched. Correct if reproducible.

A pause must not silently allow unauthorized future execution.

**A4. Revoked remote work — Astra TAI04**

Verify whether removing a paired device can leave previously queued remote work executable.

Correct the lifecycle boundary if reproduced. Use test credentials only. Do not disturb the owner's daily Ask TAI credential.

**A5. Action truth — Astra TAI01**

Ensure TAI cannot truthfully claim a protected action succeeded without matching dispatcher and verification evidence.

Preserve the distinction among proposed, waiting, declined, executed, verified, failed, and outcome unknown.

**Authority restrictions:** These are corrective integrity fixes, not authorization for a general Governor redesign, new capabilities, autonomous sends or changes to owner approval policy.

If Astra's preliminary finding cannot be reproduced, record it as a hypothesis with the relevant source inspection and test evidence. Do not manufacture a PASS or implement speculative rewrites.

**Checkpoint A:** Stable commit, source changes, targeted safety tests, corrected claims, remaining authority risks.

### 5. Gate B — Modernize TAI's six subspaces

Implement the owner-approved **hybrid workspace architecture**.

**Design intent:** TAI's technical workspaces should feel like modern, thoughtfully designed software—not developer forms stretched across a gradient background.

The following decisions are already approved:

- Professionally composed, immediately usable default layouts.
- Shared typography, sizing, visual hierarchy, controls, responsive behavior and accessible interaction patterns.
- **Explicit Customize mode**, consistent with LocAI's other editable spaces.
- Customizable boards for technical/observability workspaces; structured workbenches for inspection; guided workflows for consequential operations.
- Preserve working component internals and all diagnostic functionality.
- **Mini-TAI remains the persistent live status display. Do not add a redundant global status strip.**
- Full drag/drop customization is **conditional**, not a prerequisite for this corrective. Deliver excellent default layouts first.

Required subspace composition:

**TAI Companion:** Preserve the immersive photon/companion experience. Improve control clarity without replacing the established visual system.

**TAI Voice:** Make the existing **Live Readings** panel visible and prominent by default, ideally occupying approximately two-thirds of the primary usable desktop area. Keep its current instrumentation, channel levels, counters, thresholds, timing and interruption evidence fully functional. Position engine selection and calibration logically alongside it; give Voice Studio a suitably sized work area.

**What TAI Can Do:** Separate capability discovery from automation management. Replace the cramped Triggers form with a modern **Automations** list and detail experience. Guided creation should communicate **When → Do → Deliver → Review**.

**TAI Activity:** Use an intelligible list/detail/inspector workbench. Keep conversations, actions, receipts, approval history, retention and export discoverable. Fix the conversation-export menu rendering behind its transcript preview modal (#91).

**TAI Diagnostics:** Use correctly sized panels, legible receipts and meaningful grouped observations rather than a narrow left column beside a mostly unused workspace.

**Native capabilities:** Organize hardware tools and tests by capability, with usable test controls, permissions, latest results and expandable details. Eliminate the current strip of overly narrow, unrelated panels.

**Customize-mode rules, if implemented:**

- Enter explicitly; normal view mode remains locked.
- Snap-to-grid drag/resize, dedicated handles and reasonable minimum dimensions.
- Save, Cancel and Reset to default.
- Per-subspace layout persistence with responsive fallback.
- Keyboard accessibility.
- Do not remount or reset active voice/diagnostic sessions solely because a widget is resized.
- Never let customization conceal mandatory approval, privacy or emergency controls.

Do not replace existing working widgets with simplified visual stand-ins.

#### Mini-TAI corrections

Correct GitHub #86 and #93 and the owner-rejected remote indicator.

- While speaking/responding: show **Stop reply**, icon-only.
- Between replies: show **End session**, using a **different icon**.
- **Never show Stop and End session simultaneously.**
- Preserve and properly nest **Restore, Move and Close** in the same correctly sized control array.
- Eliminate orphaned controls and toolbar overflow in expanded/collapsed Mini-TAI states.
- Preserve independent Mini-TAI positioning and overlay behavior.
- Investigate intermittent missing wormhole movement (#93), particularly cancellation of a 560 ms animation during placement recalculation. Do not declare that hypothesis the root cause without verification.
- Make the phone/remote-origin glyph legible and integrated into the photon ring near the upper-right rim; retain response/pending states and reduced-motion support.

#### Automations usability

Fix GitHub #90's workflow problems:

- Permission health and notification availability must be prominently visible.
- Run Now should display clear asynchronous progress and completion without requiring blind manual Refresh.
- Pending approvals must be reviewable contextually from the initiating automation.
- Reuse the existing governed approval mechanism; **do not create a second approval authority**.
- Accurate, consistent run outcomes must appear in Automations and Activity.

**Checkpoint B:** Committed UI changes, before/after visual evidence where supported, accessibility/responsive checks, and exact disposition of any deferred widget-board implementation.

### 6. Gate C — Trigger delivery, conversation lifecycle and voice corrections

**C1. Mac notifications — #88**

Investigate repeated failure to observe Mac notifications despite browser permission showing Allowed.

Distinguish:

- Trigger execution
- Notification requested
- Browser/API acceptance
- Operating-system-visible delivery, which cloud tests cannot independently confirm

Do not call a notification displayed merely because the JavaScript Notification constructor succeeded.

Preserve successful iPhone From TAI delivery.

**C2. Reminder and morning-brief lifecycle — #89**

The owner observed an actual scheduled reminder buried in a longer conversation, sometimes presented only as a request to ask for the brief. A later morning brief contained duplicated calendar/weather information, repeated unverified action follow-ups, and an inappropriate morning greeting during the evening.

**Additional currently observed defect:** The previously delivered morning brief continues being injected into unrelated ordinary conversations and calendar-read replies.

Correct lifecycle and consumption semantics:

- A pending reminder should be delivered prominently and promptly, or remain accurately pending if interrupted.
- A morning brief should be cohesive and appropriately presented for its invocation context.
- Once consumed, acknowledged or otherwise completed, stale brief content must not continue contaminating unrelated turns.
- Deduplicate irrelevant follow-ups and preserve real calendar/weather provenance.
- Preserve efficient host-rule retrieval for a prepared brief. Do not force an unnecessary second model inference.

**C3. Voice interruption — #87**

The owner's real speech repeatedly qualified enough to cause temporary soft pauses, but playback resumed rather than completing a spoken barge-in.

Investigate qualification, echo suppression, yield/resume, commit, and correct reply cancellation.

Preserve the working manual Stop behavior. Do not confuse successful manual cancellation with successful spoken interruption.

**C4. Voice startup selection — A.2**

After restart, TAI1 was not selected, and voices did not load until the selector was opened.

Investigate persisted preference versus lazy UI initialization. Restore and report the saved preference independently of opening the dropdown; distinguish saved voice, available voice, active-session voice and actual voice heard.

**C5. Cold-start readiness — R.3**

The smoke reported `blocked` because the voice was already loaded, preventing the intended cold-start check.

Provide a reproducible, accurately classified cold-start qualification path without racing initialization.

The owner's two consecutive replies completed and the session controller cleared its active response; the visible companion did not reliably return to resting. Investigate visual/controller state synchronization separately.

**C6. QwenTTS disposition**

Do not undertake speculative performance tuning or a full TTS rewrite during this corrective.

Known evidence:

- Warm synthesis successfully generated audio.
- Live Qwen speech repeatedly failed its approximately 1,500 ms first-audio deadline.
- Daniel (Enhanced) spoke as an Apple fallback, with largely truthful receipts.
- Cancellation, memory pressure and simultaneous model activity need Astra's deeper investigation.

**A4.1 strict remains FAILED.** Qwen-only speed claims remain unverified where only Apple fallback was heard.

Operational Apple fallback stays supported. Do not label fallback audio as Qwen audio.

**C7. Missed-run grace policy — #92**

Current implementation permits a 10-minute catch-up window, despite documented “never run late” wording.

The owner verified the beyond-grace Missed path works.

**Do not silently choose a new scheduling policy.** Preserve existing behavior pending owner decision, document the contradiction, and present the options: strict no-late execution versus explicitly defined grace. If a policy choice is necessary to finish a change, stop only that dependent change for owner decision.

**Checkpoint C:** Focused regression evidence, actual remaining defects, clearly separated hardware-only acceptance obligations and owner decisions.

### 7. Explicit out-of-scope work

Do not implement:

- v6.8.6.4 Knowing or Astra's entire architecture backlog
- New App Intents, Shelf, Contacts, Mail, Reminders or AFM 3 capabilities
- macOS 27/27.3 migration
- v6.8.7 computer use/Hands
- A new global TAI status strip
- An unrestricted all-purpose widget-layout engine if it would materially expand risk or qualification cost
- Public remote access or broader standing authorization
- Scribe iPhone microphone-disconnect remediation (#85), unless a demonstrated shared dependency makes a specific fix unavoidable
- Broad conversation-memory orchestration redesign
- Unrequested voice-model substitutions or removal of historical tests/evidence

Astra's audit remains independent and is not yet final. Do not duplicate audit findings as new GitHub issues without owner direction.

### 8. Gate D — Bounded qualification and deliverable preparation

Use the existing v6.8.6.3 claim matrix, qualified baseline and change-impact principles.

Required:

1. Run focused tests for every changed contract and its actual dependencies.
2. Include negative security cases, especially authorization races, stale approvals, Pause, credential revocation and duplicate actions.
3. Run typecheck and production build.
4. Use available lightweight GitHub Actions qualification and macOS native preflight when applicable; distinguish attempted, passed, failed, blocked and not run.
5. Preserve all unaffected prior pass evidence; do not rerun the full historical grid merely because the version remains open.
6. Preserve owner-only Mac, MLX, iPhone, Watch, actual notification visibility and visual acceptance as separate verification obligations.
7. Test light/dark, desktop and narrow widths and reduced-motion behavior for impacted interface changes.
8. Reconcile every changed claim against the existing claim IDs; no claim additions may silently force a broad requalification.
9. Record unresolved defects honestly and indicate which ones prevent full qualification.

**Do not run the full qualification grid without explicit owner authorization or a newly demonstrated critical dependency requiring owner review.**

### 9. Required checkpoints and output

Provide stable, committed checkpoints at:

- **A:** Authority and lifecycle integrity
- **B:** Workspace and Mini-TAI UI modernization
- **C:** Delivery and voice corrective work
- **D:** Focused qualification and final corrective candidate

At every checkpoint report:

- Commit SHA and branch
- Changes implemented
- Tests run and exact results
- Known failures, skipped tests and owner-only checks
- Source evidence for claimed root causes
- Risks and any decision required from the owner
- Whether the tree is safely resumable after a cloud-session interruption

Keep commits and evidence intact. Do not rely on an uncommitted working tree as the only recoverable build state.

Final delivery should include a pushed GitHub branch, exact corrective SHA, updated owner-smoke/qualification ledger, issue disposition matrix, concise resmoke instructions and a clear resume handoff. Provide a source ZIP, full-history Git bundle and checksum manifest if the cloud environment supports producing and delivering them; report any unavailable artifact rather than inventing it.

### 10. Stop gate — Gate H remains unauthorized

**Stop after the corrective candidate and its bounded qualification are ready for owner review.**

Do not automatically perform Gate H cleanup, remove the temporary smoke panel, merge to main, tag or publish a release, or promote the candidate to fully qualified.

The owner will review the result and conduct targeted hardware/visual resmokes before separately authorizing Gate H.

**Success criterion:** A materially safer and more coherent v6.8.6.3 candidate, with working capabilities preserved, the agreed TAI workspace modernization delivered, critical discrepancies resolved or explicitly blocked, and sufficient evidence to begin Knowing later from stable ground.

**Execution priority:** Authority integrity → functional/UI correctness → targeted qualification → committed corrective candidate → STOP.

**Operating principle:** Presentation changes never silently alter authority. Functional corrections never justify replacing working instrumentation. Failed claims remain failed until verified. Previous owner PASS evidence remains preserved unless a true dependency invalidates it.