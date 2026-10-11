# LocAI v6.8.2 — Labs Interaction Closure, Canonical Surface Chrome, Pricing Honesty & Bounded Runtime Follow-Through

**Plan date:** 2026-10-08  
**Target release:** `6.8.2`  
**Starting baseline:** `LocAI-studio_v6.8.1-corrective.zip`  
**Release character:** bounded corrective + UI/interaction closure  
**Paid/live provider calls by builder:** **FORBIDDEN**  
**Owner live smoke:** permitted only after deterministic qualification  
**Governor production authority:** **NONE — Decision Lab audition only**  
**TAI production authority:** **NONE — Test Lab visual experiment only**  

---

# 0. Executive intent

v6.8.1 landed meaningful backend/corrective work, but owner smoke exposed a mismatch between the quality of the underlying architecture and the quality of several owner-facing interactions.

The core v6.8.1 improvements should be preserved:

- Governor historical evidence integrity;
- shared Capability Lens / Governor eligibility authority;
- bounded telemetry aggregation;
- immutable policy/capability provenance;
- separate post-decision outcome linkage;
- Decision Lab fast-grading foundation;
- shared Roundtable spend-admission correction;
- Hosted Shell scratch/export/retry corrective architecture;
- Test Plans data model;
- Test Lab experiment containment;
- About LocAI content restructuring.

However, several v6.8.1 surfaces remain visibly or functionally incomplete:

- Decision Lab still looks like a custom slab instead of using LocAI's canonical page-header/nav seam;
- Test Lab has header overlap, text-layout issues and hidden plan-bundling workflow;
- Radial Send To was implemented as two disconnected circular button groups rather than a true nested radial interaction;
- TAI Companion can present a blank stage with apparently dead controls;
- OpenAI Decisions pricing is being treated as normal GPT-6 Luna pricing even though `/v1/decisions` has a distinct service price;
- Roundtable economic disclosure is verbose and the visible Unknown-price control conflates distinct permissions;
- at least one Roundtable model is being presented as Unknown-price despite LocAI already carrying a documented text price elsewhere;
- About LocAI improved substantially but still duplicates page-header chrome instead of publishing into the canonical header;
- the topbar `About LocAI` utility still looks like a square/ghost button rather than a LocAI navigation pill;
- Hub still does not actually fill the available viewport in owner smoke despite CSS claiming it does;
- Hub context popovers, especially Recovery · Single-seat, are too cramped for their form controls;
- Hosted Shell corrective tests prove retrieval isolation, but currently overstate what has been proven about the provider's >1,000-file runtime behavior.

v6.8.2 should close these gaps **without reopening the architecture that already improved in v6.8.1**.

The release principle is:

> **Use the canonical LocAI seams that already exist, make experimental interactions actually behave like the concepts being tested, and keep economics/pricing truthful at the exact service boundary.**

---

# 1. Owner-smoke truth entering v6.8.2

## 1.1 What is accepted from v6.8.1

Preserve unless a focused regression proves otherwise:

- v6.8.0 Test Lab Universal Composer owner smoke: PASS;
- v6.8.0 Decision Lab Seed/Luna owner smoke: PASS;
- v6.8.1 Governor evidence-integrity correction;
- v6.8.1 strict historical-as-of filtering and self-exclusion;
- v6.8.1 bounded aggregate Governor evidence;
- v6.8.1 Capability Lens / Governor deterministic eligibility parity work;
- v6.8.1 policy/capability snapshot provenance;
- v6.8.1 post-decision outcome linkage separated from immutable decision-time evidence;
- v6.8.1 Compare/Roundtable participant-count correction;
- v6.8.1 integer ordinal validation;
- v6.8.1 explicit no-production-Governor qualification;
- v6.8.1 Roundtable shared spend-admission semantic correction;
- v6.8.1 Hosted Shell scratch/export/retry implementation direction;
- v6.8.1 Test Plan persistence model;
- v6.8.1 TAI isolation to Test Lab only.

## 1.2 What remains unaccepted

Owner smoke says the following are not ready:

- Radial Send To interaction;
- TAI Companion visualization/liveness;
- Test Lab page composition/header;
- Test Plan discoverability;
- Decision Lab visual hierarchy/header/nav;
- Decision Lab Preferences;
- OpenAI Decisions pricing display/forecast authority;
- Roundtable composer economics presentation;
- Roundtable canonical price resolution for some selectable text models;
- About LocAI header/topbar integration;
- Hub full-height shell;
- Hub context-popover sizing;
- live proof that OpenAI Hosted Shell accepts ordinary >1,000-file build scratch without provider rejection.

These are genuine corrective targets.

---

# 2. Hard scope guardrails

## 2.1 Do not create another megabuild

Do not reopen:

- Governor Protocol architecture;
- Decision Lab candidate abstraction;
- Capability Registry architecture;
- Global Ledger architecture;
- Hub planning protocol;
- Hub economic accounting model;
- Hub recovery model;
- Test Bench architecture;
- Roundtable architecture;
- Gallery architecture;
- provider connection architecture.

Fix the proven owning seams only.

## 2.2 Do not regress v6.8.1 backend corrections

UI/interaction work must not replace or bypass:

