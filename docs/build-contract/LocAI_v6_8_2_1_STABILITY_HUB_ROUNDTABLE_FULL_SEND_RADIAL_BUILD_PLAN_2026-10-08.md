# LocAI Studio v6.8.2.1 — Core Workflow Recovery, Hub Ease-of-Use, Full Send & Test Lab Radial Closure

**Date:** 2026-10-08  
**Target:** `LocAI-studio_v6.8.2.1`  
**Starting source:** exact shipped `LocAI-studio_v6.8.2.zip`, **not** v6.8.0/v6.8.1 or an earlier checkpoint  
**Qualified v6.8.2 identity:** commit `7eb9229e8aee35e96ad7955b19a6f20e7af01cb0`; tag `v6.8.2-qualified`; normalized source SHA-256 `f47a810645f4ef38edb4feb44ebe2b0e7e4746bf779fe72092b71d42f3cf203d` (see original handoff for restore identity)  
**Status:** **Owner-approved scope; execution-ready BUILD PLAN. Not implemented or qualified.**  
**Character:** bounded corrective plus surgical interaction/UX closure, *not* a new Hub architecture  
**Builder paid/live provider calls:** **PROHIBITED**  
**Owner live tests:** only a small number of explicitly approved, gated smokes after $0 qualification  
**Governor production authority:** **NONE — Luna remains an audition/Decision Lab concern**  
**TAI production authority:** **NONE — Test Lab visual experiment only**  
**Gate:** v6.8.3's local Governor audition follows *after* v6.8.2.1 owner accepts functional Hub and Roundtable.

---

## 0. Executive contract: fix the factory and make it easier to operate

### Owner's success definition

**LocAI must make good decisions automatically within authority the owner already granted.** It should choose supported execution methods, derive sensible defaults, prepare the work, recover ordinary failures, verify artifacts, explain exceptions and deliver useful results **without making the owner navigate a setup/approval simulator**.

Primary user journey:

> **Describe the job → review intelligible, trustworthy defaults → approve once → LocAI runs/recovers/verifies → deliver the result with honest evidence → owner accepts or directs a targeted fix.**

If the task has already produced and durably checkpointed a correct artifact, LocAI must **not** paint the whole job as failed merely because a verifier errored or was inconclusive. Nor may LocAI mark it verified when it wasn't. Display **output produced; verification needs attention** and offer meaningful no-cost inspection/acceptance or explicitly priced bounded repair options where policy permits.

This release must credibly support **two owner workflows**:

- **New-model integration:** use Hub to integrate/qualify a genuinely new model/provider entry in a contained repository with visible code/test evidence, honest provider capability and pricing, and a candidate package. Do not assume model support absent live contract evidence.
- **LocAI Self-Build:** use `LocAI (This Repo)` and a frozen build plan to stage the exact source, implement within containment, run deterministic checks, review output and package a candidate without modifying the live source.

**Owner readiness aspiration:** chance of success **above 85%** for both workflows. **Do not report “85% probability achieved” from mocks or one anecdotal run.** Translate the aspiration into demanding preflight checks, repeated $0 workflow rehearsals, full release qualification and two minimal targeted owner smokes. If empirical evidence cannot support a numerical likelihood, report readiness factors, residual risks, and `UNQUALIFIED`/`BLOCKED` honestly.

### P0 nonnegotiable release gates

1. **Roundtable:** a realistic mixed-provider turn produces useful replies from all authorized, eligible seats; spend controls work without absurd reservation false positives; a failing seat does not deadlock the others.
2. **Hub:** real approved job completes execution, artifacts, deterministic verification/review and intelligible closeout; no zombie leases, bogus failover or surprise paid replanning.
3. **Large-build honesty:** Hosted Shell large npm/Vite build is either actually proven compatible via bounded live owner smoke, or classified with a truthful *and independently qualified* contained alternative route requiring owner authority. Do **not** stamp full large-build readiness based on 1,250 synthetic files.
4. **User experience:** sensible setup defaults and one approval path; Full Send is explicit and safe; actual mounted browser proves controls, geometry and statuses.
5. **Test Lab:** owner can rehearse Radial Send To in a temporary Gallery-style image card with the complete destination inventory, without altering real Gallery or causing provider spend.

---

## 1. Evidence baseline — what is proven, what is not

### 1.1 Direct owner evidence (Oct 8, v6.8.2)

**Roundtable:** owner screenshot shows multiple seats refusing before useful contribution. Roundtable's own UI and the shared broker take materially different approaches to spend reservation, unknown pricing and output allowance. Previously functional sessions regressed following the 6.7.9 economics hardening. The exact observed wire for every seat is not attached; *do not claim all refusals have identical root cause*.

**Hub Hosted Shell canary:** One Standalone job, Gemini 3.8 Flash Lead, GPT-6.1 Sol Implementer, lean allowance, one parallel worker, no outbound network, $2 known ceiling, both unknown-cost authorities explicitly approved. The worker was instructed to create 1,250 files in `/tmp/locai-work/file-count-canary/`, recount in a separate Hosted Shell tool call, and export only `index.html` + `probe.txt`.

- `probe.txt` says 1,250 created and 1,250 observed in a subsequent call. This is **worker-produced evidence**, not a separate raw shell transcript proving the sequence.
- Imported diagnostics record actual `openai-shell` runtime identity, a returned execution response, durable output checkpoint, both files saved and artifact revision minted.
- `index.html` is **valid, unstyled HTML**, body text exactly `Hosted Shell Canary Passed.` (224-byte owner upload). A very dark iframe/background can make default text difficult to see.
- `ac-probe-txt-content`: PASS; `ac-scratch-exclusion`: PASS; `ac-canary-html-display`: FAIL (`observed state differs`); `ac-two-step-execution`: BLOCKED (`truncated: MAX_TOKENS`).
- Review could not close; a later `Resume with…` lease warning appeared despite files already committed. Source inspection shows Review does not complete the task lease on the same branch that completes `done` leases.
- Diagnostic known settled subtotal **$0.06810925**, one unresolved execution exposure, and a pending/unknown aggregate. Distinguish **known ≠ all-in charge**. The owner stopped/finished inspecting this job; do not ask them to retry it to prove already-observed behavior.
- Source-blind acceptance uses `element.textContent` for a body-text equality assertion. LocAI's inserted verification/runtime scripts may contaminate this property: **strong mechanism to reproduce**, not a proven sole cause until real DOM integration is exercised.
- The previous real npm/Three.js case reported HTTP 400: `Container has too many files. Expected at most 1000 files, but got 7527.` The small canary does **not** independently prove that a full npm job is accepted.

**Hub display/lifecycle:** detached Recovery and Needs Attention popovers; confusing `Plan` primary action while in Review; delayed spurious `Resume with…`; a task inspector close button at the wrong edge; duplicate artifact close controls; dark unstyled preview; confusing derived/known/unresolved spend; a $0 verification button that may actually re-enter execution in some states.

**Test Lab:** narrow left experiment rail wraps descriptions and lifecycle/authority fields poorly. Radial drag/drop target is too small, Gallery/Collections shows prompt records, List View appears dead, only some registered providers appear, provider submenu needs hover, the child fan is cluttered, and source-position (first/last/slot N) is not fully rehearsed. These are owner-observed UX failures even when source-only tests passed.

### 1.2 Existing things to preserve

- v6.8.2 permanent Test Bench, 16 existing permanent suites, release manifest and no-empty-suite `UNQUALIFIED` rules.
- Canonical Capability Registry/eligibility, pricing authority, Global Ledger, spend receipts, Governor evidence integrity and consent enforcement.
- Hosted Shell explicit export/retrieval/pagination and dirty-runtime retirement; durable artifact bytes, attempt/workspace lineage, bounded recovery.
- Roundtable provider-native capabilities and individual seat identity; do not turn all providers into generic GPT.
- TAI visible first-frame/recovery, quality/reduced-motion controls, and existing **Test Lab local** event bus.
- `LocalSurfaceHeader`/`PageHeaderNav`, established design tokens and structural/interactive glass grammar.

