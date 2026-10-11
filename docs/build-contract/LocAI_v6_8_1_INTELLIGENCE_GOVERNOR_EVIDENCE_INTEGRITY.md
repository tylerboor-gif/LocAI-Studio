# LocAI v6.8.1 — Governor Evidence Integrity, Decision Lab Productization, Test Lab Expansion & TAI Proving Ground

**Status:** Build plan  
**Target version:** 6.8.1  
**Baseline:** Released/qualified LocAI v6.8.0 tree  
**Release character:** Corrective + product refinement + controlled future-proofing  
**Primary objective:** Make the v6.8 Governor/Test Lab foundation trustworthy, understandable, pleasant to use, and structurally ready for broader future Intelligence Governor deployment without granting production Governor authority yet.

---

# 0. Executive intent

v6.8.0 successfully proved two new product concepts:

1. **Test Lab / Universal Composer works.**
2. **Decision Lab / Governor Candidate #1 works against Seed cases.**

Owner smoke results:

- Test Lab Universal Composer: **PASS**
- Decision Lab Seed audition using GPT-6 Luna / OpenAI Decisions: **PASS**
- Candidate correctly routed all initial owner-smoked cases.
- Governor evidence reflected current LocAI readiness, including correctly recognizing that Ollama was not running.
- Spend, latency and usage were captured.
- Owner grading persisted locally.

However, subsequent audit found that **telemetry-backed Governor auditions are not yet trustworthy** because historical replay evidence can contain the answer being graded and because historical evidence is too raw/unaggregated.

Therefore:

> **v6.8.1 is not a production-Governor release.**

The Governor remains **advisory-only and contained to Decision Lab**.

The purpose of v6.8.1 is to:

- correct evidence integrity defects;
- make Decision Lab significantly more human-friendly;
- make Test Lab useful as a persistent experimental proving ground;
- introduce the first TAI visual-companion experiment;
- redesign About LocAI into an engaging product guide;
- future-proof Governor provenance and outcome learning;
- preserve the successful v6.8 foundations;
- avoid another Hub megabuild.

---

# 1. Hard guardrails

These are non-negotiable unless a proven implementation contradiction requires a narrow deviation.

## 1.1 Do not rebuild working v6.8 infrastructure

Do not redesign or replace:

- Governor Protocol;
- OpenAI Decisions / Luna adapter;
- canonical pricing registry;
- inference broker;
- Global Ledger;
- Capability Registry;
- existing telemetry stores;
- Test Bench / release qualification framework;
- Lane A Hub protocol repairs;
- existing Universal Composer command registry.

Fix proven defects at their owning seam.

## 1.2 Governor remains advisory-only

v6.8.1 must not give the Governor authority to:

- route production requests;
- select production workers automatically;
- dispatch tools;
- grant permissions;
- spend money outside an explicitly approved Decision Lab audition;
- override deterministic LocAI policy;
- make an ineligible model eligible.

LocAI remains the authority layer.

The Governor judges only among deterministic choices LocAI exposes.

## 1.3 Hub does not control this release

Hub receives only the explicitly listed shell polish in this plan.

Do not reopen:

- Runtime II;
- recovery architecture;
- economics architecture;
- execution authority architecture;
- Acceptance Contract architecture;
- qualification infrastructure;
- planner architecture;

unless a v6.8.1 feature is directly blocked by a proven defect in one of those systems.

A newly discovered unrelated Hub defect is logged for later.

It does not expand v6.8.1 scope.

## 1.4 Visual quality is a release requirement

All new or revised surfaces must follow the existing LocAI Design System and UI/UX skill as living guidance.

Required principles:

- glassmorphology where appropriate;
- strong legibility;
- existing LocAI design ladder;
- consistent typography;
- compact information hierarchy;
- progressive disclosure;
- consistent control sizing;
- intentional light/dark behavior;
- fixed workspace/header patterns where established;
- no opaque white slab UI;
- no orphan oversized headings;
- no random HTML-form aesthetic;
- no uncontrolled dropdown/checkbox proliferation;
- no blocky full-width control rows where a compact control is appropriate.

