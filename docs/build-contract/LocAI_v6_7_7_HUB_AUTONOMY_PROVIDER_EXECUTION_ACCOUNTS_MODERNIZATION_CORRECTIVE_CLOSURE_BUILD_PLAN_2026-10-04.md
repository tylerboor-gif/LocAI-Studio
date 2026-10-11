# LocAI v6.7.7 — HUB AUTONOMY / PROVIDER EXECUTION CONTRACTS / RECOVERY AUTHORITY / ACCOUNTS MODERNIZATION CORRECTIVE CLOSURE BUILD PLAN
## Make Approve & Run mean "let it rip", repair real provider execution contracts, collapse popup-approval recovery into a durable authority envelope, modernize Accounts without breaking credentials, and remove the remaining v6.7.6 visual regressions

**Date frozen:** 2026-10-04  
**Target release:** `6.7.7`  
**Implementation mode:** isolated Cloud-Sol engineering against the exact owner-supplied v6.7.6 corrective-reissue archive  
**Starting archive:** `LocAI-studio_v6_7_6.zip`  
**Starting archive SHA-256:** `dbe9d93e0edb571e99593300d88ccbc3ec2ef26b1d214800f849e63d354d0cb3`  
**Starting package version:** `6.7.6`  
**Starting qualified candidate identity:** `1,214` canonical source files · `d6a77edf4b2ef65734a6e76484a2a26b0d4d41b0c15dffb7e47cfe438a1694b1`  
**Starting qualification run:** `bench_v676_reissue_mut0c5ls`  
**Required delivery:** clean `LocAI-studio_v6_7_7.zip`, inner folder `LocAI-studio_v6.7.7/`

**Primary predecessor build contract:**
- `docs/build-contract/LocAI_v6_7_6_HUB_SPEND_RESILIENCE_EXECUTION_UI_ACCOUNT_BALANCE_BEHOLD_CLOSURE_BUILD_PLAN_2026-10-03.md`

**Required UI guidance:**
- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

These design documents are **living guidance, not stale law**. Read them before meaningful UI work. Apply this precedence:

1. current v6.7.6 implementation reality;
2. this frozen v6.7.7 build plan and its acceptance criteria;
3. current shared LocAI components/tokens and owner-accepted screenshots;
4. recent owner smoke findings from the v6.7.6 failed canary sequence;
5. `LOCAI_UI_UX_SKILL.md`;
6. `LOCAI_DESIGN_SYSTEM.md`;
7. older design docs and historical screenshots.

The current guidance explicitly says to avoid giant CTA arrays, repetitive full-width button rows, generic SaaS dashboard composition, unnecessary containers, and UI that obscures real lifecycle state. Treat that as relevant to the Mission Control corrections below.

---

# 0. RELEASE PURPOSE — READ THIS BEFORE TOUCHING CODE

v6.7.6 is a **NO-GO** despite significant progress. Do not rebuild working systems; do not reduce this release to making one Three.js fixture green.

The owner attempted the intended Runtime-II Three.js canary on the promoted v6.7.6 corrective reissue. The result exposed systemic product failures that would affect ordinary Hub users:

1. Gemini 3.8 Flash successfully used **Antigravity**, completed the design task, returned `workspace/SPEC.md`, and LocAI durably checkpointed the output.
2. GPT-6.1 Sol then began the artifact task, reached `Hosted Shell: creating scoped environment for gpt-6.1-sol`, changed **zero files**, incurred **zero task model spend**, and stopped with a generic `transport` classification.
3. LocAI discarded the real OpenAI error response body, so diagnostics could not tell the owner whether provisioning failed because of provider network configuration, request shape, account readiness, or another provider-side cause.
4. `Cost-aware failover` was visibly selected, but the job also carried `autoFailover:false` and legacy `failover:'ask'`; automatic recovery therefore did not run. The UI made one setting appear authoritative while the engine still required a second hidden/independent gate.
5. The recovery log reported `Recovery ceiling reached for transport (0/0)` on the first provisioning failure.
6. State Check simultaneously reported `stopped-with-runnable` even though the scheduler itself had intentionally paused for recovery.
7. Manual `Resume with…` offered a broad catalog of replacement models using a weaker eligibility path than automatic replacement.
8. The owner manually chose Claude Sonnet 5.5. LocAI correctly resolved **Managed Agent**, then Anthropic immediately returned HTTP 400 because LocAI serialized `permission_policy: "always_allow"` instead of the provider's required permission-policy object shape.
9. The deterministic provider-wire suite had claimed this transport path was qualified because its mock accepted the malformed body without asserting the actual request contract.

This is not acceptable as an owner workflow and would be worse for a normal user who does not have a technical copilot sitting beside them.

The v6.7.7 doctrine is:

> **Make Hub capable of completing ordinary approved work autonomously across provider execution environments while preserving least-privilege authority, truthful spend/provenance, durable recovery, and exact provider-contract correctness. The Three.js canary is evidence of that capability, not the implementation target.**

The owner should be able to say:

> **Give me [deliverable].**

Then approve one understandable authority envelope and let Hub work.

Within that already-approved envelope, the system should retry transient execution provisioning, resume checkpoints, switch to an eligible replacement worker, verify outputs, and package results **without repeatedly interrupting the owner**.

The owner should be interrupted only when Hub genuinely needs **new authority**:

- more money than the approved ceiling;
- a new external/network destination outside approved policy;
- a new credential/account;
- a destructive or externally consequential action;
- materially different requested scope/deliverable;
- or another authority boundary that the owner did not already approve.

When that happens, Hub must enter a **stable holdpoint**, not look like a failed job. Completed work, checkpoints, receipts, and unaffected activity remain safe.

v6.7.7 also deliberately pulls forward a bounded but real **Accounts modernization** tranche because the same provider/account truth is increasingly required by Hub, spend telemetry, execution readiness, pricing freshness, and the future intelligence governor.

---

# 1. CLOUD-SOL OPERATING RULES — NON-NEGOTIABLE

## 1.1 Stable rooted cloud workspace

Work only from the owner-supplied archive in a durable rooted cloud tree, for example:

`/workspace/LocAI-studio-v6.7.7`

Do **not** work from:

- `/tmp`;
- disposable overlays;
- transient extraction directories;
- the owner's Mac;
- browser-local scratch state.

Before edits:

1. verify the source ZIP SHA-256 exactly matches `dbe9d93e0edb571e99593300d88ccbc3ec2ef26b1d214800f849e63d354d0cb3`;
2. verify `package.json` is `6.7.6`;
3. verify the package excludes `.git`, `node_modules`, `.locai`, env/secrets, and transient workspaces;
4. verify the embedded v6.7.6 qualification names candidate fingerprint `d6a77edf4b2ef65734a6e76484a2a26b0d4d41b0c15dffb7e47cfe438a1694b1` with `1,214` canonical source files;
5. initialize/restore git in the rooted workspace;
6. commit the untouched baseline;
7. copy this plan byte-exact into `docs/build-contract/`;
8. maintain a durable resume/checkpoint note with baseline identity, completed phase, current commit, exact blocker, and one explicit **NEXT ACTION**.

