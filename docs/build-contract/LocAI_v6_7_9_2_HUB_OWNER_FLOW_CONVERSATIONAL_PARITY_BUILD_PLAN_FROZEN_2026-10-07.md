# LocAI v6.7.9.2 — Hub Owner-Flow Closure + Conversational Presentation / Receipt Parity Build Plan
## Repair the failed v6.7.9.1 owner workflow, then normalize Interact · Projects · Roundtable without rebuilding proven foundations

**Status:** FROZEN REV 2 / ACTIVE IMPLEMENTATION SCOPE — source re-audit completed against the exact packaged baseline  
**Draft date:** 2026-10-06  
**Target release:** `6.7.9.2`  
**Current implementation baseline audited:** `LocAI-studio_v6.7.9.1-corrective.zip`  
**Current baseline ZIP SHA-256:** `645e0062c56ccf0a2cd19e9d6b33a4129a4488418739a7ad82b7749d82699d99`  
**Current normalized baseline identity:** `1281 files · ec0c0b20723dfab54fbed385e8e310bb5c815e990f12ff561711f48bca9829f9`  
**Release type:** focused Hub owner-flow + conversational/surface-parity corrective  
**Paid/live provider testing by builder:** forbidden  
**Owner browser/visual smoke:** deferred to owner


---

# 0. DRAFT POSTURE

The v6.7.9.1 corrective reissue **failed the first meaningful owner smoke before execution**.

Treat that as a release failure, not as a partially successful owner workflow.

The exact smoke exposed a coherent failure chain:

```text
owner goal
→ planner produced a semantically bad task execution requirement
→ approval blocked
→ owner used normal Revise plan / Save Plan workflow
→ task execution requirement remained stale
→ Acceptance Contract became stale against the edited goal
→ approval gained a second blocker
→ UI exposed internal capability and verifier repair controls
→ owner still could not run the job
```

This plan now has **two equal product objectives**:

1. close the source-confirmed Hub owner-flow defects that prevented a sane user from reaching Run;
2. implement the previously-audited conversational presentation / receipt parity corrective.

Do not describe the Hub portion as closed until an owner can move from goal to approval without manually understanding shell, Node, package-install, execution-network isolation, verifier scripts, or internal scheduler state.

The lower-level v6.7.9.1 economics, Runtime II, acceptance-verification and recovery infrastructure should be **reused**, not rebuilt.

Before implementation, re-audit every named source path against the exact starting tree. If a later baseline replaces the SHA above, update only the baseline identity and preserve the root-cause contract below unless source evidence proves the defect already closed.

---

# 1. PRIMARY OBJECTIVE

## 1.1 Hub owner workflow

The Hub must behave like a product, not a scheduler debugger.

The normal owner path must be:

```text
Goal
→ Plan
→ review concise success / spend / recovery summaries
→ resolve any owner decision in plain language
→ Approve
→ Run
```

A plan revision must update all derived planning state coherently. The owner must never be required to manually reconcile:

- task execution capabilities;
- Acceptance Contract goal identity;
- source-blind verifier scripts;
- recovery eligibility;
- approval blockers;
- execution-environment implementation details.

The core invariant is:

> **A single owner intent change produces one coherent pre-approval plan state, or no plan state changes at all.**

## 1.2 Conversational presentation

LocAI currently has shared conversational data types and several useful shared presentation primitives, but Interact, Projects and Roundtable do not enforce one common semantic presentation contract.

That creates provider- and surface-dependent behavior in:

- Markdown;
- tool/activity receipts;
- source/usage evidence;
- failures/skips;
- participation;
- persistence/reload;
- exports.

The permanent rule after this release:

> **Provider adapters normalize facts. Shared conversational components render them. Surface layout may differ. Provider identity may not choose Markdown semantics, receipt grammar, provenance grammar or failure grammar.**

---

# 2. HARD SCOPE BOUNDARY

## 2.1 Reuse proven v6.7.9.1 foundations

This is **not** another Hub economics / Runtime II / verifier megabuild.

Do not rewrite the already-established authorities for:

- canonical durable Hub budget state;
- reservation / settlement / unresolved exposure;
- scheduler ownership and leases;
- Stop and bounded recovery;
- Runtime II provider replay;
- source-blind acceptance execution;
- artifact identity and verification;
- canonical pricing / capability registries;
- provider Account / Ledger / Capability visual work already completed in the corrective reissue.

Those systems may be touched only where the owner-flow fix must call or present their existing APIs correctly.

## 2.2 Acceptance infrastructure: reconcile, do not replace

Acceptance Contracts remain the verification authority.

In scope:

- keeping the Acceptance Contract synchronized with the current approved goal/plan;
- regenerating/rebinding criteria and source-blind scripts when a material revision requires it;
- presenting criteria sanely.

Out of scope:

- inventing a second acceptance engine;
- replacing the verifier;
- weakening semantic verification to avoid reconciliation work.

## 2.3 Reuse the qualification apparatus

The existing qualification infrastructure is infrastructure now.

Do not rebuild:

- Bench;
- claim parser;
- provider-wire harness;
- Runtime II replay harness;
- source/receipt primitives;
- capability registry;
- pricing authority;
- economic broker.

Add only the smallest permanent tests needed for the exact owner-flow and conversational-parity defects.

## 2.4 CP-07 DeepSeek economics

The original conversational audit identified the DeepSeek direct-fetch / no-UsageReceipt path.

The v6.7.9.1 corrective reissue moved that path into canonical economics. Re-audit it as a regression guard only.

If the starting v6.7.9.2 baseline still bypasses canonical Hub economics, stop and report a baseline regression; do not silently redesign economics inside this release.

---

# 3. SOURCE-CONFIRMED HUB OWNER-FLOW ROOT CAUSES

This section is grounded in the packaged v6.7.9.1 corrective source and the failed Tesseract owner smoke.

## 3.1 RCA-A — planner output is schema-valid but semantically invalid

Relevant production paths:

```text
src/utils/hubPlanContract.ts
STRICT_JSON_INSTRUCTION
validateHubPlan(...)

src/utils/executionEnvironment.ts
taskNeedsExecution(...)
hubExecutionContract(...)
resolveExecutionEnvironment(...)
```

The planner instruction says text-only / analysis tasks should omit `executionRequirements`, but `validateHubPlan()` validates only the JSON shape. It accepts semantically unnecessary execution requirements without checking whether the task actually needs hosted execution.

The failed smoke produced a task equivalent to:

```text
Design UI spec and styles
→ filesystem authoring
→ network: none / enforceably offline
```

