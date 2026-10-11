# LocAI v6.7.5 — NAVIGATION / HUB OUTPUT ALLOWANCE / OPEN-SPEND AUTHORITY CORRECTIVE CLOSURE BUILD PLAN
## Close the remaining v6.7.4 navigation regressions and remove the Hub governor behavior that prevents serious longform work

**Date frozen:** 2026-10-03  
**Target release:** `6.7.5`  
**Implementation mode:** isolated Cloud-Sol engineering against the supplied v6.7.4 release archive  
**Starting archive:** `LocAI-studio_v6_7_4.zip`  
**Starting archive SHA-256:** `dc391835b5e9c7a6e06efdccc2fdaedff7510db73b0af41b04e8fa2bffae8685`  
**Starting package version:** `6.7.4`  
**Starting promoted candidate identity:** `1,200` canonical source files · `cd7f3a832af9ea63255e57e65b5051c9840ab5f84953b2f7e3b32db2b5d56e7a`  
**Starting qualification run:** `bench_v674_murmupj5`  
**Required delivery:** clean `LocAI-studio_v6_7_5.zip`, inner folder `LocAI-studio_v6.7.5/`

**Primary predecessor plan:**
- `docs/build-contract/LocAI_v6_7_4_COST_AUTHORITY_EXECUTION_SOURCE_NAVIGATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-02.md`

**UI guidance available in the ChatGPT Project files and REQUIRED for meaningful UI work:**
- `LOCAI_UI_UX_SKILL.md`
- `LOCAI_DESIGN_SYSTEM.md`

These are **living design guides, not product contracts**. Use this authority order:

1. current v6.7.4 implementation reality;
2. this frozen v6.7.5 build plan and acceptance criteria;
3. current shared LocAI components/tokens/patterns;
4. the supplied owner screenshots / accepted current UI references;
5. `LOCAI_UI_UX_SKILL.md` and `LOCAI_DESIGN_SYSTEM.md`;
6. older design docs and historical conventions.

Do not use the design files as an excuse to redesign unrelated surfaces. They exist so the corrective work lands with the same hierarchy, density, action honesty, overflow behavior, and visual discipline as the rest of current LocAI.

---

# 0. RELEASE INTENT

v6.7.4 is **not a failed release**. Its under-the-hood corrective work is strong and must be preserved.

Owner live smoke has now additionally confirmed two important v6.7.4 wins:

- **LocAI Source production handler: PASS.** Interact successfully queried the live LocAI source tree through the repaired handler and returned current code information.
- **Cache receipt presentation: PASS.** The live Interact receipt exposed cache-aware usage/cost information correctly enough for owner inspection.

Do **not** reopen those systems without a direct regression caused by this build.

The remaining v6.7.4 issues fall into two bounded families:

1. **navigation / hierarchy / UI regressions** introduced while Projects and Roundtable were moved to the shared parent/child sidebar model;
2. **Hub spend-governor restrictions** that make strict budgeting technically safe but artificially prevent serious longform work.

The release doctrine is:

> **Finish the parent/child navigation system the way the owner actually specified, remove the hidden 8,192-token Hub choke point, add an explicit owner-authorized path for genuinely unbounded spend while preserving telemetry, and do not reopen the v6.7.4 plumbing that already passed.**

This is a **tight corrective closure release**.

Do not turn v6.7.5 into:

- another Gemini/provider modernization pass;
- a pricing-system rewrite;
- a new model integration;
- a Hub planner redesign;
- a Runtime-II rewrite;
- a new kill-switch/pause system;
- a governor/Luna/Laya/Verdict integration;
- a Seed Lab refactor;
- About Me / About LocAI work;
- TAI / v6.9 Jarvisification;
- a Forge/unComfy retirement;
- a broad design refresh.

---

# 1. CLOUD-SOL EXECUTION DISCIPLINE — READ BEFORE TOUCHING CODE

## 1.1 Use a durable rooted cloud working tree

Create a stable named working tree from the supplied `LocAI-studio_v6_7_4.zip` under a durable workspace root such as `/workspace/LocAI-studio-v6.7.5`.

Do **not** work from:

- `/tmp`;
- disposable overlays;
- transient extraction directories;
- the owner's local Mac;
- browser-local state.

Before edits:

1. verify the baseline ZIP SHA-256 above;
2. verify `package.json` is `6.7.4`;
3. verify the packaged baseline contains no `.git`, `node_modules`, or `.locai`;
4. establish git in the rooted cloud tree;
5. commit the untouched v6.7.4 baseline;
6. create a concise durable resume/checkpoint note with:
   - baseline identity;
   - current checkpoint commit;
   - completed phases;
   - actual blocker, if any;
   - **one explicit NEXT ACTION**.

Checkpoint after each major phase. If a tool/session ceiling is hit, resume from the checkpoint. Do not reread and redo completed work.

## 1.2 The scope is frozen

The defects and desired fixes are already known. Do not spend a large fraction of the build rediscovering them.

Inspect only:

- the source locations named in this plan;
- direct callers needed to make those paths correct;
- tests required to prove the production behavior.

Do not run a broad repo audit, provider audit, pricing audit, or UI expedition.

If you find a genuine out-of-scope defect:

- record it in a follow-up note;
- do not silently pull it into this release unless it directly blocks a required claim.

## 1.3 Zero paid/provider/browser validation by builder

Cloud-Sol must make **zero paid provider calls**.

Do not run:

- OpenAI live inference;
- Anthropic live inference or Code Execution;
- Gemini live inference or Antigravity;
- xAI live inference/execution;
- browser/computer-use visual smokes;
- local browser visual smokes;
- dev-server exploratory clicking.

Use only:

- deterministic fixtures;
- fake/mocked transport;
- production-callsite request-shape tests;
- mounted/component tests;
- typecheck;
- production build;
- Test Bench / release qualification.

The owner performs live/visual/provider smokes after delivery.

## 1.4 Do not mutate frozen predecessor history

