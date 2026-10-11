# LocAI v6.7.3 — COST GOVERNOR / LOCAI SOURCE / ROUNDTABLE CORRECTIVE CLOSURE BUILD PLAN
## Final corrective closure of v6.7 execution, source authority, and surface structure

**Date frozen:** 2026-10-02  
**Target release:** `6.7.3`  
**Implementation mode:** isolated cloud engineering against the supplied v6.7.2 archive  
**Starting archive:** `LocAI-studio_v6_7_2.zip`  
**Required delivery:** clean `LocAI-studio_v6_7_3.zip`, inner folder `LocAI-studio_v6.7.3/`

**Primary predecessor plan:**
- `LocAI_v6_7_2_EXECUTION_ENVIRONMENTS_COST_GOVERNOR_TOOL_TRUTH_FINAL_CLOSURE_BUILD_PLAN_2026-10-01.md`

**UI guidance to consult where this plan changes UI:**
- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

These are living design authorities. Reuse existing LocAI primitives and current implementation patterns before inventing new UI. This build is corrective and architectural, not a visual redesign project.

---

# 0. RELEASE INTENT

v6.7.2 successfully established the major execution-environment and Artifact Runtime foundations:

- provider execution-environment authority;
- OpenAI Hosted Shell integration;
- Anthropic hosted execution paths;
- Google Antigravity integration;
- xAI Code Execution mapping;
- binary artifact round trips;
- immutable artifact revisions;
- execution/tool pricing authority;
- current provider tool modernization;
- improved Interact header/nav structure;
- stable cache machinery;
- Published Pricing runtime/tool authority.

Owner smoke and source audit found several important integration gaps that must be closed before the v6.7 cycle can be considered foundationally complete.

The most important findings are:

1. **Execution allowances are not yet true finite monetary reservations.**
   Known provider/runtime costs are represented, but the active hard-ceiling path still treats execution-enabled jobs as effectively unbounded in key places.

2. **Cost-aware Resilience cannot actually fail over an execution-enabled job.**
   Candidate reservation logic returns no finite reservation once execution is enabled, defeating the exact use case this mechanism was meant to support.

3. **Execution receipts are thinner than ordinary inference receipts.**
   Cache reads/writes, service tier, hosted-tool usage, provider actuals, and runtime dimensions are not consistently preserved through every new execution adapter.

4. **LocAI Source is not functioning as a durable, iterative, shared read-only source authority.**
   Current behavior is still effectively best-effort pre-turn retrieval. In owner smoke, both GPT and Grok failed to search the current live LocAI repo even when `LocAI Source = Auto` and the prompt clearly asked about LocAI. GPT then fell back to old Memory notes, while Grok simply admitted it lacked current evidence.

5. **Roundtable still lives under Compare.**
   This is now a product-structure problem. Roundtable must become its own first-class space without attempting the harder future navigation convergence.

6. **Several bounded UI/product corrections remain.**
   These include Interact sibling-chat behavior, provider-file-store configuration UI, the Projects Deep Work field bug, Published Pricing placement, and execution-control clarity.

v6.7.3 must close these issues **without reopening broader v6.7 architecture**.

The release doctrine is:

> **Correct the cost governor, make LocAI Source real, finish execution-environment UX, and promote Roundtable to a first-class space without disturbing the sacred topbar or attempting the future Projects/Roundtable navigation redesign.**

---

# 1. EXECUTION DISCIPLINE — CLOUD-SOL READ FIRST

## 1.1 Stable rooted cloud tree

Work from a stable rooted cloud tree created from `LocAI-studio_v6_7_2.zip`.

Do not work from:

- `/tmp`;
- disposable overlays;
- transient extraction folders;
- local browser state.

Before edits:

- verify baseline archive integrity;
- verify current version is `6.7.2`;
- create/restore git history in the cloud tree;
- commit untouched baseline;
- maintain a concise `RESUME.md` / checkpoint note;
- checkpoint after each major phase.

## 1.2 No broad exploratory audit

This is a **corrective closure build**.

Inspect only:

- files directly involved in the scoped changes below;
- direct callers/consumers required to make those changes correct;
- tests needed to prove the exact acceptance criteria.

Do not re-audit all provider transports, all model contracts, all Hub scheduling, or all UI surfaces.

## 1.3 No paid/provider/browser testing

Builder must make **zero paid provider calls**.

Do not run:

- OpenAI live inference;
- Hosted Shell live canaries;
- Anthropic live execution;
- Antigravity live tasks;
- xAI live execution;
- browser/computer-use smoke.

Use mocks, deterministic fixtures, mounted tests, typecheck and build only.

Owner live smokes happen after delivery.

## 1.4 No scope deferral disguised as “future cleanup”

