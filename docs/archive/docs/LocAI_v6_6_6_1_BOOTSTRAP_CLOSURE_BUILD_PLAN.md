# LocAI v6.6.6.1 — Bootstrap Closure
## Frozen Build Plan

**Target:** `v6.6.6.1`  
**Baseline:** latest supplied `LocAI-studio_v6.6.6.zip` checkpoint  
**Theme:** **Bootstrap Closure**  
**Primary objective:** finish the remaining v6.6.6 defects and close the complete self-build loop:

> **Repository + frozen build plan → Hub plan → contained implementation → deterministic verification → Test Bench → Hub fix pass if needed → qualified candidate ZIP → owner smoke**

This release should make the *next* LocAI release feasible to build primarily inside LocAI instead of depending on one external frontier-model session to carry the entire build.

---

# 0. EXECUTION CONTRACT

The builder must follow this section literally.

## 0.1 Scope discipline

Build this plan only.

Do not:

- re-audit the entire codebase unless source directly contradicts this plan;
- modernize Gemini;
- add any GPT audio model other than GPT-Audio-1.5;
- redesign Projects navigation;
- start Artifact Runtime II;
- start Jev / Intelligence Governor;
- redesign Compare, Generate, Gallery, Accounts, or Squad scoring;
- perform broad docs/test archaeology.

Capture unrelated findings separately.

## 0.2 Testing/cost boundaries

Do not:

- drive the owner’s browser;
- run browser automation against the owner’s local environment;
- inspect owner caches, archives, or unrelated files;
- make paid provider calls.

Allowed:

- deterministic fixtures;
- mocked provider endpoints;
- component/DOM tests in isolated environment;
- typecheck;
- production build;
- package hygiene.

The owner performs visual and paid/live smokes.

## 0.3 Preserve working substrate

Do not reopen without a demonstrated regression:

- current Projects storage/navigation;
- hardened ZIP/folder intake;
- Prepared Repository identity;
- Repository input/output separation;
- staged Repository → `codeJob`;
- contained workspace/path guards;
- immutable Bench run storage;
- candidate source fingerprinting;
- current telemetry substrate;
- current Gemini audio serialization;
- existing OpenAI Chat Completions sender;
- current Build Ledger / handoff / resume protections;
- current Work Queue lifecycle;
- Behold artifact-state-machine contracts.

## 0.4 Runway discipline

Maintain `BUILD_STATE.md` with one explicit `NEXT ACTION`.

Preferred sequence:

1. targeted tests;
2. coherent cluster tests;
3. typecheck;
4. production build;
5. one final Full Release Bench run;
6. docs;
7. package;
8. return ZIP;
9. stop.

If blocked or low on runway, return the latest stable checkpoint rather than exploring.

---

# 1. VERSION / RELEASE AUTHORITY

This is a real version increment.

Target:

> **v6.6.6.1**

Required:

- package/app version = `6.6.6.1`;
- new v6.6.6.1 release-note entry;
- qualification artifacts identify v6.6.6.1;
- Releases UI points to the promoted v6.6.6.1 run;
- no stale v6.6.5.3/v6.6.6 alias remains current authority.

Preserve historical v6.6.6 checkpoint runs.

Do not rewrite old immutable qualification evidence.

---

# 2. PROJECTS NAVIGATION IS EXPLICITLY BENCHED

Do **not** redesign Projects navigation in this release.

The owner wants to revisit the intended UX separately.

Preserve:

- current implementation;
- 50 Projects limit;
- 50 chats per Project;
- reload/durability behavior.

Only fix a blocking regression caused by v6.6.6.1 work.

---

# 3. BUILD PLAN BECOMES THE MACHINE AUTHORITY

## 3.1 Problem

Previous qualification relied on hand-maintained TypeScript claim lists. Required plan items could disappear from qualification merely because an engineer forgot to enumerate them.

That must end.

## 3.2 Machine-readable plan appendix

Every LocAI build plan beginning with this one includes a structured claim appendix.

The implementation may use YAML or JSON, but the parsed structure must be tied to the exact Markdown SHA.

The plan itself is the authority for:

- claim IDs;
- required vs optional;
- permitted deferment;
- OWNER_SMOKE;
- LIVE_CANARY;
- minimum evidence kinds.

Do not maintain a second manually rewritten claim list.

## 3.3 Frozen Plan Receipt

When Hub or Test Bench accepts a build plan, create a durable receipt with:

- filename/path identity;
- SHA-256;
- release/version;
- parsed claims;
- parser/schema version;
- timestamp.

If the plan changes after planning:

> **Plan stale — replan required**

## 3.4 Build Input Receipt

For Build From Plan jobs, bind:

- repository/source fingerprint;
- starting version;
- Prepared Repository identity where applicable;
- build-plan SHA;
- claim-manifest SHA;
- created-at timestamp.

If source or plan changes after approval, execution cannot silently continue.

---

# 4. SELF-GRADER HARDENING

## 4.1 Problem

Bench cases can currently declare evidence metadata such as:

- `production-mount`;
- `production-callsite`;
- `wire-request`;

and receive those labels because a command exited successfully.

That is not sufficient proof.

## 4.2 Assertion-derived evidence

Evidence kinds must come from actual executed assertions.

A case may declare intended evidence, but its result must emit the evidence actually satisfied.

Example:

```ts
{
  assertions: [{
    id: "audio.production.mount",
    passed: true,
    evidenceKind: "production-mount",
    sourceRef: "HubWorkspace.tsx:..."
  }]
}
```

Only passed assertions count.

A zero exit code alone does not create production evidence.

## 4.3 Integrity gates

Qualification must fail/mark UNPROVEN when:

- required claim references nonexistent case;
- required assertion does not exist;
- expected evidence kind was not emitted;
- build plan is missing/unhashed;
- plan claim parser omitted required plan content;
- candidate identity is absent;
- release claim has no legitimate resolution.

Add regressions for each failure mode.

## 4.4 Verdict rules

Required production claims cannot be satisfied merely by generic:

- `SUPPORTED`;
- `OWNER_SMOKE`;
- `LIVE_CANARY`.

Those statuses only satisfy claims explicitly permitting them.

Aesthetics remain OWNER_SMOKE even when deterministic UI invariants pass.

---

# 5. PLANNER OUTPUT CONTRACT

## 5.1 Live defect

The owner’s real `a - b` self-heal attempt failed during planning because the paid Lead response contained no usable JSON object.

This must be fixed without silently buying retries.

## 5.2 Structured output first

For each exact provider/model transport:

- use provider-native schema/structured output only if LocAI’s current transport actually supports it;
- otherwise request strict JSON and use deterministic extraction.

## 5.3 Deterministic recovery

Recover valid plan JSON from:

- fenced JSON;
- leading/trailing prose;
- one embedded valid JSON object;
- harmless wrappers.

Do not semantically invent a plan when none exists.

## 5.4 Validation

Validate against the production Hub plan schema before state transition.

If invalid:

- preserve raw response;
- preserve receipt/cost;
- show exact failure;
- do not silently retry;
- offer `Retry planning`;
- show expected retry cost;
- allow manual plan repair/edit where practical.

No hidden paid retry.

---

# 6. CLAIM → PLAN → TASK COVERAGE

This is a core feature.

## 6.1 Required behavior

When Planner creates an execution plan from a frozen build plan, every required release claim must be accounted for.

Show:

> **Release claims: 27 / 29 mapped**

and explicitly list unmapped claims.

## 6.2 Many-to-many mapping

A release claim may map to:

- implementation task(s);
- deterministic verification;
- V&V;
- OWNER_SMOKE;
- LIVE_CANARY;
- explicit plan-authorized deferment.

A task may satisfy multiple claims.

## 6.3 Approval gate

For Build From Plan jobs:

> **Approve Plan is unavailable while required claims remain unmapped.**

Allowed exceptions:

- explicit plan-authorized deferment;
- optional claim;
- claim explicitly defined as OWNER_SMOKE/LIVE_CANARY.

No silent omission.

## 6.4 UI

Add compact claim coverage to existing Plan review / Plan Flow.

Selecting a claim shows responsible tasks.

Selecting a task shows mapped claims.

Do not create another giant management page.

---

# 7. BUILD FROM PLAN — FIRST-CLASS HUB WORKFLOW

## 7.1 Entry point

Add a first-class Hub workflow/preset:

> **Build From Plan**

Expected inputs:

- Repository / Prepared Repository;
- Build Plan;
- optional selected Work Queue tickets;
- output target;
- review policy;
- Build Crew configuration.

## 7.2 Defaults

Recommended defaults:

- contained workspace;
- original source immutable;
- deterministic verification enabled;
- candidate package output;
- Test Bench qualification after implementation;
- final-artifact review;
- Build Crew enabled using existing durable resume defaults.

Still editable before approval.

## 7.3 Planner context

Lead receives:

- exact build-plan path;
- plan SHA;
- parsed claim manifest;
- exact repository identity;
- Prepared Repository context;
- instruction to read the actual plan before planning.

Do not replace the plan with a prose summary.

## 7.4 Existing continuation machinery

Reuse existing handoff/resume protections.

Do not build another checkpoint/resume subsystem.

The workflow must survive worker/session limits using current durable job/workspace state.

---

# 8. TEST BENCH → HUB FIX PASS

This is a required new workflow.

## 8.1 Failed/blocked candidate action

When Test Bench has fixable deterministic failures, expose:

> **Send to Hub for Fix**

## 8.2 Repair job payload

The action must carry forward:

- exact candidate/source identity;
- exact candidate workspace/snapshot;
- frozen build plan;
- claim manifest;
- failed Test Bench run ID;
- failed/unproven claims;
- strongest evidence;
- failing assertions/commands;
- stdout/stderr;
- regression classification;
- source references;
- prior build lineage.

The owner should not manually reconstruct the failure.

## 8.3 Bounded repair plan

Hub Planner creates a repair plan targeted at failed/unproven claims.

Do not regenerate the whole release unnecessarily.

Owner may edit/approve.

## 8.4 Repair loop

After repair:

> affected deterministic checks  
> → Test Bench requalification

If still red:

- preserve old run;
- preserve repair lineage;
- offer another explicit fix pass if policy/budget permits.

No unbounded autonomous repair loop.

---

# 9. TEST BENCH → BASELINE CANDIDATE

## 9.1 Green candidate action

When the release gate passes and required blockers are clear, expose:

> **Mark as Baseline Candidate**

This does **not** silently replace the accepted baseline.

## 9.2 Baseline Candidate record

Persist:

- candidate identity;
- source fingerprint;
- release/version;
- qualification run ID/hash;
- build-plan identity;
- nomination time;
- promotion state.

## 9.3 Explicit baseline promotion

Owner explicitly promotes a Baseline Candidate to accepted baseline.

A later failed candidate cannot overwrite the current accepted baseline.

This gives future qualification runs a durable, explicit baseline selection path.

---

# 10. TEST BENCH UI COMPLETION

The current Test Bench is much closer. Preserve its scrolling and current useful information hierarchy.

## 10.1 Remove duplicate header

One page title only.

## 10.2 Structural glass report surface

