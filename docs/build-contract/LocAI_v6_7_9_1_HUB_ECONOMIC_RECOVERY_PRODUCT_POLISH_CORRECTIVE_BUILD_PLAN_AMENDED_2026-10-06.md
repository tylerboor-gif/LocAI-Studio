# LocAI v6.7.9.1 — HUB ECONOMIC TRUTH / RECOVERY / PRODUCT POLISH CORRECTIVE BUILD PLAN
## Correct the confirmed Hub recovery-accounting defects exposed by Owner Smoke A, repair qualification blind spots, and finish the v6.7.9 UI/UX work that landed only structurally

**Date frozen:** 2026-10-05  
**Target release:** `6.7.9.1`  
**Release type:** corrective point release from `6.7.9` — do not bump to `6.7.10` or `6.8`  
**Starting archive:** `LocAI-studio_v6_7_9.zip`  
**Starting archive SHA-256:** `5c0dd3fd35dc3645a833a9896535710c05321b3eded2fee22bd8e3f0e7f845de`  
**Starting package version:** `6.7.9`  
**Starting archive root:** `LocAI-studio_v6.7.9/`  
**Paid/live provider testing by builder:** forbidden  
**Owner browser/visual smokes:** deferred to owner  
**Primary release objective:** remove the confirmed split-brain between visible spend and scheduler spend authority, make recovery policy truthful before and during execution, reproduce the exact failed production seam deterministically, and finish the owner-visible UI/UX work that v6.7.9 satisfied only as a checkbox.

---


# 0A. OWNER AMENDMENT — SUCCESSFUL HUB DELIVERY IS THE PRIMARY GATE

**Amended:** 2026-10-05, following owner review of this plan and the TAI future-state handoff.
**Owner direction:** preserve spend safety, but prioritize achieving a meaningful successful Hub run. Remove preventable internal blockers; do not treat safer failure messages as completion.
**Target remains:** `6.7.9.1`. Preserve every original corrective and UI requirement below.

This amendment governs conflicts with the original text, particularly §§3.5, 5, 9, 21–24, 27, and 30. It does not authorize paid builder calls, arbitrary network, unapproved seats, a governor implementation, or unbounded spend. The future-state handoff supplies the product objective; it does not require implementing its later roadmap in this release.

## 0A.1 Evidence honesty and scope

The defects in §0.2 are findings reported by the supplied corrective plan. The builder must verify them against the exact supplied baseline before editing. Additional failure classes in §32 are mandatory audit and qualification targets, not a claim that each is already a confirmed source defect.

The previous document review did not independently inspect the ZIP because cloud creation was blocked. Do not cite that review as a source audit, infer an RCA for the 502, or claim that this plan exhausts all possible failures.

Trace the complete real production path, including source outside the originally named files. Record each finding as:
- reproduced baseline defect;
- existing correct behavior, now protected by evidence;
- unresolved source/provider-contract question;
- future-state work intentionally deferred.

Fix additional source-confirmed defects that prevent this release's authorized Hub completion/recovery/accounting path. Do not constrain investigation to the original punchlist. Flag changes to public authority or product scope before implementing them.

## 0A.2 Approved spend policy

For jobs with `allowUnknownSpend=true`:
- ambiguous post-dispatch exposure is durable, visible evidence;
- it does **not** subtract from known executable headroom;
- do not introduce a new unresolved-exposure hold or second approval;
- enforce the existing owner-approved known-cost ceiling and active known-cost reservations;
- enforce finite recovery, execution-time, and tool/continuation limits;
- never represent an unknown charge as zero or a guaranteed upper bound.

Conceptually:

```text
known executable headroom =
max(0, approved known-cost ceiling
       - settled known charges
       - active reservations for enforceable known costs)
```

Use one canonical policy calculation. An absent ceiling, non-USD ledger basis, or mixed known/unknown runtime component must be represented explicitly rather than coerced into this formula.

Unknown approval is permission to proceed with uncertainty, not a guarantee that final provider spend cannot exceed the known-cost ceiling. Show that distinction plainly in Spend Details without requiring repeated approval. A resolved known charge must still update admission immediately; if it consumes remaining headroom, stop new billable dispatch safely.

For jobs without Unknown authority, unresolved/unbounded requirements follow the existing explicit authority gate. Do not weaken that mode.

## 0A.3 Recovery configuration must help the owner succeed

Normal crew recommendations must attempt to provide a compatible fallback for artifact tasks **before approval**, when a qualified, configured, authorized candidate is available.

Use the actual canonical model/seat/execution eligibility query. Consider write authority, credentials/readiness without exposing secrets, task capability, model limits, execution/network contract, remaining known budget, and artifact/checkpoint portability.

Present a concrete proposed crew/envelope for the owner to approve once. Do not grant permissions or add a seat after approval. Preserve explicit owner crew choices.

When no compatible fallback exists:
- disclose Single-seat and the exact constraint;
- allow the owner to deliberately proceed under that disclosed limitation;
- do not describe the job as resilient or cross-seat protected;
- do not require the owner to discover npm domains or provider runtime details.

A compatible fallback may use a separately approved seat on the same provider/model if the existing seat model supports it. Do not invent cross-provider compatibility or claim independence from a provider outage. Show that limitation.

Preflight and runtime recovery must share the same eligibility/policy functions. Preflight coverage is a timestamped assessment, not a promise of future provider availability; re-evaluate at dispatch without adding authority.

## 0A.4 Release success cannot be a pause

Keep exact-crew two-502/no-alternate tests as negative safety tests. Their PASS means truthful bounded exhaustion only.

The release also requires a deterministic **complete Hub job**, through the production route, using a crew/configuration reachable in the actual owner setup. It must recover from an injected dispatch failure, produce real files, verify the returned artifact, and reach usable review/package actions.

“Task completes,” “fallback selected,” “job continues,” a successful mock response, a safe pause, or a green Bench alone cannot satisfy this completion claim.

The owner Smoke A is successful only when the meaningful requested artifact is delivered and usable. A truthful pause remains an unsuccessful smoke, even when its negative-path behavior is correct. Final-boss Self-Build remains blocked until Smoke A passes.

---


# 0B. OWNER AMENDMENT II — GOAL-DERIVED ACCEPTANCE, NETWORK-EDGE QUALIFICATION, AND STAGED OWNER SMOKES

**Amended:** 2026-10-06, following owner review of the v6.7.9.1 completion addendum and the deterministic-verification gap identified after that review.  
**Target remains:** `6.7.9.1`.  
**Scope rule:** preserve every existing requirement in this document. This amendment adds release-gating requirements; it does not remove or defer the existing Hub, UI, Accounts, Alibaba, Leaderboard, billing, recovery, packaging, or qualification scope.  
**Paid/live builder calls remain forbidden.**

This amendment governs conflicts with §§1.2, 1.5, 22–24, 27, 30, 32.8–32.12, and any earlier wording that treats structural artifact validity as sufficient semantic verification.

The release must now prove both:

> **Hub can finish a real production-composed job under bounded authority.**

and:

> **The finished artifact satisfies the owner-approved definition of what the job was supposed to do.**

A valid file, valid entrypoint, successful model response, green task state, complete ZIP, or reachable Review action is not by itself evidence that the requested thing was built correctly.

## 0B.1 Planning must produce a goal-derived Acceptance Contract

During planning, the Lead/planner must translate the owner's goal into a small machine-readable **Acceptance Contract** before approval.

This is not a heavyweight requirements document.

Default target:

```text
3–8 concrete criteria
```

Use more only when the goal genuinely requires it.

Each criterion must have:

```ts
type AcceptanceCriterion = {
  id: string;
  statement: string;
  evidenceKind:
    | 'structural'
    | 'behavioral'
    | 'persistence'
    | 'runtime'
    | 'network'
    | 'content'
    | 'quality'
    | 'other';
  verification: string;
  required: boolean;
};
```

Exact type names may follow existing architecture.

The important invariant is:

> the approved goal, plan, verifier and repair loop use the same criterion identity and meaning.

### Criteria should be concrete enough to test

Examples for an interactive board artifact:

```text
AC-1 · User can perform the requested interaction.
AC-2 · The resulting state changes correctly.
AC-3 · The state survives reload when persistence was requested.
AC-4 · A required model/runtime capability is exercised through the authorized LocAI path.
AC-5 · The returned artifact has no forbidden runtime dependency.
```

Examples for a content/site artifact may instead cover:

```text
required sections
required navigation/interaction
required data/content
persistent state
download/export behavior
absence of placeholder output where finished content was requested
```

Do not force irrelevant criterion classes onto every job.

### Acceptance Contract is visible before approval

The owner must be able to see the concrete success criteria in the normal Plan/Approve experience.

The owner may:

- approve them;
- revise the plan/goal;
- edit/reject criteria through the existing plan-revision mechanism.

Do not hide the definition of success in diagnostics.

If the Acceptance Contract materially changes after approval, return to the existing review/approval lifecycle. Do not silently change what “done” means underneath an approved run.

### Freeze criteria with the approved plan

The approved criteria must be:

- versioned with the plan;
- durable across reload/resume;
- included in safe job diagnostics without private prompt content where appropriate;
- available to verification;
- available to repair;
- included in the job package/review evidence where appropriate.

Do not regenerate new success criteria after implementation merely because the artifact is easier to verify a different way.

## 0B.2 Verification must grade the artifact against the approved Acceptance Contract

Current structural checks remain useful:

- files exist;
- artifact/member hashes are valid;
- manifest/entrypoint is correct;
- packaging is valid;
- required runtime metadata is present.

They are necessary but not sufficient.

For every required Acceptance Criterion, verification must produce a criterion result equivalent to:

```text
PASS
FAIL
BLOCKED
NOT EXERCISED
```

with safe evidence.

A job cannot reach verified completion while a required criterion is:

```text
FAIL
BLOCKED
NOT EXERCISED
```

unless the existing owner review policy explicitly permits accepting a known exception and records that decision.

### Verification must exercise behavior, not artifact self-assertion alone

An artifact-provided self-test may participate in verification, but it cannot be the sole authority for claims the artifact can falsely assert about itself.

Where practical, use an independent deterministic oracle.

Examples:

- board/game state validator;
- schema validator;
- DOM/state assertion;
- known expected transformation;
- persisted-state check;
- exact file/content predicate;
- runtime receipt/capability evidence.