That `network: none` flag is enough to make the task an execution task.

For Gemini Antigravity, `resolveExecutionEnvironment()` correctly rejects the task because that environment is provider-managed networking and cannot prove enforceable offline isolation.

The resolver is behaving correctly against a **bad task contract**.

### Root semantic error

The owner goal said the **finished artifact** must have no external runtime network dependency.

That requirement was allowed to leak into the **design-authoring task**.

These are different boundaries:

```text
design / CSS authoring
    no hosted runtime required

build / dependency retrieval
    hosted runtime may be required
    bounded package egress may be required

final artifact runtime
    no external dependency

verification
    enforceably offline
```

The current plan schema does not enforce those distinctions.

## 3.2 Required fix — one canonical task execution-intent normalizer

Add the smallest deterministic semantic layer between validated planner JSON and approval.

Do not create another capability registry.

Classify each task into the existing execution vocabulary, for example:

```text
native-authoring
hosted-build
hosted-compute
offline-verification
provider-managed-runtime
no-execution
```

Exact names may follow current architecture.

Required rules:

### Native authoring

A task whose work is ordinary prose/design/spec/CSS/file authoring through LocAI's native file tools does not acquire a hosted execution environment merely because it needs to read/write job files.

`filesystemRead/filesystemWrite` in the hosted execution contract must not be confused with LocAI-native file authority.

If the planner supplies only hosted filesystem/network flags for a task that has no shell/python/node/package-install/runtime need:

```text
normalize to no hosted execution
```

and record a visible Plan correction.

### Build with dependencies

For a normal Standalone Node/npm build:

```text
shell
node
packageInstall
filesystem read/write
bounded dependency retrieval
```

The canonical contract derives the bounded allowlist.

A planner declaration of `packageInstall: true` + `network: none` is contradictory unless source/dependencies are already provably available offline.

Reject or normalize that contradiction before approval.

### Offline verification

`network: none` belongs on the actual isolated verification task where the host must prove offline behavior.

### Final artifact runtime

“No CDN / no external runtime request” belongs to the artifact/acceptance/runtime contract. It must not automatically become the authoring worker's network contract.

## 3.3 Semantic-plan validation

Extend existing plan validation with cross-field / task-intent checks.

It must catch at least:

- network isolation declared without a real hosted-execution need;
- package installation combined with impossible offline dependency retrieval;
- final-artifact runtime isolation copied onto unrelated authoring tasks;
- execution requirements incompatible with the assigned seat when a semantically equivalent native-authoring path exists;
- a design/spec/review task unnecessarily promoted into a hosted-runtime task.

The validator may perform a deterministic safe normalization only when semantics are unambiguous.

Every normalization is recorded before approval.

Otherwise fail planning with one plain-English planner problem rather than handing the owner infrastructure switches.

---

## 3.4 RCA-B — `Revise plan` is not a coherent semantic revision

Relevant production paths:

```text
src/utils/hub.ts
returnJobToPlan(...)
planApprovalBlockers(...)

src/utils/hubMissionControl.ts
savePlanEdits(...)

src/components/HubWorkspace.tsx
goal editor / Revise plan / Save Plan
```

The failed smoke exposed the exact state bug:

1. `returnJobToPlan()` clears approval and increments revision but retains the existing Acceptance Contract.
2. editing `job.goal` marks the plan stale;
3. `savePlanEdits()` deliberately saves the owner's local edits and sets `planStale: false`;
4. `savePlanEdits()` does **not** reconcile:
   - Acceptance Contract goal identity;
   - criteria;
   - source-blind verifier scripts;
   - semantically-derived execution requirements;
   - recovery coverage;
5. `planApprovalBlockers()` then correctly finds:

```text
acceptanceContract.goal !== job.goal
```

and adds:

```text
Success criteria describe a different goal.
```

The original execution blocker remains too.

The owner therefore receives **more blockers after following the normal revision flow**.

## 3.5 Required fix — atomic Plan Revision Bundle

Introduce one canonical pre-approval revision transaction.

A semantic revision bundle contains at least:

```text
goal
tasks / dependency graph
task assignments
task execution intent / requirements
Acceptance Contract
source-blind verifier scripts
artifact producer designation
output requirements
derived recovery coverage snapshot
plan fingerprint / revision
```

The important rule:

> **Commit the revised bundle atomically, or retain the prior coherent bundle unchanged.**

No UI action may make the plan look saved while leaving derived authorities stale.

## 3.6 Two revision modes, with sane defaults

### Default: Revise with intent

`Revise plan` should default to a small owner-facing prompt:

```text
What should change?
```

The owner writes normal product intent.

Example:

> The UI design task is authoring-only. It should not need a runtime or network isolation. Keep offline isolation on final verification.

LocAI sends the current plan + current Acceptance Contract + revision instruction to the existing Lead planner and receives a **complete revised bundle**.

Then:

1. validate the complete plan;
2. run semantic execution-intent normalization;
3. regenerate Acceptance Criteria if the goal/meaning changed;
4. regenerate source-blind verifier scripts for changed criteria;
5. preserve unchanged criterion IDs where meaning is unchanged;
6. recompute recovery coverage;
7. commit the whole revision together;
8. return to one approval gate.

This may be a paid planning turn. Show the estimate before sending.

### Advanced: Edit manually

Keep direct task/goal editing for power users.

But `Save Plan` must not falsely mark a semantically stale plan current.

Before it can set `planStale: false`, run a reconciliation gate.

If manual edits materially affect:

- goal meaning;
- task behavior;
- execution requirements;
- artifact contract;
- acceptance meaning;

then Save Plan becomes:

```text
Save & reconcile
```

and must update the derived bundle before approval.

If reconciliation needs a planner/verifier call, disclose the estimated cost and ask once.

Purely structural edits that do not alter semantics may remain local/free.

## 3.7 Material-change detection

Do not use raw string equality alone.

Add a typed plan-delta classifier over existing fields.

At minimum distinguish:

```text
cosmetic/local:
  title wording
  card order where dependency semantics are unchanged
  non-semantic owner notes

semantic:
  goal change
  task detail / deliverable change
  role / authority change
  execution requirement change
  dependency change
  acceptance-affecting output change
```

A semantic delta invalidates/reconciles the appropriate derived planning state.

---

## 3.8 RCA-C — normal blocker resolution exposes infrastructure knobs

Relevant production path:

```text
src/components/HubWorkspace.tsx
ApprovalResolverSheet(...)
```

The current execution resolver exposes:

- shell;
- python;
- node;
- filesystem read/write;
- package install;
- artifact export;
- MCP;
- worker environment IDs;
- task network mode.

That is useful diagnostic/advanced tooling.

It is not an acceptable primary owner workflow.

## 3.9 Required fix — owner-level resolver first, Advanced second

For a known planner/semantic mismatch, the normal resolver must explain the intent-level issue.

Example:

```text
UI design does not need a hosted runtime.
LocAI can remove the unnecessary runtime requirement while keeping
offline verification on the finished artifact.

[Fix plan]
[Advanced…]
```

The normal fix must call the same canonical semantic-plan authority described above.

Only `Advanced…` exposes the low-level execution editor.

For genuine owner authority choices, use plain-language permission prompts:

```text
This build needs a hosted Node environment and temporary access to the npm registry.
Allow for this task?

[Allow]
[Review details]
```

Do not ask a normal owner to synthesize an execution contract from checkboxes.

---

## 3.10 RCA-D — State Check duplicates routine approval blockers and calls them contradictions

Relevant production path:

```text
src/utils/hubDiagnostics.ts
diagnoseHubState(...)

src/components/HubWorkspace.tsx
State check
```

`diagnoseHubState()` currently begins by mapping every `planApprovalBlocker()` into an error finding.

That means an expected pre-approval requirement such as:

```text
execution authority not yet approved
```

is presented again as:

```text
State check: contradiction
```

This duplicates the same problem in multiple places and incorrectly implies the persisted Hub state is internally impossible.

## 3.11 Required fix — separate invariant failures from approval readiness

`diagnoseHubState()` should report **state-machine contradictions only**.

Routine approval blockers belong to one approval/readiness authority.

Do not seed diagnostic invariant findings directly from `planApprovalBlockers()`.

Mission Control behavior:

```text
expected pre-run blocker
→ Approval / Readiness summary

actual impossible internal state
→ State check / diagnostics
```

Hide State Check entirely when there is no real invariant contradiction.

---

## 3.12 RCA-E — Recovery coverage conflates capability, authority and readiness in owner presentation

The canonical recovery calculation may retain its Full / Limited / Single-seat / None level.

The owner presentation must distinguish why coverage is unavailable.

Examples:

```text
Needs approval
  compatible worker exists; execution cost authority not approved yet

Single-seat
  primary worker is eligible; no compatible alternate

No compatible worker
  no approved/configured seat can satisfy the task

Ready
  fallback path is available
```

Do not present every pre-approval authority gap as catastrophic `None`.

Do not change scheduler truth merely to make the UI look nicer.

This is a presentation classification over canonical eligibility evidence.

---

## 3.13 RCA-F — Mission Control exposes the evidence layer as the primary product

Relevant production paths:

```text
AcceptanceContractPanel(...)
RecoveryCoveragePanel(...)
Task Inspector
ApprovalBlockerList(...)
State check
```

The current Board simultaneously exposes:

- full Acceptance Criteria;
- raw fixed-interaction JSON;
- full Recovery Coverage for every task;
- seat-by-seat eligibility;
- output token allowances;
- technical task requirements;
- approval blockers;
- duplicate State Check diagnostics;
- task execution internals.

This makes the owner solve the implementation model instead of review the plan.

## 3.14 Required information hierarchy

The normal pre-run board should prioritize:

```text
Goal
Plan graph
one readiness summary row
one actionable blocker surface, if needed
```

Recommended compact row:

```text
$0.06 settled · $2.94 headroom
[4 tasks · est $0.76]
[Acceptance · 7]
[Recovery · 1 issue]
[Spend details]
```

Rules:

### Static economics

The non-clickable settled/headroom status sits at the **left** and is visually distinct from buttons.

Do not style static status as an interactive pill.

### Acceptance

Replace the full always-open Acceptance Contract section with:

```text
[Acceptance · 7]
```

popover / sheet.

Normal detail shows plain-English criteria first.

Per-criterion implementation details are secondary.

Raw fixed-interaction JSON belongs under:

```text
Advanced verification details
```

and is collapsed by default.

### Recovery

Replace the full always-open Recovery Coverage section with:

```text
[Recovery · Ready]
[Recovery · Single-seat]
[Recovery · 1 issue]
```

popover / sheet.

Normal detail shows task-level coverage and the actionable reason.

Seat-by-seat model/environment/token diagnostics are Advanced.

### State check

Only render for a genuine internal invariant failure.

### Task inspector

Default inspector shows:

- what this task does;
- who owns it;
- what it waits for;
- what result is expected;
- current status.

Move:

- exact execution environment;
- raw tool/capability requirements;
- token allowance basis;
- verifier internals;
- scheduler identities

behind Advanced / Diagnostics.

## 3.15 One problem, one owner-facing representation

Do not show the same blocker simultaneously as:

```text
Approval blocked
Recovery None
State check contradiction
Task inspector failure
```

The canonical evidence may be referenced from all internal systems, but the normal UI chooses one primary owner action.

---

## 3.16 P0 release gate — exact Owner Revision Reconciliation scenario

Add one permanent deterministic scenario using the existing Hub/Runtime/test infrastructure.

Do not build a new harness.

The fixture should mirror the failed Tesseract smoke closely enough to exercise the real production boundaries:

### Proposed crew

```text
Claude Lead
GPT implementer with Hosted Shell
Gemini UI/UX writer
```

### Goal

Interactive offline-capable Three.js-style artifact with:

- design work;
- package build;
- implementation;
- isolated offline verification;
- semantic acceptance.

### Initial bad plan fixture

Deliberately include the reproduced semantic error:

```text
Design UI spec and styles
executionRequirements:
  filesystemRead: true
  filesystemWrite: true
  network: none
```

The production semantic normalizer must prevent this from becoming an owner blocker.

### Revision path

Exercise the actual owner-facing revision action with a plain-English revision.

Assert that one revision transaction updates coherently:

```text
current goal
tasks
execution intent
Acceptance Contract goal
criteria
source-blind scripts
recovery coverage
fingerprint / revision
approval blockers
```

### Mandatory assertions

- no `acceptance:goal-drift`;
- no unnecessary execution blocker on design-only task;
- build task keeps required package/runtime authority;
- verification task remains enforceably offline;
- Acceptance Contract and job goal identify the same revision;
- changed behavioral criteria have source-blind scripts from the current contract;
- recovery coverage is recomputed from current tasks;
- owner does not open Advanced execution settings;
- State Check does not duplicate ordinary blockers;
- approval becomes reachable when genuine owner authorities are satisfied;
- previous paid spend/history remains intact across revision;
- one revision request cannot partially commit half of the derived state.