Replace the opaque white slab with a structural-glass surface high enough on LocAI’s design ladder that:

- hex background does not fight content;
- report is clearly separated;
- translucency remains visible;
- dark mode remains legible.

Use defined theme tokens only.

## 10.3 Width / height

Report should:

- be substantially wider;
- use nearly/full available center height;
- preserve internal vertical scrolling;
- avoid bottom clipping;
- maintain shell spacing.

## 10.4 Preserve useful hierarchy

Keep:

- release-gate hero;
- pipeline;
- metrics;
- plan coverage;
- regression delta;
- claims/evidence;
- OWNER_SMOKE/LIVE_CANARY queues.

Do not regress to a giant table.

## 10.5 Real Candidate intake

New Run must accept:

- Baseline;
- Build Plan;
- Candidate.

Candidate cannot only be hard-coded to current working tree.

A convenience action may remain:

> **Use current LocAI tree**

but arbitrary candidate intake must exist.

Use existing safe source/staging architecture.

## 10.6 Run lifecycle

Browser UI must track:

- run ID;
- running status;
- completion/failure;
- immutable result.

No fire-and-forget qualification.

---

# 11. CANDIDATE PACKAGE IS THE SELF-BUILD PRODUCT BOUNDARY

For Build From Plan/self-build jobs, final product is:

> **Candidate repository/package**

Job does not become Complete merely because coding tasks settled.

Candidate bundle must include:

- corrected source;
- current docs;
- release notes;
- package/version truth;
- Build Input Receipt;
- parsed claim manifest;
- final Test Bench run ID;
- qualification summary;
- diff/code-change artifact;
- candidate ZIP.

This is the Behold lesson applied to LocAI itself:

> intermediate files are ingredients; candidate package is the product.

---

# 12. AUTOMATIC QUALIFICATION AFTER IMPLEMENTATION

For Build From Plan:

1. required implementation tasks settle;
2. deterministic repository checks run;
3. required Test Bench lanes run;
4. claim coverage evaluated;
5. immutable qualification run produced.

No automatic paid canaries.

If deterministic qualification fails:

> **Send to Hub for Fix**

Job remains incomplete.

If green:

> candidate may become Baseline Candidate.

---

# 13. RESILIENCE / BUILD CREW CONTROL FIX

## 13.1 Current defect

Observed:

- Build Crew master says Off;
- children may still display On;
- turning parent On forces all child options On.

Wrong state model.

## 13.2 Correct state model

Master:

> Build Crew enabled

Child preferences:

- Durable checkpoints
- Resume same workspace
- Auto failover

Parent controls whether recovery behavior is active.

Parent does **not** rewrite child preference values.

## 13.3 Off state

When master Off:

- children visually inactive/dimmed;
- configured values retained;
- recovery behavior inactive.

## 13.4 Re-enable

Re-enabling restores exact prior child configuration.

Required regression:

1. durable on;
2. resume on;
3. failover off;
4. parent off;
5. parent on;
6. exact child state restored.

---

# 14. AUDIO CLIP SOURCE UX COMPLETION

The current Audio source exists but needs completion.

## 14.1 Real waveform / preview

Required:

- real waveform/amplitude visualization;
- play/pause;
- scrub cursor;
- current time;
- selected-range overlay;
- start handle;
- end handle.

## 14.2 Range controls

Required:

- draggable start/end handles;
- explicit start time;
- explicit end time;
- selected duration;
- keyboard/non-drag alternatives;
- Reset;
- Use Full File;
- Use Clip;
- Play Selection.

## 14.3 Play Selection

Must:

- seek to start;
- play;
- stop/pause at end.

No playback beyond selected range.

## 14.4 Tablature selection policy

For tablature workflow:

- minimum ~30 seconds;
- maximum ~3 minutes.

Enforce in production preflight.

Do not merely display it.

Generic underlying range model remains reusable.

## 14.5 Compact selected state

After selection:

> 🎵 `solo_take.mp3` · `01:32–02:17` · `45 sec` · Edit

---

# 15. AUDIO DECODE / MATERIALIZATION

## 15.1 Preferred path: local Web Audio

Prefer browser-native/local decode when supported:

> source bytes  
> → Web Audio decode to PCM  
> → waveform  
> → exact selected samples  
> → encode normalized WAV  
> → write derivative to contained workspace

This should handle common browser-decodable audio without provider/network use.

## 15.2 CDA fallback

If local runtime cannot decode a format:

- show exact missing capability;
- use Controlled Dependency Access through its existing bounded/approved mechanism;
- approved media tooling may create the clip;
- no arbitrary downloader;
- no general worker internet.

CDA is fallback, not mandatory for every source.

## 15.3 Real contained file

A path such as:

`/inputs/audio/solo_take__01m32s-02m17s.wav`

only exists if actual bytes are written there.

Persist:

- contained path;
- clip SHA;
- source SHA;
- source asset ID;
- source filename/format;
- full duration;
- start/end ms;
- selected duration;
- normalized format;
- materializer type;
- provenance.

Original source remains immutable.

---

# 16. AUDIO WORKER PREFLIGHT

Before running an audio-consuming task:

- derivative file exists;
- exact range known;
- exact worker/model/transport has proven audio input capability;
- source format supported by exact route;
- required CDA dependency ready if applicable.

Unsupported/Unknown:

> block before fetch.

No hidden model substitution.

---

# 17. GPT-AUDIO-1.5 — FINISH HUB + SQUAD + PLANNER

## 17.1 Exact scope

Only:

> `gpt-audio-1.5`

Hub/Squad only.

Do not add:

- GPT-Audio Mini;
- GPT-Realtime;
- any other OpenAI audio model.

