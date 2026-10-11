# LocAI v6.6.6.7 — Self-Heal Readiness, Decisioning Honesty, Roundtable Parity & Ledger UX Build Plan

**Target version:** `v6.6.6.7`  
**Baseline:** current owner-smoked `v6.6.6.6` tree  
**Build type:** true version update, not a corrective same-version reissue  
**Primary goal:** close the real defects exposed by the v6.6.6.6 visual/Self-Heal smokes, harden Hub decisioning/planning truth, close the parked Roundtable honesty seams, and replace the failed Global Ledger visual/data surfaces with coherent production UX.

---

## 0. Executive summary

v6.6.6.6 established a stronger Hub/Bench substrate, but owner acceptance exposed a cluster of real product seams before Self-Heal could graduate.

The most important failure was the seven-ticket Self-Heal attempt itself:

- the correct contained LocAI repository was staged;
- the owner selected a cost-bounded crew and a `$3` job ceiling;
- Hub paid the Grok 4.7 Lead for a substantial planning response;
- the response contained no usable plan JSON;
- deterministic recovery could not recover a valid plan;
- Hub preserved the paid text/cost and stopped rather than silently buying another turn;
- no crew work launched.

Source audit then confirmed that several things that looked like “the model made a bad choice” are actually LocAI harness problems:

1. **Hub preset crew seeding is positional, not evidence-backed.** Except for a Grok special case, `defaultTextModel()` falls back to `catalog[0]`, so catalog order can silently select premium models such as GPT-6 Astra and Claude Opus 5.5.
2. **Decisioning cost sensitivity is too weak.** Published output-price scoring clamps so that materially different expensive models can receive the same price contribution.
3. **Hub planning structured output is prompt-only.** `HUB_TRANSPORT_STRUCTURED_FIELDS` is currently empty, so even routes/models that can support structured output cannot enforce the plan schema at transport level.
4. **Roundtable note ownership has a concrete key mismatch.** Session-scoped notes are read with `noteScopeKey`, while edit/collapse/dismiss actions write to `scopeKey`.
5. **Roundtable pricing/tool honesty bypasses newer canonical authorities.**
6. **DeepSeek control/tool markup can leak as ordinary transcript text because provider-wire normalization is incomplete.**
7. **Global Ledger’s Leaderboard and Published Pricing surfaces technically expose data but fail the product/visual contract.**
8. **Work Queue still has lifecycle/schema/editing inconsistencies that undermine its role as the intake spine for Self-Heal.**

The build must fix the causes, not merely hide the symptoms.

---

# 1. Non-negotiable build rules

## 1.1 Source truth hierarchy

Prefer:

**current runtime/current source → current exact provider/model contract → deterministic production-path tests → this build plan/current docs → recollection**

If this plan contradicts current implementation reality, flag the contradiction and preserve the stronger source truth. Do not silently substitute a different architecture.

## 1.2 Preserve existing authorities

Do not create parallel authorities for concepts that already have one.

Preserve and converge on:

- one exact pricing authority;
- one lifecycle/model-discovery truth;
- one benchmark contract;
- one Work Queue ticket authority;
- one artifact/revision authority;
- one repository/source authority;
- one capability/tool-execution truth per exact model/provider path.

## 1.3 Cloud / isolation / privacy

- Work only in the isolated/cloud build environment.
- Do **not** automate or inspect the owner’s local browser, cache, archive, or desktop.
- Do not run local visual smokes on the owner’s Mac.
- Do not start development servers merely to inspect UI visually.

## 1.4 Cost discipline

Builder qualification is `$0` only:

- deterministic fixtures/canaries;
- permanent Test Bench suites;
- typecheck;
- production build;
- request-shape/contract tests;
- source/static tests only where the claim is actually source-static.

Do not spend money on broad live provider qualification.

The owner performs real browser/provider smokes after delivery.

## 1.5 Permanent Test Bench

- Add regressions to permanent suites.
- Do **not** create a `v6.6.6.7` executable test tree.
- Blocking suites must not become empty.
- Behavioral claims cannot be satisfied by source grep/static text inspection.
- Do not remove or skip regressions merely to restore green.
- `$0` model-output fixtures must still exercise the real Hub/router/run/file/verifier/review machinery where the claim is behavioral.

## 1.6 Build safety

- Preserve resumability and a stable working tree.
- Reuse valid existing code.
- Avoid opportunistic refactors.
- Do not rewrite proven provider transports unless required by an item below.
- Keep repository mutations contained.
- Original owner source remains untouched by Hub/Self-Heal workflows.

---

# 2. Owner Request Ledger

Every item below is **Implement** unless a genuine source-level blocker is found. Do not silently defer.

