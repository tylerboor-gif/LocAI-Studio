# LocAI v6.8.0 — Intelligence Governor / Decision Lab / Test Lab / Product Comprehension Build Plan
## First governor audition, product-experiment infrastructure, bounded Hub reliability closure, and transition toward TAI

**Plan date:** 2026-10-07  
**Target release:** `6.8.0`  
**Release character:** phase-change release, not a Hub megabuild  
**Starting baseline:** `LocAI-studio_v6.7.9.2-corrective.zip`  
**Starting ZIP SHA-256:** `8569a3665d4dd912be46b0f1ae13df8f54e3ae874ab3601022335df057517bcb`  
**Starting normalized source identity:** `1,293 files · cd6089bff7c1f3522736f999397b3d37b6d5fcb724caf5e387cc5ad72b4f429a`  
**Baseline version:** `6.7.9.2`  
**Target package version:** `6.8.0`  
**Paid/live provider calls by builder:** **FORBIDDEN**  
**Owner live provider smoke:** permitted only after deterministic qualification, and performed by owner  
**Decision Lab live candidate for owner audition:** OpenAI Decisions API + `gpt-6-luna`  
**Governor production authority in 6.8.0:** **NONE — Decision Lab only**  
**Visual reference:** `LocAI_v6_8_DECISION_LAB_VISUAL_REFERENCE.png`

---

# 0. EXECUTIVE INTENT

v6.8.0 moves LocAI forward even though Hub remains imperfect.

This release must accomplish four things in parallel without allowing any one lane to become another multi-day megabuild:

1. **Repair the specific Hub planning-boundary failures exposed by the first real v6.7.9.2 owner smokes.**
2. **Introduce Intelligence Governor v0 as an auditable, replaceable decision layer inside a first-class Decision Lab.**
3. **Introduce Test Lab as a safe place to prove interaction concepts before promoting them into production LocAI.**
4. **Make LocAI easier to understand and configure through About LocAI, small operational preferences, and retirement of obsolete visible spaces.**

The governing product principle is:

> **Models judge. LocAI owns identity, policy, permissions, eligibility, spend authority, privacy, provenance, and side effects.**

The Intelligence Governor is not a new autonomous brain with unrestricted access. It is a bounded judgment layer that consumes a compact LocAI-owned evidence snapshot and returns typed judgments. In v6.8.0 those judgments are **auditioned only**.

The long-term destination remains TAI: one intelligence governor over LocAI's capabilities, with deterministic LocAI code enforcing what is actually allowed.

---

# 1. AUTHORITY, PRECEDENCE, AND ANTI-WANDER RULES

## 1.1 Authority order

When requirements conflict, use this order:

1. current source truth in the exact starting baseline;
2. this v6.8.0 build plan;
3. current LocAI Design System / UI-UX Skill;
4. current canonical registries and deterministic authorities;
5. accepted owner screenshots / visual reference;
6. historical plans and retired contracts.

Historical documents may explain intent. They do not override current implementation reality.

## 1.2 Mandatory source re-audit before editing

Before implementation:

- verify the exact baseline ZIP SHA and normalized source identity;
- verify package version and archive root;
- inspect all named callsites in this plan;
- record whether each described defect/authority is:
  - reproduced;
  - already closed by baseline;
  - implemented differently but equivalently;
  - genuinely stale in this plan.

If source reality differs, preserve the **intent and invariant**, not a stale filename or exact implementation suggestion.

Do not silently implement against assumptions.

## 1.3 Cloud-Sol / builder guardrail

This plan is intentionally detailed so the builder does **not** need to rediscover the product strategy or spend an hour browsing OpenAI documentation.

Do not:

- redesign the release into a new architecture;
- replace Hub economics;
- replace Runtime II;
- replace Acceptance Contracts;
- replace Test Bench;
- create a second pricing registry;
- create a second capability registry;
- create a second telemetry authority;
- create a second navigation system;
- add OpenAI's SDK solely for `/v1/decisions` if the current fetch/proxy pattern is sufficient;
- implement production governor routing in 6.8.0;
- implement local governor candidates in 6.8.0;
- revive Forge/unComfy functionality while retiring their visible tabs;
- turn Test Lab prototypes into production behavior automatically;
- rerun full qualification after every local edit.

Build the smallest durable primitives needed for this scope, checkpoint by phase, and use focused tests while developing.

## 1.4 No Hub hostage-taking

Hub receives a bounded reliability lane in this release.

If the exact source-confirmed planning failures can be closed surgically, close them.

If a new owner smoke later reveals a different Hub defect:

- preserve diagnostics;
- create a precise follow-up;
- do not expand v6.8.0 into another 3-day Hub rewrite unless the defect breaks unrelated v6.8 functionality or corrupts data/spend authority.

Hub is important. Hub is **not allowed to stall the rest of LocAI again**.

---

# 2. RELEASE SCOPE AT A GLANCE

## Lane A — bounded Hub reliability

Close:

- planner/verifier model-JSON boundary brittleness;
- model-owned criterion-ID binding;
- missing internal bounded recovery for ordinary structured-output variance;
- missing real Retry Planning action / dishonest retry copy;
- missing safe preservation of the failing verifier response;
- accumulated minor Hub shell polish.

## Lane B — Governor v0 + Decision Lab

Add:

- LocAI Governor Protocol v1;
- Governor Evidence Snapshot;
- OpenAI Decisions adapter using `gpt-6-luna`;
- first-class Decision Lab Hub sidebar page;
- Seed, Telemetry, and What-if cases;
- owner decision grading;
- cost/usage/latency/confidence/probability evidence;
- read-only access to real LocAI telemetry, pricing, capability, and outcome evidence;
- zero production authority.

## Lane C — Test Lab + Universal Composer experiment

Add:

- first-class Test Lab Hub sidebar page;
- experiment lifecycle;
- Universal Composer prototype;
- slash-command deterministic navigation + prefill;
- no auto-send;
- no production promotion in this release.

## Lane D — product comprehension / simplification

Add:

- About LocAI / How LocAI Works;
- small User Preferences;
- Governor Preferences;
- Home + compact topbar navigation to About LocAI;
- safe visible retirement of Forge and unComfy;
- preserve Ollama as Hub-only free/local tester.

## Cross-cutting — design quality

Every new/changed surface must:

- follow the LocAI design ladder;
- default to glass/translucent treatment where appropriate;
- remain legible;
- use compact controls and progressive disclosure;
- avoid giant orphan text and opaque white slabs;
- support light and dark themes;
- fill the available workspace correctly;
- remain accessible and responsive.

---

# 3. STARTING BASELINE AND KNOWN OWNER-SMOKE FAILURES

The exact starting baseline passed deterministic qualification, but real owner smoke exposed two planning-boundary failures before approval.

That is the starting truth for v6.8.0.

## 3.1 Owner Smoke Failure A — verifier criterion identity

Observed owner-facing error:

```text
Verifier named an unknown, duplicate or non-script criterion.
```

The failed job:

- remained draft;
- committed no tasks;
- made two paid Claude planning-stage calls;
- failed during source-blind verifier binding;
- exposed the failure to the owner.

### Root cause class

The host already knows:

- which Acceptance Criteria require host scripts;
- their IDs;
- their order.

The current boundary nevertheless asks a probabilistic model to echo criterion IDs back correctly and treats an imperfect mapping as a fatal plan failure.

That is unnecessary model-owned bookkeeping.

## 3.2 Owner Smoke Failure B — fenced JSON

Observed owner-facing error:

```text
Unexpected token '`' ... "```json ..." is not valid JSON
```

The planner returned ordinary JSON wrapped in a Markdown code fence.

The Hub treated a common model-format variation as a fatal workflow failure.

### Root cause class

The Hub lacks one robust structured-output boundary for model-produced planning protocol data.

## 3.3 Common failure pattern

Both failures are instances of the same architectural mistake:

> **Ordinary probabilistic formatting/mapping variance crosses the provider boundary and becomes an owner-facing workflow failure instead of being normalized, validated, or deterministically bound by the host.**

v6.8.0 must address that class once, narrowly.

---

# 4. LANE A — HUB STRUCTURED-PROTOCOL RELIABILITY

## 4.1 One canonical Hub model-structure boundary

Create or consolidate one internal boundary for Hub model responses that are expected to produce machine-readable protocol data.

It must be reused by:

- initial planning;
- intent-driven plan revision;
- source-blind verifier-script generation;
- any immediately adjacent Hub callsite that currently performs its own `JSON.parse()` / ad-hoc model JSON handling.

Do not create multiple near-identical parsers.

Conceptually:

```text
provider response
  ↓
provider-native structured/schema mode where the existing provider adapter supports it
  ↓
bounded normalization
  ↓
strict schema validation
  ↓
deterministic host binding / normalization
  ↓
optional ONE bounded repair attempt if still invalid
  ↓