Do not expose it in ordinary Interact or Projects.

## 17.2 Transport

Use existing OpenAI Chat Completions worker sender.

Native content shape:

```json
{
  "type": "input_audio",
  "input_audio": {
    "data": "...",
    "format": "wav"
  }
}
```

No new Realtime/Responses audio transport.

## 17.3 Responses guard

Any setting combination that would send GPT-Audio-1.5 audio work through an unproven Responses branch must be blocked **before network fetch**.

No silent reroute.

No silent audio drop.

## 17.4 Squad

GPT-Audio-1.5 must be present in the actual catalog/profile consumed by Squad.

Capability truth includes:

- provider;
- exact model;
- Hub/Squad eligibility;
- `audioInput: true`;
- exact Chat Completions transport;
- pricing/cost semantics;
- excluded contexts.

## 17.5 Planner

When task requires:

> `audioInput`

Planner may consider:

- exact proven Gemini audio workers;
- GPT-Audio-1.5.

Do not infer capability from provider/model family.

No hidden substitution.

## 17.6 Production-path fixture

Drive:

> AudioClipSource  
> → contained WAV  
> → real Hub task runner  
> → GPT-Audio-1.5  
> → existing OpenAI Chat Completions sender  
> → mocked endpoint

Assert:

- exact model;
- correct route;
- `input_audio`;
- selected derivative bytes;
- full source absent;
- Squad sees model;
- Planner sees model for `audioInput`;
- Interact/Projects do not;
- unproven Responses route blocked before fetch.

---

# 18. TELEMETRY — PROTECT, DO NOT REDESIGN

Retain separate production-path regressions for:

- Interact success/failure settlement;
- Projects success/failure settlement;
- Roundtable settlement.

Do not redesign Squad scoring.

Do not let one telemetry surface prove all three.

---

# 19. SELF-BUILD GOLDEN FIXTURE

The cheap `a - b` fixture remains, but must use the real product path.

## 19.1 Fixture repository

Contains:

- source bug;
- actual package/test script;
- `BUILD_PLAN.md`;
- machine-readable claim appendix.

## 19.2 Required chain

Drive:

> source intake  
> → Build Input Receipt  
> → Build From Plan  
> → production Planner parser/schema  
> → claim-to-task coverage  
> → approval simulation  
> → real contained worker/tool path  
> → failing deterministic check  
> → repair  
> → passing deterministic check  
> → Test Bench  
> → candidate package  
> → original source hash unchanged

Provider calls remain mocked.

## 19.3 No hard-coded repair engine

Do not implement a special:

> `a - b → a + b`

self-build helper.

Mocked planner/worker outputs may be deterministic, but must travel through the actual production planning/editing/tool paths.

## 19.4 Resume proof

Interrupt at a durable checkpoint and resume the same job/workspace using existing Build Ledger/handoff machinery.

No new resume system.

---

# 20. TABLATURE READINESS

Before paid owner canary, deterministically prove:

- real waveform/selection;
- selection audition;
- valid range;
- real contained WAV;
- clip/source hashes;
- exact worker preflight;
- GPT-Audio-1.5 visible in Squad/Planner;
- proven Gemini audio path preserved;
- real Hub request sends derivative only;
- full source absent;
- Hub can produce `tablature.md`.

The first paid canary uses one owner-approved proven worker.

No provider shootout required.

Musical accuracy is not a release gate.

---

# 21. TABLATURE ARTIFACT

Task:

> “Listen to the supplied audio clip and annotate the lead guitar with standard six-string tablature in bar form.”

Normal Hub artifact/file machinery should produce:

> `tablature.md`

Persist lineage:

- job;
- task;
- model/worker;
- source clip identity;
- selected range;
- artifact identity;
- cost receipt where available.

No separate tablature datastore.

---

# 22. RELEASES / QUALIFICATION SINGLE AUTHORITY

The final promoted immutable v6.6.6.1 manifest must drive:

- Test Bench;
- generated Markdown;
- Releases UI;
- qualification summary.

Same run, same counts.

Do not calculate deferments differently across surfaces.

Releases should show:

- version;
- gate;
- plan coverage;
- claim count;
- deferments;
- OWNER_SMOKE;
- LIVE_CANARY;
- run ID;
- deep link.

---

# 23. DESIGN CONTRACT FOR CHANGED UI

Applies to:

- Build From Plan;
- claim coverage;
- Build Crew;
- Audio Clip Source;
- Test Bench;
- Test Bench → Hub actions.

Rules:

1. modern product design;
2. legibility first;
3. established LocAI design ladder;
4. glassmorphism where legible;
5. light + dark mode;
6. defined semantic tokens only;
7. selected state not checkmark-only;
8. compact controls do not wrap tall;
9. keyboard/focus/touch access;
10. UI cannot imply unsupported production behavior.

Design ladder:

> backdrop → structural glass → interactive glass → selected/active state

Final aesthetics remain OWNER_SMOKE.

---

# 24. REQUIRED DETERMINISTIC ACCEPTANCE MATRIX