| ID | Item | Status |
|---|---|---|
| SH-01 | New Models popover rows overflow container | Implement |
| SH-02 | Resolved Work Queue ticket remains in active preview state | Implement |
| SH-03 | Resolved bugs double-count in Bugs + Resolved pills | Implement |
| SH-04 | Squad local nav is not in sticky local header | Implement |
| SH-05 | Global Ledger local nav is not in sticky local header | Implement |
| SH-06 | Work Queue ticket cannot be edited after creation | Implement |
| SH-07 | Canonical Work Queue ticket schema diverges from Hub repair-prep schema | Implement |
| MD-01 | Supported/known roster models still surface as New | Implement |
| RV-01 | Return to Plan has no meaningful lifecycle action | Implement |
| DEC-01 | Hub crew seeding uses catalog-order defaults instead of deliberate/evidence-aware defaults | Implement |
| DEC-02 | Decisioning cost sensitivity is too weak | Implement |
| PLAN-01 | Hub planning lacks provider-native structured-output enforcement | Implement |
| PLAN-02 | Harden deterministic recovery without silently buying retries or laundering prose into “the Lead’s plan” | Implement |
| REPO-01 | Repository selector display does not reflect staged selection | Implement |
| REPO-02 | Code-job repository qualification UI is overly raw/developer-facing | Implement |
| REPO-03 | `Source policy: none` is misleading when a contained repository is staged | Implement |
| LED-01 | Leaderboard visualization fails interaction/visual contract | Implement |
| LED-02 | Published Pricing table is not consistently consuming canonical exact-model pricing | Implement |
| LED-03 | Published Pricing visual/interaction design is inadequate | Implement |
| RT-01 | Roundtable model-created notes use mismatched read/write scope keys | Implement |
| RT-02 | Roundtable model-created notes lack durable provenance/user ownership semantics | Implement |
| RT-03 | Roundtable does not show canonical exact-model published pricing | Implement |
| RT-04 | Roundtable spend-ceiling blocks are not explainable/auditable | Implement |
| RT-05 | Roundtable Web/tool capability can be advertised from an optimistic registry despite exact capability being Unknown | Implement |
| RT-06 | Roundtable can treat model claims/simulated code as tool use without execution proof | Implement |
| RT-07 | DeepSeek DSML/custom-tool/control markup can leak into transcript | Implement |

---

# 3. Workstream A — Close the original seven Self-Heal tickets

These seven defects were deliberately selected as the first real Self-Heal graduation bundle. The attempt did not reach execution because planning failed. v6.6.6.7 must fix them in source and preserve them as a future end-to-end Self-Heal acceptance bundle.

---

## SH-01 — New Models popover rows overflow the container

### Problem

Long model IDs, badges, metadata, and action controls can extend far outside the New Models popover/glass boundary.

### Required behavior

- Every discovered-model row remains within the popover boundary.
- Long exact IDs truncate or wrap intentionally without growing the popover beyond its design width.
- Badges/actions must not force horizontal overflow.
- Popover remains usable in both light/dark themes and normal desktop viewport widths.
- The fix must not hide required actions or lifecycle metadata.

### Acceptance

- Regression fixture renders representative long model IDs and multiple badges/actions.
- No horizontal overflow from the model-row content region.
- `Dismiss` and `Learn & Integrate` remain reachable.
- Layout remains stable for image/video/audio/realtime discovery metadata.

---

## SH-02 — Resolved Work Queue ticket remains selected as an active preview

### Problem

Resolving a ticket can leave the ticket selected in the right-side active-work preview, making a resolved item look like it still requires routing/action.

### Required behavior

Resolution must reconcile:

- canonical ticket status;
- current selection;
- preview mode;
- available actions.

A resolved ticket may remain inspectable as **resolved history**, but must not retain active-routing semantics.

### Acceptance

- Resolve selected ticket.
- Active preview/action state clears or switches immediately to a clearly resolved/history presentation.
- No `Repair`, `Route`, or other active-only affordance remains solely because the old selection persisted.
- Reopening a resolved ticket intentionally restores active semantics.

---

## SH-03 — Resolved bug tickets are double-counted in filter pills

### Problem

Resolved bug tickets can count under both `Bugs` and `Resolved`, producing misleading work-state counts.

### Contract

For the current Work Queue UX:

- `Bugs`, `Features`, `Tasks`, etc. represent **open/actionable** items of that class.
- `Resolved` owns resolved items.
- `All` may include all states.

If the product later wants an all-state type count, create an explicitly named control; do not silently overload the current pills.

### Acceptance

- Resolve an open bug.
- `Bugs` count decrements.
- `Resolved` count increments.
- No ticket is double-counted as both open type work and resolved work.
- Reopen reverses counts deterministically.

---

## SH-04 — Hub → Squad local nav must live in the sticky local header

Move/anchor:

- `Models & Roles`
- `Presets & Repository`

into the pinned local-header region for Squad.

### Acceptance

- Controls remain visible while repository content and role cards scroll.
- No duplicated second nav row remains in normal page content.
- Sticky layout respects the existing global header/sidebar geometry.
- Light/dark/reduced-motion behavior remains intact.

---

## SH-05 — Hub → Global Ledger local nav must live in the sticky local header

Move/anchor:

- `Spend`
- `Lessons Learned`
- `Leaderboard`
- `Published Pricing`

into the same sticky local-header pattern.

### Acceptance

- Controls remain visible while Ledger views scroll.
- No duplicate local nav remains in the content body.
- Current section stays visibly selected.
- The implementation should reuse a common local-nav/header pattern with Squad where practical rather than duplicating divergent sticky logic.

