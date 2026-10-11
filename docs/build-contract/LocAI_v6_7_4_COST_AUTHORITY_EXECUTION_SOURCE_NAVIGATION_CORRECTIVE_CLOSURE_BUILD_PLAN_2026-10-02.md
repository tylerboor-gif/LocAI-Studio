# LocAI v6.7.4 — COST AUTHORITY / EXECUTION RESULT / LOCAI SOURCE / NAVIGATION CORRECTIVE CLOSURE BUILD PLAN
## Corrective closure of live v6.7.3 owner-smoke findings before the 6.7 cycle is considered functionally settled

**Date frozen:** 2026-10-02  
**Target release:** `6.7.4`  
**Implementation mode:** isolated cloud engineering against the supplied v6.7.3 archive  
**Starting archive:** `LocAI-studio_v6_7_3.zip`  
**Required delivery:** clean `LocAI-studio_v6_7_4.zip`, inner folder `LocAI-studio_v6.7.4/`

**Primary predecessor plan:**
- `LocAI_v6_7_3_COST_GOVERNOR_SOURCE_ROUNDTABLE_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-02.md`

**UI guidance to consult where this plan changes UI:**
- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

These are living design authorities, not rigid contracts. Reuse current LocAI primitives and accepted implementation patterns before inventing new UI. This build contains meaningful navigation cleanup, but it is still a corrective closure release rather than a broad redesign.

---

# 0. RELEASE INTENT

v6.7.3 landed cleanly from a broad visual and structural standpoint and is the strongest starting point yet for the current LocAI architecture.

Owner live smoke has now exercised:

- strict cost preflight;
- Hub planning under hard ceilings;
- Anthropic Code Execution in Projects;
- Google Antigravity in Projects;
- Google Antigravity as Roundtable Producer execution;
- Interact GPT-6.1 ordinary inference and billing;
- Interact cache-oriented continuation;
- LocAI Source Auto triggering;
- Roundtable partial participation under strict spend controls;
- standalone Hub draft isolation;
- new Roundtable first-class topbar routing.

The live smokes exposed a small number of important integration defects. Several are P0 because they affect spend authority, execution truth, or current-source truth. Others are bounded UX/navigation corrections.

The release doctrine is:

> **Unify cost authority, make execution completion truthful and resilient, make LocAI Source actually read the live tree, restore spend observability, and complete the Projects/Roundtable navigation convergence one deliberate step at a time — without reopening the successful v6.7 architecture.**

v6.7.4 is expected to be a **targeted corrective release**.

Do not turn it into:

- another provider-modernization sweep;
- another Artifact Runtime rewrite;
- a universal composer build;
- a Luna/Jev/Laya/Verdict governor integration;
- a full Projects/Roundtable data-model rewrite;
- a new testing marathon.

---

# 1. EXECUTION DISCIPLINE — CLOUD-SOL READ FIRST

## 1.1 Stable rooted cloud tree

Work from a stable rooted cloud tree created from `LocAI-studio_v6_7_3.zip`.

Do not work from:

- `/tmp`;
- disposable overlays;
- transient extraction folders;
- the owner's local Mac filesystem;
- local browser state.

Before edits:

- verify baseline archive integrity;
- verify current version is `6.7.3`;
- create/restore git history in the cloud tree;
- commit untouched baseline;
- maintain a concise `RESUME.md` / build checkpoint note;
- checkpoint after each major phase.

## 1.2 No broad exploratory audit

Inspect only:

- code directly involved in the defects and navigation changes below;
- direct callers/consumers needed to make those paths correct;
- tests required to prove the acceptance criteria.

Do not broadly re-audit every provider transport, every model, every model price, every tool, or every UI surface.

## 1.3 Zero paid/provider/browser testing by builder

Builder must make **zero paid provider calls**.

Do not run:

- OpenAI live inference;
- Anthropic live execution;
- Google Antigravity live execution;
- xAI live execution;
- browser/computer-use visual smokes.

Use:

- deterministic fixtures;
- mocks;
- mounted/component tests;
- typecheck;
- build;
- release qualification.

The owner has already performed the live canaries documented below.

## 1.4 Preserve immutable owner plan history

Do not modify frozen predecessor plans in place.

If implementation requires an owner clarification after this document is frozen:

- create a separate owner addendum;
- include it as qualification authority;
- leave this plan unchanged.

## 1.5 Preserve known-good v6.7.3 behavior

Do not casually rewrite or regress:

- GPT-6.1 Sol integration/default;
- ordinary GPT-6.1 inference billing settlement;
- Gemini 3.8 Interactions/transport;
- Antigravity execution adapter;
- Anthropic Code Execution adapter;
- xAI Code Execution mapping;
- Roundtable as a first-class topbar route;
- sacred topbar positioning;
- provider Files configuration popovers;
- Interact real header-row structure;
- Interact persistent provider-local child chats;
- Projects explicit environment selection;
- Roundtable Producer-only write authority;
- current memory/source precedence semantics;
- Artifact Runtime package/revision foundations;
- existing Project/Roundtable IDs and content.

The purpose of this release is to correct composition and presentation around these systems, not replace them.

---

# 2. LIVE OWNER-SMOKE EVIDENCE — TREAT AS RELEASE INPUT

These are not hypothetical defects. They were reproduced in the shipped v6.7.3 application.

## 2.1 Hub strict-ceiling failures

A standalone Hub job with a `$0.50` job ceiling failed planning before any paid request with:

> LocAI cannot guarantee the $0.50 ceiling because this model's request price is unknown.

Reproduced with:

- Grok 4.7;
- Grok 4.6;
- Gemini 3.8 Flash.

At the same time, other LocAI surfaces can display or estimate pricing for these models.

