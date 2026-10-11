# LocAI v6.7.9.1 — Corrective Reissue Closure Build Plan
## Finish the missed v6.7.9.1 product scope without creating another megabuild

**Date:** 2026-10-06  
**Target release:** `6.7.9.1` corrective reissue — **no version bump**  
**Starting archive:** `LocAI-studio_v6.7.9.1.zip`  
**Starting archive SHA-256:** `7cb14f12c03a1f2934f9d37db4ab7b45593ec7f984188b8585f89203dc07da1a`  
**Starting package version:** `6.7.9.1`  
**Starting archive root:** `LocAI-studio_v6.7.9.1/`  
**Builder paid/live provider testing:** forbidden  
**Owner browser/visual smoke:** deferred to owner  
**Release posture:** corrective reissue of the current v6.7.9.1 candidate; preserve valid megabuild work

---

# 0. PURPOSE

The existing v6.7.9.1 candidate contains substantial valid Hub reliability, economics, Runtime II, acceptance-contract, verification, recovery and qualification work.

It also shipped with:

1. two source-level release-contract defects;
2. several v6.7.9.1 visual/product requirements that were only partially implemented or only structurally certified;
3. a qualification loophole that overstates visual completion;
4. stale/contradictory release-state documentation.

This reissue is deliberately **not** another broad architecture build.

Its job is to:

> **finish the v6.7.9.1 release that already exists, repair the source-confirmed contract defects, and make the owner-visible product match the v6.7.9.1 requirements that were already paid for.**

The separate Conversational Presentation / Receipt Parity corrective is **not part of this reissue**, except for the DeepSeek economic path because that defect directly violates the v6.7.9.1 canonical Hub economics contract.

---

# 1. HARD SCOPE RULES

## 1.1 Preserve the megabuild

Start from the exact supplied v6.7.9.1 candidate.

Do **not** restart from v6.7.9.

Preserve working implementation for:

- canonical durable Hub budget state;
- settled / reserved / unresolved economic separation;
- atomic admission and lease fencing;
- Stop behavior;
- bounded retry/recovery;
- runtime identity reuse;
- Acceptance Contracts;
- source-blind verification;
- repair/reverify behavior;
- managed setup journaling;
- checkpoint/file recovery;
- network-edge deterministic provider replay;
- final artifact identity/provenance;
- Alibaba canonical discovery path;
- billing snapshot storage;
- existing Full Release Bench and claim infrastructure.

Do not rewrite working architecture to make the corrective easier.

## 1.2 Reuse the qualification apparatus

The v6.7.9.1 megabuild already created the expensive qualification infrastructure.

**Use it. Do not rebuild it.**

Specifically:

- do not create another Bench;
- do not create another claim parser;
- do not create a second economic broker;
- do not create a second capability registry;
- do not recreate Runtime II test harnesses;
- do not duplicate the provider network-edge replay system;
- do not author another giant release-contract universe;
- do not repeat already-green baseline/economic/recovery tests unless the changed production seam requires it.

Prefer:

1. extending an existing targeted suite;
2. strengthening an existing assertion;
3. adding one focused regression to the nearest permanent suite.

Only add a new permanent suite when no existing suite logically owns the defect.

## 1.3 Existing 59-claim contract remains the parent authority

The amended v6.7.9.1 contract remains in force.

This corrective plan is a **delta closure plan**.

Where an existing claim already represents the requirement, strengthen the evidence for that claim rather than inventing a replacement claim.

Add a new corrective claim only when the defect has no honest existing claim.

## 1.4 No visual claim inflation

Source/component/mounted tests may prove:

- control reachability;
- DOM composition;
- shared primitive usage;
- CSS/token usage;
- absence of legacy wrappers/materials;
- state transitions;
- size/view changes;
- content hierarchy;
- default collapsed/expanded state.

They do **not** prove subjective visual acceptance.

Final handoff must distinguish:

```text
Deterministic implementation evidence: PASS/FAIL
Owner visual acceptance: PENDING/PASS/FAIL
```

Do not label owner-pending glass quality, readability, spacing or visual parity as fully proven merely because a wrapper/class exists.

---

# 2. P0 — DEEPSEEK MUST USE THE CANONICAL HUB ECONOMIC AUTHORITY

