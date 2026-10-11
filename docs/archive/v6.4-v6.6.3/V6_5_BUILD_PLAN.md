# LocAI Studio v6.5 Build Plan
## Mission Control + Verified Artifact Production
### Target: the halfway point between **behold** and **Behold.**

**Baseline:** v6.4.8  
**Release type:** Major capability release  
**Primary objective:** Move LocAI from *coordinating model work* to *planning, executing, verifying, repairing, and presenting durable outcomes*.

---

## 0. Release definition

v6.5 earns the version bump only if both of these are true:

1. **LocAI can show the user how complex work will happen before money is spent, then show how it actually happened during and after execution.**
2. **A Hub job can finish as a verified, runnable artifact rather than merely a collection of model responses or written files.**

The editorial/book benchmark proved the current system can already coordinate multiple models around prepared source material at useful cost. v6.5 builds the next layer above that working foundation.

The flagship v6.5 benchmark is the **odd-time-signature visualizer/metronome**: a small interactive artifact requested in natural language, planned in the Hub, built by an assigned worker, deterministically checked, reviewed by a verifier, repaired if needed, and opened inside LocAI as a runnable artifact.

This is **not** a music-specific feature. It is the first benchmark for a general interactive-artifact pipeline that can later support small web apps, chess, Three.js scenes, visualizers, utilities, prototypes, and other project outputs.

---

# 1. Non-negotiable execution rules

These are release constraints, not suggestions.

### 1.1 Preserve proven v6.4.8 behavior
Do not regress or casually refactor:

- Projects prepared/Deep Work source retrieval.
- Raw fallback retrieval and retrieval provenance.
- DOCX extraction and preview.
- PDF extraction and original preview.
- Working `Jump to` behavior.
- The finally-correct Generate center-area scrolling behavior.
- Project file/source scoping.
- Hub project-file job execution.
- Hub file writes.
- Hub approval/review lifecycle.
- Hub spend ledger.
- Roundtable prepared-source access.
- Roundtable editorial-review workflow.
- Existing provider transports that currently work.
- Local Gallery as authoritative media storage.
- Current safe workspace/path-containment rules.

### 1.2 No autonomous browser smoke testing
The owner performs visual/browser/API smoke tests.

Engineer/Cloud work may run only:

- typecheck;
- production build;
- deterministic unit/integration/regression tests;
- local fixture-driven artifact checks;
- safe local script/runtime checks that incur **$0 provider spend**.

Do **not** launch a browser and visually smoke the app unless the owner explicitly asks for it.

### 1.3 No paid provider calls
No live paid provider smoke tests.

### 1.4 No audit campaigns
Do not turn this build into a general refactor, lint campaign, model-catalog audit, provider-refresh campaign, or unrelated UI redesign.

Investigate only what is required to implement the scoped capability or to fix a directly blocking regression discovered while doing so.

### 1.5 No duplicate state systems
Extend the existing:

- Hub planner/job/task state;
- Project source index;
- artifact/workspace primitives;
- spend ledger;
- recommendation evidence;
- provider registry;
- task verification state.

Do not create parallel databases or duplicate authorities for the same concepts.

### 1.6 No release split without owner approval
The v6.4.7 split created unnecessary ambiguity and regressions. Treat this as **one v6.5 release** unless the owner explicitly approves a split.

---

# 2. Baseline truth entering v6.5

The following are considered owner-proven enough to build on:

### Projects / retrieval
- DOCX parsing works.
- PDF parsing works.
- Deep Work/prepared source creation works.
- Prepared retrieval works and reports provenance.
- Raw fallback works and reports that it was fallback.
- Targeted retrieval can avoid rereading entire long documents.
- Cheap models can successfully answer from prepared source.

### Roundtable
- Multiple providers can review shared long-form source.
- The editorial-review + launch stance is useful in practice.
- Seats can behave as differentiated editorial/market roles.
- Long manuscript context can be handled through selective source retrieval rather than full-manuscript injection.
- The benchmark exposed provider/tool/configuration failures that should become explicit runtime states rather than silent degradation.

### Hub
- Jobs can be created and approved.
- A model can execute a task against Project sources.
- Files can be written back into the Project.
- Review/verification state exists.
- Spend and job history exist.
- Lessons/evidence telemetry exists, though it is still immature.
- Model recommendation evidence can improve from real successful work.
- Workspace/repository primitives already exist underneath the UI.

v6.5 should **compose and mature these existing capabilities**, not replace them.

---

# 3. Pillar A — Hub Mission Control