### 1.3 Known unknowns — do not silently promote into facts

- Provider's true behavior with 7,527 scratch/dependency files in a real npm/Vite build.
- Actual provider invoice total for execution marked unknown; ~$0.07 is **known subtotal**, not a guarantee of total cost.
- Actual end-to-end Roundtable response behavior after fixes; dry-run mocks only prove code paths.
- Actual independent HTML body-text failure mechanism until runtime-observer reproduction.
- Actual likelihood of future new-model integration and Self-Build success; use acceptance gates instead of invented percentages.

---

## 2. Immutable engineering rules

1. **Start from packaged v6.8.2.** Check version/commit/source tree and preserve existing work; no baseline reset, no developer-side access to owner archives, browser or credentials.
2. **Implement the agreed plan only.** No unrelated architecture, provider transport or UI rewrites. No package upgrades unrelated to these failures. Existing `adm-zip` (high) and `katex` (low) advisories stay separately documented unless directly blocking qualification.
3. **One authority for each fact:** spend, capability, execution eligibility, approved permissions, provider route, task state, artifact byte revision, test-evidence identity.
4. **All model/surface callsites:** if a shared broker/provider request behavior changes, audit Chat, Code, Projects, Compare, Roundtable and Hub instead of treating a Roundtable symptom fix as global proof.
5. **No paid builder/API calls.** Use mocked calls on the true production path; owner approves and performs narrow live smokes only after $0 gates.
6. **No model-inferred permission.** Suggested models, automatic defaults, Full Send and recovery must all pass deterministic owner authority, capability, egress, filesystem and side-effect boundaries.
7. **No silent retries after provider-side ambiguity.** Preserve attempt lineage; classify dirty runtime and recreate from canonical checkpoint only when within approved recovery scope.
8. **Tests must assert real behavior and actual user flows**, not merely regex/source strings or presence of a helper. Source-static checks cannot prove layout, billing admission, tool dispatch, completion or interaction.
9. **Never falsify success:** separate `Produced`, `Verified`, `Accepted`, `Complete`, `Blocked`, `Needs review` and `Stopped by owner`. Do not call unresolved verification a PASS; do not call a completed artifact nonexistent.
10. **Every new claim ID below must be preserved verbatim** in the release qualification projection/manifest, mapped once to suitable executable evidence. Historical claim IDs remain stable. At least one actual mounted-production-path assertion for every behavioral claim.
11. **Keep a resumable `BUILD_STATE.md`:** one NEXT ACTION, checkpoints, real status, current branch/commit, tests and blockers. Do not package as qualified if mandatory gates fail.

---

## 3. Work Lane A — Roundtable resurrection (P0)

**Goal:** An ordinary, bounded mixed-provider conversation works again. Cost controls prevent genuinely unauthorized exposure but do not transmute normal known-price text turns into unbounded hosted-tool jobs.

### `v6821.roundtable.semantic_admission_parity`

- Trace the original Roundtable per-seat estimate (`RoundtableWorkspace.tsx`) against the final shared admission in broker/sender/economic request normalization. Document why the real native request was accepted/rejected.
- Stop treating provider-native tool schema *shape* as proof that a remote hosted tool will run. Normalize actual requested, authorized and capable tool/services before reservation; reserve hosted charges only for operations genuinely in scope.
- Distinguish *model input/output*, paid web/hosted tool calls, runtime exposure, and unpriced services. Exact pricing lookup and provenance are canonical. No provider-specific silent bypass.
- Preserve actual privacy, egress, tool execution and hard-ceiling semantics.

### `v6821.roundtable.estimate_reservation_coherence`

- Eliminate the source-confirmed extreme divergence between the composer’s approx 4-characters/token estimate and the broker’s worst-case character expansion logic; use one declared estimator family/semantic request accounting, with explicitly labeled confidence/bounds.
- Hard reservation may be conservative, but must be justified by actual sent context, output allowance and service dimensions; do not invent 16×-style effective token loads or charge omitted tools.
- A large replay/history input must result in a credible, explainable estimate or explicit insufficiency—not an absurd unexplained $16.67 rejection.

### `v6821.roundtable.output_allowance_real_wire`

- Reconcile optional/provider-managed output cap with broker hard-ceiling admission. Where provider supports a real cap, send a valid cap on the **actual request** and honor it; where it cannot be guaranteed, preserve an explicitly labeled unknown exposure and owner authority choice.
- Test Kimi and other ordinary seats with their true default settings and verified native request, not a fixture-only 400-token override.
- Never send unsupported controls to a provider merely to satisfy budgeting.

### `v6821.roundtable.unknown_spend_separation`

- Separate authorization for **Unknown model/seat pricing**, **Unknown execution/tool cost**, and an actual known-spend ceiling. The UI must not imply these authorize each other.
- Previously incurred partial/unresolved billing must not poison an unrelated seat with sufficient separately authorized budget. Admission should account for known spend, active reservations, partials and unknowns using correct concurrency rules.
- Rejection reason states **which dimension is unknown**, whether a request was sent, what can resolve it, and which previous reservations remain active.

### `v6821.roundtable.multi_seat_execution_recovery`

- A rejected/broken participant does not kill valid peer seats. Failures are attributed to exact seat and request; actual useful contributions count as completed even if others fail.
- Avoid automatic repeated retries of seats whose economics/credentials cannot change. Preserve transcript, per-seat receipts and orderly continuation.
- Verify same source/context package is not erroneously re-billed, duplicated or broadcast as a provider-specific tool call.

### `v6821.roundtable.end_to_end_bench`

- Mock *actual provider transports* of at least GPT, Grok, Kimi, GLM, Claude, Gemini with provider-valid request envelopes and varied tools (none, declared-but-not-sent, genuine paid tool), output-cap vocabulary and context sizes.
- Include actual simulated **model replies**, not admission-only tests returning fake HTTP errors. Assert at least two eligible seats produce usable independent contributions while a third is blocked; one failing seat leaves transcript and others intact.
- Cover long-context vs short-context, known text price vs unknown text price, unresolved prior usage, ceiling reached, and explicit approval choices; count calls sent/not sent and all receipts.
- Existing source-surface tests remain blocking. Owner's final live smoke uses only a few low-cost known-price seats; no paid exhaustive provider sweep.

---

## 4. Work Lane B — Hub execution, verification, lease and truthful closeout (P0)

### `v6821.hub.hosted_shell.large_build_contract`

- Preserve `/tmp/locai-work` scratch + declared-output export + paginated retrieval. Investigate the provider's **dispatch/container file-count boundary**, not only the retrieval limit. Instrument real provider action boundaries and count provider-visible scoped/export files separately.
- Execution environment must own scratch/export contract deterministically wherever supported, not solely rely on model prose. Validate output manifest, allowed paths, runtime identity, directory contents and immutable export snapshot.
- Model-only instructions must not be presented as enforced sandbox capabilities. If an actual provider refuses npm/dependency accumulation under its container ceiling, identify a supported contained alternative executor **using existing LocAI authority**; obtain explicit owner consent for switching execution environments, outbound dependency access or new spend, and keep original source immutable.
- No broad transport redesign or unsupported promise that `/tmp` is exempt from provider file-count quotas.

### `v6821.hub.execution_receipt_provenance`

- Emit receipts for discrete provider shell tool calls, their order, runtime ID, file count where observed, error/result, output manifest, imported file hashes, and real provider request identity. Preserve raw diagnostics internally, with secret-safe export.
- Prove creation/recount in separate calls from actual provider events in future tests; treat `probe.txt` as worker assertion until backed by such evidence.
- Attribution must follow real execution role after replacement or failover, not merely the originating logical seat.

### `v6821.hub.lease_review_transition`