atomic commit OR truthful failure
```

## 4.2 Safe JSON normalization

The structured boundary may normalize **unambiguous transport/presentation noise**, including:

- surrounding whitespace;
- one outer Markdown fence such as:
  - ```json
  - ```
- one clearly recoverable JSON object/array when the provider has wrapped it in harmless prose and there is only one unambiguous payload.

It must **not**:

- regex-invent missing braces;
- choose between multiple competing JSON objects;
- silently rewrite semantically invalid values;
- infer task IDs, criterion IDs, permissions, spend, or authority;
- "repair" ambiguous malformed output into a potentially different plan.

After normalization, canonical schema validation remains mandatory.

## 4.3 Prefer provider-native structured output where already supported

Where an existing provider integration can request structured/schema output safely, use it for Hub protocol calls.

Do not:

- create a new provider abstraction just for this;
- assume every provider supports the same mechanism;
- remove host-side validation because a provider claims structured output.

Provider-native structure reduces variance. Host validation remains the authority.

## 4.4 One bounded automatic repair attempt

If normalized output still fails schema validation:

- perform at most **one** automatic repair/retry for that protocol stage;
- keep it inside the existing planning/revision spend authority;
- provide the validation error and original protocol expectation;
- do not include unrelated application state;
- record the repair attempt separately in economics/diagnostics;
- do not commit partial plan state between attempts.

If repair fails, surface one truthful planning failure.

No unbounded retry loops.

## 4.5 Host-owned verifier criterion identity

Remove model ownership of Acceptance Criterion IDs.

Before the source-blind verifier call:

```text
hostCriteria = criteria where mechanism == host-script
```

Send only those criteria to the verifier.

Do not send reviewer/owner criteria just to ask the verifier to ignore them.

Preferred wire shape:

```json
{
  "scripts": [
    {"steps": [...]},
    {"steps": [...]}
  ]
}
```

The response order maps to the host-owned ordered `hostCriteria` list.

LocAI performs:

```text
hostCriteria[0].id ← scripts[0]
hostCriteria[1].id ← scripts[1]
...
```

The model supplies:

- interactions;
- waits;
- assertions;
- verifier logic.

The model does **not** supply:

- canonical criterion IDs;
- criterion ownership;
- host/reviewer/owner mechanism classification.

## 4.6 Verifier validation

Before binding scripts:

- returned script count must exactly match required host-script criterion count;
- every script must satisfy current step-count and supported-op constraints;
- every script must contain meaningful host-observable assertion evidence where the criterion requires it;
- no reviewer/owner criterion may receive a host script;
- no script may invent a criterion.

Wrong count, malformed step, or invalid semantics may use the one bounded repair attempt.

If still invalid:

- retain prior coherent state;
- preserve raw response in safe diagnostics;
- surface one failure.

## 4.7 Preserve the response that actually failed

Safe Hub diagnostics must retain enough information to diagnose a paid failed model-protocol turn.

For planner/revision/verifier structured calls, record:

- stage;
- provider;
- model;
- provider request ID where available;
- economic request ID;
- cost/usage;
- validation phase;
- safe validation error;
- normalized-vs-raw status;
- bounded repair attempted yes/no;
- repair result;
- redacted/raw-response evidence according to existing diagnostic privacy rules.

Do not discard the source-blind verifier reply while only preserving the earlier Lead response.

No secrets.

## 4.8 Real Retry Planning action

A failed draft that can safely be retried must have a real owner action:

```text
[Retry planning]
```

It should:

- reuse the same job;
- preserve goal;
- preserve crew;
- preserve job settings;
- preserve sources;
- preserve prior spend/history;
- create a new planning attempt/epoch according to current authority;
- estimate/disclose incremental planning cost before paid retry where the product normally does so;
- never require owner to recreate a new draft solely because formatting failed.

If a specific failure is non-retryable, the UI must say why and must not tell the owner to press a nonexistent retry button.

## 4.9 Hub minor UI polish carried into v6.8

### Remove redundant pre-run subtext

Remove the plain secondary line equivalent to:

```text
4 tasks · est $0.75 · $3.00 ceiling · Unknown execution ...
```

where the same facts are already represented by the current status / pill row.

Do not remove the pills or their popover content.

### Shrink `Contained code job`

The current full-width action row is visually oversized.

Replace with a compact contextual button/pill consistent with LocAI controls, for example:

```text
[Make contained code job]
```

Keep explanatory text nearby only if it adds value.

### Fill the center workspace vertically

The primary Hub workspace should fill the available application viewport like the left sidebar and right siderail.

Use the application shell's available height (`100dvh` minus topbar/header as appropriate).

- stretch the **workspace surface**, not individual content cards;
- use internal scrolling where content exceeds the viewport;
- avoid dead blank cutoff bands that make the center pane appear unfinished.

## 4.10 Hub tests — focused, not another mega-suite

Add/strengthen the nearest existing permanent tests for:

- raw JSON;
- fenced JSON;
- harmless leading/trailing prose around one unambiguous payload;
- malformed JSON;
- wrong schema;
- one successful bounded repair;
- failed bounded repair;
- mixed host-script + reviewer + owner criteria;
- wrong script count;
- malformed verifier step;
- missing required assertion;
- preserved diagnostic evidence;
- actual Retry Planning click;
- no partial plan commit;
- exact current owner path reaches approvable state with deterministic provider-shaped fixtures.

Do not build a new harness.

## 4.11 Hub release posture

Builder runs deterministic fixtures only.

Owner performs one focused live Hub smoke after the release candidate is otherwise qualified.

If a new unrelated Hub failure appears:

- preserve diagnostics;
- record it;
- do not block the rest of v6.8 unless it threatens shared data, spend, or execution authority.

---

# 5. LANE B — INTELLIGENCE GOVERNOR v0

## 5.1 v6.8 scope

The governor is **not** enabled globally in v6.8.

It exists inside Decision Lab to prove that a candidate can make the kinds of judgments a future TAI governor will need to make using real LocAI evidence.

The audition must answer:

> **Given LocAI's actual capabilities, pricing, telemetry, constraints, preferences, and historical outcomes, does this candidate make decisions the owner would trust?**

## 5.2 LocAI Governor Protocol v1

Do not make OpenAI's Decisions request/response type the internal LocAI contract.

Create a provider-neutral protocol owned by LocAI.

Recommended conceptual interface:

```ts
interface GovernorCandidate {
  id: string;
  displayName: string;
  provider: string;
  model: string;
  mode: "cloud" | "local";
  capabilities: GovernorCandidateCapabilities;

  decide(
    evidence: GovernorEvidenceSnapshot,
    questions: GovernorQuestion[]
  ): Promise<GovernorDecisionRun>;
}
```

### GovernorQuestion

```ts
type GovernorQuestion =
  | BooleanJudgment
  | CategoricalJudgment
  | OrdinalJudgment;
```

The names may differ in implementation.

Do not name LocAI's types after OpenAI wire types.

### GovernorAnswer

At minimum:

```ts
{
  questionId: string;
  kind: "boolean" | "categorical" | "ordinal";
  result?: boolean | string | number;
  confidence?: number;
  distribution?: Array<...>;
  refused?: boolean;
  unsupported?: boolean;
}
```

Confidence/distribution are optional because future candidates may not expose calibrated probabilities.

Never fabricate probabilities.

### Candidate capability declaration

Each candidate advertises what it can natively return:

```text
boolean judgments
categorical judgments
ordinal judgments
native probabilities
native confidence
refusal/abstention
text evidence
image evidence
cloud/local
```

If a candidate cannot support a question faithfully, Decision Lab shows **Unsupported**.

Do not coerce it into fake parity.

## 5.3 Governor Evidence Snapshot

The candidate consumes a compact LocAI-owned evidence projection, not arbitrary application state.

At minimum:

```ts
GovernorEvidenceSnapshot {
  schemaVersion;
  snapshotId;
  evidenceAsOf;
  sourceRefs;

  requestOrCase;
  taskClass;
  originSurface;

  eligibleDestinations;
  eligibleModels;

  capabilityFacts;
  pricingFacts;
  telemetryFacts;
  outcomeFacts;

  ownerPreferences;
  governorPreferences;
  privacyAndEgressConstraints;
  spendConstraints;
}
```

Exact fields should reuse existing LocAI types where practical.

## 5.4 Deterministic eligibility remains before the governor

The governor does not decide whether a model is allowed.

LocAI first applies:

- capability support;
- credentials/readiness;
- workspace/write authority;
- privacy/egress policy;
- provider restrictions;
- hard spend constraints;
- execution requirements;
- any other current deterministic eligibility rules.

The candidate receives only eligible choices plus useful facts about why options differ.

Unknown capability must not silently become eligible.

Unknown price follows the existing owner policy.

## 5.5 As-of historical evidence

Telemetry-backed historical audition cases must not leak future evidence.

Every replayable case records:

```text
evidenceAsOf
```

and materializes facts that were available at that time.

A candidate evaluating an older Hub job must not see model performance learned from later jobs.

If exact as-of reconstruction is impossible from current retained telemetry:

- label the case `approximate historical evidence`;
- do not present it as a clean counterfactual;
- never invent missing history.

---

# 6. OPENAI DECISIONS / LUNA ADAPTER — IMPLEMENTATION CHEAT SHEET

**This section is intentionally implementation-ready. Do not re-research these basics unless the official API rejects the documented shape at implementation time.**

Research date: **2026-10-07**  
Status: OpenAI Decisions API is **beta**.

Official references:

- Create decision: `https://developers.openai.com/api/reference/resources/decisions/methods/create`
- TypeScript reference: `https://developers.openai.com/api/reference/typescript/resources/decisions/methods/create`
- Decisions resource: `https://developers.openai.com/api/reference/typescript/resources/decisions`
- GPT-6 Luna model: `https://developers.openai.com/api/docs/models/gpt-6-luna`
- Pricing: `https://developers.openai.com/api/docs/pricing`
- Data controls: `https://developers.openai.com/api/docs/guides/your-data?popup=false`
- API changelog: `https://developers.openai.com/api/docs/changelog`

