# LocAI Studio v6.6 Build Plan
## Diagnose → Ticket → Workplan → Contained Change → Verified Repair

**Baseline:** `LocAI-studio_v6_5_1_1.zip`  
**Target:** `v6.6.0`  
**Release type:** major capability release  
**Primary objective:** move LocAI from a system that can plan and manufacture artifacts into a system that can **recognize work, organize it into a controlled maintenance/product plan, execute contained code changes, verify and repair those changes, and return a durable candidate result**.

This release earns the `6.6` bump only if it establishes a new production truth:

> **LocAI can take one or more bugs/features/maintenance findings, turn them into a visible editable workplan, execute contained repository work, verify/repair it, and hand back a durable code-change artifact with lineage and evidence.**

This plan begins with a mandatory **Gate 0 — Golden Baseline**.  
No new v6.6 feature work begins until Gate 0 is green.

---

# 0. EXECUTION CONTRACT

## 0.1 Start from the supplied v6.5.1.1 ZIP
Do not start from an older checkpoint or worktree.

## 0.2 Production source beats docs/tests
Several previous builds contained helper-green tests while the real call path remained wrong. Every gate below must cover the actual production seam.

## 0.3 No paid provider calls
Do not call any metered cloud provider.

## 0.4 No autonomous browser/visual smoke tests
The owner performs browser/API/visual smoke.

Allowed:
- deterministic unit/integration tests;
- local fixtures/fault injection;
- local contained repo fixtures;
- typecheck;
- production build;
- package creation.

## 0.5 No provider research expedition
Use existing provider/model/capability truth unless the production source contradicts it.

## 0.6 No broad visual redesigns
Do not redesign Projects, Roundtable, Generate, Gallery, Compare, Accounts, or Interact unless a scoped v6.6 change directly requires it.

## 0.7 No release split
Do not split 6.6 into staged micro-releases without explicit owner approval.

## 0.8 Preserve the 2i scrolling fix
Do not alter accepted central scrolling behavior.

## 0.9 Maintain `BUILD_STATE.md`
Continuously record:
- completed gates;
- deterministic results;
- unresolved owner-runtime questions;
- one explicit `NEXT ACTION`.

When all gates pass:
1. bump version to `6.6.0`;
2. update release/truth docs;
3. produce complete ZIP;
4. stop.

---

# 1. RELEASE DEFINITION

v6.5 introduced:
- Mission Control;
- editable plan-before-run;
- interactive artifact production;
- artifact verification/repair groundwork;
- artifact viewer;
- outcome telemetry.

v6.5.1 / v6.5.1.1 added or attempted:
- stronger model-contract authority;
- Roundtable recovery;
- Hub preflight;
- recovery policies;
- artifact revision healing;
- draft mutability;
- output-cap honesty;
- availability reconciliation;
- invariant/recovery groundwork.

v6.6 must build on those systems rather than invent parallel ones.

The new chain is:

> **Health / user finding**  
> → **Ticket**  
> → **Work Queue**  
> → **Build Workplan**  
> → **Mission Control**  
> → **Contained Job Workspace**  
> → **Code-change artifact**  
> → **Deterministic checks**  
> → **Verifier**  
> → **Bounded repair**  
> → **Accepted candidate**  
> → **Outcome evidence**

---

# 2. GATE 0 — GOLDEN BASELINE

This gate is mandatory.

Do not begin Work Queue, Job Workspace, Provider Ops, code-change artifacts, or self-healing beta until every item below is fixed and deterministic gates are green.

---

## 2.1 Grok still false-unavailable in Roundtable

### Owner observation
As of v6.5.1.1, Grok remains shown unavailable in the Roundtable picker despite the same xAI connection/model being usable elsewhere.

The prior stale-observation clearing fix was not sufficient.

### Required investigation path
Trace the complete production chain:

> xAI connection  
> → exact model identity  
> → shared eligibility resolver  
> → Roundtable model candidate projection  
> → picker disabled/enabled state

Compare it to the same exact connection/model resolving successfully in:
- Projects;
- Interact;
- Hub/Squad.

### Required solution
There must be **one shared resolved truth** for exact model + connection eligibility.

Roundtable may apply surface support policy, but it may not independently decide that a working model is unavailable.

Do not add:
- Grok-specific picker exception;
- Roundtable-specific “force available” patch;
- provider-wide availability shortcut.