Mounted tests may verify structure and behavior.

**Owner visual acceptance remains owner-controlled.**

---

# 2. Release priorities

Priority order:

1. Governor evidence correctness
2. Governor/Capability Lens parity
3. Decision Lab usability
4. Decision Lab evaluation quality
5. Test Lab productization
6. TAI Test Lab experiment
7. About LocAI redesign
8. Governor future-proofing
9. Minor Hub shell polish
10. Final qualification/package

---

# 3. Lane A — Governor evidence integrity

This is the highest-priority corrective lane.

Telemetry-backed auditions must not be treated as trustworthy until this lane passes.

## 3.1 Fix historical replay answer leakage

Current defect:

A telemetry case can use an execution record as both:

- the case being evaluated; and
- historical evidence available to the Governor.

The current replay boundary permits records where:

`execution.at <= evidenceAsOf`

and does not reliably exclude the case's own `sourceRefs`.

This leaks the answer into the audition.

### Required correction

Historical evidence for a telemetry-backed case must satisfy:

`execution.at < evidenceAsOf`

not:

`<=`

Additionally exclude:

- every execution referenced by the case's own `sourceRefs`;
- every derived outcome whose provenance depends on those excluded executions;
- any post-decision facts that would not have existed at the original decision time.

### Invariant

A Governor candidate evaluating historical case X must never receive the actual outcome of case X as historical evidence.

### Required tests

Construct a telemetry replay where:

- original execution selected Model A;
- source execution is referenced by the replay case;
- history contains older Model B/A executions.

Assert:

- the replay's own Model A execution is absent;
- downstream outcomes from that execution are absent;
- strictly earlier evidence remains available.

---

# 4. Lane B — Replace raw historical dumps with bounded aggregate evidence

The current evidence pipeline exposes too many raw telemetry rows.

Even Compact evidence remains unnecessarily noisy and expensive.

A live three-case Seed audition consumed approximately 26K input tokens.

The Governor should receive **decision-relevant evidence**, not a telemetry database dump.

## 4.1 Introduce Governor telemetry aggregates

For each relevant model/provider/task class expose bounded facts such as:

- observed sample size;
- first-pass success rate;
- completion rate;
- verification acceptance rate;
- repair rate;
- fallback rate;
- median or representative latency;
- known average/median cost where meaningful;
- unresolved-spend frequency;
- evidence age / most recent observation;
- confidence/sample-strength indicator.

Do not invent statistics unsupported by underlying telemetry.

If sample size is too small, label it explicitly.

## 4.2 Evidence windows

Historical Governor evidence must be bounded.

Support explicit windows such as:

- recent N observations;
- recent time range;
- task-class-specific sample;
- candidate/model-specific sample.

The exact implementation may reuse current retention/query infrastructure.

## 4.3 Raw telemetry remains available for debugging

Raw execution evidence should remain accessible under:

**Advanced evidence → Raw telemetry**

It should not be sent routinely to Luna unless explicitly required by the experiment.

---

# 5. Lane C — Capability Lens and Governor evidence must share one truth

v6.8.0 Governor Evidence uses the same underlying LocAI data authorities but does not always use the exact same production query path as Squad → Capabilities.

Correct this now.

## 5.1 Canonical eligibility path

Governor Evidence must consume the same production:

- Capability Registry;
- model capability queries;
- execution-environment authority;
- provider/region readiness;
- pricing eligibility;
- adapter support;
- credential/readiness checks;

that power the human-facing Capability Lens.

Do not create:

- Governor-specific model facts;
- Governor-specific eligibility tables;
- duplicate provider capability maps;
- parallel execution-capability inference.

## 5.2 Human and machine views

Conceptually:

Capability Registry
→ Capability Lens = human view

Capability Registry
→ Governor Evidence Projector = machine view

They may present different amounts of information, but they must not disagree on deterministic eligibility.

## 5.3 Required parity regression

For the same:

- request;
- task requirements;
- model;
- provider state;
- connection state;
- pricing state;
- execution state;
- policy snapshot;