This indicates a cross-provider **pricing-authority split-brain**, not a single missing model record.

## 2.2 Anthropic Code Execution in Projects

Owner smoke proved:

- Claude Code Execution actually ran;
- Anthropic billed the request;
- the requested output file was created.

LocAI then surfaced:

> `Duplicate execution output: Supplemental_Notes_Report.md`

The final assistant response did not render correctly and the turn remained effectively stuck despite successful paid execution.

## 2.3 Google Antigravity in Projects

Owner smoke proved:

- permission gate worked;
- unknown-cost gate worked;
- owner bypass worked;
- Antigravity executed;
- Gemini 3.8 Flash returned two deliverables;
- LocAI imported those deliverables;
- HTML rendered correctly inside LocAI.

The provider later recorded a small real charge, but LocAI did not surface a proper monetary execution receipt.

## 2.4 Stale execution errors leak across scope

The Claude duplicate-output error persisted into a newly created Project before any new execution occurred.

A Roundtable spend/preflight error similarly persisted when moving to a different Roundtable.

Transient active errors are therefore not scoped tightly enough to their originating turn/workspace/session.

## 2.5 LocAI Source live retrieval

In Interact with:

- GPT-6.1 Sol;
- Memory off;
- LocAI Source = Auto;
- an explicit question about current LocAI code;

the model correctly invoked `locai_source_search`.

The source service returned:

> `LocAI Source unavailable (400)`

Good behavior that must be preserved:

- Auto trigger fired;
- tool invocation occurred;
- model did not substitute Memory for current code;
- model explicitly reported that no source files were read.

Bad behavior:

- the real shared source backend/request contract did not retrieve the live tree.

## 2.6 Cache-oriented continuation

With `Everything` selected in Interact, repeated GPT-6.1 turns preserved a stable logical context size and LocAI spend matched the OpenAI console.

However, the receipt UI exposed only aggregate input/output and cost, not:

- fresh input;
- cached input;
- cache write/creation.

Cache utilization is therefore not owner-verifiable from LocAI.

## 2.7 Roundtable Producer execution

Roundtable live smoke proved:

- Gemini Producer execution worked;
- Antigravity returned the requested file;
- one file was imported and rendered;
- non-Producer seat did not write.

A second GLM seat was correctly suppressed because its exact published price is Unknown under the active hard ceiling.

However:

- seat spend chips/totals were missing or incorrect versus a previously working Roundtable;
- the error presentation made a degraded-but-successful turn look more like a failed Roundtable.

## 2.8 Standalone Hub draft inherited a Project

A new Hub job was created as standalone, but the draft initially inherited an active Project and exposed that Project's files/output authority.

Manually switching the right-rail Project selector to Standalone correctly cleared the Project files.

Therefore:

- detachment logic works;
- initial draft authority binding is wrong.

---

# 3. P0 — ONE CANONICAL PRICING AUTHORITY FOR ESTIMATE, RESERVATION, RECEIPT, AND LEDGER

## 3.1 Current defect

The current product can simultaneously:

- show a model estimate;
- show published pricing;
- then reject the same exact model during strict-ceiling planning because request price is `Unknown`.

That cannot remain possible.

The hard-ceiling governor must not use a weaker or disconnected pricing resolver than ordinary estimation.

## 3.2 Required architecture

There must be one canonical exact-model pricing authority consumed by all money-sensitive paths.

At minimum, the same normalized exact-model identity and rate authority must feed:

- model picker display where price is shown;
- Published Pricing;
- ordinary request estimates;
- Hub plan estimates;
- Hub preflight;
- hard-ceiling reservation;
- execution reservation;
- role ceilings;
- job ceilings;
- Cost-aware Resilience candidate reservation;
- live burn;
- settled receipts;
- Roundtable spend chips;
- Project spend;
- Global Ledger;
- any lifetime/provider spend aggregates.

Do not fix this by copying rates into another table.

Do not add another provider-specific switch statement.

Do not use nearest-family, prefix, or neighboring-model price fallback for frontier exact IDs.

## 3.3 Exact-model identity normalization

Resolve provider wire ID / internal ID / alias once, then price the canonical exact model.

The same exact request must not be:

- priced by estimator;
- unknown by reservation;
- differently priced by receipt.

Persisted/legacy aliases may be normalized to an exact known current identity only where the alias mapping is authoritative.

Unknown remains Unknown.

## 3.4 Regressions required

At minimum prove with fixtures:

1. `grok-4.6` can be priced by estimator and strict reservation through the same authority.
2. `grok-4.7` can be priced by estimator and strict reservation through the same authority.
3. Gemini 3.8 Flash can be priced by estimator and strict reservation through the same authority.
4. One OpenAI exact model uses the same authority.
5. One Anthropic exact model uses the same authority.
6. A genuinely unknown model remains Unknown everywhere.
7. No exact model can be `known` in estimate UI and `unknown` in hard-ceiling preflight in the same job.

These tests are about resolver consistency, not paid provider calls.

## 3.5 Hard-ceiling diagnostics must identify the unresolved dimension

If a hard ceiling cannot be guaranteed, surface the actual missing dimension.

Examples:

- model input/output rate unknown;
- long-context tier unknown;
- cache-write rate unknown;
- execution runtime unbounded;
- hosted-tool unit price unknown;
- hosted-tool call count unbounded.

Do not collapse every failure into:

> model request price unknown

when the actual unresolved component is elsewhere.

## 3.6 Preserve Unknown semantics

Do not weaken the v6.7.3 fail-closed rule.

If the total exposure cannot be provably bounded:

- reserve known dimensions;
- keep aggregate exposure Unknown;
- require owner approval where policy requires;
- never convert Unknown to `$0`;
- never invent a ceiling from a timeout or inactivity expiry.

