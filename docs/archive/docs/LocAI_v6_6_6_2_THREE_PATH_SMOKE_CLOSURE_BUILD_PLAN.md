# LocAI v6.6.6.2 — THREE-PATH SMOKE CLOSURE BUILD PLAN
## Tablature · Self-Build · Self-Heal

**Target version:** `v6.6.6.2`  
**Baseline:** the exact final `LocAI-studio_v6.6.6.1.zip` supplied by the owner for this planning pass  
**Release type:** tightly scoped Hub reliability / workflow-completion patch  
**Product objective:** the owner can independently run three real workflows without workarounds or ambiguous UI:

1. **Tablature Smoke**
2. **Self Build Smoke**
3. **Self Heal Smoke**

This is not a roadmap expansion release.

The three paths already have substantial substrate in source. v6.6.6.2 exists to make the OWNER-FACING production paths truthful, coherent, and usable end to end.

The build is complete only when the deterministic release gates are green and the exact shipped ZIP is ready for the owner to run all three smokes.

---

# 0. HARD RULES

## 0.1 Build from the supplied v6.6.6.1 baseline

Do not start from an older checkpoint.

At the beginning of implementation:

- copy the supplied v6.6.6.1 tree into the normal isolated build workspace;
- record its normalized candidate fingerprint and file count in `BUILD_STATE.md`;
- record this exact plan SHA after the machine appendix is frozen;
- bump all real version authorities to `6.6.6.2`.

Do not mutate the owner's running checkout.

## 0.2 No provider or browser smoke testing by the builder

Engineering validation is:

- deterministic fixtures;
- production-path source tests;
- TypeScript typecheck;
- production build;
- final Full Release Test Bench;
- exact package/fingerprint verification.

Do **not**:

- spend provider money;
- launch the owner's browser;
- run the owner's local LocAI UI;
- perform exploratory visual smokes;
- manufacture fake provider evidence and call it a live pass.

The owner runs the three release-defining smokes after delivery.

## 0.3 Do not touch the Hub attention/bouncing notification behavior

The owner explicitly says the blocked-task attention indicator took too long to get right.

Preserve it.

This release may change:

- why a task is blocked;
- the lifecycle state shown around it;
- the available job-level actions;

but it must not redesign, suppress, or replace the existing attention/bouncing notification machinery.

## 0.4 No broad historical test archaeology

Run:

- the retained active v6.6.6.1 release suites that protect the changed substrate;
- the new v6.6.6.2 targeted suites;
- typecheck;
- production build;
- one final Full Release qualification.

Do not re-green retired grep contracts merely because an old script expects stale architecture.

## 0.5 No broad product work

Explicitly out of scope:

- Gemini creative modernization;
- Artifact Runtime II / chess / Three.js;
- Alibaba/Qwen/Wan expansion or regional-account modernization;
- Provider balance APIs / Accounts modernization;
- Projects navigation redesign;
- Jev;
- broad creative-provider parity work;
- broad Test Bench redesign;
- ZIP intake redesign beyond preserving the already-working intake path;
- new provider integrations.

The Gemini modernization plan comes **after** this release.

---

# 1. PRODUCT VOCABULARY — STOP MUDDLING THE TWO LOOPS

v6.6.6.2 makes the following product distinction explicit in UI copy, presets, docs, and tests.

## 1.1 LocAI Self-Building

Self-Building means:

> Take a repository plus an externally authored Build Plan and execute that release/build plan against a contained copy.

Canonical LocAI flow:

    LocAI (This Repo)
    → registered root `self`
    → contained staged copy
    → Prepared Repository/index
    → external Build Plan
    → frozen Build Input Receipt
    → Lead planning + claim/task mapping
    → owner approval
    → contained implementation
    → deterministic verification
    → Test Bench
    → bounded repair if qualification fails
    → candidate package

The Build Plan is the scope authority.

The live LocAI repository is an input only and is never modified by the self-building workflow.

ZIP remains a first-class source for external projects and portable intake, but it is not mandatory ceremony for LocAI building itself.

## 1.2 LocAI Self-Healing

Self-Healing means:

> Repair a bounded set of known defects from the Work/Ticket Queue.

Canonical flow:

    Work Queue tickets
    → owner-selected editable Repair Bundle
    → optional related-ticket suggestions
    → existing diagnoses / relevant local provider diagnostics
    → contained repository staging
    → Lead plans bounded fixes
    → owner approval
    → contained repair
    → targeted verification
    → ticket-by-ticket evidence
    → owner review / acceptance

Tickets, not a release Build Plan, are the scope authority.

Self-Healing is for bugs and bounded maintenance, not a disguised giant feature release.

If the selected ticket bundle is too broad or obviously represents a release program, LocAI should say so and suggest Self-Building from a proper Build Plan instead of silently expanding scope.

## 1.3 Shared substrate, different intake

Both workflows may reuse:

- repository roots;
- contained workspaces;
- Prepared Repository;
- Hub Planner;
- worker tools;
- deterministic checks;
- Build Ledger;
- Test Bench;
- packaging.

They must not be represented as the same user workflow merely because they share plumbing.

---

# 2. SOURCE-AUDIT FINDINGS / ROOT CAUSES

This section is implementation guidance, not speculative requirements. The source was inspected before this plan was written.

Each item is marked:

- **CONFIRMED** — current source directly demonstrates the mechanism.
- **OWNER REPRODUCED / RCA TO CONFIRM** — the production symptom is real; source points to a likely mechanism but the builder must instrument/reproduce before declaring the root cause closed.

---

## 2.1 Standalone Project selection — OWNER REPRODUCED / current test is false confidence

**Symptom**

Hub → New Job → Project → `Standalone — job files only` still fails in the owner's actual UI and can fall back to a Project.

This has now regressed more than once.

**Current architecture**

`bindJobToProject()` is the intended single domain transition.

The Composer derives `projectId` from the durable draft whenever a draft exists. The local setter intentionally becomes a no-op in that case.

The select handler still contains the older imperative shape:

    setProjectId(binding.projectId)
    patchJob(draft.id, ...)

When a draft exists, `setProjectId()` is deliberately inert and the controlled select depends entirely on the durable-patch/re-render path.

The existing `v6661-standalone` regression invokes the handler through a React test renderer and passes. The owner's real browser path fails.

**Required RCA**

Do not patch `bindJobToProject()` again merely because the symptom mentions Standalone.

First reproduce the actual New Job control path with DOM-level select semantics and persistent draft state.

Inspect the commit/refactor that made the durable draft the sole Project-binding authority.

If a regex/global replacement was used during that refactor, manually review every affected Composer/project-binding hunk.

**Required end state**

One authority:

- explicit Standalone selection immediately writes durable `projectId: ''`;
- `workspaceKind: 'standalone'`;
- Project-derived source policy is cleared;
- Project-dependent output becomes `job`;
- controlled select renders Standalone immediately;
- rerender, remount and reload preserve it;
- changing source tabs cannot silently rebind a Project;
- Standalone → Project is a fresh Project binding;
- Project → Standalone cannot leak Project source scope.

---

## 2.2 `Return to Plan` — CONFIRMED no-op state transition

Current blocked-job control does only:

    patchJob(job.id, { status: 'planned', consentAt: undefined })

But `deriveJobPhase()` checks blocked tasks before `planned`, so the job remains visually Blocked/Review.

The blocked task state is unchanged.

The current view does not transition into a real plan-revision state.

The owner clicked the button and saw no visible change because the code does not perform the transition its label promises.

**Fix principle**

Create one explicit `returnJobToPlan()` transition authority.

It must:

- clear standing consent;
- preserve failure evidence/history;
- move the job visibly into Plan revision;
- transform blocked tasks into editable planned work without erasing their failure evidence;
- mark the plan stale/new revision;
- require Save Plan / approval again before execution;
- focus/open the Plan/Board surface.

If the current job cannot legally return to Plan, disable the control with a reason.

Never leave an enabled button that silently does nothing.

---

## 2.3 Stop Job lifecycle — CONFIRMED incomplete

Current `Stop` control is only shown while planning or actively running.

`stopJob()`:

- aborts the controller;
- marks status stopped for execution;
- does not clear `consentAt`;
- only changes tasks that are currently `doing`;
- does not establish a full owner-stopped terminal contract.

`deriveJobPhase()` checks Blocked/Review before `job.status === 'stopped'`, so a stopped job with blocked/review tasks can still appear Blocked/Review.

The owner had to delete a blocked task merely to quiet the job and then the job still appeared runnable.

**Required end state**

First-class terminal **Stopped / Cancelled by owner** state.

A job-level Stop action must be available when a job is:

- awaiting approval;
- planned with standing consent;
- running;
- blocked;
- needs review;

where stopping has meaningful effect.

Stopping:

- uses the existing abort path for in-flight provider work;
- clears standing consent;
- prevents queued tasks from starting;
- preserves tasks, evidence, files, artifacts, spend, logs and plan;
- does not delete tasks;
- does not call the job Failed unless a real failure happened;
- appears as `stopped` in the job rail;
- removes normal Run/Retry primaries.

An explicit **Resume job / Reopen** action may return a stopped job to a legal pre-run state, with approval required again.

Preserve the bouncing attention implementation unchanged.

---

## 2.4 `Run` action after a blocker — CONFIRMED dishonest estimate/action

Current header logic shows Run when:

    consentAt
    && status !== done
    && any task is `todo`

and sums every `todo` task estimate.

It does not ask whether those tasks are dependency-runnable.

The scheduler has the real runnable definition elsewhere:

- task is `todo`;
- all dependencies are settled;
- role lane is available.

Observed result in the Tablature smoke:

- Task 1 blocked;
- Tasks 2 and 3 remained `todo` but depended on Task 1;
- UI offered `Run · est $0.21`.

That was not a truthful action.

**Fix**

Extract/reuse one `runnableTasks()` / run-action authority from scheduler semantics.

UI rules:

- if runnable tasks exist: Run displays the estimate of runnable continuation truthfully;
- if no task is runnable because a prerequisite is blocked: no Run primary;
- show `Resolve 1 blocked task` / equivalent;
- a stopped job never advertises Run until explicitly reopened;
- a stale/unapproved plan never advertises Run.

---

## 2.5 `Retry blocked` — CONFIRMED over-broad

Current control resets **every blocked task** to `todo` and immediately runs.

That is not valid for all blocker classes.

Examples that are not fixed by blind retry:

- spend policy;
- missing capability;
- missing model;
- stale/unapproved plan;
- absent contained source;
- failed verification needing a scoped repair;
- owner stop.

**Fix**

Persist a typed blocker/retryability reason.

Expose actions by blocker type.

Examples:

- transient provider interruption → Retry may be valid;
- spend-policy block → explain estimate/ceiling, no failover/recovery; owner may adjust ceiling after truthful estimate;
- missing capability → Team;
- plan issue → Return to Plan;
- source/staging issue → Repository/source action;
- owner stopped → Resume/Reopen;
- verification failure → existing scoped repair path.

No blind global `Retry blocked`.

---

## 2.6 `Manage presets →` — CONFIRMED brittle navigation

Current Composer code searches the entire DOM for an element whose text is exactly `Squad`, then clicks it.

This is not application navigation; it is a text-based DOM side effect.

It can silently do nothing if copy or structure changes.

**Fix**

Pass an explicit navigation callback/route from App to Hub Composer.

`Manage presets →` must call that route directly.

Add a deterministic navigation assertion.

No DOM text search.

---

## 2.7 Hub presets — CONFIRMED stale contracts and unsafe persistence

Current built-in presets include:

- `Diagnose & patch (repo)` — explicitly says it reads/writes live source through old launcher repo tools;
- `Smoke test — repository` — old direct live-repo write path;
- `Build plan` — authors a plan but is not the modern Build From Plan execution workflow;
- `Consolidate memory` — carries assumptions from the old partial-read era;
- useful audit/benchmark presets that can remain if their source semantics are made current.

More importantly, `Save as preset` currently passes nearly the entire `JobSettings` object.

`JobSettings` can now include instance facts such as:

- audio source/base64 payload;
- frozen build plan;
- contained source snapshot/path/fingerprint;
- named/file source selections;
- repair/qualification-related state.

A reusable preset must never preserve yesterday's MP3, frozen plan receipt, or workspace identity.

**Fix**

Introduce a dedicated portable preset contract such as `JobPresetSettings`.

Allowlist reusable intent/configuration only.

Preset application must not carry instance state.

Built-ins should declare workflow requirements/capabilities, not fossilize provider/model IDs.

Role presets should continue resolving current provider defaults unless an exact assignment is intentionally part of the preset.

---

## 2.8 Tablature audio cost estimate — CONFIRMED root cause

Owner live smoke:

- 62-second MP3;
- Preview Selection passed;
- Use Clip produced `clip ready`;
- Planner correctly assigned three audio tasks to GPT-Audio-1.5;
- planning cost about one cent;
- execution was blocked before fetch by an estimated **$9.1282** request against a $2 ceiling.

The spend guard correctly protected the owner.

The estimate was wrong.

Current `src/utils/api.ts::requestEstimate()` calculates generic Chat Completions input roughly as:

    JSON.stringify(body).length / 4

The GPT-Audio request contains the materialized WAV as base64 inside `input_audio.data`.

Therefore the transport representation of the audio is incorrectly counted as text prompt characters.

The observed $9.1282 is consistent with this mechanism.

