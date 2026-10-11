# LocAI Studio v6.6.6 Build Plan
## 🤘 Controlled Dependency Access + Test Bench + Repository Intake + Projects Conversation Navigation + Audio Clip Source + Telemetry Capture

**Baseline:** accepted/frozen `v6.6.5.3` candidate after owner smoke and final qualification corrections  
**Target:** `v6.6.6`  
**Release type:** major capability / infrastructure release  
**Theme:** **Qualification & Execution Infrastructure**

This release should feel like a meaningful step forward, not another corrective patch.

The goal is to take the execution/verification machinery LocAI already has and turn it into a first-class product:

> **Mission Control manufactures.**  
> **V&V inspects the artifact/task.**  
> **Test Bench qualifies the factory/release.**

At the same time, this release should close the owner-facing repository intake gap that blocked the first live self-heal smoke, add the first reusable audio-source primitive for Hub jobs, align Projects with the proven Interact conversation grammar, and begin collecting normalized cross-space outcome telemetry for later Squad learning.

---

# 0. IMPORTANT BASELINE / RELEASE BOUNDARY

v6.6.5.3 is the architectural baseline.

Preserve:

- durable Interact conversations;
- per-conversation Chat/Coding mode;
- exact-conversation handoff;
- Ticket diagnosis policy;
- GPT conversational imaging;
- provider capability truth work;
- Hub/Build Crew durability;
- self-heal contained workspace machinery;
- local-first Gallery/source authority;
- release Qualification manifest/reporting substrate.

Do **not** reopen corrective v6.6.5.x architecture unless a real regression is discovered.

---

# 1. Explicitly deferred from v6.6.6

Do **not** bundle Gemini modernization into this release.

Gemini modernization remains a dedicated later branch because the current Gemini transport is working and the migration touches shared streaming/state infrastructure.

Deferred:

- Gemini Interactions API migration;
- Gemini shared streaming transport;
- Gemini provider-side conversation/storage policy redesign;
- broad Gemini MCP modernization.

Also deferred:

- Compare modernization;
- Artifact Runtime II live website/app preview;
- chess benchmark;
- external deployment/domain execution;
- Squad scoring redesign;
- full generative-model Hub incorporation;
- AI Music Studio;
- global Accounts redesign.

This release may create substrate those items will consume.

---

# 2. Owner-proven / owner-unproven distinction

The owner has **not yet completed a full live self-healing workflow**.

The first attempted self-heal smoke was blocked before execution because Mission Control exposed no owner-facing arbitrary repository ZIP/folder intake.

Record that as:

> **Live Self-Heal Smoke — BLOCKED**  
> Stage: repository/source intake  
> Reason: Mission Control provides no owner-facing local ZIP/folder repository input path.

v6.6.6 must fix that intake seam and use the same tiny disposable self-heal fixture as an acceptance test.

Do not claim live self-heal owner proof until that run succeeds.

---

# CHECKPOINT ONE — Shared Contained Source Intake + Controlled Dependency Access

# 3. Shared Contained Source Intake

Build one reusable intake primitive that Mission Control and Test Bench both consume.

Conceptually:

> **local ZIP / local folder / prepared repository**  
> → validate  
> → fingerprint/hash  
> → immutable source snapshot  
> → contained working copy  
> → execution/qualification

Do not create separate intake implementations for Hub and Test Bench.

## Supported source forms

### A. Repository ZIP
Owner can attach a repository/project ZIP.

Required:

- safe archive validation;
- zip-slip/path traversal protection;
- no executable auto-run during intake;
- source manifest;
- file count;
- total size;
- fingerprint/hash;
- visible top-level file preview;
- clear local/canonical source identity.

### B. Local folder
Where current desktop/browser environment safely supports directory selection:

- choose folder;
- enumerate safely;
- capture snapshot identity;
- create contained copy;
- preserve original path only as local provenance, not execution authority.

No arbitrary host filesystem roaming.