## 2.1 Confirmed candidate defect

The current v6.7.9.1 candidate still contains a direct DeepSeek path in:

```text
src/utils/senders.ts
makeDeepSeekSender()
```

Each DeepSeek provider round uses:

```text
fetchWithGatewayRetry(() => fetch(...))
```

and manually totals usage/cost.

The sender does not route each billable provider request through the same canonical inference-broker admission / reservation / reconciliation path used by the hardened v6.7.9.1 Hub economics.

`runHubWorkerTurn()` already supplies durable Hub budget references and request provenance into the shared speaker trace. The DeepSeek sender currently ignores that authority.

This creates a release-contract hole: a DeepSeek Hub turn can report legacy spend after the fact without creating the same durable pre-dispatch reservation/request identity used for canonical scheduler headroom.

## 2.2 Required correction

DeepSeek may retain its provider-specific Responses serializer, stateless continuation loop and tool semantics.

It may **not** retain a provider-specific economic side door.

Every billable DeepSeek request must enter the existing canonical broker path with:

- job budget reference;
- role/seat budget reference where applicable;
- job ID;
- task ID;
- attempt ID;
- execution role ID;
- execution epoch/lease;
- exact provider/model;
- request identity;
- reservation before dispatch;
- dispatched marker;
- success reconciliation or unresolved exposure;
- `UsageReceipt` / canonical economic receipt;
- idempotent late/duplicate reconciliation.

The terminal forced-answer request at the tool ceiling is also a real provider request and must use the same authority.

## 2.3 Do not flatten the protocol

Do not “solve” this by forcing DeepSeek through an incompatible generic wire protocol.

The desired architecture is:

```text
DeepSeek-specific serializer / continuation loop
→ canonical inference admission + economic request identity
→ DeepSeek network request
→ DeepSeek parser
→ canonical reconciliation / receipt
```

Provider protocol may differ.

Economic authority may not.

## 2.4 Regression

Extend the existing provider-wire / network-edge apparatus.

At minimum prove a Hub-scoped DeepSeek turn with deterministic external transport:

1. creates a canonical reservation before the first billable request;
2. uses the durable Hub budget identity;
3. records the DeepSeek request/attempt identity;
4. reconciles known usage through the canonical broker;
5. returns a structured receipt;
6. visible and scheduler known headroom agree afterward;
7. duplicate receipt/replay does not double-settle;
8. a 502/timeout creates explicit unresolved exposure according to existing Unknown-spend policy;
9. the terminal tool-ceiling provider call also receives its own canonical economic lifecycle;
10. the call cannot increment legacy spend without a corresponding durable economic record.

Map this evidence to the existing v6.7.9.1 claims for:

```text
hub.budget.single_durable_authority
hub.budget.no_hidden_wallet
hub.budget.failed_request_reconciliation
hub.budget.idempotent_late_reconciliation
runtime.provider.production_broker_and_receipt
```

Do not create a second DeepSeek-only accounting claim system.

---

# 3. P0 — REMOVE POST-APPROVAL AUTHORITY EXPANSION

## 3.1 Confirmed candidate defect

The current candidate exposes:

```text
Add approved fallback worker
```

through `HubBuildCrew`, backed by:

```text
addApprovedFallbackWorker(...)
```

in `src/utils/hub.ts`.

That function appends a new seat after approval and rewrites the approved crew / authority envelope / fingerprints.

The current test suite even certifies this behavior.

That contradicts the frozen owner amendment:

> fallback recovery may select among already-approved eligible seats; it must not grant or append a new execution seat after approval.

## 3.2 Required behavior

During a running or interrupted approved job:

- automatic recovery may choose an already-approved eligible seat;
- the owner may manually choose among already-approved eligible seats;
- the owner may Stop;
- the owner may return/revise the plan.

If a genuinely new worker/model/seat is required:

```text
return to plan
→ revise crew / authority envelope
→ owner re-approves
→ resume under the new approved envelope
```

No button may silently mutate an already-approved authority envelope while presenting the action as ordinary recovery.

## 3.3 UI correction

Remove or replace the post-approval:

```text
Add approved fallback worker
```

flow.

If the current interrupted-state UI needs an action, use an honest action such as:

```text
Revise crew
```

which returns to the existing plan/reapproval lifecycle.