Checkpoint major phases. If a tool/session ceiling occurs, resume the existing tree. Never restart completed work because context was lost.

## 1.2 The RCA is already done

This plan intentionally contains source-grounded findings. Confirm the named source seams, then implement the bounded correction.

Do not burn the session on:

- a broad Hub archaeology expedition;
- a broad provider-doc research project;
- a generic Accounts redesign safari;
- a pricing rewrite;
- a Runtime-II rewrite;
- speculative governor work.

If current source materially contradicts a stated RCA, record the contradiction and adapt narrowly.

## 1.3 Zero paid/provider/browser validation by builder

Cloud-Sol makes **zero paid provider calls**.

Do not call live:

- OpenAI inference / Hosted Shell / Containers;
- Anthropic inference / Code Execution / Managed Agents;
- Gemini inference / Antigravity;
- xAI inference / management billing;
- Kimi / DeepSeek balance APIs;
- provider pricing/catalog endpoints;
- any paid external model/tool path.

Do not run browser/computer-use smoke or exploratory dev-server UI clicking.

Use:

- exact request-shape fixtures;
- mocked/captured provider errors;
- production-callsite tests;
- component mounts;
- deterministic state-machine tests;
- typecheck;
- production build;
- existing Test Bench / release qualification.

The owner performs the real provider/browser canaries.

## 1.4 Do not preserve a green lie

A provider-wire test that merely mocks `fetch()` and returns 200 without asserting the serialized request is **not evidence of provider-contract correctness**.

If an existing test protects wrong behavior, fix the test.

Examples from this release:

- Anthropic Managed Agent accepted an invalid local fixture but live Anthropic rejected it.
- A transport mock that does not inspect `permission_policy` is insufficient.
- A Hosted Shell test that drops the provider error body is insufficient.

Do not preserve a green suite at the cost of contract truth.

## 1.5 When the gate is green, stop touching shit

Use targeted tests during implementation. After final source edits, run the frozen final qualification sequence once as defined in §16.

Do not continue refactoring a green release because a nearby abstraction could be prettier.

---

# 2. PRESERVE THESE PROVEN v6.7.6 WINS

Do not reopen these without direct evidence from this scope:

- budget-derived Hub output shaping;
- mounted-file bodies excluded from upfront model-input reservation when not actually sent on provider wire;
- Known vs Unknown spend separation;
- owner-authorized general Unknown-spend path;
- execution-specific Unknown-cost approval;
- exact pricing authority / Unknown ≠ $0;
- Global Ledger actual settlement/provenance;
- Gemini 3.8 Flash Antigravity execution path;
- execution output retrieval + pinning before completion;
- durable checkpoint continuity;
- Standalone job file authority;
- Runtime-II existing host isolation and verification authority;
- current Project / Roundtable single-active-parent navigation;
- Interact prospective `+ New chat` behavior;
- xAI live balance using the saved additive management credential;
- DeepSeek live balance via existing inference credential;
- Kimi balance API path;
- unsupported provider balances shown honestly rather than manufactured as `$0`;
- Alibaba inference configuration as currently stored — **do not modify regional credentials in this release**.

The failed v6.7.6 owner canary proves:

- Gemini Antigravity is real and useful;
- the spend governor no longer blocked the ordinary Three.js task with the previous `$6.03` false reservation;
- Claude planning spend/receipt reconciliation had already matched the Anthropic console in owner smoke;
- the remaining blockers are provider-contract, recovery-authority, readiness/error-truth, and UX orchestration problems.

---

# 3. FROZEN LIVE-CANARY EVIDENCE / RCA

## 3.1 GPT Hosted Shell failure

Observed owner sequence:

- task: `Build artifact`;
- provider/model: GPT / `gpt-6.1-sol`;
- log reached: `Implementer: Hosted Shell: creating scoped environment for gpt-6.1-sol`;
- no files changed;
- no task spend recorded;
- scheduler paused as `transport; cost-aware replacement pending`;
- diagnostics exported no provider response body/status detail beyond the generic transport classification.

### Source defect

`src/utils/providerExecution.ts` currently creates the OpenAI container and then does effectively:

`if (!response.ok) throw new Error(\`Hosted Shell ${response.status}\`);`

The response body, provider error type/code/message, and request ID are discarded.

### Provider fact frozen 2026-10-04

OpenAI Hosted Shell containers have **no outbound network by default**. Network access requires:

1. an organization admin to configure the org-level allow list; and
2. request-level `network_policy` to select a subset of that org allow list.

A request fails if its request-level allowed domains contain domains outside the organization allow list.

The owner's failed canary requested only:

`registry.npmjs.org`

LocAI cannot currently prove whether the failure was this provider prerequisite or another provisioning failure because the response body was thrown away.

### Required correction

Preserve and surface the provider failure truth. Do **not** guess the cause in production.

## 3.2 Claude Managed Agent failure

Observed manual recovery:

- task resumed with `claude-sonnet-5-5`;
- environment resolution correctly selected **Managed Agent**;
- live Anthropic returned HTTP 400 before any task work;
- provider message: `Failed to parse request body: unexpected token "always_allow"`;
- zero output files produced.

### Source defect

`src/utils/providerExecution.ts` currently serializes per-tool configs like:

`permission_policy: 'always_allow'`

### Provider fact frozen 2026-10-04

Anthropic Managed Agents permission policy is a typed object. For example:

`permission_policy: { type: 'always_allow' }`

The policy may live on `default_config.permission_policy` or on individual tool configs, depending on intent.

For this Hub authority model, prefer the smallest faithful object shape. Do not broaden tool/network authority merely to make the request pass.

## 3.3 Recovery policy contradiction

The failed job persisted all of these simultaneously:

- `buildCrew.enabled: true`;
- `buildCrew.recoveryPolicy: 'cost-aware'`;
- `buildCrew.autoFailover: false`;
- legacy `failover: 'ask'`.

`effectiveFailover()` can return `cost-aware`, but the scheduler's post-run call to `tryAutoFailover()` is additionally gated by:

`buildCrewActive(..., 'autoFailover')`

Therefore visible `Cost-aware failover` does **not** actually imply automatic cost-aware recovery.

This is product-hostile and must be structurally removed, not explained with more copy.

## 3.4 First transport failure has zero automatic recovery allowance

Observed recovery log:

`Recovery ceiling reached for transport (0/0).`

The first execution-provisioning transport failure immediately becomes an owner interruption.

This violates the v6.7.7 authority-envelope goal.