### Acceptance fixture
Same exact model + same connection:

1. healthy connection/model → eligible in all supported surfaces;
2. temporary request failure → does not globally retire/disable model;
3. explicit connection-specific model denial → connection-ineligible;
4. later stronger success on same generation → stale denial reconciles;
5. Roundtable reflects shared truth.

No provider call.

---

## 2.2 Existing Draft editing must be non-destructive

### Root cause to verify
The v6.5.1.1 Composer edit path can treat an existing draft like a newly-created scratch job.

Potential failure:
- clicking Cancel/X while editing an existing draft can delete it;
- returning to Draft can rebuild/replace existing Team configuration from preset defaults.

### Required behavior
When editing an existing never-run job:

**Cancel / X**
- discard unsaved Draft-form edits;
- return to the existing job;
- never delete it.

**Save**
- update only explicitly edited Draft-owned fields;
- preserve:
  - exact Team roles;
  - exact models;
  - role ceilings;
  - tools;
  - write permissions;
  - plan/task state;
unless the user changes something that intentionally invalidates/rebuilds them.

### State isolation
Pre-run stage/view state must reset correctly when switching jobs.

One draft's Plan/Approve view must not bleed into another draft.

---

## 2.3 Final tree must actually typecheck

v6.5.1.1 shipped with source that appeared incompatible with its own:
- `noUnusedLocals`;
- `noUnusedParameters`;

configuration.

Remove or complete half-wired symbols.

Do not disable TypeScript strictness to make the tree pass.

---

## 2.4 Update stale deterministic tests

Do not retain tests asserting removed UI behavior such as:
- `Return to Draft`;
- `Return to Team`;
- `Return to Plan`;

if the product now uses the stage strip.

Replace with production-semantic tests.

Add a real v6.6 suite entry, e.g.:

`test:v660`

Do not rely on stale named suites as proof of the final tree.

---

## 2.5 Roundtable failed-lens coverage must be either completed or removed

Preferred: **complete it**.

If lens-coverage helpers/state exist in the source:
- wire them into the real run;
- do not leave dead imports/state.

Required behavior:
- seat assigned a required lens;
- seat fails/unsettled/truncated terminally;
- lens becomes visibly uncovered;
- approved bridge/reassignment may cover it;
- otherwise it remains explicitly uncovered.

No silent provider substitution.

---

## 2.6 Legacy Roundtable hidden max-token state → Auto

Do not migrate only known magic values.

All persisted values originating from the retired generic Roundtable max-token control must migrate to **Auto** unless there is explicit provenance that the user selected a current exact-model-aware output override.

The user must not be constrained by a hidden legacy slider that no longer exists.

---

## 2.7 One local artifact path resolver

Verifier and Artifact Viewer must use the same canonical local-reference resolver.

Must support safe relative resolution such as:

- `app.js`
- `./app.js`
- `src/app.js`
- entry file `src/index.html` referencing `./app.js`

while still rejecting:
- traversal;
- outside-root references;
- unsupported remote dependencies.

Acceptance:
verifier PASS implies viewer composition can actually resolve the same local files.

---

## 2.8 Exact-model eligibility must reach final Hub preflight

The final `$0` gate before spend must validate:
- provider connection;
- exact model eligibility;
- surface support;
- required tool availability.

Do not let Team picker know more than execution preflight.

---

## 2.9 Jobs-rail tooltip must be actually wired

If a fixed/portal tooltip layer exists, production must use it.

Do not fix clipping by removing independent rail scrolling.

---

## 2.10 Artifact lineage cost truth

Where attributable:
- include root production;
- repair rounds;
- verifier/model spend;
- confidence state.

Do not double-count.
Do not claim exactness if the ledger only supports Estimated/Derived/Unknown.

---

## 2.11 Hub normal truncation observation

Where provider transport exposes a normal finish/stop reason:
- preserve it;
- map token/length exhaustion to `truncated`;
- feed existing bounded continuation/recovery policy.

Do not rely only on thrown errors.

---

## 2.12 Package/build truth

Before Gate 0 passes:
- `BUILD_STATE.md` must match actual target;
- typecheck passes;
- v6.6 test baseline passes;
- production build passes;
- package contents match claims.

---

# 3. GATE 0 OWNER CHECKPOINT

Once deterministic Gate 0 passes:

**STOP FEATURE DEVELOPMENT LONG ENOUGH TO PACKAGE/CHECKPOINT THE TREE.**

This checkpoint is the first candidate the owner may use for the delayed **Behold. artifact smoke**.

The builder does not run it.

If the owner accepts Gate 0 visually/runtime:
- preserve checkpoint;
- continue with v6.6 feature gates.

Do not require this live smoke to run deterministic feature implementation, but do not destroy the checkpoint.

---

# 4. PILLAR A — CODE / BUG / FEATURE WORK QUEUE

Create a first-class Work Queue for actionable product/maintenance work.

Do not turn each ticket into an immediate agent run.

## Ticket types
At minimum:
- Bug
- Feature
- Improvement
- UX
- Provider / Model
- Maintenance / Tech Debt

## Ticket contract
Each ticket should support:

- ticket id;
- title;
- description;
- type;
- priority/severity;
- status;
- affected surface(s);
- provider/model where relevant;
- Project association optional;
- evidence;
- screenshots/files/attachments references;
- reproduction notes;
- acceptance criteria;
- source:
  - user-created;
  - health/invariant-created;
  - imported;
- related tickets;
- created/updated timestamps;
- linked workplan/job;
- linked task(s);
- linked artifact(s);
- resolution state.

## Status
Keep simple and truthful, e.g.:
- Draft
- Backlog
- Planned
- In Progress
- Review
- Resolved
- Closed
- Won't Fix / Deferred

Do not mirror the entire Hub task state machine into tickets.

Ticket = requested/outstanding work.
Hub task = execution unit.

---

# 5. PILLAR B — HEALTH / INVARIANT → MAINTENANCE TICKET

Promote existing health/recovery/invariant groundwork into a user-visible diagnosis loop.

## Candidate diagnostic sources
- model eligibility disagreement;
- stale model lifecycle projection;
- missing artifact file;
- verifier/runtime mismatch;
- invalid model config;
- provider-region/workspace mismatch;
- state reconciliation unable to resolve ambiguity;
- provider/model contract parity violation;
- failed deterministic health check.

## Behavior

For high-confidence unresolved findings:
- create or offer to create a **draft maintenance ticket**;
- include evidence/provenance;
- name affected authority/surface;
- include a reproducible deterministic fixture where available.

Do not execute automatically.

## Deduplication
Avoid spawning duplicate tickets for the same unresolved invariant.

Link repeated observations/evidence to an existing open ticket.

---

# 6. PILLAR C — GLOBAL MODEL LIFECYCLE RECONCILIATION

This is the systemic answer to stale models such as a deprecated model remaining exposed across several pickers.

## Do not
- launch a broad provider research campaign;
- silently infer global retirement from one failed request.

## Lifecycle authority
Represent or strengthen exact-model lifecycle state:

- active;
- deprecated;
- retired;
- historical-only.

Keep separate from:

- connection-ineligible;
- temporarily unavailable;
- unsupported on this surface.

## Propagation
A lifecycle change must project consistently into:

- Interact;
- Projects;
- Roundtable;
- Hub;
- Squad;
- Compare where implemented;
- provider/model pickers.

Historical messages/artifacts remain readable.

## Diagnostic behavior
If a surface exposes a model that authoritative lifecycle says should not be newly selectable:
- health system detects parity violation;
- user can create maintenance ticket;
- resolver should already prevent invalid new selection where lifecycle truth is known.

## Catalog refresh
Do not make autonomous catalog research a required background process in 6.6.

Allow the architecture to accept future lifecycle updates from:
- provider metadata;
- Provider Ops;
- user/admin maintenance;
- future self-healing catalog tasks.

---

# 7. PILLAR D — PROVIDER OPS DIAGNOSTICS, NOT ACCOUNT COSMETICS

Bring forward only the diagnostic side of Provider Ops.

Do not redesign all Account pages.

## Use available current connection/provider state to expose, where supported:
- connected/disconnected;
- exact eligible model roster;
- region;
- workspace/deployment;
- credential scope;
- quota/limit state;
- last successful call;
- last model-specific failure;
- current resolved health reason.

## If provider management APIs exist
Keep optional and provider-specific.

Do not:
- require admin credentials;
- store admin secrets with normal inference keys;
- imply parity where providers do not expose equivalent management APIs.

Provider Ops feeds:
- health;
- lifecycle reconciliation;
- preflight;
- maintenance tickets.

