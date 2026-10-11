# LocAI v6.6.6 — Release Integrity, Production Wiring, UI Recovery & Tablature Readiness
## Corrective Build Plan for the v6.6.6 Checkpoint

**Target:** `v6.6.6`  
**Code baseline:** the delivered `LocAI-studio_v6.6.6` source tree  
**Known stable behavioral reference:** `v6.6.5.3`  
**Release posture entering this build:** **v6.6.6 is a CHECKPOINT, not an accepted RELEASE**  
**Primary goal:** terminate the incomplete production wires in v6.6.6, repair the self-qualification engine so it cannot promote helper/component-only implementations as completed product behavior, restore LocAI's visual/design authority, and make the bounded audio → Hub worker → tablature-artifact path deterministic enough that the owner can rationally spend money on one live canary.

---

# 0. READ THIS FIRST — NON-NEGOTIABLE ENGINEER OPERATING RULES

This corrective build is intentionally explicit because the project owner has repeatedly lost time to unnecessary engineering expeditions, browser automation, over-testing, and incomplete delivery.

## 0.1 Do not use the owner's browser or computer

Do **not**:

- open or drive the owner's browser;
- run Playwright/Selenium/browser automation against the owner's local app;
- inspect the owner's browser cache, local archive, personal files, or unrelated filesystem;
- spin up a local browser on the owner's machine;
- run visual smoke tests for the owner.

The owner performs real browser and provider smokes.

All engineering work must remain in the isolated/cloud build environment.

Deterministic component/DOM fixtures that run inside the test environment are allowed. They are not a substitute for owner visual smoke.

## 0.2 Do not spend provider money

Do **not** make real OpenAI, xAI, Gemini, Anthropic, Kimi, DeepSeek, Z.ai, Alibaba, or other paid provider calls.

Do **not** run the live guitar/tablature canary.

Provider request-path tests must mock the endpoint and inspect the exact outbound request.

A paid canary is an **owner action after deterministic qualification**, not a builder action.

## 0.3 No unrelated modernization

Do **not**:

- modernize Gemini;
- migrate Gemini to a new API;
- redesign shared Gemini streaming/state;
- change provider-side canonical state;
- refactor proven generative transports "while here";
- redesign Compare, Gallery, Generate, Roundtable, Interact, or Projects outside the corrective scope;
- start Artifact Runtime II;
- start Jev/Intelligence Governor;
- redesign Squad scoring.

This build fixes v6.6.6. It does not begin the next roadmap branch.

## 0.4 Preserve working v6.6.6 substrate

v6.6.6 contains useful work. Do not revert it wholesale.

Preserve and build on:

- hardened ZIP intake;
- Prepared Repository fingerprint/reuse;
- contained self-heal machinery;
- immutable Test Bench run storage;
- baseline/candidate delta taxonomy;
- candidate tree fingerprinting;
- qualification-output identity exclusion;
- browser/Node Bench split;
- existing Gemini `input_audio` → native `inlineData` serialization;
- existing audio range/provenance helpers;
- existing telemetry schema/store;
- existing Project chat store and 50/50 limits.

The problem is primarily **production consumption, qualification honesty, and visual implementation**, not absence of all substrate.

## 0.5 Usage/runway discipline

Do not repeatedly rerun the entire test matrix after every edit.

Use this order:

1. narrow deterministic test for the area being changed;
2. typecheck only when the local cluster is coherent;
3. targeted regression suites;
4. one full corrective qualification near the end;
5. one production build near the end;
6. package and return the ZIP before optional polishing.

Maintain `BUILD_STATE.md` during the build with:

- current checkpoint;
- completed items;
- blockers;
- one explicit `NEXT ACTION`.

If the environment blocks completion, **package the latest stable checkpoint and return it** with a blocker note. Do not consume the final runway exploring.

## 0.6 Delivery is part of the job

Do not clock out after saying "tests pass."

The build is not complete until:

- version is correct;
- docs are truthful;
- deterministic gates are complete;
- the candidate ZIP is packaged;
- the ZIP is returned to the owner.

---

# 1. WHY THIS CORRECTIVE BUILD EXISTS

v6.6.6 was promoted by its own Test Bench as a full release even though several required features were implemented **one layer short of production**.

This is the exact failure class Test Bench was intended to prevent:

> helper exists → component exists → isolated test passes → broad Bench case turns green → required plan claim becomes PROVEN → actual production caller never consumes the implementation.

The delivered source demonstrates this in multiple places.

This corrective build must repair both:

1. the incomplete product wiring; and
2. the qualification machinery that incorrectly certified it.

v6.6.6 should therefore be treated as a valuable **checkpoint artifact with a false-positive release qualification**, not as a stable release to build future roadmap branches on.

---

# 2. FROZEN CORRECTIVE DECISIONS

These decisions are authoritative for v6.6.6.

## 2.0 Versioning authority for this corrective pass

The currently delivered v6.6.6 is a **checkpoint**, not a separate predecessor release.

Cloud-Sol must correct it and reissue it as **v6.6.6**.

There is **no version bump** for this build.

That means:

- do not create v6.6.6.1;
- do not create a new release-notes version entry;
- continue/amend the existing v6.6.6 release notes and applicable current docs;
- final packaging remains v6.6.6;
- only the corrected qualification/promotion state changes from checkpoint to accepted release.

## 2.1 Projects keep their existing caps

Projects are not Interact.

Preserve:

- **50 Projects per provider/account scope** where the existing Project store enforces it;
- **50 chats per Project**.

Do not remove, loosen, or silently hide these limits.

The new Projects navigation grammar must accommodate those limits without rendering 50 conversation child tabs in the sidebar.

## 2.2 Projects navigation: current chat visible, conversation picker on demand

The owner-proposed direction is accepted with one accessibility/usability correction:

> Show the **current Project conversation as the one persistent child row** beneath the active Project.  
> Put the rest of that Project's conversations in a compact glass picker.

Hover/focus may make the picker easy to discover, but **the picker must not be hover-only**.

It must also have:

- an explicit chevron/button;
- keyboard access;
- focus behavior;
- touch/click behavior;
- Escape/outside-click dismissal.

This gives the owner the desired "current child + all chats on demand" model without turning 50 conversations into tab city.

## 2.3 Local folder intake is explicitly deferred by this corrective plan

The original v6.6.6 frozen plan required local folder intake, but the v6.6.6 implementation silently invented a deferment inside `planCoverage.ts`.

That was not valid qualification behavior.

For v6.6.6, the owner explicitly permits this deferment:

> **Local folder intake is deferred.** The browser directory picker provides a file list that would require client-side archive/composition logic duplicating the hardened traversal/archive authority already owned by `scripts/heal/intake.mjs`. ZIP intake and Prepared Repository remain the supported contained-source paths. The visible `Choose folder` affordance may remain disabled with the truthful reason.

Because this corrective plan explicitly authorizes the deferment, Test Bench may count it as `DEFERRED` **only when the manifest identifies this plan/amendment as the authority**.

Do not silently turn this into "implemented."

## 2.4 Gemini modernization remains deferred

The audio correction may use the existing Gemini sender only.

A narrow audio-delivery adapter is allowed.

A Gemini transport modernization is not.

## 2.5 Musical accuracy is not a v6.6.6 release gate

The first paid tablature canary proves:

- the exact selected clip reaches the intended worker;
- the worker actually returns content grounded in the clip;
- a tablature artifact is produced.

It does **not** yet grade note-perfect transcription accuracy.

That later belongs in a real guitar benchmark.

## 2.6 OpenAI audio scope is GPT-Audio-1.5 only

Add exactly one OpenAI audio-capable model for this release:

> **`gpt-audio-1.5` — Hub / Squad only**

Purpose:

- allow Squad/Planner to consider GPT-Audio-1.5 as a real audio-capable worker for jobs such as the tablature benchmark;
- reuse the same `AudioClipSource` and materialized WAV contract used by Gemini;
- reuse LocAI's existing OpenAI Chat Completions worker transport rather than creating a new OpenAI audio subsystem.

Do **not** add any other OpenAI audio-capable model in this release.

Specifically do not add:

- GPT-Audio Mini;
- GPT-Realtime-1.5;
- other Realtime-family audio models;
- a new Responses-based audio worker path.

Do not expose GPT-Audio-1.5 in normal Interact model lists as part of this build.

The scope is deliberately:

> **Hub/Squad worker catalog + Planner eligibility + proven production audio wire**

If the existing OpenAI Chat Completions route cannot carry the shared `input_audio` part cleanly, mark the GPT-Audio-1.5 integration BLOCKED rather than inventing a second transport.