The artifact must not be able to pass simply by returning:

```text
selfTest: true
```

without the host observing the required behavior.

### Failed criteria drive bounded repair

A repair task must receive the exact failed criterion IDs and evidence.

Example:

```text
AC-2 FAIL · e2 → e4 did not change board state
AC-4 BLOCKED · model.invoke returned schema violation
```

The repair worker fixes the observed failed behavior.

After repair:

- re-run the affected criteria;
- re-run dependent criteria where the change could invalidate them;
- preserve earlier evidence/provenance rather than rewriting history.

Do not give repair only a generic:

```text
verification failed
```

when exact criterion evidence exists.

## 0B.3 Preferred $0 qualification boundary: fake only the external network

For provider-backed artifact behavior, deterministic qualification must keep the production LocAI path intact as far down the stack as practical.

Preferred path:

```text
artifact
→ production Runtime II bridge
→ production model runner / Hub invocation path
→ production broker / pricing / reservation / ceiling logic
→ production provider adapter and request serializer
→ TEST SUBSTITUTE: external network transport only
→ production provider adapter response parser
→ production broker reconciliation / receipt writing
→ production Runtime II bridge
→ artifact consumes result
→ independent acceptance oracle grades artifact behavior
```

Only the external provider/network transport is substituted.

Do **not** satisfy this claim by replacing:

- Runtime II;
- the production model runner;
- the broker;
- pricing;
- request serialization;
- the provider adapter;
- response parsing;
- receipt generation;
- artifact behavior;
- verification;
- the acceptance oracle

with a high-level stand-in.

Lower-level unit tests may continue to mock those pieces individually, but they do not satisfy this release-gating production-path claim.

### Minimal transport seam

If provider adapters currently call network transport directly, introduce the smallest shared injectable transport boundary that preserves production behavior.

Conceptually:

```ts
providerAdapter(request)
  → providerTransport(request)
```

Production:

```text
providerTransport = real provider HTTP/fetch path
```

Qualification:

```text
providerTransport = deterministic replay transport
```

Do not create a second test-only provider adapter.

Do not create a second broker.

Do not create a test-only Runtime II implementation.

## 0B.4 Provider-shaped fixtures: record/replay or documented examples

Replay responses must resemble the real provider contract closely enough to exercise the production parser.

Each fixture should identify, where applicable:

```text
provider
model
endpoint/API family
capture/source date
HTTP status
safe relevant headers
response body
expected normalized result
expected usage/pricing fields
fixture provenance
```

Preferred fixture sources, in order:

1. already-available sanitized real historical responses/receipts that can safely be retained;
2. owner-supplied sanitized captures, if the owner later chooses to create them;
3. first-party provider documented example responses;
4. hand-built fixtures only when necessary, matching the exact documented/current adapter contract.

The builder must not make paid/live provider calls to create fixtures.

Never store:

- API keys;
- authorization headers;
- private prompts;
- private files;
- account secrets;
- sensitive workspace identifiers that are not required by the parser contract.

A stale fixture must fail loudly when the production parser/request contract changes incompatibly.

Do not weaken the parser to keep an obsolete fixture green.

## 0B.5 What the network-edge deterministic path must prove

At minimum, one successful provider-backed artifact scenario must prove through the production-composed path:

### Request truth

- correct provider endpoint/family;
- correct HTTP method;
- exact selected model ID;
- exact request schema;
- relevant token/output/tool/schema limits;
- correct task/runtime authority;
- no API key or secret written into logs, artifacts, receipts, or safe diagnostics.

### Economic truth

- canonical reservation is established correctly;
- known pricing authority is the real production pricing authority;
- successful usage reconciles through the production broker;
- receipt is written once;
- visible and scheduler economic state agree;
- no duplicate settlement occurs if the fixture response/receipt is replayed idempotently.

### Response truth

- production adapter parses the provider-shaped response;
- normalized result reaches the Runtime II bridge;
- artifact receives the result through the real LocAI invocation path;
- parser/schema failure is distinct from transport failure.

### Artifact truth

- the artifact changes behavior/state as required by the approved Acceptance Contract;
- an independent oracle confirms that behavior;
- a successful provider response cannot by itself satisfy artifact verification.

Example:

```text
provider returns a syntactically valid chess move
→ production adapter parses it
→ artifact applies it
→ independent chess oracle validates resulting board
→ acceptance criterion passes
```

If the provider result is valid but the artifact handles it incorrectly:

> provider call PASS + artifact criterion FAIL.

That distinction is mandatory.

## 0B.6 Deterministic provider/failure matrix through the same low network boundary

Use the same production-composed path and inject raw external conditions at the transport boundary.

Required representative cases:

| Injected external condition | Required proof |
|---|---|
| Successful realistic provider response | Production request → parser → broker → receipt → artifact behavior completes |
| HTTP 429 / provider rate limit | Production typed classification and bounded retry policy |
| HTTP 502 / server/upstream failure | Production typed classification, economic reconciliation and bounded retry/recovery |
| Network timeout | Correct dispatched/ambiguous exposure handling and typed timeout/transport state |
| Malformed JSON/body | Provider-response/parser failure; not mislabeled transport |
| Valid JSON, wrong provider schema | Typed schema/response-contract failure |
| Valid provider result, artifact applies it incorrectly | Provider path succeeds; Acceptance Criterion fails |
| Known budget boundary reached | Budget/policy blocker; not retried as transport |
| Missing/invalid credential fixture at the production credential gate | Configuration/credential failure; not transport |

The exact enum names must come from the production typed failure contract.

Do not build a parallel test-only classification table merely to satisfy these labels.

Inject the raw condition and assert the real production classifier, scheduler, broker and verifier outcome.

If two raw conditions currently collapse into the same generic state and that prevents useful repair/recovery, fix the production classification/evidence path rather than teaching the test to accept ambiguity.

## 0B.7 Runtime-II capability evidence must distinguish deterministic proof from live-provider proof

For provider-backed artifacts, qualification/reporting must distinguish:

```text
Artifact behavior: deterministically verified
Runtime II bridge: production path verified
Provider request serialization/parsing: production path verified
Broker/pricing/receipt path: production path verified
External live-provider availability/auth/wire acceptance: owner smoke pending
```

Do not label deterministic replay as a live provider call.

Do not label a successful owner live call as proof that every deterministic failure/recovery branch was exercised.

Both evidence classes remain separate.

## 0B.8 Three.js/WebGL deterministic verification must test behavior separately from visual quality

The builder is still prohibited from owner/browser visual smoke.

For a Three.js/WebGL artifact, deterministic verification should expose/observe testable state and logic separately from pixel quality where practical.

Examples:

- scene/runtime initialized;
- required object/state exists;
- meaningful user control changes the expected state;
- persistence survives reload/reinitialization;
- no forbidden runtime external request occurs;
- no uncaught runtime error occurs;
- network-off verification uses the exact final artifact revision.

Do not claim visual rendering quality was proven without a real visual/browser smoke.

Owner acceptance remains responsible for:

- visual correctness;
- layout;
- GPU/browser-specific rendering quality;
- subjective interaction quality.

## 0B.9 Add these release-gating claims

Merge these IDs into the normal machine-readable required `claims` collection alongside §23 and §32.10.

```yaml
additional_required_claims:
  - id: hub.acceptance.goal_derived_contract
    evidence: [production-mount, production-callsite, production-behavior]

  - id: hub.acceptance.owner_visible_before_approval
    evidence: [production-mount, production-behavior]

  - id: hub.acceptance.verifier_uses_approved_contract
    evidence: [production-callsite, production-behavior, artifact]

  - id: hub.acceptance.failed_criterion_drives_repair
    evidence: [production-callsite, production-behavior, artifact]

  - id: runtime.provider.network_edge_replay
    evidence: [production-callsite, production-behavior]

  - id: runtime.provider.production_request_and_parser
    evidence: [production-callsite, production-behavior]

  - id: runtime.provider.production_broker_and_receipt
    evidence: [production-callsite, production-behavior]

  - id: runtime.provider.failure_matrix_typed
    evidence: [production-behavior]

  - id: artifact.semantic_acceptance_behavior
    evidence: [production-behavior, artifact]

  - id: artifact.provider_success_does_not_imply_artifact_success
    evidence: [production-behavior, artifact]

  - id: qualification.deterministic_vs_live_evidence_separate
    evidence: [artifact]
```

`additional_required_claims` is an authoring list only.

Merge them into the existing parser-supported claim schema with:

```text
required: true
```

The Bench must see and execute them.

## 0B.10 Implementation order amendment

Preserve §32.11, with this additional ordering constraint:

Before the positive complete-job scenarios may be called release-gating PASS:

1. the goal-derived Acceptance Contract exists through the real planning/approval path;
2. verification consumes that same approved contract;
3. failed criteria route through the bounded repair/reverify loop;
4. the network-edge replay seam exercises the real Runtime II → broker → adapter → parser → receipt path;
5. successful provider replay is proven not to substitute for semantic artifact success.

Only then run the positive complete-job scenarios in §32.8 and the remaining deterministic fault matrix.

After the Hub lifecycle/semantic gates are checkpointed green, continue with all existing UI/Accounts/Alibaba/Leaderboard scope exactly as §32.11 requires.

Prioritization does not remove UI scope.

## 0B.11 Owner smoke is now staged: A0 then A1

All existing references in §§27, 30 and 32.12 to **Owner Smoke A** are refined into the following two-stage gate.

The builder runs neither smoke.

### OWNER SMOKE A0 — Immutable artifact lifecycle / semantic acceptance

Purpose:

> prove the Hub can turn an owner goal into one correct immutable artifact through planning, acceptance criteria, implementation, verification, repair if required, review, preview/open and download **without** execution-environment/package/network complexity.

Use a fresh Standalone job.

The artifact should be:

- a meaningful self-contained single-file or similarly simple web artifact;
- no hosted execution environment required;
- no package installation;
- no external network;
- no CDN;
- no provider/model call from inside the artifact;
- at least one meaningful interaction;
- at least one persistent local state behavior;
- substantive enough that semantic verification can distinguish a finished artifact from a placeholder.

The exact artifact subject may be owner-chosen.

Before approval:

- planner derives a concrete Acceptance Contract;
- owner can see the criteria;
- recovery coverage is truthful.

A0 passes only when:

- the requested artifact is produced;
- the final artifact revision satisfies every required Acceptance Criterion;
- failed criteria, if any, go through bounded repair/reverify;
- Preview/Open uses the real artifact;
- Download returns the real artifact/job package as applicable;
- owner review actions are reachable and meaningful;
- accepted completion preserves the exact artifact identity;
- spend/provenance/verification receipts are coherent.

A truthful pause, valid files that do not satisfy the goal, a placeholder artifact, or structural verification alone is an A0 failure.

If A0 fails:

> **stop. Do not run A1.**

### OWNER SMOKE A1 — Artifact Runtime II / Three.js execution isolation

After one clean A0 pass, run the existing Three.js execution smoke already specified by this document.

The existing §27 `Smoke A` goal becomes **Smoke A1**.

A1 proves the additional execution-specific layers:

- task-scoped hosted execution;
- bounded build dependency retrieval;
- npm/package install without owner domain trivia;
- local vendoring/bundling of Three.js;
- runtime with no CDN/external dependency;
- meaningful interactive/persistent behavior;
- exact final artifact revision;
- separate isolated no-network verification;
- economic/recovery truth under execution;
- owner review/open/download handoff.

A1 retains all existing v6.7.9.1 success criteria.

If A1 fails:

> **stop. Final-boss Self-Build remains blocked.**

### Final-boss Self-Build gate

Final-boss Self-Build may begin only after:

```text
A0 PASS
AND
A1 PASS
AND
contained-source dependency readiness is satisfied
```

The A0/A1 split is diagnostic staging, not scope reduction.

A0 proves:

```text
goal → approved acceptance criteria → build → semantic verify → repair → immutable artifact → review
```

A1 then proves:

```text
the same lifecycle
+ hosted execution
+ dependency retrieval
+ vendoring
+ offline isolation
```

## 0B.12 Success threshold added by this amendment

v6.7.9.1 is not qualified merely because:

- the job reaches Complete;
- artifact files are structurally valid;
- a provider replay returns success;
- the model adapter parses a response;
- a self-test says PASS;
- a recovery attempt chooses a worker;
- the package fingerprint matches.

Release qualification additionally requires:

> **a production-composed deterministic artifact job whose behavior satisfies the owner-approved Acceptance Contract, including one provider-backed artifact path where only the final external network transport is substituted.**

Owner live acceptance then proceeds in order:

```text
A0
→ A1
→ Final-boss Self-Build
```

No paid/live call is required from the builder to prove these deterministic release gates.

---

# 0. RELEASE POSTURE

This is not another speculative Hub rewrite.

The v6.7.9 Owner Smoke A produced a concrete failure chain. Source inspection has now established which parts are facts and which are unknown.

This plan must preserve that distinction.

## 0.1 Confirmed live outcome

The fresh v6.7.9 Artifact Runtime II smoke:

- planned successfully;
- was approved successfully;
- assigned the build task to `gpt-6.1-sol`;
- successfully entered the OpenAI Hosted Shell execution path;
- created/used the hosted execution runtime;
- then received an HTTP `502` during `/responses` model dispatch;
- classified that failure as `transport`;
- performed the one allowed same-seat transport retry;
- exhausted that retry;
- found no alternate eligible approved crew seat;
- paused safely;
- produced no requested artifact.

The owner-visible UI showed approximately:

```text
$0.06 settled
$1.94 job headroom
```

while the pause copy said:

```text
No eligible worker has a conservative reservation within the remaining wallet.
```

That copy did not truthfully describe all candidate-rejection reasons.

## 0.2 Confirmed production-code defects

The following are source-confirmed and are not hypotheses:

1. HTTP/network failures with unknown usage can move the full conservative request reservation into the inference broker's internal `committedUsd`.
2. The Mission Control scoreboard headroom derives from `job.totalUsd`.
3. recovery/admission derives headroom from `budgetSnapshot()`, which includes the broker's hidden committed amount.
4. therefore the owner-visible wallet and scheduler wallet can disagree.
5. broker commitments are held in module-level memory rather than durable job state, so reload can change admission headroom.
6. the frozen v6.7.9 product contract says approved Unknown execution/provider exposure is telemetry / unresolved exposure, not a hidden committed-known-spend authority.
7. conservative reservation math can reduce `max_output_tokens` based on remaining wallet.
8. a failed/ambiguous retry can reduce the next retry's budget-derived output allowance.
9. the current production recovery policy allows only one same-seat `transport` retry.
10. `cost-aware failover` searches the already-approved job crew; it does not grant a new execution seat.
11. in the failed smoke, after the retry:
    - GPT-6.1 Sol was exhausted for that transport-retry class;
    - Claude Lead was not allowed to write;
    - Gemini 3.8 Flash could not satisfy the bounded owner-controlled package-install network contract.
12. pre-approval UI did not surface that Task 1 had no cross-seat recovery coverage.
13. the generic pause copy collapses non-wallet rejection causes into wallet-sounding language.
14. execution mismatch text containing the word `network` can be misclassified as retryable transport by generic string classification.
15. the current deterministic qualification does not reproduce the exact live seam:
    - successful hosted-runtime provisioning;
    - model-dispatch 5xx;
    - real broker reconciliation;
    - retry;
    - second failure;
    - actual candidate evaluation;
    - final autonomous outcome.
16. one test labels a failed reservation "released" while asserting only `reservedUsd === 0`; it does not prove `committedUsd` or executable headroom was restored.
17. recovery tests inject synthetic failures above the real broker and therefore do not prove economic recovery behavior.
18. the recovery fixture gives its Claude fallback write authority, unlike the actual smoke crew.

## 0.3 Confirmed unknown

The origin of the live HTTP 502 is **not established**.

The evidence does not distinguish conclusively between:

- OpenAI upstream 502;
- reverse-proxy/upstream transport failure;
- another intermediary failure.

Do not invent a provider RCA.

The Hub requirement is to survive a retryable 5xx correctly.

## 0.4 Existing behavior that is correct and must be preserved

Do not regress these v6.7.9 improvements:

- typed approval blockers;
- production resolver actions;
- no fake Standalone `claim unmapped` gate;
- task-scoped dependency-egress resolution;
- offline verification task isolation;
- existing runtime identity reuse across the same task retry;
- one Job Files / Outputs authority;
- model/provider attempt attribution;
- Unknown-spend owner authority;
- Alibaba pricing data already frozen;
- Qwen Image 2.1 Pro Tokyo price;
- canonical raw-catalog discovery path;
- shared negative-prompt behavior;
- separate provider-finance storage;
- existing Capability Registry as the capability truth source.

Do not replace working architecture merely because adjacent UI is ugly.

---

# 1. CLOUD-SOL OPERATING RULES

The prior v6.7.9 build did substantial valid work. This corrective must be surgical.

## 1.1 Stable cloud workspace

Unpack the exact baseline into a durable cloud workspace.

Before edits:

1. verify the starting SHA-256 exactly;
2. verify package version is `6.7.9`;
3. verify the single archive root;
4. initialize/reuse local git in the cloud workspace;
5. checkpoint the untouched baseline;
6. create/update `BUILD_STATE.md` with:
   - baseline SHA;
   - current commit;
   - completed phases;
   - exact failing claim if blocked;
   - one explicit NEXT ACTION.

Never use `/tmp` or disposable overlays as the authoritative tree.

## 1.2 No paid/live provider calls

Builder must make zero paid inference/generation calls.

Use:

- fake fetch;
- deterministic fixtures;
- production component mounts;
- production scheduler/broker entrypoints;
- request-shape assertions;
- typecheck;
- unit/integration suites;
- build;
- Full Release Bench.

The owner performs the next real Hub smoke.

## 1.3 No browser-smoke detours

Do not run a local browser against the owner's environment.

Visual correction is source/component/CSS work plus mounted deterministic tests.

The owner performs final visual smoke.

## 1.4 No broad re-research

Do not reopen provider research.

Do not change the current model roster unless this plan explicitly requires it.

Do not change known pricing merely because a provider page exists.

## 1.5 Evidence rule

For every release claim:

> test the production seam named by the claim.

Do not prove:

- recovery by mocking above the broker;
- button honesty by presence;
- catalog discovery by calling the store directly;
- account design by checking one wrapper class;
- spend truth by checking only `reservedUsd`.

No proxy qualification.

---

# 2. P0 — ONE CANONICAL DURABLE HUB BUDGET STATE

This is the dominant corrective.

## 2.1 Root cause to remove

Current Hub economics are split across:

```text
job.totalUsd
```

and inference-broker module state containing:

```text
reservedUsd
committedUsd
```

Mission Control uses one authority.

Scheduler/recovery uses another.

The second authority is not durable.

That is not acceptable.

## 2.2 Required canonical budget model

Introduce one durable job-scoped accounting authority that distinguishes at least:

```ts
settledKnownUsd
activeReservationUsd
unresolvedExposureUsd
```

plus sufficient per-attempt records to explain each amount.

Exact type names are implementation choice.

Required semantics:

### settledKnownUsd

Money LocAI has evidence was incurred/settled.

Examples:

- known hosted-runtime charge;
- provider-reported usage;
- known derived charge from an exact successful contract.

### activeReservationUsd

Temporary admission-control hold for a request currently being attempted.

Properties:

- created before dispatch;
- visible if it reduces executable headroom;
- tied to one attempt;
- released or reconciled when attempt ends;
- durable enough that reload does not create a second economic truth.

### unresolvedExposureUsd

Ambiguous economic exposure where provider charge is not known.

Examples:

- post-dispatch timeout;
- transport failure where charge status cannot be established;
- successful response without usable provider usage data when exact settlement is impossible.

Properties:

- visible to owner;
- durable;
- provenance recorded;
- not silently renamed `committed`;
- follows the explicit Unknown-spend policy.

## 2.3 No hidden wallet

Add a hard invariant:

> **No amount may reduce executable job headroom unless the same amount and reason are visible in the owner-facing economic state and exported diagnostics.**

Mission Control, recovery, scheduler, diagnostics, output admission and job package must consume the same canonical state.

No second invisible wallet.

## 2.4 Reload invariance

Given the same durable job state:

```text
before reload budget state == after reload budget state
```

except for genuinely new receipts/events.

Reload must not:

- erase unresolved exposure;
- restore hidden admission headroom;
- duplicate active reservations;
- change recovery eligibility merely because module memory reset.

## 2.5 Migrate broker state