Required items in this plan are closure work.

Do not weaken a requirement just to obtain a green suite.

If a blocker is real and cannot be safely resolved from current architecture/provider contracts, stop and identify it precisely.

## 1.5 Preserve known-good v6.7.2 work

Do not rewrite or regress:

- GPT-6.1 Sol integration/default;
- ordinary GPT-6.1 billing settlement path;
- OpenAI/Anthropic/Google/xAI execution adapters generally;
- Antigravity as an execution environment rather than model;
- Artifact Runtime binary round trip;
- immutable artifact revisions;
- package export;
- Runtime-II verifier improvements;
- existing Projects explicit execution-environment selector;
- Interact real page header;
- provider tool truth modernization already landed;
- New Models lifecycle;
- memory provenance;
- Hub job workspace authority.

Owner smoke has now verified the ordinary GPT-6.1 LocAI receipt against the OpenAI console exactly for a plain inference request. Do not disturb that path casually.

---

# 2. P0 — FINITE EXECUTION COST GOVERNANCE

## 2.1 Current problem

v6.7.2 introduced execution allowances and provider runtime pricing, but key reservation paths still effectively say:

> if execution is enabled → reservation is unknown/unbounded.

This means the architecture is honest but the user-facing hard ceiling is not yet the complete all-in governor intended by the product.

Known-priced execution must become genuinely boundable.

## 2.2 Required concepts remain distinct

Preserve these as separate fields everywhere:

- **Expected USD** — likely spend;
- **Reserved USD** — conservative worst-case amount held against the hard ceiling before dispatch;
- **Actual / Settled USD** — provider-reported or LocAI-derived final spend.

Do not collapse reservation into cost.

Future Luna decisioning must not learn from reservation artifacts as though they were actual spend.

## 2.3 Compose finite execution reservation

Where provider/runtime pricing is sufficiently authoritative, compute:

```text
reservation =
    worst-case model inference
  + worst-case cache write
  + execution runtime/container maximum implied by allowance
  + hosted tool maximum implied by allowance
  + search/retrieval maximum implied by allowance
  + applicable regional/service uplift
```

The reservation must be driven by the actual configured execution allowance.

Examples:

### OpenAI Hosted Shell
If allowance permits one 1 GB hosted container within the provider billing interval:

- reserve the correct container maximum implied by that allowance;
- reserve model input/output/cache exposure;
- reserve allowed Web/File Search or other hosted-tool exposure where enabled.

### Anthropic Managed Agent
If allowance permits at most 15 running minutes:

- reserve 0.25 hour × current managed-agent runtime rate;
- add Claude inference and hosted tools.

### xAI Code Execution
If allowance permits 20 successful code-execution calls:

- reserve `20 × current per-call execution rate`;
- add Grok inference.

### Google Antigravity
Current environment compute is preview-free, so runtime environment contribution may be `$0`;
however:

- Gemini model tokens;
- max total agent tokens;
- Search/Maps/tool exposure

must still be conservatively reserved.

## 2.4 Unknown/unbounded provider costs

Do not fabricate a bound.

If a required operation remains genuinely unbounded:

- show the operation as unbounded/unknown;
- do not label the overall job hard-capped without qualification;
- pause for owner authority before crossing that boundary;
- if an equivalent bounded route is available, Resilience/selection may offer it.

Unknown must never become `$0`.

## 2.5 Existing ceilings remain authoritative

Execution allowance is **not another dollar budget**.

The owner-facing money hierarchy remains:

1. job ceiling;
2. role ceiling;
3. execution allowance controls *how* that existing authorized money may be consumed.

Do not add a competing execution-dollar slider.

---

# 3. EXECUTION RECEIPT / TELEMETRY CLOSURE

## 3.1 Problem

Ordinary inference telemetry is now richer than several new execution-adapter receipts.

Execution-path receipts must reach parity before paid owner canaries are encouraged.

## 3.2 Required normalized dimensions

Every execution-capable provider path should preserve, where the provider exposes them:

### Model
- fresh input tokens;
- cached input tokens;
- cache-write/cache-creation tokens;
- output tokens;
- reasoning/thinking tokens;
- service tier / processing mode;
- long-context tier;
- model identity.

### Environment
- execution environment id;
- environment type;
- new vs reused session/container;
- container/resource class;
- runtime/running duration;
- idle duration where provider distinguishes it;
- runtime list-price contribution.

### Hosted tools
- exact tool id;
- successful call count;
- per-item counts when billing is item-based;
- search results/posts/profiles where applicable;
- embedding/index tokens;
- retrieved-content tokens;
- tool list-price contribution.

### Cost
- expected USD;
- reserved USD;
- released reserve;
- provider-reported actual USD where present;
- LocAI-derived USD;
- settled USD;
- reconciliation delta/status;
- pricing confidence/effective date.