---

# 4. P0 — EXECUTION RECEIPT / SPEND TELEMETRY COMPLETENESS

## 4.1 Execution receipts must reach parity with ordinary inference receipts

Execution-enabled requests must preserve the same normalized billing dimensions as ordinary inference wherever the provider reports them.

Normalized dimensions should include when available:

- fresh input tokens;
- cached input tokens;
- cache-write / cache-create tokens;
- provider-specific cache-write tier;
- output tokens;
- reasoning/thinking tokens;
- model cost;
- hosted-tool units;
- hosted-tool cost;
- runtime/container/agent duration;
- runtime/container/agent cost;
- service tier;
- long-context tier;
- provider-reported actual;
- LocAI-derived actual;
- reconciliation delta;
- reconciliation state.

Do not require the user to infer cache/runtime cost from aggregate totals.

## 4.2 Antigravity receipt

The current Antigravity happy path works functionally but did not expose a meaningful monetary receipt.

Required behavior:

- show Antigravity as the resolved execution environment;
- show underlying Gemini model identity;
- show model token usage;
- show environment/runtime contribution separately;
- show tool/search/maps contributions separately;
- show actual/derived settlement according to provider data available;
- distinguish `pending provider settlement`, explicit `$0`, and `Unknown`.

A delayed provider console charge is not the same as `$0`.

## 4.3 Pending provider settlement state

Some provider billing consoles may update after the response.

LocAI should be able to represent:

- LocAI-derived current amount;
- provider actual unavailable/pending;
- later provider actual if/when available through the response/receipt authority.

Do not mislabel missing provider actual as `$0`.

## 4.4 Interact cache observability

The Interact receipt card must expose cache dimensions when the response includes them.

A concise display is enough, for example:

```text
5,616 in · 4,096 cached · 33 out · $0.0137
```

or an expandable receipt detail.

Do not make every chat card enormous.

## 4.5 Roundtable seat spend recovery

Restore working Roundtable spend observability.

Required:

- each seat's spend chip reflects normalized actual spend;
- current Roundtable/table total is correct;
- Project total remains distinct where applicable;
- execution/tool/runtime components roll into the correct seat/turn;
- suppressed/skipped seats do not show invented spend;
- historical valid spend chips continue rendering.

Use shared receipt authority; do not build a Roundtable-only shadow ledger.

---

# 5. P0 — EXECUTION COMPLETION MUST SURVIVE ARTIFACT IMPORT WARNINGS

## 5.1 Current failure

A paid Claude Code Execution request completed successfully and produced the requested output.

LocAI then threw:

> `Duplicate execution output: Supplemental_Notes_Report.md`

and failed to present the successful turn cleanly.

This incorrectly conflates:

- provider/model execution;
- assistant final text;
- output import;
- receipt settlement;
- UI completion.

## 5.2 Required execution state model

These dimensions must be able to complete independently.

Conceptually support states equivalent to:

```text
model_running
execution_running
execution_complete
importing_outputs
complete
complete_with_warning
failed
```

The exact internal naming may differ.

The invariant is:

> successful paid execution plus an import warning must not become an apparently still-running or completely failed turn.

## 5.3 Duplicate output handling

Output ingestion must be idempotent/revision-aware.

When an output path already exists, choose the correct existing LocAI behavior:

- update/replace as a new revision where the artifact is the same logical file;
- dedupe repeated provider output metadata by stable identity;
- use a conflict-safe revision name only where genuinely necessary.

Do not throw a fatal turn-level exception merely because a filename already exists.

## 5.4 Final response rendering

If the provider produced final assistant text, render it even if:

- one artifact import warns;
- one artifact import fails;
- telemetry settlement is delayed.

The user must see what the model said.

## 5.5 Retry import must not rerun paid execution

If output import fails after execution succeeded:

- expose a retry-import / reconcile-output action if useful;
- retry local/provider-file retrieval only;
- do **not** call the model/environment again;
- do **not** create a second provider charge.

## 5.6 Stale transient errors must be scoped

Active execution/preflight/import errors must be keyed/scoped to the originating:

- surface;
- project/roundtable/job;
- conversation/session;
- turn/run ID.

Changing to a different Project or Roundtable must not display another scope's active error banner.

Historical error evidence may remain in:

- original turn;
- diagnostics;
- ledger/log.

It must not leak as a current active state elsewhere.

---

# 6. P0 — LOCAI SOURCE PRODUCTION 400

## 6.1 Preserve the good v6.7.3 behavior

Do not regress:

- shared LocAI Source tool authority;
- `Off / Auto / Armed`;
- `LocAI` as first-class Auto trigger for source-oriented requests;
- iterative search/list/read model;
- source-over-memory precedence;
- explicit source failure;
- refusal to present Memory as current source truth.

The live smoke proved those policies are now functioning.

## 6.2 Fix the real production retrieval contract

The actual `locai_source_search` request currently returns HTTP 400.

RCA the real app-tool → LocAI Source service path.

Inspect:

- request schema;
- required authority/root/workspace ID;
- query payload;
- route;
- current-tree snapshot binding;
- response schema;
- error translation.

Do not fix this by changing the prompt or adding stale Memory context.

## 6.3 Shared authority across surfaces/providers

The corrected source service must be consumed by the existing shared authority used by:

- Interact;
- Projects;
- Roundtable.

Provider models should call the same LocAI app tool abstraction rather than each receiving custom repository logic.

## 6.4 Required regressions

Using deterministic/mounted fixtures, prove:

1. Auto trigger calls source search on a current-code LocAI question.
2. Search returns current-tree matches.
3. Model can then read a returned file/range.
4. Model can perform another search/read in the same turn.
5. Failure returns explicit source-unavailable state.
6. Memory never substitutes as current code evidence after source failure.
7. GPT path works.
8. At least one non-OpenAI sender path works.
9. Projects uses the same authority.
10. Roundtable uses the same authority.

---

# 7. HUB — STANDALONE AUTHORITY INITIALIZATION

## 7.1 Current defect

A new job explicitly created as standalone initially inherited the active Project and exposed that Project's files/output authority.

Manually switching the right-rail Project selector to Standalone cleared the files correctly.

## 7.2 Required behavior

When the user creates:

> `Standalone — job files only`

the new draft must begin with:

- no Project source;
- no Project file list;
- no Project write authority;
- job workspace output by default unless the user explicitly changes it;
- no inherited active-Project ID from another surface.

The right rail and draft state must agree immediately.

## 7.3 No silent carryover

Do not silently inherit:

- last active Project;
- previous job Project;
- current Projects-surface selection.

Standalone is an authority boundary, not a visual label.

---

# 8. HUB — LIFECYCLE / ACTION HONESTY

## 8.1 Stage strip is currently misleading

Clicking `Draft / Team / Plan / Approve / Run / Review / Complete` can navigate around historical/current views, but it does not truly restore the workflow to that lifecycle state.

The user expected clicking Draft to let them start over; it merely changed the view.

## 8.2 Separate view navigation from lifecycle mutation

Either:

- make the stage strip clearly history/view navigation only;

and/or provide explicit actions:

- `Return to Draft`;
- `Return to Plan`;

where those actions genuinely mutate lifecycle state.

Do not make a breadcrumb look like a rollback button.

## 8.3 True Return to Draft / Return to Plan semantics

A real rollback must:

- preserve spend telemetry;
- preserve audit/history;
- preserve completed provider receipts;
- invalidate downstream plan/tasks/approvals as appropriate;
- return the relevant configuration to editable state;
- not silently erase evidence;
- not require the user to archive and rebuild the job.

Do not rerun paid work automatically as part of rollback.

## 8.4 Unmapped claims blocker must be reachable

Current behavior can disable:

> `Approve & Run`

because claims are unmapped while giving the user no obvious route to those claims.

If approval is blocked:

- state the exact count;
- provide an actionable control such as `Review 3 unmapped claims`;
- navigate/open/highlight the exact claims;
- explain what must be done before approval.

No treasure hunt.

## 8.5 Planner proportionality

Do not over-plan trivial contained tasks.

A simple request such as:

> create a small CSV and summary

should not automatically require a contract-freeze + generation + computation + independent audit pipeline unless the task/quality policy actually warrants it.

Prefer task decomposition proportional to complexity.

This is a planner-quality correction, not a governor integration.

---

# 9. HUB — EXECUTION / TOOL CONTROL UX

## 9.1 Replace raw checkboxes with LocAI control primitives

The v6.7.3 behavior is logically correct but visually too literal.

Replace raw checkbox presentation for:

- `Allow provider execution environment`;
- `Approve execution with unknown total cost`;

with the current LocAI toggle/switch primitive.

Preserve:

- labels;
- explanatory text;
- semantics;
- accessibility;
- keyboard control;
- dark/light behavior.

Unknown-cost approval should remain visually intentional/consequential without becoming an approval-popup simulator.

## 9.2 Show resolved execution environment

When execution is enabled and automatic resolution selects an environment, show the result clearly.

Examples:

- `Execution · Antigravity`
- `Execution · Claude Code Execution`
- `Execution · Claude Managed Agent`
- `Execution · Hosted Shell`
- `Execution · xAI Code Execution`

The user should not need to infer what the provider/model mapping means.

Do not add a redundant selector in Hub merely to expose the name.

## 9.3 Tool-button visual parity

Newly added provider tool controls must use the same:

- pill/button primitive;
- active state;
- inactive state;
- unavailable state;
- spacing;
- typography

as the established crew tool buttons.

Keep the existing configuration popover when a configurable tool is activated.

## 9.4 Hub should not impose artificial capability restrictions

Hub's philosophy is:

> anything the selected frontier model can legitimately do should be available to the job, subject to capability truth, owner policy, account/region qualification, and cost/safety controls.

Do not hard-code tools off merely because the surface is Hub.

However:

- do not show unsupported capabilities as available;
- do not fake provider support;
- do not bypass account/region restrictions;
- do not turn every missing capability into a clickable button.

Exact provider/model capability authority remains the source of truth.

---

# 10. PROJECTS — NAV SIDEBAR MIGRATION

This is a deliberate next step in the navigation convergence that v6.7.3 intentionally deferred.

Do **not** redesign Projects storage or conversation identity.

## 10.1 Move the existing Project-selection column into the nav sidebar

The generic single `Projects` nav destination should no longer be the only left-nav item inside the Projects space.

Actual Project records become parent rows using the same parent/child visual and behavioral pattern already accepted in Interact.

Example from current owner state:

```text
WORK

▸ Antigravity test
   Create a small self-c…
   + New chat

▸ Self Build Smoke
▸ Tab Smoke
▸ Self heal micro test
▸ Behold. Take 2
▸ Docs test
...
```

Specific acceptance mapping:

- selected Project parent: `Antigravity test`;
- selected chat child beneath it: `Create a small self-c…`;
- next top-level Project sibling: `Self Build Smoke`.

## 10.2 Preserve parent/child semantics

Project is the parent.

Chats are children of that Project.

Do not flatten Project and chat identities into one list.

When a Project is expanded:

- its active chats appear as fixed children;
- current chat remains selected;
- `+ New chat` belongs inside that Project child stack.

Sibling chats must remain Project-local.