LocAI's own pricing sources already distinguish text and audio rates for GPT-Audio.

**Fix principle**

Never estimate a media payload from its encoding representation.

Use semantic request units:

- text input tokens/chars;
- cached text input;
- audio input duration/tokens;
- text output tokens;
- audio output tokens where audio output is actually requested;
- known service fees.

Base64 size is transport bytes, not billable text.

---

## 2.9 GPT-Audio actual cost settlement — CONFIRMED second cost bug

The preflight estimate is not the only problem.

Current OpenAI Chat Completions usage parsing reads:

- total prompt tokens;
- cached prompt tokens;
- completion tokens;
- reasoning tokens.

It does not preserve/provider-price audio token details.

`UsageReceipt` likewise has no first-class audio input/output token fields.

That means even if the request successfully ran, LocAI could price all reported prompt/completion usage as text.

**Fix**

Extend normalized usage receipts with audio usage fields.

For GPT-Audio/OpenAI-style usage:

- parse provider-reported audio input tokens when present;
- parse audio output tokens when present;
- subtract modality-specific tokens from the generic totals where required by the provider's schema so they are not double-counted;
- price text tokens with text rates;
- price audio tokens with audio rates;
- keep provider-reported actual-dollar authority if/when a provider supplies it.

Do not infer audio actuals from base64 after the provider returns real usage.

---

## 2.10 Multiple cost authorities — CONFIRMED

During one live Tablature job the UI simultaneously showed values equivalent to:

- plan total around $0.31;
- individual tasks around $0.10;
- header burn around $0.97/min;
- execution preflight $9.1282;
- post-block Run $0.21.

They did not describe one coherent workload.

`Hub estimateJob()` is text/file-centric while API preflight performs its own body-length estimate.

**Fix**

One normalized modality-aware estimate contract must feed:

- task estimate;
- job estimate;
- approval estimate;
- header/burn estimate where applicable;
- budget reservation/preflight.

Presentation may aggregate differently, but the same semantic units/rates must underlie every surface.

No separate audio arithmetic hidden in Hub and API.

---

## 2.11 Spend ceiling classified as worker/transport failure — CONFIRMED

The broker throws a typed `BudgetExceededError`.

Its message says `turn ceiling`.

Hub failure classification is primarily message-based and only recognizes patterns like `job ceiling`, `spend ceiling`, or `budget`.

The live smoke therefore surfaced the owner-side budget refusal as a transport/worker interruption.

That produced misleading recovery language such as:

- worker stopped;
- transport;
- eligible worker;
- recovery ceiling.

No provider request had been sent.

**Fix**

Classify the typed budget error at the production boundary before generic message classification.

Persist a distinct blocker class such as:

> `spend-policy`

A spend-policy block:

- is not transport failure;
- is not provider failure;
- is not a worker lease interruption;
- does not trigger failover;
- does not consume a recovery attempt;
- explicitly says **No provider request was sent**.

Keep the pre-fetch guard.

---

## 2.12 GPT-Audio Team capability display — CONFIRMED UI truth gap

Live Planner behavior proved the underlying worker eligibility plumbing is correct.

The Team card for GPT-Audio-1.5 did not visibly show an Audio-input capability chip.

That makes a correct backend capability look ambiguous to the owner.

**Fix**

Display a small `Audio input` capability indicator derived from the same shared audio-worker/profile authority the Planner uses.

No hand-written model-name check in the component.

---

## 2.13 `LocAI (This Repo)` selection reloads the app — OWNER REPRODUCED / strong source hypothesis

Owner reproduced twice:

> Hub New Job → Sources → Repository → Prepared repository → `LocAI (This Repo)` → full LocAI UI reload.

The same draft did not remain visibly in place.

Current source picker control itself is not a form submit and its button/select types are not an obvious navigation bug.

`intakePrepared()` calls `healStageRoot()`.

The launcher stages code beneath:

> `.locai/code-workspaces/<jobId>/`

inside the running repository.

`vite.config.ts` currently has no `server.watch.ignored` rule for `.locai`.

The contained runner intentionally lives under `.locai` so it can resolve the root installation's packages.

**Strong hypothesis**

Staging hundreds of files beneath `.locai` is being observed by Vite and triggering HMR/full reload.

**Required RCA discipline**

Instrument/reproduce the watcher event before declaring this exact mechanism proven.

Do not solve this by:

- restoring state after reload;
- adding a timeout;
- moving the workspace outside the repository without understanding Node/module-resolution consequences.

Preferred fix if confirmed:

- Vite dev watcher explicitly ignores runtime-owned generated state, at minimum `.locai/**`;
- consider other runtime-only generated paths such as `.hub-backups/**` / `.hub-roots.json` only if they are demonstrated to cause reload churn;
- real source files remain watched.

Owner smoke remains the final proof that no browser reload occurs.

---

## 2.14 Work Queue → Hub loses its structured context — CONFIRMED

This is the same architectural mistake that Test Bench repair already had to fix.

`requestWorkHandoff()` builds a real `WorkContextPacket` containing:

- ticket IDs;
- diagnosis IDs;
- repository identity;
- attachment IDs;
- evidence references;
- egress record;
- intent.

But the App's Hub route currently seeds only:

- prose `goal`;
- ticket IDs;
- repo root ID;
- release bucket.

The structured packet itself is discarded at the Hub boundary.

**Fix**

Carry the `WorkContextPacket` into the Hub seed and persist it on the Hub job as repair-bundle context.

The prose goal remains human-readable context, not the canonical packet.

Ticket references, diagnoses, evidence, attachments and repo identity must survive draft creation/reload.

---

## 2.15 Work Queue route does not actually stage the repository before planning — CONFIRMED

A Work Queue Hub handoff with `repoRootId` creates a `codeJob.source` pointing at the root.

It does not establish that the contained copy is staged before Plan.

The manual Code Workspace panel can stage it later.

For Self-Heal, this is too ambiguous.

**Fix**

When the owner confirms a Repair Bundle with a repository:

- create the Hub draft/job;
- automatically begin contained staging through the existing `healStageRoot()` authority;
- visibly show staging state;
- fail closed if staging fails;
- disable paid Plan until staging is complete;
- never write the original root.

No second stage implementation.

---

## 2.16 Work Queue `Build workplan` label muddles workflow authority — CONFIRMED

Work Queue currently offers a `Build workplan` Hub action.

The product distinction is now:

- external Build Plan → Self-Build;
- tickets → Self-Heal.

**Fix**

The Work Queue primary Hub action becomes something like:

> **Repair with Hub**

or:

> **Self-Heal in Hub**

It opens an editable Repair Bundle and then a Mission Control draft.

Nothing runs automatically.

The generic routing dropdown may remain, but copy must distinguish discussion/diagnosis from bug repair.

---

## 2.17 Provider diagnostics substrate exists but is not part of Self-Heal context — CONFIRMED gap