Then continue through the existing deterministic complete-job path far enough to prove the reconciled approved plan is actually schedulable.

This is an **owner-flow release gate**, not a synthetic helper-unit test.

---

# 4. SOURCE FINDINGS IN SCOPE

This build carries two source-audit authorities:

1. the v6.7.9.1 corrective source + failed Tesseract owner smoke root causes in §3;
2. the Conversational Presentation / Receipt Parity audit findings below.

Both must be re-audited against the exact starting baseline before edits.

| Audit ID | Scope |
|---|---|
| CP-01 | Shared `InterleavedTurn` splits one Markdown document into independently parsed fragments |
| CP-02 | Roundtable bypasses shared `ToolDisclosure` and raw-dumps tool events |
| CP-03 | Roundtable per-turn work-log activity does not survive reload |
| CP-04 | Projects send contract drops provider-native `ChatToolEvent` data |
| CP-05 | Roundtable participation summary ignores failed seats |
| CP-06 | Roundtable failure/preflight UX is a raw global diagnostic string |
| CP-08 | Projects retains legacy string-sniffed raw “Tool / search details” rendering |
| CP-09 | Projects/Roundtable exports discard structured evidence; “lossless” is inaccurate |
| CP-10 | No shared conversational failure disclosure grammar |
| CP-11 | Shared tool disclosure lacks a central display-preview size contract |
| CP-12 | Qualification proves transport more often than presentation parity |
| CP-13 | Roundtable “Deliverables are available in Files” is not current-run evidence based |
| CP-14 | Qwen-vs-DeepSeek visual difference is accidental event volume, not intentional renderer quality |
| CP-15 | Shared receipt primitives exist, but surface composition remains inconsistent |

**CP-07 is excluded from this release unless baseline re-audit shows the v6.7.9.1 corrective failed to close it.**

---

# 5. ADJACENT OWNER-REQUESTED SURFACE PARITY

## 4.1 Roundtable Home / Overview must visually converge with Projects Home / Overview

The owner has identified a clear visual sibling mismatch:

- Projects Home / Overview now reads as a composed LocAI workspace;
- Roundtable Home / Overview still looks like an earlier-generation surface with different card grammar, typography, spacing, density and hierarchy.

This is adjacent to conversational parity and belongs in this release.

## 4.2 Required relationship

Roundtable should not become a clone of Projects.

It should become its **visual sibling**.

Use Projects Home / Overview as the reference for:

- title hierarchy;
- header typography;
- summary metadata;
- cards/panes;
- section labels;
- spacing rhythm;
- border radius;
- surface/glass treatment;
- information density;
- empty-state treatment;
- font sizing;
- action placement.

Retain Roundtable-specific content:

- sessions;
- shared files/sources;
- participants/producer;
- recorded spend;
- recent activity;
- table brief/objective;
- Roundtable-specific controls.

Do not redesign Projects merely to make parity easier.

Owner visual acceptance remains required.

---

# 6. P0 — STOP SPLITTING RAW MARKDOWN BEFORE PARSING

## 5.1 Confirmed architectural defect to re-audit

The audited implementation uses shared `InterleavedTurn` logic that slices assistant `content` at activity offsets and runs each text fragment through `MessageContent` independently.

One logical Markdown document can therefore become:

```text
MessageContent(fragment A)
activity row
MessageContent(fragment B)
```

That can invalidate:

- fenced code;
- tables;
- ordered/unordered lists;
- emphasis;
- headings and associated blocks;
- other constructs whose meaning depends on adjacent Markdown source.

Provider output is not necessarily malformed.

The presentation layer is allowed to break it.

## 5.2 Required invariant

> **One logical assistant Markdown document must preserve one semantic Markdown parse.**

Activity/tool chronology may not arbitrarily cut raw Markdown and independently reparse the fragments.

## 5.3 Implementation options

Choose the smallest architecture that satisfies the invariant.

### Preferred

```text
full Markdown document
→ parsed semantic/block representation
→ activity anchored only at safe block boundaries
```

### Acceptable lower-risk corrective

Keep assistant Markdown uninterrupted and move activity into a shared chronological activity disclosure/rail adjacent to the body.

### Transitional only if exact inline chronology is mandatory

Map character offsets to safe parsed block/paragraph boundaries.

Never insert an activity node:

- inside a code fence;
- between a table header and separator/body;
- inside a list item structure;
- inside emphasis/link/code syntax;
- inside any parser-dependent construct.

## 5.4 Do not do

Do not:

- strip Markdown from DeepSeek;
- special-case providers;
- normalize provider prose by regex;
- weaken `MessageContent` to tolerate broken fragments;
- preserve arbitrary character-level interleave at the expense of document semantics.

## 5.5 Regression

Create one reusable Markdown-integrity fixture containing:

- heading;
- bold;
- italic;
- ordered list;
- unordered list;
- table;
- fenced code;
- inline code;
- ordinary paragraphs.

Inject activity offsets inside each construct.

Assert:

- semantic Markdown result matches the no-activity document;
- activity remains visible/reachable;
- provider identity does not change parsing behavior.

---

# 7. P0 — ONE SHARED CONVERSATIONAL PRESENTATION CONTRACT

## 6.1 Goal

Formalize one provider-neutral semantic turn shape or equivalent adaptation layer.

Conceptually:

```ts
type ConversationTurnPresentation = {
  id: string;
  role: 'user' | 'assistant';
  provider?: string;
  model?: string;

  content: string;

  activity?: SafeWorkLogEntry[];
  toolEvents?: ChatToolEvent[];

  usageReceipt?: UsageReceipt;
  sourceReceipt?: SourceReceipt;
  sourceRefs?: MemorySourceRef[];

  participation?: {
    status: 'completed' | 'skipped' | 'failed';
    reason?: StructuredConversationFailure;
  };

  failure?: StructuredConversationFailure;

  producedFiles?: ProducedFile[];
  elapsedMs?: number;
};
```

Exact names should follow current architecture.

## 6.2 Do not create a giant migration

This does **not** require one new mega-store or database rewrite.

The invariant is:

> Interact, Projects and Roundtable arrive at the shared rendering layer with equivalent semantic pieces.

Existing persisted message shapes may adapt into the shared presentation contract.

## 6.3 Shared normal form

Normal conversational presentation should compose existing/shared primitives:

```text
assistant prose
→ shared Markdown/content renderer

safe activity
→ shared Turn Activity / work-log disclosure

provider/client tool outcomes
→ ToolDisclosure

usage/cost
→ UsageReceiptView

source provenance
→ SourceReceiptChip

failure / participation
→ shared Failure / Participation disclosure

current-run produced files
→ shared delivery/file evidence treatment where applicable
```

Surface layout may differ.

Provider identity may not select another receipt grammar.

---

# 8. P0 — ROUNDTable TOOL RECEIPTS MUST USE THE SHARED DISCLOSURE

## 7.1 Existing defect

Roundtable currently owns a bespoke tool-event renderer with raw `<pre>` output.

That is why high-volume DeepSeek tool activity can visually dominate the transcript while another provider appears “cleaner.”

## 7.2 Required behavior

Roundtable must render provider/client tool activity through:

```text
ToolDisclosure
```

or the same shared successor used by Interact/Projects.

Default state:

```text
⚙ Tool / function / search event · concise title
```

collapsed.

On deliberate expansion:

- safe tool identity;
- status;
- concise metadata;
- bounded transcript preview;
- deeper evidence/action where available.

## 7.3 Provider parity

Equivalent Qwen and DeepSeek events must produce the same receipt hierarchy.

Provider event volume may differ.

Renderer grammar may not.

## 7.4 No raw transcript-specific `<pre>`

No normal Roundtable provider event path may own a separate giant raw `<pre>` renderer.

Code/file output can still appear inside the shared bounded detail presentation.

---

# 9. P0 — TOOL OUTPUT PREVIEW BOUNDS BELONG TO PRESENTATION, NOT PROVIDER LUCK

## 8.1 Current weakness

Some producers already truncate event output while others may send much larger payloads.

Moving every surface to `ToolDisclosure` is insufficient if expanded output remains unbounded based on producer behavior.

## 8.2 Required contract

Shared transcript presentation must define:

```text
tool type
status
one-line title
bounded preview
links
optional code/result metadata
optional full evidence/open artifact action
```

Use one shared preview bound appropriate to the existing UI.

Do not destructively truncate canonical receipts/evidence.

Only truncate/bound the **transcript preview**.

If full evidence is available elsewhere, provide a deliberate deeper action rather than injecting it into the main transcript.

---

# 10. P0 — PROJECTS MUST CARRY PROVIDER-NATIVE TOOL EVENTS

## 9.1 Existing audit finding

`ProjectMessage` can hold `ChatToolEvent`, but the audited Project send contract does not expose the callback needed to receive them.

As a result, provider-native:

- hosted search;
- code execution;
- grounding;
- client tool events

can disappear at the Projects boundary.

## 9.2 Required correction

Add/retain the equivalent of:

```ts
onToolEvent?: (event: ChatToolEvent) => void
```

through the actual Project send contract.

Ensure supported paths normalize events from:

- generic compatible providers;
- Gemini;
- DeepSeek;
- Anthropic where supported;
- any other currently-qualified provider already producing `ChatToolEvent`.

Do not create a Project-specific tool-event type.

## 9.3 Per-turn lifecycle

For each Project assistant turn:

```text
sender emits structured tool events
→ Project turn collects them
→ message persists them
→ shared ToolDisclosure renders them
→ reload retains them
→ evidence-preserving export retains them
```

Do not reconstruct new tool events by sniffing assistant prose.

---

# 11. P0 — ROUNDTable PER-TURN ACTIVITY MUST SURVIVE RELOAD SAFELY

## 10.1 Current audit finding

Projects already copies bounded/sanitized completed-turn work-log rows onto its durable message.

Roundtable currently relies on the session-scoped global work log for live interleaving.

The transcript survives reload, but exact activity presentation can change or vanish.

## 10.2 Required behavior

Keep the global Work Log session-scoped.

For a completed Roundtable turn:

```text
select only rows belonging to that turn
→ sanitize to the existing safe persisted representation
→ persist those rows on the Roundtable message
→ render the durable rows on reload
```

Do not persist:

- API keys;
- authorization;
- unsafe raw tool arguments;
- private temporary secrets;
- unnecessary full provider payloads.

## 10.3 Persistence parity

Save → reload must preserve:

- prose;
- tool events;
- safe activity chronology;
- usage/source receipt association;
- participation/failure association.

---

# 12. P0 — SHARED FAILURE / PARTICIPATION GRAMMAR

## 11.1 Existing drift

Interact, Projects and Roundtable currently represent conversational failure differently.

Roundtable additionally flattens some detailed spend/preflight blockers into large global diagnostic strings.

The goal is not identical layout.

The goal is one semantic failure grammar.

## 11.2 Shared structured failure

Use/extend an existing type where possible.

Conceptually:

```ts
type StructuredConversationFailure = {
  stage:
    | 'preflight'
    | 'dispatch'
    | 'provider'
    | 'tool'
    | 'render'
    | 'delivery';

  class: string;
  title: string;
  safeMessage: string;
  sentToProvider: boolean;

  retryable?: boolean;
  provider?: string;
  model?: string;
  action?: string;
};
```

Do not invent a parallel taxonomy if current typed provider/Hub failure classes can be safely adapted.

## 11.3 Shared disclosure shell

Provide one shared failure/participation presentation primitive.

Normal collapsed summary should answer:

- what happened;
- whether a provider call was sent;
- whether the seat completed/skipped/failed;
- why;
- what the owner can do.

Deeper diagnostic math/evidence may be progressively disclosed.

## 11.4 Roundtable finished participation equation

At a finished run:

```text
configured = completed + skipped + failed
```

No failed seat may disappear from summary math.

Recommended grammar:

```text
Partial participation · 2 completed · 3 skipped · 2 failed · 7 configured
```

Keep `skipped` and `failed` distinct.

---

# 13. P1 — ROUNDTable “DELIVERABLES AVAILABLE” MUST USE CURRENT-RUN EVIDENCE

## 12.1 Current defect

The audited implementation can display:

```text
Deliverables are available in Files.
```

when the project has files, even if those files predate the current Roundtable run.

## 12.2 Required behavior

Only make a delivery statement from current-run evidence.

Acceptable source:

```text
current run produced file/artifact count > 0
```

or equivalent durable run/turn provenance.

If no current-run deliverable evidence exists:

- omit the sentence;
- do not infer delivery from project file existence.

---

# 14. P1 — CONTAIN PROJECTS LEGACY RAW TOOL-TEXT FALLBACK

## 13.1 Current behavior

Projects retains a compatibility fallback that string-sniffs assistant prose and may render the entire message again in a raw “Tool / search details” disclosure.