---

# 8. PILLAR E — STANDALONE HUB JOB WORKSPACE / JOB FILES

A Hub job must no longer require a Project merely because it needs files.

## New concept
**Job Workspace**, keyed by `jobId`.

A standalone job may contain:

- input files;
- selected source bundle;
- working files;
- generated files;
- artifact manifests;
- verification outputs;
- run memory;
- package/export results.

## Project becomes optional

### With a Project
The job may:
- read authorized Project sources;
- promote accepted outputs to Project artifacts/files;
- fold approved notes into Project memory.

### Without a Project
The job remains first-class:
- files stay job-local;
- run memory stays job-local;
- artifacts stay job-local;
- no fake Project is created.

## User actions
Implement or establish clean seams for:
- Save job to Project
- Create Project from Job
- Promote artifact to Project

Do not force Project creation at job start.

---

# 9. PILLAR F — ROUNDTABLE → HUB HANDOFF

Roundtable remains reasoning.
Hub remains execution.

Do not merge them.

## Required handoff
From a Roundtable run/result, allow:

**Send to Hub**

Seed:
- objective/synthesis;
- relevant selected Roundtable output;
- source/evidence bundle;
- stance/lens provenance;
- Project link if present;
- standalone Job Workspace if no Project exists.

The user then lands in Hub Draft/Team/Plan and controls the execution plan normally.

Do not silently start a Hub job.

---

# 10. PILLAR G — SELECT TICKETS → BUILD WORKPLAN

This is the core new work-management primitive.

User selects one or more Work Queue tickets and chooses:

**Build workplan**

## Lead/planner behavior
The Lead should:

- read selected tickets;
- identify overlap;
- identify conflicts;
- group related work;
- identify dependencies;
- propose release/job objective;
- propose implementation tasks;
- propose verifier tasks;
- propose artifact expectation;
- recommend models/roles using current evidence;
- estimate spend;
- identify files/source scope if known;
- identify deterministic checks;
- identify risks/blocked items.

## User control
Before execution:
- edit scope;
- remove ticket;
- add ticket;
- split/merge tasks;
- swap models;
- change dependencies;
- change verifier;
- change ceilings;
- approve.

## Ticket linkage
Selected tickets become linked to:
- workplan;
- Hub job;
- resulting tasks.

Do not mark tickets resolved merely because a workplan exists.

---

# 11. PILLAR H — CODE-CHANGE ARTIFACT CONTRACT

Add a new durable artifact type for contained software changes.

Suggested type:

`code-change`

or equivalent existing naming convention.

## Minimum contract
- artifact id;
- title;
- job id;
- workspace id;
- Project id optional;
- originating tickets;
- producing tasks;
- repository/workspace source identity;
- base revision/hash;
- changed file manifest;
- diff/patch representation;
- revision;
- deterministic check results;
- verifier outcome;
- repair history;
- attributable spend;
- accepted/rejected state;
- package/export path if created.

## Viewer/inspection
User must be able to inspect:
- changed files;
- diff;
- added/deleted files;
- checks;
- verifier notes;
- repair lineage.

Do not build a full IDE.

---

# 12. PILLAR I — CONTAINED REPOSITORY WORKSPACE

This is the safety boundary for self-healing beta.

## Source
Use:
- supplied repository ZIP;
- Project-backed code archive;
- known contained fixture.

Do not edit:
- the running LocAI source tree;
- arbitrary host filesystem;
- files outside workspace root.

## Required containment
- isolated workspace root;
- path normalization;
- no traversal;
- explicit allowed-write scope;
- read/write audit;
- deterministic command allowlist;
- no arbitrary shell authority by default.

## Worker capabilities
Workers may:
- inspect authorized files;
- edit authorized files;
- create allowed files;
- run approved deterministic checks;
- read failures;
- repair.

## Commands
Use existing deterministic runner where possible.

Do not give unrestricted terminal access simply because the artifact is code.

---

# 13. PILLAR J — DETERMINISTIC CODE VERIFICATION

A code-change artifact must support explicit checks.

Examples:
- typecheck;
- unit tests;
- lint where repo uses it;
- production build;
- file existence;
- schema validation;
- static contract tests.

## Rules
- checks come from repo/workplan authority;
- planner cannot invent arbitrary dangerous commands;
- no browser visual smoke by builder;
- no paid provider tests.