## 3.5 Manual and automatic replacement do not share one authority

`HubBuildCrew.tsx` constructs the manual `Resume with…` candidate list by calling `eligibleReplacements(...)` without the actual Hub task.

The more complete automatic path can include the task and additional fitness/execution projection logic.

Result: the manual chooser can display candidates without the same task/environment/network/spend suitability proof.

The comment claiming the panel asks the **same authority** is false and must not survive unchanged.

## 3.6 Recovery-state diagnostics disagree with scheduler truth

When Hub intentionally paused for cost-aware recovery, `hubDiagnostics.ts` still emitted:

`stopped-with-runnable`

because it did not recognize a valid recovery/holdpoint state as an explanation.

A system may not simultaneously say:

- "I safely paused for recovery"; and
- "I inexplicably stopped while runnable."

## 3.7 Provider-wire qualification was too shallow

The Managed Agent live 400 proves deterministic qualification did not assert the actual serialized permission-policy contract.

Provider execution lanes need request-contract assertions, not just mock reachability.

---

# 4. RELEASE ARCHITECTURE — APPROVE & RUN = AUTHORITY ENVELOPE

## 4.1 Product contract

At approval, LocAI receives one durable owner authority envelope for the job.

Conceptually it includes:

- requested deliverable / accepted plan revision;
- job spend ceiling and role ceilings;
- selected crew + owner-permitted compatible replacements;
- execution-environment authority;
- network posture / approved destinations;
- allowed credentials/accounts;
- write authority;
- review policy;
- durable checkpoint / resume authority;
- Unknown-spend approvals where explicitly granted.

Inside that envelope, Hub may autonomously:

- retry a transient provider request;
- create a fresh equivalent sandbox/environment;
- resume from checkpoint;
- choose another functionally eligible worker;
- use the already-approved execution/network posture;
- run deterministic verification;
- retrieve/pin artifacts;
- package outputs;
- settle receipts/telemetry.

None of those ordinary recovery actions should create a new approval popup if they remain within the same envelope.

## 4.2 New authority creates a holdpoint, not a failure

If Hub needs authority not already granted, enter a first-class holdpoint such as:

- `waiting-authority`;
- `waiting-owner`;
- or another honest non-failure state.

Requirements:

- completed tasks remain settled;
- pinned outputs remain pinned;
- durable checkpoint remains available;
- unaffected independent workers may continue when safe;
- dependent work waits;
- no task is marked failed merely because owner authority is needed;
- UI states exactly what new authority is requested and why;
- no provider request proceeds beyond the missing authority boundary;
- resumption continues the same logical task/workspace.

Do not overload `blocked`, `failed`, or `stopped` for this state unless the semantics are genuinely failure.

## 4.3 Deterministic host remains authority

Future governor intelligence may improve routing/retry/replacement choices, but this release must work **without** a governor.

Deterministic host code decides whether an action is inside the approved authority envelope.

Do not make a frontier model the permission system.

---

# 5. WORKSTREAM A — EXACT PROVIDER EXECUTION CONTRACTS [RELEASE BLOCKER]

## A1. Repair Anthropic Managed Agent request shape

**Primary file:** `src/utils/providerExecution.ts`

Correct Managed Agent tool permission serialization.

Current invalid pattern:

`permission_policy: 'always_allow'`

Required provider-contract pattern:

`permission_policy: { type: 'always_allow' }`

or an equally faithful provider-supported placement under `default_config`, if the existing authority semantics are preserved.

Do not:

- broaden enabled tools;
- enable MCP;
- turn limited networking into unrestricted networking;
- substitute a different Anthropic execution product;
- change owner write authority.

### A1 acceptance

- exact serialized `/agents` request fixture asserts the nested permission-policy object shape;
- exact enabled tools remain `bash`, `read`, `write`, `edit`, `glob`, `grep` unless current provider contract requires a narrower equivalent;
- malformed string policy fixture fails the deterministic contract test;
- provider 400 response fixture preserves provider error type/message/request ID in diagnostics;
- no paid live Anthropic call.

## A2. Hosted Shell error truth

**Primary file:** `src/utils/providerExecution.ts`

Replace `Hosted Shell ${status}`-only failures with a reusable provider-execution error parser.

Capture, when available:

- HTTP status;
- provider error type/code;
- provider message;
- request ID / trace ID;
- endpoint/environment stage (`container-create`, `file-upload`, `responses`, `file-list`, `download`, etc.);
- retryability classification.

Preserve safe redaction. Never export credentials, request auth headers, file bodies in safe diagnostics, or provider secrets.

### A2 acceptance

A mocked OpenAI container-create failure such as:

- 400 invalid network policy;
- 401/403 credential/account authority;
- 429/rate limit;
- 5xx/transient provider failure;

must produce materially different classification/evidence where the provider response supports it.

Diagnostics must no longer reduce all of these to generic `transport`.

## A3. Provider execution readiness

Add a provider-neutral readiness result for execution environments, conceptually:

- ready;
- configuration-required;
- credential-required;
- unavailable;
- unknown/provider-not-introspectable.

Do not claim readiness LocAI cannot actually know.

For OpenAI Hosted Shell network allowlists:

- LocAI should explain that request-level domains must also be allowed at the OpenAI organization level;
- if provider APIs do not expose org allowlist introspection, show this as a truthful setup prerequisite rather than "verified";
- do not require the user to discover this after a paid Run attempt.

For Claude Managed Agent:

- preflight known local contract/schema requirements deterministically;
- surface provider/account readiness where current provider APIs/credentials expose it;
- otherwise keep readiness `Unknown — live provider authority not introspectable` rather than greenwashing.

For Gemini Antigravity:

- preserve the currently proven path;
- do not rewrite it merely for symmetry.

## A4. Execution-environment contract tests

Add a permanent provider-wire packet that asserts **actual outgoing request shape** for each current execution environment:

- OpenAI Hosted Shell container create + Responses shell reference;
- Anthropic Code Execution where still supported;
- Anthropic Managed Agent agent/environment/session request shapes;
- Gemini Antigravity interaction/environment shape;
- xAI execution scaffold only to the level the product currently claims.

These tests must inspect JSON fields and headers that matter to provider acceptance.

A mock returning 200 to arbitrary JSON is insufficient.

---

# 6. WORKSTREAM B — ONE RECOVERY AUTHORITY / COST-AWARE FAILOVER THAT ACTUALLY FAILS OVER [RELEASE BLOCKER]

## B1. Remove the double-switch contradiction

**Primary files:**

- `src/utils/hub.ts`
- `src/components/HubBuildCrew.tsx`
- migration/storage helpers for `BuildCrewSettings`

The visible setting:

`If a worker stops → Cost-aware failover`

must be sufficient to activate automatic cost-aware recovery.