| Area | Required proof |
|---|---|
| Plan authority | exact build-plan SHA parses machine claim appendix |
| Build Input | source + plan identities frozen together |
| Claim completeness | required plan claim cannot silently disappear |
| Evidence integrity | evidence kinds emitted by assertions, not exit-code metadata |
| Planner JSON | valid wrapped JSON recoverable |
| Planner failure | malformed output preserved; no hidden paid retry |
| Claim mapping | every required claim mapped before approval |
| Build From Plan | Repository + plan creates correct contained build job |
| Build Crew | parent does not mutate child preferences |
| Resume | durable checkpoint resumes same workspace |
| Test Bench Candidate | arbitrary candidate intake works |
| Test Bench Fix | red run creates evidence-linked Hub repair job |
| Test Bench rerun | repair requalifies with lineage |
| Baseline Candidate | green run can be nominated, not auto-promoted |
| Candidate package | complete ZIP is self-build product boundary |
| Test Bench UI | one header, wider/full-height, structural glass, scroll retained |
| Audio UX | waveform/play/scrub/selection/play-selection |
| Audio policy | 30s–3m enforced for tablature workflow |
| Audio decode | supported common audio → normalized WAV |
| Audio containment | real derivative file written in workspace |
| Audio provenance | source/clip hashes + range preserved |
| Audio preflight | unsupported worker blocked before fetch |
| GPT-Audio Hub | real Hub worker emits `input_audio` |
| GPT-Audio Squad | exact model visible in Squad |
| GPT-Audio Planner | eligible for `audioInput` |
| GPT exclusions | Mini/Realtime absent |
| Gemini audio | existing proven route remains green |
| Telemetry | three separate production settlement fixtures |
| Self-build | repo + BUILD_PLAN → fix → checks → package |
| Releases | same manifest drives all qualification surfaces |
| Typecheck | pass |
| Production build | pass |
| Package hygiene | pass |

---

# 25. OWNER SMOKE PLAN

Builder does not run these.

## A. Build Crew — $0

Configure:

- Durable checkpoints On
- Resume same workspace On
- Auto failover Off

Toggle master Off → On.

Confirm exact child preferences preserved.

## B. Test Bench — $0

Verify:

- one header;
- wider/full-height report;
- structural glass;
- scroll preserved;
- candidate intake;
- failed run exposes Send to Hub for Fix;
- green run exposes Mark as Baseline Candidate.

## C. Audio — $0

Use a normal song.

Verify:

- waveform;
- playback;
- scrub;
- handles;
- direct range controls;
- Play Selection stops at end;
- 30s–3m policy;
- derivative WAV created;
- original unchanged.

## D. Disposable self-heal

Run `a - b`.

Confirm planning parser, claim mapping, contained repair, package boundary.

## E. Paid guitar canary — last

Only after deterministic audio path passes.

Use one rights-cleared/original clip and one proven audio worker.

---

# 26. DOCUMENTATION

Update:

- `BUILD_STATE.md`;
- `CHANGELOG.md`;
- Releases data;
- v6.6.6.1 release notes;
- qualification docs;
- Test Bench docs;
- Build From Plan docs;
- Build Crew contract;
- Audio Clip Source contract;
- GPT-Audio-1.5 capability docs;
- CODEMAP where changed;
- self-build benchmark guide;
- owner smoke guide.

Preserve historical v6.6.6 evidence.

---

# 27. DEFINITION OF DONE

v6.6.6.1 does not earn RELEASE until all are true.

## Plan / qualification

- [ ] plan machine appendix exists;
- [ ] plan SHA + claim authority frozen;
- [ ] source + plan Build Input Receipt exists;
- [ ] no second hand-maintained release claim list required;
- [ ] evidence kinds derive from executed assertions;
- [ ] missing case/assertion cannot pass;
- [ ] missing build plan prevents RELEASE.

## Planner / self-build

- [ ] malformed planner output preserved honestly;
- [ ] no hidden paid retry;
- [ ] claim-to-task mapping exists;
- [ ] unmapped required claims block approval;
- [ ] Build From Plan is first-class;
- [ ] existing handoff/resume works within it.

## Test Bench

- [ ] arbitrary Candidate intake;
- [ ] New Run lifecycle tracked;
- [ ] Send to Hub for Fix;
- [ ] exact evidence carried to repair job;
- [ ] repair candidate can be requalified;
- [ ] Mark as Baseline Candidate;
- [ ] no automatic accepted-baseline overwrite;
- [ ] candidate package is product boundary;
- [ ] visual/layout corrections complete;
- [ ] scrolling preserved.

## Build Crew

- [ ] master does not rewrite children;
- [ ] Off preserves configuration;
- [ ] re-enable restores exact configuration.

## Projects

- [ ] no nav redesign;
- [ ] 50/50 limits preserved;
- [ ] no regression.

## Audio

- [ ] real waveform;
- [ ] playback/scrub;
- [ ] selection handles;
- [ ] direct time controls;
- [ ] Play Selection stops at end;
- [ ] tablature duration policy enforced;
- [ ] local decode path for supported common audio;
- [ ] CDA fallback only where necessary;
- [ ] real contained WAV file;
- [ ] source/clip hashes;
- [ ] original immutable;
- [ ] exact audio-worker preflight.

## GPT-Audio-1.5

- [ ] Hub;
- [ ] Squad;
- [ ] Planner eligibility;
- [ ] no Interact/Projects exposure;
- [ ] no Mini/Realtime;
- [ ] real Hub `input_audio` wire;
- [ ] full source absent;
- [ ] unproven Responses route blocked before fetch;
- [ ] pricing authority present.

## Self-build fixture

- [ ] repo + BUILD_PLAN.md;
- [ ] plan parsed/frozen;
- [ ] claims mapped;
- [ ] contained edit via real workspace;
- [ ] deterministic fail/pass;
- [ ] Test Bench qualification;
- [ ] candidate package;
- [ ] original source hash unchanged;
- [ ] checkpoint/resume proven.

## Final gates

- [ ] targeted suites pass;
- [ ] relevant v6.6.6 regressions pass;
- [ ] typecheck passes;
- [ ] production build passes;
- [ ] final Full Release Bench uses actual baseline + v6.6.6.1 plan + v6.6.6.1 candidate;
- [ ] final run legitimately says RELEASE;
- [ ] Releases reflects exact same run;
- [ ] complete ZIP returned to owner.