## 3.3 Provider-specific expectations

### OpenAI execution
Ensure Hosted Shell execution receipts preserve:

- cached input;
- cache-write tokens;
- service tier;
- container/runtime charge;
- hosted tool charges;
- GPT-6.1 exact rate semantics.

### Antigravity
Ensure receipts preserve:

- underlying Gemini model;
- model token usage;
- environment `$0 preview compute` as an explicit line item;
- Google Search / Maps / other separately priced tools where exposed;
- agent token budget/usage.

### Anthropic
Ensure Code Execution / Managed Agent receipts preserve:

- runtime/running-time contribution;
- hosted search/fetch/tool charges;
- cache semantics where exposed.

### xAI
Preserve:

- provider-reported actual USD when returned;
- dimensional execution/search/file usage alongside it.

## 3.4 No telemetry poisoning

A provider-reported total and a derived total may coexist.

Do not overwrite one with the other.

Future analytics must be able to distinguish:

> “provider actually billed $0.31”

from:

> “LocAI derived $0.29 from usage dimensions.”

---

# 4. COST-AWARE RESILIENCE CREW — EXECUTION JOBS MUST WORK

## 4.1 Current defect

v6.7.2 Cost-aware Failover works for plain text/model jobs but cannot select a replacement for an execution-enabled job because candidate reservation becomes unknown.

Fix this composition.

## 4.2 Required behavior

When a worker is nearing or reaches:

- role budget;
- execution allowance;
- runtime allowance;
- provider capacity;
- tool ceiling;
- known-cost boundary;

and `Cost-aware failover` is enabled:

1. create/preserve checkpoint;
2. compute remaining job budget;
3. enumerate eligible candidate workers;
4. include each candidate’s:
   - model reservation;
   - runtime reservation;
   - hosted tool reservation;
5. choose only a candidate whose conservative reservation fits remaining job budget;
6. continue from the same task/workspace state.

## 4.3 Invariants

Replacement worker gets **remaining budget only**.

Do not reset:

- committed spend;
- reservations;
- task lineage;
- artifact revision lineage;
- repair/revision context.

If no safe candidate exists:

> pause and ask owner.

## 4.4 Required composition tests

Test at least:

- execution-enabled worker approaching role ceiling;
- bounded execution candidate fits remaining job budget;
- unbounded candidate rejected;
- replacement preserves checkpoint;
- spend does not reset;
- no eligible bounded replacement → owner pause.

---

# 5. EXECUTION CONTROL UX

## 5.1 Hub

Current Hub selector effectively has only:

- Off;
- Provider environment · automatic.

That is a boolean pretending to be a dropdown.

Replace with a compact toggle/checkbox:

> **Allow provider execution environment**

When enabled:

- exact model/provider authority resolves eligible environment automatically;
- current execution allowance remains available;
- runtime/tool details may be shown read-only after resolution;
- future Luna may choose intelligently.

Do not add provider-specific environment dropdowns to each Hub crew card in this corrective build.

## 5.2 Roundtable

Roundtable has one Producer with write authority.

Use:

> **Allow Producer execution environment**

When disabled:
- no Producer environment.

When enabled:
- resolve the current Producer’s exact-model eligible environments.

If multiple eligible environments exist, show an exact environment selector beneath:

Example Claude:
- Automatic
- Claude Code Execution
- Claude Managed Agent

If only one environment exists:
- resolve/display it without presenting a fake choice.

If Producer changes:
- recompute eligibility;
- preserve previous environment only if still valid.

Do not use provider-name regex.

## 5.3 Projects

**Do not change the existing conceptual behavior.**

Projects has a single known model and legitimately needs explicit environment choice.

Preserve the explicit selector.

Do not collapse Projects to the Hub/Roundtable boolean.

---

# 6. LOCAI SOURCE — ARCHITECTURAL REPAIR

## 6.1 Current failure

Owner smoke in Interact:

- GPT-6.1 Sol with `LocAI Source = Auto` asked about the LocAI capabilities registry;
- source retrieval failed to provide current repo evidence;
- GPT used Memory and found stale architecture/codemap notes instead;
- with Memory disabled, Grok also failed to access current source and admitted it lacked reliable current code evidence.

This is a shared LocAI Source bug, not a provider-specific model behavior problem.

The current design behaves too much like:

> maybe inject a one-shot best-effort repo retrieval result before the turn.

The intended behavior is:

> shared read-only live-source authority available to every supported chat surface/model when Off/Auto/Armed policy permits it.

## 6.2 Required authority

Create/refactor one shared read-only LocAI Source authority with iterative operations equivalent to:

- `source.search(query, scope?)`;
- `source.list(path?)`;
- `source.read(path, range?)`.