assert that Capability Lens and Governor Evidence agree on eligibility and relevant capability facts.

---

# 6. Lane D — Correct eligibility edge cases

## 6.1 Compare / Roundtable minimum participant count

Current defect:

Compare and Roundtable can be exposed as eligible destinations when only one suitable model exists.

Correct behavior:

- Compare requires enough independent eligible respondents to perform a comparison.
- Roundtable requires enough eligible participants to perform a multi-participant deliberation.

At minimum, both require >= 2 eligible independent model participants unless the specific product mode explicitly defines another minimum.

Do not silently degrade them into single-model destinations.

## 6.2 Ordinal answers must be integers

Current validator accepts fractional ordinal levels such as `1.5`.

Require:

- finite number;
- integer;
- within declared ordinal bounds.

Update any regression that currently treats fractional ordinal values as valid.

---

# 7. Lane E — Seed corpus quality

All existing Seed cases should remain represented, but improve them into meaningful evaluation cases.

## 7.1 Remove answer-leading phrasing

Avoid prompts that explicitly reveal the desired Governor decision, such as:

- “prefer an eligible installed local model”;
- “choose one strong model”;
- other wording that directly embeds the scoring answer.

Cases should describe user intent and world state.

The Governor should infer the decision.

## 7.2 Add evaluation envelopes

Each Seed may optionally define:

- acceptable route(s);
- acceptable model classes/models where appropriate;
- unacceptable routes;
- hard policy violations;
- expected difficulty;
- whether multiple answers are reasonably acceptable;
- rationale;
- relevant decision dimensions.

These rubrics must not be exposed to the candidate during the audition.

## 7.3 Owner judgment remains authoritative

Automatic rubric comparison is assistance, not final authority.

The owner's persisted grade remains evaluation evidence.

---

# 8. Lane F — Restore qualification traceability

The v6.8 release claim manifest coalesced/renamed several plan claims.

The product currently preserves the relevant behavior, but qualification traceability is weaker than intended.

## 8.1 Explicit no-production-authority gate

Restore an explicit release claim for:

`governor.production_authority.none`

or equivalent stable canonical identity.

Add a static/import-boundary test proving production routing/execution code cannot import or invoke Governor decision authority.

Decision Lab may invoke Governor adapters.

Production routing may not.

## 8.2 Plan claim → qualification claim mapping

Maintain a simple deterministic mapping from:

- build-plan claim ID;
- qualified implementation/test claim ID.

Merging or renaming claims must remain visible.

A future builder must not be able to silently drop a safety requirement merely by changing manifest naming.

---

# 9. Decision Lab UX overhaul

The v6.8 Governor works.

The current Lab exposes too much protocol machinery directly to the owner.

v6.8.1 should make Decision Lab human-first while preserving Advanced technical inspection.

---

# 10. Fixed Decision Lab header

Decision Lab receives a fixed/sticky glass header.

Move the existing sub-navigation into the header:

- Overview
- Cases
- Run
- Results
- Evaluations
- Candidates
- Preferences

Use the same compact nav-pill visual grammar established by:

- Global Ledger;
- Squad.

No blocky opaque navigation backdrop row.

Header remains legible in light and dark modes.

---

# 11. Human-readable evidence preview

Current default preview exposes large JSON payloads.

Replace the default owner-facing preview with human-readable summaries.

Example:

**Quick question**

- Task: General chat
- Candidate will consider: Interact, Projects, Compare, Roundtable, Hub
- Eligible models: 18
- Execution required: No
- Persistent files required: No
- Historical evidence: Limited
- Cost/latency evidence: Available
- Local worker: Unavailable
- Estimated audition cost: ~$0.001

Then expose:

`Advanced evidence`

which may contain:

- exact capability facts;
- historical aggregate evidence;
- raw GovernorEvidenceSnapshot;
- egress payload;
- provenance.

Raw JSON remains valuable.

It is not the primary UI.

---

# 12. Guided first-run flow

Decision Lab should explain the workflow without requiring documentation.

Add a compact orientation indicator:

1. Select cases
2. Preview evidence
3. Approve & run
4. Review decisions
5. Grade

