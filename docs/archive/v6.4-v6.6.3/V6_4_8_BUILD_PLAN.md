# LocAI v6.4.8 — No-Split Acceptance Recovery + Mission Control Maturity Build Plan

**Target version:** `v6.4.8`  
**Baseline:** the complete packaged `v6.4.7` build supplied by the owner  
**Release character:** forward build, not a bugfix-only pass  
**Build policy:** **NO SPLIT RELEASES**  
**Paid-provider policy:** **NO PAID API CALLS BY THE BUILD WORKER**  
**Owner smoke:** manual/live smoke is performed by the owner after packaging  
**Strategic target:** leave LocAI ready for `v6.5`, where the Hub benchmark becomes a real multi-agent proofreading/editorial job over the owner’s book — halfway between **behold** and **Behold**.

---

# 0. READ THIS FIRST — EXECUTION CONTRACT

This plan is intentionally explicit because previous builds lost time and quality through scope drift, speculative audits, static-test overconfidence, and partial packaging.

## 0.1 Build exactly this plan

- Start from the supplied **complete v6.4.7 package**.
- Do **not** revert to an earlier checkpoint or reconstruct from memory.
- Do **not** conduct a new product/codebase audit.
- Do **not** re-research provider APIs whose contracts are already stated here unless the current implementation directly contradicts the supplied contract.
- Do **not** “improve” adjacent systems because they look dated.
- A discovered non-blocking issue goes into `FOLLOWUPS.md`; it is not an invitation to fix it.
- Do **not** refactor proven provider transports, Projects memory authority, prepared retrieval, Gallery archive semantics, xAI creative transports, or other stable systems unless this plan explicitly requires touching them.
- No paid provider calls.
- No autonomous owner-style browser smoke.
- Validation performed by the build worker is limited to deterministic/local tests, targeted fixtures, typecheck, and production build.
- Static/source tests may protect a contract, but **must never be described as proof of runtime geometry or provider success**.
- Maintain `BUILD_STATE.md` continuously with a single explicit `NEXT ACTION`.
- If the work exceeds one session, checkpoint and **resume the same v6.4.8 build**. Do not package a partial version under another version number.
- **NO SPLIT.** v6.4.8 is not to become v6.4.8 + v6.4.9 because of session length.
- When every gate below is complete: update truth docs/release notes, archive superseded docs, bump version, build, package the complete ZIP, report owner-smoke items, and stop.

## 0.2 Product boundaries

Keep these concepts distinct:

- **Projects:** persistent work/context/source authority.
- **Roundtable:** several intelligences reasoning together over shared material.
- **Hub / Mission Control:** plan, execute, inspect, verify, accept, and learn from jobs.
- **Squad:** Hub model/role depth chart, recommendations, role presets, repository/job presets.
- **Compare:** independent same-task comparison.

The book/editorial benchmark is **one workflow**, not the identity of Projects, Roundtable, or Hub. Editorial behavior must be implemented as presets/stances/jobs/roles, never by turning general-purpose workspaces into “book mode.”

---

# 1. OWNER-PROVEN v6.4.7 TRUTH — DO NOT RE-LITIGATE

The following has already been live-smoked by the owner.

## 1.1 PASS — prepared Deep Work retrieval is production-active

Two owner smokes proved both branches of the shared retrieval selector.

**Prepared DOCX path**
- production `search_sources` reported a prepared index for `LocAI_Audit_Report_v5.4.1.docx`;
- indexed blocks/locators were returned;
- the model read only the smallest relevant range;
- the requested Kimi-retirement answer was correct.

**Unprepared legacy text path**
- production `search_sources` reported `SMOKE.md: not prepared — raw text search`;
- raw fallback was explicit;
- the minimal matching line was read;
- the correct date was returned.

Therefore:

> **Prepared retrieval is owner-proven. Do not redesign or refactor the retrieval selector in v6.4.8.**

Allowed adjacent work: surface its persisted preparation state in the UI.  
Not allowed: new chunking algorithms, new retrieval engine, semantic-store migration, Docling integration, or another “prepared search” implementation.

## 1.2 PASS — DOCX Original preview

`docx-preview`/the current DOCX Original path works. Preserve it.

## 1.3 PASS — Preview “Jump to”

The Preview heading/navigation selector now works. Preserve it.

## 1.4 PASS — Roundtable Editorial Review + Launch stance exists

The stance landed and contains the intended evidence-first editorial instruction plus Builder/session-note direction.

The **stance prompt exists**. v6.4.8 finishes assignment/visibility and shared model-configuration behavior; do not rewrite the stance into a different product.

## 1.5 PASS — core Hub cheap single-role job can execute and write an artifact