Do not edit the v6.7.4 build plan in place.

Add this v6.7.5 plan to `docs/build-contract/` and treat it as the current release authority.

If an owner clarification becomes necessary after this file is frozen:

- create a separate addendum;
- include the addendum in qualification authority;
- leave this file unchanged.

## 1.5 Preserve known-good v6.7.4 systems

Do not casually rewrite or regress:

- canonical exact-model pricing authority;
- cache-aware receipt rendering;
- Global Ledger settlement plumbing;
- execution result import/retry separation;
- duplicate execution-output revision handling;
- LocAI Source production route/handler;
- source-over-memory precedence;
- scoped Project/Roundtable async errors;
- standalone Hub isolation;
- Draft/Plan rollback behavior;
- unmapped-claim routing;
- resolved execution-environment display;
- Roundtable receipt-derived spend;
- GPT-6.1 Sol integration;
- Gemini 3.8 transport;
- Sonnet 5.5 exact contract;
- Antigravity / Anthropic / xAI execution adapters;
- existing Project/Roundtable IDs and stored content;
- sacred global topbar positions.

If one of these must change to support a required v6.7.5 fix, make the smallest surgical change and prove the preserved behavior.

---

# 2. OWNER SMOKE + SOURCE AUDIT — FROZEN DEFECT INPUT

These findings are release input. They are not taste complaints or speculative refactors.

## 2.1 Interact `+ New chat` interaction regressed

### Owner-observed behavior

The Interact sidebar is visually repaired, but `+ New chat` is permanently visible.

Expected behavior from the previously accepted interaction:

- existing conversations are permanent sibling rows;
- the prospective `+ New chat` row is hidden at rest;
- it slides/reveals on hover/focus within the provider's conversation stack;
- clicking it immediately creates/selects the new conversation;
- the created conversation then becomes a normal permanent sibling row.

### Source-confirmed cause

`src/components/ConversationNavSiblings.tsx` currently renders a permanent `New chat` `NavRow`, then toggles a **second** nested `Start chat` slideout.

The older visual grammar still exists in styles such as `src/styles/32-v6651.css` as the prospective `.nav-sibling-new` reveal-on-hover behavior.

### Required fix

Restore one prospective sibling action.

Do not keep:

> permanent `New chat` → click → nested `Start chat`

Required behavior:

> hover/focus reveals `+ New chat` → click creates chat → created chat becomes permanent row

Use CSS/reduced-motion behavior consistent with Interact's established nav patterns. Do not add hover-driven React rerender churn.

---

# 3. SHARED PROJECTS / ROUNDTABLE NAVIGATION — ROOT CAUSES

The v6.7.4 migration created the right data ownership but the wrong final composition.

## 3.1 Legacy generic nav entries still render

### Source-confirmed cause

`StudioSidebar` renders the new `workspaceNav?.content` and then still renders the normal `navFor(space)` groups.

`src/nav.ts` still defines:

- Projects → Work → `Projects`;
- Roundtable → Work → `Roundtable`.

Result:

> new parent hierarchy + obsolete generic Work button

### Required fix

When the workspace hierarchy is active, it **replaces** the generic Projects/Roundtable Work destination.

Preserve non-redundant management navigation such as Account.

Do not remove the actual global Projects/Roundtable topbar destinations.

## 3.2 Current parent expansion model is wrong

### Source-confirmed cause

`WorkspaceParentNav.tsx` uses:

```ts
const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
```

That means every parent begins expanded and multiple parent trees can remain open.

It also renders a dedicated caret button for each parent.

### Required behavior

Projects and Roundtables should follow the same mental model as Interact's provider accordion:

- one active/expanded parent at a time;
- selecting a different parent collapses the old parent and expands the new one;
- only the selected/expanded parent's children are visible;
- the parent row itself is the interaction target;
- **no caret button is needed**;
- clicking the currently selected parent may toggle its child stack collapsed/expanded using the same established Interact behavior;
- selecting a parent navigates to its remembered/last-active child, falling back to its first child.

The hierarchy must remain:

> Project → chats  
> Roundtable → sessions

Do not flatten parent and child identities.

## 3.3 Current regression tests encode the wrong behavior

`tests/mounted-ui/app-root.tsx` currently reaches into an **inactive** parent's visible child stack to create a new chat/session.

That test protects the exact behavior the owner rejected.

### Required correction

Rewrite the mounted regression so it proves:

1. only the selected parent exposes children;
2. selecting parent B collapses parent A;
3. parent B's remembered child becomes selected;
4. new child creation is local to the selected parent;
5. switching back preserves parent A's child IDs/content/files/state;
6. reload preserves the selected parent/child state.

Do not preserve a test simply because it is green if it certifies the wrong product behavior.

---

# 4. PARENT CREATION — KEEP THE FUNCTION, REPLACE THE UGLY CONTROL

The owner explicitly does **not** want Project/Roundtable creation removed.

The problem is presentation, not capability.

## 4.1 Current problem

`WorkspaceParentNav.tsx` permanently renders:

- a text field;
- a small `＋` button;

at the top of the sidebar.

Owner visual smoke found this boxy treatment inconsistent with the surrounding navigation and current design language.

## 4.2 Required interaction

Replace the always-visible text input with a compact navigation-consistent creation affordance.

Recommended bounded pattern:

1. show a compact `＋ New Project` / `＋ New Roundtable` action;
2. on click, expand/reveal a small inline name editor in the sidebar;
3. Enter or explicit confirm creates the parent;
4. Escape/cancel returns to the compact state;
5. creation immediately selects the new parent and its initial child;
6. respect existing maximum counts;
7. empty-state users can still discover and create their first Project/Roundtable.

Use established LocAI buttons/NavRow/toggle/control hierarchy. Do not introduce a giant modal or permanent form card.

---

# 5. SIDEBAR ACTION HONESTY — NAVIGATION ONLY

The workspace sidebar should primarily answer:

> where am I and where can I go?

It should not decorate every row with permanent management micro-buttons.