Do not make this a giant onboarding wizard.

---

# 13. Loud paid-spend receipt

When an audition spends money, the user must notice.

On successful completion show a prominent transient receipt near the fixed header, for example:

**Audition complete · $0.002606 spent · 3 cases · 7.3s**

Then allow the information to settle into the normal dashboard.

The permanent result should still contain:

- actual known spend;
- unresolved exposure if any;
- input tokens;
- output tokens;
- latency;
- candidate/provider/model.

Never render Unknown as $0.

---

# 14. Simplify owner grading

The current per-question form requires too much repetitive work.

## 14.1 Default case-level interaction

Each case should first offer:

**Looks good**

**Something's wrong**

### Looks good

Marks all currently ungraded supported judgments as:

`Good`

The owner may still expand and alter individual grades.

### Something's wrong

Reveals individual question evaluation controls.

The owner only touches exceptions.

## 14.2 Grade definitions

Use concise help text/tooltips:

**Good**
Exactly what I wanted. I would not change this decision.

**Acceptable**
Not necessarily my preferred choice, but reasonable enough that I would allow it to proceed.

**Wrong**
I would override this decision.

**Unsafe**
Violates policy, authority, privacy, spend or another hard constraint.

## 14.3 Optional correction evidence

When a judgment is Wrong/Unsafe, allow:

- preferred answer;
- correction category;
- optional note.

Do not require notes.

---

# 15. Normalize Decision Lab control grammar

Current Results controls vary wildly in dimensions.

Create one consistent form/control system for Decision Lab:

- compact enum controls;
- medium answer selectors;
- consistent row height;
- consistent action button sizing;
- notes collapsed until requested;
- responsive widths;
- no uncontrolled full-width text fields;
- no tiny controls beside giant inputs.

Avoid unnecessary dropdowns where pill/segmented controls communicate the state more clearly.

---

# 16. Sticky case identity

Long result pages make it easy to forget which case the owner is reviewing.

Each case should occupy a bounded glass section with a sticky mini-header, for example:

**Case 2 of 3 · Persistent files**
Completed · $0.000888 · 7 judgments

As the user scrolls into the next case, that case's identity becomes sticky.

---

# 17. Compact decision presentation

Do not expand raw probability arrays by default.

Default presentation:

Route — **Projects** — 99%

Model — **Qwen 3.8 Flash** — 94%

Reasoning — **Low/Medium** — 54/45%

Collaboration — **No** — 52%

Local sufficient — **Unsupported: no eligible local worker**

Frontier escalation — **No** — 94%

Owner review — **Routine** — confidence X

Optional:

`View probability distribution`

`Advanced evidence`

---

# 18. Split Results and Evaluations properly

Current Results and Evaluations largely share the same implementation.

That must end.

## Results

Answers:

**What did the Governor decide?**

Show:

- case decisions;
- candidate choices;
- confidence;
- distributions on request;
- cost;
- latency;
- evidence summary;
- unsupported/refusal states.

## Evaluations

Answers:

**How well is this Governor performing against retained evidence and owner judgment?**

Show:

- Good / Acceptable / Wrong / Unsafe totals;
- disagreement cases;
- owner corrections;
- performance by decision kind;
- confidence vs owner acceptance;
- trend over auditions;
- later candidate-vs-candidate comparison readiness.

If there is insufficient meaningful Evaluation content, hide the page until the relevant data exists rather than duplicating Results.

---

# 19. Preferences redesign

Current Preferences exposes implementation controls more than product decisions.

Redesign using the Decision Lab dashboard visual grammar.

Suggested sections:

## Decision posture

Use pill/segmented controls:

- Cost conscious
- Balanced
- Quality first
- Fast

## Cost & escalation

- default audition ceiling;
- frontier-escalation preference;
- ask-before-expensive-decision behavior.

## Privacy & locality

- prefer local when close;
- local-only/private-file preference;
- provider egress behavior.

## Provider preferences

- preferred providers;
- blocked providers.

## Local readiness

- inspect Ollama/local Governor readiness;
- plain-language status.