Owner Qwen smoke proved a cheap Hub job can:
- plan;
- run;
- write `SMOKE.md`;
- enter Review;
- be inspected;
- complete;
- update spend/telemetry.

Mission Control still needs UX/state maturity. Do not rebuild the executor because the cockpit needs work.

---

# 2. RELEASE-BLOCKING RECOVERY — GENERATE SCROLL CONTRACT

## 2.1 Current owner result: FAIL

v6.4.7 still does **not** restore the required Generate scrolling behavior.

Earlier work removed known inline authorities from `ResultPanel` and the ResultStage media wrapper. Those changes were real, but owner smoke proved they were **necessary and insufficient**.

The old v6.4.4 `bounded` fixture encoded the wrong product behavior and was correctly superseded. The problem now is that another runtime layout ancestor still constrains/clips the generated result.

## 2.2 Required RCA — no speculative CSS patch

Trace the **computed production layout chain** from the Generate central workspace through every relevant shell/result node.

Inspect every element contributing any of:

- `height`
- `max-height`
- `min-height`
- `flex`
- `flex-basis`
- `flex-grow`
- `flex-shrink`
- `overflow`
- `overflow-y`
- absolute/fixed positioning
- containment
- grid row sizing

Likely chain includes, but is not limited to:

`generation workspace → central page/shell → result stage → ResultPanel → media/result body → composer clearance`

Do not assume the remaining owner is in `ResultPanel.tsx`.

## 2.3 Final scroll authority contract

There must be **one vertical scroll owner**:

> **the central Generate workspace/page area**

Required behavior:

- Result cards/panels are **not vertical scrollports**.
- Media/result bodies are **not vertical scrollports**.
- No 1px/micro-scroll region.
- No “scroll the image and suddenly only see its bottom.”
- Generated result layout grows naturally with the result.
- The central area can scroll enough to reveal the entire result.
- The floating/bottom composer remains clear and usable.
- A tall/large result cannot disappear behind the composer.
- A small result does not create unnecessary dead height.
- Wheel/trackpad scrolling over the result still scrolls the central workspace rather than getting trapped inside the result.
- Provider-specific result sizing remains supported.

## 2.4 Coverage

Protect at minimum:

1. **legacy xAI Text → Image** — canonical historical behavior;
2. **Z.ai/GLM Image**;
3. **Alibaba/Qwen Image**.

The shared fix should naturally cover other ResultStage consumers, but do not redesign unrelated creative pages.

## 2.5 Deterministic coverage

Replace stale tests with assertions for the new contract:
- no nested result `overflow-y: auto/scroll`;
- no inline height/overflow authority that defeats the shell;
- shared Generate surfaces consume the same layout contract.

Do not claim these tests prove browser geometry. Add the owner smoke to the release checklist.

---

# 3. PREVIEW — PDF ORIGINAL REPAIR, DOCX/JUMP-TO PROTECTION

## 3.1 Current truth

- DOCX extraction: PASS.
- DOCX Deep Work: PASS.
- DOCX Original visual preview: PASS.
- PDF extraction: PASS.
- PDF Deep Work: PASS.
- Preview Jump-To: PASS.
- **PDF Original visual preview: FAIL** — owner sees the broken-document/sad-file canvas instead of the original PDF.

## 3.2 Scope

Repair **only Original PDF rendering** and Preview chrome resilience.

Do not alter:
- PDF text extraction;
- DOCX extraction;
- Deep Work chunk creation;
- prepared retrieval;
- source authority;
- the working DOCX renderer.

## 3.3 PDF Original contract

“Original” exists as a visual sanity check that local extraction/preparation did not mangle the source.

Required:
- render the local preserved PDF bytes;
- no provider upload;
- no cloud conversion;
- no Docling;
- no LLM;
- no network requirement;
- support multi-page source inspection;
- retain Download Original;
- retain Rendered/Text modes;
- preserve working Jump-To where applicable.

Implementation direction:
- first reuse any already-present local PDF renderer if one exists;
- if the current native object/iframe path is the failure source and no robust renderer exists, use a narrow local `pdfjs-dist`-style browser renderer rather than changing extraction;
- correct MIME/object-URL lifecycle and revoke URLs safely;
- do not introduce a second source store.

## 3.4 Preview chrome/display rules

Preserve the resize affordance the owner discovered.

Also:
- close control must remain reachable in pinned and unpinned settings-rail states;
- place the close control on the **left side of Preview chrome** in the agreed Mac-like position;
- Preview may resize, but must not hide its own essential controls;
- settings siderail and Preview cannot visually fight for the same control space.

## 3.5 Prepared-state visibility