`inferenceBroker` may remain the request-admission engine, but it may not own a separate non-durable financial truth.

It must read/write the canonical job budget authority.

If a small in-memory index/cache remains for performance:

- it is derived;
- it is rebuildable;
- it is never authoritative.

---

# 3. P0 — CORRECT RESERVATION RECONCILIATION

## 3.1 Request lifecycle

Each attempt must have an explicit economic lifecycle equivalent to:

```text
planned
→ reserved
→ dispatched
→ settled-known
  OR unresolved
  OR released
```

Do not skip the terminal economic state.

## 3.2 Successful known request

On success with known/derivable usage:

```text
active reservation released
actual known amount → settledKnownUsd
unused reservation → released
```

## 3.3 Deterministic pre-provider refusal

When production evidence proves the provider did not accept billable work:

```text
active reservation → released
unresolved exposure += 0
```

Known execution-runtime charges already incurred remain settled separately.

## 3.4 Ambiguous transport/provider outcome

When the provider may or may not have charged and the result cannot establish it:

```text
active reservation → released
unresolvedExposureUsd += explicit unresolved amount/basis
```

Do not convert the full reservation to hidden known commitment.

Record:

- attempt ID;
- provider/model;
- failure stage;
- failure class;
- reservation upper bound;
- unresolved basis;
- timestamp;
- provider request ID if available.

## 3.5 Unknown-spend policy

When:

```text
allowUnknownSpend = true
```

unresolved exposure is:

- telemetry;
- visible risk;
- diagnostic evidence;
- not automatically treated as settled known spend.

Known hard ceiling enforcement remains based on the canonical policy for enforceable known spend and active in-flight reservations.

For this release, §0A.2 resolves the policy: approved unresolved exposure does not withhold known executable headroom. Do not introduce an additional uncertainty hold or silently overload `committedUsd`.

## 3.6 No false `$0`

Unknown/unresolved remains Unknown/unresolved.

Never render it as `$0.00`.

---

# 4. P0 — OUTPUT ALLOWANCE MUST NOT SILENTLY DESTROY ARTIFACT CORRECTNESS

## 4.1 Confirmed current behavior

Current conservative reservation code estimates input with a very pessimistic upper-bound transform and can derive `max_output_tokens` from remaining wallet.

Retries can see less budget and therefore a smaller output allowance.

## 4.2 Required behavior

Budget pressure must not silently truncate a task below the output envelope the task requires.

Introduce a task/request-level:

```text
required minimum output allowance
```

or equivalent admission threshold.

For artifact/code-writing tasks:

- if the model cannot be given the minimum output allowance required by the task, do not dispatch a degraded request silently;
- choose another eligible cheaper seat if policy allows;
- decompose the task if planner/scheduler can do so deterministically;
- otherwise surface a truthful pre-dispatch budget blocker.

## 4.3 Reservation estimate may remain conservative, but must not become hidden correctness degradation

Do not delete risk estimation merely to make jobs pass.

Instead separate:

```text
expected/estimated cost
reservation/admission amount
task minimum output requirement
known hard ceiling
```

The scheduler must explain which one blocked dispatch.

## 4.4 Retry stability

A retry after an unresolved/failed attempt must not receive a lower output ceiling merely because a hidden non-durable commitment accumulated.

Regression test this.

---

# 5. P0 — RECOVERY COVERAGE MUST BE KNOWN BEFORE APPROVAL

## 5.1 Confirmed problem

The failed smoke had:

```text
Cost-aware failover
```

enabled, but Task 1 had no cross-seat eligible replacement after the same-seat retry was exhausted.

The UI did not disclose that before approval.

## 5.2 Add recovery-coverage preflight

For every executable task, calculate before approval:

```text
assigned seat
same-seat retry policy
eligible alternate approved seats
ineligible seats + exact blocker reason
coverage level
```

Coverage grammar:

```text
Full
Limited
Single-seat
None
```

Suggested semantics:

- `Full` — at least one eligible alternate approved seat plus same-seat recovery.
- `Limited` — alternate exists but with constrained authority/cost/tooling.
- `Single-seat` — only assigned seat can execute; no cross-seat replacement.
- `None` — assigned seat itself cannot satisfy task.

## 5.3 Owner-facing placement

Do not add another giant white widget.

Integrate recovery coverage into:

- Team/Plan approval summary;
- Build Crew rail;
- exact task inspector.

Example:

```text
Recovery coverage · Single-seat
GPT-6.1 Sol: eligible
Claude Sonnet 5.5: read-only for this artifact task
Gemini 3.8 Flash: network authority incompatible
```

## 5.4 Approval semantics

`Single-seat` does not necessarily block approval.

It must stop the UI from implying robust automatic failover.

The owner may:

- approve anyway;
- revise crew;
- revise execution authority where policy permits.

## 5.5 No automatic unauthorized seat creation

Preserve current authority:

> Cost-aware failover selects among approved seats; it does not grant a new execution seat.

Do not silently add models after approval.

---

# 6. P0 — PAUSE / FAILOVER REASONS MUST REPORT THE REAL BLOCKERS

## 6.1 Root cause

Current failure copy can collapse:

- retry exhausted;
- write authority absent;
- execution mismatch;
- network authority mismatch;
- cost reservation mismatch;

into:

> `No eligible worker has a conservative reservation within the remaining wallet.`

That is false product truth.

## 6.2 Preserve per-candidate evidence

Failover selection already has enough information to know why a candidate was rejected.

Carry that structured evidence to:

- Build Crew rail;
- task inspector;
- safe diagnostics;
- recovery log.

## 6.3 Required pause summary

Example for the exact Smoke A configuration:

```text
Automatic recovery exhausted

GPT-6.1 Sol
  Transport retry limit reached.

Claude Sonnet 5.5
  This seat cannot write the artifact.

Gemini 3.8 Flash
  Execution network authority does not satisfy this task.

Wallet
  $1.94 known headroom.
```

Only show a wallet blocker for a candidate rejected by wallet math.

## 6.4 No generic wallet reason when wallet was not decisive

Add a deterministic assertion.

---

# 7. P0 — FAILURE CLASSIFICATION MUST BE TYPED BEFORE STRING HEURISTICS

## 7.1 Confirmed defect

An execution-capability mismatch containing the word:

```text
network
```

can be classified as retryable `transport` by generic text matching.

## 7.2 Required correction

Execution-environment resolver / capability mismatches must throw or return typed failure data.

Conceptually:

```text
execution-capability
configuration
credential
transport
provider
policy
budget
```

Use current enums where available.

Do not invent parallel taxonomies if equivalent existing types exist.

## 7.3 String fallback is last resort only

Generic text classification may remain for truly untyped third-party errors.

It must never override:

- typed execution mismatch;
- typed configuration blocker;
- typed credential blocker;
- typed policy blocker.

## 7.4 Deterministic mismatch is not retryable transport

Exact regression:

```text
"enforceable offline isolation required"
```

or any network-authority incompatibility:

- does not consume transport retry;
- does not trigger same-seat network retry;
- remains configuration/capability evidence.

---

# 8. P0 — PROVE RUNTIME REUSE ACROSS MODEL-DISPATCH RETRY

The current v6.7.9 source already persists/reuses the provider runtime after successful provisioning.

Do not rewrite it.

Add the missing exact regression so this behavior remains proven.

Test:

```text
container create → 200
first /responses → 502
retry
assert container create count === 1
assert second /responses references same runtime/container
```

This test is a preservation guard, not a new feature.

---

# 9. P0 — EXACT PRODUCTION-SEAM ECONOMIC RECOVERY TEST

Create a deterministic suite that reproduces the live failure below the scheduler rather than injecting a synthetic error above it.

Suggested permanent suite name:

```text
Hub Economic Recovery / Reservation Truth
```

## 9.1 Fixture

Use the actual relevant production entrypoints with fake provider fetch.

Job:

```text
ceiling: $2
allowUnknownSpend: true
recoveryPolicy: cost-aware
```

Crew should deliberately mirror the failed smoke:

```text
Claude Lead
  canWrite: false

GPT-6.1 Sol Implementer
  canWrite: true
  eligible Hosted Shell / bounded dependency egress

Gemini 3.8 Flash UI/UX
  canWrite: true
  execution network authority incompatible with the package-install task
```

Task:

```text
artifact-writing
node
shell
packageInstall
bounded dependency egress
```

## 9.2 Failure path A — one 502 then success

Sequence:

```text
runtime provision → 200
responses attempt 1 → 502
responses attempt 2 → success with usage
```

Assert:

- same runtime reused;
- only one runtime session charge;
- first active reservation leaves `reserved` state;
- ambiguous exposure is recorded according to policy;
- second attempt sees correct canonical headroom;
- no hidden broker-only commitment;
- visible and scheduler headroom match;
- output allowance is not silently reduced below task minimum;
- task completes.

## 9.3 Failure path B — two 502s, no alternate seat

Sequence:

```text
runtime provision → 200
responses attempt 1 → 502
responses attempt 2 → 502
```

Assert:

- job pauses safely;
- pause says:
  - GPT retry exhausted;
  - Claude read-only;
  - Gemini execution mismatch;
- wallet is reported separately;
- generic wallet copy is not used;
- unresolved exposure is visible and durable;
- reload does not alter admission state.

## 9.4 Failure path C — two 502s with a valid alternate approved worker

Add an alternate approved write-capable seat with compatible execution authority.

Assert:

- after GPT retry exhaustion, cost-aware failover chooses that existing approved seat;
- job continues automatically;
- no owner interruption;
- attempt attribution remains per real worker/model/runtime;
- spend/provenance follow the real attempt.

## 9.5 Failed reservation assertion

Do not assert only:

```text
reservedUsd === 0
```

Assert all economic state:

```text
settledKnownUsd
activeReservationUsd
unresolvedExposureUsd
visible headroom
scheduler headroom
```

and reload invariance.

---

# 10. P0 — MISSION CONTROL ECONOMIC TRUTH

## 10.1 One visible equation

Mission Control must be able to explain job economics without hidden math.

At minimum expose:

```text
Known settled
Active reservation
Unresolved exposure
Known executable headroom
```

Do not necessarily make all four giant metrics.

Use compact details where appropriate.

## 10.2 Header headroom and scheduler headroom are identical authority

Add an assertion that the number presented as executable known headroom is the same canonical value used for admission/recovery.