- canonical capability queries;
- canonical pricing authority;
- canonical ledger/economic requests;
- Governor evidence projectors;
- immutable decision-time snapshots;
- owner-grade persistence;
- shared inference broker;
- Hosted Shell artifact authority.

## 2.3 No paid builder smokes

Use:

- mocked production-path fixtures;
- mounted UI tests where useful;
- typecheck;
- production build;
- existing Bench/release qualification.

Owner performs:

- live Decisions smoke if desired;
- live mixed-provider Roundtable smoke;
- live Hosted Shell smoke;
- visual interaction acceptance.

---

# 3. Qualification identity rule

For every new v6.8.2 release claim defined in this plan:

> **Use the plan claim ID verbatim as the canonical qualification-manifest ID.**

Do not:

- rename it;
- silently merge it into another claim;
- replace it with an implementation-local name;
- drop it because another test appears adjacent.

One plan claim may have multiple evidence/assertion records beneath it.

Inherited historical claims keep their established IDs.

Final qualification must prove every required v6.8.2 claim exists exactly once and has evidence.

---

# 4. Lane A — Canonical page-header/navigation seam

The source already contains the correct product primitive:

- `LocalSurfaceHeader`
- `PageHeaderNav`

Its own source comment states that Squad and Global Ledger publish local navigation into the canonical page-header row specifically to avoid rendering a second sticky slab inside page content.

v6.8.1 Decision Lab, Test Lab and About LocAI instead implemented their own body-level sticky header surfaces.

That is the wrong seam.

## 4.1 Decision Lab

### Claim: `v682.surface_header.decision_lab.canonical`

Decision Lab must publish:

- Overview
- Cases
- Run
- Results
- Evaluations
- Candidates
- Preferences

through the same canonical page-header navigation mechanism used by Global Ledger and Squad.

Required:

- use `LocalSurfaceHeader` / `PageHeaderNav` or the exact current canonical equivalent;
- use the same nav-pill visual grammar;
- title + local nav live in the canonical header row;
- remove redundant `.dl-header` body slab;
- no blocky white/translucent backdrop band inside Decision Lab content;
- no duplicate sticky navigation layer.

## 4.2 Test Lab

### Claim: `v682.surface_header.test_lab.canonical`

Test Lab must use the same canonical page-header/nav seam.

Experiment-level navigation may appear as header pills where appropriate:

- Universal Composer
- TAI Companion
- Radial Send To

Do not retain a second page-body header that competes with the canonical header.

## 4.3 About LocAI

### Claim: `v682.surface_header.about.canonical`

About LocAI must publish:

- Overview
- Spaces
- How LocAI chooses
- Files & privacy
- Spend & authority
- Preferences
- Road to TAI

through the canonical page-header/nav seam.

Preserve the improved v6.8.1 content.

Do not recreate another custom sticky header implementation.

## 4.4 About LocAI topbar button

### Claim: `v682.topbar.about.nav_pill`

The topbar `About LocAI` affordance should visually use the established LocAI nav-pill grammar rather than a square/rectangular generic ghost utility button.

Preserve its location and behavior unless a direct layout conflict requires a narrow change.

It remains a navigation affordance, not a destructive/action button.

---

# 5. Lane B — Shared full-height workspace shell

Owner smoke still shows Hub failing to consume the available vertical workspace.

Decision/Test Lab demonstrated the intended full-height behavior, but v6.8.1 fixed those pages with page-specific selectors rather than proving one reliable shell contract.

## 5.1 Canonical height chain

### Claim: `v682.workspace_shell.full_height`

Audit the actual mounted DOM/height chain for:

- Hub Mission Control;
- Decision Lab;
- Test Lab;
- About LocAI.

Do not add another blind `height:100%` selector.

Establish/reuse one reliable workspace contract:

```text
app shell
  → main content
    → page mount
      → workspace root
```

Each layer must have the necessary:

- flex behavior;
- `min-height: 0`;
- overflow ownership;
- available-height behavior.

## 5.2 Hub specifically

### Claim: `v682.workspace_shell.hub.full_height`

Mission Control's central work surface must fill the available window height in the same sense as the left rail/right inspector.

Do not vertically stretch natural content cards merely to fill space.

The **workspace/background/scroll owner** fills the viewport.

Content sizes naturally within it.

---

# 6. Lane C — Decision Lab UI closure

The backend/evidence work is stronger than the remaining presentation.

Do not rewrite Governor architecture.

## 6.1 Reduce disclosure/caret dependency

### Claim: `v682.decision_lab.progressive_disclosure`

Use disclosure carets only for genuinely optional advanced/debug material such as:

- raw evidence;
- raw probability distribution;
- immutable provenance;
- advanced question editing.

Do not hide core workflow/navigation/actions behind `<details>`.

Primary choices should use:

- pills;
- segmented controls;
- explicit buttons;
- compact cards.

## 6.2 Preserve human-first evidence/results

Keep:

- human evidence summary before raw JSON;
- case-level fast grading;
- `Looks good`;
- `Something's wrong`;
- sticky case identity;
- Advanced evidence;
- Results/Evaluations separation;
- loud paid-spend receipt.

Polish layout/spacing only where owner smoke shows overlap or inconsistency.

## 6.3 Shared control sizing

### Claim: `v682.decision_lab.controls.consistent`

Normalize:

- select widths;
- text fields;
- note fields;
- buttons;
- row heights;
- spacing.