---

# 3. SOURCE-AUDIT FINDINGS — WHAT v6.6.6 CLAIMED VS WHAT IT ACTUALLY WIRED

The following findings are corrective requirements, not optional cleanup.

| Area | v6.6.6 qualification implication | Delivered source truth | Corrective status |
|---|---|---|---|
| Projects navigation | `PROVEN` | `ProjectNavSiblings.tsx` exists and isolated tests pass, but `ProjectWorkspace.tsx` still renders the old permanent Conversations list and never mounts the new component | **CONTRADICTED** |
| Project navigation UX | Interact grammar copied | Existing `ProjectNavSiblings` renders every active Project chat as a visible child row, unsuitable at 50 chats | **Needs redesign** |
| Audio Clip Source | `PROVEN` | `audioClip.ts` is only helper/test substrate; Mission Control exposes no production Audio Clip Source/picker | **CONTRADICTED** |
| Audio worker delivery | `PROVEN` | low-level Gemini sender serializes `input_audio`, but the real Hub job path sends user content as strings and never constructs/delivers the clip | **CONTRADICTED** |
| Audio capability truth | "exact worker compatibility" | `audioWorker.ts` uses broad Gemini-family regexes and test model IDs not tied tightly enough to the current LocAI model catalog | **Overclaimed** |
| Telemetry bridge | `PROVEN` | `outcomeBridge.ts` exists, but Interact / Projects / Roundtable have no production `bridgeOutcome()` callsites | **CONTRADICTED** |
| Repository source semantics | input-only | selecting Repository still mutates `settings.output = 'repo'` | **CONTRADICTED** |
| Contained repository → code job | implied self-heal readiness | `containedSource` is saved in settings but does not automatically create the `job.codeJob` that activates contained workspace tooling | **Unterminated wire** |
| Controlled Dependency Access | `PROVEN` | policy helpers exist, but the contained runner explicitly supports only `offline`; no production acquisition path consumes CDA approvals | **Policy-only / not production** |
| Test Bench New Run | first-class workflow | UI receives no `onRun`; button is disabled and tells user to run CLI | **Incomplete UI** |
| Test Bench profiles | required profile workflow | `profiles.ts` exists, but the Test Bench UI does not expose the required profile selector | **Incomplete UI** |
| Shared Bench intake | claimed shared source intake | Test Bench uses plain text path inputs rather than the shared safe owner-facing intake/staging path | **Incomplete** |
| Test Bench report | evidence-first visual QA | delivered UI is a dense table in an accidental dark slab and is visually unusable in light mode | **Failed visual contract** |
| Bench theme | light/dark design authority | v6.6.6 CSS uses undefined `--surface-1/2/3` with dark fallbacks despite v6.6.5.3 explicitly documenting that exact bug class | **Regression** |
| Plan coverage | 31 accounted + 1 deferred | folder deferment was created inside code instead of authorized by plan; broad cases also "prove" many claims they do not exercise | **Unreliable authority** |
| Release gate in UI/Markdown | same authority everywhere | CLI passes `planCoverage`; UI and Markdown call `evaluateReleaseGate()` without it, so they can display release/pass without the same coverage gate | **Authority split** |
| Qualification input identity | immutable input truth | full input identity/hashes are supplied out-of-band to Markdown but not cleanly part of the typed manifest authority used everywhere | **Authority split** |
| Releases qualification | current version authority | generated `qualificationSummary.ts` / renderer remain hard-coded to v6.6.5.3 | **Stale current authority** |
| v6.6.6 docs | current/release complete | Release notes and `BUILD_STATE.md` claim features that source does not actually expose/consume | **False release state** |

The engineer must not "fix the tests until green" without fixing these production paths.

---

# 4. ROOT CAUSE: TEST BENCH PROVES CASE EXIT CODES, NOT CLAIM-SPECIFIC PRODUCTION BEHAVIOR

`src/utils/bench/planCoverage.ts` currently maps many distinct requirements to one broad case ID.

Examples include:

- six Audio Clip Source requirements → `audio`;
- all cross-space telemetry requirements → `telemetry`;
- Projects navigation requirements → broad Project cases;
- Controlled Dependency Access → the intake case.

Several Bench cases also execute the exact same monolithic command:

`npm run test:v666`

That means one green command can be reused as "proof" for multiple claims even when its assertions test helpers rather than production consumption.

This must be corrected structurally.

---

# 5. CHECKPOINT ONE — QUALIFICATION HONESTY / SELF-GRADER HARDENING

## 5.1 Preserve the bad v6.6.6 run as evidence; do not rewrite history

The existing v6.6.6 immutable run is useful because it demonstrates a false-positive qualification.

Do **not** mutate its immutable run JSON to make history look clean.

Instead add a small adjudication/supersession record, following existing evidence principles, that says in substance:

> v6.6.6 qualification was later contradicted by production source audit: Projects production mount, Audio production surface/delivery, telemetry production callsites, CDA runtime, and Releases/Test Bench authority were incomplete. The immutable run is retained; its RELEASE promotion is withdrawn/superseded.

The exact storage shape may follow existing qualification conventions, but it must not create another independent QA truth system.

The Releases UI should be able to show that v6.6.6's old qualification was superseded/withdrawn rather than silently deleting it.

## 5.2 Make plan coverage part of the qualification manifest authority

`QualificationManifest` must formally carry the data needed to calculate its release level.

At minimum persist:

- `runId`;
- qualification level: `checkpoint | release`;
- plan coverage:
  - total;
  - accounted;
  - deferred;
  - unaccounted claim IDs/titles;
- full input identities:
  - role;
  - label;
  - bytes/file count;
  - SHA/fingerprint;
  - identity basis;
  - declared version where available;
- build-plan identity/hash;
- candidate identity/hash;
- baseline identity/hash.

Do not rely on out-of-band `opts.planCoverage` or `opts.inputs` for the UI/Markdown to reconstruct release truth.

The same immutable run artifact must be sufficient to render:

- JSON;
- Markdown;
- Test Bench UI;
- Releases summary.

## 5.3 Release gate must be impossible to calculate without the required authority

For a Full Release qualification:

- missing plan coverage → **CHECKPOINT/BLOCKED**, never RELEASE;
- missing baseline when comparison is required → CHECKPOINT/BLOCKED;
- required contradicted/blocked/unaccounted claim → not RELEASE;
- typecheck/build failure → not RELEASE;
- permitted explicit deferment → allowed only when its authority is named;
- owner-smoke/live-canary items may remain human/provider work **only for claims whose implementation path is already proven**.

Remove the semantic split where:

- CLI passes plan coverage;
- UI does not;
- Markdown does not.

`evaluateReleaseGate(manifest)` should derive what it needs from the manifest itself for normal use.

If a special override exists for unit tests, it must not be the production path.

## 5.4 Tighten verdict accounting

The current rule that `SUPPORTED`, `OWNER_SMOKE`, or `LIVE_CANARY` can broadly account for any required plan claim is too permissive for production-feature claims.

Use these semantics:

### PROVEN
Required deterministic production behavior exists and required deterministic evidence is present.

### SUPPORTED
Useful evidence exists, but this verdict does **not** satisfy a required production wiring claim unless that individual plan claim explicitly allows `SUPPORTED`.

### OWNER_SMOKE
Only the visual/experiential part remains human. It may never mask a missing production mount/callsite.

### LIVE_CANARY
Only external provider/service behavior remains uncertain. It may never mask missing LocAI request construction, routing, capability gating, or result persistence.

### DEFERRED
Only accepted when the frozen plan or explicit owner amendment names the deferment and reason.

### UNPROVEN / CONTRADICTED / BLOCKED
Remain release blockers for required implementation claims.

In particular:

> "The provider may accept this audio" can be LIVE_CANARY.  
> "Hub never puts audio into the request" cannot.

## 5.5 Add claim-level proof requirements

Do not build a second test framework. Add the smallest metadata necessary for Test Bench to know what kind of evidence a required claim needs.

A practical model is:

- `source`
- `component`
- `production-mount`
- `production-behavior`
- `production-callsite`
- `wire-request`
- `artifact`
- `typecheck`
- `build`
- `owner-smoke`
- `live-canary`

A required plan claim may specify minimum evidence kinds.

Examples:

### Projects navigation
Requires:

- `production-mount`;
- `production-behavior`.

An isolated `ProjectNavSiblings` component test alone cannot promote it to PROVEN.

### Audio Clip Source
Requires:

- `production-mount`;
- `production-behavior`;
- `artifact/materialization` for the materialization claim.

### Audio worker delivery
Requires:

- `production-callsite`;
- `wire-request`.

A sender helper unit test alone is insufficient.

### Telemetry
Requires:

- `production-callsite`;
- observed normalized event from the real surface settlement fixture.

### UI design
Machine-checkable invariants can be PROVEN, but aesthetics stay OWNER_SMOKE.

## 5.6 Split monolithic v6.6.6 cases

Do not let `npm run test:v666` stand in as the "strongest evidence" for unrelated claims.

Create targeted cases/scripts or assertion-addressable subcases for at least:

- repository input semantics;
- contained source → codeJob activation;
- CDA policy;
- CDA production acquisition gate;
- Projects production navigation;
- Projects cap behavior;
- Audio UI production mount;
- Audio range/provenance;
- Audio materialization;
- Audio Hub worker production route;
- Interact telemetry bridge;
- Projects telemetry bridge;
- Roundtable telemetry bridge;
- Test Bench authority/gate;
- UI design-contract checks.

The top-level corrective suite may aggregate them, but the qualification manifest must identify the **specific case/assertion** that proves each claim.

## 5.7 Add anti-false-positive regressions

Add explicit tests for the failure class that caused v6.6.6:

- a component that exists but is not mounted must **not** satisfy a production UI claim;
- a helper that formats a request but has no production caller must **not** satisfy a wire claim;
- a telemetry bridge helper with no surface callsite must **not** satisfy telemetry;
- a broad suite pass cannot satisfy a required claim whose required evidence kind is missing;
- missing plan coverage must never render `RELEASE/PASS`;
- UI and Markdown must show the same release level as CLI for the same manifest.

This is one of the highest-value parts of the corrective build.

---

# 6. CHECKPOINT TWO — DURABLE UI / DESIGN ACCEPTANCE CONTRACT

The owner dislikes brittle contracts that fossilize old layouts. This contract must therefore protect **invariants**, not exact pixels.

Do not create a giant style specification.

Extend the existing LocAI design authority in `docs/LocAI_CONTRACTS.md` and the Bench with a small **UI Change Acceptance Contract**.

## 6.1 Contract — applies to every new or changed UI surface

Every UI implementation/change/feature must:

1. follow current modern product UI principles;
2. prioritize legibility and comprehension before decoration;
3. use LocAI's established visual/design ladder;
4. default buttons/options/panes toward LocAI glassmorphism where doing so does not reduce legibility;
5. consider both light and dark modes;
6. use existing semantic/theme tokens rather than introducing undefined "convenience" surface tokens;
7. communicate selected/active state with more than a tiny checkmark;
8. avoid compact controls growing vertically because labels wrap;
9. preserve keyboard/focus/touch access for important interactions;
10. avoid visually implying capability/state the production code does not actually support.

Canonical visual ladder remains:

> backdrop → structural glass → interactive glass → selected/active state

Glass is an edge/elevation language, not permission to make content faint.

Large reading/report surfaces may use stronger/less-translucent structural surfaces when that improves readability.

## 6.2 Machine-verifiable part of the design contract

Add a deterministic `UI Contract` Bench profile/lane or case family that catches obvious violations without pretending to judge taste.

At minimum, for new/changed UI code:

### CSS token integrity

Fail/downgrade when a changed selector uses an undefined custom property such as the v6.6.6 reintroduction of:

- `--surface-1`
- `--surface-2`
- `--surface-3`

Do not permit a missing token to fall back to an opaque near-black panel on a light page.

Use the existing defined tokens, including where appropriate:

- `--bg`
- `--bg2`
- `--bg3`
- `--bg-panel`
- `--bg-panel-strong`
- `--border`
- `--border-light`
- `--text`
- `--text-dim`
- `--text-dimmer`
- `--accent`
- `--accent-bg`
- `--accent-text`
- status tokens.

### Theme sanity

New changed surfaces must not hard-code a light-only or dark-only structural background outside a justified theme override.

The deterministic checker should catch obvious regressions, not attempt screenshot-based aesthetic scoring.

### Compact-control wrapping

For small pills/tabs/buttons whose design depends on compact horizontal geometry, the changed UI should use the existing non-wrapping/truncation conventions rather than allowing multi-line button growth.

### Interaction semantics

Changed controls should have sensible:

- accessible labels;
- `aria-current` / `aria-selected` / `aria-pressed` where appropriate;
- keyboard behavior;
- focus reachability.

### Production mount

A beautiful component that is never mounted is not a UI implementation.

Any required UI claim must include a production mount/behavior fixture.

## 6.3 What the machine must NOT claim

The grader cannot prove:

- "modern";
- "beautiful";
- "feels right";
- balanced density;
- glass quality;
- visual hierarchy quality;
- subjective readability in the owner's actual display.

If UI files changed, Full Release must automatically create an **OWNER_SMOKE: Changed UI visual contract** item listing the impacted surfaces.

Deterministic UI checks may be PROVEN while the final visual quality remains OWNER_SMOKE.

This is a feature, not a weakness.

---

# 7. CHECKPOINT THREE — PROJECTS NAVIGATION THAT ACTUALLY SHIPS

## 7.1 Root cause to fix

`ProjectNavSiblings.tsx` exists, and its component tests pass, but the production `ProjectWorkspace.tsx` still renders the legacy:

- `Conversations · n/50`;
- New Chat text input;
- permanent list of all Project chats.

This is why Test Bench said PROVEN while the owner saw the old UI.

The production workspace must actually use the new navigation.

## 7.2 Do not mount the current all-siblings component unchanged

The existing `ProjectNavSiblings` implementation renders every live chat as a sidebar child row.

That may technically mimic an earlier Interact pattern, but it is wrong for Projects with a 50-chat limit.

Do not simply wire it in and declare victory.

## 7.3 Required Projects navigation model

For each Project in the sidebar:

### Inactive Project
Show only the Project parent row.

Optional metadata may include a compact conversation count such as:

> `12/50`

Do not render all child conversations.

### Active Project
Show:

1. Project parent row;
2. one persistent **current conversation child row**;
3. compact controls for:
   - conversation picker;
   - New Chat.

The current child row should visually read as subordinate to the active Project but remain legible.

### Conversation picker
Open an anchored glass popover containing:

- live conversations for this Project;
- current conversation visibly selected;
- rename where appropriate;
- archive;
- delete;
- archived section collapsed by default;
- restore action;
- `+ New Chat`;
- `n / 50` status;
- max-height + scrolling.

The picker may reveal on hover/focus as a convenience, but must also be explicitly openable by click/touch/keyboard.

Do not make essential functionality depend on hover.

### At 50 chats
- preserve all chats;
- disable New Chat;
- show the exact reason;
- do not silently delete or archive anything;
- do not raise the cap.

### Project count at 50
Likewise preserve the existing Project cap and show a reason when creation is unavailable.

## 7.4 Reuse grammar, not storage

Continue using the existing Project chat authority:

- `ProjectChat`;
- `lastActiveChatId`;
- `MAX_PROJECTS_PER_PROVIDER = 50`;
- `MAX_CHATS_PER_PROJECT = 50`.

Do not introduce `ConversationStore` as a second Project chat database.

The correct relationship remains:

> shared navigation grammar, different domain storage authority.

## 7.5 Required production tests

A Project navigation claim cannot pass by mounting the child component in isolation.

Add a production fixture that mounts the real `ProjectWorkspace`/sidebar path and proves:

- active Project renders exactly one persistent current-chat child row;
- old permanent `Conversations · n/50` block is absent;
- picker lists the other chats;
- switching selects the exact stored chat ID;
- one `aria-current` for the active child;
- New Chat creates a real empty chat and selects it;
- rename commits on Enter/blur;
- Escape cancels;
- archive removes from live picker but preserves storage;
- restore returns it;
- delete confirmation works;
- cancelled delete does nothing;
- 50-chat cap disables creation with reason;
- 50-Project cap remains enforced;
- reload returns to exact `lastActiveChatId`;
- switching Projects does not bleed current chat/state;
- empty Project is safe.

Only then may `plan.projects.nav` become PROVEN.

---

# 8. CHECKPOINT FOUR — REBUILD TEST BENCH AS AN ACTUAL FIRST-CLASS QA WORKSPACE

The delivered Test Bench is not acceptable merely because its data is technically present.

It is currently:

- accidentally pitch-black in light mode;
- dense and clipped;
- table-dominant;
- missing the profile workflow;
- not runnable from its own New Run screen;
- not using the shared intake model;
- visually far behind the approved first-generation direction.