### C. Prepared Repository
Reuse repositories LocAI already prepared/indexed.

Show:

- repository identity;
- current prepared fingerprint;
- root;
- verification profile if known;
- last-prepared time;
- stale/current indication where available.

---

# 4. Mission Control Repository source tab — input means input

The current Repository tab is confusing because it exposes an **Output** selector rather than an input repository source.

Fix the information architecture.

## Repository source tab should answer:

> **What code are we working from?**

Expose:

- `Attach ZIP`
- `Choose folder`
- `Prepared repositories ▾`

After selection, show a compact source card:

> `LocAI-SelfHeal-Smoke.zip`  
> `3 files · 609 B · fingerprint verified`  
> `Contained copy will be created. Original stays untouched.`

Optionally expand:

- `math.js`
- `test.js`
- `package.json`

If scripts are detected:

> `Verification candidate: npm test`

## Run Setup should answer:

> **What should this job produce / where should its artifact land?**

Keep output destination controls in Run Setup, not inside Repository source intake.

Do not use the same `Repository` label for opposite input/output semantics.

---

# 5. Self-heal fixture acceptance

Use the existing disposable fixture:

`LocAI-SelfHeal-Smoke.zip`

Contents:

- `math.js` intentionally returns `a - b`;
- `test.js` expects `add(2,3) === 5`;
- `package.json` runs `node test.js`.

Required live/deterministic flow:

1. attach ZIP;
2. safe inspect;
3. contained copy created;
4. run `npm test`;
5. observe deterministic failure;
6. diagnosis cites actual failure/source;
7. proposed diff is bounded;
8. owner can inspect before approval;
9. repair only contained copy;
10. rerun `npm test`;
11. pass;
12. candidate ZIP produced;
13. original uploaded/source snapshot remains untouched.

The expected substantive diff:

```diff
 export function add(a, b) {
-  return a - b;
+  return a + b;
 }
```

If the system proposes broad rewrites/dependencies for this fixture, qualification should fail.

---

# 6. Controlled Dependency Access

Controlled Dependency Access extends the current safe/offline execution posture.

It must **not** become unrestricted worker internet.

## Modes

### Offline
Current safest mode.

- no dependency downloads;
- use only available local/contained dependencies;
- missing prerequisites produce honest blockers.

### Controlled Dependency Access
Explicitly approved bounded acquisition.

Required policy fields may include:

- package ecosystem;
- package name;
- exact/range version;
- approved registry/domain;
- reason;
- requesting lane/job;
- size/metadata where known;
- one-time vs reusable approval;
- receipt.

No arbitrary URLs.

No browser/general web access just because a package is missing.

## Approval

Before acquisition, show:

> Dependency: `ffmpeg` / package  
> Source: approved registry  
> Requested by: Audio Clip materialization / build  
> Why: exact reason  
> Network scope: package retrieval only

Owner approval required unless a later explicit trust policy exists.

## Receipt

Record:

- requested dependency;
- resolved version;
- source;
- timestamp;
- requesting job/Bench run;
- bytes/hash where practical;
- success/failure.

---

# 7. Reusable dependency/runtime preparation seam

Test Bench, Mission Control code jobs, Audio Clip materialization, and future Artifact Runtime II should consume the same runtime/dependency preparation authority.

Do not create per-feature network exceptions.

---

# CHECKPOINT TWO — Full Hub Test Bench v1

# 8. Test Bench is a first-class Hub tab

Add:

> **Hub → Test Bench**

Recommended Hub rail:

- Mission Control
- Work Queue
- **Test Bench**
- Global Ledger
- Squad

Test Bench is not another Mission Control job builder.

Its purpose is:

> qualify a release/candidate/system against known contracts.

---

# 9. Test Bench primary workflow

The first-generation workflow should be:

> **Baseline + Build Plan + Candidate**  
> → choose Qualification Profile / lanes  
> → run deterministic qualification  
> → collect evidence  
> → grade claims  
> → generate owner-smoke / live-canary queue