Keep:

```text
Resume with…
```

only for already-approved eligible seats.

## 3.4 Regression

Update the existing composed-recovery test.

Required assertions:

- new unapproved seat cannot be appended to an approved running/interrupted job;
- existing approved compatible fallback remains selectable;
- revise-crew action returns to plan;
- crew/authority fingerprint changes only after the normal reapproval lifecycle;
- old tasks, receipts, artifacts and economic evidence remain preserved;
- automatic failover still never grants new authority.

If no existing claim cleanly covers this invariant, add one narrowly scoped corrective claim:

```text
hub.recovery.no_post_approval_authority_expansion
```

---

# 4. P0 — HUB SPEND DETAILS MUST BE THE SPECIFIED SIBLING ACTION

## 4.1 Confirmed candidate miss

The v6.7.9.1 requirement was:

```text
[3 tasks · est ≈ $X · Final artifact] [Spend details]
```

as sibling controls.

The current implementation still places `HubSpendStatus` / Spend Details inside the approval `ContextChip` body in `HubWorkspace.tsx`.

That means the control is reachable only inside the plan-summary composition rather than existing as the intended peer action.

## 4.2 Required composition

In the approval/plan summary area:

```text
[task/estimate/review summary] [Spend details]
```

must be siblings.

Requirements:

- Spend Details is visible without opening the plan-summary chip;
- clicking Spend Details does not toggle/close the plan summary;
- clicking the plan summary does not implicitly open Spend Details;
- both controls use existing LocAI compact action/chip grammar;
- Spend Details opens the existing canonical economic breakdown;
- no duplicated spend authority is introduced.

## 4.3 Regression

Strengthen the existing `hub.ui.spend_details_reachable` mount.

Assert DOM/component ancestry:

- summary and Spend Details share the intended parent action row;
- neither is a descendant of the other;
- each click produces only its own state transition.

---

# 5. P1 — ALIBABA CATALOG / MODEL-PULL PRESENTATION

## 5.1 What already works

Preserve the current production flow:

```text
Inspect catalog
→ regional Tokyo request
→ normalize catalog
→ recordRawCatalog('alibaba', ...)
→ discovery reconciliation
→ New Models state
```

Do not rewrite discovery.

## 5.2 Owner-smoke failure

The owner reports that the Alibaba Account model-pull display is still not resolved as a production-facing feature.

The current page exposes useful data, but the model-pull result remains visually entangled with profile setup/raw catalog diagnostics rather than presenting a clear primary product result.

## 5.3 Required presentation

After `Inspect catalog` completes, the primary result must be a compact designed status surface consistent with the Alibaba Account standard.

It should clearly present:

```text
Catalog inspected
20 models received
9 supported
14 known
6 new IDs
Inspected <timestamp>
[Open New Models · 6]
```

Use actual counts; the example above is illustrative.

Rules:

- raw provider JSON remains secondary diagnostics;
- raw response is collapsed by default;
- raw JSON must not be the dominant “success” presentation;
- discovery does not imply qualification/support;
- validation/status wording remains truthful;
- profile edit controls remain separate from catalog-result presentation;
- model-pull result should visually read as an Account capability/status result, not a developer console dump.

## 5.4 Regression

Extend the existing Alibaba mounted production-click test.

Assert:

- summary is created from the real inspect action;
- counts reflect canonical discovery state;
- New Models action appears only when new IDs exist;
- raw response remains a secondary disclosure;
- raw response is not required to understand success;
- production click still reaches canonical discovery.

Owner visual acceptance remains pending.

---

# 6. P1 — PROVIDER ACCOUNT VISUAL PARITY MUST BE REAL, NOT WRAPPER PARITY

## 6.1 Owner-smoke result

The non-Alibaba Account pages are improved, but still do not visually match the Alibaba reference closely enough.

The previous qualification over-weighted shared wrapper/section existence.

## 6.2 Reference standard

Alibaba remains the visual/compositional reference for:

- typography scale;
- section headings;
- information density;
- pane hierarchy;
- glass/surface treatment;
- internal spacing;
- metadata presentation;
- model-row presentation;
- diagnostics presentation;
- action placement.

Provider-specific facts and accent identity remain provider-specific.

## 6.3 Required correction