---

## SH-06 — Work Queue tickets must be editable after creation

### Problem

A saved ticket cannot be normally edited until the final Repair-with-Hub prep surface, creating the absurd requirement that an owner begin a repair just to correct ticket content.

### Required behavior

Add a normal **Edit ticket** path from Work Queue.

Editable canonical fields should include, as applicable:

- title;
- description;
- reproduction;
- acceptance criteria;
- type;
- priority;
- tags;
- attachments/linked evidence;
- release metadata.

Editing content must not implicitly change:

- status;
- resolution;
- route history;
- diagnosis history;
- linked regression evidence.

### Acceptance

- Open existing ticket → Edit.
- Save changes.
- Canonical Work Queue ticket updates.
- History records the edit where the existing audit model supports it.
- Repair-with-Hub is not required to change ticket content.
- Resolved tickets remain historically stable unless deliberately reopened/edited under an explicit policy.

---

## SH-07 — Canonical Ticket vs Repair Brief schema divergence

### Problem

The Hub repair-prep surface exposes `Description`, `Reproduction`, and `Acceptance`, but those fields are not consistently exposed in normal ticket create/view/edit UI. This creates two competing representations of “the ticket.”

### Architecture

Use one canonical ticket object.

Recommended canonical ticket shape:

```text
Ticket
├── Title
├── Description
├── Reproduction
├── Acceptance criteria
├── Type / priority / tags
├── Source / diagnosis
├── Attachments
├── Status
├── Routing / release
├── Resolution evidence
└── History
```

Hub repair preparation creates a **Repair Brief**, not a second ticket:

```text
Repair Brief
├── Ticket snapshot(s)
├── Selected ticket bundle
├── Repository/source
├── Scope
├── Owner instructions / run-specific overrides
└── Target release
```

### Rules

- Ticket create/view/edit and Hub prep must agree on the canonical ticket field set.
- Hub prep pre-fills from saved ticket truth.
- Run-specific edits must be clearly labeled as overrides.
- Overrides must not silently mutate canonical ticket content.
- If the owner elects to save a Hub-prep edit back to the ticket, make that explicit.

### Acceptance

- `Description`, `Reproduction`, and `Acceptance` are available before Hub routing.
- Hub prep reflects saved values exactly.
- Launch receipt/job retains the exact ticket snapshot + explicit overrides used for that run.
- No hidden duplicate ticket representation becomes a competing authority.

---

# 4. Workstream B — Model discovery / New Models correctness

## MD-01 — Supported/known roster models still surface as New

### Problem

The current model sweep still exposes models that LocAI already knows/supports in the New Models workflow.

This is separate from the prior application-root recursion. Do not regress the idempotency/purity fixes that stopped the stack overflow.

### Contract

Maintain the separation:

**provider offers it → LocAI knows it → LocAI supports it → eligible for this surface**

Only genuinely new/relevant unqualified IDs should alert.

### Required reconciliation

Before a discovery becomes attention-grabbing:

- exact supported IDs reconcile out;
- known aliases remain aliases;
- deprecated/retired/tombstoned IDs remain lifecycle-known and do not resurrect as New;
- irrelevant internal/embedding/moderation IDs may be recorded but remain ignored/no-alert;
- generative image/video/audio/realtime models may still count as genuine discoveries even if not Hub crew candidates.

### Acceptance

- Raw provider catalog containing already-supported IDs produces no New alert for those IDs.
- Alias IDs remain aliases.
- Retired/tombstoned IDs remain retired.
- Genuinely new relevant ID becomes `New / Unqualified`.
- Repeated reads remain idempotent and do not save/re-notify recursively.
- New Models popover count equals the actual alertable discovery set.

---

# 5. Workstream C — Return-to-Plan lifecycle and owner review semantics

## RV-01 — `Return to plan` must perform a real lifecycle transition

### Current problem

The button currently does nothing useful/visible. The user cannot tell that the candidate/review was rejected while the telemetry, spend, revisions, and prior execution evidence remain preserved.

### Required semantics

`Return to plan` means:

**owner rejects the current review/candidate and requests another planning revision**

It does **not** mean “erase the prior run.”

On action:

1. Preserve prior:
   - spend;
   - model/provider telemetry;
   - files;
   - artifact revisions;
   - verifier results;
   - closing-review text;
   - timestamps;
   - worker/task history.
2. Write a durable lifecycle event, e.g.:
   - `Review rejected by owner · returned to Plan`
3. Set current live stage back to `Plan`.
4. Settle the old review request.
5. Preserve the prior plan/run as historical evidence.
6. New planning work creates a **new plan revision**, not a silent mutation of the plan that produced the rejected run.

### UI

Prefer a compact visible state such as:

**Changes requested**

with a banner/receipt:

> Returned to Plan  
> Previous run preserved · `$X.XX` spent · review rejected by owner

Timeline and job list must agree.

### Distinct owner action

Ending/abandoning a job is a separate action. Do not overload `Return to plan` as “close job.”

### Acceptance