## Verification states
Reuse the artifact/job recovery model:
- pending;
- checking;
- passed;
- failed;
- repair requested;
- repairing;
- rechecking;
- accepted;
- blocked.

---

# 14. PILLAR K — CODE REPAIR LOOP

Extend the v6.5 artifact-repair model to code-change artifacts.

Flow:

base workspace  
→ implementation revision 1  
→ deterministic checks  
→ verifier  
→ targeted failure packet  
→ repair revision 2  
→ recheck  
→ verifier  
→ accepted candidate.

## Repair input
Must include:
- root ticket/task;
- current artifact revision;
- failing checks;
- relevant files;
- verifier findings;
- permitted write scope;
- remaining budget/retry authority.

## Ceiling
Repair limits apply to the whole root lineage.

No repair-of-repair bypass.

---

# 15. PILLAR L — SELF-HEALING BETA BENCHMARK

Do not use LocAI itself as the first production benchmark.

Create or include a deliberately broken **disposable/sample repository**.

It should have multiple ticket types, e.g.:

- one UI/logic bug;
- one failing deterministic test;
- one stale configuration issue;
- one small feature request.

## Owner-facing benchmark request
Example:

> “Take these four tickets, build a workplan, fix the sample app, run the deterministic checks, repair anything that fails, and give me the candidate.”

Expected chain:

tickets  
→ Build workplan  
→ editable Mission Control  
→ approve  
→ contained repo workspace  
→ implementation  
→ code-change artifact  
→ checks  
→ verifier  
→ repair if needed  
→ recheck  
→ accepted candidate/package.

This is the defining v6.6 benchmark.

---

# 16. PILLAR M — TICKET ↔ TASK ↔ ARTIFACT ↔ OUTCOME LINEAGE

Traceability is mandatory before LocAI works on itself.

Relationships are many-to-many.

One ticket may require:
- several tasks.

One task may address:
- several tickets.

One code-change artifact may resolve:
- several tickets.

## Required lineage
Ticket should surface:
- associated workplan/job;
- tasks;
- artifact;
- verification;
- final resolution evidence.

Hub task should surface:
- originating ticket(s).

Artifact should surface:
- originating ticket(s);
- producing task(s).

---

# 17. PILLAR N — TICKET RESOLUTION SEMANTICS

Do not auto-close tickets when a model says “done.”

Suggested behavior:

### Resolved
Implementation artifact has passed required checks/verification and satisfies linked acceptance criteria sufficiently for owner review.

### Closed
Owner accepts closure, or an explicit trusted policy permits auto-close for deterministic maintenance items.

### Reopened
Owner rejects result or later regression links back to the ticket.

### Partial
If a workplan only addresses part of the ticket, preserve unresolved acceptance items.

---

# 18. PILLAR O — LESSONS LEARNED FOR MAINTENANCE / CODE WORK

Extend existing telemetry rather than creating a second performance DB.

Capture:
- task class;
- repo/language/framework class where derivable;
- model/provider;
- implementation role;
- verifier;
- first-pass check success;
- repair count;
- accepted/rejected result;
- time-to-success;
- cost-to-success;
- fallback;
- artifact created;
- ticket resolved.

Do not rank by raw calls.

Recovered success != first-pass success.

---

# 19. PILLAR P — DIAGNOSTIC EVENT MODEL

Turn recovery/health events into a reusable system.

Suggested fields:
- event id;
- timestamp;
- severity;
- category;
- affected authority;
- provider/model/surface;
- evidence;
- confidence;
- source;
- resolved/unresolved;
- related ticket;
- related job/task;
- reconciliation action.

Examples:
- model parity conflict;
- stale lifecycle projection;
- provider eligibility mismatch;
- failed preflight;
- failed verifier;
- workspace violation;
- artifact corruption;
- deterministic build failure.

This becomes the nervous system for later self-healing.

---

# 20. PILLAR Q — OLLAMA / LOCAL MODELS AS OPTIONAL `$0` TEST CREW

Do not redesign Ollama.

Use the existing integration more deliberately where helpful.

## Optional role
If a local model is available:
- cheap prompt/tool-contract sanity;
- low-cost helper/observer;
- non-authoritative dry-run worker;
- fixture enrichment.

## Rules
- never assume installed;
- never auto-launch universally;
- never force into crew;
- local result telemetry = Local `$0` API spend;
- local model quality evidence remains distinct from cloud/provider evidence.