---

# 28. EXECUTION ORDER

## Phase A — Claim / grader authority
1. plan appendix parser;
2. Plan Receipt;
3. Build Input Receipt;
4. assertion-derived evidence;
5. integrity regressions.

## Phase B — Planner / Build From Plan
1. Planner Output Contract;
2. recovery parser;
3. claim-to-task mapping;
4. approval gate;
5. Build From Plan preset;
6. staleness detection.

## Phase C — Test Bench ↔ Hub loop
1. Candidate intake;
2. run lifecycle tracking;
3. Send to Hub for Fix;
4. repair evidence packet;
5. requalification;
6. Baseline Candidate;
7. candidate package boundary.

## Phase D — Build Crew
1. state model;
2. regression test;
3. preserve existing resume machinery.

## Phase E — Audio / GPT-Audio
1. waveform/playback;
2. local decode;
3. contained WAV writer;
4. CDA fallback;
5. preflight;
6. GPT-Audio Squad/Planner;
7. real Hub wire tests;
8. tablature artifact fixture.

## Phase F — Test Bench visual completion
1. remove duplicate header;
2. structural glass;
3. wider/full-height layout;
4. preserve scroll;
5. final action polish.

## Phase G — Self-build golden fixture
1. fixture repo + BUILD_PLAN;
2. Build From Plan;
3. contained fix;
4. qualification;
5. candidate package;
6. resume fixture.

## Phase H — Final release
1. targeted tests;
2. typecheck;
3. build;
4. Full Release Bench;
5. promote immutable run;
6. docs/Releases;
7. package;
8. return ZIP;
9. stop.

---

# 29. STOP CONDITIONS

Stop and report instead of improvising if:

- browser-native audio decode cannot support a format and CDA cannot safely supply fallback tooling;
- GPT-Audio-1.5 would require a new Responses/Realtime audio transport;
- Test Bench fix-pass would require Node execution authority in the browser;
- build-plan claim extraction cannot be deterministic;
- required proof depends on a paid provider call;
- source/plan identity cannot survive the existing workspace lifecycle.

Do not turn blockers into PROVEN.

---

# 29B. OWNER AMENDMENTS TO THIS FROZEN PLAN

These amendments were issued by the owner before implementation began and are
part of this plan. The appendix in §30 has been amended to match them, so Test
Bench grades the contract actually meant.

## A1 — §17.3 Responses guard evidence kind (appendix changed)

`openai.gpt_audio_responses_guard` evidence changed from
`[production-callsite, wire-request]` to `[production-callsite, production-behavior]`.

LocAI intentionally has no OpenAI Responses audio transport. A `wire-request`
artifact for a branch that does not exist could only be manufactured, and
manufacturing a fake production transport to satisfy a grader is the exact
failure this release exists to end. The required fixture is a NEGATIVE
production-path test: configure the exact conditions that would otherwise select
Responses, run the real GPT-Audio preflight/router, prove it fails closed before
the sender and before fetch, and assert the mocked network fetch count is zero.

If a real Responses audio route is introduced later, that release may require
wire evidence for it.

## A2 — §15 Web Audio decode split (appendix changed)

A new required claim `audio.browser_codec_decode` is added with
`resolution: OWNER_SMOKE` and `evidence: [production-callsite]`.

`decodeAudioData` needs a browser `AudioContext`. The builder does not launch a
browser. So acceptance truth is split:

- deterministically PROVEN: the production decode adapter and its callsite, the
  range/sample math, the WAV encoder, the contained-file handoff, provenance,
  failure behavior, and a mock/linked `AudioContext` decode harness;
- OWNER_SMOKE: real browser decode of a normal MP3/AAC source.

A real MP3 decode must NOT be faked in Node and called proof. WAV and
materialization logic provable without browser codec behavior stays
deterministic and keeps its existing required claims.

## A3 — §19 self-build fixture sequencing (no appendix change)

The golden fixture stays mandatory and is not deferred. It is sequenced LATE:
after Phase A has made the evidence system trustworthy and after Build From Plan
exists. Mocked planner/worker output is permitted, but it must travel the real
production paths — planner parser → claim mapping → `hubCodeJob` → contained
read/write/tools → deterministic runner → Test Bench → candidate package. No
hard-coded repair engine.

## A4 — Final qualification baseline (no appendix change)

The final Full Release Bench run uses the exact supplied
`LocAI-studio_v6.6.6.zip` this build starts from as baseline, the exact
v6.6.6.1 build plan, and the actual v6.6.6.1 candidate. No older checkpoint may
be substituted. The baseline identity is frozen in `BUILD_STATE.md` and in the
Build Input Receipt.

## A5 — Dependency architecture is not in scope (no appendix change)

`@huggingface/transformers` and its `onnxruntime-node` install behavior are NOT
to be refactored, made optional, or made lazy to ease packaging. Package hygiene
means `node_modules` and native install debris do not ship in the candidate ZIP.
It does not authorize changing an unrelated runtime dependency. Where an
isolated build environment requires `--ignore-scripts`, that is a
build-environment workaround recorded in `BUILD_STATE.md`, never a LocAI product
install contract. If it blocks a legitimately required build, stop and report.

## A6 — Claim appendix parser (no appendix change)

A small deterministic parser for the exact fenced-YAML subset in §30. No YAML
dependency is added. Unsupported syntax is rejected loudly. The SHA is taken
over the actual Markdown plan file; the parsed claim structure is derived from
that exact frozen file.