Tiny enums should remain compact.

Long notes should not monopolize row width until expanded.

Do not allow each native input to choose arbitrary geometry.

---

# 7. Lane D — Decision Lab Preferences redesign

Current source organization improved, but the owner still sees a debug/settings form.

The surface must answer:

> **What does this preference change, and why would I use it?**

## 7.1 Product-oriented grouping

### Claim: `v682.decision_lab.preferences.explained`

Organize preferences into visually distinct cards/sections such as:

1. **How should the Governor optimize?**
2. **When should it spend more?**
3. **How strongly should it prefer local/private work?**
4. **Which providers may it recommend?**
5. **When should it ask me first?**
6. **Advanced local evidence controls**

Each setting gets:

- plain-language title;
- one-sentence consequence;
- current value;
- appropriate visual control.

## 7.2 Decision posture

Keep the useful posture choices:

- Cost conscious
- Balanced
- Quality first
- Fast

Use segmented/pill selection.

Explain the behavior difference.

## 7.3 Privacy/locality

Examples of acceptable copy:

**Prefer local when quality is close**  
When eligible local and cloud options are similarly capable, bias toward local/free work.

**Local only**  
Remove cloud candidates from Governor evidence. Live Luna auditions are unavailable while this is enabled.

## 7.4 Frontier escalation

Explain what the setting means:

> Controls how readily the Governor recommends a more expensive frontier option when a cheaper eligible option may be sufficient.

## 7.5 Telemetry classification maintenance

Current wording such as:

`Erase telemetry classifications`

is implementation-facing.

### Claim: `v682.decision_lab.preferences.retention_copy`

Rename to owner-facing language such as:

**Clear retained routing labels**

Explain:

- what is deleted;
- why the user may want to delete it;
- what is not deleted.

Example:

> Deletes locally retained task classifications used as future Governor evidence. It does not delete chats, project files, provider executions or owner grades.

Destructive action requires explicit confirmation.

## 7.6 Checkbox/dropdown reduction

Do not turn every boolean into a checkbox merely because the storage value is boolean.

Use:

- toggle/switch when it represents an ongoing policy;
- segmented control when values are mutually exclusive;
- destructive button for erase/clear actions;
- select only when it is genuinely the clearest representation.

---

# 8. Lane E — OpenAI Decisions pricing authority

Owner correctly questioned Decision Lab's displayed Luna pricing.

v6.8.1 currently uses ordinary GPT-6 Luna model pricing in Governor economics.

The source currently:

- resolves generic `canonicalTextRates("openai", "gpt-6-luna")`;
- forecasts output exposure;
- describes usage as unpriced unless both input and output are reported;
- may display standard Luna input/output pricing.

That is wrong for `/v1/decisions`.

## 8.1 Current first-party service price

### Claim: `v682.decisions.pricing.service_specific`

As checked against OpenAI's first-party Decisions documentation on 2026-10-08:

For:

`POST /v1/decisions` using `gpt-6-luna`

the service charges:

- **Input:** `$0.10 / 1M tokens`
- **Cache read:** no charge
- **Cache write:** no charge
- **Output:** no charge

Regional-processing premiums and long-context input multipliers may still apply where documented.

This rate is specific to `/v1/decisions`.

Other GPT-6 Luna requests use normal model/service-tier pricing.

## 8.2 Canonical service-specific authority

Do not hardcode a special price in the Decision Lab React component.

Add/reuse a canonical pricing representation capable of expressing:

```text
provider: openai
service/endpoint: decisions
model: gpt-6-luna
unit: input tokens
input: 0.10 / MTok
cached input: 0
cache write: 0
output: 0
effective/source/as-of metadata
```

Decision Lab forecasts, receipts and display must consume this service-specific authority.

Do not mutate the normal GPT-6 Luna Responses/Chat price.

## 8.3 Forecast semantics

### Claim: `v682.decisions.pricing.forecast_input_only`

Decision audition admission forecast should be based on the billable Decisions dimensions.

Do not invent a 512-output-token charge when output tokens are not billed by `/v1/decisions`.

If the endpoint reports `output_tokens: 0`, preserve the receipt.

If future API behavior changes, qualify the service price from first-party documentation instead of silently inheriting generic Luna rates.

## 8.4 Usage settlement

### Claim: `v682.decisions.pricing.settlement`

A Decisions usage receipt can be priced when valid input usage is known.

Do not require nonzero/known output tokens merely to price the request if the documented service charges input only.

Display:

- actual input tokens;
- actual Decisions spend;
- any regional/long-context multiplier when applicable;
- source/as-of provenance.

---

# 9. Lane F — Test Lab composition / workflow cleanup

## 9.1 Header overlap

### Claim: `v682.test_lab.layout.no_header_overlap`

Remove the overlapping experiment box/header condition.

The experiment pane/content must begin below the canonical page header.

Do not solve with fragile negative margins.

## 9.2 Text presentation

Review Test Lab owner-facing copy for:

- long explanatory strings;
- awkward wrapping;
- low-contrast helper text;
- unnecessary engineer-facing wording.

Prefer short primary copy + contextual help.

## 9.3 Test Plan action discoverability

Current source renders `<TestPlans/>` as a `<details>` block at the top of the workspace.

That makes the central owner workflow ironically hidden behind another caret.

