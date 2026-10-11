# LocAI v6.8.1 Corrective RCA Addendum
## Hub Hosted Shell Workspace / Artifact Export Failure + Shared Spend-Admission Regression Bleeding Into Roundtable

**Baseline:** LocAI v6.8.0  
**Target corrective release:** v6.8.1  
**Document status:** Owner-smoke RCA / corrective implementation authority  
**Release posture:** Bounded corrective work only — no Hub megabuild, no broad economics rewrite

---

# 0. Executive Summary

Two genuine v6.8.0 owner-smoke defects are now confirmed and should be folded into v6.8.1.

They are separate root causes, but they share an important lesson:

> **Shared infrastructure introduced to harden Hub must not silently change the semantics of other LocAI surfaces, and stateful provider execution must not blur build scratch with final artifact authority.**

The two defects are:

1. **Hub P0 — OpenAI Hosted Shell workspace / artifact export failure**
   - Hub sends normal npm/Vite build work into the same provider-visible workspace later treated as artifact output.
   - Stateful OpenAI Hosted Shell containers are persisted/reused across ambiguous failures.
   - A same-model retry can therefore land in a dirty, already-mutated runtime.
   - Retrieval is too broad and does not paginate provider file listings.
   - Interactive-web/directory artifacts lack a strong export boundary.

2. **Roundtable spend-admission regression — shared 6.7.9-era billing-envelope semantics bleeding across surfaces**
   - Roundtable itself computes a reasonable known-cost preflight.
   - The shared inference broker then re-inspects provider-native request bodies using stricter hard-ceiling logic introduced during the v6.7.9 economics work.
   - GPT/Grok/Kimi OpenAI-compatible requests can be rejected because their native `tools` representation is treated as potentially unbounded hosted-tool exposure.
   - Gemini can pass the same turn because its provider-specific wire shape does not trip the same generic rule.
   - GLM separately hits an Unknown base-pricing path.
   - Provider wire-schema shape is therefore influencing economic admissibility for semantically comparable work.

These defects should be corrected at their **owning seams**.

Do not:

- redesign Hub;
- rebuild economics;
- ban npm;
- weaken verification;
- add provider-specific Roundtable exceptions;
- increase retry counts;
- remove hard ceilings;
- or convert either RCA into another multi-day foundational rewrite.

---

# 1. Owner-Smoke Stop Conditions

## 1.1 Hub smoke

**STOP the current Tesseract / Hosted Shell smoke.**

Do not spend more provider money retrying the same Hub execution path until the Hosted Shell workspace/export seam is corrected.

The failure is now sufficiently diagnosed to implement with mocked production-path fixtures and $0 qualification.

## 1.2 Roundtable smoke

Do not repeatedly retry the same mixed-provider Roundtable merely to gather more examples.

The current evidence is already sufficient to establish that:

- the shared spend-admission layer is provider-schema-sensitive;
- known-price seats can be blocked before inference because of potential hosted-tool exposure;
- an Unknown-price seat can fail independently;
- Gemini succeeding in the same turn does not disprove the regression.

The next meaningful live Roundtable smoke should occur after the shared admission correction.

---

# 2. DEFECT A — HUB P0
# OpenAI Hosted Shell Workspace / Artifact Export Failure

## 2.1 Smoke

**Job:** Tesseract Instrument  
**Mode:** Standalone interactive-web Hub job  
**Worker:** GPT-6.1 Sol  
**Execution environment:** OpenAI Hosted Shell

### Live failure

```text
openai-shell · model-dispatch · HTTP 400:
“Container has too many files. Expected at most 1000 files, but got 7527.”
```

Hub recovery then showed:

```text
transport → same-model-retry
invalid-config → stop
job → Blocked · product defect
```

This happened after the plan had already cleared the earlier execution-requirement blocker and entered real runtime execution.

This is a **runtime/execution substrate defect**, not a planner defect.

---

# 3. Hub Source-Confirmed RCA

## 3.1 BUILD WORKSPACE and ARTIFACT EXPORT WORKSPACE are conflated

In:

`src/utils/providerExecution.ts`

OpenAI Hosted Shell execution receives an instruction equivalent to:

```text
Write deliverables to /mnt/data
```

The same container is then used for ordinary Node/npm build work.

For a task that instructs the worker to:

- create a Vite application;
- install Three.js;
- run package installation;
- bundle/vendor dependencies;
- produce an offline artifact;