## A7 — Retirement of `corrective.*` claim IDs (no appendix change)

The hand-maintained `corrective.*` claim list is preserved as historical v6.6.6
evidence wherever old immutable qualification runs reference it. Old runs must
not be broken or rewritten. It is retired from the ACTIVE qualification path:
v6.6.6.1 claims come from the parsed build plan and from nowhere else.

## A8 — Grep-based assertions (no appendix change)

For every required §30 v6.6.6.1 claim, evidence must come from a production-path
fixture or assertion appropriate to that claim. Source-shape regex assertions may
remain as supplemental regressions but cannot satisfy the new production evidence
requirements. This work is bounded to the active v6.6.6.1 claim set and the
production paths this release touches; historical suites are not rewritten
wholesale.

## A10 — Standalone Hub identity / job-files authority (appendix changed)

A new required claim `hub.standalone_identity` is added with
`evidence: [production-mount, production-behavior]`.

Root cause, verified in v6.6.6 source: fresh Hub drafts are created with
`newJobForProject('Untitled job', projects[0] ?? null, '')`, and the Composer
initialises `projectId` from the durable draft before its Standalone fallback.
Selecting *Standalone — job files only* changed only local Composer state to
`''`; the persisted draft could stay associated with Project #1 until a later
persistence or remount. Two further authority mismatches: Standalone flowed
through `scopeAfterProjectSwitch(..., null)`, which could leave
`sourcePolicy: 'all-project-sources'` with no Project; and the existing-job
RailPanel could not truthfully render Standalone (no empty option) or the
supported `job` output value.

Contract. Standalone is an explicit user-selected state, not "missing project
ID". Selecting it must immediately and durably produce
`projectId: ''`, `workspaceKind: 'standalone'`, `sourcePolicy: 'none'`,
`filesInScope: []`, `namedSources: []`, and — where the current output depends
on Project ownership — `output: 'job'`. A Project-specific source policy must
not survive the transition. Repository / Audio / External sources remain
independently selectable and must not mutate the job back into Project
identity. One shared Project-binding helper is used by both the Composer and
existing-job controls. The existing-job Project selector must render
*Standalone — job files only* and the Output selector must render `job`.

The intentional default of a fresh New Job to Project #1 is NOT changed. The
defect is that an explicit Standalone selection does not remain authoritative.

Twelve-step regression: fresh draft may begin on Project #1; select Standalone;
durable draft immediately standalone; force Composer remount/rehydration;
Standalone remains; select Repository/Audio/External source; identity
unchanged; create job; persisted job has no Project association; existing-job
RailPanel renders Standalone + job workspace truthfully; reload preserves
Standalone; Project → Standalone → another Project → Standalone leaks no scope.

This belongs to Bootstrap Closure because Build From Plan must accept an
arbitrary supplied repository without silently associating it with the first
Project in the account.

## A11 — Build Crew accessibility (no appendix change)

Child preferences remain editable and persisted while the master is Off, and
are therefore NOT marked `aria-disabled`: assistive technology must not be told
a control is disabled while the product permits interaction. Inactivity is
conveyed by visible state (`On · inactive`, dimming, explanatory copy). The
legacy `failover` field is normalised once, on load, into the `buildCrew`
preference authority and is thereafter a derived projection, never a second
source of truth. The regression covers persistence/reload as well as the §13.4
toggle sequence.

## A12 — Finalization / recovery pass (appendix changed: 33 → 43 claims)

The owner's source audit of the delivered v6.6.6.1 found six release blockers
that the existing broad claims allowed to pass. All 33 original claims are
preserved; ten narrow claims are added so the gaps cannot qualify again:

1. `Send to Hub for Fix` built a `RepairPacket` and discarded it, passing only a
   prose goal — a bug report, not an evidence-linked repair
   (`bench.fix_pass.candidate_binding` / `.plan_binding` / `.evidence_binding`).
2. Baseline nominations lived in `React.useState` and vanished on reload, and
   `promoteBaselineCandidate` had no production caller
   (`bench.baseline_candidate.persistence` / `.promotion`).
3. The audio CDA fallback was explanatory copy with no callsite into the
   dependency request/approve/acquire authority (`audio.cda_fallback`).
4. GPT-Audio-1.5 was in the catalog but had no registered profile, so Squad fell
   through `unknownProfile()` and the Planner roster carried no audio capability
   truth (`planner.audio_capability_context`).
5. The golden self-build fixture assembled the candidate-package sidecar by hand
   instead of using the production `/heal/package` route
   (`selfbuild.production_package_route`).
6. The delivered ZIP was hand-zipped with `.git` and was not the qualified tree
   (`release.package_hygiene`, `release.shipped_fingerprint_match`).

None of these may be satisfied by a source grep. Final count: **43 claims**.

## A13 — Self-build entrance: registered repository root (appendix changed: 43 → 44)

ZIP intake is NOT the canonical entrance for LocAI building LocAI. LocAI already
exposes its running source as the registered repository root
`LocAI (This Repo)` / `self`, and `healStageRoot` already copies a registered
root into a contained workspace without editing the live repo. The canonical
self-build flow is therefore:

    LocAI (This Repo) → registered repo/root intake → healStageRoot()
    → contained fixed copy → Prepared Repository/index → Build From Plan
    → workers operate only on the contained copy → deterministic verification
    / Test Bench → candidate package

The live `self` root is read-only source authority for this workflow; workers
must never modify the live LocAI repo directly.

ZIP/folder intake remains required and unweakened for external projects,
repositories not registered in LocAI, portable/imported source, and immutable
candidate/baseline artifacts. Build From Plan supports both, and both converge
on the same contained-workspace execution path after intake.

