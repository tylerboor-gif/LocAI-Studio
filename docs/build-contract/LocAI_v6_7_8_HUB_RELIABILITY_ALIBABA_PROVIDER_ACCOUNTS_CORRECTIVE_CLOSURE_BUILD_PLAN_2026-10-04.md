# LocAI v6.7.8 — Hub Reliability, Alibaba Productionization, Provider Accounts, Composer Parity Corrective Closure Build Plan

**Target version:** `6.7.8`  
**Plan date:** 2026-10-04  
**Builder:** Cloud-Sol  
**Baseline authority:** exact **v6.7.7 corrective reissue** only  
**Release character:** full corrective + provider expansion release. **Nothing in this plan is optional or trim-to-fit.**

---

# 0. PURPOSE

v6.7.8 has one overriding product objective:

> **Make the Hub work like a product, not an approval/debugging simulator.**

The owner experience must move toward:

> **“Give me [deliverable]” → resolve the real unknowns once → Approve & Run → LocAI handles execution, retries, continuation, eligible failover, checkpoints, verification and packaging unless genuinely new authority, new money, or human judgment is required.**

v6.7.7’s deterministic qualification was honest about what it proved, but the first real Three.js execution canary exposed production-path defects that those tests did not catch. Several of the existing tests actually preserve the wrong recovery semantics. This build must correct the product and the tests; **do not preserve a green lie.**

This release also completes the already-approved v6.7.8 non-Hub scope discovered after the v6.7.7 reissue:

1. Hub execution/recovery reliability closure.
2. Mission Control UX cleanup around the failed canary.
3. Accounts / Connections visual and truth cleanup.
4. Projects / Roundtable composer parity fixes.
5. Alibaba workspace/profile management.
6. Alibaba/Qwen/Wan curated model productionization using the provider facts already captured by the owner.
7. Provider API Console paging / expandable responses / pricing ingestion.
8. Core-memory parity for DeepSeek, Z.ai/GLM and Alibaba/Qwen text families.
9. Exact pricing / lifecycle / capability truth for every model touched here.
10. Docs, release notes, targeted regressions, one final deterministic qualification, clean package.

Do **not** defer any of the above because Hub is larger than expected. The build may be phased and checkpointed, but the delivered `6.7.8` package must contain the full scope.

---

# 1. BASELINE, AUTHORITY AND BUILD DISCIPLINE

## 1.1 Exact baseline

Start from the **v6.7.7 corrective reissue**, not the original v6.7.7 package and not any earlier 6.7 tree.

Canonical baseline facts:

- Root in the prior cloud build: `/workspace/LocAI-studio_v6.7.7`
- Branch lineage: `v6.7.7-corrective`
- Final corrective commit: `2d7f36c48011ab124ba290c77ebea63b56d04d86`
- Promoted qualification run: `bench_muu6lfog`
- Canonical source: **1221 files**
- Canonical source SHA-256: `d1c484e37a8d596ddeb54b5719b9d037f5b8aa7e7c9d4d955cdbb18468ce6585`
- Delivery-only corrective repackage ZIP SHA-256: `5e29b45083e15a47424b84ed3462df9321ea149fd2548c946e43c184a8228709`
- Version remains `6.7.7` in that baseline; this build advances it to `6.7.8`.

The v6.7.7 reissue had 54/54 claims and all 16 permanent release-blocking suites green, with no paid/provider/browser/devserver/Three.js live smoke. Owner live certification and Self-Build were explicitly unearned.

## 1.2 Stable cloud tree

Use a stable rooted cloud working tree. No `/tmp` source tree, no overlay-only work, and no disposable working directory that vanishes on a turn/tool ceiling.

Checkpoint meaningful phases in Git and maintain a durable bundle/resume artifact so work can resume without repeating completed phases.

## 1.3 Testing cost

Cloud-Sol performs **zero paid provider calls**.

Do not call OpenAI, Anthropic, Google/Gemini, xAI, Alibaba or any other paid inference/generation endpoint to make tests pass.

Allowed during development:

- deterministic fixtures;
- mocked/fake fetch;
- request-shape tests;
- production call-site tests with mocked provider responses;
- mounted component tests;
- source/static assertions where appropriate;
- typecheck;
- build;
- Test Bench / deterministic release suites.

The owner performs browser/live/provider smokes after delivery.

## 1.4 No provider-doc expedition

The relevant Alibaba facts are frozen into this plan from owner-captured first-party Model Studio docs and console evidence. **Do not spend build time rediscovering them on the web.**

Source reality may reveal an implementation contradiction. If so:

- prefer current source truth for what LocAI already does;
- use this plan as the provider-contract target;
- if the contradiction is material and cannot be reconciled without guessing, record it explicitly rather than inventing a provider fact.

## 1.5 Design precedence

For UI work, use this order:

1. current implementation reality;
2. this build plan;
3. current reusable LocAI components/tokens;
4. recent owner-approved screenshots/current patterns;
5. `LOCAI_UI_UX_SKILL.md`;
6. `LOCAI_DESIGN_SYSTEM.md`;
7. stale/archived design contracts.

The UI/UX skill and design system are living fallback guidance, not immutable contracts.

Important current principles:

- compact, information-rich layout;
- glass/translucent surfaces with readable contrast;
- progressive disclosure instead of giant control rows;
- one obvious primary action;
- secondary actions visually quieter;
- dark and light are both real themes;
- visible controls must be honest and reachable;
- avoid giant empty cards, repetitive full-width button rows and generic enterprise-dashboard composition;
- “it compiles” is not visual acceptance.

## 1.6 Preserve proven systems unless this plan names the seam

Do not rearchitect unrelated systems.

Especially preserve:

- v6.7.4 LocAI Source production plumbing and cache/receipt work;
- v6.7.5 dynamic Hub output-budget logic and Unknown-spend authority;
- v6.7.6 mounted-body exclusion and execution-contract propagation;
- provider execution adapters except where this plan directly repairs lifecycle/egress/recovery behavior;
- Runtime II verification semantics except where this build’s end-to-end Hub proof needs truthful attempt/error data;
- local/project files as canonical state;
- execution environments as contained copies, not canonical state;
- provider availability ≠ LocAI support;
- telemetry, receipts, pricing provenance and ledger capture wherever technically available.

---

# 2. RELEASE SUCCESS CONTRACT

v6.7.8 is not complete merely because a Three.js fixture unit test passes.

The release must satisfy all of these truths simultaneously.

## 2.1 Hub product truth

After **Approve & Run**, a job may interrupt the owner only for:

1. **genuinely new authority** that was not already approved;
2. **new spend exposure** beyond an owner-approved boundary;
3. **human judgment** that cannot be safely inferred.

Everything else is Hub’s responsibility:

- retry;
- continue;
- recreate remote execution state;
- fail over to an already-authorized eligible squad seat;
- preserve workspace/checkpoint;
- preserve attempt history;
- verify;
- repair;
- settle receipts;
- package.

A recoverable provider/runtime event must not masquerade as failure or owner authority.

## 2.2 Execution truth

For every attempt, LocAI must know and preserve separately:

- logical task owner;
- actual execution seat;
- provider;
- model;
- execution environment;
- attempt ID;
- checkpoint lineage;
- start/end;
- spend;
- tool activity;
- files read/changed;
- exact failure/finish reason;
- verification outcome.

The UI, ledger and provenance must read from the same attempt truth.

## 2.3 Alibaba truth

For each Alibaba model touched here, LocAI must have one exact profile describing only that model’s:

- provider/deployment route;
- region availability;
- input modalities;
- output modalities;
- context/output limits where known;
- reasoning/sampling behavior where known;
- tools/function calling where known;
- transport family;
- streaming/stateful behavior;
- creative parameters where applicable;
- pricing authority/freshness;
- lifecycle;
- surface eligibility.

No capability or price may bleed from a sibling model.

## 2.4 Visual truth

The changed surfaces must look intentional, not merely technically rearranged.

This includes:

- Mission Control action hierarchy;
- Accounts/Connections glass hierarchy;
- Available Balance presentation;
- Projects/Roundtable composers;
- status pills;
- worker lane attribution;
- provider/model accent attribution.

---

# 3. POST-v6.7.7 DEFECT LEDGER — SOURCE-GROUNDED HUB ROOT CAUSES

The following are not speculative UX complaints. They were reproduced by the owner’s Three.js canary and then traced into the v6.7.7 source.

---

## 3.1 P0 — Recovery creates a “Franken-worker”

### Owner-visible failure

During the Three.js canary:

- GPT-6.1 Sol failed;
- Gemini 3.8 Flash took recovery work;
- the recovery task still appeared in GPT’s Implementer swimlane;
- live color/accent remained GPT/Implementer colored;
- timeline time was attributed against the wrong lane;
- spend did not land against Gemini correctly;
- later Claude Sonnet 5.5 recovered Gemini’s UI/UX task but appeared inside Gemini’s lane with inherited attribution.

### Current source cause

In `src/utils/hub.ts`, `runTask()` resolves:

- `declaredRole = job.roles.find(r => r.id === task.roleId)`;
- when `task.workerOverride` exists, the code spreads the entire original role and swaps only:
  - `provider`;
  - `model`;
  - `executionEnvironmentId`;
  - optional local resource.

Conceptually:

```ts
const role = task.workerOverride
  ? {
      ...declaredRole,
      provider: task.workerOverride.provider,
      model: task.workerOverride.model,
      executionEnvironmentId: task.workerOverride.environmentId,
    }
  : declaredRole;
```