## Goal

Make the Hub a real operational control surface for complex jobs.

The user should be able to understand:

- what is being built;
- who is doing each part;
- which model/provider each worker uses;
- what each task depends on;
- what can run in parallel;
- what is blocked;
- current state;
- estimated vs actual cost;
- verification status;
- produced artifacts;
- retries/repairs/fallbacks;
- final outcome.

## 3.1 One lifecycle, one visual language

Use one canonical state model from planning through completion.

Recommended top-level lifecycle:

1. **Draft**
2. **Team**
3. **Plan**
4. **Approve**
5. **Run**
6. **Review**
7. **Complete**

Do not show `Blocked` as a permanent final stage. `Blocked` is a task/job condition and should appear only when true.

The stage header, job state, task board, timeline, ledger, and task inspector must all derive from the same source of truth.

## 3.2 Mission Control board

Evolve the current Hub board into a worker/task timeline rather than adding a separate dashboard.

The same job representation should support:

- pre-run plan;
- live execution;
- completed historical record.

Each task should expose:

- role;
- selected model;
- task brief;
- dependencies;
- estimated spend;
- actual spend;
- status;
- attempt count;
- verifier;
- produced files/artifacts;
- repair lineage;
- duration;
- failure reason if applicable.

Keep the visual density high but legible. Do not turn this into a giant enterprise dashboard.

## 3.3 Worker lanes

Tasks should visually belong to their assigned worker/role/model.

A user should be able to see, at a glance:

- Lead planned this;
- Implementer is building;
- Reviewer is waiting;
- verifier found an issue;
- repair returned to Implementer;
- artifact passed.

This is the beginning of the “watch the squad work” experience.

---

# 4. Pillar B — Editable plan before spend

## Goal

The Lead proposes a plan; the user remains final authority.

Before approval, the user must be able to inspect and modify:

- task decomposition;
- worker roles;
- model assignments;
- dependencies;
- parallel/sequential execution;
- verifier assignment;
- task/job budget ceilings;
- artifact expectation;
- output target;
- retry/repair limits.

## 4.1 Plan should be a real object

Do not reduce the plan to prose only.

The human-readable plan and executable task graph should be two views of the same canonical structure.

A plan edit must alter the execution graph.

## 4.2 Estimates

Show:

- expected provider/model;
- estimated task spend;
- estimated total;
- uncertainty when rate/cost is not known.

Retain adaptive cost precision, including micro-cent visibility for tiny jobs.

Never display unknown cost as zero.

## 4.3 Approval

Approval should freeze a specific plan revision.

If the plan changes after approval, require acknowledgement/reapproval before new paid execution.

---

# 5. Pillar C — General artifact lifecycle

## Goal

A Hub job must be able to produce a recognized artifact rather than merely arbitrary files.

Create/finish a canonical artifact lifecycle using the existing workspace/artifact primitives.

## 5.1 Minimum artifact contract

An artifact should carry at least:

- artifact id;
- Project id;
- source Hub job id;
- producing task id;
- producing role/model/provider;
- artifact type;
- title;
- entry point;
- file manifest;
- revision;
- created timestamp;
- verification state;
- verifier;
- verification notes;
- accepted/rejected state;
- total attributable spend where known.

## 5.2 First supported runnable type

Implement a narrow first runtime:

`interactive-web`

Expected baseline:

- HTML;
- CSS;
- JavaScript;
- local assets.

Do not require a framework.

Do not require npm dependencies for the benchmark.

A small self-contained web artifact should be the easiest and safest first success case.

## 5.3 Artifact result card

A successful job should not end with:

> index.html created

It should end with an artifact result such as:

**Odd Meter Visualizer**  
Verified ✓ · revision 2 · built by [model] · verified by [model] · $X

Actions:

- Open artifact
- Inspect files
- View verification
- View lineage
- Reopen in Project
- Download/export if existing architecture supports it safely

---

# 6. Pillar D — Interactive Artifact viewer/runtime

## Goal

Open runnable artifacts **inside LocAI**.

## 6.1 Runtime boundary

Generated artifact code must not gain authority over the LocAI application.

Preserve existing sandbox/path-containment principles.

The runtime should have:

- a constrained artifact root;
- a known entry point;
- no arbitrary access to LocAI application state;
- no arbitrary repository write access from the viewer;
- clear failure rendering if the artifact cannot launch.

## 6.2 Viewer behavior

The viewer should support:

- launch;
- reload;
- revision identity;
- artifact metadata;
- verification status;
- safe close;
- responsive resize.

Do not build a full IDE in this release.

## 6.3 Project integration

Accepted artifacts should remain associated with their Project.

The user should be able to reopen a previously accepted artifact without rerunning the Hub job.

---

# 7. Pillar E — Verification → repair → re-verification

## Goal

A verifier finding a defect should create a targeted repair path rather than ending the run or starting the entire job over.

## 7.1 Verification states

At minimum:

- pending;
- checking;
- pass;
- fail;
- repair requested;
- repairing;
- rechecking;
- accepted;
- blocked.

## 7.2 Repair task

A failed verification should generate a scoped repair task carrying:

- original task;
- artifact revision;
- verifier findings;
- failing deterministic checks;
- relevant files only;
- existing budget/retry limits.

Do not resend the entire Project or entire historical transcript unless required.

## 7.3 Bounded loops

Repair must obey:

- retry ceiling;
- job cost ceiling;
- explicit user stop;
- provider/model availability.

No infinite “self-healing.”

## 7.4 User authority

The user may:

- accept despite warning;
- request repair;
- change repair model;
- cancel;
- inspect the failure.

---

# 8. Pillar F — Deterministic artifact checks

## Goal

Give the verifier real evidence without autonomous browser wandering.

For `interactive-web`, add safe deterministic checks such as:

- entry file exists;
- referenced local files exist;
- HTML parses;
- script syntax validates;
- no broken local asset references;
- declared artifact manifest is internally valid;
- artifact runtime can load without immediate fatal error in the sanctioned local test harness;
- benchmark-specific fixture checks where practical.

Tests should operate on local generated files only.

No paid calls.

No open-ended internet use.

No visual browser smoke.

---

# 9. Pillar G — v6.5 benchmark: Odd Time Signature Visualizer

## Purpose

This is the first owner-facing proof that the Hub can manufacture a working interactive product.

## 9.1 Benchmark request

The build should be capable of successfully handling a natural-language request approximately equivalent to:

> Build an interactive odd-time-signature visualizer/metronome. Let me select meters such as 5/8, 7/8, 9/8 and 11/8; enter groupings such as 2+2+3; adjust tempo; start and stop playback; visually show the current beat/subdivision; and audibly accent the beginning of each grouping.

The artifact should be achievable with plain browser technologies. Web Audio API is an appropriate implementation route, but the Hub should not be hard-coded to that solution.

## 9.2 Functional acceptance

At minimum:

- meter selector;
- grouping input;
- grouping validation against the meter;
- tempo control;
- start/stop;
- visible current beat;
- visible group boundaries;
- audible downbeat/group accents;
- responsive layout;
- sensible error state for invalid grouping.

## 9.3 Why this benchmark matters

It forces LocAI to prove:

- planning;
- role/model selection;
- code generation;
- file creation;
- task dependencies;
- deterministic checks;
- verification;
- repair;
- runnable artifact presentation;
- cost accounting;
- outcome telemetry.

A fluent text answer cannot fake success.

---

# 10. Pillar H — Lessons Learned becomes planner evidence

## Goal

The recommendation system should learn from successful and failed work, not merely provider call volume.

## 10.1 Evidence to record

For every executed task, where available:

- task class;
- role;
- model/provider;
- first-pass success;
- completion;
- verification pass/fail;
- repair count;
- retries;
- fallbacks;
- time;
- spend;
- artifact produced;
- artifact accepted;
- tool failures;
- user rejection/acceptance.

## 10.2 Recommendation behavior

Recommendation should increasingly answer:

> Which model has actually done well at *this kind of work in LocAI*?

Do not overfit from one sample.

Published pricing/capability facts remain distinct from local observed evidence.

## 10.3 Existing Kimi/Qwen history

Preserve and continue historical evidence already accumulated.

Do not reset recommendation telemetry during schema/UI changes.

---

# 11. Pillar I — Failure visibility and provider resilience

The editorial benchmark exposed several failure modes that must become first-class execution data.

## 11.1 Explicit failures

Mission Control must visibly distinguish:

- provider unavailable;
- invalid provider/model configuration;
- missing tool;
- transport error;
- timeout;
- response truncated;
- context/budget ceiling hit;
- verifier failure;
- artifact runtime failure;
- user cancellation.

Do not convert these to generic “failed.”

## 11.2 Provider/model settings

Prevent known-invalid request combinations before spend where the provider contract is already known.

Example class exposed in Roundtable testing:

- reasoning/thinking budget incompatible with `max_tokens`.

Configuration should be normalized by provider/model contract, not by generic UI assumptions.

## 11.3 Fallback/reassignment

When allowed by the plan, a failed worker may be:

- retried;
- switched to an approved fallback model;
- reassigned;
- blocked for user action.

Record the change in telemetry and lineage.

Do not silently substitute providers.

---

# 12. Pillar J — Self-healing groundwork

v6.5 should **begin**, not claim to complete, self-healing.

The artifact repair loop is the first production-grade self-healing primitive.

Architect the path so future jobs can safely perform:

1. inspect workspace;
2. make scoped edits;
3. run deterministic checks;
4. receive verifier findings;
5. repair;
6. rerun checks;
7. package result.

Do not yet advertise unrestricted autonomous repository repair.

Do not let a generated artifact modify LocAI itself.

---

# 13. Roundtable / Projects adjacency

The book benchmark is already a success. Do not redesign either space around editorial work.

Editorial review remains one **stance/job configuration among many**.

## 13.1 Preserve generic architecture

Projects, Roundtable, and Hub must remain general work systems.

Book/editorial concepts belong in:

- presets;
- stances;
- roles;
- job templates;
- source preparation modes;
- instructions.

Not in hard-coded product identity.

## 13.2 Roundtable hardening only where adjacent

If work in this release touches shared provider/runtime logic, preserve:

- prepared-source retrieval;
- role differentiation;
- editorial stance;
- launch-coach configuration;
- builder/session-note behavior.

Do not launch a Roundtable redesign.

## 13.3 Prepared-source reuse

The artifact/planner work should be compatible with the existing prepared-source seam.

A Hub task that needs Project documents should retrieve only what it needs instead of receiving entire long documents by default.

---

# 14. Hub Squad / Mission Control information architecture

The old Hub “Account” concept has evolved beyond an account page.

For v6.5, consolidate naming around the actual function.

Recommended structure:

- **Mission Control** — jobs, plans, execution, live/historical runs.
- **Squad** — models, roles, recommendation evidence, capability/depth chart.
- **Presets** — role presets, job presets, reusable team definitions.
- **Global Ledger** — spend + Lessons Learned.

Exact labels can be tuned during implementation, but do not call the squad/depth-chart surface simply `Account`.

Do not redesign the global Accounts provider-connection area as part of this work.

---

# 15. Mission Control UI rules

### 15.1 Avoid Windows-95 controls
Use the existing LocAI glass/chip/control language.

Do not introduce raw browser-looking:

- text inputs;
- selects;
- number steppers;
- unstyled dropdowns.

### 15.2 Information hierarchy
Mission Control needs stronger hierarchy than the current flat scattered board.

Recommended visual priority:

1. job state / spend / stop;
2. phase progression;
3. task/worker board;
4. active task inspector;
5. artifacts;
6. telemetry/log.

### 15.3 Popovers/panels
Task/artifact inspectors must respect the settings siderail and viewport.

No panels should render underneath or behind the rail.

### 15.4 Navigation persistence
Navigating away and back to a running job should preserve:

- current stage;
- active workers;
- timers/progress where truthful;
- task states;
- costs;
- inspector state where appropriate.

---

# 16. Spend and telemetry

Retain the adaptive formatter already proven in the previous work.

Examples of desirable output:

- `$0.07`
- `$0.004`
- `$0.0004`
- `<$0.000001`
- true zero remains `$0.00`
- unknown remains `rate unknown`

Use the same canonical ledger for:

- job total;
- task total;
- artifact cost attribution;
- role/model evidence.

Do not maintain parallel totals that can drift.

---

# 17. Suggested implementation gates

Do not perform these as independent releases. They are build gates inside v6.5.

## Gate 1 — Canonical Mission Control state
- Verify one state authority for phase/job/task state.
- Remove UI-only stage inference.
- Ensure `Blocked` is conditional, not a permanent stage.

## Gate 2 — Editable executable plan
- Canonical plan/task graph.
- Model/role/dependency edits.
- Revision + approval semantics.
- Spend estimates.

## Gate 3 — Artifact contract
- Finish artifact registration.
- Project/job/task lineage.
- Manifest + revisions.

## Gate 4 — Interactive-web runtime
- Safe artifact root.
- Entry-point launch.
- In-LocAI viewer.
- Reopen accepted artifact.

## Gate 5 — Deterministic checks
- Manifest/files/syntax/runtime-load fixtures.
- No paid calls.