## 5.1 Parent rows

Remove from every Project/Roundtable parent row:

- caret;
- rename/edit;
- delete.

Do **not** remove those actions from the product.

Move the active parent management actions to the page-level header row beside the active parent title.

## 5.2 Child rows

Remove active child management controls from Project/Roundtable sidebar rows, including the existing child-local controls currently rendered there:

- archive/restore;
- rename/edit;
- delete;
- export / Save-to-Gallery or equivalent current conversation/session-local actions.

Do **not** delete working functions.

Move the active child/session action cluster into the local row immediately above the central chat/session pane.

Only the currently active child needs those actions visible there.

## 5.3 Contextual treatment

Use current LocAI action hierarchy:

- active context actions are available where the active object is visible;
- destructive actions remain clearly secondary and retain confirmation;
- avoid permanent button arrays repeated down the navigation rail;
- preserve keyboard/focus access.

---

# 6. PROJECTS — FINAL REQUIRED HIERARCHY

This section supersedes the conflicting local-row placement in the v6.7.4 plan where the owner smoke has now provided more precise direction.

## 6.1 Page-level header row

The Project page header should contain, in one coherent row/cluster:

- **Project title** as the primary page identity;
- Project rename/edit action;
- Project delete action;
- **Home / Overview** control.

Do not make the Project title itself a hidden Home button.

`Home / Overview` is the explicit Project-home navigation action.

Use the established Interact-era page-header treatment as the structural reference. Extend the existing ephemeral `workspaceNavigation` bridge if needed rather than inventing a second page header.

## 6.2 Local row immediately above the chat pane

Remove the duplicate Project title from this row.

Left side:

- current **chat title**;
- active-chat actions immediately to its right:
  - save/export behavior already supported;
  - archive/restore;
  - rename/edit;
  - delete.

The chat title:

- should visually read as a title, **not a boxed button**;
- remains an actual accessible navigation control;
- when the user is on Project Home, clicking the chat title returns to the active chat pane.

Preserve useful existing right-side readouts such as current responder/model and Project spend where they still fit the accepted composition.

Do not move page-local controls into the sacred global topbar.

## 6.3 Sidebar

Sidebar should show:

```text
＋ New Project   (compact; expands only when creating)

Antigravity test      ← selected parent
   Create a small self-contained…
   Other chat…
   + New chat         ← prospective reveal, not permanent clutter

Self Build Smoke      ← collapsed sibling parent
Tab Smoke             ← collapsed sibling parent
...

MANAGE
Account
```

Requirements:

- no dedicated parent caret;
- no parent edit/delete micro-buttons;
- no child save/archive/edit/delete buttons;
- no legacy generic `Projects` Work row;
- one parent child-stack expanded at a time;
- `+ New chat` follows the prospective hover/focus slideout pattern;
- child IDs and content are untouched.

## 6.4 Project Home

Preserve the current v6.7.4 `ProjectHome` functionality and design unless a minimal adaptation is required for the relocated header controls.

Do not rewrite its memory/source/runs/spend behavior.

The owner visual smoke considers Project Home the visual/reference counterpart for Roundtable Home.

---

# 7. ROUNDTABLE — FINAL REQUIRED HIERARCHY

Roundtable should use the same parent/child navigation grammar as Projects, with session-specific content.

## 7.1 Page-level header row

The Roundtable page header should contain:

- **Roundtable title** as primary page identity;
- Roundtable rename/edit;
- Roundtable delete;
- **Home / Overview**;
- compact metadata: `{N} sessions · {N} files`.

Do not duplicate the Roundtable title in the local session row.

Preserve the first-class Roundtable global topbar route after Compare and before Hub.

## 7.2 Local row immediately above the session pane

Use **one** row.

Left-justified:

- active **Session title**;
- active-session actions immediately to the right:
  - save/export behavior already supported;
  - archive/restore where supported;
  - rename/edit;
  - delete.

Right-justified:

- all seat spend chips;
- **Total Roundtable spend** as the furthest-right spend readout.

Do not leave spend chips on a separate second row if the width can support the intended current desktop layout.

At narrower widths, wrap/degrade gracefully according to the design guides rather than clipping or shrinking them into illegibility.

## 7.3 Sidebar

Roundtable sidebar should mirror Projects structurally:

```text
＋ New Roundtable

Robot Parts           ← selected parent
   Session 2
   Session 3
   + New session      ← prospective reveal

Test 2                ← collapsed sibling parent
LocAI Review          ← collapsed sibling parent
...

MANAGE
Account
```

Requirements:

- no dedicated parent caret;
- no repeated parent action buttons;
- no repeated session action buttons;
- no legacy generic `Roundtable` Work row;
- selected Roundtable is the only expanded parent;
- `+ New session` uses the same prospective reveal interaction as Interact/Projects;
- stored Roundtable/session IDs and content remain untouched.

## 7.4 Roundtable Home must visually belong to the same family as Project Home

The current v6.7.4 Roundtable Home is a minimal text block inside a large pane and does not visually match `ProjectHome`.

Correct it.

Do **not** copy Project-only semantics blindly. Build a Roundtable-specific overview using the same visual grammar, density, card hierarchy, spacing, and glass treatment.

At minimum, the Roundtable Home should expose existing Roundtable-level truth in a Project-Home-like shell:

- title / brief / objective or current Roundtable purpose;
- session summary/list with New Session affordance;
- shared files/sources summary with the existing source-management route;
- participant / Producer summary using existing seat configuration truth;
- known Roundtable spend;
- available outputs/artifacts or shared files where current data exists;
- recent activity or other already-available Roundtable state if it can be shown without inventing a new database.

If Roundtable already uses Project memory/provenance APIs, reuse them only where semantically correct. Do not create a second memory system for this page.

Prefer extracting/reusing Project Home presentation primitives if that produces genuine shared design without forcing Project-specific behavior into Roundtable.

---

# 8. HUB HIDDEN 8,192-TOKEN OUTPUT CAP — P0 CORRECTIVE