Treat this as a real UI reconstruction, not a color patch.

## 8.1 Root visual regression

v6.6.6 Test Bench CSS uses undefined variables such as:

- `--surface-1`
- `--surface-2`
- `--surface-3`

with dark fallback values.

The project already contains a v6.6.5.3 stylesheet comment explicitly warning that these phantom tokens caused black bars/panels in light mode.

This is a regression of a documented failure class.

Remove those phantom-token usages from Test Bench.

Use the current defined theme/glass tokens.

## 8.2 Required Test Bench information architecture

Retain the simple three-view model:

- **New Run**
- **Runs**
- **Report**

But make each view do its actual job.

Do not turn this into another Mission Control.

Desired feel:

- calm;
- modern;
- visual;
- compact;
- high-information without looking like Jenkins;
- serious QA;
- clearly LocAI;
- usable in both light and dark mode.

## 8.3 New Run — required layout

The previous approved concept is the minimum quality bar, not a literal pixel contract.

### Header
Show:

> **Release Qualification**  
> Baseline + build plan + candidate in. Evidence-backed release report out.

Top-right:
- New Run
- Runs
- Report

### Section 1 — Inputs
Three large-but-compact input cards:

- Baseline
- Build Plan
- Candidate

Each card should show after selection:

- filename/version;
- size/file count;
- identity basis;
- shortened hash/fingerprint;
- status.

Do not use plain text filesystem path fields as the primary user interaction.

Reuse the safe contained/staging/intake substrate rather than inventing an unrelated upload path.

### Section 2 — Qualification Profile
Expose actual profiles:

- Full Release;
- Core Qualification;
- Hub Factory;
- Interact Durability;
- Provider Wire;
- Button Honesty;
- Provider Parity;
- UI Contract.

Selecting a profile should configure the default lanes/cases.

The user may adjust lanes after selecting a profile.

Do not maintain a `profiles.ts` file that the UI ignores.

### Section 3 — Lanes
Represent lanes as selectable glass cards with:

- lane name;
- short human description;
- case count;
- selected state;
- blocked/unavailable reason where relevant.

At minimum:

- Core;
- Hub Factory;
- Interact;
- Provider Wire;
- Plan Compliance;
- Artifact;
- UI Contract.

### Section 4 — Run policy
Compact policy chips:

- `$0 deterministic`;
- `Network: off`;
- `Live canary: disarmed`;
- `AI judge: off`;
- dependency policy;
- selected case count.

Then one clear:

> **Run qualification**

button.

## 8.4 New Run must actually work

The current `App.tsx` mounts `TestBenchPage` without `onRun`, so the Run button is disabled and the UI tells the user to use the CLI.

That does not satisfy a first-class Test Bench workflow.

Fix this without dragging Node modules into the browser.

### Required architecture

Use the existing local/server launcher pattern to expose a narrowly scoped Bench execution route.

The browser:

- stages/selects known inputs;
- submits sanitized Bench run parameters;
- receives a run ID/status;
- polls/subscribes to the result;
- renders the immutable run.

The server/Node side:

- invokes the existing Bench runner;
- keeps network/provider canaries disarmed;
- validates input locations/identities;
- never shell-concatenates arbitrary user command text;
- writes the canonical immutable run.

Do not build a second Bench engine.

The UI remains controller/observer. Node retains execution authority.

## 8.5 Report — lean harder into visualization

The Report should not default to one giant claims table.

Use a visual diagnostic hierarchy.

### Top status hero
A clear status card:

> `CHECKPOINT` or `RELEASE`

with:

- PASS / BLOCKED / FAIL;
- one-sentence reason;
- candidate identity;
- timestamp;
- run ID.

Do not show green RELEASE/PASS if plan coverage is absent.

### Qualification pipeline
Create a compact clickable visual flow, for example:

> Inputs → Core → Hub → Interact → Wire → Plan → UI → Human → Canary

Each node shows state:

- proven;
- contradicted;
- unproven;
- human;
- blocked.

Clicking a node filters/scrolls to its evidence.

This should make the Bench feel like a test bench, not a spreadsheet.

### Summary metric cards
Show separate cards for:

- Proven;
- Contradicted;
- Unproven;
- Owner Smoke;
- Live Canary;
- Plan coverage;
- True regressions.

Avoid a sea of identical green pills.

### Plan coverage visualization
Show:

- accounted / total;
- explicit deferments;
- missing claims;
- groups by build-plan checkpoint/section.

A release should make it visually impossible to overlook an unaccounted required claim.

### Regression delta
Show the four existing categories distinctly:

- true regressions;
- resolved baseline defects;
- inherited defects;
- baseline known failures.

Do not collapse them into one red count.

### Claims/evidence
Use grouped claim cards/rows by lane.

Default row:

- claim;
- verdict;
- strongest evidence.

Expand to forensic details:

- exact test/assertion;
- production callsite;
- request body fixture;
- command;
- stdout/stderr;
- diff/hash;
- timestamp.

Tables may be used inside forensic detail when appropriate, but not as the entire UX.

### Human queue
Separate two cards:

**Needs you**
- visual/experiential owner smokes.

**Would cost money / external behavior**
- live canaries.

They are not failures and must not look like failures.

## 8.6 Runs view

Show immutable historical runs as compact run cards/rows containing:

- level: checkpoint/release;
- gate status;
- candidate;
- run ID;
- date;
- plan coverage;
- regressions;
- superseded/withdrawn status where applicable.

Selecting a run opens its Report.

## 8.7 Theme and layout requirements

- no undefined surface tokens;
- no opaque black slab in light mode;
- no clipped body content;
- Test Bench pane must scroll correctly;
- evidence drawer must not force page overflow;
- status colors must remain legible in both themes;
- selected state uses surface/border/accent, not color alone;
- compact chips do not wrap into tall buttons.

Add deterministic theme/token checks, then leave final aesthetic sign-off to OWNER_SMOKE.

---

# 9. CHECKPOINT FIVE — REPOSITORY INTAKE MUST ACTUALLY ACTIVATE CONTAINED CODE EXECUTION

## 9.1 Stop Repository input from mutating output

In `HubWorkspace.tsx`, selecting the Repository source currently still executes the equivalent of:

`setSettings(... output: 'repo')`

Remove that coupling.

The Repository source tab answers:

> What code are we working from?

Run Setup answers:

> What should this job produce / where should the result land?

Changing input must not silently change output.

Add a deterministic regression for this exact behavior.

## 9.2 Connect contained source to `job.codeJob`

Today `SourceIntakeCard` stores a `containedSource` summary in settings, but `createFromComposer()` only creates `j.codeJob` for seeded live repository/audit flows.

That means a user can attach a ZIP but still create a normal Hub job with no contained workspace tools.

Fix this production handoff.

When a valid contained repository snapshot exists, creating the job must:

- create/configure a contained `codeJob`;
- reference the exact staged snapshot/workspace identity;
- preserve the original source as immutable;
- expose workspace read/write/check tools according to role and mode;
- use the detected verification candidate/profile flow;
- produce a candidate ZIP/code-change artifact;
- never write back to the original uploaded archive.

Do not reimplement hardened ZIP intake.

## 9.3 Durable workspace identity

`SourceIntakeCard` currently has a fallback workspace ID like `hub-draft`.

A real staged repository must belong to a durable draft/job identity, not a shared generic fallback that could collide.

Before staging a real source:

- ensure a real draft/job ID exists;
- bind the staged workspace to it;
- preserve identity when the draft becomes the created job;
- clean abandoned draft workspaces through the existing safe lifecycle if such cleanup exists.

Do not invent broad host filesystem cleanup.

## 9.4 Self-heal deterministic fixture must drive the production create/run path

The existing self-heal core fixture is strong, but add one test that begins from the Mission Control source model and proves:

source snapshot  
→ created Hub job  
→ `codeJob` present  
→ staged contained workspace  
→ failing `npm test`  
→ bounded repair  
→ passing `npm test`  
→ candidate ZIP  
→ original unchanged.

Mock models where needed.

The goal is to prove the product wire, not re-prove archive traversal internals.

---

# 10. CHECKPOINT SIX — CONTROLLED DEPENDENCY ACCESS MUST EXIST BEYOND POLICY HELPERS

## 10.1 Root cause

`dependencyAccess.ts` contains a sensible request/approval/gate/receipt model.

But the actual contained runner still says, in effect:

> only `offline` exists; Controlled Dependency Access is future work.

Therefore v6.6.6 cannot truthfully claim CDA is production-ready.