Repair is not a new build: `Send to Hub for Fix` restages the exact failed
contained workspace/snapshot with its frozen plan and failed evidence. It does
NOT restage `LocAI (This Repo)` and does not ask for another ZIP.

`LocAI (This Repo)` is a legitimate STARTING SOURCE and never an accepted
baseline, because it is mutable. Live repo/root = build input; contained
workspace = execution truth; candidate ZIP/snapshot = release output; accepted
immutable candidate = future comparison baseline.

New claim `selfbuild.registered_repo_source` requires production behaviour that
a registered repository root is staged into a contained workspace and the
original root remains untouched. No parallel plumbing: the existing
`sourceIntake` / `intakePrepared` / `healStageRoot` authorities are reused.
Final count: **44 claims**.

## A9 — Execution continuity (no appendix change)

The builder works straight through rather than handing back per phase, starting
from a stable tree and checkpointing continuously so that a `resume` returns to
the exact point reached with no rework. No scope deferrals.

---

# 30. MACHINE-READABLE ACCEPTANCE APPENDIX

```yaml
release: "6.6.6.1"
schema: "locai-build-claims-v1"

claims:
  - id: plan.machine_authority
    required: true
    evidence: [production-callsite, production-behavior]

  - id: plan.build_input_receipt
    required: true
    evidence: [production-callsite, artifact]

  - id: bench.assertion_derived_evidence
    required: true
    evidence: [production-behavior]

  - id: planner.structured_output
    required: true
    evidence: [production-callsite, production-behavior]

  - id: planner.no_hidden_paid_retry
    required: true
    evidence: [production-behavior]

  - id: planner.claim_task_mapping
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.build_from_plan
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.buildcrew_state
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.standalone_identity
    required: true
    evidence: [production-mount, production-behavior]

  - id: bench.fix_pass.candidate_binding
    required: true
    evidence: [production-callsite, production-behavior]

  - id: bench.fix_pass.plan_binding
    required: true
    evidence: [production-callsite, production-behavior]

  - id: bench.fix_pass.evidence_binding
    required: true
    evidence: [production-callsite, production-behavior]

  - id: bench.baseline_candidate.persistence
    required: true
    evidence: [production-callsite, production-behavior]

  - id: bench.baseline_candidate.promotion
    required: true
    evidence: [production-mount, production-behavior]

  - id: audio.cda_fallback
    required: true
    evidence: [production-callsite, production-behavior, artifact]

  - id: planner.audio_capability_context
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfbuild.production_package_route
    required: true
    evidence: [production-behavior, artifact]

  - id: release.package_hygiene
    required: true
    evidence: [artifact, production-behavior]

  - id: release.shipped_fingerprint_match
    required: true
    evidence: [artifact, production-behavior]

  - id: selfbuild.registered_repo_source
    required: true
    evidence: [production-callsite, production-behavior]

  - id: bench.candidate_intake
    required: true
    evidence: [production-mount, production-behavior]

  - id: bench.fix_pass
    required: true
    evidence: [production-mount, production-behavior]

  - id: bench.baseline_candidate
    required: true
    evidence: [production-mount, production-behavior]

  - id: bench.visual_contract
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-mount]

  - id: audio.source_ui
    required: true
    evidence: [production-mount, production-behavior]

  - id: audio.selection_playback
    required: true
    evidence: [production-behavior]

  - id: audio.range_policy
    required: true
    evidence: [production-behavior]

  - id: audio.decode_materialize
    required: true
    evidence: [production-callsite, artifact]

  - id: audio.browser_codec_decode
    required: true
    resolution: OWNER_SMOKE
    evidence: [production-callsite]

  - id: audio.contained_file
    required: true
    evidence: [production-callsite, artifact]

  - id: audio.worker_preflight
    required: true
    evidence: [production-callsite, production-behavior]

  - id: openai.gpt_audio_15_hub
    required: true
    evidence: [production-callsite, wire-request]

  - id: openai.gpt_audio_15_squad
    required: true
    evidence: [production-callsite, production-behavior]

  - id: openai.gpt_audio_15_planner
    required: true
    evidence: [production-callsite, production-behavior]

  - id: openai.gpt_audio_responses_guard
    required: true
    evidence: [production-callsite, production-behavior]

  - id: telemetry.interact
    required: true
    evidence: [production-callsite, production-behavior]

  - id: telemetry.projects
    required: true
    evidence: [production-callsite, production-behavior]

  - id: telemetry.roundtable
    required: true
    evidence: [production-callsite, production-behavior]

  - id: selfbuild.product_path
    required: true
    evidence: [production-behavior, artifact]

  - id: selfbuild.resume
    required: true
    evidence: [production-behavior]

  - id: selfbuild.candidate_package
    required: true
    evidence: [artifact]

  - id: releases.single_authority
    required: true
    evidence: [production-callsite, production-behavior]

  - id: tablature.transport_readiness
    required: true
    evidence: [production-callsite, wire-request, artifact]

  - id: tablature.musical_accuracy
    required: false
    resolution: LIVE_CANARY
```

---

# 31. FINAL BUILDER REMINDER

v6.6.6.1 is complete only when LocAI can truthfully say:

> I know exactly what this build promised.  
> I mapped every required promise into executable work.  
> I preserved the work across worker/session limits.  
> I built against a contained copy.  
> I qualified what actually happened.  
> If qualification failed, I can send the exact evidence back into Hub for a fix pass.  
> If qualification passed, I can nominate that candidate as the next baseline.  
> I produced the candidate package instead of merely declaring the coding tasks finished.

Do not optimize for ending the model session.

Optimize for finishing the release.