the strongest RCA for the observed 7,527-file count is that package/build scratch — especially `node_modules` and build intermediates — accumulated in the same provider-visible workspace used for deliverables.

A normal npm build must be free to create thousands of temporary/dependency files without those files becoming artifact payload.

### Broken conceptual model

```text
/mnt/data
  source
  package.json
  node_modules
  Vite cache
  intermediates
  dist
  final artifact
```

Everything lives together.

That is unsafe for both provider limits and LocAI artifact authority.

### Required conceptual model

```text
disposable build scratch
  source
  package.json
  node_modules
  Vite cache
  intermediate build
          ↓ explicit export
artifact/export boundary
  dist/index.html
  dist/assets/...
  declared manifest/files only
```

---

## 3.2 OpenAI container identity is deliberately persisted and reused

`providerExecution.ts` persists container state to IndexedDB before upload/model dispatch:

```text
await idbPutStrict(stateKey, JSON.stringify(state))
```

On a later attempt, LocAI validates only whether the runtime is still alive / not expired / not terminated and may reuse it.

That means an ambiguous transport failure can leave real shell/filesystem side effects behind.

The current bounded recovery path:

```text
transport → same-model-retry
```

can therefore dispatch back into the **same mutated container**.

This matches the owner smoke:

```text
attempt 1 mutates runtime
        ↓
transport ambiguity
        ↓
same-seat retry
        ↓
same dirty provider runtime reused
        ↓
provider sees polluted container
        ↓
HTTP 400: too many files
        ↓
invalid-config → stop
```

Critical principle:

> **A failed/ambiguous model request is not evidence that stateful shell execution produced no side effects.**

---

## 3.3 Output retrieval is structurally unsafe

After execution, LocAI performs a container-file listing:

```text
GET /containers/{container}/files
```

Then current logic effectively does:

```text
if (listing.has_more)
    throw new Error('Container output listing is incomplete')
```

There is no deterministic pagination loop.

LocAI then iterates returned container files and downloads every non-original-input file unless otherwise filtered.

Therefore:

- valid completed executions can become unrecoverable merely because the provider paginated file listing;
- build scratch/dependencies can be mistaken for deliverables;
- the adapter lacks a clean artifact-export boundary.

The provider runtime filesystem is not the artifact manifest.

---

## 3.4 Interactive-web tasks do not carry strong required-output semantics

Hub currently derives `requiredOutputs` primarily from:

- `task.artifactFile?.path`; or
- `task.expectedArtifact.kind === 'file'`

An `interactive-web` / directory-style artifact may therefore reach provider execution without a concrete required output path even though only a small final `dist/` tree is wanted.

That causes the adapter to drift toward:

> retrieve whatever changed in the container

which is exactly the wrong behavior for npm/Vite work.

The execution boundary must know what bytes constitute the deliverable **before retrieval begins**.

---

# 4. This Is Not a Planner Failure

The planned work was reasonable:

- build a Vite/Three.js application;
- install Three;
- vendor/bundle dependencies;
- produce an offline artifact.

A competent Hosted Shell execution substrate must support ordinary package installation.

Do not “solve” this by changing the task into something that avoids normal build tooling.

The owning seam is:

> **stateful execution workspace lifecycle + artifact export/retrieval**

---

# 5. Hub Required Correction

## A. Separate disposable BUILD SCRATCH from declared ARTIFACT EXPORT

For OpenAI Hosted Shell:

- run package installation/build work in disposable scratch;
- do not `npm install` into `/mnt/data`;
- use a provider-appropriate work location such as:

```text
/tmp/locai-work/...
```

or another non-export scratch root.

Only final declared deliverables should be copied into the export boundary.

Example:

```text
/tmp/locai-work/
  src/
  package.json
  node_modules/
  .vite/
  build intermediates/
          ↓
/mnt/data/export/
  dist/
    index.html
    assets/
```

Exact paths may differ by provider, but the authority boundary must be explicit.

---

## B. Make artifact retrieval output-scoped

Do not import the worker's entire runtime filesystem.

Retrieval must be driven by one of:

- required output paths;
- explicit export root;
- artifact manifest created by execution.

For directory artifacts, acceptable transport strategies include:

- deterministic ZIP;
- tar archive;
- manifest-backed export;
- provider directory traversal limited to declared export root.

Do not broaden retrieval to unrelated runtime files.

---

## C. Implement provider file-list pagination

`has_more` must not make a valid completed execution unrecoverable.

Walk pagination deterministically until:

- required outputs are found; or
- provider results are exhausted.