## 10.2 Implement one real bounded acquisition seam

Do not build arbitrary worker internet.

Implement the smallest production acquisition path needed by the current architecture.

For v6.6.6, it is acceptable to support **one explicitly named ecosystem first** if capability truth says so. The likely first consumer is the audio materializer.

Required sequence:

1. runtime/tool missing;
2. system emits an exact dependency request:
   - ecosystem;
   - package;
   - requested version/range;
   - approved registry/domain;
   - requesting feature/job;
   - reason;
3. owner approval is a distinct action;
4. acquisition runs through one server-side bounded seam;
5. only the approved package/registry is permitted;
6. receipt persists:
   - request ID;
   - approval ID;
   - resolved version;
   - source/registry;
   - hash/bytes where available;
   - time;
   - success/failure;
7. job resumes only when the exact requirement is ready.

Offline remains the default.

No arbitrary URLs.

No general browsing.

No worker-authored network destination.

## 10.3 Deterministic proof without real network

The engineer must not perform a network acquisition during this build.

Use a fake/local acquisition adapter in tests to prove:

- Offline cannot acquire;
- Controlled without approval cannot acquire;
- wrong package approval cannot be reused;
- wrong registry is refused;
- approved exact request reaches only the bounded acquirer;
- receipt persists;
- no general URL path exists.

If only npm-style acquisition is implemented, say so in capability truth. Do not claim pip/cargo/etc. parity.

## 10.4 Audio materializer must consume this seam

The audio materializer may declare a requirement such as an approved media tool.

It must not:

- download independently;
- call arbitrary shell/network commands;
- create a feature-specific bypass around CDA.

One dependency/runtime preparation authority.

---

# 11. CHECKPOINT SEVEN — AUDIO CLIP SOURCE MUST BECOME A REAL MISSION CONTROL SOURCE

## 11.1 Root cause

`src/utils/audioClip.ts` models ranges/provenance, but no production Mission Control UI imports or consumes it.

Tests of the helper are not implementation.

## 11.2 Production source entry

Add Audio as a real source path in:

> Hub → Mission Control → Sources & Context

It may be an explicit `Audio` source tab or an audio-aware source card produced when an audio file enters through External Input / Project file / Previous Job, provided the interaction is obvious.

For this corrective build, favor the clearest implementation over clever abstraction.

The owner must be able to attach/select an audio source without going through a developer-only path.

## 11.3 Collapsed card

Before clipping:

> 🎵 `solo_take.mp3` · `6:14` · **Clip…**

After selection:

> 🎵 `solo_take.mp3` · `01:32–02:17` · `45 sec` · **Edit**

Keep Mission Control compact.

## 11.4 Expanded clip picker

Required:

- waveform or faithful local amplitude visualization;
- play/pause;
- scrub;
- start handle;
- end handle;
- explicit start input;
- explicit end input;
- selected duration;
- Play Selection;
- Reset;
- Use Full File;
- Use Clip;
- keyboard/non-drag range adjustment.

Do not make the waveform itself the only way to set a range.

## 11.5 Range policy

For the initial tablature workflow:

- minimum clip: ~30 seconds;
- maximum clip: ~3 minutes.

The underlying media range schema remains generic.

Policy belongs to the workflow/validator, not the fundamental `AudioClipSource` type.

## 11.6 Canonical bytes and provenance

Original audio remains canonical and unchanged.

Persist enough data to reconstruct the choice:

- source asset ID;
- filename;
- MIME/format;
- source hash;
- full duration;
- start ms;
- end ms;
- selected duration;
- clip hash after materialization;
- materialized format/path;
- provenance/source surface;
- job/source relationship.

Local source bytes remain authoritative.

## 11.7 Ready-to-create truth

Mission Control preflight must state the exact source:

> Sources: 8 Project files · 1 audio clip (45 sec)  
> Audio: `solo_take.mp3 01:32–02:17`

If the user selected a clip, the product must not later silently send the full file.

If `Use Full File` is selected deliberately, say so explicitly.

---

# 12. CHECKPOINT EIGHT — MATERIALIZE THE EXACT CLIP INTO THE CONTAINED JOB

## 12.1 Required contained result

Before worker execution, materialize the exact selected range into the contained job workspace, conceptually:

`/inputs/audio/solo_take__01m32s-02m17s.wav`

WAV is preferred as the first normalized delivery format if it fits the existing sender cleanly.

The derived clip is a job input artifact; the original remains unchanged.

## 12.2 Preview vs materialization

Preview/waveform should be local/browser-native where practical.

Reliable transcoding/clipping may use the approved media dependency through CDA.

Do not call a paid model to create the clip.

## 12.3 Deterministic materialization proof

Use a tiny local/fixture audio file.

Prove:

- range validation;
- derived duration within tolerance;
- original source hash unchanged;
- derived clip hash differs appropriately;
- materialized clip is stored in contained workspace;
- full original is not copied into the worker-delivery path when a bounded range is selected;
- provenance records exact start/end.

Do not use OCR, browser smokes, or provider calls.

---

# 13. CHECKPOINT NINE — THE HUB WORKER MUST ACTUALLY HEAR THE CLIP

This is the most important audio correction.

## 13.1 Root cause

The Gemini sender can serialize an `input_audio` content part into native `inlineData`.

However, the production Hub worker path currently assembles the user message as plain string content.

No production caller constructs the audio part.

Therefore the current product can materialize a WAV in theory and still send **zero audio** to the worker.

## 13.2 Capability invariant

Keep this invariant explicit:

> Provider offers ≠ LocAI transport implements ≠ UI exposes

For audio, additionally distinguish:

> sender serializer supports audio ≠ Hub worker route supplies audio.

## 13.3 Tighten worker capability truth

Do not infer audio support from a broad regex over "Gemini-ish" model names.

Resolve audio capability from the exact LocAI worker/provider/model/transport catalog used by the Hub.

Required preflight states:

- **Supported** — exact LocAI transport can construct and send the audio part;
- **Unsupported** — Run blocked for that worker;
- **Unknown** — Run blocked or requires explicit live-canary status; no silent substitution.

Do not auto-switch to another model.

Do not expose audio capability in unrelated Interact UI simply because the Hub worker transport supports it.

## 13.4 Production Hub message assembly

When a task is explicitly assigned to consume an `AudioClipSource`, the actual Hub worker turn must contain:

1. task/user text;
2. the **materialized selected clip** as structured audio content.

The request must pass through the existing real Hub → `runTurn` → provider sender route.

Do not create a parallel provider-specific "audio-only" client.

Reuse:

- existing auth;
- existing errors;
- existing cost receipt handling;
- existing sender;
- existing task/role scheduling.

## 13.5 Avoid accidental repeated audio cost

Trace the current stateless/continuation semantics before attaching audio to every turn.

Rules:

- do not send the clip to unrelated crew roles;
- do not send it to every task by default;
- send it to the task(s) whose source scope explicitly includes it;
- on provider/tool continuations, retransmit only if the current transport genuinely requires it for context;
- account honestly for repeated bytes/tokens where the provider charges for them.

No hidden full-song attachment.

## 13.6 Required production-path mocked wire tests

The deterministic fixtures must drive the **actual Hub worker route**, not call provider senders directly.

Shared test sequence:

1. create an `AudioClipSource`;
2. choose a bounded range;
3. materialize fixture bytes;
4. create Hub job;
5. assign an exact audio-capable worker from the real current catalog;
6. scope the audio source to the intended task;
7. invoke the real Hub job/task runner;
8. mock the provider endpoint;
9. inspect the actual outbound request.

Assert for every proven audio worker:

- text prompt is present;
- provider/model is exactly the one selected;
- selected clip bytes/reference appears in the exact provider audio field;
- full original bytes do **not** appear;
- range/provenance matches source;
- unsupported worker is blocked **before fetch**;
- unknown worker is not silently replaced;
- no unrelated role receives the audio;
- existing non-audio provider fixtures remain green.

Provider-specific wire assertions:

### Gemini
Prove the shared audio content is translated by the existing Gemini sender into the exact native Gemini audio representation already used by LocAI.

### OpenAI GPT-Audio-1.5
Prove the shared audio content reaches the existing OpenAI Chat Completions worker route as the native OpenAI-style `input_audio` content part.

Only after the relevant provider fixture passes may LocAI claim:

> the Hub production route delivers the selected clip to that exact capable worker.

The statement:

> the external provider actually understands/transcribes the clip correctly

remains LIVE_CANARY until the owner spends money.

## 13.7 GPT-Audio-1.5 — Hub/Squad-only integration