### Claim: `v682.test_lab.bundle_action.visible`

Add a visible lifecycle action:

**Bundle experiments**

next to:

- Save notes
- Mark owner-tested
- Promote — create plan

The action opens/creates/selects a Test Plan.

Do not require opening a disclosure section to discover Test Plans.

## 9.4 Distinguish Promote from Bundle

Keep semantics explicit:

**Promote — create plan**
- creates a proposal for later production implementation of this experiment.

**Bundle experiments**
- groups multiple Test Lab experiments into a local owner-evaluation plan.
- does not promote or install anything.

The button copy/help must make this distinction clear.

## 9.5 Test Plan editor presentation

The full plan editor may appear in:

- modal/sheet;
- side panel;
- dedicated bounded section;

but it should not permanently occupy the top of every experiment.

Avoid another large raw form.

---

# 10. Lane G — Radial Send To functional redesign

The v6.8.1 implementation does not match the requested interaction model.

Current source creates:

- one circular provider button group;
- a separate circular destination button group.

This is not a nested radial menu.

The owner reference image is a **behavioral guideline**, not a pixel-perfect skin.

## 10.1 Required interaction model

### Claim: `v682.radial.nested_spatial_menu`

Create one coherent radial control anchored around the selected/dropped asset.

Conceptually:

```text
             provider ring
         /       |       \
      xAI     OpenAI    Gemini
       |
       └── active provider sector
              ↓
         second-level options
      t2i / i2i / multi / r2v / i2v ...
```

Requirements:

- one center anchor;
- providers occupy first-level sectors/wedges or clearly radial positions;
- hover/focus highlights provider using its canonical provider accent;
- activation has a restrained glow;
- the provider's child destinations extend/fan/slide outward from that provider sector;
- moving from provider to child options feels spatially continuous;
- Escape/back returns one level;
- keyboard navigation has a deterministic equivalent;
- touch behavior remains usable;
- reduced-motion mode keeps hierarchy without animation dependence.

Do not implement two disconnected circles.

## 10.2 Provider colors

### Claim: `v682.radial.provider_accents`

Use existing LocAI provider accent/tint authority.

Do not invent arbitrary radial colors.

Provider hover/active state should visibly inherit that provider's color identity.

## 10.3 Destination eligibility semantics

The v6.8.1 source filters the registry around destinations that can consume a source image.

That is too narrow.

### Claim: `v682.radial.generate_family_complete`

The first-level provider should appear if that provider has a real Generate surface.

The second level should show the provider's **real supported Generate family**, not only image-prefill consumers.

Example xAI may include, where production routes actually exist:

- text-to-image;
- image-to-image;
- multi-turn editing;
- reference-to-image;
- reference-to-video;
- image-to-video;
- other qualified xAI Generate tabs.

A dropped/source image affects **prefill behavior**, not whether unrelated valid Generate tabs exist.

For an option that cannot consume the source image:

- keep the destination available if it is a real Generate route;
- label that the source image will not be carried/prefilled;
- do not pretend the destination does not exist.

## 10.4 Provider with zero usable routes

### Claim: `v682.radial.provider_visibility`

Do not render a provider as an active first-level option if all of its derived production routes are unavailable/unsupported in the current product state.

No dead first-level provider.

## 10.5 Gallery/Collections source

Preserve:

- drag/drop;
- file picker;
- Gallery/Collections source selection.

Do not auto-send or auto-generate.

Navigation/prefill remains explicit and safe.

## 10.6 Linear fallback

Keep a deterministic list fallback for:

- keyboard/accessibility;
- small viewport;
- reduced spatial fit;
- renderer/layout failure.

The list must reflect the same canonical provider/destination registry as the radial view.

---

# 11. Lane H — TAI Companion liveness and visible reactivity

TAI currently mounts as a dark/blank stage in owner smoke.

Controls remain visible but no useful animation/reaction is observed.

This is a failed experiment state, not an acceptable “minimal visualization.”

TAI remains Test-Lab-only.

## 11.1 First-frame/liveness contract

### Claim: `v682.tai.first_frame_liveness`

TAI must prove that the visualization rendered a valid first frame.

Add a bounded liveness signal such as:

- renderer initialized;
- first frame completed;
- animation loop healthy.

If the visualization does not produce a valid frame within a bounded time or throws inside the render loop:

- do not leave a silent black rectangle;
- surface an explicit diagnostic/fallback state;
- preserve controls where recovery is possible.

## 11.2 Catch runtime-frame failures

Current error handling must cover errors that occur after initial import/constructor success.

Capture failures from:

- render loop;
- scene update;
- resize;
- WebGL/context loss;
- event reaction pipeline.

Fallback must be visible and honest.

## 11.3 Controls must produce observable effects

### Claim: `v682.tai.controls.observable`

Controls such as:

- volatility;
- calm motion;
- quality;
- reaction rehearsal;
- other existing dials/toggles

must produce immediately observable visual state changes in a deterministic rehearsal mode.

A control that changes React state but has no perceptible effect fails the experiment.

## 11.4 Rehearsal mode

Provide a small explicit rehearsal set to prove the visual language without waiting for external events:

- settle/rest;
- route resolved;
- provider highlighted;
- Governor audition start;
- Governor audition complete;
- handoff/escalation pulse.

These events remain Test-Lab-local.