Do not require the owner to also know about a separate `Auto failover` checkbox.

Target model:

- `ask` = wait at a safe holdpoint;
- `resume-same` = automatically retry/resume same compatible worker/environment inside authority;
- `cost-aware` = automatically select/resume the best eligible replacement inside authority.

The legacy `auto-same-or-cheaper` path may remain as migration compatibility but should not remain a second primary user-facing concept.

Migrate old jobs deterministically. Preserve historical settings in stored records where needed for replay/diagnostics, but normalize current UI behavior.

### B1 acceptance

A new job selecting `cost-aware` must cause automatic recovery without any additional boolean toggle.

## B2. Sane transport/provisioning retry policy

Do not treat first transport failure as `0/0` recovery exhausted.

Introduce an explicit policy for execution provisioning/transport failures.

Recommended bounded sequence inside existing authority:

1. classify failure;
2. for transient/retryable transport/provisioning failure, retry once with a fresh environment/session where provider semantics permit;
3. if still failed and policy is cost-aware, evaluate compatible replacement candidates;
4. continue from durable checkpoint;
5. only enter owner holdpoint if no eligible recovery exists within authority.

Do not automatically retry:

- deterministic invalid request/configuration errors that local code should fix;
- credential/account-denied errors that need owner/provider setup;
- destructive/external-action denial;
- known hard budget violation.

Do not retry forever.

## B3. One canonical replacement evaluator

Create one canonical replacement authority used by:

- automatic cost-aware failover;
- manual `Resume with…`;
- planner/approval replacement previews;
- post-plan Worker Inspector recovery options;
- actual dispatch/resume.

Conceptual signature:

`evaluateReplacement(job, task, interruptedAttempt, candidate, authorityEnvelope)`

It must evaluate at least:

- provider connected/credential-ready;
- exact model production-selectable;
- task modalities;
- task-required tools/capabilities;
- write authority;
- execution-environment functional requirements;
- network/containment requirements;
- contained-source/offline guarantees;
- provider environment eligibility;
- task-specific spend reservation;
- remaining job wallet;
- Unknown-spend authority;
- workspace continuity/resumability;
- any provider/account readiness known to LocAI.

Do not use literal provider tool names as the only execution equivalence test.

Do not treat optional allowed tools as hard requirements unless the task actually requires them.

## B4. Manual Resume With becomes an evidence surface

`Resume with…` should show:

- eligible candidates first;
- expected/known reservation or Unknown-approved subtotal;
- resolved execution environment;
- reason candidate is suitable;
- blocked candidates only when useful, with explicit reason.

It must not present a broad catalog as though every model were valid.

Manual resume must re-run the same evaluator immediately before dispatch.

No UI path may bypass task/network/environment/spend eligibility simply because the owner clicked manually.

## B5. Recovery evidence

Record:

- failure class;
- retry decision;
- retry count;
- replacement candidates evaluated;
- candidate rejection reasons;
- selected replacement;
- environment resolution;
- reservation math;
- authority-envelope confirmation;
- checkpoint reused;
- provider request ID when available.

This belongs in diagnostics/ledger evidence without exposing credentials or file bodies.

---

# 7. WORKSTREAM C — FIRST-CLASS RECOVERY / HOLDPOINT LIFECYCLE

## C1. Stop calling safe pauses failures

Update Hub job/task state semantics so a job awaiting recovery or new authority is visibly stable.

Examples of honest labels:

- `Recovering`;
- `Paused safely`;
- `Waiting for authority`;
- `Waiting for owner`.

The exact type names may fit existing architecture, but UI semantics must distinguish:

- failed work;
- blocked work;
- recoverable interruption;
- owner-authority holdpoint;
- review wait;
- user cancel/stop.

## C2. Fix State Check / diagnostics

**Primary file:** `src/utils/hubDiagnostics.ts`

`stopped-with-runnable` must recognize legitimate recovery/authority holdpoints.

Do not suppress real deadlocks. Instead, include explicit recovery/holdpoint evidence in the "explained" state.

Regression:

- task stopped due transport;
- durable checkpoint retained;
- recovery state active;
- runnable task exists;
- diagnostics should report stable recovery, **not** invariant failure.

## C3. Reopen historical failure truth

When reopening a job whose most relevant historical state is rejected/blocked/failed/recovery interruption:

- make that history immediately visible;
- default right-side job subview to **Timeline** when historical failure/recovery context is more useful than WBS;
- or provide equally obvious persistent state affordance if a better current pattern exists.

Do not make owners click around to discover a previously failed run.

## C4. Draft progress-strip navigation

Current v6.7.6 stage-strip `Draft` behavior no longer returns the owner to meaningful retained draft/setup inspection after execution.

Correct semantics:

- stage strip is navigation/history;
- clicking Draft opens retained setup/draft information;
- it does **not** silently mutate lifecycle or erase run history;
- `Revise setup` remains the explicit state-changing action when the owner wants to modify the approved job.

Progress stages should never feel like dead buttons.

---

# 8. WORKSTREAM D — MISSION CONTROL UI CLEANUP / NO MORE SHUFFLED BUTTON BANDS

## D1. Revise controls belong to the primary action cluster

Current v6.7.6 technically moved `Revise setup` / `Revise plan` but placed them in a large low-value horizontal row with detached explanatory copy.

Required composition:

Top-right action cluster conceptually:

`Diagnostics · Archive · Revise setup · Revise plan · [Approve & run]`

- `Approve & run` remains visually dominant;
- Revise actions are compact secondary/ghost actions;
- no dedicated full-width revision row;
- Goal/DAG begins promptly below the toolbar.

## D2. Approval/spend explanation becomes compact metadata

Replace the orphaned paragraph/strip with a concise status line near the plan estimate, e.g. conceptually:

`3 tasks · est $0.52 · $2 ceiling · Unknown execution approved ⓘ`

The info affordance may explain:

- known hard ceilings still apply;
- approved Unknown execution exposure remains unknown;
- provider runtime limits may be best effort;
- receipts/telemetry remain on.

Do not create another bordered card just to hold explanatory copy.

## D3. Draft 2×2 becomes independent columns

v6.7.6 uses a grid whose top-row height causes expanded Run Setup/Execution to push **Build From Plan** down on the left.

Required structure:

Left independent vertical stack:

1. Sources & Context
2. Build From Plan

Right independent vertical stack:

1. Run Setup
2. Resilience / Build Crew

At rest it should still visually read as a clean 2×2 composition.

Expanding Run Setup must push only Resilience below it, not Build From Plan.

Responsive narrow layout may collapse to one column.

## D4. Team-stage execution-environment hint

Plan-stage v6.7.6 now correctly shows:

- Claude → Code Execution / Managed Agent;
- GPT → Hosted Shell;
- Gemini → Antigravity.

Preserve that.