The source row currently exposes a `Deep Work` action but not the persisted state that v6.4.7 proved survives across versions/sessions.

Add a compact state indicator, e.g.:

- `Prepared · Long-form · 3 chunks`
- `Prepared · General · 4 chunks`
- `Not prepared`
- `Stale`

Tooltip/details may show:
- preparation mode;
- chunk count;
- prepared timestamp;
- stale reason/hash mismatch.

Do **not** turn each source row into a dashboard.

---

# 4. INTERACT SHARED RAIL — REMOVE DEBUG TEXT + FINISH MODEL CONTRACT

## 4.1 Current visible defect

DeepSeek, GLM, and Qwen Interact rails visibly render a large implementation comment beginning with text equivalent to:

`v6.4.7 (§4.2) — INTERACT RAIL ORDER...`

This is source/debug commentary leaking into user-facing JSX.

Remove it entirely.

No replacement explanatory paragraph is required.

## 4.2 Rail order

For the shared Interact rail:

1. Model
2. Parameters
3. System Prompt
4. Tools
5. repository/scope/tool-specific notices where conceptually relevant
6. remaining provider-native controls

The current generic **Repository** notice must not sit between Temperature and System Prompt. It belongs with Tools/repository scope lower in the rail.

## 4.3 Provider accenting

Preserve the provider-accent behavior already landed for the new Interact providers.

Do not repaint Projects/Roundtable rails as part of this item.

---

# 5. ONE MODEL-CONFIGURATION CONTRACT ACROSS SURFACES

## 5.1 Root problem

v6.4.7 fixed/defaulted settings in the new Interact surfaces, but Roundtable still initializes the same models differently.

That proves model-native configuration remains partially **surface-owned**.

New rule:

> **Supported parameters and model-native defaults belong to the provider/model contract, not to Interact, Projects, Roundtable, or Hub independently.**

A surface may add workflow controls, but may not silently redefine:
- supported reasoning levels;
- default reasoning state;
- fixed temperature behavior;
- whether temperature is ignored/disabled under reasoning;
- provider wire mappings.

## 5.2 Required contracts for the three new direct-provider models

Use the existing verified v6.4.7 contract rather than another provider audit.

### DeepSeek V4.1 Flash
- thinking/reasoning is supported;
- default target: **High/on** where this model contract is offered;
- while thinking is active, incompatible sampling controls must not pretend to change provider behavior;
- Off remains a user-selectable state if the transport supports it.

### GLM-5.3-Flash
- effort levels: `Low / High / Max`;
- default: **Max**;
- no fabricated Off state.

### Qwen3.8-Flash
LocAI UI effort vocabulary:
- `Off / Low / Medium / Max`

Preserve the already-implemented serializer mapping to the provider wire vocabulary.  
Default target remains the verified provider-native high/default reasoning state used by the existing v6.4.7 contract rather than resetting to Off on another surface.

## 5.3 Kimi / Claude / GPT / Gemini

Preserve known native rules:
- Kimi K3 temperature remains fixed/default-only where required.
- Claude models that own temperature internally must not display a fake adjustable temperature.
- GPT/O-series style models that set their own temperature should use effort controls instead of fake temperature control.
- Gemini surfaces retain Gemini-native parameter constraints.

Do not launch a catalog-wide provider research campaign. Use current registries/contracts.

## 5.4 Implementation constraint

Prefer one shared registry/selector for:
- supported controls;
- defaults;
- UI labels;
- wire mappings.

Do **not** perform a broad provider-registry rewrite.

If existing registries can be extended, extend them narrowly.

## 5.5 Surface coverage

Apply the shared contract wherever the same model is offered:
- Interact;
- Roundtable;
- Hub role/model selection.

**Projects warning:** the Projects settings siderail is already correctly ordered and contains Project-specific Turn Budget / Context & Retrieval / Builder controls. Do not redesign or reorder it. Only consume corrected model-native values if needed.

---

# 6. ROUNDTABLE — FINISH EDITORIAL/LENS ASSIGNMENT + UI PARITY

## 6.1 What landed

`Editorial Review + Launch` exists and contains the intended evidence-first behavior.

The instruction describes lenses but does not visibly assign them to seats.

## 6.2 Do not hard-code editorial identities

Do not encode:
- “Claude is always line editor”;
- “Gemini is always market reader”;
- etc.

The stance is generic. It must work with the currently seated models.

## 6.3 Proposed lens assignment

When the stance is selected, derive a **proposed assignment** from the seated models and their existing capability profiles.

Expected lenses:

- **Developmental / Structural**
  - structure, pacing, coherence, argument/story arc, continuity, missing setup/payoff, major cuts/reordering.