That means the replacement inherits the original seat’s:

- role ID;
- role name;
- tools;
- `canWrite`;
- ceiling;
- brief;
- role-level configuration;
- UI lane identity.

The code already exposes both `logicalRoleId` and `executionRoleId` in `ActiveAttempt`, but because the replacement object retains the original role ID, those concepts collapse back together.

### Required repair

Recovery must select a **real execution seat**, not mutate the original seat.

Introduce/normalize one execution-seat resolution function that returns the complete authorized Hub role for the actual attempt.

The task keeps:

- `task.roleId` = logical task owner / original assignment.

The attempt keeps:

- `WorkerAttempt.roleId` = actual execution seat ID.

The live attempt keeps:

- `logicalRoleId` = task owner;
- `executionRoleId` = actual execution seat.

A replacement from the existing crew must use that replacement seat’s full:

- role ID/name;
- provider/model;
- tools;
- write authority;
- role budget;
- execution environment;
- role config;
- brief/recommendation provenance.

Do not create a replacement by provider/model-swapping onto the original role.

### Acceptance

A deterministic fixture:

1. assigns a task to GPT Implementer;
2. causes GPT attempt 1 to stop;
3. selects Gemini UI/UX or another authorized seat as replacement;
4. proves:
   - task logical owner remains GPT Implementer;
   - attempt executor is Gemini’s actual role ID;
   - Gemini tools/config/ceiling are used;
   - GPT tools/config/ceiling are not inherited;
   - UI lane, live chip, timeline, receipts and spend all identify Gemini for attempt 2.

Repeat with Claude as a second replacement to prove no provider-specific shortcut.

---

## 3.2 P0 — `acquireLease()` mutates logical task ownership

### Current source cause

`src/utils/buildLedger.ts` already has the right conceptual split:

- `TaskLedger.roleId`;
- `WorkerAttempt.roleId`.

But `acquireLease()` currently mutates the task ledger:

```ts
t.provider = worker.provider;
t.model = worker.model;
t.roleId = worker.roleId;
```

That makes the task’s durable logical identity drift every time a replacement acquires it.

### Required repair

Separate:

- **logical assignment** fields;
- **latest/current attempt** fields.

`TaskLedger.roleId` must remain the logical task owner.

Current provider/model/executor comes from `latestAttempt(task)` or explicit current-attempt fields that do not overwrite logical ownership.

Migrate existing ledger records safely.

No historical attempt is deleted or rewritten.

### Acceptance

After two failovers:

- logical task owner is unchanged;
- three `WorkerAttempt`s remain;
- each attempt retains its actual executor/provider/model;
- current executor is derived from latest live attempt;
- provenance can reconstruct the full lineage.

---

## 3.3 P0 — Recovery candidate selection is model-centric instead of seat-centric

### Owner-visible failure

The recovery modal became a long “choose a model” roulette wheel containing many models/providers, even though the job already had an authorized squad.

### Current source cause

`src/utils/buildCrew.ts::eligibleReplacements()` iterates every provider catalog and every model:

```ts
for (const [provider, models] of Object.entries(args.catalogs)) {
  for (const m of models) {
    ...
  }
}
```

`ReplacementCandidate` is fundamentally:

- provider;
- model;
- environment;

rather than:

- actual squad seat;
- provider/model/environment as properties of that seat.

`evaluateHubReplacements()` then evaluates those model candidates against the **original role**.

### Required repair

Create one recovery decision hierarchy:

1. **same execution seat** continuation/retry when semantically correct;
2. **existing approved squad seats** that satisfy the task’s capability/tool/write/environment requirements;
3. only then, an explicit advanced path:
   - `Add fallback worker…`
   - sourced from the qualified global roster;
4. user picker only when actual human choice/authority is required.

The default recovery UI must not dump the global model catalog on the owner.

Cost-aware ranking remains useful, but ranks **eligible seats**, not arbitrary models.

Ranking inputs:

- exact task requirements;
- full seat capabilities;
- write authority;
- required tools;
- execution environment support;
- remaining seat/job budget;
- projected continuation reservation;
- prior attempts in this recovery lineage;
- known/Unknown price authority;
- provider readiness.

### Acceptance

A three-seat job with 50 global models must present at most those three job seats in ordinary recovery, unless `Add fallback worker…` is explicitly opened.

---

## 3.4 P0 — Attempt truth exists but UI/spend do not consistently use it

### Owner-visible failure

During recovery:

- Gemini appeared in GPT’s swimlane;
- Gemini runtime appeared against GPT’s timeline;
- live chip used wrong provider/role accent;
- Gemini’s task charge was absent/misattributed in the spend scoreboard.

### Current source cause

The code already has `WorkerAttempt` with:

- role ID;
- provider;
- model;
- timing;
- spend;
- outcome;
- tool/file activity;
- resumed-from attempt.

But multiple UI and settlement paths still key off:

- `task.roleId`;
- `role.id` derived from the Franken-worker.

Examples include worker inspectors, swimlane filtering, spend-by-role settlement and task selection.

### Required repair

One truth hierarchy:

**Task**  
→ logical unit of work / owner assignment

**Execution seat**  
→ actual complete squad member configuration

**WorkerAttempt**  
→ actual provider/model/environment invocation

**Checkpoint**  
→ durable LocAI-owned continuation state

**Provider session/environment**  
→ disposable remote runtime

Use `WorkerAttempt` / current active attempt to drive:

- live board placement;
- provider/model live chip;
- lane accent;
- timeline bar;
- active runtime label;
- per-seat spend;
- receipts;
- recovery history;
- Task Inspector attempt history;
- provenance.

Task-level spend aggregates all attempts.

Job spend aggregates all task attempts plus job-level planning/review calls.

### Acceptance

No UI element may infer current executor from `task.roleId` after a replacement exists.

---

## 3.5 P0 — Antigravity terminal states collapse into fake “owner authority”

### Owner-visible failure

Gemini execution stopped and Hub surfaced `Waiting for authority` even though the underlying condition was not necessarily a new owner decision.

### Current source cause

`src/utils/providerExecution.ts` currently treats a broad set of states together:

- `incomplete`;
- `failed`;
- `terminated`;
- `requires_action`;
- `max_tokens`;
- `tool_confirmation`;
- `requires_confirmation`;
- `budget_reached`;

and throws a shared message:

> `Execution did not complete (...); checkpoint retained; consequential actions require owner permission`

It classifies only confirmation-like states as `waiting-authority`; many others become `invalid-config`.

Then `src/utils/hub.ts` explicitly maps:

- `invalid-config`;
- `credential-required`;
- `waiting-authority`;

into a `waiting-authority` holdpoint.

That manufactures an owner-approval state from unrelated provider/runtime states.

### Required repair

Define an exact execution terminal-state taxonomy.

At minimum:

| Provider/runtime result | LocAI semantic class | Default action |
|---|---|---|
| `requires_action`, `tool_confirmation`, `requires_confirmation` where a consequential action truly needs approval | `waiting-authority` | stable owner holdpoint |
| credential/permission missing | `credential-required` or `provider-account-config` | fail over if another already-authorized seat can proceed; otherwise stable setup holdpoint |
| `incomplete` because output/token allowance | `execution-incomplete` / `execution-allowance` | continue same environment when possible |
| `max_tokens` | `truncated` / `execution-allowance` | continuation, not owner authority |
| `budget_reached` inside provider-native session budget | `execution-budget` | continue only if already-approved job/seat wallet permits a new reservation; otherwise spend holdpoint |
| `failed` | provider exact failure class | retry/failover/repair based on evidence |
| `terminated` | `runtime-terminated` | recreate runtime from durable checkpoint if safe |
| provider 429/quota | `usage-limit` | bounded retry or eligible failover |
| provider 5xx/network | `transport` | bounded retry then eligible failover |
| local adapter/programming defect | `adapter-defect` / `internal-error` | fail closed as product defect; never call it transport |
| owner stop | `owner-pause` | stable checkpoint |
| deterministic verification failure | `verification` | artifact repair loop |

`Waiting for authority` must mean actual authority.

### Acceptance

A deterministic table-driven test must inject every state above and prove the lifecycle/action.

---

## 3.6 P0 — Generic failure classification lies by default

### Current source cause

`src/utils/hubFailure.ts::classifyHubFailure()` ends with:

```ts
return 'transport';
```

An arbitrary programming exception that matches no earlier regex can therefore become a provider transport failure.

It also classifies broad words such as `invalid` / `unsupported` as `invalid-config`, which later may become owner authority.

### Required repair

Add explicit classes including:

- `invalid-request`;
- `provider-account-config`;
- `adapter-defect`;
- `internal-error`;
- `runtime-stale`;
- `runtime-terminated`;
- `execution-incomplete`;
- existing transport/timeout/usage/etc.

The fallback must be an honest local/unknown error class, not `transport`.

Only classify `transport` when transport evidence exists.

Structured `ProviderExecutionError.evidence.failureClass` remains authoritative when present.

### Acceptance

Unknown thrown `Error('unexpected token in local adapter')` may not become `transport` or `waiting-authority`.

---

## 3.7 P0 — Exact provider error evidence is stored but hidden

### Owner-visible failure

GPT “failed for unknown reasons.”

### Current source cause

The provider execution error already carries evidence such as:

- provider;
- environment;
- stage;
- HTTP status;
- provider type/code;
- message;
- request ID;
- failure class;
- retryability.

Hub stores `task.executionError`.