## 10.3 Spend Details must actually show spend details

Observed v6.7.9 defect:

- `Spend details` was visually nested inside/over the `3 tasks` summary interaction;
- clicking it closed the summary instead of opening the spend explanation.

Required:

```text
[3 tasks · est ≈ $X · Final artifact] [Spend details]
```

as sibling controls.

`Spend details` opens a real dedicated detail surface showing:

- plan estimate;
- known subtotal;
- incomplete/unknown components;
- settled known;
- active reservations;
- unresolved exposure;
- ceiling/headroom.

Do not make it an event-bubbling child of the plan-summary toggle.

Mounted test must click it.

---

# 11. P1 — CLEAN UP LEGACY SPEND PLUMBING

v6.7.9 corrected the dangerous behavior but left stale names such as:

```text
onSetLifetime
onSetSpend
setLifetimeSpend
```

around provider Account plumbing.

Required:

- rename to match provider-finance snapshot semantics;
- remove unused stale props;
- remove comments implying owner input rewrites LocAI lifetime telemetry;
- preserve historical migration where necessary.

Do not change actual ledger history.

---

# 12. P1 — BILLING & RECONCILIATION MUST HAVE A REAL OWNER ENTRY FLOW

## 12.1 Observed defect

Account pages can display:

```text
Owner console · war chest — Not recorded
Provider actual spend — Not recorded
```

but the owner could not find/use a practical entry workflow.

A data store without a reachable owner workflow does not satisfy the feature.

## 12.2 Provider Account entry UI

Add a clear compact action:

```text
Record console snapshot
```

It must open a real form.

Fields:

### Funds snapshot

```text
Current provider-console funds / war chest
USD amount
captured at
optional note
```

### Actual spend snapshot

```text
actual provider spend
from
through
USD amount
optional note
```

Provider/API-reported balances remain separate and read-only.

## 12.3 xAI wording

Keep explicit:

```text
Provider API · prepaid credits only
```

Owner console total remains a separate snapshot.

## 12.4 Snapshot history

History must show:

- amount;
- kind;
- source;
- period if applicable;
- captured date;
- account/region scope where relevant.

## 12.5 No telemetry mutation

Recording a finance snapshot must not alter:

- request receipts;
- `job.totalUsd`;
- model performance evidence;
- Global Ledger historical spend events.

Mounted test must prove this.

---

# 13. P1 — GLOBAL LEDGER → SPEND: MAKE RECONCILIATION UNDERSTANDABLE

## 13.1 Explain the feature

Current `Provider reconciliation` presentation does not explain what is being compared.

Add concise copy in normal LocAI typography, for example:

> Compare the provider-console actual you record for this period with LocAI's estimated and settled usage. These values remain separate; reconciliation never rewrites request receipts.

Keep it compact.

## 13.2 Reconciliation row hierarchy

Use clear labels:

```text
Provider actual
LocAI estimated
LocAI settled / derived
Delta vs provider
Known recorded subtotal
Unresolved exposure
```

When provider actual is absent:

```text
Not recorded
```

not zero.

## 13.3 Request Trace is not an orphan

Observed v6.7.9 issue:

- the Request Trace diagnostic block appears dumped directly under the reconciliation area;
- surrounding typography/presentation does not conform to the visual system.

Relocate it into a deliberate diagnostics/evidence section.

Acceptable patterns:

- a compact `Request trace` disclosure beneath the spend analytics;
- an existing diagnostics subsection/tab;
- a dedicated evidence pane inside Spend.

Do not remove the function.

Do not make it visually look like part of Provider Reconciliation.

## 13.4 Restore Spend-by-Day identifiers

The Spend-by-Day chart must retain enough identification to understand the time series.

Restore:

- day/date labels;
- series/provider labels where applicable;
- accessible tooltip/legend identifiers.

Do not use unlabeled bars/marks.

---

# 14. P1 — GLOBAL LEDGER → LEADERBOARD VISUAL CORRECTIVE

The 3D evidence view is structurally valid.

Do not replace its data authority.

Finish the UX.

## 14.1 Preserve one evidence authority

3D chart and table continue to consume the exact same filtered leaderboard rows.

No new score/rank.

## 14.2 Fix selected-size restoration

Confirmed UI bug:

```text
Compact
→ Expand evidence workspace
→ Return to selected size
```

currently returns to/sets `Standard`.

Store the pre-expand selected size.

On collapse:

```text
return to exactly the prior selected size
```

Do not mutate the user's saved choice simply by expanding.

## 14.3 View / Size controls are compact pills

Current full-width select rows are visually inappropriate.

Use compact control groups/pills consistent with LocAI nav/filter grammar:

```text
View  [Sample strength ↔ performance ▾]
Size  [Standard ▾]
```

They should not span the work surface.

## 14.4 Table must be materially larger and more readable

Owner explicitly rejected the v6.7.9 table treatment.

Required:

- more vertical working area;
- larger readable type;
- sane row height;
- no overlapping/fixed heading treatment;
- normal table header;
- horizontal scroll where required;
- aligned numeric columns;
- model/provider identity easy to scan;
- Standard view should show a useful comparison set without tiny text.

Do not solve density by shrinking fonts.

## 14.5 3D chart refinement

Keep:

- bounded orbit;
- zoom;
- reset camera;
- expanded workspace;
- accessible fallback.

Improve:

- axis labeling;
- legend readability;
- selected-node explanation;
- tooltip/evidence inspector hierarchy;
- use of available workspace.

No decorative particle field.

---

# 15. P1 — SQUAD → CAPABILITIES MUST BE A REAL SUBSPACE

## 15.1 Observed v6.7.9 behavior

The `Capabilities` nav pill opens a large white capability block over the existing `Models & Roles` page.

It has little explanatory framing and does not behave like a true Squad subspace.

## 15.2 Make nav semantics honest

Because `Capabilities` is presented alongside Squad sub-navigation, it must be a real subview.

Preferred:

```text
Models & Roles
Presets & Repository
Capabilities
```

select mutually exclusive Squad content views.

Do not overlay Capabilities on top of Models & Roles.

## 15.3 Capability Lens design

Use the existing Capability Registry / query authority.

Do not create another registry.

A thoughtful layout could include:

- concise heading + one-sentence purpose;
- compact filter bar;
- model/result list;
- selected exact model capability sheet;
- provenance/price authority;
- true / false / unknown distinction;
- provider fact vs LocAI adapter support distinction.

No giant empty white slab.

## 15.4 Explain what it does

Example:

> Explore which qualified models satisfy a task, input, tool, execution and pricing requirement. This is read-only intelligence over LocAI's existing capability registry.

## 15.5 Design integration

Use the LocAI design system:

- glass/surface hierarchy;
- compact controls;
- consistent typography;
- selected model state;
- right-rail integration where useful.

Do not treat the feature as a diagnostic dump.

---

# 16. P1 — ACCOUNT VISUAL PARITY: ALIBABA IS THE REFERENCE

## 16.1 Owner acceptance reference

The Alibaba Account page remains the accepted visual reference for:

- typography;
- information density;
- section hierarchy;
- pane glassiness;
- metadata treatment;
- model rows;
- diagnostics presentation.

v6.7.9 did not visually bring:

- xAI;
- OpenAI;
- Gemini;
- Anthropic;
- Kimi

to that standard.

## 16.2 Do not satisfy parity with wrappers

A provider page does not qualify because it has:

```text
AccountSurface
account-pane
```

around legacy interiors.

Migrate the actual internal composition.

## 16.3 Shared provider Account chassis

Build/reuse one compositional chassis with slots such as:

```text
Billing & reconciliation
Connection & readiness
Available balance
Spend ledger
Models · capabilities · pricing
Catalog diagnostics
API Console
Work Log
provider-specific extras
```

Providers may omit unsupported sections.

Order may adapt where materially useful, but typography/surface system remains coherent.

## 16.4 Preserve provider identity

Accent tint and provider-specific facts remain.

Do not turn every page into identical orange Alibaba content.

The reference is layout quality, not provider branding.

---

# 17. P1 — ACCOUNTS → CONNECTIONS SURFACE UNIFORMITY

Carry forward the v6.7.9 intent and visually verify the actual result.

Connections must not mix:

- opaque legacy cards;
- translucent glass panes;
- tinted bands between them;
- unrelated corner/border systems.

One shared surface material hierarchy.

Provider accent should be a restrained identity signal.

Mounted/source tests may validate shared primitive usage, but final visual acceptance is owner smoke.

---

# 18. P1 — ALIBABA ACCOUNT REGIONAL PROFILE / CATALOG INTERACTION

## 18.1 Observed defect

Owner reports the v6.7.9 Regional Profiles / model catalog interaction still does not behave as the intended useful production feature.

Do not assume that calling `recordRawCatalog()` alone closes this.

## 18.2 Trace the complete production action

Using fake fetch through the real Account action, prove:

```text
Inspect catalog click
→ correct Tokyo workspace request
→ response normalization
→ recordRawCatalog('alibaba', ...)
→ discovery reconciliation
→ New Models / discovery state changes where appropriate
→ visible action/status updates
```

## 18.3 No raw-JSON-as-product-success

Raw provider JSON may remain available as diagnostics.

The main interaction should summarize:

- request success/failure;
- model count;
- supported/known/new counts where deterministically available;
- last inspected timestamp;
- link/action to New Models when new IDs are discovered.

Do not auto-qualify provider models.

## 18.4 Qualification

Production click test must observe the downstream discovery state.

Store-only test is insufficient.

---

# 19. P1 — ALIBABA GENERATE: PRICE, HEADER, TIPS, COMPOSER TRUTH

## 19.1 Price display

The current composer footer is too much implementation word salad.

For a selected exactly-priced image model, the primary owner-facing line should be comparable to the xAI composer:

```text
Est. $0.035 · 1 image
```

or:

```text
Est. $0.070 · 2 images
```

If a range applies:

```text
Est. $0.03–$0.07
```

If per-second:

```text
Est. $0.41 · 5s
```

Keep region/model/billing basis in Tips or Spend Details, not the main action line.

## 19.2 Space header must not be hard-coded to Qwen Image 3.0

Observed v6.7.9 regression:

```text
Image → Image
Qwen Image 3.0 — edit with 1–3 ordered source images
```

while another model is selected.

Required space-level subtitle is model-neutral.