`providerOpsSnapshot()` already produces a non-secret local snapshot:

- connection;
- provider;
- region/workspace;
- connection generation;
- connected/disconnected/incomplete;
- last local error.

Tickets already carry provider/model context and independent diagnoses.

**Fix**

For a ticket with provider/model context, the Repair Bundle may include the relevant current **local** Provider Ops snapshot and existing stored diagnoses.

Rules:

- label it as a timestamped local snapshot;
- do not auto-probe a provider;
- do not spend money;
- do not silently trust a diagnosis over source;
- do not add unrelated provider issues to the repair scope.

This is evidence for the Lead, not an authority to widen the job.

---

# 3. RELEASE-DEFINING OUTCOME

The build is designed around three owner smokes.

Everything in the implementation plan below exists because it is needed to make one of these paths honest.

## 3.1 Smoke A — Tablature

Owner can:

- create a normal Standalone job or Project-bound job;
- attach a normal MP3/AAC/WAV;
- select a legal clip;
- Preview Selection;
- Use Clip;
- see the clip materialize;
- choose an audio-capable worker;
- visibly see the worker accepts audio;
- Plan;
- see audio work assigned only to eligible workers;
- see coherent, modality-aware cost estimates;
- approve without false base64 cost inflation;
- execute under the normal hard ceiling;
- receive `tablature.md`;
- inspect correct spend/provenance.

Musical transcription quality remains a LIVE_CANARY judgment.

The engineering pipeline itself must work.

## 3.2 Smoke B — Self Build

Owner can:

- choose the core self-build preset;
- select/use `LocAI (This Repo)` (`self`);
- remain in the same UI/draft with no reload;
- attach an externally authored Build Plan;
- see the registered repo stage as a contained fixed copy;
- Plan against that exact source + plan;
- inspect claim/task coverage;
- approve;
- let workers change only the contained copy;
- verify;
- qualify/package;
- confirm the live source remained untouched.

ZIP intake remains available for external repositories.

## 3.3 Smoke C — Self Heal

Owner can:

- create/select one or several bug tickets in Work Queue;
- select a repository;
- click `Repair with Hub`;
- inspect/edit the Repair Bundle before paid planning;
- remove tickets or add explicitly suggested related tickets;
- see relevant diagnoses/provider diagnostics;
- stage the contained repo;
- Plan a bounded repair;
- Return to Plan and visibly edit if needed;
- run;
- stop the job explicitly if desired;
- verify ticket-by-ticket;
- return evidence to Work Queue;
- owner-accept the tickets to resolve them.

A visual defect found in this release must be capturable as a ticket, including local screenshot evidence, and routable through this same repair path without inventing a separate engineering workflow.

---

# 4. GATE A — HUB LIFECYCLE AND BUTTON HONESTY

This gate happens early because every smoke depends on trusting Mission Control's controls.

## 4.1 One action-state authority

Create or consolidate small pure helpers for:

- current phase;
- runnable tasks;
- blocker type/retryability;
- available job actions.

UI must render from these authorities rather than independently re-deriving conditions.

Do not create a new state machine beside the existing one.

The goal is to centralize the predicates that are already fragmented.

## 4.2 Return to Plan

Implement the explicit transition described in §2.2.

Acceptance:

- blocked/review job → Return to Plan;
- stage visibly becomes Plan;
- standing consent gone;
- prior failure evidence remains inspectable;
- tasks are editable as a new plan revision;
- Save Plan / approval required;
- no provider call occurs from Return to Plan itself.

## 4.3 Stop Job

Add an obvious job-level action.

Do not bury it in a task inspector.

Acceptance:

- planned/approved, running, blocked and review states have an honest stop path when applicable;
- running call uses existing abort;
- `consentAt` cleared;
- job rail reads Stopped;
- remaining tasks do not become runnable merely because they are still `todo`;
- attention history/evidence preserved;
- no task deletion.

Resume/Reopen:

- explicit owner action;
- returns to a legal stage;
- approval required again before provider execution.

## 4.4 Run action truth

Use the scheduler's dependency rules.

Header button must not advertise unreachable work.

If there is a blocker and no runnable task:

- no `Run · est $X`;
- expose blocker resolution action.

## 4.5 Typed blockers

At minimum distinguish:

- spend-policy;
- source/staging;
- worker/provider interruption;
- missing capability/config;
- verification;
- plan/staleness;
- owner stop.

Store enough structured information that UI does not parse prose to decide whether Retry is valid.

## 4.6 Retry blocked

Remove the current all-blockers → todo → run behavior.

Only retry retryable blockers.

For every non-retryable blocker, show the correct repair navigation.

## 4.7 Stage strip honesty

Audit each stage-strip button.

The strip may:

- navigate to a view;
- open a pre-run editor;

but must not visually imply it changed durable lifecycle state when it only changed a local view.

Tooltips/copy must say what it does.

Do not redesign the strip.

## 4.8 Other primary Hub controls to audit

Deterministically map every primary control to its real transition:

- `New job`;
- `Start over`;
- `Plan`;
- `Retry planning`;
- `Approve & run`;
- `Run`;
- `Stop job`;
- `Resume/Reopen`;
- `Return to Plan`;
- `Save Plan`;
- `Regenerate with Lead`;
- `Edit task`;
- blocker-specific Retry;
- `Archive` / `Unarchive`;
- `Chain a job`;
- `Diagnostics`;
- `Manage presets`;
- `Save as preset`;
- code-source `Stage copy` / `Restage copy`;
- Build From Plan qualification/package actions.

For each control:

- enabled condition must be true;
- disabled condition must have reason/title where non-obvious;
- click must produce the named state/view/action;
- paid actions must remain visibly paid/priced;
- local actions must not imply a provider call;
- no DOM-text navigation hacks.

This is a focused Hub audit, not an app-wide button audit.

---

# 5. GATE B — STANDALONE OWNER PATH

## 5.1 Do not trust the existing helper-only regression

Add a DOM-oriented production mount test that exercises the real New Job Composer path:

1. create normal draft initially bound to Project #1;
2. mount Composer with the real job store;
3. dispatch the actual Project-select change to Standalone;
4. allow real durable patch/debounce/render;
5. assert selected option remains Standalone;
6. assert durable draft exact state;
7. remount;
8. reload/hydrate store;
9. assert Standalone;
10. switch source tabs;
11. create job;
12. inspect existing-job Rail selector;
13. Project → Standalone → Project → Standalone.

Do not satisfy this by calling `bindJobToProject()` directly.

## 5.2 One persisted authority

If the RCA proves the controlled select still has two authorities, remove the redundant one.

The final Composer should not maintain a local Project-binding copy that can disagree with the durable draft.

But event UX still needs immediate visual truth; use the durable store update synchronously enough that the controlled select does not snap back.