## 10.3 Preserve Project data/state

Do not migrate or regenerate:

- Project IDs;
- Project files;
- chats;
- chat IDs;
- instructions;
- notes;
- memories;
- selected models;
- producer settings;
- project totals.

This is a navigation relocation, not a data migration.

## 10.4 Remove redundant Project-title Home navigation

Currently both:

- `Home / Overview`;
- clicking the Project title

can navigate to the Project home/overview pane.

After this build:

> **Home / Overview is the only control that navigates to the Project home/overview pane.**

The Project title becomes identity, not a hidden duplicate navigation action.

## 10.5 Project title and chat title hierarchy

Required visual hierarchy:

### Page/header row
Display the **parent Project title** in the page-level header row, using the accepted Interact-era header treatment as the structural reference.

Example:

> `Antigravity test`

### Central pane local navigation
Above the central pane, left-justified:

> **Home / Overview**   `Create a small self-contained HTML…`

Where:

- `Home / Overview` is bold/primary enough to read as the home control;
- current chat title appears beside it;
- clicking the chat title from Home/Overview returns the user to that chat pane;
- Project title itself does not navigate home.

Do not add a second giant title row.

## 10.6 Preserve existing conversation behavior

Do not regress:

- current chat selection;
- new chat creation;
- archive behavior;
- file context;
- producer controls;
- project chat composer;
- deep work;
- LocAI Source;
- cross-chat awareness.

---

# 11. ROUNDTABLE — NAV SIDEBAR MIGRATION

Roundtable should now receive the same parent/child navigation foundation as Projects and Interact, while preserving Roundtable-specific session semantics.

## 11.1 Move existing Roundtable-selection column into the nav sidebar

The generic single `Roundtable` nav entry should give way to actual Roundtable records as parent rows.

Example from current owner state:

```text
WORK

▸ Robot Parts
   Chat 1
   + New session

▸ Anti-gravity love…
▸ Test
▸ Test 2
▸ LocAI Review
▸ Flight Book
▸ LocAI Roadmap
...
```

Specific acceptance mapping:

- selected Roundtable parent: `Robot Parts`;
- selected session child: `Chat 1`;
- next top-level Roundtable sibling: `Anti-gravity love…`.

## 11.2 Preserve parent/session semantics

Roundtable is the parent.

Sessions are children.

Do not rename or merge the underlying session model into Project chats.

When a Roundtable is expanded:

- its sessions appear as fixed children;
- current session remains selected;
- `+ New session` belongs inside that Roundtable child stack.

## 11.3 Preserve all existing Roundtable state

Do not regenerate or rewrite:

- Roundtable IDs;
- sessions;
- session IDs;
- files;
- notes;
- linked Projects;
- model seats;
- seat settings;
- Producer;
- memory;
- spend history;
- current conversation content.

This is a UI/navigation relocation over existing authority.

## 11.4 Add Roundtable Home / Overview pane

Roundtable should gain a real Home/Overview destination analogous to Projects.

The first implementation should remain bounded and useful, not a giant dashboard redesign.

At minimum it should provide an appropriate Roundtable overview shell capable of hosting current Roundtable-level state without disturbing the chat/session pane.

## 11.5 Roundtable title and session-title hierarchy

### Page/header row
Display the **parent Roundtable title** in the page-level header row.

Example:

> `Robot Parts`

### Above central Roundtable pane
Left-justified local navigation:

> **Home / Overview**   `Chat 1`

Where:

- Home/Overview navigates to Roundtable home;
- session title returns the user to that session/chat pane;
- Roundtable parent title is identity, not duplicate hidden navigation.

## 11.6 Spend chips placement

All Roundtable seat spend chips should be visually grouped and justified **directly above the central Roundtable chat pane**.

Do not scatter them between the page title and unrelated controls.

They should remain:

- compact;
- provider/model recognizable;
- readable;
- driven by real spend authority.

## 11.7 Preserve first-class topbar route

Do not disturb:

- Roundtable topbar position after Compare and before Hub;
- multicolored icon;
- sacred New Models/Ticket/Search positioning;
- dedicated Roundtable route;
- legacy compatibility redirect.

This build changes the Roundtable **left navigation and local pane hierarchy**, not its global route.

---

# 12. ROUNDTABLE — DEGRADED PARTICIPATION / ERROR UX

## 12.1 Preserve correct GLM fail-closed behavior

In owner smoke, GLM-5.3-Flash was suppressed because its exact published request price is Unknown under a strict dollar ceiling.

That is correct.

Do not invent a GLM price merely to make the seat participate.

## 12.2 Represent partial success honestly

If:

- Producer completes successfully;
- artifact is returned;
- another optional seat is suppressed by spend preflight;

the Roundtable should not visually read as total failure.

Provide a concise state equivalent to:

> `1 of 2 seats completed · GLM skipped: pricing Unknown · Producer artifact completed`

The exact copy may vary.

Preserve the detailed failure in diagnostics/seat output.

## 12.3 Error scope

Roundtable active errors must not persist into another Roundtable unless that new Roundtable actually owns the same run/error.

This shares the scoped transient-state requirement in Section 5.

---

# 13. PROJECTS — PRODUCER EXECUTION COPY

The Builder → Producer terminology has changed.

The current gate is functionally correct but can be easier to understand.

When execution requires Project write permission, prefer copy equivalent to:

> `Enable this project's Producer file-write permission before starting execution.`

Do not reintroduce the old Builder term.

Do not change Producer authority itself.

---

# 14. QUALIFICATION / RELEASE-CLAIM AUTHORITY

## 14.1 Close the builder self-certification loophole

Release qualification must derive required release claims from:

1. this immutable owner build plan;
2. explicit owner addenda, if any;