- **Line / Copy**
  - prose clarity, grammar, repetition, rhythm, sentence/paragraph edits.
- **Reader / Market**
  - reader experience, positioning, confusion points, audience fit, hooks/expectations.
- **Launch Coach**
  - publishing/launch/market research, current external information, distribution/positioning recommendations.

Smaller rooms may combine lenses.

Display the proposed assignment clearly in the room. User may override.

## 6.4 Launch Coach capability rule

Launch Coach requires a currently seated model with a working search/web capability.

- consume the capability data already available in model/seat cards;
- show who owns the Launch Coach role;
- show that search is available/enabled;
- if no eligible seat exists, show a specific actionable warning;
- do not silently assign a no-search model.

## 6.5 Builder authority

Builder is different from a reasoning lens.

- the stance may **recommend/request** a Builder;
- do not silently grant write authority;
- preserve explicit `Make builder` / owner-authorized Builder selection;
- exactly one Builder writes durable session notes/artifacts;
- other seats propose edits/findings.

The stance’s durable summary target remains:

`EDITORIAL_SESSION_NOTES.md`

Do not overwrite the manuscript.

## 6.6 Prepared retrieval

Roundtable must continue using the shared production prepared/raw retrieval authority.

Do not modify the selector proven in §1.

## 6.7 Roundtable settings parity

Fix the visible Roundtable model cards/rail so the same model defaults from §5 are honored.

Also repair the visibly skewed **Claude** settings card/layout:
- consistent spacing;
- labels align with peer cards;
- fixed/provider-owned values do not distort the card;
- no one-off geometry hacks.

## 6.8 Roundtable spend display

Roundtable/Compare must use the shared adaptive spend formatter:
- true zero: `$0.00`;
- visible microspend when nonzero;
- examples such as `$0.001`, `$0.0004`, `<$0.00001` where appropriate;
- do not add a second redundant spend strip.

The topbar/provider spend display must reflect the same truth as the ledger.

---

# 7. PROJECTS — NARROW UI REPAIR ONLY

Projects is **not** being redesigned in v6.4.8.

## 7.1 Left-column clipping

Owner screenshots still show the Projects left column clipping/cutting content at the workspace boundary.

Narrow RCA:
- inspect column width;
- min/max width;
- parent overflow;
- flex shrink;
- scrollbar reservation;
- project/chat row action widths.

Fix the actual geometry.

Do not redesign Project navigation.

## 7.2 Source switching

Do not add a new project-source switching architecture.

The owner can already control source scope through source states plus prompt/context semantics. A broader source-workflow redesign remains earmarked for the later Projects redesign.

## 7.3 Release Notes cleanup

Remove the legacy Release Notes navigation item from Projects.

Do not replace it with a new Projects-specific Release Notes experience.

---

# 8. HUB MAIN WORKSPACE = MISSION CONTROL

Mission Control is the **job execution cockpit**, not the Squad/depth-chart page.

The main Hub job area should increasingly answer:

> What is the plan, who is doing what, what depends on what, what needs my attention, what did it cost, what artifact exists, and is the outcome actually accepted?

Do not turn this into an unrelated Hub redesign.

## 8.1 Progress/state authority

Protect the seven-stage direction:

1. Draft
2. Team
3. Plan
4. Approve
5. Run
6. Review
7. Complete

Requirements:
- do not skip Team in the visual progress bar;
- header progress derives from the real job state;
- board/task state and header state must not drift;
- `Blocked` is not a permanent final pipeline stage;
- blocked appears only as a conditional task/job status when true;
- completed jobs show Complete;
- review-required jobs show Review/Needs Review, not Complete.

## 8.2 New job/list correctness

Correct any remaining stale behavior:
- newly created job appears immediately in the left job list;
- current job selection points at the job actually being edited;
- creating a new job does not leave the prior job selected;
- returning to New Job does not display a stale completed-job board;
- selecting a preset must not silently rename the user’s job.

## 8.3 Previous Job Context / chaining

Keep the current clearer name **Previous Job Context**.

Add an explanatory tooltip/popover:

- chaining is for jobs that intentionally continue from prior job outputs/context;
- one-run-and-done jobs do not require it;
- examples: audit → implementation; manuscript review → revision; research → launch plan;
- chained context does not mean “rerun the previous job.”

Do not make chaining mandatory.

## 8.4 One job-ceiling authority

If duplicate/unsynchronized job-ceiling controls still exist:
- pick one authoritative job ceiling;
- all views project the same state;
- no second local copy;
- edits stay synchronized.

Do not remove ceiling protection.

## 8.5 Attention / Task Inspector