- Button produces a real persisted lifecycle transition.
- Reload/resume preserves the transition.
- Historical telemetry remains queryable.
- Prior artifact revisions remain available.
- Current stage and actions become Plan-appropriate.
- Timeline/job row/build crew do not disagree.

---

# 6. Workstream D — Hub crew seeding and evidence-backed decisioning

## DEC-01 — Eliminate catalog-order crew defaults

### Confirmed RCA

Hub preset seeding currently uses `defaultTextModel(provider, catalog)`.

Except for the xAI/Grok special case, the fallback is effectively:

```ts
return catalog[0]?.id ?? '';
```

This means “default model” can change solely because provider catalog ordering changes.

Observed consequence:

- GPT seat selected GPT-6 Astra despite no observed LocAI use/evidence.
- Anthropic seats selected premium Claude Opus 5.5 choices.
- The role provenance can correctly identify this as a `no-evidence-default`, but the user-facing crew result still looks like an evidence-backed intelligent recommendation.

Projects had already encountered this class of regression when array ordering moved Astra to the front. Hub must not repeat it.

### Required fix

Do not use provider catalog position as decisioning.

Choose one of these deliberately:

1. explicit maintained per-provider defaults grounded in exact-model contract + current availability; or
2. invoke the real recommendation engine for seats marked as recommendation-driven.

Do not blur the two.

### Provenance truth

Every seat must visibly retain the real reason:

- Preset seed
- Your choice
- Evidence recommendation
- Capability fallback/substitution
- Default · no evidence
- Legacy / origin unknown

A zero-sample/default seat must never be presented as evidence-backed.

### Acceptance

- Reordering the provider catalog does not change crew defaults.
- A model with no local evidence cannot become “Evidence recommendation” solely because it is catalog-first.
- Owner model choice remains final.
- Preset-specified exact model remains a preset seed, not reinterpreted.
- Capability fallback remains task-level where substitution was task-local.

---

## DEC-02 — Make cost materially relevant

### Confirmed issue

Current published-price contribution effectively stops differentiating sufficiently expensive models after a clamp. Therefore materially different expensive models can receive the same price contribution.

That is too weak for a system whose product goal includes:

- bounded spend;
- cost/success evidence;
- specialization;
- avoiding premium models when cheaper capable/evidenced models are sufficient.

### Required behavior

Decisioning order remains:

1. hard capability gate;
2. local evidence;
3. confidence/sample strength;
4. cost/efficiency among viable choices.

Do **not** select cheap-but-incapable models.

Do not silently override explicit owner choice for cost.

### Improve scoring

Use a cost signal that remains differentiating across realistic frontier pricing.

Prefer evidence-based cost/success when enough local evidence exists.

Fallback may use exact published price when no local outcome cost is available, with honest provenance.

### Acceptance

- Two equally capable, equally evidenced models with materially different expected cost do not score identically on cost.
- Zero-sample price priors are not mislabeled as local evidence.
- Small lucky samples do not automatically outrank large strong evidence.
- Decision trace/provenance can explain why a premium choice beat a cheaper capable alternative.

---

# 7. Workstream E — Hub planning structured-output contract and recovery

## PLAN-01 — Add provider-native structured-output support to Hub planning where exact contracts permit

### Confirmed current state

The Lead prompt already strongly requests JSON-only planning.

Deterministic parser recovery attempts several zero-cost shapes, including valid whole-object/fenced/embedded/task-list forms.

However, Hub transport currently has no structured-output fields enabled for planning (`HUB_TRANSPORT_STRUCTURED_FIELDS` is empty), so plan generation depends on:

**prompt obedience + post-hoc parsing**

even where the exact provider/model transport can support a stronger structured-output contract.

### Required architecture

Extend the Hub worker/planner transport so an exact model/provider contract can declare and carry an appropriate structured-output/schema request.

Requirements:

- exact-model capability gated;
- provider-native implementation;
- no fake universal field forced onto unsupported providers;
- prompt contract remains as reinforcement;
- deterministic parsing/recovery remains fallback;
- no broad rewrite of proven message/provider transport.

### Acceptance

- Structured-capable fixture proves the planning route sends the correct schema/response control.
- Unsupported model/provider route remains functional with prompt + deterministic recovery.
- Planner parser accepts a valid response produced through the production transport path.

---

## PLAN-02 — Preserve paid output; harden `$0` recovery; never silently buy a retry

### Preserve current good behavior

The failed Grok 4.7 planning smoke still did several things correctly:

- preserved the paid response;
- preserved receipt/cost;
- did not invent a fake plan;
- did not automatically purchase another Lead turn;
- returned the owner to a recoverable Draft state.

Keep those behaviors.

### Recovery rule

A paid planner response must not be discarded merely because first parse fails.

Before another provider call is offered:

- exhaust safe deterministic parsing/normalization against the exact received response;
- accept syntactically repairable near-JSON only when semantics are preserved;
- preserve original raw response alongside recovered structured plan.

### Hard boundary

Do **not** heuristically convert arbitrary prose into “the Lead’s plan” and attribute it to the Lead.