not primarily from a builder-authored post-build changelog.

The changelog is evidence/documentation, not the source of what was required.

## 14.2 Coverage semantics

Qualification should be able to answer:

- every owner-required claim accounted for;
- proven / contradicted / unproven;
- blocker status;
- owner-smoke-only claims clearly marked as such.

Do not allow an omitted changelog bullet to make a required owner claim disappear from qualification.

---

# 15. TESTING STRATEGY — KEEP THE v6.7.3 SPEEDUP

The v6.7.3 final validation tail was dramatically faster and must remain that way.

## 15.1 During implementation

Run only targeted tests for the area being changed.

Examples:

- pricing resolver consistency;
- hard-ceiling reservation;
- execution result reducer/importer;
- transient error scoping;
- LocAI Source request contract;
- Project nav component;
- Roundtable nav component;
- Roundtable spend selector;
- Hub standalone draft initialization;
- Hub lifecycle action reachability.

Do not repeatedly run the entire suite after every phase.

## 15.2 Final authoritative validation — once

After implementation is complete:

1. one final typecheck;
2. one final complete deterministic suite;
3. one final production build;
4. smallest relevant release/Bench qualification against the immutable plan;
5. package from the exact validated tree.

If a tiny correction is needed after the final pass:

- run the smallest targeted regression;
- rerun only the minimum closure step required by existing release policy;
- do not restart a giant test loop without cause.

## 15.3 Record wall times

Include final validation wall times in release notes/build report so validation cost stays visible.

## 15.4 No paid qualification

Owner owns paid live smokes.

---

# 16. REQUIRED COMPOSITION TESTS

## 16.1 Canonical price authority

One exact-model fixture must prove:

```text
model picker / published rate
        =
plan estimate authority
        =
hard-ceiling reservation authority
        =
receipt settlement authority identity
```

The amounts may represent estimate vs actual differently, but the exact-model rate identity cannot split.

## 16.2 Execution success + duplicate output

Simulate:

- provider execution succeeds;
- final assistant text exists;
- output file path already exists.

Expected:

- turn completes;
- final response renders;
- output is deduped/revisioned;
- receipt settles;
- warning is visible if needed;
- no second provider call.

## 16.3 Error scoping

Simulate a Project execution error.

Switch to another Project.

Expected:

- no active error banner in the second Project.

Repeat for Roundtable.

## 16.4 LocAI Source

Exercise:

```text
Auto trigger
→ locai_source_search
→ locai_source_read
→ second search/read
→ answer with current-tree provenance
```

and failure path:

```text
source unavailable
→ explicit error
→ no Memory substitution
```

## 16.5 Standalone Hub isolation

Create standalone Hub draft while another Project is active elsewhere.

Expected:

- no inherited Project ID;
- no Project files;
- job workspace authority only.

## 16.6 Project nav parent/child state

Mounted/component test with multiple Projects and chats.

Expected:

- selected Project parent expands;
- active chat child selected;
- other Project parents remain siblings;
- child chats never appear under another Project;
- New Chat stays under parent;
- state survives remount/reload according to current persistence behavior.

## 16.7 Roundtable nav parent/session state

Same principle:

- selected Roundtable parent expands;
- active session child selected;
- other Roundtables remain parent siblings;
- New Session stays under parent;
- current IDs preserved.

## 16.8 Header/home navigation honesty

Projects:

- Project title in header;
- only Home/Overview navigates home;
- chat title returns to chat.

Roundtable:

- Roundtable title in header;
- only Home/Overview navigates home;
- session title returns to session.

## 16.9 Roundtable spend

Fixture with multiple seat receipts.

Expected:

- seat chips match normalized seat actual;
- total matches sum/authority;
- suppressed seat does not invent spend;
- execution cost attaches to Producer seat correctly.

---

# 17. PHASE ORDER / CHECKPOINTS

## Phase A — baseline and targeted RCA

- restore v6.7.3;
- checkpoint;
- trace canonical pricing authority vs strict reservation resolver;
- trace execution completion/import state;
- trace source 400 request contract;
- identify Project/Roundtable current nav state components.

Do not broadly audit unrelated providers.

Commit/checkpoint.

## Phase B — canonical pricing / hard-ceiling resolver

- unify exact-model price authority consumers;
- improve unresolved-dimension diagnostics;
- add cross-provider deterministic regressions.

Commit/checkpoint.

## Phase C — execution result / receipt closure

- separate execution completion from output import;
- make duplicate outputs idempotent/revision-aware;
- add complete-with-warning path;
- add non-rerun import retry behavior if applicable;
- complete Antigravity/cache execution receipt dimensions.

Commit/checkpoint.

## Phase D — scoped transient state + Roundtable spend

- scope errors to run/workspace/turn;
- restore Roundtable seat spend chips and totals;
- add partial-participation summary.

Commit/checkpoint.

## Phase E — LocAI Source 400

- fix real request/service contract;
- preserve authority hierarchy;
- prove iterative source reads.

Commit/checkpoint.

## Phase F — Hub authority/lifecycle corrections

- fix Standalone initialization;
- make lifecycle navigation/action honest;
- make unmapped-claim blocker actionable;
- planner proportionality correction where safely bounded.

Commit/checkpoint.

## Phase G — Hub execution/tool UI polish

- proper toggles;
- resolved environment label;
- tool-pill parity;
- preserve tool configuration popovers;
- remove artificial Hub-only tool disables where exact capability authority allows.

Commit/checkpoint.

## Phase H — Projects nav/sidebar + header/home hierarchy

- relocate Project parents/chats into left nav;
- remove old Project selection column;
- preserve IDs/state;
- implement parent header title;
- implement Home/Overview + chat-title local navigation.