## 5.3 Existing-job rail parity

The Rail Project selector and New Job Composer must share the same transition authority.

Standalone remains a valid value.

Output `job` remains a valid honest output.

---

# 6. GATE C — MODALITY-AWARE COST AND TABLATURE EXECUTION

## 6.1 Introduce normalized request usage/estimate units

Create one internal shape, e.g. conceptually:

    textInputTokens
    cachedTextInputTokens
    audioInputTokens or audioInputSeconds
    textOutputTokens
    audioOutputTokens
    knownServiceFees

Exact naming is implementation choice.

This shape is semantic, not transport encoding.

## 6.2 GPT-Audio estimate

For a materialized audio input:

- derive estimated audio usage from duration using the provider-pricing snapshot/conversion LocAI records for that provider/model;
- text instructions are separately estimated as text;
- base64 payload characters contribute zero text tokens;
- if the response requested is text-only, do not estimate audio-output charges.

Keep the pricing snapshot dated and centralized.

## 6.3 API budget reservation uses the same estimator

Before `BudgetExceededError` is evaluated, the estimated request cost must come from the modality-aware estimator.

No generic `JSON.stringify(body).length / 4` for `input_audio.data`.

Text-only models may continue to use the ordinary text estimator.

## 6.4 Hub plan/task/job estimate uses the same units

When a task has `requiresAudio: true` and an audio source:

- include the audio input estimate;
- include task text;
- do not invent file-char cost from base64;
- do not charge audio to tasks that do not consume audio.

The UI may still choose conservative output-token assumptions.

It must be internally coherent.

## 6.5 Provider usage settlement

Extend `UsageReceipt` with first-class audio token usage.

Update the OpenAI Chat Completions parser to preserve audio token details when present.

Cost settlement must avoid double-counting generic totals and modality details.

Ledger/telemetry should record enough provenance to explain:

- text input;
- audio input;
- text output;
- audio output if any;
- pricing snapshot/source;
- confidence.

## 6.6 Spend-policy block

At Hub execution boundary:

- catch typed budget/unknown-pricing exceptions before generic worker-failure classification;
- create `spend-policy` blocker;
- persist exact estimate, remaining ceiling and relevant budget ID;
- state that no provider request was sent;
- no worker failover;
- no recovery attempt;
- no lease-interrupted copy.

The hard guard remains authoritative.

## 6.7 Audio capability chip

Team card derives `Audio input` from the same profile/worker capability authority used by Planner/preflight.

If capability is unknown, say Unknown rather than guessing.

## 6.8 Tablature task efficiency — advisory, not a blocker

Do not force Planner to split one listen into three calls.

A valid plan may use multiple audio tasks when it wants independent listening/cross-checking.

However the new built-in/help copy should encourage a cheaper shape where appropriate:

- one audio analysis/transcription task;
- downstream formatting from prior result;
- optional audio re-check only when useful.

Do not hardcode that graph in Planner.

---

# 7. GATE D — SELF-BUILD SOURCE PATH / NO UI RELOAD

## 7.1 Confirm the reload RCA

Reproduce/instrument staging of registered root `self`.

If Vite is observing `.locai/code-workspaces/**`, record the evidence in `BUILD_STATE.md`.

## 7.2 Ignore runtime-owned staging from Vite watch

If confirmed, configure the dev server watcher so contained/runtime state cannot trigger HMR/full reload.

At minimum:

> `.locai/**`

Other runtime-owned paths may be added only with source evidence.

Do not ignore real source.

Do not move the code workspace merely to hide the symptom unless the module-resolution/runtime contract is intentionally redesigned.

## 7.3 Source picker must survive staging

Production behavior:

- current New Job draft ID before selection;
- select `LocAI (This Repo)`;
- same draft remains;
- no app/page remount;
- `busy`/staging UI visible;
- resulting SourceSnapshot has `rootId: self`;
- contained fingerprint/file count displayed;
- clear source works;
- create job carries source identity to `codeJob.source.rootId`;
- Build Input Receipt records `self`.

## 7.4 Live source immutable

Deterministic fixture stages a small registered-root fixture using the same root path.

After contained edits:

- source tree fingerprint unchanged;
- contained tree changed;
- Build Ledger references contained fingerprint.

Do not use the actual owner's live LocAI tree as a test fixture.

## 7.5 ZIP intake regression

Preserve:

- Attach ZIP;
- validation;
- traversal/symlink/limit protections;
- contained staging;
- source identity.

Do not make ZIP secondary in correctness merely because `self` is the preferred LocAI entrance.

---

# 8. GATE E — JOB PRESET CONTRACT MODERNIZATION

## 8.1 Portable preset schema

Create a dedicated reusable settings allowlist.

A preset may contain reusable things like:

- output intent;
- review policy;
- max parallelism;
- job ceiling defaults;
- Build Crew preferences;
- generic source-policy intent where portable;
- workflow requirement flags;
- crew role preset names;
- reusable goal template.

A preset must not contain:

- audio payload/base64;
- selected clip bytes;
- frozen build plan receipt;
- contained source path/fingerprint;
- repair context;
- candidate/baseline identity;
- ticket IDs;
- job/workspace IDs;
- exact source snapshot;
- named instance files unless explicitly a reusable template choice.

Migrate old user presets by picking only allowlisted fields.

Do not silently carry discarded unsafe instance fields.

## 8.2 Workflow requirements

Add a small capability/requirements contract to job presets.

Useful requirements include:

- `requiresRepository`;
- `requiresBuildPlan`;
- `requiresTicketBundle`;
- `requiresAudio`;
- `qualificationRequired`;
- optional artifact kind.

These are workflow facts.

They do not hardcode a specific provider.

## 8.3 Core built-in — Build LocAI from Plan

Make this a first-class modern preset.

Intent:

> build LocAI itself from an external Build Plan using the registered `self` source and contained execution.

Behavior:

- defaults source intent to `LocAI (This Repo)` / `self`;
- requires Build Plan attachment;
- contained source/output semantics;
- qualification/package expected;
- crew uses current role presets/default models, not fossilized exact model IDs;
- no live-repo writes.

If `self` is unavailable, say so.

Do not silently fall back to a ZIP.

A generic Build From Plan path still supports external repositories/ZIPs.

## 8.4 Core built-in — Repair Ticket Backlog

Canonical entrance is Work Queue.

When a Work Queue repair handoff enters Hub, this preset/workflow contract is selected automatically.

Requirements:

- ticket bundle;
- repository;
- contained staging;
- targeted verification;
- ticket evidence handback.

If manually selected in New Job without tickets, explain that it starts from Work Queue and provide navigation rather than creating a fake empty self-heal job.

## 8.5 Audio preset policy

Do not add a provider-specific `GPT-Audio` preset.