If a future semantic-rescue path uses another model/transformer, it must be explicitly labeled as a derived/recovered plan with separate provenance and spend.

### Retry

- Retrying with a provider is explicit owner action.
- UI should show prior spend + failed parse reason before buying another planning call.
- Where possible, offer a `$0` recovery attempt first.

### Permanent regression

Fixture at minimum:

1. valid strict plan JSON;
2. fenced plan JSON;
3. embedded balanced plan object;
4. safe malformed-near-JSON recoverable without semantic invention;
5. prose-only response that must remain `plan_failed` / recoverable draft without an auto provider retry.

---

# 8. Workstream F — Repository/source setup UX

## REPO-01 — Repository selector must display the actual staged repository

### Observed behavior

Selecting `LocAI (This Repo)` successfully staged the repository, as shown by the prepared-repository summary and verified contained-copy details, but the selector itself failed to reflect the chosen value.

### Acceptance

- Selector, staged-repository summary, persisted job state, and resume state reflect one canonical repository selection.
- Change selection → both control and summary update.
- Reload/resume → selected repository remains visibly correct.
- A display bug cannot imply no repository when one is staged.

---

## REPO-02 — Replace the raw qualification-script wall with owner-facing qualification UX

### Current problem

The code-job setup exposes a large raw script inventory with `Required` / `Advisory` checkboxes.

That is technically useful but reads like internal plumbing, not an owner-facing Mission Control workflow.

### Default owner experience

Show a compact readiness/qualification summary first:

**Repository ready**
- Contained copy created — original untouched
- file count
- dependencies resolve locally
- fingerprint verified

**How should LocAI qualify changes?**
- Typecheck — catches TypeScript/type contract problems
- Tests — runs the relevant permanent regression/release suites
- Production build — proves production compilation
- Lint — advisory static/style signal

Use the existing semantic configuration, not a second verification system.

### Advanced disclosure

Expose raw script-level controls behind an **Advanced scripts** disclosure for expert/manual overrides.

### Current recommended default for this repo

For the Self-Heal/code repair profile used in smoke testing:

- Required: `typecheck`
- Required: `test`
- Required: `build`
- Advisory: `lint`
- long-running dev/preview/watch scripts unchecked
- target version blank unless a specific release claim requires it

### Acceptance

- Default UI explains what will happen and why.
- Advanced script matrix remains accessible.
- Expanding/collapsing Advanced does not mutate selections.
- Qualification receipt records the exact commands actually run.
- No production behavior claim is inferred merely because a script exists.

---

## REPO-03 — Clarify source-policy text for Standalone contained-repo jobs

### Problem

Right rail can show `Source policy: none` while a verified contained repository is clearly staged.

Technically this may mean “no Project source policy,” but visually it reads as “no source.”

### Required behavior

Use text that describes the real scope, e.g.:

- `Project source policy: none · Standalone`
- `Repository source: contained copy`
- or an equivalent clear representation.

### Acceptance

The owner can distinguish:

- no Project context;
- repository staged;
- contained-copy mutation authority;
- original source remains untouched.

---

# 9. Workstream G — Global Ledger redesign and canonical pricing truth

## LED-01 — Replace the current Leaderboard visualization

### Problem

The current display is a large field of poorly labeled black circles. It does not communicate model identity, sample strength, evidence confidence, cost, or comparative outcomes in a useful way.

This is a product failure, not a request for cosmetic polish.

### Design contract

Build a genuine interactive **evidence map** backed by the same filtered dataset as the ranked table.

Recommended primary map:

- **Y-axis:** observed performance/outcome quality
- **X-axis:** evidence strength/confidence
- **bubble size:** sample count or accepted completions, with a user-selectable interpretation if useful
- **provider/model identity:** direct model labels + provider accent
- **interaction:** hover/click details, cross-highlight chart/table
- **filters:** existing task/role/provider/window/capability filters drive both chart and table
- **Unknown / insufficient evidence:** not plotted at numeric zero; place in a separate insufficient-evidence rail/list

### Detail panel/tooltip may expose

- completion;
- first-pass;
- verifier;
- accepted/artifact outcome;
- repairs;
- retries/fallbacks;
- time/success;
- cost/success;
- spend;
- sample size;
- confidence;
- task-class scope.

### Design language

Use LocAI visual hierarchy:

**backdrop → structural glass → interactive glass → selected**

Preserve:

- provider accents;
- light/dark parity;
- reduced motion;
- compact readable labels;
- responsive interactions.

Do not turn this into a generic BI dashboard.

### Acceptance

- Every plotted mark identifies a model.
- Chart and table are derived from the same filtered data.
- Unknown values are never plotted as zero.
- Clicking/hovering a model exposes meaningful evidence details.
- A tiny high-pass-rate sample cannot visually masquerade as high-confidence evidence.

---

## LED-02 — Published Pricing must consume canonical exact-model pricing

### Problem

The provider/freshness cards indicate meaningful current pricing coverage, while the table can still show many known models as `not in LocAI tables`.

This strongly indicates that the display is consulting stale/parallel pricing registries or incomplete adapters rather than one canonical exact-model authority.