## 13.2 Required behavior

Preserve old transcript compatibility if genuinely needed.

But mark it explicitly as:

```text
Legacy transcript details
```

or equivalent.

Newly-created turns must never enter this path when structured events are available.

Structured `ChatToolEvent` is the normal path.

Regression should prove a new assistant message containing strings like:

```text
web_search
code_interpreter
image_generation
```

does not cause a duplicate raw message dump merely because those words appear in normal prose.

---

# 15. P1 — EXPORT MUST BE HONEST AND EVIDENCE-PRESERVING

## 14.1 Current defect

The exporter describes JSON as lossless, but modern Projects/Roundtable callers discard structured evidence before export.

Modern conversational evidence may include:

- tool events;
- usage receipt;
- source receipt/refs;
- safe per-turn activity;
- participation/failure state;
- cost/usage fields;
- delivery warning;
- produced files.

## 14.2 Product contract

Explicitly distinguish:

### Human-readable transcript export

May intentionally omit deep evidence.

Must not be described as lossless.

### Evidence-preserving JSON export

Must retain every normalized field the product claims survives export.

## 14.3 Minimum v6.7.9.2 requirement

Projects and Roundtable must stop discarding structured tool events before the exporter receives them.

The evidence-preserving JSON schema must include the shared normalized conversational evidence required by this release.

## 14.4 Roundtrip test

Export → re-import/process fixture must preserve the fields explicitly promised as lossless.

Do not claim arbitrary opaque provider payloads are preserved unless they actually are.

---

# 16. P1 — RECEIPT / PROVENANCE COMPOSITION PARITY

LocAI already has useful primitives:

- `UsageReceiptView`;
- `ToolDisclosure`;
- `SourceReceiptChip`.

The corrective should make them the mandatory normal form where their evidence exists.

## 15.1 Surface invariant

For equivalent normalized evidence:

```text
Interact
Projects
Roundtable
```

must use the same:

- receipt shell;
- source provenance shell;
- tool disclosure shell;
- failure grammar.

Provider-specific fields remain facts **inside** the shared shell.

## 15.2 Unknown remains Unknown

No presentation path may render absent/Unknown usage or price as zero merely for visual consistency.

## 15.3 Composition order

Define a consistent semantic order for each assistant turn.

For example:

```text
assistant content
activity/tool evidence
source provenance
usage receipt
failure/participation/delivery evidence
```

Exact surface layout may differ, but the same evidence must not randomly move into provider-specific raw blocks.

---

# 17. P1 — ROUNDTable HOME / OVERVIEW VISUAL SIBLING PARITY

## 16.1 Reference

Projects Home / Overview is the visual sibling reference.

The goal is not to duplicate project semantics.

The goal is to use the same design language.

## 16.2 Required visual convergence

Bring Roundtable Home / Overview into parity for:

### Typography

- page title scale;
- subtitle/objective hierarchy;
- section-label treatment;
- card heading scale;
- metadata scale.

### Surface composition

- pane/card glass;
- borders;
- radius;
- padding;
- card density;
- empty states.

### Information architecture

Compose the Roundtable-specific equivalent of the Projects overview cards.

A possible structure using current Roundtable facts:

```text
Sessions
Shared Files / Sources
Participants / Producer
Recorded Spend
Recent Activity
```

with the table brief/objective above them.

Do not leave a huge unused canvas merely because Roundtable content is shorter.

### Actions

Rename/Delete/Home/Overview/session controls should follow the same action hierarchy/compact button grammar as Projects where semantically equivalent.

## 16.3 Do not merge surface behavior

Projects and Roundtable remain distinct products.

Do not import:

- Project Deep Work behavior;
- Projects producer permissions;
- Projects source-indexing rules

into Roundtable merely for visual parity.

This is visual/compositional convergence, not semantic flattening.

## 16.4 Owner acceptance

Mounted/source tests can prove shared primitives/classes and layout regions.

Only owner browser smoke can accept:

- typography quality;
- spacing;
- visual density;
- aesthetic sibling parity;
- light/dark appearance.

---

# 18. PERMANENT QUALIFICATION SUITE — CONVERSATION PRESENTATION PARITY

Create one reusable release-infrastructure suite.

Do **not** create a bespoke test file for every provider/surface combination if a parameterized matrix proves the shared contract.

## 17.1 Provider families

For supported/currently-qualified conversational providers, parameterize where relevant:

```text
OpenAI
xAI
Anthropic
Gemini
Kimi
DeepSeek
Z.ai
Alibaba/Qwen
```

Only test features a provider/surface actually supports.

## 17.2 Surfaces

```text
Interact
Projects
Roundtable
```

## 17.3 Canonical fixture turn

Include:

- heading;
- bold/italic;
- ordered/unordered list;
- table;
- fenced code;
- prose;
- one safe activity row;
- one structured tool event with output;
- one source receipt;
- one usage receipt;
- one completed/skipped/failed condition where applicable;
- one current-run produced file where applicable;
- save/reload roundtrip.

## 17.4 Assertions

### Markdown

- semantic Markdown survives activity;
- no arbitrary fragment parse corruption;
- provider identity does not change Markdown behavior.

### Tool receipts

- same shared disclosure shell;
- collapsed by default;
- bounded transcript preview;
- deeper evidence reachable;
- no Roundtable-specific giant raw `<pre>`.

### Usage/source receipts

- same shared components;
- Unknown never rendered zero;
- provider-specific facts stay inside common shell.

### Participation/failure

- configured count reconciles;
- completed/skipped/failed remain distinct;
- actionable safe summary;
- diagnostics are secondary.

### Persistence

After save/reload:

- prose unchanged;
- safe activity remains;
- tool events remain;
- receipt/source association remains;
- participation/failure stays on the correct turn.

### Export

Evidence-preserving JSON retains every field claimed lossless.

### Provider independence

Changing only:

```text
provider
model
```

must not change:

- Markdown semantics;
- receipt layout grammar;
- failure layout grammar;
- disclosure behavior.

## 17.5 This suite becomes infrastructure

Future providers/models inherit this parity matrix.

Do not recreate this audit every time a provider is added.

---

# 19. CORRECTIVE CLAIM SET

Keep the claim delta small.

Prefer mapping onto existing qualification infrastructure.

Suggested required claims:

```yaml
release: "6.7.9.2"
schema: "locai-build-claims-v1"
claims:
  - id: hub.plan.execution_intent_semantic
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.plan.revision_bundle_atomic
    required: true
    evidence: [production-callsite, production-behavior, production-mount]

  - id: hub.plan.derived_state_current
    required: true
    evidence: [production-behavior]

  - id: hub.approval.owner_level_resolution
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.diagnostics.blocker_not_invariant
    required: true
    evidence: [production-behavior, production-mount]

  - id: hub.recovery.owner_summary_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.ui.prerun_progressive_disclosure
    required: true
    evidence: [production-mount]

  - id: hub.owner_flow.revision_to_approval
    required: true
    evidence: [production-mount, production-callsite, production-behavior]

  - id: conversation.markdown.single_semantic_document
    required: true
    evidence: [production-mount, production-behavior]

  - id: conversation.presentation.shared_turn_contract
    required: true
    evidence: [production-callsite, production-mount]

  - id: conversation.tools.shared_disclosure
    required: true
    evidence: [production-mount, production-behavior]

  - id: conversation.tools.preview_bounded
    required: true
    evidence: [production-behavior]

  - id: projects.tool_events.production_plumbed
    required: true
    evidence: [production-callsite, production-mount, production-behavior]

  - id: roundtable.activity.reload_parity
    required: true
    evidence: [production-behavior]

  - id: conversation.failure.shared_grammar
    required: true
    evidence: [production-mount, production-behavior]

  - id: roundtable.participation.reconciles
    required: true
    evidence: [production-behavior]

  - id: roundtable.delivery.current_run_truth
    required: true
    evidence: [production-behavior]

  - id: projects.legacy_tool_dump.compatibility_only
    required: true
    evidence: [production-behavior]

  - id: conversation.export.evidence_preserving
    required: true
    evidence: [production-behavior, artifact]

  - id: conversation.presentation.provider_surface_parity
    required: true
    evidence: [production-mount, production-behavior]

  - id: roundtable.overview.projects_visual_sibling
    required: true
    evidence: [production-mount]
```

Do not expand this into dozens of micro-claims unless implementation reveals a genuinely separate authority boundary.

For the Roundtable Overview visual claim, deterministic evidence proves composition only.

Owner visual acceptance remains separately pending.

---

# 20. IMPLEMENTATION ORDER

Do not begin the conversational UI work until the Hub owner-flow release gate is green.

## Phase 0 — exact baseline re-audit

1. verify exact source/package identity;
2. reproduce the failed owner path from source fixtures;
3. map the current planner → save/revise → acceptance → execution → recovery callsites;
4. confirm DeepSeek economics remains canonical;
5. freeze the final delta contract.

Checkpoint.

## Phase 1 — Hub semantic planning authority

1. add canonical task execution-intent semantic normalization;
2. add cross-field execution-plan validation;
3. distinguish artifact runtime isolation, build egress and verification isolation;
4. prevent native authoring tasks from acquiring hosted execution by accident;
5. strengthen planner instructions only after deterministic validation exists.

Checkpoint.

## Phase 2 — atomic plan revision

1. implement typed material-change detection;
2. create the atomic Plan Revision Bundle;
3. make normal `Revise plan` intent-driven;
4. make manual Save Plan reconcile derived state before becoming current;
5. regenerate/rebind Acceptance Contract + source-blind scripts when required;
6. recompute recovery coverage in the same revision;
7. prove no partial commit.

Checkpoint.

## Phase 3 — owner-level approval UX

1. plain-language primary blocker resolver;
2. Advanced execution editor remains available but secondary;
3. split readiness blockers from diagnostic invariants;
4. remove approval blockers from State Check contradiction reporting;
5. Acceptance and Recovery become compact pills / popovers;
6. static spend/headroom status becomes non-interactive and left-aligned;
7. reduce Task Inspector default surface to owner-relevant information;
8. ensure one blocker has one primary owner-facing representation.

Checkpoint.

## Phase 4 — exact Hub owner-flow release gate

Run the permanent Owner Revision Reconciliation scenario from §3.16 through the existing production-composed deterministic path.

Do not proceed if the owner still needs Advanced execution controls to make the plan approvable.

Checkpoint.

## Phase 5 — conversational semantic data plumbing

1. shared/normalized turn-presentation adaptation;
2. Projects `onToolEvent`;
3. Roundtable safe per-turn activity persistence;
4. structured failure/participation data;
5. current-run produced-file evidence;
6. evidence-preserving export schema.

Checkpoint.

## Phase 6 — shared conversational renderer convergence

1. Markdown-safe full-document behavior;
2. Roundtable → shared ToolDisclosure;
3. shared preview bounds;
4. shared failure/participation disclosure;
5. Projects legacy fallback containment;
6. consistent receipt/provenance composition.

Checkpoint.

## Phase 7 — permanent Conversation Presentation Parity qualification

1. provider × surface parameterized fixture;
2. Markdown integrity;
3. tool/receipt parity;
4. failure/participation parity;
5. reload parity;
6. export parity.

Checkpoint.

## Phase 8 — Roundtable Home / Overview visual sibling parity

Use Projects Overview as the visual reference.

Do not redesign Projects.

Checkpoint.

## Phase 9 — final qualification

After targeted regressions pass:

1. typecheck;
2. one final broad test run;
3. production build;
4. one promoting Full Release Bench using the existing infrastructure plus the focused v6.7.9.2 claim delta;
5. exact package;
6. promoted/package normalized fingerprint match.

No repeated megabuild-style broad qualification after every local edit.


# 21. OWNER SMOKE

The builder does not perform paid/live provider or owner visual smokes.

## 21.1 Smoke A — Hub owner path

Run a fresh Standalone medium-range artifact job.

The owner should be able to:

```text
enter goal
→ Plan
→ understand the plan
→ revise in plain English if needed
→ see coherent Acceptance / Recovery / Spend summaries
→ Approve
→ Run
```

The owner must **not** need to know or manually edit:

- shell/python/node toggles;
- filesystem execution capabilities;
- package-install capability flags;
- network isolation modes;
- provider execution environment IDs;
- source-blind verifier scripts;
- scheduler/recovery internals.

If a real authority decision is required, LocAI asks it in owner language.

A failed revision may return one clear planner failure, but it may not leave the plan half-reconciled.

Smoke A fails if:

- `Success criteria describe a different goal` appears after a normal revision;
- an authoring-only design task inherits an execution-network blocker;
- State Check duplicates ordinary approval blockers as contradictions;
- the owner must open Advanced execution settings to make a normal plan runnable;
- Acceptance / Recovery technical internals dominate the Board;
- approval remains blocked after LocAI claims the revision was saved/reconciled.

## 21.2 Interact