Names may follow current app-tool conventions.

The model must be able to:

1. search;
2. inspect results;
3. read matching files;
4. search/read again;
5. answer from current source.

This is a LocAI application tool, not provider-hosted Web/File Search.

## 6.3 Off / Auto / Armed semantics

### Off
- no live LocAI Source tool exposure;
- no source pre-retrieval.

### Auto
- trigger live source when the request is about LocAI/current code/product implementation;
- **the literal token `LocAI` is a first-class trigger word**, per original product intent;
- source-intent terms such as registry, code, implementation, component, function, source, repo, scheduler, pricing, etc. may supplement the trigger;
- unrelated prompts should not invoke source work unnecessarily.

### Armed
- source authority always available for the turn;
- do not require syntax trigger.

## 6.4 Surface scope

The same authority must work in:

- Interact;
- Projects;
- Roundtable.

Hub already has its own job workspace/repository authority; do not accidentally merge writable Hub repo authority with read-only LocAI Source.

If Hub consumes LocAI Source elsewhere, preserve correct separation.

## 6.5 Source provenance

Every result should include enough metadata for the model/UI to know it is current source:

- canonical source/root identity;
- current version/revision/fingerprint if available;
- path;
- range/chunk;
- freshness/current-tree marker.

## 6.6 Source vs Memory hierarchy

Memory remains useful.

Do not disable Memory when LocAI Source is active.

But enforce/document:

> **Current live source is authoritative for current code/product-state questions. Memory is historical/contextual evidence and may be stale.**

Memory must never silently substitute for current source.

If live source fails:

- surface explicit source-unavailable state to the model/UI;
- state that Memory is not current code evidence;
- allow the model to use Memory only with that caveat.

## 6.7 Remove silent failure

Do not swallow live source errors and continue as if current source was simply irrelevant.

At minimum, the model should receive:

> `LocAI Source was requested but current repo retrieval failed. Do not treat Memory as current source evidence.`

The product should ideally expose a small turn-level source status as well.

## 6.8 Required tests

Across at least GPT + one non-OpenAI provider:

- Auto + “LocAI” code/product question → source authority exposed;
- Auto + unrelated prompt → source authority not unnecessarily exposed;
- Armed → source always exposed;
- Off → source unavailable;
- Memory off + Source on → current-source answer still possible;
- Memory on + Source failure → Memory not represented as current source;
- search → read → second search/read chain within one response;
- same behavior in Interact;
- same behavior in Projects;
- same behavior in Roundtable.

Do not fix only the OpenAI sender.

---

# 7. INTERACT NAVIGATION CORRECTIVE PASS

## 7.1 Preserve 6.7.2 visual fix

The visual family is now acceptable.

Do not revert to old provider/child styling.

Preserve the current real page header.

## 7.2 Restore New Chat slideout animation

The old New Chat child/drawer slideout interaction was lost in the structural correction.

Restore it using the current shared navigation primitives.

Do not bring back the old ugly visual hierarchy.

## 7.3 Remove sibling dropdown

Current behavior uses a dropdown to expose sibling active chats.

Remove that.

Desired behavior:

- each active meaningful chat is a fixed child row beneath its provider;
- children only show while that provider space is active/expanded;
- New Chat creates another child row;
- selected chat remains highlighted;
- Archive removes it from active children;
- no separate sibling-picker dropdown.

This is the Interact navigation model future Projects/Roundtable will eventually converge toward.

Do not implement that convergence yet.

---

# 8. PROVIDER-HOSTED FILE STORE CONFIG UI

## 8.1 Current issue

Roundtable/provider seat rows show raw block fields such as:

> `Authorized Provider IDs`

This is visually ugly and semantically vague.

It also conflates different provider concepts.

## 8.2 Required UX

Move provider-hosted file-store configuration behind the respective **Files tool pill/popover**.

Provider-specific labels must be accurate.

Examples:

### OpenAI
- `Vector store IDs`

### Google
- `Google File Search store`

### xAI
- `Collection IDs`

Do not label all providers as “IDs, comma separated.”

## 8.3 Explain authority boundary

The popover should make clear:

> provider-hosted stores are separate from LocAI Project/Hub files.

Do not imply configuring a provider file store grants access to LocAI canonical files.

Use shared tool-config popover primitives.

---

# 9. PROJECTS — LOCAI SOURCE DEEP WORK FIELD

## 9.1 Current defect

The LocAI Source Deep Work subsystem/topic input is a single-line input whose flex basis becomes a large height in the narrow vertical rail.

It appears as an oversized textarea.

## 9.2 Required fix

Preserve the intended concept:

> user enters a subsystem/topic to map.

Render it compactly.

Suggested copy:

> **Deep Work · map a subsystem**  
> `[ pricing registry________________ ]`  
> `[ Prepare map ]`

Do not redesign Project Deep Work.

Fix the shared/local CSS so vertical layout does not reinterpret horizontal `flex-basis` as height.

---

# 10. ROUNDTABLE — FIRST-CLASS TOPBAR SPACE

## 10.1 Structural goal

Roundtable must leave Compare and become its own top-level Studio surface.

Topbar sequence must be:

```text
Generate
Interact
Projects
Compare
Roundtable
Hub
Gallery
...
```

Use the existing multicolored Roundtable/provider icon.

## 10.2 THE TOPBAR IS SACRED

This constraint is explicit and non-negotiable.

Adding Roundtable must **not**:

- shift the New Models widget;
- shift the Ticket control;
- shift the global search widget;
- compress those widgets;
- wrap them;
- overlap them;
- change their vertical alignment;
- change the right-side group’s visual position in normal supported desktop width.

There is sufficient horizontal room.

Use available space rather than reflowing the sacred right-side controls.

Add a structural/layout regression test that asserts the right-side control group remains in its existing slot/order/geometry class rather than merely checking that Roundtable exists.

Do not redesign the topbar.

## 10.3 Route relocation

Create a dedicated Roundtable route/space.

Remove Roundtable ownership from Compare.

Preserve a compatibility redirect from the legacy Compare/Roundtable route to the new route.

Old internal links/bookmarks should survive.

Compare remains a valid independent space.

## 10.4 Preserve all Roundtable identity/state

Do not create new Roundtable storage.

Preserve existing:

- Roundtable IDs;
- Roundtable names;
- sessions;
- current session;
- files;
- notes;
- linked Project;
- table composition;
- seat models;
- producer selection;
- tool configuration;
- memory;
- settings;
- current state;
- persisted history.

This is a shell/route migration, not data migration.

## 10.5 Simple left nav only — BABY STEP

This build does **not** implement the final Projects/Roundtable navigation convergence.

Roundtable gets a simple left nav shell in the **Projects visual language**.

At this stage, that means:

- same left-nav width;
- same header/section styling;
- same row primitives;
- same Manage/Account treatment;
- Roundtable-specific label/title.

The existing Roundtable selector/list and session selector remain in their current main-space/left-column structure.

**Do not move Roundtable selection or sessions into the nav sidebar yet.**

That future architecture is intentionally deferred.

## 10.6 Explicit future direction — do not implement now

Future desired parity:

- Project selection moves into nav sidebar;
- Project sibling chats become child rows;
- Roundtable selection moves into nav sidebar;
- Roundtable sibling sessions become child rows;

matching the corrected Interact child-chat model.

Do not attempt this in v6.7.3.

## 10.7 Do not redesign Roundtable itself

Preserve:

- main conversation body;
- table/seat layout;
- files/notes/panel behavior;
- model/producer behavior.

Only apply the bounded execution/file-store fixes elsewhere in this plan.

---

# 11. ROUNDTABLE EXECUTION UX

Roundtable is dense already.

Do not add another giant per-seat block.

Use one table-level execution control:

> **Allow Producer execution environment**

When enabled:

- identify current Producer;
- look up exact eligible execution environments;
- show selector only when there is a real choice.

Example Claude Producer:

```text
Environment
Automatic
Claude Code Execution
Claude Managed Agent
```

Example GPT Producer with one valid environment:

```text
OpenAI Hosted Shell
```

read-only or implicitly resolved.

Do not expose unrelated seat environments.

Only Producer gets writable execution binding under current single-writer semantics.

---

# 12. PUBLISHED PRICING INFORMATION HIERARCHY

## 12.1 Current state

Hosted Runtimes & Tools pricing exists and is functionally useful.

Placement is poor.

## 12.2 Required placement

Move the hosted runtime/tool pricing section:

> **after normal Published Pricing/model pricing tables**  
> **before Recorded Price Changes**

The page hierarchy should read:

1. published model pricing;
2. hosted runtimes & tools;
3. recorded price changes/history.

Do not alter pricing authority/data unless required for the execution telemetry corrections.

---

# 13. ARTIFACT RUNTIME II — PRESERVE, DO NOT REBUILD

v6.7.2 successfully landed:

- binary output round trip;
- PDF/DOCX/XLSX/PPTX/ZIP fixtures;
- immutable artifact revisions;
- package export;
- provider output import;
- verifier improvements.

Preserve all of it.

Only make changes required for:

- execution cost/receipt completeness;
- execution-aware resilience;
- source integration if directly necessary.

Do not use v6.7.3 as another Artifact Runtime redesign.

---

# 14. OWNER-VERIFIED GPT-6.1 BILLING — PRESERVE