Pagination must remain scoped to declared artifact output.

Do not use pagination as an excuse to ingest the whole runtime.

---

## D. Fix ambiguous stateful-runtime retry semantics

Do not assume:

```text
transport failure = safe runtime reuse
```

For stateful Hosted Shell execution, an ambiguous dispatch/transport failure may have already mutated files.

Before retrying, either:

1. create a fresh disposable runtime from LocAI canonical inputs/checkpoint; or
2. prove the retained runtime is at a safe known checkpoint appropriate for continuation.

Blind same-container retry after ambiguous model-dispatch transport is unsafe.

Preserve:

- prior spend;
- attempt provenance;
- failure lineage;
- canonical job state.

Only runtime scratch should be disposable.

---

## E. Give interactive-web / directory artifacts explicit output semantics

Extend Hub → execution handoff so directory-style artifacts carry deterministic export semantics.

Example:

```text
artifact kind: interactive-web
export root: dist/
entry: dist/index.html
```

or:

```text
artifact manifest:
  dist/index.html
  dist/assets/**
```

The adapter must know the intended deliverable before execution retrieval.

---

# 6. Hub $0 Regression Requirements

Add permanent production-seam tests covering:

1. npm/package installation creates >1,000 scratch files but only a small final artifact is exported; job succeeds.
2. provider artifact-export location does **not** contain `node_modules` or build scratch.
3. OpenAI container file listing paginates correctly.
4. retrieval imports only declared outputs, not arbitrary changed runtime files.
5. `interactive-web` gets an explicit export boundary even when `expectedArtifact.kind !== 'file'`.
6. first execution mutates the container and then suffers an ambiguous transport failure:
   - retry does not blindly reuse dirty runtime;
   - canonical inputs/checkpoint are restored into a fresh/safe runtime;
   - prior spend and attempt provenance remain retained.
7. existing bounded recovery remains intact.
8. existing spend/accounting remains intact.
9. existing lineage remains intact.
10. pinned-artifact behavior remains intact.
11. isolated offline/no-network verification still runs against final canonical revision.

No paid provider test is required for implementation.

Use:

- mocked production-path fixtures;
- focused tests;
- typecheck;
- build;
- existing Bench/release qualification.

Owner performs the next live Hosted Shell smoke.

---

# 7. Do Not “Fix” the Hub Defect By

Do not:

- ban npm/package install;
- raise/remove provider file-count limits;
- manually clean provider containers;
- simply increase retries;
- silently delete files from a dirty live runtime and continue;
- disable recovery;
- remove the offline requirement;
- switch worker/model merely to avoid the bug;
- weaken artifact verification;
- rewrite the planner;
- refactor broad Hub architecture.

Fix the owning seam.

---

# 8. Expected Hub Owner Flow After Fix

```text
Plan
  ↓
Approval
  ↓
Hosted Shell creates clean runtime
  ↓
build/install runs in disposable scratch
  ↓
only final dist/export artifact is copied into export boundary
  ↓
LocAI retrieves exact declared bytes
  ↓
downstream UI/UX task edits canonical artifact/source
  ↓
isolated no-network verification runs against final revision
  ↓
artifact presented to owner
  ↓
provider-runtime scratch never leaks into LocAI
```

The failed v6.8.0 run remains a genuine owner-smoke defect.

Do not reclassify it as successful because recovery correctly stopped the run.

---

# 9. DEFECT B — SHARED SPEND-ADMISSION REGRESSION
# 6.7.9 Economics Hardening Bleeding Into Roundtable

## 9.1 Owner smoke

Roundtable:

**LocAI Roadmap**

Configured:

- Grok
- GPT
- Kimi
- GLM
- Gemini

Roundtable showed an estimated total of approximately:

```text
$0.55
```

under a:

```text
$1.00 ceiling
```

Result:

```text
1 completed
4 skipped
0 failed
5 configured
```

Gemini completed in the same turn.

Other seats were skipped before inference.

Observed reasons included:

```text
cannot guarantee the $1.00 ceiling because hosted-tool call count or unit price is unbounded
```

and:

```text
model input/output rate unknown
```

This behavior was not present in earlier Roundtable use prior to the v6.7.9 series.

---

# 10. Roundtable Source-Diff RCA

Source comparison traced the regression to the shared economics hardening introduced between:

- v6.6.6.9; and
- v6.7.9.1.

In the earlier baseline there is no equivalent `billingEnvelope.ts` hard-ceiling inspection layer.