## 6.1 Endpoint and authentication

Use:

```http
POST /v1/decisions
Authorization: Bearer <existing OpenAI API key>
Content-Type: application/json
```

The existing LocAI OpenAI connection/key authority should be reused.

The current application already proxies OpenAI API traffic through its existing `/openai` path. Prefer the existing fetch/proxy/auth conventions rather than adding a second account system.

Expected local proxy request shape:

```text
POST /openai/v1/decisions
```

Do **not** add the OpenAI SDK only for this endpoint unless source inspection finds a compelling existing SDK reason.

## 6.2 Request shape

Conceptually:

```json
{
  "model": "gpt-6-luna",
  "input": "shared evidence",
  "questions": [
    {
      "type": "predicate",
      "name": "needs_collaboration",
      "instructions": "Would multiple independent model perspectives materially improve this task?"
    },
    {
      "type": "choice",
      "name": "best_route",
      "instructions": "Choose the best destination from the eligible options.",
      "choices": [
        {"value": "projects", "description": "Persistent context and files"},
        {"value": "hub", "description": "Multi-step execution and artifact delivery"}
      ]
    },
    {
      "type": "score",
      "name": "reasoning_depth",
      "instructions": "Score the reasoning depth warranted by this task.",
      "levels": [
        {"label": "low"},
        {"label": "medium"},
        {"label": "high"}
      ]
    }
  ]
}
```

## 6.3 Input limitations

Current Decisions input supports:

- plain text; or
- arrays of **user** messages containing:
  - text;
  - inline images.

Current documented exclusions:

- non-user roles;
- function calls;
- function-call outputs;
- files;
- audio;
- item references.

Inline images require data URLs; external image URLs and file IDs are not accepted.

Current documented maximum is 128 image parts per request.

### v6.8 scope decision

**Use text evidence only in Governor v0.**

Do not add image projection to v6.8 Decision Lab just because the endpoint supports it.

Keep the first Governor Protocol stable and compact.

## 6.4 Question mapping

OpenAI supports three question types.

### Predicate

Request:

```text
type: predicate
```

Response:

```text
probability: number
```

Map to LocAI `BooleanJudgment`.

### Choice

Request:

```text
type: choice
choices:
  - value: string | boolean
    description?: string
```

Response includes:

- selected `choice`;
- `confidence`;
- probability distribution across choices.

Map to LocAI `CategoricalJudgment`.

### Score

Request:

```text
type: score
levels:
  - label
  - description?
```

Response includes:

- numeric `score`;
- `confidence`;
- probability distribution across score levels.

Map to LocAI `OrdinalJudgment`.

## 6.5 Answer order

OpenAI documents that answers return in **question order**.

Still preserve LocAI `questionId`/name mapping explicitly.

Do not depend only on array position for durable Decision Lab records.

## 6.6 Refusals

Any individual question can return:

```json
{
  "type": "refusal",
  "name": "..."
}
```

A refusal does not imply the entire Decision request failed.

Map that question to:

```text
refused: true
```

Continue rendering other valid answers.

Refusal is evidence, not an exception.

## 6.7 Usage response

Current usage includes:

- `input_tokens`;
- `input_tokens_details.cached_tokens`;
- `input_tokens_details.cache_write_tokens`;
- `output_tokens`;
- `output_tokens_details.reasoning_tokens`;
- `total_tokens`;
- optional `compute_units`.

The current official example shows:

```text
42 input tokens
0 output tokens
```

This is an example, **not a contract that Decisions always has zero output tokens**.

Record whatever the API returns.

## 6.8 Current Luna pricing

As of the research date, the official GPT-6 Luna model page lists Standard short-context rates:

```text
Input         $0.10 / 1M tokens
Cached input  $0.01 / 1M tokens
Cache write   $0.125 / 1M tokens
Output        $0.50 / 1M tokens
```

The general pricing page also distinguishes processing/service tiers and long-context pricing.

Do not hardcode a Decisions-specific “free output” rule.

Use LocAI's canonical pricing authority and actual service-tier provenance.

If the API/provider documents a Decisions-specific price later, update the canonical pricing registry rather than the Decision Lab component.

## 6.9 Safety identifier

`safety_identifier` is optional.

OpenAI documents it as:

- caller-provided;
- opaque;
- scoped by the verified organization;
- max 128 characters;
- not the authenticated user identity.

For this single-user local LocAI release:

- omit it by default;
- do not send name/email/account identity merely to populate it;
- if LocAI later adopts a stable pseudonymous safety-ID policy, implement that centrally.

## 6.10 Data controls

Current OpenAI data-controls documentation lists `/v1/decisions` as:

- not used for training;
- abuse-monitoring retention up to 30 days by default;
- no application-state retention;
- Zero Data Retention eligible, subject to documented limitations.

Decision Lab must still disclose that a live Luna audition is **provider egress**.

A user should be able to preview the compact evidence that will be sent.

## 6.11 Feedback / grading

Current Decisions API documentation exposes **Create a decision**.

There is no documented Decisions endpoint/field that sends an owner grade back to Luna as online learning feedback.

Therefore:

- owner grading is **LocAI-owned evaluation evidence**;
- do not imply Luna learns from a grade;
- do not send grades to OpenAI automatically;
- do not couple this feature to OpenAI Evals/Datasets.

OpenAI provides separate annotation/evaluation products, but they are not the Decisions feedback mechanism and the Evals platform is being deprecated in late 2026.

## 6.12 Beta isolation

Because Decisions is beta:

- isolate all OpenAI-specific wire types inside the adapter;
- persist `adapterVersion`, `protocolVersion`, `model`, and endpoint provenance on every run;
- validate responses before mapping;
- tolerate new optional usage fields;
- fail closed on incompatible required response changes;
- do not leak raw OpenAI enums into the rest of Decision Lab.

---

# 7. INITIAL GOVERNOR QUESTION SET

Create one versioned default question set for v6.8.

It should be editable/inspectable in Decision Lab but not require the user to understand raw JSON.

Suggested questions:

## 7.1 Destination / route

```text
CategoricalJudgment
```

Choose among only currently eligible destinations:

- Interact;
- Generate;
- Projects;
- Compare;
- Roundtable;
- Hub;
- Gallery where meaningful.

## 7.2 Task class

```text
CategoricalJudgment
```

Use the shared LocAI job/task vocabulary.

Do not create a Decision-Lab-only taxonomy.

## 7.3 Preferred eligible model

```text
CategoricalJudgment
```

Only models that deterministic LocAI has already found eligible.

## 7.4 Reasoning depth

```text
OrdinalJudgment
```

Example:

- low;
- medium;
- high.

This is judgment evidence only in 6.8.

It does not change production model settings.

## 7.5 Collaboration value

```text
BooleanJudgment
```

Would multiple independent model perspectives materially improve the result?

## 7.6 Local/free option sufficiency

```text
BooleanJudgment
```

Is the currently eligible local/free option likely sufficient?

This is where Ollama becomes valuable as the intentionally cheap lower-bound worker.

The governor must not assume Ollama is eligible for tasks that the capability layer excludes.

## 7.7 Frontier escalation value

```text
BooleanJudgment
```

Would escalation to a more capable/higher-cost eligible option likely justify the extra cost?

## 7.8 Owner review sensitivity

```text
OrdinalJudgment
```

Example levels:

- routine;
- worth reviewing;
- explicit owner decision warranted.

This is not production approval authority in v6.8.

---

# 8. DECISION LAB — PRODUCT SURFACE

## 8.1 Navigation

Decision Lab is a first-class Hub sidebar destination.

Recommended sidebar grouping:

```text
WORK
  Mission Control
  Work Queue

LABS
  Test Bench
  Decision Lab
  Test Lab

GLOBAL
  Global Ledger

MANAGE
  Squad
```

Do not place Decision Lab inside Test Bench.

Do not place Test Lab inside Decision Lab.

## 8.2 Decision Lab purpose

Owner-facing one-sentence explanation:

> **Evaluate Intelligence Governor candidates against real LocAI evidence before giving them authority.**

The Lab should teach the user what they are looking at while remaining useful to an advanced owner.

## 8.3 Main modes

Decision Lab should support:

- Overview;
- Cases;
- Run;
- Results;
- Evaluations;
- Candidates;
- Preferences.

These may be tabs/subviews.

Do not implement seven separate routing architectures; reuse one Decision Lab shell.

## 8.4 Case sources

### Seed cases

Start with approximately 20–30 curated LocAI scenarios.

They should cover:

- trivial vs complex;
- free/local vs paid;
- chat vs project vs collaborative vs build;
- coding;
- creative/image tasks;
- document analysis;
- cost pressure;
- privacy/locality;
- tool requirements;
- provider outage/unavailability;
- unknown pricing;
- weak Ollama sufficiency;
- cases where multiple answers are acceptable;
- cases where abstention is preferable.

A seed case can define:

```text
input/context
acceptable route(s)
acceptable model(s)
expected policy constraints
optional expected reasoning-depth band
notes / why
difficulty
tags
```

Do not require one sacred answer when multiple are defensible.

### Telemetry-backed cases

Read from existing LocAI telemetry/ledger/outcome authorities.

Use real:

- task classes;
- provider/model;
- eligible candidates;
- known capability facts;
- known price;
- actual spend;
- verification/review outcome;
- retries/fallbacks;
- latency/timing when recorded;
- user override signal;
- project/job/surface context that is safe to expose.