Example:

```text
Alibaba image generation and editing · controls adapt to the selected model
```

Exact selected-model contract belongs in Tips / selected-model controls.

## 19.3 Tips must be selected-model aware and actually instructive

Tips should answer the UI's non-obvious concepts without requiring external explanation.

For the exact selected model, include only relevant facts such as:

- source/reference count;
- output count;
- resolution/size behavior;
- negative prompt support;
- Prompt enhancement;
- Direct vs Agent enhancement mode;
- Enhanced reasoning;
- result TTL / local Gallery filing;
- price basis.

Do not show stale Qwen Image 3.0 limits while Qwen Image 2.1 Pro is selected.

## 19.4 Prompt-enhancement language

Keep the improved labels:

```text
Prompt enhancement
Enhancement mode · Direct / Agent
Enhanced reasoning
```

Tips explain what they mean.

Do not regress to ambiguous:

```text
Extend
Thinking
```

without explanation.

## 19.5 Pricing scope

Do not add Alibaba models.

Use the currently qualified production roster only.

No Unknown price on normal selectable remote Interact/Generate models.

---

# 20. P1 — BUILD_STATE / RELEASE-STATE TRUTH

v6.7.9 shipped with stale `BUILD_STATE.md` NEXT ACTION text even after qualification/package was complete.

v6.7.9.1 must end with:

```text
NEXT ACTION: Owner Smoke A
```

only after:

- typecheck passes;
- final tests pass;
- build passes;
- promoting Bench passes;
- package fingerprint matches.

Do not leave pre-release commands as the current next action in a packaged release.

---

# 21. P1 — SELF-BUILD PRE-RUN DEPENDENCY READINESS

Do not run final-boss Self-Build in this release.

But close the known pre-run ambiguity.

Contained-source/code jobs currently rely on:

```text
npm ci --offline
```

and may fall back to a manual exact-dependency acquisition approval when cache is insufficient.

Before Self-Build is declared ready, add a deterministic preflight that reports:

```text
Dependency readiness:
  Ready offline
  Needs bounded dependency acquisition
  Blocked
```

This is not permission to redesign code-job dependency acquisition.

It is an honesty/readiness signal so the owner does not discover dependency insufficiency after the final-boss run begins.

Self-Build remains behind Smoke A.

---

# 22. DETERMINISTIC QUALIFICATION MATRIX

The following must be green before Full Release Bench may promote.

## 22.1 Canonical budget state

Test:

- create job;
- reserve request;
- reload/rehydrate;
- assert same canonical economic state;
- reconcile success;
- assert visible/scheduler values match.

## 22.2 502 economic handling

Real broker path with fake provider:

```text
runtime 200
responses 502
```

Assert:

- no hidden committed-only amount;
- state becomes explicit released/unresolved according to evidence;
- owner-visible state matches scheduler state.

## 22.3 Retry output allowance

Run first attempt 502 then retry.

Assert:

- retry does not get silently smaller output below task minimum because of hidden failed-attempt commitment.

## 22.4 Recovery preflight

Use exact Smoke A crew.

Assert Task 1 reports:

```text
Single-seat
```

with candidate reasons.

## 22.5 Pause truth

Exhaust GPT retry.

Assert final pause includes each candidate's actual blocker.

## 22.6 Alternate valid seat

Add an already-approved compatible write-capable alternate.

Assert automatic failover occurs without owner intervention.

## 22.7 Failure classifier

Typed network/execution mismatch:

- classified as configuration/capability;
- never transport solely because string contains `network`.

## 22.8 Runtime reuse

Container provision 200 → responses 502 → retry.

Assert one container creation and same runtime reference.

## 22.9 Spend Details

Mount real Mission Control:

- click plan summary;
- click sibling Spend Details;
- dedicated spend detail opens;
- plan summary does not merely close.

## 22.10 Billing snapshot entry

Mount real provider Account:

- enter owner funds;
- save;
- history updates;
- ledger telemetry unchanged.

Enter provider actual period spend:

- reconciliation updates;
- request receipts unchanged.

## 22.11 Global Ledger Spend

Assert:

- provider reconciliation explanatory copy;
- missing actual = Not recorded;
- Request Trace is in separate evidence/diagnostics region;
- Spend-by-Day has date/series identifiers.

## 22.12 Leaderboard

Assert:

- Compact → Expand → Return restores Compact;
- Standard → Expand → Return restores Standard;
- View/Size use compact control treatment;
- chart/table consume same rows;
- readable table class/layout;
- 2D fallback preserved.

## 22.13 Capability subspace

Click:

```text
Models & Roles
Capabilities
Presets & Repository
```

Assert mutually exclusive content surfaces.

Capabilities must not overlay Models & Roles.

## 22.14 Account visual chassis

Mount actual:

- xAI;
- OpenAI;
- Gemini;
- Anthropic;
- Kimi;
- Alibaba.

Assert shared Account chassis primitives at the internal section level, not merely an ancestor wrapper.

## 22.15 Alibaba catalog

Production click + fake fetch must update canonical discovery and visible discovery status.

## 22.16 Alibaba Generate

Switch Qwen Image models.

Assert:

- space subtitle remains model-neutral;
- Tips change with exact model;
- exact reference limit changes;
- primary cost line is concise;
- no stale Qwen 3.0 copy;
- no selectable Unknown-priced production model.

---

# 23. QUALIFICATION CLAIMS

Append/update the normal machine-readable claim contract.

```yaml
release: "6.7.9.1"
schema: "locai-build-claims-v1"

claims:
  - id: hub.budget.single_durable_authority
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.budget.no_hidden_wallet
    required: true
    evidence: [production-behavior]

  - id: hub.budget.reload_invariant
    required: true
    evidence: [production-behavior]

  - id: hub.budget.failed_request_reconciliation
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.budget.unresolved_exposure_truth
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.output.minimum_allowance_not_silently_shrunk
    required: true
    evidence: [production-behavior]

  - id: hub.recovery.coverage_preflight
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.recovery.pause_reasons_truthful
    required: true
    evidence: [production-mount, production-behavior]

  - id: hub.recovery.exact_502_seam
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.recovery.valid_alternate_continues
    required: true
    evidence: [production-behavior]

  - id: hub.failure.execution_mismatch_not_transport
    required: true
    evidence: [production-callsite, production-behavior]

  - id: hub.execution.retry_reuses_runtime
    required: true
    evidence: [production-behavior]

  - id: hub.ui.spend_details_reachable
    required: true
    evidence: [production-mount, production-behavior]

  - id: accounts.billing.owner_entry_reachable
    required: true
    evidence: [production-mount, production-behavior]

  - id: accounts.billing.telemetry_separate
    required: true
    evidence: [production-behavior]

  - id: ledger.spend.reconciliation_explained
    required: true
    evidence: [production-mount]

  - id: ledger.spend.request_trace_composed
    required: true
    evidence: [production-mount]

  - id: ledger.spend.chart_identified
    required: true
    evidence: [production-mount]

  - id: ledger.leaderboard.size_restore
    required: true
    evidence: [production-mount, production-behavior]

  - id: ledger.leaderboard.controls_compact
    required: true
    evidence: [production-mount]

  - id: ledger.leaderboard.table_readable
    required: true
    evidence: [production-mount]

  - id: squad.capabilities.true_subspace
    required: true
    evidence: [production-mount, production-behavior]

  - id: accounts.provider_chassis.visual_parity
    required: true
    evidence: [production-mount]

  - id: accounts.connections.surface_uniformity
    required: true
    evidence: [production-mount]

  - id: alibaba.catalog.production_to_discovery
    required: true
    evidence: [production-callsite, production-behavior]

  - id: alibaba.generate.cost_line_concise
    required: true
    evidence: [production-mount, production-behavior]

  - id: alibaba.generate.header_model_neutral
    required: true
    evidence: [production-mount]

  - id: alibaba.generate.tips_model_aware
    required: true
    evidence: [production-mount, production-behavior]

  - id: release.build_state_truth
    required: true
    evidence: [artifact]

  - id: qualification.production_seam_no_proxy
    required: true
    evidence: [production-behavior]
```

---

# 24. FINAL BUILD / BENCH SEQUENCE

After all targeted suites pass:

1. `npx tsc -b --pretty false`
2. one final `npm test`
3. `npm run build`
4. one Full Release Bench using v6.7.9.1 claims with `--promote`
5. package the exact promoted source tree.

Do not run repeated broad suites after every local fix.

If Full Release Bench fails:

- do not package as release-ready;
- fix only the named contradicted/unproven claim;
- rerun affected deterministic suite;
- rerun promoting Bench.

---

# 25. DOCUMENTATION / RELEASE NOTES

Update:

- `BUILD_STATE.md`;
- release notes/changelog;
- current Start Here;
- Hub architecture / budget/recovery docs;
- qualification docs;
- Test Bench suite descriptions;
- Account/Billing reconciliation docs;
- Global Ledger docs;
- Alibaba provider notes;
- code map where relevant.

Document explicitly:

## Hub economics

```text
settled known
active reservation
unresolved exposure
```

are separate concepts.

## Unknown spend

Owner-approved Unknown spend remains explicit unresolved exposure, not hidden committed known spend.

## Recovery

Cost-aware failover selects only already-approved eligible seats.

Recovery coverage is visible before approval.

## Qualification

A recovery claim must traverse the real broker/accounting/scheduler seam.

## Billing

Owner-entered provider finance snapshots do not rewrite LocAI telemetry.

---

# 26. PACKAGING

Package:

```text
LocAI-studio_v6_7_9_1.zip
```

with inner root:

```text
LocAI-studio_v6.7.9.1/
```

Exclude:

- `.git`;
- `node_modules`;
- `.locai`;
- temp workspaces;
- caches.

Use existing gated release fingerprint process.

Report:

```text
promoted normalized fingerprint
packaged normalized fingerprint
MATCH
```

No post-promotion source edits.

---

# 27. OWNER SMOKE HANDOFF

Do not run this for the owner.

After v6.7.9.1 is genuinely promoted and packaged, the owner reruns **Smoke A only**.

## Smoke A

Fresh Standalone job.

Goal equivalent to:

> Build a self-contained interactive Three.js visualization as a finished web artifact. Use the execution environment to implement it. The returned artifact must have no CDN/runtime network dependency. Include persistent state and at least one meaningful interactive control. Build with normal dependency retrieval, then verify the completed artifact in an isolated no-network environment. Return the finished artifact and preserve execution/cost/tool/verification/provenance receipts.