If an audio/tablature preset is retained/added, it declares `requiresAudio` and lets the owner/Planner use eligible workers.

The Team screen must clearly identify if no current worker can receive audio.

## 8.6 Cull/replace stale built-ins

Retire or migrate:

- old direct-live-repo `Diagnose & patch (repo)`;
- old direct-live-repo repository smoke;
- stale memory-consolidation assumptions if source review confirms that workflow has no current purpose.

Keep useful:

- Button honesty audit;
- Parity audit;
- Path audit;
- interactive artifact benchmark(s);
- cheap Project smoke;

but update any repository language to the contained-source contract.

Historical benchmark presets can remain clearly labeled as benchmarks rather than recommended production workflows.

## 8.7 Preset editor parity

Account/Hub preset editor supports:

- `job workspace` output;
- the new portable settings;
- requirements;
- no instance state.

## 8.8 `Manage presets →`

Replace DOM-query navigation with explicit route callback.

---

# 9. GATE F — SELF-HEAL / WORK QUEUE REPAIR WORKFLOW

This gate turns already-existing Ticket/Work Queue plumbing into the owner-facing Self-Heal workflow.

Do not create a second ticket database or second repair engine.

## 9.1 Work Queue primary action

For selected tickets + repository:

> **Repair with Hub**

This creates no provider call.

If no repository is selected, require one before a code repair route.

For LocAI the obvious choice is `LocAI (This Repo)`.

## 9.2 Repair Bundle

Before paid planning, show a compact editable bundle containing:

- selected ticket IDs/titles;
- type/priority;
- reproduction;
- acceptance criteria;
- linked diagnoses;
- repository identity;
- attachments count/local evidence;
- release bucket if present.

Owner controls scope.

Owner may:

- remove ticket from bundle;
- navigate/edit the ticket;
- add an explicitly suggested related ticket;
- cancel.

The bundle survives Hub draft reload.

## 9.3 Structured packet survives into Hub

Add a typed `workContext` / `repairBundle` field to `HubWorkspaceSeed` and persisted `HubJob`.

It carries the real `WorkContextPacket` plus any bundle decisions.

Do not reduce it to `goal` text.

Planner prompt may contain a readable rendering derived from the packet.

Packet is authoritative.

## 9.4 Related-ticket suggestions

First use deterministic/local information:

- `relatedTicketIds`;
- same fingerprint/root/provider/target;
- explicit links.

Show suggestions; never auto-add them.

Optional:

> `Ask Lead to suggest grouping · est $X`

may be a priced action later in the flow if a Lead is configured.

If implemented here:

- must show estimate;
- one explicit owner action;
- suggestions return to the bundle;
- owner accepts/rejects each;
- no automatic scope growth.

Do not make a second Lead call mandatory for the core smoke.

## 9.5 Provider diagnostics context

When relevant:

- include stored ticket diagnoses;
- include timestamped non-secret `ProviderOpsSnapshot` for the ticket's provider/connection;
- identify connected/disconnected/incomplete, region/workspace/generation/last local error.

No network probe.

No provider request.

No keys.

No auto-fix based only on health state.

## 9.6 Ticket attachments / visual bug evidence

Ticket screenshots/images/text/logs remain canonical local attachments.

Repair Bundle must show them and their egress state.

For v6.6.6.2:

- preserve attachment IDs structurally into Hub;
- text/log/Markdown/JSON evidence may be materialized/read through the existing safe job-input path if explicitly included;
- screenshots remain visible/local evidence and may be used through an existing explicit diagnosis/vision path when the owner chooses;
- do not silently send screenshots to a provider;
- do not build a new general Hub image transport solely for this release.

A visual bug is still self-healable when the ticket gives reproducible visual acceptance criteria/source context; screenshot evidence must not disappear at handoff.

## 9.7 Automatic contained staging

After bundle confirmation:

- create Hub job with a unique job ID;
- stage the selected registered root into that job's contained workspace via existing `healStageRoot`;
- show staging progress/result;
- Plan disabled until staged;
- staging failure remains a source blocker with retry/restage action;
- original root untouched.

## 9.8 Bounded ticket planning

Planner gets:

- exact selected ticket set;
- exact repo/staged source;
- current diagnoses/evidence;
- accepted related-ticket additions;
- Provider Ops snapshots when relevant.

Planner must not silently add unrelated work.

Plan Review names which tickets each task addresses.

If practical, add `ticketIds` to task planning metadata so evidence can be mapped precisely.

If a task serves multiple selected tickets, that is explicit.

## 9.9 Ticket lifecycle/evidence handback

Reuse existing ticket lifecycle functions.

At minimum:

- routed job links ticket → job;
- running repair marks selected tickets in progress;
- successful deterministic verification links task/check/artifact evidence;
- tickets enter Review, not Resolved;
- owner acceptance resolves;
- owner rejection/revision reopens appropriately.

No model may owner-accept a ticket.

## 9.10 Oversized bundle

If a repair bundle is obviously too broad:

- warn;
- allow owner to split;
- suggest Self-Building Build Plan for release-sized scope.

Do not invent an arbitrary hard ticket count unless evidence supports it.

The smoke uses a small 1–3 ticket bundle.

---

# 10. GATE G — WORK QUEUE / TEST BENCH / HUB VISUAL BOUNDARY

## 10.1 Work Queue

The supplied screenshot is generally structurally sound.

Do not redesign the page.

Make only workflow-clarity changes needed by Self-Heal:

- `Repair with Hub` primary action for selected tickets;
- repository requirement/state;
- Repair Bundle entry;
- clear no-provider-call copy;
- optional related-ticket suggestion affordance;
- current selected count.

Keep ticket persistence/retry behavior.

## 10.2 Test Bench

The supplied current screenshot shows the glass report and floating action cluster have materially landed.

No new visual redesign in this release.

Only change Test Bench if required by:

- new v6.6.6.2 qualification claims;
- Self-Heal handoff truth;
- regression caused by this build.

Preserve:

- full-height/internal report scroll;
- glass report surface;
- floating `New run / Runs / Report`;
- tooltips;
- Baseline Candidate behavior.

## 10.3 Hub

Do not perform another broad visual refresh.

UI work is limited to:

- honest lifecycle controls;
- Stop/Resume;
- blocker-specific actions;
- audio capability truth;
- repaired Standalone behavior;
- self-build staging feedback;
- Self-Heal Repair Bundle;
- preset modernization.

---

# 11. TEST STRATEGY — TARGETED, NOT TOURISM

Create focused v6.6.6.2 suites. Suggested organization may change if the existing test layout has a better home.

## 11.1 Hub lifecycle suite

Production-path assertions for:

- Return to Plan;
- Stop from planned/running/blocked/review;
- consent cleared;
- Stopped rail phase;
- Resume/Reopen reapproval;
- runnable task selection;
- blocked dependency suppresses Run;
- blocker-specific Retry;
- Stage Strip does not lie;
- Manage presets explicit navigation.