- Fix the `doing → review` branch in `src/utils/hub.ts`: once execution/artifact outputs are completed and persisted, terminate/settle the **execution lease** and retain only an independent **review/verification attention state**.
- A legitimate pending owner review is NOT a worker interruption, not `stale-lease`, and must not offer `Resume with…` as if a worker needs to replay the finished task.
- Recovery state must refresh deterministically on state transitions/reload; no minutes-late phantom failover panel. If a true stale worker exists, identify which attempt, actual running work and pending side effects.

### `v6821.hub.job_task_status_consistency`

- One canonical job state reconciles task status, worker lease, artifact snapshot, verification, owner review, closing review and whether the owner explicitly stopped the job.
- Exported `job.status='stopped'` without owner-stop provenance while task remains `review` must not masquerade as explicit owner cancellation. Preserve provenance of true stop, interrupted run, awaiting review and completed output.
- Remount/reload/recover cases must land in the same intelligible state with no duplicate workers or duplicate paid calls.

### `v6821.hub.verifier_dom_assertions`

- Exercise the **production isolated iframe observer** against the actual 224-byte canary `index.html` and verify: the script-injected document can be compared to the intended visible `body` text without counting LocAI's own script/style text as user output.
- Correct comparison to the right boundary/property (e.g. visible rendered user text or a semantically isolated target). Do not globally strip real user-written script content or artificially make every HTML check PASS.
- Cover ordinary unstyled HTML, inline scripts, external resources blocked by policy, whitespace and accessibility; mismatches remain actionable failures.

### `v6821.hub.verifier_truncation_classification`

- A source-blind verifier returning `MAX_TOKENS` is **UNQUALIFIED/BLOCKED**, not evidence of failed artifact execution. Limit supplied review context and choose source ranges/immutable artifact evidence; use existing protocol limits and bounded follow-up where authorized.
- Preserve PASSED individual criteria; avoid re-running the producing worker because one independent evaluator truncated. Never silently downscope acceptance criteria just to clear a red badge.
- Bounded deterministic verification should be the first fallback; if independent model review genuinely required and cannot complete, request a *specific* owner judgment/authorization.

### `v6821.hub.artifact_produced_vs_verified`

- Create/restore explicit owner-facing distinctions:
  - `Output produced · ready to inspect` (bytes exist, not independently verified)
  - `Verification passed` (actual required checks PASS)
  - `Verification needs attention` (failed criterion or evaluator inconclusive)
  - `Awaiting owner acceptance` (all required evidence available; acceptance outstanding)
  - `Complete / Accepted` (only when policy satisfied)
  - `Failed/Blocked` (cannot create mandatory output or cannot progress under authority)
- Show the **successful artifact** even if verify is blocked. Never label entire execution Failed when bytes produced. Equally, no fake green `Complete` while required criteria unresolved.
- Offer action options with explicit consequences; preserve immutable failed-check receipts and owner override provenance when genuinely permitted. A mandatory verifier criterion cannot be bypassed by a misleading `Continue despite warning` where readiness forbids it.

### `v6821.hub.no_replan_review_actions`

- When a task/job is in Review, the primary CTA must be the *actual next action*: `Inspect result`, `Review verification`, `Accept output`, `Verify saved output`, `Authorize bounded repair`, or `Revise plan` only when the owner explicitly chooses a new plan.
- Remove generic paid **Plan** fallthrough from Review. `Revise plan` remains an explicit secondary deliberate action—not a recovery default.
- If saved artifact bytes are identical and still valid, a `$0 Verify existing output` action must actually run only its offline/deterministic reuse path. If any chance of paid provider work, relabel with price/permission and ask before dispatch.
- No re-planning to recover ordinary execution/check failures under the already approved plan.

### `v6821.hub.closing_review_completion`

- After execution, run only the bounded closeout required by the chosen review policy; use exact artifact bytes/revisions; avoid repetitive Lead review loops over already proven outputs.
- Preserve user-owned deliverables even when automated critique is inconclusive. Distinguish additive harmless creativity from contract defect. Owner gets a direct accept/reject or fix-a-specific-criterion path.
- One confirmed owner acceptance settles the task/job and closes worker leases; no hanging `Review` job, recycled role, or phantom recovery banner.

### `v6821.hub.no_paid_retries_for_persisted_output`

- On failed verifier/reviewer, prefer offline inspection and re-verification of saved immutable output. Rerun only the invalidated worker/subgraph after a proven causal input change or explicitly authorized repair; preserve attempt IDs and input fingerprints.
- Stop/resume/recovery controls must not silently repeat production work when the previous worker has already delivered a valid checkpoint.

### `v6821.hub.integration_and_self_build`

- Provide production-path, fixture-driven full vertical rehearsals for:
  1. **New model integration:** canonical repository/source intake, scope-frozen task, model ID/pricing/capability qualification, contained edits, targeted tests, evidence/receipt, owner review, candidate package. Existing owner-authorized model provider routes only.
  2. **Self-Build:** `LocAI (This Repo)` staging without full app reload, immutable live source, frozen build plan/claim mapping, worker execution, verification, repair limits, clean package/restore and owner decision.
- Use deterministic real Hub scheduler, approval, output import, artifact and test machinery with *fake model responses only*, not toy tests bypassing Hub.
- Include provider/transport refusal, file-count rejection, dirty runtime, partial result, stale lease, tool truncation, unknown charge and resumed checkpoint as adversarial branches.
- Continue to distinguish actual simulated end-to-end behavior from owner live integration/self-build proof.

---
## 5. Work Lane C — Hub ease-of-use, explicit Full Send and UX integrity (P0/P1)

### Primary rule

**Automatic within authority; interrupt only for genuinely new authority or a meaningful human decision.** A user should never need to understand provider environments, token budgets, output caps, lease details, model roles or internal verification architecture merely to request a normal artifact. The details remain inspectable for experts.

### `v6821.hub.guided_defaults_owner_flow`

- Existing Mission Control **Draft** becomes a clear short path: goal, where to work (Standalone/Project/Repository), output type and an immediately legible `Review setup`/`Create job` action. Choose safe, qualified defaults for squad, execution environment, reviewer, parallelism, spending posture, supported network scope and output. Do **not** add a new wizard on top of the old one.
- Present a concise **“LocAI recommends”** summary with reasons: *why this Lead and Implementer, why shell or local/contained runner, what the source/output boundary is, estimated **known** cost vs unpriced exposure, and what needs user approval*. All advanced settings remain editable through progressive disclosure.
- On change of provider/model/tool/role, recompute eligibility and estimated authority from the real shared resolver. No hidden substitution of a model the owner explicitly chose; suggest a compatible alternative with one easy accept/change path.
- If repository identity or job plan already exists, carry it through without forced ZIP upload, model re-selection or extra paid plan generation. If no source is needed, don't ask about repositories.
- Preserve specialized domains (audio, image, code, source-heavy) rather than one generic setup that silently discards requirements.
- Empty/first-time/no-credential cases give legible next step instead of unexplained blockers.

### `v6821.hub.one_approval_normal_execution`

- One explicit plan approval authorizes the ordinary planned tools, bounded retries, compatible worker transitions, deterministic verification, read-only inspections, and delivery **within the already approved envelope**. Don't ask again for the same operation, runtime, project source read or artifact write after that authority was granted.
- Recoverable errors are classified and repaired/handled under existing bounded plan authority. Interrupt only for new file/root/network/credential authority, a genuine known-ceiling violation, an unapproved new paid exposure, a different external destination/provider, or a meaningful owner judgment.
- Consolidate duplicate/overlapping status banners and unnecessary `are you sure?` prompts; surface one action card per genuine blocker with exact consequence and cost label.

### `v6821.hub.full_send_single_authority_ui`

**Owner-requested product name: `Full Send` (display can include a subtle 🤘, but clarity first).**