This is a bounded addition to the existing audio-worker contract, not an OpenAI modernization project.

### Exact supported model

Add:

> `gpt-audio-1.5`

to the **Hub/Squad worker model catalog only**.

Do not add other GPT audio-capable models.

Do not add this model to ordinary Interact navigation/model selectors as part of this release.

### Transport contract

Use the existing OpenAI Chat Completions-compatible Hub worker sender.

The shared LocAI audio source composer already uses the OpenAI-style shape:

`{ type: "input_audio", input_audio: { data: <base64>, format: "wav" } }`

For GPT-Audio-1.5, that shape should travel through the proven OpenAI Chat Completions worker route without a new provider-specific audio client.

Do not create:

- a Realtime transport;
- a Realtime session lifecycle;
- a new Responses audio path;
- a second OpenAI worker client.

### Responses-route guard

Trace the existing OpenAI sender logic carefully.

If LocAI can dynamically move a GPT worker turn from Chat Completions onto Responses because of hosted tools, MCP, reasoning/tool combinations, or other settings, an audio-consuming GPT-Audio-1.5 task must **not** silently follow that branch unless that exact branch is separately proven for audio.

For v6.6.6:

- keep GPT-Audio-1.5 audio tasks on the proven Chat Completions path;
- or block incompatible tool/config combinations in preflight with an exact reason.

Do not silently drop audio.

Do not silently reroute.

### Capability truth

Model capability truth must identify at least:

- provider: OpenAI;
- model: `gpt-audio-1.5`;
- surface: Hub/Squad;
- transport: existing OpenAI Chat Completions worker route;
- `audioInput: true`;
- accepted materialized source format(s);
- unsupported/blocked combinations.

Do not infer OpenAI audio capability from provider family membership.

Only the exact proven model/transport pair becomes eligible.

### Planner / Squad eligibility

When a job/task declares an audio-input requirement, Planner may consider:

- proven Gemini audio-capable worker(s);
- GPT-Audio-1.5.

Planner must **not** consider:

- GPT-Audio Mini;
- GPT-Realtime-1.5;
- other OpenAI models merely because upstream docs mention audio;
- any worker whose exact LocAI transport lacks proven audio delivery.

No hidden substitution.

Planner rationale/selection metadata should preserve why a worker qualified for the audio task.

### Cost truth

GPT-Audio-1.5 uses audio-specific usage/pricing semantics.

Update the existing pricing/cost authority so Hub can estimate and record audio usage without pretending audio input is ordinary text input.

Do not duplicate provider pricing in the audio source component.

Keep one pricing authority and update it from the current provider contract used by LocAI.

### Required GPT-Audio-1.5 deterministic fixture

Drive:

> Mission Control AudioClipSource  
> → materialized bounded WAV  
> → real Hub task runner  
> → exact GPT-Audio-1.5 worker  
> → existing OpenAI Chat Completions sender  
> → mocked OpenAI endpoint

Assert:

- selected model is exactly `gpt-audio-1.5`;
- endpoint/transport is the existing Chat Completions worker route;
- outbound message contains the expected `input_audio` part;
- bytes correspond to the selected derived clip;
- full original audio is absent;
- planner sees GPT-Audio-1.5 as eligible for an `audioInput` task;
- planner does not see the explicitly excluded OpenAI audio models as candidates;
- an incompatible config that would force an unproven route is blocked before fetch;
- existing OpenAI text/image/chat worker fixtures remain green.

No live OpenAI request is allowed during the builder's deterministic qualification.

---

# 14. CHECKPOINT TEN — CROSS-SPACE TELEMETRY MUST BE WIRED AT REAL SETTLEMENT POINTS

## 14.1 Root cause

`outcomeBridge.ts` exists, but production surfaces do not invoke it.

A bridge helper is not telemetry capture.

## 14.2 Wire the existing substrate; do not create another datastore

Add normalized event emission at the actual settled paths for:

- Interact;
- Projects;
- Roundtable.

Use the existing telemetry/outcome authority.

Do not redesign Squad scoring.

## 14.3 Interact

At a real completed/failed turn settlement, emit the normalized outcome with what is actually known:

- surface;
- provider/model;
- mode/task class;
- tools used;
- token/usage fields where available;
- latency;
- cost quality;
- retry/error;
- continuation outcome;
- IDs/timestamp.

Do not infer "quality" from mere completion.

## 14.4 Projects

Do the same at the real Project conversation settlement path.

Include Project/conversation IDs as appropriate without leaking across Projects.

Do not conflate Project Builder write success with conversational quality.

## 14.5 Roundtable

Emit at real round/task/session settlement, using its existing worker execution identities.

Avoid duplicate events for the same underlying execution.

## 14.6 Confidence semantics

Capture observations; do not invent scores.

Examples:

- completed response → weak observed evidence;
- continued without retry / reused output → moderate;
- deterministic V&V / owner acceptance / Bench proof → strong.

The scoring/Planner work comes later.

## 14.7 Spend and quality remain separate

For generative work:

- financial accounting may eventually include billed failures;
- failed/refused/invalid generations do not become positive quality evidence.

Do not change this separation in v6.6.6.

## 14.8 Required production tests

Drive the real settlement handlers for:

- Interact;
- Projects;
- Roundtable.

Assert a normalized telemetry record appears exactly once with:

- correct surface;
- correct provider/model;
- expected execution identity;
- no cross-space ID bleed;
- no accidental Squad ranking mutation.

A pure `bridgeOutcome()` unit test cannot prove the plan claim.

---

# 15. CHECKPOINT ELEVEN — RELEASES / QUALIFICATION AUTHORITY MUST FOLLOW THE CURRENT RUN

## 15.1 Remove v6.6.5.3 hard-coding from current renderer

The qualification renderer/current summary must not be hard-coded to:

`v6.6.5.3-qualification.json`

Make generation driven by:

- current package version and promoted run; or
- an explicit promoted qualification alias.

One authority.

## 15.2 Releases should answer "what shipped?"

For v6.6.6, the existing Releases row must pull its qualification summary from the actual promoted corrected v6.6.6 run.

Show:

- qualification level;
- gate;
- run ID;
- plan coverage;
- owner-smoke/live-canary remainder;
- deep-link to Test Bench report.

Do not maintain a hand-written second set of qualification counts.

## 15.3 Correct v6.6.6 history honestly

Do not erase the bad release.

Release notes/history should record that:

- the initial v6.6.6 checkpoint introduced the substrate;
- its self-qualification overclaimed several one-layer-short implementations;
- the corrected/reissued v6.6.6 completed the production wiring and hardened the grader.

This is valuable project history.

---

# 16. CHECKPOINT TWELVE — TABLATURE TRANSLATION BENCHMARK READINESS

The objective of this build is not to guarantee excellent guitar transcription.

The objective is to make one real paid attempt rational instead of speculative.

## 16.1 Owner workflow to support

The owner should be able to do:

> attach rights-cleared/original song  
> → select ~30–45 sec guitar passage  
> → Use Clip  
> → let Planner consider only exact proven audio-capable Hub/Squad workers  
> → choose/approve the actual worker  
> → custom job: "Listen to the supplied audio clip and annotate the lead guitar with standard six-string tablature in bar form."  
> → Run  
> → worker actually receives exact clip  
> → tablature becomes an artifact

For v6.6.6 the eligible audio-worker pool may include:

- exact proven Gemini audio-capable worker(s);
- **GPT-Audio-1.5** through the proven OpenAI Chat Completions worker route.

Do not require a live comparison between providers for release qualification.

## 16.2 Make the output a real artifact, not only a worker chat report

Use the existing Project-file/artifact machinery.

For the benchmark task, the worker should be instructed/allowed to produce:

`tablature.md`

The result should surface through the existing produced-artifact/file path.

Do not invent a separate tablature database.

A plain Markdown Project artifact is sufficient for first generation.

## 16.3 Minimal deterministic artifact contract

Before spending money, mock a provider response/tool sequence and prove the Hub can create and surface:

`tablature.md`

Acceptance for the deterministic fixture:

- file exists;
- non-empty;
- registered in produced artifacts;
- visible through normal Hub artifact/file UI;
- linked to job/task/model lineage;
- preserves source clip provenance.

A lightweight structural check may look for six standard string labels / bar-form text, but do not make the release depend on a brittle musical parser.

The deterministic fixture proves the artifact plumbing, not musical accuracy.

## 16.4 Paid canary preflight tripwire

The real Run button must refuse the paid canary unless all are true:

- source audio exists;
- clip/full-file choice is explicit;
- selected range is valid;
- derived clip materialization is ready;
- exact worker capability is `audioInput: true` for the Hub transport;
- no unresolved CDA prerequisite;
- output/artifact task is configured;
- estimated spend is visible;
- no hidden worker substitution.

If any of those are false, stop before provider fetch.

## 16.5 First paid canary — owner only

Recommended first real attempt after v6.6.6:

- original/rights-cleared guitar clip;
- 30–45 seconds;
- one inexpensive exact audio-capable Gemini worker shown by LocAI;
- one task;
- no unnecessary crew fan-out;
- expected artifact: `tablature.md`.

Acceptance:

1. request is sent once as intended;
2. receipt identifies actual worker/model;
3. response contains clip-specific analysis;
4. `tablature.md` is produced;
5. artifact persists;
6. actual spend is recorded if provider returns it.

Do not grade note-perfect accuracy yet.

---

# 17. TEST BENCH PROFILE / CASE SET AFTER THE CORRECTION

Seed/retain these profiles:

## Full Release
Composes all required release lanes.

## Core Qualification
- version;
- typecheck;
- build;
- package cleanliness;
- security/path invariants.

## Hub Factory
- source intake;
- repository → code job;
- self-heal;
- CDA;
- audio source/materialization;
- artifact output.

## Interact Durability
- existing Interact durability;
- handoff/ticket policy;
- Interact telemetry.

## Provider Wire
- capability truth;
- request serialization;
- event parsing;
- Hub audio worker request wire.

## Button Honesty
Retain reusable criteria and historical lineage.

## Provider Parity
Retain reusable criteria without checkbox-parity theater.

## UI Contract
New:
- token integrity;
- changed UI mount evidence;
- basic interaction/accessibility invariants;
- automatic owner-smoke queue for changed visual surfaces.

## Artifact
- produced file/artifact lineage;
- future runtime checks when applicable.

---

# 18. REQUIRED DETERMINISTIC TEST MATRIX

Do not rely on one giant `test:v666` result.

The exact script names may follow project conventions, but the matrix must cover these behaviors.

| Area | Required deterministic proof |
|---|---|
| Version | package/app/release version all agree |
| Projects | real ProjectWorkspace path mounts current-child + picker model |
| Project caps | 50 Project / 50 chat behavior preserved |
| Test Bench UI | New Run uses profiles/lanes and controller is wired |
| Test Bench gate | same manifest → same level/gate in CLI, UI, Markdown |
| Plan coverage | missing production evidence keeps claim unproven |
| UI Contract | phantom/undefined token regression caught |
| Repository input | selecting Repository does not mutate output |
| Repository execution | contained source creates real codeJob |
| Self-heal | attach/stage/fail/repair/pass/candidate/original immutable |
| CDA | offline block + exact approved bounded fake acquisition + receipt |
| Audio UI | production Mission Control mounts/uses clip picker |
| Audio range | range/provenance/canonical source |
| Audio materialization | selected fixture range produces contained derived clip |
| Audio capability | exact supported/unsupported worker preflight |
| Audio wire | real Hub worker route emits selected clip in outbound request |
| GPT-Audio-1.5 wire | real Hub route uses existing OpenAI Chat Completions sender and emits native `input_audio` for exact `gpt-audio-1.5` worker |
| Audio planner eligibility | exact proven Gemini worker(s) + GPT-Audio-1.5 may qualify; excluded/unproven OpenAI audio models do not |
| No full-source leak | original fixture bytes absent from bounded request |
| Artifact | mocked worker can produce registered `tablature.md` |
| Interact telemetry | production settlement emits normalized event |
| Projects telemetry | production settlement emits normalized event |
| Roundtable telemetry | production settlement emits normalized event |
| Releases | current version resolves to current promoted qualification |
| Theme/build | both theme token contracts compile; no phantom Bench surfaces |
| Typecheck | pass |
| Production build | pass |
| Package cleanliness | pass |

Where a browser-like DOM is needed, use the existing deterministic component test setup. Do not launch the owner's browser.

---

# 19. WALLET-CONSCIOUS OWNER SMOKE PLAN AFTER PACKAGE

The builder does **not** run these.

The package should include an updated owner smoke guide in this order.

## Smoke A — Projects navigation — $0

1. Open a Project with multiple chats.
2. Confirm only the current chat is persistently shown as the child.
3. Open the picker by click/keyboard.
4. Switch chats.
5. Rename/archive/restore.
6. Create a chat.
7. Reload.
8. Check a second Project for isolation.
9. Confirm `n/50` and limit behavior are sensible.

Visual acceptance:
- no tab city;
- no old permanent conversation list;
- current child hierarchy feels intentional.

## Smoke B — Test Bench visuals and interaction — $0

Use the actual New Run UI.

Confirm:

- no black slab in light mode;
- profile selector exists;
- lane cards are understandable;
- baseline/plan/candidate cards are readable;
- Run qualification is functional;
- Report is visual, not a giant table;
- Plan Coverage omissions are obvious;
- human/canary queues are clear;
- dark mode is still legible.

## Smoke C — Repository preflight / self-heal — initially $0 provider spend

Use `LocAI-SelfHeal-Smoke.zip`.

Before any model spend, confirm:

- Repository selection does not alter Output;
- contained source is attached;
- code-job state/workspace is real;
- verification candidate is visible.

Then perform the existing live self-heal smoke if desired/approved.

## Smoke D — Audio source — $0

Use a local audio file.

Confirm:

- attach/select;
- waveform;
- play;
- range handles;
- numeric/keyboard alternatives;
- 30s–3m validation;
- Play Selection;
- Use Clip;
- collapsed card;
- Ready-to-create summary;
- exact range survives navigation where expected.

## Smoke E — Telemetry — piggyback on normal use

Do not buy extra calls solely for telemetry.

As the owner naturally tests Interact/Projects/Roundtable, inspect the resulting normalized events.

## Smoke F — Guitar canary — paid, last

Confirm the Planner candidate set contains only exact proven audio workers, including GPT-Audio-1.5 when its deterministic wire passed.

Only after A–E and corrected Bench qualification are satisfactory.

Use one short rights-cleared/original clip and one exact audio-capable worker chosen/approved by the owner from the proven candidate set.

There is **no requirement to pay for both Gemini and GPT-Audio-1.5** during the first canary. One carefully chosen worker is enough to prove the end-to-end paid path.

This is the first point where provider spend is justified.

---

# 20. DOCUMENTATION / RELEASE STATE

Update at minimum:

- `BUILD_STATE.md`;
- the existing v6.6.6 changelog/release-notes entry (continue it; do not create a new version entry);
- `docs/LocAI_CONTRACTS.md` with the UI Change Acceptance Contract;
- Test Bench architecture/qualification docs;
- source intake/contained code-job contract;
- CDA policy/actual supported ecosystem;
- Audio Clip Source + Audio Worker Delivery contract;
- telemetry event contract;
- owner smoke guide;
- CODEMAP where changed;
- qualification report generated from the real final Bench run.

Archive superseded temporary corrective docs according to project convention.

Do not archive the frozen v6.6.6 build plan that is needed as historical qualification authority.

---

# 21. VERSION / PACKAGE HYGIENE — REISSUE v6.6.6, DO NOT BUMP

The delivered v6.6.6 checkpoint is being corrected and **reissued under the same v6.6.6 version**.

This corrective pass is **not** v6.6.6.1 and must not create any new version number.

The current version already is v6.6.6. Preserve it everywhere.

Required:

- keep package/app version at `6.6.6`;
- do **not** increment package version, app version, release version, schema version, or any other user-visible release identifier solely for this corrective pass;
- continue the existing **v6.6.6** release notes entry in the UI rather than creating a new release entry;
- update applicable current project documentation to reflect the completed/fixed v6.6.6 implementation;
- preserve historical checkpoint/qualification artifacts where needed for auditability, but do not present them as a separate shipped version;
- package root folder/name should identify v6.6.6;
- candidate manifest must identify the actual corrected v6.6.6 candidate, not an old workspace folder name;
- promoted qualification must point to the immutable corrected v6.6.6 run;
- ZIP must exclude:
  - `node_modules`;
  - `.git`;
  - `.locai`;
  - temporary test workspaces;
  - unrelated cache/output.

Do not create a v6.6.6.1 release row, changelog section, package identity, or version bump.

Do not call v6.6.6 current until the corrected release gate says RELEASE.

---

# 22. DEFINITION OF DONE — v6.6.6

The corrective build earns RELEASE only when all of the following are true.

## Qualification integrity