The existing task inspector/timeline popup is useful but too easy to miss and can collide with the pinned settings rail.

Mature it into an attention surface:

- on `needs review`, `blocked`, verification failure, or required user decision, visibly call attention to the task;
- clicking the attention/task opens the same inspector;
- do not require the user to discover that clicking a tiny timeline node reveals the only useful details;
- inspector must not render underneath/behind the right settings rail;
- pinned/unpinned rail state must be respected;
- close/reopen behavior is deterministic;
- navigation away/back preserves the relevant job/task state without bouncing/duplicating UI.

Avoid modal spam. If the owner closes the inspector, maintain a visible attention marker rather than reopening every render.

## 8.6 Artifact-before-acceptance semantics

It is valid for a worker to physically create `SMOKE.md` before the user accepts the work.

The UI must distinguish:

- **artifact produced / candidate**
- **verification state**
- **awaiting acceptance**
- **accepted/final**

Do not hide a real file until acceptance.  
Do not label a produced-but-unaccepted artifact as final.

## 8.7 Job inspector/result language

Make task/job completion language explicit:

- model response finished ≠ task accepted;
- worker artifact produced ≠ verification passed;
- verification passed ≠ owner accepted;
- cancellation = abandoned, not model failure.

Use existing telemetry/state plumbing rather than creating a parallel status model.

---

# 9. HUB “ACCOUNT” PAGE → SQUAD

The current Hub `Account` page is no longer an account page.

Rename it to:

> **Squad**

Mission Control remains the main Hub job execution area.

Squad is the depth chart / model-and-role / presets / recommendation space.

## 9.1 Navigation

- Hub sidebar `Account` → `Squad`.
- Do not call Squad itself “Mission Control.”
- Remove Hub’s legacy Release Notes sidebar item.
- `Global Ledger` remains a Hub management/learning view.

## 9.2 Models & Roles / depth chart

Preserve the existing model cards and character-sheet concept.

Improve hierarchy without rewriting the entire page.

### Search/filter controls
The current “Find a model/provider…” and adjacent dropdowns are visually blocky/Windows-95 compared with the rest of LocAI.

Bring them into the current glass/control language:
- compact rounded fields/chips;
- clear active states;
- keyboard focus;
- no giant native-select visual discontinuity.

### Recommendation Engine elevation
The Recommendation Engine should sit **one visual rung above the background**:
- stronger glass/surface elevation than passive background regions;
- still below modal/inspector elevation;
- readable against the multi-provider gradient;
- preserve transparency and provider accent language.

Do not make it an opaque dashboard island.

### Scattered recommendation/result area
Clean the unformatted/scattered rows beneath the cards:
- consistent rows/cards;
- stable columns;
- clear rank / model / evidence / action;
- `Use for role` remains discoverable;
- evidence text wraps cleanly;
- no huge accidental whitespace.

## 9.3 Recommendation truth

Do not rank by raw call count.

Recommendation evidence may use:
- provider/model capability profile;
- task class fit;
- real completed tasks;
- first-pass result;
- verifier result;
- accepted outcome;
- repairs;
- time-to-success;
- cost-to-success;
- artifact production;
- sample size.

Unknown remains Unknown.

A model with more calls is not automatically better.

## 9.4 Kimi incumbent profile seeding

The v6.4.7 checkpoint identified the original cause:
- `seedIncumbentProfiles` executed before `kimiModels` was declared;
- Kimi was omitted.

Implement the declaration-order repair:
- move the existing seed effect after required catalog declarations;
- do not add a second seeding authority;
- preserve existing Claude repair pattern if analogous;
- Kimi’s historical/observed data must be eligible to display.

Do **not** force Kimi to the top of every recommendation.  
If Qwen has stronger observed evidence for a task, Qwen may correctly outrank it.

## 9.5 Connection-scoped availability

A model being inaccessible to one current connection is not proof of global retirement.

Required:
- connection eligibility can disable/hide/annotate a model for the current connection;
- historical entries remain readable;
- global registry truth is not mutated by one 404/availability error;
- Project/Interact/Roundtable/Hub pickers consume the same connection-scoped availability where appropriate.

This is especially important for models whose access may differ for new vs. existing provider projects/accounts.

Do not run another provider catalog research pass.

---

# 10. GLOBAL LEDGER + LESSONS LEARNED

The owner’s latest Qwen smoke showed the ledger and recommendation evidence beginning to update correctly. Preserve that.

## 10.1 Adaptive spend precision everywhere

Use the shared adaptive formatter consistently in:
- Hub scoreboard;
- job cards;
- Roundtable/Compare provider chips;
- Squad evidence;
- Global Ledger;
- Lessons Learned where spend is displayed.