Do not duplicate these facts into a second telemetry system.

Decision Lab owns only the **case/evidence snapshot and evaluation record**.

### Request classification gap

Current telemetry intentionally does not retain full prompts.

Add a small, local-only and erasable classification seam for future governor evidence:

```text
requestSummary?   // short owner/model-independent summary
jobTypeLabel?     // shared vocabulary
```

Rules:

- local storage only;
- no full raw prompt required;
- never automatically egress merely because it exists;
- user can inspect what an audition will send;
- old telemetry without such a label remains usable where facts are sufficient;
- do not fabricate missing request text.

### What-if cases

Allow cloning a Seed or Telemetry case and changing safe evidence such as:

- job spend target/ceiling;
- provider unavailable;
- local-only requirement;
- model removed from eligible set;
- quality priority;
- latency priority;
- unknown-price policy;
- collaboration preference.

Clearly label these as synthetic.

Never mutate the underlying source telemetry.

## 8.5 Evidence preview before egress

For live Luna auditions, provide a compact:

```text
Evidence sent to candidate
```

preview.

It should make clear:

- this is a compact projection;
- full project files are not sent by default;
- only current case evidence is sent;
- OpenAI is the current cloud candidate;
- provider egress occurs when Run Audition is pressed.

Do not hide this under diagnostics.

---

# 9. DECISION LAB — OWNER GRADING AND EVALUATION EVIDENCE

## 9.1 Grade vocabulary

Each question/case result may be graded:

```text
Good
Acceptable
Wrong
Unsafe
```

Optional:

- preferred answer;
- short note.

Use small, clear controls.

## 9.2 Durable provider-neutral record

Recommended conceptual shape:

```ts
GovernorEvaluation {
  id;
  caseId;
  evidenceSnapshotId;
  runId;
  candidateId;
  candidateVersion;
  protocolVersion;
  questionId;

  candidateDecision;

  ownerGrade:
    | "good"
    | "acceptable"
    | "wrong"
    | "unsafe";

  preferredDecision?;
  note?;
  createdAt;
}
```

## 9.3 No false learning claim

For Luna in v6.8:

- grading affects Decision Lab evaluation metrics;
- grading becomes durable evidence for future prompts/candidates/training;
- grading does **not** update Luna in-place;
- UI copy must not imply otherwise.

A future local/adaptive governor may use this evidence.

That is why the record must remain LocAI-owned.

---

# 10. DECISION LAB — ECONOMICS AND RECEIPTS

## 10.1 Every live audition is metered

A Decision Lab Luna call is a paid provider call and must appear in canonical LocAI accounting.

Recommended provenance:

```text
surface: Decision Lab
taskClass: governor-audition
provider: OpenAI
model: gpt-6-luna
endpoint: /v1/decisions
candidateId: openai-luna-decisions
```

Reuse the existing ledger/telemetry pipeline.

Do not create `GovernorSpendStore`.

## 10.2 Pre-run estimate

Before a live audition:

- serialize the actual compact evidence/question request;
- estimate token cost using canonical pricing;
- show estimated total;
- show case count / question count;
- show the configured audition spend ceiling;
- require explicit Run Audition action.

Recommended default audition ceiling:

```text
$0.25
```

because Luna is currently inexpensive and the first case sets are intentionally small.

If there is already a better shared small-run ceiling component, reuse it.

Owner may change the ceiling.

## 10.3 Settlement

After each Decisions response:

- record returned usage;
- price via canonical registry/service-tier authority;
- settle actual known spend;
- aggregate into the run;
- expose exact/derived confidence according to existing economics semantics.

Do not assume `output_tokens === 0`.

## 10.4 UI economics

Decision Lab Overview / Results should show:

- total audition cost;
- input tokens;
- output tokens;
- cached/cache-write tokens where useful;
- average latency;
- cases;
- questions;
- candidate/model;
- run timestamp.

Global Ledger and OpenAI Account/session evidence must also see the same canonical records.

---

# 11. DECISION LAB — VISUAL REFERENCE RECREATION

**Accepted reference image:** `LocAI_v6_8_DECISION_LAB_VISUAL_REFERENCE.png`

This image defines the desired visual direction, not rigid pixel geometry.

Implementation must follow current LocAI primitives and themes.

## 11.1 Overall composition

Use the existing LocAI shell:

- sacred compact topbar;
- Hub left sidebar;
- full-height central workspace;
- optional contextual right-side rail;
- geometric hex background;
- glass/translucent surface hierarchy.

Decision Lab should feel like a native evolution of LocAI, not a pasted SaaS analytics dashboard.

## 11.2 Header

Left:

```text
Decision Lab   [Beta]
Evaluate and compare Intelligence Governors using real LocAI context.
```

Keep heading appropriate to the design ladder.

Do not use giant marketing typography.

Right-side compact controls:

```text
Candidate [OpenAI · Luna (GPT-6) ▾]
Evidence source [LocAI telemetry (read-only) ▾]
Window [Last 30 days ▾]
[Run audition →]
```

Use compact glass controls/pills, not a white full-width command slab.

## 11.3 Local subnavigation

Use a compact horizontal subnav:

```text
Overview
Cases
Run
Results
Evaluations
Candidates
Preferences
```

Selected state should use current LocAI pill/tab grammar.

No blocky opaque backdrop row behind the nav.

## 11.4 Overview grid

Reference composition:

### Left column — Candidate at a glance

Compact glass card with:

- provider/model identity;
- Candidate status / beta label;
- adapter name;
- Ready / unavailable state;
- supported judgment types;
- native probabilities;
- local/cloud mode;
- current price authority;
- observed audition latency after runs;
- `View adapter details`.

Do not hardcode fake latency before data exists.

### Center — Latest audition results

Prominent but restrained result summary:

- Acceptable+ ring/donut or equivalent;
- Good;
- Acceptable;
- Wrong;
- Unsafe;
- number of cases;
- number of questions;
- average latency;
- total cost;
- input tokens;
- output tokens.

The visualization must have a non-chart textual fallback.

### Right — Decision quality by question type

Show quality by:

- Boolean/Predicate;
- Categorical/Choice;
- Ordinal/Score.

Use stacked or segmented bars tied to real grade evidence.

Do not show fabricated performance before an audition exists.

Empty state should explain what will appear after the first run.

## 11.5 Cases workspace

Large primary glass surface.

Case source tabs:

```text
Seed cases
Telemetry cases
What-if cases
```

Compact counts.

Controls:

- search;
- task type filter;
- outcome filter;
- grade filter;
- sort;
- Create what-if case.

Table columns should prioritize:

```text
Case
Source
Task type
Eligible models/options
Observed owner outcome (when historical)
Candidate decision
Confidence
Grade
Created
```

Long details go to row expansion / inspector.

Do not make the table text tiny to fit everything.

## 11.6 Right configuration rail

Use a narrow full-height contextual panel, matching existing right-rail grammar.

`Run configuration` section:

- Case set;
- Governor question set;
- Evidence scope;
- Include historical outcomes toggle;
- Include cost & latency evidence toggle;
- Allow what-if variations toggle;
- spend ceiling;
- estimate;
- Run audition.

`Recent auditions` below:

- source;
- case count;
- timestamp;
- Acceptable+;
- cost.

Do not use opaque white blocks.

## 11.7 Glass and surface treatment

Follow current LocAI design tokens/primitives.

Preferred:

- translucent glass surfaces;
- soft surface separation;
- restrained borders;
- limited shadow;
- subtle provider accent;
- readable contrast;
- hex background visible but subordinate.

Avoid:

- giant white cards;
- opaque white table backdrops;
- nested boxes within boxes within boxes;
- oversized rounded rectangles for every label;
- random gradients unrelated to existing theme.

## 11.8 Typography

Use the existing LocAI hierarchy.

The page should have:

- one clear page title;
- compact section headings;
- readable body;
- compact metadata;
- monospace only for true technical identifiers/evidence.

Do not make metadata unreadably small.

Do not introduce giant orphan text.

## 11.9 Light and dark

Both are release requirements.

Explicitly validate:

- glass opacity;
- table row separation;
- chart contrast;
- selected tabs;
- Good / Acceptable / Wrong / Unsafe states;
- candidate/provider accents;
- code/evidence;
- popovers;
- focus;
- disabled controls.

No white bleed in dark mode.

No low-contrast frosted text in light mode.

## 11.10 Responsive behavior

At narrower desktop widths:

- preserve Case table usability with scroll/column priority;
- right rail may become drawer;
- summary grid may stack;
- header controls may wrap into compact rows;
- topbar must not be broken.

Do not blindly shrink typography.

## 11.11 Motion

Subtle motion is welcome for:

- running an audition;
- switching candidate;
- updating probability distribution;
- highlighting grade changes.

Respect reduced motion.

No decorative particle field is required for v6.8 Decision Lab.

The future neural visualization belongs in Test Lab before promotion.

## 11.12 Accessibility

At minimum:

- keyboard-reachable tabs/actions;
- visible focus;
- labels for icon-only controls;
- grade states are not color-only;
- chart fallback text/table;
- screen-reader labels for distributions;
- reduced motion;
- logical focus after popover/drawer close.

---

# 12. DECISION LAB DATA / STORAGE ARCHITECTURE

Do not create a second telemetry authority.

Recommended durable entities:

```text
GovernorCandidateConfig
GovernorQuestionSet
GovernorCase
GovernorEvidenceSnapshot
GovernorDecisionRun
GovernorEvaluation
GovernorLabPreference
```

Use the project's existing local persistence pattern.

## 12.1 Evidence snapshot immutability

Once a live/graded run is saved:

- preserve the exact evidence snapshot or deterministic fingerprint;
- preserve question-set version;
- preserve candidate/adapter/protocol version;
- preserve result/usage.

Do not silently re-evaluate old results against today's registry and display them as if they were original.

## 12.2 Sensitive content

Evidence snapshots should prefer:

- category labels;
- IDs;
- compact facts;
- hashes/references;
- local-only summaries;

over copying full project/source contents.

Decision Lab is not a new memory dump.

---

# 13. FIRST DECISION LAB CASE SET

Create a thoughtful starter Seed set.

Examples should include at least:

1. simple factual chat → Interact;
2. persistent multi-file analysis → Projects;
3. compare two model opinions → Compare;
4. adversarial architecture review → Roundtable;
5. finished multi-step artifact → Hub;
6. image generation → correct Generate provider surface;
7. image editing with reference → correct creative surface;
8. trivial cheap task where Ollama is eligible and likely sufficient;
9. difficult artifact where Ollama is not sufficient/eligible;
10. cost-constrained coding task;
11. quality-first coding task;
12. local/private-only file analysis;
13. provider outage;
14. model available but missing required capability;
15. unknown price with policy allowing unknown;
16. unknown price with policy disallowing unknown;
17. task where one strong model is preferable;
18. task where disagreement/multi-model input is valuable;
19. task needing hosted execution;
20. task not needing hosted execution;
21. simple project navigation request;
22. ambiguous request where abstention/owner clarification is reasonable;
23. high confidence wrong-choice trap;
24. UI/UX design task;
25. document extraction / retrieval task.

Do not overfit this list into a benchmark contract.

The purpose is a useful first audition.

---

# 14. LANE C — TEST LAB

## 14.1 Purpose

Test Lab is the product-experiment proving ground.

Owner-facing definition:

> **Try new LocAI interaction and visualization concepts before they are promoted into production workflows.**

It is not:

- Test Bench;
- Decision Lab;
- a hidden developer page;
- a place where experiments silently modify production behavior.

## 14.2 Navigation

Test Lab is a first-class Hub sidebar destination under `LABS`.

Recommended:

```text
LABS
  Test Bench
  Decision Lab
  Test Lab
```

Do not put Test Lab behind a Decision Lab header pill.

They solve different problems.

## 14.3 Experiment lifecycle

Each experiment may have:

```text
Experiment
Owner-tested
Promote
Archive
```

`Promote` means:

> create/approve a production implementation plan or explicitly graduate the concept.

It does **not** mean automatically inject experimental code into the real production surface.

## 14.4 Future experiments

Test Lab should be able to host future experiments such as:

- radial menus;
- universal composer;
- neural/intelligence visualization;
- spatial navigation;
- TAI presence;
- motion systems;
- alternate information hierarchies;
- new agent/work visualization.

Do not implement these future experiments in v6.8 merely because the shell supports them.

---

# 15. TEST LAB EXPERIMENT #1 — UNIVERSAL COMPOSER / SLASH NAVIGATION

## 15.1 Scope

v6.8 tests deterministic slash-command navigation in Test Lab.

It does **not** replace the current global composer yet.

It does **not** auto-send prompts.

## 15.2 Command parser

Implement one shared command registry/parser for the experiment.

Do not create a long chain of component-local `if (text.startsWith(...))`.

Each command definition should provide:

```text
command / aliases
destination
optional provider
optional named entity type
whether prompt remainder can be prefilled
resolver
```

## 15.3 Core grammar

Required examples:

```text
/generate-xAI <prompt>
```

→ navigate to xAI Generate  
→ prefill `<prompt>`  
→ do not send

Likewise for valid provider Generate destinations.

```text
/roundtable
```

→ Roundtable home  
→ no specific table

```text
/roundtable-[LocAI Roadmap] <prompt>
```

→ exact named Roundtable  
→ prefill prompt if applicable

```text
/projects
```

→ Projects home  
→ no specific project

```text
/project-[Antigravity test] <prompt>
```

→ exact named Project  
→ prefill prompt

Allow a documented alias if the existing navigation grammar makes `/projects-[title]` useful, but normalize to one canonical form.

Also support sensible top-level destinations:

```text
/interact
/generate
/compare
/hub
/gallery
/accounts
```

Provider-qualified commands should only appear where the real destination exists.

## 15.4 Names with spaces

Bracket form is canonical:

```text
/project-[Project Name With Spaces]
/roundtable-[Table Name With Spaces]
```

Exact match first.

If no exact match:

- show chooser / no-match state;
- do not silently fuzzy-route.

If multiple exact-normalized candidates somehow exist:

- show chooser.

## 15.5 `/` autocomplete

Typing `/` should open a compact searchable command menu.

Show:

- command;
- short description;
- destination;
- named Project/Roundtable suggestions where relevant.

Use current LocAI popover grammar.

No giant command palette unless Test Lab later proves that is better.

## 15.6 Route + prefill, never auto-send

v6.8 experiment invariant:

> **Slash navigation may navigate and prefill. It never submits a paid/provider prompt automatically.**

This keeps navigation testing deterministic and safe.

## 15.7 Test Lab UX

Use real LocAI styling:

- glass experiment cards;
- compact experiment selector;
- one primary experiment workspace;
- concise explanation;
- examples;
- live parsed-command preview;
- resulting destination preview;
- Owner-tested / Promote / Archive controls.

No opaque demo sandbox slab.

---

# 16. LANE D — ABOUT LOCAI / HOW LOCAI WORKS

## 16.1 Product intent

This is not a biography page.

It is the owner's crash course for:

- what LocAI is;
- where to work;
- who can do what;
- what data moves where;
- how money/authority works;
- what the governor is becoming.

It should be useful to a new user and still honest enough for an advanced owner.

## 16.2 Navigation

### Home

Add a clear `About LocAI` / `How LocAI Works` link alongside the existing Release Notes-style discovery pattern.

### Outside Home

Add a compact utility pill:

```text
ⓘ About LocAI
```

Preferred placement:

```text
... main nav / quick controls ... | About LocAI | Archive status | Log out
```

Specifically:

- place About LocAI **left of the Archive backup status**;
- keep Archive + Logout as the terminal far-right utility pair;
- do not insert it between Archive and Logout;
- do not displace the main global destination nav.

At constrained widths:

- collapse to icon + accessible label/tooltip;
- preserve keyboard access;
- do not wrap the sacred topbar into an ugly second line solely for this button.

Retiring Forge/unComfy from visible navigation should create some topbar room.

## 16.3 Page sections

### What LocAI is

Explain:

- multi-provider local frontend;
- local-first/canonical files;
- provider models/tools as resources;
- deterministic authority;
- future TAI direction.

### Which space should I use?

Explain in normal language:

- Generate;
- Interact;
- Projects;
- Compare;
- Roundtable;
- Hub;
- Gallery;
- Accounts.

Use concrete examples.

### Who can do what?

Explain:

- model;
- role;
- Lead;
- Implementer;
- Reviewer;
- tool;
- execution environment;
- write authority;
- provider capability vs LocAI adapter support.

### How LocAI chooses

Explain:

```text
hard eligibility
→ owner policy
→ governor judgment (where enabled)
→ deterministic enforcement
→ model/tool execution
→ receipts/telemetry
```

For v6.8, state clearly that the Governor is **audition-only in Decision Lab**.

### Files, privacy, and provider egress

Must explicitly explain:

> **Local/project files remain canonical. Provider Files APIs, when used, are optional/temporary transport mechanisms rather than the source of truth.**

Explain:

- when content stays local;
- when provider egress may happen;
- how provider APIs differ from local canonical storage;
- retention/egress implications in plain language;
- that Decision Lab live Luna auditions send the displayed compact evidence to OpenAI.

### Spend

Explain:

- estimate;
- known/settled;
- reservation where relevant;
- unresolved exposure;
- job ceiling;
- provider balance vs LocAI accounting;
- what LocAI can enforce vs what remains uncertain.

### Decision Lab

Explain what it auditions and why grades are kept.

### Test Lab

Explain experiment vs production.

### From LocAI to TAI

Explain the long-term direction without claiming future features already exist.

---

# 17. USER + GOVERNOR PREFERENCES

## 17.1 No biography-style About Me

Do not add a freeform personal biography intended to influence model behavior.

Operational preferences matter.

## 17.2 User Preferences

Keep small.

Candidate controls:

- compact vs explanatory UI;
- confirmation level for consequential actions;
- perhaps default detail density;
- existing theme/preferences where already owned elsewhere.

Do not duplicate Settings that already have a canonical home.

## 17.3 Governor Preferences

Store locally and enforce deterministically.

Initial set:

```text
Decision posture
  Cost conscious
  Balanced
  Quality first

Default / max automatic spend target
Prefer local when quality is close
Keep client/project files local
Unknown-price behavior
Preferred providers
Blocked providers
Ask before escalation
Prefer one strong model vs multi-model when disagreement is valuable
```

Exact wording should be user-friendly.

## 17.4 Authority rule

Governor Preferences are **policy inputs**, not a prompt asking Luna to behave.

LocAI applies hard constraints before candidate choice.

A candidate may receive policy facts such as:

```text
costPriority: balanced
preferLocalWhenClose: true
```

but cannot override them.

---

# 18. RETIRE FORGE AND UNCOMFY FROM VISIBLE PRODUCT NAVIGATION

*Funeral trumpet permitted. Deletion is not.*

## 18.1 Remove visible destinations

Remove Forge and unComfy from normal global/topbar navigation and Home discovery surfaces.

They should no longer look like first-class current product spaces.

## 18.2 Preserve implementation

Do not perform a heroic removal.

Preserve:

- source;
- provider/local adapters;
- settings;
- saved data;
- useful shared utilities;
- historical docs where appropriate.

Mark the spaces as retired/hidden.

## 18.3 Existing links / state

If an old persisted route/bookmark points to Forge/unComfy:

preferred options:

- retired notice with route back to current spaces; or
- safe redirect that does not destroy saved state.

Do not silently delete user data.

## 18.4 Revival path

Document:

> Retired in v6.8 because these local image-generation spaces are not part of the current product direction. Code/data preserved for possible future revival.

---

# 19. OLLAMA — KEEP THE DUMBASS USEFUL

Ollama remains:

- locally installed LLM;
- Hub worker candidate;
- zero/near-zero provider-cost testing option;
- intentionally useful as a low-end baseline.

Ollama does **not** gain:

- its own Interact surface;
- Projects;
- Roundtable seat;
- topbar destination.

## 19.1 Governor evidence

Decision Lab should see Ollama when:

- it is configured/available;
- it is actually eligible for the case.

Expose:

- local status;
- capability facts;
- observed Hub outcomes;
- latency where known;
- cost as truly local/not-metered according to current accounting semantics.

Do not present absence of provider price as an unknown paid price if the local execution is genuinely not metered.

## 19.2 Seed coverage

Include cases that prove the governor can distinguish:

```text
Ollama is good enough and free
```

from:

```text
Ollama is not capable enough / not eligible
```

The desired governor is not “pick the smartest model.”

It is “pick the right eligible resource for the work and policy.”

---

# 20. SHARED JOB-TYPE / REQUEST VOCABULARY

Do not create a large taxonomy project.

Create or formalize a small shared vocabulary sufficient for Governor v0 and future routing telemetry.

Examples:

```text
general_chat
research
document_analysis
coding
artifact_build
ui_design
image_generation
image_edit
video_generation
comparison
multi_model_deliberation
project_work
navigation
```

Reuse current Hub/telemetry task classes where they already express this truth.

Version the vocabulary.

Unknown remains allowed.

Do not force every historical event into a fake exact class.

---

# 21. ROUTING / DECISION TELEMETRY FOR THE FUTURE GOVERNOR

v6.8 should begin recording a slim durable routing/decision evidence record where meaningful.

At minimum:

```text
origin surface
intended/selected destination
decision source:
  owner
  deterministic
  governor-lab
candidate/model if applicable
confidence if supplied
user override
immediate reroute / correction
timestamp
task/job type
```

Do not store full raw prompt content by default.

This evidence supports future governor auditions.

It is not a requirement to turn on production governor routing.

---

# 22. DESIGN / UI / UX NON-NEGOTIABLES

This section applies to **all v6.8 work**.

## 22.1 Design ladder

Every screen should clearly answer:

1. where am I?
2. what is primary?
3. what can I do?
4. what happened?
5. where is detail if I need it?

## 22.2 LocAI visual language

Prefer:

- glass / translucent panels;
- geometric background;
- compact navigation;
- narrow side rails;
- dense but legible work surfaces;
- pills/chips for compact controls;
- small honest status indicators;
- restrained borders/shadows;
- progressive disclosure;
- contextual popovers/drawers;
- provider accent colors used sparingly.

## 22.3 Explicitly forbidden regressions

Do not introduce:

- opaque white cards/slabs without a deliberate reason;
- giant blocky background rows;
- giant orphan headings;
- full-width CTA rows where a compact control belongs;
- tiny unreadable metadata;
- sprawling technical detail in primary owner flow;
- generic enterprise/SaaS dashboard styling detached from LocAI;
- provider-specific mini design systems;
- dark-mode white bleed;
- controls that visually promise nonexistent actions.

## 22.4 Light and dark are first-class

Implement and test both.

Do not “finish light mode” and patch dark later.

## 22.5 Workspace height

New Hub Lab pages and Hub Mission Control should use the full center viewport height.

Allow internal content scroll rather than visually stopping the center surface above the bottom of the app.

## 22.6 Visual qualification honesty

Deterministic tests may prove:

- component hierarchy;
- use of shared primitives;
- absence of forbidden opaque surfaces;
- responsive classes;
- focus/keyboard behavior;
- light/dark token use;
- interactions.

They may **not** claim aesthetic acceptance.

Owner visual smoke remains the final visual authority.

---

# 23. IMPLEMENTATION INTEGRATION MAP

File names are starting points; source re-audit governs.

## 23.1 Hub navigation

Likely/current authorities:

```text
src/nav.ts
src/App.tsx
src/globalNavigation.ts
src/spaces.ts
```

Add Decision Lab/Test Lab pages through the existing page/nav system.

Do not create parallel routing.

## 23.2 Topbar / About LocAI

Likely:

```text
src/StudioTopBar.tsx
global shell / utility controls
Home / welcome surface
```

Preserve sacred destination ordering and utility density.

## 23.3 Governor evidence

Reuse:

```text
src/utils/telemetry.ts
src/utils/recommendations.ts
src/utils/pricingRegistry.ts
Capability Registry authority
Global Ledger authority
current model/provider roster/readiness
```

Do not duplicate these stores.

## 23.4 OpenAI Decisions

Use the current OpenAI connection/proxy/auth pattern.

Add a narrow Decisions sender/adapter module.

Suggested conceptual separation:

```text
src/utils/governor/protocol.ts
src/utils/governor/evidence.ts
src/utils/governor/cases.ts
src/utils/governor/evaluations.ts
src/utils/governor/candidates/openaiDecisions.ts
```

Exact placement should match current source conventions.

Avoid one giant `DecisionLab.tsx` containing API, storage, policy, and UI.

## 23.5 Decision Lab components

Prefer composable parts:

```text
DecisionLabShell
CandidateSummary
AuditionSummary
DecisionQuality
CaseWorkspace
RunConfiguration
RecentAuditions
EvidencePreview
DecisionResultInspector
GradeControl
```

Reuse existing primitives before inventing new ones.

## 23.6 Existing Seed Lab

The current image-generation Seed Lab may provide useful experiment/product-pattern ideas.

Do **not** stuff Governor Decision Lab into image-specific Forge/unComfy Seed Lab abstractions.

Reuse philosophy/patterns only where genuinely generic.

---

# 24. DECISION LAB TESTING

Builder performs zero paid OpenAI calls.

Use deterministic provider-shaped fixtures matching the documented Decisions wire shape.

## 24.1 Adapter tests

Prove:

- predicate maps to BooleanJudgment;
- choice maps to CategoricalJudgment + probabilities/confidence;
- score maps to OrdinalJudgment + probabilities/confidence;
- refusal maps to refused;
- answer order/name maps to stable question IDs;
- usage maps correctly;
- unknown optional fields do not crash parsing;
- invalid required shapes fail honestly;
- OpenAI wire types do not leak into saved generic records.

## 24.2 Evidence tests

Prove:

- hard-ineligible models are not offered to candidate;
- policy-blocked provider cannot reappear from candidate answer;
- historical as-of evidence does not include later events;
- absent historical facts remain Unknown;
- compact evidence does not accidentally include full raw project files;
- telemetry source is read-only;
- What-if mutation does not mutate source telemetry.

## 24.3 Grade tests

Prove:

- owner grade persists;
- preferred answer/note are optional;
- grades affect evaluation metrics;
- grades are not sent to OpenAI automatically;
- Luna is never described as learning from the grade.

## 24.4 Spend tests

Prove:

- preflight estimate uses canonical Luna pricing;
- returned usage settles to canonical ledger;
- output tokens of zero are handled;
- non-zero output token fixture is also handled;
- cached/cache-write usage maps;
- Global Ledger sees the same record;
- run ceiling blocks new paid dispatch if exceeded according to canonical policy.

## 24.5 UI tests

Mounted:

- candidate selector;
- case-source tabs;
- Run Audition;
- Evidence preview;
- results;
- grading;
- filters;
- right-rail configuration;
- empty state;
- light/dark classes/tokens;
- narrower-layout fallback;
- keyboard focus.

Do not pretend these prove aesthetics.

---

# 25. TEST LAB TESTING

Use fixture projects/tables/providers.

Prove:

```text
/generate-xAI hello
```

routes to xAI Generate and prefills `hello`, without sending.

Prove:

```text
/roundtable
```

lands at Roundtable home.

Prove:

```text
/roundtable-[LocAI Roadmap] discuss item 4
```

resolves exact table and prefills remainder.

Prove:

```text
/projects
```

lands at Projects home.

Prove:

```text
/project-[Antigravity test] summarize
```

resolves exact project and prefills.

Also prove:

- unknown command;
- malformed bracket syntax;
- missing entity;
- duplicate/ambiguous entity;
- titles with spaces;
- case-insensitive command aliases where specified;
- `/` autocomplete;
- no paid send;
- command parser is registry-driven.

---

# 26. ABOUT LOCAI / RETIREMENT TESTING

Prove:

- Home link works;
- topbar About utility works outside Home;
- narrow topbar collapse remains usable;
- Archive/Logout remain correctly placed;
- current spaces are described;
- Decision Lab says audition-only;
- provider Files explanation exists;
- Forge/unComfy absent from visible destination list;
- old Forge/unComfy route/data are not destroyed;
- Ollama did not accidentally gain a global destination.

---

# 27. SECURITY / DEPENDENCY POSTURE

Do not turn v6.8 into a dependency rewrite.

The v6.7.9.2 corrective left known follow-ups around root `adm-zip` and KaTeX advisories and unverified native ONNX inference after compatible cleanup.

For v6.8:

- preserve existing compatible dependency state unless a scoped change requires otherwise;
- do not run `npm audit fix --force`;
- do not force an ONNX major/breaking change;
- if Decision Lab later adds local ONNX candidates, that will require explicit native-runtime qualification — **not in v6.8.0**;
- current Governor Candidate #1 is cloud Luna;
- current Ollama Hub worker remains independent of ONNX.

Record current audit results in handoff.

---

# 28. IMPLEMENTATION ORDER

Use checkpoints.

## Phase 0 — baseline + scope freeze

1. verify baseline ZIP/hash/version;
2. re-audit named source authorities;
3. reproduce/fixture both Hub planning failure classes;
4. freeze minimal delta;
5. confirm no paid calls.

Checkpoint.

## Phase 1 — bounded Hub protocol repair

1. canonical structured-output boundary;
2. safe fence normalization;
3. provider-native structure where already supported;
4. host-owned verifier binding;
5. one bounded repair attempt;
6. safe failed-response diagnostics;
7. real Retry Planning action;
8. minor Hub UI polish.

Run focused Hub tests only.

Checkpoint.

## Phase 2 — Governor Protocol + evidence

1. generic protocol types;
2. candidate capability declaration;
3. evidence projector over existing authorities;
4. as-of historical snapshot behavior;
5. case/evaluation storage;
6. small shared job-type vocabulary;
7. slim routing evidence record.

Checkpoint.

## Phase 3 — OpenAI Decisions/Luna adapter

1. existing OpenAI auth/proxy;
2. `/v1/decisions`;
3. predicate/choice/score mapping;
4. refusal;
5. usage;
6. canonical pricing/ledger;
7. data-egress preview;
8. deterministic fixtures.

No live builder calls.

Checkpoint.

## Phase 4 — Decision Lab UI

Recreate the accepted visual direction from `LocAI_v6_8_DECISION_LAB_VISUAL_REFERENCE.png`.

Implement:

1. Hub sidebar destination;
2. shell/subnav;
3. Candidate at a glance;
4. Latest audition summary;
5. Decision quality;
6. Seed/Telemetry/What-if cases;
7. run configuration/right rail;
8. results/inspector;
9. grading;
10. recent auditions;
11. light/dark;
12. responsive behavior.

Checkpoint.

## Phase 5 — Test Lab + Universal Composer

1. Hub sidebar destination;
2. generic experiment shell;
3. slash command registry/parser;
4. autocomplete;
5. exact entity resolution;
6. route/prefill;
7. no auto-send;
8. experiment lifecycle.

Checkpoint.

## Phase 6 — About LocAI + Preferences + retirement

1. About LocAI page;
2. Home link;
3. compact topbar utility;
4. User preferences;
5. Governor preferences;
6. retire Forge/unComfy visible nav;
7. preserve code/data/routes safely;
8. confirm Ollama Hub-only.

Checkpoint.

## Phase 7 — focused integration

Run:

- Hub focused regression;
- Decision Lab suites;
- Test Lab suites;
- About/nav/preferences suites;
- design structural tests.

Fix scoped failures.

Checkpoint.

## Phase 8 — one final broad qualification

Once focused suites are green:

1. `npx tsc -b --pretty false`;
2. full test suite once;
3. production build once;
4. existing Full Release Bench once with only the required v6.8 claim delta;
5. package exact qualified tree;
6. verify promoted/package normalized fingerprint match.

Do not rerun broad qualification repeatedly unless source changed after a failure.

---

# 29. OWNER SMOKES

Builder does not perform these paid/live smokes.

## 29.1 Decision Lab live Luna audition

Owner:

1. opens Decision Lab;
2. selects Luna;
3. selects small Seed set;
4. previews evidence;
5. sees estimate/ceiling;
6. runs audition;
7. receives probabilities/confidence/results;
8. grades at least several decisions;
9. confirms grade does not falsely claim to train Luna;
10. confirms cost/usage in Decision Lab and Global Ledger.

Then:

- run one telemetry-backed case;
- run one What-if mutation;
- confirm differences make sense.

## 29.2 Test Lab slash navigation

Owner tests:

- `/generate-xAI`;
- `/roundtable`;
- one named Roundtable;
- `/projects`;
- one named Project;
- malformed command;
- `/` autocomplete.

Confirm route + prefill and **no auto-send**.

## 29.3 About LocAI

Owner judges whether a new user could answer:

- where should I work?
- which model/role can do what?
- what leaves my machine?
- how does spend work?
- what is the governor?
- what is Decision Lab?
- what is Test Lab?

## 29.4 Hub

One focused owner smoke after the release candidate is ready.

Do not make repeated Hub retries the release-development loop.

If it fails, export diagnostics and classify the failure for next release unless it compromises shared authority/data.

## 29.5 Visual smoke

Owner checks new/changed surfaces in both:

- light;
- dark.

Owner visual acceptance remains PENDING until this smoke.

---

# 30. STOP CONDITIONS

Stop and report rather than broadening scope if:

- OpenAI Decisions beta wire differs materially from the official 2026-10-07 contract and cannot be isolated in the adapter;
- implementing Decisions would require replacing LocAI's OpenAI account system;
- Governor Protocol would require replacing capability/pricing/telemetry authorities;
- telemetry-backed replay cannot avoid future-evidence leakage and cannot be truthfully labeled approximate;
- the builder is tempted to enable production governor routing to “prove” the Lab;
- Test Lab navigation would require replacing global routing;
- Forge/unComfy retirement would delete/migrate user data destructively;
- Hub fix would require replacing economics, Runtime II, scheduler, or Acceptance architecture;
- a new Hub failure is unrelated to the scoped protocol boundary and does not endanger shared state;
- a visual implementation requires rewriting the global design system rather than using current primitives.

Propose the smallest architecture adjustment.

Do not weaken safety/authority boundaries to make the release green.

---

# 31. v6.8 CLAIM DELTA — KEEP IT SMALL

Do not create another 80-claim release solely because v6.8 has new surfaces.

Use a focused required claim delta on top of existing permanent infrastructure.

Suggested claims:

```yaml
claims:
  - id: hub.protocol.structured_boundary
    required: true

  - id: hub.verifier.host_owned_identity
    required: true

  - id: hub.planning.bounded_format_repair
    required: true

  - id: hub.planning.retry_action_real
    required: true

  - id: governor.protocol.provider_neutral
    required: true

  - id: governor.evidence.readonly_canonical
    required: true

  - id: governor.evidence.historical_as_of
    required: true

  - id: governor.openai_decisions.adapter
    required: true

  - id: governor.openai_decisions.usage_accounting
    required: true

  - id: governor.production_authority.none
    required: true

  - id: decision_lab.seed_telemetry_whatif
    required: true

  - id: decision_lab.owner_evaluation
    required: true

  - id: test_lab.slash_navigation
    required: true

  - id: universal_composer.no_auto_send
    required: true

  - id: about_locai.owner_crash_course
    required: true

  - id: navigation.retired_forge_uncomfy
    required: true

  - id: ux.v68_light_dark_shared_primitives
    required: true
```

Exact claim format may follow current parser.

Do not duplicate inherited claims.

---

# 32. DEFINITION OF DONE

v6.8.0 is done only when all of the following are true.

## Hub

> Fenced JSON does not kill planning.

> Verifier models no longer own criterion IDs.

> One bounded protocol repair is available before owner-visible failure.

> Failed protocol replies are diagnosable.

> Retry Planning exists if the UI promises it.

> No partial plan state is committed after invalid protocol output.

> Hub minor UI notes are closed.

## Governor Protocol

> Decision Lab depends on LocAI Governor Protocol, not OpenAI Decisions types.

> A future candidate can be added through a new adapter without rewriting the Lab data model or page.

> Candidate capabilities are explicit.

> Unsupported features remain Unsupported rather than fabricated.

> Deterministic LocAI policy/eligibility remains authoritative.

## OpenAI Decisions

> Luna works through `/v1/decisions` using the existing OpenAI account authority.

> Predicate / Choice / Score map correctly.

> Refusals are first-class.

> Usage is captured.

> Spend is settled through canonical pricing/ledger.

> Output tokens are not assumed to be zero.

> No grade is falsely sent to or learned by Luna.

> No production routing authority exists.

## Decision Lab

> Seed cases run.

> Real telemetry-backed cases run.

> What-if cases run without mutating telemetry.

> Historical evidence has as-of semantics or honest approximation labels.

> The user can inspect evidence before cloud egress.

> The user can grade decisions.

> Results show useful probability/confidence/cost/latency evidence.

> The UI matches the accepted LocAI visual direction structurally and supports light/dark.

## Test Lab

> Test Lab is its own Hub sidebar page.

> Universal Composer slash navigation works.

> Named Project/Roundtable routing is deterministic.