## 11.2 Standalone owner-path suite

DOM-oriented New Job Composer select path with durable store/hydration.

Do not call only domain helper.

## 11.3 Audio cost suite

Fixtures:

- text-only request still priced as before;
- audio request excludes base64 from text estimate;
- changing base64 payload length without changing semantic duration does not change audio charge;
- audio duration changes estimate predictably;
- text-only response has no audio-output charge;
- provider usage audio-token details settle with audio rate;
- no double counting;
- budget guard uses same estimate;
- spend-policy blocker has zero fetch and no recovery/failover.

Use a fake network sender.

## 11.4 Self-build intake suite

Use a deterministic registered fixture root, not the live source.

Prove:

- root selection/staging;
- root ID preserved;
- runtime-owned path is ignored by dev watcher configuration;
- live fixture root fingerprint unchanged;
- contained workspace changes;
- ZIP intake still works.

The actual browser no-reload behavior remains owner smoke.

## 11.5 Preset suite

Prove:

- portable allowlist;
- unsafe instance fields cannot save;
- migration strips unsafe fields;
- Build LocAI from Plan requirements;
- Repair Ticket Backlog requirements;
- output `job` editable;
- Manage Presets route;
- stale live-repo presets absent/migrated.

## 11.6 Self-Heal suite

Drive the real production handoff:

    tickets
    → Work Queue selection
    → Repair with Hub
    → structured WorkContextPacket
    → Repair Bundle
    → confirmed scope
    → Hub seed
    → persisted job
    → contained root staging
    → Plan gate

Then deterministic fake planner/worker:

- task ↔ ticket mapping;
- contained edit;
- targeted check;
- review;
- ticket evidence/linkage;
- owner acceptance resolves.

Do not use `runSampleSelfHeal` or canned sample patch as production proof.

The existing sample/demo helper stays test/demo-only.

## 11.7 Three smoke-contract fixtures

Create deterministic fixtures that exercise all production seams except provider/browser reality.

They do not replace owner smokes.

- `tablature` fixture: materialized audio + eligible worker + planner assignment + cost/budget/preflight + artifact write via fake turn.
- `selfbuild` fixture: registered root + plan + contained edit + verification/package.
- `selfheal` fixture: ticket bundle + contained repair + ticket review/acceptance.

---

# 12. OWNER SMOKE CONTRACTS

The builder delivers these as a concise Markdown checklist in `docs/`.

The owner runs them after delivery.

## 12.1 OWNER_SMOKE — Tablature

Recommended test:

1. Hub → New Job.
2. Use Standalone now that it must work; Project is also valid.
3. Attach normal MP3/AAC.
4. Set 30–90 second selection.
5. Preview Selection.
6. Use Clip.
7. Verify `clip ready`.
8. Team: choose one proven audio worker; verify `Audio input` indicator.
9. Goal asks for `tablature.md`.
10. Plan.
11. Verify `requiresAudio` task assigned only to eligible audio worker.
12. Confirm Plan/task/approval estimates agree within the same documented estimate model.
13. Approve with a normal small ceiling.
14. Confirm no false multi-dollar base64 estimate.
15. Run.
16. Confirm artifact exists, provenance/spend recorded.
17. Musical quality judged separately.

Pass engineering smoke if the production pipeline executes and produces the artifact.

Musical accuracy remains LIVE_CANARY.

## 12.2 OWNER_SMOKE — Self Build

1. Hub → New Job or `Build LocAI from Plan`.
2. Source = `LocAI (This Repo)`.
3. Confirm no UI reload and same draft remains.
4. Confirm contained staging completes.
5. Attach a tiny external smoke Build Plan.
6. Plan.
7. Confirm claim/task mapping.
8. Approve.
9. Run contained change.
10. Verify diff/checks.
11. Qualify/package.
12. Confirm live LocAI source unchanged.

Later, after this patch is accepted, the owner will use the same workflow with the real Gemini modernization plan.

## 12.3 OWNER_SMOKE — Self Heal

1. Create 1–3 disposable bug tickets in Work Queue.
2. Include acceptance criteria; optional screenshot/text evidence.
3. Select `LocAI (This Repo)`.
4. Select tickets.
5. `Repair with Hub`.
6. Inspect Repair Bundle.
7. Remove/add/edit as desired.
8. Confirm no silent related-ticket additions.
9. Confirm repo stages into contained workspace.
10. Plan.
11. Exercise Return to Plan once; visibly revise/save/reapprove.
12. Run bounded repair.
13. Inspect targeted checks/evidence.
14. Ticket(s) move to Review.
15. Owner Accept resolves.
16. Optional: Stop Job on a disposable repair and verify terminal Stopped state / explicit Resume.

Pass when a normal owner-created bug ticket can travel all the way through the real repair path without manual source reconstruction.

---

# 13. PRESET SET FOR v6.6.6.2

The exact names may be adjusted for fit, but intent must remain obvious.

## Keep / modernize

- Button honesty check
- Parity audit
- Path check
- Debug/audit helpers that use contained source
- Odd-time visualizer / artifact benchmark
- cheap Project smoke
- lowercase Behold benchmark if still useful

## Add / promote

### Build LocAI from Plan

Core self-building workflow.

### Repair Ticket Backlog

Core self-healing workflow; normally entered from Work Queue.

## Retire / replace

- direct-live-repo `Diagnose & patch (repo)`
- direct-live-repo `Smoke test — repository`
- any old repo-write preset whose safety model conflicts with contained execution
- obsolete memory preset if source review confirms its original partial-read problem no longer exists

Do not preserve obsolete presets merely for familiarity.

Migration should avoid breaking user-created custom presets.

---

# 14. DOCUMENTATION CHANGES

Update current docs only.

At minimum:

- `BUILD_STATE.md`
- v6.6.6.2 changelog/release notes
- Releases page entry
- Hub architecture/current workflow docs if they describe Self-Heal/Self-Build
- owner smoke checklist
- preset documentation/help

Explicitly document the vocabulary:

> Self-Building = repo + external Build Plan.

> Self-Healing = bounded Work Queue ticket repair.

Move superseded planning docs to the existing archive convention if appropriate, but do not churn unrelated historical docs.

---

# 15. IMPLEMENTATION ORDER

## Phase A — Freeze authority

- version bump;
- baseline fingerprint;
- freeze this plan SHA;
- parse machine appendix;
- create new targeted test skeletons.

## Phase B — Lifecycle/button truth

- action-state authority;
- Return to Plan;
- Stop/Resume;
- runnable Run;
- typed blockers;
- Retry rules;
- Manage presets route;
- focused Hub button nav suite.

Do this before later flows so their failure UI can be trusted.