Commit/checkpoint.

## Phase I — Roundtable nav/sidebar + Home/Overview + spend placement

- relocate Roundtable parents/sessions into left nav;
- remove old Roundtable selection column;
- preserve IDs/state;
- add Roundtable Home/Overview;
- move parent title to header;
- place Home/Overview + session title over central pane;
- group spend chips above central pane.

Commit/checkpoint.

## Phase J — qualification authority/docs

- qualification derives owner claims from frozen plan/addenda;
- update release notes/current architecture;
- document live-smoke findings closed by this release.

Commit/checkpoint.

## Phase K — final validation once

Run the authoritative closure pass once.

Package from exact tested tree.

---

# 18. NON-GOALS

Do **not** implement in v6.7.4:

- Luna / OpenAI Decisions API;
- Jev;
- Laya;
- Verdict;
- AnyJev;
- local governor audition;
- universal/global composer;
- v6.9 motion/JARVIS interface;
- broader Kimi tool research;
- broader GLM/Qwen/Z.ai research;
- invented GLM pricing;
- another provider/model discovery sweep;
- Gemini Computer Use;
- full autonomous ordinary Interact execution;
- LocAI-owned universal execution VM;
- Artifact Runtime III;
- broad artifact redesign;
- unrelated Gallery/Generate redesign;
- repository write access from Interact;
- paid provider qualification.

---

# 19. DOCS / RELEASE NOTES

Update existing authoritative docs rather than creating a new documentation pile.

At minimum document:

## Cost authority
- one canonical exact-model pricing authority;
- estimate vs reservation vs actual;
- unresolved-dimension diagnostics;
- Unknown remains Unknown.

## Execution
- successful execution can complete with output-import warning;
- duplicate-output revision/dedupe behavior;
- receipt dimensions;
- pending provider settlement;
- retry-import does not rerun provider work.

## LocAI Source
- fixed production request contract;
- current-tree authority;
- source-over-memory precedence;
- iterative read behavior.

## Hub
- Standalone authority isolation;
- lifecycle rollback/history semantics;
- actionable claim blockers;
- resolved execution-environment display.

## Projects
- Project parent/chat child nav model;
- page/header title hierarchy;
- Home/Overview behavior.

## Roundtable
- Roundtable parent/session child nav model;
- new Home/Overview pane;
- spend-chip placement;
- partial-participation behavior.

## Validation
- final wall times;
- no paid provider tests by builder.

---

# 20. OWNER LIVE SMOKE HANDOFF — DOCUMENT, DO NOT RUN

After delivery, provide a concise owner checklist.

## A. Hub strict pricing

Fresh standalone job:

- one priced Gemini or Grok exact model;
- `$0.50` job ceiling;
- execution enabled if applicable.

Expected:

- planning does not fail because base model price is falsely Unknown;
- unresolved dimensions, if any, are named precisely;
- finite components are visible.

## B. Projects Claude execution

Use a fresh unique output filename.

Expected:

- execution completes;
- final assistant response renders;
- output imports;
- no stuck Thinking state;
- receipt settles.

Then intentionally test an existing output path.

Expected:

- revision/dedupe;
- no fatal duplicate-output turn failure.

## C. Projects Antigravity

Repeat the known-good tiny HTML/file task.

Expected:

- functional behavior remains;
- execution receipt now includes monetary/usage detail or explicit pending settlement.

## D. LocAI Source

Interact GPT with:

- Memory off;
- Source Auto.

Ask exact current-code LocAI question.

Expected:

- search/read succeeds;
- current file paths/ranges visible.

Repeat with one non-OpenAI provider if desired.

## E. Hub Standalone

Create a standalone job while Projects has an active Project.

Expected:

- no inherited Project;
- no Project files;
- job workspace only.

## F. Projects navigation

Using current owner example:

- `Antigravity test` appears as selected Project parent;
- `Create a small self-c…` appears as child;
- `Self Build Smoke` remains next Project sibling;
- Project title in header;
- only Home/Overview navigates home;
- chat title returns to chat.

## G. Roundtable navigation

Using current owner example:

- `Robot Parts` appears as selected Roundtable parent;
- `Chat 1` appears as child;
- `Anti-gravity love…` remains next Roundtable sibling;
- Roundtable title in header;
- Home/Overview exists;
- session title returns to session;
- spend chips sit above central chat pane.

## H. Roundtable spend

Open a historical Roundtable with known prior spend.

Expected:

- seat chips render correct historical spend;
- current seat spend updates;
- totals reconcile.

## I. Error scope

Trigger or inspect an old Project/Roundtable error, then switch workspace.

Expected:

- no stale active banner in unrelated workspace.

---

# 21. RELEASE ACCEPTANCE CHECKLIST

## Canonical pricing / hard ceiling
- [ ] Hub estimator and hard-ceiling reservation consume the same exact-model pricing authority.
- [ ] Grok 4.6 no longer splits known estimate vs unknown reservation.
- [ ] Grok 4.7 no longer splits known estimate vs unknown reservation.
- [ ] Gemini 3.8 Flash no longer splits known estimate vs unknown reservation.
- [ ] Genuine unknown models remain Unknown.
- [ ] Unknown is never `$0`.
- [ ] Preflight names the unresolved pricing/runtime/tool dimension.

## Execution receipts
- [ ] Fresh input exposed when available.
- [ ] Cached input exposed when available.
- [ ] Cache-write/create exposed when available.
- [ ] Output/reasoning preserved.
- [ ] Runtime/tool dimensions preserved.
- [ ] Antigravity environment/model/actual settlement visible.
- [ ] Pending provider settlement distinct from `$0`.
- [ ] Provider actual and LocAI-derived actual remain distinct.