Audit the actual interiors for:

```text
xAI
OpenAI
Gemini
Anthropic
Kimi
DeepSeek
Z.ai
Alibaba
```

where the provider owns an Account page.

Converge them on the shared chassis **inside** the page, not just at the ancestor wrapper.

Remove remaining obvious legacy divergences such as:

- unrelated card materials;
- mismatched section padding;
- inconsistent heading sizes;
- arbitrary full-width bands where Alibaba uses composed panes;
- provider model rows that do not follow the reference density/hierarchy;
- diagnostics surfaces that look like raw legacy forms rather than the Account system.

Do not erase provider-specific information.

## 6.4 Qualification

Existing mounted Account tests may prove internal shared composition.

Strengthen them to inspect the actual section primitives and absence of known legacy interior classes.

Final report must say:

```text
Account chassis deterministic parity: PASS
Owner visual parity: PENDING
```

until owner smoke.

Do not output `visual parity PROVEN` as a substitute for owner acceptance.

---

# 7. P1 — GLOBAL LEDGER → SPEND CORRECTIVE MUST ACTUALLY LAND

The owner reports that none of the requested v6.7.9.1 Spend corrections were meaningfully resolved.

Reopen the original v6.7.9.1 Spend scope; do not treat the prior structural qualification as closure.

## 7.1 Provider reconciliation

Keep the existing separate truths:

```text
Provider actual
LocAI estimated
LocAI settled / derived
Delta vs provider
Known recorded subtotal
Unresolved exposure
```

Requirements:

- `Not recorded` remains distinct from zero;
- concise explanatory copy remains;
- controls use the LocAI visual grammar rather than reading like an unstyled diagnostic form;
- hierarchy must make the comparison understandable at a glance;
- reconciliation must not rewrite request receipts.

## 7.2 Request Trace

Request Trace must be visually and structurally separated from Provider Reconciliation.

Place it in a deliberate diagnostics/evidence disclosure or subsection.

Do not let raw request evidence visually read as part of the financial summary.

## 7.3 Spend by day

The chart must be understandable without guesswork.

Require:

- visible day/date identifiers;
- visible provider/series identity where applicable;
- useful tooltip/legend identity;
- enough vertical presence to read the series;
- no unlabeled micro-bars as the primary presentation.

## 7.4 Lower analytics

The remaining Spend analytics must use readable LocAI typography and hierarchy.

In particular:

- long Lessons/Savings text may not become a tiny wall of prose;
- tables need readable row height and column hierarchy;
- empty/zero states must be deliberate;
- evidence-heavy text belongs in expandable detail when appropriate.

## 7.5 Regression

Strengthen the existing Global Ledger Spend mount to assert:

- reconciliation labels and missing-value semantics;
- Request Trace belongs to a separate evidence region;
- Spend-by-Day has date/series identifiers;
- relevant disclosures/actions are reachable;
- no economic store or receipt mutation occurs from presentation changes.

Owner visual acceptance remains pending.

---

# 8. P1 — GLOBAL LEDGER → LEADERBOARD: FUNCTIONAL CONTROLS + READABLE TABLE

## 8.1 Owner-smoke result

Current state:

- Expand evidence workspace works;
- Return works;
- View / Size controls do not produce the expected useful behavior;
- the table is still not materially larger/readable enough.

Treat prior `PROVEN` status as insufficient.

## 8.2 View control

Every offered View selection must produce an observable real consequence.

Changing View must update the appropriate chart mapping / labels / evidence presentation defined by the existing implementation.

Do not leave a decorative dropdown whose value changes without changing the visualization.

Regression must select each supported View and assert the corresponding production state/labels/data transform change.

## 8.3 Size control

Every offered Size selection must affect the actual leaderboard workspace.

At minimum:

- Compact;
- Standard;
- any existing larger mode

must change the intended chart/table working dimensions.

The chosen size must persist as the selected state.

Expand → Return must restore the exact previously selected size.

## 8.4 Table

Make the table a genuine working surface.

Requirements:

- materially more usable vertical area;
- readable type;
- normal header;
- sane row height;
- aligned numeric columns;
- horizontal scrolling where needed;
- model/provider identity easy to scan;
- no solution based on shrinking text;
- Standard should show a useful comparison set;
- selected/expanded chart state must not starve the table into a decorative strip.