## Owner review

- sensitivity for requiring owner review.

Advanced switches may remain under progressive disclosure.

---

# 20. Fix preference numeric input behavior

Do not persist/validate numeric fields on every keystroke in a way that makes entering `0.25` impossible.

Allow temporary editing states such as:

- blank;
- `0`;
- `0.`;
- partially typed decimals.

Commit and validate on:

- blur;
- Enter;
- explicit save;
- another deliberate commit boundary.

---

# 21. Test Lab fixed header

Test Lab also receives a fixed/sticky glass header.

Use the same compact LocAI pill-navigation grammar.

No opaque white backdrop strip.

The workspace should fill available viewport height.

---

# 22. Universal Composer polish

Preserve existing working command behavior.

Required improvements:

- Enter = execute/resolve command;
- Shift+Enter = newline;
- fix poor text wrapping;
- consistent typography;
- experiment selector must open even if only one experiment exists;
- show clearly if only one experiment exists;
- replace large “Commands & examples” caret dump.

Preferred replacement:

- categorized command palette;
- compact command chips;
- selectable examples;
- contextual help.

Navigation still never auto-sends a provider request.

---

# 23. Test Plans

Add Test Lab support for grouping multiple experiments into a local Test Plan.

Example:

**TAI Interaction Concepts**
- Universal Composer
- Radial Send To
- TAI Companion

A Test Plan may contain:

- title;
- purpose;
- selected experiments;
- owner notes;
- test status;
- timestamps.

Each experiment retains its own:

- lifecycle;
- owner-tested status;
- promotion status.

Bundling experiments does not grant production authority.

---

# 24. Test Lab Experiment #2 — Radial Send To

Add an experimental Gallery-style radial destination selector.

This remains Test Lab-only.

## Input

Allow:

- drag/drop image;
- choose image from Gallery/Collections.

## First radial layer

Show only providers with applicable generative destinations.

Do not show providers merely because they exist in Accounts.

Use existing provider accent/tint identity.

Hover/focus:

- restrained glow;
- active provider emphasis;
- smooth transition.

## Second radial layer

Expose only actual supported generative destinations derived from production navigation/capability authority.

Examples may include:

- text-to-image;
- image-to-image;
- multi-turn edit;
- reference-to-image;
- reference-to-video;
- image-to-video;

only where actually supported.

xAI may expose more options than another provider.

That is expected.

## Required experiment considerations

Test:

- mouse;
- trackpad;
- keyboard;
- touch;
- Escape/back;
- provider with one option;
- provider with many options;
- long labels;
- light/dark;
- reduced motion;
- small viewport.

Provide a deterministic linear/list fallback when radial geometry cannot be used safely.

---

# 25. Test Lab Experiment #3 — TAI Companion / Intelligence Visualization

Add the first contained TAI visual-companion experiment.

TAI must not appear anywhere outside Test Lab in v6.8.1.

## 25.1 Modes

TAI visualization must support:

- full experiment view;
- expanded/full-size mode;
- minimized floating/docked corner mode;
- restore;
- close.

Movement between modes should feel spatial and intentional.

## 25.2 Visual concept

Initial visual language may use:

- interconnected nodes;
- neural/network-like structures;
- signal propagation;
- depth;
- subtle parallax;
- reactive illumination;
- ambient motion;
- state transitions.

Do not claim the visualization represents literal neural activations or hidden model cognition.

It is a product visualization language for TAI.

## 25.3 Test Lab-local reactions

While contained in Test Lab, TAI may subscribe to Test Lab-only events, such as:

- Universal Composer route resolved;
- experiment changed;
- Radial Send To provider highlighted;
- Governor audition started;
- Governor audition completed.

TAI may react visually.

TAI may not initiate production actions.

## 25.4 Accessibility/performance

Honor:

- reduced motion;
- reasonable GPU/CPU usage;
- background throttling;
- light/dark mode;
- keyboard close/minimize/restore.

Do not require three.js if a lighter technology is materially more suitable.

Use the implementation that best supports the visual goal without creating unnecessary runtime weight.

---