Rules:
- actual nonzero microspend must not render as `$0.00`;
- true zero remains `$0.00`;
- unknown remains Unknown/rate unknown;
- estimated is not settlement.

## 10.2 Outcome telemetry

Do not invent outcome quality from direct calls.

Real Hub task/job outcomes may update:
- completion;
- first pass;
- verifier;
- repairs;
- artifacts;
- acceptance;
- spend;
- cost/success;
- time/success.

No verifier event = unknown, not failed.  
Not attempted = unknown, not unsupported.  
Cancelled = abandoned, not failed.

## 10.3 Historical data

Ensure newly completed Hub work can feed Lessons Learned/Recommendations without requiring an app restart or reseeding.

Do not manufacture historical metrics that were never recorded.

---

# 11. ARTIFACT + HANDOFF LINEAGE GROUNDWORK

This is **groundwork**, not the full future artifact runtime/self-healing system.

Where the current Hub code is already adjacent to task artifacts and job chaining, capture enough durable lineage to answer:

- which Project?
- which Job/Run?
- which Task?
- which worker role/model?
- what source scope?
- what artifact was produced?
- what verification occurred?
- accepted/rejected/abandoned?
- did this job consume Previous Job Context?
- which prior Job/Run if so?

Reuse existing IDs/registries.

Do not create a second artifact database.

The purpose is to make v6.5’s book editorial workflow inspectable across:
prepared source → expert work → proposed edits → Builder notes/artifacts → verification/acceptance.

---

# 12. RELEASE NOTES + NAVIGATION CLEANUP

## 12.1 Legacy Release Notes sidebar tabs

Remove Release Notes from:
- Projects;
- Compare / Roundtable;
- Hub.

Do not remove the underlying Release Notes content/route.

## 12.2 Where Release Notes remains discoverable

Keep Release Notes discoverable from the Account/Gallery management family.

Do not force Generate/Interact to show a Release Notes sidebar tab; they currently do not and should remain that way.

If Gallery already uses the Account-style management sidebar, preserve that direction.

Do not perform a new Gallery/Accounts topbar merger unless the current implementation already treats them as one management shell; that broader information-architecture decision is not required to ship v6.4.8.

## 12.3 Version links

- Topbar version link continues to open Release Notes.
- Welcome/Landing page version number must also be a Release Notes link.

## 12.4 Hub naming

- Hub `Account` sidebar item → `Squad`.
- Main Hub job workspace = Mission Control conceptually.
- `Global Ledger` remains named as-is unless an existing product string explicitly conflicts.

## 12.5 Projects / Compare future account pages

Do not invent replacements in this build.

Record open-ended design follow-up:
- Projects needs a future management/settings view tailored to Projects.
- Compare needs a future management/settings view tailored to Compare.

---

# 13. DO NOT REGRESS THESE HARD-WON BEHAVIORS

Protect:

- xAI proven creative transports;
- Z.ai image live path;
- Qwen image live path;
- Qwen synchronous multimodal image contract;
- generated-result archival/history;
- Gallery local authority;
- existing metadata capture;
- prepared Deep Work index creation;
- prepared/raw production retrieval selector;
- source authority states: On demand / Include now / Off;
- Project cross-chat authority;
- DOCX Original renderer;
- Preview Jump-To;
- Preview resize affordance;
- Project-specific settings rail ordering;
- Roundtable existing general stances;
- Hub cheap single-worker execution;
- Global Ledger receipt truth;
- local `$0 API` semantics;
- Unknown ≠ free/failed/unsupported;
- connection/region scope for Alibaba;
- exact result-asset authorization/trust boundaries already in place.

---

# 14. TEST / VALIDATION PLAN — BUILD WORKER

No paid provider calls.

## Gate A — Generate layout
Deterministic/component regression:
- result bodies do not own vertical overflow;
- central Generate shell is the declared scroll owner;
- xAI/Z.ai/Alibaba share the contract;
- composer clearance rules remain.

## Gate B — Preview
Fixtures:
- DOCX Original still selects working DOCX renderer;
- PDF Original selects local PDF renderer and receives valid local bytes/MIME;
- Text/Rendered still work;
- Jump-To regression remains green;
- object URL cleanup where applicable.

## Gate C — prepared-state UI
- prepared source reports mode/chunk count;
- stale source reports stale;
- unprepared reports not prepared;
- **do not modify retrieval selector tests except to preserve them**.

## Gate D — model contract
Matrix tests for at least:
- DeepSeek;
- GLM-5.3-Flash;
- Qwen3.8-Flash;
- Kimi K3;
- Claude provider-owned temp behavior.