## 8.5 Keep one evidence authority

Do not change leaderboard ranking/scoring authority.

3D chart and table continue to consume the same filtered row set.

## 8.6 Regression

Strengthen the existing Leaderboard test to prove behavior, not merely class names:

```text
select View A → production visualization state A
select View B → production visualization state B
select Compact → compact dimensions
select Standard → standard dimensions
Compact → Expand → Return → Compact
Standard → Expand → Return → Standard
chart rows === table rows
```

Do not certify `controls_compact` merely from DOM presence.

Owner visual readability remains pending.

---

# 9. P1 — SQUAD → CAPABILITIES: KEEP THE NAV FIX, REDESIGN THE SUBSPACE

## 9.1 What works

Preserve the successful navigation correction:

```text
Models & Roles
Presets & Repository
Capabilities
```

are now mutually exclusive Squad subspaces.

Do not regress that.

## 9.2 Owner-smoke failure

The current Capability subspace is visually unacceptable and reads like a raw diagnostics/data surface rather than a LocAI product page.

## 9.3 Required composition

Continue using the existing Capability Registry/query authority.

Do not create another registry.

Use a designed Capability Lens with:

### Header

- concise heading;
- one-sentence purpose;
- no giant empty slab.

### Compact filter toolbar

Existing filters may remain, but use coherent LocAI compact-control spacing and grouping.

### Results region

Use a deliberate master/detail or comparable dense composition:

```text
model/result list
→ selected exact-model capability sheet
```

The selected model sheet should clearly separate:

```text
Provider capability facts
LocAI adapter support
True / False / Unknown
Pricing authority
Execution/tool eligibility
Exact limitations
```

### Visual system

Use:

- existing glass/surface hierarchy;
- readable typography;
- consistent spacing;
- clear selected-row state;
- bounded widths;
- intentional information grouping;
- right-side detail composition where useful.

Avoid:

- huge unstructured white/transparent areas;
- raw full-width key/value sprawl;
- diagnostic dump aesthetics;
- tiny inline prose used as the primary hierarchy.

## 9.4 Regression

Keep the existing navigation regression.

Add/strengthen structural assertions for:

- compact filter region;
- result list region;
- selected-model detail region;
- separate provider fact vs LocAI support sections;
- True/False/Unknown representation;
- existing registry as the only data authority.

Owner visual acceptance remains pending.

---

# 10. P1 — BUILD_STATE AND RELEASE-QUALIFICATION TRUTH

## 10.1 Confirmed candidate defect

The packaged `BUILD_STATE.md` begins as a v6.7.9.1 release candidate, but later contains stale statements such as:

- production remains v6.7.9;
- promotion/package remain unearned;
- obsolete CURRENT NEXT instructions.

The existing `release.build_state_truth` test validates only:

```ts
text.split('\n## ')[0]
```

which means contradictory later content is ignored.

That is proxy qualification.

## 10.2 Required documentation cleanup

At final package time, `BUILD_STATE.md` must have one coherent current state.

Historical checkpoint material may remain only when clearly marked historical and unable to be mistaken for current instructions.

Current section must state:

- version;
- exact corrective baseline;
- final checkpoint;
- current qualification result;
- owner visual/live checks still pending;
- next owner action;
- no obsolete builder NEXT action.

## 10.3 Required test correction

`release.build_state_truth` must inspect the relevant whole-document current-state semantics.

At minimum it must fail if current-looking text anywhere in the document claims:

```text
production remains 6.7.9
promotion/package unearned
CURRENT NEXT: builder implementation work
```

after the final 6.7.9.1 package is supposedly promoted.

Do not “fix” this by deleting all history.

Differentiate current vs historical sections explicitly.

---

# 11. P1 — QUALIFICATION REPORTING MUST NOT OVERSTATE VISUAL COMPLETION

The current candidate can emit `PROVEN` for requirements such as Account visual parity or compact/readable Leaderboard controls based largely on structural mounted evidence.

Correct this reporting behavior without rebuilding Bench.

## 11.1 Required rule

For owner-visual requirements, generated qualification/handoff language must distinguish:

```text
Deterministic structural/behavioral requirement: PASS
Owner visual acceptance: PENDING
```

Examples:

```text
Account internal chassis: PASS
Account owner visual parity: PENDING

Leaderboard control behavior: PASS
Leaderboard owner readability/visual density: PENDING

Capabilities structural composition: PASS
Capabilities owner visual acceptance: PENDING
```

## 11.2 Do not weaken deterministic gates

Controls still must work.

Required DOM structure still must exist.

The change is to stop pretending that those facts prove subjective appearance.

No new evidence framework is required if the current report can express the distinction through its existing owner-pending section.

---

# 12. CORRECTIVE QUALIFICATION MATRIX

Reuse existing suites.

Do not recreate the 59-claim megabuild.

| Corrective | Preferred existing evidence home | Required new proof |
|---|---|---|
| DeepSeek canonical economics | provider-wire / runtime network-edge / Hub economics | DeepSeek Hub request traverses canonical broker/receipt authority |
| No post-approval crew expansion | composed recovery | new seat rejected; revise/reapprove required; approved fallback still works |
| Spend Details sibling | mounted Hub / spend truth | true sibling ancestry + independent click behavior |
| Alibaba catalog presentation | mounted product truth | real inspect action → useful summary; raw JSON secondary |
| Account parity | mounted Accounts | actual internal primitives / legacy interior removal |
| Ledger Spend | mounted product truth | labels, evidence separation, chart identity, reachable controls |
| Leaderboard | mounted product truth | View and Size actions produce observable behavior; size restore exact |
| Capabilities | mounted product truth | true subspace + designed structural regions using same registry |
| BUILD_STATE truth | bench integrity | whole current-state document contradiction detection |
| Visual reporting honesty | qualification/report generation | deterministic PASS and owner visual PENDING remain distinct |

If an existing suite can own the assertion, extend it.

Do not create one new file per row by default.

---

# 13. IMPLEMENTATION ORDER

Work in this order to reduce blast radius.

## Phase 1 — release blockers

1. DeepSeek canonical economics.
2. Remove post-approval authority expansion.
3. Fix/extend the exact targeted regressions.
4. Typecheck targeted changes.

Checkpoint.

## Phase 2 — Hub product miss

5. Move Spend Details into the required sibling composition.
6. Strengthen mounted reachability/composition test.

Checkpoint.

## Phase 3 — owner-visible v6.7.9.1 visual/product misses

7. Alibaba catalog/model-pull presentation.
8. Provider Account internal visual convergence.
9. Global Ledger → Spend.
10. Global Ledger → Leaderboard.
11. Squad → Capabilities.

Use the existing LocAI design system and UI/UX skill as living guidance.

Do not redesign unrelated surfaces.

Checkpoint.

## Phase 4 — qualification truth

12. Clean BUILD_STATE current/historical semantics.
13. Fix whole-document release-state test.
14. Correct qualification/handoff language so structural evidence does not masquerade as owner visual acceptance.

Checkpoint.

## Phase 5 — final qualification

After targeted tests are green:

1. `npx tsc -b --pretty false`
2. one final `npm test`
3. `npm run build`
4. one canonical Full Release Bench using the existing v6.7.9.1 claim infrastructure with promotion
5. package the exact promoted tree
6. independently verify packaged normalized fingerprint equals promoted fingerprint

Do not run repeated broad suites after every CSS/local correction.

---

# 14. EXPLICITLY OUT OF SCOPE — SAVE FOR v6.7.9.2

Do **not** pull the broader Conversational Presentation / Receipt Parity corrective into this reissue.

The following are deferred to the planned v6.7.9.2 build:

- Markdown-safe `InterleavedTurn` / CP-01;
- Roundtable shared `ToolDisclosure` / CP-02;
- Roundtable durable per-turn work-log / CP-03;
- Projects `onToolEvent` plumbing / CP-04;
- Roundtable participation math / CP-05;
- shared conversational failure/skip grammar / CP-06 and CP-10;
- Projects legacy raw tool dump containment / CP-08;
- evidence-preserving conversation export / CP-09;
- shared tool-output preview bounds / CP-11;
- Conversation Presentation Parity permanent provider × surface matrix / CP-12;
- current-run deliverable truth / CP-13;
- cross-surface receipt composition convergence / CP-15;
- Roundtable Home/Overview visual parity with Projects Home/Overview.