Owner smoke:

- plain GPT-6.1 Sol Interact request;
- LocAI receipt: `$0.003`;
- OpenAI console: `$0.003`.

Treat this as passed evidence for the ordinary inference settlement path.

Do not broaden corrective work into that path unless directly required to share normalized receipt infrastructure.

Paid execution-environment canaries remain on hold until this build closes the execution receipt/reservation issues.

---

# 15. TESTING STRATEGY — TRIM THE FAT

The build/testing tail has become too long.

v6.7.3 must maintain coverage while avoiding redundant full-suite repetition.

## 15.1 During implementation

Run only directly affected tests after each phase.

Do **not** run the complete test suite after every checkpoint.

## 15.2 Final validation

After implementation is complete, run **one authoritative final pass**:

1. typecheck;
2. complete deterministic test suite;
3. production build;
4. only the smallest relevant release/Bench profile required to prove changed claims.

Do not run redundant full suite → Bench → full suite cycles that prove the same thing.

## 15.3 Validation wall-time telemetry

Record wall time for:

- typecheck;
- full deterministic suite;
- build;
- release/Bench profile.

Include timings in handoff.

Future target:

> final validation after “implementation complete” should trend toward ≤15 minutes; >25 minutes should be explained/profiled.

Do not restructure the entire test framework in this release.

---

# 16. REQUIRED COMPOSITION TESTS

The prior green suite missed feature intersections.

Add tests that prove the compositions we actually claim.

## 16.1 Execution + hard ceiling

- bounded Hosted Shell request obtains finite reservation;
- model + runtime + hosted tools compose into reservation;
- reservation fits/blocks against job ceiling correctly;
- unknown tool remains unbounded and pauses;
- unused reserve releases.

## 16.2 Execution + Cost-aware Resilience

- execution-enabled worker approaches limit;
- bounded replacement candidate has finite reservation;
- remaining job wallet respected;
- no spend reset;
- unbounded replacement rejected;
- owner pause when no safe candidate.

## 16.3 Execution receipt parity

Mock each integrated environment and prove normalized fields for:

- model;
- cache;
- runtime;
- tool;
- provider actual;
- derived actual;
- reconciliation.

## 16.4 LocAI Source modes

Across GPT + one non-OpenAI model:

- Auto + LocAI trigger;
- Auto unrelated;
- Armed;
- Off;
- Memory off;
- Memory on + source failure;
- chained search/read;
- Interact;
- Projects;
- Roundtable.

## 16.5 Roundtable relocation state preservation

Using persisted fixture/state:

- old route loads/redirects;
- same Roundtable id;
- same session ids;
- same selected session;
- same files/notes;
- same linked Project;
- same seat models;
- same Producer;
- same memory/settings.

## 16.6 Sacred topbar

Mounted/layout structure must prove:

- Roundtable inserted after Compare, before Hub;
- New Models remains in its existing right-side widget group;
- Ticket remains in that group;
- Search remains in that group;
- no duplicate controls;
- no responsive class/path introduced that pushes/wraps the right-side group at standard supported desktop width.

## 16.7 Interact child tabs

Prove:

- New Chat interaction opens with intended slideout/transition state;
- starting a chat creates a fixed provider-local child row;
- multiple active siblings are simultaneously visible under the provider;
- no sibling dropdown;
- archive removes active child;
- children from another provider do not bleed into current provider.

---

# 17. PHASE ORDER / CHECKPOINTS

## Phase A — baseline + release scaffold

- stable v6.7.2 tree;
- baseline commit;
- version scaffold to `6.7.3`;
- add this build plan under current build-contract docs;
- checkpoint note.

Commit.

## Phase B — execution reservation math

Implement:

- finite execution monetary reservation;
- known runtime/tool composition;
- Unknown handling;
- expected/reserved/actual integrity.

Focused pricing/Broker tests.

Commit.

## Phase C — execution receipt telemetry

Implement normalized execution receipt parity.

Focused provider-adapter/receipt tests.

Commit.

## Phase D — Cost-aware Resilience composition

Make execution-enabled jobs eligible for safe bounded failover.

Focused scheduler/resilience tests.

Commit.

## Phase E — LocAI Source authority

Implement shared Off/Auto/Armed live-source authority.

Cross-provider/surface tests.

Commit.

## Phase F — execution/file-store UX

Implement:

- Hub allow-provider-execution toggle;
- Roundtable Producer execution control/environment selector;
- provider Files tool popovers;
- preserve Projects selector.

Mounted tests.

Commit.

## Phase G — Interact/Projects corrective UI

Implement:

- New Chat slideout restoration;
- persistent sibling child rows;
- remove sibling dropdown;
- Project Deep Work field fix.

Mounted tests.