## Inputs

Three first-class inputs:

### Baseline
Example:

`LocAI v6.6.5.3.zip`

### Build Plan
Frozen plan artifact.

### Candidate
Example:

`LocAI v6.6.6.zip`

Each input should show:

- filename/version;
- hash;
- size;
- source;
- immutable identity.

---

# 10. Test Bench views

Use a simple three-view model:

- **New Run**
- **Runs**
- **Report**

Do not overload the first generation with dashboards.

---

# 11. Qualification Profiles

Profiles compose lanes/cases.

Seed at least:

- Full Release
- Button Honesty
- Provider Parity
- Interact Durability
- Hub Factory
- Core Qualification

Historical Hub presets such as Button Honesty / Parity Audit should not simply disappear.

Preserve historical jobs/presets for lineage, but graduate their reusable criteria into Bench profiles.

Mission Control should increasingly focus on manufacturing new work/artifacts.

---

# 12. Core Test Bench lanes

## Core
- package/version truth;
- typecheck;
- production build;
- required files;
- path/security invariants;
- dependency/runtime preparation;
- package cleanliness.

## Hub Factory
- Mission Control source capture;
- contained source intake;
- Build Crew continuity;
- resumability/checkpoints;
- self-heal deterministic fixtures;
- candidate package;
- artifact state machine.

## Interact
- sibling conversation durability;
- reload isolation;
- delete;
- Chat/Coding mode isolation;
- handoffs;
- diagnosis turn policy;
- Ticket origin/egress.

## Provider Wire
- provider offer vs transport vs UI truth;
- actual request serialization;
- actual event parsing;
- capability-gated tool exposure;
- no helper-only claims.

## Plan Compliance
- build-plan requirement → implementation evidence;
- source/callsite proof;
- request/response fixtures;
- explicit deferments;
- owner-smoke identification.

## Artifact
Initially optional.

- artifact presence;
- schema/structure;
- deterministic runtime checks;
- future Artifact Runtime II integration.

---

# 13. Verdict vocabulary

Use one shared authority:

- `PROVEN`
- `SUPPORTED`
- `CONTRADICTED`
- `UNPROVEN`
- `OWNER_SMOKE`
- `LIVE_CANARY`
- `BLOCKED`

## Rules

### PROVEN
Deterministic production-path evidence proves it.

### SUPPORTED
Evidence supports it but semantic/model interpretation is required.

### CONTRADICTED
Source/runtime evidence disproves the claim.

### UNPROVEN
Implementation may exist, but required production-path proof is absent.

### OWNER_SMOKE
Human visual/experiential judgment required.

### LIVE_CANARY
Only a real provider/service call can prove remaining behavior.

### BLOCKED
Environment/prerequisite prevented qualification.

---

# 14. Evidence-first report

The Test Bench Report is the heart of the feature.

Default summary should show:

> `21 Proven · 0 Contradicted · 3 Owner Smoke · 2 Live Canary`

Also show regression delta:

> `+4 newly proven`  
> `0 regressions`  
> `1 UNPROVEN → PROVEN`

## Claims & Evidence table

Each row:

- claim;
- verdict;
- strongest evidence.

Example:

> GPT masked edit reaches provider wire  
> `PROVEN`  
> outgoing Responses fixture · `test:v666`

Click row to expand evidence.

---

# 15. Evidence drawer

Each claim can expose:

- test case;
- source/callsite;
- exact command;
- exit code;
- request fixture;
- response/event fixture;
- relevant diff;
- file hash;
- timestamp;
- baseline/candidate identity.

Do not dump all forensic detail into the default view.

---

# 16. Run policy card

Before Run, visibly show:

- `$0 deterministic`
- Network: Off / Controlled
- Live Canary: disarmed
- AI Judge: Off / Dumbass
- selected lanes
- dependency policy

Nothing paid/networked should happen merely by clicking deterministic qualification.

---

# 17. Live Canary is separately armed