The Task Inspector does not consistently render this useful evidence.

### Required repair

Task Inspector gets one compact failure/attempt evidence section.

For a failed/stopped attempt show:

- provider + model;
- execution environment;
- stage;
- HTTP/provider status/code when available;
- request ID when available;
- whether provider request started;
- normalized failure class;
- exact safe provider message;
- retryability;
- spend settled/Unknown;
- files/checkpoint retained;
- recovery decision and why.

Do not expose secrets, API keys or raw unsafe payloads.

Diagnostics export must include the same normalized evidence.

### Acceptance

No production execution attempt may be labeled simply “failed” when structured execution evidence exists.

---

## 3.8 P0 — Claude file upload conflates canonical path with provider filename

### Owner-visible failure

Claude Managed Agent recovery failed immediately with HTTP 400:

> filename includes a forbidden character

The attempted file name was a LocAI canonical path such as `workspace/PROVENANCE.md`.

### Current source cause

`src/utils/providerExecution.ts` uploads:

```ts
form.append('file', blob, file.name)
```

and the same `file.name` is also used to construct the desired managed-agent mount path:

```ts
mount_path: `/mnt/session/uploads/${file.name}`
```

This conflates:

1. LocAI canonical workspace path;
2. provider multipart upload basename;
3. remote sandbox mount path.

Anthropic’s Files API does not accept `/` or `\` inside the provider filename.

### Required repair

Introduce a provider-egress file-name map.

For every execution input preserve:

```ts
{
  canonicalPath,
  providerFilename,
  providerFileId,
  mountPath
}
```

Requirements:

- canonical path stays unchanged in LocAI;
- provider filename is a legal basename;
- collisions are deterministic and collision-safe;
- extension is preserved;
- mapping is stable for receipts/provenance;
- remote mount recreates the intended directory/path hierarchy.

Example:

```text
workspace/foo/index.js
  → provider filename: index__<stable-short-hash>.js
  → provider file id: file_...
  → mount path: /mnt/session/uploads/workspace/foo/index.js