**Exception:** DeepSeek CP-07 is in this reissue because it violates the v6.7.9.1 canonical Hub economics contract.

Do not redesign Roundtable/Projects presentation while touching DeepSeek economics.

---

# 15. OWNER VISUAL SMOKE AFTER REISSUE

The builder does not perform the owner's browser smoke.

After packaging, owner verifies:

## Accounts

- Alibaba catalog result reads as a product status/result, not raw diagnostics.
- xAI/OpenAI/Gemini/Anthropic/Kimi/etc. interiors materially resemble the Alibaba Account reference.
- typography, panes, metadata and model rows feel like one system.

## Global Ledger → Spend

- reconciliation hierarchy is understandable;
- Request Trace is separate diagnostics/evidence;
- Spend-by-Day is identified/readable;
- lower analytics are readable and composed.

## Global Ledger → Leaderboard

- View control actually changes the intended view;
- Size control actually changes working size;
- Expand/Return restores the selected size;
- table is materially larger/readable.

## Squad → Capabilities

- navigation remains correct;
- page visually reads like a LocAI product subspace, not a diagnostics dump;
- model list + selected detail hierarchy is immediately understandable.

## Hub

- Spend Details is visible as a sibling action beside the plan/economic summary.
- it opens independently.
- no post-approval “Add approved fallback worker” authority expansion exists.

If any owner visual item fails, report the exact visual miss without pretending the deterministic suite proves otherwise.

---

# 16. DEFINITION OF DONE

The v6.7.9.1 corrective reissue is done only when:

> DeepSeek Hub inference uses the same canonical admission/reservation/reconciliation authority as other brokered remote providers.

> DeepSeek cannot update Hub spend while bypassing the durable economic request ledger.

> A new recovery seat cannot be appended after approval without returning through plan/reapproval.

> Already-approved eligible fallback seats still recover normally.

> Spend Details is a true sibling action beside the plan/economic summary.

> Alibaba catalog inspection presents a useful model-pull summary with raw provider output secondary.

> Provider Account interiors use the Alibaba-quality composition rather than merely sharing an outer wrapper.

> Global Ledger → Spend implements the previously required reconciliation, diagnostics composition and readable identified chart treatment.

> Leaderboard View and Size controls actually work.

> Leaderboard Expand/Return restores the exact selected size.

> Leaderboard table is materially larger/readable.

> Squad → Capabilities preserves its fixed navigation and uses a designed LocAI Capability Lens composition.

> BUILD_STATE has one truthful current release state.

> `release.build_state_truth` cannot pass by inspecting only the first section while ignoring contradictory current text.

> Qualification reporting distinguishes deterministic structural PASS from owner visual PENDING.

> Existing v6.7.9.1 economic/recovery/Runtime II/acceptance behavior does not regress.

> Typecheck passes.

> Final test suite passes.

> Production build passes.

> One canonical promoting Full Release Bench passes.

> Promoted normalized fingerprint equals packaged normalized fingerprint.

> Owner visual/live smoke remains explicitly pending.

---

# 17. HANDOFF REPORT

Return:

1. final archive;
2. final git/checkpoint SHA;
3. starting archive SHA verification;
4. package version;
5. concise changed-file list grouped by corrective;
6. DeepSeek canonical-economic regression result;
7. recovery-authority regression result;
8. Spend Details sibling regression result;
9. Alibaba / Accounts / Ledger / Leaderboard / Capabilities deterministic results;
10. BUILD_STATE whole-document truth result;
11. typecheck result;
12. final test suite/file counts;
13. build result;
14. promoting Bench run ID;
15. promoted normalized file count + fingerprint;
16. packaged normalized file count + fingerprint;
17. explicit fingerprint MATCH;
18. owner visual-smoke checklist still pending;
19. explicit statement that v6.7.9.2 conversational parity scope was **not** pulled into this reissue.

Do not describe the reissue as visually accepted until the owner says so.

Do not describe DeepSeek economics as canonical until the provider-specific direct-fetch path has been proven to traverse the existing broker/receipt authority.

Do not add another architecture layer to close defects that already have an authority and a test harness.

**Primary completion criterion: finish the existing v6.7.9.1 contract surgically, using the qualification infrastructure already built, without starting another megabuild.**