### Required architecture

Published Pricing must derive from `exactPricing` / the canonical exact-model pricing contract.

Provider-specific pricing modules may remain dumb source-data/provenance inputs, but they must not become competing pricing brains.

### Rules

- Known is known.
- Unknown is explicit.
- Unknown is never `$0`.
- Missing preflight conversion does not make a known token price disappear.
- Date/tier/mode-aware pricing must remain exact where the contract supports it.
- Source freshness is separate from pricing coverage.

### Acceptance

- Provider coverage card and exact model rows agree.
- If a card says N current model contracts are priced, those exact contracts resolve through the same canonical authority.
- Models with genuinely unknown rates say Unknown with provenance/reason.
- No family guess substitutes for an exact model contract.
- Image/video/audio native billing units remain honest and are not forced into text-token units.

### Data completeness

Do not launch another broad provider-pricing expedition by default.

The owner has already supplied official pricing snapshots for the major current families. If a genuinely missing exact rate remains after canonical wiring is repaired, identify the exact missing provider/model/mode/unit so the owner can supply the official console/API source.

---

## LED-03 — Published Pricing needs a real product presentation

### Current problem

The current surface devolves into a large text/table dump and poorly communicates:

- provider;
- exact model;
- billing unit;
- mode/tier;
- price;
- provenance;
- freshness;
- lifecycle;
- comparability.

### Redesign goals

Retain precise data, but make it explorable.

Provide:

- provider/model search;
- provider filter;
- modality/unit filter;
- lifecycle filter;
- known/unknown filter;
- sortable exact-rate table;
- compact provider/source/freshness summary;
- model detail on click/expand;
- unit-aware compare view.

### Critical honesty rule

Do not compare incomparable billing units as though they share one numeric axis.

Examples:

- text token price;
- per-image price;
- per-second video;
- audio token/time conversions;

must remain unit-honest.

### Acceptance

- User can quickly answer “what does this exact model cost?”
- User can compare exact models only where the selected billing basis is genuinely comparable.
- Provider source/freshness and exact model coverage are both visible but not conflated.
- Surface is visually coherent with LocAI rather than a giant raw data dump.

---

# 10. Workstream H — Roundtable parity, pricing and tool honesty

This bundle was intentionally parked during v6.6.6.6 and now has source-backed RCAs.

Do not redesign Roundtable wholesale. Close the concrete seams.

---

## RT-01 — Fix session-scoped note read/write key mismatch

### Confirmed RCA

Roundtable derives a session-specific `noteScopeKey`.

Model `add_note` and UI reads use `noteScopeKey`.

But edit/collapse/dismiss/expand controls write through `scopeKey`.

Therefore the UI displays one note and mutates another.

### Required fix

Use the same canonical note key for:

- create;
- read;
- edit;
- collapse;
- expand;
- dismiss/delete;
- persistence/resume.

### Acceptance

- Model creates note in Roundtable session.
- Owner can edit/collapse/expand/delete that exact note.
- Reload/resume preserves the correct state.
- No page-scoped ghost note is mutated instead.

---

## RT-02 — Model-created notes become user-owned with provenance

### Required behavior

Once a model creates a note, the artifact becomes user-owned workspace content.

Preserve provenance such as:

- created by provider/model;
- source turn/message ID;
- timestamp/session;
- optional original title.

Owner must be able to:

- move;
- collapse;
- minimize;
- edit;
- delete.

Do not create immortal model-owned floating objects.

### Acceptance

Visible provenance can distinguish something like:

`Created by Grok 4.7 · turn X`

without preventing owner control.

---

## RT-03 — Roundtable exact published pricing

### Current issue

Roundtable can show accumulated spend after a model runs, but seat/configuration UI does not consistently consume/show the canonical exact-model published rate.

### Required fix

Roundtable seat pricing uses the same exact pricing authority as Global Ledger/Hub.

### Acceptance

- Selecting exact model shows known rate/mode/unit where available.
- Unknown remains Unknown.
- Claude Opus 5.5 and other known current contracts do not disappear merely because Roundtable lacks its own bespoke pricing table.
- Rate display and actual spend telemetry remain distinct concepts.

---

## RT-04 — Spend-ceiling explainability

### Current state

The enforcement path can correctly block a turn when projected cost exceeds the remaining ceiling, but the user lacks enough information to audit why.

### Required UX

When blocking for budget, show enough math to explain the decision:

- selected exact model/mode;
- relevant exact published rate or estimate basis;
- estimated request/input size;
- expected output allowance/assumption where relevant;
- projected request cost;
- remaining turn/job ceiling;
- shortfall.

Do not imply a fake precision if an input remains Unknown.

### Acceptance

The owner can understand why a seat was blocked without reading source code.

---

## RT-05 — One capability truth for hosted Web/tool availability

### Confirmed contradiction

Exact model profile may say hosted Web search is `unknown` / not offered, while a provider-level tool registry can optimistically expose Alibaba `webSearch`.

Roundtable currently derives some seat capability UI from the optimistic registry.

### Required rule

Surface capability is granted only when the exact model/provider contract + account/region availability policy allows it.