They must not trigger production actions.

## 11.5 Spatial modes

Preserve and qualify:

- full experiment view;
- expanded/full-size;
- minimized corner companion;
- restore;
- close.

Minimized TAI should remain visually alive while another Test Lab experiment is active.

## 11.6 Performance/accessibility

Preserve:

- reduced motion;
- background throttling/pause;
- adaptive quality;
- bounded CPU/GPU use;
- light/dark compatibility.

Do not overengineer the scene before proving basic liveness.

---

# 12. Lane I — Roundtable composer economics cleanup

v6.8.1 fixed the shared economic semantics, but the owner-facing composer now exposes a long sentence of implementation detail.

That is not acceptable.

## 12.1 Remove redundant economics paragraph

### Claim: `v682.roundtable.composer.economics_compact`

Remove the verbose inline sentence such as:

```text
5 seats · 4 known-price · 1 Unknown-price (...) · known estimate ... · hosted tools ...
```

from the main composer chrome.

The owner does not need an accounting paragraph on every turn.

Keep detailed economics available through tooltip/popover/advanced disclosure where useful.

## 12.2 Unknown-price pill

### Claim: `v682.roundtable.composer.unknown_price_pill`

When one or more configured seats have genuinely Unknown **base text pricing**, show one compact composer pill beside the existing composer-option pills:

**Allow Unknown Price Seats**

Behavior:

- off by default under strict ceiling policy unless existing owner policy says otherwise;
- active/selected visual state when enabled;
- hover/focus tooltip/popover lists exactly which seats are Unknown;
- show speaker/provider/model and reason;
- no raw internal IDs unless needed for disambiguation.

Example hover:

```text
Unknown-price seats
• GLM · glm-5.3-flash — canonical text rate unresolved
```

If zero seats are Unknown, hide the pill.

## 12.3 Do not conflate Unknown base pricing with hosted-tool exposure

Current v6.8.1 `allowUnknownPrice` behavior also authorizes unpriced hosted tools.

Split these concepts.

### Claim: `v682.roundtable.policy.unknown_price_not_tool_authority`

`Allow Unknown Price Seats` controls only genuinely Unknown **base model inference pricing**.

It must not silently pre-authorize unresolved hosted-tool spend.

Hosted-tool cost policy remains enforced at the tool boundary.

If a hosted tool is actually requested and cost cannot be bounded:

- use the existing owner Unknown/unresolved tool policy;
- ask/allow/deny according to that policy;
- record unresolved exposure if dispatched.

Do not overload one checkbox/pill with two permissions.

## 12.4 Known estimate

A compact known estimate may remain if it fits the existing composer-option grammar.

Do not render Unknown as `$0`.

Do not flood the composer with tool-count/token-count diagnostics unless the owner explicitly opens detail.

---

# 13. Lane J — Roundtable canonical pricing audit

Owner is correct to question why normal text-interaction seats are Unknown-price.

The current v6.8.1 source contains a concrete example:

`GLM-5.3-Flash` in `providerProfiles.ts` carries documented text pricing:

- input: `$0.15 / MTok`
- cached input: `$0.03 / MTok`
- output: `$0.50 / MTok`

But `canonicalTextRates()` resolves through exact contracts / canonical registry authorities and does not currently resolve that profile row.

Therefore Roundtable can truthfully say “Unknown” according to the canonical resolver while another LocAI data surface already holds a documented rate.

That is a data-authority split.

## 13.1 One canonical text-pricing truth

### Claim: `v682.pricing.roundtable.canonical_text_rates`

Audit every currently selectable Roundtable text model.

For any model where LocAI already has verified/documented first-party text rates:

- migrate/bind that rate into the canonical exact pricing authority used by `canonicalTextRates`;
- make other display/profile surfaces consume or reference that canonical authority;
- do not preserve duplicate independent rate tables.

For GLM specifically:

- verify the existing first-party provenance/date;
- if still valid, qualify it into the canonical pricing registry/contract path;
- if provenance is stale or insufficient, re-verify first-party Z.ai pricing before promoting it to canonical;
- do not simply special-case Roundtable.

## 13.2 Unknown should mean genuinely Unknown

### Claim: `v682.pricing.unknown_semantics`

After the audit:

A seat appears Unknown only when LocAI genuinely lacks a qualified canonical base text price for the exact model/service.

Unknown may still occur for:

- newly discovered model;
- undocumented model;
- region-specific unresolved price;
- provider service with no qualified rate.

Do not infer neighbor/family rates.

## 13.3 Permanent parity test

For every standard selectable Roundtable text seat with a canonical first-party price:

- `canonicalTextRates` resolves it;
- Roundtable preflight sees the same rate;
- shared broker sees the same rate;
- Global Ledger Published Pricing references the same authority.

One model ID, one rate authority.

---

# 14. Lane K — About LocAI polish

The v6.8.1 content/presentation is substantially better and should not be redesigned again.

Only bounded corrective polish:

- canonical header/nav seam from Lane A;
- topbar About button becomes nav-pill visual grammar;
- verify full-height workspace shell;
- keep content readable and visual;
- remove any remaining unnecessary dropdown/checkbox presentation where a simple pill/segmented control is clearer.

Do not replace the improved content with another rewrite.

---

# 15. Lane L — Hub context-popover sizing contract