Paid provider/service calls are **not** part of default Test Bench execution.

If future Live Canary is enabled:

- exact provider/model/service;
- expected call count;
- estimated spend;
- reason;
- explicit arm/approval.

No automatic provider matrix.

---

# 18. Dumbass semantic reviewer

Attach the model-judge seam created in v6.6.5.3.

Default:

> **AI Review: Off**

Optional:

> `Dumbass review · est. $X · Ask after deterministic pass`

Use Dumbass for semantic/code-review questions such as:

- does implementation satisfy build-plan requirement?
- do changed files plausibly implement the requested behavior?
- does source contradict documentation?
- does a UI/control claim lack a production caller?

Rules:

- deterministic failure cannot be overridden;
- model cannot promote deterministic `CONTRADICTED` to `PROVEN`;
- model receives bounded evidence packets;
- model review has its own receipt/cost.

---

# 19. Release qualification integration

The v6.6.5.3 Release Qualification view should now deep-link to the corresponding Test Bench run.

Hierarchy:

> **Releases = what shipped**  
> **Test Bench = what was proven**  
> **Global Ledger = when qualification happened**  
> **docs/qualification = portable durable evidence**

Do not maintain parallel QA truth systems.

---

# 20. Qualification artifact authority

Test Bench writes/generates:

- machine-readable JSON;
- human-readable Markdown;
- UI report;
- compact Ledger receipt.

One data authority.

No hand-maintained JSON + Markdown + TS copies.

The generated report may include owner-added smoke results later, but machine verdict origin must remain clear.

---

# 21. Qualification release gate

A release cannot be `current` if required gates are not `pass`.

At minimum for Full Release:

- typecheck pass;
- production build pass;
- required deterministic profiles pass;
- candidate identity valid;
- no required `CONTRADICTED`;
- no required `BLOCKED`;
- explicit deferments allowed only when the build plan permits them.

`OWNER_SMOKE` and `LIVE_CANARY` do not automatically block packaging, but must be visible.

---

# CHECKPOINT THREE — Projects Conversation Navigation

# 22. Reuse the proven Interact grammar

Projects should adopt the final Interact conversation model rather than invent another chat hierarchy.

Use:

> Project parent  
> → current conversation  
> → `+ New Chat`

Other durable conversations behind a picker/history.

Do not render all siblings permanently.

Chat/Coding remains conversation state where applicable.

---

# 23. Project conversation behavior

Required:

- multiple durable sibling conversations per Project;
- editable titles;
- current conversation;
- active count;
- archive/delete;
- reload durability;
- independent conversation state;
- Project identity remains parent context;
- no cross-Project conversation bleed.

Preserve existing Project files/artifacts.

---

# 24. Migration

Existing Project chat state must migrate/adopt idempotently.

No silent data loss.

No duplicate conversation creation on every load.

---

# CHECKPOINT FOUR — Audio Clip Source / Previewer

# 25. Audio source belongs in Mission Control Sources & Context

The Audio Clip Source is a source-definition widget, not a music editor.

It should appear when an audio source is added from:

- External Input;
- Project file;
- Previous Job artifact;
- future Gallery/media source.

Do not make a permanent giant waveform panel.

---

# 26. Collapsed audio source card

Example:

> 🎵 `solo_take.mp3` · `6:14` · **Clip…**

If a clip is already selected:

> 🎵 `solo_take.mp3` · `01:32–02:17` · `45 sec` · **Edit**

Keep Mission Control compact.

---

# 27. Expanded Audio Clip Picker

On `Clip…`, expand in place.

Required controls:

- waveform;
- play/pause;
- scrub;
- draggable start handle;
- draggable end handle;
- explicit start time;
- explicit end time;
- selected duration;
- Play Selection;
- Reset;
- Use Full File;
- Use Clip.

Provide keyboard/non-drag alternatives for range adjustment.

---

# 28. Initial duration contract

For the first tablature-oriented use case:

- minimum selected clip: **30 seconds**
- maximum selected clip: **3 minutes**

Implement the underlying range model generically so this can change by workflow later.

Do not hard-code 30s–3m into the fundamental media-source schema.

---

# 29. Original audio remains canonical

Do not destructively edit the original.

Persist:

- source asset ID;
- source filename;
- source hash;
- full duration;
- start ms;
- end ms;
- selected duration;
- clip identity/hash after materialization;
- provenance.

---

# 30. Materialize the selected clip into the contained job

Before worker execution, materialize the exact selected range as a real contained file.

Conceptually:

`/inputs/audio/solo_take__01m32s-02m17s.wav`

Workers should receive the exact clip, not the full song plus a text instruction to ignore most of it.

---

# 31. Controlled Dependency Access integration for audio

Preview/waveform should be local/browser-side where practical.

For reliable cross-format clipping/transcoding:

- use approved local media tooling;
- obtain missing dependency only through Controlled Dependency Access;
- record receipt;
- no arbitrary network access.

Do not couple the clipper to a paid model.

---

# 32. Ready-to-create source summary

Before Create Job:

> Sources: 8 Project files · 1 audio clip (45 sec)  
> Audio: `solo_take.mp3 01:32–02:17`

Make it impossible to accidentally send the full file without knowing.

---

# 33. Tablature benchmark — pin, do not overbuild

The guitar-solo/tab benchmark remains an earmarked Hub/Test Bench scenario.

v6.6.6 only needs the audio source primitive.

Do not build the complete transcription benchmark unless the release is comfortably ahead of schedule.

Future benchmark:

> audio clip  
> → transcription artifact  
> → structural/playability/rhythm checks  
> → optional rendered-audio comparison.

Use original/rights-cleared/public-domain test material.

---

# CHECKPOINT FIVE — Cross-Space Outcome Telemetry Capture

# 34. Shared Outcome Event bridge

Begin capturing normalized operational/outcome telemetry from:

- Interact;
- Projects;
- Roundtable.

Do not redesign Squad scoring yet.

Create one normalized event family that later Squad/planner logic can consume.

---

# 35. Suggested normalized fields

Fields may include:

- surface;
- provider;
- model;
- task/mode class;
- tools used;
- input tokens;
- output tokens;
- latency;
- cost;
- retry/error;
- continuation success;
- downstream handoff;
- saved/accepted/use signal;
- explicit user feedback where available;
- source/result IDs;
- timestamp.

Not every surface must populate every field.

---

# 36. Evidence confidence matters

Do not treat all events equally.

Examples:

## Weak evidence
- one successful Interact answer.

## Moderate evidence
- conversation continued without retry/model switch;
- result saved/used downstream.

## Strong evidence
- Hub V&V passed;
- deterministic verification passed;
- owner accepted artifact;
- Test Bench qualification passed.

Capture now; weight later.

---

# 37. No automatic Squad scoring redesign in v6.6.6

The Squad may display or ingest new observation counts if low risk, but do not rewrite routing intelligence yet.

The goal is to accumulate clean data.

Evidence-Driven Squad/Planner maturation is a later roadmap item.

---

# 38. Generative telemetry — architecture rule only / optional bounded implementation

Generative telemetry must keep **financial accounting** and **capability evidence** separate.

Rule:

> **Spend Ledger records what cost money.**  
> **Squad evidence records only qualified successful generations.**

Failed/refused/blocked generations may still incur spend and must be counted financially if the provider billed them.

They must not pollute Squad quality evidence.

## Qualified successful generation gate

A generative attempt can become Squad evidence only when:

- provider call completes successfully;
- LocAI parses a valid media result;
- result bytes persist successfully to local Gallery/durable store;
- result is not classified as refusal/error.

One request is generally one sample even when multiple variants return.

Later owner actions may strengthen that sample:

- favorite;
- edit;
- animate;
- reference reuse;
- Project use.

If restoring failed-attempt spend accounting is safe and bounded in v6.6.6, do it.