Do not run paid Hub smokes until this is fixed.

## 8.1 Source-confirmed defect

`src/utils/hubModelContract.ts` currently resolves any dollar-bounded Hub turn through:

```ts
boundedOutput ? { ...admitted, maxTokens: 8192 } : admitted
```

`src/utils/hub.ts` enables `boundedOutput` whenever any of these exists:

- job ceiling;
- role ceiling;
- replacement/worker wallet.

Therefore responsible spend governance silently imposes an **8,192-token wire cap** on every bounded Hub request.

`tests/provider-wire/canonical-cost-authority.ts` currently asserts that `8192` is correct, so the regression suite protects the defect.

This is incompatible with Hub's intended longform work: code generation, large document work, artifact assembly, and other tasks where the selected model and remaining wallet can safely support more output.

## 8.2 Do not solve this by removing output bounds from strict mode

Strict spend mode still needs a finite model-output exposure when LocAI claims a hard reservation.

The fix is:

> **derive the enforceable text-output allowance from the remaining strict budget and exact model contract instead of using one magic number.**

## 8.3 Required allowance rule

Introduce one shared Hub output-allowance decision. Exact naming is implementation choice; conceptually:

```ts
resolveHubOutputAllowance({
  provider,
  model,
  estimatedInputTokens,
  remainingStrictUsd,
  nativeOutputLimit,
  pricingMode,
})
```

For a strict dollar-bounded Hub request:

1. determine the **smallest applicable remaining strict budget** across:
   - job ceiling;
   - role ceiling;
   - replacement/worker wallet;
2. resolve **exact current rates** from the canonical pricing authority;
3. conservatively account for known model-input cost using the assembled Hub request estimate/current canonical estimator;
4. convert the remaining model-output dollar headroom into output tokens using the exact output rate;
5. floor the result conservatively;
6. cap it at the exact model/provider native output limit when known;
7. pass that allowance through `resolveProductionRequest` so provider adapters serialize the correct native field;
8. let the existing `inferenceBroker` / `boundedTextRequestUsd` remain the **final hard-ceiling authority on the actual serialized wire**.

Illustrative intent only:

```text
$ remaining after conservative known input reserve
÷ exact $/output-token
= budget-derived max output tokens
→ min(exact model native max)
```

Do not create a second pricing table.

Do not hardcode another universal number such as 16K, 32K, or 64K.

Do not pretend the pre-request token estimate itself is the final billing authority; the broker still validates the actual request before send.

## 8.4 No configured strict ceiling = no artificial Hub cap

When there is no job/role/wallet ceiling requiring a hard finite reservation:

- do **not** inject a Hub-only fixed max output cap merely because the request came from Hub;
- preserve normal exact model/provider output behavior through the shared production resolver.

## 8.5 Strict unknown remains honest

If the exact model output rate or another required dimension is genuinely unknown in strict mode:

- remain Unknown;
- block before provider send where a hard guarantee cannot be made;
- name the unresolved dimension;
- do not borrow a neighboring model's rate;
- do not manufacture a finite output number to make the request appear bounded.

---

# 9. HUB OWNER-AUTHORIZED UNKNOWN SPEND — GENERAL JOB AUTHORITY

This is the one deliberate capability addition in v6.7.5 because the current behavior prevents meaningful Hub benchmarking.

## 9.1 Product problem

LocAI already supports an execution-specific owner approval for unknown total execution cost.

That approval is not a general Hub spend authority.

Source currently ties unknown-pricing allowance primarily to `execution.config.allowUnknownCost`:

- `speakerTrace()` only marks budget refs `allowUnknownPricing` when execution carries that approval;
- Hub preflight/failover logic checks `j.settings.execution?.allowUnknownCost` in places where the unknown dimension may be a model/tool/request issue rather than execution runtime;
- ordinary task-level Hub dispatch can therefore remain blocked even when the owner has explicitly accepted unknown execution exposure.

This conflates:

> execution-specific unknown runtime/tool exposure

with:

> general Hub request spend that cannot be hard-bounded.

## 9.2 Add explicit job-level spend authorization

Add a durable Hub job setting conceptually equivalent to:

```ts
allowUnknownSpend: boolean // default false
```

Exact field name may differ, but semantics must not.

User-facing label should be clear and sober, for example:

> **Approve Hub requests with unknown hard ceiling**

or

> **Owner-authorized unknown spend**

Use the existing LocAI `CapabilitySwitch` / established toggle primitive. Do not add a raw checkbox.

Expose the setting in both:

- New Job → Run setup;
- existing job Settings rail.

Default is **OFF**.

Changing it is execution/spend policy only. It must preserve:

- approved plan;
- workspace;
- artifacts;
- task results;
- telemetry;
- ledger history.

Log/record the owner policy change.

## 9.3 Exact semantics

### Strict mode — default

`allowUnknownSpend = false`

- hard ceilings must remain enforceable;
- unknown request/model/tool cost blocks before send;
- known reservation above remaining budget blocks;
- all current fail-closed behavior remains.

### Owner-authorized unknown mode

`allowUnknownSpend = true`

The owner is explicitly saying:

> I understand that LocAI cannot prove the all-in dollar ceiling for this request. Proceed anyway and keep measuring everything you can.

In this mode:

- **unknown/unbounded hard-ceiling dimensions alone must not block the approved Hub task**;
- propagate `allowUnknownPricing: true` to the Hub budget refs independently of whether execution is enabled;
- task-level preflight must not rethrow the same unknown-cost blocker through an execution-only check;
- known/reservable components should still reserve against remaining budgets where possible;
- a **known** request whose conservative reservation exceeds remaining budget should still raise `BudgetExceededError` / block — owner unknown-spend consent is not permission to ignore a cost LocAI actually knows exceeds the configured ceiling;
- settled/known spend reaching the job ceiling should continue to stop **new dispatch** according to current scheduler behavior;
- the UI must make clear that the configured ceiling is **not guaranteed** while unknown spend is authorized.