By v6.7.9.1, the shared inference path adds billing-envelope logic and `inferenceBroker` re-inspects billable provider-native requests whenever a budget/ceiling is present.

That logic remains present in v6.7.9.2 and v6.8.0.

The exact owner-smoke failure strings correspond to this shared billing-envelope path, including:

```text
hosted-tool call count or unit price unbounded
```

and:

```text
model input/output rate unknown
```

Therefore:

> **This is not legacy Roundtable suddenly failing on its own. Shared 6.7.9-era economic admission semantics bled into Roundtable through the inference broker.**

---

# 11. Why Gemini Completed While Other Seats Were Skipped

Gemini succeeding is not evidence that the shared policy is correct.

It exposes an implementation asymmetry.

## 11.1 OpenAI-compatible provider shape

GPT / Grok / Kimi use OpenAI-compatible request forms where native request bodies may contain:

```text
body.tools = [...]
```

The shared billing-envelope logic contains a branch conceptually equivalent to:

```text
if (
  Array.isArray(body.tools) &&
  body.tools.some(tool => tool.type && tool.type !== "function")
) {
  // cannot produce bounded hosted-tool envelope
}
```

That path returns an Unknown/unbounded admission reason such as:

```text
hosted-tool call count or unit price unbounded
```

The shared broker then refuses admission under the hard Roundtable ceiling.

## 11.2 Gemini provider shape

Gemini uses a different provider-native request/estimation structure.

Its tool representation does not trip the same generic `body.tools` rule in the same way.

Gemini therefore obtains a bounded text estimate and is admitted.

### Critical invariant

> **Provider wire-schema representation must not determine whether semantically equivalent known-cost work is economically admissible.**

Gemini succeeding in the same turn therefore strengthens the RCA.

It shows provider-schema-dependent economic treatment.

---

# 12. GLM Is a Separate Branch of the Same Shared Admission Seam

GLM did not fail for hosted-tool exposure.

It hit:

```text
model input/output rate unknown
```

That comes from the same shared billing-envelope/admission path when canonical text pricing cannot be resolved.

This requires a separate identity/pricing audit:

- if canonical GLM pricing already exists in LocAI, fix the model identity / registry lookup;
- if pricing is genuinely Unknown, preserve Unknown truthfully and apply owner Unknown-price policy to GLM only.

Do not invent or hardcode Roundtable-local pricing.

---

# 13. Roundtable Currently Has Two Economic Interpretations

Roundtable itself already computes a more sensible pre-turn projection using concepts such as:

- current Roundtable spend;
- remaining ceiling;
- known text rates;
- estimated input size;
- output allowance;
- projected model cost.

Then the same turn reaches the shared inference broker, which independently re-evaluates provider-native request structure under stricter 6.7.9-era hard-ceiling logic.

Conceptually:

```text
Roundtable preflight
“Known estimate ≈ $0.55 under $1.00”
          ↓
shared inference broker
“Native request includes potentially unbounded hosted-tool shape”
          ↓
seat becomes economically inadmissible
          ↓
SKIP
```

This is why the UI appears contradictory.

The Roundtable estimate and shared broker are not using the same economic semantics.

---

# 14. This Is Not a Roundtable Redesign Problem

Do not solve this with provider-specific Roundtable exceptions.

Do not special-case:

- GPT;
- Grok;
- Kimi;
- Gemini;
- GLM;

inside Roundtable merely to make the smoke pass.

The owning seam is:

> **shared billing-envelope / inference-admission semantics**

Roundtable is the surface exposing the regression.

---

# 15. Required Shared Economic Correction

The shared admission layer must distinguish four separate concepts:

## 15.1 Bounded base-model inference

Known:

- input pricing;
- output pricing;
- bounded/estimated tokens;
- current reservation.

This may be admitted normally.

## 15.2 Potential but uninvoked hosted-tool exposure

A model **having access** to a hosted tool does not mean the base text turn itself is unbounded.

Potential tool availability must not automatically poison initial inference admission.

## 15.3 Actually invoked unresolved hosted-tool exposure

If the model later requests a hosted tool whose cost cannot be bounded:

- apply owner Unknown-spend policy at the tool boundary;
- allow / ask / deny / substitute according to existing policy;
- record unresolved exposure if allowed.

Do not retroactively invalidate the already-admitted base model turn.

## 15.4 Genuinely Unknown base-model pricing

If the model's own input/output rate is genuinely Unknown:

- follow owner Unknown-price policy for that seat;
- do not convert Unknown to `$0`;
- do not block unrelated known-price seats.

---

# 16. Preserve the 6.7.9 Economic Safety Work

Do not simply remove `billingEnvelope` or revert the entire 6.7.9 economic hardening.

The intended protections still matter.

Correct the semantics so the system distinguishes:

```text
known model cost
≠
possible future tool exposure
≠
actual unresolved tool exposure
≠
unknown base-model price
```

The hard ceiling should remain hard over what LocAI can actually enforce:

- settled known spend;
- active known reservations.

Unknown/unresolved exposure remains:

- visible;
- policy-controlled;
- provenance-preserved;

but must not masquerade as known spend.

---

# 17. Roundtable UI Honesty

Current UI can say:

```text
Roundtable total ≈ $0.55
```

and then runtime says:

```text
cannot guarantee $1.00 ceiling
```

This is economically confusing.

Preflight should distinguish:

```text
Known estimate: $0.55
Potential hosted-tool exposure: not included / unresolved if invoked
Unknown-price seats: 1
```

Where practical, disclose seat admissibility **before** the owner presses Ask.

If one seat is Unknown-price, do not silently allow it to poison the whole table.

Example owner-facing preflight:

```text
5 configured seats
4 known-price seats
1 unknown-price seat

Known estimated inference: $0.55
Potential hosted-tool exposure: evaluated only if invoked

[Run known-cost seats]
[Allow Unknown-price seat]
[Review seats]
```

Exact UI may differ, but semantics must be honest.

---

# 18. Roundtable / Shared Economics $0 Regression Requirements

Add focused production-seam regressions.

## Case A — known model estimate + optional hosted tools

Given:

- mixed-provider Roundtable;
- hard ceiling `$1.00`;
- known aggregate base inference estimate around `$0.55`;
- hosted tools available but not invoked;

Assert:

- known-price seats remain eligible for initial text inference;
- mere hosted-tool capability does not mark base inference unbounded;
- reservations/headroom use known model inference economics.

## Case B — provider wire-shape parity

Construct semantically equivalent known-cost text turns for:

- Gemini; and
- one OpenAI-compatible provider.

Both have available-but-unused hosted tools.

Assert:

> provider-native tool serialization alone cannot make one seat admissible and the other Unknown/unbounded.

This regression is mandatory because it captures the actual defect class.

## Case C — one genuinely Unknown-price seat

Given:

- multiple known-price seats;
- one genuinely Unknown-price seat;

Assert:

- known-price seats can run;
- Unknown-price seat follows owner policy;
- one Unknown seat does not block unrelated seats.

## Case D — hosted tool requested after model admission

Given:

- base model inference admitted under known price;
- model later requests hosted tool with unresolved cost;

Assert:

- Unknown-spend policy is applied at the tool boundary;
- original model turn remains valid;
- unresolved exposure is surfaced if allowed;
- spend/provenance remain canonical.

## Case E — canonical pricing identity

Given a model with a known canonical price:

Assert Roundtable/shared admission resolves the same price authority used elsewhere in LocAI.

Do not allow surface-specific model identity drift to convert known pricing into Unknown.

---

# 19. Do Not “Fix” the Roundtable Regression By

Do not:

- disable the hard ceiling;
- globally allow Unknown spend;
- strip tools from every Roundtable request;
- special-case Gemini as “safe”;
- special-case OpenAI-compatible providers as “unsafe”;
- hardcode provider prices in Roundtable;
- create a Roundtable-only billing subsystem;
- duplicate Hub economics;
- raise the budget until the seat happens to pass;
- retry provider calls until one succeeds.

Fix the shared economic seam.

---

# 20. Expected Roundtable Owner Flow After Fix

```text
Configure seats
  ↓
LocAI resolves canonical model pricing/readiness
  ↓
Roundtable shows known estimate + any Unknown/unresolved categories
  ↓
known-price base text turns are admitted under known reservations
  ↓
models respond
  ↓
if a hosted tool is actually requested:
    apply tool-boundary spend policy
  ↓
one Unknown-price seat does not poison known-price seats
  ↓
final Roundtable spend/receipts reconcile normally
```

---

# 21. Relationship Between the Two Defects

These are **not the same root cause**.

Do not merge them into one implementation change.

However, both demonstrate the same architectural discipline requirement:

## Hub Hosted Shell defect

The system confused:

```text
runtime scratch
```

with:

```text
artifact authority
```