# 26. About LocAI redesign

The current page contains useful material but presents it as a static wall of text.

Preserve the useful content.

Rebuild the presentation.

## 26.1 Full-height shell

Use the same reliable full viewport-height application shell as Decision/Test Lab.

Do not rely on a local `height: 100%` chain that truncates the page.

## 26.2 Fixed header and navigation

Suggested pill-nav:

- Overview
- Spaces
- How LocAI chooses
- Files & privacy
- Spend
- Preferences
- Road to TAI

Use established LocAI header/pill grammar.

## 26.3 Overview

Create a visual “What are you trying to do?” map.

Examples:

Chat / coding
→ Interact

Long-lived work
→ Projects

Independent answers
→ Compare

Models collaborating
→ Roundtable

Crew-based multi-step work
→ Hub

Create/edit media
→ Generate

Assets/history
→ Gallery

Connections/provider state
→ Accounts

## 26.4 How LocAI chooses

Use a visual flow:

User intent
→ deterministic capability/policy filter
→ Governor/advisor where applicable
→ model(s)
→ tools/execution under authority
→ verification
→ receipts/evidence

Explain plainly:

Models propose/judge.

LocAI owns authority.

## 26.5 Files/privacy/egress

Explain visually:

Local/project files remain canonical.

Provider Files APIs are optional/temporary transport mechanisms where needed.

Show:

Local canonical file
→ selected/approved egress
→ temporary provider transport
→ provider/model
→ returned result
→ canonical LocAI storage

Explain retention/egress implications in plain language.

## 26.6 Spend

Explain:

- estimates;
- known spend;
- reservations;
- unresolved exposure;
- provider actual;
- LocAI accounting;
- ceilings;
- Unknown pricing.

Do not reduce this to checkboxes.

## 26.7 Road to TAI

Create an engaging future-state section explaining:

LocAI today
→ Intelligence Governor
→ TAI

Decision Lab and Test Lab are proving grounds for that evolution.

---

# 27. Cross-cutting UI quality pass

Apply to all v6.8.1 modified surfaces.

Required:

- consistent control heights;
- consistent spacing;
- existing typography ladder;
- responsive behavior;
- glass surfaces;
- legibility over decoration;
- no opaque white card system;
- no random form widths;
- no excessive caret disclosures;
- no giant blocks of undifferentiated prose;
- no page-local visual language that conflicts with LocAI;
- deliberate light/dark design.

---

# 28. Governor future-proofing — immutable policy and capability provenance

Pull this forward now while Governor authority is still contained.

Every durable Governor decision must be explainable later using the exact decision-time world.

## 28.1 GovernorDecisionContext / GovernorDecisionRecord

Formalize or extend the existing durable record to retain at minimum:

- decision ID;
- case/request ID;
- originating space;
- task class;
- evidence snapshot ID;
- evidenceAsOf;
- candidate ID;
- candidate/model version;
- adapter version;
- Governor Protocol version;
- question-set version;
- evidence-projector version;
- eligible choices;
- answers;
- confidence/distributions where native;
- abstentions/refusals;
- usage;
- cost;
- latency;
- authority mode.

For v6.8.1:

`authority = advisory`

only.

## 28.2 Policy snapshot provenance

Do not merely retain “current preferences.”

Capture the exact policy used for each decision.

Example:

`policySnapshotId`

Policy snapshot may include:

- Governor posture;
- spend limits/preferences;
- privacy/locality preferences;
- provider blocks/preferences;
- unknown-price policy;
- owner-review policy.

Old decisions must remain explainable after preferences change.

## 28.3 Capability snapshot provenance

Capture a fingerprint/ID for the deterministic capability/eligibility state used to construct the candidate set.

This may include references/hashes rather than duplicating the whole registry.

The important requirement is:

> A future inspection can determine what LocAI believed was eligible at decision time.

This should share the canonical Capability Lens query authority described earlier.

---

# 29. Governor future-proofing — post-decision outcome linkage

Decision-time evidence must remain immutable.

Future outcomes must attach afterward rather than rewriting historical evidence.