```

This should be a reusable provider-egress helper, not a one-off Claude string replacement.

Add provider-specific basename constraints only where needed.

### Acceptance

Fixtures must include:

- `workspace/PROVENANCE.md`;
- `src/foo/index.js`;
- `src/bar/index.js`;
- Unicode-safe legal names;
- collision cases.

Claude request shape must contain legal upload filenames while preserving correct remote mount paths.

---

## 3.9 P0 — Remote execution environments are treated as durable instead of disposable

### Risk

LocAI persists provider environment IDs and may reuse them based on model/environment/policy hash without first proving the remote object is still alive.

This can break resumed jobs after provider TTL expiry or external cleanup.

This was not proven as the original GPT canary’s first failure, so do **not** rewrite history and claim it was. It is nevertheless a real source reliability gap exposed by the same path.

### Product rule

> **LocAI checkpoint is canonical. Provider runtime is a disposable cache.**

### Required repair

Before reusing a persisted execution environment/session:

1. validate the remote object;
2. if alive and policy-compatible, reuse;
3. if 404/expired/terminated/stale, discard the remote ID;
4. provision a fresh environment;
5. rematerialize authorized inputs from LocAI’s checkpoint;
6. continue automatically;
7. preserve the prior attempt/session in history.

Implement the appropriate lightweight validation for:

- OpenAI Hosted Shell containers;
- Gemini Antigravity environments/interactions;
- Claude Managed Agent sessions/environments;
- any shared execution state touched by this same abstraction.

Do not bill a second model run merely to test whether an environment exists.

### Acceptance

A fixture with a saved stale OpenAI container ID must recreate it without owner interaction and continue from the same LocAI checkpoint.

---

## 3.10 P0 — OpenAI Hosted Shell prerequisites are not productized

### Owner-visible problem

The owner had to leave LocAI, find OpenAI organization **Data controls → Hosted tools → Container network mode**, and allowlist `registry.npmjs.org` manually for the Three.js canary.

The job-level control alone did not explain that there can also be a provider-account prerequisite.

### Required repair

Do not pretend LocAI can modify organization-level OpenAI policy when it cannot.

Instead:

- keep LocAI’s execution allowlist as the job authority;
- distinguish **LocAI approved destinations** from **provider-account prerequisite**;
- for Node package access, surface `registry.npmjs.org` as the expected package-registry destination;
- execution preflight must say whether LocAI’s local contract is ready and whether provider-side policy is:
  - verified;
  - not introspectable;
  - rejected by provider on last attempt;
- a provider rejection caused by org network policy becomes `provider-account-config`, not mystery `transport`;
- if another already-authorized seat can satisfy the task without new authority, cost-aware recovery may continue automatically;
- otherwise create a **stable setup holdpoint** that says exactly what provider setting blocked it and that the job/checkpoint is safe.

No popup storm.

The future intelligence governor may make this guidance smarter, but 6.7.8 must make the current path intelligible now.

---

## 3.11 P0 — Recovery test suite protects broken behavior

### Current evidence

`tests/recovery-review/cost-aware-failover.ts` currently contains assertions that intentionally expect:

- an `invalid-config` provider execution problem to derive `waiting-authority`;
- recovered execution semantics to remain tied to the original role model.

These expectations are now product-invalid.

### Required repair

Rewrite the tests to protect the corrected semantics.

Rule:

> **Do not preserve a green lie.**

Do not weaken or delete meaningful recovery coverage. Replace stale expectations with stronger end-to-end assertions.

---

# 4. HUB RECOVERY STATE MACHINE — REQUIRED FINAL BEHAVIOR

Implement one production recovery authority used by:

- automatic recovery;
- resume;
- manual “Resume with…”;
- recovery modal;
- Build Crew policy;
- Task Inspector;
- Board/live state;
- diagnostics.

## 4.1 Recovery order

For each stopped attempt:

1. classify exact cause;
2. determine whether LocAI checkpoint is valid;
3. if same-seat continuation/retry is semantically correct and within approved authority:
   - do it automatically;
4. if runtime is stale:
   - recreate runtime and continue same seat automatically;
5. if same seat is no longer appropriate:
   - rank other **existing approved squad seats**;
6. if an existing seat is eligible and spend remains within approved authority:
   - automatically choose under Cost-aware policy;
7. if no existing seat is eligible:
   - stable holdpoint;
   - advanced owner action may add a new fallback worker;
8. only ask the owner when new authority/money/judgment is actually needed.

## 4.2 Same-seat retry limits

Retain bounded retry discipline.

Do not create infinite retry loops.

Recommended semantic defaults:

- transport/timeout: retry same seat once;
- rate limit: one bounded retry if retry-after/headroom permits, else eligible failover;
- empty completion: one retry;
- truncated/max token: one continuation;
- stale runtime: recreate once from checkpoint;
- deterministic invalid request/adapter defect: no blind retry;
- verification failure: bounded targeted artifact repair;
- provider-account config: no blind retry until configuration changes; failover if another seat can continue.

Persist recovery attempt counts by **failure class + execution seat**, not only logical role.

## 4.3 Holdpoint honesty

A holdpoint is not a failed job.

Use explicit states such as:

- `Recovering`;
- `Waiting for provider setup`;
- `Waiting for spend authority`;
- `Waiting for owner decision`;
- `Paused safely`;
- `Blocked — product defect` only when appropriate.

When held:

- checkpoint retained;
- outputs retained;
- spend retained;
- receipts retained;
- task not falsely marked complete/failed;
- UI explains exact next action.

---

# 5. HUB BOARD / TIMELINE / SPEND / PROVENANCE ATTEMPT TRUTH

## 5.1 Swimlane placement

WBS logical ownership and live execution are separate concepts.

Recommended board behavior:

- plan card may retain original assigned role;
- current live attempt card appears in the **actual execution seat’s swimlane**;
- recovery card may include a small lineage note:
  - `Recovery for GPT Implementer task`;
- prior attempt remains visible in history/timeline, not moved retroactively.

## 5.2 Timeline

Timeline bars derive from actual `WorkerAttempt.startedAt/endedAt`.

A Gemini attempt may not consume GPT’s timeline bar.

A Claude attempt may not consume Gemini’s bar.

## 5.3 Live chip / accent

The live chip at the mission header uses:

- actual active attempt provider/model;
- actual execution seat accent;
- actual running state.

Not logical task owner.

## 5.4 Spend

Fix all settlement/display paths so:

- actual inference/execution spend is attributed to the actual attempt executor;
- `spendByRole` means execution-seat spend;
- task spend aggregates all attempts;
- job spend aggregates all task attempts and job-level calls;
- logical task owner is still retained separately;
- Unknown remains Unknown;
- no double counting after retry/reuse;
- recovery does not erase original attempt spend.

## 5.5 Receipts and provenance

Receipts must carry:

- task ID;
- logical role ID;
- execution role ID;
- provider/model;
- environment ID/type;
- attempt ID;
- recovery lineage / resumed-from attempt;
- request ID where available;
- actual/estimated/Unknown spend authority;
- tool/runtime receipts.

---

# 6. MISSION CONTROL UX CLOSURE

This is a product UX correction, not a radical Hub redesign.

## 6.1 Status pills

Move **Spend details** into the same compact status cluster as:

- `1 blocked`;
- `Needs your attention`;
- other job-level state pills.

Do not leave it floating as unrelated metadata.

## 6.2 Header action sizing/hierarchy

The owner specifically called out:

- `Discard draft`;
- `Diagnostics`;
- `Revise setup`;
- `Revise plan`;
- primary `Plan` / `Approve & Run` / execute action

as visually inconsistent in size.

Required result:

- all actions use one shared height, radius, typography and horizontal rhythm;
- **primary action remains visually distinct and filled**;
- secondary actions share one consistent quiet/ghost treatment;
- danger/destructive meaning may use semantic accent, but not a random geometry;
- no one-off tiny text buttons next to oversized pills.

Do not flatten the primary action into the same visual weight as everything else.

## 6.3 Plan/DAG action layout

The v6.7.7 corrective moved controls but left:

- big rows;
- indented buttons;
- orphaned explanatory subtext;
- controls that appear bound to arbitrary row/column scaffolding.

Repair the information hierarchy instead of shuffling those elements again.

Required direction:

- task/DAG is the primary canvas;
- job actions are one compact action cluster;
- explanatory microcopy belongs immediately with the control/status it explains;
- avoid full-width rows solely to hold one button;
- use natural alignment / small clusters / contextual disclosure;
- preserve accessibility and clear labels.

## 6.4 Execution environment visibility at crew stage

The later Plan screen does show resolved environments, so the initial complaint was partly premature.

Still add a **quiet capability/environment indicator** in the Crew stage so the user can see that a worker is eligible for:

- OpenAI Hosted Shell;
- Gemini Antigravity;
- Claude Managed Agent;
- etc.

This is informational, not another giant configuration panel.

Do not duplicate Run Setup.

## 6.5 Mission Control draft layout — 2×2

The draft job-creation middle section should be:

| Left | Right |
|---|---|
| Sources & context | Run setup |
| Build From Plan | Resilience / Build Crew |

Rules:

- balanced 2×2 desktop composition;
- natural content height;
- no giant Sources pane beside a vertically stacked right tower;
- collapse to one column at narrow widths;
- preserve every existing control and authority;
- no functionality hidden merely for symmetry.

---

# 7. ACCOUNTS / CONNECTIONS VISUAL + FINANCIAL-TRUTH CLOSURE

v6.7.7’s Account hybridization landed functionally but only partially visually.

## 7.1 One shared account-pane visual primitive

All provider-account widgets must use the same current translucent/glass pane grammar.

Legacy GPT/Gemini/xAI/etc. cards may not remain visibly opaque enterprise cards while DeepSeek/Z.ai/Alibaba use the newer translucent treatment.

Normalize:

- pane background/transparency;
- border;
- radius;
- inner padding;
- title typography;
- body typography;
- mono metadata;
- row spacing;
- compact buttons/links;
- dark/light behavior.

Preserve provider-specific content.

Do not make every page identical in information; make the **visual chassis** coherent.

## 7.2 Available Balance is a compact status block, not a giant empty widget

Current provider pages often render a nearly empty “Available Balance” card as a full widget.

Required behavior:

- if authoritative provider balance exists, show concise amount + freshness + refresh/source;
- if provider exposes no trusted balance endpoint, show compact:
  - `Balance unavailable from supported API`;
- if stale, label stale;
- if unknown, show Unknown;
- never render `$0.00` merely because no data exists.

Use the space for useful provider-specific information rather than an oversized blank card.

## 7.3 xAI negative-balance defect

Owner observed approximately `-$8.29` despite a strongly positive xAI prepaid balance.

Source audit found a concrete risk in `src/utils/management.ts::getCreditBalance()`:

- if authoritative `total` is absent;
- LocAI reconstructs a fallback by summing `changes` and negating them;
- that diagnostic transaction reconstruction can look like an authoritative negative balance.

Required repair:

- authoritative provider total wins;
- if authoritative total is unavailable/malformed, **do not present reconstructed transaction history as current balance**;
- diagnostic transaction history may remain visible separately;
- current balance becomes `Unknown`/`Unavailable` with an explanation and freshness;
- never transform provider purchases/spend rows into a fake authoritative negative credit balance.

Add deterministic fixtures for:

- authoritative positive total;
- authoritative zero;
- malformed total;
- missing total + transaction history;
- purchase/spend signs;
- stale response.

## 7.4 Connections page visual parity

v6.7.7 fixed several structural items but the owner’s post-reissue review still found the Connections surface visually outside the new account language.

Required result:

- same full-height/bounded viewport behavior as other Account routes;
- same translucent pane hierarchy;
- no redundant page title/header;
- standard quiet Account rail/siderail slot;
- no cop-out empty strip that visually breaks the page;
- retain full provider connection cards and global operator widgets.

No need to invent settings controls merely to fill the right rail.

## 7.5 Global widget deduplication remains one truth

Preserve the v6.7.7 rule:

- global widgets live once;
- do not duplicate one “master” widget eight times because it used to exist on eight provider pages.

Keep one canonical global instance for things such as:

- Repository;
- Core system prompts;
- Memory/global diagnostics where designated;
- global model discovery/controller where applicable.

Provider-specific API Consoles remain provider-specific.

## 7.6 Core system prompts

Preserve four canonical global prompt authorities and legacy-provider override compatibility.

Do not reintroduce repeated `Chat & Code` prompt blocks.

---

# 8. PROJECTS / ROUNDTABLE COMPOSER PARITY

The v6.7.7 post-reissue screenshots show the relocated LocAI Source controls still causing inconsistent composer geometry.

## 8.1 Visual grammar

Projects and Roundtable should use the **Interact composer’s geometry**, not copy all of its controls.

Specifically:

- prompt text field remains the main composer region;
- beneath it, one centered control/subtext row;
- LocAI Source quick control sits on the same row as conversation-context controls;
- all chips/options/subtext are horizontally centered under the text field;
- wrap cleanly on narrower width.

Projects retains its actual context controls:

- `This turn`;
- `Recent`;
- `Everything`;
- current Project-specific context summary.

Roundtable retains its actual context controls:

- continuation/history choices currently used by Roundtable;
- LocAI Source;
- its existing room/file context indicators.

## 8.2 Explicit non-goal

Do **not** copy fake Interact-only controls into Projects/Roundtable.

Do not add:

- phony prompt drawers;
- export controls;
- controls with no Project/Roundtable meaning;
- “global composer” behavior.

This is layout parity, not v6.9 global-composer work.

## 8.3 Roundtable central chat overlap

The owner observed the Roundtable conversation disappearing behind the composer after the new row was introduced.

Fix the actual scroll/height/padding contract so:

- final message remains reachable;
- composer never covers conversation content;
- resizing/wrapping the bottom controls does not change scroll truth;
- bottom safe space derives from the real composer height rather than a hard-coded guess.

Add a mounted layout/structure regression proving the conversation scroll region accounts for the composer.

---

# 9. PROVIDER API CONSOLE — PAGING, LARGE RESPONSES, FRESH PRICING

The Alibaba `/api/v1/models` response is large enough that the current single raw preformatted window is inadequate.

The current safety boundary is correct:

- read-only GET only;
- provider namespace only;
- no hosts/traversal/query credentials;
- Alibaba resolved through the configured regional workspace proxy;
- raw provider availability does not auto-qualify models.

Preserve that.

## 9.1 Paging

Add provider-console paging support without weakening path safety.

Requirements:

- presets may define provider-specific paging mechanics;
- no arbitrary host;
- query parameters are generated by trusted provider-console code, not pasted raw credentials/hosts;
- visible page/continuation controls;
- preserve raw response exactly;
- append/replace mode clearly labeled;
- no model registration as a side effect.

For Alibaba specifically, support walking the raw model catalog beyond the first response/page if the provider exposes pagination fields/tokens.

Do not force the user to manually edit unsafe query strings.

## 9.2 Expandable raw response

The response window must support:

- compact default preview;
- `Expand` / `Open large` or equivalent;
- copy;
- selectable raw text;
- vertical scrolling;
- long-line wrapping;
- provider status/freshness;
- response size / page count where useful.

Do not silently truncate valid JSON at 20,000 characters.

If a safety cap is necessary, clearly say the raw response is truncated and provide a bounded download/copy path.

## 9.3 Pricing ingestion

Where a provider API response supplies concrete price metadata:

- feed it through the canonical pricing ingestion path;
- record provider/model/unit;
- record source path;
- record retrieval timestamp/freshness;
- update **Global Ledger → Published Pricing**;
- never overwrite a newer/higher-authority exact source with weaker data;
- never infer sibling pricing.

Availability and authorization metadata alone do not establish price.

---

# 10. ALIBABA REGIONAL PROFILE / WORKSPACE MANAGEMENT

## 10.1 Owner decision

The existing Tokyo workspace is working from the owner’s U.S. home. A Virginia key is **not required** merely because the owner is physically in the U.S.

Reasons a second regional profile may still be useful later:

- model availability differs by region;
- price differs by region;
- latency;
- data residency/egress preference;
- redundancy;
- provider regional service differences.

v6.7.8 must **preserve Tokyo** and make LocAI capable of multiple saved Alibaba deployment profiles.

## 10.2 Do not provision Alibaba infrastructure

LocAI should **not** create Alibaba cloud workspaces or API keys in this build.

Management-plane Alibaba credentials would be substantially more powerful than the inference credential.

LocAI’s job is:

- save profile metadata;
- save/reference the appropriate inference key;
- validate;
- discover;
- switch active profile;
- show region/workspace/endpoint truth;
- provide guided console links where useful.

## 10.3 Profile schema

Move Alibaba away from a single implicit `region + workspaceId + one key` config toward named profiles.

A profile should be able to represent at minimum:

```ts
interface AlibabaProfile {
  profileId: string;
  label: string;
  region: string;
  deploymentScope: string;
  workspaceId: string;
  apiHost: string;
  keyRef: string;
  billingPlan?: string;
  lastValidated?: number;
  lastModelSweep?: number;
  active: boolean;
}
```

Do not duplicate the raw key into every profile record if existing credential storage can reference it safely.

Migration:

- existing Tokyo config becomes one named profile automatically;
- no re-entry required;
- no key loss;
- active profile remains Tokyo.

Recommended default label:

- `Tokyo · ap-northeast-1`

## 10.4 Region is part of identity

Every Alibaba request/receipt/provenance record touched here should preserve:

- profile ID;
- region;
- deployment scope;
- workspace ID;
- resolved upstream host;
- requested model;
- pricing source/freshness.

Physical user location and VPN state are not part of the deployment identity.

---

# 11. FROZEN ALIBABA ENDPOINT / TRANSPORT FACTS

These facts came from the owner-captured first-party Alibaba Cloud Model Studio docs/console and should be used directly.

## 11.1 Tokyo workspace-scoped compatible endpoint

For Japan (Tokyo):

```text
https://{WorkspaceId}.ap-northeast-1.maas.aliyuncs.com/compatible-mode/v1
```

LocAI should still mediate browser calls through its validated same-origin proxy. The direct host is provenance/diagnostic truth, not a reason to reintroduce browser CORS failures.

OpenAI-compatible Chat path:

```text
/compatible-mode/v1/chat/completions
```

OpenAI-compatible Responses path:

```text
/compatible-mode/v1/responses
```

The provider docs explicitly direct workspace-specific domains for newer traffic.

Do **not** resurrect the old legacy Responses URL:

```text
/api/v1/apps/protocols/compatible-mode/v1/responses
```

The owner-captured docs said that legacy Responses path is no longer maintained / not guaranteed and should migrate to `/compatible-mode/v1/responses`.

## 11.2 Transport families are not one fake universal schema

Alibaba exposes multiple API dialects:

1. **OpenAI-compatible Chat**
2. **OpenAI-compatible Responses**
3. **Anthropic-compatible Messages**
4. **DashScope-native APIs**
5. provider-specific image/video task APIs where applicable

Do not flatten all model families onto one transport just because some models speak OpenAI-compatible JSON.

## 11.3 Responses facts frozen from provider docs

The owner-captured Responses documentation exposed:

- `model`;
- `input`;
- optional `instructions`;
- multimodal input;
- reasoning controls where the exact model supports them;
- tools;
- output limits;
- streaming events/usage;
- `previous_response_id` multi-turn continuation;
- provider-side response/session retention/caching behavior;
- web search;
- web extraction;
- code interpreter;
- image/file search;
- MCP/custom functions;
- function calling.

Captured retention fact:

- `previous_response_id` continuation is available for the documented provider lifetime (captured as 7 days in the prior research).

Do not assume every exact Qwen model supports every one of those features.

Use per-model capability profiles.

## 11.4 Chat vs Responses

For the new Qwen text integration:

- treat Responses as the richer preferred modern contract where the exact model/profile is qualified for it;
- keep OpenAI-compatible Chat as an explicit compatibility path where needed;
- do not break currently working Qwen3.8-Flash chat behavior merely to force migration in one shot.

The exact transport chosen per model must be recorded in its support profile.

---

# 12. TOKYO WORKSPACE AUTHORIZATION EVIDENCE

The owner captured all four pages of the Tokyo workspace authorization table. These rows prove **workspace authorization/availability**, not LocAI support and not necessarily price.

Preserve them as provider-discovery evidence.

## 12.1 Native Qwen / Wan authorization rows

### Page 1

| Model | Authorized | Account request rate limit (requests/60s) | Account token rate limit (tokens/60s) |
|---|---|---:|---:|
| `qwen3.8-max` | yes | 30,000 | 5,000,000 |
| `qwen3.8-max-0902` | yes | 30,000 | 150,000 |
| `qwen3.8-flash` | yes | 15,000 | 250,000 |
| `qwen3.8-omni-flash` | yes | 30,000 | 2,000,000 |
| `qwen3.7-plus` | yes | 15,000 | 5,000,000 |
| `qwen3.7-max` | yes | 600 | 1,000,000 |
| `qwen3.7-flash` | yes | 15,000 | 5,000,000 |
| `qwen3.7-flash-2026-07-15` | yes | 15,000 | 5,000,000 |
| `qwen3.6-plus` | yes | 15,000 | 5,000,000 |
| `qwen3.7-plus-2026-05-26` | yes | 60 | 1,000,000 |

### Page 2

| Model | Authorized | Requests/60s | Tokens/60s |
|---|---|---:|---:|
| `qwen3.7-max-2026-05-20` | yes | 60 | 1,000,000 |
| `qwen3.6-flash` | yes | 15,000 | 10,000,000 |
| `qwen3.6-flash-2026-04-16` | yes | 60 | 1,000,000 |
| `qwen-image-2.1-pro` | yes | 20 | — |
| `qwen-image-3.0-pro` | yes | 5 | — |
| `qwen-image-3.0` | yes | 20 | — |
| `wan2.7-i2v` | yes | 300 | — |

### Page 3

| Model | Authorized | Requests/60s | Tokens/60s |
|---|---|---:|---:|
| `wan2.7-t2v` | yes | 300 | — |
| `wan2.7-image` | yes | 300 | 1,000,000 shown by console |
| `wan3.0-video-prime` | yes | 300 | — |

### Page 4

| Model | Authorized | Requests/60s | Tokens/60s |
|---|---|---:|---:|
| `wan3.0-video` | yes | 300 | — |
| `wan2.7-videoedit` | yes | 300 | — |
| `wan2.7-r2v` | yes | 300 | — |
| `qwen3.5-plus-2026-04-02` | yes | 60 | 1,000,000 |
| `qwen-plus-character` | yes | 120 | 5,000,000 |

The console also showed authorized third-party Alibaba-hosted routes such as DeepSeek/Kimi/GLM and HappyHorse entries. Those are addressed below and are **not** part of the LocAI Alibaba production roster for this release.

## 12.2 Discovery vs support

All of the above may be stored as raw provider-discovery/authorization evidence.

Only the curated exact models in §13 become LocAI-supported/selectable in this release.

A raw authorized ID must never automatically promote itself into production support.

---

# 13. CURATED ALIBABA MODEL PRODUCTIONIZATION

This is the approved v6.7.8 model scope.

## 13.1 Qwen text — integrate/qualify

Add exact support profiles for:

- `qwen3.8-max`
- `qwen3.8-flash` — existing profile; audit/modernize, do not duplicate
- `qwen3.8-omni-flash`
- `qwen3.7-plus`
- `qwen3.7-flash`

These are the curated current family set for normal LocAI exposure.

### Authorized but discovery-only / not normal production selectors in this release

Retain as raw provider-discovered IDs unless an exact current support profile is already present and this plan explicitly names it:

- `qwen3.8-max-0902`
- `qwen3.7-max`
- `qwen3.7-flash-2026-07-15`
- `qwen3.6-plus`
- `qwen3.7-plus-2026-05-26`
- `qwen3.7-max-2026-05-20`
- `qwen3.6-flash`
- `qwen3.6-flash-2026-04-16`
- `qwen3.5-plus-2026-04-02`
- `qwen-plus-character`

Reason: workspace authorization is not enough to inherit exact parameter/tool/pricing contracts, and the owner-approved curated menu was Qwen 3.8 Max/Flash/Omni Flash plus Qwen 3.7 Plus/Flash.

Do not delete these IDs from discovery. Do not silently alias them to a different model.

## 13.2 Qwen Omni Flash

`qwen3.8-omni-flash` is conversational and belongs with the Qwen text family, not the image/video generators.

Frozen capability direction from owner-captured docs:

- text input;
- image input;
- audio input;
- video input;
- text output;
- web search where the exact contract supports it;
- custom/function tools where the exact contract supports them.

Do not infer image/video/audio **output** merely because those are valid inputs.

No capability bleed from standard Qwen3.8-Flash.

## 13.3 Qwen Image

### Add

- `qwen-image-2.1-pro`

### Already present — audit, do not reimplement

- `qwen-image-3.0`
- `qwen-image-3.0-pro`

The current LocAI Qwen Image surface and `src/utils/alibaba.ts` already wire 3.0/3.0 Pro.

Use model switching to expose model-specific controls/capabilities. Do not redesign Generate around the new models.

## 13.4 Wan

### Existing — audit, do not duplicate

- `wan3.0-video`
- `wan3.0-video-prime`

### Add exact profiles/routes for Tokyo-authorized Wan 2.7 family

- `wan2.7-t2v`
- `wan2.7-i2v`
- `wan2.7-r2v`
- `wan2.7-videoedit`
- `wan2.7-image`

The provider research captured the following Wan 2.7 capability vocabulary:

- text-to-video;
- image-to-video;
- reference-to-video;
- video edit;
- image generation;
- first/last-frame workflows where the exact model permits them;
- `driving_audio` on the documented route;
- `first_clip` continuation on the documented route.

Do not expose a parameter on a model unless its exact support profile says that parameter is accepted.

## 13.5 Explicit exclusions

Do **not** integrate as normal Alibaba production models in 6.7.8:

- HappyHorse family;
- Z-Image as an Alibaba route;
- Alibaba-hosted DeepSeek models;
- Alibaba-hosted Kimi models;
- Alibaba-hosted GLM/Z.ai models;
- embeddings/rerankers;
- realtime/audio-only specialty models not part of the curated scope.

The direct DeepSeek, Kimi and Z.ai provider spaces remain authoritative for those families.

The Alibaba catalog may still record those routes as provider-discovered evidence without surfacing duplicate production aliases.

## 13.6 Decision Model

Alibaba’s Decision Model is **not** integrated in 6.7.8.

Record it only as a future **v6.8 intelligence-governor candidate** for the planned governor audition.

Do not create a production decision-model path now.

---

# 14. QWEN TEXT EXACT-CONTRACT RULES

## 14.1 No family-wide capability inheritance

Every exact selected model gets an explicit profile.

Do not apply the current `qwen3.8-flash` reasoning/tool contract to:

- Max;
- Omni;
- 3.7 Plus;
- 3.7 Flash

unless the frozen provider evidence says the exact model shares it.

## 14.2 Existing Qwen3.8-Flash behavior

Preserve useful existing truths unless superseded by the modern Responses path:

- provider-specific Alibaba identity;
- Tokyo workspace routing;
- reasoning-effort mapping where supported:
  - LocAI Off → provider thinking off/none;
  - Low → `low`;
  - Medium → `medium`;
  - Max → provider `xhigh`;
- `reasoning_effort` and thinking-budget controls are not both sent;
- reserved tool name constraints stay enforced;
- function-tool continuation preserves tool-call IDs;
- context/history remains local canonical.

If the selected production transport now supports a control the old non-streaming Chat path could not support, expose it only after the exact request-shape test proves it.

## 14.3 Model controls

For each new text model, explicitly decide from its exact profile:

- reasoning available?;
- reasoning default?;
- temperature accepted?;
- top-p accepted?;
- max output authority?;
- streaming?;
- structured output?;
- function calling?;
- native hosted tools?;
- multimodal content?;
- context caching?;
- continuation/state?;
- file input path?;
- Hub eligibility?;
- Projects/Roundtable eligibility?

Do not use prefix regex as the final support authority.

---

# 15. QWEN IMAGE / WAN CREATIVE CONTRACTS

## 15.1 Preserve existing Qwen Image 3.0 architecture

Current LocAI already has:

- Qwen Image 3.0;
- Qwen Image 3.0 Pro;
- unified Qwen Image surface;
- text-to-image;
- image-to-image/edit/reference;
- result archiving;
- model switching.

Do not build a second Qwen Image page.

## 15.2 Qwen Image 2.1 Pro

Add it through the same canonical image-model registry/surface.

Provider-doc model overview captured:

- image-to-image/edit supports up to **10 reference images** for Qwen Image 2.1 Pro;
- output may be standard or transparent alpha depending on prompt/contract;
- image format PNG;
- supported resolution bounds must be model-specific.

Do not force 3.0’s 1–3 reference-image cap onto 2.1 Pro if the exact 2.1 contract permits more.

Conversely, do not increase 3.0’s limit merely because 2.1 Pro permits 10.

## 15.3 Existing Qwen Image 3.0 price authority

Preserve the already-frozen Tokyo media prices in source unless provider-ingested fresher exact values supersede them:

`qwen-image-3.0`

- reference/input image:
  - 1K: `$0.002750`
  - 2K: `$0.002750`
- output image:
  - 1K: `$0.024754`
  - 2K: `$0.024754`

`qwen-image-3.0-pro`

- reference/input image:
  - 1K: `$0.002750`
  - 2K: `$0.002750`
- output image:
  - 1K: `$0.034380`
  - 2K: `$0.068761`

Do not assign these rates to 2.1 Pro.

If an exact 2.1 Pro rate is not available from the frozen/API evidence, mark it explicitly Unknown with freshness/source state rather than borrowing 3.0 pricing.

## 15.4 Existing Wan 3.0 Tokyo price authority

Preserve existing Tokyo per-second prices:

`wan3.0-video`

- 480p: `$0.041256/s`
- 720p: `$0.082513/s`
- 1080p: `$0.165025/s`

`wan3.0-video-prime`

- 480p: `$0.063600/s`
- 720p: `$0.127199/s`
- 1080p: `$0.254399/s`

Current LocAI records Wan 3.0 as input-video duration + successful output-video duration where applicable. Preserve that settlement truth.

Do not copy these rates to Wan 2.7.

## 15.5 Wan 2.7 lifecycle

Use the existing truthful async lifecycle where the exact Wan route is asynchronous:

- Submitting;
- Queued;
- Processing;
- Retrieving;
- Archiving;
- Done.

Do not invent percentage progress.

Model-specific workflow/parameter controls must come from the profile.

---

# 16. ALIBABA PRICING / PUBLISHED PRICING TRUTH

## 16.1 Exact frozen Tokyo text rates

Owner-captured Model Studio cards established these Tokyo rates:

| Model | Input / MTok | Output / MTok |
|---|---:|---:|
| `qwen3.8-max` | `$1.65` | `$4.951` |
| `qwen3.8-flash` | `$0.113` | `$0.382` |
| `qwen3.8-omni-flash` | `$0.113` | `$0.382` |
| `qwen3.7-plus` | `$0.276` | `$1.101` |
| `qwen3.7-flash` | `$0.028` | `$1.101` |

Treat these as dated Tokyo provider-console facts captured in this owner research pass.

Do not reuse them for snapshots or sibling models.

## 16.2 Fix current family-wide Qwen pricing fallback

Current `src/utils/pricing.ts` effectively resolves any model starting with `qwen` through one regional `qwenTextPricing()` tier.

That is no longer valid once multiple Qwen models with different exact prices are supported.

Required repair:

- exact model ID + region first;
- date/freshness/source attached;
- only use a family estimate when explicitly labeled estimate and never for settlement;
- Unknown is allowed as an honest authority state;
- no neighbor-prefix pricing.

## 16.3 Published Pricing update

Global Ledger → Published Pricing must show:

- exact model;
- provider/deployment route;
- region where price depends on region;
- unit;
- exact value or Unknown;
- freshness/as-of;
- source authority.

Provider API Console pricing ingestion may refresh these facts when a provider response actually contains exact prices.

---

# 17. PROVIDER DISCOVERY / LIFECYCLE RULES FOR MASS MODEL INJECTION

This release is deliberately a test of adding a meaningful group of models without turning the registry into sludge.

For every Alibaba model:

1. raw provider catalog/authorization enters discovery;
2. exact support profile is separate;
3. exact transport contract is separate;
4. exact capability profile is separate;
5. exact pricing authority is separate;
6. exact surface eligibility is separate;
7. production selector requires the curated support state.

Never:

- infer support from provider authorization alone;
- promote a raw ID because it shares a prefix;
- expose duplicate Alibaba aliases for direct-provider DeepSeek/Kimi/GLM;
- turn Unknown into false or $0.

Update model discovery so the user can still see authorized-but-unintegrated IDs without them joining production pickers.

---

# 18. CORE MEMORY PARITY — DEEPSEEK / Z.AI / ALIBABA

The owner discovered that the three newer text providers were never threaded into the existing core-memory family system.

## 18.1 Required behavior

Add core-memory participation for conversational/text models from:

- DeepSeek;
- Z.ai / GLM;
- Alibaba / Qwen.

Use the existing memory architecture and `memoryNames.ts`/canonical memory-name authority.

Do **not** invent a second memory system.

## 18.2 Family sharing

The product rule is family/provider shared memory, analogous to:

- Claude Sonnet and Claude Opus writing the same Claude core-memory record.

Required equivalents:

- all supported DeepSeek conversational text models share one DeepSeek core-memory authority;
- all supported Z.ai/GLM conversational text models share one Z.ai/GLM core-memory authority;
- all supported Alibaba/Qwen conversational text models share one Alibaba/Qwen core-memory authority.

`qwen3.8-omni-flash` participates because it is conversational.

Pure image/video generators do not write conversational core memory merely because they share an Alibaba credential.

## 18.3 No fabricated history

Start the newly connected provider-family memories empty/current.

Do not backfill old conversations or invent historical memory entries.

From 6.7.8 onward, use the same existing provenance/write rules as other text providers.

Add deterministic tests proving two models in the same family resolve to the same core-memory file/key and that a generative-only model does not.

---

# 19. ACCOUNTS → ALIBABA PROVIDER PAGE

The Alibaba Account page should become the practical operator surface for the new profile/model work.

Keep the newer translucent provider-page style.

At minimum show:

## 19.1 Connection/profile

- active profile;
- region;
- deployment scope;
- workspace ID;
- mediated base;
- real upstream host;
- key status;
- last validation;
- switch/manage profiles.

## 19.2 Models

Separate:

- **LocAI supported here**
- **Provider authorized / discovered**
- **Not integrated**
- **Not offered in active region**, where known.

Do not present every provider-authorized model as “supported.”

## 19.3 API Console

Retain provider-specific console.

Add paging/expand behavior from §9.

## 19.4 Pricing

Show the model’s canonical pricing truth/freshness, not a duplicate pricing registry.

Links/actions should navigate to Global Ledger → Published Pricing if that is the detailed canonical view.

---

# 20. HUB UI SMALL VISUAL CORRECTIVES FROM THE CANARY

These are part of the release, not “later polish.”

## 20.1 Recovery card placement

A replacement attempt must render in its executor’s lane.

The logical task card may display lineage but may not visually imply the wrong worker is executing.

## 20.2 Attempt history affordance

Task Inspector should make recovery lineage readable without another giant popup.

A compact attempt list is enough:

```text
Attempt 1 · GPT-6.1 Sol · Hosted Shell · failed · $...
Attempt 2 · Gemini 3.8 Flash · Antigravity · completed · $...
```

Expand for evidence.

## 20.3 Recovery modal

Ordinary recovery should show existing eligible crew seats only.

Rows need:

- seat role;
- model;
- provider;
- execution environment;
- projected/Unknown cost;
- reason eligible/blocked.

No giant global-model list by default.

---

# 21. DETERMINISTIC HUB RELIABILITY FIXTURE — ONE COMPLETE SIMULATED RUN

Add a deterministic production-path fixture that exercises the composed Hub rather than isolated helpers only.

No paid provider call.

## 21.1 Primary scenario

Simulate:

1. Standalone job created.
2. Three-seat squad:
   - Lead;
   - Implementer;
   - UI/UX.
3. Owner-approved execution and spend authority.
4. GPT Implementer assigned a Node/Three.js-like artifact task.
5. OpenAI execution environment provisioned.
6. `registry.npmjs.org` is an approved LocAI network destination.
7. package dependency retrieval represented by fixture.
8. worker writes files.
9. attempt is interrupted by a controlled recoverable event.
10. durable checkpoint remains canonical.
11. stale remote runtime variant forces automatic recreation.
12. same task continues or moves to an eligible existing squad seat based on injected failure.
13. replacement uses the replacement seat’s complete authority/config.
14. spend follows actual attempts.
15. timeline follows actual attempts.
16. output imported.
17. deterministic Runtime II verification passes.
18. receipts/provenance complete.
19. final artifact reaches Review/Complete without a fake authority popup.

## 21.2 Injected failure matrix

Also cover:

- Anthropic upload of `workspace/foo/bar.js`;
- two same-basename files in different directories;
- Gemini `incomplete`;
- Gemini `max_tokens`;
- Gemini genuine `requires_action`;
- provider 429;
- provider 503;
- OpenAI stale container 404/expired;
- provider account/network-policy rejection;
- local adapter exception;
- verification failure;
- owner stop.

Expected invariant:

> **Only genuine new authority, spend boundary, or human judgment may require owner intervention.**

---

# 22. TARGETED TEST PLAN

During implementation, run only affected suites/files.

Do not rerun the entire release universe after each edit.

## 22.1 Hub recovery / attempt truth

Update/extend at minimum:

- `tests/recovery-review/cost-aware-failover.ts`
- `tests/mounted-ui/workspace-recovery.tsx`
- `tests/mounted-ui/mission-control-composition.tsx`
- provider execution environment fixtures
- ledger/receipt tests implicated by attempt attribution

Add assertions for:

- full execution seat replacement;
- logical-vs-execution role;
- no task-ledger ownership mutation;
- lane/timeline/live chip attempt truth;
- per-attempt spend;
- stale runtime recreation;
- recovery candidate seat filtering;
- exact error evidence;
- no fake waiting-authority.

## 22.2 Provider execution

Update:

- `tests/provider-wire/execution-environments.ts`
- binary/file roundtrip tests as needed.

Prove legal provider filenames + canonical mount paths.

## 22.3 Account/Connections

Mounted tests:

- shared glass pane primitive used by legacy + newer provider pages;
- Connections full-height shell;
- one title;
- global widgets once;
- Available Balance compact/Unknown truth;
- xAI missing-authoritative-total does not fabricate a negative balance.

## 22.4 Composer parity

Mounted Project + Roundtable tests:

- LocAI Source and context controls share one centered row under composer;
- no fake Interact-only controls added;
- Roundtable scroll/content region is not obscured by composer.

## 22.5 Alibaba profiles/model registry

Add tests for:

- migration of existing Tokyo config to active named profile without re-entry;
- active profile determines region/workspace host;
- no physical-location logic;
- exact endpoint scheme;
- exact model support list;
- provider-discovered but unqualified IDs stay out of selectors;
- no duplicate DeepSeek/Kimi/GLM Alibaba aliases;
- exact text pricing by model+region;
- Unknown price stays Unknown;
- Qwen Omni capabilities isolated;
- Qwen Image 2.1 Pro isolated from 3.0 caps;
- Wan 2.7 isolated from Wan 3.0 controls;
- existing Qwen Image 3.0/Wan 3.0 regressions remain green.

## 22.6 Memory

Prove:

- DeepSeek text models share DeepSeek core memory;
- GLM text models share Z.ai/GLM core memory;
- Qwen text/Omni share Alibaba/Qwen core memory;
- image/video models do not write conversational core memory;
- no retroactive fake memory.

## 22.7 API Console

Prove:

- GET-only remains enforced;
- path traversal/host/query credentials remain blocked;
- trusted pagination can walk subsequent provider pages;
- raw large JSON remains reachable;
- pricing ingestion only occurs from actual explicit provider fields;
- catalog call does not auto-register support.

---

# 23. FINAL QUALIFICATION — ONE CLEAN SEQUENCE

After all targeted development tests are green and source edits are done:

1. version audit → `6.7.8`;
2. `npx tsc -b --pretty false`;
3. one complete `npm test` across all permanent release-blocking suites;
4. `npm run build`;
5. one real Full Release Bench with promotion;
6. package exact promoted tree;
7. compare package fingerprint/source identity to promoted candidate;
8. inspect emitted assets for the changed controls/strings;
9. create/update durable Git bundle and resume note;
10. stop touching production source.

Do not do a successful full Bench and then rerun the same full Bench merely to promote.

If final source changes after the final typecheck/full suite/build, the affected qualification must be repeated honestly.

No paid/live/browser tests by Cloud-Sol.

---

# 24. RELEASE CLAIMS THAT MUST BE MACHINE-ACCOUNTED

At minimum create explicit build-plan acceptance claims for:

1. Hub replacement uses a complete real squad seat.
2. Logical task owner is durable and separate from executor.
3. WorkerAttempt is current-executor truth.
4. Timeline follows actual attempts.
5. Live chip follows actual executor.
6. Spend follows actual executor.
7. Receipts preserve logical + execution roles.
8. Recovery candidates default to existing squad seats.
9. Global model roulette is advanced-only.
10. `Waiting for authority` means real authority.
11. Gemini incomplete/max-token does not become owner authority.
12. stale execution environments recreate from LocAI checkpoint.
13. Claude nested input paths upload with legal provider filenames.
14. structured provider errors render in Task Inspector.
15. unknown local exception is not defaulted to transport.
16. xAI missing authoritative total cannot fabricate negative balance.
17. Accounts share one current glass pane grammar.
18. Connections uses same full-height visual shell.
19. Available Balance is compact/honest.
20. Project composer matches Interact geometry with only Project controls.
21. Roundtable composer matches Interact geometry with only Roundtable controls.
22. Roundtable chat content remains reachable above composer.
23. Mission Control secondary actions share geometry.
24. Plan/Approve/Run remains visually primary.
25. Spend Details lives in job status-pill cluster.
26. job-creation middle panes are 2×2 on desktop.
27. Alibaba existing Tokyo profile migrates without re-entry.
28. Alibaba named profiles can be saved/switched/validated.
29. Alibaba profile does not provision cloud resources.
30. Tokyo compatible host derives from active profile.
31. modern Responses URL is used where selected; legacy deprecated Responses URL is not.
32. Qwen curated model set is exact.
33. provider-discovered snapshots remain discovery-only unless explicitly supported.
34. Alibaba-hosted DeepSeek/Kimi/GLM do not become duplicate production aliases.
35. HappyHorse remains excluded.
36. Decision Model remains future governor candidate only.
37. Qwen3.8-Max exact Tokyo price.
38. Qwen3.8-Flash exact Tokyo price.
39. Qwen3.8-Omni-Flash exact Tokyo price.
40. Qwen3.7-Plus exact Tokyo price.
41. Qwen3.7-Flash exact Tokyo price.
42. family-wide Qwen pricing fallback cannot settle a different exact model.
43. Qwen Image 2.1 Pro is added without duplicating 3.0 surfaces.
44. Qwen Image 3.0/Pro existing wiring is preserved.
45. Wan 2.7 exact profiles are added without duplicating Wan 3.0.
46. Wan 3.0 existing wiring/rates remain intact.
47. API Console supports safe provider-driven pagination.
48. API Console large raw responses are expandable/reachable.
49. API pricing ingestion carries freshness/source.
50. DeepSeek core memory participates.
51. Z.ai/GLM core memory participates.
52. Alibaba/Qwen conversational memory participates.
53. generative-only Alibaba models do not write conversational core memory.
54. no fabricated historical memory.
55. composed deterministic Hub reliability fixture completes.
56. only real authority/money/judgment creates an owner holdpoint.
57. all 16 permanent suites pass.
58. package fingerprint matches promoted candidate.

Cloud-Sol may create more granular claims. Do not collapse these into vague umbrella claims merely to reduce count.

---

# 25. DOCUMENTATION / RELEASE NOTES

Update current docs and release notes with:

- Hub execution-seat vs logical-task architecture;
- recovery semantics;
- provider runtime disposability;
- owner interruption contract;
- exact error/attempt visibility;
- Accounts/Connections visual cleanup;
- xAI balance truth;
- Projects/Roundtable composer parity;
- Alibaba named regional profiles;
- exact supported Qwen/Wan models;
- discovery-only Alibaba IDs;
- Alibaba transport choice;
- Tokyo pricing/freshness;
- API Console paging/large-response behavior;
- memory parity.

Archive only truly obsolete docs according to the project’s existing archive convention.

Do not delete useful historical release evidence.

---

# 26. EXPLICIT NON-GOALS

Even though 6.7.8 is large, do not silently pull later roadmap work into it.

Not in this release:

- production intelligence governor;
- Alibaba Decision Model integration;
- Laya/Verdict/Jev governor audition;
- About Me;
- About TAI / How LocAI Works;
- universal/global composer;
- slash routing;
- v6.9 visual Jarvisification;
- radial-control experiment;
- Forge/unComfy retirement;
- arbitrary management-plane creation of Alibaba workspaces/keys;
- duplicate Alibaba transport paths for DeepSeek/Kimi/GLM;
- broad Generate redesign;
- arbitrary provider feature expansion outside the exact models named here.

Controlled Dependency Access is being exercised here only enough to make the existing Hub execution contract reliable and truthful. A broader dependency-broker product remains roadmap work.

---

# 27. STOP CONDITIONS

Do not fake completion if any of these are true.

Stop and report the exact blocker if:

- a replacement cannot preserve complete real seat authority without rearchitecting task identity unsafely;
- the ledger cannot preserve logical task owner separately from execution attempts;
- provider execution errors cannot survive to the UI without losing structured evidence;
- Claude file-name normalization would alter canonical LocAI paths;
- stale runtime recreation cannot preserve the LocAI checkpoint;
- a Hub retry would require unapproved new spend/authority;
- a new Alibaba model’s exact transport cannot be represented without guessing;
- a model needs a parameter/capability that the frozen evidence does not establish;
- exact pricing is unavailable and code attempts to borrow a sibling rate instead of representing Unknown;
- raw provider availability would leak an unqualified model into production selectors;
- memory work would require fabricating prior history;
- a deterministic test can only pass by protecting the v6.7.7 broken recovery behavior;
- the final packaged candidate differs from the promoted candidate.

Do not narrow the claim after implementation merely to achieve RELEASE.

---

# 28. OWNER SMOKE AFTER DELIVERY — NOT CLOUD-SOL WORK

After a fully qualified 6.7.8 package is returned, the owner will rerun the meaningful paid canary.

The intended canary remains:

> Build a self-contained interactive Three.js visualization as a finished web artifact. Use an execution environment to implement it. It must run entirely inside LocAI's Artifact Runtime with no CDN or network dependencies at runtime. Use the Three.js library and bundle/vendor everything required into the returned artifact. Include persistent interactive state and at least one meaningful user control. Verify the finished artifact, return it ready to run, and preserve execution, tool, verification, provenance and cost receipts.

The important acceptance is no longer merely “can somebody eventually make files.”

The canary must show:

- job plans sanely;
- dependency retrieval uses approved network authority;
- worker execution is correctly attributed;
- transient/stale runtime recovery is automatic;
- failover uses real squad seats;
- spend follows actual worker attempts;
- no fake authority popup;
- artifact is complete;
- Runtime II verification passes;
- owner can open/use it.

Only after that succeeds should the project proceed to the larger Self-Build “Behold” canary.

---

# APPENDIX A — SOURCE LOCATIONS IMPLICATED BY THE HUB RCA

This is a starting map, not permission to patch only these lines.

Primary v6.7.7 source seams:

- `src/utils/hub.ts`
  - `runTask()`
  - `resumeTaskWith()`
  - `evaluateHubReplacements()`
  - `autoResumeDecision()`
  - active attempt publication
  - spend settlement
  - execution error catch/holdpoint logic
- `src/utils/buildCrew.ts`
  - `eligibleReplacements()`
  - `autoReplacement()`
  - execution fitness/projection
- `src/utils/buildLedger.ts`
  - `WorkerAttempt`
  - `TaskLedger`
  - `acquireLease()`
  - interruption/block/checkpoint lineage
- `src/utils/hubRecovery.ts`
  - recovery policy/failure action
- `src/utils/hubFailure.ts`
  - normalized classifier
- `src/utils/providerExecution.ts`
  - provider upload helper
  - persisted environment state
  - OpenAI Hosted Shell
  - Gemini Antigravity
  - Anthropic code/Managed Agent
  - terminal-state mapping
  - output retrieval
- `src/components/HubWorkspace.tsx`
  - action/status clusters
  - approval metadata
  - Board/current task UI
- `src/components/HubWorkerInspector.tsx`
  - task selection by role/current attempt
- Mission Control / timeline / WBS components using `task.roleId` for live placement.

Treat the above as one composed system. Fixing only the display will not satisfy this plan.

---

# APPENDIX B — EXISTING ALIBABA IMPLEMENTATION THAT MUST NOT BE DUPLICATED

v6.7.7 already contains meaningful Alibaba plumbing:

- `src/utils/providerConnections.ts`
  - regions;
  - region + workspace validation;
  - same-origin mediated proxy;
  - endpoint derivation.
- `src/utils/alibaba.ts`
  - named Alibaba adapter;
  - Qwen text Chat path;
  - Qwen Image 3.0 / 3.0 Pro;
  - Wan 3.0 Video / Prime;
  - DashScope lifecycle;
  - serializer constraints.
- `src/pages/ProviderImage.tsx`
  - unified Qwen Image surface.
- `src/pages/ProviderVideo.tsx`
  - Wan video surface/model switching.
- `src/utils/providerProfiles.ts`
  - current Qwen3.8-Flash / Qwen Image / Wan profiles.
- `src/utils/modelProfile.ts`
  - region-aware model availability / Qwen pricing helper.
- `src/utils/pricing.ts`
  - Alibaba regional price resolution, but currently too family-wide for the expanded text roster.
- `src/pages/ProviderAccount.tsx`
  - newer provider account board.
- `src/components/ApiConsole.tsx`
  - read-only provider console.
- `src/utils/providerConsole.ts`
  - namespace/path safety and Alibaba `/api/v1/models` preset.

Extend these authorities. Do not create parallel registries or a second Alibaba provider.

---

# APPENDIX C — FROZEN PRODUCT DECISIONS

These are settled for this release.

1. Tokyo remains the active existing Alibaba workspace.
2. No Virginia workspace is required for current U.S.-home use.
3. Multi-profile support is valuable; provisioning new cloud workspaces/keys is not LocAI’s job.
4. Direct DeepSeek/Kimi/GLM provider spaces remain separate from Alibaba deployment routes.
5. HappyHorse is out.
6. Alibaba Decision Model is future-governor research only.
7. Existing Qwen Image 3.0/Pro and Wan 3.0/Prime must be audited, not rebuilt.
8. Model switching should expose different capabilities; no Generate reimagination.
9. Provider availability does not equal LocAI support.
10. Unknown pricing remains Unknown, never $0 or a sibling’s rate.
11. All text providers participating in the memory system get family-shared core memory from the moment 6.7.8 ships; no fake backfill.
12. Approve & Run is the user’s explicit authority to let Hub rip inside the approved envelope.
13. Telemetry/receipts/provenance remain on.
14. No radial-control experiment in 6.7.8.
15. Nothing in the approved 6.7.8 scope gets trimmed.

---

# APPENDIX D — CLOUD-SOL EXECUTION ORDER

Use bounded phases so a crash/usage ceiling does not create rework.

## Phase A — Freeze baseline + source audit
- exact 6.7.7 corrective reissue;
- commit untouched baseline;
- copy this build plan byte-exact into build-contract docs;
- verify only the named RCAs before editing;
- create claim manifest.

## Phase B — Hub identity/attempt model
- logical task vs execution seat;
- ledger mutation correction;
- real-seat replacement;
- spend/timeline/live attribution.

Checkpoint.

## Phase C — Hub failure/recovery engine
- semantic terminal-state taxonomy;
- stale runtime validation/recreation;
- error evidence;
- recovery ordering;
- popup/holdpoint honesty;
- OpenAI provider-prerequisite truth.

Checkpoint.

## Phase D — Provider execution file egress
- provider-safe filenames;
- canonical mount mapping;
- Claude nested-path regression.

Checkpoint.

## Phase E — Mission Control UX
- status pills;
- action hierarchy/sizing;
- compact plan controls;
- 2×2 draft layout;
- execution environment hint;
- attempt Inspector.

Checkpoint.

## Phase F — Accounts / Connections / composers
- glass primitive normalization;
- Available Balance;
- xAI balance fix;
- Connections visual parity;
- Project/Roundtable composer geometry;
- Roundtable overlap.

Checkpoint.

## Phase G — Alibaba profiles + API Console
- named profile migration/switching;
- paging;
- expandable raw response;
- pricing ingestion provenance.

Checkpoint.

## Phase H — Alibaba curated models
- Qwen text;
- Omni;
- Qwen Image 2.1 Pro;
- Wan 2.7 family;
- exact capability/price/lifecycle registry;
- existing 3.0 audit;
- exclusions.

Checkpoint.

## Phase I — Memory parity
- DeepSeek;
- Z.ai/GLM;
- Alibaba/Qwen;
- family-sharing regressions.

Checkpoint.

## Phase J — Composed reliability fixture + affected regressions
- one complete simulated Hub run;
- targeted changed suites only until green.

Checkpoint.

## Phase K — Docs / release notes / final qualification
- version 6.7.8;
- final typecheck;
- one full permanent suite;
- build;
- one promoting Full Release Bench;
- clean package/fingerprint;
- bundle/resume.

When the gate passes, **stop touching shit**.