Owner smoke shows `Recovery · Single-seat` opening a popover that is too cramped for its contents/menus.

Existing context popovers already have viewport placement logic, but they use a mostly one-size-fits-all width and the placement path is not consistently content-aware.

## 15.1 Adaptive popover sizing

### Claim: `v682.popover.adaptive_size`

Define/reuse a small sizing contract for owner popovers:

- `compact` — brief read-only text;
- `standard` — normal lists/actions;
- `form` — selects, inputs, multi-row controls;
- `wide` — dense diagnostic/configuration content.

Exact names may differ.

Rules:

- always clamp to viewport;
- flip above/below when needed;
- keep internal scroll when height is constrained;
- form controls use sensible available width;
- select/dropdown controls must not be squeezed into unreadable columns;
- no popover extends offscreen;
- no popover becomes enormous merely because it contains long text.

## 15.2 Recovery popover

### Claim: `v682.popover.recovery.form_fit`

`Recovery · Single-seat` must use a form-appropriate size when it contains menus/options.

The owner should be able to read:

- assigned worker;
- alternate/retry policy;
- eligibility;
- output allowance;
- any select/menu controls

without a cramped narrow column.

## 15.3 Apply the rule beyond one popover

Audit modified/common popover surfaces for the same class of issue.

Do not individually hardcode random widths per component.

Prefer:

- shared size tokens;
- shared placement helper;
- shared viewport clamping.

This is a UI primitive correction, not a full popover-system rewrite.

---

# 16. Lane M — Hosted Shell corrective qualification honesty

Do not discard the v6.8.1 Hosted Shell correction.

Its architecture is directionally correct:

- disposable scratch instruction;
- explicit export boundary;
- scoped retrieval;
- pagination;
- interactive-web export semantics;
- dirty-runtime retirement after ambiguous dispatch.

However, the strongest current regression claim overstates what the mocked test proves.

The fake provider can synthesize thousands of scratch files **after accepting the request**, but that does not prove the real OpenAI Hosted Shell service will accept a container with >1,000 files if the provider's limit counts the entire runtime.

## 16.1 Qualification wording

### Claim: `v682.hosted_shell.qualification.honest`

Rewrite qualification evidence so deterministic tests claim only what they actually prove:

They may prove:

- scratch and export paths are logically separated;
- `node_modules` is outside the declared artifact export;
- retrieval ignores unrelated scratch;
- pagination works;
- declared outputs are retrieved;
- ambiguous dirty runtime is retired.

They may **not** claim:

> real OpenAI Hosted Shell successfully supports >1,000 build scratch files

until owner live smoke proves the provider behavior.

## 16.2 Owner live gate remains pending

Record:

**OpenAI Hosted Shell large-build runtime compatibility: OWNER LIVE SMOKE PENDING**

Do not block deterministic package creation on a paid provider smoke, but do not falsely mark it empirically proven.

## 16.3 Do not weaken the correction

Do not:

- put npm back into `/mnt/data`;
- broaden artifact retrieval;
- reuse ambiguous dirty runtimes;
- raise provider limits;
- ban npm.

---

# 17. Cross-cutting interaction rules

## 17.1 Caret rule

### Claim: `v682.ui.disclosure_rule`

A caret/disclosure may hide:

- raw technical evidence;
- optional diagnostics;
- advanced configuration.

A caret/disclosure must not be required to discover:

- a primary page;
- a primary action;
- Test Plan creation/bundling;
- owner approval;
- experiment selection;
- common policy selection.

## 17.2 Popover rule

Popovers should be:

- context-sensitive;
- sized for their content class;
- viewport-clamped;
- dismissible by Escape/outside click where appropriate;
- keyboard reachable;
- internally scrollable rather than offscreen.

## 17.3 Pill/nav rule

Use the existing LocAI pill grammar for:

- page-local navigation;
- compact owner policy toggles;
- topbar navigation utilities where appropriate.

Do not create near-copy pill CSS per page.

## 17.4 Experimental UI must visibly function

An experiment is not “implemented” because its shell mounts.

For owner-facing Test Lab experiments:

- the defining interaction must be demonstrable;
- controls must have perceptible effect;
- failure/fallback must be visible;
- dead/blank experimental states are failures.

---

# 18. Preserve Governor evidence work

No broad Governor changes in v6.8.2.

Regression-protect:

### Claim: `v682.governor.v681_integrity_preserved`

- strict `< evidenceAsOf` historical evidence;
- sourceRef self-exclusion;
- downstream outcome exclusion;
- bounded telemetry aggregates;
- Capability Lens parity;
- policy snapshot provenance;
- capability snapshot provenance;
- post-decision outcome linkage;
- advisory-only authority;
- local owner grades;
- Seed evidence integrity.

Do not let UI/pricing changes regress these.

---

# 19. Preserve Roundtable shared economics fix

The v6.8.1 source correctly moved the core correction into shared admission rather than provider-specific Roundtable exceptions.

Regression-protect:

### Claim: `v682.roundtable.shared_admission_preserved`

- provider wire shape alone cannot make semantically equivalent known-cost turns differ in admission;
- known base inference remains distinct from potential hosted-tool exposure;
- one Unknown-price seat does not block known seats;
- unresolved hosted-tool exposure is handled at invocation/policy boundary;
- hard ceiling remains hard over known spend/reservations.