This is not “turn spend safety off.”

It is:

> **allow unbounded dimensions while keeping every bounded dimension, receipt, and scheduler guard that still has real authority.**

## 9.4 Keep execution-specific approval separate

Do not silently make the existing execution `allowUnknownCost` toggle meaningless.

Execution environments can introduce their own unbounded runtime/tool/network exposure.

For v6.7.5:

- general Hub `allowUnknownSpend` authorizes general Hub request/model/tool uncertainty;
- `execution.allowUnknownCost` continues to authorize execution-environment unknown total exposure;
- a job using both may require both approvals when both classes of uncertainty exist.

The UI should explain the distinction without turning the rail into a legal document.

## 9.5 Do not fake cost-aware model ranking

Owner authorization to run an unknown-cost worker does **not** mean the cost-aware decision engine may pretend an unknown-cost candidate is cheaper than a known-cost candidate.

Do not invent an ordering for Unknown.

This release only ensures that an owner-approved selected/continuing worker is not blocked solely because its hard ceiling is unknowable.

Do not redesign Squad/model decisioning here.

---

# 10. TELEMETRY IS NEVER THE BYPASS TARGET

This is a hard product rule.

Unknown-spend authorization must **never** disable or suppress telemetry where the provider/runtime can expose it.

Preserve and continue collecting, where available:

- requested provider/model;
- served exact model;
- fresh input tokens;
- cached input tokens;
- cache creation/write tiers;
- output/reasoning tokens;
- model inference cost;
- execution runtime;
- hosted-tool dimensions;
- known partial cost;
- provider actual;
- LocAI-derived actual;
- reconciliation delta;
- retries/attempts;
- execution environment;
- task/job/role linkage;
- artifacts and output lineage;
- success/failure class.

Unknown is not `$0`.

Owner authorization should be visible in diagnostics/trace/ledger evidence so future analysis can distinguish:

- strict bounded request;
- owner-authorized unknown request.

Where practical without broad schema churn, preserve the unresolved dimensions that made the hard ceiling Unknown.

This data is intentionally useful for future TAI intelligence-governor prediction work, but **do not implement predictive spend modeling in v6.7.5**.

Future intent, not current scope:

> hard ceiling = what LocAI can enforce  
> predicted spend = what comparable history suggests  
> actual spend = what receipts settle

v6.7.5 only protects the data foundation and the owner's ability to run the job.

---

# 11. STOP / PAUSE / ARTIFACT-PRESERVATION FOLLOW-UP — DOCUMENT, DO NOT IMPLEMENT

Do not build a new kill-switch system in v6.7.5.

Preserve current Stop behavior and the existing rule that already-imported/pinned artifacts, files, task evidence, and spend history survive job interruption.

Record this future implementation strategy in the appropriate roadmap/follow-up notes only:

### Future `Pause after current work`

- stop dispatching new tasks;
- allow currently running workers to finish/checkpoint/import outputs;
- preserve returned artifacts before pausing.

### Future `Kill now`

- abort active work immediately;
- preserve everything LocAI has already received/pinned;
- warn that unreturned provider/environment work may be unrecoverable.

Do **not** claim that an immediate abort can preserve bytes that a remote execution environment has never returned to LocAI.

---

# 12. SOURCE LOCATIONS TO START FROM — DO NOT TURN THIS INTO AN EXPEDITION

Primary navigation/UI files:

- `src/components/ConversationNavSiblings.tsx`
- `src/components/WorkspaceParentNav.tsx`
- `src/components/StudioSidebar.tsx`
- `src/components/StudioRail.tsx`
- `src/utils/workspaceNavigation.ts`
- `src/nav.ts`
- `src/components/ProjectWorkspace.tsx`
- `src/components/ProjectPanels.tsx`
- `src/components/RoundtableWorkspace.tsx`
- current relevant scoped styles, including the existing Interact sibling-nav rules

Primary Hub spend/output files:

- `src/utils/hubModelContract.ts`
- `src/utils/hub.ts`
- `src/utils/senders.ts`
- `src/utils/inferenceBroker.ts`
- `src/utils/billingEnvelope.ts`
- `src/utils/exactPricing.ts`
- `src/data/exactModelContracts.ts`
- `src/components/HubWorkspace.tsx`
- `src/components/ExecutionControl.tsx`

Inspect another file only when one of these direct paths proves it is required.

Do not scatter page-local price math or provider-specific max-output logic into Hub UI components.

---

# 13. DETERMINISTIC TEST STRATEGY — TARGETED FIRST

Do not rerun the entire universe after each edit.

## 13.1 Interact prospective New Chat

Add/update mounted coverage proving:

1. existing sibling conversations render permanently;
2. prospective `+ New chat` is not permanent visual clutter at rest under normal motion;
3. hover/focus CSS contract/reveal class is present;
4. clicking the prospective action creates exactly one chat;
5. there is no redundant nested `Start chat` second step;
6. created chat becomes the selected persistent sibling;
7. reduced-motion/accessibility fallback leaves the action reachable.

No browser screenshot test required.

## 13.2 Projects accordion / action relocation

Update `tests/mounted-ui/app-root.tsx` or create a focused v6.7.5 mounted suite that proves production composition:

- no legacy generic Projects Work row;
- compact `New Project` creation still works;
- always-visible name input is gone outside creation state;
- selected Project children visible;
- inactive Project children absent/collapsed;
- selecting sibling Project changes expanded parent;
- no caret buttons;
- no sidebar parent edit/delete controls;
- no sidebar child management button array;
- Project title appears once as parent identity in page header;
- Project rename/delete + Home are reachable in header;
- local row shows chat title without duplicated Project name;
- chat title returns from Home to chat;
- chat archive/rename/delete/export-save actions are reachable in the local row;
- New Chat prospective reveal is Project-local;
- IDs/files/messages survive switching and reload.

## 13.3 Roundtable accordion / action relocation / Home parity

Mounted production coverage proving:

- no legacy generic Roundtable Work row;
- New Roundtable creation remains reachable without permanent name field;
- one Roundtable parent expanded at a time;
- no caret/action clutter in sidebar;
- Roundtable title + parent actions + Home + session/file metadata in header;
- local row has Session title and session actions left;
- seat spend chips are right-justified on that row;
- Total Roundtable spend is furthest right;
- Roundtable Home uses the Project-Home visual family and renders meaningful existing Roundtable state;
- session click returns from Home;
- New Session prospective reveal works;
- existing IDs/files/messages/seat settings/spend survive.

## 13.4 Dynamic Hub output allowance

Rewrite the v6.7.4 regression that currently asserts:

```ts
assert.equal(hub.production.maxTokens, 8192)
```

Replace it with table-driven proof using multiple exact models and budgets.

At minimum prove:

1. a budget that safely supports more than 8,192 output tokens produces an allowance **greater than 8,192** when the exact model native limit permits it;
2. a small budget produces a smaller finite allowance appropriate to its headroom;
3. allowance never exceeds exact model native max;
4. no strict ceiling → no artificial Hub-only output cap;
5. exact unknown model/rate in strict mode remains Unknown / blocked;
6. actual serialized strict wire still receives a finite reservation from `boundedTextRequestUsd` where all required dimensions are bounded;
7. hosted-tool/runtime unknown dimensions remain honest and are not “solved” by the text output cap.

Use canonical exact pricing. No copied test table with independent rates.

## 13.5 General owner-authorized unknown spend

Add a deterministic production-callsite test proving both paths.

### Strict

- Unknown request cost under a real job/role budget throws `UnknownPricingBudgetError` before fetch.
- `requestSent === false`.

### Owner-authorized unknown

- same request with job-level owner authorization does **not** fail merely because the all-in reservation is Unknown;
- budget refs carry the explicit unknown-pricing permission even when execution is OFF;
- known reserve components still reserve when available;
- provider request is sent exactly once through fake fetch;
- request trace/diagnostic evidence records owner authorization / unknown dimensions;
- settlement still reaches normal receipt/ledger callbacks.

### Known over-budget

- a known conservative reservation greater than remaining budget still throws `BudgetExceededError` even with unknown-spend approval enabled.

This distinction is mandatory.

## 13.6 Preserve successful v6.7.4 regressions

Do not write new dedicated suites to re-prove LocAI Source or cache receipts unless these edits touch them.

They remain covered by normal retained regression/final suite.

Owner already live-smoked them successfully.

---

# 14. IMPLEMENTATION PHASES — CHECKPOINT EACH ONE

## Phase A — Baseline + targeted RCA confirmation

- verify ZIP SHA/version/fingerprint context;
- commit untouched baseline;
- copy this plan into `docs/build-contract/`;
- confirm the named source defects only;
- record checkpoint + NEXT ACTION.

Do not rediscover all v6.7.4.

## Phase B — Interact prospective New Chat regression

- restore hover/focus prospective sibling behavior;
- remove redundant permanent New Chat → Start Chat two-step;
- targeted mounted/CSS contract test;
- checkpoint.

## Phase C — shared workspace navigation chassis

- make active parent row own accordion expansion;
- one parent expanded at a time;
- remove caret buttons;
- redesign parent creation affordance while retaining creation;
- remove management micro-actions from sidebar;
- suppress legacy generic Projects/Roundtable Work rows;
- targeted shared navigation test;
- checkpoint.

## Phase D — Projects composition

- extend page-header workspace bridge only as needed for parent actions/Home;
- move Project actions/Home to header;
- move active chat title/actions to local row;
- remove duplicated Project title locally;
- add prospective New Chat behavior;
- preserve ProjectHome;
- targeted mounted Project test;
- checkpoint.

## Phase E — Roundtable composition + Home parity

- same shared nav rules;
- move Roundtable actions/Home/meta to header;
- create coherent session row with session actions left and spend right;
- bring Roundtable Home into ProjectHome visual family using existing Roundtable state;
- preserve seat authority/spend/source behavior;
- targeted mounted Roundtable test;
- checkpoint.

## Phase F — Hub dynamic output allowance

- replace fixed 8,192 behavior with budget-derived/model-limited allowance;
- keep broker as final actual-wire hard-ceiling authority;
- rewrite incorrect regression expectations;
- targeted provider-wire tests;
- checkpoint.

## Phase G — Hub general unknown-spend authority

- add durable job setting default OFF;
- expose via existing LocAI switch primitive in New Job and existing job rail;
- propagate through Hub budgets/preflight independent of execution toggle;
- preserve known over-budget blocking;
- preserve all receipts/telemetry;
- targeted strict/authorized/known-over-budget tests;
- checkpoint.

## Phase H — docs / release truth / deferred stop strategy

Update only current truth docs:

- `BUILD_STATE.md`;
- `docs/LocAI_START_HERE.md` where current release state is named;
- `docs/LocAI_HISTORY.md`;
- `docs/LocAI_CODEMAP.md` if changed authority/components warrant it;
- new `docs/V6_7_5_CHANGELOG.md`;
- new `docs/V6_7_5_OWNER_SMOKE.md`;
- in-app Releases page;
- current qualification metadata/manifest;
- one bounded follow-up note for future Pause/Kill artifact-safe strategy if project convention has a current roadmap/follow-up home.

Do not create redundant architecture essays.

Checkpoint.

## Phase I — final deterministic qualification

Only after final source **and test** edits are complete:

1. bump package/app version to `6.7.5` in the normal release locations;
2. run the smallest affected targeted suites one last time if needed;
3. `npx tsc -b --pretty false`;
4. run the full deterministic `npm test` **once on the intended final tree**;
5. `npm run build` once on that tree;
6. run the existing Full Release/Test Bench qualification using this frozen plan as release authority and promote only if the gate passes;
7. after promotion, do not edit source.

### Qualification honesty rule

If the full deterministic run exposes a **test-harness-only** defect and you change only tests afterward:

- preserve the original full-run failure artifact;
- run the smallest affected closure suite;
- either rerun the full suite on the exact final tree **or** state explicitly that the final tree received targeted post-full-run test correction rather than falsely claiming an exact-final-tree full-suite PASS.

Do not use vague wording such as “everything green” when the evidence lineage is more specific.

If production source changes after the final full suite, the final qualification sequence must be repeated as required by the gate.

## Phase J — package exact promoted tree

Only after genuine qualification/promote PASS:

- package `LocAI-studio_v6_7_5.zip`;
- inner folder `LocAI-studio_v6.7.5/`;
- exclude `.git`, `node_modules`, `.locai`, transient workspaces/caches;
- include fresh `dist/`;
- calculate normalized candidate fingerprint/file count;
- calculate packaged candidate fingerprint/file count;
- require exact MATCH;
- report package SHA-256;
- stop.

Do not “tidy one more thing” after promotion.

---

# 15. OWNER LIVE SMOKE HANDOFF — DO NOT RUN THESE FOR TY

The owner will perform these after delivery.

## A. Interact navigation — $0

- hover/focus provider child stack;
- `+ New chat` reveals as prospective sibling;
- click creates one chat immediately;
- new chat becomes permanent sibling;
- no nested Start Chat two-step.

## B. Projects visual/navigation — $0

Verify:

- New Project creation remains obvious but no permanent ugly name field;
- only selected Project expands;
- switching Project collapses prior siblings;
- no caret/action clutter in sidebar;
- no generic Projects Work row;
- Project title + parent actions + Home are in page header;
- local row shows chat title + chat-local actions, no duplicated Project title;
- chat title returns from Project Home;
- Project Home unchanged/useful;
- New Chat prospective reveal behaves like Interact.

## C. Roundtable visual/navigation — $0

Verify:

- same parent accordion/create/action behavior as Projects;
- no generic Roundtable Work row;
- header contains Roundtable identity/actions/Home/session-file metadata;
- local row has Session title/actions left;
- seat spend chips right;
- Total Roundtable spend furthest right;
- Roundtable Home clearly belongs to Project Home's visual family;
- New Session prospective reveal works.

## D. Strict Hub allowance — paid only when owner chooses

Use a deliberately cheap exact-priced Hub worker/job.

Verify the request/diagnostics show a budget-derived output allowance that is **not automatically 8,192**.

The job should be able to receive materially larger output headroom when its exact model + budget permit it.

## E. Owner-authorized unknown Hub spend — paid only when owner chooses

Use a job with a genuinely unbounded/unknown dimension.

1. with authorization OFF: confirm fail-closed before paid request;
2. enable job-level unknown-spend authorization;
3. confirm task can proceed instead of failing again at task level solely because the hard ceiling is Unknown;
4. confirm receipts/Global Ledger/diagnostics continue recording every available known dimension;
5. confirm Unknown does not display as `$0`;
6. confirm owner authorization is visible in evidence;
7. confirm known spend reaching/exceeding a known guard still behaves honestly.

## F. Preserve v6.7.4 wins — spot-check only if desired

Already owner-smoked PASS on v6.7.4:

- LocAI Source live current-tree handler;
- cache-aware receipt rendering.

Do not spend provider money re-proving them unless v6.7.5 visibly regresses them.

## G. Next Hub benchmark — only after D/E pass

Then rerun a meaningful LocAI-style engineering canary with execution environments and measure:

- wall-clock time;
- total provider spend;
- artifacts produced;
- repair cycles;
- owner intervention;
- final deterministic qualification.

The benchmark goal remains a serious build in roughly **<$5–10 and <1 hour** without quality collapse, not “more agents did more tasks.”

---

# 16. STOP CONDITIONS

Stop and report the exact blocker rather than expanding scope if:

- restoring prospective sibling creation would require replacing the conversation store;
- parent accordion behavior would require migrating Project/Roundtable IDs or stored content;
- header action relocation requires moving global topbar controls;
- Roundtable Home parity would require a new memory/database architecture;
- dynamic output allowance cannot be expressed through the shared production request resolver without hand-writing provider payloads inside Hub;
- exact model rates/native output limits required for strict allowance are unavailable and the only way forward would be guessing;
- general unknown-spend authorization would require disabling telemetry or bypassing known `BudgetExceededError` checks;
- unknown-spend mode can only be implemented by treating Unknown as `$0`;
- strict mode can no longer fail closed;
- a provider-specific change would materially reopen successful v6.7 transport architecture;
- a deterministic blocker predates v6.7.4 and is unrelated to this scope.

If blocked:

- preserve the stable rooted checkpoint;
- update resume/NEXT ACTION;
- return the exact failure and checkpoint identity;
- do not burn the remaining session exploring unrelated code.

---

# 17. DEFINITION OF DONE

v6.7.5 is complete when all of the following are true:

> Interact restores the prospective hover/focus `+ New chat` interaction and removes the redundant permanent New Chat → Start Chat two-step.

> Projects and Roundtables retain creation capability through compact, intentional `New Project` / `New Roundtable` controls rather than permanent text fields.

> Projects and Roundtables use one-active-parent accordion behavior without dedicated caret buttons.

> Inactive parent child stacks are not left expanded.

> The obsolete generic Projects/Roundtable Work rows are gone while Account/global destinations remain.

> Sidebar rows are navigation-first; repeated management action arrays are removed.

> Project parent actions + Home live beside the Project title in the page header.

> Project local row contains the active chat title/actions without repeating the Project title.

> Roundtable parent actions + Home + session/file metadata live beside the Roundtable title in the page header.

> Roundtable local row contains Session title/actions left and all spend chips right, with total spend furthest right.

> Roundtable Home is visibly and structurally the Roundtable counterpart of Project Home, using existing Roundtable data rather than a new subsystem.

> Project/Roundtable IDs, chats/sessions, files, settings, memory, spend, and content survive untouched.

> Hub no longer assigns every bounded request `maxTokens: 8192`.