Add a subtle Team-stage indicator of eligible execution environments so GPT's ordinary `Shell` tool chip does not imply only GPT has a sandbox.

Do not add a second wall of toggles.

The detailed resolved/recommended environment remains in Plan/Worker Inspector.

---

# 9. WORKSTREAM E — NETWORK / SECURITY AUTHORITY WITHOUT NERFING THE SANDBOX

## E1. Keep spend allowance separate from network posture

The current `Lean / Balanced / Roomy` presets originated as **cost/resource controls**. Preserve that useful dimension.

Do not silently redefine `Balanced` to mean "offline".

Architect the UI/data so resource allowance and network authority are separate concepts.

Conceptually:

- resource/spend allowance: Lean / Balanced / Roomy / Custom;
- network posture: Contained / approved destinations / broad network if ever explicitly allowed.

Exact labels may follow current product language, but do not bundle security posture invisibly into a cost preset.

## E2. Least privilege remains default

Do not solve provisioning by giving every provider sandbox unrestricted internet.

Preserve:

- no-network contained mode;
- explicit approved-domain mode where the provider supports it;
- honest Unknown/not-enforceable states where provider semantics differ;
- network provenance in receipts/diagnostics where available.

## E3. User should not need DNS trivia

The current Custom UI requiring a user to manually know and type `registry.npmjs.org` is an advanced escape hatch, not acceptable normal-user dependency UX.

For v6.7.7:

- improve copy/readiness so a normal user understands when network access is required;
- preserve raw domain entry as advanced control;
- planner/Lead may recommend dependency access needs;
- do not implement the entire future dependency broker unless a minimal shared substrate naturally falls out of this work.

Explicit future target remains **Controlled Dependency Access**:

- task declares package/dependency intent;
- LocAI brokers approved package retrieval;
- provenance records exact package/version/source/integrity;
- sandbox can remain network-isolated where possible.

This is a high-priority roadmap target, not an excuse to explode this release.

---

# 10. WORKSTREAM F — PROJECTS / ROUNDTABLE COMPOSER REGRESSIONS

## F1. LocAI Source belongs on the existing composer option row

Current v6.7.6 renders the new quick LocAI Source handler as an additional row on Projects/Roundtable.

Required:

- move `LocAI Source · Off / Auto / Armed` into the same existing composer control row as the other context options;
- Projects: align with `This turn / Recent / Everything` and related composer controls;
- Roundtable: align with the existing continuation/context controls;
- match Interact's already-accepted composition;
- no new container/row merely for LocAI Source;
- preserve advanced Source settings/evidence in Files.

**Primary component:** `src/components/LocaiSourceControl.tsx` plus Project/Roundtable composer callsites.

Do not change source authority semantics.

## F2. Roundtable transcript must not disappear behind composer

Owner smoke shows the central Roundtable chat pane now scrolls beneath/behind the composer.

Roundtable already measures composer height with a `ResizeObserver`/composer-height authority. Preserve that architecture.

Required:

- final message/content must always be scrollable fully above the composer;
- max-height/expanded composer must still reserve correct transcript clearance;
- moving LocAI Source into the existing row may reduce height but must not be treated as the only fix;
- no fixed magic bottom offset that becomes stale on wrapping/responsive layouts.

Add a mounted regression that exercises a tall composer and proves bottom content remains reachable.

---

# 11. WORKSTREAM G — ACCOUNTS MODERNIZATION: ONE GLOBAL BOARD + PROVIDER-SPECIFIC OPERATOR BOARDS

This is intentional release scope, not opportunistic cleanup.

Current Accounts has two design species:

1. older xAI/OpenAI/Gemini/Anthropic/Kimi pages using flexible `WidgetBoard` layouts, but with duplicated global widgets and stale clutter;
2. newer DeepSeek/Z.ai/Alibaba `ProviderAccountPage` layouts with better connection/model diagnostics but without the older board composition.

The target is **one layout grammar, not identical provider pages**.

## G1. Global vs provider-specific authority

A widget belongs at top-level `Accounts → Connections` when it describes LocAI/global application state rather than a single provider account.

A widget stays on a provider page when it describes that provider/account/credential/runtime.

Do not move seven copies of a global widget into Connections. Move **one shared instance**.

## G2. Global Connections board

Below/alongside the existing provider connection cards, add one global WidgetBoard containing one instance each of the applicable global/operator widgets:

- Global provider spend summary;
- Repository;
- Core System Prompts;
- Memory;
- Memory Self-Test;
- Semantic Search;
- app-level Diagnostics;
- Local Inference / Ollama;
- Archive Maintenance;
- Model Sweep.

Use existing production components/stores. Do not duplicate state.

The provider connection cards remain the place for connecting/disconnecting inference credentials.

## G3. Provider Account board grammar

Provider pages use a shared visual grammar where supported:

1. **Connection & readiness**
2. **Balance / Billing**
3. **Provider spend**
4. **Models / Capabilities / Pricing**
5. **Connection Diagnostics**
6. **API Console**
7. **Activity / Request Trace**
8. provider-specific operator widgets

Not every provider must render every item.

Unknown/unavailable remains honest.

## G4. Migrate DeepSeek / Z.ai / Alibaba onto WidgetBoard

`src/pages/ProviderAccount.tsx` currently uses a fixed page layout.

Migrate those provider pages to the same movable/resizable WidgetBoard system used by the older providers while preserving their useful newer information:

- connection status;
- credential/config readiness;
- exact roster/model state;
- pricing state;
- Diagnostics;
- Alibaba region/workspace/endpoint resolution.

Do not flatten Alibaba regional truth into a generic global provider card.

## G5. Provider-specific matrix

### xAI — keep provider-specific

Keep:

- Team Management / management credential status;
- ACL/key management capability already present;
- authoritative xAI prepaid balance;
- monthly/postpaid billing information where supported;
- provider spend;
- xAI provider models/pricing truth;
- xAI API Console;
- xAI request/work trace;
- provider connection/readiness.

Move global widgets to Connections.

Consolidate/remove:

- duplicate/legacy balance presentations;
- provider-local backup/history controls superseded by global Archive/Backup authority;
- standalone Console-link cards when a compact contextual link/action suffices;
- Imagine Wire Lab if still present and obsolete;
- Notes-by-tab from provider account boards.

### OpenAI — keep provider-specific

Keep:

- connection/readiness;
- provider spend;
- Tokenizer;
- OpenAI API Console;
- provider request/work trace;
- models/capabilities/pricing truth;
- Hosted Shell/execution readiness when supportable;
- balance state as honest `console-only/not exposed` rather than fake money.

Move global widgets to Connections.

Move inference-key editing/connection management to central Connections if still duplicated locally.

### Gemini — keep provider-specific

Keep:

- connection/readiness;
- provider spend;
- models/capabilities/pricing;
- Gemini API Console;
- request/work trace;
- Antigravity/execution readiness where appropriate;
- honest balance-unavailable state.

Move global widgets to Connections.

Remove standalone provider Notes widget; provider-specific explanatory notes belong with the relevant widget/help.

### Anthropic — keep provider-specific

Keep:

- connection/readiness;
- provider spend;
- current Models & Pricing;
- Anthropic API Console;
- request/work trace;
- Code Execution / Managed Agent readiness;
- billing/subscription guidance that is actually Anthropic-specific;
- honest balance-unavailable state.

Move global widgets to Connections.

### Kimi — keep provider-specific

Keep:

- connection/readiness;
- authoritative live Kimi balance;
- provider spend;
- models/capabilities/pricing;
- API Console;
- request/work trace.

Consolidate current balance duplication into **one** normalized balance surface + one refresh authority.

Move global widgets to Connections.

### DeepSeek — keep provider-specific

Keep:

- connection/readiness;
- authoritative live balance;
- provider spend;
- Connection Diagnostics;
- models/capabilities/pricing;
- provider-aware API Console where supported;
- request/work trace.

Move into WidgetBoard grammar.

### Z.ai — keep provider-specific

Keep:

- connection/readiness;
- provider spend;
- Connection Diagnostics;
- models/capabilities/pricing;
- provider-aware API Console where supported;
- request/work trace;
- honest balance-unavailable state.

Move into WidgetBoard grammar.

### Alibaba — keep provider-specific

Keep prominently:

- connection/readiness;
- **Region / Workspace / Endpoint resolution**;
- provider spend;
- Connection Diagnostics;
- models/capabilities/pricing + regional availability;
- provider-aware API Console where supported;
- request/work trace.

**Do not add Alibaba balance in this release.**

**Do not alter the owner's current Tokyo/Japan inference credential/workspace configuration.**

Broader Alibaba regional-profile modernization remains the next focused Accounts/Provider Ops follow-up so Qwen can be safely restored to normal use.

## G6. Remove duplicate widget definitions

Current source contains duplicate `system-prompts` widget IDs/instances on multiple older provider pages.

When moving Core System Prompts global:

- create/use one global instance;
- delete provider duplicates;
- ensure WidgetBoard stored-layout reconciliation handles removed IDs gracefully;
- do not clone the same global widget multiple times on Connections.

## G7. Preserve board personalization

WidgetBoard layouts are user-configurable and persisted.

Account modernization must:

- reconcile saved layouts safely when provider widgets disappear/move;
- not crash on stale widget IDs;
- not duplicate widgets because historical layouts contain repeated IDs;
- preserve user-arranged provider-specific widgets when they still exist;
- use sensible defaults for newly introduced provider widgets.

---

# 12. WORKSTREAM H — API CONSOLE, MODEL SWEEP, PRICING FRESHNESS

## H1. API Console stays provider-specific

Do not remove API Console as "redundant with Model Sweep."

They answer different questions:

- **Model Sweep:** cross-provider discovery/lifecycle/qualification truth;
- **API Console:** direct provider/account operator query;
- **Models / Capabilities / Pricing:** LocAI's curated support/availability/pricing truth for that provider.

Keep API Console on provider pages.

## H2. Make API Console provider-aware

`src/components/ApiConsole.tsx` currently carries xAI-shaped presets such as language-model/image-generation pricing endpoints even when reused for Gemini/Anthropic/Kimi.

Refactor preset definitions into provider-aware configuration.

Requirements:

- only show endpoints meaningful/safe for the selected provider;
- preserve read-only behavior by default;
- do not invent provider endpoints;
- free/manual path remains available only inside the allowed proxy/host safety contract;
- provider console should not silently become an arbitrary SSRF surface.

## H3. Model Sweep becomes global

Move one Model Sweep instance to the Connections/global board.

Preserve its canonical model-discovery lifecycle from v6.7:

- provider availability ≠ LocAI qualification/support;
- newly discovered IDs remain New/Unqualified;
- provider lookup failure remains visible;
- no second model registry.

Do not move one copy per provider into Connections.

## H4. Provider API pricing can refresh Published Pricing

Where a provider exposes authoritative price metadata through the API/account tool already available to LocAI, use that provider response as an eligible **pricing-source authority**.

Do not assume every provider supports this.

Required pricing record metadata:

- provider;
- exact model/product ID;
- price dimensions/units;
- source authority (`provider API`, `provider docs`, owner-verified console, etc.);
- source endpoint or safe descriptor where appropriate;
- fetched/verified timestamp;
- effective date if supplied;
- whether price is exact, promotional, regional, tiered, or Unknown;
- regional/account scope where relevant.

Update **Global Ledger → Published Pricing** to show the freshness/source date produced by that authority.

If an exact provider API returns fresh authoritative pricing, the Published Pricing view should reflect it after refresh.

If a provider does not expose pricing via API:

- preserve documented/manual source;
- preserve its freshness marker;
- do not synthesize prices from neighboring models;
- do not display `$0` for Unknown.

## H5. Pricing discovery does not confer model support

A provider API returning:

- model availability;
- capability metadata;
- pricing;

still does **not** automatically qualify that model for LocAI production surfaces.

Keep:

`provider availability/pricing evidence`

separate from:

`LocAI supported/qualified model contract`.

This separation is mandatory.

---

# 13. WORKSTREAM I — BALANCE / CREDENTIAL SAFETY CLEANUP

## I1. One balance presentation per provider

Remove duplicate xAI/Kimi balance presentations and duplicate refresh affordances.

Keep one normalized authoritative presentation containing, where available:

- amount;
- currency;
- provider/source;
- fetched timestamp;
- stale/error state;
- refresh action.

Provider balance remains distinct from:

- LocAI Global Ledger spend;
- provider-reported usage cost;
- predicted job spend;
- hard job ceiling.

## I2. Credential authority is additive

Management/admin/billing credentials are **additive**.

Never:

- overwrite the inference credential;
- rotate an existing inference key;
- silently substitute an admin key for inference;
- change model ACLs;
- mutate provider permissions as a side effect of balance/pricing retrieval.

xAI should continue reusing the owner's already-saved management key.

DeepSeek/Kimi balance retrieval continues using the existing inference credential where the provider contract allows it.

Unsupported providers remain honest.

## I3. Alibaba remains protected

No Alibaba balance work.

No key replacement.

No region migration.

No workspace-ID rewrite.

The Accounts redesign may render existing Alibaba region/workspace/endpoint truth more clearly, but functional regional reconnection is deferred.

---

# 14. EXPLICIT NON-GOALS / DEFERRED

Do not add these to v6.7.7 unless owner explicitly issues an addendum:

- radial/fan/context-action experimental interaction system;
- TAI global composer;
- v6.9 Jarvisification;
- intelligence governor integration;
- Decisions API integration;
- Laya/Verdict/Jev audition;
- Seed Lab → Decision Lab conversion;
- About Me;
- About TAI / How LocAI Works;
- slash routing;
- full Controlled Dependency Access broker;
- arbitrary broad network by default;
- Alibaba regional profile reconnect;
- Alibaba live billing balance;
- Forge/unComfy retirement;
- new general Runtime-II architecture;
- broad Gallery/Compare redesign;
- Self-Build implementation itself;
- paid provider canaries by Cloud-Sol.

Self-Build remains behind the v6.7.7 owner canary gate.

---

# 15. IMPLEMENTATION PHASES / CHECKPOINTS

Cloud-Sol should work in these bounded phases and checkpoint after each meaningful phase.

## Phase A — Provider wire truth

Implement:

- Managed Agent permission policy request shape;
- provider error parsing;
- Hosted Shell error evidence;
- exact execution-contract fixtures;
- readiness substrate.

Run only targeted tests.

Checkpoint.

## Phase B — Authority envelope + recovery model

Implement:

- cost-aware setting activates automatic failover directly;
- migration from legacy autoFailover/failover split;
- sane transport retry policy;
- one replacement evaluator;
- auto/manual parity;
- stable recovery/new-authority holdpoint semantics;
- diagnostics recovery awareness.

Run targeted recovery/state tests.

Checkpoint.

## Phase C — Mission Control composition

Implement:

- revision action cluster;
- compact approval metadata;
- independent Draft columns;
- historical Timeline default;
- Draft progress navigation;
- Team-stage environment hint.

Use mounted component tests. No browser smoke.

Checkpoint.

## Phase D — Project/Roundtable composer regressions

Implement:

- Source control same-row composition;
- Roundtable composer clearance.

Run relevant surface parity/layout tests.

Checkpoint.

## Phase E — Accounts global/provider board modernization

Implement:

- one global Connections WidgetBoard;
- migrate global widgets once;
- provider boards harmonized;
- ProviderAccount pages moved to WidgetBoard;
- duplicate widget cleanup;
- balance consolidation;
- credential safety preservation.

Checkpoint.

## Phase F — API Console / pricing freshness

Implement:

- provider-aware console presets;
- global Model Sweep;
- provider API price-source adapter/substrate;
- Published Pricing freshness/source updates;
- exact-unknown safeguards.

Do not perform live refresh.

Checkpoint.

## Phase G — Docs / qualification / package

Only after all targeted tests are green:

- update version/docs;
- run final deterministic qualification sequence;
- promote exact final source candidate;
- package exact promoted tree;
- fingerprint comparison;
- clean delivery ZIP.

After final promotion, do not edit source.

---

# 16. DETERMINISTIC QUALIFICATION

## 16.1 Required permanent regression coverage

Add or strengthen deterministic tests for all of the following.

### Provider execution contracts

- Anthropic Managed Agent `permission_policy` object shape;
- malformed string fixture rejected by the contract assertion;
- Managed Agent environment/session request shape;
- OpenAI container `network_policy` serialization;
- Hosted Shell provider error body/status/request ID preservation;
- transient vs invalid-config classification;
- Gemini Antigravity retained contract;
- no credential leakage in diagnostics.

### Recovery / authority

- selecting Cost-aware automatically activates cost-aware recovery;
- no second hidden Auto Failover switch required;
- transient transport gets bounded retry opportunity rather than `(0/0)`;
- invalid configuration does not retry blindly;
- auto and manual replacement use the same task-aware evaluator;
- optional tools do not become hard failover requirements;
- containment/network requirements do become hard requirements;
- spend reservation recalculated per candidate;
- holdpoint preserves checkpoint and is not marked failed;
- State Check does not emit stopped-with-runnable during legitimate recovery;
- owner authority escalation does not lose settled work.

### Mission Control UI

- revision actions mounted in compact primary action region;
- no standalone revision band;
- independent left/right Draft columns;
- right accordion expansion does not reposition left lower panel;
- failed/rejected historical job defaults to Timeline or equivalent visible-history state;
- Draft stage navigation remains reachable;
- Team card exposes eligible execution-environment hint;
- Plan still exposes resolved environments.

### Projects / Roundtable

- exactly one LocAI Source quick control per surface;
- Source control appears in existing composer option row;
- advanced source controls remain in Files;
- Roundtable tall-composer transcript bottom remains reachable;
- no fixed magic offset dependence.

### Accounts

- each global widget exists exactly once on Connections;
- provider pages no longer include global Memory/Core Prompt/etc. duplicates;
- duplicate `system-prompts` IDs eliminated;
- stale WidgetBoard layouts reconcile without duplication/crash;
- DeepSeek/Z.ai/Alibaba use WidgetBoard grammar;
- xAI/Kimi show one balance presentation;
- unsupported balance is never `$0`;
- xAI management credential remains distinct from inference credential;
- Alibaba connection data remains unchanged;
- provider-specific API Console remains present.

### Pricing

- provider API price record carries source + freshness;
- Published Pricing renders that freshness date;
- exact unknown model ID remains Unknown;
- provider price discovery does not mark an unqualified model supported;
- region/account scoped price never silently becomes global.

## 16.2 Final qualification sequence

After the **final production-source edits** are complete:

1. restore/install dependencies only if needed, using existing project-safe process;
2. run targeted suites required by each phase during implementation;
3. run `npx tsc -b --pretty false` once on final tree;
4. run full `npm test` once on final tree;
5. run `npm run build` once on final tree unless the release Bench produces the exact final `dist`;
6. run the Full Release Bench once using the current canonical `--promote` flow and this plan as build authority;
7. if Bench fails, do not package; fix the exact named issue, rerun affected targeted tests, then rerun the required final qualification after production-source change;
8. if Bench passes, stop editing source.

If only a stale test expectation changes after a complete final source qualification, report lineage honestly. Do not pretend the first run was green.

No provider/browser paid smoke belongs in deterministic qualification.

---

# 17. DOCUMENTATION / RELEASE OUTPUTS

Update/create at minimum:

- `BUILD_STATE.md`;
- `docs/V6_7_7_CHANGELOG.md`;
- `docs/V6_7_7_OWNER_SMOKE.md`;
- `docs/qualification/v6.7.7-qualification.json`;
- `docs/qualification/v6.7.7-qualification.md`;
- current roadmap/status docs that explicitly claim now-fixed/now-deferred behavior;
- this build plan copied to `docs/build-contract/`.

Owner smoke doc must not instruct the owner to micromanage the job through a chain of approval popups.

The intended owner flow should be simple enough to validate the product principle:

1. describe deliverable;
2. select/accept crew + ceiling/authority;
3. approve once;
4. Hub autonomously completes/retries/fails over inside authority;
5. owner reviews finished result or a genuine new-authority holdpoint.