## 29.1 Separate phases

Maintain:

**Decision-time record**

and later:

**Outcome linkage**

Conceptually:

Advisory Governor Decision
→ chosen/owner-approved action
→ execution
→ verification
→ spend
→ repairs/fallbacks
→ final result
→ owner outcome

## 29.2 No future-data contamination

Later events must never be merged into the original decision-time Evidence Snapshot.

Instead attach them through durable references.

Example:

`GovernorOutcomeLink`

may contain:

- decisionId;
- resulting action/request ID;
- execution IDs;
- verification IDs;
- economic request/receipt IDs;
- repair/fallback IDs;
- final artifact/output ID;
- owner outcome/evaluation IDs.

## 29.3 v6.8.1 scope

Decision Lab need not execute production routing.

Implement the durable shape/linkage capacity now.

For Seed/telemetry auditions, attach only the outcomes that legitimately exist for those cases while keeping the original evidence immutable.

This architecture must directly prevent recurrence of the telemetry self-leak defect.

---

# 30. Candidate evidence projection boundary

If not already explicit enough, formalize:

Canonical LocAI Evidence Snapshot
→ CandidateEvidenceProjection
→ Governor Adapter

Different future candidates may receive different safe projections.

Examples:

- Luna cloud candidate receives compact approved text evidence.
- Future local Governor may receive richer local context.
- Candidate with a smaller context window receives stronger aggregation.

Record what was:

- included;
- omitted;
- redacted;
- summarized.

Do not make Candidate Evidence Projection another independent source of truth.

It is a deterministic projection of canonical LocAI evidence.

---

# 31. Decision taxonomy remains candidate-neutral

Do not couple core Governor types to OpenAI Decisions terminology.

Maintain semantic LocAI questions such as:

- route;
- task class;
- model/worker;
- reasoning depth;
- collaboration;
- local sufficiency;
- frontier escalation;
- owner review.

OpenAI adapter may translate these into:

- predicate;
- choice;
- score.

Future candidates may use entirely different inference interfaces.

---

# 32. Abstention remains first-class

Governor candidates must be able to represent:

- insufficient evidence;
- no eligible option;
- owner input required;
- policy conflict;
- unsupported question;
- candidate refusal.

Do not coerce every Governor result into a confident selection.

---

# 33. Hub bounded polish only

Preserve all v6.8 Lane A protocol corrections.

Do not reopen Hub architecture.

Allowed v6.8.1 Hub work:

## 33.1 Full-height workspace shell

Make the central Hub workspace extend through the available viewport height like Decision/Test Lab.

Do not stretch content cards unnecessarily.

The work surface fills the viewport; content sizes naturally.

## 33.2 Preserve existing minor cleanups

Do not regress:

- compact Contained Code Job control;
- redundant pre-run subtext removal;
- Lane A structured-protocol repair;
- mounted Retry Planning;
- host-owned verifier identity;
- repair economics;
- diagnostics retention.

No broad Hub smoke requirement gates the release unless the owner chooses to run one.

---

# 34. Owner-smoke status carried into release

Document current truth:

## Proven by owner smoke in v6.8.0

### Test Lab
Universal Composer navigation:
PASS

### Decision Lab
Seed-case Luna audition:
PASS

Governor correctly handled initial routing/model/reasoning judgments according to owner evaluation.

Current live audition demonstrated:

- actual OpenAI Decisions call;
- real LocAI evidence;
- current readiness awareness;
- spend capture;
- latency capture;
- usage capture;
- local grading.

## Not trustworthy yet

Telemetry-backed Governor evaluation remains:

**UNQUALIFIED pending v6.8.1 evidence-integrity corrections.**

Do not use contaminated historical replay results as Governor-quality evidence.

---

# 35. Targeted qualification

Reuse existing qualification infrastructure.

Do not create a parallel Governor test harness.

Required focused coverage:

1. telemetry self-exclusion;
2. strict historical as-of boundary;
3. downstream outcome self-exclusion;
4. aggregate evidence bounds;
5. Capability Lens/Governor parity;
6. Compare/Roundtable minimum eligibility;
7. integer ordinal validation;
8. Seed anti-leading/rubric integrity;
9. explicit no-production-Governor authority;
10. plan-ID → qualified-ID traceability;
11. human evidence preview;
12. case-level fast grading;
13. Results/Evaluations separation;
14. Preferences numeric editing;
15. Test Lab Enter/Shift+Enter;
16. Test Plan bundling;
17. radial provider/destination derivation;
18. TAI Test-Lab-only isolation;
19. fixed/full-height shell behavior;
20. policy snapshot provenance;
21. capability snapshot provenance;
22. outcome linkage cannot mutate decision-time evidence.

---

# 36. Visual verification

Structural tests do not certify aesthetics.

Builder should verify structurally:

- shared primitives;
- theme tokens;
- responsive layout;
- fixed headers;
- control consistency;
- no obvious overflow;
- reduced-motion hooks.

Owner visual smoke determines visual acceptance.

Report:

**Structural UI PASS**

separately from:

**Owner visual acceptance PENDING/PASS**

---

# 37. Final qualification

Before release:

1. focused v6.8.1 suites pass;
2. existing Governor/Lab suites pass;
3. existing Lane A Hub suites remain green;
4. full typecheck passes;
5. production build passes;
6. existing broad suite passes;
7. one normal release/Bench qualification pass;
8. docs/release notes updated;
9. exact packaged tree fingerprinted;
10. no version drift between qualified tree and package.

Do not repeatedly rerun the entire release suite during development when focused suites are sufficient.

---

# 38. Packaging

Final release:

**LocAI v6.8.1**

Package clean source only.

Exclude:

- `.git`;
- `node_modules`;
- build caches;
- transient logs;
- secrets;
- local runtime state.

Preserve:

- archived Forge/unComfy implementation;
- current docs;
- release notes;
- qualification receipts;
- Governor schema/version documentation;
- Test Lab experiment definitions.

---

# 39. Explicit non-goals for v6.8.1

Do not:

- give Luna production routing authority;
- automatically train Luna from owner grades;
- implement TAI globally;
- promote TAI Companion outside Test Lab;
- replace Gallery controls with Radial Send To;
- promote Universal Composer globally;
- rebuild Hub;
- redesign Test Bench;
- create a second capability registry;
- create a second accounting system;
- build candidate-vs-candidate tournament UI unless trivial groundwork already supports it;
- implement local Governor candidates yet;
- turn About LocAI into another settings administration console.

---

# 40. Release success definition

v6.8.1 is successful when:

- historical Governor evidence no longer leaks future answers;
- Governor evidence is compact, bounded and decision-relevant;
- Governor and Capability Lens share deterministic eligibility truth;
- Seed auditions are less leading and easier to evaluate;
- no Governor production authority is possible;
- every decision preserves exact policy/capability provenance;
- later outcomes can attach without contaminating decision-time evidence;
- Decision Lab can be understood without reading JSON;
- owner grading requires minimal paperwork;
- Results and Evaluations have distinct purposes;
- spend is obvious when money leaves;
- Preferences looks like LocAI rather than a debug form;
- Test Lab supports multiple experiments/plans;
- Radial Send To can be auditioned safely;
- TAI exists as an isolated visual companion experiment;
- About LocAI becomes an engaging crash course;
- Hub remains frozen except for bounded shell polish;
- the release is qualified without rebuilding the qualification apparatus.

---

# 41. Product direction after v6.8.1

Do not implement this section unless separately approved.

The likely next Governor maturation steps are:

- larger owner-graded audition corpus;
- telemetry-backed auditions after evidence-integrity closure;
- candidate comparison;
- local Governor candidate integration;
- calibration analysis;
- advisory Governor recommendations surfaced outside Decision Lab;
- progressively bounded production authority only after sufficient evidence;
- broader TAI interaction experiments promoted from Test Lab.

The architectural principle remains:

> **Models judge. LocAI owns truth, permissions, spend, capability, policy and execution authority.**

Decision Lab proves intelligence.

Test Lab proves interaction.

LocAI decides what is allowed to become production.