Deterministic fixtures remain the primary test authority.

---

# 21. MISSION CONTROL CHANGES REQUIRED FOR v6.6

Do not do a giant visual rewrite.

Add only what the new workflow requires.

Mission Control must show:
- originating tickets;
- workspace;
- task lanes/dependencies;
- code-change artifact state;
- checks;
- repairs;
- diagnostic/recovery events;
- ticket resolution status.

Continue toward:
> **the roster is the timeline**

but preserve one canonical state model.

No duplicate maintenance dashboard inside Mission Control.

---

# 22. WORK QUEUE UI PRINCIPLES

Keep it useful, not enterprise-Jira cosplay.

The Work Queue should support:
- fast intake;
- filtering;
- multi-select;
- evidence;
- acceptance criteria;
- Build workplan.

Avoid:
- excessive required fields;
- modal hell;
- heavyweight sprint/project-management abstractions;
- forcing every idea into execution immediately.

This is a practical product/work intake surface.

---

# 23. PROVIDER/MODEL AUTHORITY REGRESSION RULES

While adding Provider Ops/lifecycle work:

Do not regress the hierarchy:

> provider transport  
> → exact model contract  
> → connection eligibility  
> → surface policy  
> → resolved request.

Provider Ops supplies evidence.
It does not become a parallel model registry.

One provider error must not mutate global lifecycle truth.

---

# 24. SECURITY / TRUST BOUNDARIES

## Repository work
- contained root only;
- explicit file access;
- no traversal;
- no arbitrary host write;
- no unrestricted shell;
- deterministic runner only.

## Provider Ops
- normal inference keys and admin/management credentials remain distinct;
- no implicit permission escalation.

## Ticket automation
- diagnosis may create draft work;
- diagnosis may not silently execute repairs.

## Self-healing
- no autonomous modification of the running LocAI application in 6.6.

---

# 25. OUT OF SCOPE

Do not pull into v6.6:

- LocAI modifying its own live source tree;
- automatic self-version/release of LocAI;
- unrestricted terminal/browser control;
- broad Accounts cosmetic redesign;
- Compare modernization;
- Gallery button-culture redesign;
- Interact redesign;
- broad Projects redesign;
- AI Music Studio;
- Three.js artifact expansion;
- chess runtime benchmark;
- Forge/unComfy decisions;
- broad new-provider integration;
- autonomous full provider-catalog research.

These may follow after the maintenance/self-healing spine is proven.

---

# 26. DETERMINISTIC BUILD GATES

## Gate 0 — Golden Baseline
All §2 items pass.

## Gate 1 — Ticket contract
Create/edit/filter/link tickets.
Persistence survives reload fixture.

## Gate 2 — Health → ticket
An unresolved invariant produces one draft maintenance ticket with evidence.
Repeat observation dedupes.

## Gate 3 — Lifecycle reconciliation
Authoritative lifecycle change projects across representative surface resolvers.
Historical reference remains readable.

## Gate 4 — Provider Ops evidence
Mock provider diagnostic data resolves into health without creating a second registry.

## Gate 5 — Standalone Job Workspace
Hub job with no Project:
- stores input;
- writes output;
- creates artifact;
- retains run memory;
- reloads.

No Project auto-created.

## Gate 6 — Project-attached workspace
Attached Project source remains authorized.
Accepted result can promote to Project.

## Gate 7 — Roundtable → Hub
Fixture handoff creates Draft Hub job/workspace with source/evidence/provenance.
No execution without approval.

## Gate 8 — Ticket selection → Workplan
Several tickets generate one editable proposed Hub plan.
Ticket links persist.

## Gate 9 — Code-change artifact
Contained worker edits fixture repo.
Diff/manifest/artifact produced.

## Gate 10 — Workspace containment
Attempted traversal/out-of-root write is blocked and telemetered.

## Gate 11 — Deterministic repo checks
Typecheck/test/build fixture commands execute through approved runner.

## Gate 12 — Code repair
Revision 1 fails.
Repair revision 2 fixes.
Recheck passes.
Root lineage settles.

## Gate 13 — Ticket resolution
Passing artifact updates ticket to Review/Resolved according to policy.
Owner rejection reopens/preserves unresolved work.

## Gate 14 — Outcome telemetry
Maintenance/code evidence reaches Lessons Learned without rewarding raw call count.