---

# 18. FINAL PACKAGING

Only after a genuine promoted deterministic PASS:

1. set app/package version to `6.7.7`;
2. ensure exact final `dist/` belongs to the promoted tree;
3. create `LocAI-studio_v6_7_7.zip`;
4. inner folder must be `LocAI-studio_v6.7.7/`;
5. exclude `.git`, `node_modules`, `.locai`, caches, temp workspaces, secrets/env files, test output junk;
6. include required docs/qualification evidence;
7. calculate packaged canonical source fingerprint using the same shared candidate-source authority as Bench;
8. verify promoted candidate fingerprint == packaged candidate fingerprint;
9. report explicit MATCH;
10. report ZIP SHA-256, canonical file count, qualification run ID, and exact owner-smoke status.

Do not package a tree modified after promotion.

---

# 19. OWNER RELEASE GATE — THREE.JS IS EVIDENCE, NOT THE PRODUCT

Cloud-Sol must **not** run this paid test.

After delivery, the owner will rerun a normal user-style Hub request equivalent to:

> Build a self-contained interactive Three.js visualization as a finished web artifact. Use an execution environment to implement it. The finished Runtime-II artifact must have no CDN/network dependency at runtime. Include persistent interactive state and at least one meaningful control. Verify it, return the finished artifact, and preserve execution/cost/tool receipts. Use Three.js and bundle/vendor everything required into the returned artifact.

The release gate is not merely "a file appeared."

The owner should be able to approve the job once and observe:

- sensible DAG;
- correct provider execution environment resolution;
- provider request acceptance;
- controlled build/network authority;
- dependency handling under approved policy;
- autonomous transient recovery;
- cost-aware replacement when needed;
- checkpoint continuity;
- finished artifact return;
- deterministic verification;
- Runtime-II execution;
- persistent state/control;
- truthful receipts/ledger;
- package download;
- no repeated popup-approval babysitting inside already-granted authority.

If a new authority really is needed, the job must present a stable, reassuring holdpoint rather than a failed state.

Only after this passes does the owner attempt the serious **LocAI Self-Build / Behold** benchmark.

Self-Build remains **UNEARNED** until that live owner proof succeeds.

---

# 20. ACCEPTANCE CHECKLIST — CLOUD-SOL MUST REPORT EACH ITEM

## Hub/provider execution

- [ ] Claude Managed Agent request contract fixed and exact-shape tested.
- [ ] Hosted Shell provider error body/status/request ID preserved.
- [ ] Provider execution readiness truth added without false claims.
- [ ] Gemini Antigravity retained and deterministic contract preserved.
- [ ] No paid provider validation performed by builder.

## Recovery/autonomy

- [ ] Cost-aware policy actually activates automatic cost-aware failover by itself.
- [ ] Legacy redundant Auto Failover UX removed/normalized.
- [ ] Transient transport has bounded autonomous retry.
- [ ] Invalid-config/provider-setup failure does not spin/retry blindly.
- [ ] One task-aware replacement evaluator powers auto + manual + dispatch.
- [ ] Manual Resume With cannot bypass eligibility.
- [ ] Holdpoint is distinct from failure/block where authority is merely pending.
- [ ] State diagnostics understand recovery/holdpoint.

## Mission Control

- [ ] Revise controls compactly colocated with approval action cluster.
- [ ] Orphan revision row removed.
- [ ] Approval/spend explanation compacted.
- [ ] Draft uses independent left/right stacks.
- [ ] Historical failure visibility improved.
- [ ] Draft progress navigation useful again.
- [ ] Team-stage environment hint added without UI clutter.

## Projects/Roundtable

- [ ] LocAI Source quick control sits in existing composer option row.
- [ ] Roundtable transcript never hides under composer.
- [ ] advanced Source authority remains in Files.

## Accounts modernization

- [ ] one global Connections WidgetBoard exists;
- [ ] global widgets moved once, not duplicated;
- [ ] old provider pages stripped of global duplicate widgets;
- [ ] DeepSeek/Z.ai/Alibaba harmonized onto WidgetBoard;
- [ ] provider-specific widgets preserved according to §11;
- [ ] duplicate system-prompt widget IDs removed;
- [ ] stale saved widget layouts reconcile safely;
- [ ] one balance presentation per provider;
- [ ] API Console remains provider-specific and provider-aware;
- [ ] Model Sweep is global, still canonical lifecycle authority;
- [ ] Alibaba credential/region behavior unchanged.

## Pricing

- [ ] provider API pricing can update canonical pricing authority only where supported;
- [ ] Published Pricing shows source/freshness date;
- [ ] exact Unknown remains Unknown;
- [ ] API pricing evidence does not confer model qualification.

## Qualification/package

- [ ] targeted permanent regressions pass;
- [ ] final typecheck passes;
- [ ] final full test suite passes;
- [ ] production build passes;
- [ ] Full Release Bench promoted exact final source tree;
- [ ] package fingerprint matches promoted candidate;
- [ ] package is clean;
- [ ] owner paid/browser canaries remain explicitly pending.

---

# 21. STOP CONDITIONS

Stop and report rather than improvising if:

- the v6.7.6 baseline SHA/version/candidate identity does not match this plan;
- the provider's current documented request schema materially contradicts the frozen facts above;
- fixing Managed Agent would require broad credential/permission escalation;
- OpenAI Hosted Shell readiness cannot be represented honestly without unavailable provider state;
- Accounts modernization would require changing existing Alibaba credentials/region;
- canonical pricing architecture cannot accept provider-API provenance without creating a second price authority;
- a requested UI change would require broad redesign outside the named surfaces;
- deterministic tests reveal a production regression outside this scope that cannot be repaired surgically.

Do not silently widen authority.

Do not weaken security to make a smoke pass.

Do not remove telemetry or receipts to avoid spend friction.

Do not claim a live provider capability is proven until the owner proves it.

---

# 22. FINAL RELEASE DOCTRINE

v6.7.7 succeeds if it makes Hub feel materially closer to the product it was intended to be:

> **The owner states the deliverable and grants a bounded authority envelope once. Hub does the orchestration work.**

That means provider contract truth, autonomous bounded recovery, stable holdpoints, exact spend/provenance, and a UI that explains state without forcing the owner to operate the scheduler manually.

The corrective is **not** permission to optimize for one Three.js script.

The Three.js owner smoke is simply the first live proof that:

- Gemini can design in Antigravity;
- GPT/Claude execution environments can actually provision;
- recovery can cross providers without losing work;
- controlled authority remains intact;
- Runtime II can receive and run the finished artifact;
- the owner does not have to beat the system into submission.

If that proof passes, proceed to Behold.

If it does not, preserve the exact receipts/diagnostics and fix the **general seam that failed**, not the benchmark name.