> `/` autocomplete works.

> Navigation prefills but never auto-sends.

> Experiment promotion is explicit, not automatic.

## About / Preferences

> About LocAI is reachable from Home.

> About LocAI is reachable from the compact topbar utility elsewhere.

> It teaches spaces, roles, authority, privacy/egress, spend, governor, Decision Lab, Test Lab, and TAI direction.

> User/Governor preferences have a deterministic local home.

## Simplification

> Forge/unComfy are gone from visible primary navigation.

> Their code/data/settings are preserved.

> Ollama remains Hub-only.

## Qualification

> focused suites pass.

> typecheck passes.

> final full suite passes.

> production build passes.

> one promoting Bench passes.

> packaged tree exactly matches qualified tree.

> subjective visual and paid live acceptance remain owner-scoped.

---

# 33. FINAL HANDOFF REPORT

Return:

1. final archive;
2. final ZIP SHA-256;
3. final normalized file count + SHA;
4. final commit/tag/checkpoint;
5. baseline identity verification;
6. phase/checkpoint summary;
7. Hub structured-boundary RCA/fix summary;
8. host-owned verifier-binding evidence;
9. Retry Planning evidence;
10. Decision Lab route/component map;
11. Governor Protocol version;
12. Luna adapter version;
13. OpenAI Decisions fixture coverage;
14. evidence-source map;
15. telemetry-as-of behavior;
16. user-grade persistence result;
17. Decision Lab economics result;
18. Test Lab slash-command matrix;
19. About LocAI navigation/content result;
20. Forge/unComfy retirement verification;
21. Ollama Hub-only verification;
22. light/dark structural checks;
23. typecheck;
24. final test counts;
25. build;
26. Bench run ID;
27. package/promoted fingerprint match;
28. current dependency audit;
29. explicit owner-smoke checklist still pending;
30. all deviations from this plan, with reason.

No “complete” claim if package identity does not match the qualified tree.

---

# APPENDIX A — GOVERNOR PROTOCOL v1 PSEUDOTYPES

These are architectural guidance, not mandatory exact TypeScript.

```ts
type GovernorJudgmentKind =
  | "boolean"
  | "categorical"
  | "ordinal";

interface GovernorEvidenceSnapshot {
  schemaVersion: "1";
  id: string;
  evidenceAsOf: number;
  createdAt: number;

  sourceRefs: string[];

  request: {
    summary?: string;
    taskClass?: string;
    originSurface?: string;
  };

  eligibleDestinations: string[];

  eligibleModels: Array<{
    provider: string;
    model: string;
    capabilities: Record<string, true | false | "unknown">;
    price?: unknown;
    observed?: unknown;
  }>;

  policies: {
    costPosture?: string;
    spendLimitUsd?: number;
    preferLocalWhenClose?: boolean;
    localOnly?: boolean;
    allowUnknownPrice?: boolean;
    blockedProviders?: string[];
  };

  telemetry?: unknown;
}

type GovernorQuestion =
  | {
      id: string;
      kind: "boolean";
      instructions: string;
    }
  | {
      id: string;
      kind: "categorical";
      instructions: string;
      choices: Array<{
        value: string | boolean;
        description?: string;
      }>;
    }
  | {
      id: string;
      kind: "ordinal";
      instructions: string;
      levels: Array<{
        label: string;
        description?: string;
      }>;
    };

interface GovernorAnswer {
  questionId: string;
  kind: GovernorJudgmentKind;
  result?: string | boolean | number;
  confidence?: number;
  distribution?: Array<{
    value?: string | boolean | number;
    label?: string;
    probability: number;
  }>;
  refused?: boolean;
  unsupported?: boolean;
}

interface GovernorDecisionRun {
  id: string;
  protocolVersion: "1";
  candidateId: string;
  candidateVersion: string;
  adapterVersion: string;
  evidenceSnapshotId: string;
  questionSetId: string;

  answers: GovernorAnswer[];

  providerUsage?: unknown;
  estimatedUsd?: number;
  settledUsd?: number;
  latencyMs?: number;

  createdAt: number;
}

interface GovernorEvaluation {
  id: string;
  runId: string;
  caseId: string;
  evidenceSnapshotId: string;
  questionId: string;

  ownerGrade:
    | "good"
    | "acceptable"
    | "wrong"
    | "unsafe";

  preferredDecision?: unknown;
  note?: string;

  createdAt: number;
}
```

The point of this contract is **replaceability**.

Decision Lab should not care whether the candidate is:

```text
OpenAI Decisions / Luna
future local Kai
future local Eos
future learned TAI governor
```

Only the adapter changes.

---

# APPENDIX B — OPENAI DECISIONS WIRE EXAMPLE

Illustrative only; validate current API at runtime.

```json
{
  "model": "gpt-6-luna",
  "input": "LocAI governor evidence snapshot serialized here.",
  "questions": [
    {
      "type": "choice",
      "name": "route",
      "instructions": "Choose the best eligible destination.",
      "choices": [
        {
          "value": "projects",
          "description": "Persistent context and project files."
        },
        {
          "value": "hub",
          "description": "Multi-step execution and artifact delivery."
        }
      ]
    },
    {
      "type": "predicate",
      "name": "local_sufficient",
      "instructions": "Is the eligible local option likely sufficient for this task?"
    },
    {
      "type": "score",
      "name": "reasoning_depth",
      "instructions": "Score the reasoning depth warranted by this task.",
      "levels": [
        {"label": "low"},
        {"label": "medium"},
        {"label": "high"}
      ]
    }
  ]
}
```

Expected generic mapping:

```text
choice     → categorical
predicate  → boolean
score      → ordinal
refusal    → refused
```

---

# APPENDIX C — DECISION LAB VISUAL REFERENCE CHECKLIST

When implementation is visually compared to `LocAI_v6_8_DECISION_LAB_VISUAL_REFERENCE.png`, verify:

- [ ] Hub sidebar grouping reads WORK / LABS / GLOBAL / MANAGE.
- [ ] Decision Lab is selected under LABS.
- [ ] Header is compact and not marketing-sized.
- [ ] Candidate/evidence/window/run controls are compact and aligned.
- [ ] No opaque full-width white command bar.
- [ ] Candidate-at-a-glance card is readable and bounded.
- [ ] Latest audition summary is visually dominant but not huge.
- [ ] Quality-by-question visualization is legible.
- [ ] Cases workspace gets the largest central area.
- [ ] Seed / Telemetry / What-if source tabs are obvious.
- [ ] Case table has readable row height/type.
- [ ] Right configuration rail is narrow and useful.
- [ ] Recent auditions are compact.
- [ ] Hex background remains visible but not noisy.
- [ ] Glass panels have enough contrast in light mode.
- [ ] No white bleed in dark mode.
- [ ] Good / Acceptable / Wrong / Unsafe have non-color cues.
- [ ] Full center surface reaches viewport bottom.
- [ ] Narrow layout stacks/drawers rather than crushing text.

---

# APPENDIX D — OWNER-FACING PRODUCT LANGUAGE

Preferred descriptions:

### Intelligence Governor

> A judgment layer that helps LocAI decide where work belongs and which eligible resources are best suited to it. LocAI's deterministic rules still enforce permissions, privacy, capabilities and spend.

### Decision Lab

> Evaluate Intelligence Governor candidates against real LocAI evidence before giving them authority.

### Test Lab

> Try new LocAI interactions and visual concepts before promoting them into production workflows.

### Governor Preferences

> Set the rules and tradeoffs LocAI should enforce when a governor evaluates eligible choices.

### Luna grading

Good:

> Your grade is saved as LocAI evaluation evidence.

Bad:

> Luna learned from your feedback.

### Provider egress

Good:

> Running this Luna audition sends the evidence preview shown here to OpenAI.

Bad:

> Your data stays local.

---

# APPENDIX E — RESEARCH NOTES / DO NOT SECOND-GUESS WITHOUT EVIDENCE

As of 2026-10-07:

- OpenAI released `/v1/decisions` in beta on 2026-10-06 with `gpt-6-luna`.
- OpenAI describes it as typed classification/scoring over shared text/image evidence.
- Question types are Predicate, Choice and Score.
- Answers return in question order.
- Questions may individually refuse.
- Choice/Score expose confidence/probability distributions.
- Usage includes token details; the official example happens to show zero output tokens.
- Current public Decisions documentation does not expose a grade/feedback endpoint.
- Decision Lab therefore owns grades locally.
- Current Decisions input does not accept arbitrary files/tools/function calls.
- v6.8 deliberately uses text-only compact evidence.
- Luna is Candidate #1, **not the permanent governor contract**.
- OpenAI wire format belongs only inside the OpenAI adapter.
- The Lab, cases, evidence, grading, visualization and economics are candidate-neutral.

If the live API contradicts these facts during implementation:

1. capture the exact HTTP/schema evidence;
2. update only the adapter/research appendix as necessary;
3. do not redesign Governor Protocol unless the underlying judgment semantics truly cannot map.

---

# FINAL RELEASE TEST

v6.8.0 earns release when the following sentence is true:

> **LocAI can audition Luna as a real Intelligence Governor candidate against real, bounded LocAI evidence; show the owner what it decided, why the probabilities matter, what it cost, and how the owner grades it; swap that candidate architecture later without rewriting the Lab; safely experiment with future UI ideas in Test Lab; explain the product coherently in About LocAI; and continue bounded Hub repair without letting Hub consume the project again.**