The v6.8.2 composer/pill changes are presentation + permission separation, not a rollback.

---

# 20. Focused $0 regression requirements

Create/reuse focused tests for the exact production seams below.

## 20.1 Canonical surface headers

### `v682.surface_header.decision_lab.canonical`
Mounted Decision Lab publishes local nav through canonical page-header slot and does not render duplicate body nav slab.

### `v682.surface_header.test_lab.canonical`
Mounted Test Lab does the same.

### `v682.surface_header.about.canonical`
Mounted About does the same.

### `v682.topbar.about.nav_pill`
About topbar affordance uses established navigation-pill class/primitive and still navigates correctly.

## 20.2 Full-height shell

### `v682.workspace_shell.full_height`
Verify the shared flex/min-height/overflow chain exists for modified surfaces.

### `v682.workspace_shell.hub.full_height`
Mounted Hub owns the available workspace/scroll surface rather than collapsing to content height.

Do not claim pixel-perfect visual height from jsdom; owner visual smoke remains required.

## 20.3 Decisions pricing

### `v682.decisions.pricing.service_specific`
Decisions pricing authority is separate from normal Luna pricing.

### `v682.decisions.pricing.forecast_input_only`
Forecast does not bill fictitious Decisions output/cache dimensions.

### `v682.decisions.pricing.settlement`
A valid Decisions usage receipt with input tokens and zero output prices correctly.

## 20.4 Decision Preferences

### `v682.decision_lab.preferences.explained`
Critical preference controls render consequence/help copy.

### `v682.decision_lab.preferences.retention_copy`
Local routing-label erase action uses owner-facing copy + confirmation.

## 20.5 Test Plan action

### `v682.test_lab.bundle_action.visible`
`Bundle experiments` is a visible lifecycle action without opening a disclosure.

Promote and Bundle remain semantically distinct.

## 20.6 Radial Send To

### `v682.radial.nested_spatial_menu`
Provider selection and child destination hierarchy live in one nested radial state machine.

### `v682.radial.provider_accents`
Active/hover provider uses canonical accent token.

### `v682.radial.generate_family_complete`
Registry includes real Generate destinations even when a specific destination cannot consume the source image.

### `v682.radial.provider_visibility`
No provider appears active if it has zero real usable Generate routes.

Test keyboard/back/linear fallback and zero auto-send.

## 20.7 TAI

### `v682.tai.first_frame_liveness`
Renderer reports first-frame success or explicit fallback/error.

### `v682.tai.controls.observable`
Rehearsal events/control changes update scene/model state measurably.

Mounted structural test may verify state/renderer events; owner visual smoke verifies actual perceptibility.

## 20.8 Roundtable composer

### `v682.roundtable.composer.economics_compact`
Verbose inline economics paragraph is absent from normal composer chrome.

### `v682.roundtable.composer.unknown_price_pill`
Pill appears only when genuinely Unknown base-price seats exist and reveals exact seats/reasons on hover/focus.

### `v682.roundtable.policy.unknown_price_not_tool_authority`
Unknown base-price permission does not pre-authorize unresolved hosted-tool spend.

## 20.9 Pricing parity

### `v682.pricing.roundtable.canonical_text_rates`
Known first-party Roundtable text rates resolve through canonical authority.

### `v682.pricing.unknown_semantics`
Unknown is preserved only for genuinely unresolved exact price identity.

Add GLM regression after its canonical provenance is qualified.

## 20.10 Popovers

### `v682.popover.adaptive_size`
Shared context popover supports bounded size variants/viewport clamping.

### `v682.popover.recovery.form_fit`
Recovery popover uses a form-suitable width and bounded vertical scroll.

## 20.11 Hosted Shell qualification

### `v682.hosted_shell.qualification.honest`
Mock tests no longer claim provider-enforced >1,000-file compatibility; owner live smoke remains explicit.

## 20.12 Preservation

### `v682.governor.v681_integrity_preserved`
v6.8.1 Governor integrity regressions remain green.

### `v682.roundtable.shared_admission_preserved`
v6.8.1 shared admission regressions remain green.

---

# 21. OpenAI pricing source note

The builder may use first-party OpenAI documentation only for the Decisions pricing correction.

As checked 2026-10-08:

- OpenAI Decisions guide states `/v1/decisions` with GPT-6 Luna charges `$0.10 / 1M input tokens`;
- no cache-read, cache-write or output-token charge applies to Decisions;
- normal GPT-6 Luna model pricing remains separate;
- regional processing / long-context input adjustments may apply where documented.

Do not perform broad model/pricing re-research.

Update canonical source/as-of provenance accordingly.

---

# 22. Documentation / release-note requirements

Update relevant docs and release notes with concise owner-facing truth.

Document:

- canonical Lab/About header integration;
- Decisions-specific pricing correction;
- Radial Send To experiment reworked as nested radial hierarchy;
- TAI first-frame/fallback/liveness correction;
- Test Plan bundling made visible;
- Roundtable Unknown-price control simplified and separated from hosted-tool permission;
- canonical pricing reconciliation for GLM/other affected Roundtable text seats;
- Hub full-height shell correction;
- adaptive context-popover sizing;
- Hosted Shell deterministic qualification scope clarified; owner live runtime compatibility still pending.

Do not write release notes as though:

- TAI is production;
- Radial Send To replaced Gallery;
- Governor gained production authority;
- Hosted Shell live smoke passed before the owner runs it.

---

# 23. Explicit non-goals

v6.8.2 does **not**:

- promote Radial Send To to Gallery production;
- promote Universal Composer globally;
- place TAI outside Test Lab;
- give TAI tools, routing or spend authority;
- give Luna production routing authority;
- redesign Governor Protocol;
- redesign Roundtable;
- redesign Hub planning/execution architecture;
- rewrite accounting;
- replace Capability Registry;
- rebuild Global Ledger;
- create a new pricing registry;
- run paid provider tests;
- certify real Hosted Shell >1,000-file behavior from mocks;
- add a second page-header/nav system.

---

# 24. Owner re-smoke checklist

After deterministic qualification passes, owner smoke should be intentionally small.

## A. Decision Lab visual smoke

Verify:

- canonical header row;
- nav pills look/behave like Global Ledger/Squad;
- no white/body slab;
- Preferences are understandable without implementation knowledge;
- dramatically fewer unnecessary carets;
- Decisions pricing reads as service-specific input-only pricing;
- previous audition/evaluation data remains intact.

No paid audition required merely for visual acceptance.

## B. Test Lab shell

Verify:

- no header/experiment overlap;
- Bundle experiments is visible next to lifecycle actions;
- Test Plan behavior is distinct from Promote;
- text wraps/reads cleanly.

## C. Radial Send To

Use one dropped/Gallery image.

Verify:

- providers form one coherent first radial layer;
- provider accent/glow appears on hover/focus;
- child Generate options fan/slide outward from the selected provider;
- xAI shows its qualified Generate family, not just image-prefill consumers;
- selecting a non-image-prefill destination clearly says source will not carry;
- back/Escape works;
- no generation auto-sends.

## D. TAI Companion

Verify:

- visible first frame;
- scene is not blank;
- motion is visibly alive;
- volatility/calm/quality/rehearsal controls visibly change behavior;
- minimize to corner;
- switch to another experiment;
- TAI remains alive;
- restore/expand/close;
- reduced motion remains coherent.

## E. Roundtable

Before paid turn:

- inspect Unknown-price pill;
- hover shows exact Unknown seats;
- verify known models no longer appear Unknown merely because another profile table owns the price;
- pill does not authorize hosted tools.

Then one small mixed-provider turn.

Verify:

- known-price seats run under known estimate;
- one genuinely Unknown seat follows policy independently;
- provider wire shape does not cause admission mismatch;
- no verbose economics paragraph pollutes composer.

## F. Hub visual shell

No provider call required.

Verify:

- Mission Control fills available window height;
- Recovery · Single-seat popover is sensibly sized;
- dropdowns/menus inside popover have room;
- popover remains viewport-bound at narrower window sizes.

## G. Hosted Shell live gate

Only after all deterministic Hub Hosted Shell tests are green:

Run one bounded interactive-web/npm smoke.

This is the **only** way to promote the claim that real OpenAI Hosted Shell accepts the new scratch/export behavior under the provider's actual file-count enforcement.

If it fails:

- stop;
- preserve receipts/logs;
- do not loop paid retries.

---

# 25. Final qualification

Before packaging:

1. all new verbatim `v682.*` claims accounted for;
2. focused suites pass;
3. inherited v6.8.1 Governor integrity suites pass;
4. inherited shared Roundtable admission suites pass;
5. Hosted Shell deterministic corrective suites pass with honest claim wording;
6. full typecheck passes;
7. production build passes;
8. existing broad permanent suites pass;
9. one normal release/Bench qualification pass;
10. no paid provider calls by builder;
11. docs/release notes updated;
12. package fingerprinted;
13. qualified tree == packaged tree.

Report owner-live/visual status separately from deterministic qualification.

---

# 26. Release success definition

v6.8.2 earns release when all of the following are true:

> **Decision Lab, Test Lab and About use LocAI's canonical header/nav system rather than custom slabs.**

> **Decision Lab Preferences explains policy consequences instead of exposing a debug form.**

> **OpenAI Decisions uses its real endpoint-specific pricing authority rather than generic Luna pricing.**

> **Radial Send To behaves like a real nested radial interaction with provider identity and second-level Generate destinations.**

> **TAI renders, moves, reacts, fails visibly instead of silently, and remains Test-Lab-only.**

> **Test Plan bundling is a visible owner action rather than a hidden disclosure.**

> **Roundtable shows one compact Unknown Price Seats pill only when needed, tells the owner exactly who is Unknown, and does not conflate Unknown base pricing with hosted-tool authority.**

> **Selectable text models with verified first-party pricing resolve through one canonical pricing authority.**

> **Hub fills the viewport and common popovers are sized for the controls they contain.**

> **Hosted Shell qualification says only what deterministic tests truly prove, with real provider file-count compatibility left to owner live smoke.**

> **No existing v6.8.1 Governor evidence or shared economic safety correction regresses.**

---

# 27. Product principle

v6.8.1 proved that the architecture can become more trustworthy.

v6.8.2 should make the interactions deserve that architecture.

> **One canonical truth for capability and price. One canonical shell for navigation. Experimental UI must actually behave like the experiment. Advanced machinery stays available without making the owner operate the machinery directly.**