## Phase C — Standalone

- reproduce actual select path;
- RCA;
- fix one authority;
- DOM/persistence regression.

## Phase D — Audio economics

- semantic modality estimator;
- API reservation;
- Hub estimates;
- audio usage settlement;
- spend-policy classification;
- audio capability badge;
- Tablature deterministic fixture.

## Phase E — Self-build source

- confirm Vite watcher RCA;
- runtime watch isolation;
- registered-root intake regression;
- source immutability;
- ZIP preservation.

## Phase F — Presets

- portable schema;
- migration;
- new core presets;
- retire stale live-repo presets;
- preset editor parity.

## Phase G — Self-Heal

- WorkContextPacket survives Hub boundary;
- Repair Bundle;
- Work Queue action;
- automatic contained staging;
- diagnoses / Provider Ops context;
- ticket/task evidence linkage;
- owner-review lifecycle;
- self-heal fixture.

## Phase H — Release

- current docs/release notes;
- retained active v6.6.6.1 suites + new v6.6.6.2 suites;
- typecheck;
- production build;
- one Full Release Bench;
- promote;
- package exact tree;
- verify exact package fingerprint;
- return ZIP.

No post-qualification tree edits.

---

# 16. STOP CONDITIONS / DO NOT FAKE THESE

Stop and report rather than claiming RELEASE if:

- the real Standalone browser-path mechanism cannot be isolated;
- registered-root staging still causes a Vite reload and the cause is unknown;
- the audio estimator cannot separate audio semantic usage from base64;
- provider usage cannot be priced without double-counting audio tokens;
- Work Queue repair context cannot survive as structured data into Hub;
- Self-Heal needs to write the live source to function;
- a core Hub button still has an enabled no-op state;
- the final package fingerprint differs from the promoted candidate.

Do not solve a failed acceptance claim by narrowing the claim after implementation.

---

# 17. RELEASE / PACKAGE CONTRACT

After all code/docs edits:

1. stop mutating the tree;
2. run targeted/retained deterministic suites;
3. run typecheck;
4. run production build;
5. run one final Full Release Bench against the frozen v6.6.6.1 baseline and this exact plan;
6. promote the exact run;
7. package the exact qualified tree;
8. recompute package candidate identity from the ZIP itself;
9. require package SHA + normalized file count to equal promoted candidate;
10. return the ZIP.

Exclude:

- `.git`;
- `node_modules`;
- `.locai`;
- runtime caches/workspaces;
- temporary test/build debris.

Ship `dist/`.

Return:

- `LocAI-studio_v6.6.6.2.zip`
- final qualification run ID
- promoted candidate SHA/file count
- packaged candidate SHA/file count
- explicit MATCH
- concise three-smoke owner checklist

---

# 18. MACHINE-READABLE ACCEPTANCE APPENDIX

This appendix is the v6.6.6.2 release claim authority.

The existing v6.6.6.1 active suites remain regression gates; they are not duplicated claim-by-claim here.

```yaml
release: "6.6.6.2"
schema: "locai-build-claims-v1"

claims:
  - id: hub.standalone_owner_path
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.return_to_plan
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.stop_job
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.stopped_phase
    required: true
    evidence: [production-behavior]

  - id: hub.run_action_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.blocker_action_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.stage_navigation_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.manage_presets_navigation
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.audio_capability_badge
    required: true
    evidence: [production-mount, production-callsite]

  - id: presets.portable_settings
    required: true
    evidence: [production-callsite, production-behavior]

  - id: presets.core_selfbuild
    required: true
    evidence: [production-mount, production-behavior]

  - id: presets.core_selfheal
    required: true
    evidence: [production-mount, production-behavior]

  - id: presets.legacy_repo_retired
    required: true
    evidence: [production-behavior]

  - id: presets.job_output_support
    required: true
    evidence: [production-mount, production-behavior]

  - id: audio.modality_estimate
    required: true
    evidence: [production-callsite, production-behavior]

  - id: audio.base64_estimate_guard
    required: true
    evidence: [production-behavior]

  - id: audio.usage_settlement
    required: true
    evidence: [production-callsite, production-behavior]

  - id: audio.estimate_single_authority
    required: true
    evidence: [production-callsite, production-behavior]

  - id: audio.spend_policy_block
    required: true
    evidence: [production-callsite, production-behavior]

  - id: audio.spend_policy_no_recovery
    required: true
    evidence: [production-behavior]

  - id: selfbuild.runtime_watch_isolation
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfbuild.registered_root_staging
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfbuild.root_identity
    required: true
    evidence: [production-behavior, artifact]

  - id: selfbuild.live_root_immutable
    required: true
    evidence: [production-behavior, artifact]

  - id: selfbuild.zip_intake_preserved
    required: true
    evidence: [production-behavior]

  - id: selfheal.work_context_persisted
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfheal.workqueue_repair_action
    required: true
    evidence: [production-mount, production-behavior]

  - id: selfheal.bundle_authority
    required: true
    evidence: [production-mount, production-behavior]

  - id: selfheal.related_scope_control
    required: true
    evidence: [production-mount, production-behavior]

  - id: selfheal.diagnostics_context
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfheal.attachment_lineage
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfheal.contained_staging
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfheal.ticket_task_mapping
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfheal.ticket_evidence
    required: true
    evidence: [production-callsite, production-behavior, artifact]

  - id: selfheal.owner_acceptance
    required: true
    evidence: [production-mount, production-behavior]

  - id: regression.v6661_active_suite
    required: true
    evidence: [production-behavior]

  - id: release.package_hygiene
    required: true
    evidence: [artifact, production-behavior]

  - id: release.shipped_fingerprint_match
    required: true
    evidence: [artifact, production-behavior]

  - id: smoke.tablature_end_to_end
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.selfbuild_end_to_end
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: smoke.selfheal_end_to_end
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount, production-callsite]

  - id: tablature.musical_accuracy
    required: false
    resolution: LIVE_CANARY
```

---

# 19. DEFINITION OF DONE

v6.6.6.2 is ready for owner smoke only when the builder can truthfully hand back a ZIP that supports these statements:

> Hub buttons do what they say.

> A spend-policy refusal is not called a transport failure.

> Audio is priced as audio, not as base64 text.

> `LocAI (This Repo)` stages a contained copy without reloading the app.

> A Build Plan drives Self-Building.

> Work Queue tickets drive Self-Healing.

> Presets describe current workflows and cannot capture yesterday's job state.

> The original repository remains untouched by contained build/repair work.

> The exact ZIP delivered is the exact tree Test Bench qualified.

Then stop.

The owner will run:

1. **Tablature Smoke**
2. **Self Build Smoke**
3. **Self Heal Smoke**

If all three pass, v6.6.6.2 has done its job and the next build can be the real Gemini self-build attempt.