Commit.

## Phase H — Roundtable relocation

Implement:

- topbar tab;
- dedicated route;
- Compare decoupling;
- compatibility redirect;
- simple Projects-style nav shell;
- persisted state preservation;
- sacred topbar checks.

Commit.

## Phase I — Published Pricing hierarchy

Move hosted runtime/tools section to correct location.

No pricing logic rewrite unless directly required by prior phases.

Commit.

## Phase J — docs / release notes

Update:

- architecture;
- cost-governor semantics;
- LocAI Source semantics;
- Roundtable route/surface;
- release notes;
- roadmap/current-state.

Commit.

## Phase K — final validation once

Run:

- typecheck;
- complete deterministic suite;
- production build;
- smallest relevant release/Bench qualification.

Record wall times.

Package from exact tested tree.

---

# 18. NON-GOALS

Do **not** implement:

- Luna / Decisions API;
- universal composer/JARVISification;
- full autonomous execution inside ordinary Interact;
- “Give this chat a workspace” escalation;
- LocAI-owned universal VM;
- full Projects/Roundtable navigation convergence;
- moving Project selectors/chats into nav;
- moving Roundtable selector/sessions into nav;
- broad Kimi tools expansion;
- broad GLM/Z.ai tools expansion;
- broad Qwen/Alibaba tools expansion;
- another Artifact Runtime redesign;
- another provider/model modernization sweep;
- paid qualification.

---

# 19. DOCS / RELEASE NOTES

Update existing authoritative docs rather than creating a new pile.

At minimum document:

## Execution governor
- expected vs reserved vs actual;
- execution allowance as resource policy, not competing dollar budget;
- known vs unknown cost behavior;
- Cost-aware Resilience with execution jobs.

## LocAI Source
- Off / Auto / Armed;
- `LocAI` trigger in Auto;
- iterative read-only live-source authority;
- source-over-memory precedence;
- failure behavior;
- surface availability.

## Roundtable
- now first-class topbar space;
- preserved data/state;
- legacy route redirect;
- simple nav shell;
- future nav convergence intentionally deferred.

## UI
- provider Files-store config behind Files tool;
- Interact persistent child tabs;
- Projects Deep Work field correction;
- Published Pricing hierarchy.

## Testing
- include final command wall times;
- note no paid provider tests were run.

---

# 20. OWNER LIVE SMOKE HANDOFF — DOCUMENT, DO NOT RUN

After delivery, provide a concise owner checklist.

Suggested owner smokes:

## A. Execution cost smoke
Only after static corrections pass:

- one minimal Hosted Shell or Claude execution task;
- compare LocAI execution receipt vs provider account;
- verify runtime/tool/cache dimensions appear;
- verify reservation remains inside job ceiling.

## B. Cost-aware failover
Small bounded Hub task with execution enabled and deliberately tight role allowance.

Expected:
- checkpoint;
- replacement uses remaining wallet;
- no spend reset.

## C. LocAI Source
Interact:
- GPT with Memory off, Auto on;
- ask exact current-code LocAI question;
- verify source search/read actually occurs.

Repeat with Grok or another provider.

Projects/Roundtable:
- same source authority works.

## D. Roundtable
- dedicated topbar route;
- all existing Roundtables/sessions/state preserved;
- old Compare/Roundtable link redirects;
- topbar right-side New Models/Ticket/Search unchanged.

## E. Interact
- New Chat slideout restored;
- fixed sibling child rows;
- no sibling dropdown;
- archive removes child.

## F. File-store popover
- Roundtable GPT/Gemini Files chips expose provider-specific store config;
- no giant Authorized Provider IDs blocks.

## G. Published Pricing
- model pricing first;
- hosted runtime/tools second;
- recorded changes after.

---

# 21. RELEASE ACCEPTANCE CHECKLIST

## Cost governance
- [ ] Known execution environments/tools can produce finite monetary reservations.
- [ ] Expected / Reserved / Actual remain distinct.
- [ ] Hard job ceiling includes bounded execution/runtime/tool exposure.
- [ ] Unknown remains Unknown, never `$0`.
- [ ] Ordinary GPT-6.1 billing path remains intact.

## Execution receipts
- [ ] OpenAI execution receipts include cache/service/runtime/tool dimensions.
- [ ] Anthropic execution receipts include runtime/tool/cache dimensions where available.
- [ ] Antigravity receipts include model/tool usage and preview-free runtime line item.
- [ ] xAI provider actual remains authoritative when returned.
- [ ] Provider actual vs derived actual remain distinct.

## Cost-aware Resilience
- [ ] Execution-enabled jobs can produce finite candidate reservations.
- [ ] Replacement inherits remaining wallet.
- [ ] Checkpoint preserved.
- [ ] Unsafe/unbounded replacement pauses.