Assert Interact + Roundtable + Hub resolve the same model contract/defaults.

Projects must keep its Project-specific layout.

## Gate E — Roundtable editorial stance
Deterministic tests:
- stance exists;
- lens proposal derives from seated capability records;
- Launch Coach requires search-capable seat;
- no eligible search seat produces an actionable warning;
- Builder remains explicit authority;
- session-notes target preserved;
- no manuscript overwrite behavior introduced.

## Gate F — Mission Control state
State-machine/fixture coverage:
- Draft → Team → Plan → Approve → Run → Review → Complete;
- blocked is conditional;
- new job enters list;
- preset does not rename job;
- artifact can exist before acceptance with candidate state;
- review attention uses task inspector;
- one ceiling authority;
- previous-job context lineage.

## Gate G — Squad / recommendation
- Kimi seeding occurs after catalog declarations;
- no duplicate seeding;
- outcome evidence updates recommendation inputs;
- raw call count alone cannot promote rank;
- connection-scoped availability does not mutate global retirement truth.

## Gate H — navigation / release notes
- Release Notes absent from Projects/Compare/Hub sidebars;
- Hub item named Squad;
- version links route to Release Notes;
- Generate/Interact navigation unchanged.

## Gate I — regression suite
Run existing applicable deterministic suites, including the prepared-retrieval tests and current v6.4.x regression packs.

## Gate J — compiler/package
- typecheck: 0 errors;
- production build: 0 errors;
- version check: `6.4.8`;
- complete ZIP packages from the actual final tree.

Do not substitute “tests green” for owner visual acceptance.

---

# 15. OWNER SMOKE MATRIX — DO NOT RUN THIS FOR THE OWNER

Return this checklist with the package.

## Smoke 1 — legacy xAI Generate scroll
Generate/open a result tall enough to exceed the viewport.

PASS:
- central workspace scrolls;
- image/result panel itself does not;
- complete result is reachable;
- composer remains clear.

## Smoke 2 — Qwen or GLM Generate scroll
Repeat on one new provider.

PASS:
same contract as xAI.

## Smoke 3 — PDF Preview
Open known PDF → Original.

PASS:
- actual original PDF is visible;
- page inspection works;
- no sad-file canvas;
- close/resize works.

## Smoke 4 — DOCX Preview protection
Open known DOCX.

PASS:
- Original still renders;
- Jump-To still works;
- Deep Work state indicator reflects prior preparation without re-running it.

## Smoke 5 — new Interact rails
Open DeepSeek, GLM, Qwen.

PASS:
- no implementation comment rendered;
- Model → Parameters → System Prompt → Tools;
- Repository note is no longer between Parameters and System Prompt;
- provider accent preserved;
- defaults are model-correct.

## Smoke 6 — Roundtable Editorial Review + Launch
Select stance with a mixed panel.

PASS:
- proposed lenses visible;
- Launch Coach identified on a search-capable seat;
- Builder remains explicit;
- model defaults match Interact;
- Claude card is geometrically sane;
- spend shows adaptive precision.

## Smoke 7 — Projects geometry
PASS:
left Projects/chat column is not clipped and actions remain reachable.

## Smoke 8 — cheap Hub Mission Control job
Use Qwen/another cheap role.

PASS:
- job appears in list immediately;
- progress does not skip Team;
- Previous Job Context tooltip is clear;
- artifact may appear as candidate before acceptance;
- Review calls attention visibly;
- inspector does not collide with siderail;
- acceptance moves job to Complete;
- spend/ledger updates.

## Smoke 9 — Squad
PASS:
- Hub sidebar says Squad;
- model search/filter controls fit LocAI visual language;
- recommendation engine has elevated glass hierarchy;
- Kimi historical evidence is present if recorded;
- Qwen/Kimi ranking is evidence-driven, not call-count-driven.

## Smoke 10 — Release Notes
PASS:
- no Release Notes sidebar row in Projects, Compare/Roundtable, Hub;
- topbar version opens Release Notes;
- Welcome version opens Release Notes.

### Explicitly unnecessary owner re-smoke
Do **not** spend money proving the prepared-vs-raw retrieval selector again unless another change directly broke it. The v6.4.7 prepared DOCX + unprepared `SMOKE.md` pair already proved that seam.

---

# 16. DOCUMENTATION / RELEASE HYGIENE

At completion:

1. Update Release Notes through v6.4.8, including any missing context from prior builds that is still absent.
2. Update current architecture/truth docs for:
   - prepared retrieval owner proof;
   - model-configuration authority;
   - Mission Control vs Squad naming;
   - artifact acceptance semantics;
   - Roundtable Editorial Review + Launch assignment behavior;
   - Preview Original DOCX/PDF support.