## Roundtable economic defect

The system confused:

```text
possible future cost exposure
```

with:

```text
current known inference cost
```

Both failures come from collapsing distinct lifecycle/authority categories into one generic shared abstraction.

The corrective principle is:

> **Keep temporary possibility/state separate from canonical authority.**

For execution:

```text
scratch ≠ artifact
```

For economics:

```text
possible unresolved exposure ≠ known spend
```

---

# 22. v6.8.1 Scope / Priority

These corrections should be added to v6.8.1 without changing the release into another Hub/economics megabuild.

Suggested priority:

## P0 — Hub Hosted Shell execution seam

Because:

- it blocks real Hub self-build execution;
- retrying costs provider money;
- stateful runtime reuse can compound the failure;
- artifact retrieval authority is unsafe even after successful execution.

## P0/P1 — Shared spend-admission parity

Because:

- the shared 6.7.9 economics layer is breaking Roundtable;
- semantically comparable seats are being treated differently by provider wire schema;
- one surface-local estimate conflicts with shared broker admission;
- the fix belongs in shared infrastructure and may protect other surfaces from the same bleed.

Do not broaden either correction beyond its owning seam.

---

# 23. Required Documentation / Release Notes

Update v6.8.1 docs/release notes with truthful statements.

Suggested release-note language:

### Hosted execution

> OpenAI Hosted Shell now separates disposable build scratch from declared artifact export, scopes retrieval to declared outputs, paginates provider file listings, and avoids blind dirty-runtime reuse after ambiguous stateful transport failures.

### Shared spend admission

> Shared inference admission now distinguishes known model inference cost from potential/unresolved hosted-tool exposure and genuinely Unknown model pricing. Provider wire-schema differences no longer determine economic eligibility for semantically equivalent known-cost work.

Do not describe either defect as a provider outage.

Do not imply the failed v6.8.0 owner smokes were successful.

---

# 24. Final Qualification Expectations

Implementation may use:

- mocked provider fixtures;
- production-path unit/integration tests;
- typecheck;
- build;
- existing Bench/release qualification.

No paid provider tests are required from the builder.

Owner live re-smoke should occur only after deterministic qualification is green.

Required owner re-smokes:

## Hub

One bounded Hosted Shell interactive-web job proving:

- npm/Vite installation occurs in disposable scratch;
- output export is clean;
- artifact retrieval is exact;
- no dirty-runtime retry behavior;
- offline verification succeeds.

## Roundtable

One mixed-provider turn proving:

- known-price seats all receive fair admission;
- Gemini and OpenAI-compatible seats are not differentiated merely by wire shape;
- Unknown-price seat behavior follows owner policy independently;
- spend/ceiling UI is semantically honest.

---

# 25. Explicit Non-Goals

This corrective does **not** authorize:

- Hub architecture redesign;
- planner redesign;
- Test Bench redesign;
- broad provider adapter rewrites;
- pricing-registry rewrite;
- removal of economic safety controls;
- production Governor authority;
- unrelated v6.8.1 roadmap expansion.

Fix these two owner-smoke defects at their owning seams and stop.

---

# 26. Success Criteria

This corrective is complete when all of the following are true:

### Hub

- package installation may create thousands of scratch files safely;
- provider runtime scratch cannot become the artifact payload;
- artifact export is explicit;
- retrieval is scoped and paginated;
- directory/interactive-web artifacts have declared output semantics;
- ambiguous stateful transport retry cannot blindly reuse a dirty runtime;
- existing spend/recovery/lineage/verification behavior remains intact.

### Roundtable/shared economics

- known base-model inference remains admissible even if optional hosted tools exist;
- hosted-tool exposure is handled when actually invoked;
- provider-native request shape cannot determine economic eligibility;
- genuinely Unknown base pricing remains Unknown and policy-controlled;
- one Unknown seat does not block unrelated known-price seats;
- Roundtable preflight and shared broker use consistent economic semantics;
- canonical pricing identity is reused rather than duplicated.

### Release integrity

- both v6.8.0 failures remain recorded as genuine owner-smoke defects;
- no paid builder tests were needed;
- no broad architecture rewrite occurred;
- owner can re-smoke each repaired seam independently.

---

# 27. Governing Principle

> **LocAI must distinguish transient possibility from canonical authority.**

For Hosted Shell:

> build scratch is not the artifact.

For spend admission:

> potential unresolved exposure is not known spend.

That distinction is the corrective boundary for v6.8.1.