- [ ] the initial v6.6.6 false-positive checkpoint run is preserved but visibly superseded/withdrawn by the corrected v6.6.6 qualification.
- [ ] Plan coverage is embedded in the qualification manifest authority.
- [ ] Input identities/hashes are embedded in the same authority.
- [ ] UI, Markdown, CLI and Releases derive the same gate/level from the same run.
- [ ] Full Release cannot pass with missing plan coverage.
- [ ] Claim-specific evidence requirements prevent helper-only false positives.
- [ ] Production claims cannot be satisfied by OWNER_SMOKE/LIVE_CANARY alone.
- [ ] Folder intake deferment cites this explicit corrective-plan authority.

## Design contract

- [ ] UI Change Acceptance Contract added to existing contract authority.
- [ ] UI Contract Bench profile/cases exist.
- [ ] Undefined/phantom-token regression is deterministically catchable.
- [ ] Changed visual surfaces generate OWNER_SMOKE.
- [ ] Machine does not pretend to prove aesthetics.

## Projects

- [ ] Real production Projects workspace uses new navigation.
- [ ] Current conversation is the one persistent child row.
- [ ] Remaining chats live in an accessible picker.
- [ ] Hover may assist but is not required.
- [ ] 50 Project cap preserved.
- [ ] 50 chats/Project cap preserved.
- [ ] reload/isolation/rename/archive/delete/new-chat behavior proven.
- [ ] old permanent conversation-list UI removed from the production path.

## Test Bench

- [ ] Test Bench no longer uses phantom `--surface-*` tokens.
- [ ] light and dark structural surfaces are legible.
- [ ] New Run accepts/stages baseline + plan + candidate through safe intake.
- [ ] Qualification profile selector is real.
- [ ] lane selection is real.
- [ ] Run qualification works from the UI through bounded local server execution.
- [ ] no provider/network canary is triggered by deterministic Run.
- [ ] Report uses visual status/pipeline/coverage/delta hierarchy.
- [ ] evidence remains inspectable.
- [ ] Runs view shows immutable history and supersession truth.

## Repository / self-heal

- [ ] selecting Repository does not change output.
- [ ] staged contained source creates a contained code job.
- [ ] durable draft/job workspace identity used.
- [ ] self-heal production-path fixture passes.
- [ ] original source remains unchanged.
- [ ] candidate ZIP/code-change output works.

## Controlled Dependency Access

- [ ] actual production bounded acquisition seam exists.
- [ ] offline remains default.
- [ ] exact owner approval required.
- [ ] arbitrary URL/general networking impossible through this seam.
- [ ] receipt persists.
- [ ] deterministic fake-acquirer tests pass.
- [ ] capability docs say exactly which ecosystem(s) are implemented.

## Audio

- [ ] Mission Control exposes a real Audio Clip Source.
- [ ] waveform/play/scrub/range controls exist.
- [ ] keyboard/non-drag controls exist.
- [ ] range policy enforced by workflow, not schema.
- [ ] original source remains canonical.
- [ ] exact selected clip materializes into contained workspace.
- [ ] source summary identifies exact range/full-file choice.
- [ ] exact Hub worker capability is resolved pre-Run.
- [ ] unsupported/unknown worker cannot receive audio by hidden substitution.
- [ ] real Hub task runner constructs structured audio content.
- [ ] mocked real provider request contains selected clip.
- [ ] original full file is absent from bounded request.
- [ ] existing text/image Gemini behavior remains green.
- [ ] no Gemini modernization performed.
- [ ] exact `gpt-audio-1.5` worker is added to Hub/Squad only.
- [ ] GPT-Audio-1.5 capability truth names the exact proven OpenAI Chat Completions transport.
- [ ] Planner can consider GPT-Audio-1.5 for `audioInput` tasks.
- [ ] Planner does not consider GPT-Audio Mini, GPT-Realtime-1.5, or other unproven OpenAI audio models.
- [ ] real mocked Hub → GPT-Audio-1.5 → OpenAI Chat Completions request contains the selected clip as `input_audio`.
- [ ] incompatible settings that would force an unproven OpenAI audio route are blocked before fetch.
- [ ] existing OpenAI non-audio worker fixtures remain green.
- [ ] no OpenAI Realtime or new Responses audio transport is introduced.

## Telemetry

- [ ] Interact production settlement emits normalized outcome.
- [ ] Projects production settlement emits normalized outcome.
- [ ] Roundtable production settlement emits normalized outcome.
- [ ] no duplicate datastore introduced.
- [ ] no Squad scoring redesign.
- [ ] spend and quality-evidence semantics remain separated.

## Tablature readiness

- [ ] a custom audio-consuming Hub task can produce `tablature.md`.
- [ ] the file is registered/surfaced as a normal artifact.
- [ ] deterministic mock path proves source → worker request → artifact.
- [ ] paid canary preflight blocks if audio/materialization/capability is not ready.
- [ ] musical accuracy remains outside this corrective release gate.

## Final gates

- [ ] relevant narrow suites pass.
- [ ] v6.6.5.3 regressions relevant to touched areas pass.
- [ ] typecheck passes.
- [ ] production build passes.
- [ ] final Full Release Test Bench run says RELEASE for legitimate reasons.
- [ ] required plan claims have no unresolved contradiction/blocker.
- [ ] release artifacts are generated from the immutable final corrected v6.6.6 run.
- [ ] the corrected/reissued v6.6.6 ZIP is returned to the owner.

---

# 23. RECOMMENDED EXECUTION ORDER

This order is intended to reduce rework and protect usage.

## Phase A — fix the grader before asking it to grade anything
1. manifest authority;
2. plan coverage/gate;
3. evidence requirements;
4. v6.6.6 adjudication;
5. targeted anti-false-positive tests.

Checkpoint.

## Phase B — install durable UI contract
1. document invariant-level design contract;
2. deterministic token/theme checks;
3. UI Contract profile;
4. OWNER_SMOKE auto-queue behavior.

Checkpoint.

## Phase C — terminate the existing product wires
1. Projects production navigation;
2. Repository input/output decoupling;
3. contained source → codeJob;
4. telemetry production callsites.

Checkpoint.

## Phase D — CDA + Audio
1. production bounded CDA seam;
2. Audio source UI;
3. materializer;
4. exact worker capability truth;
5. Hub structured audio delivery;
6. bounded GPT-Audio-1.5 Hub/Squad catalog + Planner integration on the existing OpenAI Chat Completions route;
7. mocked Gemini + GPT-Audio-1.5 production-wire fixtures;
8. tablature artifact fixture.

Checkpoint.

## Phase E — Test Bench visual reconstruction + functional New Run
The corrected grader now has enough truth to grade this UI.

1. inputs/profile/lanes;
2. actual run controller;
3. visual Report;
4. Runs history;
5. theme pass;
6. production behavior tests.

Checkpoint.

## Phase F — docs / final deterministic qualification / package
1. targeted suites;
2. typecheck;
3. build;
4. Full Release Bench run;
5. generate qualification;
6. update Releases/BUILD_STATE;
7. package;
8. return ZIP.

Do not insert optional exploratory work between steps 6 and 8.

---

# 24. STOP CONDITIONS

Stop and report instead of improvising if:

- implementing audio on the current Gemini transport would require a Gemini modernization;
- safe CDA would require unrestricted worker internet;
- Test Bench UI execution would require browser-importing Node APIs;
- a production route cannot be proven without a real provider call;
- the build environment lacks a required deterministic dependency and acquiring it would violate the no-network/no-extra-install constraint;
- a proposed "fix" would replace proven local-first storage with provider-side canonical state.

In those cases:

- leave deterministic implementation as far as safely complete;
- mark exact claim `BLOCKED` or `LIVE_CANARY` as appropriate;
- package the stable checkpoint;
- tell the owner exactly what remains.

Do not convert a blocker into a green claim.

---

# 25. FINAL ENGINEER REMINDER

The central correction in v6.6.6 is not "make the tests green."

It is:

> **Make the production path consume the feature, then make Test Bench prove that exact consumption.**

A helper is not a feature.  
A component is not a mounted UI.  
A serializer is not a worker route.  
A telemetry adapter is not telemetry capture.  
A green broad suite is not plan completion.  
A beautiful mockup is not a shipped interface.  
An upstream provider capability is not a LocAI capability.  
A machine-verifiable design rule is not human aesthetic approval.

The foundation in v6.6.6 is worth preserving. Finish the wires, repair the labels on the circuit breaker panel, turn the master bedroom right-side up, and return the house keys before the usage meter hits zero. 🤘