3. Keep runtime truth above stale written contracts.
4. Move superseded/outdated files in `docs/` into `docs/archive/`.
5. Leave current, useful documentation in `docs/`.
6. Update `FOLLOWUPS.md` with intentionally deferred items only.
7. `BUILD_STATE.md` final state must say the build is packaged and identify any owner-smoke-only questions.
8. Bump every intended product version surface to `6.4.8`.
9. Package the full build ZIP.

---

# 17. OUT OF SCOPE — DO NOT GET CLEVER

Do **not** add:

- Docling;
- a new semantic/vector database;
- a second Project source store;
- a second artifact registry;
- a new provider;
- MiMo/MiniMax;
- new Generate modes;
- broad Accounts modernization;
- full Projects redesign;
- full Compare redesign;
- full Interact redesign;
- self-healing LocAI;
- generic code-work queue;
- full artifact runtime/Three.js host;
- automatic manuscript rewriting;
- hard-coded “book machine” behavior;
- autonomous Builder permissions;
- broad provider-registry cleanup;
- paid provider smoke;
- web/provider research campaign;
- unrelated lint/refactor cleanup.

If one of these appears necessary to complete a scoped gate, stop, document why in `BUILD_STATE.md`, and resolve the narrow blocker rather than silently expanding scope.

---

# 18. v6.5 HANDOFF — DEFINITION OF READY

v6.4.8 is successful when LocAI has a credible foundation for the v6.5 book benchmark.

At that point the next build/test should be able to compose, not invent, these existing primitives:

- a locally parsed/prepared long manuscript;
- persistent prepared retrieval;
- Projects as source/work authority;
- Roundtable Editorial Review + Launch lenses over the same prepared material;
- search-capable Launch Coach;
- explicit Builder authority;
- Hub Mission Control with visible plan/crew/dependencies/state/spend;
- evidence-based Squad selection;
- durable task/artifact lineage;
- review/verification/acceptance distinctions;
- Global Ledger / Lessons Learned outcome evidence.

The v6.5 benchmark target is:

> **A real multi-agent proofreading/editorial/launch workflow over the owner’s book, using prepared retrieval to avoid repeatedly feeding ~50k words to frontier models, with inspectable roles, controlled write authority, visible spend, durable notes/artifacts, verification, and owner acceptance.**

That is a benchmark, not LocAI’s permanent product identity.

---

# 19. FINAL BUILD-WORKER CHECKLIST

Before saying “done,” answer each with **yes**:

- [ ] Did I start from the supplied complete v6.4.7?
- [ ] Did I avoid splitting the release?
- [ ] Did I avoid paid calls?
- [ ] Did I fix the real Generate scroll authority instead of another CSS override?
- [ ] Does PDF Original render locally?
- [ ] Did I preserve DOCX Original and Jump-To?
- [ ] Did I leave prepared retrieval internals alone?
- [ ] Is prepared state now visible on source rows?
- [ ] Is the accidental Interact source comment gone?
- [ ] Is Repository scope copy in the correct conceptual section?
- [ ] Do model-native defaults resolve consistently across Interact/Roundtable/Hub?
- [ ] Did I leave Projects settings-rail structure alone?
- [ ] Does Editorial Review + Launch visibly assign/recommend lenses?
- [ ] Is Launch Coach capability-aware?
- [ ] Is Builder still explicit owner-controlled authority?
- [ ] Is Roundtable spend microprecision consistent?
- [ ] Is Claude’s Roundtable card/layout repaired?
- [ ] Is the Projects left column unclipped?
- [ ] Does Mission Control use one truthful progress/state model?
- [ ] Is Blocked conditional rather than a permanent pipeline stage?
- [ ] Are pre-acceptance artifacts labelled as candidates rather than final?
- [ ] Does the Inspector/attention UX avoid the settings rail?
- [ ] Is Previous Job Context explained?
- [ ] Is Hub Account renamed Squad?
- [ ] Is Kimi seeded through one declaration-safe authority?
- [ ] Is recommendation evidence outcome-driven rather than call-count-driven?
- [ ] Is connection availability scoped without falsely retiring models globally?
- [ ] Are Release Notes sidebar entries removed from Projects/Compare/Hub?
- [ ] Do both version links open Release Notes?
- [ ] Did deterministic tests pass?
- [ ] Did typecheck pass?
- [ ] Did production build pass?
- [ ] Did I update/clean/archive docs?
- [ ] Is the final package actually version 6.4.8?
- [ ] Did I stop instead of starting unrelated work?

---

**End of v6.4.8 build plan.**