Use tri-state truth:

- Yes
- No
- Unknown

Do not convert Unknown into Yes merely because the provider has a general tool implementation.

### Acceptance

- Qwen/Alibaba seat does not advertise Web when the exact contract is Unknown/not qualified.
- A provider-level transport helper cannot override exact-model qualification.
- Region/account uncertainty remains visibly Unknown where unresolved.

---

## RT-06 — Tool use requires execution proof

### Problem

A model can claim it searched the web or emit code that simulates a `search()` function. That cannot count as successful tool use.

### Contract

A tool action succeeds only when LocAI has an actual provider/host execution event/receipt.

Assistant prose is not evidence of tool execution.

### UI

Render:

- tool invocation;
- tool status;
- tool result;
- failure/unavailable;

as structured events rather than trusting model narration.

### Acceptance

- Fixture where model says “I searched” but no tool event exists is not marked as tool success.
- Fake Python/JS placeholder `search()` code does not satisfy Web capability.
- Real provider-hosted tool event renders as structured tool evidence.

---

## RT-07 — Normalize DeepSeek DSML/custom tool wire before transcript rendering

### Source gap

DeepSeek adapter recognizes some structured call forms, but function-call extraction and text rendering do not guarantee that DSML/custom-tool/control markup is normalized before it reaches the transcript.

There is no robust DSML-specific normalization guarantee today.

### Required behavior

Provider control/wire material must become:

- structured tool invocation/result; or
- contained diagnostic/error evidence;

and must not leak as ordinary assistant prose.

### Implementation rules

- Preserve raw provider payload in diagnostic/provenance storage where appropriate.
- Render normalized user-facing transcript separately.
- Support the actual production response dialect observed in fixtures.
- Do not invent a generic regex stripper that could delete legitimate model content.

### Regression

Add a permanent provider-wire fixture from the observed/representative DeepSeek custom tool/DSML shape.

### Acceptance

- No raw DSML/tool control envelope in transcript.
- Tool event/result remains inspectable.
- Ordinary legitimate text containing angle brackets/code is not accidentally stripped.

---

# 11. Cross-cutting UI requirements

For all touched surfaces:

- preserve LocAI’s bespoke visual identity;
- avoid giant grey information slabs;
- prefer compact structural/interactive glass;
- provider accents where meaningful;
- sticky local navigation where the page has a local subspace;
- light/dark parity;
- reduced-motion support;
- responsive labels/controls;
- no action button that implies authority the backend does not actually have.

Do not sacrifice information density; improve hierarchy and interaction instead.

---

# 12. Cross-cutting truth / provenance requirements

## 12.1 Model recommendation truth

Never label:

- preset seed;
- catalog default;
- family prior;
- capability substitution;

as local evidence recommendation.

## 12.2 Financial vs competence evidence

- billable failure counts as spend;
- failed/refused/empty work does not become positive competence evidence.

## 12.3 Tool truth

Model narration never proves a tool ran.

## 12.4 Pricing truth

- exact model before family;
- unknown remains unknown;
- source freshness is not coverage;
- native billing units remain native.

## 12.5 Lifecycle truth

Mission Control, Work Queue, job list, Timeline, Build Crew, and action controls must agree on the same underlying lifecycle.

---

# 13. Required permanent regressions / deterministic qualification

Add or update permanent suites for at least the following claims.

## Work Queue / UI

- New Models row cannot horizontally escape popover.
- resolved ticket selection reconciles to resolved/history state.
- resolved bug pill counts do not double-count.
- Squad local nav remains in pinned header during scroll.
- Global Ledger local nav remains in pinned header during scroll.
- saved Work Queue ticket can be edited.
- canonical ticket fields populate Hub Repair Brief without creating a second ticket authority.

## Model discovery

- supported exact ID never becomes New.
- alias remains alias.
- retired/tombstoned ID never resurrects.
- repeated discovery reads converge and do not synchronously re-notify forever.

## Mission Control lifecycle

- Return to Plan preserves prior telemetry/evidence and creates a new lifecycle/plan revision state.

## Decisioning

- provider catalog reordering cannot change deliberate default selection.
- zero-evidence default cannot be labeled Evidence recommendation.
- cost score differentiates materially different expensive viable models.

## Planning

- structured-capable provider fixture sends structured contract.
- unsupported route falls back cleanly.
- valid/fenced/embedded/near-JSON recovery.
- prose-only response remains failed/recoverable without automatic paid retry.

## Repository UX/state

- staged repository selector and summary share one value.
- qualification summary and Advanced controls share one configuration.
- source-policy language does not imply “no source” when repo is staged.

## Ledger

- Leaderboard chart/table share the same filtered dataset.
- unknown evidence not plotted as zero.
- exact pricing source resolves consistently between source cards and rows.
- unit-aware pricing compare never mixes incomparable billing units.

## Roundtable

- session note create/read/edit/collapse/dismiss all hit the same key.
- model-created note stores provenance.
- seat pricing resolves through canonical exact pricing.
- spend ceiling produces explainable preflight evidence.
- exact-model capability Unknown does not become advertised Web.
- prose claim without tool receipt is not successful tool use.
- DeepSeek control markup is normalized out of ordinary transcript rendering.