## Gate 15 — Disposable repo benchmark fixture
Complete Diagnose/Ticket/Workplan/Contained Change/Verify/Repair chain passes using fixtures/local deterministic infrastructure.

## Gate 16 — Regressions
Run:
- v6.6 suite;
- v6.5.1.1 golden-baseline tests;
- v6.5 artifact tests;
- v6.4.8 retrieval/Hub regressions;
- model-contract parity;
- Roundtable behold fixtures;
- typecheck;
- production build.

No paid calls.
No browser smoke.

---

# 27. OWNER SMOKE PLAN

Builder does not run this.

## Smoke A — Golden Baseline / delayed Behold
Immediately after Gate 0 candidate:
- owner runs odd-meter Behold benchmark;
- artifact opens;
- revision/repair truth;
- Mission Control result;
- spend/telemetry.

## Smoke B — Work Queue
Create:
- bug;
- feature;
- provider/model issue;
- maintenance ticket.

Multi-select → Build workplan.

## Smoke C — standalone Hub job
Create a file-producing job without a Project.
Confirm Job Files/artifacts persist.

## Smoke D — Roundtable → Hub
Send a Roundtable result to Hub.
Verify Draft is populated and editable.

## Smoke E — disposable code repo
Use sample broken repo:
- select tickets;
- workplan;
- execute;
- inspect diff;
- checks;
- repair;
- accept candidate.

## Smoke F — lifecycle
Use controlled fixture/manual registry state:
- deprecated model no longer newly selectable;
- historical content remains readable.

---

# 28. RELEASE NOTES / DOCUMENTATION

Update:
- `BUILD_STATE.md`;
- Release Notes;
- Hub architecture;
- Job Workspace contract;
- Work Queue/ticket contract;
- code-change artifact contract;
- Provider Ops/health authority;
- model lifecycle semantics;
- self-healing roadmap;
- trust boundaries.

Do not claim:
- LocAI autonomously repairs itself;
- provider catalog is globally current;
- browser visual smoke passed;
- live provider smoke passed.

---

# 29. DEFINITION OF DONE

v6.6 is complete only if LocAI can truthfully do this:

> A user or LocAI health check creates actionable work. Several work items can be selected and turned into one editable Mission Control plan. That plan can run in a contained standalone or Project-backed workspace. Workers can inspect and modify an authorized repository snapshot, LocAI produces a durable code-change artifact and diff, deterministic checks verify it, a bounded repair can fix failures, ticket/task/artifact/outcome lineage remains intact, and the user receives a candidate result without LocAI ever modifying its own live source tree.

That is a major product capability.

Anything less than the complete chain is not the intended v6.6 release.

---

# 30. ROADMAP HANDOFF AFTER v6.6

If v6.6 proves the disposable-repository self-healing loop:

## Candidate v6.7
**LocAI-on-LocAI Self-Healing Beta**
- select real LocAI maintenance tickets;
- build release workplan;
- inspect a supplied current source snapshot;
- contained edits;
- deterministic tests;
- verifier;
- repairs;
- package a candidate next version;
- owner acceptance.

Still do not mutate the running application in place.

## Later
- richer Artifact Runtime II;
- chess;
- Three.js;
- broader Behold experiences;
- Compare modernization;
- Gallery routing cleanup;
- Interact redesign;
- selective Projects polish;
- AI Music Studio;
- provider expansion.

---

# 31. FINAL DIRECTIVE TO CLOUD-SOL

Do not start with the shiny new Work Queue.

Start with **Gate 0**.

The v6.5.1.1 tree is close, but known deterministic defects must not become the foundation for repository self-healing.

Once Gate 0 is clean and checkpointed:

Build the full new bridge:

> **Diagnose → Ticket → Workplan → Contained Change → Verify → Repair → Evidence**

Do not wander into unrelated provider research.
Do not run browser smoke.
Do not spend owner money.
Do not create parallel model/capability registries.
Do not auto-create Projects for standalone jobs.
Do not give workers unrestricted filesystem/shell authority.
Do not claim self-healing because a helper returns a recovery action.
Do not edit LocAI's live source tree in v6.6.

Use production-callsite deterministic tests.

Package when the gates pass.

**Make v6.6 the release where LocAI stops merely knowing that something is wrong and starts turning that knowledge into controlled, verifiable work.**