If not, document it as explicit next work; do not mix it with Squad evidence.

---

# 39. Failed generation spend accounting

The Account lifetime spend system should eventually count:

- successful generation spend;
- failed generation spend when actually billed.

Suggested integrity states:

- Actual;
- Derived;
- Estimated;
- Unknown;
- genuine $0 pre-bill failure.

Never silently map unknown failed spend to `$0`.

This work may be implemented in v6.6.6 only if current provider receipts/pricing infrastructure supports it cleanly.

---

# CHECKPOINT SIX — Qualification and Owner Smoke

# 40. v6.6.6 Test Bench must qualify v6.6.6

Dogfood the feature.

The final v6.6.6 candidate should be run through its own Test Bench where technically possible.

At minimum:

- Baseline: v6.6.5.3
- Build Plan: this document
- Candidate: v6.6.6
- Profile: Full Release

The generated report becomes the release qualification artifact.

No manually authored “everything passed” manifest.

---

# 41. Required deterministic tests

Create `test:v666` or current convention.

Required production-path coverage:

## Contained Source Intake
- safe ZIP;
- malicious traversal ZIP rejection;
- source hash;
- contained copy;
- original immutable;
- prepared repository reuse.

## Self-Heal Fixture
- failing test;
- bounded repair;
- passing test;
- candidate package;
- original unchanged.

## Controlled Dependency Access
- Offline blocks network;
- approved package retrieval path;
- disallowed domain/package blocked;
- receipt generated;
- no arbitrary URL.

Mock network; no real package spend/network required unless explicitly approved.

## Test Bench
- baseline/candidate/build-plan identities;
- profile composition;
- runner;
- evidence collection;
- verdict generation;
- manifest generation;
- gate validation;
- JSON/Markdown/UI same authority;
- no required contradicted claim can become current.

## Projects
- migration;
- sibling conversation isolation;
- count;
- picker;
- rename;
- reload.

## Audio
- range selection;
- duration validation;
- original remains unchanged;
- derived clip metadata;
- materialization adapter;
- source summary.

Use a tiny deterministic local audio fixture if practical.

## Telemetry
- normalized event generation;
- no cross-space ID confusion;
- spend/event separation;
- failed generative attempt does not create Squad-quality event.

---

# 42. Owner smoke plan

## Smoke A — Repository intake / live self-heal

Use:

`LocAI-SelfHeal-Smoke.zip`

Do the entire live flow.

This is the first owner-proof milestone.

Expected:

- ZIP attaches;
- three files visible;
- test fails;
- minimal diff proposed;
- owner approves;
- test passes;
- candidate ZIP generated;
- original source remains broken/unchanged.

Stop on any unexpected filesystem/source behavior.

## Smoke B — Test Bench

Drop:

- baseline v6.6.5.3;
- this plan;
- candidate v6.6.6.

Run Full Release deterministic lanes.

Verify:

- no provider spend;
- report appears;
- claims/evidence understandable;
- owner-smoke queue sensible;
- qualification deep-links from Releases.

## Smoke C — Projects navigation

Check:

- Project parent;
- current chat;
- + New Chat;
- picker/history;
- reload.

## Smoke D — Audio Clip Source

Use a local audio file.

- preview;
- select 30s–3m;
- audition;
- Use Clip;
- collapse;
- source summary;
- verify job sees clip range, not accidental full file.

Do not need to run a paid transcription job.

## Smoke E — Telemetry

Use normal Interact / Projects / Roundtable activity.

Verify new events/receipts appear where intended without changing ordinary UI behavior or creating noisy Squad rankings.

---

# 43. UI / design authority

All new Test Bench, Repository Intake, Audio Clip, Projects navigation, and Controlled Dependency Access UI must follow the current LocAI design authority:

1. modern design principles and aesthetics;
2. legibility/comprehension first;
3. glassmorphism where practical;
4. established UI design ladder;
5. light/dark mode consideration.