> Strict Hub output allowance is derived from applicable remaining budget + exact pricing + exact model limit, with the broker still validating the actual wire.

> No strict ceiling means no artificial Hub-only output cap.

> Genuine Unknown remains Unknown in strict mode.

> Hub has a durable job-level owner authorization for unknown hard-ceiling spend, default OFF.

> That authorization works even when execution is not enabled and is not confused with the execution-specific unknown-cost approval.

> Owner-authorized unknown spend bypasses only the inability to prove the unknown total; known over-budget reservations still block.

> Telemetry, receipts, Global Ledger, diagnostics, retries, artifact lineage, and available actual settlement remain active under unknown-spend authorization.

> LocAI Source and cache receipt behavior remain intact.

> Targeted production-path regressions pass.

> Typecheck passes.

> Final deterministic qualification is reported with exact evidence lineage.

> Production build passes.

> Full Release Bench/Test Bench promotes the exact candidate.

> Packaged fingerprint exactly matches the promoted candidate.

---

# 18. MACHINE-READABLE v6.7.5 ACCEPTANCE APPENDIX

Store this plan as the release build contract and grade these claims from real production callsites/mounts rather than helper-only stand-ins.

```yaml
release: "6.7.5"
schema: "locai-build-claims-v1"

claims:
  - id: nav.interact.prospective_new_chat
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.workspace.parent_creation_preserved
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.workspace.single_parent_accordion
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.workspace.no_parent_carets
    required: true
    evidence: [production-mount]

  - id: nav.workspace.no_legacy_generic_rows
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.workspace.sidebar_action_cleanup
    required: true
    evidence: [production-mount]

  - id: nav.projects.header_parent_actions
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.projects.local_chat_identity_actions
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.projects.home_chat_roundtrip
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.roundtable.header_parent_actions_meta
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.roundtable.local_session_spend_row
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.roundtable.home_visual_parity
    required: true
    evidence: [production-mount, production-behavior]

  - id: nav.workspace.state_identity_preserved
    required: true
    evidence: [production-behavior]

  - id: hub.output_allowance.no_fixed_8192
    required: true
    evidence: [production-callsite, production-behavior, wire-request]

  - id: hub.output_allowance.budget_derived
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.output_allowance.native_limit
    required: true
    evidence: [production-behavior, wire-request]

  - id: hub.output_allowance.no_ceiling_no_artificial_cap
    required: true
    evidence: [production-behavior, wire-request]

  - id: hub.spend.strict_unknown_fail_closed
    required: true
    evidence: [production-behavior, wire-request]

  - id: hub.spend.owner_authorized_unknown
    required: true
    evidence: [production-mount, production-callsite, production-behavior, wire-request]

  - id: hub.spend.known_over_budget_still_blocks
    required: true
    evidence: [production-behavior, wire-request]

  - id: hub.spend.execution_unknown_separate
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.spend.telemetry_preserved
    required: true
    evidence: [production-callsite, production-behavior]

  - id: release.locai_source_regression_preserved
    required: true
    evidence: [production-callsite, production-behavior]

  - id: release.cache_receipt_regression_preserved
    required: true
    evidence: [production-mount, production-behavior]

  - id: release.package_hygiene
    required: true
    evidence: [production-behavior, artifact]

  - id: release.shipped_fingerprint_match
    required: true
    evidence: [production-behavior, artifact]
```

---

# 19. FINAL REMINDERS TO CLOUD-SOL

1. **v6.7.4 is the baseline. Do not reconstruct v6.7.3.**
2. **Cloud work must live in a rooted, recoverable tree. Checkpoint it.**
3. **Do not re-audit the product. The defects are already identified.**
4. **No paid/provider/browser/dev-server smokes. Ty owns those.**
5. **Read the Project `LOCAI_UI_UX_SKILL.md` and `LOCAI_DESIGN_SYSTEM.md` before the UI phase. They are guidance below current implementation + this plan, not immutable contracts.**
6. **Do not kill Project/Roundtable creation. Replace the ugly permanent form with an intentional compact creation flow.**
7. **No caret needed. The parent row is the accordion control. One active parent tree at a time.**
8. **Navigation rail = navigation. Active-object management actions belong with the active object, not repeated on every row.**
9. **Do not duplicate the parent title locally after it is in the page header.**
10. **Roundtable Home should look like it belongs beside Project Home, but do not invent Project-only semantics.**
11. **Delete the magic 8,192 Hub cap. Do not replace it with another magic cap.**
12. **Strict budgeting stays strict. The broker remains final actual-wire authority.**
13. **Owner-authorized Unknown is not `$0`, and it is not “spend safety off.”**
14. **Unknown-spend approval bypasses unknown-total blocking; it does not bypass a known request that exceeds the remaining budget.**
15. **Telemetry is never disabled to make a job run.**
16. **Keep execution-specific unknown approval distinct from the new general Hub approval.**
17. **Do not implement the Pause/Kill redesign. Record the artifact-preserving strategy as a follow-up only.**
18. **Do not touch LocAI Source or cache receipts except to preserve them through regression. Owner live smoke already passed both.**
19. **Do not integrate Luna/Jev/Laya/Verdict, Seed Lab, About Me/About LocAI, TAI, or v6.9 work here.**
20. **Use production-path tests. A helper being green is not proof that the app is wired correctly.**
21. **If a current test protects the wrong product behavior, fix the test. Do not preserve a green lie.**
22. **Keep the final validation tail lean and truthful.**
23. **Once promotion passes, stop editing the tree.**
24. **Return the exact promoted package and fingerprint MATCH.**

The intended result is straightforward:

> **v6.7.5 should preserve the excellent v6.7.4 plumbing, finish the Projects/Roundtable navigation system cleanly, restore Interact's elegant prospective-chat behavior, and finally let the Hub perform serious longform work without an invisible 8K choke point or an execution-only Unknown-cost escape hatch — while recording every usable piece of spend and performance evidence for the future TAI governor.**