## LocAI Source
- [ ] One shared live-source authority exists.
- [ ] Off works.
- [ ] Auto treats `LocAI` as first-class trigger.
- [ ] Armed works.
- [ ] Search/list/read are iterative.
- [ ] Works across Interact / Projects / Roundtable.
- [ ] Source outranks Memory for current code evidence.
- [ ] Source failure is explicit.
- [ ] Memory cannot silently masquerade as current source.

## Execution UX
- [ ] Hub uses allow-provider-execution toggle.
- [ ] Roundtable uses allow-Producer-execution toggle.
- [ ] Roundtable environment selector appears only when multiple valid choices exist.
- [ ] Projects explicit selector preserved.
- [ ] No provider regex shortcuts.

## Interact
- [ ] New Chat slideout animation restored.
- [ ] No sibling dropdown.
- [ ] Active chats remain fixed provider-local child rows.
- [ ] Existing real Interact header preserved.

## Provider Files UX
- [ ] Store config lives behind Files tool.
- [ ] OpenAI / Google / xAI labels are provider-specific.
- [ ] LocAI canonical files remain conceptually separate.

## Projects
- [ ] Deep Work subsystem field is compact single-line UI.
- [ ] Existing Deep Work behavior preserved.

## Roundtable relocation
- [ ] Topbar tab exists after Compare and before Hub.
- [ ] Multicolored icon used.
- [ ] New Models/Ticket/Search widget group is not shifted/compressed/wrapped.
- [ ] Dedicated Roundtable route exists.
- [ ] Compare no longer owns Roundtable.
- [ ] Legacy route redirects.
- [ ] Existing Roundtable IDs preserved.
- [ ] Sessions preserved.
- [ ] Files/notes/project links preserved.
- [ ] Models/Producer/memory/settings preserved.
- [ ] Simple Projects-style left nav shell added.
- [ ] Roundtable selector/sessions NOT moved into nav yet.

## Published Pricing
- [ ] Model pricing appears before hosted runtimes/tools.
- [ ] Hosted runtimes/tools appear before Recorded Price Changes.

## Testing / packaging
- [ ] No paid provider calls by builder.
- [ ] Targeted tests only during implementation.
- [ ] One final typecheck.
- [ ] One final complete deterministic suite.
- [ ] One final production build.
- [ ] Final validation wall times recorded.
- [ ] Docs/release notes updated.
- [ ] Version is `6.7.3`.
- [ ] Clean ZIP excludes `.git`, `node_modules`, `.locai`.
- [ ] Delivery package is built from exact validated tree.

---

# 22. FINAL REMINDERS TO CLOUD-SOL

1. **The topbar is sacred.** Adding Roundtable must not move the New Models/Ticket/Search group.
2. **Do not solve the future Roundtable navigation problem now.** Relocate the surface; preserve its current selector/session structure.
3. **Do not make execution allowance another money ceiling.** It is a resource policy under the existing job/role wallet.
4. **Do not call execution “hard capped” unless the known provider/runtime/tool exposure is actually reserved.**
5. **Do not let Cost-aware Resilience magically reset budget when switching workers.**
6. **Do not treat Memory as current source.**
7. **Do not keep LocAI Source as one-shot best-effort context injection.** Make it a real iterative read-only authority.
8. **The literal word `LocAI` is an Auto trigger.**
9. **Do not fix only GPT.** Grok reproduced the same source failure.
10. **Do not put provider store IDs in giant seat-row text fields.** Put them behind Files tool config.
11. **Do not disturb the now-correct Projects explicit execution selector.**
12. **Do not regress the owner-verified plain GPT-6.1 billing path.**
13. **Do not rerun the complete validation suite repeatedly.** Targeted tests during work, one authoritative closure pass.
14. **Do not reopen Artifact Runtime II.** Preserve the good v6.7.2 work.
15. **Do not carry foundational v6.7 plumbing into v6.8.** This is the corrective closure pass.

The intended product result is straightforward:

> LocAI can authorize frontier execution safely, reserve what it can actually bound, measure what it actually spends, recover intelligently when a worker runs out of room, search its own live source reliably, and present Roundtable as a first-class workspace — without bloating the UI or destabilizing the rest of the Studio.

## Owner clarification — 2026-10-02

Finite reservation applies only to enforceable bounds. Hosted Shell remains Unknown — owner approval required if aggregate runtime exposure is unbounded; known dimensions remain separate. Section 16.1 regression now proves a fully bounded configuration finite, unbounded Hosted Shell Unknown, no fake zero/hard ceiling, and owner-approved dispatch retaining known dimensional telemetry. Client timeout and inactivity expiry are never hard runtime caps. All other scope remains.