Use shared semantic control tokens.

No black illegible panels.

No wrapped pill labels inflating controls.

No giant controls where compact hierarchy is appropriate.

Test Bench should visually resemble the approved first-generation concept:

- calm;
- compact;
- evidence-centric;
- not Jenkins;
- not Mission Control duplicated.

---

# 44. Documentation

Update:

- `BUILD_STATE.md`;
- changelog/release notes;
- CODEMAP;
- Hub architecture;
- Test Bench architecture;
- Controlled Dependency Access policy;
- Repository Intake contract;
- Audio Clip Source contract;
- telemetry event contract;
- owner smoke guide;
- qualification report.

Move obsolete/superseded corrective documentation to archive according to current project convention.

---

# 45. Packaging

Package only after:

- `test:v666` passes;
- relevant v6.6.5.3 regressions pass;
- Hub/Build Crew/self-heal suites pass;
- typecheck passes;
- production build passes;
- Test Bench Full Release qualification contains no required `CONTRADICTED`/`BLOCKED`;
- release qualification artifacts generated from actual Bench run;
- expected `dist` exists;
- no `node_modules`, `.git`, `.locai` in release ZIP.

No paid builder smoke tests.

---

# 46. Explicit future roadmap after v6.6.6

## Dedicated Gemini modernization branch
After Test Bench exists:

- shared streaming transport;
- Gemini Interactions;
- provider storage/continuation policy;
- compare old/current Gemini behavior using Bench profiles.

## Artifact Runtime II
- Hub live web preview;
- static HTML/CSS/JS first;
- contained dev server apps;
- chess benchmark;
- Three.js/WebGL;
- richer interactive artifacts.

## Practical Action Executor
In tandem with the hotel trust progression:

- research;
- prepare;
- preview exact action;
- explicit approval;
- reversible deployment action first;
- DNS later;
- purchasing/domain/subscription only with explicit financial confirmation.

## Evidence-Driven Squad
Use:

- Hub verified outcomes;
- Test Bench outcomes;
- Interact telemetry;
- Projects telemetry;
- Roundtable telemetry;
- later Generate telemetry;
- latency;
- spend;
- repair rate;
- owner acceptance.

## Compare modernization
After provider transports are stable.

---

# 47. Definition of done

v6.6.6 is complete when:

> **Mission Control and Test Bench share a safe owner-facing Contained Source Intake that accepts local repository ZIPs/folders/prepared repositories; the previously blocked self-heal smoke can proceed from source intake through failing verification, bounded contained repair, passing verification, and candidate ZIP while preserving the original; Controlled Dependency Access allows explicitly approved dependency/runtime acquisition without unrestricted networking; Hub has a first-class Test Bench tab that accepts baseline + build plan + candidate, runs reusable Core/Hub/Interact/Provider Wire/Plan Compliance lanes, collects structured production-path evidence, optionally invokes Dumbass without overriding deterministic truth, generates one authoritative qualification report, and separates Owner Smoke/Live Canary from machine proof; Projects reuse the proven provider/project-parent → current conversation → + New Chat navigation grammar; Mission Control can preview and select a bounded local audio range and materialize that exact clip as a contained Hub source while preserving the original; Interact/Projects/Roundtable emit normalized outcome telemetry without prematurely changing Squad scoring; generative spend and generative quality evidence remain architecturally distinct; the release dogfoods its own Test Bench qualification; and all new UI follows LocAI's legibility-first glass design authority.**

Owner-facing acceptance:

> **For the first time, the owner should be able to hand LocAI a disposable repository, watch it repair and verify the contained copy, then drop the next LocAI baseline + plan + candidate into Test Bench and have LocAI explain what the machine proved, what still needs human eyes, and what would cost money to verify.**

Engineering acceptance:

> **v6.6.6 should reduce dependence on external manual archaeology: source intake, execution authority, qualification evidence, release grading, and owner-smoke boundaries must be explicit, reusable, and machine-readable.**