- Add **one visually distinct, deliberately armed Full Send control in Mission Control Draft** near run setup, away from ordinary toggles. Default **OFF** for every new job. Strong contrasting boundary, icon, plain-language warning and an explicit two-step `Arm Full Send for this job` confirmation; accidental toggling or persistence into unrelated new jobs prohibited.
- Full Send is **job-scoped, plan-revision-scoped and non-inheritable**. Changing identity/scope/crew/execution/network or meaningfully expanding outputs requires recalculating the consent fingerprint and obtaining new approval as appropriate. Existing jobs are not silently upgraded.
- Replace the **two owner-facing Unknown-spend switches** (general unknown and execution unknown) in the Draft and Mission Control settings with one coherent **Spending posture** presentation: `Standard` (normal known spend ceiling; separate explicit authority when unknown appears) vs `Full Send` (owner explicitly allows unpriced charges and may elect to waive the job's hard known-dollar stop for that approved job). No confusing duplicate toggles. One source-of-truth effective policy; no contradictory controls shown elsewhere.
- Under the hood retain independent, typed authority dimensions (`generalUnknownApproved`, `executionUnknownApproved`, `knownCeilingMode`) so receipts and deterministic enforcement remain auditable. A visually single authorization must not collapse these dimensions in storage or pricing receipts.
- **Real Full Send behavior:** If armed and separately confirmed at Plan approval, authorized work can continue past unknown-cost preflight without the usual duplicate Unknown-permission cards, and—if the user explicitly elects its **uncapped spend** variant—known dollar ceilings become **advisory alerts**, not hard stops for that exact plan. Do not describe an uncapped mode as a “$2 cap.” If the owner keeps a *hard* dollar ceiling, Full Send must disclose it cannot guarantee continuation at that limit; don't pretend otherwise.
- Show **exact, unavoidable confirmation language** before authorizing an uncapped variant: *“Full Send removes this job's hard spending stop, and hosted/runtime charges may be unknown or exceed any target. Provider invoices are not capped by LocAI. This applies only to this approved job and is not permission to change files, expose data, enable network, use credentials or run unapproved tools.”* Require explicit owner action; never auto-arm based on conversation sentiment (“fuck it” included).
- Full Send must still enforce task scope, eligibility, immutable inputs, source/egress privacy, authorized destinations, dangerous side effects, credential consent, concurrency limits, bounded time/tool/token/recovery controls and Stop Job. A user may explicitly change allowance, but broad spend authorization does not grant an infinite model/runtime loop.
- The control should provide a visible **armed/running/inactive** status and a one-click safe **disarm for future calls / Stop job** while preserving past spend/evidence. Clarify that revocation can't undo in-flight provider billing.
- Use existing policy authority path, not a parallel React boolean that the broker never reads. Tests must inspect exact economic request and runtime dispatch contracts.

### `v6821.hub.full_send_truthful_receipts`

- Display known subtotal, prior derived charges, current unpriced runtime exposure, and declared target/soft alert or uncapped status separately. If the header says **`≥ $0.07 known · 1 unpriced`**, a subline must explain that this is a lower bound, not a final charge.
- `Derived` should appear at the **settled request/receipt level** where the exact dated rate × reported usage yielded a derivation. If aggregate job has unknown exposure, aggregate stays `Partial / unresolved`, **without hiding valid derived components**.
- Provide clear, nonmodal alerts as spend crosses owner-configured soft thresholds while Full Send is active. Alerting must not create extra approval gates unless a still-enforced boundary was actually crossed. Provider console reconciliation stays separate.

### `v6821.hub.context_popover_geometry`

- Correct `ContextChip`/`MissionHeader` placement **at its owning seam**, for Recovery, Needs Attention, spend details, review, and sibling disclosures. Inspect actual `backdrop-filter`/transform ancestors and viewport positioning; use an appropriate portal/coordinate system with correct z-index, scroll/resize handling, focus and outside dismissal.
- Show popover where its trigger is—not offset into the middle of the board. Full form width for Recovery controls; mutual exclusion between siblings; no clipped body or detached arrow.
- Real rendered-browser regression at desktop/narrow/light/dark, scrolling and edge cases. Coordinate-unit tests alone cannot qualify this.

### `v6821.hub.inspector_close_location`

- Place a **small, high-contrast red X in the Task Inspector's upper-left corner**, pinned/sticky to the inspector panel—not the viewport or far-right header. Comfortable hit target, accessible name `Close task inspector`, Escape support, visible on scroll and when inspector is narrow.
- The X **only closes the task inspector**. Deletion remains separate, descriptive, gated and visually differentiated. Never implicitly stop or delete a worker/task.
- Check Worker Inspector, Task Inspector and modal close control ownership to avoid inconsistent duplicate Xs.

### `v6821.hub.artifact_viewer_readability_controls`

- Unstyled valid HTML should remain readable in the isolated preview. Ensure iframe default foreground contrasts against its actual background (or use a neutral default browser-like document presentation), without modifying the immutable HTML bytes or injecting misleading user content.
- Remove redundant `Close artifact` / inner `× Close` controls: one clear close in the artifact workspace header; keep Expand, Reload and an accessible keyboard equivalent as genuinely distinct actions. Closing preview never closes/settles the job.
- Show explicit `no artifact`, `artifact loading`, `render error`, `HTML unverified` and `artifact ready` states. Source/runtime restrictions must stay enforced.
- Verify in a real rendered iframe that `<body>Hosted Shell Canary Passed.</body>` is clearly legible in light/dark and remains correct even though the verification observer uses its own scripts.

### `v6821.hub.review_action_and_recovery_copy`

- Replace Review-stage phantom `Plan` call with `Review results` / `Inspect artifacts` / `Decide next step`, with targeted repair/verify actions as appropriate. If task is produced and waiting for verification, do not advertise worker recovery as the default.
- Distinguish spend approval, environment unsupported, worker unavailable, verification inconclusive, owner decision, and genuine stale lease in recovery copy. No worker failover “Needs approval” when the actual issue is simply an Unknown-cost authorization; no stale-worker card after lease completed.
- A job that created valid files should visually foreground **Produced files**, even when verification isn't green. State exactly what blocks release acceptance.

---

## 6. Work Lane D — Test Lab experiment polish and Gallery-context Radial prototype (P1)

**Boundary:** This remains a **Test Lab rehearsal**. It does NOT replace production Gallery controls in v6.8.2.1, write live Gallery records, navigate to live Generate, send images externally, or generate media. Owner must accept the experiment before a later production Gallery promotion.

### `v6821.testlab.experiment_sidebar_wrap`

- Fix the Test Lab experiment rail text layout: readable description lines, lifecycle / production-authority value pairs, proper min-width and wrapping, not slivers of mid-word broken text. On narrow widths, stack fields or collapse into a readable panel instead of cramming them beside long labels.
- Check side column, main experiment header and action footer together; no collisions or low-contrast labels in light/dark. Real screenshots, not CSS-presence tests.

### `v6821.radial.gallery_rehearsal_source`

- Make the central visible experiment stage a true drag/drop source zone (not solely the small input strip); accept appropriate image file types, show active drag target/preview, reject invalid files with specific error, and include click-picker fallback.
- Render a **temporary fake Gallery entry with actual local image bytes/thumbnail** and authentic source metadata. Put the radial **Send To** action where the production Gallery entry's provider-button array would normally be. Keep source bytes local in this experiment; no mutation of canonical Gallery/Collections.
- Owner can clear/replace input, repeat the interaction and inspect the would-be source lineage without creating clutter in archive.

### `v6821.radial.gallery_thumbnail_picker`

- `Gallery / Collections` selector must use canonical stored image/collection index, actual thumbnail preview and image-only filtering, **not** broad `meta:` prompt text as button labels. Correct zero-result, loading, filtered, and corrupt/missing media cases.
- Selection from Gallery is read-only preview within Test Lab. Do not fetch unknown remote assets or silently seed new canonical records.

### `v6821.radial.full_generate_inventory`

- Mirror all **22 registered cloud Generate pages across five providers** from the v6.8.2 canonical nav registry (verify again from source before implementing):

| Provider | Registered routes (page IDs) |
|---|---|
| xAI | `text-to-image`, `image-to-image`, `multi-image-edit`, `text-to-video`, `image-to-video`, `video-continue`, `video-composer`, `reference-builder`, `reference-to-video`, `video-edit` |
| OpenAI | `gpt-image`, `gpt-edit`, `gpt-video` |
| Gemini | `gemini-image`, `gemini-edit`, `gemini-video`, `gemini-omni` |
| Z.ai | `zai-image`, `zai-video` |
| Alibaba / Qwen | `alibaba-image`, `alibaba-image-edit`, `alibaba-video` |

- Source is canonical `src/nav.ts` / shared provider-surface/capability resolver; do not build a separate manually curated registry.
- Include registered but unavailable routes in the **mockup** with an honest disabled/retired/excluded reason. `gpt-video`/Sora retirement lifecycle must be honored. Do not portray a visible nav route as live provider execution entitlement.
- Compare's Generate modes are separate cross-provider flows, **not** a sixth Generate provider. Retired Forge/unComfy not silently resurrected. Claude/Kimi/DeepSeek have no cloud Generate group in this registry.

### `v6821.radial.hover_nested_icons`

- Desktop hover/focus on provider sector opens its compact icon-led destination submenu **without a first click**. Safe pointer-travel corridor/dwell prevents jitter as cursor moves to a child. Clicking the child selects it; hover alone does not send.
- Child options show clear accessible labels and names on hover/focus/selected detail; touch requires tap equivalents; keyboard arrow/Enter/Escape and Back work. Do not make meaning dependent solely on icon guessing.
- Ten-child xAI fan must not overlap or overflow; use adaptive multi-arc/sector or nearby radial layout as warranted. Provide reduced-motion and small-screen linear alternative from the *same route data*.

### `v6821.radial.source_slot_third_level`

- Destination families requiring more than one source field get a contextual **third-level placement choice**: start/end frame, first/last frame, subject/style image, multi-image source 1/2/3/etc., reference-set position, as dictated by the actual destination handler/contract.
- Current Gallery callback semantics in `src/pages/Gallery.tsx` include `onSendToMulti(slot)`, `onSendToR2V(slot)`, `onSendToVideoComposer(start|end)` and `onSendToVeo(first|last|subject|style)`. Read exact real handlers; do not invent unsupported slots.
- Preserve slot choice and source lineage in the simulated receipt: provider, registered route, source image, chosen destination field/slot, whether prefill is possible, and unsupported reason. No automatic Generate invocation or provider/network call.

### `v6821.radial.list_view_functional`

- The List View toggle visibly changes to a navigable hierarchical list with identical route availability/source-slot semantics. Test selecting image, provider, child, slot, back, Esc, switch back to radial, and touch/focus/keyboard.
- No inert control or hidden button state. If menu cannot fit, visibly switch to list rather than showing an empty canvas.

### `v6821.testlab.tai_event_parity`

- Every meaningful Test Lab addition (including the corrected Radial Gallery and future experiments) should emit **truthful Test Lab events** that the TAI Companion can react to: source selected, provider highlighted, route considered, slot chosen, selection blocked, simulated transfer, errors/clears.
- Reuse `src/utils/testLab/events.ts` and existing TAI Companion subscriber. Do **not** create a second event bus, claim production routing, invoke paid inference or animate fictitious hidden neural activations.
- Reduced motion, minimized Companion and Test Lab experiment switching must retain truthful state. Event receipt explains it's a rehearsal, not a real send.

### `v6821.tai.quality_log_copy`

- Fix the retained log-label defect where a manual TAI quality adjustment can create a `Sustained slow frames` adaptive-performance log entry. Actual manual vs adaptive cause is visible in event copy, without altering the working renderer or quality logic.

---

## 7. Full Send UX/authority acceptance matrix

| Situation | Standard | Full Send armed and approved |
|---|---|---|
| Known spend under hard cap | Run normally | Run normally |
| Known spend exceeds hard cap | Block/seek explicit change | If **uncapped Full Send** expressly selected: continue with prominent known-spend alert; otherwise obey cap |
| Provider execution cost not fully bounded | Ask only for genuinely missing separate authority | Both **general + execution Unknown-cost** permissions carried for this plan; no duplicate approval popup |
| New provider/model/credential/network destination | Require specific owner approval | **Still requires specific owner approval** |
| Repository root/write outside approved scope | Block/ask | **Still block/ask** |
| Routine same-scope recoverable failure | Resume/repair within already approved bounded policy | Same, with fewer cost-only interruptions; never indefinite retry |
| Stale task lease after a complete artifact | Never treat as worker interruption | Same |
| Stop Job pressed | Stop pending work; preserve receipts | Same; uncapped charge authority revoked for future dispatch |
| Owner reopens/revises scope | Requalify envelope as needed | Do not silently inherit Full Send; owner reconfirms relevant authority |
| Existing partial bill unresolved | Transparent partial receipt | Transparent partial receipt; never rewrite to $0 or `Actual` |

**Implementation guardrail:** A single visible Full Send control *reduces friction*, but the underlying policy must remain typed and independently audited. No global app-wide toggle, auto-enablement or deliberate obscuring of spend exposure. Default Standard is fully functional; Full Send is an explicit elevated posture, not the only way Hub works.

### Optional Luna decisioning investigation (NOT A v6.8.2.1 dependency)

The owner is open to testing GPT-6 Luna's Decisions API if it can reduce Hub setup friction. Treat that as a **small, opt-in Decision Lab shadow comparison only**, never an automatic production Governor or execution authority in this corrective:

- Deterministic/capability-backed defaults come first and should be sufficient for release acceptance.
- A Luna audition may be proposed after the deterministic setup UX is qualified to compare recommended crew/environment/effort with the same frozen cases, subject to owner consent, service-specific pricing and capped evaluation budget.
- No paid builder audition; no new production Governor route; no external provider sending private Project context without explicit scope/egress approval. Governor Protocol and evidence integrity remain intact.

---
## 8. Test Bench contract and claim-evidence mapping

**Every `v6821.*` ID defined above is a distinct required release claim.** Preserve it verbatim; generate the release-manifest executable projection from this frozen plan, with one-to-many evidence under an ID permitted. Do not rename, merge away, skip, downgrade to source-static, or silently defer a required claim. If any mandatory behavior is unqualified, candidate status is BLOCKED.

Use the permanent Test Bench suites rather than introducing new `test-v6.8.2.1` folders. Extend stable domains (Hub scheduler/attempts/verification/economics/UI, Roundtable production senders, Test Lab/visual interaction, artifact runtime, security, release packaging).

### A. Roundtable release claims

| Claim ID | Minimum behavioral evidence |
|---|---|
| `v6821.roundtable.semantic_admission_parity` | Shared broker receives canonical semantic request with true paid-tool flags; OpenAI-compatible tool schema and Gemini dialect give matching admission for identical authorized work; paid tool remains charged/guarded |
| `v6821.roundtable.estimate_reservation_coherence` | Long realistic saved context estimates and final reservations compare within explicitly documented safe bounds; rejects only with transparent actual dimensions, not fabricated character multiplier |
| `v6821.roundtable.output_allowance_real_wire` | No fixture-only cap; actual GPT/Kimi/Claude/GLM/Gemini request shape sends valid limit or accurately labels genuinely uncappable exposure |
| `v6821.roundtable.unknown_spend_separation` | General/seat unknown vs execution/tool unknown vs known hard ceiling; previously unresolved receipt does not incorrectly poison eligible peer; no request sent when owner authority absent |
| `v6821.roundtable.multi_seat_execution_recovery` | Real production seat continuation with replies, one intentional failure, valid peers finish, event attribution and spend recorded; no duplicate tool execution |
| `v6821.roundtable.end_to_end_bench` | Multi-provider mocked real send path, 2+ completed seat contributions with one blocked seat; saved transcript, full receipts, no false aggregate success |

### B. Hub execution / closure release claims

| Claim ID | Minimum behavioral evidence |
|---|---|
| `v6821.hub.hosted_shell.large_build_contract` | Provider execution adapter validates scratch/export manifest, provider file-count refusal path; realistic npm tree fixture and supported alternative behavior; no mock claimed as live provider acceptance |
| `v6821.hub.execution_receipt_provenance` | Ordered shell-call IDs, same/different runtime proof, import byte hashes and durable replay, safe diagnostics; multi-step canary cannot pass on self-report alone |
| `v6821.hub.lease_review_transition` | On `doing→review`, execution lease settles; advance clock beyond stale threshold; no `Resume with…` for produced output on remount or after 10 minutes |
| `v6821.hub.job_task_status_consistency` | Exhaustive task/job state-machine table, reload/remount/stop/accepted permutations; stopped only on legitimate stop; ledger receipts preserved |
| `v6821.hub.verifier_dom_assertions` | Actual mounted isolated iframe with attached `index.html` bytes, injected verification scripts, same expected body sentence → PASS; genuinely wrong text → FAIL |
| `v6821.hub.verifier_truncation_classification` | `MAX_TOKENS` evaluator output → specific BLOCKED/UNQUALIFIED check; other PASS evidence retained; no producer rerun or waived required criterion |
| `v6821.hub.artifact_produced_vs_verified` | Produced-but-verification-blocked artifact remains visible and not marked task execution failure; no false Complete or unsupported owner override |
| `v6821.hub.no_replan_review_actions` | Review primary CTA is action-relevant, never automatic paid Plan; $0 Verify source snapshot guarantees no provider fetch in real dispatch test; mismatch displays real cost/consent |
| `v6821.hub.closing_review_completion` | Correct immutable revision reviewed; owner acceptance completes lifecycle and lease; failed/blocked criterion produces appropriate review not dishonest success |
| `v6821.hub.no_paid_retries_for_persisted_output` | Repair, resume, stale-lease, checkpoint restore and partial verifier failure never repeat completed worker without actual invalidation/new explicit authority |
| `v6821.hub.integration_and_self_build` | Two complete $0 Hub vertical rehearsals using true scheduler/execution/artifact/candidate-package production calls (fake providers only), plus controlled failure/resume |

### C. Hub UX / Full Send release claims

| Claim ID | Minimum behavioral evidence |
|---|---|
| `v6821.hub.guided_defaults_owner_flow` | Mounted Draft with Standalone/new-model/This Repo inputs selects valid defaults; user can review/change; missing credentials or unsupported model explained; no unneeded source ritual |
| `v6821.hub.one_approval_normal_execution` | One plan consent covers same-scope tasks, tools, artifact import, deterministic checks, bounded recovery; new authority still gates; approved path counts no duplicate cards |
| `v6821.hub.full_send_single_authority_ui` | Draft Full Send arms only after distinct explicit confirmation; Standard default; legacy Unknown toggles not simultaneously displayed; changing plan invalidates scope; real broker sees typed permissions; uncapped variant actually changes known-ceiling admission only when explicitly authorized |
| `v6821.hub.full_send_truthful_receipts` | Known/derived/unpriced separated under Standard and Full Send; no $2 guarantee when uncapped; soft alerts and Stop tested; no false $0 or Actual |
| `v6821.hub.context_popover_geometry` | **Real browser** actual `getBoundingClientRect` alignment for Recovery + Needs Attention + Roundtable/HUB sibling cases under backdrop-filter, scrolling, resizing, edges, focus/Escape |
| `v6821.hub.inspector_close_location` | Visible red upper-left sticky X in Task Inspector; click/Escape closes, doesn't delete/abort; right-side UI no duplicate tiny X |
| `v6821.hub.artifact_viewer_readability_controls` | Real iframe unstyled HTML contrast light/dark; exactly one close for artifact; Expand/Reload work; immutable bytes unchanged |
| `v6821.hub.review_action_and_recovery_copy` | Review action/needs-attention match exact state; worker completed but evaluator blocked → no Plan or Resume with; actual spend blocker isn't mislabeled failover |

### D. Test Lab and TAI release claims

| Claim ID | Minimum behavioral evidence |
|---|---|
| `v6821.testlab.experiment_sidebar_wrap` | Browser screenshots + DOM geometry at narrow/desktop in light/dark, readable labels/no mid-word slivers, scroll/overflow correct |
| `v6821.radial.gallery_rehearsal_source` | Real File/drop over central stage → temporary image card, clearing/replacing, no canonical Gallery write, no provider calls/navigation |
| `v6821.radial.gallery_thumbnail_picker` | Canonical Gallery image index/Collections, thumbnails; prompt-only records excluded; empty/error/loading controls functional |
| `v6821.radial.full_generate_inventory` | Compare all 22 nav route IDs against mockup; dynamic capabilities annotate supported/disabled; no retired model resurrected |
| `v6821.radial.hover_nested_icons` | Mouse hover/focus opens children; pointer-safe submenu, 10-child fan no collision, click selects, icons/titles/accessibility, touch/key navigation |
| `v6821.radial.source_slot_third_level` | Veo first/last/style/subject, Composer start/end, multi/references valid slots from real contract; records mock transfer correctly; no automatic send |
| `v6821.radial.list_view_functional` | Real toggle, visible alternative list, select/back/keyboard/touch/return, same eligible routes and states |
| `v6821.testlab.tai_event_parity` | Existing event bus receives truthful Radial test events; Companion reacts even minimized/reduced-motion; no external execution or second broker |
| `v6821.tai.quality_log_copy` | Manual quality changes never emit synthetic slow-frame cause; actual adaptive slow-frame event still does |

### E. Cross-cutting release gates (inherit, do not fabricate new scope)

- Verify **every inherited mandatory v6.8.2 suite** (all permanent suites, 16/16 at source baseline) still executes and passes with real behavioral coverage. Version/release manifest and all new claim IDs must be present exactly once, no contradicted/unaccounted required claim.
- `npm ci --ignore-scripts` (if needed for sandbox restrictions), `npm run typecheck` / `npx tsc -b`, `npm test`, `npm run build`, `npm run check:version`, production artifact smoke and clean packaging/restore. Report any initial/red intermediate runs; do not describe them retrospectively as all green.
- Build security fixtures for secrets in exported diagnostics; no API key leakage; Full Send never broadens file, root, credential, network or tool access without separate grants.
- Test **light, dark, narrow, wide, keyboard, reduced-motion**; real mounted DOM and isolated browser suitable for the build sandbox, **not automation of owner's local browser**.
- `Provider supports` ≠ `LocAI transport implements` ≠ `UI exposes` ≠ `owner live proved`. Qualify each stage separately.
- Release packaging fingerprints must match restored source; stable branch/tag/build ID; doc/state/history/changelog/owner-smoke manifests updated in same build.

---

## 9. Reference acceptance scenarios — must be executable, not theoretical

### Scenario R1 — Bounded mixed-model Roundtable conversation (P0)

- Workspace with meaningful multi-turn context, no paid tools, known-price seats (at minimum two distinct providers), a realistic default output setting and an owner-known session ceiling.
- **PASS:** at least two real modeled transport responses complete; no absurd derived upper bound; independently typed actual usage and fees; exact seat provenance; transcript persists; one intentionally blocked seat doesn't stop two others. Unit/fixture provides full production-path coverage; owner runs a minimal live canary only after $0 pass.
- **FAIL:** 0 useful contributors, $16-like unexplained ordinary-text reserve, generic Unknown-hosted-tool gate triggered merely by native tool schema, unexpected provider actions, or missing spend receipts.

### Scenario H1 — File-count diagnostic reproduction (P0)

- Reuse the original 224-byte HTML and 164-byte probe examples. Deterministic fake provider models shell create/recount/import; source-blind observer verifies visible text through actual injected runtime scripts.
- **PASS:** no false HTML failure; no `MAX_TOKENS` from trivial evidence; two outputs pin; completion of execution lease; artifact inspection and owner acceptance flow; known subtotal + unresolved exposure kept honest.
- **FAIL:** produced artifact later looks like stale worker failure, `Plan` CTA in Review, zero-cost verification calls model unexpectedly, or blank black-on-black preview.

### Scenario H2 — Realistic new-model integration (P0)

- Choose a bounded model addition **after checking actual provider catalog**, with scope frozen before planning. Intentionally include model discovery/lifecycle, capability matrix/transport/UI parity, pricing provenance, code changes, transport fixtures, release claims and candidate package.
- **PASS:** single approval, contained edits, provider-valid requests, targeted tests, truthful model eligibility, artifact package, receipt and owner review, no credential/data leak or unjustified new paid tool request. If an upstream model is unqualified, Hub reports it and routes a *scope-valid* alternative or asks instead of pretending it exists.
- **FAIL:** repeated planning because normal setup omitted something knowable, same task mutated by stale worker, silently unsupported provider wire, accepted candidate with missing required tests.

### Scenario H3 — Realistic Self-Build (P0)

- `LocAI (This Repo)` registered root; exact current source staged in containment; supplied frozen Build Plan and claim IDs. Lead plans, approved worker changes contained copy, bench/typecheck/build/package, verify exact package/snapshot and owner reviews.
- **PASS:** no app reload from staging, live source byte-identical, traceable attempts + receipts, bounded recovery, complete build/qualification output or precise recognized blocker with preserved artifacts. No mandatory owner intervention for ordinary retry, normal file reads, normal verification or same-scope completion.
- **FAIL:** live repo edited, plan claims silently dropped, stale work revived, provider file-limit repeated with no safe alternative, or job stranded with repeated Plan/Approval buttons.

### Scenario L1 — Full Send vs Standard (P0)

- Two otherwise identical jobs, same approved source and crew; synthetic known-cost ceiling and unpriced execution injected.
- **PASS Standard:** asks only for missing authority and enforces hard known ceiling. **PASS Full Send:** explicit arming and confirmation unlock the selected unknown and uncapped spending dimensions *only* for approved plan, while preserving other permissions, stop and bounded runtime. Unapproved filesystem/network/credentials still blocked. UI distinguishes a $2 soft target from unlimited provider exposure.
- **FAIL:** new jobs inherit Full Send, click/touch misfires control, general unknown approval silently authorizes unrelated network/credential access, or known charges labeled final despite unpriced runtime.

### Scenario T1 — Gallery-context radial prototype (P1)

- Drop real image to stage, fake Gallery card appears, hover xAI, preview 10 destination icons, choose a multi-input route and its source slot; switch to list, choose alternate route; repeat from actual Gallery thumb.
- **PASS:** all 22 registered routes visible/appropriately disabled, simulated action with true route + slot, never navigates or sends; TAI Companion reacts to real Test Lab event. Side rail readable in actual browser at desktop and narrower widths.
- **FAIL:** prompt strings as fake Gallery images, drop only works on tiny strip, hover requires click to open, list dead, slot lost, or unavailable provider misrepresented as active.

---

## 10. Implementation sequence / checkpoints

**Checkpoint 0 — Source truth and freeze (no code changes until complete)**

- Verify input ZIP identity, current `BUILD_STATE.md`, `LocAI_START_HERE.md`, `LocAI_CODEMAP.md`, current permanent Bench and owned source files. List all shared economic admission callsites and Hub lease/action/view callsites. Reproduce each owner failure deterministically first, including actual iframe text mismatch and lease aging, not mere screenshots or assumptions.
- Copy this plan byte-for-byte into `docs/build-contract/` and generate a `v6.8.2.1` claim projection with exact IDs. Freeze claim list before implementation. Record known failures vs hypotheses; use one explicit NEXT ACTION.

**Checkpoint 1 — Roundtable first (P0)**

- Repair canonical broker/admission semantic mapping, output-limit/wire parity, unknown spend interaction; production sender fixtures produce real contributions; full other-surface economic regression grid.
- Qualify R1 with $0 test; checkpoint. **Do not spend owner credits yet.**

**Checkpoint 2 — Hub correctness first (P0)**

- Repair execution lease→Review handoff, job/task/recovery statuses, verifier DOM and truncation behavior, output reuse, closeout and full realistic contained executor contract.
- Qualify H1/H2/H3 and legacy Hub suites. Checkpoint. No UI gloss may hide failing state semantics.

**Checkpoint 3 — One good Hub flow + Full Send (P0 UX)**

- Reshape Draft with safe defaults, remove redundant owner-facing Unknown controls, implement durable typed Full Send authorization and guarded uncapped variant, single normal approval, truthful receipts, correct action labels and review outcomes.
- Qualify L1 plus authenticated/unauthenticated/unsupported cases. Ensure legacy job setting migrations preserve effective prior approvals without silently arming Full Send.

**Checkpoint 4 — Visual/layout corrections (P1)**

- Fix shared popovers, Task Inspector red upper-left X, artifact viewer contrast/close controls, Test Lab rail, Radial Gallery stage/card/thumbnail/list/hover/slots/inventory/TAI events, minor quality-copy bug. Real mounted browser screenshots and interaction tests in light/dark/narrow/wide; record human-legible evidence. Checkpoint.

**Checkpoint 5 — Release qualification and package**

- Run all permanent suites, release manifest, real production-path deterministic R1/H1/H2/H3/L1/T1, security/privacy/regressions, typecheck, build, version and byte-verified package. Produce AAR: each claim, exact evidence type, failed attempts (if any), unresolved risks, spend, no builder live calls, owner smoke instructions and rollback route.
- If any P0 is red/unqualified, do not issue a claimed-qualified release. Retain stable checkpoint and report precise blocker rather than bumping versions or silently weakening tests.

**Engineer execution constraints:** builder may split work into resumable sessions on *one* cumulative v6.8.2.1 tree with no rebaseline; preserve the complete ZIP, commit/patch states and one source of truth. No unnecessary provider research or broad adjacent refactors when current source is sufficient. No UI auto-run on owner's machine. Don't attempt an unsupervised Self-Build against the owner's live install.

---

## 11. Owner acceptance smokes — minimal, in order, no redundant paid passes

These are **after** builder $0 qualification, not tasks for the builder to run with real API credentials.

### Smoke 0 — Free visual/structural review, first

Open Hub Draft, Mission Control Review, Task Inspector, Recovery/Needs Attention, artifact viewer and Test Lab Radial in **light and dark**, normal and narrower widths. Confirm:

- Full Send visually distinct, **OFF by default**, one coherent spend posture, warning/confirmation and explicit uncapped exposure; no redundant pair of Unknown toggles.
- Draft can be understood without reading internal model/env contracts; sensible recommended crew/env; one clear primary action.
- Recovery and attention anchored to real triggers; scrolling/resizing never detaches.
- Small red Inspector X top-left closes inspector; never deletes/stops.
- Unstyled canary HTML is legible; one close for artifact; no bogus Plan as Review primary action; no misleading `Resume with` for produced output.
- Test Lab rail readable; image drop creates fake Gallery card; all providers/routes, hover child, slot sublevel, list, TAI reaction and no live Generate calls.

### Smoke 1 — Low-cost Roundtable (first paid gate)

One **small** mixed-provider text turn with at least two known-price, configured providers; no paid tools; sensible ceiling. Confirm actual messages and provider receipts. On failure stop and capture diagnostic + exact wire/admission state. Do not repeat broad nine-seat rounds to buy more evidence.

### Smoke 2 — Tiny Hub artifact/closeout (only after Smoke 1 passes)

Use a saved simple approved job or one genuinely minimal contained HTML build. **Avoid paying to replan an already approved valid plan.** One approval, one attempt, normal settings first. Confirm artifact produced → deterministic verification → closing review/owner accept → Complete and lease released; no phantom recovery 10+ minutes later. Capture receipt and current artifact hash. If unresolved provider cost needs Full Send, review exact authority and consent rather than auto-enabling.

### Smoke 3 — New model integration (owner's primary real target)

Pick one actual qualified candidate/model whose current provider contract is known; run bounded integration with frozen claims and contained repo. Verify real provider canary *only if required* for this specific model and explicitly authorized; no broad paid catalogue sweep. Inspect candidate package, test receipts and owner acceptance.

### Smoke 4 — LocAI Self-Build (owner's final-boss target)

Run bounded `LocAI (This Repo)` build from frozen plan after first three gates are green. Confirm original live tree unchanged, source checkpoint identity, contained code changes, qualification, ZIP/rebuild/restore and final owner review. A provider file-count rejection or unsupported execution environment is **BLOCKED** until actually resolved; not upgraded to PASS from the synthetic 1,250-file canary.

**Abort conditions:** any unauthorized network/file/credential access, repeated `MAX_TOKENS` with no more concise evidence path, genuine provider HTTP 400, accidental model replacement, repeated spend-admission without state change, double billing, stale lease replay, or an indefinite repair loop. Capture redacted diagnostics and stop; do not keep paying for “one more try.”

### Readiness assessment toward the >85% aspiration

Before owner Smokes 3–4, report:

- whether all relevant claim IDs are PASS at correct behavioral boundary;
- at least **10 repeated deterministic end-to-end rehearsals per critical workflow** (with diversified fixtures and fresh contained workspaces) with **≥9/10 completed** and zero unauthorized side effects, *as a regression robustness gate, not a real-world success-probability estimate*;
- known model eligibility/wire, actual runtime availability and required provider credentials/entitlements;
- verified artifact and lease durability across reload/stop/recovery, dependency failures and timeouts;
- what still requires owner approval and exactly what cost remains unknown.

If 9/10 is green but real provider limitations remain unverified, readiness still **not qualified for the owner's numeric likelihood requirement**. No made-up “>85%” badge.

---

## 12. Deliverables, handoff and acceptance language

Ship exactly:

1. `LocAI-studio_v6.8.2.1.zip` complete self-contained **source** (not only changed files); optional history bundle with matching identity if build tooling permits; no credentials or cached private records.
2. Updated `BUILD_STATE.md` with one NEXT ACTION and actual result; `docs/LocAI_START_HERE.md`, architecture/codemap/history, version metadata, in-app release notes, `V6_8_2_1_CHANGELOG.md`, `V6_8_2_1_OWNER_SMOKE.md`.
3. Byte-exact frozen owner Build Plan under `docs/build-contract/` and a new executable qualification delta preserving every `v6821.*` ID.
4. Permanent Bench suite additions with production-path receipts/screenshots/fixtures; qualified release manifest and stable fingerprints / clean restore check. Inherited suite count and actual executed tests reported honestly.
5. A **defect-to-fix RCA table** referencing shipped v6.8.2 owner observations, source changes, test proof and unresolved limitations (not “implemented” because a button/helper exists).
6. Known-cost/unknown-cost ledger reconciliation examples and Full Send policy decision audit; no false claim of capped provider exposure.
7. Short operator-facing release notes: how to use new easier Hub draft, what Full Send does **and does not** authorize, how to inspect a produced/unverified artifact, and safe recovery.
8. No destructive migration of existing jobs, Roundtable transcripts, Gallery items, Project files, artifact revisions, policy receipts or Decision Lab evidence.

### Unqualified conditions

**Do not mark v6.8.2.1 `RELEASE/PASS` if any are true:**

- Roundtable's basic text-only multi-model turn is still admission-blocked for eligible, authorized seats.
- Hub's done worker is still stale-leased when awaiting Review; `Resume with` appears late or the header offers paid Plan to resolve verification.
- Hub reports produced files as a failed execution rather than separately failed/inconclusive verification.
- The actual file-count/npm Hosted Shell compatibility remains unknown **and** there is no truthful, qualified, permissioned alternative for the critical owner workflow; disclose the blocker and adjust release acceptance accordingly.
- Full Send's visible control doesn't govern real economic requests or silently authorizes tools/network/credentials it should not.
- Popover geometry or Test Lab rail layout only has unit tests, not actual browser proof.
- Radial mockup fabricates live Generate support or writes to the production Gallery, or its list/hover/drop controls still fail user input.
- Owner acceptance smokes are pending but the handoff claims they are complete.

### Release disposition vocabulary

- **ENGINEERING QUALIFIED:** all deterministic required claims and builds PASS; owner live/visual evidence explicitly outstanding.
- **OWNER ACCEPTED:** owner has reviewed the necessary real UI and targeted provider smokes; core workflows worked as specified.
- **BLOCKED:** proven missing feature, real provider runtime limitation or unqualified mandatory claim; attach evidence and stop.

---

## 13. Out of scope / deferrals — explicit

- **v6.8.3:** first local Governor candidate audition (Laya/MLX, Qwen compact baseline, possibly hybrid), Mac Mini M2 Pro 16 GB installation guide, Governor Decision Lab benchmarking. Not part of this corrective.
- TAI production autonomy, native Apple STT/TTS, TAI Live Session / barge-in, provider Realtime backends and the v6.9 rebrand. Continue to maintain compatible **Test Lab event responses only** here.
- Production Gallery radial promotion. It remains a Test Lab prototype until separate owner acceptance/approval.
- Re-architecting Hub orchestration, global cost ledger, provider contracts, Test Bench, Governor Protocol or artifact runtime for its own sake.
- Secretly increasing provider spend, running a live paid benchmark as builder, adding remote network/credential permissions under Full Send, or weakening policy checks to turn Bench green.
- Dependency upgrades for the retained npm audit advisories unless separately approved and relevant to this corrective.

---

## 14. Key source touchpoints (verify exact current owner before editing)

| Domain | Shipped v6.8.2 likely owning seams |
|---|---|
| Roundtable compose/estimated spend | `src/components/RoundtableWorkspace.tsx` |
| Shared request admission, pricing, outputs, receipts | `src/utils/senders.ts`, the current broker/economic authority modules and actual provider-specific request adapters; **locate all callsites rather than adding a new authority** |
| Hub scheduler/task leasing/verification | `src/utils/hub.ts`, `src/utils/buildCrew.ts`, `src/utils/buildLedger.ts`, `src/utils/artifactAcceptance.ts`, permanent verifier/Bench suites |
| Hub UI, Draft and review actions | `src/components/HubWorkspace.tsx`, `src/components/MissionHeader.tsx`, `src/components/HubWorkerInspector.tsx`, `src/components/ExecutionControl.tsx`, `src/components/HubSpendStatus.tsx` |
| Popover geometry | `src/components/MissionHeader.tsx`, shared `ContextChip` and `src/utils/popoverPlacement.ts`, `src/styles/47-v680.css`, `src/styles/53-v682.css` |
| Hosted Shell/runtime/artifact exports | `src/utils/providerExecution.ts`, `src/utils/executionEnvironment.ts`, `src/utils/executionExport.ts`, artifact runtime/snapshot and workspace authority modules |
| Gallery / Test Lab / Radial | `src/components/RadialSendTo.tsx`, `src/components/TestLabShell.tsx`, `src/pages/TestLab.tsx`, `src/pages/Gallery.tsx`, `src/nav.ts`, `src/utils/providerSurfaces.ts`, canonical Gallery store |
| TAI local event coupling | `src/utils/testLab/events.ts`, current TAI Companion component(s), their existing tests |
| Permanent qualification/release | `src/utils/bench/`, `tests/`, `scripts/run-suites.mjs`, `scripts/bench-run.mjs`, `docs/qualification/` and release manifest projection |

Treat path names as search pointers, not permission to add a duplicate module or claim a fix is complete after a helper exists. Source truth wins when an earlier note conflicts with current source. Keep the public surfaces and private authority honest.

---

## 15. Final engineering marching order

> **Fix Roundtable to answer. Fix Hub to execute, verify, recover and *finish*. Make Hub easy enough that ordinary jobs no longer require operational expertise. Give the owner an unmistakable, plan-scoped Full Send when they really want to lift spending restrictions, without lifting trust boundaries. Fix the visible Hub/Test Lab defects and prove the Radial Gallery interaction in Test Lab before production promotion. Do not declare victory until the two real owner workflow targets are credibly ready.**

**No megabuild. No half-measures. No green tests covering broken real paths. No unnecessary paid retries.**