---

# 14. Builder qualification

Before packaging:

1. permanent release-blocking Test Bench manifest;
2. targeted permanent regressions above;
3. typecheck;
4. production build;
5. package/fingerprint validation;
6. lint/static advisory where configured.

No paid live provider calls required from the builder.

If a regression genuinely exposes an additional defect, fix the defect. Do not weaken the regression.

---

# 15. Owner acceptance smoke sequence after delivery

Do not blindly replay every historical paid smoke.

## Smoke 0 — `$0` Full Release Bench

Run first.

Require:

- all blocking suites execute;
- no empty/`UNQUALIFIED` blocker;
- no behavior satisfied by source-static;
- package fingerprint current.

## Smoke 1 — `$0` visual/lifecycle sweep

Verify:

- New Models popover width;
- Work Queue resolved behavior/counts/editing;
- sticky Squad/Ledger nav;
- repository selector + qualification UX;
- Return-to-Plan state presentation;
- Leaderboard;
- Published Pricing.

## Smoke 2 — near-`$0` model discovery

Use configured provider discovery.

Verify:

- supported IDs do not alert;
- aliases stay aliases;
- retired/tombstoned IDs do not return;
- genuinely new relevant model can become New.

## Smoke 3 — Self-Heal graduation retry

Re-run the **same seven-ticket bundle** or the owner’s current equivalent real bundle.

Recommended operating parameters based on the failed v6.6.6.6 attempt:

- contained LocAI repository;
- explicit economical/capable crew;
- include UI/UX role where visual tickets warrant it;
- job ceiling around `$3`;
- no automatic failover unless intentionally enabled;
- deterministic qualification: typecheck + test + build, lint advisory.

Goal:

`ticket bundle → planning → contained edits → qualification → bounded repair → closing review → candidate package/receipt → ticket resolution evidence`

## Smoke 4 — targeted Roundtable parity/honesty

Use the minimum live/provider spend needed.

Verify:

- model-created note ownership;
- exact pricing display;
- spend ceiling explanation;
- tool truth;
- DeepSeek provider-wire normalization.

Do not run broad multi-provider paid sweeps if `$0` fixtures already prove the production behavior.

---

# 16. Non-goals for v6.6.6.7

Do not broaden this build into:

- Gemini modernization Self-Build;
- Artifact Runtime II `model.invoke`;
- Chess vs Grok;
- Context & Handoff architecture;
- Interact action/trust ladder;
- Office Artifact layer;
- broad Gallery/Generate provider refresh;
- Compare redesign;
- Accounts/Provider Ops overhaul;
- deployment.

Those remain future roadmap work.

---

# 17. Documentation / release / packaging

Because v6.6.6.7 is a true version update:

- bump package/app version to `6.6.6.7`;
- update release notes;
- update current build state;
- update relevant architecture/docs for:
  - Hub planning structured output;
  - crew recommendation provenance/decisioning;
  - canonical Work Queue ticket vs Repair Brief;
  - Roundtable capability/tool truth;
  - canonical pricing consumption;
- archive stale/obsolete docs only where project convention calls for it;
- regenerate package fingerprint after all changes;
- return a complete packaged ZIP.

Do not rewrite unrelated documentation.

---

# 18. Definition of done

v6.6.6.7 is complete only when:

1. every Owner Request Ledger item is implemented or explicitly returned as blocked with source-level reason;
2. original seven Self-Heal tickets have permanent regressions and are fixed in source;
3. model discovery no longer alerts on already-supported models;
4. Return to Plan is a real durable lifecycle transition with preserved telemetry;
5. Hub no longer derives important crew defaults from provider array position;
6. recommendation provenance is truthful and cost is materially represented;
7. structured-capable Hub planning routes can enforce structured output;
8. planning parse failure never silently buys another provider turn;
9. repository setup state/UX is coherent;
10. Leaderboard is an interactive evidence visualization rather than unlabeled dots;
11. Published Pricing uses canonical exact pricing and presents it coherently;
12. Roundtable notes/pricing/tool execution/provider-wire behavior meet the honesty contract;
13. permanent Test Bench remains green and meaningful;
14. typecheck and production build pass;
15. final package fingerprint is current;
16. owner receives the complete v6.6.6.7 ZIP and can run acceptance smokes without hidden test spend.

---

# 19. Product intent to preserve

The build should move LocAI closer to the intended operating model:

> **user-owned work, local-first authority, explicit egress, exact spend truth, visible provenance, bounded model authority, and a harness that does not lie.**

And preserve the core orchestration rule:

> **The harness must never make the models stupider.**

The failed Self-Heal smoke is useful evidence precisely because it exposed where the harness still does so:

- array order masquerading as model choice;
- price-insensitive recommendation;
- prompt-only structured planning;
- competing capability authorities;
- tool claims without execution proof;
- UI state that disagrees with lifecycle truth.

v6.6.6.7 should close those seams so the next Self-Heal attempt tests LocAI’s actual repair capability rather than its plumbing mistakes.