The owner should not manually configure npm domains.

Before approval, Mission Control must truthfully show recovery coverage.

Expected:

- build task uses bounded dependency egress;
- verification task runs network-off;
- transient one-off 5xx retry does not corrupt hidden headroom;
- if the same seat exhausts retries:
  - valid approved alternate continues automatically; or
  - truthful single-seat limitation/pause reason is shown;
- no hidden wallet;
- the finished requested artifact is delivered and usable; a pause is an unsuccessful smoke even when correctly explained;
- output is not silently truncated to satisfy pessimistic math;
- spend/unresolved/headroom values agree across UI/diagnostics/scheduler.

If Smoke A fails:

> stop.

Do not run final-boss Self-Build.

## Final-boss Self-Build

Still blocked behind a clean Smoke A pass.

---

# 28. OUT OF SCOPE

Do not broaden this corrective into:

- TAI governor implementation;
- Decision Lab;
- v6.8 onboarding;
- v6.9 Jarvisification;
- universal composer;
- voice;
- new provider/model families;
- general Alibaba research;
- Gallery redesign;
- Projects redesign;
- Roundtable redesign;
- a new capability registry;
- automatic authorization of unapproved recovery seats;
- arbitrary outbound network access;
- paid builder smokes.

---

# 29. STOP CONDITIONS

Stop and report rather than hand-wave if:

- canonical durable budget state cannot be introduced without a migration problem that risks existing jobs;
- unresolved exposure policy cannot be made consistent with the existing Unknown-spend owner authority;
- recovery candidate reasons cannot be surfaced without duplicating selection logic;
- runtime retry reuse fails the exact deterministic test;
- a production 502 seam still changes visible and scheduler headroom differently;
- output-token sizing still silently falls below the task minimum after failed attempts;
- the Alibaba production action cannot be made to update canonical discovery with fake fetch;
- Full Release Bench requires proxy evidence instead of the production path.

Do not weaken the claim to make the bench green.

---

# 30. DEFINITION OF DONE

v6.7.9.1 is done only when all of the following are true:

> The owner-visible Hub wallet and scheduler wallet derive from one durable budget authority.

> Settled known spend, active reservations and unresolved exposure are distinct states.

> A failed ambiguous request cannot disappear into a hidden `committedUsd` that reduces recovery headroom.

> Reload does not change job admission/recovery economics.

> A retry after a 502 reuses the existing runtime when the runtime is still valid.

> A failed request does not silently shrink the next artifact-writing request below its required output allowance.

> Cost-aware recovery coverage is calculated and visible before approval.

> The exact Smoke A crew would be labeled single-seat for the build task unless another compatible approved seat exists.

> Pause copy lists the actual reason each candidate was rejected.

> Execution/network capability mismatch cannot be mislabeled transport because of string matching.

> The exact production 502 → broker → retry → recovery seam has a deterministic integration test.

> `Spend details` is a real sibling action and opens a real economic breakdown.

> Billing & Reconciliation has a reachable owner entry form.

> Owner finance snapshots remain separate from LocAI usage telemetry.

> Global Ledger Provider Reconciliation explains itself.

> Request Trace is composed as diagnostics/evidence rather than orphaned under reconciliation.

> Spend-by-Day is identified and readable.

> Leaderboard returns to the actual selected size after expanded mode.

> Leaderboard View/Size controls are compact pills, not full-width bars.

> Leaderboard table is materially larger/readable and no fixed-heading visual regression remains.

> Squad Capabilities is a true subspace using the existing capability authority.

> xAI/OpenAI/Gemini/Anthropic/Kimi Account pages visually use the Alibaba-quality chassis rather than legacy interiors inside wrappers.

> Accounts / Connections use one coherent surface material.

> Alibaba Inspect Catalog production action reaches canonical discovery and presents useful status rather than raw JSON as the feature.

> Alibaba Generate shows a concise cost-to-generate line.

> Alibaba Generate header is model-neutral.

> Alibaba Tips reflect the exact selected model.

> BUILD_STATE is current at package time.

> Typecheck passes.

> Final tests pass.

> Build passes.

> One promoting Full Release Bench passes the v6.7.9.1 production-seam claims.

> Packaged fingerprint matches promoted fingerprint.

> Owner Smoke A remains pending and is the next action.

---

# 31. CLOUD-SOL HANDOFF REPORT FORMAT

Return:

1. final archive link;
2. final git/checkpoint SHA;
3. starting archive SHA verification;
4. package version;
5. typecheck result;
6. final test suite/file counts;
7. build result;
8. promoting Bench run ID;
9. ordered v6.7.9.1 contract/addendum hashes;
10. promoted normalized candidate file count + fingerprint;
11. packaged normalized candidate file count + fingerprint;
12. explicit fingerprint MATCH;
13. concise list of P0 production-seam claims proven;
14. list of UI/UX corrective claims proven;
15. owner Smoke A checklist still pending;
16. Self-Build explicitly blocked behind Smoke A.

Do not call this release fixed because all tests are green.

Do not call recovery resilient because a synthetic mock threw the right error.

Do not call budget released because `reservedUsd === 0`.

Do not call UI corrected because a wrapper or control exists.

**v6.7.9.1 is a pass only when the real owner-visible product and the real scheduler/broker behavior agree.**

---


# 32. REQUIRED ROOT-CAUSE CLOSURE AND COMPLETION ADDENDUM

These requirements supplement all earlier sections. Prefer extending the existing production architecture. A test requirement does not justify a second scheduler, financial ledger, capability database, or test-specific runtime.

## 32.1 Phase 0 — audit, reproduce, and map the whole job

Before repairs, verify archive SHA, root, package version, and preserve an untouched baseline checkpoint as §1 requires. Read applicable repository instructions and current UI/design guidance.

Trace and record real call sites for:
1. setup/crew recommendation and owner authority;
2. plan creation and task requirements;
3. approval and run entrypoint;
4. job ownership/concurrency;
5. broker admission and reservations;
6. runtime provisioning and dispatch;
7. adapter retries, tool rounds, continuation;
8. reconciliation and receipt ingestion;
9. same-seat recovery and alternate selection;
10. checkpoint export/import and runtime replacement;
11. artifact materialization and offline verifier;
12. owner review, preview, job package and release-candidate package paths.

Record the concrete source references and boundary used by each reproduction. Treat test-only helpers as supporting evidence. Preserve all valid v6.7.9 behavior.

Create a coverage table mapping each original and amended requirement to production call site, targeted test, evidence strength, and remaining owner/live acceptance. Expose unproven rows; never satisfy them by assertion labels alone.

## 32.2 Atomic admission and durable attempt identity

All spend-producing Hub phases must use the canonical authority: planning/refinement where metered, workers, runtime provisioning, tool sessions, retries, verification/reviewer calls, repair and final review. Audit existing paths for omissions; do not silently count only successful worker inference.

Use durable identities for job, task, attempt, request, runtime/session and receipt where applicable. Separate logical task identity from each actual dispatch.

Admission must atomically evaluate headroom and establish the hold before billable dispatch. Two parallel tasks must not independently spend the same headroom. Persistence must not lose updates when receipts arrive out of order.

Use the existing host/store transaction or serialized command boundary where suitable. If the current architecture lacks one, implement the smallest durable concurrency mechanism required by the production runtime. A React state update or module cache alone is not cross-tab ownership.

One active scheduler owns a job execution epoch/lease. Reload/resume/new tabs must not start duplicate workers. Fence stale owners and stale worker results. A stale result may still supply valid cost evidence, but cannot overwrite a newer accepted artifact or task outcome.

## 32.3 Economic reconciliation must be idempotent

Each attempt must end in a supported economic state, including cancellation and partial/incomplete responses.

Required invariants:
- repeated receipt ingestion cannot double-count;
- late known usage reconciles/replaces the associated unresolved exposure;
- a partial receipt updates the supported portion and preserves the remainder honestly;
- ending an inference reservation does not erase a separate known runtime charge;
- shared/reused runtime charges are attributed once according to their actual billing unit;
- UI, scheduler, diagnostics, job package and ledger projections agree on the same state version;
- ledger projection retries cannot manufacture duplicate spend.

Do not assume a reservation is a provider-enforced upper bound. Represent unresolved exposure with amount-or-unknown, basis, bound/estimate classification, covered component, stage, timestamp and attempt/request provenance. Aggregate known estimates separately from unquantified exposure.

If actual settled usage exceeds a reservation, preserve the real amount and explain the variance. Pause additional work at the applicable known-cost boundary; do not discard or cap receipts to make the ledger fit.

## 32.4 Crash, cancellation and resume semantics

Explicitly test interruptions:
- reservation persisted before dispatch;
- request sent before response/receipt;
- runtime provisioned before runtime identity/checkpoint persistence completes;
- response received before economic reconciliation;
- artifact bytes written before task-complete persistence;
- Stop during dispatch, backoff, verification, and recovery;
- late response after Stop or replacement.

Recover from durable evidence. Release proven-unsent reservations. Do not assume a sent request was unbilled because the client restarted. Preserve ambiguous exposure and reconcile later when evidence becomes available.

Avoid blanket conversion of every restored reservation to released or settled. Reconnect/query a known in-flight provider operation only where the existing adapter contract supports it; otherwise record uncertainty and apply bounded recovery.

Stopping blocks new dispatch and automatic retry. Preserve partial files/checkpoints and charge evidence. Resume must retain attempt history, recovery counters, already-granted authority and canonical workspace identity. It must not reset into unlimited retries.

Migrate existing jobs from evidence-backed totals/receipts with stable migration identity. Do not fabricate missing historic broker commitments. Mark irrecoverable historic exposure as unknown; retain available history. Rehydration/migration must be repeatable without duplicating amounts or altering previous accepted outputs.

## 32.5 Bounded recovery, with no hidden retry multiplication

Retain the baseline same-seat retry limit unless source evidence justifies a documented change. Do not increase it merely to conceal a defect.

Make the effective policy explicit and durable:
- same-seat retry count;
- finite alternate-seat attempts;
- elapsed recovery/backoff limit;
- existing job execution and spend limits;
- continuation/tool-round limits;
- attempt counters shared with any adapter-level retries.