- Markdown remains correct when activity/tool events occur;
- receipts remain compact;
- failure presentation fits the shared grammar.

## 21.3 Projects

- hosted/provider-native tool events actually appear;
- no duplicate raw legacy message dump;
- reload preserves events;
- export preserves promised evidence.

## 21.4 Roundtable conversation

- DeepSeek/Qwen equivalent tool events use the same receipt hierarchy;
- no giant raw provider `<pre>` dump;
- Markdown does not break around activity;
- completed/skipped/failed totals reconcile;
- failure/skip presentation is compact and actionable;
- reload preserves safe activity;
- delivery statement appears only when this run produced output.

## 21.5 Roundtable Home / Overview

- visibly belongs to the same design family as Projects Home / Overview;
- matching typography hierarchy;
- matching card/pane grammar;
- matching density/spacing quality;
- retains Roundtable-specific semantics.

## 21.6 Light / dark

Where both themes are supported, owner validates the new/changed surfaces in both.


# 22. STOP CONDITIONS

Stop and report rather than broaden scope if:

- the starting baseline regresses canonical DeepSeek economics;
- a coherent plan revision cannot be made atomic without replacing the Hub state authority;
- fixing planner execution semantics would require a second capability registry;
- acceptance reconciliation would require replacing the existing acceptance/verifier engine;
- a normal owner revision still requires manual execution-capability checkbox synthesis;
- the owner-flow deterministic gate cannot reach approval without test-only authority;
- fixing Markdown integrity would require replacing the entire Markdown engine;
- provider event normalization requires a new provider protocol abstraction rather than an adapter/presentation correction;
- durable Roundtable activity cannot be persisted safely without storing private/unsafe tool arguments;
- evidence-preserving export requires an incompatible migration that threatens existing transcripts;
- a shared failure grammar would require replacing Hub's typed failure/economic authority;
- visual sibling parity would require redesigning Projects.

Propose the smallest architecture adjustment.

Do not weaken the owner-flow gate or conversational parity tests to make the release green.


# 23. DEFINITION OF DONE

v6.7.9.2 is done only when:

> A design/spec authoring task cannot become a hosted execution task solely because the final artifact must run offline.

> Build dependency egress, final runtime network policy and offline verification are separate task/runtime concepts.

> Planner output receives deterministic semantic execution validation before the owner is asked to approve it.

> One owner revision commits goal, plan, execution intent, Acceptance Contract, verifier scripts, recovery coverage and plan identity coherently.

> Saving a material manual plan edit cannot mark the plan current while derived acceptance/execution state is stale.

> `acceptanceContract.goal` cannot drift from the current plan goal after a successful revision.

> A normal owner can resolve ordinary planning blockers without understanding shell, Node, package-install, execution environment IDs or network-isolation enums.

> Advanced execution controls remain available for diagnostics/power use but are not the primary resolution path.

> Routine approval blockers are not reported as State Check contradictions.

> Acceptance and Recovery use compact owner-facing summaries with technical details progressively disclosed.

> Static spend/headroom status is visually non-interactive and precedes interactive controls.

> The exact Owner Revision Reconciliation production-composed scenario reaches a coherent approvable plan without manual infrastructure repair.

> One assistant Markdown document retains one semantic parse even when activity occurs during generation.

> Provider identity cannot determine Markdown semantics.

> Roundtable uses the shared tool disclosure rather than its own raw provider-output renderer.

> Shared tool transcript previews are bounded centrally without destroying canonical evidence.

> Projects receives, persists and renders provider-native `ChatToolEvent` evidence.

> Gemini/DeepSeek/other supported Project tool/search events are not lost at the Project boundary.

> Roundtable safe per-turn activity survives reload.

> Interact, Projects and Roundtable use one shared structured failure/participation grammar.

> Finished Roundtable participation math includes failed seats and reconciles exactly.

> Roundtable delivery copy is based on current-run output evidence.

> New Project turns cannot enter the legacy raw “Tool / search details” path through string sniffing.

> Evidence-preserving JSON export actually preserves every field it claims is lossless.

> `UsageReceiptView`, `ToolDisclosure`, `SourceReceiptChip` and shared failure presentation are the normal cross-surface composition primitives.

> Qwen and DeepSeek equivalent receipt events have identical presentation hierarchy.

> One permanent provider × surface Conversation Presentation Parity suite is green.

> Roundtable Home / Overview structurally uses the Projects-quality visual sibling grammar while retaining Roundtable semantics.

> Owner visual parity remains explicitly pending until owner smoke.

> Accepted v6.7.9.1 Hub economics/recovery/product corrections do not regress.

> Typecheck passes.

> Final tests pass.

> Build passes.

> Promoting Bench passes.

> Promoted and packaged normalized fingerprints match.

---

# 24. HANDOFF REPORT

Return:

1. final archive;
2. final git/checkpoint SHA;
3. exact starting baseline archive + SHA verification;
4. package version;
5. source-verified RCA table for Hub owner-flow findings in §3;
6. semantic execution-intent normalization result;
7. atomic Plan Revision Bundle result;
8. exact Owner Revision Reconciliation scenario evidence ID;
9. proof that ordinary approval blockers no longer populate State Check contradictions;
10. mounted pre-run information-hierarchy result;
11. confirmation that Advanced execution controls are not required on the normal owner path;
12. re-audit table for each Conversational Parity CP finding:
    - already closed by baseline;
    - implemented in v6.7.9.2;
    - intentionally deferred;
13. Markdown semantic-integrity result;
14. Projects tool-event production-path result;
15. Roundtable activity reload result;
16. shared failure/participation result;
17. current-run deliverable-truth result;
18. export roundtrip result;
19. provider × surface parity suite counts;
20. Roundtable Home / Overview deterministic composition result;
21. typecheck;
22. final test counts;
23. build result;
24. promoting Bench run ID;
25. promoted normalized file count + fingerprint;
26. packaged normalized file count + fingerprint;
27. explicit fingerprint MATCH;
28. owner Hub/live + conversational visual-smoke checklist still pending.

Do not call visual sibling parity owner-accepted until the owner smokes it.

Do not re-open already-closed v6.7.9.1 economics to implement presentation parity.

Do not create another megabuild to fix a renderer/data-plumbing problem.

**Primary completion criterion: a normal owner can move from goal through plan revision to a coherent approvable Hub job without repairing scheduler internals, and provider-neutral conversational evidence then renders with one semantic grammar across Interact, Projects and Roundtable—without rebuilding the lower-layer foundations completed in v6.7.9.1.**