## Execution completion
- [ ] Successful provider work renders final assistant text even if output import warns.
- [ ] Duplicate outputs are revisioned/deduped rather than fatal.
- [ ] `complete_with_warning` terminates loading UI.
- [ ] Retry import does not rerun paid provider work.
- [ ] Errors do not leak across Projects/Roundtables.

## LocAI Source
- [ ] Auto still triggers correctly.
- [ ] Source search no longer returns production 400 for valid request.
- [ ] Search/read can iterate in one turn.
- [ ] Works across Interact/Projects/Roundtable authority.
- [ ] Source outranks Memory for current code.
- [ ] Failure remains explicit/honest.

## Hub authority/lifecycle
- [ ] Standalone draft does not inherit active Project.
- [ ] Stage strip behavior is honest.
- [ ] Return to Draft/Plan truly changes lifecycle where exposed.
- [ ] Rollback preserves telemetry/history.
- [ ] Unmapped claims blocker links directly to claims.
- [ ] Tiny tasks are not gratuitously over-planned.

## Hub execution/tool UX
- [ ] Execution allowance uses LocAI toggle primitive.
- [ ] Unknown-cost approval uses LocAI toggle primitive.
- [ ] Resolved execution environment is visible.
- [ ] New tool controls visually match existing tool pills.
- [ ] Configurable tool popovers remain.
- [ ] Hub has no artificial surface-only tool disables.

## Projects navigation
- [ ] Project selection column moved into nav sidebar.
- [ ] Actual Projects are parent rows.
- [ ] Chats are fixed children under their Project.
- [ ] New Chat remains parent-local.
- [ ] Current IDs/state/files preserved.
- [ ] Parent Project title appears in header row.
- [ ] Project title is not a duplicate Home button.
- [ ] Home/Overview is the sole Home control.
- [ ] Chat title appears beside Home/Overview and returns to chat.

## Roundtable navigation
- [ ] Roundtable selection column moved into nav sidebar.
- [ ] Actual Roundtables are parent rows.
- [ ] Sessions are fixed children.
- [ ] New Session remains parent-local.
- [ ] Existing Roundtable/session IDs and content preserved.
- [ ] Roundtable Home/Overview pane exists.
- [ ] Parent Roundtable title appears in header row.
- [ ] Home/Overview is the Home control.
- [ ] Session title returns to session.
- [ ] Spend chips are grouped above central Roundtable pane.
- [ ] First-class topbar route remains after Compare/before Hub.
- [ ] Sacred topbar widgets do not move.

## Roundtable spend / degraded participation
- [ ] Seat spend chips render from normalized receipts.
- [ ] Roundtable total reconciles.
- [ ] Suppressed unknown-price seats do not invent spend.
- [ ] Producer execution cost attaches correctly.
- [ ] Partial-success state is legible.
- [ ] GLM Unknown pricing remains fail-closed unless authoritative pricing is added separately.

## Qualification / packaging
- [ ] Release claims derive from frozen owner plan + addenda.
- [ ] Builder changelog cannot silently define away omitted requirements.
- [ ] No paid provider calls by builder.
- [ ] Targeted tests only during implementation.
- [ ] One final typecheck.
- [ ] One final deterministic suite.
- [ ] One final production build.
- [ ] Final validation wall times recorded.
- [ ] Docs/release notes updated.
- [ ] Version is `6.7.4`.
- [ ] Clean ZIP excludes `.git`, `node_modules`, `.locai`.
- [ ] Delivery package comes from exact validated tree.

---

# 22. FINAL REMINDERS TO CLOUD-SOL

1. **Do not fix the hard-ceiling bug by weakening the hard ceiling.** Fix the pricing authority feeding it.
2. **Do not copy prices into a second reservation table.** One exact-model price authority.
3. **Do not invent a GLM price.** Unknown remains Unknown.
4. **Do not turn successful paid execution into failure because a returned filename already exists.**
5. **Do not rerun paid work to retry a local import.**
6. **Do not let transient execution/preflight errors leak into another Project or Roundtable.**
7. **Do not patch LocAI Source with Memory.** Fix the real 400 transport/authority contract.
8. **Do not regress source-over-memory precedence.**
9. **Standalone means no Project authority unless explicitly selected.**
10. **Visible actions must be honest.** View navigation is not lifecycle rollback.
11. **If claims block approval, the claims must be directly reachable.**
12. **Hub should not arbitrarily neuter provider/model tools.** Capability authority, qualification, owner policy, and spend controls decide availability.
13. **Use proper LocAI toggles and tool pills.** Do not ship raw checkbox/form-control styling where an established primitive exists.
14. **Show the resolved execution environment.**
15. **Projects: Project is parent, chat is child. Do not flatten them.**
16. **Roundtable: Roundtable is parent, session is child. Do not flatten them.**
17. **Preserve all Project/Roundtable IDs and content. This is navigation relocation, not data migration.**
18. **Only Home/Overview navigates Home. Parent titles are identity, not hidden buttons.**
19. **The topbar remains sacred.** Roundtable global placement and New Models/Ticket/Search positions must not move.
20. **Keep the final validation tail lean.** Targeted work tests, one authoritative closure pass.
21. **Do not integrate Luna, Laya, Verdict, Jev, or a universal composer in this build.**
22. **Do not reopen successful Antigravity/Producer architecture except where receipt/error plumbing directly requires it.**

The intended result is straightforward:

> v6.7.4 should leave LocAI with one trustworthy cost authority, execution that completes honestly even when artifact import needs recovery, live source retrieval that actually reads the current tree, spend telemetry that users can verify, Hub state/actions that tell the truth, and Projects/Roundtable navigation that finally expresses the parent/child hierarchy consistently across the Studio.