Default alternate selection must not cycle indefinitely between approved seats. Every retry/replacement consumes the applicable durable recovery allowance. Successful progress may advance a task but cannot reset job-wide ceilings.

Use bounded backoff for retryable transient failures; honor available retry hints only within approved limits. Use fake time in tests. Typed capability/configuration/credential/policy failures do not consume transport retries.

A post-dispatch failure may follow actual side effects. Replay from acknowledged checkpoints/tool receipts where possible. Use provider idempotency mechanisms only where the existing exact contract supports them; do not invent request fields. Prevent repeated file mutations, duplicate tools and contradictory artifacts from being accepted as fresh progress.

A bounded pause is legitimate when authority, known money, retry/time limits or available capabilities are exhausted. It must preserve the job and explain the real boundary. It is never a successful completion result.

## 32.6 Output completeness and admission

Define how minimum output allowance is derived from the actual task and exact model contract. Avoid arbitrary global token floors or special cases for the Three.js smoke.

Distinguish:
- response text from tool-written artifact bytes;
- visible output from reasoning tokens where the provider contract requires;
- context limits from output limits;
- one response limit from an authorized multi-step continuation.

If expected work cannot fit, use an existing approved decomposition/continuation mechanism when available. Do not silently reduce below the supported task requirement. Any structural replan must retain claims, authority, dependencies and economic evidence; obtain new approval only for a genuinely changed authority boundary.

Test incomplete/length-limited responses, partial files, interrupted tool output and success-without-required-output. None can become verified completion merely because the provider returned HTTP 200. Continue or repair under existing limits, or report a precise blocker.

## 32.7 Real runtime recovery and file portability

Preserve same-runtime retry reuse while valid. Also test stale/expired runtime replacement:
- restore the latest canonical checkpoint;
- preserve binary bytes, file paths and required metadata;
- execute using the replacement seat's real identity;
- attribute new runtime and provider charges accurately;
- reject stale writes/results from previous attempts.

A replacement is eligible only if it can actually receive and operate on the canonical task workspace. A model's capability flag alone is insufficient.

Test build dependency egress followed by genuinely isolated offline verification. Do not reuse a network-enabled session and call it offline. Both stages must receive the correct artifact revision. Import/export/download failures are explicit recovery cases, not invisible omissions.

Verify artifact/member hashes, manifest/entrypoint and expected files. No empty placeholder ZIP, assistant narrative, stale prior artifact, or missing runtime dependency may satisfy final delivery.

## 32.8 Mandatory complete-job deterministic scenario

Use the actual application setup/approval handlers, scheduler, broker, provider adapter, canonical stores, execution resolver, artifact pipeline, verifier and owner handoff handlers. Mock external provider/runtime transport and time. Do not mock the orchestration layer under test or force task/job completion from the test.

Fixture requirements:
- representative standalone artifact job with real task dependencies;
- approved known-cost ceiling and Unknown authority;
- production-reachable crew and runtime configuration;
- genuine artifact fixture bytes including manifest/entrypoint and a meaningful stateful control;
- nonzero known charge fixture, unresolved first-attempt exposure, and exact subsequent usage receipts;
- injected dispatch failure below the broker;
- bounded recovery, completion of dependent verification, and review-ready artifact/package.

Two positive paths are required:
A. first dispatch fails, same-seat retry succeeds;
B. same-seat allowance exhausts, an actually compatible approved alternate completes the job.

For path B, select/configure the alternate through real setup APIs/controls and existing capabilities. Document its exact compatibility. Do not patch a fake capability or grant test-only write/network authority. If the current production roster cannot supply one, report that inability as a release gap; do not falsely certify cross-seat recovery.

Assert:
- one owner approval for the unchanged envelope;
- no duplicate run from repeated click/mount;
- no hidden headroom or silent output degradation;
- correct bounded dependency egress and isolated verification;
- canonical artifact bytes/revision survive recovery;
- verifier receives the final artifact, not project/source defaults;
- task dependencies and review policy are respected;
- usable Open/Preview, Download job package, and applicable review actions invoke real consequences;
- owner acceptance produces the appropriate completed state;
- all attempts, runtime identities, charges and unresolved exposure reconcile across views;
- successful job outcome cannot be inferred from mock response success alone.

For preview and interaction functionality, exercise the production open handler and runtime packaging/validation boundary without launching a browser. Keep actual visual/runtime browser acceptance explicitly owner-pending.

This proves deterministic production integration under simulated external responses. It does not certify live provider availability, wire acceptance or visual quality. The owner smoke remains necessary.

## 32.9 Additional mandatory fault matrix

Use targeted deterministic cases rather than repeating broad suites:

| Boundary | Required outcome |
|---|---|
| Exact original crew, two 502s | Truthful bounded pause, no fake wallet reason; negative test only |
| Concurrent admissions near ceiling | No duplicate headroom allocation |
| Reload at each critical attempt boundary | Reconciled ownership and economics; no duplicate dispatch |
| Duplicate/late/out-of-order receipt | No double-count; unresolved reconciliation remains correct |
| Stop racing with success/retry | No new dispatch; retain legitimate receipts and partial work |
| Expired runtime and replacement | Restore canonical files; no stale overwrite |
| Truncated/partial model output | Continue/repair or explicit blocker; never false complete |
| Artifact download/materialization failure | Bounded recovery; no phantom output |
| Verification failure | Approved repair/reverify path or truthful bounded stop |
| Offline verification | Correct isolated runtime and exact output revision |
| Known ceiling reached | No new billable dispatch; preserve checkpoint and explain boundary |
| Unknown authority denied vs granted | Correct explicit policy in both modes; no repeated approval when granted |
| Existing-job migration | Preserve history without duplication or invented costs |
| Non-code standalone deliverable | Shared broker/recovery changes do not impose npm/code-only rules |
| Contained-source dependency readiness | Ready offline / Needs bounded acquisition / Blocked, via real preflight |

The contained-source case must be in the blocking claims, not just prose. Do not run the live final-boss Self-Build.

## 32.10 Qualification and release integrity

Add the following required claims to the normal machine-readable contract, using the same schema as §23. Each must map to actual executed evidence:

```yaml
additional_required_claims:
  - id: hub.completion.production_job_after_retry
    evidence: [production-mount, production-callsite, production-behavior, artifact]
  - id: hub.completion.production_job_after_replacement
    evidence: [production-callsite, production-behavior, artifact]
  - id: hub.recovery.production_reachable_crew
    evidence: [production-mount, production-behavior]
  - id: hub.budget.atomic_concurrent_admission
    evidence: [production-behavior]
  - id: hub.budget.idempotent_late_reconciliation
    evidence: [production-behavior]
  - id: hub.budget.exposure_basis_and_policy
    evidence: [production-mount, production-behavior]
  - id: hub.budget.existing_job_migration
    evidence: [production-behavior]
  - id: hub.lifecycle.crash_stop_resume_ownership
    evidence: [production-callsite, production-behavior]
  - id: hub.recovery.bounded_persistent_attempts
    evidence: [production-behavior]
  - id: hub.output.incomplete_is_not_complete
    evidence: [production-behavior, artifact]
  - id: hub.execution.stale_runtime_checkpoint_restore
    evidence: [production-behavior, artifact]
  - id: hub.artifact.final_revision_verification_handoff
    evidence: [production-mount, production-behavior, artifact]
  - id: hub.self_build.dependency_readiness
    evidence: [production-callsite, production-behavior]
  - id: hub.regression.non_code_deliverable
    evidence: [production-behavior]
```

The label `additional_required_claims` above is an authoring list, not a new parser schema. Merge these IDs into the existing required `claims` collection with `required: true`; ensure the actual parser, suite registration and Bench see every original and additional requirement.

Separate structural UI evidence from owner visual acceptance. Mounted internal chassis assertions cannot prove visual parity, readability or glass quality. Preserve UI corrective work, but report those visual judgments as owner-pending.

Set version 6.7.9.1 before final typecheck/tests/build/promotion. Freeze the updated plan as the active contract. Run one broad final qualification after targeted checks, preserving honest rerun lineage when corrections are needed.

Resolve BUILD_STATE finalization within the existing fingerprint rules: do not modify identity-bearing source after promotion. Final package status/next action may use the existing excluded release-receipt boundary only if the packager actually defines it. Otherwise requalify the changed candidate. Never claim both an unchanged fingerprint and an unrecorded post-promotion edit.

Final handoff must additionally list:
- source-verified defects versus preserved correct behavior;
- production crew used for both complete-job scenarios;
- complete-job evidence IDs and artifact identity;
- negative-path passes separately from delivery passes;
- remaining live/provider/visual uncertainties;
- actual source and package fingerprint match.

## 32.11 Implementation order and stop rules

Work in this order:
1. baseline identity/checkpoint and production path audit;
2. reproduce economic failure and missing completion evidence;
3. canonical economics, ownership, reconciliation and migration;
4. reachable recovery coverage, bounded recovery and output completeness;
5. runtime/file recovery and full artifact verification/handoff;
6. both positive complete-job scenarios plus negative fault cases;
7. all original UI/Accounts/Alibaba/Leaderboard corrections;
8. targeted regressions, current docs and final qualification/package.

Checkpoint after each major phase. Complete the authorized UI scope; prioritization does not remove it.

Stop and report a concrete unresolved gap if production-compatible recovery, deterministic completion, migration safety or actual isolation cannot be achieved without new authority or a substantial architecture replacement. Preserve the tree and propose the smallest necessary change. Do not weaken tests, use test-only capabilities, raise spend limits silently or label the failure handling as a completed job.

## 32.12 Owner smoke and success threshold

Builder makes zero paid/live calls and runs no browser smoke.

Handoff presents the production-reachable approved crew and disclosed recovery coverage without requiring owner knowledge of npm, runtime IDs or internal contracts. The owner may retain deliberate single-seat choices.

Owner Smoke A passes only with the finished requested artifact, working owner interactions, correct runtime/offline behavior, and coherent spend/provenance. A failure/recovery receipt is valuable evidence but cannot replace the deliverable.

After one clean meaningful Smoke A, the owner may proceed to the separate final-boss Self-Build gate when dependency readiness is satisfied. Neither deterministic tests nor this plan claim universal success against future provider outages.

**Primary completion criterion: Hub delivers the verified requested artifact through its real production lifecycle, with bounded authority and visible economics—even after a supported recoverable failure.**