## Gate 6 — Verification and repair
- Fail → repair task → recheck.
- Bound retries and cost.
- User override.

## Gate 7 — Mission Control presentation
- Worker lanes.
- Task states.
- Inspector.
- Artifact status.
- Live/historical parity.

## Gate 8 — Lessons Learned integration
- Record task outcome evidence.
- Preserve existing history.
- Make recommendations consume actual outcomes.

## Gate 9 — Failure normalization
- Provider/config/tool/runtime/truncation failures.
- Explicit retry/fallback/reassign behavior.

## Gate 10 — Odd-meter benchmark fixtures
- Deterministic fixtures for artifact manifest and basic behavior.
- Do **not** perform owner visual smoke.

## Gate 11 — Release gates
- typecheck;
- build;
- v6.5 deterministic suite;
- existing relevant regression suites;
- version bump;
- release notes;
- package.

---

# 18. Regression requirements

At minimum, deterministic regression must prove that v6.5 does not break:

- Project prepared search.
- Project raw fallback.
- DOCX extraction/preview.
- PDF extraction/original preview.
- Roundtable source retrieval.
- Roundtable stance loading.
- Hub project-source jobs.
- Hub project file writes.
- Hub approval and review states.
- Hub ledger writes.
- Recommendation evidence persistence.
- Generate central-area scroll behavior.
- Existing provider interaction transports touched by shared changes.

If a test encodes an obsolete contract, supersede it explicitly with a comment explaining why. Do not silently delete failing regression coverage.

---

# 19. Owner smoke plan — performed by owner, not engineer

The packaged v6.5 handoff should include a short owner smoke checklist, but the engineer must **not run it**.

Recommended owner sequence:

### Smoke 1 — Existing Project retrieval
Verify prepared retrieval still reports prepared provenance and only retrieves relevant chunks.

### Smoke 2 — Existing Roundtable benchmark
Open the editorial stance and verify seats/source retrieval still behave.

### Smoke 3 — Cheap Hub file job
Run the known cheap project-file job and verify write/review/ledger flow.

### Smoke 4 — Mission Control planning
Create a multi-task artifact job; edit at least one model/dependency before approval.

### Smoke 5 — Artifact build
Request the odd-time visualizer.

### Smoke 6 — Artifact open
Open the produced artifact inside LocAI.

### Smoke 7 — Deliberate verifier failure
Use a fixture or known test case that causes a deterministic verification failure, then confirm targeted repair + recheck.

### Smoke 8 — Lessons Learned
Confirm the completed artifact run appears as observed task evidence without overwriting published capability facts.

---

# 20. Out of scope for v6.5

Unless required to fix a direct regression caused by this work:

- full Projects redesign;
- full Roundtable redesign;
- global Accounts overhaul;
- Compare redesign;
- generative-provider refresh;
- new frontier providers simply to increase provider count;
- Three.js as a required runtime;
- AI Music Studio;
- arbitrary npm/package execution;
- autonomous browser QA;
- unrestricted self-editing of LocAI;
- broad styling cleanup;
- generic lint/refactor campaign;
- giant model-catalog update.

These can follow once the artifact factory is stable.

---

# 21. Definition of done

v6.5 is complete only when deterministic coverage plus owner smoke can demonstrate the following chain:

**Natural-language objective**  
→ **Lead proposes structured plan**  
→ **user edits team/plan**  
→ **cost shown**  
→ **user approves**  
→ **dependent tasks execute**  
→ **Mission Control reflects truthful live state**  
→ **files become a registered artifact**  
→ **deterministic checks run**  
→ **verifier passes or requests a scoped repair**  
→ **repair is performed within limits**  
→ **artifact re-verifies**  
→ **user opens the runnable artifact inside LocAI**  
→ **artifact remains attached to the Project**  
→ **spend/outcome evidence updates Lessons Learned**.

The odd-time-signature visualizer is the first benchmark, not the product identity.

If LocAI can do that reliably, v6.5 has earned its number.

---

# 22. Final engineer directive

Build toward the **existing architecture**, not around it.

The book benchmark proved the retrieval/orchestration core. The job/file-write benchmark proved the Hub can execute. The next missing seam is the conversion of planned work into a verified, reopenable artifact.

Prioritize that seam.

Do not wander.

Do not spend owner money.

Do not visually smoke in a browser.

Do not replace proven systems with cleaner-looking duplicates.

Get in, establish Mission Control + artifact production + bounded repair, run deterministic gates, package v6.5, and hand it back to the owner for smoke.
